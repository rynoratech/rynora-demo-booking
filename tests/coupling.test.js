import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import test from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git') continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p, out);
    else if (/\.(js|mjs|cjs|ts|tsx|json)$/i.test(name)) out.push(p);
  }
  return out;
}

test('AUT has zero @rynora imports and does not depend on Rynora packages', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  for (const name of Object.keys(deps || {})) {
    assert.ok(!name.startsWith('@rynora/'), `forbidden dependency ${name}`);
  }

  // Documentation may mention @rynora as a forbidden boundary; scan executable sources only.
  const banned = [
    /from\s+['"]@rynora\//,
    /require\(\s*['"]@rynora\//,
    /from\s+['"]\.\.\/\.\.\/packages\//,
    /require\(\s*['"].*packages\/(api|mvp)\//,
  ];

  for (const file of walk(ROOT)) {
    if (file.includes(`${ROOT}/node_modules/`)) continue;
    const text = readFileSync(file, 'utf8');
    for (const re of banned) {
      assert.ok(!re.test(text), `coupling hit in ${file} via ${re}`);
    }
  }

  assert.ok(!('workspaces' in pkg), 'AUT must not declare npm workspaces');
});
