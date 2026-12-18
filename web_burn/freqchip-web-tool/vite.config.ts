import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import wasm from 'vite-plugin-wasm'
import { VitePWA } from 'vite-plugin-pwa'
import { resolve, join } from 'path'
import { cpSync, existsSync, readFileSync } from 'fs'
import type { Plugin } from 'vite'

const RESOURCE_PACKS_DIR = resolve(__dirname, '.resource-packs')

/**
 * 资源包插件：packs 模式（VITE_RESOURCE_PACKS=1，见 .env.packs）下
 *   dev   —— 把 .resource-packs/ 提供到 <base>resource-packs/
 *   build —— 把 .resource-packs/*.json 复制进 dist/resource-packs/
 * 默认构建不带资源包，公开站点不会发布 ramcode 数据；dev 下 /resource-packs/ 一律 404。
 */
function resourcePacks(enabled: boolean): Plugin {
  return {
    name: 'freqchip:resource-packs',
    configureServer(server) {
      const prefix = server.config.base.replace(/\/$/, '')
      const packsPath = `${prefix}/resource-packs/`
      const urlPattern = new RegExp(`^${packsPath}([a-z0-9_-]+)\\.json$`)

      // /resource-packs/ 整段由此接管：要么是合法的资源包，要么 404（不落入 SPA 回退页）
      server.middlewares.use((req, res, next) => {
        const pathname = new URL(req.url ?? '', 'http://localhost').pathname
        if (!pathname.startsWith(packsPath)) {
          next()
          return
        }
        const match = enabled && req.method === 'GET' ? urlPattern.exec(pathname) : null
        const file = match ? join(RESOURCE_PACKS_DIR, `${match[1]}.json`) : null
        if (!file || !existsSync(file)) {
          res.statusCode = 404
          res.end()
          return
        }
        res.setHeader('Content-Type', 'application/json')
        res.setHeader('Cache-Control', 'no-cache')
        res.end(readFileSync(file))
      })
    },
    closeBundle() {
      if (!enabled) return
      if (!existsSync(RESOURCE_PACKS_DIR)) {
        this.error(`packs 模式需要先生成资源包：npm run packs:build（未找到 ${RESOURCE_PACKS_DIR}）`)
      }
      cpSync(RESOURCE_PACKS_DIR, join(__dirname, 'dist/resource-packs'), { recursive: true })
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const withResourcePacks = env.VITE_RESOURCE_PACKS === '1'

  return {
    plugins: [
      vue(),
      wasm(),
      VitePWA({
        registerType: 'prompt',
        includeAssets: ['favicon.ico', 'apple-touch-icon.png', 'masked-icon.svg'],
        manifest: {
          name: 'FreqChip Web Tool',
          short_name: 'FreqChip',
          description: 'FreqChip 芯片烧录和 OTA 工具',
          theme_color: '#1976d2',
          background_color: '#ffffff',
          display: 'standalone',
          scope: '/freqchip-web-tool/',
          start_url: '/freqchip-web-tool/',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any maskable',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,wasm}'],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
                },
              },
            },
          ],
        },
      }),
      resourcePacks(withResourcePacks),
    ],
    base: '/freqchip-web-tool/',
    resolve: {
      alias: {
        '@': resolve(__dirname, 'src'),
      },
    },
    worker: {
      format: 'es',
      plugins: () => [wasm()],
    },
    build: {
      outDir: 'dist',
      target: 'es2022',
      sourcemap: false,
    },
    server: {
      port: 5173,
      headers: {
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Embedder-Policy': 'require-corp',
      },
    },
    test: {
      environment: 'jsdom',
    },
  }
})
