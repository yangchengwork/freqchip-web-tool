<template>
  <div class="history-view">
    <div class="header">
      <h3>历史记录</h3>
      <button v-if="operations.length > 0" class="clear-btn" @click="handleClear">清空</button>
    </div>

    <div v-if="loading" class="loading">加载中...</div>
    <div v-else-if="operations.length === 0" class="empty">
      暂无操作记录
    </div>
    <table v-else class="history-table">
      <thead>
        <tr>
          <th>时间</th>
          <th>状态</th>
          <th>耗时</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="op in operations" :key="op.id" :class="op.status">
          <td>{{ formatDate(op.startedAt) }}</td>
          <td>
            <span class="status-badge" :class="op.status">
              {{ statusLabel(op.status) }}
            </span>
          </td>
          <td>{{ op.durationMs ? `${(op.durationMs / 1000).toFixed(1)}s` : '-' }}</td>
          <td>
            <button class="detail-btn" @click="showDetails(op.id!)">详情</button>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="selectedLogs.length > 0" class="log-modal" @click="selectedLogs = []">
      <div class="log-content" @click.stop>
        <h4>操作日志</h4>
        <div class="log-list">
          <div v-for="log in selectedLogs" :key="log.id" :class="log.level">
            <span class="time">{{ formatTime(log.timestamp) }}</span>
            <span class="level">[{{ log.level }}]</span>
            <span class="message">{{ log.message }}</span>
          </div>
        </div>
        <button @click="selectedLogs = []">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { operationRepo } from '../db/repositories'
import type { OperationRecord, OperationLogRecord } from '../db'

const operations = ref<OperationRecord[]>([])
const selectedLogs = ref<OperationLogRecord[]>([])
const loading = ref(true)

async function loadData() {
  loading.value = true
  operations.value = await operationRepo.list()
  loading.value = false
}

async function showDetails(id: number) {
  selectedLogs.value = await operationRepo.getLogs(id)
}

async function handleClear() {
  if (confirm('确定要清空所有历史记录吗？')) {
    await operationRepo.deleteAll()
    await loadData()
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case 'completed': return '成功'
    case 'failed': return '失败'
    case 'interrupted': return '中断'
    default: return status
  }
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN')
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('zh-CN')
}

onMounted(loadData)
</script>

<style scoped>
.history-view {
  padding: 0;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}

.header h3 {
  margin: 0;
}

.clear-btn {
  padding: 6px 12px;
  background: #f44336;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 13px;
}

.loading, .empty {
  text-align: center;
  padding: 40px;
  color: #666;
}

.history-table {
  width: 100%;
  border-collapse: collapse;
}

.history-table th,
.history-table td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #e0e0e0;
}

.history-table th {
  font-weight: 500;
  color: #666;
  font-size: 13px;
}

.status-badge {
  padding: 2px 8px;
  border-radius: 10px;
  font-size: 12px;
}

.status-badge.completed {
  background: #e8f5e9;
  color: #2e7d32;
}

.status-badge.failed {
  background: #ffebee;
  color: #c62828;
}

.status-badge.interrupted {
  background: #fff3e0;
  color: #e65100;
}

.detail-btn {
  padding: 4px 12px;
  background: #1976d2;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
}

.log-modal {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(0, 0, 0, 0.5);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}

.log-content {
  background: white;
  border-radius: 8px;
  padding: 24px;
  max-width: 600px;
  width: 90%;
  max-height: 80vh;
  overflow: auto;
}

.log-content h4 {
  margin: 0 0 16px 0;
}

.log-list {
  font-family: monospace;
  font-size: 12px;
  background: #f5f5f5;
  padding: 12px;
  border-radius: 4px;
  max-height: 400px;
  overflow: auto;
}

.log-list > div {
  padding: 2px 0;
}

.log-list .time {
  color: #666;
  margin-right: 8px;
}

.log-list .level {
  margin-right: 8px;
}

.log-list .error {
  color: #c62828;
}

.log-list .warn {
  color: #e65100;
}

.log-content button {
  margin-top: 16px;
  padding: 8px 16px;
  background: #1976d2;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
}
</style>
