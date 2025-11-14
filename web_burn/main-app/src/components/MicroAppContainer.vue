<template>
  <div class="micro-app-container">
    <div id="micro-container" class="micro-content"></div>
  </div>
</template>

<script setup lang="ts">
// 微应用容器组件
// qiankun会自动将微应用挂载到 #micro-container 元素中
</script>

<style scoped>
.micro-app-container {
  width: 100%;
  height: 100%;
  position: relative;
}

.micro-content {
  width: 100%;
  height: 100%;
}
</style>