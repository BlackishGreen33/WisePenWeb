import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

test('Biome 运行完整的上游 Effect 规则', (t) => {
  const project = mkdtempSync(join(tmpdir(), 'wisepen-biome-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  cpSync(new URL('../biome.json', import.meta.url), join(project, 'biome.json'));
  for (const path of [
    'react-effects.js',
    'react-effect-context.js',
    'no-unnecessary-use-prefix.grit',
    'vendor',
  ]) {
    cpSync(new URL(path, import.meta.url), join(project, 'biome', path), { recursive: true });
  }

  const sourceDir = join(project, 'apps/web/src');
  mkdirSync(sourceDir, { recursive: true });
  writeFileSync(
    join(sourceDir, 'effects.tsx'),
    `
import { useEffect, useState } from 'react';
import { store, useQuery } from './sources';

function Panel({ open }: { open: boolean }) {
  const [clicked] = useState(false);
  const handlers = { report() {} };
  const clear = () => handlers.report();
  const whenClicked = () => { if (clicked) handlers.report(); };
  const run = whenClicked;
  useEffect(() => {
    run();
    if (open) handlers.report();
    { const check = () => { if (clicked) handlers.report(); }; check(); }
    { const check = () => { if (clicked) handlers.report(); }; check(); }
    queueMicrotask(() => { if (clicked) handlers.report(); });
  }, [open, run, clicked, handlers]);
  useEffect(() => {
    if (open) handlers.report();
    return clear;
  }, [open, clear, handlers]);
}

function Derived({ count }: { count: number }) {
  const [, setTotal] = useState(0);
  useEffect(() => { setTotal(count * 2); }, [count]);
}

function Chain() {
  const [selected] = useState(0);
  const [, setCount] = useState(0);
  useEffect(() => { setCount(1); }, [selected]);
}

function Adjust({ id }: { id: string }) {
  const [draft] = useState('');
  const [, setSelected] = useState(null);
  useEffect(() => { setSelected(null); }, [id]);
  return draft;
}

function Reset({ id }: { id: string }) {
  const [, setSelected] = useState(null);
  useEffect(() => { setSelected(null); }, [id]);
}

function Notify({ onChange }: { onChange: (value: string) => void }) {
  const [value] = useState('');
  useEffect(() => { onChange(value); }, [value, onChange]);
}

function Fetch({ onFetched }: { onFetched: (data: string) => void }) {
  const { data } = useQuery('/data');
  useEffect(() => { onFetched(data); }, [data, onFetched]);
}

function Subscribe() {
  const [, setSnapshot] = useState(0);
  useEffect(() => {
    setSnapshot(store.getSnapshot());
    store.subscribe(setSnapshot);
    return () => store.unsubscribe(setSnapshot);
  }, [store]);
}

function Initialize() {
  const [, setReady] = useState(false);
  useEffect(() => { setReady(true); }, []);
}
`,
  );
  writeFileSync(join(sourceDir, 'editing.tsx'), 'useEffect(() => { if () submit(); }, []);');

  const biome = fileURLToPath(new URL('../node_modules/@biomejs/biome/bin/biome', import.meta.url));
  const result = spawnSync(process.execPath, [biome, 'lint', '--reporter=json', 'apps/web/src'], {
    cwd: project,
    encoding: 'utf8',
  });
  assert.ok(result.stdout?.startsWith('{'), result.error?.message ?? result.stderr);
  const { diagnostics } = JSON.parse(result.stdout);
  assert.ok(
    diagnostics.some(
      ({ category, location }) => category === 'parse' && location.path.endsWith('editing.tsx'),
    ),
  );
  const reports = diagnostics.filter(({ category }) => category === 'plugin');
  const names = reports.map(({ message }) => /^\[([^\]]+)\]/u.exec(message)?.[1]).sort();
  assert.deepEqual(names, [
    'no-adjust-state-on-prop-change',
    'no-chain-state-updates',
    'no-derived-state',
    'no-event-handler',
    'no-event-handler',
    'no-event-handler',
    'no-event-handler',
    'no-external-store-subscription',
    'no-initialize-state',
    'no-pass-data-to-parent',
    'no-pass-live-state-to-parent',
    'no-reset-all-state-on-prop-change',
  ]);
  assert.ok(reports.every(({ severity }) => severity === 'warning'));
  const eventLines = reports
    .filter(({ message }) => message.startsWith('[no-event-handler]'))
    .map(({ location }) => location.start.line)
    .sort((left, right) => left - right);
  assert.deepEqual(eventLines, [9, 13, 14, 15]);
});
