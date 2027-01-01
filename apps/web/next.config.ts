import { resolve } from 'node:path';
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  // The container image copies a self-contained server instead of node_modules.
  ...(process.env.NEXT_OUTPUT === 'standalone'
    ? {
        output: 'standalone' as const,
        outputFileTracingRoot: resolve(process.cwd(), '../..'),
      }
    : {}),
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default nextConfig;
