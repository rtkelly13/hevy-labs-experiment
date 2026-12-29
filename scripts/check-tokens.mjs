/**
 * Enforces @rtkelly-labs/design-system's role-addressed colour rules at budget zero
 * across all UI/HUD code: no hex literals, no raw palette hue classes, no legacy aliases,
 * no `dark:` overrides.
 *
 * The Canvas 2D game world's material palette (`components/gym/palette.ts`) is
 * explicitly excluded because it colours pixel-art game sprites rather than HUD chrome.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKEN_RULES, scanTokenRules } from '@rtkelly-labs/design-system';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');
const SKIP_RELATIVE = new Set([
  'components/gym/palette.ts',
  'components/gym/voxel/materials.ts',
  'components/gym/topdown/topdownPalette.ts',
]);

function walk(dir, found = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, found);
    } else if (/\.(tsx?|css|mdx)$/.test(entry)) {
      const rel = path.relative(SRC, full).split(path.sep).join('/');
      if (!SKIP_RELATIVE.has(rel)) {
        found.push(full);
      }
    }
  }
  return found;
}

const files = walk(SRC);
const findings = files.flatMap((file) =>
  scanTokenRules(readFileSync(file, 'utf8')).map((finding) => ({
    ...finding,
    file: path.relative(SRC, file),
  })),
);

if (findings.length > 0) {
  const fixes = Object.fromEntries(TOKEN_RULES.map((rule) => [rule.id, rule.fix]));
  console.error(`\nColour addressed outside the design-system role vocabulary (${findings.length}):\n`);
  for (const f of findings) {
    console.error(`  src/${f.file}:${f.line}  ${f.match}  -> ${fixes[f.ruleId]}`);
  }
  process.exit(1);
}

console.log(`Tokens OK: ${files.length} HUD/app files checked, 0 violations.`);
