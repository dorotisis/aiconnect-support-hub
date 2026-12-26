import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';
import pkg from './package.json' with { type: 'json' };

export default defineConfig({
  base: './',
  plugins: [react()],
  define: {
    __SDK_VERSION__: JSON.stringify(pkg.dependencies['@tensorpass/aiconnect']),
    __REACT_SDK_VERSION__: JSON.stringify(pkg.dependencies['@tensorpass/aiconnect-react']),
  },
  test: { environment: 'jsdom', testTimeout: 15000 },
});
