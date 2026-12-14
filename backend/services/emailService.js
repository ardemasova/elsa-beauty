const nodemailer = require('nodemailer');
const { texts } = require('./mailText');

// Namecheap Private Email over SMTP (STARTTLS). In tests and local development
// MAIL_TRANSPORT=json: messages are built but nothing is sent.
const transporter = process.env.MAIL_TRANSPORT === 'json'
  ? nodemailer.createTransport({ jsonTransport: true })
  : nodemailer.createTransport({
  host: process.env.MAIL_HOST || 'mail.privateemail.com',
  port: parseInt(process.env.MAIL_PORT, 10) || 587,
  secure: false, // STARTTLS
  auth: {
    user: process.env.MAIL_USER,
    pass: process.env.MAIL_PASS,
  },
  // SMTP debug logs print message contents (including passwords) - only on request.
  logger: process.env.MAIL_DEBUG === 'true',
  debug: process.env.MAIL_DEBUG === 'true',
});

if (process.env.MAIL_TRANSPORT === 'json') {
  // no-op
} else if (process.env.MAIL_USER && process.env.MAIL_PASS) {
  transporter.verify((error) => {
    if (error) console.error('Email service error:', error.message);
    else console.log('Email service ready');
  });
} else {
  console.warn('MAIL_USER / MAIL_PASS not set: emails will not be sent');
}

// Where people write to us, and where contact-form requests are delivered.
const INFO_EMAIL = process.env.INFO_EMAIL || 'info@elsaerp.com';
const SITE_URL = process.env.SITE_URL || 'https://elsaerp.com';
const FROM = () => `"ELSA ERP" <${process.env.MAIL_USER || INFO_EMAIL}>`;

// Brand colours (same as the app)
const TEAL = '#005067';
const TEAL_2 = '#03839a';
const ROSE = '#b96c86';
const INK = '#374151';
const MUTED = '#6b7280';

