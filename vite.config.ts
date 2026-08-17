import { defineConfig, type UserConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Two build passes (see package.json "build"):
//
//   1. default mode  -> the React options/popup page (index.html) and the
//      background service worker (background.js, an ES module — allowed for MV3
//      service workers, so it may share hashed chunks).
//
//   2. `--mode content` -> the content script, built as a single self-contained
//      IIFE (content.js). Classic MV3 content scripts cannot use ES `import`, so
//      it must have zero external chunks; inlineDynamicImports guarantees that.
export default defineConfig(({ mode }): UserConfig => {
  if (mode === 'content') {
    return {
      build: {
        emptyOutDir: false,
        rollupOptions: {
          input: { content: './src/content.ts' },
          output: {
            format: 'iife',
            entryFileNames: 'content.js',
            inlineDynamicImports: true,
          },
        },
      },
    }
  }

  return {
    plugins: [react()],
    build: {
      // Chrome will not reuse a preloaded chrome-extension:// module
      // ("cross-world extension resource mismatch"), so the hint only
      // double-fetches the chunk and logs console warnings. Chunks are
      // static imports of the entry and load from disk either way.
      modulePreload: false,
      rollupOptions: {
        input: {
          index: './index.html',
          background: './src/background.ts',
        },
        output: {
          entryFileNames: (chunk) =>
            chunk.name === 'background' ? 'background.js' : 'assets/[name]-[hash].js',
        },
      },
    },
  }
})
