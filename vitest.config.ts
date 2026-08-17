import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    // jsdom gives the DOM APIs the insertion tests need; the pure/logic tests
    // run fine under it too.
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
})
