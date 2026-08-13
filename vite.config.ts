import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Emits background.js and content.js at the dist root (fixed names the manifest
// references) while the React config app is built as index.html + hashed assets.
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      input: {
        index: './index.html',
        background: './src/background.ts',
        content: './src/content.ts',
      },
      output: {
        entryFileNames: (chunk) => {
          if (chunk.name === 'background') return 'background.js'
          if (chunk.name === 'content') return 'content.js'
          return 'assets/[name]-[hash].js'
        },
      },
    },
  },
})
