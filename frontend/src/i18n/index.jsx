/**
 * Interface languages: English (source), Spanish, Russian.
 *
 *   const { t, lang, locale } = useT();
 *   t("Revenue")                       -> "Ingresos"
 *   t("{n} visits", { n: 3 })          -> "3 visitas"
 *
 * Keys are the English texts themselves, so a missing translation simply
 * shows English. The language is saved per user on the server (PUT
 * /api/auth/language) and in localStorage for the login page.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import en from "./en";
import es from "./es";
import ru from "./ru";

export const LANGUAGES = [
  { code: "en", label: "English", locale: "en-GB" },
  { code: "es", label: "Español", locale: "es-ES" },
  { code: "ru", label: "Русский", locale: "ru-RU" },
];
const DICTS = { en, es, ru };
const API_BASE = import.meta.env.VITE_API_URL || "/api";

function initialLang() {
  try {
    const session = JSON.parse(localStorage.getItem("session") || "null");
    const fromUser = session?.user?.language;
    if (DICTS[fromUser]) return fromUser;
    const saved = localStorage.getItem("lang");
    if (DICTS[saved]) return saved;
  } catch {
    /* storage unavailable */
  }
  const nav = (navigator.language || "en").slice(0, 2);
  return DICTS[nav] ? nav : "en";
}

// For code outside React components (formatters): the current language.
let current = initialLang();
export const getLang = () => current;
export const getLocale = () => LANGUAGES.find((l) => l.code === current)?.locale || "en-GB";

/**
 * Plural forms: a translation may hold several forms separated by "|"
 * ("{n} visit|{n} visits", Russian three: "визит|визита|визитов"); the
 * number comes from vars.count, or else from vars.n.
 */
function pluralForm(lang, n, forms) {
  if (forms.length === 1) return forms[0];
  const abs = Math.abs(n);
  if (lang === "ru" && forms.length >= 3) {
    const d10 = abs % 10;
    const d100 = abs % 100;
    if (d10 === 1 && d100 !== 11) return forms[0];
    if (d10 >= 2 && d10 <= 4 && (d100 < 12 || d100 > 14)) return forms[1];
    return forms[2];
  }
  return abs === 1 ? forms[0] : forms[forms.length - 1];
}

function format(lang, key, vars) {
  let text = DICTS[lang]?.[key] ?? DICTS.en[key] ?? key;
  if (!vars) return text.includes("|") && DICTS[lang]?.[key] ? text.split("|").pop() : text;
  if (text.includes("|")) {
    const raw = vars.count ?? vars.n;
    const n = typeof raw === "number" ? raw : Number(String(raw ?? "").replace(/[^\d-]/g, ""));
    text = pluralForm(lang, Number.isFinite(n) ? n : 0, text.split("|"));
  }
  return text.replace(/\{(\w+)\}/g, (m, k) => (vars[k] ?? m));
}

/** Translate outside components (uses the current language). */
export function translate(key, vars) {
  return format(current, key, vars);
}

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(current);

  // A login (or another tab) may bring the user's saved language.
  useEffect(() => {
    const sync = () => {
      const l = initialLang();
      if (l !== current) {
        current = l;
        setLangState(l);
      }
    };
    window.addEventListener("tokenChanged", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("tokenChanged", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback(async (l) => {
    if (!DICTS[l]) return;
    current = l;
    setLangState(l);
    try {
      localStorage.setItem("lang", l);
      const session = JSON.parse(localStorage.getItem("session") || "null");
      if (session?.user) {
        session.user.language = l;
        localStorage.setItem("session", JSON.stringify(session));
      }
    } catch {
      /* ignore */
    }
    const token = localStorage.getItem("token");
    if (token) {
      await fetch(`${API_BASE}/auth/language`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ language: l }),
      }).catch(() => {});
    }
  }, []);

  const value = useMemo(() => {
    const t = (key, vars) => (key == null ? key : format(lang, key, vars));
    const locale = LANGUAGES.find((l) => l.code === lang)?.locale || "en-GB";
    return { t, lang, locale, setLang };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT() {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useT must be used inside I18nProvider");
  return ctx;
}
