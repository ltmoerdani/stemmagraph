import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  // .worktrees/** excluded so parallel git worktrees never produce false lint errors
  // S-04: non-production archives/scratch are ignored so lint only sweeps source code
  { ignores: ['dist', 'src/lib/gedcom/vendor/**', '.worktrees/**', '.qa-worktree/**', '.qa-archive/**', '.probe-wake/**', '.tmp-*/**', 'tmp*/**', '*.log'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      // Underscore prefix = parameter intentionally unused (signature compat, mock rest args).
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      // React Compiler rules — downgrade to warn for Phase 1, will fix in security hardening phase
      'react-hooks/purity': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/refs': 'off',
      'react-hooks/immutability': 'warn',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  }
);
