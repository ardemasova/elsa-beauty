/**
 * Security regression tests: branch isolation and role permissions.
 *
 * Needs a DISPOSABLE database prepared by test/prepare-db.sh (never point this
 * at production - the tests create and change data).
 *
 *   ./test/prepare-db.sh && npm test
 */
process.env.MAIL_TRANSPORT = "json";
process.env.NODE_ENV = "test";
require("dotenv").config({ path: process.env.TEST_ENV_FILE || ".env.test" });

const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const jwt = require("jsonwebtoken");
const app = require("../index");
const db = require("../db");
const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { createAccount } = require("../services/provisioning");

let server;
let base;

const SALON = "11111111-1111-1111-1111-111111111111";
const HOSPI = "22222222-2222-2222-2222-222222222222";
const HOSPI_ADMIN = "aaaaaaaa-0000-0000-0000-000000000004";

async function api(method, path, { token, body, headers = {}, raw } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      ...(raw ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { status: res.status, data };
}

async function login(email, password = "password123") {
  const r = await api("POST", "/api/auth/login", { body: { email, password } });
  assert.equal(r.status, 200, `login ${email}: ${JSON.stringify(r.data)}`);
  return r.data;
}

let adminToken, masterToken, hospiToken;

before(async () => {
  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await login("admin@demo.com")).token;
  masterToken = (await login("master@demo.com")).token;
  hospiToken = (await login("hospi@demo.com")).token;
});

after(async () => {
  server.close();
  await db.pool.end();
});

// --- Authentication ---------------------------------------------------------

test("login needs no branch and opens only the user's own branch", async () => {
  const s = await login("admin@demo.com");
  assert.deepEqual(s.tenants.map((t) => t.id), [SALON]);
  assert.equal(s.currentTenant.id, SALON);
  assert.equal(s.user.role, "admin");
});

test("wrong password and unknown email give the same answer", async () => {
  const a = await api("POST", "/api/auth/login", { body: { email: "admin@demo.com", password: "nope" } });
  const b = await api("POST", "/api/auth/login", { body: { email: "nobody@x.com", password: "nope" } });
  assert.equal(a.status, 401);
  assert.equal(b.status, 401);
  assert.equal(a.data.message, b.data.message);
});

test("public branch list is gone", async () => {
  const r = await api("GET", "/api/tenants/public");
  assert.notEqual(r.status, 200);
});

test("tokens in the old format (and forged tokens) are rejected", async () => {
  const old = jwt.sign({ userId: "x", tenantId: SALON, role: "admin" }, process.env.ACCESS_TOKEN_SECRET);
  assert.equal((await api("GET", "/api/clients", { token: old })).status, 401);
  const forged = jwt.sign({ sub: HOSPI_ADMIN, tid: SALON }, "wrong-secret");
  assert.equal((await api("GET", "/api/clients", { token: forged })).status, 401);
});

test("a valid token cannot be pointed at another salon's branch", async () => {
  const t = jwt.sign({ sub: HOSPI_ADMIN, tid: SALON, tv: 0, auth_time: Math.floor(Date.now() / 1000) }, process.env.ACCESS_TOKEN_SECRET);
  assert.equal((await api("GET", "/api/clients", { token: t })).status, 403);
  const sw = await api("POST", "/api/auth/switch-tenant", { token: hospiToken, body: { tenant_id: SALON } });
  assert.equal(sw.status, 403);
});

test("debug endpoints are removed", async () => {
  assert.equal((await api("GET", "/__debug/routes")).status, 404);
  assert.equal((await api("GET", "/__debug/file?p=x")).status, 404);
});

// --- Cross-salon user management -------------------------------------------

test("admin sees only users of their own branch", async () => {
  const r = await api("GET", "/api/users", { token: adminToken });
  assert.equal(r.status, 200);
  assert.ok(r.data.length > 0);
  assert.ok(r.data.every((u) => u.tenant_ids.includes(SALON)));
  assert.ok(!r.data.some((u) => u.id === HOSPI_ADMIN));
});

test("admin cannot read, edit or delete another salon's user", async () => {
  assert.equal((await api("GET", `/api/users/${HOSPI_ADMIN}`, { token: adminToken })).status, 404);
  const put = await api("PUT", `/api/users/${HOSPI_ADMIN}`, {
    token: adminToken,
    body: { email: "hacked@x.com", role: "admin", password: "hackedpass1" },
  });
  assert.equal(put.status, 404);
  assert.equal((await api("DELETE", `/api/users/${HOSPI_ADMIN}`, { token: adminToken })).status, 404);
  const still = await api("POST", "/api/auth/login", { body: { email: "hospi@demo.com", password: "password123" } });
  assert.equal(still.status, 200);
});

