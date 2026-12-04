/** Contact form on elsaerp.com (POST /api/contact). Emails use the JSON transport. */
process.env.MAIL_TRANSPORT = "json";
process.env.NODE_ENV = "test";
require("dotenv").config({ path: process.env.TEST_ENV_FILE || ".env.test" });

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const app = require("../index");
const db = require("../db");
const { upgradeUrl } = require("../services/emailService");

let server, base;
before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await db.pool.end();
});
const post = async (body) => {
  const res = await fetch(`${base}/api/contact`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: res.status, data: await res.json() };
};

test("contact form: checks the fields, sends, and drops bots quietly", async () => {
  assert.equal((await post({ name: "A", email: "a@b.co", message: "Hello there" })).status, 400);
  assert.equal((await post({ name: "Ana", email: "not-an-email", message: "Hello there" })).status, 400);
  assert.equal((await post({ name: "Ana", email: "ana@salon.es", message: "Hi" })).status, 400);
  const ok = await post({ name: "Ana López", email: "Ana@Salon.es", message: "We have 4 salons, what would Enterprise cost?", topic: "enterprise", plan: "enterprise" });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal(ok.data.success, true);
  const bot = await post({ name: "Bot", email: "bot@spam.io", message: "Buy now", website: "http://spam" });
  assert.equal(bot.status, 200);
});

test("upgrade link pre-fills the contact form", () => {
  assert.equal(upgradeUrl("ana+1@salon.es"), "https://elsaerp.com/?topic=upgrade&plan=pro&email=ana%2B1%40salon.es#contact");
});
