import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/.angular/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // ADR-0001: the engine is a deterministic, framework-free library. A single
    // clock read or unseeded random silently destroys replayability, and the
    // damage stays invisible until a server tries to verify an action log — so
    // this is enforced here rather than left to vigilance.
    files: ['packages/engine/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'MemberExpression[object.name="Math"][property.name="random"]',
          message: 'ADR-0001: randomness must come from a seeded PRNG — Math.random breaks replay.',
        },
        {
          selector:
            'MemberExpression[object.name="Date"][property.name=/^(now|parse|UTC)$/]',
          message: 'ADR-0001: time is passed into the engine as a parameter, never read from the clock.',
        },
        {
          selector: 'NewExpression[callee.name="Date"]',
          message: 'ADR-0001: time is passed into the engine as a parameter, never read from the clock.',
        },
        {
          selector: 'MemberExpression[object.name="performance"][property.name="now"]',
          message: 'ADR-0001: time is passed into the engine as a parameter, never read from the clock.',
        },
      ],
      'no-restricted-imports': ['error', { patterns: ['@angular/*', 'node:*', 'fs', 'path'] }],
    },
  },
);
