// Contributor / Champion 紹介記事(カテゴリ479の公開記事)を読み取り、カードとプロフィールのHTMLを作る。
// 記事の形は、事例記事作成ツールの「Contributor / Champion 紹介記事」メニューと同じ(見出しの名前を目印に読む)。
//   先頭の画像 = 顔写真 / h2「プロフィール」(区分・会社・部署・役職・専門領域) / ひとこと / 経歴 / 代表的な成果 /
//   代表的な取り組み(h3 + 背景・取り組み・結果) / アウトプットの実績(Champion) / 活動のハイライト / 今挑戦していること / みなさんへ一言 / 相談できること

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const DOMAIN_KEYS = { 'CS Strategy & Leadership': 'strategy', 'RevOps & CS Ops': 'revops', 'RevOps & CS Ops & Admin': 'revops', 'Community & Education': 'community', AI: 'ai', 'CSM・AM・OE': 'am', 'Digital Touch': 'digital' }
// 専門領域は「A / B」のように複数書ける。絞り込み用のキーは空白区切りで全部持たせる
const domainKeys = (s) => String(s).split(/[\/／]/).map((x) => DOMAIN_KEYS[x.trim()]).filter(Boolean).join(' ') || 'other'
const PLACEHOLDER = /^【[^】]*(挿入|貼り付け)[^】]*】$/
const NOTE = /^※/

const safeImg = (u) => (/^https?:\/\//.test(u || '') ? u : '')
const textOf = (el) => (el.textContent || '').replace(/\s+/g, ' ').trim()
const kv = (s) => { const i = s.search(/[：:]/); return i < 0 ? [s.trim(), ''] : [s.slice(0, i).trim(), s.slice(i + 1).trim()] }

/** 記事(API の1件) → 人物データ。紹介記事でなければ null */
export function parseMember(item) {
  const html = item.content || item.firstPost?.content || ''
  // エディタで画像を入れると見出しの中に <br> が入ることがあるので、タグや空白を挟んでいても紹介記事とみなす
  if (!html || !/<h2[^>]*>(?:\s|&nbsp;|<[^>]+>)*プロフィール/.test(html)) return null
  const doc = new DOMParser().parseFromString(`<div id="r">${html}</div>`, 'text/html')
  const rootEl = doc.getElementById('r')
  const photo = safeImg(rootEl.querySelector('img')?.getAttribute('src'))
  const secs = {}
  let cur = null
  let curName = ''
  let sub = null
  for (const node of rootEl.children) {
    const tag = node.tagName
    if (tag === 'H2') { cur = { paras: [], items: [], groups: [] }; curName = textOf(node); secs[curName] = cur; sub = null; continue }
    if (!cur) continue
    if (tag === 'H3') { sub = { t: textOf(node), items: [] }; cur.groups.push(sub); continue }
    if (tag === 'UL' || tag === 'OL') {
      const lis = [...node.querySelectorAll('li')].map(textOf).filter(Boolean)
      if (sub) sub.items.push(...lis); else cur.items.push(...lis)
      continue
    }
    // プロフィールが <p> の中を <br> で区切った書き方でも読めるようにする(「会社：…」の行をリスト項目として扱う)
    if (tag === 'P' && (curName === 'プロフィール' || sub) && /<br\s*\/?>/i.test(node.innerHTML)) {
      const lines = node.innerHTML.split(/<br\s*\/?>/i).map((x) => { const d = document.createElement('div'); d.innerHTML = x; return textOf(d) }).filter(Boolean)
      const kvLines = lines.filter((l) => /^[^：:]{1,10}[：:]/.test(l))
      if (kvLines.length) { if (sub) sub.items.push(...kvLines); else cur.items.push(...kvLines); continue }
    }
    const t = textOf(node)
    if (t && !PLACEHOLDER.test(t) && !NOTE.test(t) && !node.querySelector('img')) cur.paras.push(t)
  }
  const prof = {}
  ;(secs['プロフィール']?.items || []).forEach((s) => { const [k, v] = kv(s); prof[k] = v })
  const levelRaw = prof['区分'] || ''
  const level = /champion/i.test(levelRaw) ? 'champion' : /contributor/i.test(levelRaw) ? 'contributor' : ''
  const name = String(item.title || '').split(/[｜|]/)[0].trim()
  if (!level || !name) return null
  const certified = (levelRaw.match(/[（(]([^）)]+)[）)]/) || [])[1] || ''
  const domain = prof['専門領域'] || ''
  const one = secs['ひとこと']?.paras || []
  const initiatives = (secs['代表的な取り組み']?.groups || []).map((g) => {
    const o = { t: g.t, bg: '', do: '', res: '' }
    g.items.forEach((s) => { const [k, v] = kv(s); if (k === '背景') o.bg = v; else if (k === '取り組み') o.do = v; else if (k === '結果') o.res = v })
    return o
  })
  const stats = (secs['アウトプットの実績']?.items || []).map((s) => {
    const [k, v] = kv(s)
    const m = v.match(/^([\d.,]+)\s*(.*)$/)
    return { k, v: m ? m[1] : v, u: m ? m[2] : '' }
  }).filter((s) => s.k && s.v)
  const highlights = (secs['活動のハイライト']?.items || []).map((s) => {
    const m = s.match(/^(\d{4})[\s\u3000]+(.*)$/)
    return m ? { y: m[1], t: m[2] } : { y: '', t: s }
  })
  const id = String(item.publicId || item.id || item.privateId || name).replace(/[^\w-]/g, '')
  return {
    slug: `${level}-m${id}`, level, name, company: prof['会社'] || '', dept: prof['部署'] || '', role: prof['役職'] || '',
    domain, domain_key: domainKeys(domain), certified, photo, products: prof['利用中のGainsight製品'] || '',
    headline: one[0] || '', motto: (one[1] || '').replace(/^[「『]|[」』]$/g, ''),
    story: secs['経歴']?.paras || [], signature: (secs['代表的な成果']?.paras || [])[0] || '',
    initiatives, stats, highlights,
    publishedAt: Date.parse(item.publishedAt || item.createdAt || '') || 0,
    now: (secs['今挑戦していること']?.paras || [])[0] || '', message: (secs['みなさんへ一言']?.paras || [])[0] || '',
    ask: secs['相談できること']?.items || [],
  }
}

