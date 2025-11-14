<template>
  <div class="programmer-config-app">
    <div class="app-header">
      <h2>烧录器配置</h2>
      <el-breadcrumb separator="/">
        <el-breadcrumb-item :to="{ path: '/' }">首页</el-breadcrumb-item>
        <el-breadcrumb-item>{{ currentBreadcrumb }}</el-breadcrumb-item>
      </el-breadcrumb>
    </div>

    <div class="app-nav">
      <el-menu
        :default-active="$route.path"
        mode="horizontal"
        router
        class="nav-menu"
      >
        <el-menu-item index="/">
          <el-icon><Monitor /></el-icon>
          <span>批量烧录</span>
        </el-menu-item>
        <el-menu-item index="/config-management">
          <el-icon><Setting /></el-icon>
          <span>配置管理</span>
        </el-menu-item>
        <el-menu-item index="/production-data">
          <el-icon><DataAnalysis /></el-icon>
          <span>生产数据</span>
        </el-menu-item>
      </el-menu>
    </div>

    <div class="app-main">
      <router-view />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import { Monitor, Setting, DataAnalysis } from '@element-plus/icons-vue'

const route = useRoute()

const currentBreadcrumb = computed(() => {
  const breadcrumbMap: Record<string, string> = {
    '/': '批量烧录',
    '/config-management': '配置管理',
    '/production-data': '生产数据'
  }
  return breadcrumbMap[route.path] || '未知页面'
})
</script>

<style scoped>
.programmer-config-app {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.app-header {
  padding: 16px 20px;
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.app-header h2 {
  margin: 0;
  color: #303133;
  font-size: 18px;
  font-weight: 600;
}

.app-nav {
  background: #fff;
  border-bottom: 1px solid #e4e7ed;
}

.nav-menu {
  border-bottom: none;
}

.app-main {
  flex: 1;
  padding: 20px;
  background: #f5f7fa;
  overflow-y: auto;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .app-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 10px;
    padding: 12px 16px;
  }

  .app-header h2 {
    font-size: 16px;
  }

  .app-main {
    padding: 16px 12px;
  }
}
</style>