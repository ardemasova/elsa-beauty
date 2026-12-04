#!/usr/bin/env node
/**
 * Demo accounts: list, extend, and the daily clean-up.
 *
 *   npm run demo-accounts -- list
 *   npm run demo-accounts -- extend --email ana@salon.es --days 14
 *   npm run demo-accounts -- upgrade --email ana@salon.es --plan standard
 *   npm run demo-accounts -- cleanup [--dry-run]        (daily, from cron)
 *
 * cleanup:
 *  - demo just ended            -> "your demo has ended" email (once)
 *  - 3 days before deletion     -> reminder email (once)
 *  - 30 days after the end      -> the demo account is deleted: its branches
 *                                  (schemas and photos), users and the account
 * Only accounts with is_demo = true are ever touched.
 */
const path = require("path");
const fs = require("fs/promises");
const { pool } = require("../db");
const { quoteIdent, isValidSchemaName } = require("../utils/sql");
const { DEMO_GRACE_DAYS } = require("../services/provisioning");
const mail = require("../services/emailService");

const REMIND_DAYS_BEFORE = 3;
const arg = (n) => {
  const i = process.argv.indexOf(`--${n}`);
  return i > -1 ? process.argv[i + 1] : undefined;
};
const flag = (n) => process.argv.includes(`--${n}`);
const day = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "-");
const addDays = (d, k) => new Date(new Date(d).getTime() + k * 86400000);

async function owners() {
  const { rows } = await pool.query(
    `SELECT a.id, a.name, a.created_at, a.demo_expires_at, a.demo_ended_sent_at, a.demo_reminder_sent_at,
            u.email, u.name AS owner_name, u.language
       FROM public.accounts a
       JOIN public.users u ON u.account_id = a.id AND u.role = 'owner'
      WHERE a.is_demo
      ORDER BY a.demo_expires_at NULLS LAST, a.created_at`
  );
  return rows;
}

async function list() {
  const rows = await owners();
  if (!rows.length) return console.log("No demo accounts.");
  console.log("email".padEnd(34), "created".padEnd(11), "demo ends".padEnd(11), "deleted on");
  for (const r of rows) {
    const del = r.demo_expires_at ? addDays(r.demo_expires_at, DEMO_GRACE_DAYS) : null;
    const state = !r.demo_expires_at ? "" : new Date(r.demo_expires_at) > new Date() ? "" : "  (ended)";
    console.log(String(r.email).padEnd(34), day(r.created_at).padEnd(11), day(r.demo_expires_at).padEnd(11), day(del) + state);
  }
}

async function accountByEmail(email) {
  if (!email) throw new Error("--email is required");
  const { rows } = await pool.query(
    `SELECT a.id, a.is_demo, a.demo_expires_at FROM public.accounts a
       JOIN public.users u ON u.account_id = a.id WHERE lower(u.email) = lower($1)`,
    [email]
  );
  if (!rows.length) throw new Error(`No user with email ${email}`);
  return rows[0];
}

async function extend() {
  const days = parseInt(arg("days") || "14", 10);
  if (!(days > 0 && days <= 90)) throw new Error("--days must be 1-90");
  const acc = await accountByEmail(arg("email"));
  if (!acc.is_demo) throw new Error("This account is not a demo");
  // from today if the demo already ended, otherwise from its current end
  const { rows } = await pool.query(
    `UPDATE public.accounts
        SET demo_expires_at = GREATEST(COALESCE(demo_expires_at, now()), now()) + make_interval(days => $2),
            demo_ended_sent_at = NULL, demo_reminder_sent_at = NULL
      WHERE id = $1 RETURNING demo_expires_at`,
    [acc.id, days]
  );
  console.log(`Demo extended until ${day(rows[0].demo_expires_at)}`);
}

