<template>
  <div class="home-container">
    <div class="welcome-section">
      <h1>FreqChip Web烧录工具</h1>
      <p class="subtitle">专业的芯片烧录解决方案</p>
      <div class="server-info">
        <el-tag :type="serverStatus.type" size="large">
          <el-icon><Connection /></el-icon>
          {{ serverStatus.text }}
        </el-tag>
        <span class="last-update">最后更新: {{ lastUpdate }}</span>
      </div>
    </div>

    <div class="tools-grid">
      <el-card
        v-for="tool in tools"
        :key="tool.id"
        class="tool-card"
        :body-style="{ padding: '0px' }"
        shadow="hover"
        @click="navigateToTool(tool.path)"
      >
        <div class="tool-content">
          <div class="tool-icon">
            <el-icon :size="48">
              <component :is="tool.icon" />
            </el-icon>
          </div>
          <div class="tool-info">
            <h3>{{ tool.title }}</h3>
            <p>{{ tool.description }}</p>
            <el-button type="primary" link>
              开始使用 <el-icon><ArrowRight /></el-icon>
            </el-button>
          </div>
        </div>
      </el-card>
    </div>

    <div class="features-section">
      <h2>功能特性</h2>
      <el-row :gutter="20">
        <el-col :span="8" v-for="feature in features" :key="feature.id">
          <div class="feature-item">
            <el-icon :size="24" color="#409eff">
              <component :is="feature.icon" />
            </el-icon>
            <h4>{{ feature.title }}</h4>
            <p>{{ feature.description }}</p>
          </div>
        </el-col>
      </el-row>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import {
  Connection,
  Link,
  Setting,
  ArrowRight,
  Monitor,
  Tools,
  DataAnalysis
} from '@element-plus/icons-vue'

interface ServerStatus {
  type: 'success' | 'danger' | 'warning'
  text: string
}

interface Tool {
  id: string
  title: string
  description: string
  icon: any
  path: string
}

interface Feature {
  id: string
  title: string
  description: string
  icon: any
}

const router = useRouter()
const serverStatus = ref<ServerStatus>({
  type: 'warning',
  text: '检查中...'
})
const lastUpdate = ref('')

const tools: Tool[] = [
  {
    id: 'serial-burn',
    title: '串口烧录',
    description: '通过Web Serial API进行芯片串口烧录，支持多种芯片型号',
    icon: Connection,
    path: '/serial-burn'
  },
  {
    id: 'bluetooth-upgrade',
    title: '蓝牙升级',
    description: '基于Web Bluetooth API实现无线固件升级',
    icon: Link,
    path: '/bluetooth-upgrade'
  },
  {
    id: 'programmer-config',
    title: '烧录器配置',
    description: '配置和管理烧录器参数，支持批量烧录操作',
    icon: Setting,
    path: '/programmer-config'
  },
  {
    id: 'devburntools',
    title: '开发烧录工具',
    description: '专业开发环境下的芯片烧录工具，支持高级调试功能',
    icon: Tools,
    path: '/devburntools'
  }
]

const features: Feature[] = [
  {
    id: 'web-api',
    title: 'Web标准API',
    description: '基于Web Serial和Web Bluetooth标准，无需安装插件',
    icon: Tools
  },
  {
    id: 'real-time',
    title: '实时监控',
    description: '烧录过程实时监控，支持进度显示和日志查看',
    icon: Monitor
  },
  {
    id: 'batch',
    title: '批量操作',
    description: '支持批量烧录配置，提高生产效率',
    icon: DataAnalysis
  }
]

// 检查服务器状态
const checkServerStatus = async () => {
  try {
    const response = await fetch('/api/status')
    if (response.ok) {
      const data = await response.json()
      serverStatus.value = {
        type: 'success',
        text: '服务正常'
      }
      lastUpdate.value = new Date(data.timestamp).toLocaleString()
    } else {
      throw new Error('Server not responding')
    }
  } catch (error) {
    serverStatus.value = {
      type: 'danger',
      text: '连接失败'
    }
  }
}

const navigateToTool = (path: string) => {
  router.push(path)
}

onMounted(() => {
  checkServerStatus()
  setInterval(checkServerStatus, 30000)
})
</script>

<style scoped>
.home-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
}

.welcome-section {
  text-align: center;
  margin-bottom: 40px;
  padding: 40px 20px;
  background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
  border-radius: 12px;
  color: white;
}

.welcome-section h1 {
  font-size: 36px;
  margin: 0 0 10px 0;
  font-weight: 600;
}

.subtitle {
  font-size: 18px;
  margin: 0 0 20px 0;
  opacity: 0.9;
}

.server-info {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 20px;
  flex-wrap: wrap;
}

.last-update {
  font-size: 14px;
  opacity: 0.8;
}

.tools-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 20px;
  margin-bottom: 40px;
}

.tool-card {
  cursor: pointer;
  transition: all 0.3s ease;
}

.tool-card:hover {
  transform: translateY(-4px);
}

.tool-content {
  display: flex;
  padding: 20px;
}

.tool-icon {
  margin-right: 20px;
  color: #409eff;
  display: flex;
  align-items: center;
}

.tool-info {
  flex: 1;
}

.tool-info h3 {
  margin: 0 0 8px 0;
  font-size: 18px;
  color: #303133;
}

.tool-info p {
  margin: 0 0 12px 0;
  color: #606266;
  line-height: 1.5;
}

.features-section {
  background: white;
  padding: 30px;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
}

.features-section h2 {
  text-align: center;
  margin: 0 0 30px 0;
  color: #303133;
}

.feature-item {
  text-align: center;
  padding: 20px;
}

.feature-item h4 {
  margin: 16px 0 8px 0;
  color: #303133;
}

.feature-item p {
  color: #606266;
  line-height: 1.6;
  margin: 0;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .home-container {
    padding: 10px;
  }

  .welcome-section {
    padding: 30px 15px;
  }

  .welcome-section h1 {
    font-size: 28px;
  }

  .subtitle {
    font-size: 16px;
  }

  .tools-grid {
    grid-template-columns: 1fr;
  }

  .tool-content {
    flex-direction: column;
    text-align: center;
  }

  .tool-icon {
    margin-right: 0;
    margin-bottom: 15px;
  }
}
</style>