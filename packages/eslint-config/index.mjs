import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import next from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

export default defineConfig(
  globalIgnores([
    '**/.next/**',
    '**/.next-e2e/**',
    '**/.next-admin-preview/**',
    '**/dist/**',
    '**/next-env.d.ts',
    'test-results/**',
  ]),
  { files: ['**/*.{js,cjs,mjs,ts,tsx}'], extends: [js.configs.recommended] },
  { files: ['**/*.{ts,tsx}'], extends: [tseslint.configs.recommended] },
  {
    files: ['apps/web/**/*.{ts,tsx}'],
    extends: [
      next.configs['core-web-vitals'],
      reactHooks.configs.flat.recommended,
    ],
    settings: { next: { rootDir: 'apps/web' } },
  },
);
