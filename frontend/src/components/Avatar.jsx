import { useState } from "react";
import { toAbsoluteUploadUrl } from "../api/uploadApi";

const initials = (name) =>
  String(name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("")
    .toUpperCase() || "–";

/**
 * Photo, or the name's initials when there is no photo or the file is missing
 * (no broken-image icon).
 */
export default function Avatar({ url, name, size = 44, shape = "circle", color = "var(--brand-2)", fit = "cover", width }) {
  // remember which address failed, so a new photo is tried again
  const [failedUrl, setFailedUrl] = useState(null);
  const failed = failedUrl === url;

  const src = url && !failed ? (url.startsWith("blob:") ? url : toAbsoluteUploadUrl(url)) : "";
  const style = {
    width: width || size,
    height: size,
    borderRadius: shape === "circle" ? "50%" : Math.round(size / 5),
    flex: "none",
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    verticalAlign: "middle",
  };

  if (src) {
    return (
      <img
        src={src}
        alt={name ? `${name} photo` : ""}
        loading="lazy"
        onError={() => setFailedUrl(url)}
        style={{ ...style, objectFit: fit, background: fit === "contain" ? "#fff" : undefined, padding: fit === "contain" ? 4 : 0, boxSizing: "border-box", border: "1px solid rgba(var(--brand-rgb), 0.15)" }}
      />
    );
  }
  return (
    <span
      aria-label={name || undefined}
      style={{
        ...style,
        background: `color-mix(in srgb, ${color} 14%, white)`,
        color,
        fontSize: Math.max(11, Math.round(size * 0.36)),
        fontWeight: 600,
      }}
    >
      {initials(name)}
    </span>
  );
}