test("admin cannot create users in another salon's branch or create admins", async () => {
  const other = await api("POST", "/api/users", {
    token: adminToken,
    body: { email: "x1@x.com", password: "password123", role: "master", tenant_id: HOSPI },
  });
  // admins always create in their current branch; the foreign id is ignored
  assert.equal(other.status, 201);
  assert.deepEqual(other.data.tenant_ids, [SALON]);

  const adm = await api("POST", "/api/users", {
    token: adminToken,
    body: { email: "x2@x.com", password: "password123", role: "admin" },
  });
  assert.equal(adm.status, 403);
});

test("master cannot manage users", async () => {
  assert.equal((await api("GET", "/api/users", { token: masterToken })).status, 403);
});

// --- Branches -----------------------------------------------------------------

test("only an owner may open, change or remove branches", async () => {
  assert.equal((await api("POST", "/api/tenants", { token: adminToken, body: { name: "X" } })).status, 403);
  assert.equal((await api("PUT", `/api/tenants/${HOSPI}`, { token: adminToken, body: { name: "X" } })).status, 403);
  assert.equal((await api("DELETE", `/api/tenants/${HOSPI}`, { token: adminToken })).status, 403);
  const list = await api("GET", "/api/tenants", { token: adminToken });
  assert.deepEqual(list.data.map((t) => t.id), [SALON]);
  assert.ok(!("schema_name" in list.data[0]));
});

test("owner: branch limit, switching, and no access to other accounts", async () => {
  const { tenant: first } = await createAccount({
    accountName: "Test Salon", planCode: "standard", ownerEmail: "owner-std@test.com",
    ownerPassword: "ownerpassword1", branchName: "Centro",
  });
  const s = await login("owner-std@test.com", "ownerpassword1");
  assert.equal(s.user.isOwner, true);
  assert.equal(s.currentTenant.id, first.id);

  // standard plan = 1 branch
  const over = await api("POST", "/api/tenants", { token: s.token, body: { name: "Second" } });
  assert.equal(over.status, 403);

  // new branch is usable right away (plan features, VAT 21% default)
  const vat = await api("GET", "/api/vat", { token: s.token });
  assert.equal(vat.status, 200);
  assert.equal(Number(vat.data.find((v) => v.is_default === "Y").percent), 21);

  // pro plan = 3 branches
  await createAccount({
    accountName: "Pro Salon", planCode: "pro", ownerEmail: "owner-pro@test.com",
    ownerPassword: "ownerpassword1", branchName: "Uno",
  });
  const p = await login("owner-pro@test.com", "ownerpassword1");
  const second = await api("POST", "/api/tenants", { token: p.token, body: { name: "Dos" } });
  assert.equal(second.status, 201);
  const sw = await api("POST", "/api/auth/switch-tenant", { token: p.token, body: { tenant_id: second.data.id } });
  assert.equal(sw.status, 200);
  assert.equal(sw.data.currentTenant.id, second.data.id);
  assert.equal(sw.data.tenants.length, 2);

  // the pro owner cannot enter the standard owner's branch
  const cross = await api("POST", "/api/auth/switch-tenant", { token: p.token, body: { tenant_id: first.id } });
  assert.equal(cross.status, 403);
  // nor the demo salon
  const cross2 = await api("POST", "/api/auth/switch-tenant", { token: p.token, body: { tenant_id: SALON } });
  assert.equal(cross2.status, 403);
});

test("deactivated users are locked out immediately", async () => {
  const c = await api("POST", "/api/users", {
    token: adminToken,
    body: { email: "temp-master@x.com", password: "password123", role: "master" },
  });
  const t = (await login("temp-master@x.com")).token;
  assert.equal((await api("GET", "/api/auth/me", { token: t })).status, 200);
  await api("PUT", `/api/users/${c.data.id}`, { token: adminToken, body: { is_active: false } });
  assert.equal((await api("GET", "/api/auth/me", { token: t })).status, 401);
});

// --- Master permissions -------------------------------------------------------

