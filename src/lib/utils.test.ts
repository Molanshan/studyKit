import { describe, expect, it } from 'vitest'
import { chunkArray } from './utils'

describe('chunkArray', () => {
  it('按固定大小切分并保留剩余项', () => {
    expect(chunkArray([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
  })

  it('空数组返回空结果', () => {
    expect(chunkArray([], 10)).toEqual([])
  })

  it('大小非法时直接抛错，避免静默产生错误批次', () => {
    expect(() => chunkArray([1], 0)).toThrow()
    expect(() => chunkArray([1], Number.NaN)).toThrow()
  })
})
