import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

/**
 * LINT DEBT, tracked as task T007. This list must only shrink.
 *
 * Each file below broke these rules when lint was first enforced (task T002).
 * For that file only, those rules warn instead of failing lint. Every other
 * file, and every new file, gets the full rules. When you fix a file, delete
 * its entry. Never add one.
 */
const lintDebt = {
  "app/(main)/projects/[id]/page.tsx": ["react-hooks/error-boundaries"],
  "app/api/v1/google/callback/route.ts": ["@typescript-eslint/no-explicit-any"],
  "components/agent/ai-assistant-chat.tsx": ["react-hooks/purity"],
  "components/dashboard/notification-bell.tsx": ["@typescript-eslint/no-explicit-any"],
  "components/documents/document-upload-zone.tsx": ["@typescript-eslint/no-explicit-any"],
  "components/finance/transaction-list.tsx": [
    "react-hooks/preserve-manual-memoization",
    "react-hooks/set-state-in-effect",
  ],
  "components/goal/goal-list.tsx": ["react-hooks/set-state-in-effect"],
  "components/landing/landing-nav.tsx": ["@next/next/no-html-link-for-pages"],
  "components/landing/landing-personas.tsx": ["react-hooks/set-state-in-effect"],
  "components/landing/landing-social-proof.tsx": ["react-hooks/set-state-in-effect"],
  "components/project/project-list.tsx": ["react-hooks/set-state-in-effect"],
  "components/settings/settings-view.tsx": [
    "@typescript-eslint/no-explicit-any",
    "react-hooks/set-state-in-effect",
  ],
  "components/task/task-list.tsx": ["react-hooks/set-state-in-effect"],
  "lib/api/server-api-client.ts": ["@typescript-eslint/no-explicit-any"],
  "lib/api/service/agent-service.ts": ["@typescript-eslint/no-explicit-any"],
  "lib/api/service/document-service.ts": ["@typescript-eslint/no-explicit-any"],
  "lib/api/service/finance-service.ts": ["@typescript-eslint/no-explicit-any"],
  "lib/api/service/goal-service.ts": ["@typescript-eslint/no-explicit-any"],
  "lib/api/service/project-service.ts": ["@typescript-eslint/no-explicit-any"],
  "lib/api/service/task-service.ts": ["@typescript-eslint/no-explicit-any"],
  "lib/api/service/vault-service.ts": ["@typescript-eslint/no-explicit-any"],
  "lib/auth/auth.config.ts": ["@typescript-eslint/no-explicit-any"],
};

// `files` takes glob patterns: escape ( ) [ ] so each entry matches only
// that exact path.
const exactPath = (path) => path.replace(/[()[\]{}*?!+@]/g, "\\$&");

const lintDebtOverrides = Object.entries(lintDebt).map(([path, rules]) => ({
  name: `lint-debt-T007/${path}`,
  files: [exactPath(path)],
  rules: Object.fromEntries(rules.map((rule) => [rule, "warn"])),
}));

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...lintDebtOverrides,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Generated from lib/api/openapi.json by `pnpm api:types`: never edited by hand.
    "lib/api/schema.d.ts",
    // Test output (Playwright reports can contain bundled scripts).
    "coverage/**",
    "test-results/**",
    "playwright-report/**",
    "blob-report/**",
  ]),
]);

export default eslintConfig;
