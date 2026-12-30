import { describe, expect, it } from 'vitest'
import { parseText } from './parse'
import { SAMPLE_MESSY, SAMPLE_NO_NUMBER, SAMPLE_STANDARD } from './fixtures'

describe('标准模板', () => {
  const result = parseText(SAMPLE_STANDARD)

  it('识别全部题目', () => {
    expect(result.questions).toHaveLength(7)
    expect(result.stats.byType).toEqual({ choice: 3, fill: 1, judge: 1, short: 1, term: 1 })
    expect(result.unparsed).toHaveLength(0)
  })

  it('提取单选题字段', () => {
    const question = result.questions[0]
    expect(question.type).toBe('choice')
    expect(question.multiple).toBe(false)
    expect(question.options).toHaveLength(4)
    expect(question.options[1]).toEqual({ label: 'B', content: '德国古典哲学' })
    expect(question.answer).toBe('B')
    expect(question.explanation).toContain('德国古典哲学')
  })

  it('识别多选题', () => {
    const question = result.questions[2]
    expect(question.type).toBe('choice')
    expect(question.multiple).toBe(true)
    expect(question.answer).toBe('ABC')
  })

  it('识别判断题', () => {
    const question = result.questions[3]
    expect(question.type).toBe('judge')
    expect(question.answer).toBe('错')
  })

  it('填空题逐空拆分', () => {
    const question = result.questions[4]
    expect(question.type).toBe('fill')
    expect(question.answer).toBe('来源|唯一标准')
    expect(question.blankCount).toBe(2)
  })

  it('识别简答与名词解释', () => {
    expect(result.questions[5].type).toBe('short')
    expect(result.questions[5].answer).toContain('量变')
    expect(result.questions[6].type).toBe('term')
  })

  it('所有题目置信度较高', () => {
    expect(result.stats.lowConfidence).toBe(0)
  })
})

describe('杂排文档', () => {
  const result = parseText(SAMPLE_MESSY)

  it('识别题型分区与题目数量', () => {
    expect(result.questions).toHaveLength(6)
    expect(result.stats.byType).toEqual({ choice: 2, fill: 1, judge: 2, short: 1, term: 0 })
  })

  it('一行多个选项可以拆开', () => {
    expect(result.questions[0].options).toHaveLength(4)
    expect(result.questions[0].options[3].content).toBe('法国启蒙思想')
    expect(result.questions[0].answer).toBe('B')
  })

  it('括号里的判断答案可以识别', () => {
    expect(result.questions[2].answer).toBe('错')
    expect(result.questions[3].answer).toBe('对')
  })

  it('填空题用分号分隔也能逐空拆分', () => {
    expect(result.questions[4].answer).toBe('来源|唯一标准')
    expect(result.questions[4].blankCount).toBe(2)
  })

  it('文末答案表不进入题目正文', () => {
    expect(result.questions[0].raw).not.toContain('参考答案')
    expect(result.unparsed).toHaveLength(0)
  })

  it('识别标题', () => {
    expect(result.title).toBe('马原期末复习题')
  })
})

describe('无题号文档', () => {
  const result = parseText(SAMPLE_NO_NUMBER)

  it('按空行切分并推断题型', () => {
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].type).toBe('choice')
    expect(result.questions[0].answer).toBe('D')
    expect(result.questions[1].answer).toBe('B')
  })
})

