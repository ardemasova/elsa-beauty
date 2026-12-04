/**
 * The branch's look: colour palette (data-theme on <html>, see App.css) and
 * logo. Kept in localStorage so the page paints in the right colours before
 * the server answers.
 */
const API_BASE = import.meta.env.VITE_API_URL || "/api";
const KEY = "branding";

export const PALETTES = [
  { id: "teal", name: "Teal & rose", colors: ["#005067", "#03839a", "#b96c86"] },
  { id: "plum", name: "Plum & copper", colors: ["#4a2c4f", "#7d4f83", "#c27a4e"] },
  { id: "forest", name: "Forest & clay", colors: ["#23463a", "#3d7a5f", "#b8694f"] },
  { id: "night", name: "Night & gold", colors: ["#1f2a44", "#44608f", "#a8823c"] },
  { id: "blush", name: "Berry & lagoon", colors: ["#6e3346", "#a14f69", "#2f7781"] },
];

export function getBranding() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "null") || { theme: "teal", logo_url: null };
  } catch {
    return { theme: "teal", logo_url: null };
  }
}

export function applyBranding(b) {
  const branding = { theme: b?.theme || "teal", logo_url: b?.logo_url || null };
  const root = document.documentElement;
  if (branding.theme === "teal") delete root.dataset.theme;
  else root.dataset.theme = branding.theme;
  try {
    localStorage.setItem(KEY, JSON.stringify(branding));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new CustomEvent("brandingChanged", { detail: branding }));
}

/** Reads the current branch's palette and logo from the server. */
export async function loadBranding() {
  const token = localStorage.getItem("token");
  if (!token) return applyBranding(null);
  try {
    const res = await fetch(`${API_BASE}/settings/company`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const s = await res.json();
    applyBranding({ theme: s.theme, logo_url: s.logo_url });
  } catch {
    /* keep what we have */
  }
}

// paint immediately on page load
applyBranding(getBranding());
