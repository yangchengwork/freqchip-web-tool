<template>
  <div class="config-management">
    <el-card>
      <h3>配置管理</h3>
      <p>烧录器配置管理功能，包括配置模板、预设管理等...</p>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="配置模板" name="templates">
          <div class="template-list">
            <el-empty description="配置模板功能开发中..." />
          </div>
        </el-tab-pane>
        <el-tab-pane label="预设管理" name="presets">
          <div class="preset-list">
            <el-empty description="预设管理功能开发中..." />
          </div>
        </el-tab-pane>
        <el-tab-pane label="导入导出" name="import-export">
          <div class="import-export">
            <el-empty description="导入导出功能开发中..." />
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const activeTab = ref('templates')
</script>

<style scoped>
.config-management {
  padding: 20px;
}

.template-list,
.preset-list,
.import-export {
  min-height: 300px;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>