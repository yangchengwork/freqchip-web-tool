import { settingsRepo, type AppSettings } from '../db/repositories';

export class SettingsService {
  async get<K extends keyof AppSettings>(key: K): Promise<AppSettings[K]> {
    return settingsRepo.get(key);
  }

  async getAll(): Promise<AppSettings> {
    return settingsRepo.getAll();
  }

  async set<K extends keyof AppSettings>(key: K, value: AppSettings[K]): Promise<void> {
    await settingsRepo.set(key, value);
  }

  async setMany(updates: Partial<AppSettings>): Promise<void> {
    await settingsRepo.setMany(updates);
  }

  async reset(): Promise<void> {
    await settingsRepo.reset();
  }
}

export const settingsService = new SettingsService();
