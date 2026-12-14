import { useState } from "react";
import { createPayment } from "../../api/paymentsApi";
import "./CreatePaymentModal.css";
import { useT, getLocale } from "../../i18n";

export default function CreatePaymentModal({ onClose, onSuccess, partners, appointments, token }) {
  const { t } = useT();
  const [formData, setFormData] = useState({
    partner_id: "",
    appointment_id: "",
    amount: "",
    method: "card",
    type: "incoming",
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    
    // Если изменился partner_id, обновляем тип платежа автоматически
    if (name === "partner_id") {
      const partner = partners.find(p => p.id === value);
      const newType = partner?.type === 'customer' ? 'incoming' : 'outgoing';
      setFormData(prev => ({
        ...prev,
        [name]: value,
        type: newType,
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: value,
      }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");

    try {
      await createPayment(token, formData);
      onSuccess();
    } catch (err) {
      setError(t(err.message) || t("Failed to create payment"));
    } finally {
      setLoading(false);
    }
  };

  const selectedPartner = partners.find(p => p.id === formData.partner_id);
  const filteredAppointments = formData.partner_id
    ? appointments.filter(apt => apt.partner_id === formData.partner_id || !apt.partner_id)
    : appointments;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>{t("Create Payment")}</h2>
        
        {error && <div className="error-message">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>{t("Partner *")}</label>
            <select
              name="partner_id"
              value={formData.partner_id}
              onChange={handleChange}
              required
            >
              <option value="">{t("Select a partner")}</option>
              {partners.map(partner => (
                <option key={partner.id} value={partner.id}>
                  {partner.name} ({partner.type === 'customer' ? 'Customer' : 'Vendor'})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>{t("Payment Type *")}</label>
            <select
              name="type"
              value={formData.type}
              onChange={handleChange}
              disabled
              className="disabled-field"
            >
              <option value="incoming">{t("Incoming (Customer)")}</option>
              <option value="outgoing">{t("Outgoing (Vendor)")}</option>
            </select>
            <small>{t("Automatically set based on partner type")}</small>
          </div>

          <div className="form-group">
            <label>{t("Appointment (Optional)")}</label>
            <select
              name="appointment_id"
              value={formData.appointment_id}
              onChange={handleChange}
              disabled={!formData.partner_id}
            >
              <option value="">{t("No appointment")}</option>
              {filteredAppointments.map(apt => (
                <option key={apt.id} value={apt.id}>
                  {apt.master_name} - {new Date(apt.start_time).toLocaleDateString(getLocale())} {new Date(apt.start_time).toLocaleTimeString(getLocale(), {hour: '2-digit', minute:'2-digit'})}
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label>{t("Amount *")}</label>
            <input
              type="number"
              name="amount"
              value={formData.amount}
              onChange={handleChange}
              step="0.01"
              min="0"
              required
            />
          </div>

          <div className="form-group">
            <label>{t("Method *")}</label>
            <select
              name="method"
              value={formData.method}
              onChange={handleChange}
              required
            >
              <option value="card">{t("Card")}</option>
              <option value="cash">{t("Cash")}</option>
            </select>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              {t("Cancel")}
            </button>
            <button type="submit" className="btn-primary" disabled={loading || !formData.partner_id}>
              {loading ? t("Creating...") : t("Create")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}