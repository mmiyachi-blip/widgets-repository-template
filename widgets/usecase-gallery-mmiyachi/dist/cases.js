// 絞り込み軸と、記事に付けるタグの固定リスト。一覧の絞り込みは、記事のタグとこの文字列の一致で動く。
// 機能タグは FEATURE_GROUPS が正。ここに無いタグは「機能」として扱わない(絞り込み・使用機能に出ない)。

import { FEATURES } from './article-format.js'

export const AXES = [
  { key: 'purpose', label: '目的カテゴリ', order: ['AI活用', 'オンボーディング自動化', 'チャーン防止', '顧客ヘルス可視化', '更新率向上', '顧客コミュニティ活性化'] },
  { key: 'product', label: 'プロダクト', order: ['カスタマーサクセス', 'Staircase AI', 'カスタマーコミュニティ', 'Skilljar'] },
  { key: 'feature', label: '機能', order: FEATURES },
]

// 投稿フォームの選択肢
export const INDUSTRIES = ['SaaS', 'IT サービス', '製造業', '金融', '通信', 'EC', '小売', 'ヘルスケア', 'その他']
export const SIZES = ['〜100名', '100〜300名', '300〜1,000名', '1,000名以上']

// AI事例(プロンプト / Skill)
export const AI_KINDS = ['プロンプト', 'Skill']
export const AI_TOOLS = ['Gainsight CS MCP', 'Gainsight CC MCP', 'Skilljar MCP', 'その他']
