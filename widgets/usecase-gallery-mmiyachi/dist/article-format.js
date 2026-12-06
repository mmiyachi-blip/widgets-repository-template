// 事例インタビュー記事の「入稿ルール」。入力画面(Artifacts)が本文を作り、ウィジェットが同じルールで読み取って表示する。
// 見出し(<h2>)の名前が目印。画像・動画は、記事を登録したあとに管理画面で直接貼る(貼る位置に「【…をここに挿入】」の行を入れておく)。
//
//   <h2>事例の概要</h2><p>…</p>
//   <h2>お客様情報</h2><ul><li>企業名: …</li><li>業種: …</li><li>従業員規模: …</li></ul>
//   <h2>成果ハイライト</h2><ul><li><strong>-40%</strong> 立ち上げ工数</li>…</ul>
//   <h2>顧客プロフィール</h2><p>【担当者の写真をここに挿入】</p><p><strong>氏名</strong>(役職)</p><p>プロフィール</p>
//   <h2>Gainsightコメント</h2><p>【顔写真をここに挿入(任意)】</p><p>コメント</p>
//   <h2>目的</h2> / <h2>当時の課題</h2> / <h2>取り組み・工夫のポイント</h2> / <h2>構成と手順</h2> / <h2>成果</h2>
//   タグ: 目的カテゴリ・プロダクト・機能 + 「事例インタビュー」(種別の目印)

export const INTERVIEW_TAG = '事例インタビュー'
export const SECTION_TITLES = ['目的', '当時の課題', '取り組み・工夫のポイント', '構成と手順', '成果']
const PLACEHOLDER_RE = /^【[^】]*挿入[^】]*】$/

const fEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
const fUnesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
const fParas = (t) => String(t || '').split(/\n+/).map((x) => x.trim()).filter(Boolean)
const fP = (t) => fParas(t).map((p) => `<p>${fEsc(p)}</p>`).join('')
const fText = (html) => fUnesc(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h\d|li|div)>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/\n{3,}/g, '\n\n').trim()

/** 入力画面の値 → CC記事(title / content / tags)。 */
export function buildInterviewArticle(d) {
  const ph = (t) => `<p>${fEsc(t)}</p>`
  const sec = (title, text, media) => (text || media ? `<h2>${fEsc(title)}</h2>${fP(text)}${media ? ph('【画像・動画をここに挿入】') : ''}` : '')
  const kpis = (d.kpis || []).filter((k) => k[0] && k[1])
  const s = d.sections || {}
  const content = [
    d.summary ? `<h2>事例の概要</h2>${fP(d.summary)}` : '',
    `<h2>お客様情報</h2><ul><li>企業名: ${fEsc(d.company)}</li>${d.industry ? `<li>業種: ${fEsc(d.industry)}</li>` : ''}${d.size ? `<li>従業員規模: ${fEsc(d.size)}</li>` : ''}</ul>`,
    kpis.length ? `<h2>成果ハイライト</h2><ul>${kpis.map((k) => `<li><strong>${fEsc(k[0])}</strong> ${fEsc(k[1])}</li>`).join('')}</ul>` : '',
    `<h2>顧客プロフィール</h2>${ph('【担当者の写真をここに挿入】')}<p><strong>${fEsc(d.profile?.name)}</strong>${d.profile?.role ? `(${fEsc(d.profile.role)})` : ''}</p>${fP(d.profile?.bio)}`,
    d.comment ? `<h2>Gainsightコメント</h2>${ph('【コメントする方の顔写真をここに挿入(任意)】')}${fP(d.comment)}` : '',
    sec('目的', s.goal, s.goalMedia),
    sec('当時の課題', s.challenge, s.challengeMedia),
    sec('取り組み・工夫のポイント', s.approach, s.approachMedia),
    sec('構成と手順', s.steps, s.stepsMedia),
    sec('成果', s.result, s.resultMedia),
  ].join('')
  const t = d.tags || {}
  return { title: d.title, content, tags: [...(t.purpose || []), ...(t.product || []), ...(t.feature || []), INTERVIEW_TAG] }
}