describe('边界情况', () => {
  it('一行多个选项', () => {
    const result = parseText('1. 下列说法正确的是（ ） A. 甲 B. 乙 C. 丙 D. 丁\n答案：C')
    expect(result.questions[0].options).toHaveLength(4)
    expect(result.questions[0].answer).toBe('C')
  })

  it('答案紧贴题干', () => {
    const result = parseText('1. 地球是圆的。（ ）答案：对')
    expect(result.questions).toHaveLength(1)
    expect(result.questions[0].answer).toBe('对')
  })

  it('解析里的编号不会被当成新题', () => {
    const result = parseText(
      '1. 第一题\nA. 甲\nB. 乙\n答案：A\n解析：注意以下两点。1. 这是解析内容。2. 这也是解析内容。\n2. 第二题\nA. 甲\nB. 乙\n答案：B',
    )
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].explanation).toContain('这是解析内容')
  })

  it('小数不会被当成题号', () => {
    const result = parseText('1. 圆周率约等于\nA. 3.14\nB. 2.71\n答案：A')
    expect(result.questions).toHaveLength(1)
    expect(result.questions[0].options).toHaveLength(2)
  })

  it('纯题号单独成行时题干从下一行读取（PDF 分栏场景）', () => {
    const result = parseText(
      '1.\n甲公司向乙公司销售产品，正确的是（ ）\nA. 甲\nB. 乙\n答案：A\n2.\n以下属于资产的是（ ）\nA. 现金\nB. 负债\n答案：A',
    )
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].content).toContain('甲公司向乙公司销售产品')
    expect(result.questions[0].answer).toBe('A')
    expect(result.questions[1].content).toContain('以下属于资产的是')
  })

  it('重复题目会被标记', () => {
    const result = parseText('1. 同一道题\n答案：A\n2. 同一道题\n答案：A')
    expect(result.questions[1].duplicateOf).toBe(0)
  })

  it('缺少答案时标记为待补充', () => {
    const result = parseText('1. 一道没有答案的题\nA. 甲\nB. 乙')
    expect(result.questions[0].issues.some((issue) => issue.field === 'answer')).toBe(true)
    expect(result.questions[0].confidence).toBeLessThan(0.75)
  })

  it('全角字符归一化', () => {
    const result = parseText('１．下列正确的是（ ）\nＡ．甲\nＢ．乙\n答案：Ｂ')
    expect(result.questions).toHaveLength(1)
    expect(result.questions[0].answer).toBe('B')
  })

  it('括号后紧贴选项也能拆开', () => {
    const result = parseText('1. 下列说法正确的是（ ）A. 甲 B. 乙 C. 丙 D. 丁\n答案：D')
    expect(result.questions).toHaveLength(1)
    expect(result.questions[0].options).toHaveLength(4)
    expect(result.questions[0].options[3]).toEqual({ label: 'D', content: '丁' })
  })

  it('答案同一行的解析会被拆出', () => {
    const result = parseText('1. 地球是圆的\nA. 对\nB. 错\n答案：A 解析：常识题。')
    expect(result.questions[0].answer).toBe('A')
    expect(result.questions[0].explanation).toContain('常识题')
  })

  it('填空题答案用圈号分隔也能逐空拆分', () => {
    const result = parseText('1. ____ 和 ____ 是两大要素\n答案：①物质 ②意识')
    expect(result.questions[0].answer).toBe('物质|意识')
    expect(result.questions[0].blankCount).toBe(2)
  })

  it('填空题答案用编号分隔也能逐空拆分', () => {
    const result = parseText('1. ____ 与 ____ 相互依存\n答案：1. 生产力 2. 生产关系')
    expect(result.questions[0].answer).toBe('生产力|生产关系')
    expect(result.questions[0].blankCount).toBe(2)
  })
})

