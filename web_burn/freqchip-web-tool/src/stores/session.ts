import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { BurnStep, BurnConfig } from '../contracts';

export type ConnectionStatus = 'disconnected' | 'connected' | 'busy';

export interface LogEntry {
  level: string;
  message: string;
  timestamp: string;
}

export const useSessionStore = defineStore('session', () => {
  const connectionStatus = ref<ConnectionStatus>('disconnected');
  const currentStep = ref<BurnStep | null>(null);
  const progress = ref({ bytesDone: 0, bytesTotal: 0 });
  const logs = ref<LogEntry[]>([]);
  const burnConfig = ref<BurnConfig | null>(null);

  const progressPercent = computed(() => {
    if (progress.value.bytesTotal === 0) return 0;
    return Math.round((progress.value.bytesDone / progress.value.bytesTotal) * 100);
  });

  function addLog(level: string, message: string) {
    logs.value.push({ level, message, timestamp: new Date().toISOString() });
    // Keep last 500 logs
    if (logs.value.length > 500) {
      logs.value = logs.value.slice(-500);
    }
  }

  function setStep(step: BurnStep) {
    currentStep.value = step;
  }

  function setProgress(bytesDone: number, bytesTotal: number) {
    progress.value = { bytesDone, bytesTotal };
  }

  function setConnectionStatus(status: ConnectionStatus) {
    connectionStatus.value = status;
  }

  function setBurnConfig(config: BurnConfig) {
    burnConfig.value = config;
  }

  function reset() {
    connectionStatus.value = 'disconnected';
    currentStep.value = null;
    progress.value = { bytesDone: 0, bytesTotal: 0 };
    logs.value = [];
    burnConfig.value = null;
  }

  return {
    connectionStatus,
    currentStep,
    progress,
    logs,
    burnConfig,
    progressPercent,
    addLog,
    setStep,
    setProgress,
    setConnectionStatus,
    setBurnConfig,
    reset,
  };
});
