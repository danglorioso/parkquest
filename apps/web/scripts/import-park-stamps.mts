/**
 * Imports a folder of full stamp SVGs into park_stamps, the same way
 * /admin/parks › Upload stamps does: each file is matched to a park by name
 * (acad.svg, seki-sequoia.svg → sequ) or its data-park-code, then stored as
 * the server's sanitized copy. Only park_stamps changes (v2.1 redesign only).
 * Re-running replaces stamps whose file changed.
 *
 * Usage (from apps/web):
 *   npx tsx --env-file=.env.local scripts/import-park-stamps.mts <folder>          # dry run
 *   npx tsx --env-file=.env.local scripts/import-park-stamps.mts <folder> --write  # import
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { neon } from '@neondatabase/serverless';
// Straight from the file: tsx can't see named exports through the package's export *.
import { stampFileParkCode } from '../../../packages/types/src/parkStamps';
import { sanitizeStampSvg } from '../src/lib/stampSvg';

const [folder, flag] = process.argv.slice(2);
if (!folder) throw new Error('Usage: import-park-stamps.mts <folder> [--write]');
const write = flag === '--write';
const sql = neon(process.env.DATABASE_URL!);

const parks = (await sql`SELECT park_code, name FROM parks`) as { park_code: string; name: string }[];
const names = new Map(parks.map(p => [p.park_code, p.name]));
const existing = new Map(((await sql`SELECT park_code, version FROM park_stamps`) as { park_code: string; version: string }[]).map(r => [r.park_code, r.version]));

const plan: { code: string; svg: string; ink: string; version: string; file: string; note: string }[] = [];
const problems: string[] = [];
for (const file of readdirSync(folder).filter(f => f.toLowerCase().endsWith('.svg')).sort()) {
  const raw = readFileSync(join(folder, file), 'utf8');
  const result = sanitizeStampSvg(raw);
  if ('error' in result) { problems.push(`${file}: ${result.error}`); continue; }
  const code = stampFileParkCode(file, result.parkCode, new Set(names.keys()));
  if (!code) { problems.push(`${file}: no park matches`); continue; }
  if (plan.some(p => p.code === code)) { problems.push(`${file}: a second file for ${code}`); continue; }
  const was = existing.get(code);
  const note = was === result.version ? 'unchanged' : was ? 'replace' : 'new';
  plan.push({ code, svg: result.svg, ink: result.ink, version: result.version, file, note });
  if (result.warnings.length) problems.push(`${file}: ${result.warnings.join('; ')} (imported anyway)`);
}

for (const p of plan) console.log(`${p.note.padEnd(9)} ${p.code.padEnd(5)} ${p.ink}  ${p.file} → ${names.get(p.code)}`);
if (problems.length) console.log('\n' + problems.join('\n'));
const todo = plan.filter(p => p.note !== 'unchanged');
console.log(`\n${plan.length} matched, ${todo.length} to write, ${problems.length} notes.`);

if (!write) { console.log('Dry run. Add --write to import.'); process.exit(0); }
for (const p of todo) {
  await sql`
    INSERT INTO park_stamps (park_code, svg, ink, version)
    VALUES (${p.code}, ${p.svg}, ${p.ink}, ${p.version})
    ON CONFLICT (park_code) DO UPDATE SET svg = EXCLUDED.svg, ink = EXCLUDED.ink, version = EXCLUDED.version, updated_at = now()
  `;
}
console.log(`Imported ${todo.length}.`);
