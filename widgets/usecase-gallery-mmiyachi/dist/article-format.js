// 事例インタビュー記事の「入稿ルール」。入力画面(Artifacts)が本文を作り、ウィジェットが同じルールで読み取って表示する。
// 見出し(<h2>)の名前と順番が目印。表示順は記事の順番どおり。
//
//   <h2>事例の概要</h2><p>…</p>                                       … 一覧のカード用(ページ上部の情報)
//   <h2>お客様情報</h2><ul><li>企業名: …</li><li>業種: …</li><li>従業員規模: …</li></ul>
//   <h2>成果ハイライト</h2><ul><li><strong>-40%</strong> 立ち上げ工数</li>…</ul>
//   --- ここから本文(この順番で表示) ---
//   <h2>課題</h2><p>…</p>
//   <h2>成果</h2><p>…</p>
//   <h2>ご担当者様の一言コメント</h2>   … 丸い写真 + 吹き出し
//        <p>【ご担当者様の顔写真をここに貼り付けてください】</p>   ← 青文字の目印。管理画面で、写真に置き換える
//        <p><strong>氏名</strong>(役職)</p>                      ← 太字の氏名 + (役職)
//        <p>コメント…</p>
//   <h2>構成と設定手順</h2><p>…</p>
//   <h2>担当CSMコメント</h2>             … 丸い写真 + 吹き出し(ご担当者様と同じ決まり)
//
// 写真のルール(コメントの節の中で):
//   ・節の中の「最初の画像」が、丸い写真になる。
//   ・氏名と役職は、節の中の「最初の <strong>氏名</strong>(役職)」の段落。
//   ・それ以外の段落が、吹き出しのコメントになる。
//   ・「【…挿入…】」「【…貼り付け…】」の段落は、目印なので表示しない。
// 画像・動画は、記事を登録したあと、管理画面で目印の行に直接貼る(他の節も、同じ目印の行に貼る)。
// 古い構成(顧客プロフィール / Gainsightコメント / 目的 / 当時の課題 / 取り組み・工夫のポイント / 構成と手順 / 成果)の記事も、これまでどおり読み取れる。
//   タグ: 目的カテゴリ・プロダクト・機能 + 「事例インタビュー」(種別の目印)

/* ---- 機能タグ(固定リスト) ---- */
// プロダクトごとの機能タグ(固定)。記事に付ける機能タグは、ここにある名前だけ。入稿ツール・投稿フォーム・一覧の絞り込みが、同じ定義を使う。同じ名前(例: レポート)が複数のプロダクトにある場合、絞り込みでは最初の1つにまとめる。
export const FEATURE_GROUPS = [
  { product: 'カスタマーサクセス', features: ['JO', 'サーベイ', 'ルールエンジン', 'CTA', 'サクセスプラン', 'Cpilot', 'AI', 'レポート', 'ダッシュボード', '360', 'spaces'] },
  { product: 'Staircase AI', features: ['insight', 'Ask Staircase', 'Slack通知', 'イベント', 'レポート'] },
  { product: 'カスタマーコミュニティ', features: ['Widget', 'mail campaign', 'idea機能', 'group機能', 'event機能', '製品アップデート機能', 'コミュニティ機能', 'ナレッジベース機能'] },
  { product: 'Skilljar', features: ['Thema', 'コース', 'カタログ', '通知'] },
]
const dedupe = (a) => [...new Set(a)]
export const FEATURES = dedupe(FEATURE_GROUPS.flatMap((g) => g.features))
// 絞り込みの機能リストで、グループ見出しを出すための対応表(機能名 → プロダクト名)。重複した名前は最初のグループ。
export const FEATURE_GROUP_OF = Object.fromEntries(FEATURE_GROUPS.slice().reverse().flatMap((g) => g.features.map((f) => [f, g.product])))
// タグの表記ゆれ(大文字小文字・全角半角)を吸収して、正式な機能名に直す。該当しなければ ''。
const norm = (s) => String(s || '').normalize('NFKC').trim().toLowerCase()
const FEATURE_BY_NORM = new Map(FEATURES.map((f) => [norm(f), f]))
export const canonicalFeature = (name) => FEATURE_BY_NORM.get(norm(name)) || ''


