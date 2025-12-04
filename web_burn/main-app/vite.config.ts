import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'path'

export default defineConfig({
  plugins: [vue()],
  base: '/webserialburn/',
  server: {
    port: 3000,
    host: '0.0.0.0',
    cors: true,
    allowedHosts: ['www.gumpyang.com.cn', 'gumpyang.com.cn', 'localhost', '127.0.0.1'],
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    },
    origin: 'https://www.gumpyang.com.cn',
    // 启用 HMR 和文件监听
    hmr: {
      port: 3000,
      host: '0.0.0.0'
    },
    watch: {
      usePolling: false,
      interval: 100
    }
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src')
    }
  },
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vue: ['vue', 'vue-router', 'pinia'],
          elementPlus: ['element-plus'],
          utils: ['axios']
        }
      }
    }
  }
})