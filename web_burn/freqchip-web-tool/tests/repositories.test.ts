import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { firmwareRepo } from '../src/db/repositories/firmware'
import { deviceRepo } from '../src/db/repositories/device'
import { operationRepo } from '../src/db/repositories/operation'
import { settingsRepo } from '../src/db/repositories/settings'
import { resourcePackageRepo } from '../src/db/repositories/resourcePackage'
import { db } from '../src/db'

describe('FirmwareRepository', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('should add and retrieve firmware', async () => {
    const data = new ArrayBuffer(100)
    const sha256 = 'abc123'
    const record = await firmwareRepo.add('test.bin', data, sha256)

    expect(record.id).toBeDefined()
    expect(record.name).toBe('test.bin')
    expect(record.sha256).toBe(sha256)
    expect(record.size).toBe(100)

    const retrieved = await firmwareRepo.findById(record.id!)
    expect(retrieved).toBeDefined()
    expect(retrieved!.name).toBe('test.bin')
  })

  it('should deduplicate by SHA-256', async () => {
    const data = new ArrayBuffer(100)
    const sha256 = 'abc123'

    const record1 = await firmwareRepo.add('test1.bin', data, sha256)
    const record2 = await firmwareRepo.add('test2.bin', data, sha256)

    expect(record1.id).toBe(record2.id)
    const list = await firmwareRepo.list()
    expect(list.length).toBe(1)
  })

  it('should list all firmwares', async () => {
    await firmwareRepo.add('test1.bin', new ArrayBuffer(100), 'sha1')
    await firmwareRepo.add('test2.bin', new ArrayBuffer(200), 'sha2')

    const list = await firmwareRepo.list()
    expect(list.length).toBe(2)
  })

  it('should delete firmware', async () => {
    const record = await firmwareRepo.add('test.bin', new ArrayBuffer(100), 'sha1')
    await firmwareRepo.delete(record.id!)

    const retrieved = await firmwareRepo.findById(record.id!)
    expect(retrieved).toBeUndefined()
  })

  it('should delete all firmwares', async () => {
    await firmwareRepo.add('test1.bin', new ArrayBuffer(100), 'sha1')
    await firmwareRepo.add('test2.bin', new ArrayBuffer(200), 'sha2')

    await firmwareRepo.deleteAll()
    const list = await firmwareRepo.list()
    expect(list.length).toBe(0)
  })
})

describe('DeviceRepository', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('should add and retrieve device', async () => {
    const record = await deviceRepo.addOrUpdate('FR303x Board', 'FR303x')

    expect(record.id).toBeDefined()
    expect(record.name).toBe('FR303x Board')
    expect(record.chipId).toBe('FR303x')
    expect(record.lastConnectedAt).toBeDefined()
  })

  it('should update lastConnectedAt on duplicate', async () => {
    const record1 = await deviceRepo.addOrUpdate('FR303x Board', 'FR303x')
    const time1 = record1.lastConnectedAt

    await new Promise(resolve => setTimeout(resolve, 10))
    const record2 = await deviceRepo.addOrUpdate('FR303x Board', 'FR303x')

    expect(record2.id).toBe(record1.id)
    expect(record2.lastConnectedAt).not.toBe(time1)
  })

  it('should list all devices', async () => {
    await deviceRepo.addOrUpdate('Device 1', 'FR303x')
    await deviceRepo.addOrUpdate('Device 2', 'FR8000')

    const list = await deviceRepo.list()
    expect(list.length).toBe(2)
  })
})

