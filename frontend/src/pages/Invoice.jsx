import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getInvoiceData, getCompanySettings } from "../api/invoiceApi";
import { toAbsoluteUploadUrl } from "../api/uploadApi";
import "./Invoice.css";
import { money } from "./reports/format";
import { useT } from "../i18n";

export default function Invoice() {
  const { t } = useT();
  const { paymentId } = useParams();
  const navigate = useNavigate();
  const token = localStorage.getItem("token");

  const [invoice, setInvoice] = useState(null);
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    loadInvoiceData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paymentId, token]);

  const loadInvoiceData = async () => {
    try {
      const [invoiceData, companyData] = await Promise.all([getInvoiceData(paymentId, token), getCompanySettings(token)]);
      setInvoice(invoiceData);
      setCompany(companyData);
      setError("");
    } catch (err) {
      console.error("Failed to load invoice:", err);
      setError(t(err.message) || t("Failed to load invoice"));
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => window.print();
  const handleBack = () => navigate("/payments");

  if (loading) return <div className="invoice-loading">{t("Loading invoice...")}</div>;

  if (error) {
    return (
      <div className="invoice-error">
        <p>{error}</p>
        <button onClick={handleBack}>{t("Back to Payments")}</button>
      </div>
    );
  }

  if (!invoice || !company) {
    return (
      <div className="invoice-error">
        <p>{t("Invoice not found")}</p>
        <button onClick={handleBack}>{t("Back to Payments")}</button>
      </div>
    );
  }

  // === UPDATED: get expense from invoice ===
  const { payment, partner, appointment, item, expense } = invoice;
  // A partial credit note returns no units: show it as one line for the
  // refunded amount instead of a misleading price per unit.
  const partialCredit =
    payment?.document_type === "credit_note" &&
    payment.refund_of_amount != null &&
    Math.abs(Math.abs(Number(payment.amount)) - Number(payment.refund_of_amount)) > 0.005;
  const qty = partialCredit ? 1 : Number(payment?.qty || 1);

  // payment.amount is TOTAL incl VAT (per your Payments form label)
  const totalInclVat = Number(payment?.amount || 0);

  const vatPercent = payment?.vat_percent != null ? Number(payment.vat_percent) : 0;
  // VAT contained in a VAT-inclusive total: total * rate / (100 + rate)
  // (121 EUR at 21% -> 21 EUR VAT, 100 EUR base). The server stores the same
  // split; use it when available so the document matches the books exactly.
  const vatAmount = Number.isFinite(payment?.vat_amount)
    ? payment.vat_amount
    : Math.round(((totalInclVat * vatPercent) / (100 + vatPercent)) * 100) / 100;

  // Unit price ex VAT, for expenses just the total
  const subtotalExVat = Math.round((totalInclVat - vatAmount) * 100) / 100;
  const unitPriceExVat = qty !== 0 ? subtotalExVat / qty : subtotalExVat;

  // description resolved from appointment/item/expense
  let description = t("Payment");
  if (appointment) {
    description = appointment.service_name || t("Service");
  } else if (item) {
    description = item.name || t("Item");
  } else if (expense) {
    description = expense.name || t("Expense");
  }

  const formatMoney = (n) => money(n);
  const isCredit = payment.document_type === "credit_note";
  const docTitle = isCredit ? "CREDIT NOTE" : payment.type === "incoming" ? t("INVOICE") : t("PAYMENT");
  const docNumber = payment.document_number || String(payment.id).substring(0, 8).toUpperCase();

  return (
    <div className="invoice-container">
      <div className="invoice-toolbar">
        <button className="btn-secondary" onClick={handleBack}>
          ← {t("Back")}
        </button>
        <button className="btn-primary" onClick={handlePrint}>
           {t("Print")}
        </button>
      </div>

      <div className="invoice-wrapper">
        <div className="invoice">
          {/* Header */}
          <div className="invoice-header">
            <div className="company-info">
              {company.logo_url && (
                <img className="company-logo" src={toAbsoluteUploadUrl(company.logo_url)} alt={company.name || "Logo"} />
              )}
              <h1 className="company-name">{company.name}</h1>
              {company.address && <p className="company-address">{company.address}</p>}
              {company.phone && <p className="company-phone">{company.phone}</p>}
              {company.email && <p className="company-email">{company.email}</p>}
              {company.vat_number && <p className="company-vat">{t("VAT")}: {company.vat_number}</p>}
            </div>

            <div className="invoice-meta">
              <h2>{docTitle}</h2>
              <p>
                <strong>{isCredit ? t("Credit note no.:") : t("Invoice no.:")}</strong> {docNumber}
              </p>
              {isCredit && payment.refund_of_number && (
                <p>
                  <strong>{t("Corrects invoice:")}</strong> {payment.refund_of_number}
                </p>
              )}
              {isCredit && payment.refund_of_date && (
                <p>
                  <strong>{t("Invoice date:")}</strong> {new Date(payment.refund_of_date).toLocaleDateString("es-ES")}
                </p>
              )}
              <p>
                <strong>{t("Date:")}</strong> {new Date(payment.paid_at).toLocaleDateString("es-ES")}
              </p>
            </div>
          </div>

          {/* Bill To */}
          <div className="invoice-section">
            <div className="bill-to">
              <h3>{isCredit ? t("Refund to") : t("Bill To")}</h3>
              <p className="partner-name">{partner.name}</p>
              {partner.vat_number && <p>NIF: {partner.vat_number}</p>}
              {partner.address && <p>{partner.address}</p>}
              {partner.phone && <p>{partner.phone}</p>}
              {partner.email && <p>{partner.email}</p>}
            </div>

            <div className="invoice-details">
              <div className="detail-item">
                <span>{isCredit ? t("Issue date:") : t("Invoice Date:")}</span>
                <strong>{new Date(payment.paid_at).toLocaleDateString("es-ES")}</strong>
              </div>

              {/* Appointment block */}
              {appointment && (
                <>
                  <div className="detail-item">
                    <span>{t("Service Date:")}</span>
                    <strong>{new Date(appointment.start_time).toLocaleDateString("es-ES")}</strong>
                  </div>
                  <div className="detail-item">
                    <span>{t("Master:")}</span>
                    <strong>{appointment.master_name}</strong>
                  </div>
                </>
              )}

              <div className="detail-item">
                <span>{t("Payment Method:")}</span>
                <strong className="capitalize">{payment.method ? t(payment.method[0].toUpperCase() + payment.method.slice(1)) : ""}</strong>
              </div>

              <div className="detail-item">
                <span>{t("VAT %:")}</span>
                <strong>{Number.isFinite(vatPercent) ? `${vatPercent}%` : "0%"}</strong>
              </div>
            </div>
          </div>

          {/* Items Table */}
          <div className="invoice-section">
            <table className="invoice-table">
              <thead>
                <tr>
                  <th>{t("Description")}</th>
                  <th>{t("Qty")}</th>
                  <th>{t("Unit Price")}</th>
                  <th>{t("VAT")}</th>
                  <th>{t("Amount")}</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    {isCredit ? `Refund: ${description}` : description}
                    {isCredit && payment.reason && <div className="invoice-reason">{t("Reason")}: {payment.reason}</div>}
                  </td>
                  <td className="text-center">{qty}</td>
                  <td className="text-right">{formatMoney(unitPriceExVat)}</td>
                  <td className="text-right">
                    {vatPercent ? `${vatPercent}% (${formatMoney(vatAmount)})` : formatMoney(0)}
                  </td>
                  <td className="text-right">
                    <strong>{formatMoney(totalInclVat)}</strong>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Totals */}
          <div className="invoice-section">
            <div className="invoice-totals">
              <div className="total-row">
                <span>{t("Subtotal (ex VAT):")}</span>
                <strong>{formatMoney(subtotalExVat)}</strong>
              </div>

              <div className="total-row">
                <span>{t("VAT")} ({Number.isFinite(vatPercent) ? `${vatPercent}%` : "0%"}):</span>
                <strong>{formatMoney(vatAmount)}</strong>
              </div>

              <div className="total-row total">
                <span>{isCredit ? t("Total refunded (incl VAT):") : t("Total (incl VAT):")}</span>
                <strong>{formatMoney(totalInclVat)}</strong>
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="invoice-footer">
            {isCredit ? (
              <p className="footer-note">
                {t("Credit note issued on {date} correcting invoice {doc}.", { date: new Date(payment.paid_at).toLocaleDateString("es-ES"), doc: payment.refund_of_number })}
              </p>
            ) : (
              <>
                <p>{t("Thank you for your business!")}</p>
                <p className="footer-note">{t("Payment was received on {date}", { date: new Date(payment.paid_at).toLocaleDateString("es-ES") })}</p>
                {payment.refunded > 0 && (
                  <p className="footer-note">{t("Refunded by credit note")}: {formatMoney(payment.refunded)}</p>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}