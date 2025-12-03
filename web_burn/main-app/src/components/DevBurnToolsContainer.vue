<template>
  <div class="dev-burn-tools-container">
    <div v-if="loading" class="loading-container">
      <el-icon class="is-loading" :size="32">
        <Loading />
      </el-icon>
      <p>正在加载烧录工具...</p>
    </div>

    <!-- 错误状态显示 -->
    <div v-else-if="error" class="error-container">
      <el-icon :size="32" color="#f56c6c">
        <Warning />
      </el-icon>
      <p>{{ error }}</p>
      <el-button type="primary" @click="reload">重新加载</el-button>
    </div>

    <iframe
      v-show="!loading && !error"
      ref="iframeRef"
      :src="iframeUrl"
      class="burn-tools-iframe"
      @load="handleIframeLoad"
      @error="handleIframeError"
      sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-modals"
      frameborder="0"
    ></iframe>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { Loading, Warning } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'

const loading = ref(true)
const error = ref('')
const iframeRef = ref<HTMLIFrameElement>()
const loadTimeout = ref<NodeJS.Timeout>()

// 根据环境确定iframe URL
const iframeUrl = computed(() => {
  const baseUrl = import.meta.env.DEV
    ? 'http://localhost:8082'
    : '/webserialburn/devburntools-app'

  // 添加时间戳避免缓存问题
  return `${baseUrl}?t=${Date.now()}`
})

const handleIframeLoad = () => {
  if (loadTimeout.value) {
    clearTimeout(loadTimeout.value)
  }
  loading.value = false
  error.value = ''
  ElMessage.success('烧录工具加载成功')
}

const handleIframeError = () => {
  loading.value = false
  error.value = '无法加载烧录工具，请确保服务正常运行'
  ElMessage.error('烧录工具加载失败')
}

const reload = () => {
  loading.value = true
  error.value = ''

  // 重新设置iframe src触发重新加载
  if (iframeRef.value) {
    iframeRef.value.src = iframeUrl.value
  }

  // 设置超时检测
  loadTimeout.value = setTimeout(() => {
    if (loading.value) {
      loading.value = false
      error.value = '加载超时，请检查网络连接或稍后重试'
      ElMessage.error('烧录工具加载超时')
    }
  }, 15000) // 15秒超时
}

onMounted(() => {
  // 初始化加载
  reload()

  // 监听iframe消息（用于与子应用通信）
  window.addEventListener('message', handlePostMessage)
})

// 处理来自iframe的消息
const handlePostMessage = (event: MessageEvent) => {
  // 安全验证：确保消息来自可信源
  const allowedOrigins = import.meta.env.DEV
    ? ['http://localhost:8082']
    : [window.location.origin]

  if (!allowedOrigins.includes(event.origin)) {
    return
  }

  // 处理不同类型的消息
  switch (event.data.type) {
    case 'burn-tool-ready':
      console.log('烧录工具已就绪')
      break
    case 'burn-tool-error':
      ElMessage.error(`烧录工具错误: ${event.data.message}`)
      break
    default:
      console.log('收到消息:', event.data)
  }
}

// 组件卸载时清理
import { onUnmounted } from 'vue'

onUnmounted(() => {
  if (loadTimeout.value) {
    clearTimeout(loadTimeout.value)
  }
  window.removeEventListener('message', handlePostMessage)
})
</script>

<style scoped>
.dev-burn-tools-container {
  width: 100%;
  height: calc(100vh - 120px); /* 减去header和padding的高度 */
  position: relative;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
  overflow: hidden;
}

.loading-container,
.error-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 20px;
  text-align: center;
}

.loading-container {
  color: #409eff;
  font-size: 16px;
}

.loading-container .el-icon {
  margin-bottom: 16px;
}

.error-container {
  color: #f56c6c;
}

.error-container p {
  margin: 16px 0;
  font-size: 16px;
  line-height: 1.5;
}

.burn-tools-iframe {
  width: 100%;
  height: 100%;
  border: none;
  background: #fff;
  transition: opacity 0.3s ease;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .dev-burn-tools-container {
    height: calc(100vh - 100px);
    margin: 8px;
    border-radius: 4px;
  }

  .loading-container p,
  .error-container p {
    font-size: 14px;
  }
}

@media (max-width: 480px) {
  .dev-burn-tools-container {
    height: calc(100vh - 80px);
    margin: 4px;
  }
}

/* iframe加载动画 */
.burn-tools-iframe {
  opacity: 0;
}

.burn-tools-iframe:not([style*="display: none"]) {
  opacity: 1;
}
</style>