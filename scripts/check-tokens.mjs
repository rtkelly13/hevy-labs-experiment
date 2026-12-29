/**
 * Enforces @rtkelly-labs/design-system's role-addressed colour rules at budget zero:
 * no hex literals, no raw palette hue classes, no legacy aliases, no `dark:` overrides.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TOKEN_RULES, scanTokenRules } from '@rtkelly-labs/design-system';

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src');

function walk(dir, found = []) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, found);
    } else if (/\.(tsx?|css|mdx)$/.test(entry)) {
      found.push(full);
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

console.log(`Tokens OK: ${files.length} files, 0 violations.`);
