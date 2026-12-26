// The dev page's demo data: the sample, put on the desk by the suite's own add-sample. Usage: node dev/seed-data.mjs
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { project } from '../test/bench.mjs';

const suite = join(project, 'suite'), tmp = mkdtempSync(join(tmpdir(), 'seed-'));
for (const d of ['clips', 'exports', 'data']) rmSync(join(suite, d), { recursive: true, force: true });
writeFileSync(join(tmp, 'in.json'), '{}');
console.log(execFileSync(process.execPath, [join(suite, 'scripts/add-sample.mjs')], { cwd: suite, env: { ...process.env, HALFDESK_RECORDS_IN: join(tmp, 'in.json'), HALFDESK_RECORDS_OUT: join(tmp, 'out.jsonl') } }).toString().trim());
const files = {};
readFileSync(join(tmp, 'out.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)).forEach((l, i) => {
  const id = l.id ?? createHash('sha256').update(`${l.collection}${i}`).digest('hex').slice(0, 12);
  (files[l.collection] ??= []).push(JSON.stringify({ v: 1, at: 1796112000000 + i * 60000, op: 'upsert', id, fields: l.fields, by: { kind: 'user', runId: null, stepId: null } }));
});
for (const [name, lines] of Object.entries(files)) { mkdirSync(join(suite, 'data', name), { recursive: true }); writeFileSync(join(suite, 'data', name, 'edits-2026-12-01.jsonl'), `${lines.join('\n')}\n`); }
rmSync(tmp, { recursive: true, force: true });
