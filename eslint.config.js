import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

// The browser holds no game rules: it draws the view the server sends.
const gameTypesOnly = {
  regex: '^@party-quiz/game(/|$)|/game/(src|dist)(/|$)',
  allowTypeImports: true,
  message: 'Import only types from the game package.',
};

const noParentImports = {
  regex: '(^|/)\\.\\.(/|$)',
  message: 'Import from another folder with @/, which points to src.',
};

const otherScreens = (names) => ({
  regex: `^@/screens/(${names.join('|')})(/|$)`,
  message: 'Screens do not import each other: move common code to src/shared.',
});

const restrictImports = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': ['error', { patterns }],
  // The rule above does not see import() expressions.
  'no-restricted-syntax': [
    'error',
    ...patterns.map(({ regex, message }) => ({
      selector: `ImportExpression[source.value=/${regex.replaceAll('/', '\\u002F')}/]`,
      message,
    })),
  ],
});

const screens = ['tv', 'host', 'play'];
const tests = '**/*.test.{ts,tsx}';

export default defineConfig(
  globalIgnores(['**/dist']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['packages/web/src/**/*.{ts,tsx}'],
    extends: [reactHooks.configs.flat.recommended],
  },
  {
    files: ['packages/web/src/**/*.{ts,tsx}'],
    ignores: [tests, 'packages/web/src/dev/**'],
    rules: restrictImports(gameTypesOnly, noParentImports),
  },
  {
    files: [`packages/web/src/${tests}`, 'packages/web/src/dev/**/*.{ts,tsx}'],
    rules: restrictImports(noParentImports),
  },
  // A later block replaces the rule's options, so screens repeat the restrictions above.
  screens.flatMap((screen) => {
    const files = [`packages/web/src/screens/${screen}/**/*.{ts,tsx}`];
    const others = otherScreens(screens.filter((name) => name !== screen));
    return [
      {
        files,
        ignores: [tests],
        rules: restrictImports(gameTypesOnly, noParentImports, others),
      },
      {
        files: [`packages/web/src/screens/${screen}/${tests}`],
        rules: restrictImports(noParentImports, others),
      },
    ];
  }),
);
