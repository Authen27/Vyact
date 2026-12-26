import type { PGlite } from '@electric-sql/pglite';
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { MIGRATIONS_DIR, replayMigrations } from './helpers/replayMigrations';

// ADM18-SQL-001..004 — v10.158.1 / admin v1.8.0 (admin review, 25 Dec 2026). The staff console counts real use, leaves
// staff-only households out, and published lessons carry one byline. On the schema every migration builds.
// ADM182-SQL-001..002 — v10.158.2 / admin v1.8.2: activity is customers' only; Pip usage counts everyone who asked.

let db: PGlite;
const ANA = '20000000-0000-4000-8000-0000000000a1';
const BEN = '20000000-0000-4000-8000-0000000000a2';
const SUPER = '20000000-0000-4000-8000-0000000000c1';
const ROLES = '20000000-0000-4000-8000-0000000000c4';
let home = '', benHome = '', staffHome = '';

type Row = Record<string, unknown>;
const rows = async <T = Row>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows;
async function asRoles<T = Row>(sql: string): Promise<T[]> {
  await db.exec('begin');
  try {
    await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: ROLES, role: 'authenticated' })]);
    await db.exec('set local role authenticated');
    return (await db.query<T>(sql)).rows;
  } finally { await db.exec('rollback'); }
}
const homeOf = async (id: string) => (await rows<{ id: string }>(`select id from households where created_by = $1`, [id]))[0].id;
/** A log line as the triggers write it: `who` null is a scheduled entry. */
const logged = (hh: string, who: string | null, daysAgo: number, type = 'transactions', action = 'created') =>
  db.query(`insert into activity_log (household_id, actor_id, action, entity_type, created_at) values ($1, $2, $3, $4, now() - $5 * interval '1 day')`,
    [hh, who, action, type, daysAgo]);

beforeAll(async () => {
  ({ db } = await replayMigrations());
  await db.exec(`insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data) values
    ${[[ANA, 'ana'], [BEN, 'ben'], [SUPER, 'super'], [ROLES, 'roles']].map(([id, n]) => `('${id}', '${n}@vyact.test', now(), '{"display_name": "${n}"}'::jsonb)`).join(', ')};
    insert into admin_roles (user_id, role) values ('${SUPER}', 'super'), ('${ROLES}', 'roles');`);
  [home, benHome, staffHome] = [await homeOf(ANA), await homeOf(BEN), await homeOf(SUPER)];
  // Staff share Ana's home: a household with one customer in it is a real one.
  await db.exec(`update households set type = 'family' where id = '${home}';
    insert into memberships (household_id, user_id, role, display_name) values ('${home}', '${SUPER}', 'member', 'super');
    delete from activity_log;`);
}, 180_000);
afterAll(async () => { await db?.close(); });

