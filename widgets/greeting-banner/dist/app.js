// Message pools, one per time-of-day bucket (each picked from exclusively,
// not merged with the others).
const MORNING_MESSAGES = [
  'おはようございます。今日もひとつ、新しい視点を持ち帰りませんか？',
  '今日の仕事を変えるヒント、ここでひとつ見つけていきませんか？',
  'おはようございます。昨日まで知らなかったことに、出会いにいきましょう。',
  '今日の「なるほど！」をひとつ探してみませんか？',
  'まずは5分。最新のCS・AIトレンドを覗いてみませんか？',
  '今日のあなたに、新しい選択肢をひとつ。',
  '誰かの実践が、今日のあなたのヒントになるかもしれません。',
  'おはようございます。AIの進化、今日もキャッチアップしていきましょう。',
  'いつものやり方に、ひとつ新しい視点を加えてみませんか？',
  '今日の仕事がちょっと楽しみになるヒント、探してみましょう。',
  'いい一日は、いい発見から。今日は何を見つけますか？',
  '「他社ではどうしてる？」その答え、コミュニティにあるかもしれません。',
  '朝のインプットに、仲間たちのリアルな知見をどうぞ。',
  '変化の速い時代だからこそ、みんなの知恵を味方に。',
  '今日ひとつ学んだことが、半年後の大きな差になるかもしれません。',
  '新しいアイデアは、新しい人との出会いから。分科会を覗いてみませんか？',
  '今日はどんな発見が待っているでしょう。さあ、コミュニティを探索してみましょう。',
]

const DAYTIME_MESSAGES = [
  'ちょっとひと休み。みんなの最新Tipsを覗いていきませんか？',
  '「これ、みんなどうしてる？」と思ったら、気軽に聞いてみましょう。',
  'あなたの悩み、実は同じことで悩んでいる仲間がいるかもしれません。',
  'ランチのお供に、気になる分科会をひとつ覗いてみませんか？',
  '困ったときこそコミュニティ。ひとりで考えず、みんなに聞いてみましょう。',
  'あなたの「ちょっと聞きたい」が、誰かの「それ知りたかった！」になるかも。',
  '仕事の合間に、他社のリアルな取り組みを覗いてみませんか？',
  '同じテーマに挑戦している仲間、探してみませんか？',
  'AI、デジタルタッチ、Ops、コミュニティ。あなたのテーマはどれですか？',
  '答えを探すだけじゃなく、一緒に考える仲間を見つけませんか？',
  'そのモヤモヤ、コミュニティに投げてみると何かが動くかもしれません。',
  'あなたの経験も、誰かにとっては貴重なベストプラクティスです。',
  '「うちではこうしてます！」その一言、ぜひ聞かせてください。',
  '見るだけでもOK。でも今日はひとつ、リアクションしてみませんか？',
  '気になる投稿を見つけたら、コメントから会話を始めてみましょう。',
  '会社を越えると、今まで見えなかった答えが見えてくるかもしれません。',
  '同じミッションを持つ仲間と話すと、仕事はもっと面白くなる。',
]

const NIGHT_MESSAGES = [
  '今日もお疲れさまでした。最後にひとつ、新しい刺激を持ち帰りませんか？',
  '今日の悩みは、今日のうちにコミュニティへ。誰かがヒントをくれるかも。',
  '今日得た気づき、コミュニティで誰かにシェアしてみませんか？',
  '一日の終わりに、明日試したくなるアイデアをひとつ。',
  '明日の仕事をちょっと楽しみにするヒント、探していきませんか？',
  '今日とは違う視点で、明日の仕事を始めてみませんか？',
  'あなたが今日経験したことは、誰かが明日知りたいことかもしれません。',
  '「もっとこうしたい」が生まれたら、仲間と話してみましょう。',
  '一人では思いつかなかったアイデアに、ここなら出会えるかもしれません。',
  'AIの進化は待ってくれません。今日のアップデートを覗いてみましょう。',
  '今日もひとつ、知らなかった世界を覗いてから帰りませんか？',
  '明日の自分に、新しいアイデアをひとつプレゼント。',
  '仕事の景色を変えるのは、誰かの何気ない一言かもしれません。',
  '今日の「困った」を、明日の「できた」に。みんなの知恵を借りてみましょう。',
  '次に挑戦したいこと、一緒に取り組む仲間を探してみませんか？',
]

