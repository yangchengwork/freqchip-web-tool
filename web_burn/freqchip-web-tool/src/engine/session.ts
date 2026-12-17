import type { SessionId, RequestId } from '../contracts';

let sessionCounter = 0;

export function createSessionId(): SessionId {
  sessionCounter++;
  return `s${Date.now()}-${sessionCounter}`;
}

export function createRequestId(): RequestId {
  return ++requestCounter;
}

let requestCounter = 0;

export function resetCounters(): void {
  requestCounter = 0;
}
