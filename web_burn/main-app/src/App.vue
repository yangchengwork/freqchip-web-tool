<template>
  <div id="app">
    <el-container class="main-container">
      <!-- 顶部导航栏 -->
      <el-header class="main-header">
        <div class="header-content">
          <div class="logo">
            <h1>FreqChip Web烧录工具</h1>
          </div>
          <el-menu
            :default-active="$route.path"
            mode="horizontal"
            router
            class="nav-menu"
          >
            <el-menu-item index="/">
              <el-icon><House /></el-icon>
              <span>首页</span>
            </el-menu-item>
            <el-menu-item index="/serial-burn">
              <el-icon><Connection /></el-icon>
              <span>串口烧录</span>
            </el-menu-item>
            <el-menu-item index="/bluetooth-upgrade">
              <el-icon><Link /></el-icon>
              <span>蓝牙升级</span>
            </el-menu-item>
            <el-menu-item index="/programmer-config">
              <el-icon><Setting /></el-icon>
              <span>烧录器配置</span>
            </el-menu-item>
            <el-menu-item index="/devburntools">
              <el-icon><Tools /></el-icon>
              <span>开发烧录工具</span>
            </el-menu-item>
          </el-menu>
          <div class="header-status">
            <el-tag :type="serverStatus.type" size="small">
              {{ serverStatus.text }}
            </el-tag>
          </div>
        </div>
      </el-header>

      <!-- 主要内容区域 -->
      <el-main class="main-content">
        <router-view />
      </el-main>
    </el-container>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { House, Connection, Link, Setting, Tools } from '@element-plus/icons-vue'

interface ServerStatus {
  type: 'success' | 'danger' | 'warning'
  text: string
}

const serverStatus = ref<ServerStatus>({
  type: 'warning',
  text: '检查中...'
})

// 检查服务器状态
const checkServerStatus = async () => {
  try {
    const response = await fetch('/api/status')
    if (response.ok) {
      serverStatus.value = {
        type: 'success',
        text: '服务正常'
      }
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

onMounted(() => {
  checkServerStatus()
  // 每30秒检查一次服务器状态
  setInterval(checkServerStatus, 30000)
})
</script>

<style scoped>
.main-container {
  height: 100vh;
}

.main-header {
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
  padding: 0;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.header-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 100%;
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 20px;
}

.logo h1 {
  margin: 0;
  color: #409eff;
  font-size: 20px;
  font-weight: 600;
}

.nav-menu {
  flex: 1;
  margin: 0 40px;
  border-bottom: none;
}

.header-status {
  display: flex;
  align-items: center;
}

.main-content {
  background: #f5f7fa;
  padding: 20px;
  overflow-y: auto;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .header-content {
    padding: 0 10px;
  }

  .logo h1 {
    font-size: 16px;
  }

  .nav-menu {
    margin: 0 20px;
  }

  .main-content {
    padding: 10px;
  }
}
</style>