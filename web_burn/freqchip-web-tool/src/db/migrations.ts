import type { FreqchipDB } from './index';

export type Migration = {
  version: number;
  migrate: (db: FreqchipDB, transaction: IDBTransaction) => Promise<void> | void;
};

export const migrations: Migration[] = [
  {
    version: 1,
    migrate: () => {
      // Initial schema is defined in db/index.ts
    },
  },
];

export async function runMigrations(db: FreqchipDB): Promise<void> {
  // Dexie handles migrations automatically via version().stores()
  // This function is for any custom migration logic if needed
  const ver = db.verno;
  console.log(`[DB] Current version: ${ver}`);
}
