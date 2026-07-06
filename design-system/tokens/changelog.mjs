#!/usr/bin/env node
/**
 * Token version history — appends a dated entry to VERSIONHISTORY.md.
 *
 * Diffs the token JSON in the working tree against the last commit (HEAD),
 * so it captures exactly what a Figma re-sync changed: tokens added, changed,
 * and removed — including per-mode (theme/breakpoint) overrides.
 *
 * Run AFTER editing tokens/*.json (typically right after build.mjs), BEFORE
 * committing:
 *
 *   node design-system/tokens/changelog.mjs \
 *     [--note "why this sync happened"] \
 *     [--figma-version "version name/ID or link"] \
 *     [--dry-run]
 *
 * No dependencies. Writes nothing when the tokens are unchanged.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..');
const HISTORY = join(REPO, 'VERSIONHISTORY.md');

const argv = process.argv.slice(2);
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};
const note = opt('--note');
const figmaVersion = opt('--figma-version');
const dryRun = argv.includes('--dry-run');

// flatten a token tree to "path" / "path [mode]" → value (aliases kept as-is)
function flatten(node, path, out) {
  if (node && typeof node === 'object' && '$value' in node) {
    out[path] = JSON.stringify(node.$value);
    for (const [mode, v] of Object.entries(node.$extensions?.['ds.modes'] || {})) {
      out[`${path} [${mode}]`] = JSON.stringify(v);
    }
    return;
  }
  if (node && typeof node === 'object') {
    for (const [k, child] of Object.entries(node)) {
      if (k.startsWith('$')) continue;
      flatten(child, path ? `${path}.${k}` : k, out);
    }
  }
}

// load all token files from a source: 'worktree' or a git rev like 'HEAD'
function loadTokens(rev) {
  const out = {};
  const files =
    rev === null
      ? readdirSync(HERE).filter((f) => f.endsWith('.json'))
      : execFileSync('git', ['ls-tree', '-r', '--name-only', rev, 'design-system/tokens/'], { cwd: REPO })
          .toString()
          .split('\n')
          .filter((f) => f.endsWith('.json'))
          .map((f) => f.split('/').pop());
  for (const file of files) {
    let raw;
    if (rev === null) {
      raw = readFileSync(join(HERE, file), 'utf8');
    } else {
      try {
        raw = execFileSync('git', ['show', `${rev}:design-system/tokens/${file}`], { cwd: REPO }).toString();
      } catch {
        continue; // file didn't exist at that rev
      }
    }
    flatten(JSON.parse(raw), '', out);
  }
  return out;
}

const before = loadTokens('HEAD');
const after = loadTokens(null);

const added = Object.keys(after).filter((k) => !(k in before)).sort();
const removed = Object.keys(before).filter((k) => !(k in after)).sort();
const changed = Object.keys(after)
  .filter((k) => k in before && before[k] !== after[k])
  .sort();

if (!added.length && !removed.length && !changed.length) {
  console.log('No token changes vs HEAD — nothing to log.');
  process.exit(0);
}

// pretty-print a stored JSON.stringify'd value ("#fff", 600, {composite…})
const show = (s) => {
  const v = JSON.parse(s);
  return typeof v === 'object' ? JSON.stringify(v) : String(v);
};

const today = new Date().toISOString().slice(0, 10);
let entry = `## ${today} — Token sync\n`;
if (figmaVersion) entry += `**Figma version:** ${figmaVersion}\n`;
if (note) entry += `**Note:** ${note}\n`;
entry += '\n';
if (changed.length) {
  entry += `### Changed\n${changed.map((k) => `- \`${k}\`: \`${show(before[k])}\` → \`${show(after[k])}\``).join('\n')}\n`;
}
if (added.length) {
  entry += `### Added\n${added.map((k) => `- \`${k}\`: \`${show(after[k])}\``).join('\n')}\n`;
}
if (removed.length) {
  entry += `### Removed\n${removed.map((k) => `- \`${k}\` (was \`${show(before[k])}\`)`).join('\n')}\n`;
}

if (dryRun) {
  console.log(entry);
  process.exit(0);
}

// insert newest-first: right after the "---" that ends the file intro
const MARKER = '\n---\n';
let history = existsSync(HISTORY)
  ? readFileSync(HISTORY, 'utf8')
  : `# Version History — <Design System Name>\n\nA log of every Figma → tokens sync: what changed in \`design-system/tokens/*.json\`,\nwhich Figma version it came from, and why. Appended by \`changelog.mjs\` at sync time.\nNewest first.\n${MARKER}`;
const i = history.indexOf(MARKER);
if (i === -1) {
  history += MARKER + '\n' + entry;
} else {
  const at = i + MARKER.length;
  history = history.slice(0, at) + '\n' + entry + history.slice(at);
}
writeFileSync(HISTORY, history);
console.log(
  `✓ ${relative(REPO, HISTORY)}: +${added.length} added, ~${changed.length} changed, -${removed.length} removed`,
);
