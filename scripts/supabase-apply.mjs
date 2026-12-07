#!/usr/bin/env node
/**
 * Applies the database to a Supabase project through the Supabase Management API.
 *
 *   SUPABASE_PROJECT_REF=abcd1234 SUPABASE_ACCESS_TOKEN=sbp_... npm run db:apply -- [--seed] [--test]
 *
 *   (no flags)  apply any migrations in supabase/migrations not yet applied
 *   --seed      load supabase/seed.sql (synthetic demo data) if the database is empty
 *   --test      run the row-level security tests inside a transaction that is rolled back
 *
 * The access token is a personal token from supabase.com → Account → Access Tokens.
 * It is only used from your machine or CI; it never goes into the web app.
 * Applied migrations are recorded in talfory_meta.schema_migrations (a schema the
 * public API does not expose), so re-running is safe.
 */
import { readFile, readdir } from 'node:fs/promises';

const ref = process.env.SUPABASE_PROJECT_REF;
const token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) {
  console.error('Set SUPABASE_PROJECT_REF and SUPABASE_ACCESS_TOKEN.');
  process.exit(1);
}
const args = new Set(process.argv.slice(2));
const root = new URL('../supabase/', import.meta.url);

async function sql(query, label) {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query }),
    });
    const text = await res.text();
    if (res.ok) return text ? JSON.parse(text) : [];
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw new Error(`${label}: HTTP ${res.status} ${text.slice(0, 600)}`);
  }
}

async function migrate() {
  await sql(
    `create schema if not exists talfory_meta;
     revoke all on schema talfory_meta from public, anon, authenticated;
     create table if not exists talfory_meta.schema_migrations (name text primary key, applied_at timestamptz not null default now());`,
    'migration table',
  );
  const done = new Set((await sql('select name from talfory_meta.schema_migrations', 'list migrations')).map((r) => r.name));
  const files = (await readdir(new URL('migrations/', root))).filter((f) => f.endsWith('.sql')).sort();
  for (const f of files) {
    if (done.has(f)) { console.log(`  = ${f} (already applied)`); continue; }
    const body = await readFile(new URL(`migrations/${f}`, root), 'utf8');
    // One request = one implicit transaction: the migration and its record succeed or fail together.
    await sql(`${body}\n;insert into talfory_meta.schema_migrations (name) values ('${f.replace(/'/g, "''")}');`, f);
    console.log(`  + ${f}`);
  }
}

async function seed() {
  const [{ n }] = await sql('select count(*)::int as n from public.professionals', 'check seed');
  if (n > 0 && !args.has('--force')) { console.log(`  = seed skipped (${n} professionals already present)`); return; }
  const text = (await readFile(new URL('seed.sql', root), 'utf8')).replace(/^begin;$/m, '').replace(/^commit;$/m, '');
  // Inserts are separated by a semicolon at the end of a line followed by a blank line.
  // The trailing DO $$ … $$ block (which shifts demo dates to today) is kept whole.
  const doAt = text.search(/^do \$\$/m);
  const head = doAt >= 0 ? text.slice(0, doAt) : text;
  const tail = doAt >= 0 ? text.slice(doAt).trim().replace(/;$/, '') : '';
  const statements = head.split(/;\n\s*\n/).map((s) => s.trim().replace(/;$/, '')).filter((s) => s && !/^(--[^\n]*\n?)+$/.test(s));
  if (tail) statements.push(tail);
  const batches = [];
  let cur = '';
  for (const s of statements) {
    if (cur && cur.length + s.length > 150_000) { batches.push(cur); cur = ''; }
    cur += s + ';\n\n';
  }
  if (cur) batches.push(cur);
  for (const [i, b] of batches.entries()) {
    await sql(b, `seed batch ${i + 1}/${batches.length}`);
    console.log(`  + seed batch ${i + 1}/${batches.length}`);
  }
}

async function test() {
  const body = (await readFile(new URL('tests/rls_test.sql', root), 'utf8'))
    .split('\n').filter((l) => !l.startsWith('\\')).join('\n')
    .replace(/select 'ALL RLS TESTS PASSED' as result;\s*$/, '');
  // Everything (test users, their organisations, feedback) is rolled back.
  await sql(`begin;\n${body}\nrollback;`, 'RLS tests');
  console.log('  ✓ ALL RLS TESTS PASSED (all test data rolled back)');
}

console.log(`Project ${ref}`);
console.log('Migrations');
await migrate();
if (args.has('--seed')) { console.log('Seed (synthetic demo data)'); await seed(); }
if (args.has('--test')) { console.log('Row-level security tests'); await test(); }
const [counts] = await sql(
  `select (select count(*) from public.professionals)::int professionals, (select count(*) from public.companies)::int companies,
          (select count(*) from public.company_signals)::int signals, (select count(*) from public.predictions)::int predictions,
          (select count(*) from public.jobs)::int jobs`,
  'counts',
);
console.log('Row counts', counts);