function getTimeBucket(date) {
  const hour = date.getHours()
  if (hour >= 5 && hour < 11) return 'morning'
  if (hour >= 11 && hour < 18) return 'daytime'
  return 'night'
}

function pickMessage() {
  const pools = { morning: MORNING_MESSAGES, daytime: DAYTIME_MESSAGES, night: NIGHT_MESSAGES }
  const pool = pools[getTimeBucket(new Date())]
  return pool[Math.floor(Math.random() * pool.length)]
}

// Facial expressions swapped into the mascot's <g class="mascot-face-parts">.
// Picked independently of the message so the mascot isn't always smiling.
// Intentionally no angry/frowning face.
const FACES = [
  // smile (closed happy eyes)
  '<path class="mascot-eye" d="M39 52 q4 -7 8 0" /><path class="mascot-eye" d="M53 52 q4 -7 8 0" />',
  // neutral (flat gaze, flat mouth)
  '<circle class="mascot-eye-dot" cx="43" cy="52" r="2.4" /><circle class="mascot-eye-dot" cx="57" cy="52" r="2.4" /><line class="mascot-mouth" x1="43" y1="63" x2="57" y2="63" />',
  // surprised (wide open eyes, small "o" mouth)
  '<circle class="mascot-eye-ring" cx="43" cy="51" r="4" /><circle class="mascot-pupil" cx="43" cy="51" r="1.6" /><circle class="mascot-eye-ring" cx="57" cy="51" r="4" /><circle class="mascot-pupil" cx="57" cy="51" r="1.6" /><circle class="mascot-mouth-o" cx="50" cy="64" r="3" />',
  // wink (one closed eye, one open, gentle smile)
  '<path class="mascot-eye" d="M39 52 q4 -7 8 0" /><circle class="mascot-eye-ring" cx="57" cy="51" r="4" /><circle class="mascot-pupil" cx="57" cy="51" r="1.6" /><path class="mascot-mouth" d="M44 61 q6 5 12 0" />',
]

function pickFace() {
  return FACES[Math.floor(Math.random() * FACES.length)]
}

const MAX_TITLE_CHARS = 40

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)]
}

