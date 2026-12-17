<template>
  <div id="app">
    <header class="app-header">
      <h1>FreqChip Web Tool</h1>
      <StatusBadge />
    </header>
    <main>
      <router-view />
    </main>
  </div>
</template>

<script setup lang="ts">
import StatusBadge from './components/StatusBadge.vue'
</script>

<style>
* { margin: 0; padding: 0; box-sizing: border-box; }
body { font-family: system-ui, -apple-system, sans-serif; }
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 24px;
  border-bottom: 1px solid #e0e0e0;
}
.app-header h1 { font-size: 18px; }
main { padding: 24px; }
</style>
