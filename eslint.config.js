import js from '@eslint/js';
import globals from 'globals';
export default [
 {ignores:['node_modules/**','dist/**','playwright-report/**','test-results/**','.codegraph/**']},
 js.configs.recommended,
 {languageOptions:{ecmaVersion:'latest',sourceType:'module',globals:{...globals.node,...globals.browser}},rules:{'no-unused-vars':['error',{argsIgnorePattern:'^_',caughtErrors:'none'}]}}
];
