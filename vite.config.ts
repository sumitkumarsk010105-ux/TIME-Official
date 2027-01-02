import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { localDbPlugin } from './vite-plugin-local-db.ts'
import fs from 'node:fs'
import path from 'node:path'
import zlib from 'node:zlib'
import { createHash } from 'node:crypto'

function staticCompressionPlugin(): Plugin {
  let outDir = 'dist'
  return {
    name: 'static-compression',
    apply: 'build',
    enforce: 'post',
    configResolved(config) {
      outDir = config.build.outDir || 'dist'
    },
    closeBundle() {
      const distDir = path.resolve(import.meta.dirname, outDir)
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

      // Strip non-critical lazy chunk modulepreloads so first paint isn't delayed by PDF/report/analytics code.
      const indexHtmlPath = path.join(distDir, 'index.html')
      const NON_CRITICAL_PRELOAD_RE = /\/assets\/(PrintableReport|pdfGenerators|jspdf|html2canvas|purify|index\.es|analyticsMath|time_quotes_only)[^"' ]*\.js/i
      if (fs.existsSync(indexHtmlPath)) {
        const html = fs.readFileSync(indexHtmlPath, 'utf8')
        const trimmed = html.replace(
          /<link\s+rel="modulepreload"[^>]*href="([^"]+)"[^>]*>\s*/gi,
          (tag, href: string) => (NON_CRITICAL_PRELOAD_RE.test(href) ? '' : tag)
        )
        if (trimmed !== html) fs.writeFileSync(indexHtmlPath, trimmed)
      }

      // Inject core app-shell assets into dist/sw.js; exclude heavy lazy/desktop-only files (runtime-cached on demand).
      const PRECACHE_EXCLUDE_RE =
        /(^|\/)(desktop_icon\.ico|favicon\.ico)$|\.woff$|(^|\/)assets\/(jspdf|html2canvas|purify|pdfGenerators|index\.es|PrintableReport|PdfExportModal|EmailReportSettingsModal|CopyMonthDialog|HabitIconPickerModal|time_quotes_only)[^/]*\.js$/i
      const swPath = path.join(distDir, 'sw.js')
      if (fs.existsSync(swPath)) {
        const assetUrls: string[] = []
        const fingerprint = createHash('sha256')
        fingerprint.update(fs.readFileSync(indexHtmlPath))
        function collectAssets(dir: string) {
          for (const entry of fs.readdirSync(dir).sort()) {
            const full = path.join(dir, entry)
            if (fs.statSync(full).isDirectory()) {
              collectAssets(full)
            } else if (
              /\.(js|css|woff2?|ttf|svg|png|ico|json)$/i.test(entry) &&
              !/\.(gz|br)$/i.test(entry) &&
              full !== swPath
            ) {
              const rel = '/' + path.relative(distDir, full).split(path.sep).join('/')
              if (PRECACHE_EXCLUDE_RE.test(rel)) continue
              assetUrls.push(rel)
              fingerprint.update(rel).update(fs.readFileSync(full))
            }
          }
        }
        collectAssets(distDir)
        const swContent = fs.readFileSync(swPath, 'utf8')
        const injected = swContent.replace(
          '/* __BUILD_ASSETS__ */',
          assetUrls.map((u) => JSON.stringify(u)).join(',\n  ')
        ).replace('__BUILD_VERSION__', fingerprint.update(swContent).digest('hex').slice(0, 16))
        fs.writeFileSync(swPath, injected)
      }

      // Android packages the source assets itself. Gzip sidecars collide in AAPT.
      if (process.env.TIME_ANDROID_BUILD !== '1') walkAndCompress(distDir)
    },
  }
}

// https://vite.dev/config/
const isPublicWebBuild = process.env.VITE_PUBLIC_WEB === 'true' || process.env.VERCEL === '1';

export default defineConfig({
  define: isPublicWebBuild ? { 'import.meta.env.VITE_PUBLIC_WEB': JSON.stringify('true') } : undefined,
  plugins: [react(), ...(isPublicWebBuild ? [] : [localDbPlugin()]), staticCompressionPlugin()],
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

