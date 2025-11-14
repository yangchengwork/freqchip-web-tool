<template>
  <div class="bluetooth-upgrade-container">
    <el-card class="page-header">
      <h2>蓝牙升级</h2>
      <p>基于Web Bluetooth API实现无线固件升级</p>
    </el-card>

    <el-card>
      <div class="coming-soon">
        <el-icon :size="64" color="#409eff"><Link /></el-icon>
        <h3>功能开发中</h3>
        <p>蓝牙升级模块正在开发中，敬请期待...</p>
      </div>
    </el-card>
  </div>
</template>

<script setup lang="ts">
import { Link } from '@element-plus/icons-vue'
</script>

<style scoped>
.bluetooth-upgrade-container {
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