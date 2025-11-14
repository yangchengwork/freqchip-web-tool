<template>
  <div class="serial-burn-container">
    <el-card class="page-header">
      <h2>串口烧录</h2>
      <p>通过Web Serial API进行芯片串口烧录</p>
    </el-card>

    <el-card>
      <div class="coming-soon">
        <el-icon :size="64" color="#409eff"><Tools /></el-icon>
        <h3>功能开发中</h3>
        <p>串口烧录模块正在开发中，敬请期待...</p>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { Tools } from '@element-plus/icons-vue'
</script>

<style scoped>
.serial-burn-container {
  max-width: 1000px;
  margin: 0 auto;
}

.page-header {
  margin-bottom: 20px;
}

.page-header h2 {
  margin: 0 0 8px 0;
  color: #303133;
}

.page-header p {
  margin: 0;
  color: #606266;
}

.coming-soon {
  text-align: center;
  padding: 60px 20px;
}

.coming-soon h3 {
  margin: 20px 0 10px 0;
  color: #303133;
}

.coming-soon p {
  color: #606266;
  margin: 0;
}
</style>