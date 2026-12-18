import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// Le backend a ses propres tests (node:test, `npm --prefix backend test`) : vitest ne couvre que le frontend.
export default mergeConfig(viteConfig, defineConfig({ test: { include: ['src/**/*.test.ts'] } }));
