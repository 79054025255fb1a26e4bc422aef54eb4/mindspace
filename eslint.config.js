const { defineConfig } = require('eslint/config');
const expo = require('eslint-config-expo/flat');
const prettier = require('eslint-config-prettier/flat');

module.exports = defineConfig([
  expo,
  // Prettier gère la mise en forme : on coupe les règles de style d'ESLint.
  prettier,
  {
    ignores: ['dist/**', 'web-build/**', '.expo/**', 'node_modules/**'],
  },
  {
    // Règles « React Compiler » : elles signalent des patterns existants du moteur
    // (refs mises à jour pendant le rendu, gestes) qu'on ne réécrit pas sans les tester
    // sur iPhone. On les garde visibles en avertissement ; à corriger dans une tâche dédiée.
    rules: {
      'react-hooks/refs': 'warn',
      'react-hooks/purity': 'warn',
      'react-hooks/immutability': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
    },
  },
]);
