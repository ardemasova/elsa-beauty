/**
 * POST /api/contact  { name, email, message, phone?, company?, topic?, plan?, website? }
 *
 * The contact form on elsaerp.com. The request is emailed to INFO_EMAIL
 * (info@elsaerp.com) with Reply-To set to the sender, and the sender gets a
 * copy. Nothing is stored. "website" is a hidden field people never fill in:
 * if it has a value the request came from a bot and is quietly dropped.
 */
const express = require("express");
const { sendContactRequest, TOPICS } = require("../services/emailService");
const { pickLanguage } = require("../services/mailText");

const router = express.Router();
const PLANS = ["standard", "pro", "enterprise"];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const clean = (v, max) => String(v ?? "").replace(/\r\n?/g, "\n").trim().slice(0, max);
const oneLine = (v, max) => clean(v, max).replace(/\s+/g, " ");

router.post("/", async (req, res) => {
  const b = req.body || {};
  if (clean(b.website, 200)) return res.json({ success: true, message: "Thank you! We will get back to you soon." });

  const data = {
    name: oneLine(b.name, 100),
    email: oneLine(b.email, 254).toLowerCase(),
    phone: oneLine(b.phone, 30),
    company: oneLine(b.company, 120),
    topic: TOPICS[b.topic] ? b.topic : "question",
    plan: PLANS.includes(b.plan) ? b.plan : "",
    message: clean(b.message, 3000),
    language: pickLanguage(b.language, req.get("accept-language")),
  };
  if (data.name.length < 2) return res.status(400).json({ success: false, message: "Please enter your name" });
  if (!EMAIL_RE.test(data.email)) return res.status(400).json({ success: false, message: "Please enter a valid email" });
  if (data.message.length < 5) return res.status(400).json({ success: false, message: "Please write a few words about your request" });

  try {
    await sendContactRequest(data);
  } catch (err) {
    console.error("Contact form email failed:", err.message);
    return res.status(502).json({
      success: false,
      message: "Your message could not be sent. Please write to info@elsaerp.com directly.",
    });
  }
  res.json({ success: true, message: "Thank you! We received your message and will reply within 24 hours." });
});

module.exports = router;