describe('OperationRepository', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('should start operation as interrupted', async () => {
    const record = await operationRepo.start({
      deviceId: 1,
      firmwareId: 1,
      chipId: 'FR303x',
      firmwareName: 'test.bin',
      firmwareSha256: 'abc123',
    })

    expect(record.status).toBe('interrupted')
    expect(record.startedAt).toBeDefined()
  })

  it('should complete operation', async () => {
    const record = await operationRepo.start({
      deviceId: 1,
      firmwareId: 1,
      chipId: 'FR303x',
      firmwareName: 'test.bin',
      firmwareSha256: 'abc123',
    })

    await operationRepo.complete(record.id!, 5000)
    const updated = await operationRepo.findById(record.id!)
    expect(updated!.status).toBe('completed')
    expect(updated!.durationMs).toBe(5000)
  })

  it('should mark interrupted operations as failed', async () => {
    await operationRepo.start({
      deviceId: 1,
      firmwareId: 1,
      chipId: 'FR303x',
      firmwareName: 'test.bin',
      firmwareSha256: 'abc123',
    })
    await operationRepo.start({
      deviceId: 1,
      firmwareId: 1,
      chipId: 'FR303x',
      firmwareName: 'test2.bin',
      firmwareSha256: 'def456',
    })

    const count = await operationRepo.markInterruptedAsFailed()
    expect(count).toBe(2)

    const list = await operationRepo.list()
    expect(list.every(op => op.status === 'failed')).toBe(true)
  })

  it('should add and retrieve logs', async () => {
    const op = await operationRepo.start({
      deviceId: 1,
      firmwareId: 1,
      chipId: 'FR303x',
      firmwareName: 'test.bin',
      firmwareSha256: 'abc123',
    })

    await operationRepo.addLog(op.id!, 'info', 'Started')
    await operationRepo.addLog(op.id!, 'info', 'Completed')

    const logs = await operationRepo.getLogs(op.id!)
    expect(logs.length).toBe(2)
    expect(logs[0].message).toBe('Started')
  })

  it('should add logs in batch', async () => {
    const op = await operationRepo.start({
      deviceId: 1,
      firmwareId: 1,
      chipId: 'FR303x',
      firmwareName: 'test.bin',
      firmwareSha256: 'abc123',
    })

    await operationRepo.addLogsBatch(op.id!, [
      { level: 'info', message: 'Step 1' },
      { level: 'info', message: 'Step 2' },
      { level: 'warn', message: 'Warning' },
    ])

    const logs = await operationRepo.getLogs(op.id!)
    expect(logs.length).toBe(3)
  })
})

describe('SettingsRepository', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('should return default values', async () => {
    const language = await settingsRepo.get('language')
    expect(language).toBe('zh-CN')
  })

  it('should set and get values', async () => {
    await settingsRepo.set('language', 'en-US')
    const language = await settingsRepo.get('language')
    expect(language).toBe('en-US')
  })

  it('should get all settings', async () => {
    await settingsRepo.set('theme', 'dark')
    await settingsRepo.set('defaultBaudRate', 921600)

    const all = await settingsRepo.getAll()
    expect(all.theme).toBe('dark')
    expect(all.defaultBaudRate).toBe(921600)
    expect(all.language).toBe('zh-CN') // default
  })

  it('should set many values', async () => {
    await settingsRepo.setMany({
      language: 'en-US',
      theme: 'dark',
    })

    const all = await settingsRepo.getAll()
    expect(all.language).toBe('en-US')
    expect(all.theme).toBe('dark')
  })

  it('should reset all settings', async () => {
    await settingsRepo.set('language', 'en-US')
    await settingsRepo.reset()

    const language = await settingsRepo.get('language')
    expect(language).toBe('zh-CN')
  })
})

describe('ResourcePackageRepository', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('should add and retrieve resource package', async () => {
    const data = new ArrayBuffer(1000)
    const record = await resourcePackageRepo.add('FR303x', '1.0.0', 'sha256hash', data, 'file-import')

    expect(record.id).toBeDefined()
    expect(record.chipId).toBe('FR303x')
    expect(record.version).toBe('1.0.0')
    expect(record.sha256).toBe('sha256hash')
    expect(record.data.byteLength).toBe(1000)
  })

  it('should deduplicate by SHA-256', async () => {
    const data = new ArrayBuffer(1000)
    const sha256 = 'samehash'

    const record1 = await resourcePackageRepo.add('FR303x', '1.0.0', sha256, data, 'file-import')
    const record2 = await resourcePackageRepo.add('FR303x', '1.0.1', sha256, data, 'file-import')

    expect(record1.id).toBe(record2.id)
    const list = await resourcePackageRepo.list()
    expect(list.length).toBe(1)
  })

  it('should find by chip ID', async () => {
    await resourcePackageRepo.add('FR303x', '1.0.0', 'sha1', new ArrayBuffer(100), 'file')
    await resourcePackageRepo.add('FR303x', '1.0.1', 'sha2', new ArrayBuffer(100), 'file')
    await resourcePackageRepo.add('FR8000', '1.0.0', 'sha3', new ArrayBuffer(100), 'file')

    const fr303x = await resourcePackageRepo.findByChipId('FR303x')
    expect(fr303x.length).toBe(2)
  })

  it('should delete resource package', async () => {
    const record = await resourcePackageRepo.add('FR303x', '1.0.0', 'sha1', new ArrayBuffer(100), 'file')
    await resourcePackageRepo.delete(record.id!)

    const retrieved = await resourcePackageRepo.findById(record.id!)
    expect(retrieved).toBeUndefined()
  })

  it('should delete all resource packages', async () => {
    await resourcePackageRepo.add('FR303x', '1.0.0', 'sha1', new ArrayBuffer(100), 'file')
    await resourcePackageRepo.add('FR8000', '1.0.0', 'sha2', new ArrayBuffer(100), 'file')

    await resourcePackageRepo.deleteAll()
    const list = await resourcePackageRepo.list()
    expect(list.length).toBe(0)
  })
})