const initials = (m) => (m.name || '?').split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase()
const photoHtml = (m) => `<div class="photo-ring"><div aria-hidden="true" class="photo">${m.photo ? `<img src="${esc(m.photo)}" alt="" loading="lazy">` : `<span class="photo-init">${esc(initials(m))}</span>`}</div></div>`
const statsHtml = (m) => `<div class="stats">${m.stats.map((s) => `<div class="stat"><p class="stat-v">${esc(s.v)}<small>${esc(s.u)}</small></p><p class="stat-k">${esc(s.k)}</p></div>`).join('')}</div>`
const key = (m) => m.slug

export function cardHtml(m) {
  const link = (cls) => `<a class="${cls}" data-profile-link="${key(m)}" data-profile-name="${esc(m.name)}" href="#" data-route="profile:${key(m)}">詳細プロフィールを見る</a>`
  const org = `<p class="org"><span class="org-company">${esc(m.company)}</span><span class="org-role">${esc(deptRole(m.dept, m.role))}</span></p>`
  const block = (t, inner) => (inner ? `<p class="block-t">${t}</p>${inner}` : '')
  const common = `${block('代表的な成果', `<p class="headline">${esc(m.signature)}</p>${m.motto ? `<p class="motto">「${esc(m.motto)}」</p>` : ''}`)}`
  if (m.level === 'champion') {
    return `<article class="champion" data-domain="${m.domain_key}">
<div class="champion-top">${photoHtml(m)}<div class="champion-id">
<div class="champion-meta"><span class="badge badge-champion"><span class="badge-dot"></span>Champion</span><span class="domain">${esc(m.domain)}</span></div>
<h3 class="name">${esc(m.name)}</h3>${org}</div></div>
${common}${m.stats.length ? statsHtml(m) : ''}${block('今挑戦していること', `<p class="bio">${esc(m.now)}</p>`)}
<div class="champion-foot">${link('pill profile-btn')}</div></article>`
  }
  return `<article class="contributor" data-domain="${m.domain_key}">
<div class="contributor-top">${photoHtml(m)}<div class="contributor-id"><h3 class="name">${esc(m.name)}</h3>${org}</div></div>
<div class="contributor-meta"><span class="badge badge-contributor"><span class="badge-dot"></span>Contributor</span><span class="domain">${esc(m.domain)}</span></div>
${common}${block('今挑戦していること', `<p class="contrib-foot" style="border:0;padding:0;margin:0 0 8px">${esc(m.now)}</p>`)}
${link('pill profile-btn contrib-link')}</article>`
}

