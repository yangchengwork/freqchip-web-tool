import { operationRepo } from '../db/repositories';

export interface RecoveryResult {
  interruptedCount: number;
}

export class RecoveryService {
  async recoverInterruptedOperations(): Promise<RecoveryResult> {
    const count = await operationRepo.markInterruptedAsFailed();
    if (count > 0) {
      console.log(`[Recovery] Marked ${count} interrupted operations as failed`);
    }
    return { interruptedCount: count };
  }
}

export const recoveryService = new RecoveryService();
