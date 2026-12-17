import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const workspace = process.cwd();
const sharedRoots = [
  'apps/web/src/components',
  'apps/web/src/hooks',
  'apps/web/src/lib',
  'apps/web/src/utils',
  'apps/web/src/constants',
  'apps/web/src/apis',
];
const sourceExtensions = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx']);
const importPattern = /\b(?:import|export)\s+(?:[^'";]*?\s+from\s*)?(['"])([^'"\n]+)\1|\bimport\s*\(\s*(['"])([^'"\n]+)\3\s*\)/g;
const violations = [];

async function visit(directory) {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }

  for (const entry of entries) {
    const filePath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await visit(filePath);
      continue;
    }
    if (!sourceExtensions.has(path.extname(entry.name))) continue;

    const source = await readFile(filePath, 'utf8');
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[2] ?? match[4];
      const normalized = specifier.startsWith('@/')
        ? path.posix.normalize(`apps/web/src/${specifier.slice(2)}`)
        : path.posix.normalize(path.posix.join(path.posix.dirname(path.relative(workspace, filePath)), specifier));
      if (normalized.split('/').includes('features')) {
        const line = source.slice(0, match.index).split('\n').length;
        violations.push(`${path.relative(workspace, filePath)}:${line} imports ${specifier}`);
      }
    }
  }
}

for (const root of sharedRoots) {
  await visit(path.join(workspace, root));
}

if (violations.length > 0) {
  console.error('公共组件层不能依赖业务 feature：');
  for (const violation of violations) console.error(`  ${violation}`);
  process.exitCode = 1;
} else {
  console.log('组件依赖边界检查通过。');
}