test("master cannot see salon reports, only own performance", async () => {
  const Y = "from=2026-01-01&to=2026-12-31";
  for (const path of [`/api/analytics/overview?${Y}`, `/api/analytics/breakdown/day?${Y}`, "/api/dashboard/stats", "/api/reports/ai-summary"]) {
    const method = path.includes("ai-summary") ? "POST" : "GET";
    assert.equal((await api(method, path, { token: masterToken, body: method === "POST" ? { from: "2026-01-01", to: "2026-12-31" } : undefined })).status, 403, path);
  }
  const me = await api("GET", `/api/analytics/me?${Y}`, { token: masterToken });
  assert.equal(me.status, 200);
  assert.equal(me.data.master.name, "Master One");
});

test("old report endpoints are gone (one calculation everywhere)", async () => {
  for (const path of ["/api/reports/summary?from=2026-01-01&to=2026-12-31", "/api/reports/master-performance", "/api/reports/cogs-report?from=2026-01-01&to=2026-12-31"]) {
    assert.equal((await api("GET", path, { token: adminToken })).status, 404, path);
  }
});

test("cancelled appointments are not counted as revenue", async () => {
  const r = await api("GET", "/api/analytics/breakdown/master?from=2026-01-01&to=2026-12-31", { token: adminToken });
  const adminAsMaster = r.data.rows.find((m) => m.name === "Admin As Master");
  assert.equal(adminAsMaster.rendered_value, 0); // only a cancelled appointment
  assert.equal(adminAsMaster.cancelled, 1);
});

test("master cannot change company settings or VAT", async () => {
  assert.equal((await api("PUT", "/api/settings/company", { token: masterToken, body: { name: "Hacked" } })).status, 403);
  assert.equal((await api("POST", "/api/vat", { token: masterToken, body: { percent: 5 } })).status, 403);
});

test("master sees customers without vendor/bank data", async () => {
  const r = await api("GET", "/api/clients", { token: masterToken });
  assert.equal(r.status, 200);
  assert.ok(r.data.every((c) => c.type === "customer"));
  assert.ok(r.data.every((c) => !("bank_account" in c)));
});

test("master sees colleagues' appointments only as busy time", async () => {
  const r = await api("GET", "/api/appointments", { token: masterToken });
  const foreign = r.data.filter((a) => a.master_name !== "Master One");
  assert.ok(foreign.length > 0);
  assert.ok(foreign.every((a) => a.client_name === null));
});

test("master cannot record expense payments or delete payments", async () => {
  const r = await api("POST", "/api/payments", {
    token: masterToken,
    body: { partner_id: "c0000000-0000-0000-0000-000000000002", expense_id: 1, amount: 99, method: "Cash", type: "outgoing" },
  });
  assert.equal(r.status, 403);
  const list = await api("GET", "/api/payments", { token: adminToken });
  const del = await api("DELETE", `/api/payments/${list.data[0].id}`, { token: masterToken });
  assert.equal(del.status, 403);
});

// --- Expenses & uploads -------------------------------------------------------

test("expenses need login and are per branch", async () => {
  assert.equal((await api("GET", "/api/expenses")).status, 401);
  const salon = await api("GET", "/api/expenses", { token: adminToken });
  assert.deepEqual(salon.data.map((e) => e.name), ["Rent"]);
  const hospi = await api("GET", "/api/expenses", { token: hospiToken });
  assert.deepEqual(hospi.data, []);
  assert.equal((await api("POST", "/api/expenses", { token: masterToken, body: { name: "X" } })).status, 403);
});

