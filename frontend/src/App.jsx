import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect, useState } from "react";
import ProtectedRoute from "./components/ProtectedRoute";
import Navbar from "./components/Navbar";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Appointments from "./pages/Appointments";
import Masters from "./pages/Masters";
import Services from "./pages/Services";
import Clients from "./pages/Clients";
import Users from "./pages/Users";
import Payments from "./pages/Payments";
import Settings from "./pages/Settings";
// Charts are heavy: the Reports screen is loaded only when opened.
const Reports = lazy(() => import("./pages/Reports"));
import AiAssistant from "./pages/AIAssistant";
import Invoice from "./pages/Invoice";
import { DemoBanner, DemoEndedGate } from "./components/DemoStatus";
import { loadBranding } from "./branding";
import { translate, useT } from "./i18n";
import "./App.css";

function App() {
  const [isAuth, setIsAuth] = useState(!!localStorage.getItem("token"));
  const [isNavbarCollapsed, setIsNavbarCollapsed] = useState(false);
  const { lang } = useT();

  // the branch's palette and logo (again after switching branch)
  useEffect(() => {
    if (isAuth) loadBranding();
    const on = () => localStorage.getItem("token") && loadBranding();
    window.addEventListener("tokenChanged", on);
    return () => window.removeEventListener("tokenChanged", on);
  }, [isAuth]);

  useEffect(() => {
    const handleTokenChange = () => {
      setIsAuth(!!localStorage.getItem("token"));
    };

    window.addEventListener("tokenChanged", handleTokenChange);
    return () => window.removeEventListener("tokenChanged", handleTokenChange);
  }, []);

  return (
    <Router>
      <DemoEndedGate>
      {isAuth && (
        <Navbar onCollapsedChange={(collapsed) => setIsNavbarCollapsed(collapsed)} />
      )}

      <main className={`${isAuth ? "main-with-navbar" : ""} ${isAuth && isNavbarCollapsed ? "navbar-collapsed" : ""}`}>
        {isAuth && <DemoBanner />}
        {/* key: a language change redraws every page in the new language */}
        <Routes key={lang}>
          <Route path="/login" element={<Login />} />

          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />

          <Route
            path="/appointments"
            element={
              <ProtectedRoute>
                <Appointments />
              </ProtectedRoute>
            }
          />

          <Route
            path="/payments"
            element={
              <ProtectedRoute>
                <Payments />
              </ProtectedRoute>
            }
          />

          <Route
            path="/invoices/:paymentId"
            element={
              <ProtectedRoute>
                <Invoice />
              </ProtectedRoute>
            }
          />

          <Route
            path="/clients"
            element={
              <ProtectedRoute>
                <Clients />
              </ProtectedRoute>
            }
          />

          <Route
            path="/masters"
            element={
              <ProtectedRoute adminOnly>
                <Masters />
              </ProtectedRoute>
            }
          />

          <Route
            path="/services"
            element={
              <ProtectedRoute>
                <Services />
              </ProtectedRoute>
            }
          />

          <Route
            path="/users"
            element={
              <ProtectedRoute adminOnly>
                <Users />
              </ProtectedRoute>
            }
          />

          <Route
            path="/reports"
            element={
              <ProtectedRoute>
                <Suspense fallback={<div style={{ padding: 32, color: "#6b7280" }}>{translate("Loading…")}</div>}>
                  <Reports />
                </Suspense>
              </ProtectedRoute>
            }
          />

          <Route path="/reports/masters" element={<Navigate to="/reports" replace />} />

          <Route
            path="/ai-assistant"
            element={
              <ProtectedRoute adminOnly>
                <AiAssistant />
              </ProtectedRoute>
            }
          />

          <Route
            path="/settings"
            element={
              <ProtectedRoute adminOnly>
                <Settings />
              </ProtectedRoute>
            }
          />

          <Route path="/" element={<Navigate to={isAuth ? "/dashboard" : "/login"} replace />} />
          <Route path="*" element={<Navigate to={isAuth ? "/dashboard" : "/login"} replace />} />
        </Routes>
      </main>
      </DemoEndedGate>
    </Router>
  );
}

export default App;