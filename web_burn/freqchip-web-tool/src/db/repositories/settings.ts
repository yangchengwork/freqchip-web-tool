import { db } from '../index';

export interface AppSettings {
  language: 'zh-CN' | 'en-US';
  theme: 'light' | 'dark';
  autoReconnect: boolean;
  defaultBaudRate: number;
}

const DEFAULT_SETTINGS: AppSettings = {
  language: 'zh-CN',
  theme: 'light',
  autoReconnect: false,
  defaultBaudRate: 115200,
};

export class SettingsRepository {
  async get<K extends keyof AppSettings>(key: K): Promise<AppSettings[K]> {
    const record = await db.settings.get(key);
    if (record === undefined) {
      return DEFAULT_SETTINGS[key];
    }
    return record.value as AppSettings[K];
  }

  async getAll(): Promise<AppSettings> {
    const records = await db.settings.toArray();
    const settings = { ...DEFAULT_SETTINGS };
    for (const record of records) {
      if (record.key in settings) {
        (settings as any)[record.key] = record.value;
      }
    }
    return settings;
  }

  async set<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void> {
    await db.settings.put({ key, value });
  }

  async setMany(updates: Partial<AppSettings>): Promise<void> {
    const entries = Object.entries(updates).map(([key, value]) => ({
      key,
      value,
    }));
    await db.settings.bulkPut(entries);
  }

  async reset(): Promise<void> {
    await db.settings.clear();
  }
}

export const settingsRepo = new SettingsRepository();
