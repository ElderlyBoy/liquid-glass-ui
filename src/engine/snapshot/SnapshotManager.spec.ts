import { afterEach, describe, expect, it } from 'vitest'
import { SnapshotManager } from './SnapshotManager'

let manager: SnapshotManager | null = null

afterEach(() => {
  manager?.dispose()
  manager = null
})

describe('SnapshotManager', () => {
  it('引用计数管理观察器，同一根只注册一次', () => {
    manager = new SnapshotManager()
    const root = document.createElement('div')
    document.body.append(root)

    manager.watch(root)
    manager.watch(root)
    expect(manager.rootCount).toBe(1)

    manager.unwatch(root)
    expect(manager.rootCount).toBe(1)
    manager.unwatch(root)
    expect(manager.rootCount).toBe(0)
  })

  it('结构变化会触发失效，后代尺寸目标会被观察', async () => {
    manager = new SnapshotManager()
    const root = document.createElement('div')
    document.body.append(root)
    let invalidations = 0
    manager.subscribe(() => {
      invalidations += 1
    })
    manager.watch(root)

    root.append(document.createElement('span'))
    await Promise.resolve()
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(invalidations).toBeGreaterThan(0)
  })

  it('动态根只注销旧根', () => {
    manager = new SnapshotManager()
    const a = document.createElement('div')
    const b = document.createElement('div')
    document.body.append(a, b)

    manager.watch(a)
    manager.watch(b)
    manager.unwatch(a)
    expect(manager.rootCount).toBe(1)
    manager.unwatch(b)
    expect(manager.rootCount).toBe(0)
  })
})
