import nextVitals from 'eslint-config-next/core-web-vitals';
import nextTypescript from 'eslint-config-next/typescript';

const config = [
  { ignores: ['.next/**', 'legacy/**', 'reference/**', 'next-env.d.ts'] },
  ...nextVitals,
  ...nextTypescript,
  // Plain Node scripts, so a loop variable called "module" is harmless there.
  { files: ['scripts/**'], rules: { '@next/next/no-assign-module-variable': 'off' } },
];

export default config;
