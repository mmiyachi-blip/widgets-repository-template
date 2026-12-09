import { web, connectors } from '@gainsight-hub/sdk'
import { AXES, CASES, AUTHORS, INDUSTRIES, SIZES, AI_TOOLS, AI_KINDS } from './cases.js'
import { INTERVIEW_TAG, parseInterviewArticle, sanitizeHtml } from './article-format.js'

const PAGE_SIZE = 9
const COLLAPSED_COUNT = 5
const KEYS = { purpose: 'p', product: 'pr', feature: 'f' }
const DEFAULT_INTERVIEW_FORM_URL = 'https://forms.gle/KTtor1fdaW1ppjxU8'
const ANON = '匿名希望' // AI事例で、企業名・執筆者名が空欄のときの表示
const NEW_DAYS = 60
const isNew = (c) => c.date && Date.now() - new Date(c.date).getTime() < NEW_DAYS * 864e5
const tagCls = (v) => (v === 'AI活用' ? 'uc-tag ai' : 'uc-tag p')
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
// タイトル中の *強調* を Bold + 強調色にする
const titleHtml = (t) => esc(t).replace(/\*(.+?)\*/g, '<strong>$1</strong>')
const paras = (t) => String(t || '').split(/\n{1,}/).map((x) => x.trim()).filter(Boolean)
const unesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&')
const HTML_MARK = '<!--hk-html-->'
// 投稿者のプロフィール画像URL(https のみ許可)。記事本文に <img> として埋め込み、読み込み時に取り出す
const safeAvatar = (u) => { const t = String(u || '').trim(); return /^https:\/\/[^\s"'<>]+$/i.test(t) ? t : '' }
const avatarImg = (u, name) => (safeAvatar(u) ? `<p><img src="${esc(safeAvatar(u))}" alt="${esc(name || '')}"></p>` : '')
const imgSrc = (html) => { const m = /<img[^>]*\ssrc="([^"]+)"/i.exec(String(html || '')); return m ? safeAvatar(unesc(m[1])) : '' }
// プロンプト欄が空のとき、記事のプロンプト欄に表示する案内
const NO_PROMPT = '完成系イメージを見て、やりたいと思ったら「いいね！」を押してください！いいねの賛同数が多ければプロンプトを作ります。'
/** 記事本文(HTML)から AI 事例のプロンプト/SKILL と添付HTMLを取り出す。<pre><code> の先頭が HTML_MARK ならHTML添付、それ以外の最初の <pre> が本文。 */
export function parseAiBody(content) {
  const out = { body: '', html: '' }
  const src = String(content || '')
  const re = /<pre[^>]*>\s*<code[^>]*>([\s\S]*?)<\/code>\s*<\/pre>/gi
  let m
  while ((m = re.exec(src))) {
    const inner = m[1].replace(/<br\s*\/?>/gi, '\n')
    // コミュニティ側が、本文のHTMLコメント(目印)を取り除くことがあるため、目印がなくても、見出し「完成系イメージ」の直後のコードを、HTML添付として扱う
    const prev = src.slice(Math.max(0, m.index - 200), m.index)
    const afterHeading = /<h2[^>]*>\s*完成系イメージ[^<]*<\/h2>\s*$/i.test(prev)
    if (inner.trimStart().startsWith(HTML_MARK)) out.html = unesc(inner.trimStart().slice(HTML_MARK.length).replace(/^\n/, ''))
    else if (afterHeading) out.html = unesc(inner).replace(/^\s*\n/, '')
    else if (!out.body) out.body = unesc(inner)
  }
  return out
}
const initials = (n) => String(n || '?').replace(/\s/g, '').slice(0, 1)

/** 事例データの取得。sample は同梱データ、sdk は Web SDK の記事検索(category_id でカテゴリを限定)。 */
const knownValues = (key) => AXES.find((a) => a.key === key).order || []
function tagsToAxes(tags) {
  const names = (tags || []).map((t) => (typeof t === 'string' ? t : t?.name || t?.label || '')).filter(Boolean)
  const pick = (key) => names.filter((n) => knownValues(key).includes(n))
  return { purpose: pick('purpose'), product: pick('product'), feature: names.filter((n) => n !== INTERVIEW_TAG && !knownValues('purpose').includes(n) && !knownValues('product').includes(n)) }
}
function aiFromContent(r) {
  const p = parseAiBody(r.firstPost?.content || r.content || '')
  const names = (r.tags || r.firstPost?.tags || []).map((t) => (typeof t === 'string' ? t : t?.name || ''))
  const hasPromptHead = /<h2[^>]*>\s*(プロンプト|SKILL\.md)\s*<\/h2>/i.test(r.firstPost?.content || r.content || '')
  if (!(p.body || p.html || hasPromptHead) || !names.includes('AI活用')) return {}
  return { ai: { kind: names.includes('Skill') ? 'Skill' : 'プロンプト', tool: names.find((n) => AI_TOOLS.includes(n)) || '', body: p.body, html: p.html } }
}
/* ---- コネクタ(記事一覧API)の結果を事例に変換する ---- */
const tagNames = (tags) => (tags || []).map((t) => (typeof t === 'string' ? t : t?.name || t?.label || '')).filter(Boolean)
const textOf = (html) => unesc(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h\d|li|div|pre)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ')).replace(/\n{3,}/g, '\n\n').trim()
/** 投稿テンプレートで作った記事(お客様情報・ご担当者・成果ハイライト)から構造化情報を取り出す。見つからない項目は空のまま。 */
export function parseInterviewBody(html) {
  const h = String(html || '')
  const li = (label) => { const m = new RegExp('<li[^>]*>\\s*' + label + ':\\s*([^<]*)</li>').exec(h); return m ? unesc(m[1]).trim() : '' }
  const out = { company: li('企業名'), industry: li('業種'), size: li('従業員規模'), kpis: [] }
  const a = /<h2[^>]*>ご担当者<\/h2>\s*<p[^>]*>\s*<strong>([^<]*)<\/strong>(?:\(([^)<]*)\))?\s*<\/p>([\s\S]*?)(?=<h2|$)/.exec(h)
  if (a) out.author = { name: unesc(a[1]).trim(), role: unesc(a[2] || '').trim(), bio: textOf(a[3]), avatar: imgSrc(a[0]) }
  const k = /<h2[^>]*>成果ハイライト<\/h2>\s*<ul[^>]*>([\s\S]*?)<\/ul>/.exec(h)
  if (k) out.kpis = [...k[1].matchAll(/<li[^>]*>\s*<strong>([^<]*)<\/strong>\s*([^<]*)<\/li>/g)].map((m) => [unesc(m[1]).trim(), unesc(m[2]).trim()])
  const sm = /<h2[^>]*>事例の概要<\/h2>\s*<p[^>]*>([\s\S]*?)<\/p>/.exec(h)
  if (sm) out.summary = textOf(sm[1])
  return out
}
/** AI活用の記事本文を <h2> ごとに分けて、概要・目的・課題・利用時のコツを取り出す。 */
export function parseAiSections(html) {
  const out = { summary: '', goal: '', challenge: '', tips: '', company: '', department: '', authorName: '', authorBio: '', authorAvatar: '', hasInfo: false }
  const parts = String(html || '').split(/<h2[^>]*>/i).slice(1)
  parts.forEach((part) => {
    const m = /^([^<]*)<\/h2>([\s\S]*)$/i.exec(part)
    if (!m) return
    const title = unesc(m[1]).trim()
    const text = textOf(m[2].replace(/<pre[\s\S]*?<\/pre>/gi, ''))
    if (/^執筆者/.test(title)) {
      // <ul><li>企業名: …</li><li>部署名: …</li><li>執筆者名: …</li></ul> のあとの段落がプロフィール概要
      const li = (label) => { const r = new RegExp('<li[^>]*>\\s*' + label + ':\\s*([^<]*)</li>').exec(m[2]); return r ? unesc(r[1]).trim() : '' }
      out.hasInfo = true
      out.company = li('企業名'); out.department = li('部署名'); out.authorName = li('執筆者名')
      out.authorAvatar = imgSrc(m[2])
      out.authorBio = textOf(m[2].replace(/<ul[\s\S]*?<\/ul>/i, ''))
    } else if (/^概要/.test(title)) out.summary = text
    else if (/^目的/.test(title)) out.goal = text
    else if (/^課題/.test(title)) out.challenge = text
    else if (/(コツ|Tips)/i.test(title)) out.tips = text
  })
  return out
}
export function articleToCase(it) {
  const content = it.content || it.firstPost?.content || ''
  const names = tagNames(it.tags || it.firstPost?.tags)
  const ai = aiFromContent({ content, tags: names })
  const isInterview = !ai.ai && (names.includes(INTERVIEW_TAG) || /<h2[^>]*>\s*(顧客プロフィール|ご担当者様の一言コメント|担当CSMコメント|[^<]{0,30}CSMからのコメント)/.test(content))
  const ia = isInterview ? parseInterviewArticle(content) : null
  const iv = ai.ai ? {} : ia ? { summary: ia.summary, company: ia.company, industry: ia.industry, size: ia.size, kpis: ia.kpis, author: ia.profile ? { name: ia.profile.name, role: ia.profile.role, bio: ia.profile.bio, avatar: ia.profile.photo } : undefined } : parseInterviewBody(content)
  const aiSec = ai.ai ? parseAiSections(content) : {}
  const authorName = it.authorUsername || it.author?.username || it.author?.name || ''
  const plain = textOf(content)
  return {
    id: String(it.publicId || it.id), topicId: String(it.id ?? it.topicId ?? it.privateId ?? ''), likes: Number(it.numberOfLikes ?? it.likes ?? (Array.isArray(it.likedBy) ? it.likedBy.length : 0)) || 0, likedByMe: !!(it.hasCurrentUserLiked || it.likedByCurrentUser), title: it.title || '',
    summary: iv.summary || (ai.ai ? (aiSec.summary || textOf(String(content).split(/<pre/i)[0])) : plain).slice(0, 140),
    company: iv.company || aiSec.company || (aiSec.hasInfo ? ANON : ''), industry: iv.industry || '', size: iv.size || '',
    date: String(it.createdAt || it.publishedAt || it.firstPost?.creationDate || '').slice(0, 10),
    ...tagsToAxes(names), kpis: iv.kpis || [], image: it.featuredImage || '',
    url: it.topic_permalink || it.url || it.permalink || it.link || '',
    // 「執筆者情報」がある記事は、本文に埋め込んだ画像だけを使う(匿名のとき、固定の作成者(管理者)の画像を出さないため)
    author: iv.author || (aiSec.hasInfo ? { name: aiSec.authorName || ANON, role: aiSec.department, bio: aiSec.authorBio, avatar: aiSec.authorAvatar || '' } : null) || (authorName ? { name: authorName, role: '', bio: '', avatar: it.authorAvatar || it.author?.avatar || '' } : undefined),
    challenge: aiSec.challenge || '', solution: '', result: '', goal: aiSec.goal || '', tips: aiSec.tips || '', rawText: ai.ai || iv.company ? '' : plain, interview: ia ? { contact: ia.contact, profile: ia.profile, comment: ia.comment, sections: ia.sections, blocks: ia.blocks } : undefined, ...ai,
  }
}
const findArray = (res) => {
  if (Array.isArray(res)) return res
  for (const k of ['data', 'articles', 'items', 'results', 'topics']) if (Array.isArray(res?.[k])) return res[k]
  const any = Object.values(res || {}).find(Array.isArray)
  return any || []
}
async function loadCases(props) {
  if (props.data_source === 'connector') {
    const list = []
    try {
      if (!Number(props.category_id)) throw new Error('Category ID が未設定です(ウィジェットの設定で、事例記事を置くカテゴリのIDを入力してください)')
      const res = await connectors.execute({ permalink: props.list_connector || 'usecase-articles-list-mmiyachi', method: 'GET', pathParams: { category_id: Number(props.category_id) } })
      const items = findArray(res)
      if (props.debug) console.log('[usecase-gallery] raw connector result (first 2):', JSON.parse(JSON.stringify(items.slice(0, 2))), 'total:', items.length)
      items.forEach((it) => list.push(articleToCase(it)))
    } catch (e) {
      console.error('usecase-gallery: connector list failed', e)
      list.loadError = [e?.code, e?.status, e?.message].filter(Boolean).join(' / ')
    }
    return list
  }
  if (props.data_source !== 'sdk') return CASES
  try {
    const opts = { contentType: 'article', limit: 50, fetchMetadata: true }
    if (Number(props.category_id)) opts.categoryIds = [Number(props.category_id)]
    const res = await web.Content.search(props.sdk_query || '事例', opts)
    const items = Array.isArray(res) ? res : res.results || res.items || []
    // 実データの項目を確認するためのログ(設定 debug を有効にし、ブラウザのコンソールで確認する)
    if (props.debug) console.log('[usecase-gallery] raw search result (first 2):', JSON.parse(JSON.stringify(items.slice(0, 2))), 'total:', items.length)
    return items.map((r) => ({
      id: String(r.id), topicId: String(r.id ?? ''), title: r.title, summary: r.excerpt || '', company: r.firstPost?.author?.name || '',
      date: (r.firstPost?.creationDate || '').slice(0, 10),
      ...tagsToAxes(r.tags || r.firstPost?.tags),
      kpis: [],
      ...aiFromContent(r),
      image: r.featuredImage || r.firstPost?.featuredImage || r.image || '', // 記事のアイキャッチ(フィールド名は未検証)
      url: r.url,
    }))
  } catch (e) {
    console.error('usecase-gallery: SDK search failed, using sample data', e)
    return CASES
  }
}

