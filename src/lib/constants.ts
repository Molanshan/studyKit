import type { QuestionType, ThemeColor } from '../types'

export interface ColorPalette {
  name: string
  bg: string
  soft: string
  text: string
  border: string
  solid: string
}

export const COLORS: Record<ThemeColor, ColorPalette> = {
  sky: {
    name: '青灰',
    bg: '#E8EDE0',
    soft: '#DEE4D2',
    text: '#4A5A3C',
    border: '#C5D0B0',
    solid: '#8A9A72',
  },
  mint: {
    name: '薄荷',
    bg: '#E8EEDC',
    soft: '#DEE6CF',
    text: '#3D5A2C',
    border: '#C0D0A0',
    solid: '#7A9A64',
  },
  peach: {
    name: '暖橙',
    bg: '#F0E6D8',
    soft: '#EADFCB',
    text: '#7A5638',
    border: '#D8C0A0',
    solid: '#D8A878',
  },
  lilac: {
    name: '暖褐',
    bg: '#E8E2D8',
    soft: '#DEE0D2',
    text: '#5A5240',
    border: '#C8C0A8',
    solid: '#A89A78',
  },
  lemon: {
    name: '暖黄',
    bg: '#F0EAD0',
    soft: '#EAE2BE',
    text: '#6A5A2C',
    border: '#D8CC92',
    solid: '#D4BC60',
  },
  rose: {
    name: '砖红',
    bg: '#F0DCD4',
    soft: '#EAD0C5',
    text: '#7A4A3C',
    border: '#D8B0A0',
    solid: '#D08A78',
  },
}

export const THEME_COLORS = Object.keys(COLORS) as ThemeColor[]

export interface TypeMeta {
  label: string
  shortLabel: string
  color: ThemeColor
  english: string
}

export const TYPE_META: Record<QuestionType, TypeMeta> = {
  choice: { label: '选择题', shortLabel: '选择', color: 'sky', english: 'CHOICE' },
  fill: { label: '填空题', shortLabel: '填空', color: 'mint', english: 'FILL' },
  judge: { label: '判断题', shortLabel: '判断', color: 'peach', english: 'JUDGE' },
  short: { label: '简答题', shortLabel: '简答', color: 'lilac', english: 'SHORT' },
  term: { label: '名词解释', shortLabel: '名词', color: 'lemon', english: 'TERM' },
}

export const QUESTION_TYPES = Object.keys(TYPE_META) as QuestionType[]

export const EXAM_DURATIONS = [10, 15, 30, 60]

export const DIFFICULTIES = [
  { value: 1, label: '简单', color: 'mint' as ThemeColor },
  { value: 2, label: '较易', color: 'sky' as ThemeColor },
  { value: 3, label: '中等', color: 'lemon' as ThemeColor },
  { value: 4, label: '较难', color: 'peach' as ThemeColor },
  { value: 5, label: '困难', color: 'rose' as ThemeColor },
]

export function difficultyMeta(value?: number) {
  return DIFFICULTIES.find((item) => item.value === (value ?? 3)) ?? DIFFICULTIES[2]
}

export const SET_ICONS = [
  'calculator',
  'languages',
  'monitor',
  'atom',
  'book-open',
  'flask-conical',
  'globe-2',
  'landmark',
  'palette',
  'music',
  'leaf',
  'star',
] as const

export const SET_ICON_LABELS: Record<string, string> = {
  calculator: '计算',
  languages: '语言',
  monitor: '电脑',
  atom: '科学',
  'book-open': '阅读',
  'flask-conical': '实验',
  'globe-2': '地理',
  landmark: '人文',
  palette: '艺术',
  music: '音乐',
  leaf: '自然',
  star: '重点',
}

export const PLATFORM_HINTS = [
  { name: '飞书', host: 'feishu.cn', color: '#3370FF' },
  { name: '语雀', host: 'yuque.com', color: '#00B96B' },
  { name: 'Notion', host: 'notion.site', color: '#222222' },
  { name: '腾讯文档', host: 'docs.qq.com', color: '#2B7CF6' },
  { name: '金山文档', host: 'kdocs.cn', color: '#E85B36' },
]

export const APP_NAME = '题Kit'
export const APP_TAGLINE = '把复习题，变成你的题库'
export const APP_DESC = '导入 docx / txt / pdf 复习题，自动识别题型，离线反复刷题、自动记错题。'
export const APP_VERSION = '1.0.0'
export const APP_LOGO = './logo.webp'
export const STORAGE_KEY = 'tikit-settings'

export interface QuestionView {
  key: string
  label: string
  shortLabel: string
  type: QuestionType
  multiple?: boolean
  color: ThemeColor
}

/** 题型视图：系统自动聚合，不入库 */
export const QUESTION_VIEWS: QuestionView[] = [
  { key: 'single', label: '单选题', shortLabel: '单选', type: 'choice', multiple: false, color: 'sky' },
  { key: 'multiple', label: '多选题', shortLabel: '多选', type: 'choice', multiple: true, color: 'lilac' },
  { key: 'judge', label: '判断题', shortLabel: '判断', type: 'judge', color: 'peach' },
  { key: 'fill', label: '填空题', shortLabel: '填空', type: 'fill', color: 'mint' },
  { key: 'short', label: '简答题', shortLabel: '简答', type: 'short', color: 'lemon' },
  { key: 'term', label: '名词解释', shortLabel: '名词', type: 'term', color: 'rose' },
]

export const DEFAULT_SETTINGS = {
  autoNext: true,
  caseSensitive: false,
  partialFill: true,
  defaultCount: 20,
  fontSize: 16,
  nickname: '',
  avatar: '',
}

