import { useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { login } from "../auth/session";
import logo from "../assets/logo.png";
import "./Login.css";
import { useT } from "../i18n";

export default function Login() {
  const { t } = useT();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  const navigate = useNavigate();
  const location = useLocation();
  const expired = new URLSearchParams(location.search).has("expired");
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email.trim(), password);
      navigate(location.state?.from || "/dashboard", { replace: true });
    } catch (err) {
      setError(t(err.message) || t("Login failed. Please try again."));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-container">
      <div className="login-card">
        <div className="login-logo">
          <img src={logo} alt={t("ELSA Beauty")} className="logo-img" />
        </div>

        {error && <div className="error-message">{error}</div>}
        {!error && expired && (
          <div className="error-message">{t("Your session has ended. Please log in again.")}</div>
        )}

        <form onSubmit={handleSubmit} className="login-form compact">
          <div className="form-group compact">
            <label htmlFor="email">{t("Email")}</label>
            <input
              id="email"
              type="email"
              placeholder={t("Enter your email")}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
              autoComplete="email"
            />
          </div>

          <div className="form-group compact">
            <label htmlFor="password">{t("Password")}</label>
            <input
              id="password"
              type="password"
              placeholder={t("Enter your password")}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              disabled={loading}
              autoComplete="current-password"
            />
          </div>

          <button type="submit" disabled={loading} className="login-btn">
            {loading ? t("Logging in...") : t("Login")}
          </button>
        </form>

        <p className="login-footer">© {new Date().getFullYear()} ELSA Beauty. {t("All rights reserved.")}</p>
      </div>
    </div>
  );
}
