import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: {
    // Resolves the `@/*` alias from tsconfig.json (built into Vite 8).
    tsconfigPaths: true,
    alias: {
      // Next.js resolves `import 'server-only'` itself (it isn't an installed
      // package), so server modules that use it need a stand-in here.
      'server-only': fileURLToPath(new URL('./test/stubs/server-only.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    setupFiles: ['./test/setup.ts'],
    include: ['**/*.test.{ts,tsx}'],
    exclude: ['node_modules/**', '.next/**', 'e2e/**'],
    // Before each test: clear call history, and put every mock back to the
    // implementation it was created with. Without mockReset, a
    // mockImplementation() on a module mock (such as auth) leaks into later
    // tests in the same file.
    clearMocks: true,
    mockReset: true,
    restoreMocks: true,
    unstubEnvs: true,
    unstubGlobals: true,
  },
});