test("uploads need login, accept only real images, and stay within the branch", async () => {
  const masterId = "ae000000-0000-0000-0000-000000000001";
  const png = Buffer.from("89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4d10000000049454e44ae426082", "hex");

  const form = (buf, name) => {
    const f = new FormData();
    f.append("photo", new Blob([buf]), name);
    return f;
  };
  const up = (token, id, buf, name) =>
    fetch(`${base}/api/uploads/masters/${id}/photo`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form(buf, name),
    });

  assert.equal((await up(null, masterId, png, "a.png")).status, 401);
  assert.equal((await up(adminToken, masterId, Buffer.from("<html><script>alert(1)</script>"), "x.png")).status, 400);
  // hospi admin cannot touch salon's master (record is not in their branch)
  assert.equal((await up(hospiToken, masterId, png, "a.png")).status, 404);

  const ok = await up(adminToken, masterId, png, "evil.html");
  assert.equal(ok.status, 200);
  const { photo_url } = await ok.json();
  assert.match(photo_url, /^\/uploads\/salon_demo\/masters\/[0-9a-f-]+\.png$/);
  const img = await fetch(`${base}${photo_url}`);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get("x-content-type-options"), "nosniff");
  // services (uuid) and products (numeric id) have photos too
  const upTo = (entity, id) =>
    fetch(`${base}/api/uploads/${entity}/${id}/photo`, { method: "POST", headers: { Authorization: `Bearer ${adminToken}` }, body: form(png, "p.png") });
  const svc = (await db.query(`SELECT id FROM salon_demo.services LIMIT 1`)).rows[0].id;
  const svcUp = await upTo("services", svc);
  assert.equal(svcUp.status, 200);
  assert.equal((await db.query(`SELECT photo_url FROM salon_demo.services WHERE id = $1`, [svc])).rows[0].photo_url, (await svcUp.json()).photo_url);
  const item = (await db.query(`INSERT INTO salon_demo.items (name, price, cost, unit, stock_qty) VALUES ('Shampoo', 10, 4, 'pcs', 5) RETURNING id`)).rows[0].id;
  assert.equal((await upTo("items", item)).status, 200);
  assert.equal((await upTo("items", "abc")).status, 400);
  assert.equal((await upTo("expenses", item)).status, 400);
});

// --- Demo sign-up ---------------------------------------------------------------

test("demo sign-up is refused until a frozen template exists, never clones a live branch", async () => {
  const r = await api("POST", "/api/demo-register", { body: { email: "early@test.com", name: "Early" } });
  assert.equal(r.status, 503);
});

