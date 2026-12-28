import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/', 'dist-demo/', 'data/', 'node_modules/', 'playwright-report/', 'test-results/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,mjs,jsx}'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', parserOptions: { ecmaFeatures: { jsx: true } }, globals: { ...globals.browser, ...globals.node } },
    rules: { 'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^[A-Z]' }] },
  },
  { files: ['client/public/sw.js'], languageOptions: { sourceType: 'script', globals: globals.serviceworker } },
];
