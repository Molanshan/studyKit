import { describe, expect, it } from 'vitest'
import { joinPdfLineItems } from './extract'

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