async function upgrade() {
  const plan = arg("plan") || "standard";
  const acc = await accountByEmail(arg("email"));
  const p = await pool.query(`SELECT id FROM public.plans WHERE code = $1`, [plan]);
  if (!p.rows.length) throw new Error(`Unknown plan ${plan}`);
  await pool.query(
    `UPDATE public.accounts SET is_demo = false, demo_expires_at = NULL, plan_id = $2 WHERE id = $1`,
    [acc.id, p.rows[0].id]
  );
  console.log(`Account switched to the ${plan} plan; it is no longer a demo and will not be deleted.`);
}

async function deleteAccount(accountId, dry) {
  const t = await pool.query(`SELECT schema_name FROM public.tenants WHERE account_id = $1`, [accountId]);
  if (dry) return t.rows.map((r) => r.schema_name);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // re-check inside the transaction: never a paying account
    const a = await client.query(`SELECT is_demo FROM public.accounts WHERE id = $1 FOR UPDATE`, [accountId]);
    if (!a.rows[0]?.is_demo) throw new Error("not a demo account");
    for (const { schema_name } of t.rows) {
      if (isValidSchemaName(schema_name)) await client.query(`DROP SCHEMA IF EXISTS ${quoteIdent(schema_name)} CASCADE`);
    }
    await client.query(`DELETE FROM public.tenants WHERE account_id = $1`, [accountId]);
    await client.query(`DELETE FROM public.users WHERE account_id = $1`, [accountId]);
    await client.query(`DELETE FROM public.accounts WHERE id = $1`, [accountId]);
    await client.query("COMMIT");
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    client.release();
  }
  for (const { schema_name } of t.rows) {
    if (isValidSchemaName(schema_name)) {
      await fs.rm(path.join(__dirname, "..", "uploads", schema_name), { recursive: true, force: true }).catch(() => {});
    }
  }
  return t.rows.map((r) => r.schema_name);
}

async function cleanup() {
  const dry = flag("dry-run");
  const now = new Date();
  let ended = 0;
  let reminded = 0;
  let deleted = 0;
  for (const r of await owners()) {
    if (!r.demo_expires_at || new Date(r.demo_expires_at) > now) continue;
    const deleteOn = addDays(r.demo_expires_at, DEMO_GRACE_DAYS);
    const user = { email: r.email, name: r.owner_name, language: r.language };

    if (deleteOn <= now) {
      const schemas = await deleteAccount(r.id, dry);
      console.log(`${dry ? "would delete" : "deleted"} ${r.email} (${schemas.join(", ") || "no branches"})`);
      deleted++;
      continue;
    }
    try {
      if (!r.demo_ended_sent_at) {
        if (!dry) {
          await mail.sendDemoEndedEmail(user, deleteOn);
          await pool.query(`UPDATE public.accounts SET demo_ended_sent_at = now() WHERE id = $1`, [r.id]);
        }
        console.log(`${dry ? "would email" : "emailed"} ${r.email}: demo ended`);
        ended++;
      } else if (!r.demo_reminder_sent_at && addDays(deleteOn, -REMIND_DAYS_BEFORE) <= now) {
        if (!dry) {
          await mail.sendDemoDeletionReminder(user, deleteOn);
          await pool.query(`UPDATE public.accounts SET demo_reminder_sent_at = now() WHERE id = $1`, [r.id]);
        }
        console.log(`${dry ? "would email" : "emailed"} ${r.email}: deleted on ${day(deleteOn)}`);
        reminded++;
      }
    } catch (err) {
      console.error(`Email to ${r.email} failed: ${err.message}`);
    }
  }
  console.log(`Demo clean-up${dry ? " (dry run)" : ""}: ${ended} ended, ${reminded} reminded, ${deleted} deleted.`);
}

const commands = { list, extend, upgrade, cleanup };
const cmd = commands[process.argv[2]];
if (!cmd) {
  console.log("Usage: npm run demo-accounts -- list | extend --email E [--days 14] | upgrade --email E [--plan standard] | cleanup [--dry-run]");
  process.exit(1);
}
cmd()
  .catch((err) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
