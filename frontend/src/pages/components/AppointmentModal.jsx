import { useMemo, useState } from "react";
import { updateAppointment, deleteAppointment } from "../../api/api";
import "./AppointmentModal.css";
import { useT, getLocale } from "../../i18n";

function decodeToken(token) {
  if (!token) return null;
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return null;
  }
}

export default function AppointmentModal({ event, onClose, onUpdate }) {
  const { t } = useT();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editStatus, setEditStatus] = useState(event.extendedProps.status);

  const token = localStorage.getItem("token");
  const tokenPayload = useMemo(() => decodeToken(token), [token]);
  const isAdmin = tokenPayload?.role === "admin";
  const isMaster = tokenPayload?.role === "master";

  const data = event.extendedProps;
  const startTime = new Date(event.start);
  const endTime = new Date(event.end);

  const price = parseFloat(data.servicePrice) || 0;

  const handleDelete = async () => {
    if (!window.confirm(t("Delete this appointment?"))) return;

    setLoading(true);
    setError("");

    try {
      await deleteAppointment(token, event.id);
      onUpdate();
      onClose();
    } catch (err) {
      setError(t(err.message) || t("Failed to delete appointment"));
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async () => {
    setLoading(true);
    setError("");

    try {
      await updateAppointment(token, event.id, {
        master_id: data.originalData.master_id,
        client_id: data.originalData.client_id,
        service_id: data.originalData.service_id,
        start_time: data.originalData.start_time,
        status: editStatus,
      });
      onUpdate();
      setIsEditing(false);
    } catch (err) {
      setError(t(err.message) || t("Failed to update appointment"));
    } finally {
      setLoading(false);
    }
  };

  // Optional: if you want to restrict deleting for masters, uncomment:
  // const canDelete = isAdmin; // only admin can delete
  const canDelete = isAdmin || isMaster;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="appointment-modal" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>
          ×
        </button>

        <div className="appointment-header">
          <h2>{data.serviceName}</h2>
          <span className={`status-badge status-${data.status}`}>{data.status}</span>
        </div>

        <div className="appointment-body">
          <div className="info-section">
            <h3 className="section-title">{t("Details")}</h3>

            <div className="info-row">
              <span className="info-label">{t("Master:")}</span>
              <span className="info-value">{data.masterName}</span>
            </div>

            <div className="info-row">
              <span className="info-label">{t("Client:")}</span>
              <span className="info-value">{data.clientName}</span>
            </div>

            <div className="info-row">
              <span className="info-label">{t("Service:")}</span>
              <span className="info-value">{data.serviceName}</span>
            </div>

            <div className="info-row">
              <span className="info-label">{t("Start Time:")}</span>
              <span className="info-value">
                {startTime.toLocaleString(getLocale(), {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>

            <div className="info-row">
              <span className="info-label">{t("End Time:")}</span>
              <span className="info-value">
                {endTime.toLocaleString(getLocale(), {
                  weekday: "short",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
            </div>

            <div className="info-row">
              <span className="info-label">{t("Duration:")}</span>
              <span className="info-value">{Math.round((endTime - startTime) / 60000)} min</span>
            </div>

            <div className="info-row">
              <span className="info-label">{t("Price:")}</span>
              <span className="info-value price">${price.toFixed(2)}</span>
            </div>
          </div>

          {error && <p className="error-message">{error}</p>}

          {isEditing ? (
            <div className="info-section">
              <h3 className="section-title">{t("Edit Status")}</h3>

              <div className="form-group">
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value)}
                  disabled={loading}
                  className="status-select"
                >
                  <option value="planned">{t("Planned")}</option>
                  <option value="completed">{t("Completed")}</option>
                  <option value="cancelled">{t("Cancelled")}</option>
                </select>
              </div>

              <div className="modal-actions">
                <button className="btn-save" onClick={handleStatusUpdate} disabled={loading}>
                  {loading ? t("Saving...") : t("Save Status")}
                </button>
                <button
                  className="btn-cancel"
                  onClick={() => {
                    setIsEditing(false);
                    setEditStatus(data.status);
                  }}
                  disabled={loading}
                >
                  {t("Cancel")}
                </button>
              </div>
            </div>
          ) : (
            <div className="modal-actions">
              <button className="btn-edit" onClick={() => setIsEditing(true)} disabled={loading}>
                {t("Edit Status")}
              </button>

              {canDelete && (
                <button className="btn-delete" onClick={handleDelete} disabled={loading}>
                  {loading ? t("Deleting...") : t("Delete")}
                </button>
              )}

              <button className="btn-close" onClick={onClose}>
                {t("Close")}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}