// Copies the backend's API description into this repo: `pnpm api:sync`.
//
// The backend (onserve) generates and commits openapi/openapi.json. This copies it to
// lib/api/openapi.json, from which `pnpm api:types` generates lib/api/schema.d.ts.
// By default it reads the sibling checkout (../onserve); set OPENAPI_SPEC to read another file,
// for example `OPENAPI_SPEC=../../T006/onserve/openapi/openapi.json pnpm api:sync`.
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

const spec = JSON.parse(readFileSync(source, 'utf8'));
if (typeof spec.openapi !== 'string' || typeof spec.paths !== 'object') {
  console.error(`api:sync: ${source} is not an OpenAPI description.`);
  process.exit(1);
}

copyFileSync(source, target);
console.log(`api:sync: copied ${source} to ${relative(root, target)} (OpenAPI ${spec.openapi}).`);
console.log('Now run `pnpm api:types` and commit both files.');
