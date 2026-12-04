import { useState, useEffect, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import ReportAnalysis from "../components/ai/ReportAnalysis";
import AdminAssistant from "../components/ai/AdminAssistant";
import ScheduleInsights from "../components/ai/ScheduleInsights";
import aiIcon from "../assets/icons/AIicon.png";
import { getSession } from "../auth/session";
import "./AIAssistant.css";
import { useT } from "../i18n";

function decodeToken(token) {
  if (!token) return null;
  try {
    return JSON.parse(atob(token.split(".")[1]));
  } catch {
    return null;
  }
}

export default function AIAssistant() {
  const { t } = useT();
  const navigate = useNavigate();
  const token = localStorage.getItem("token");
  const tokenPayload = useMemo(() => decodeToken(token), [token]);
  const isAdmin = tokenPayload?.role === "admin";

  // не-админу таб admin-assistant недоступен => дефолт на report-analysis
  const [activeTab, setActiveTab] = useState("report-analysis");

  useEffect(() => {
    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    // если вдруг в состоянии оказался admin-assistant у не-админа — возвращаем на доступный
    if (!isAdmin && activeTab === "admin-assistant") {
      setActiveTab("report-analysis");
    }
  }, [token, navigate, isAdmin, activeTab]);

  const features = getSession()?.features;
  if (Array.isArray(features) && !features.includes("ai_basic")) {
    return (
      <div className="ai-assistant-container">
        <div className="ai-upgrade">
          <h1>{t("AI Assistant")}</h1>
          <p>{t("The AI assistant is part of the Pro and Enterprise plans. It summarises your figures in plain language, explains what changed and answers questions about your salon.")}</p>
          <a className="ai-upgrade__btn" href="https://elsaerp.com/?topic=upgrade&plan=pro#contact" target="_blank" rel="noreferrer">{t("Ask to switch to Pro")}</a>
        </div>
      </div>
    );
  }

  return (
    <div className="ai-assistant-container">
      {/* Header with background image like other pages */}
      <div className="ai-header">
        <div className="ai-header-left">
          <img className="ai-icon-img" src={aiIcon} alt={t("AI")} />
          <div className="ai-title-section">
            <h1>{t("AI Assistant")}</h1>
            <p className="ai-subtitle">{t("Get intelligent insights about your business using AI analysis")}</p>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="ai-tabs">
        <button
          className={`tab ${activeTab === "report-analysis" ? "active" : ""}`}
          onClick={() => setActiveTab("report-analysis")}
          type="button"
        >
           <span className="tab-label">{t("Report Analysis")}</span>
        </button>

        {isAdmin && (
          <button
            className={`tab ${activeTab === "admin-assistant" ? "active" : ""}`}
            onClick={() => setActiveTab("admin-assistant")}
            type="button"
          >
             <span className="tab-label">{t("Admin Assistant")}</span>
          </button>
        )}

        <button
          className={`tab ${activeTab === "schedule-insights" ? "active" : ""}`}
          onClick={() => setActiveTab("schedule-insights")}
          type="button"
        >
           <span className="tab-label">{t("Schedule Insights")}</span>
        </button>
      </div>

      <div className="ai-content">
        {activeTab === "report-analysis" && <ReportAnalysis token={token} />}
        {isAdmin && activeTab === "admin-assistant" && <AdminAssistant token={token} />}
        {activeTab === "schedule-insights" && <ScheduleInsights token={token} />}
      </div>
    </div>
  );
}