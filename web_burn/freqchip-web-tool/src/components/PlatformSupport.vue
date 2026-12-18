<template>
  <div class="platform-support">
    <div class="support-grid">
      <div 
        v-for="feature in features" 
        :key="feature.id"
        class="support-item"
        :class="{ supported: feature.supported, unsupported: !feature.supported }"
      >
        <div class="support-icon">
          <span v-if="feature.supported">✓</span>
          <span v-else>✗</span>
        </div>
        <div class="support-info">
          <div class="support-name">{{ feature.name }}</div>
          <div class="support-desc">{{ feature.description }}</div>
          <div v-if="!feature.supported && feature.hint" class="support-hint">
            {{ feature.hint }}
          </div>
        </div>
      </div>
    </div>

    <div v-if="!allSupported" class="support-warning">
      <strong>⚠️ 部分功能不可用</strong>
      <p>
        当前浏览器缺少必要的 API 支持。建议使用最新版本的 Chrome 或 Edge 浏览器，
        并确保通过 HTTPS 或 localhost 访问。
      </p>
    </div>

    <div class="platform-info">
      <h4>平台支持状态</h4>
      <table>
        <thead>
          <tr>
            <th>平台</th>
            <th>串口烧录</th>
            <th>BLE OTA</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Windows 11 + Chrome</td>
            <td class="status-verified">✓ 已验证</td>
            <td class="status-pending">○ 待验证</td>
          </tr>
          <tr>
            <td>macOS + Chrome</td>
            <td class="status-pending">○ 待验证</td>
            <td class="status-pending">○ 待验证</td>
          </tr>
          <tr>
            <td>Linux + Chrome</td>
            <td class="status-pending">○ 待验证</td>
            <td class="status-pending">○ 待验证</td>
          </tr>
          <tr>
            <td>Android + Chrome</td>
            <td class="status-pending">○ 待验证</td>
            <td class="status-pending">○ 待验证</td>
          </tr>
          <tr>
            <td>iOS</td>
            <td class="status-unsupported">✗ 不支持</td>
            <td class="status-unsupported">✗ 不支持</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';

interface Feature {
  id: string;
  name: string;
  description: string;
  supported: boolean;
  hint?: string;
}

const features = ref<Feature[]>([]);

const allSupported = computed(() => {
  // 只检查核心功能
  const coreFeatures = ['webSerial', 'indexedDB', 'crypto'];
  return coreFeatures.every(id => 
    features.value.find(f => f.id === id)?.supported
  );
});

onMounted(() => {
  detectFeatures();
});

function detectFeatures() {
  const detected: Feature[] = [];

  // Web Serial API
  detected.push({
    id: 'webSerial',
    name: 'Web Serial API',
    description: '串口烧录所需',
    supported: 'serial' in navigator,
    hint: '需要 Chrome 89+ 或 Edge 89+，且通过 HTTPS 访问'
  });

  // Web Bluetooth API
  detected.push({
    id: 'webBluetooth',
    name: 'Web Bluetooth API',
    description: 'BLE OTA 所需',
    supported: 'bluetooth' in navigator,
    hint: '需要 Chrome 56+ 或 Edge 79+，且通过 HTTPS 访问'
  });

  // IndexedDB
  detected.push({
    id: 'indexedDB',
    name: 'IndexedDB',
    description: '本地数据存储',
    supported: 'indexedDB' in window,
    hint: '浏览器不支持本地存储'
  });

  // Web Crypto API
  detected.push({
    id: 'crypto',
    name: 'Web Crypto API',
    description: 'SHA-256 校验',
    supported: 'crypto' in window && 'subtle' in crypto,
    hint: '需要安全上下文 (HTTPS 或 localhost)'
  });

  // Web Workers
  detected.push({
    id: 'workers',
    name: 'Web Workers',
    description: '后台计算',
    supported: 'Worker' in window,
    hint: '浏览器不支持 Web Workers'
  });

  // SharedArrayBuffer (optional, for high-performance WASM)
  detected.push({
    id: 'sharedArrayBuffer',
    name: 'SharedArrayBuffer',
    description: '高性能 WASM (可选)',
    supported: 'SharedArrayBuffer' in window,
    hint: '需要 COOP/COEP 响应头'
  });

  features.value = detected;
}
</script>

<style scoped>
.platform-support {
  padding: 20px;
}

.support-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 16px;
  margin-bottom: 24px;
}

.support-item {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px;
  border-radius: 8px;
  border: 1px solid #e0e0e0;
}

.support-item.supported {
  background: #f0f9f0;
  border-color: #4caf50;
}

.support-item.unsupported {
  background: #fff5f5;
  border-color: #f44336;
}

.support-icon {
  font-size: 24px;
  font-weight: bold;
  line-height: 1;
}

.supported .support-icon {
  color: #4caf50;
}

.unsupported .support-icon {
  color: #f44336;
}

.support-info {
  flex: 1;
}

.support-name {
  font-weight: 600;
  margin-bottom: 4px;
}

.support-desc {
  font-size: 13px;
  color: #666;
}

.support-hint {
  font-size: 12px;
  color: #f44336;
  margin-top: 8px;
  font-style: italic;
}

.support-warning {
  background: #fff3e0;
  border: 1px solid #ff9800;
  border-radius: 8px;
  padding: 16px;
  margin-bottom: 24px;
}

.support-warning strong {
  display: block;
  margin-bottom: 8px;
  color: #e65100;
}

.support-warning p {
  margin: 0;
  font-size: 14px;
  color: #666;
}

.platform-info {
  margin-top: 32px;
}

.platform-info h4 {
  margin-bottom: 12px;
  font-size: 16px;
}

.platform-info table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}

.platform-info th,
.platform-info td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #e0e0e0;
}

.platform-info th {
  background: #f5f5f5;
  font-weight: 600;
}

.status-verified {
  color: #4caf50;
  font-weight: 500;
}

.status-pending {
  color: #ff9800;
}

.status-unsupported {
  color: #f44336;
}
</style>
