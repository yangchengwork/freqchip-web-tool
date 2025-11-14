<template>
  <div class="status-indicator">
    <el-tag :type="statusType" :size="size" effect="dark">
      <el-icon v-if="showIcon" class="status-icon">
        <component :is="statusIcon" />
      </el-icon>
      {{ statusText }}
    </el-tag>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Loading, SuccessFilled, Warning, CircleCloseFilled } from '@element-plus/icons-vue'

interface Props {
  status: 'loading' | 'success' | 'warning' | 'error' | 'default'
  text?: string
  size?: 'small' | 'default' | 'large'
  showIcon?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  showIcon: true,
  size: 'default'
})

const statusType = computed(() => {
  const typeMap = {
    loading: 'info',
    success: 'success',
    warning: 'warning',
    error: 'danger',
    default: 'info'
  }
  return typeMap[props.status] || 'default'
})

const statusIcon = computed(() => {
  const iconMap = {
    loading: Loading,
    success: SuccessFilled,
    warning: Warning,
    error: CircleCloseFilled,
    default: SuccessFilled
  }
  return iconMap[props.status] || SuccessFilled
})

const statusText = computed(() => {
  if (props.text) return props.text

  const textMap = {
    loading: '加载中',
    success: '成功',
    warning: '警告',
    error: '错误',
    default: '正常'
  }
  return textMap[props.status] || '正常'
})
</script>

<style scoped>
.status-indicator {
  display: inline-flex;
  align-items: center;
}

.status-icon {
  margin-right: 4px;
}
</style>