<template>
  <div class="production-data">
    <el-card>
      <h3>生产数据</h3>
      <p>生产数据统计、报表导出等功能...</p>

      <el-tabs v-model="activeTab">
        <el-tab-pane label="烧录统计" name="statistics">
          <div class="statistics-content">
            <el-empty description="烧录统计功能开发中..." />
          </div>
        </el-tab-pane>
        <el-tab-pane label="历史记录" name="history">
          <div class="history-content">
            <el-empty description="历史记录功能开发中..." />
          </div>
        </el-tab-pane>
        <el-tab-pane label="报表导出" name="reports">
          <div class="reports-content">
            <el-empty description="报表导出功能开发中..." />
          </div>
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

const activeTab = ref('statistics')
</script>

<style scoped>
.production-data {
  padding: 20px;
}

.statistics-content,
.history-content,
.reports-content {
  min-height: 300px;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>