// Only allow http(s), site-relative and anchor links; javascript: etc. are dropped.
function safeHref(raw) {
  const url = String(raw || '').trim()
  if (!url) return ''
  if (/^(https?:|\/|#)/i.test(url)) return url
  return /^[a-z][a-z0-9+.-]*:/i.test(url) ? '' : url
}

function extractTopics(data) {
  if (Array.isArray(data)) return data
  if (data && Array.isArray(data.result)) return data.result
  return []
}

// The topics API doesn't return a URL, so build one from the public id; the
// community redirects topic/show?tid&fid to the post's canonical address.
function topicUrl(topic, baseUrl, fallbackCategoryId) {
  const given = topic.seoCommunityUrl || topic.url || topic.permalink
  if (given) return safeHref(given)
  if (!topic.publicId) return ''
  const base = String(baseUrl || 'https://communities.gainsight.com').replace(/\/+$/, '')
  const fid = encodeURIComponent(topic.categoryId || fallbackCategoryId || '')
  return `${base}/topic/show?tid=${encodeURIComponent(topic.publicId)}&fid=${fid}`
}

function shortenTitle(title) {
  const chars = Array.from(String(title).trim())
  return chars.length > MAX_TITLE_CHARS ? `${chars.slice(0, MAX_TITLE_CHARS).join('')}…` : chars.join('')
}

const newsSettingsKey = (props) =>
  JSON.stringify([props.news_category_id, props.news_tag, props.news_days, props.news_recent_percent, props.community_base_url])

// The API exposes no per-category language, so "Japanese categories" is a
// snapshot (2026-10-20) of each Japanese top-level section followed by all of
// its descendants: community 416/419/424/432/470, knowledge base 247/380/383-387.
// Categories created later are still caught by the Japanese-name check in
// isJapaneseTopic; update this list if one has an English name.
const JAPANESE_SECTIONS = [
  ['416', '417', '418'],
  ['419', '420', '421', '422', '423'],
  ['424', '425', '427', '428', '429', '430', '457'],
  ['432', '433', '434'],
  ['470', '471'],
  ['247', '269', '271', '270', '272', '273', '274', '301', '303', '306', '335', '275', '355', '356', '357', '307', '314', '319', '315', '318', '316', '317', '308', '329', '330', '340', '341'],
  ['380', '382'],
  ['383', '388', '395', '408', '396', '409', '410', '411', '412', '413', '414', '415', '397'],
  ['384', '399', '400', '401', '402', '403', '404', '405', '406', '389'],
  ['385', '390'],
  ['386', '391'],
  ['387', '393', '394'],
]
const JAPANESE_CATEGORY_IDS = new Set(JAPANESE_SECTIONS.flat())
const JAPANESE_CHARS = /[぀-ヿ㐀-鿿]/

function splitList(raw) {
  return String(raw || '').split(/[,、，\s]+/).map((v) => v.trim()).filter(Boolean)
}

// Optional exclusion from settings: a section id stands for the whole section.
function excludedCategoryIds(raw) {
  const ids = splitList(raw)
  if (!ids.length) return null
  const out = new Set()
  for (const id of ids) {
    const section = JAPANESE_SECTIONS.find((s) => s[0] === id)
    ;(section || [id]).forEach((x) => out.add(x))
  }
  return out
}

function isJapaneseTopic(topic, excluded) {
  const id = String(topic.categoryId ?? '')
  if (!id) return false
  if (excluded && excluded.has(id)) return false
  return JAPANESE_CATEGORY_IDS.has(id) || JAPANESE_CHARS.test(topic.categoryName || '')
}

// Resolves to a snapshot of the viewer, or null when the SDK is missing, the
// lookup fails or times out (then neither a login prompt nor personalisation
// is shown). Guests come back as { guest: true }. Only public profile fields
// are kept, and nothing here is sent anywhere — it only shapes the greeting.
function getViewer(timeoutMs = 1500) {
  const web = window.ChWebSdk
  if (!web?.Context?.User || typeof web.onReady !== 'function') return Promise.resolve(null)

  const lookup = new Promise((resolve) => {
    web.onReady(async () => {
      try {
        const me = await web.Context.User()
        if (!me) return resolve(null)
        // Same test the original name lookup used: only an explicit null id (or
        // the "guest" projection) is a guest; a missing id field is not.
        if (me.userId === null || me.username === 'guest' || me.mainRole === 'roles.guest') return resolve({ guest: true })
        if (!me.username) return resolve(null)
        resolve({
          guest: false,
          name: me.username || null,
          rank: me.rank?.name || '',
          badges: (Array.isArray(me.badges) ? me.badges : []).map((b) => b && b.title).filter(Boolean),
          topics: Number(me.topics) || 0,
          replies: Number(me.replies) || 0,
          points: Number(me.points) || 0,
          joinDate: me.joinDate || '',
          fields: (Array.isArray(me.profileFields) ? me.profileFields : [])
            .filter((f) => f && f.visibility === 1 && typeof f.value === 'string' && f.value.trim())
            .map((f) => ({ title: String(f.title || ''), value: f.value.trim() })),
        })
      } catch {
        resolve(null)
      }
    })
  })
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
  return Promise.race([lookup, timeout])
}

// Short lines for visitors who are not signed in (a recommended post follows).
const GUEST_LEADS = [
  'ログインすると、あなたに合わせたメッセージをお届けできるよ！ぜひログインしてね。',
  'ログインして、コミュニティの仲間とつながろう！',
  'ログインすると、投稿やコメントもできて、もっと楽しくなるよ！',
  'まだログインしていないみたい。ログインして、あなたにぴったりの情報を見つけよう！',
  'ログインすると、バッジやランクも集められるよ。ぜひログインしてね！',
]

// Conversational lines quoting a post; "{title}" becomes a link.
const RECENT_TEMPLATES = [
  '最近「{title}」の投稿があったの見た！？チェックしてね！',
  '最近は「{title}」を要チェックだよ！もう見た？',
  '「{title}」、もうチェックした？最近のおすすめだよ！',
  'ねえねえ、「{title}」の投稿が出てるよ！見にいこう！',
  '最近の注目は「{title}」！ちょっとのぞいてみない？',
]

const OLDER_TEMPLATES = [
  '「{title}」、もう読んだ？今でも役に立つおすすめ記事だよ！',
  'こんな記事もあるよ！「{title}」、のぞいてみない？',
  '見逃していない？「{title}」はおすすめの一本だよ！',
  '「{title}」、知ってる？コミュニティの人気どころだよ！',
  'ちょっと前の記事だけど「{title}」もおすすめ！チェックしてね！',
]

const ORG_FIELD = /会社|企業|組織|所属|company|organi[sz]ation/i
const ROLE_FIELD = /役職|職種|役割|担当|role|job|title/i

// Growth stages of the robot, unlocked by the viewer's points.
const STAGE_NAMES = ['たまご', 'ひよっこ', 'ジュニア', 'エキスパート', 'マスター']
const DEFAULT_THRESHOLDS = [30, 100, 300, 1000]

function parseThresholds(raw) {
  const nums = splitList(raw).map(Number)
  const ok = nums.length === 4 && nums.every((n, i) => Number.isFinite(n) && n > 0 && (i === 0 || n > nums[i - 1]))
  return ok ? nums : DEFAULT_THRESHOLDS
}

// { stage: 0..4, name, toNext } — toNext is null at the top stage.
function growthInfo(points, raw) {
  const t = parseThresholds(raw)
  const p = Math.max(Number(points) || 0, 0)
  let stage = 0
  while (stage < t.length && p >= t[stage]) stage++
  return { stage, name: STAGE_NAMES[stage], toNext: stage < t.length ? t[stage] - p : null }
}

// Builds a personalised opening line from the viewer's rank, badges, activity,
// tenure and public profile fields; null when nothing usable is known.
function personalLead(v, growth) {
  const c = []
  c.push(
    growth.toNext === null
      ? `ロボもついに最終進化「${growth.name}」！あなたのおかげだよ！`
      : `あなたのポイントでロボが成長中！いまLv.${growth.stage + 1}「${growth.name}」、次の進化まであと${growth.toNext}ポイント！`
  )
  const org = v.fields.find((f) => ORG_FIELD.test(f.title))
  const role = v.fields.find((f) => ROLE_FIELD.test(f.title) && !ORG_FIELD.test(f.title))
  if (org) c.push(`${org.value}での実践、きっとコミュニティの仲間の参考になるよ！`)
  if (role) c.push(`${role.value}のあなたに役立つ話題、探してみよう！`)
  if (v.rank) c.push(`ランク「${v.rank}」、さすがだね！`)
  if (v.badges.length) c.push(`バッジ「${pickRandom(v.badges)}」を持ってるあなたなら、きっと楽しめるよ！`)
  if (v.replies > 0) c.push(`これまで${v.replies}件の返信、ありがとう！`)
  if (v.topics > 0) c.push(`${v.topics}件の投稿、いつも助かってるよ！`)
  if (v.points > 0) c.push(`いま${v.points}ポイント！この調子でいこう！`)
  const joined = new Date(v.joinDate).getTime()
  if (Number.isFinite(joined)) {
    const days = Math.floor((Date.now() - joined) / 86400000)
    if (days < 30) c.push(`ようこそ！参加してまだ${Math.max(days, 0)}日、まずは気になる記事から見てみよう！`)
    else if (days >= 365) c.push(`参加して${Math.floor(days / 365)}年以上、いつもありがとう！`)
  }
  if (!v.topics && !v.replies) c.push('見るだけでも大歓迎！気になったらリアクションしてみてね。')
  return c.length ? pickRandom(c) : null
}

const FETCH_PAGES = 5 // 5 pages x 100 posts, newest first

// Resolves to a recommended post { title, href, recent } or null (no posts,
// connector error, or timeout). A random post is drawn from the posts of the
// last `news_days` days with probability `news_recent_percent`%, otherwise from
// all older posts; an empty pool falls back to the other one.
function fetchRecommendedPost(props, timeoutMs = 4500) {
  const days = Math.min(Math.max(parseInt(props.news_days, 10) || 30, 1), 365)
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000
  const rawPct = Number(props.news_recent_percent)
  const recentPct = Math.min(Math.max(Number.isFinite(rawPct) ? rawPct : 50, 0), 100)
  const excluded = excludedCategoryIds(props.news_category_id)
  const tags = splitList(props.news_tag).map((t) => t.toLowerCase())

  const lookup = (async () => {
    try {
      const wsdk = new window.WidgetServiceSDK()
      const pages = await Promise.all(
        Array.from({ length: FETCH_PAGES }, (_, i) =>
          wsdk.connectors
            .execute({ permalink: 'cc-recent-topics', method: 'GET', queryParams: { page: String(i + 1) } })
            .then(extractTopics)
            .catch(() => [])
        )
      )
      const seen = new Set()
      const eligible = pages.flat().filter((t) => {
        if (!t || !t.title || t.trashed) return false
        if (t.status && t.status !== 'published') return false
        if (t.id !== undefined) {
          if (seen.has(t.id)) return false
          seen.add(t.id)
        }
        if (!isJapaneseTopic(t, excluded)) return false
        if (!tags.length) return true
        const own = (Array.isArray(t.tags) ? t.tags : []).map((x) => String(x).toLowerCase())
        return tags.some((tag) => own.includes(tag))
      })
      const isRecent = (t) => new Date(t.createdAt || 0).getTime() >= cutoff
      const recent = eligible.filter(isRecent)
      const older = eligible.filter((t) => !isRecent(t))
      const wantRecent = Math.random() * 100 < recentPct
      let pool = wantRecent ? recent : older
      let fromRecent = wantRecent
      if (!pool.length) {
        pool = wantRecent ? older : recent
        fromRecent = !wantRecent
      }
      if (!pool.length) return null
      const topic = pickRandom(pool)
      return {
        title: shortenTitle(topic.title),
        href: topicUrl(topic, props.community_base_url, topic.categoryId),
        recent: fromRecent,
      }
    } catch (err) {
      console.error('[greeting-banner] recommended post lookup failed', err)
      return null
    }
  })()
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), timeoutMs))
  return Promise.race([lookup, timeout])
}