export const INTERVIEW_TAG = '事例インタビュー'
export const CUSTOMER_COMMENT_TITLE = 'ご担当者様の一言コメント'
export const CSM_COMMENT_TITLE = '担当CSMコメント'
// 見出しは「<役割>からのコメント」(役割: 担当CSM / テクニカルCSM)。役割が「…CSM」でなければ「担当CSM」。旧形式の「担当CSMコメント」も読める
export const csmCommentTitle = (role) => `${/^.{0,30}CSM$/.test(String(role || '').trim()) ? String(role).trim() : '担当CSM'}からのコメント`
const CSM_TITLE_RE = /^.{0,30}CSMからのコメント$/
export const BODY_TITLES = ['課題', '成果', CUSTOMER_COMMENT_TITLE, '構成と設定手順', CSM_COMMENT_TITLE]
const COMMENT_ROLES = { [CUSTOMER_COMMENT_TITLE]: 'customer', [CSM_COMMENT_TITLE]: 'csm' }
const META_TITLES = new Set(['事例の概要', 'お客様情報', '成果ハイライト', '顧客プロフィール', 'Gainsightコメント'])
const PLACEHOLDER_RE = /^【[^】]*(挿入|貼り付け)[^】]*】$/
const PLACEHOLDER_P_RE = /<p[^>]*>(?:\s*<[^>]+>)*\s*【[^】]*(?:挿入|貼り付け)[^】]*】\s*(?:<\/[^>]+>\s*)*<\/p>/g

const fEsc = (s) => String(s ?? '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch])
const fUnesc = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
const fParas = (t) => String(t || '').split(/\n+/).map((x) => x.trim()).filter(Boolean)
const fP = (t) => fParas(t).map((p) => `<p>${fEsc(p)}</p>`).join('')
const fText = (html) => fUnesc(String(html || '').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|h\d|li|div)>/gi, '\n').replace(/<[^>]+>/g, '')).replace(/\n{3,}/g, '\n\n').trim()

/** 入力画面の値 → CC記事(title / content / tags)。表示順は BODY_TITLES の順番。
 *  貼り付け位置の目印は青文字の段落(記事を登録したあと、管理画面で写真に置き換える)。 */
export function buildInterviewArticle(d) {
  const ph = (t) => `<p><span style="color:#2468ED">${fEsc(t)}</span></p>`
  const sec = (title, text, media) => (text || media ? `<h2>${fEsc(title)}</h2>${fP(text)}${media ? ph('【ここに画像・動画を貼り付けてください】') : ''}` : '')
  const who = (p) => (p?.name ? `<p><strong>${fEsc(p.name)}</strong>${p.role ? `(${fEsc(p.role)})` : ''}</p>` : '')
  const kpis = (d.kpis || []).filter((k) => k[0] && k[1])
  const cu = d.customer || {}
  const csm = d.csm || {}
  // ご担当者のプロフィール(掲載の許可があった場合のみ。空欄は出さない)
  const contactLis = [['ご担当者の部署', cu.department], ['ご担当者の役職', cu.title], ['ご担当者のお役割', cu.duty]].filter(([, v]) => v).map(([k, v]) => `<li>${k}: ${fEsc(v)}</li>`).join('')
  const content = [
    d.summary ? `<h2>事例の概要</h2>${fP(d.summary)}` : '',
    `<h2>お客様情報</h2><ul><li>企業名: ${fEsc(d.company)}</li>${d.industry ? `<li>業種: ${fEsc(d.industry)}</li>` : ''}${d.size ? `<li>従業員規模: ${fEsc(d.size)}</li>` : ''}${contactLis}</ul>`,
    kpis.length ? `<h2>成果ハイライト</h2><ul>${kpis.map((k) => `<li><strong>${fEsc(k[0])}</strong> ${fEsc(k[1])}</li>`).join('')}</ul>` : '',
    sec('課題', d.challenge, d.challengeMedia),
    sec('成果', d.result, d.resultMedia),
    cu.name || cu.comment ? `<h2>${CUSTOMER_COMMENT_TITLE}</h2>${ph('【ご担当者様の顔写真をここに貼り付けてください(丸く表示されます)】')}${who(cu)}${fP(cu.comment)}` : '',
    sec('構成と設定手順', d.steps, d.stepsMedia),
    csm.name || csm.comment ? `<h2>${fEsc(csmCommentTitle(csm.role))}</h2>${csm.photo ? `<p><img src="${fEsc(csm.photo)}" alt="${fEsc(csm.name)}"></p>` : ph('【担当CSMの顔写真をここに貼り付けてください(丸く表示されます)】')}${who(csm)}${fP(csm.comment)}` : '',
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

/** コメントの節(丸い写真 + 吹き出し)を読み取る。最初の画像=写真、最初の <strong>氏名</strong>(役職) の段落=氏名と役職、残り=コメント。 */
function parseCommentSection(body) {
  const img = /<img[^>]*src="([^"]+)"/i.exec(body)
  let rest = String(body).replace(PLACEHOLDER_P_RE, '').replace(/<img[^>]*>/gi, '')
  let name = ''
  let position = ''
  rest = rest.replace(/<p[^>]*>\s*<strong>([^<]*)<\/strong>\s*(?:[(（]([^)）<]*)[)）])?\s*<\/p>/i, (m0, n, r) => { name = fUnesc(n).trim(); position = fUnesc(r || '').trim(); return '' })
  return { photo: img ? safeImg(fUnesc(img[1])) : '', name, position, text: fText(rest) }
}

