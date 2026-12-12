// Shared by the tests: finds the database setup files and mimics Supabase's web roles.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SQL_DIR = path.join(ROOT, 'sql');
export const PHASES = ['1-tables.sql', '2-checks.sql', '3-sign-in-helpers.sql', '4-web-functions.sql', '5-access.sql'];

// The setup phases as one script. sql/ is kept local (not in git): without it, skip.
export function setupSql() {
  const missing = PHASES.filter(f => !existsSync(path.join(SQL_DIR, f)));
  if (missing.length) {
    console.log('SKIP: sql/ is missing ' + missing.join(', ') + ' (the folder is kept local, not in git).');
    process.exit(0);
  }
  return PHASES.map(f => readFileSync(path.join(SQL_DIR, f), 'utf8')).join('\n');
}

// Supabase's web roles, and its default grants on the public schema.
export const SUPABASE_ROLES = `
  create role anon nologin;
  create role authenticated nologin;
  create schema if not exists extensions;
  alter default privileges in schema public grant all on functions to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;`;
