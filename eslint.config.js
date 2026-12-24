import hooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/** Module boundaries from the constitution, expressed as import rules. */
const forbid = (files, patterns, message) => ({
  files,
  rules: { 'no-restricted-imports': ['error', { patterns: [{ group: patterns, message }] }] },
});

const noClocks = {
  files: ['src/domain/**', 'src/layout/**', 'src/simulation/**', 'src/scene/themes/**'],
  rules: {
    'no-restricted-properties': [
      'error',
      { object: 'Math', property: 'random', message: 'Use a seeded generator from domain/random.' },
      { object: 'Date', property: 'now', message: 'Time is an input here.' },
      { object: 'performance', property: 'now', message: 'Time is an input here.' },
    ],
    'no-restricted-globals': ['error', 'fetch', 'document', 'window', 'setTimeout', 'setInterval'],
  },
};

export default tseslint.config(
  { ignores: ['dist', 'coverage', 'playwright-report', 'test-results', '.specify', '.claude', 'demo'] },
  ...tseslint.configs.strict,
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': hooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'error',
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-restricted-syntax': [
        'error',
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'Repository content is text only.' },
        { selector: "MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]", message: 'Repository content is text only.' },
      ],
    },
  },
  noClocks,
  forbid(['src/domain/**'], ['three', 'react*', '../*'], 'The domain depends on nothing.'),
  forbid(
    ['src/layout/**', 'src/simulation/**', 'src/code/**'],
    ['three', 'react*', '**/scene/**', '**/ui/**', '**/app/**', '**/source/**'],
    'Pure modules depend on the domain and the plan only.',
  ),
  forbid(['src/scene/**'], ['react*', '**/source/**', '**/ui/**', '**/app/**'], 'The scene receives data and emits events.'),
  forbid(['src/ui/**'], ['three', '**/scene/**'], 'The interface talks to the controller.'),
);
