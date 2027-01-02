import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { contentSecurityPolicy } from './src/contentSecurityPolicy.ts'

export default defineConfig({
  // GitHub Pages serves the app from https://<user>.github.io/ampai/
  base: '/ampai/',
  plugins: [react(), contentSecurityPolicy()],
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: './src/test-setup.ts',
  },
})
