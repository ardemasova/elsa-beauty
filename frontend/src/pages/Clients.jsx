import { useState, useEffect } from "react";
import { fetchClientsByType, createClient, updateClient, deleteClient } from "../api/api";
import PhotoUpload from "../components/PhotoUpload";
import Avatar from "../components/Avatar";
import { exportRowsToExcel } from "../utils/exportExcel";
import "./Clients.css";
import { useT, getLocale } from "../i18n";
import Icon from "../components/Icon";

const AVATAR_SIZE = 54;

function AvatarCell({ url, alt }) {
  return (
    <div style={{ display: "flex", justifyContent: "center" }}>
      <Avatar url={url} name={String(alt || "").replace(/ photo$/, "")} size={AVATAR_SIZE} />
    </div>
  );
}

export default function Clients() {
  const { t } = useT();
  const [partners, setPartners] = useState([]);
  const [activeTab, setActiveTab] = useState("customer"); // customer, vendor, all
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const token = localStorage.getItem("token");

  const [formData, setFormData] = useState({
    name: "",
    type: "customer",
    phone: "",
    email: "",
    address: "",
    vat_number: "",
    bank_name: "",
    bank_account: "",
    bank_code: "",
  });

  // keep current partner in state (for current photo_url)
  const [editingPartner, setEditingPartner] = useState(null);

  const resetForm = () => {
    setFormData({
      name: "",
      type: "customer",
      phone: "",
      email: "",
      address: "",
      vat_number: "",
      bank_name: "",
      bank_account: "",
      bank_code: "",
    });
  };

  const loadPartners = async () => {
    try {
      const type = activeTab === "all" ? null : activeTab;
      const data = await fetchClientsByType(token, type);
      setPartners(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    loadPartners();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  // (optional debug)
  // useEffect(() => {
  //   if (partners.length) console.log("clients sample:", partners[0]);
  // }, [partners]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (editingId) {
        await updateClient(token, editingId, formData);
        setEditingId(null);
        setEditingPartner(null);

        setShowModal(false);
        resetForm();
        loadPartners();
      } else {
        const created = await createClient(token, formData);

        setShowModal(false);
        await loadPartners();

        if (created?.id) {
          setEditingId(created.id);
          setEditingPartner(created);
          setFormData({
            name: created.name ?? formData.name ?? "",
            type: created.type ?? formData.type ?? "customer",
            phone: created.phone ?? formData.phone ?? "",
            email: created.email ?? formData.email ?? "",
            address: created.address ?? formData.address ?? "",
            vat_number: created.vat_number ?? formData.vat_number ?? "",
            bank_name: created.bank_name ?? formData.bank_name ?? "",
            bank_account: created.bank_account ?? formData.bank_account ?? "",
            bank_code: created.bank_code ?? formData.bank_code ?? "",
          });
          setShowModal(true);
        } else {
          resetForm();
        }
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEditClick = (partner) => {
    setFormData({
      name: partner.name,
      type: partner.type,
      phone: partner.phone || "",
      email: partner.email || "",
      address: partner.address || "",
      vat_number: partner.vat_number || "",
      bank_name: partner.bank_name || "",
      bank_account: partner.bank_account || "",
      bank_code: partner.bank_code || "",
    });
    setEditingId(partner.id);
    setEditingPartner(partner);
    setShowModal(true);
  };

  const handleDeleteClick = (id) => setDeleteConfirmId(id);

  const handleConfirmDelete = async () => {
    setError("");
    setLoading(true);

    try {
      await deleteClient(token, deleteConfirmId);
      setDeleteConfirmId(null);
      loadPartners();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCloseModal = () => {
    setShowModal(false);
    setEditingId(null);
    setEditingPartner(null);
    resetForm();
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString(getLocale(), {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  const handleExportExcel = () => {
    const rows = partners.map((p) => ({
      ID: p.id,
      Name: p.name,
      Type: p.type,
      Phone: p.phone || "",
      Email: p.email || "",
      Address: p.address || "",
      "VAT Number": p.vat_number || "",
      "Bank Name": p.bank_name || "",
      "Bank Account": p.bank_account || "",
      "Bank Code": p.bank_code || "",
      Photo: p.photo_url || "",
      Created: p.created_at ? formatDate(p.created_at) : "",
    }));

    const fileName = `partners_${activeTab}_${new Date().toISOString().slice(0, 10)}.xlsx`;

    exportRowsToExcel(rows, "Partners", fileName).catch((e) => alert(`${t("Export failed")}: ${e.message}`));
  };

  return (
    <div className="partners-container">
      <div className="partners-header">
        <h1>{t("Business Partners")}</h1>

        <div className="partners-header-actions">
          <button
            className="btn-primary"
            onClick={() => {
              setEditingId(null);
              setEditingPartner(null);
              resetForm();
              setShowModal(true);
            }}
          >
            + {t("New Partner")}
          </button>

          <button
            className="btn-secondary"
            type="button"
            onClick={handleExportExcel}
            disabled={loading}
            title={t("Exports current tab partners")}
          >
            {t("Export to Excel")}
          </button>
        </div>
      </div>

      {error && <div className="error-message">{error}</div>}

      {/* Tabs */}
      <div className="partners-tabs">
        <button className={`tab ${activeTab === "customer" ? "active" : ""}`} onClick={() => setActiveTab("customer")}>
           {t("Customers")}
        </button>
        <button className={`tab ${activeTab === "vendor" ? "active" : ""}`} onClick={() => setActiveTab("vendor")}>
           {t("Vendors")}
        </button>
        <button className={`tab ${activeTab === "all" ? "active" : ""}`} onClick={() => setActiveTab("all")}>
           {t("All")}
        </button>
      </div>

      {/* Modal */}
      {showModal && (
        <div className="modal-overlay" onClick={handleCloseModal}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <h2>{editingId ? t("Edit Partner") : t("New Partner")}</h2>

            {/* Photo upload (only in Edit mode, because we need id) */}
            {editingId && (
              <div className="form-group">
                <label>{t("Photo")}</label>
                <PhotoUpload
                  entity="clients"
                  id={editingId}
                  token={token}
                  currentUrl={editingPartner?.photo_url || ""}
                  name={editingPartner?.name}
                  onUploaded={(newUrl) => {
                   if (!newUrl) return;

  // 1) обновляем состояние текущего партнера (в модалке)
  setEditingPartner((prev) => ({ ...(prev || {}), photo_url: newUrl }));

  // 2) сразу обновляем строку в таблице, чтобы img начал грузить НОВЫЙ файл
  setPartners((prev) =>
    prev.map((p) => (String(p.id) === String(editingId) ? { ...p, photo_url: newUrl } : p))
  );

  // 3) и затем подтягиваем с сервера (но UI уже правильный)
  loadPartners();
}}
                />
              </div>
            )}

            {!editingId && (
              <p style={{ margin: "0 0 12px 0", color: "#6b7280", fontWeight: 600, fontSize: 13 }}>
                {t("You can upload a photo after creating the partner.")}
              </p>
            )}

            <form onSubmit={handleSubmit}>
              {/* Basic Info */}
              <fieldset>
                <legend>{t("Basic Information")}</legend>

                <div className="form-group">
                  <label>{t("Partner Name *")}</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    required
                    disabled={loading}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>{t("Type *")}</label>
                    <select name="type" value={formData.type} onChange={handleInputChange} required disabled={loading}>
                      <option value="customer">{t("Customer")}</option>
                      <option value="vendor">{t("Vendor")}</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label>{t("Phone")}</label>
                    <input type="tel" name="phone" value={formData.phone} onChange={handleInputChange} disabled={loading} />
                  </div>
                </div>

                <div className="form-group">
                  <label>{t("Email")}</label>
                  <input type="email" name="email" value={formData.email} onChange={handleInputChange} disabled={loading} />
                </div>
              </fieldset>

              {/* Invoice Address */}
              <fieldset>
                <legend>{t("Invoice Address")}</legend>

                <div className="form-group">
                  <label>{t("Address")}</label>
                  <textarea
                    name="address"
                    value={formData.address}
                    onChange={handleInputChange}
                    rows="3"
                    placeholder={t("Street, City, Postal Code")}
                    disabled={loading}
                  />
                </div>

                <div className="form-group">
                  <label>{t("VAT Number")}</label>
                  <input
                    type="text"
                    name="vat_number"
                    value={formData.vat_number}
                    onChange={handleInputChange}
                    placeholder={t("e.g., DE123456789")}
                    disabled={loading}
                  />
                </div>
              </fieldset>

              {/* Bank Details */}
              <fieldset>
                <legend>{t("Bank Details")}</legend>

                <div className="form-group">
                  <label>{t("Bank Name")}</label>
                  <input type="text" name="bank_name" value={formData.bank_name} onChange={handleInputChange} disabled={loading} />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label>{t("Account Number")}</label>
                    <input
                      type="text"
                      name="bank_account"
                      value={formData.bank_account}
                      onChange={handleInputChange}
                      disabled={loading}
                    />
                  </div>

                  <div className="form-group">
                    <label>{t("Bank Code (SWIFT/BIC)")}</label>
                    <input type="text" name="bank_code" value={formData.bank_code} onChange={handleInputChange} disabled={loading} />
                  </div>
                </div>
              </fieldset>

              <div className="modal-actions">
                <button type="button" className="btn-secondary" onClick={handleCloseModal} disabled={loading}>
                  {t("Cancel")}
                </button>
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? "Saving..." : editingId ? t("Save Partner") : t("Create Partner")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deleteConfirmId && (
        <div className="modal-overlay" onClick={() => setDeleteConfirmId(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <h3>{t("Delete Partner?")}</h3>
            <p>{t("This action cannot be undone.")}</p>
            <div className="confirm-actions">
              <button className="btn-secondary" onClick={() => setDeleteConfirmId(null)}>
                {t("Cancel")}
              </button>
              <button className="btn-danger" onClick={handleConfirmDelete} disabled={loading}>
                {loading ? t("Deleting...") : t("Delete")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Table */}
      <div className="partners-table-wrapper">
        {partners.length > 0 ? (
          <table className="partners-table">
            <thead>
              <tr>
                <th style={{ width: 80 }}></th>
                <th>{t("Name")}</th>
                <th>{t("Type")}</th>
                <th>{t("Phone")}</th>
                <th>{t("Email")}</th>
                <th>{t("VAT")}</th>
                <th>{t("Created")}</th>
                <th>{t("Actions")}</th>
              </tr>
            </thead>

            <tbody>
              {partners.map((partner) => (
                <tr key={partner.id}>
                  <td>
                    <AvatarCell url={partner.photo_url} alt={`${partner.name} photo`} />
                  </td>

                  <td className="cell-name">{partner.name}</td>
                  <td className="cell-type">
                    <span className={`badge badge-${partner.type === "customer" ? "blue" : "green"}`}>
                      {partner.type === "customer" ? t(" Customer") : t(" Vendor")}
                    </span>
                  </td>
                  <td>{partner.phone || "-"}</td>
                  <td>{partner.email || "-"}</td>
                  <td>{partner.vat_number || "-"}</td>
                  <td className="cell-date">{formatDate(partner.created_at)}</td>
                  <td className="cell-actions">
                    <button className="btn-icon" title={t("Edit")} onClick={() => handleEditClick(partner)} disabled={loading}>
                      <Icon name="edit" />
                    </button>
                    <button
                      className="btn-icon btn-icon-danger"
                      title={t("Delete")}
                      onClick={() => handleDeleteClick(partner.id)}
                      disabled={loading}
                    >
                      <Icon name="trash" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty-state">
            <p>{t(activeTab === "all" ? "No partners yet" : activeTab === "customer" ? "No customers yet" : "No vendors yet")}</p>
            <button
              className="btn-primary"
              onClick={() => {
                setEditingId(null);
                setEditingPartner(null);
                resetForm();
                setShowModal(true);
              }}
            >
              {t("Create First Partner")}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}