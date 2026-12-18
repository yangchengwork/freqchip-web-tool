import { describe, it, expect } from 'vitest';
import 'fake-indexeddb/auto';
import { computeSHA256 } from '../src/services/crypto';

describe('Performance Benchmarks', () => {
  describe('SHA-256', () => {
    it('should compute SHA-256 for 1MB data within 500ms', async () => {
      const size = 1024 * 1024; // 1MB
      const data = new ArrayBuffer(size);
      const view = new Uint8Array(data);
      for (let i = 0; i < size; i++) {
        view[i] = i % 256;
      }

      const start = performance.now();
      const hash = await computeSHA256(data);
      const duration = performance.now() - start;

      expect(hash).toBeTruthy();
      expect(hash.length).toBe(64); // SHA-256 produces 64 hex chars
      console.log(`SHA-256 1MB: ${duration.toFixed(2)}ms`);
      expect(duration).toBeLessThan(500);
    });

    it('should compute SHA-256 for 8MB data within 3s', async () => {
      const size = 8 * 1024 * 1024; // 8MB
      const data = new ArrayBuffer(size);
      const view = new Uint8Array(data);
      for (let i = 0; i < size; i++) {
        view[i] = i % 256;
      }

      const start = performance.now();
      const hash = await computeSHA256(data);
      const duration = performance.now() - start;

      expect(hash).toBeTruthy();
      console.log(`SHA-256 8MB: ${duration.toFixed(2)}ms`);
      expect(duration).toBeLessThan(3000);
    });
  });

  describe('ArrayBuffer Operations', () => {
    it('should create 32MB ArrayBuffer within 100ms', () => {
      const size = 32 * 1024 * 1024; // 32MB

      const start = performance.now();
      const buffer = new ArrayBuffer(size);
      const duration = performance.now() - start;

      expect(buffer.byteLength).toBe(size);
      console.log(`ArrayBuffer 32MB allocation: ${duration.toFixed(2)}ms`);
      expect(duration).toBeLessThan(100);
    });

    it('should copy 8MB Uint8Array within 200ms', () => {
      const size = 8 * 1024 * 1024; // 8MB
      const source = new Uint8Array(size);
      for (let i = 0; i < size; i++) {
        source[i] = i % 256;
      }

      const start = performance.now();
      const copy = new Uint8Array(source);
      const duration = performance.now() - start;

      expect(copy.length).toBe(size);
      console.log(`Uint8Array 8MB copy: ${duration.toFixed(2)}ms`);
      expect(duration).toBeLessThan(200);
    });
  });

  describe('IndexedDB Operations', () => {
    it('should write and read 1MB data within 500ms', async () => {
      const { db } = await import('../src/db');
      const { firmwareRepo } = await import('../src/db/repositories/firmware');
      const { computeSHA256 } = await import('../src/services/crypto');

      // Clean up first
      await db.delete();
      await db.open();

      const size = 1024 * 1024; // 1MB
      const data = new ArrayBuffer(size);
      const view = new Uint8Array(data);
      for (let i = 0; i < size; i++) {
        view[i] = i % 256;
      }
      const sha256 = await computeSHA256(data);

      // Write
      const writeStart = performance.now();
      await firmwareRepo.add('perf-test.bin', data, sha256);
      const writeDuration = performance.now() - writeStart;
      console.log(`IndexedDB write 1MB: ${writeDuration.toFixed(2)}ms`);

      // Read
      const readStart = performance.now();
      const firmwares = await firmwareRepo.list();
      const readDuration = performance.now() - readStart;
      console.log(`IndexedDB read list: ${readDuration.toFixed(2)}ms`);

      expect(firmwares.length).toBe(1);
      expect(writeDuration).toBeLessThan(500);
      expect(readDuration).toBeLessThan(200);

      // Clean up
      await db.delete();
      await db.open();
    });
  });
});
