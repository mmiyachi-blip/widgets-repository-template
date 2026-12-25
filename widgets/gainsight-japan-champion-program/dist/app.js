import { web, connectors } from '@gainsight-hub/sdk'
import { PAGES, PROFILE_PAGES, PROFILES } from './pages.js'
import { membersFromItems, cardHtml, profileHtml, profilePageHtml } from './members.js'

const FONT_URL = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&family=Noto+Sans+JP:wght@400;500;600;700&display=swap'
const VALID_PAGES = ['home', 'champions', 'activities', 'join']
const CONNECTOR = 'champion-apply'
const MEMBERS_CONNECTOR = 'champion-articles-list'
const MEMBERS_CATEGORY = 479
const AFTER_LOGIN_KEY = 'gjcp-after-login'
const DOMAINS = ['CS Strategy & Leadership', 'RevOps & CS Ops & Admin', 'Community & Education', 'AI', 'CSM・AM・OE', 'Digital Touch', 'その他']
const PRODUCTS = ['CS', 'Customer Communities', 'Skilljar', 'Staircase AI', 'その他']

export async function init(sdk) {
  await sdk.whenReady()

  const root = sdk.$('#gjcp-root')
  const host = root.getRootNode().host || root

  // Shadow DOM では @font-face が効かないため、ページ側にフォントを読み込む
  if (!document.querySelector('link[data-gjcp-font]')) {
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = FONT_URL
    link.setAttribute('data-gjcp-font', '')
    document.head.appendChild(link)
  }

  // content.html の <link rel="preload"> が公開時にホスティングURLへ書き換えられる
  const assetUrls = {}
  sdk.$$('link[data-asset]').forEach((l) => { assetUrls[l.getAttribute('data-asset')] = l.href })
  const resolveAssets = (html) => html.replace(/src="(assets\/[^"]+)"/g, (m, p) => `src="${assetUrls[p] || p}"`)

  let route = 'home'
  let cleanups = []
  let props = sdk.getProps() || {}
  // 公開済みの紹介記事(カテゴリ479)から作った人物。読めたら、サンプルの代わりに表示する
  let members = []
  let profiles = PROFILES
  let profilePages = PROFILE_PAGES

  // ---------- shell ----------
  const NAV_ITEMS = [
    { route: 'home', label: 'ホーム（概要）', short: 'ホーム', icon: '<path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.8V20h13V9.8"/><path d="M10 20v-5.5h4V20"/>' },
    { route: 'champions', label: 'Championの紹介', short: 'Champion', icon: '<path d="m12 3 2.2 2.1 3-.3.7 2.9 2.6 1.6-1.3 2.8 1.3 2.8-2.6 1.6-.7 2.9-3-.3L12 21l-2.2-2.1-3 .3-.7-2.9-2.6-1.6 1.3-2.8-1.3-2.8 2.6-1.6.7-2.9 3 .3L12 3Z"/><path d="m12 8 1.2 2.4 2.6.4-1.9 1.8.5 2.6L12 14l-2.4 1.2.5-2.6-1.9-1.8 2.6-.4L12 8Z"/>' },
    { route: 'activities', label: '活動内容', short: '活動', icon: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4m8-4v4"/><path d="m9 15 2 2 4-4"/>' },
    { route: 'join', label: '参加要項・申し込み', short: '申し込み', icon: '<path d="M6 3.5h9l3.5 3.5V20.5H6z"/><path d="M15 3.5V7h3.5M9 12h6M9 15.5h6"/>' },
  ]
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const safeUrl = (u) => (/^(https?:\/\/|\/)/.test(u) ? u : '/')

  function shellHtml() {
    const wordmarkWhite = assetUrls['assets/gainsight-wordmark-white.svg'] || 'assets/gainsight-wordmark-white.svg'
    const label = (props.breadcrumb_label || '').trim() || 'Gainsight JAPAN チャンピオンプログラム'
    const breadcrumb = props.show_breadcrumb === false ? '' : `
<nav class="gjcp-bc" aria-label="パンくずリスト"><ol class="wrap">
<li><a href="${esc(safeUrl((props.home_url || '').trim() || '/'))}">ホーム</a></li>
<li><a href="#" data-route="home" aria-current="page">${esc(label)}</a></li>
</ol></nav>`
    const side = props.show_side_menu === false ? '' : `
<div class="gjcp-menubar"><nav class="gjcp-menu" aria-label="プログラムメニュー"><ul>
${NAV_ITEMS.map((i) => `<li><a href="#" data-route="${i.route}" title="${i.label}"><svg class="gjcp-menu-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${i.icon}</svg><span class="gjcp-menu-label">${i.label}</span><span class="gjcp-menu-short">${i.short}</span></a></li>`).join('')}
</ul></nav></div>`
    const footer = props.show_footer === false ? '' : `
<footer><div class="wrap footer-inner">
<a class="brand" href="#" data-route="home" aria-label="Gainsight Japan Champion Program トップ"><img src="${wordmarkWhite}" alt="Gainsight"></a>
<small>Gainsight Japan Champion Program</small>
</div></footer>`
    return `${breadcrumb}${side}<main id="gjcp-main"></main>${footer}`
  }

  function navKey(r) {
    if (r.startsWith('profile:')) return 'champions'
    if (r === 'apply' || r === 'apply-done') return 'join'
    return r
  }

  function markNav() {
    root.querySelectorAll('.gjcp-menu a[data-route]').forEach((a) => {
      if (a.dataset.route === navKey(route)) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    })
  }

  function applyLinks() {
    const url = (props.activities_url || '').trim()
    if (/^https?:\/\//.test(url)) root.querySelectorAll('[data-activities-link]').forEach((a) => { a.href = url })
  }

  // ---------- page behaviours (ported from home.js / people.js) ----------
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')

  function setupFloatIn(main) {
    if (reduced.matches || !('IntersectionObserver' in window) || !('animate' in Element.prototype)) return
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.08) continue
        observer.unobserve(entry.target)
        const prominent = entry.target.dataset.floatIn === 'prominent'
        const delay = Number(entry.target.dataset.floatDelay ?? 0)
        entry.target.animate([
          { opacity: prominent ? 0.18 : 0.35, transform: prominent ? 'translateY(42px) scale(.975)' : 'translateY(18px)', filter: prominent ? 'blur(8px)' : 'blur(5px)' },
          { opacity: 1, transform: 'translateY(0) scale(1)', filter: 'blur(0)' },
        ], { delay, duration: prominent ? 1250 : 780, easing: 'cubic-bezier(.2,.7,.25,1)', fill: 'backwards' })
      }
    }, { rootMargin: `0px 0px -${Math.round(window.innerHeight * 0.24)}px 0px`, threshold: 0.08 })
    main.querySelectorAll('[data-float-in]').forEach((el) => observer.observe(el))
    cleanups.push(() => observer.disconnect())
  }

  function setupBenefits(main) {
    const rows = main.querySelectorAll('[data-benefit-row]')
    root.classList.remove('benefit-motion-ready')
    if (reduced.matches || !('IntersectionObserver' in window) || !rows.length) return
    root.classList.add('benefit-motion-ready')
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        observer.unobserve(entry.target)
      })
    }, { rootMargin: '0px 0px -14% 0px', threshold: 0.16 })
    rows.forEach((row) => observer.observe(row))
    cleanups.push(() => observer.disconnect())
  }

  function setupRoles(main) {
    const details = main.querySelectorAll('details.role-level')
    const bands = main.querySelectorAll('[data-role-target]')
    if (!details.length) return
    const canHover = window.matchMedia('(hover: hover) and (pointer: fine)')
    const setOpen = (name, open = true) => {
      details.forEach((r) => { r.open = open && r.dataset.role === name })
      bands.forEach((b) => b.classList.toggle('is-active', open && b.dataset.roleTarget === name))
    }
    bands.forEach((band) => {
      const name = band.dataset.roleTarget
      if (canHover.matches) {
        // 少し止まってから開く(通過しただけで切り替わってブレるのを防ぐ)
        let t = 0
        band.addEventListener('pointerenter', () => { clearTimeout(t); t = setTimeout(() => setOpen(name), 90) })
        band.addEventListener('pointerleave', () => clearTimeout(t))
      }
      band.addEventListener('click', () => {
        const d = main.querySelector(`details[data-role="${name}"]`)
        setOpen(name, canHover.matches || !d?.open)
      })
    })
    details.forEach((role) => {
      role.addEventListener('toggle', () => {
        const band = main.querySelector(`[data-role-target="${role.dataset.role}"]`)
        band?.setAttribute('aria-expanded', String(role.open))
        band?.classList.toggle('is-active', role.open)
      })
      role.addEventListener('focusin', () => setOpen(role.dataset.role))
      if (canHover.matches) {
        role.addEventListener('pointerenter', () => setOpen(role.dataset.role))
        role.addEventListener('pointerleave', () => { if (!role.matches(':focus-within')) role.open = false })
        role.addEventListener('focusout', (e) => { if (!role.contains(e.relatedTarget) && !role.matches(':hover')) role.open = false })
      }
    })
  }

  function setupPeople(main) {
    const chips = [...main.querySelectorAll('.chip[data-filter]')]
    const cards = [...main.querySelectorAll('[data-list] [data-domain]')]
    if (!chips.length) return
    const apply = (f) => {
      chips.forEach((c) => c.setAttribute('aria-pressed', c.dataset.filter === f ? 'true' : 'false'))
      cards.forEach((card) => card.classList.toggle('is-hidden', !(f === 'all' || card.dataset.domain.split(' ').includes(f))))
      ;['champions', 'contributors'].forEach((key) => {
        const list = main.querySelector(`[data-list="${key}"]`)
        const empty = main.querySelector(`[data-empty="${key}"]`)
        if (list && empty) empty.classList.toggle('is-shown', list.querySelectorAll('[data-domain]:not(.is-hidden)').length === 0)
      })
    }
    chips.forEach((c) => c.addEventListener('click', () => apply(c.dataset.filter)))
    apply('all') // 0件のときも、「選考中・募集中」の案内を出す

    const dialog = main.querySelector('.profile-dialog')
    if (!dialog) return
    const title = dialog.querySelector('#profile-dialog-title')
    const body = dialog.querySelector('[data-dialog-body]')
    const pageLink = dialog.querySelector('[data-profile-page]')
    let trigger
    dialog.querySelector('[data-dialog-close]')?.addEventListener('click', () => dialog.close())
    dialog.addEventListener('close', () => { trigger?.focus?.() })
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close() })
    // ダイアログ内「個別ページで見る」で遷移する際は先に閉じる
    pageLink?.addEventListener('click', () => dialog.close())

    main.querySelectorAll('[data-profile-link]').forEach((link) => {
      link.setAttribute('aria-haspopup', 'dialog')
      link.addEventListener('click', (event) => {
        if (typeof dialog.showModal !== 'function') return // 通常の遷移(個別ページ)にフォールバック
        const profile = profiles[link.dataset.profileLink]
        if (!profile) return
        event.preventDefault()
        event.stopPropagation()
        trigger = link
        title.textContent = link.dataset.profileName || profile.title || 'プロフィール'
        body.innerHTML = resolveAssets(profile.html)
        body.scrollTop = 0
        pageLink.dataset.route = `profile:${link.dataset.profileLink}`
        dialog.showModal()
      })
    })
  }

// ---------- apply flow ----------
  const HEAD = (title, lede) => `<section class="subhero join-hero"><div class="wrap"><p class="eyebrow">Gainsight Japan Champion Program</p><h1>${title}</h1>${lede ? `<p class="lede">${lede}</p>` : ''}</div></section>`

  async function getViewer() {
    try {
      const me = await web.Context.User()
      return me && me.userId !== null && me.userId !== undefined ? me : null
    } catch (e) {
      return null
    }
  }

  // コミュニティ標準のログイン/登録モーダルを開く（light DOMにリンクを作って押下する）
  function openCommunityModal(kind) {
    try { sessionStorage.setItem(AFTER_LOGIN_KEY, 'apply:' + Date.now()) } catch (e) { /* ignore */ }
    const a = document.createElement('a')
    a.className = 'loginmodal-link js-open-modal qa-register-have-account-link'
    a.setAttribute('data-modal', kind)
    a.setAttribute('data-mn', 'ItemView')
    a.setAttribute('data-mn-app', 'frontend')
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    setTimeout(() => a.remove(), 1500)
  }

  function loginHtml() {
    const loginUrl = esc(safeUrl((props.login_url || '').trim() || '/member/login'))
    return `${HEAD('お申し込み', 'お申し込みには、コミュニティへのログインが必要です。')}
<section class="block"><div class="wrap readable"><div class="apply-card">
<h2>ログインしてお申し込みへ進む</h2>
<p class="apply-lede">Gainsight Japan Champion Programへのお申し込みは、コミュニティにログインした状態で受け付けています。ログインすると、お申し込み画面が開きます。</p>
<div class="apply-actions"><button type="button" class="pill" data-open-login="login">ログインして申し込む</button><button type="button" class="pill" style="background:#fff;color:var(--blue);border-color:var(--blue)" data-open-login="register">新規登録はこちら</button></div>
<p class="apply-note">ログイン画面が開かない場合は、<a class="link" href="${loginUrl}" data-login-fallback>こちらのログインページ</a>からお進みください。</p>
</div></div></section>`
  }

  function formHtml() {
    const choice = (type, name, value, checked) => `<label class="apply-choice"><input type="${type}" name="${name}" value="${esc(value)}"${checked ? ' checked' : ''}><span>${esc(value)}</span></label>`
    return `${HEAD('お申し込み', 'Contributorへの応募・推薦フォームです。*のついた項目は必須です。')}
<section class="block"><div class="wrap readable"><form class="apply-card" novalidate>
<div class="apply-grid">
<div class="apply-field"><label for="gjcp-name">氏名<span class="req">必須</span></label><input id="gjcp-name" name="name" type="text" maxlength="60" required autocomplete="name"></div>
<div class="apply-field"><label for="gjcp-kana">氏名（カタカナ）<span class="req">必須</span></label><input id="gjcp-kana" name="name_kana" type="text" maxlength="60" required autocomplete="off"></div>
<div class="apply-field is-wide"><label for="gjcp-company">会社名<span class="req">必須</span></label><input id="gjcp-company" name="company" type="text" maxlength="100" required autocomplete="organization"></div>
<div class="apply-field"><label for="gjcp-dept">部署</label><input id="gjcp-dept" name="department" type="text" maxlength="100"></div>
<div class="apply-field"><label for="gjcp-role">役職</label><input id="gjcp-role" name="role" type="text" maxlength="100"></div>
<fieldset class="apply-field is-wide" data-domain-group><legend>専門領域（複数選択可）<span class="req">必須</span></legend><div class="apply-choices">${DOMAINS.map((d) => choice('checkbox', 'domain', d, false)).join('')}</div>
<div class="apply-field" data-other="domain" hidden><label for="gjcp-domain-other">専門領域（その他）の詳細<span class="req">必須</span></label><input id="gjcp-domain-other" name="domain_other" type="text" maxlength="100"></div></fieldset>
<fieldset class="apply-field"><legend>応募区分<span class="req">必須</span></legend><div class="apply-choices">${choice('radio', 'type', '自薦', true)}${choice('radio', 'type', '他薦', false)}</div></fieldset>
<div class="apply-field is-wide" data-recommender hidden><label for="gjcp-rec">推薦者のお名前・ご連絡先</label><p class="hint">他薦の場合は、推薦される方の情報を上の項目に入力し、推薦者様のお名前とご連絡先をご記入ください。</p><input id="gjcp-rec" name="recommender" type="text" maxlength="300"></div>
<fieldset class="apply-field is-wide"><legend>利用中のGainsight製品</legend><div class="apply-choices">${PRODUCTS.map((p) => choice('checkbox', 'products', p, false)).join('')}</div>
<div class="apply-field" data-other="products" hidden><label for="gjcp-products-other">利用中の製品（その他）の詳細<span class="req">必須</span></label><input id="gjcp-products-other" name="products_other" type="text" maxlength="100"></div></fieldset>
<div class="apply-field is-wide"><label for="gjcp-career">ご経歴<span class="req">必須</span></label><p class="hint">これまでのご経歴（所属・担当領域・経験年数など）をご記入ください（1500文字まで）。</p><textarea id="gjcp-career" name="career" maxlength="1500" required></textarea></div>
<div class="apply-field is-wide"><label for="gjcp-init">代表的な取り組み<span class="req">必須</span></label><p class="hint">今までご経歴の中で推進してきた施策や成果を、背景・取り組み・結果が分かる形でご記入ください。<br>その中の1つには、成果創出のためにGainsightをどのように活用しているか、その中でのあなたの役割や実績を記載してください（1500文字まで）。</p><textarea id="gjcp-init" name="initiatives" maxlength="1500" required></textarea></div>
<div class="apply-field is-wide"><label for="gjcp-mot">応募の背景<span class="req">必須</span></label><p class="hint">応募のきっかけや、Contributorとして取り組みたいことをご記入ください（1500文字まで）。</p><textarea id="gjcp-mot" name="motivation" maxlength="1500" required></textarea></div>
<div class="apply-field is-wide"><label for="gjcp-now">今興味があること・挑戦していること</label><p class="hint">現在の関心事や、取り組み中のテーマをご記入ください（1500文字まで）。</p><textarea id="gjcp-now" name="now" maxlength="1500"></textarea></div>
<div class="apply-field is-wide"><label for="gjcp-msg">Gainstarのみなさんへ一言</label><p class="hint">コミュニティのみなさんへのメッセージをご記入ください（500文字まで）。</p><textarea id="gjcp-msg" name="message" maxlength="500"></textarea></div>
<div class="apply-field is-wide"><label class="apply-consent"><input type="checkbox" name="consent" required><span>認定後、プロフィール（氏名・会社名・役職・活動実績）を外部向けに公開することに同意します。<span class="req">必須</span></span></label></div>
</div>
<p class="apply-error" role="alert" data-apply-error hidden></p>
<div class="apply-actions"><button type="submit" class="pill" data-apply-submit>申し込む</button><a class="link" href="#" data-route="join">参加要項に戻る</a></div>
<p class="apply-note">ご連絡先は、コミュニティにご登録のメールアドレスを使用します。</p>
</form></div></section>`
  }

  function doneHtml() {
    return `${HEAD('お申し込みありがとうございました', '')}
<section class="block"><div class="wrap readable"><div class="apply-card apply-done">
<div class="apply-mark"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></div>
<h2>お申し込みありがとうございました。</h2>
<p class="apply-lede">お申し込みを受け付けました。<br>後日、Gainsightメンバーより、Slackまたはメールにて選考結果をご連絡いたします。今しばらくお待ちください。</p>
<div class="apply-actions" style="justify-content:center"><a class="pill" href="#" data-route="home">ホームに戻る</a></div>
</div></div></section>`
  }

  async function renderApply(main) {
    main.innerHTML = `${HEAD('お申し込み', '')}<section class="block"><div class="wrap readable"><p>読み込み中です…</p></div></section>`
    const stamp = {}
    main.__stamp = stamp
    const viewer = await getViewer()
    if (main.__stamp !== stamp || route !== 'apply') return // 画面が切り替わった
    if (!viewer) {
      main.innerHTML = loginHtml()
      main.querySelectorAll('[data-open-login]').forEach((b) => b.addEventListener('click', () => openCommunityModal(b.dataset.openLogin)))
      main.querySelector('[data-login-fallback]')?.addEventListener('click', () => { try { sessionStorage.setItem(AFTER_LOGIN_KEY, 'apply:' + Date.now()) } catch (e) { /* ignore */ } })
      return
    }
    main.innerHTML = formHtml()
    const form = main.querySelector('form')
    const rec = main.querySelector('[data-recommender]')
    const errBox = main.querySelector('[data-apply-error]')
    const submit = main.querySelector('[data-apply-submit]')
    const syncOther = () => {
      rec.hidden = form.elements.type.value !== '他薦'
      ;['domain', 'products'].forEach((k) => {
        const box = form.querySelector(`[data-other="${k}"]`)
        const on = [...form.querySelectorAll(`input[name="${k}"]`)].some((i) => i.checked && i.value === 'その他')
        box.hidden = !on
        box.querySelector('input').required = on
      })
    }
    form.addEventListener('change', syncOther)
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      errBox.hidden = true
      const fd = new FormData(form)
      const domainBox = form.querySelector('[data-domain-group] input')
      domainBox.setCustomValidity(fd.getAll('domain').length ? '' : '専門領域を1つ以上選択してください')
      if (!form.reportValidity()) return
      const text = (k) => String(fd.get(k) || '').trim()
      const payload = {
        name: text('name'), name_kana: text('name_kana'), company: text('company'), department: text('department'), role: text('role'),
        domain: fd.getAll('domain').map(String), domain_other: fd.getAll('domain').includes('その他') ? text('domain_other') : '', type: text('type') === '他薦' ? '他薦' : '自薦',
        recommender: text('type') === '他薦' ? text('recommender') : '',
        products: fd.getAll('products').map(String), products_other: fd.getAll('products').includes('その他') ? text('products_other') : '',
        career: text('career'), initiatives: text('initiatives'), motivation: text('motivation'), now: text('now'), message: text('message'), consent: fd.get('consent') === 'on',
      }
      submit.disabled = true
      const label = submit.textContent
      submit.textContent = '送信中…'
      try {
        await connectors.composite.execute({ permalink: CONNECTOR, payload })
        try { sessionStorage.removeItem(AFTER_LOGIN_KEY) } catch (e) { /* ignore */ }
        render('apply-done', null)
      } catch (e) {
        console.error('[gjcp] apply failed', e)
        errBox.textContent = '送信できませんでした。通信状況をご確認のうえ、時間をおいてもう一度お試しください。解決しない場合は、コミュニティの運営までお問い合わせください。'
        errBox.hidden = false
        submit.disabled = false
        submit.textContent = label
      }
    })
  }

  // ---------- members (published articles) ----------
  function applyMembers(main) {
    if (!members.length) return
    const fill = (key, level) => {
      const list = main.querySelector(`[data-list="${key}"]`)
      if (list) list.innerHTML = resolveAssets(members.filter((m) => m.level === level).map(cardHtml).join(''))
    }
    fill('champions', 'champion')
    fill('contributors', 'contributor')
    main.querySelectorAll('.demo-profile-note').forEach((n) => n.remove())
  }

  async function loadMembers() {
    try {
      const res = await connectors.execute({ permalink: MEMBERS_CONNECTOR, method: 'GET', pathParams: { category_id: MEMBERS_CATEGORY } })
      const items = Array.isArray(res) ? res : (res?.data || res?.articles || res?.items || Object.values(res || {}).find(Array.isArray) || [])
      const list = membersFromItems(items).sort((a, b) => (a.level === b.level ? 0 : a.level === 'champion' ? -1 : 1))
      if (!list.length) return // 公開済みの紹介記事がまだないときは、サンプルのまま
      members = list
      profiles = {}
      profilePages = {}
      list.forEach((m) => {
        profiles[m.slug] = { title: m.name, html: profileHtml(m) }
        profilePages[m.slug] = profilePageHtml(m)
      })
      { const hr = hashToRoute(location.hash); if (hr && hr !== route && hr.startsWith('profile:') && profilePages[hr.slice(8)]) { render(hr, null, { keepScroll: true }); return } }
      if (route === 'champions' || route.startsWith('profile:')) render(route.startsWith('profile:') && !profilePages[route.slice(8)] ? 'champions' : route, null, { keepScroll: true })
    } catch (e) {
      console.warn('[gjcp] member articles unavailable; showing samples', e)
    }
  }

  // ---------- URL (#ページ名) ----------
  // ページごとに #champions / #activities / #join / #apply / #profile:xxx のURLにする。戻る・進む、直リンクも効く
  const hashToRoute = (h) => {
    const k = decodeURIComponent(String(h || '').replace(/^#/, ''))
    if (!k) return null
    if (k === 'apply') return 'apply'
    if (k.startsWith('profile:')) return k
    return VALID_PAGES.includes(k) ? k : null
  }
  let hashReady = false
  function writeHash(r) {
    if (!hashReady || r === 'apply-done') return
    const want = '#' + r
    if (location.hash === want) return
    try { history.pushState(null, '', want) } catch (e) { /* ignore */ }
  }
  function syncFromHash() {
    const r = hashToRoute(location.hash)
    if (r && r !== route) render(r, null)
  }
  window.addEventListener('hashchange', syncFromHash)

  // ---------- navigation ----------
  function scrollToAnchor(id) {
    const el = id && root.querySelector(`#${CSS.escape(id)}`)
    if (!el) return false
    el.scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'start' })
    return true
  }

  function scrollToWidgetTop() {
    const top = host.getBoundingClientRect().top
    if (top < 0) window.scrollBy({ top: top - 80, behavior: reduced.matches ? 'auto' : 'smooth' })
  }

  function render(nextRoute, anchor, { keepScroll = false } = {}) {
    const key = nextRoute.startsWith('profile:') ? nextRoute.slice(8) : nextRoute
    const isApply = nextRoute === 'apply' || nextRoute === 'apply-done'
    const html = nextRoute.startsWith('profile:') ? profilePages[key] : PAGES[key]
    if (!html && !isApply) { nextRoute = 'home'; return render('home', null) }
    cleanups.forEach((fn) => fn())
    cleanups = []
    route = nextRoute
    writeHash(route)
    const main = root.querySelector('#gjcp-main')
    main.className = route === 'home' ? 'home' : ''
    if (isApply) {
      markNav()
      if (route === 'apply-done') main.innerHTML = doneHtml()
      else renderApply(main)
      if (!keepScroll) scrollToWidgetTop()
      return
    }
    main.innerHTML = resolveAssets(html)
    markNav()
    applyLinks()
    setupFloatIn(main)
    setupBenefits(main)
    setupRoles(main)
    applyMembers(main)
    setupPeople(main)
    if (keepScroll) return
    if (anchor) requestAnimationFrame(() => { if (!scrollToAnchor(anchor)) scrollToWidgetTop() })
    else scrollToWidgetTop()
  }

  root.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = event.target.closest('a[data-route], a[data-anchor]')
    if (!link || !root.contains(link)) return
    if (link.hasAttribute('data-apply-link')) return
    event.preventDefault()
    const target = link.dataset.route
    const anchor = link.dataset.anchor
    if (target && target !== route) render(target, anchor)
    else if (target && anchor) { if (!scrollToAnchor(anchor)) scrollToWidgetTop() }
    else if (target) scrollToWidgetTop()
    else scrollToAnchor(anchor)
  })

  // ---------- mount ----------
  function mount() {
    root.innerHTML = shellHtml()
    render(route, null, { keepScroll: true })
  }

  route = VALID_PAGES.includes(props.initial_page) ? props.initial_page : 'home'
  { const hr = hashToRoute(location.hash); if (hr && (hr === 'apply' || hr.startsWith('profile:') || VALID_PAGES.includes(hr))) route = hr }
  mount()
  hashReady = true
  loadMembers()

  // ログイン後にページが再読み込みされた場合は、申し込み画面へ戻す
  let resume = null
  try { resume = sessionStorage.getItem(AFTER_LOGIN_KEY) } catch (e) { /* ignore */ }
  if (resume && resume.startsWith('apply') && Date.now() - Number(resume.split(':')[1] || 0) < 30 * 60 * 1000) {
    getViewer().then((me) => {
      if (me) { try { sessionStorage.removeItem(AFTER_LOGIN_KEY) } catch (e) { /* ignore */ } render('apply', null) }
    })
  }

  sdk.on('propsChanged', (next) => {
    const prev = props
    props = next || {}
    if (['show_breadcrumb', 'breadcrumb_label', 'home_url', 'show_side_menu', 'show_footer'].some((k) => prev[k] !== props[k])) mount()
    else applyLinks()
  })

  sdk.on('destroy', () => {
    cleanups.forEach((fn) => fn())
    cleanups = []
  })
}
