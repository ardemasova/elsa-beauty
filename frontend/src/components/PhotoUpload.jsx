import { useMemo, useState } from "react";
import { uploadPhoto } from "../api/uploadApi";
import Avatar from "./Avatar";
import { useT } from "../i18n";

/**
 * props:
 * - entity: "masters" | "clients" | "services" | "items"
 * - name: shown as initials while there is no photo
 * - id: uuid (обязателен)
 * - token: string (обязателен)
 * - currentUrl: string | null  (то, что хранится в БД, например "/uploads/...")
 * - onUploaded: (newUrl: string) => void
 */
export default function PhotoUpload({ entity, id, token, currentUrl, onUploaded, name }) {
  const { t } = useT();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Показываем либо текущую картинку из БД, либо выбранный локальный preview
  const [localPreview, setLocalPreview] = useState("");

  const imgSrc = useMemo(() => localPreview || currentUrl || "", [localPreview, currentUrl]);

  const handlePick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setError("");
    setLoading(true);

    // локальный preview (сразу показать пользователю)
    const preview = URL.createObjectURL(file);
    setLocalPreview(preview);

    try {
      const result = await uploadPhoto(token, entity, id, file);
      // result.photo_url ожидаем "/uploads/..."
      onUploaded?.(result.photo_url);
      // убираем blob preview и показываем уже реальный URL
      setLocalPreview("");
    } catch (err) {
      setError(t(err.message) || t("Upload failed"));
      setLocalPreview("");
    } finally {
      setLoading(false);
      // чтобы можно было выбрать тот же файл повторно
      e.target.value = "";
    }
  };

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        <Avatar url={imgSrc} name={name} size={56} shape="square" {...(entity === "settings" ? { fit: "contain", width: 140 } : {})} />

        <label
          style={{
            display: "inline-flex",
            gap: 8,
            alignItems: "center",
            padding: "10px 14px",
            borderRadius: 8,
            border: "1px solid rgba(var(--brand-rgb), 0.35)",
            cursor: loading ? "not-allowed" : "pointer",
            background: "#fff",
            color: "var(--brand)",
            fontWeight: 500,
            opacity: loading ? 0.7 : 1,
            whiteSpace: "nowrap",
          }}
        >
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handlePick}
            disabled={loading}
            style={{ display: "none" }}
          />
          {loading ? t("Uploading...") : t("Upload photo")}
        </label>
      </div>

      {error && (
        <div role="alert" style={{ background: "#fdf2f6", color: "#8a3456", padding: "10px 12px", borderRadius: 8, fontSize: 14 }}>
          {error}
        </div>
      )}
    </div>
  );
}