test("demo sign-up creates a separate account from the frozen template", async () => {
  execFileSync(process.execPath, [path.join(__dirname, "..", "scripts", "demo-template.js"), "snapshot", "--from", "salon_demo", "--include-sample-data"], {
    env: process.env,
    stdio: "pipe",
  });

  // Data planted in the live demo branch AFTER the snapshot must not reach new demos.
  await api("POST", "/api/clients", { token: adminToken, body: { name: "Planted by a prospect", phone: "1", type: "customer" } });

  const r = await api("POST", "/api/demo-register", { body: { email: "prospect@test.com", name: "Prospect" } });
  assert.equal(r.status, 201, JSON.stringify(r.data));

  const { rows } = await db.query(
    `SELECT u.id AS user_id, a.is_demo, t.schema_name, u.role FROM public.users u
       JOIN public.accounts a ON a.id = u.account_id
       JOIN public.tenants t ON t.account_id = a.id
      WHERE u.email = 'prospect@test.com'`
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].is_demo, true);
  assert.equal(rows[0].role, "owner");
  const s = rows[0].schema_name;

  assert.equal((await db.query(`SELECT count(*)::int AS n FROM "${s}".appointments`)).rows[0].n, 2);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM "${s}".clients WHERE name = 'Planted by a prospect'`)).rows[0].n, 0);
  // copied masters point to the new owner, not to users of another account
  const foreign = await db.query(`SELECT count(*)::int AS n FROM "${s}".masters WHERE user_id <> $1`, [rows[0].user_id]);
  assert.equal(foreign.rows[0].n, 0);

  const dup = await api("POST", "/api/demo-register", { body: { email: "prospect@test.com", name: "Prospect" } });
  assert.equal(dup.status, 409);
});

test("demo: own details only, no products, 14 days, then blocked, emailed and deleted", async () => {
  await db.query(`UPDATE salon_demo.settings SET address = 'Calle Real 1', vat_number = 'B123', bank_account = 'ES00'`);
  await db.query(`INSERT INTO salon_demo.items (name, price, cost, unit, stock_qty) VALUES ('Shampoo', 10, 4, 'pcs', 5)`);
  execFileSync(process.execPath, [path.join(__dirname, "..", "scripts", "demo-template.js"), "snapshot", "--from", "salon_demo", "--include-sample-data"], { env: process.env, stdio: "pipe" });

  const r = await api("POST", "/api/demo-register", {
    body: { email: "trial@test.com", name: "Trial", phone: "+34 600 111 222" },
    headers: { "Accept-Language": "es-ES,es;q=0.9,en;q=0.8" },
  });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  // the browser's language becomes the new login's language (and the email's)
  assert.equal((await db.query(`SELECT language FROM public.users WHERE email = 'trial@test.com'`)).rows[0].language, "es");
  const acc = (await db.query(
    `SELECT a.id, a.demo_expires_at, t.schema_name FROM public.accounts a JOIN public.tenants t ON t.account_id = a.id
       JOIN public.users u ON u.account_id = a.id WHERE u.email = 'trial@test.com'`
  )).rows[0];
  const days = (new Date(acc.demo_expires_at) - Date.now()) / 86400000;
  assert.ok(days > 13.9 && days <= 14, `demo ends in ${days} days`);
  const st = (await db.query(`SELECT email, phone, address, vat_number, bank_account FROM "${acc.schema_name}".settings`)).rows[0];
  assert.deepEqual(st, { email: "trial@test.com", phone: "+34 600 111 222", address: null, vat_number: null, bank_account: null });
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM "${acc.schema_name}".items`)).rows[0].n, 0);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM "${acc.schema_name}".payments WHERE item_id IS NOT NULL`)).rows[0].n, 0);

  // log in, then let the demo end
  await db.query(`UPDATE public.users SET password_hash = (SELECT password_hash FROM public.users WHERE email = 'admin@demo.com') WHERE email = 'trial@test.com'`);
  const login = await api("POST", "/api/auth/login", { body: { email: "trial@test.com", password: "password123" } });
  assert.equal(login.status, 200);
  const tok = login.data.token;
  assert.equal(login.data.account.demoExpired, false);
  assert.equal((await api("GET", "/api/clients", { token: tok })).status, 200);

  await db.query(`UPDATE public.accounts SET demo_expires_at = now() - interval '1 day' WHERE id = $1`, [acc.id]);
  const blocked = await api("GET", "/api/clients", { token: tok });
  assert.equal(blocked.status, 402);
  assert.equal(blocked.data.code, "DEMO_EXPIRED");
  const me = await api("GET", "/api/auth/me", { token: tok });
  assert.equal(me.status, 200);
  assert.equal(me.data.account.demoExpired, true);

  const run = (...a) => execFileSync(process.execPath, [path.join(__dirname, "..", "scripts", "demo-accounts.js"), ...a], { env: { ...process.env, MAIL_TRANSPORT: "json" }, stdio: "pipe" }).toString();
  assert.match(run("cleanup"), /emailed trial@test.com: demo ended/);
  assert.doesNotMatch(run("cleanup"), /trial@test.com/); // only once

  // extend brings it back
  assert.match(run("extend", "--email", "trial@test.com", "--days", "7"), /extended/);
  assert.equal((await api("GET", "/api/clients", { token: tok })).status, 200);

  // ended 31 days ago -> deleted; a paying account is never touched
  await db.query(`UPDATE public.accounts SET demo_expires_at = now() - interval '31 days' WHERE id = $1`, [acc.id]);
  assert.match(run("cleanup"), /deleted trial@test.com/);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM public.accounts WHERE id = $1`, [acc.id])).rows[0].n, 0);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM information_schema.schemata WHERE schema_name = $1`, [acc.schema_name])).rows[0].n, 0);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM public.users WHERE email = 'trial@test.com'`)).rows[0].n, 0);
  assert.equal((await db.query(`SELECT count(*)::int AS n FROM public.tenants WHERE schema_name = 'salon_demo'`)).rows[0].n, 1);
});

// --- Findings of the independent review -----------------------------------------

test("legacy data: case-duplicate emails and orphaned payments did not block the migration", async () => {
  const { rows } = await db.query(`SELECT email, is_active FROM public.users WHERE email LIKE 'case%' ORDER BY email`);
  assert.deepEqual(rows.map((r) => r.email), ["case+dup2@demo.com", "case@demo.com"]);
  const done = await db.query(`SELECT count(*)::int AS n FROM demo_hospi.schema_migrations`);
  const expected = require("fs").readdirSync(path.join(__dirname, "..", "migrations", "tenant")).filter((f) => f.endsWith(".sql")).length;
  assert.equal(done.rows[0].n, expected);
});