/* ============ 投稿テンプレート: フォーム入力 → 事例 → CC記事(HTML)へ変換 ============ */
export function formToCase(f) {
  const ai = f.purpose.has('AI活用')
  const tags = f.feature.split(/[,、]/).map((x) => x.trim()).filter(Boolean)
  return {
    id: 'new', title: f.title.trim(), summary: f.summary.trim(), company: f.company.trim() || (ai ? ANON : ''), department: f.department.trim(), industry: ai ? '' : f.industry, size: ai ? '' : f.size,
    date: new Date().toISOString().slice(0, 10), purpose: [...f.purpose], product: [...f.product],
    feature: ai ? [f.aiKind, f.aiTool, ...tags.slice(0, 3)].filter(Boolean) : tags,
    kpis: ai ? [] : f.kpis.filter((k) => k[0].trim() && k[1].trim()).map((k) => [k[0].trim(), k[1].trim()]),
    challenge: ai ? f.aiChallenge.trim() : '', solution: '', result: '', goal: ai ? f.aiGoal.trim() : '', tips: ai ? f.aiTips.trim() : '', image: f.image.trim(),
    author: ai ? { name: f.authorName.trim() || ANON, role: f.department.trim(), bio: f.authorBio.trim(), avatar: '', anonymous: !f.authorName.trim() } : { name: f.authorName.trim(), role: f.authorRole.trim(), bio: f.authorBio.trim(), avatar: f.authorAvatar.trim() },
    ai: ai ? { kind: f.aiKind, tool: f.aiTool, body: f.aiBody.trim(), html: f.aiHtml } : null,
  }
}

/** CC記事の本文(HTML)。入力値はすべてエスケープする。
 *  通常の事例: 構造化した情報のみ。インタビュー本文は、下書き登録後に管理画面で追記する。
 *  AI活用: <p>概要</p><pre><code>プロンプト/SKILL</code></pre>(HTML添付があれば <pre><code><!--hk-html-->HTML</code></pre>) */
export function buildArticle(c) {
  let content
  if (c.ai) {
    const sec = (h, t) => (t ? `<h2>${esc(h)}</h2>${paras(t).map((p) => `<p>${esc(p)}</p>`).join('')}` : '')
    content = sec('概要', c.summary) + sec('目的', c.goal) +
      `<h2>${c.ai.kind === 'Skill' ? 'SKILL.md' : 'プロンプト'}</h2>${c.ai.body ? `<pre><code>${esc(c.ai.body)}</code></pre>` : `<p>${esc(NO_PROMPT)}</p>`}` +
      (c.ai.html ? `<h2>完成系イメージ(HTML)</h2><pre><code>${esc(c.ai.html)}</code></pre>` : '') +
      sec('課題', c.challenge) + sec('利用時のコツ(Tips)', c.tips) +
      // 執筆者情報(記事の右の「執筆者」欄に表示。読み込み時は parseAiSections が取り出す)
      `<h2>執筆者情報</h2><ul><li>企業名: ${esc(c.company || ANON)}</li><li>部署名: ${esc(c.department || '')}</li><li>執筆者名: ${esc(c.author?.name || ANON)}</li></ul>${avatarImg(c.author?.avatar, c.author?.name)}${paras(c.author?.bio).map((p) => `<p>${esc(p)}</p>`).join('')}`
  } else {
    const section = (h, t) => (t ? `<h2>${esc(h)}</h2>${paras(t).map((p) => `<p>${esc(p)}</p>`).join('')}` : '')
    content = [
      section('事例の概要', c.summary),
      `<h2>お客様情報</h2><ul><li>企業名: ${esc(c.company)}</li>${c.industry ? `<li>業種: ${esc(c.industry)}</li>` : ''}${c.size ? `<li>従業員規模: ${esc(c.size)}</li>` : ''}</ul>`,
      `<h2>ご担当者</h2><p><strong>${esc(c.author.name)}</strong>${c.author.role ? `(${esc(c.author.role)})` : ''}</p>${avatarImg(c.author.avatar, c.author.name)}${paras(c.author.bio).map((p) => `<p>${esc(p)}</p>`).join('')}`,
      c.kpis.length ? `<h2>成果ハイライト</h2><ul>${c.kpis.map((k) => `<li><strong>${esc(k[0])}</strong> ${esc(k[1])}</li>`).join('')}</ul>` : '',
      '<h2>インタビュー</h2><p>【編集用】ここにインタビュー本文を、管理画面から追記してください。</p>',
    ].join('')
  }
  return {
    title: c.title, content, tags: [...c.purpose, ...c.product, ...c.feature],
    ...(c.image ? { featuredImage: c.image, featuredImageAltText: c.title } : {}),
  }
}

