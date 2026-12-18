<template>
  <div class="resource-packages">
    <div class="header">
      <h3>资源包管理</h3>
      <div class="actions">
        <label class="upload-btn">
          <input type="file" accept=".json" @change="handleFileImport" hidden />
          导入资源包
        </label>
        <button v-if="packages.length > 0" class="clear-btn" @click="handleClearAll">清空全部</button>
      </div>
    </div>

    <div class="warning">
      资源包包含芯片烧录所需的 RamCode 等关键数据（.json 文件）。导入的资源仅存储在本地浏览器中，不会上传到服务器。
      清除浏览器数据后需要重新导入。
    </div>

    <div v-if="loading" class="loading">加载中...</div>
    <div v-else-if="packages.length === 0" class="empty">
      暂无资源包。烧录前需要先导入所选芯片的资源包（.json 文件），点击上方按钮导入。
    </div>
    <table v-else class="package-table">
      <thead>
        <tr>
          <th>芯片</th>
          <th>版本</th>
          <th>大小</th>
          <th>SHA-256</th>
          <th>来源</th>
          <th>导入时间</th>
          <th>操作</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="pkg in packages" :key="pkg.id">
          <td>{{ pkg.chipId }}</td>
          <td>{{ pkg.version }}</td>
          <td>{{ formatSize(pkg.size) }}</td>
          <td class="sha">{{ pkg.sha256.slice(0, 16) }}...</td>
          <td>{{ pkg.source }}</td>
          <td>{{ formatDate(pkg.importedAt) }}</td>
          <td>
            <button class="delete-btn" @click="handleDelete(pkg.id)">删除</button>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { resourcePackageService, type ResourcePackageInfo } from '../services'

const packages = ref<ResourcePackageInfo[]>([])
const loading = ref(true)

async function loadData() {
  loading.value = true
  packages.value = await resourcePackageService.list()
  loading.value = false
}

async function handleFileImport(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return

  try {
    const result = await resourcePackageService.importFromFile(file)
    if (result.wasDuplicate) {
      alert('该资源包已存在（SHA-256 相同）')
    } else {
      alert(`资源包导入成功：${result.chipId} v${result.version}`)
    }
    await loadData()
  } catch (err) {
    alert(`导入失败：${err}`)
  }
  input.value = ''
}

async function handleDelete(id: number) {
  if (confirm('确定要删除这个资源包吗？')) {
    await resourcePackageService.delete(id)
    await loadData()
  }
}

async function handleClearAll() {
  if (confirm('确定要清空所有资源包吗？此操作不可恢复。')) {
    await resourcePackageService.deleteAll()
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
.resource-packages {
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

.actions {
  display: flex;
  gap: 8px;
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

.clear-btn {
  padding: 8px 16px;
  background: #f44336;
  color: white;
  border: none;
  border-radius: 4px;
  cursor: pointer;
  font-size: 14px;
}

.warning {
  background: #fff3e0;
  border: 1px solid #ffb74d;
  border-radius: 4px;
  padding: 12px;
  margin-bottom: 16px;
  font-size: 13px;
  color: #e65100;
}

.loading, .empty {
  text-align: center;
  padding: 40px;
  color: #666;
}

.package-table {
  width: 100%;
  border-collapse: collapse;
}

.package-table th,
.package-table td {
  padding: 12px;
  text-align: left;
  border-bottom: 1px solid #e0e0e0;
}

.package-table th {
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
