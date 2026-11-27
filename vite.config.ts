import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { localDbPlugin } from './vite-plugin-local-db.ts'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'

function staticCompressionPlugin(): Plugin {
  return {
    name: 'static-compression',
    apply: 'build',
    enforce: 'post',
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, 'dist')
      if (!fs.existsSync(distDir)) return

      function walkAndCompress(dir: string) {
        const files = fs.readdirSync(dir)
        for (const file of files) {
          const fullPath = path.join(dir, file)
          const stat = fs.statSync(fullPath)
          if (stat.isDirectory()) {
            walkAndCompress(fullPath)
          } else if (/\.(js|css|html|svg|json)$/i.test(file) && !/\.(gz|br)$/i.test(file)) {
            const content = fs.readFileSync(fullPath)
            if (content.length > 512) {
              const gz = zlib.gzipSync(content, { level: 9 })
              fs.writeFileSync(`${fullPath}.gz`, gz)
              const br = zlib.brotliCompressSync(content, {
                params: {
                  [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
                },
              })
              fs.writeFileSync(`${fullPath}.br`, br)
            }
          }
        }
      }

      walkAndCompress(distDir)

      // Inject all built assets into dist/sw.js for 100% complete offline precaching
      const swPath = path.join(distDir, 'sw.js')
      if (fs.existsSync(swPath)) {
        const assetUrls: string[] = []
        function collectAssets(dir: string) {
          for (const entry of fs.readdirSync(dir)) {
            const full = path.join(dir, entry)
            if (fs.statSync(full).isDirectory()) {
              collectAssets(full)
            } else if (
              /\.(js|css|woff2?|ttf|svg|png|ico)$/i.test(entry) &&
              !/\.(gz|br)$/i.test(entry) &&
              full !== swPath
            ) {
              const rel = '/' + path.relative(distDir, full).replace(/\\/g, '/')
              assetUrls.push(rel)
            }
          }
        }
        collectAssets(distDir)
        const swContent = fs.readFileSync(swPath, 'utf8')
        const injected = swContent.replace(
          '/* __BUILD_ASSETS__ */',
          assetUrls.map((u) => JSON.stringify(u)).join(',\n  ')
        )
        fs.writeFileSync(swPath, injected)
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), localDbPlugin(), staticCompressionPlugin()],
  server: {
    host: '127.0.0.1', // Strictly local to this machine only (not exposed on Wi-Fi/LAN)
    port: 5174,
  },
  build: {
    target: 'es2020',
    cssCodeSplit: true,
    cssMinify: 'lightningcss',
    sourcemap: false,
    minify: true,
    rollupOptions: {
      output: {
        manualChunks(id: string) {
          if (id.includes('node_modules/react') || id.includes('node_modules/react-dom')) {
            return 'vendor-react';
          }
          if (id.includes('node_modules/clsx') || id.includes('node_modules/tailwind-merge') || id.includes('node_modules/canvas-confetti')) {
            return 'vendor-utils';
          }
        },
      },
    },
    chunkSizeWarningLimit: 1000,
  },
})