export function mount({ $, props, cases, syncHash, submit }) {
  const state = {
    sel: { purpose: new Set(), product: new Set(), feature: new Set() },
    q: '', page: 1, caseId: null, view: 'list', expanded: new Set(), accOpen: new Set(['purpose', 'product']), facetQ: { purpose: '', product: '', feature: '' },
  }
  const byId = new Map(cases.map((c) => [c.id, c]))
  const authorOf = (c) => c.author || AUTHORS[c.id]
  let viewing = null
  // 「いいね!👍」ボタン。CC標準のいいねとして数える。押した状態は、取得できなければ端末内にも保存する。
  const LIKE_KEY = 'usecase-gallery:likes'
  const readLikes = () => { try { return new Set(JSON.parse(localStorage.getItem(LIKE_KEY) || '[]')) } catch (e) { return new Set() } }
  const localLikes = readLikes()
  const saveLikes = () => { try { localStorage.setItem(LIKE_KEY, JSON.stringify([...localLikes])) } catch (e) { /* ignore */ } }
  const isLiked = (c) => c.likedByMe || localLikes.has(c.id)
  function likeBlock(c) {
    if (c.id === 'new') return ''
    const on = isLiked(c)
    return `<section class="uc-like"><p>この事例は参考になりましたか?</p><div class="uc-like-row"><button type="button" class="uc-likebtn" data-like aria-pressed="${on}">いいね!👍</button></div><small class="uc-like-count">${c.likes > 0 ? `${c.likes}人がいいねしています` : 'まだいいねはありません'}</small><small class="uc-like-err" role="alert" hidden></small></section>`
  }
  async function toggleLike(c) {
    if (!c || c.likeBusy) return
    const was = isLiked(c)
    const rerender = () => { const el = $('.uc .uc-like'); if (el) el.outerHTML = likeBlock(c) }
    const fail = (msg) => { rerender(); const e = $('.uc .uc-like-err'); if (e) { e.textContent = msg; e.hidden = false } }
    // 先に画面へ反映する(失敗したら戻す)
    c.likeBusy = true
    c.likes = Math.max(0, (c.likes || 0) + (was ? -1 : 1))
    c.likedByMe = !was
    was ? localLikes.delete(c.id) : localLikes.add(c.id)
    rerender()
    try {
      if (c.topicId && typeof web !== 'undefined') { // 実際の記事: CC標準のいいね(ログイン中のユーザー)
        const pid = Number(c.topicId)
        const art = web.Content.Article(Number.isFinite(pid) ? pid : c.topicId) // privateId は数値で渡す
        // 現在のユーザーの取得に失敗する環境があるため、ユーザーIDを明示して渡す
        const me = await withTimeout(web.Context.User(), 8000).catch(() => null)
        const uid = me && me.userId != null ? String(me.userId) : undefined
        await (was ? art.unlike(uid) : art.like(uid))
      }
      saveLikes()
    } catch (e) {
      console.error('usecase-gallery: like failed', e)
      c.likes = Math.max(0, (c.likes || 0) + (was ? 1 : -1)); c.likedByMe = was
      was ? localLikes.add(c.id) : localLikes.delete(c.id)
      fail('送信できませんでした。ログインしているか確認してください。' + (e?.message ? `(${String(e.message).slice(0, 160)})` : ''))
    } finally { c.likeBusy = false }
  }
  let detailMode = props.detail_mode || 'inline'
  let cfg = props // 最新のウィジェット設定
  let form = emptyForm()
  let step = 'purpose' // purpose | input | confirm | done | interview
  let result = null
  let submitError = ''

  /* ---------- URL <-> state ---------- */
  function readHash() {
    if (!syncHash) return
    const p = new URLSearchParams(location.hash.replace(/^#/, ''))
    AXES.forEach(({ key }) => { state.sel[key] = new Set((p.get(KEYS[key]) || '').split(',').filter(Boolean)) })
    state.q = p.get('q') || ''
    state.page = Number(p.get('pg')) || 1
    state.caseId = byId.has(p.get('case')) ? p.get('case') : null
    state.view = p.has('submit') ? 'submit' : state.caseId ? 'detail' : 'list'
  }
  function writeHash() {
    if (!syncHash) return
    const p = new URLSearchParams()
    if (state.view === 'submit') p.set('submit', '1')
    else {
      AXES.forEach(({ key }) => state.sel[key].size && p.set(KEYS[key], [...state.sel[key]].join(',')))
      if (state.q) p.set('q', state.q)
      if (state.page > 1) p.set('pg', state.page)
      if (state.caseId) p.set('case', state.caseId)
    }
    const next = p.toString()
    if (next !== location.hash.replace(/^#/, '')) location.hash = next
  }

  /* ---------- filtering ---------- */
  const matchQ = (c) => {
    if (!state.q) return true
    const hay = [c.title, c.summary, c.company, ...c.purpose, ...c.product, ...c.feature].join(' ').toLowerCase()
    return state.q.toLowerCase().split(/\s+/).every((w) => hay.includes(w))
  }
  // 軸内は OR、軸をまたぐと AND。skip を渡すとその軸の条件を無視(ファセット件数用)
  const matches = (c, skip) =>
    matchQ(c) && AXES.every(({ key }) => key === skip || !state.sel[key].size || c[key].some((v) => state.sel[key].has(v)))
  const filtered = () => cases.filter((c) => matches(c))

  /* ---------- list view ---------- */
  function facet(key) {
    const counts = new Map()
    // 目的カテゴリ・プロダクトは、決まった選択肢を、記事がなくても、いつも表示する(件数0は薄く表示)
    ;(AXES.find((a) => a.key === key).order || []).forEach((v) => counts.set(v, 0))
    cases.forEach((c) => c[key].forEach((v) => counts.set(v, 0)))
    cases.filter((c) => matches(c, key)).forEach((c) => c[key].forEach((v) => counts.set(v, counts.get(v) + 1)))
    return counts
  }
  const sortedValues = (counts, key) => {
    const order = AXES.find((a) => a.key === key).order
    return [...counts.keys()].sort((a, b) => (order ? order.indexOf(a) - order.indexOf(b) : counts.get(b) - counts.get(a) || a.localeCompare(b, 'ja')))
  }
  const AXIS_LABEL = { purpose: '目的カテゴリ', product: 'プロダクト', feature: '機能' }
  // 絞り込み条件(左): アコーディオン。セクション内に検索ボックス・チェックボックス・「表示する項目を増やす」
  function facetListHtml(key) {
    const counts = facet(key)
    const q = (state.facetQ[key] || '').trim().toLowerCase()
    let values = sortedValues(counts, key)
    if (q) values = values.filter((v) => v.toLowerCase().includes(q))
    const open = state.expanded.has(key)
    const shown = q || open ? values : values.filter((v, i) => i < COLLAPSED_COUNT || state.sel[key].has(v))
    const items = shown.map((v) => {
      const on = state.sel[key].has(v)
      return `<label class="uc-opt${counts.get(v) ? '' : ' zero'}${on ? ' on' : ''}"><input type="checkbox" data-axis="${key}" data-v="${esc(v)}"${on ? ' checked' : ''}><span>${esc(v)}</span><span class="n">${counts.get(v)}</span></label>`
    }).join('')
    const more = !q && values.length > COLLAPSED_COUNT ? `<button type="button" class="uc-showmore" data-more="${key}">${open ? '表示する項目を減らす ▲' : '表示する項目を増やす ▼'}</button>` : ''
    return `<div class="uc-checks">${items || '<p class="uc-nohit">該当する項目がありません</p>'}</div>${more}`
  }
  function accSection(key) {
    const open = state.accOpen.has(key)
    const n = state.sel[key].size
    return `<button type="button" class="uc-acc-h" data-acc="${key}" aria-expanded="${open}"><span>${AXIS_LABEL[key]}${n ? `<span class="n">(${n})</span>` : ''}</span></button>` +
      (open ? `<div class="uc-acc-b"><input type="search" data-facetq="${key}" placeholder="検索" value="${esc(state.facetQ[key])}" aria-label="${AXIS_LABEL[key]}を検索"><div data-list="${key}">${facetListHtml(key)}</div></div>` : '')
  }
  function renderFilters() {
    ;['purpose', 'product', 'feature'].forEach((key) => { $('.uc-f-' + key).innerHTML = accSection(key) })
  }
  function renderStatus(total) {
    const chips = []
    ;['purpose', 'product', 'feature'].forEach((key) => state.sel[key].forEach((v) => chips.push(`<button type="button" class="uc-chip" aria-pressed="true" data-axis="${key}" data-v="${esc(v)}">${esc(v)} ✕</button>`)))
    const any = chips.length || state.q
    $('.uc-status').innerHTML = `<span class="count"><b>${total}</b> 件の事例</span>` + chips.join('') + (any ? '<button type="button" class="uc-clear" data-clear>すべて解除</button>' : '')
  }
  // 任意の画像: c.image(URL)があればサムネイルに表示。なければブランドのグラデーション+成果の数値。読み込めない場合も後者に戻す。
  function thumb(c) {
    const k = c.kpis?.[0]
    const img = c.image ? `<img class="uc-thumb-img" src="${esc(c.image)}" alt="" loading="lazy" onerror="this.closest('.uc-thumb').classList.remove('img');this.remove()">` : ''
    // 画像URLがなくHTML添付がある場合は、スクリプト無効の縮小iframeでプレビューを出す
    const frame = !c.image && c.ai?.html ? `<iframe class="uc-thumb-frame" sandbox tabindex="-1" aria-hidden="true" title="" srcdoc="${esc(c.ai.html)}"></iframe>` : ''
    const label = c.ai ? [c.ai.kind, c.ai.tool].filter(Boolean).join(' / ') : c.product.join(' / ')
    // 画像があるカードは、画像だけを見せる(バッジ・数値は本文側に出す)
    if (c.image) return `<div class="uc-thumb img plain">${img}</div>`
    return `<div class="uc-thumb${frame ? ' frame' : ''}">${img}${frame}<span class="ring r1"></span><span class="ring r2"></span><div class="badges">${isNew(c) ? '<span class="uc-new">NEW</span>' : ''}${c.draft ? '<span class="uc-new">下書き</span>' : ''}<span class="prod">${esc(label)}</span></div>${k ? `<div class="uc-thumb-kpi kpi">${esc(k[0])}<small>${esc(k[1])}</small></div>` : ''}</div>`
  }
  // detail_mode: inline = ウィジェット内の詳細ビュー / article = 記事ページへ移動(記事ごとの閲覧数など標準の分析が使える)
  function cardHtml(c) {
    const tags = [...c.purpose.map((t) => `<span class="${tagCls(t)}">${esc(t)}</span>`), ...c.feature.slice(0, 2).map((t) => `<span class="uc-tag">${esc(t)}</span>`)].join('')
    const label = c.ai ? [c.ai.kind, c.ai.tool].filter(Boolean).join(' / ') : c.product.join(' / ')
    const k = c.kpis?.[0]
    const top = c.image ? `<div class="uc-top">${isNew(c) ? '<span class="uc-new">NEW</span>' : ''}${c.draft ? '<span class="uc-new">下書き</span>' : ''}${label ? `<span class="prod">${esc(label)}</span>` : ''}${k ? `<span class="uc-kpi-inline">${esc(k[0])} <small>${esc(k[1])}</small></span>` : ''}</div>` : ''
    const inner = `${thumb(c)}<div class="uc-body">${top}<div class="uc-tags">${tags}</div><h3>${esc(c.title)}</h3><p>${esc(c.summary)}</p><div class="uc-meta">${esc(c.company || c.author?.name || '')} ・ ${esc(c.date)}${c.likes > 0 ? ` ・ いいね ${c.likes}` : ''}</div></div>`
    return detailMode === 'article' && c.url
      ? `<a class="uc-card" href="${esc(c.url)}">${inner}</a>`
      : `<button type="button" class="uc-card" data-case="${esc(c.id)}">${inner}</button>`
  }
  function renderGrid() {
    const list = filtered()
    const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE))
    state.page = Math.min(state.page, pages)
    renderStatus(list.length)
    $('.uc-grid').innerHTML = list.length ? list.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE).map(cardHtml).join('') : `<div class="uc-empty" style="grid-column:1/-1">${cases.loadError ? `事例を取得できませんでした。(${esc(cases.loadError)})` : '条件に合う事例がありません。条件を減らしてみてください。'}</div>`
    $('.uc-pager').innerHTML = pages > 1
      ? `<button type="button" data-pg="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''} aria-label="前へ">‹</button>` +
        Array.from({ length: pages }, (_, i) => `<button type="button" data-pg="${i + 1}" ${i + 1 === state.page ? 'aria-current="page"' : ''}>${i + 1}</button>`).join('') +
        `<button type="button" data-pg="${state.page + 1}" ${state.page === pages ? 'disabled' : ''} aria-label="次へ">›</button>`
      : ''
  }

  /* ---------- detail view(確認画面と共用) ---------- */
  // AI活用の記事ページ: 概要 → 目的(+完成系イメージを見る) → プロンプト/SKILL(コピー・ダウンロード) → 課題 → 利用時のコツ
  function aiBlock(c) {
    const isSkill = c.ai.kind === 'Skill'
    const toc = []
    const sec = (label, inner) => { const id = 'uc-s' + (toc.length + 1); toc.push([id, label]); return `<h3 id="${id}">${esc(label)}</h3>${inner}` }
    const ps = (t) => paras(t).map((p) => `<p>${esc(p)}</p>`).join('')
    const html =
      sec('概要', ps(c.summary)) +
      (c.goal ? sec('目的', ps(c.goal)) : '') +
      (c.ai.html ? sec('完成系イメージ', '<p><button type="button" class="uc-btn uc-btn--primary" data-openhtml>完成系イメージを見る</button></p>') : '') +
      (c.ai.body ? sec(isSkill ? 'SKILL.md' : 'プロンプト', `<div class="uc-code"><div class="uc-code-bar"><span>${esc([c.ai.kind, c.ai.tool].filter(Boolean).join(' / '))}</span><div><button type="button" data-copy>コピー</button><button type="button" data-download>ダウンロード</button></div></div><pre>${esc(c.ai.body)}</pre></div>`)  : (c.ai.html ? sec(isSkill ? 'SKILL.md' : 'プロンプト', `<p class="uc-noprompt">${esc(NO_PROMPT)}</p>`) : '')) +
      (c.challenge ? sec('課題', ps(c.challenge)) : '') + (c.tips ? sec('利用時のコツ(Tips)', ps(c.tips)) : '')
    return { html, toc }
  }
  // 事例インタビュー記事のページ: 顧客プロフィール(写真・プロフィール) → Gainsightコメント → 目的・課題・取り組み・手順(本文の画像・動画つき)
  function interviewBlock(c) {
    const iv = c.interview
    const toc = []
    let html = ''
    // 新しい構成(ご担当者様の一言コメント / 担当CSMコメント): 記事の節を、記事の順番どおりに表示する
    if ((iv.blocks || []).some((b) => b.type === 'comment')) {
      iv.blocks.forEach((b) => {
        const id = 'uc-s' + (toc.length + 1)
        toc.push([id, b.title])
        if (b.type === 'comment') {
          html += `<section class="uc-iv-comment uc-iv-comment--${b.who}" id="${id}"><span class="uc-avatar uc-avatar--lg">${b.photo ? `<img src="${esc(b.photo)}" alt="" onerror="this.remove()">` : esc(initials(b.name || (b.who === 'csm' ? 'G' : '?')))}</span><div class="uc-bubble"><small>${esc(b.title)}</small>${b.name ? `<b class="uc-who">${esc(b.name)}${b.position ? `<span>${esc(b.position)}</span>` : ''}</b>` : ''}${paras(b.text).map((p) => `<p>${esc(p)}</p>`).join('')}</div></section>`
        } else html += `<section class="uc-rich"><h3 id="${id}">${esc(b.title)}</h3>${sanitizeHtml(b.html)}</section>`
      })
      return { html, toc }
    }
    const pr = iv.profile
    if (pr && (pr.name || pr.photo || pr.bio)) {
      html += `<section class="uc-iv-profile"><div class="uc-iv-photo">${pr.photo ? `<img src="${esc(pr.photo)}" alt="" onerror="this.remove()">` : `<span>${esc(initials(pr.name))}</span>`}</div>
        <div class="uc-iv-card"><h4>プロフィール</h4><b>${esc(pr.name)}</b><small>${esc([c.company, pr.role].filter(Boolean).join(' ／ '))}</small>${pr.bio ? `<p>${esc(pr.bio)}</p>` : ''}</div></section>`
    }
    if (iv.comment?.text) {
      html += `<section class="uc-iv-comment"><span class="uc-avatar">${iv.comment.avatar ? `<img src="${esc(iv.comment.avatar)}" alt="" onerror="this.remove()">` : 'G'}</span><div class="uc-bubble"><small>Gainsight コメント</small>${paras(iv.comment.text).map((p) => `<p>${esc(p)}</p>`).join('')}</div></section>`
    }
    ;(iv.sections || []).forEach((sec) => {
      const id = 'uc-s' + (toc.length + 1)
      toc.push([id, sec.title])
      html += `<section class="uc-rich"><h3 id="${id}">${esc(sec.title)}</h3>${sanitizeHtml(sec.html)}</section>`
    })
    return { html, toc }
  }
  function openHtml(html) {
    closeHtml()
    const m = document.createElement('div')
    m.className = 'uc-modal'
    m.innerHTML = '<div class="uc-modal-box" role="dialog" aria-modal="true" aria-label="完成系イメージ"><div class="uc-modal-bar"><b>完成系イメージ</b><button type="button" data-closemodal>閉じる ✕</button></div><iframe title="HTML preview" sandbox="allow-scripts"></iframe></div>'
    // allow-same-origin を付けない sandbox: 投稿HTMLのスクリプトは動くが、コミュニティのCookieやDOMには触れない
    m.querySelector('iframe').srcdoc = html
    $('.uc').append(m)
  }
  function closeHtml() { $('.uc .uc-modal')?.remove() }
  async function copyText(text, btn) {
    try { await navigator.clipboard.writeText(text) } catch (e) {
      const ta = document.createElement('textarea'); ta.value = text; $('.uc').append(ta); ta.select(); try { document.execCommand('copy') } catch (e2) { /* ignore */ } ta.remove()
    }
    const old = btn.textContent; btn.textContent = 'コピーしました'; setTimeout(() => { btn.textContent = old }, 1500)
  }
  function downloadText(c) {
    const blob = new Blob([c.ai.body], { type: 'text/plain;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = (c.title.replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 60) || 'prompt') + (c.ai.kind === 'Skill' ? '.md' : '.txt')
    $('.uc').append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  function detailHtml(c, { related = [], back = 'data-back', backLabel = '← 事例一覧へ戻る', banner = '' } = {}) {
    viewing = c
    const a = authorOf(c)
    const flow = ['データ連携', ...c.feature, '担当者へ通知']
    const ab = c.ai ? aiBlock(c) : c.interview ? interviewBlock(c) : null
    const toc = ab ? ab.toc : c.challenge ? [['uc-s1', '課題'], ['uc-s2', '構成と手順'], ['uc-s3', '成果']] : []
    return `
      <header class="uc-d-hero"><div class="uc-inner">
        <button type="button" class="uc-back" ${back}>${backLabel}</button>${banner}
        <div class="uc-tags">${[...c.purpose.map((t) => `<span class="${tagCls(t)}">${esc(t)}</span>`), ...c.product.map((t) => `<span class="uc-tag">${esc(t)}</span>`)].join('')}</div>
        <h2>${esc(c.title)}</h2>
        <div class="uc-d-meta">${esc([c.company, c.industry, c.size, c.date].filter(Boolean).join(' ・ '))}</div>
      </div></header>
      <div class="uc-inner">
        ${c.kpis?.length ? `<div class="uc-kpis">${c.kpis.map((k) => `<div class="uc-kpi"><b>${esc(k[0])}</b><span>${esc(k[1])}</span></div>`).join('')}</div>` : '<div style="height:40px"></div>'}
        <div class="uc-d-layout">
          <div class="uc-d-main">
            ${c.image && !c.interview ? `<figure class="uc-cover"><img src="${esc(c.image)}" alt="" onerror="this.closest('figure').remove()"></figure>` : ''}
            ${ab ? ab.html : ''}
            ${ab ? '' : c.challenge ? `<h3 id="uc-s1">課題</h3>${paras(c.challenge).map((p) => `<p>${esc(p)}</p>`).join('')}` : `${c.ai ? '' : (c.rawText ? paras(c.rawText).map((p) => `<p>${esc(p)}</p>`).join('') : `<p>${esc(c.summary)}</p>`)}${c.url ? `<p><a href="${esc(c.url)}">記事を開く</a></p>` : ''}`}
            ${ab ? '' : c.solution ? `<h3 id="uc-s2">構成と手順</h3>${paras(c.solution).map((p) => `<p>${esc(p)}</p>`).join('')}
              <figure class="uc-figure"><div class="uc-flow">${flow.map((f, i) => `${i ? '<i>→</i>' : ''}<div>${esc(f)}</div>`).join('')}</div><figcaption>図: 構成イメージ(自動生成のサンプル)。実際の記事では、スクリーンショットや構成図を本文幅いっぱいに表示します。</figcaption></figure>` : ''}
            ${ab ? '' : c.result ? `<h3 id="uc-s3">成果</h3>${paras(c.result).map((p) => `<p>${esc(p)}</p>`).join('')}` : ''}
            ${likeBlock(c)}
          </div>
          <aside class="uc-aside">
            ${a && !c.interview ? `<div class="uc-box uc-author"><h4>${c.ai ? '執筆者' : 'ご担当者'}</h4><div class="uc-author-head"><span class="uc-avatar">${a.avatar ? `<img src="${esc(a.avatar)}" alt="" onerror="this.remove()">` : esc(initials(a.name))}</span><div><b>${esc(a.name)}</b><small>${esc([c.company, a.role].filter(Boolean).join(' ／ '))}</small></div></div>${a.bio ? `<p>${esc(a.bio)}</p>` : ''}</div>` : ''}
            ${c.interview?.contact && (c.interview.contact.department || c.interview.contact.title || c.interview.contact.duty || ((c.interview.blocks || []).find((b) => b.type === 'comment' && b.who === 'customer') || {}).photo) ? `<div class="uc-box"><h4>ご担当者</h4>${(() => { const cm = (c.interview.blocks || []).find((b) => b.type === 'comment' && b.who === 'customer') || (c.interview.comment ? { photo: c.interview.comment.avatar, name: '' } : {}); return cm.photo || cm.name ? `<div class="uc-author-head"><span class="uc-avatar">${cm.photo ? `<img src="${esc(cm.photo)}" alt="" onerror="this.remove()">` : esc(initials(cm.name))}</span><div><b>${esc(cm.name || '')}</b>${cm.position ? `<small>${esc(cm.position)}</small>` : ''}</div></div>` : '' })()}<dl>${[['部署', c.interview.contact.department], ['役職', c.interview.contact.title], ['お役割', c.interview.contact.duty]].filter(([, v]) => v).map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl></div>` : ''}
            <div class="uc-box"><h4>この事例の情報</h4><dl><dt>企業</dt><dd>${esc(c.company || '-')}</dd><dt>プロダクト</dt><dd>${esc(c.product.join(' / '))}</dd><dt>使用機能</dt><dd>${esc(c.feature.join(' / '))}</dd><dt>業種</dt><dd>${esc(c.industry || '-')}</dd><dt>規模</dt><dd>${esc(c.size || '-')}</dd></dl></div>
            ${toc.length ? `<div class="uc-box"><h4>目次</h4><ul class="uc-toc">${toc.map(([id, l]) => `<li><a href="#${id}">${esc(l)}</a></li>`).join('')}</ul></div>` : ''}
          </aside>
        </div>
      </div>
      ${related.length ? `<section class="uc-related"><div class="uc-inner"><h3>関連する事例</h3><div class="uc-grid">${related.map(cardHtml).join('')}</div></div></section>` : ''}`
  }
  function renderDetail() {
    const c = byId.get(state.caseId)
    if (!c) return
    const related = cases
      .filter((o) => o.id !== c.id)
      .map((o) => ({ o, score: ['purpose', 'product', 'feature'].reduce((n, k) => n + o[k].filter((v) => c[k].includes(v)).length, 0) }))
      .filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map((x) => x.o)
    $('.uc-detail-view').innerHTML = detailHtml(c, { related })
  }

  /* ---------- submit view: テンプレートに入力 → 確認 → CC記事として登録 ---------- */
  function emptyForm() {
    return { title: '', summary: '', image: '', company: '', department: '', industry: '', size: '', authorName: '', authorRole: '', authorBio: '', authorAvatar: '',
      purpose: new Set(), product: new Set(), feature: '', kpis: [['', ''], ['', ''], ['', '']], aiKind: 'プロンプト', aiTool: 'Gainsight CS MCP', aiBody: '', aiGoal: '', aiChallenge: '', aiTips: '', aiHtml: '', aiHtmlName: '', consent: false }
  }
  const field = (id, label, input, { req = false, hint = '' } = {}) =>
    `<div class="uc-fld"><label for="${id}">${esc(label)}${req ? '<em>必須</em>' : '<span>任意</span>'}</label>${input}${hint ? `<small>${esc(hint)}</small>` : ''}</div>`
  const inp = (id, v, ph = '', type = 'text') => `<input id="${id}" data-f="${id}" type="${type}" value="${esc(v)}" placeholder="${esc(ph)}">`
  const area = (id, v, ph = '', rows = 4) => `<textarea id="${id}" data-f="${id}" rows="${rows}" placeholder="${esc(ph)}">${esc(v)}</textarea>`
  const sel = (id, v, opts) => `<select id="${id}" data-f="${id}"><option value="">選択してください</option>${opts.map((o) => `<option${o === v ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select>`
  const pick = (key) => AXES.find((a) => a.key === key).order.map((v) => `<button type="button" class="uc-chip" aria-pressed="${form[key].has(v)}" data-pick="${key}" data-v="${esc(v)}">${esc(v)}</button>`).join('')

  const steps = () => `<ol class="uc-steps">${[['purpose', '1 目的'], ['input', '2 入力'], ['confirm', '3 確認'], ['done', '4 完了']].map(([k, l]) => `<li${k === step ? ' aria-current="step"' : ''}>${l}</li>`).join('')}</ol>`
  const head = (t, d) => `<header class="uc-d-hero"><div class="uc-inner"><button type="button" class="uc-back" data-cancel>← 事例一覧へ戻る</button><p class="uc-eyebrow">Request a use case</p><h2>${esc(t)}</h2><div class="uc-d-meta">${esc(d)}</div></div></header>`

  function renderSubmit() {
    const view = $('.uc-submit-view')
    if (step === 'purpose') {
      // 目的カテゴリ(複数選択可)。AI活用を含む → 入力画面 / 含まない → 事例取材登録フォーム
      view.innerHTML = head('事例投稿リクエスト', 'まずは、事例にしたいユースケースの目的を選んでください。') + `
        <div class="uc-inner"><div class="uc-form">${steps()}
          <div class="uc-guide">
            <p class="uc-guide-lead">まずは事例となるユースケースの目的を選択してください</p>
            <ul>
              <li><b>「AI活用」が含まれている場合</b><span>プロンプト / Skill の入力画面に進みます。事例として登録してください。</span></li>
              <li><b>「AI活用」以外の場合</b><span>Gainsight からインタビュー形式で記事化します。インタビュー取材の登録フォームに進みます。フォームに登録後、Gainsight よりご連絡いたします。</span></li>
            </ul>
          </div>
          <section class="uc-fs"><h3>目的カテゴリ<span class="uc-req-note">(複数選択可)</span></h3>
            <div class="uc-chips">${pick('purpose')}</div>
          </section>
          <p class="uc-err" role="alert" hidden></p>
          <div class="uc-actions"><button type="button" class="uc-btn uc-btn--ghost-dark" data-cancel>キャンセル</button><button type="button" class="uc-btn uc-btn--primary" data-next>次へ</button></div>
        </div></div>`
      return
    }
    if (step === 'interview') {
      const url = esc(cfg.interview_form_url || DEFAULT_INTERVIEW_FORM_URL)
      view.innerHTML = head('事例取材のご登録', '選択した目的: ' + [...form.purpose].join(' / ')) + `
        <div class="uc-inner"><div class="uc-done"><span class="uc-check">✓</span><h3>事例の登録をありがとうございます！</h3>
          <p>AI活用以外のユースケースは、Gainsight によるインタビュー形式で記事にさせていただきたいです。こちらのフォームに登録のうえ、Gainsight からの連絡をお待ちください！</p>
          <div class="uc-actions"><a class="uc-btn uc-btn--primary" href="${url}" target="_blank" rel="noopener noreferrer">事例取材登録フォームを開く</a><button type="button" class="uc-btn uc-btn--ghost-dark" data-backpurpose>目的を選び直す</button><button type="button" class="uc-btn uc-btn--ghost-dark" data-cancel>事例一覧へ戻る</button></div></div></div>`
      return
    }
    if (step === 'confirm') {
      const c = formToCase(form)
      const banner = `<div class="uc-note">投稿内容の確認です。この内容がコミュニティの記事(下書き)として登録されます。${submit.mode === 'preview' ? '(プレビューモード: 実際の登録は行われません)' : ''}</div>`
      view.innerHTML = detailHtml(c, { back: 'data-edit', backLabel: '← 入力に戻って修正する', banner }) +
        `<div class="uc-inner"><div class="uc-actions uc-actions--end">${steps()}<button type="button" class="uc-btn uc-btn--ghost-dark" data-edit>修正する</button><button type="button" class="uc-btn uc-btn--primary" data-send ${submit.sending ? 'disabled' : ''}>${submit.sending ? '送信中…' : 'この内容で投稿する'}</button></div><p class="uc-err" role="alert" ${submitError ? '' : 'hidden'}>${esc(submitError)}</p></div>`
      return
    }
    if (step === 'done') {
      const a = result.article
      view.innerHTML = head('投稿ありがとうございました', '事例の記事を受け付けました。') +
        `<div class="uc-inner"><div class="uc-done"><span class="uc-check">✓</span><h3>${result.mode === 'preview' ? 'プレビューが完了しました' : '記事を下書きとして登録しました'}</h3>
        <p>${result.mode === 'preview' ? '現在はプレビューモードのため、コミュニティには登録されていません。下の内容が、記事として送信されます。一覧には仮に追加しています(再読み込みで消えます)。' : '運営が内容を確認したうえで公開します。公開されると、この一覧に表示されます。'}</p>
        <div class="uc-actions"><button type="button" class="uc-btn uc-btn--primary" data-cancel>事例一覧へ戻る</button><button type="button" class="uc-btn uc-btn--ghost-dark" data-again>続けて投稿する</button></div></div>
        <details class="uc-json"><summary>送信される記事データ(確認用)</summary><pre>${esc(JSON.stringify(a, null, 2))}</pre></details></div>`
      return
    }
    const ai = true // 投稿フォームはAI事例専用。インタビュー記事は運営が入力画面(Artifacts)から入稿する
    const sizeKb = Math.round(new Blob([form.aiHtml]).size / 1024)
    const basic = `<section class="uc-fs"><h3>基本情報</h3>
          ${field('title', 'タイトル', inp('title', form.title, ai ? '例: 更新前の利用状況サマリを作るプロンプト' : '例: Journey Orchestrator で導入90日の接点を標準化'), { req: true })}
          ${field('summary', ai ? '概要(カードに表示。100文字程度)' : '概要(カードに表示)', area('summary', form.summary, '例: 導入からの90日間に送るメールとCTAを、顧客セグメント別に自動化。', 2), { req: true })}
          ${field('image', 'サムネイル画像のURL', inp('image', form.image, 'https://...(png / jpg / gif)', 'url'), { hint: ai ? '公開済みの画像のURLを指定します。未指定でHTMLを添付した場合は、HTMLのプレビューを自動で表示します。' : '公開済みの画像のURLを指定します。画像のアップロードは、下書き登録後に管理画面のアイキャッチ画像で行えます。' })}
        </section>`
    const aiSection = `<section class="uc-fs"><h3>AI事例の内容</h3><div class="uc-row">
          ${field('aiKind', '種別', sel('aiKind', form.aiKind, AI_KINDS).replace('<option value="">選択してください</option>', ''), { req: true })}
          ${field('aiTool', '対象ツール', sel('aiTool', form.aiTool, AI_TOOLS).replace('<option value="">選択してください</option>', ''), { req: true })}</div>
          <div class="uc-fld"><label>プロダクト<span>任意</span></label><div class="uc-chips">${pick('product')}</div><small>選ぶと、一覧の「プロダクト」の絞り込みに表示されます。</small></div>
          ${field('feature', 'タグ(カンマ区切り・最大3つ)', inp('feature', form.feature, '例: アカウントヘルス, 更新'))}
          ${field('aiGoal', '目的(何のためのプロンプト / Skillか)', area('aiGoal', form.aiGoal, '例: 会議前に、担当アカウントの状況を1枚に整理する。', 3))}
          ${field('aiBody', '本文(プロンプト本文、または SKILL.md の全文)', area('aiBody', form.aiBody, '', 10), { hint: '空欄でも登録できます(HTMLを添付した場合)。空欄の場合、記事には「完成系イメージを見て、やりたいと思ったら「いいね！」を押してください!」という案内が表示されます。' })}
          ${field('aiChallenge', '課題(使う前に困っていたこと)', area('aiChallenge', form.aiChallenge, '例: 会議前に複数の画面を見て回る準備に時間がかかっていた。', 3))}
          ${field('aiTips', '利用時のコツ(Tips)', area('aiTips', form.aiTips, '例: 最初の確認を1回だけ行い、あとは止まらずに進めるよう指示します。', 4))}
          <div class="uc-fld"><label for="aiHtml">HTMLを添付<span>任意</span></label><input id="aiHtml" type="file" accept=".html,text/html" data-file>
            <small>.html、200KB以下。詳細ページの「完成系イメージを見る」で表示されます。ファイルは保存されず、本文に文字として保存されます。</small>
            ${form.aiHtml ? `<div class="uc-attached">添付済み: ${esc(form.aiHtmlName)}(${sizeKb}KB) <button type="button" class="uc-clear" data-rmhtml>削除</button></div>` : ''}</div>
          <div class="uc-warn">⚠ 顧客名・顧客データ・認証情報・社外秘情報は含めないでください。投稿は運営の確認後に公開されます。</div>
        </section>`
    // 企業・執筆者の情報。記事の本文(執筆者情報)に保存し、記事ページの右の「執筆者」欄に表示する
    const who = `<section class="uc-fs"><h3>企業・執筆者の情報</h3><div class="uc-row">
          ${field('company', '企業名', inp('company', form.company, '例: 株式会社サンプル'), { hint: '空欄の場合は「匿名希望」と表示します。' })}
          ${field('department', '部署名', inp('department', form.department, '例: カスタマーサクセス部'))}
          ${field('authorName', '執筆者名', inp('authorName', form.authorName, '例: 山田 花子'), { hint: '空欄の場合は「匿名希望」と表示します。' })}</div>
          ${field('authorBio', '執筆者プロフィール概要', area('authorBio', form.authorBio, '例: 2019年よりCSを担当。導入から更新までの標準化を推進しています。', 3), { hint: '記事ページの右側の「執筆者」欄に掲載されます。公開してよい内容のみ入力してください。' })}
        </section>`
    const cust = `<section class="uc-fs"><h3>お客様情報</h3><div class="uc-row">
          ${field('company', '企業名', inp('company', form.company, '例: 株式会社サンプル'), { req: true })}
          ${field('industry', '業種', sel('industry', form.industry, INDUSTRIES))}
          ${field('size', '従業員規模', sel('size', form.size, SIZES))}</div>
        </section>
        <section class="uc-fs"><h3>ご担当者のプロフィール</h3><div class="uc-row">
          ${field('authorName', '氏名', inp('authorName', form.authorName, '例: 山田 花子'), { req: true })}
          ${field('authorRole', '役職・部署', inp('authorRole', form.authorRole, '例: カスタマーサクセス部 マネージャー'))}
          ${field('authorAvatar', 'プロフィール画像のURL', inp('authorAvatar', form.authorAvatar, 'https://...', 'url'))}</div>
          ${field('authorBio', '自己紹介', area('authorBio', form.authorBio, '例: 2019年よりCSを担当。導入から更新までの標準化を推進しています。', 3), { hint: '記事に掲載されます。公開してよい内容のみ入力してください。' })}
        </section>
        <section class="uc-fs"><h3>タグ(絞り込みに使われます)</h3>
          <div class="uc-fld"><label>プロダクト<em>必須</em></label><div class="uc-chips">${pick('product')}</div></div>
          ${field('feature', '使用した機能', inp('feature', form.feature, '例: Rules Engine, Scorecards'), { hint: '複数ある場合は「,」で区切ります。' })}
        </section>
        <section class="uc-fs"><h3>成果ハイライト(最大3つ)</h3>
          ${form.kpis.map((k, i) => `<div class="uc-row uc-row--kpi"><div class="uc-fld"><label for="kpiv${i}">数値${i + 1}</label><input id="kpiv${i}" data-kpi="${i}" data-k="0" value="${esc(k[0])}" placeholder="例: -40%"></div><div class="uc-fld"><label for="kpil${i}">ラベル${i + 1}</label><input id="kpil${i}" data-kpi="${i}" data-k="1" value="${esc(k[1])}" placeholder="例: 立ち上げ工数"></div></div>`).join('')}
        </section>
        <div class="uc-note uc-note--light">インタビュー本文は、ここでは入力しません。下書きとして登録したあと、管理画面で記事に追記してください。</div>`
    const consent = ai ? '機密情報や顧客情報を含まない内容であることを確認しました。' : 'この事例の企業名・担当者名・プロフィールをコミュニティに掲載することについて、掲載先の承諾を得ています。'
    view.innerHTML = head('事例投稿リクエスト(AI活用)', '入力すると、コミュニティの記事(下書き)として登録されます。運営の確認後に公開されます。') + `
      <div class="uc-inner"><form class="uc-form" novalidate>${steps()}
        <div class="uc-note uc-note--light">目的カテゴリ: <b>${esc([...form.purpose].join(' / '))}</b> <button type="button" class="uc-clear" data-backpurpose>変更する</button></div>
        ${basic}${aiSection}${who}
        <section class="uc-fs"><label class="uc-consent"><input type="checkbox" data-consent ${form.consent ? 'checked' : ''}> ${consent}</label></section>
        <p class="uc-err" role="alert" hidden></p>
        <div class="uc-actions"><button type="button" class="uc-btn uc-btn--ghost-dark" data-cancel>キャンセル</button><button type="button" class="uc-btn uc-btn--primary" data-confirm>入力内容を確認する</button></div>
      </form></div>`
  }
  function collect() {
    const root = $('.uc-submit-view')
    root.querySelectorAll('[data-f]').forEach((el) => { form[el.dataset.f] = el.value })
    root.querySelectorAll('[data-kpi]').forEach((el) => { form.kpis[Number(el.dataset.kpi)][Number(el.dataset.k)] = el.value })
    const cons = root.querySelector('[data-consent]'); if (cons) form.consent = cons.checked
  }
  function validate() {
    const m = []
    if (!form.title.trim()) m.push('タイトル')
    if (!form.summary.trim()) m.push('概要')
    if (!form.purpose.size) m.push('目的カテゴリ')
    if (form.purpose.has('AI活用')) {
      if (!form.aiBody.trim() && !form.aiHtml) m.push('本文(プロンプト / SKILL)、またはHTMLの添付')
      if (form.feature.split(/[,、]/).map((x) => x.trim()).filter(Boolean).length > 3) m.push('タグは最大3つまで')
    } else {
      if (!form.company.trim()) m.push('企業名')
      if (!form.authorName.trim()) m.push('担当者の氏名')
      if (!form.product.size) m.push('プロダクト')
    }
    if (form.image.trim() && !/^https?:\/\/\S+\.(png|jpe?g|gif)(\?\S*)?$/i.test(form.image.trim()) && !form.image.startsWith('data:image/')) m.push('サムネイル画像のURL(png / jpg / gif)')
    return m
  }
  const showErr = (msg) => { const e = $('.uc-submit-view').querySelector('.uc-err'); if (e) { e.textContent = msg; e.hidden = !msg } }

  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('応答がありません(タイムアウト)')), ms))])
  async function send() {
    if (submit.sending) return
    submitError = ''
    submit.sending = true
    renderSubmit() // ボタンを「送信中…」にする
    try {
      const caseData = formToCase(form)
      let article = buildArticle(caseData)
      if (submit.mode === 'connector') {
        // ログイン必須。authorId はコネクタ側で cc_moderator_id に固定している(ブラウザからは指定できない)。
        // ログイン状態の確認は補助的なもの。確認自体が失敗しても(/users/me が 500 を返す場合など)コネクタ側の判定に任せて続行する。
        const me = await withTimeout(web.Context.User(), 8000).catch((e) => { console.warn('usecase-gallery: user lookup failed, continuing', e); return null })
        if (me && me.userId === null) throw new Error('投稿にはログインが必要です。ログインしてからもう一度お試しください。')
        // 記事の作成者(authorId)は管理者に固定されるため、実際の投稿者のプロフィール画像は記事本文の「執筆者情報」に埋め込む。
        // 氏名を空欄(匿名希望)にした場合は、匿名を守るため画像も入れない。フォームに画像URLが入力されていれば、それを優先する。
        const myAvatar = safeAvatar(me && me.avatar)
        if (myAvatar && !caseData.author.anonymous && !safeAvatar(caseData.author.avatar)) {
          caseData.author.avatar = myAvatar
          article = buildArticle(caseData)
        }
        const categoryId = Number(cfg.category_id)
        if (!categoryId) throw new Error('Category ID が未設定です(ウィジェットの設定で入力してください)')
        const res = await withTimeout(connectors.execute({ permalink: submit.permalink, method: 'POST', payload: { ...article, categoryId } }), 30000)
        // コネクタは失敗時に { ok:false, status, detail } を返す(detail は API が返した理由)。エラー扱いにして理由を画面に出す
        if (res && res.ok === false) { const err = new Error('HTTP ' + (res.status || '')); err.body = res.detail; throw err }
      } else {
        const c = { ...formToCase(form), id: 'draft-' + Date.now(), draft: true }
        cases.unshift(c); byId.set(c.id, c)
      }
      result = { mode: submit.mode, article }
      step = 'done'
    } catch (e) {
      console.error('usecase-gallery: submit failed', e)
      // エラーは状態に保持し、再描画しても消えないようにする(詳細はブラウザのコンソールにも出力)
      const detail = [e?.code, e?.status, e?.message].filter(Boolean).join(' / ')
      // API が返した理由(本文)も出す。形が分からないので、よくある場所を順に見る
      // コネクタ自体のエラー(テンプレートのレンダリング失敗・認証失敗など)は e.detail / e.params / e.reason / e.failureScope に入る
      const raw = e?.detail ?? e?.reason ?? e?.body ?? e?.data ?? e?.response?.data ?? e?.response?.body ?? e?.details ?? e?.errors
      const extra = [e?.params && JSON.stringify(e.params), e?.failureScope, e?.requestId].filter(Boolean).join(' / ')
      let why = ''
      try { why = raw == null ? '' : (typeof raw === 'string' ? raw : JSON.stringify(raw)) } catch (_) { /* ignore */ }
      if (extra) why = (why ? why + ' / ' : '') + extra
      if (why) console.warn('usecase-gallery: submit error body', why)
      submitError = '投稿に失敗しました。' + (detail ? `(${detail})` : '時間をおいて再度お試しください。') + (why ? ` 詳細: ${why.slice(0, 300)}` : '')
    } finally {
      submit.sending = false
    }
    renderSubmit()
  }

  /* ---------- view switching ---------- */
  function render(scroll) {
    $('.uc-list-view').hidden = state.view !== 'list'
    $('.uc-detail-view').hidden = state.view !== 'detail'
    $('.uc-submit-view').hidden = state.view !== 'submit'
    if (state.view === 'detail') renderDetail()
    else if (state.view === 'submit') renderSubmit()
    else { $('.uc-q').value = state.q; renderFilters(); renderGrid() }
    if (scroll) $('.uc').scrollIntoView?.({ block: 'start' })
  }
  function go(view, extra = {}) {
    Object.assign(state, { view }, extra)
    if (view === 'submit') { step = 'purpose' }
    writeHash(); render(true)
  }
  function applyProps(p) {
    cfg = p
    const prev = detailMode
    detailMode = p.detail_mode || 'inline'
    if (prev !== detailMode && state.view === 'list') renderGrid()
    $('.uc-title').innerHTML = titleHtml(p.title || 'Gainsight *ユースケース事例集*')
    $('.uc-desc').textContent = p.description || ''
    const post = $('.uc-post')
    post.textContent = p.post_label || '事例投稿リクエスト'
    post.setAttribute('href', submit.mode === 'link' ? p.post_url || '/' : '#uc-submit')
  }

  /* ---------- events ---------- */
  const root = $('.uc')
  root.addEventListener('click', (e) => {
    const t = e.target.closest('button, a')
    if (!t) return
    const d = t.dataset
    if (d.acc) { state.accOpen.has(d.acc) ? state.accOpen.delete(d.acc) : state.accOpen.add(d.acc); renderFilters() }
    else if (d.next !== undefined) {
      collect()
      if (!form.purpose.size) showErr('目的カテゴリを1つ以上選んでください。')
      else { step = form.purpose.has('AI活用') ? 'input' : 'interview'; renderSubmit(); $('.uc').scrollIntoView?.({ block: 'start' }) }
    }
    else if (d.backpurpose !== undefined) { collect(); step = 'purpose'; renderSubmit(); $('.uc').scrollIntoView?.({ block: 'start' }) }
    else if (d.axis) { const s = state.sel[d.axis]; s.has(d.v) ? s.delete(d.v) : s.add(d.v); state.page = 1; writeHash(); render() }
    else if (d.more) { state.expanded.has(d.more) ? state.expanded.delete(d.more) : state.expanded.add(d.more); renderFilters() }
    else if (d.clear !== undefined) { AXES.forEach(({ key }) => state.sel[key].clear()); state.q = ''; state.page = 1; writeHash(); render() }
    else if (d.pg) { state.page = Number(d.pg); writeHash(); render(true) }
    else if (d.case) go('detail', { caseId: d.case })
    else if (d.back !== undefined) go('list', { caseId: null })
    else if (d.cancel !== undefined) { form = emptyForm(); go('list', { caseId: null }) }
    else if (d.pick) { collect(); const s = form[d.pick]; s.has(d.v) ? s.delete(d.v) : s.add(d.v); if (d.pick === 'purpose' && d.v === 'AI活用') renderSubmit(); else t.setAttribute('aria-pressed', String(s.has(d.v))) }
    else if (d.like !== undefined) toggleLike(viewing)
    else if (d.copy !== undefined) copyText(viewing.ai.body, t)
    else if (d.download !== undefined) downloadText(viewing)
    else if (d.openhtml !== undefined) openHtml(viewing.ai.html)
    else if (d.closemodal !== undefined) closeHtml()
    else if (d.rmhtml !== undefined) { collect(); form.aiHtml = ''; form.aiHtmlName = ''; renderSubmit() }
    else if (d.confirm !== undefined) { collect(); const m = validate(); if (m.length) showErr('次の項目を確認してください: ' + m.join('、')); else if (!form.consent) showErr('掲載の承諾にチェックしてください。'); else { step = 'confirm'; renderSubmit(); $('.uc').scrollIntoView?.({ block: 'start' }) } }
    else if (d.edit !== undefined) { step = 'input'; renderSubmit(); $('.uc').scrollIntoView?.({ block: 'start' }) }
    else if (d.send !== undefined) send()
    else if (d.again !== undefined) { form = emptyForm(); step = 'purpose'; renderSubmit(); $('.uc').scrollIntoView?.({ block: 'start' }) }
    else if (t.classList.contains('uc-find')) { e.preventDefault(); $('#uc-main')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }) }
    else if (t.classList.contains('uc-post') && submit.mode !== 'link') { e.preventDefault(); go('submit') }
    else if (t.tagName === 'A' && t.getAttribute('href')?.startsWith('#uc-s')) { e.preventDefault(); $(t.getAttribute('href'))?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }) }
  })
  root.addEventListener('change', async (e) => {
    const t = e.target
    if (t.matches?.('input[data-axis]')) { const set = state.sel[t.dataset.axis]; t.checked ? set.add(t.dataset.v) : set.delete(t.dataset.v); state.page = 1; writeHash(); render(); return }
    if (!t.matches?.('[data-file]')) return
    const f = t.files?.[0]
    if (!f) return
    collect()
    if (!/\.html?$/i.test(f.name)) { showErr('HTMLファイル(.html)を選択してください。'); t.value = ''; return }
    if (f.size > 200 * 1024) { showErr('HTMLは200KB以下にしてください。'); t.value = ''; return }
    form.aiHtml = await f.text(); form.aiHtmlName = f.name
    renderSubmit()
  })
  root.addEventListener('input', (e) => {
    const t = e.target
    if (!t.matches?.('[data-facetq]')) return
    const key = t.dataset.facetq
    state.facetQ[key] = t.value
    const list = $(`[data-list="${key}"]`)
    if (list) list.innerHTML = facetListHtml(key)
  })
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeHtml() })
  root.addEventListener('mousedown', (e) => { if (e.target.classList?.contains('uc-modal')) closeHtml() })
  let timer
  $('.uc-q').addEventListener('input', (e) => {
    clearTimeout(timer)
    timer = setTimeout(() => { state.q = e.target.value.trim(); state.page = 1; writeHash(); renderFilters(); renderGrid() }, 200)
  })
  const onHash = () => { readHash(); if (state.view === 'submit') step = step === 'done' ? 'purpose' : step; render() }
  if (syncHash) window.addEventListener('hashchange', onHash)

  applyProps(props)
  readHash()
  render()

  return { setProps: applyProps, destroy() { clearTimeout(timer); if (syncHash) window.removeEventListener('hashchange', onHash) } }
}

export async function init(sdk) {
  await sdk.whenReady()
  const props = sdk.getProps()
  const cases = await loadCases(props)
  const submit = { mode: props.submit_mode || 'preview', permalink: props.submit_connector || 'usecase-submit-mmiyachi', sending: false }
  const view = mount({ $: (s) => sdk.$(s), props, cases, syncHash: true, submit })
  sdk.on('propsChanged', () => view.setProps(sdk.getProps()))
  sdk.on('destroy', () => view.destroy())
}
