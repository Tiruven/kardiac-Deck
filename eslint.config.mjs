import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';

const kardiacPlugin = {
  rules: {
    'no-hardcoded-jsx-text': {
      meta: {
        type: 'problem',
        docs: { description: 'Disallow hardcoded natural-language JSX text in web components' },
        schema: [],
      },
      create(context) {
        return {
          JSXText(node) {
            const trimmed = node.value.trim();
            if (!trimmed) return;
            // Allow pure punctuation, numbers, symbols, and single separators (e.g. |, /, $, #, x, :)
            if (/^[\d\s.,:;!?@#$%^&*()_+\-=[\]{}<>/\\|~]+$/.test(trimmed)) return;
            if (/^[A-Za-z0-9]{1,2}$/.test(trimmed)) return;
            if (/[A-Za-z]{3,}/.test(trimmed)) {
              context.report({
                node,
                message: `Hardcoded JSX text "${trimmed.slice(0, 40)}" must come from i18n t(...)`,
              });
            }
          },
        };
      },
    },
  },
};

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/.turbo/**',
      '**/coverage/**',
      '**/playwright-report/**',
      '**/test-results/**',
      'apps/web/dev-dist/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: ['apps/web/src/**/__tests__/**'],
    plugins: {
      'react-hooks': reactHooks,
      kardiac: kardiacPlugin,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'kardiac/no-hardcoded-jsx-text': 'error',
    },
  },
  {
    files: ['packages/ui-cards/**/*.{ts,tsx}'],
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
    },
  },
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },
);