// Always tries to recommend a post. Guests get a login prompt first; members
// sometimes get a personalised opening line. Without a post it falls back to
// that opening line (or a time-of-day message).
async function chooseContent(props, viewer) {
  const post = await fetchRecommendedPost(props)
  const lead = viewer?.guest ? pickRandom(GUEST_LEADS) : viewer ? (Math.random() < 0.6 ? personalLead(viewer, growthInfo(viewer.points, props.growth_points)) : null) : null
  if (post) {
    const [before, after] = pickRandom(post.recent ? RECENT_TEMPLATES : OLDER_TEMPLATES).split('{title}')
    return { before: (lead ? `${lead} ` : '') + before, after, post }
  }
  return { before: lead || pickMessage(), after: '', post: null }
}

export async function init(sdk) {
  await sdk.whenReady()

  const banner = sdk.$('.greeting-banner')
  const bubbleText = sdk.$('.bubble-text')
  const faceParts = sdk.$('.mascot-face-parts')

  const mascot = sdk.$('.mascot')

  faceParts.innerHTML = pickFace()

  // Unset (widgets saved before this option existed) counts as on.
  const wantsName = (props) => props.show_user_name !== false

  let content = null
  let viewer = null

  function renderText(props) {
    const nodes = []
    const name = viewer && !viewer.guest ? viewer.name : null
    const prefix = wantsName(props) && name ? `${name}さん、` : ''
    nodes.push(document.createTextNode(prefix + content.before))
    if (content.post) {
      const link = document.createElement('a')
      link.className = 'post-link'
      link.textContent = content.post.title
      const href = safeHref(content.post.href)
      if (href) link.setAttribute('href', href)
      nodes.push(link, document.createTextNode(content.after))
    }
    bubbleText.replaceChildren(...nodes)
  }

  function applyProps(props) {
    const accent = props.accent_color || '#7B3BC4'
    banner.style.setProperty('--accent-a', accent)
    banner.style.setProperty(
      '--accent-b',
      `color-mix(in srgb, ${accent} 70%, #4F8EF7)`
    )
  }

  function applyGrowth(props) {
    const pts = viewer && !viewer.guest ? viewer.points : 0
    const g = growthInfo(pts, props.growth_points)
    mascot.className = `mascot stage-${g.stage}`
    mascot.setAttribute('title', `Lv.${g.stage + 1}「${g.name}」${viewer && !viewer.guest ? `(${pts}pt)` : ''}`)
  }

  const props = sdk.getProps()
  applyProps(props)

  viewer = await getViewer()
  applyGrowth(props)
  content = await chooseContent(props, viewer)
  renderText(props)
  banner.classList.add('is-ready')

  let lastNewsKey = newsSettingsKey(props)

  sdk.on('propsChanged', async (newProps) => {
    applyProps(newProps)
    applyGrowth(newProps)
    const key = newsSettingsKey(newProps)
    if (key !== lastNewsKey) {
      lastNewsKey = key
      content = await chooseContent(newProps, viewer)
    }
    renderText(newProps)
  })
}