function escapeHtml(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Escape, then turn **bold** marks from mailText into <strong>. */
const rich = (s) => escapeHtml(s).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
const plain = (s) => String(s).replace(/\*\*/g, '');

/** Shared frame. Inline styles only: many mail clients drop <style> blocks. */
function layout({ title, preheader, body, tx = texts('en') }) {
  return `<!DOCTYPE html>
<html lang="${tx.lang}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#f3f6f7;font-family:Arial,Helvetica,sans-serif;color:${INK};line-height:1.6;">
  <span style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader || '')}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f6f7;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:${TEAL};padding:28px 32px;">
          <p style="margin:0;color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:0.5px;">ELSA ERP</p>
          <p style="margin:4px 0 0;color:#cfe6ea;font-size:13px;">Beauty Edition</p>
        </td></tr>
        <tr><td style="padding:32px;">
          ${body}
        </td></tr>
        <tr><td style="padding:20px 32px;border-top:1px solid #e5e9eb;color:${MUTED};font-size:12px;">
          <p style="margin:0;">ELSA ERP · <a href="${SITE_URL}" style="color:${TEAL_2};text-decoration:none;">elsaerp.com</a> · <a href="mailto:${INFO_EMAIL}" style="color:${TEAL_2};text-decoration:none;">${INFO_EMAIL}</a></p>
          <p style="margin:6px 0 0;">&copy; ${new Date().getFullYear()} ELSA ERP. ${escapeHtml(tx('footerRights'))}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

const button = (href, label, color = ROSE) =>
  `<a href="${href}" style="display:inline-block;background:${color};color:#ffffff;text-decoration:none;font-weight:bold;padding:13px 28px;border-radius:8px;font-size:15px;">${escapeHtml(label)}</a>`;

const field = (label, value) => `
  <p style="margin:0 0 4px;color:${MUTED};font-size:12px;">${escapeHtml(label)}</p>
  <p style="margin:0 0 16px;font-family:'Courier New',monospace;font-size:16px;font-weight:bold;color:${TEAL};background:#f3f6f7;padding:10px 12px;border-radius:6px;word-break:break-all;">${escapeHtml(value)}</p>`;

/** Link to the contact form on the landing page, with the plan pre-selected. */
const upgradeUrl = (email, plan = 'pro') =>
  `${SITE_URL}/?topic=upgrade&plan=${encodeURIComponent(plan)}&email=${encodeURIComponent(email)}#contact`;

const infoLink = `<a href="mailto:${INFO_EMAIL}" style="color:${TEAL_2};">${INFO_EMAIL}</a>`;

// ---------------------------------------------------------------------------
/** user: { email, name, language } */
async function sendDemoAccessEmail(user, tempPassword) {
  const tx = texts(user.language);
  const demoUrl = process.env.DEMO_URL || 'https://app.elsaerp.com';
  const body = `
    <h1 style="margin:0 0 12px;font-size:22px;color:${TEAL};">${escapeHtml(tx('accessTitle'))}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(tx('hi', { name: user.name }))}</p>
    <p style="margin:0 0 20px;">${rich(tx('accessIntro'))}</p>
    ${field(tx('loginEmail'), user.email)}
    ${field(tx('password'), tempPassword)}
    <p style="margin:24px 0;text-align:center;">${button(demoUrl, tx('openDemo'), TEAL)}</p>
    <p style="margin:0 0 8px;font-weight:bold;color:${TEAL};">${escapeHtml(tx('tryFirst'))}</p>
    <ul style="margin:0 0 20px;padding-left:18px;color:${INK};">
      ${['try1', 'try2', 'try3', 'try4'].map((k) => `<li>${escapeHtml(tx(k))}</li>`).join('\n      ')}
    </ul>
    <p style="margin:0 0 16px;">${escapeHtml(tx('changePassword'))}</p>
    <div style="background:#f6eef1;border-radius:10px;padding:18px 20px;margin:24px 0;">
      <p style="margin:0 0 6px;font-weight:bold;color:${INK};">${escapeHtml(tx('readyTitle'))}</p>
      <p style="margin:0 0 14px;color:${INK};">${escapeHtml(tx('readyText'))}</p>
      ${button(upgradeUrl(user.email), tx('upgradeButton'))}
    </div>
    <p style="margin:0;color:${MUTED};font-size:14px;">${escapeHtml(tx('questions', { email: '%EMAIL%' })).replace('%EMAIL%', infoLink)}</p>`;

  await transporter.sendMail({
    from: FROM(),
    to: user.email,
    replyTo: INFO_EMAIL,
    subject: tx('accessSubject'),
    html: layout({ title: tx('accessSubject'), preheader: tx('accessPreheader'), body, tx }),
    text: `${tx('hi', { name: user.name })}

${tx('accessTextActive')}

${tx('loginEmail')}: ${user.email}
${tx('password')}: ${tempPassword}
${tx('open')}: ${demoUrl}

${tx('readyTitle')} ${tx('upgrade')}: ${upgradeUrl(user.email)}
${tx('questionsShort')}: ${INFO_EMAIL}`,
  });
  console.log(`Demo email sent to ${user.email}`);
  return true;
}

// ---------------------------------------------------------------------------
// Topic names for the message we receive (always English).
const TOPICS = {
  question: 'General question',
  upgrade: 'Upgrade to a paid plan',
  enterprise: 'Enterprise plan',
  demo: 'Demo extension',
  other: 'Other',
};

/**
 * Contact form: one message to us (in English, reply goes to the sender) and a
 * copy to the sender in their language (req.language).
 */
async function sendContactRequest(req) {
  const topic = TOPICS[req.topic] || TOPICS.question;
  const rows = [
    ['Name', req.name],
    ['Email', req.email],
    ['Phone', req.phone],
    ['Company / salon', req.company],
    ['Topic', topic],
    ['Plan', req.plan],
    ['Language', req.language],
  ].filter(([, v]) => v);

  const table = rows
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:${MUTED};vertical-align:top;">${escapeHtml(k)}</td><td style="padding:4px 0;">${escapeHtml(v)}</td></tr>`)
    .join('');
  const message = `<p style="margin:16px 0 0;white-space:pre-wrap;background:#f3f6f7;padding:14px 16px;border-radius:8px;">${escapeHtml(req.message)}</p>`;

  await transporter.sendMail({
    from: FROM(),
    to: INFO_EMAIL,
    replyTo: `"${String(req.name).replace(/["\r\n]/g, '')}" <${req.email}>`,
    subject: `[elsaerp.com] ${topic}: ${req.name}`,
    html: layout({ title: topic, preheader: req.message.slice(0, 120), body: `<h1 style="margin:0 0 12px;font-size:20px;color:${TEAL};">${escapeHtml(topic)}</h1><table role="presentation">${table}</table>${message}` }),
    text: `${rows.map(([k, v]) => `${k}: ${v}`).join('\n')}\n\n${req.message}`,
  });

  const tx = texts(req.language);
  await transporter.sendMail({
    from: FROM(),
    to: req.email,
    replyTo: INFO_EMAIL,
    subject: tx('contactSubject'),
    html: layout({
      title: tx('contactTitle'),
      preheader: tx('contactPreheader'),
      tx,
      body: `<h1 style="margin:0 0 12px;font-size:20px;color:${TEAL};">${escapeHtml(tx('contactThanks', { name: req.name }))}</h1>
        <p style="margin:0 0 16px;">${escapeHtml(tx('contactText'))}</p>
        <p style="margin:0 0 4px;color:${MUTED};font-size:13px;">${escapeHtml(tx('contactYours', { topic: tx.topic(req.topic) }))}</p>${message}`,
    }),
    text: `${tx('contactThanks', { name: req.name })}. ${tx('contactText')}\n\n${req.message}`,
  });
}

// ---------------------------------------------------------------------------
const longDate = (d, tx) => new Date(d).toLocaleDateString(tx.locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });

/** The 14 days are over: data kept until deleteOn, upgrade keeps everything. user: { email, name, language } */
async function sendDemoEndedEmail(user, deleteOn) {
  const tx = texts(user.language);
  const date = longDate(deleteOn, tx);
  const body = `
    <h1 style="margin:0 0 12px;font-size:22px;color:${TEAL};">${escapeHtml(tx('endedTitle'))}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(tx('hi', { name: user.name || '' }))}</p>
    <p style="margin:0 0 16px;">${rich(tx('endedIntro', { date }))}</p>
    <p style="margin:0 0 20px;">${escapeHtml(tx('endedChoose'))}</p>
    <p style="margin:0 0 12px;">${button(upgradeUrl(user.email), tx('upgradeButton'))}</p>
    <p style="margin:0;"><a href="${SITE_URL}/?topic=demo&email=${encodeURIComponent(user.email)}#contact" style="color:${TEAL_2};">${escapeHtml(tx('longerDemo'))}</a></p>`;
  await transporter.sendMail({
    from: FROM(),
    to: user.email,
    replyTo: INFO_EMAIL,
    subject: tx('endedSubject'),
    html: layout({ title: tx('endedTitle'), preheader: tx('endedPreheader', { date }), body, tx }),
    text: `${plain(tx('endedIntro', { date }))}\n${tx('upgrade')}: ${upgradeUrl(user.email)}\n${tx('questionsShort')}: ${INFO_EMAIL}`,
  });
}

/** A few days before the demo salon is deleted. */
async function sendDemoDeletionReminder(user, deleteOn) {
  const tx = texts(user.language);
  const date = longDate(deleteOn, tx);
  const body = `
    <h1 style="margin:0 0 12px;font-size:22px;color:${TEAL};">${escapeHtml(tx('deleteTitle', { date }))}</h1>
    <p style="margin:0 0 16px;">${escapeHtml(tx('hi', { name: user.name || '' }))}</p>
    <p style="margin:0 0 20px;">${escapeHtml(tx('deleteIntro', { date }))}</p>
    <p style="margin:0;">${button(upgradeUrl(user.email), tx('upgradeButton'))}</p>`;
  await transporter.sendMail({
    from: FROM(),
    to: user.email,
    replyTo: INFO_EMAIL,
    subject: tx('deleteSubject', { date }),
    html: layout({ title: tx('deleteTitle', { date }), preheader: tx('deletePreheader'), body, tx }),
    text: `${tx('deleteIntro', { date })}\n${tx('upgrade')}: ${upgradeUrl(user.email)}`,
  });
}

module.exports = { sendDemoAccessEmail, sendContactRequest, sendDemoEndedEmail, sendDemoDeletionReminder, TOPICS, upgradeUrl };