describe('真实文档常见写法', () => {
  it('文末区间答案表「1-5 BDACA」', () => {
    const result = parseText(`一、单项选择题
1. 第一题（ ）
A. 甲
B. 乙
2. 第二题（ ）
A. 甲
B. 乙
3. 第三题（ ）
A. 甲
B. 乙

参考答案
1-3 BAA`)
    expect(result.questions).toHaveLength(3)
    expect(result.questions.map((question) => question.answer)).toEqual(['B', 'A', 'A'])
    expect(result.warnings.join('')).not.toContain('没有匹配')
    expect(result.unparsed).toHaveLength(0)
  })

  it('单行多个区间答案「1-3 BAA 4-5 CD」', () => {
    const result = parseText(`1. 一（ ）
A. 甲
B. 乙
2. 二（ ）
A. 甲
B. 乙
3. 三（ ）
A. 甲
B. 乙
4. 四（ ）
A. 甲
B. 乙
5. 五（ ）
A. 甲
B. 乙
参考答案
1-3 BAA 4-5 CD`)
    expect(result.questions.map((question) => question.answer)).toEqual(['B', 'A', 'A', 'C', 'D'])
  })

  it('「参考答案与解析」下的【答案】【解析】块', () => {
    const result = parseText(`【单选题】
1. 第一题（ ）
A. 甲
B. 乙
2. 第二题（ ）
A. 甲
B. 乙

参考答案与解析
1.【答案】A
【解析】第一题的解析内容。
2.【答案】B
【解析】第二题的解析内容。`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].answer).toBe('A')
    expect(result.questions[0].explanation).toContain('第一题的解析')
    expect(result.questions[1].answer).toBe('B')
    expect(result.questions[1].explanation).toContain('第二题的解析')
  })

  it('多个分区题号重复时答案按顺序对应', () => {
    const result = parseText(`一、单项选择题
1. 单选一（ ）
A. 甲
B. 乙
2. 单选二（ ）
A. 甲
B. 乙
二、多项选择题
1. 多选一（ ）
A. 甲
B. 乙
2. 多选二（ ）
A. 甲
B. 乙

参考答案
1.A 2.B
1.AB 2.AB`)
    expect(result.questions).toHaveLength(4)
    expect(result.questions.map((question) => question.answer)).toEqual(['A', 'B', 'AB', 'AB'])
    expect(result.questions[2].multiple).toBe(true)
  })

  it('没有「参考答案」标题的答案表也能识别', () => {
    const result = parseText(`一、单选题
1. 第一题（ ）
A. 甲
B. 乙
2. 第二题（ ）
A. 甲
B. 乙
1.B 2.A`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions.map((question) => question.answer)).toEqual(['B', 'A'])
  })

  it('分区标题与第一题写在同一行', () => {
    const result = parseText(`一、单项选择题 1. 第一题（ ）
A. 甲
B. 乙
2. 第二题（ ）
A. 甲
B. 乙
答案：1.A 2.B`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].content).toBe('第一题( )')
    expect(result.questions[0].answer).toBe('A')
  })

  it('支持「第 1 题」编号，题干可在下一行', () => {
    const result = parseText(`【判断题】
第 1 题
地球是圆的。（ ）
答案：对
第 2 题：意识是人脑的机能。（ ）
答案：对`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].type).toBe('judge')
    expect(result.questions[0].content).toContain('地球是圆的')
    expect(result.questions[1].answer).toBe('对')
  })

  it('圈号选项与圈号答案', () => {
    const result = parseText(`1. 下列属于唯物主义的有（ ）①气一元论②心外无物③原子论④理念
答案：①③`)
    expect(result.questions).toHaveLength(1)
    expect(result.questions[0].options.map((option) => option.label)).toEqual(['A', 'B', 'C', 'D'])
    expect(result.questions[0].answer).toBe('AC')
    expect(result.questions[0].multiple).toBe(true)
  })

  it('括号包裹的选项标签', () => {
    const result = parseText(`1. 下列说法正确的是（ ）
(A) 甲
(B) 乙
(C) 丙
答案：B`)
    expect(result.questions[0].options.map((option) => `${option.label}:${option.content}`)).toEqual([
      'A:甲',
      'B:乙',
      'C:丙',
    ])
  })

  it('判断题题干末尾的 √ / × 作为答案', () => {
    const result = parseText(`【判断题】
1. 地球是圆的。 √
2. 太阳从西边升起。 ×`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].answer).toBe('对')
    expect(result.questions[0].content).not.toContain('√')
    expect(result.questions[1].answer).toBe('错')
  })

  it('判断题分区说明里带括号也能识别', () => {
    const result = parseText(`四、判断题（正确的打√，错误的打×）
1. 地球是圆的。（√）
2. 太阳从西边升起。（×）`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions.map((question) => question.type)).toEqual(['judge', 'judge'])
    expect(result.questions.map((question) => question.answer)).toEqual(['对', '错'])
  })

  it('「答案：B（解析：…）」拆出解析', () => {
    const result = parseText('1. 地球是圆的\nA. 对\nB. 错\n答案：A（解析：常识题）')
    expect(result.questions[0].answer).toBe('A')
    expect(result.questions[0].explanation).toContain('常识题')
  })

  it('考试说明不会被当成标题', () => {
    const result = parseText(`考试时间：120 分钟
马原期末复习题

1. 第一题（ ）
A. 甲
B. 乙
答案：A`)
    expect(result.title).toBe('马原期末复习题')
    expect(result.unparsed.some((line) => line.includes('考试时间'))).toBe(true)
  })

  it('区间答案数量对不上时给出提示而不是错位分配', () => {
    const result = parseText(`1. 一（ ）
A. 甲
B. 乙
2. 二（ ）
A. 甲
B. 乙
参考答案
1-2 A`)
    expect(result.questions.map((question) => question.answer)).toEqual(['', ''])
    expect(result.unparsed.some((line) => line.includes('1-2'))).toBe(true)
  })

  it('两行式答案表：题号一行、答案一行', () => {
    const result = parseText(`一、单项选择题
1. 一（ ）
A. 甲
B. 乙
2. 二（ ）
A. 甲
B. 乙
3. 三（ ）
A. 甲
B. 乙
参考答案
1 2 3
B A C`)
    expect(result.questions.map((question) => question.answer)).toEqual(['B', 'A', 'C'])
  })

  it('「正确答案是」「答：」等答案写法', () => {
    const result = parseText(`1. 第一题
A. 甲
B. 乙
正确答案是 B

2. 第二题
A. 甲
B. 乙
答：A`)
    expect(result.questions.map((question) => question.answer)).toEqual(['B', 'A'])
  })

  it('选项只用一个空格分隔', () => {
    const result = parseText(`1. 下列说法正确的是（ ）
A 甲 B 乙 C 丙
答案：C`)
    expect(result.questions[0].options.map((option) => `${option.label}:${option.content}`)).toEqual([
      'A:甲',
      'B:乙',
      'C:丙',
    ])
  })

  it('空括号也按填空位处理，并用分号拆分答案', () => {
    const result = parseText(`【填空题】
1. （ ）是检验真理的（ ）
答案：实践；唯一标准`)
    expect(result.questions[0].type).toBe('fill')
    expect(result.questions[0].answer).toBe('实践|唯一标准')
    expect(result.questions[0].blankCount).toBe(2)
  })

  it('选项与答案挤在同一行', () => {
    const result = parseText(`1. 下列说法正确的是（ ）
A. 甲
B. 乙
C. 丙
D. 以上都是 答案：D`)
    expect(result.questions[0].options).toHaveLength(4)
    expect(result.questions[0].options[3].content).toBe('以上都是')
    expect(result.questions[0].answer).toBe('D')
  })

  it('方括号包住分区标题', () => {
    const result = parseText(`【一、判断题】
1. 地球是圆的。（√）
2. 太阳从西边升起。（×）`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions.map((question) => question.type)).toEqual(['judge', 'judge'])
    expect(result.questions.map((question) => question.answer)).toEqual(['对', '错'])
  })

  it('【分析】作为解析前缀', () => {
    const result = parseText('1. 地球是圆的\nA. 对\nB. 错\n答案：A\n【分析】常识判断题。')
    expect(result.questions[0].answer).toBe('A')
    expect(result.questions[0].explanation).toBe('常识判断题。')
  })

  it('判断答案写在题干开头', () => {
    const result = parseText(`【判断题】
1.（√）地球是圆的。
2.（×）太阳从西边升起。`)
    expect(result.questions[0].answer).toBe('对')
    expect(result.questions[0].content).toBe('地球是圆的。')
    expect(result.questions[1].answer).toBe('错')
  })

  it('选择题答案写成选项内容时反查字母', () => {
    const result = parseText(`1. 我国的根本政治制度是（ ）
A. 人民代表大会制度
B. 政治协商制度
答案：人民代表大会制度`)
    expect(result.questions[0].answer).toBe('A')
    expect(result.questions[0].options[0].content).toBe('人民代表大会制度')
  })

  it('判断题选项为对/错、答案写字母', () => {
    const result = parseText(`【判断题】
1. 地球是圆的。
A. 对
B. 错
答案：B`)
    expect(result.questions[0].type).toBe('judge')
    expect(result.questions[0].answer).toBe('错')
    expect(result.questions[0].options).toHaveLength(0)
  })

  it('答案里的（1）（2）分点不被拆成新题', () => {
    const result = parseText(`【简答题】
1. 简述影响利率的因素。
答案：主要包括：
（1）资金供求状况。
（2）中央银行政策。
2. 简述汇率的标价方法。
答案：直接标价法与间接标价法。`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].answer).toContain('资金供求状况')
    expect(result.questions[1].content).toContain('汇率')
  })

  it('题干本身用（1）编号时仍能识别', () => {
    const result = parseText(`（1）地球是圆的。
答案：对
（2）太阳从西边升起。
答案：错`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions.map((question) => question.answer)).toEqual(['对', '错'])
  })
})

