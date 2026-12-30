import { describe, expect, it } from 'vitest'
import { groupPdfItemsIntoRows, joinPdfLineItems } from './extract'

describe('joinPdfLineItems', () => {
  it('中文按字形拆开时不插空格', () => {
    expect(
      joinPdfLineItems([
        { x: 0, text: '马', width: 12, size: 12 },
        { x: 12, text: '克', width: 12, size: 12 },
        { x: 24, text: '思', width: 12, size: 12 },
      ]),
    ).toBe('马克思')
  })

  it('字距明显变大时补空格', () => {
    expect(
      joinPdfLineItems([
        { x: 0, text: '答案', width: 24, size: 12 },
        { x: 36, text: 'A', width: 8, size: 12 },
      ]),
    ).toBe('答案 A')
  })

  it('西文单词相邻时保留空格', () => {
    expect(
      joinPdfLineItems([
        { x: 0, text: 'GDP', width: 22, size: 12 },
        { x: 26, text: 'growth', width: 38, size: 12 },
      ]),
    ).toBe('GDP growth')
  })

  it('没有宽度信息时直接拼接，避免逐字加空格', () => {
    expect(
      joinPdfLineItems([
        { x: 0, text: '实践', size: 12 },
        { x: 30, text: '是', size: 12 },
      ]),
    ).toBe('实践是')
  })

  it('忽略空文本并保持从左到右顺序', () => {
    expect(
      joinPdfLineItems([
        { x: 20, text: '题', width: 12, size: 12 },
        { x: 0, text: '1.', width: 10, size: 12 },
        { x: 10, text: '', width: 4, size: 12 },
      ]),
    ).toBe('1. 题')
  })

  it('空行返回空字符串', () => {
    expect(joinPdfLineItems([])).toBe('')
  })
})

describe('groupPdfItemsIntoRows', () => {
  it('跨越整数边界的同一行不会被拆开', () => {
    const rows = groupPdfItemsIntoRows([
      { str: '1.', transform: [12, 0, 0, 12, 10, 100.49] },
      { str: '甲公司向乙公司销售产品', transform: [12, 0, 0, 12, 30, 100.51] },
    ])
    expect(rows).toHaveLength(1)
    expect(joinPdfLineItems(rows[0].items)).toBe('1.甲公司向乙公司销售产品')
  })

  it('真正相邻的两行仍分组，且按 y 从大到小排列', () => {
    const rows = groupPdfItemsIntoRows([
      { str: '1.', transform: [12, 0, 0, 12, 10, 100] },
      { str: '答案：A', transform: [12, 0, 0, 12, 10, 88] },
      { str: '题干续行', transform: [12, 0, 0, 12, 10, 94] },
    ])
    expect(rows).toHaveLength(3)
    expect(rows.map((row) => joinPdfLineItems(row.items))).toEqual([
      '1.',
      '题干续行',
      '答案：A',
    ])
  })

  it('题号与题干分列时按 x 拼成一行', () => {
    const rows = groupPdfItemsIntoRows([
      { str: '1.', transform: [12, 0, 0, 12, 20, 100] },
      { str: '以下正确的是', transform: [12, 0, 0, 12, 40, 100] },
      { str: '答案：A', transform: [12, 0, 0, 12, 20, 80] },
    ])
    expect(rows).toHaveLength(2)
    expect(joinPdfLineItems(rows[0].items)).toBe('1.以下正确的是')
    expect(joinPdfLineItems(rows[1].items)).toBe('答案：A')
  })
})
