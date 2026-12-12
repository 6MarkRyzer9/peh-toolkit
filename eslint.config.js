export default [
  {
    files: ['js/**/*.js', 'tests/**/*.js', 'scripts/**/*.mjs', 'service-worker.js'],
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    rules: {
      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 4],
      'no-unused-vars': 'error',
      eqeqeq: 'error',
    },
  },
];
