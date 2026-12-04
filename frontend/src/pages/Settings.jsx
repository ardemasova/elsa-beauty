import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getCompanySettings, updateCompanySettings } from "../api/settingsApi";
import { fetchTenants, createTenant, updateTenant, deleteTenant } from "../api/tenantsApi";
import { reloadSession } from "../auth/session";
import PhotoUpload from "../components/PhotoUpload";
import { applyBranding, PALETTES } from "../branding";
import "./Settings.css";
import { LANGUAGES, useT, getLocale } from "../i18n";

/**
 * VAT API (inline to avoid extra files)
 * Backend endpoints:
 *  GET    /api/vat
 *  POST   /api/vat
 *  PUT    /api/vat/:id
 *  PATCH  /api/vat/:id/default
 *  DELETE /api/vat/:id
 */
const API_BASE = import.meta.env.VITE_API_URL || "/api";

async function vatFetch(path, token, options = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `VAT request failed (${res.status})`);
  return data;
}

export default function Settings() {
  const { t, lang, setLang, locale } = useT();
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  const [activeTab, setActiveTab] = useState("company"); // company | branches | vat

  // Company info
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [formData, setFormData] = useState({
    company_name: "",
    company_address: "",
    company_vat_number: "",
    company_bank_name: "",
    company_bank_account: "",
    company_bank_code: "",
    company_email: "",
    company_phone: "",
    company_website: "",
    invoice_prefix: "",
    work_start: "10:00",
    work_end: "20:00",
    work_days: [1, 2, 3, 4, 5, 6],
    revenue_goal_month: "",
    theme: "teal",
    logo_url: "",
    settings_id: "",
  });

  // Branches
  const [branches, setBranches] = useState([]);
  const [branchesLoading, setBranchesLoading] = useState(false);
  const [branchesError, setBranchesError] = useState("");

  const [showCreateBranchModal, setShowCreateBranchModal] = useState(false);
  const [editingBranch, setEditingBranch] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);

  // UI gating only; the API enforces the same rules.
  const [isAdmin, setIsAdmin] = useState(false);
  const [isOwner, setIsOwner] = useState(false);

  // VAT
  const [vatRates, setVatRates] = useState([]);
  const [vatLoading, setVatLoading] = useState(false);
  const [vatError, setVatError] = useState("");
  const [showCreateVatModal, setShowCreateVatModal] = useState(false);

  // VAT delete confirm
  const [vatDeleteConfirmId, setVatDeleteConfirmId] = useState(null);

  useEffect(() => {
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    // best-effort: parse JWT to read role (no signature verify)
    try {
      const payload = JSON.parse(atob(token.split(".")[1]));
      setIsAdmin(payload?.role === "admin");
      setIsOwner(payload?.accountRole === "owner");
    } catch {
      setIsAdmin(false);
      setIsOwner(false);
    }

    loadSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  useEffect(() => {
    if (!token) return;

    if (activeTab === "branches") loadBranches();
    if (activeTab === "vat") loadVatRates();

    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, token]);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const data = await getCompanySettings(token);
      setFormData({
        company_name: data.company_name || "",
        company_address: data.company_address || "",
        company_vat_number: data.company_vat_number || "",
        company_bank_name: data.company_bank_name || "",
        company_bank_account: data.company_bank_account || "",
        company_bank_code: data.company_bank_code || "",
        company_email: data.company_email || "",
        company_phone: data.company_phone || "",
        company_website: data.company_website || "",
        invoice_prefix: data.invoice_prefix || "",
        work_start: data.work_start,
        work_end: data.work_end,
        work_days: data.work_days,
        revenue_goal_month: data.revenue_goal_month === null ? "" : String(data.revenue_goal_month),
        theme: data.theme || "teal",
        logo_url: data.logo_url || "",
        settings_id: data.id || "",
      });
      setError("");
    } catch (err) {
      console.error("Failed to load settings:", err);
      setError(t(err.message) || t("Failed to load settings"));
    } finally {
      setLoading(false);
    }
  };

  const loadBranches = async () => {
    setBranchesLoading(true);
    setBranchesError("");
    try {
      const data = await fetchTenants(token);
      setBranches(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load branches:", err);
      setBranchesError(t(err.message) || t("Failed to load branches"));
    } finally {
      setBranchesLoading(false);
    }
  };

  // VAT load + actions
  const loadVatRates = async () => {
    setVatLoading(true);
    setVatError("");
    try {
      const data = await vatFetch("/vat", token);
      setVatRates(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load VAT rates:", err);
      setVatError(t(err.message) || t("Failed to load VAT rates"));
    } finally {
      setVatLoading(false);
    }
  };

  const handleCreateVat = async ({ percent, is_default }) => {
    setVatLoading(true);
    setVatError("");
    try {
      await vatFetch("/vat", token, {
        method: "POST",
        body: JSON.stringify({ percent, is_default }),
      });
      setShowCreateVatModal(false);
      await loadVatRates();
    } catch (err) {
      setVatError(t(err.message) || t("Failed to create VAT rate"));
    } finally {
      setVatLoading(false);
    }
  };

  const handleSetDefaultVat = async (rate) => {
    if (!rate?.id) return;
    setVatLoading(true);
    setVatError("");
    try {
      await vatFetch(`/vat/${rate.id}/default`, token, { method: "PATCH" });
      await loadVatRates();
    } catch (err) {
      setVatError(t(err.message) || t("Failed to set default VAT"));
    } finally {
      setVatLoading(false);
    }
  };

  const handleDeleteVat = async (id) => {
    if (!id) return;
    setVatLoading(true);
    setVatError("");
    try {
      await vatFetch(`/vat/${id}`, token, { method: "DELETE" });
      setVatDeleteConfirmId(null);
      await loadVatRates();
    } catch (err) {
      setVatError(t(err.message) || t("Failed to delete VAT"));
    } finally {
      setVatLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmitCompany = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    try {
      await updateCompanySettings(token, formData);
      applyBranding({ theme: formData.theme, logo_url: formData.logo_url });
      setSuccess(t("Company settings updated successfully!"));
      setTimeout(() => setSuccess(""), 3000);
    } catch (err) {
      setError(t(err.message) || t("Failed to update settings"));
    } finally {
      setSaving(false);
    }
  };

  // Branch CRUD
  const handleCreateBranch = async (values) => {
    setBranchesError("");
    setBranchesLoading(true);
    try {
      await createTenant(token, values);
      setShowCreateBranchModal(false);
      await loadBranches();
      await reloadSession(); // branch switcher picks up the new branch
    } catch (err) {
      setBranchesError(t(err.message) || t("Failed to create branch"));
    } finally {
      setBranchesLoading(false);
    }
  };

  const handleUpdateBranch = async (id, values) => {
    setBranchesError("");
    setBranchesLoading(true);
    try {
      await updateTenant(token, id, values);
      setEditingBranch(null);
      await loadBranches();
      await reloadSession();
    } catch (err) {
      setBranchesError(t(err.message) || t("Failed to update branch"));
    } finally {
      setBranchesLoading(false);
    }
  };

  const handleConfirmDelete = async () => {
    setBranchesError("");
    setBranchesLoading(true);
    try {
      await deleteTenant(token, deleteConfirmId);
      setDeleteConfirmId(null);
      await loadBranches();
      await reloadSession();
    } catch (err) {
      setBranchesError(t(err.message) || t("Failed to delete branch"));
    } finally {
      setBranchesLoading(false);
    }
  };

  return (
    <div className="settings-page">
      <div className="settings-container">
        <div className="settings-header">
          <h1>{t("Settings")}</h1>
          <p>{t("Manage your company information and branches")}</p>
        </div>

        <div className="settings-tabs">
          <button
            type="button"
            className={`tab ${activeTab === "company" ? "active" : ""}`}
            onClick={() => setActiveTab("company")}
          >
             <span className="tab-label">{t("Company Info")}</span>
          </button>

          <button
            type="button"
            className={`tab ${activeTab === "branches" ? "active" : ""}`}
            onClick={() => setActiveTab("branches")}
          >
             <span className="tab-label">{t("Branches")}</span>
          </button>

          <button
            type="button"
            className={`tab ${activeTab === "vat" ? "active" : ""}`}
            onClick={() => setActiveTab("vat")}
          >
             <span className="tab-label">{t("VAT")}</span>
          </button>
        </div>

        {activeTab === "company" && (
          <>
            {error && <div className="error-message">{error}</div>}
            {success && <div className="success-message">{success}</div>}

            {loading ? (
              <div className="loading">{t("Loading settings...")}</div>
            ) : (
              <form onSubmit={handleSubmitCompany} className="settings-form">
                <section className="settings-section">
                  <h2>{t("Company Information")}</h2>

                  <div className="form-group">
                    <label>{t("Company Name")}</label>
                    <input
                      type="text"
                      name="company_name"
                      value={formData.company_name}
                      onChange={handleInputChange}
                      placeholder={t("e.g., Elsa Beauty Salon")}
                      disabled={saving}
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>{t("Email")}</label>
                      <input
                        type="email"
                        name="company_email"
                        value={formData.company_email}
                        onChange={handleInputChange}
                        placeholder={t("contact@example.com")}
                        disabled={saving}
                      />
                    </div>

                    <div className="form-group">
                      <label>{t("Phone")}</label>
                      <input
                        type="tel"
                        name="company_phone"
                        value={formData.company_phone}
                        onChange={handleInputChange}
                        placeholder="+1 (555) 000-0000"
                        disabled={saving}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label>{t("Website")}</label>
                    <input
                      type="url"
                      name="company_website"
                      value={formData.company_website}
                      onChange={handleInputChange}
                      placeholder={t("https://example.com")}
                      disabled={saving}
                    />
                  </div>

                  <div className="form-group">
                    <label>{t("Invoice number prefix")}</label>
                    <input
                      type="text"
                      name="invoice_prefix"
                      value={formData.invoice_prefix}
                      onChange={handleInputChange}
                      placeholder={t("e.g. CEN")}
                      maxLength={6}
                      pattern="[A-Za-z0-9]*"
                      disabled={saving}
                    />
                    <small className="muted">
                      {t("Invoices are numbered {inv}, credit notes {cn}. Each branch of a company needs its own prefix.", {
                        inv: `${formData.invoice_prefix ? `${formData.invoice_prefix.toUpperCase()}-` : ""}F-${new Date().getFullYear()}-0001`,
                        cn: `${formData.invoice_prefix ? `${formData.invoice_prefix.toUpperCase()}-` : ""}R-${new Date().getFullYear()}-0001`,
                      })}
                    </small>
                  </div>
                </section>

                <section className="settings-section">
                  <h2>{t("Opening hours and goal")}</h2>
                  <div className="settings-hours">
                    <fieldset className="settings-days">
                      <legend>{t("Working days")}</legend>
                      <div className="settings-days__row">
                        {[1, 2, 3, 4, 5, 6, 7].map((d) => {
                          const on = formData.work_days.includes(d);
                          const name = new Date(2024, 0, d).toLocaleDateString(locale, { weekday: "short" });
                          return (
                            <button
                              key={d}
                              type="button"
                              className={`day-chip ${on ? "is-on" : ""}`}
                              aria-pressed={on}
                              disabled={saving}
                              onClick={() =>
                                setFormData((f) => ({
                                  ...f,
                                  work_days: on ? f.work_days.filter((x) => x !== d) : [...f.work_days, d].sort(),
                                }))
                              }
                            >
                              {name}
                            </button>
                          );
                        })}
                      </div>
                      <small className="muted">{t("Days the salon is open. Closed days are greyed out in the calendar.")}</small>
                    </fieldset>

                    <div className="settings-hours__right">
                      <div className="form-row">
                        <div className="form-group">
                          <label htmlFor="work_start">{t("Opens at")}</label>
                          <input id="work_start" type="time" name="work_start" value={formData.work_start} onChange={handleInputChange} disabled={saving} />
                        </div>
                        <div className="form-group">
                          <label htmlFor="work_end">{t("Closes at")}</label>
                          <input id="work_end" type="time" name="work_end" value={formData.work_end} onChange={handleInputChange} disabled={saving} />
                        </div>
                      </div>
                      <div className="form-group">
                        <label htmlFor="revenue_goal_month">{t("Revenue goal per month, € incl. VAT")}</label>
                        <input
                          id="revenue_goal_month"
                          type="number"
                          min="0"
                          step="100"
                          name="revenue_goal_month"
                          value={formData.revenue_goal_month}
                          onChange={handleInputChange}
                          placeholder={t("e.g. 40000")}
                          disabled={saving}
                        />
                        <small className="muted">
                          {t("The dashboard compares money received with this goal, spread over working days. Leave empty to compare with the same dates last year.")}
                        </small>
                      </div>
                    </div>
                  </div>
                </section>

                <section className="settings-section">
                  <h2>{t("Logo and colours")}</h2>
                  <div className="settings-brand">
                    <div className="form-group">
                      <label>{t("Logo")}</label>
                      {formData.settings_id ? (
                        <PhotoUpload
                          entity="settings"
                          id={formData.settings_id}
                          token={token}
                          currentUrl={formData.logo_url}
                          name={formData.company_name || "Logo"}
                          onUploaded={(url) => {
                            setFormData((f) => ({ ...f, logo_url: url }));
                            applyBranding({ theme: formData.theme, logo_url: url });
                          }}
                        />
                      ) : (
                        <small className="muted">{t("Save the company details first, then add the logo.")}</small>
                      )}
                      {formData.logo_url && (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => setFormData((f) => ({ ...f, logo_url: null }))}
                          disabled={saving}
                        >
                          {t("Remove logo")}
                        </button>
                      )}
                      <small className="muted">{t("Shown in the menu, on invoices and on printed reports. PNG or JPG with a transparent or white background works best.")}</small>
                    </div>

                    <fieldset className="form-group palette-picker">
                      <legend>{t("Colour palette")}</legend>
                      <div className="palette-grid">
                        {PALETTES.map((p) => (
                          <label key={p.id} className={`palette ${formData.theme === p.id ? "is-on" : ""}`}>
                            <input
                              type="radio"
                              name="theme"
                              value={p.id}
                              checked={formData.theme === p.id}
                              disabled={saving}
                              onChange={() => {
                                setFormData((f) => ({ ...f, theme: p.id }));
                                applyBranding({ theme: p.id, logo_url: formData.logo_url }); // preview at once
                              }}
                            />
                            <span className="palette__swatches" aria-hidden="true">
                              {p.colors.map((c) => (
                                <i key={c} style={{ background: c }} />
                              ))}
                            </span>
                            <span className="palette__name">{t(p.name)}</span>
                          </label>
                        ))}
                      </div>
                      <small className="muted">{t("The colours of the whole app for everyone in this branch. Save to keep the choice.")}</small>
                    </fieldset>
                  </div>
                </section>

                <section className="settings-section">
                  <h2>{t("Language")}</h2>
                  <div className="form-group settings-lang">
                    <label htmlFor="ui-language">{t("Interface language (your own login)")}</label>
                    <select id="ui-language" value={lang} onChange={(e) => setLang(e.target.value)}>
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>{l.label}</option>
                      ))}
                    </select>
                    <small className="muted">{t("Each user chooses their own language; it is also in the menu.")}</small>
                  </div>
                </section>

                <section className="settings-section">
                  <h2>{t("Invoice Address")}</h2>

                  <div className="form-group">
                    <label>{t("Address")}</label>
                    <textarea
                      name="company_address"
                      value={formData.company_address}
                      onChange={handleInputChange}
                      rows="4"
                      placeholder={t("Street, City, Postal Code")}
                      disabled={saving}
                    />
                  </div>

                  <div className="form-group">
                    <label>{t("VAT Number")}</label>
                    <input
                      type="text"
                      name="company_vat_number"
                      value={formData.company_vat_number}
                      onChange={handleInputChange}
                      placeholder={t("e.g., DE123456789")}
                      disabled={saving}
                    />
                  </div>
                </section>

                <section className="settings-section">
                  <h2>{t("Bank Details")}</h2>

                  <div className="form-group">
                    <label>{t("Bank Name")}</label>
                    <input
                      type="text"
                      name="company_bank_name"
                      value={formData.company_bank_name}
                      onChange={handleInputChange}
                      placeholder={t("e.g., Deutsche Bank")}
                      disabled={saving}
                    />
                  </div>

                  <div className="form-row">
                    <div className="form-group">
                      <label>{t("Account Number / IBAN")}</label>
                      <input
                        type="text"
                        name="company_bank_account"
                        value={formData.company_bank_account}
                        onChange={handleInputChange}
                        placeholder={t("Account number")}
                        disabled={saving}
                      />
                    </div>

                    <div className="form-group">
                      <label>{t("Bank Code / SWIFT")}</label>
                      <input
                        type="text"
                        name="company_bank_code"
                        value={formData.company_bank_code}
                        onChange={handleInputChange}
                        placeholder={t("Bank code")}
                        disabled={saving}
                      />
                    </div>
                  </div>
                </section>

                <div className="settings-actions">
                  <button type="submit" className="btn-primary" disabled={saving}>
                    {saving ? t("Saving...") : t("Save Settings")}
                  </button>
                  <button type="button" className="btn-secondary" onClick={loadSettings} disabled={saving}>
                    {t("Cancel")}
                  </button>
                </div>
              </form>
            )}
          </>
        )}

        {activeTab === "branches" && (
          <div className="settings-branches">
            {branchesError && <div className="error-message">{branchesError}</div>}

            <div className="settings-branches-header">
              <h2>{t("Branches")}</h2>

              {isOwner && (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setShowCreateBranchModal(true)}
                  disabled={branchesLoading}
                >
                  + {t("New Branch")}
                </button>
              )}
            </div>

            {!isOwner && <div className="info-message">{t("Only the account owner can open, rename or close branches.")}</div>}

            <section className="settings-section">
              {branchesLoading ? (
                <div className="loading">{t("Loading branches...")}</div>
              ) : (
                <div className="card">
                  <table className="branches-table">
                    <thead>
                      <tr>
                        <th>{t("Name")}</th>
                        <th>{t("Status")}</th>
                        <th>{t("Created")}</th>
                        <th>{t("Actions")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {branches.length > 0 ? (
                        branches.map((b) => (
                          <tr key={b.id}>
                            <td>{b.name}</td>
                            <td>
                              <span className={`status-pill ${b.is_active ? "active" : "inactive"}`}>
                                {b.is_active ? t("Active") : t("Inactive")}
                              </span>
                            </td>
                            <td>{b.created_at ? new Date(b.created_at).toLocaleString(getLocale()) : "-"}</td>
                            <td className="actions">
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => setEditingBranch(b)}
                                disabled={branchesLoading || !isOwner}
                                title={!isOwner ? t("Owner only") : t("Edit")}
                              >
                                {t("Edit")}
                              </button>
                              <button
                                type="button"
                                className="btn-danger"
                                onClick={() => setDeleteConfirmId(b.id)}
                                disabled={branchesLoading || !isOwner || !b.is_active}
                                title={!isOwner ? t("Owner only") : t("Close branch")}
                              >
                                {t("Close")}
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="4" style={{ textAlign: "center", color: "#9ca3af", fontWeight: 600 }}>
                            {t("No branches yet")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {showCreateBranchModal && (
              <BranchModal
                title={t("New Branch")}
                loading={branchesLoading}
                initialValues={{ name: "", is_active: true }}
                onClose={() => setShowCreateBranchModal(false)}
                onSubmit={handleCreateBranch}
                submitLabel={t("Create")}
              />
            )}

            {editingBranch && (
              <BranchModal
                title={t("Edit Branch")}
                loading={branchesLoading}
                initialValues={{
                  name: editingBranch.name || "",
                  is_active: Boolean(editingBranch.is_active),
                }}
                onClose={() => setEditingBranch(null)}
                onSubmit={(values) => handleUpdateBranch(editingBranch.id, values)}
                submitLabel={t("Save")}
              />
            )}

            {deleteConfirmId && (
              <div className="modal-overlay" onClick={() => setDeleteConfirmId(null)}>
                <div className="modal-content modal-confirm" onClick={(e) => e.stopPropagation()}>
                  <h3>{t("Close Branch")}</h3>
                  <p>{t("The branch will be deactivated: nobody can work in it, but its data is kept. You can re-activate it later with Edit.")}</p>
                  <div className="modal-actions">
                    <button className="btn-danger" onClick={handleConfirmDelete} disabled={branchesLoading}>
                      {branchesLoading ? t("Closing...") : t("Close branch")}
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setDeleteConfirmId(null)} disabled={branchesLoading}>
                      {t("Cancel")}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {activeTab === "vat" && (
          <div className="settings-branches">
            {vatError && <div className="error-message">{vatError}</div>}

            <div className="settings-branches-header">
              <h2>{t("VAT Rates")}</h2>

              {isAdmin && (
                <button type="button" className="btn-primary" onClick={() => setShowCreateVatModal(true)} disabled={vatLoading}>
                  + {t("New VAT")}
                </button>
              )}
            </div>

            {!isAdmin && <div className="info-message">{t("You can view VAT rates, but only an admin can create or edit them.")}</div>}

            <section className="settings-section">
              {vatLoading ? (
                <div className="loading">{t("Loading VAT...")}</div>
              ) : (
                <div className="card">
                  <table className="branches-table">
                    <thead>
                      <tr>
                        <th>{t("Percent")}</th>
                        <th>{t("Default")}</th>
                        <th>{t("Actions")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vatRates.length > 0 ? (
                        vatRates.map((r) => (
                          <tr key={r.id}>
                            <td>{r.percent}%</td>
                            <td>{r.is_default === "Y" ? "" : ""}</td>
                            <td className="actions">
                              <button
                                type="button"
                                className="btn-secondary"
                                onClick={() => handleSetDefaultVat(r)}
                                disabled={vatLoading || !isAdmin || r.is_default === "Y"}
                                title={!isAdmin ? "Admin only" : r.is_default === "Y" ? t("Already default") : t("Set as default")}
                              >
                                {t("Set default")}
                              </button>

                              <button
                                type="button"
                                className="btn-danger"
                                onClick={() => setVatDeleteConfirmId(r.id)}
                                disabled={vatLoading || !isAdmin || r.is_default === "Y"}
                                title={
                                  r.is_default === "Y"
                                    ? t("Cannot delete default. Set another default first.")
                                    : !isAdmin
                                      ? t("Admin only") : t("Delete")
                                }
                                style={{ marginLeft: 8 }}
                              >
                                {t("Delete")}
                              </button>
                            </td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td colSpan="3" style={{ textAlign: "center", color: "#9ca3af", fontWeight: 600 }}>
                            {t("No VAT rates yet")}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {showCreateVatModal && (
              <VatModal
                title={t("New VAT rate")}
                loading={vatLoading}
                initialValues={{ percent: "", is_default: vatRates.length === 0 ? "Y" : "N" }}
                onClose={() => setShowCreateVatModal(false)}
                onSubmit={handleCreateVat}
                submitLabel={t("Create")}
              />
            )}

            {vatDeleteConfirmId && (
              <div className="modal-overlay" onClick={() => setVatDeleteConfirmId(null)}>
                <div className="modal-content modal-confirm" onClick={(e) => e.stopPropagation()}>
                  <h3>{t("Delete VAT rate")}</h3>
                  <p>{t("Are you sure you want to delete this VAT rate? This action cannot be undone.")}</p>
                  <div className="modal-actions">
                    <button className="btn-danger" onClick={() => handleDeleteVat(vatDeleteConfirmId)} disabled={vatLoading}>
                      {vatLoading ? t("Deleting...") : t("Delete")}
                    </button>
                    <button type="button" className="btn-secondary" onClick={() => setVatDeleteConfirmId(null)} disabled={vatLoading}>
                      {t("Cancel")}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function BranchModal({ title, initialValues, loading, onClose, onSubmit, submitLabel }) {
  const { t } = useT();
  const [name, setName] = useState(initialValues.name);
  const [isActive, setIsActive] = useState(initialValues.is_active);

  useEffect(() => {
    setName(initialValues.name);
    setIsActive(initialValues.is_active);
  }, [initialValues]);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({
      name,
      is_active: isActive,
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>{t("Branch Name *")}</label>
            <input
              type="text"
              placeholder={t("e.g., Downtown Branch")}
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label>{t("Status")}</label>
            <select value={String(isActive)} onChange={(e) => setIsActive(e.target.value === "true")} disabled={loading}>
              <option value="true">{t("Active")}</option>
              <option value="false">{t("Inactive")}</option>
            </select>
          </div>

          <div className="modal-actions">
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? t("Saving...") : submitLabel}
            </button>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
              {t("Cancel")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function VatModal({ title, initialValues, loading, onClose, onSubmit, submitLabel }) {
  const { t } = useT();
  const [percent, setPercent] = useState(initialValues.percent);
  const [isDefault, setIsDefault] = useState(initialValues.is_default || "N");

  useEffect(() => {
    setPercent(initialValues.percent);
    setIsDefault(initialValues.is_default || "N");
  }, [initialValues]);

  const handleSubmit = (e) => {
    e.preventDefault();

    const num = Number(percent);
    if (Number.isNaN(num) || num < 0 || num > 100) return;

    onSubmit({
      percent: num,
      is_default: isDefault,
    });
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>{t("Percent *")}</label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              required
              disabled={loading}
            />
          </div>

          <div className="form-group">
            <label>{t("Default")}</label>
            <select value={isDefault} onChange={(e) => setIsDefault(e.target.value)} disabled={loading}>
              <option value="N">{t("No")}</option>
              <option value="Y">{t("Yes")}</option>
            </select>
            <p style={{ marginTop: 8, color: "#6b7280", fontWeight: 600, fontSize: 13 }}>
              {t("Only one VAT rate can be default. If you set this to Yes, the system will unset the previous default.")}
            </p>
          </div>

          <div className="modal-actions">
            <button type="submit" className="btn-primary" disabled={loading}>
              {loading ? t("Saving...") : submitLabel}
            </button>
            <button type="button" className="btn-secondary" onClick={onClose} disabled={loading}>
              {t("Cancel")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}