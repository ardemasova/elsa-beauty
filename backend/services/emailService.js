const nodemailer = require('nodemailer');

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

/** Shared frame. Inline styles only: many mail clients drop <style> blocks. */
function layout({ title, preheader, body }) {
  return `<!DOCTYPE html>
<html lang="en">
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
          <p style="margin:6px 0 0;">&copy; ${new Date().getFullYear()} ELSA ERP. All rights reserved.</p>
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

// ---------------------------------------------------------------------------
async function sendDemoAccessEmail(user, tempPassword) {
  const demoUrl = process.env.DEMO_URL || 'https://app.elsaerp.com';
  const body = `
    <h1 style="margin:0 0 12px;font-size:22px;color:${TEAL};">Your demo is ready</h1>
    <p style="margin:0 0 16px;">Hi ${escapeHtml(user.name)},</p>
    <p style="margin:0 0 20px;">Thank you for trying ELSA ERP. Your own demo salon, filled with sample masters, clients, appointments and payments, is active for <strong>14 days</strong>.</p>
    ${field('Login email', user.email)}
    ${field('Password', tempPassword)}
    <p style="margin:24px 0;text-align:center;">${button(demoUrl, 'Open your demo salon', TEAL)}</p>
    <p style="margin:0 0 8px;font-weight:bold;color:${TEAL};">What to try first</p>
    <ul style="margin:0 0 20px;padding-left:18px;color:${INK};">
      <li>The dashboard: click a day or a master and watch the figures follow</li>
      <li>The calendar by master: click an empty slot to book a visit</li>
      <li>Take a payment, print the invoice, issue a refund</li>
      <li>Reports: income, expenses and result, exported to PDF</li>
    </ul>
    <p style="margin:0 0 16px;">Change your password after the first login (menu, Change password).</p>
    <div style="background:#f6eef1;border-radius:10px;padding:18px 20px;margin:24px 0;">
      <p style="margin:0 0 6px;font-weight:bold;color:${INK};">Ready to use ELSA in your salon?</p>
      <p style="margin:0 0 14px;color:${INK};">Choose a plan and we will switch your account over. You can keep your settings, masters and services, or start clean.</p>
      ${button(upgradeUrl(user.email), 'Upgrade to a paid plan')}
    </div>
    <p style="margin:0;color:${MUTED};font-size:14px;">Questions? Write to <a href="mailto:${INFO_EMAIL}" style="color:${TEAL_2};">${INFO_EMAIL}</a>, we usually reply within 24 hours.</p>`;

  await transporter.sendMail({
    from: FROM(),
    to: user.email,
    replyTo: INFO_EMAIL,
    subject: 'Your ELSA ERP demo is ready',
    html: layout({ title: 'Your ELSA ERP demo is ready', preheader: 'Login details for your 14-day demo salon', body }),
    text: `Hi ${user.name},

Your ELSA ERP demo salon is active for 14 days.

Login email: ${user.email}
Password: ${tempPassword}
Open: ${demoUrl}

Ready to use ELSA in your salon? Upgrade: ${upgradeUrl(user.email)}
Questions: ${INFO_EMAIL}`,
  });
  console.log(`Demo email sent to ${user.email}`);
  return true;
}

// ---------------------------------------------------------------------------
const TOPICS = {
  question: 'General question',
  upgrade: 'Upgrade to a paid plan',
  enterprise: 'Enterprise plan',
  demo: 'Demo extension',
  other: 'Other',
};

/** Contact form: one message to us (reply goes to the sender) and a copy to the sender. */
async function sendContactRequest(req) {
  const topic = TOPICS[req.topic] || TOPICS.question;
  const rows = [
    ['Name', req.name],
    ['Email', req.email],
    ['Phone', req.phone],
    ['Company / salon', req.company],
    ['Topic', topic],
    ['Plan', req.plan],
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

  await transporter.sendMail({
    from: FROM(),
    to: req.email,
    replyTo: INFO_EMAIL,
    subject: 'We received your message - ELSA ERP',
    html: layout({
      title: 'We received your message',
      preheader: 'We usually reply within 24 hours',
      body: `<h1 style="margin:0 0 12px;font-size:20px;color:${TEAL};">Thank you, ${escapeHtml(req.name)}</h1>
        <p style="margin:0 0 16px;">We received your message and usually reply within 24 hours on working days.</p>
        <p style="margin:0 0 4px;color:${MUTED};font-size:13px;">Your message (${escapeHtml(topic)}):</p>${message}`,
    }),
    text: `Thank you, ${req.name}. We received your message and usually reply within 24 hours.\n\n${req.message}`,
  });
}

// ---------------------------------------------------------------------------
const longDate = (d) => new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' });

/** The 14 days are over: data kept until deleteOn, upgrade keeps everything. */
async function sendDemoEndedEmail(user, deleteOn) {
  const body = `
    <h1 style="margin:0 0 12px;font-size:22px;color:${TEAL};">Your demo has ended</h1>
    <p style="margin:0 0 16px;">Hi ${escapeHtml(user.name || '')},</p>
    <p style="margin:0 0 16px;">Your 14-day ELSA ERP demo is over. Your demo salon and everything you entered are kept until <strong>${longDate(deleteOn)}</strong>.</p>
    <p style="margin:0 0 20px;">Choose a plan and we will switch your account over, keeping your settings, masters and services. Need a few more days to decide? Ask us to extend the demo.</p>
    <p style="margin:0 0 12px;">${button(upgradeUrl(user.email), 'Upgrade to a paid plan')}</p>
    <p style="margin:0;"><a href="${SITE_URL}/?topic=demo&email=${encodeURIComponent(user.email)}#contact" style="color:${TEAL_2};">Ask for a longer demo</a></p>`;
  await transporter.sendMail({
    from: FROM(),
    to: user.email,
    replyTo: INFO_EMAIL,
    subject: 'Your ELSA ERP demo has ended',
    html: layout({ title: 'Your demo has ended', preheader: `Your data is kept until ${longDate(deleteOn)}`, body }),
    text: `Your 14-day ELSA ERP demo is over. Your demo salon is kept until ${longDate(deleteOn)}.\nUpgrade: ${upgradeUrl(user.email)}\nQuestions: ${INFO_EMAIL}`,
  });
}

/** A few days before the demo salon is deleted. */
async function sendDemoDeletionReminder(user, deleteOn) {
  const body = `
    <h1 style="margin:0 0 12px;font-size:22px;color:${TEAL};">Your demo salon will be deleted on ${longDate(deleteOn)}</h1>
    <p style="margin:0 0 16px;">Hi ${escapeHtml(user.name || '')},</p>
    <p style="margin:0 0 20px;">Your ELSA ERP demo ended a while ago. On ${longDate(deleteOn)} we will delete the demo salon and the login that goes with it. If you would like to keep working with ELSA, upgrade before then and nothing is lost.</p>
    <p style="margin:0;">${button(upgradeUrl(user.email), 'Upgrade to a paid plan')}</p>`;
  await transporter.sendMail({
    from: FROM(),
    to: user.email,
    replyTo: INFO_EMAIL,
    subject: `Your ELSA ERP demo will be deleted on ${longDate(deleteOn)}`,
    html: layout({ title: 'Your demo salon will be deleted', preheader: 'Upgrade to keep your data', body }),
    text: `Your demo salon will be deleted on ${longDate(deleteOn)}. Upgrade: ${upgradeUrl(user.email)}`,
  });
}

module.exports = { sendDemoAccessEmail, sendContactRequest, sendDemoEndedEmail, sendDemoDeletionReminder, TOPICS, upgradeUrl };
