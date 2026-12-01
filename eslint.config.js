import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['node_modules/', 'coverage/', 'reports/', '.stryker-tmp/'] },
  js.configs.recommended,
  {
    files: ['**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      // Definición de terminado (03 §11): sin console.log en el código de la app; se usa el logger.
      'no-console': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrors: 'none' }],
      eqeqeq: ['error', 'always'],
      'prefer-const': 'error',
    },
  },
  {
    files: ['**/*.cjs'],
    languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } },
    // app.cjs escribe en la salida de errores si la app no puede iniciar (todavía no hay logger).
    rules: { 'no-console': 'off' },
  },
  {
    files: ['scripts/**/*.js', 'test/**/*.js'],
    rules: { 'no-console': 'off' },
  },
];
