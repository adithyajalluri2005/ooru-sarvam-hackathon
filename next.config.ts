import type { NextConfig } from 'next';

const config: NextConfig = {
  // The prompt file is read while the app runs, so it has to be shipped with the server.
  outputFileTracingIncludes: { '/api/*': ['./prompts/ooru-prompt.md'] },
  poweredByHeader: false,
};

export default config;