/** 管理画面で貼られた画像・動画を含む本文を、安全な要素だけに絞る(スクリプト・イベント属性・不明な要素は除去)。 */
const ALLOWED = new Set(['P', 'BR', 'H3', 'H4', 'UL', 'OL', 'LI', 'STRONG', 'B', 'EM', 'I', 'U', 'A', 'IMG', 'FIGURE', 'FIGCAPTION', 'BLOCKQUOTE', 'PRE', 'CODE', 'VIDEO', 'SOURCE', 'IFRAME', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD', 'HR'])
const EMBED_HOSTS = /^https:\/\/(www\.youtube\.com\/embed\/|www\.youtube-nocookie\.com\/embed\/|player\.vimeo\.com\/video\/|fast\.wistia\.net\/embed\/|www\.loom\.com\/embed\/)/
const safeUrl = (u) => /^https?:\/\//i.test(String(u || '').trim())
const safeImg = (u) => (safeUrl(u) || /^data:image\/(png|jpe?g|gif|webp);base64,/i.test(String(u || '').trim()) ? String(u).trim() : '')
export function sanitizeHtml(html) {
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html')
  const out = document.createElement('div')
  const walk = (src, dst) => {
    src.childNodes.forEach((n) => {
      if (n.nodeType === 3) { dst.append(document.createTextNode(n.textContent)); return }
      if (n.nodeType !== 1) return
      const tag = n.tagName
      if (!ALLOWED.has(tag)) { if (!['SCRIPT', 'STYLE', 'OBJECT', 'EMBED', 'FORM'].includes(tag)) walk(n, dst); return } // 不明な要素は中身だけ残す
      if (tag === 'P' && PLACEHOLDER_RE.test(n.textContent.trim())) return // 挿入位置の目印は表示しない
      if (tag === 'IMG') { const iu = safeImg(n.getAttribute('src')); if (!iu) return; const im = document.createElement('img'); im.src = iu; im.alt = n.getAttribute('alt') || ''; im.loading = 'lazy'; dst.append(im); return }
      if (tag === 'IFRAME') { const u = n.getAttribute('src') || ''; if (!EMBED_HOSTS.test(u)) return; const f = document.createElement('iframe'); f.src = u; f.setAttribute('allowfullscreen', ''); f.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-presentation'); f.setAttribute('title', n.getAttribute('title') || 'video'); dst.append(f); return }
      if (tag === 'SOURCE') { if (!safeUrl(n.getAttribute('src'))) return; const so = document.createElement('source'); so.src = n.getAttribute('src'); const ty = n.getAttribute('type'); if (ty) so.type = ty; dst.append(so); return }
      const el = document.createElement(tag.toLowerCase())
      if (tag === 'A') { const h = n.getAttribute('href'); if (safeUrl(h)) { el.href = h; el.target = '_blank'; el.rel = 'noopener noreferrer' } }
      if (tag === 'VIDEO') { if (safeUrl(n.getAttribute('src'))) el.src = n.getAttribute('src'); el.controls = true; el.preload = 'metadata' }
      walk(n, el)
      if (tag === 'P' && !el.textContent.trim() && !el.querySelector('img,video,iframe')) return
      dst.append(el)
    })
  }
  walk(doc.body, out)
  return out.innerHTML
}

/** CC記事の本文 → 表示用の構造。見つからない部分は空のまま。 */
export function parseInterviewArticle(html) {
  const out = { summary: '', company: '', industry: '', size: '', kpis: [], profile: null, comment: null, sections: [] }
  const parts = String(html || '').split(/<h2[^>]*>/i).slice(1)
  parts.forEach((part) => {
    const m = /^([\s\S]*?)<\/h2>([\s\S]*)$/i.exec(part)
    if (!m) return
    const title = fText(m[1]).trim()
    const body = m[2]
    if (title === '事例の概要') out.summary = fText(body)
    else if (title === 'お客様情報') {
      const li = (label) => { const x = new RegExp(label + ':\\s*([^<\\n]*)').exec(fUnesc(body.replace(/<[^>]+>/g, '\n'))); return x ? x[1].trim() : '' }
      out.company = li('企業名'); out.industry = li('業種'); out.size = li('従業員規模')
    } else if (title === '成果ハイライト') {
      out.kpis = [...body.matchAll(/<li[^>]*>\s*<strong>([^<]*)<\/strong>\s*([^<]*)<\/li>/g)].map((x) => [fUnesc(x[1]).trim(), fUnesc(x[2]).trim()])
    } else if (title === '顧客プロフィール') {
      const img = /<img[^>]*src="([^"]+)"/i.exec(body)
      const nm = /<strong>([^<]*)<\/strong>\s*(?:[(（]([^)）<]*)[)）])?/i.exec(body)
      const bio = fText(body.replace(/<img[^>]*>/gi, '').replace(/<p[^>]*>\s*<strong>[\s\S]*?<\/p>/i, '').replace(/<p[^>]*>【[^】]*挿入[^】]*】<\/p>/g, ''))
      out.profile = { photo: img ? safeImg(fUnesc(img[1])) : '', name: nm ? fUnesc(nm[1]).trim() : '', role: nm && nm[2] ? fUnesc(nm[2]).trim() : '', bio }
    } else if (title === 'Gainsightコメント') {
      const img = /<img[^>]*src="([^"]+)"/i.exec(body)
      out.comment = { avatar: img ? safeImg(fUnesc(img[1])) : '', text: fText(body.replace(/<img[^>]*>/gi, '').replace(/<p[^>]*>【[^】]*挿入[^】]*】<\/p>/g, '')) }
    } else {
      out.sections.push({ title, html: sanitizeHtml(body) })
    }
  })
  return out
}
