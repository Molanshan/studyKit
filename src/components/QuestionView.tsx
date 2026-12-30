import type { RefObject } from 'react'
import { Check } from 'lucide-react'
import { COLORS, difficultyMeta } from '../lib/constants'
import type { Question, QuestionAnnotation, QuestionSet, Tag } from '../types'
import { TypeBadge } from './ui'

function renderAnnotated(content: string, annotations: QuestionAnnotation[] = []) {
  if (annotations.length === 0) return content

  const valid = annotations
    .filter(
      (annotation) =>
        annotation.start >= 0 &&
        annotation.end > annotation.start &&
        annotation.end <= content.length,
    )
    .sort((a, b) => a.start - b.start)

  const parts: Array<{ text: string; annotation?: QuestionAnnotation }> = []
  let cursor = 0

  for (const annotation of valid) {
    // 与旧版一致：重叠标注只保留先出现的那一段
    if (annotation.start < cursor) continue
    if (annotation.start > cursor) parts.push({ text: content.slice(cursor, annotation.start) })
    parts.push({ text: content.slice(annotation.start, annotation.end), annotation })
    cursor = annotation.end
  }

  if (cursor < content.length) parts.push({ text: content.slice(cursor) })

  return parts.map((part, index) =>
    part.annotation ? (
      <span
        key={index}
        className={
          part.annotation.type === 'highlight' ? 'annotation-highlight' : 'annotation-underline'
        }
      >
        {part.text}
      </span>
    ) : (
      <span key={index}>{part.text}</span>
    ),
  )
}

function answerText(question: Question): string {
  if (!question.answer.trim()) return '暂无答案'
  if (question.type === 'choice') {
    const letters = question.answer.toUpperCase().replace(/[^A-H]/g, '').split('')
    return letters.length > 0 ? letters.join('、') : question.answer
  }
  if (question.type === 'fill') {
    const parts = question.answer
      .split('|')
      .map((part) => part.trim())
      .filter(Boolean)
    if (parts.length > 1) return parts.map((part, index) => `${index + 1}. ${part}`).join('\n')
  }
  return question.answer
}

function isCorrectOption(question: Question, label: string, content: string): boolean {
  if (question.type === 'judge') {
    return content.trim() === question.answer.trim()
  }
  const letters = new Set(question.answer.toUpperCase().replace(/[^A-H]/g, '').split(''))
  return letters.has(label.toUpperCase())
}

export function QuestionView({
  question,
  sets,
  tags = [],
  contentRef,
}: {
  question: Question
  sets: QuestionSet[]
  tags?: Tag[]
  contentRef?: RefObject<HTMLDivElement | null>
}) {
  const questionSets = sets.filter((set) => question.setIds.includes(set.id))
  const questionTags = tags.filter((tag) => question.tags.includes(tag.id))
  const difficulty = difficultyMeta(question.difficulty)
  const difficultyColor = COLORS[difficulty.color]

  return (
    <div className="stack">
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <TypeBadge
          type={question.type}
          multiple={question.multiple}
          indeterminate={question.indeterminate}
        />
        <span className="badge" style={{ background: difficultyColor.bg, color: difficultyColor.text }}>
          {difficulty.label}
        </span>
        {question.status === 'draft' && <span className="badge warn">待补答案</span>}
        {question.favorite && <span className="badge">已收藏</span>}
      </div>

      <div className="question-stem" ref={contentRef}>
        {renderAnnotated(question.content, question.annotations)}
      </div>

      {question.options.length > 0 && (
        <div className="options">
          {question.options.map((option) => {
            const correct = isCorrectOption(question, option.label, option.content)
            return (
              <div
                key={option.label}
                className="option option-static"
                data-state={correct ? 'correct' : undefined}
              >
                <span className="option-key">{option.label}</span>
                <span className="grow">{option.content}</span>
                {correct && <Check size={16} />}
              </div>
            )
          })}
        </div>
      )}

      <div className="read-block">
        <div className="tiny">正确答案</div>
        <div className="read-answer">{answerText(question)}</div>
      </div>

      {question.explanation.trim() && (
        <div className="read-block">
          <div className="tiny">解析</div>
          <div className="read-text">{question.explanation}</div>
        </div>
      )}

      {questionSets.length > 0 && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="tiny">所属题集</span>
          {questionSets.map((set) => (
            <span key={set.id} className="badge">
              {set.name}
            </span>
          ))}
        </div>
      )}

      {questionTags.length > 0 && (
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          <span className="tiny">标签</span>
          {questionTags.map((tag) => {
            const color = COLORS[tag.color] ?? COLORS.sky
            return (
              <span key={tag.id} className="badge" style={{ background: color.bg, color: color.text }}>
                {tag.name}
              </span>
            )
          })}
        </div>
      )}
    </div>
  )
}
