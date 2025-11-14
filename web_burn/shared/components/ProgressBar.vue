<template>
  <div class="progress-bar-container">
    <div class="progress-header" v-if="showHeader">
      <span class="progress-title">{{ title }}</span>
      <span class="progress-percentage">{{ Math.round(percentage) }}%</span>
    </div>

    <el-progress
      :percentage="percentage"
      :status="status"
      :stroke-width="strokeWidth"
      :show-text="showText"
      :color="customColor"
    />

    <div class="progress-footer" v-if="showFooter && (description || estimatedTime)">
      <span class="progress-description" v-if="description">{{ description }}</span>
      <span class="progress-time" v-if="estimatedTime">
        预计剩余: {{ formatTime(estimatedTime) }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatTime } from '../utils'

interface Props {
  percentage: number
  title?: string
  description?: string
  status?: 'success' | 'exception' | 'warning' | 'default'
  strokeWidth?: number
  showText?: boolean
  showHeader?: boolean
  showFooter?: boolean
  estimatedTime?: number // 预计剩余时间（毫秒）
  customColor?: string | ((percentage: number) => string)
}

const props = withDefaults(defineProps<Props>(), {
  strokeWidth: 6,
  showText: false,
  showHeader: true,
  showFooter: true
})

// 确保百分比在0-100范围内
const safePercentage = computed(() => {
  return Math.max(0, Math.min(100, props.percentage))
})
</script>

<style scoped>
.progress-bar-container {
  width: 100%;
}

.progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 8px;
}

.progress-title {
  font-weight: 500;
  color: #303133;
}

.progress-percentage {
  font-weight: 600;
  color: #409eff;
}

.progress-footer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 8px;
  font-size: 12px;
  color: #909399;
}

.progress-description {
  flex: 1;
}

.progress-time {
  margin-left: 10px;
}

/* 响应式设计 */
@media (max-width: 768px) {
  .progress-header,
  .progress-footer {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .progress-percentage {
    align-self: flex-end;
  }

  .progress-time {
    margin-left: 0;
    align-self: flex-end;
  }
}
</style>