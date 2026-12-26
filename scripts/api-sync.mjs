// Copies the backend's API description into this repo: `pnpm api:sync`.
//
// The backend (onserve) generates and commits openapi/openapi.json. This copies it to
// lib/api/openapi.json, from which `pnpm api:types` generates lib/api/schema.d.ts.
// By default it reads the sibling checkout (../onserve); set OPENAPI_SPEC to read another file,
// for example `OPENAPI_SPEC=../../T006/onserve/openapi/openapi.json pnpm api:sync`.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = resolve(root, process.env.OPENAPI_SPEC ?? '../onserve/openapi/openapi.json');
const target = resolve(root, 'lib/api/openapi.json');

if (!existsSync(source)) {
  console.error(
    `api:sync: ${source} not found.\n` +
      'Check out onserve next to elevateHq, or set OPENAPI_SPEC to the path of its openapi/openapi.json.',
  );
  process.exit(1);
}

const bytes = readFileSync(source);
const spec = JSON.parse(bytes.toString('utf8'));
if (typeof spec.openapi !== 'string' || typeof spec.paths !== 'object') {
  console.error(`api:sync: ${source} is not an OpenAPI description.`);
  process.exit(1);
}

/** The onserve commit the spec comes from, and whether the file differs from it. */
function sourceCommit(file) {
  const git = (...args) =>
    execFileSync('git', ['-C', dirname(file), ...args], { encoding: 'utf8' }).trim();
  try {
    const commit = git('rev-parse', '--short=12', 'HEAD');
    const branch = git('rev-parse', '--abbrev-ref', 'HEAD');
    const changed = git('status', '--porcelain', '--', file) !== '';
    return `${branch} ${commit}${changed ? ', with uncommitted changes to the spec' : ''}`;
  } catch {
    return 'not a git checkout';
  }
}

copyFileSync(source, target);
const sha256 = createHash('sha256').update(bytes).digest('hex');
console.log(`api:sync: copied ${source} to ${relative(root, target)} (OpenAPI ${spec.openapi}).`);
// For the pull request: which backend spec this copy is. CI can't check it (onserve is private).
console.log(`  onserve: ${sourceCommit(source)}`);
console.log(`  sha256:  ${sha256}`);
console.log('Now run `pnpm api:types` and commit both files.');