describe('分区与复杂文档', () => {
  it('中文「单项/多项/不定项选择题」标题都能控制题型', () => {
    const result = parseText(`一、单项选择题
1. 第一题（ ）
A. 甲
B. 乙
答案：A

二、多项选择题
1. 第二题（ ）
A. 甲
B. 乙
答案：A

三、不定项选择题
1. 第三题（ ）
A. 甲
B. 乙
答案：A`)
    expect(result.questions.map((q) => q.multiple)).toEqual([false, true, true])
    expect(result.questions.map((q) => !!q.indeterminate)).toEqual([false, false, true])
    expect(result.questions[2].issues.some((issue) => issue.message.includes('只有 1 个字母'))).toBe(
      false,
    )
  })

  it('解析后拼在同一行的案例材料不会被塞进解析', () => {
    const result = parseText(`1. 第一题（ ）
A. 甲
B. 乙
答案：A
解析：因为甲正确。【2025 不定项选择题】甲公司发生如下业务：（1）第一行。
2. 第二题（ ）
A. 甲
B. 乙
答案：B`)
    expect(result.questions).toHaveLength(2)
    expect(result.questions[0].explanation).not.toContain('不定项选择题')
    expect(result.questions[0].issues.some((issue) => issue.message.includes('未单独识别'))).toBe(true)
    expect(result.unparsed.some((line) => line.includes('不定项选择题'))).toBe(true)
    expect(result.questions[1].content).toContain('第二题')
  })

  it('标点不同但题干相同的题目会被标记为重复', () => {
    const result = parseText(`1. 同一道题？
答案：A
2. 同一道题！
答案：A`)
    expect(result.questions[1].duplicateOf).toBe(0)
  })
})