// 役職が部署名で始まるとき(例: 「導入支援責任者」)は、部署を重ねて出さない
const deptRole = (d, r) => (r && d && r.startsWith(d) ? r : [d, r].filter(Boolean).join(' '))

/** プロフィール(履歴書風の2列)。ダイアログと個別ページで共通 */
export function profileHtml(m) {
  const ch = m.level === 'champion'
  const rs = (t, inner) => (inner ? `<section class="rs"><h2>${esc(t)}</h2>${inner}</section>\n` : '')
  const ls = (t, inner) => (inner ? `<section class="ls"><h3>${esc(t)}</h3>${inner}</section>\n` : '')
  const lvl = ch ? 'Champion' : 'Contributor'
  const side = `<aside class="rside"><div class="rphoto">${photoHtml(m)}</div>
<h2 class="rname">${esc(m.name)}</h2><p class="rrole">${esc(m.company)}</p>
<p class="rlevel"><span class="badge badge-${lvl.toLowerCase()}"><span class="badge-dot"></span>${lvl}</span>${ch && m.certified ? ` <span class="rcert">${esc(m.certified)}</span>` : ''}</p>
${ls('プロフィール', m.company || m.dept || m.role ? `<dl>${m.company ? `<dt>企業名</dt><dd>${esc(m.company)}</dd>` : ''}${m.dept || m.role ? `<dt>部署・役職</dt><dd>${esc(deptRole(m.dept, m.role))}</dd>` : ''}</dl>` : '')}${ls('専門領域', m.domain ? `<p>${esc(m.domain)}</p>` : '')}
${ls('利用中のGainsight製品', m.products ? `<p>${esc(m.products)}</p>` : '')}
${ls('相談できること', m.ask.length ? `<ul class="plain">${m.ask.map((a) => `<li>${esc(a)}</li>`).join('')}</ul>` : '')}
${ls('活動のハイライト', m.highlights.length ? `<ul class="plain">${m.highlights.map((h) => `<li>${h.y ? `<b>${esc(h.y)}</b><br>` : ''}${esc(h.t)}</li>`).join('')}</ul>` : '')}</aside>`
  const inits = m.initiatives.map((i) => `<div class="init"><h3>${esc(i.t)}</h3><dl>${i.bg ? `<div><dt>背景</dt><dd>${esc(i.bg)}</dd></div>` : ''}${i.do ? `<div><dt>取り組み</dt><dd>${esc(i.do)}</dd></div>` : ''}${i.res ? `<div><dt>結果</dt><dd>${esc(i.res)}</dd></div>` : ''}</dl></div>`).join('')
  const main = rs('ひとこと', `${m.headline ? `<p class="profile-intro">${esc(m.headline)}</p>` : ''}${m.motto ? `<p class="motto">「${esc(m.motto)}」</p>` : ''}`)
    + rs('経歴', m.story.map((s) => `<p>${esc(s)}</p>`).join(''))
    + rs('代表的な成果', m.signature ? `<p>${esc(m.signature)}</p>` : '')
    + rs('代表的な取り組み', inits)
    + (ch ? rs('アウトプットの実績', m.stats.length ? statsHtml(m) : '') : '')
    + rs('今挑戦していること', m.now ? `<p>${esc(m.now)}</p>` : '')
    + rs('みなさんへ一言', m.message ? `<p>${esc(m.message)}</p>` : '')
  return `<div class="resume-wrap"><div class="resume">${side}<div class="rmain">${main}</div></div></div>`
}

export function profilePageHtml(m) {
  const lvl = m.level === 'champion' ? 'Champion' : 'Contributor'
  const back = `<a class="link" href="#" data-route="champions"${m.level === 'champion' ? '' : ' data-anchor="contributors"'}>${lvl}一覧に戻る</a>`
  return `<section class="subhero"><div class="wrap"><p class="eyebrow">Gainsight Japan ${lvl}</p><h1>${esc(m.name)}</h1>${back}</div></section>
<section class="block"><div class="wrap readable profile-content" data-profile-content="">${profileHtml(m)}</div></section>`
}

/** API の記事一覧 → 人物の一覧(掲載日の古い順。Champion と Contributor は表示するときに分ける) */
export function membersFromItems(items) {
  const list = []
  for (const it of items || []) { try { const m = parseMember(it); if (m) list.push(m) } catch (e) { /* 読めない記事は飛ばす */ } }
  return list.sort((a, b) => a.publishedAt - b.publishedAt)
}