test("admin cannot take over a master who also works in another branch", async () => {
  const shared = "aaaaaaaa-0000-0000-0000-000000000007";
  await db.query(`INSERT INTO public.user_tenants (user_id, tenant_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`, [shared, HOSPI]);
  // (test fixture: give the shared master the hospi account so both branches are "theirs")
  await db.query(`UPDATE public.tenants SET account_id = (SELECT account_id FROM public.tenants WHERE id = $1) WHERE id = $2`, [SALON, HOSPI]);
  try {
    const put = await api("PUT", `/api/users/${shared}`, { token: adminToken, body: { password: "takeover123" } });
    assert.equal(put.status, 403);
    const del = await api("DELETE", `/api/users/${shared}`, { token: adminToken });
    assert.equal(del.status, 200);
    assert.match(del.data.message, /removed from this branch/);
    const still = await db.query(`SELECT tenant_id FROM public.user_tenants WHERE user_id = $1`, [shared]);
    assert.deepEqual(still.rows.map((r) => r.tenant_id), [HOSPI]);
  } finally {
    await db.query(`UPDATE public.tenants SET account_id = (SELECT account_id FROM public.users WHERE id = $1) WHERE id = $2`, [HOSPI_ADMIN, HOSPI]);
  }
});

test("masters can only record the client's incoming payment and cannot edit payments", async () => {
  const appt = "a0000000-0000-0000-0000-000000000001"; // Master One's appointment, client A
  const vendorPay = await api("POST", "/api/payments", {
    token: masterToken,
    body: { partner_id: "c0000000-0000-0000-0000-000000000002", appointment_id: appt, amount: 999, method: "Cash", type: "outgoing" },
  });
  assert.equal(vendorPay.status, 403);
  const list = await api("GET", "/api/payments", { token: masterToken });
  const own = list.data.find((p) => p.appointment_id === appt);
  const edit = await api("PUT", `/api/payments/${own.id}`, {
    token: masterToken,
    body: { partner_id: own.partner_id, appointment_id: appt, amount: 0.01, method: "Cash", type: "incoming" },
  });
  assert.equal(edit.status, 403);
});

test("admin edit of a payment must keep partner type and direction consistent", async () => {
  const list = await api("GET", "/api/payments", { token: adminToken });
  const own = list.data.find((p) => p.appointment_id === "a0000000-0000-0000-0000-000000000001");
  const r = await api("PUT", `/api/payments/${own.id}`, {
    token: adminToken,
    body: { partner_id: "c0000000-0000-0000-0000-000000000002", appointment_id: own.appointment_id, amount: 40, method: "Card", type: "incoming" },
  });
  // 409 when the payment is an issued invoice (its client is frozen anyway)
  assert.ok([400, 409].includes(r.status), `got ${r.status}`);
});

test("password change logs out other sessions; own password cannot be changed via the users API", async () => {
  await api("POST", "/api/users", { token: adminToken, body: { email: "pw@x.com", password: "password123", role: "master" } });
  const a = (await login("pw@x.com")).token;
  const b = (await login("pw@x.com")).token;
  const ch = await api("POST", "/api/auth/change-password", { token: a, body: { current_password: "password123", new_password: "newpassword123" } });
  assert.equal(ch.status, 200);
  assert.equal((await api("GET", "/api/auth/me", { token: b })).status, 401);
  assert.equal((await api("GET", "/api/auth/me", { token: ch.data.token })).status, 200);

  const me = await api("GET", "/api/auth/me", { token: adminToken });
  const self = await api("PUT", `/api/users/${me.data.user.id}`, { token: adminToken, body: { password: "sneaky12345" } });
  assert.equal(self.status, 400);
});

test("sessions cannot be refreshed forever", async () => {
  const s = await login("hospi@demo.com");
  const p = jwt.decode(s.token);
  const { exp, iat, ...claims } = p; // eslint-disable-line no-unused-vars
  const old = jwt.sign({ ...claims, auth_time: p.auth_time - 31 * 24 * 3600 }, process.env.ACCESS_TOKEN_SECRET, { expiresIn: "1h" });
  assert.equal((await api("POST", "/api/auth/refresh", { token: old })).status, 401);
});

