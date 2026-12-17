<template>
  <div class="firmware-library">
    <div class="header">
      <h3>固件库</h3>
      <label class="upload-btn">
        <input type="file" accept=".bin,.hex" @change="handleFileUpload" hidden />
        上传固件
      </label>
    </div>

    <div v-if="loading" class="loading">加载中...</div>
    <div v-else-if="firmwares.length === 0" class="empty">
      暂无固件，点击上方按钮上传
    </div>
    <table v-else class="firmware-table">
      <thead>
        <tr>
          <th>名称</th>
          <th>大小</th>
          <th>SHA-256</th>
          <th>上传时间</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="fw in firmwares" :key="fw.id">
          <td>{{ fw.name }}</td>
          <td>{{ formatSize(fw.size) }}</td>
          <td class="sha">{{ fw.sha256.slice(0, 16) }}...</td>
          <td>{{ formatDate(fw.createdAt) }}</td>
          <td>
            <button class="delete-btn" @click="handleDelete(fw.id!)">删除</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { firmwareRepo } from '../db/repositories'
import { computeSHA256 } from '../services/crypto'
import type { FirmwareRecord } from '../db'

const firmwares = ref<FirmwareRecord[]>([])
const loading = ref(true)

async function loadData() {
  loading.value = true
  firmwares.value = await firmwareRepo.list()
  loading.value = false
}

async function handleFileUpload(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  const data = await file.arrayBuffer()
  const sha256 = await computeSHA256(data)
  await firmwareRepo.add(file.name, data, sha256)
  await loadData()
  input.value = ''
}

async function handleDelete(id: number) {
  if (confirm('确定要删除这个固件吗？')) {
    await firmwareRepo.delete(id)
    await loadData()
  }
}

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('zh-CN')
}

onMounted(loadData)
</script>

<style scoped>
.firmware-library {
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

.upload-btn {
  padding: 8px 16px;
  background: #1976d2;
  color: white;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.upload-btn:hover {
  background: #1565c0;
}

.loading, .empty {
  text-align: center;
  padding: 40px;
  color: #666;
}

.firmware-table {
  width: 100%;
  border-collapse: collapse;
}

.firmware-table th,
.firmware-table td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #e0e0e0;
}

.firmware-table th {
  font-weight: 500;
  color: #666;
  font-size: 13px;
}

.sha {
  font-family: monospace;
  font-size: 12px;
  color: #666;
}

.delete-btn {
  padding: 4px 12px;
  background: #f44336;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 12px;
}

.delete-btn:hover {
  background: #d32f2f;
}
</style>
