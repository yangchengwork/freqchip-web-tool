import { defineStore } from 'pinia';
import { ref } from 'vue';
import type { BurnStep } from '../contracts';

export type ConnectionStatus = 'disconnected' | 'connected' | 'busy';

export const useSessionStore = defineStore('session', () => {
  const connectionStatus = ref<ConnectionStatus>('disconnected');
  const currentStep = ref<BurnStep | null>(null);
  const progress = ref({ bytesDone: 0, bytesTotal: 0 });
  const logs = ref<Array<{ level: string; message: string; timestamp: string }>>([]);

  function addLog(level: string, message: string) {
    logs.value.push({ level, message, timestamp: new Date().toISOString() });
  }

  function reset() {
    connectionStatus.value = 'disconnected';
    currentStep.value = null;
    progress.value = { bytesDone: 0, bytesTotal: 0 };
  }

  return { connectionStatus, currentStep, progress, logs, addLog, reset };
});
