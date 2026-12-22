import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTs from 'eslint-config-next/typescript';

const PURE_BANNED_IMPORTS = [
  'react',
  'react-dom',
  'react/*',
  'react-dom/*',
  'next',
  'next/*',
  'zustand',
  'zustand/*',
  'motion',
  'motion/*',
  'lucide-react',
  'lucide-react/*',
  'shiki',
  'shiki/*',
  '@/renderers',
  '@/renderers/*',
  '@/workers',
  '@/workers/*',
  '@/features',
  '@/features/*',
  '@/stores',
  '@/stores/*',
  '@/components',
  '@/components/*',
  '@/app',
  '@/app/*',
  '**/renderers/**',
  '**/workers/**',
  '**/features/**',
  '**/stores/**',
  '**/components/**',
  '**/app/**',
];

const PURE_BANNED_GLOBALS = [
  { name: 'window', message: 'Pure engine/algorithm code must not access DOM globals.' },
  { name: 'document', message: 'Pure engine/algorithm code must not access DOM globals.' },
  { name: 'navigator', message: 'Pure engine/algorithm code must not access browser globals.' },
  { name: 'localStorage', message: 'Pure engine/algorithm code must not access storage globals.' },
  { name: 'sessionStorage', message: 'Pure engine/algorithm code must not access storage globals.' },
  { name: 'performance', message: 'Algorithms must not read clocks; keep traces deterministic.' },
  { name: 'requestAnimationFrame', message: 'Pure code must not schedule frames.' },
  { name: 'cancelAnimationFrame', message: 'Pure code must not cancel frames.' },
  { name: 'fetch', message: 'Pure engine/algorithm code must not perform network I/O.' },
  { name: 'HTMLElement', message: 'Pure engine/algorithm code must not reference DOM types.' },
  { name: 'Element', message: 'Pure engine/algorithm code must not reference DOM types.' },
];

const PURE_BANNED_PROPERTIES = [
  {
    object: 'Math',
    property: 'random',
    message: 'Use the seeded rng passed into run(input, rng) for deterministic traces.',
  },
  {
    object: 'Date',
    property: 'now',
    message: 'Algorithms must not read the wall clock.',
  },
];

const eslintConfig = [
  {
    ignores: [
      '.next/**',
      'out/**',
      'node_modules/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'next-env.d.ts',
    ],
  },
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
    },
  },
  {
    files: ['src/core/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            ...PURE_BANNED_IMPORTS,
            '@/algorithms',
            '@/algorithms/*',
            '**/algorithms/**',
          ],
        },
      ],
      'no-restricted-globals': ['error', ...PURE_BANNED_GLOBALS],
      'no-restricted-properties': ['error', ...PURE_BANNED_PROPERTIES],
    },
  },
  {
    files: ['src/algorithms/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: PURE_BANNED_IMPORTS,
        },
      ],
      'no-restricted-globals': ['error', ...PURE_BANNED_GLOBALS],
      'no-restricted-properties': ['error', ...PURE_BANNED_PROPERTIES],
    },
  },
  {
    files: ['src/renderers/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            '@/algorithms',
            '@/algorithms/*',
            '@/workers',
            '@/workers/*',
            '@/features',
            '@/features/*',
            '@/app',
            '@/app/*',
            '**/algorithms/**',
            '**/workers/**',
            '**/features/**',
            '**/app/**',
          ],
        },
      ],
    },
  },
  {
    files: ['src/workers/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            'react',
            'react-dom',
            'react/*',
            'react-dom/*',
            'next',
            'next/*',
            '@/renderers',
            '@/renderers/*',
            '@/features',
            '@/features/*',
            '@/stores',
            '@/stores/*',
            '@/components',
            '@/components/*',
            '@/app',
            '@/app/*',
            '**/renderers/**',
            '**/features/**',
            '**/stores/**',
            '**/components/**',
            '**/app/**',
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'window', message: 'Workers must not reference window.' },
        { name: 'document', message: 'Workers must not reference document.' },
        { name: 'HTMLElement', message: 'Workers must not reference DOM types.' },
      ],
    },
  },
  {
    files: ['src/features/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: ['@/app', '@/app/*', '**/app/**'],
        },
      ],
    },
  },
];

export default eslintConfig;
