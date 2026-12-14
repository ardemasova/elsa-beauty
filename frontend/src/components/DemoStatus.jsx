import { useEffect, useState } from "react";
import { getSession, clearSession, reloadSession } from "../auth/session";
import { useT } from "../i18n";
import "./DemoStatus.css";

const SITE = "https://elsaerp.com";
const DAY = 86400000;

function useDemo() {
  const [account, setAccount] = useState(() => getSession()?.account || null);
  const [expired, setExpired] = useState(() => Boolean(getSession()?.account?.demoExpired));
  useEffect(() => {
    const onToken = () => setAccount(getSession()?.account || null);
    const onExpired = () => setExpired(true);
    window.addEventListener("tokenChanged", onToken);
    window.addEventListener("demoExpired", onExpired);
    // fresh dates after the page was left open, or a demo extended meanwhile
    reloadSession()
      .then((s) => {
        if (!s) return;
        setAccount(s.account);
        setExpired(Boolean(s.account?.demoExpired));
      })
      .catch(() => {});
    return () => {
      window.removeEventListener("tokenChanged", onToken);
      window.removeEventListener("demoExpired", onExpired);
    };
  }, []);
  return { account, expired };
}

const upgradeLink = (topic) => {
  const email = getSession()?.user?.email || "";
  return `${SITE}/?topic=${topic}&plan=pro&email=${encodeURIComponent(email)}#contact`;
};

/** Thin bar at the top of every page while the demo runs. */
export function DemoBanner() {
  const { t } = useT();
  const { account, expired } = useDemo();
  const [now] = useState(() => Date.now());
  if (!account?.isDemo || expired || !account.demoExpiresAt) return null;
  const left = Math.max(0, Math.ceil((new Date(account.demoExpiresAt) - now) / DAY));
  return (
    <div className={`demo-banner ${left <= 3 ? "is-soon" : ""}`} role="status">
      <span>
        {left === 0
          ? t("Demo: last day")
          : left === 1
            ? t("Demo: 1 day left")
            : t("Demo: {n} days left", { n: left })}
      </span>
      <a href={upgradeLink("upgrade")} target="_blank" rel="noreferrer">{t("Upgrade")}</a>
    </div>
  );
}

/** Replaces the app once the demo has ended: data stays, access stops. */
export function DemoEndedGate({ children }) {
  const { t, locale } = useT();
  const { account, expired } = useDemo();
  if (!expired) return children;
  const deleteOn = account?.demoExpiresAt ? new Date(new Date(account.demoExpiresAt).getTime() + 30 * DAY) : null;
  return (
    <div className="demo-ended">
      <div className="demo-ended__card">
        <h1>{t("Your demo has ended")}</h1>
        <p>{t("Thank you for trying ELSA. Your demo salon and everything you entered are kept, but can no longer be opened.")}</p>
        {deleteOn && (
          <p>
            {t("Upgrade before {date} and nothing is lost; after that date the demo salon is deleted.", {
              date: deleteOn.toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }),
            })}
          </p>
        )}
        <div className="demo-ended__actions">
          <a className="demo-ended__primary" href={upgradeLink("upgrade")} target="_blank" rel="noreferrer">{t("Upgrade to a paid plan")}</a>
          <a className="demo-ended__secondary" href={upgradeLink("demo")} target="_blank" rel="noreferrer">{t("Ask for a longer demo")}</a>
        </div>
        <button
          type="button"
          className="demo-ended__logout"
          onClick={() => {
            clearSession();
            window.location.assign("/login");
          }}
        >
          {t("Log out")}
        </button>
      </div>
    </div>
  );
}