/** CC記事の本文 → 表示用の構造。見つからない部分は空のまま。
 *  blocks: 本文の節を、記事の順番どおりに並べたもの([{type:'section', title, html} | {type:'comment', who:'customer'|'csm', title, photo, name, position, text}])。 */
export function parseInterviewArticle(html) {
  const out = { summary: '', company: '', industry: '', size: '', kpis: [], profile: null, contact: null, comment: null, sections: [], blocks: [] }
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
      out.contact = { department: li('ご担当者の部署'), title: li('ご担当者の役職'), duty: li('ご担当者のお役割') }
    } else if (title === '成果ハイライト') {
      out.kpis = [...body.matchAll(/<li[^>]*>\s*<strong>([^<]*)<\/strong>\s*([^<]*)<\/li>/g)].map((x) => [fUnesc(x[1]).trim(), fUnesc(x[2]).trim()])
    } else if (title === '顧客プロフィール') {
      const img = /<img[^>]*src="([^"]+)"/i.exec(body)
      const nm = /<strong>([^<]*)<\/strong>\s*(?:[(（]([^)）<]*)[)）])?/i.exec(body.replace(PLACEHOLDER_P_RE, ''))
      const bio = fText(body.replace(/<img[^>]*>/gi, '').replace(/<p[^>]*>\s*<strong>[\s\S]*?<\/p>/i, '').replace(PLACEHOLDER_P_RE, ''))
      out.profile = { photo: img ? safeImg(fUnesc(img[1])) : '', name: nm ? fUnesc(nm[1]).trim() : '', role: nm && nm[2] ? fUnesc(nm[2]).trim() : '', bio }
    } else if (title === 'Gainsightコメント') {
      const img = /<img[^>]*src="([^"]+)"/i.exec(body)
      out.comment = { avatar: img ? safeImg(fUnesc(img[1])) : '', text: fText(body.replace(/<img[^>]*>/gi, '').replace(PLACEHOLDER_P_RE, '')) }
    } else if (COMMENT_ROLES[title] || CSM_TITLE_RE.test(title)) {
      out.blocks.push({ type: 'comment', who: COMMENT_ROLES[title] || 'csm', title, ...parseCommentSection(body) })
    } else if (!META_TITLES.has(title)) {
      const sec = { title, html: sanitizeHtml(body) }
      out.sections.push(sec)
      out.blocks.push({ type: 'section', ...sec })
    }
  })
  return out
}