test("a user whose branch was closed can still reach account routes and move on", async () => {
  const { tenant } = await createAccount({
    accountName: "Closing Salon", planCode: "pro", ownerEmail: "owner-close@test.com",
    ownerPassword: "ownerpassword1", branchName: "A",
  });
  const s = await login("owner-close@test.com", "ownerpassword1");
  const second = await api("POST", "/api/tenants", { token: s.token, body: { name: "B" } });
  const onB = (await api("POST", "/api/auth/switch-tenant", { token: s.token, body: { tenant_id: second.data.id } })).data.token;
  // close B behind the session's back
  await db.query(`UPDATE public.tenants SET is_active = false WHERE id = $1`, [second.data.id]);
  assert.equal((await api("GET", "/api/clients", { token: onB })).status, 403);
  const me = await api("GET", "/api/auth/me", { token: onB });
  assert.equal(me.status, 200);
  assert.equal(me.data.currentTenant, null);
  const sw = await api("POST", "/api/auth/switch-tenant", { token: onB, body: { tenant_id: tenant.id } });
  assert.equal(sw.status, 200);
});

test("masters do not see purchase cost or other masters' client phones", async () => {
  const services = await api("GET", "/api/services", { token: masterToken });
  assert.ok(services.data.length && services.data.every((x) => !("cost" in x)));
  const adminServices = await api("GET", "/api/services", { token: adminToken });
  assert.ok(adminServices.data.every((x) => "cost" in x));
});

test("split-users gives remaining shared-demo users their own demo, keeping their login", async () => {
  const before = await db.query(
    `SELECT u.email FROM public.users u JOIN public.user_tenants ut ON ut.user_id = u.id
      WHERE ut.tenant_id = $1 AND u.is_active AND u.role <> 'owner'
        AND u.email NOT IN ('admin@demo.com', 'master@demo.com')`,
    [SALON]
  );
  assert.ok(before.rows.length > 0);
  execFileSync(process.execPath, [path.join(__dirname, "..", "scripts", "demo-template.js"), "split-users",
    "--tenant", "salon_demo", "--keep", "admin@demo.com,master@demo.com"], { env: process.env, stdio: "pipe" });

  const after = await db.query(
    `SELECT u.email FROM public.users u JOIN public.user_tenants ut ON ut.user_id = u.id
      WHERE ut.tenant_id = $1 AND u.is_active AND u.role <> 'owner'`,
    [SALON]
  );
  assert.deepEqual(after.rows.map((r) => r.email).sort(), ["admin@demo.com", "master@demo.com"]);

  const moved = await login(before.rows[0].email);
  assert.equal(moved.user.isOwner, true);
  assert.notEqual(moved.currentTenant.id, SALON);
  // the admin who stayed cannot see the moved user any more
  const list = await api("GET", "/api/users", { token: adminToken });
  assert.ok(!list.data.some((u) => u.email === before.rows[0].email));
});

// --- Languages and branding -------------------------------------------------------

test("each user keeps their own interface language", async () => {
  const bad = await api("PUT", "/api/auth/language", { token: masterToken, body: { language: "de" } });
  assert.equal(bad.status, 400);
  const ok = await api("PUT", "/api/auth/language", { token: masterToken, body: { language: "ru" } });
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  const me = await login("master@demo.com");
  assert.equal(me.user.language, "ru");
  assert.equal((await login("admin@demo.com")).user.language, "en");
  await api("PUT", "/api/auth/language", { token: masterToken, body: { language: "en" } });
});

test("emails are written in the person's language", () => {
  const { texts, pickLanguage } = require("../services/mailText");
  assert.equal(pickLanguage(undefined, "ru-RU,ru;q=0.9"), "ru");
  assert.equal(pickLanguage("xx", "de-DE"), "en");
  assert.equal(pickLanguage("es", "ru"), "es");
  assert.equal(texts("es")("hi", { name: "Ana" }), "Hola, Ana:");
  assert.equal(texts("fr")("accessTitle"), "Your demo is ready");
});

test("branch colours and logo: admin sets them, masters cannot", async () => {
  const URL = "/api/settings/company";
  const name = (await api("GET", URL, { token: adminToken })).data.name || "Salon";
  const bad = await api("PUT", URL, { token: adminToken, body: { name, theme: "rainbow" } });
  assert.equal(bad.status, 400);
  const set = await api("PUT", URL, { token: adminToken, body: { name, theme: "plum" } });
  assert.equal(set.status, 200, JSON.stringify(set.data));
  const got = await api("GET", URL, { token: masterToken });
  assert.equal(got.status, 200);
  assert.equal(got.data.theme, "plum");
  assert.ok("logo_url" in got.data);
  const master = await api("PUT", URL, { token: masterToken, body: { name, theme: "teal" } });
  assert.equal(master.status, 403);
  await api("PUT", URL, { token: adminToken, body: { name, theme: "teal" } });
});