describe('the staff console counts real use (admin v1.8.0)', () => {
  it('ADM18-SQL-001 · active is a person who did something, not a sign-in or a scheduled entry', async () => {
    await db.exec(`update auth.users set last_sign_in_at = now()`);            // everyone signed in: not use by itself
    const kpis = async () => (await asRoles<{ k: Row }>('select admin_dashboard_kpis() as k'))[0].k;
    expect(await kpis()).toMatchObject({ activeUsers7d: 0, activeHouseholds7d: 0 });
    await logged(benHome, null, 1);                                            // a recurring schedule posted it
    expect(await kpis()).toMatchObject({ activeUsers7d: 0, activeHouseholds7d: 0 });
    await logged(staffHome, SUPER, 1);                                         // staff in a test household
    expect(await kpis()).toMatchObject({ activeUsers7d: 0, activeHouseholds7d: 0 });
    await logged(home, ANA, 1);
    await logged(home, ANA, 1, 'budgets', 'updated');                          // one person, once
    await db.query(`insert into ai_usage (household_id, user_id, source, intent) values ($1, $2, 'client', 'spend.total')`, [benHome, BEN]);
    expect(await kpis()).toMatchObject({ activeUsers7d: 2, activeHouseholds7d: 1 });
  });

  it('ADM18-SQL-002 · each past week keeps its own activity', async () => {
    await logged(home, ANA, 21);
    const trend = await asRoles<{ active_users: number; active_households: number }>('select * from admin_weekly_trend(5)');
    expect(trend).toHaveLength(5);
    expect(trend[1]).toMatchObject({ active_users: 1, active_households: 1 });   // three weeks back
    expect(trend[2]).toMatchObject({ active_users: 0, active_households: 0 });
  });

  it('ADM182-SQL-001 · what staff do in a home they share with a customer is not customer activity', async () => {
    const kpis = async () => (await asRoles<{ k: Row }>('select admin_dashboard_kpis() as k'))[0].k;
    const week = async () => (await asRoles<Row>('select * from admin_weekly_trend(1)'))[0];
    await db.exec('delete from activity_log; delete from ai_usage; delete from transactions;');
    const [{ id: account }] = await rows<{ id: string }>(`insert into accounts (household_id, kind, name, currency) values ($1, 'bank', 'Joint', 'USD') returning id`, [home]);
    const spend = (hh: string, who: string | null) => db.query(`insert into transactions (household_id, created_by, account_id, type, amount, currency, date, description, category)
      values ($1, $2, $3, 'expense', 5, 'USD', current_date, 'x', 'groceries') returning id`, [hh, who, account]);
    await spend(home, SUPER);
    // The app leaves created_by empty: only the log says staff made this one.
    const [{ id: unsigned }] = (await spend(home, null)).rows as { id: string }[];
    await db.exec('delete from activity_log');
    await db.query("insert into activity_log (household_id, actor_id, action, entity_type, entity_id) values ($1, $2, 'created', 'transactions', $3)", [home, SUPER, unsigned]);
    await logged(home, SUPER, 0);
    await db.query(`insert into ai_usage (household_id, user_id, source, intent) values ($1, $2, 'client', 'spend.total')`, [home, SUPER]);
    expect(await kpis()).toMatchObject({ activeUsers7d: 0, activeHouseholds7d: 0, transactions7d: 0, totalTransactions: 0 });
    expect(await week()).toMatchObject({ active_users: 0, active_households: 0, new_txns: 0 });
    await spend(home, ANA);                                                    // the customer in the same home counts
    await db.query('delete from activity_log where entity_id is distinct from $1', [unsigned]);
    await logged(home, ANA, 0);
    expect(await kpis()).toMatchObject({ activeUsers7d: 1, activeHouseholds7d: 1, transactions7d: 1, totalTransactions: 1 });
    expect(await week()).toMatchObject({ active_users: 1, active_households: 1, new_txns: 1 });
  });

  it('ADM182-SQL-002 · Pip usage counts everyone who asked, not only the people whose question reached a model', async () => {
    await db.exec('delete from ai_usage');
    for (const [who, source] of [[ANA, 'client'], [ANA, 'gateway'], [BEN, 'client']]) {
      await db.query('insert into ai_usage (household_id, user_id, source) values ($1, $2, $3)', [who === ANA ? home : benHome, who, source]);
    }
    await db.query("insert into admin_roles (user_id, role) values ($1, 'super') on conflict (user_id) do update set role = 'super'", [ROLES]);
    try {
      expect((await asRoles<{ s: Row }>('select admin_ai_usage_summary() as s'))[0].s).toMatchObject({ people: 2, users: 1, total: 1 });
    } finally { await db.query("update admin_roles set role = 'roles' where user_id = $1", [ROLES]); }
  });

  it('ADM18-SQL-003 · a staff-only household is out of the counts, and marked in the list; the types add up', async () => {
    const s = (await asRoles<{ s: { households: { total: number; staffOnly: number; multiMember: number; byType: Record<string, number> } } }>(
      'select admin_people_summary() as s'))[0].s.households;
    expect(s).toMatchObject({ total: 2, staffOnly: 2, multiMember: 1 });
    expect(Object.values(s.byType).reduce((a, b) => a + b, 0)).toBe(s.total);
    const list = await asRoles<{ id: string; staff_only: boolean }>('select id, staff_only from admin_list_households(50, 0, null)');
    expect(list).toHaveLength(4);
    expect(list.filter(h => h.staff_only).map(h => h.id)).toContain(staffHome);
    expect(list.find(h => h.id === home)?.staff_only).toBe(false);
    // The helpers answer only inside the staff functions.
    for (const call of ['staff_only_households()', 'customer_transaction_times()', `people_active_between(now(), now())`, `households_active_between(now(), now())`]) {
      await expect(asRoles(`select ${call}`)).rejects.toThrow(/permission denied/);
    }
  });

  it('ADM18-SQL-004 · the byline becomes "Vyact" on published lessons only, and their "updated" date stays', async () => {
    const sql = readFileSync(new URL('20261225120100_published_lessons_one_byline.sql', MIGRATIONS_DIR), 'utf8');
    await db.exec(`insert into content_items (slug, title, body, topic, author_name, status, updated_at) values
      ('adm18-pub', 'T', 'B', 'budgeting', 'Someone Else', 'published', '2026-06-01'),
      ('adm18-old', 'T', 'B', 'budgeting', 'Someone Else', 'archived', '2026-06-01');`);
    await db.exec(sql);
    const after = () => rows(`select slug, author_name, updated_at::date::text as d from content_items where slug like 'adm18-%' order by slug`);
    expect(await after()).toEqual([
      { slug: 'adm18-old', author_name: 'Someone Else', d: '2026-06-01' }, { slug: 'adm18-pub', author_name: 'Vyact', d: '2026-06-01' }]);
    expect(await rows(`select changed from admin_audit where detail ->> 'slug' = 'adm18-pub' and action = 'update'`)).toEqual([{ changed: ['author_name'] }]);
    // The touch trigger is back on.
    await db.exec(`update content_items set title = 'T2' where slug = 'adm18-pub'`);
    expect((await after())[1].d).not.toBe('2026-06-01');
  });
});
