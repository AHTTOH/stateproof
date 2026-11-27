// Separate from vite.config.ts: the app build needs STATEPROOF_NETWORK and ZK parameters,
// the engine tests need neither.
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['test/**/*.test.ts'],
    testTimeout: 60_000,
  },
});
