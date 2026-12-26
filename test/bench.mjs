// A throwaway copy of the suite's code with its own rows, for the tests and the sample builder: actions run in it the
// way the app runs them (HALFDESK_RECORDS_IN and _OUT), and their changes are kept in memory.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const project = join(dirname(fileURLToPath(import.meta.url)), '..');
export function makeBench(rows = {}) {
  const root = mkdtempSync(join(tmpdir(), 'clip-bench-'));
  for (const d of ['lib', 'scripts', 'dashboard/lib']) cpSync(join(project, 'suite', d), join(root, d), { recursive: true });
  mkdirSync(join(root, 'inbox'), { recursive: true });
  let made = 0;
  const bench = {
    root, rows,
    path: (...p) => join(root, ...p),
    apply(lines) {
      for (const l of lines) {
        const list = (rows[l.collection] ??= []);
        const id = l.id ?? `made-${++made}`;
        const at = list.findIndex((r) => r.id === id);
        if (l.op === 'delete') { if (at >= 0) list.splice(at, 1); } else if (at >= 0) Object.assign(list[at], l.fields); else list.push({ id, ...l.fields });
      }
    },
    run(script, args = [], env = {}) {
      const dir = mkdtempSync(join(tmpdir(), 'clip-run-'));
      const input = join(dir, 'in.json'), output = join(dir, 'out.jsonl');
      writeFileSync(input, JSON.stringify(rows));
      return new Promise((done) => {
        const child = spawn(process.execPath, [join(root, 'scripts', `${script}.mjs`), ...args.map(String)], { cwd: root, env: { ...process.env, HALFDESK_RECORDS_IN: input, HALFDESK_RECORDS_OUT: output, ...env } });
        let out = '', err = '';
        child.stdout.on('data', (d) => (out += d));
        child.stderr.on('data', (d) => (err += d));
        child.on('close', (code) => {
          const changes = existsSync(output) ? readFileSync(output, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
          bench.apply(changes);
          rmSync(dir, { recursive: true, force: true });
          done({ code, out, err, changes, result: /RESULT: (.*)/.exec(out)?.[1] ?? null });
        });
      });
    },
    done: () => rmSync(root, { recursive: true, force: true }),
  };
  return bench;
}
