import { PAGES, PROFILE_PAGES, PROFILES } from './pages.js'

const FONT_URL = 'https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700&family=Noto+Sans+JP:wght@400;500;600;700&display=swap'
const VALID_PAGES = ['home', 'champions', 'activities', 'join']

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
<nav class="gjcp-side is-visible" aria-label="プログラムメニュー"><ul>
${NAV_ITEMS.map((i) => `<li><a href="#" data-route="${i.route}" title="${i.label}"><svg class="gjcp-side-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${i.icon}</svg><span class="gjcp-side-label">${i.label}</span><span class="gjcp-side-short">${i.short}</span></a></li>`).join('')}
</ul></nav>`
    const footer = props.show_footer === false ? '' : `
<footer><div class="wrap footer-inner">
<a class="brand" href="#" data-route="home" aria-label="Gainsight Japan Champion Program トップ"><img src="${wordmarkWhite}" alt="Gainsight"></a>
<small>Gainsight Japan Champion Program</small>
</div></footer>`
    return `${breadcrumb}${side}<main id="gjcp-main"></main>${footer}`
  }

  function navKey(r) {
    return r.startsWith('profile:') ? 'champions' : r
  }

  function markNav() {
    root.querySelectorAll('.gjcp-side a[data-route]').forEach((a) => {
      if (a.dataset.route === navKey(route)) a.setAttribute('aria-current', 'page')
      else a.removeAttribute('aria-current')
    })
  }

  function applyApplyLink() {
    const url = (props.apply_url || '').trim()
    root.querySelectorAll('[data-apply-link]').forEach((a) => {
      if (url) {
        a.href = url
        a.target = '_blank'
        a.rel = 'noopener'
        a.removeAttribute('aria-disabled')
      } else {
        a.removeAttribute('href')
        a.removeAttribute('target')
        a.setAttribute('aria-disabled', 'true')
      }
    })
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
      if (canHover.matches) band.addEventListener('pointerenter', () => setOpen(name))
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
      cards.forEach((card) => card.classList.toggle('is-hidden', !(f === 'all' || card.dataset.domain === f)))
      ;['champions', 'contributors'].forEach((key) => {
        const list = main.querySelector(`[data-list="${key}"]`)
        const empty = main.querySelector(`[data-empty="${key}"]`)
        if (list && empty) empty.classList.toggle('is-shown', list.querySelectorAll('[data-domain]:not(.is-hidden)').length === 0)
      })
    }
    chips.forEach((c) => c.addEventListener('click', () => apply(c.dataset.filter)))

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
        const profile = PROFILES[link.dataset.profileLink]
        if (!profile) return
        event.preventDefault()
        event.stopPropagation()
        trigger = link
        title.textContent = link.dataset.profileName || profile.title || 'プロフィール'
        body.innerHTML = profile.html
        body.scrollTop = 0
        pageLink.dataset.route = `profile:${link.dataset.profileLink}`
        dialog.showModal()
      })
    })
  }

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
    const html = nextRoute.startsWith('profile:') ? PROFILE_PAGES[key] : PAGES[key]
    if (!html) { nextRoute = 'home'; return render('home', null) }
    cleanups.forEach((fn) => fn())
    cleanups = []
    route = nextRoute
    const main = root.querySelector('#gjcp-main')
    main.className = route === 'home' ? 'home' : ''
    main.innerHTML = resolveAssets(html)
    markNav()
    applyApplyLink()
    setupFloatIn(main)
    setupBenefits(main)
    setupRoles(main)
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
  let sideObserver
  function mount() {
    sideObserver?.disconnect()
    root.innerHTML = shellHtml()
    render(route, null, { keepScroll: true })
    const side = root.querySelector('.gjcp-side')
    if (side && 'IntersectionObserver' in window) {
      sideObserver = new IntersectionObserver(([e]) => side.classList.toggle('is-visible', e.isIntersecting), { threshold: 0 })
      sideObserver.observe(root.querySelector('#gjcp-main'))
    }
  }

  route = VALID_PAGES.includes(props.initial_page) ? props.initial_page : 'home'
  mount()

  sdk.on('propsChanged', (next) => {
    const prev = props
    props = next || {}
    if (['show_breadcrumb', 'breadcrumb_label', 'home_url', 'show_side_menu', 'show_footer'].some((k) => prev[k] !== props[k])) mount()
    else applyApplyLink()
  })

  sdk.on('destroy', () => {
    sideObserver?.disconnect()
    cleanups.forEach((fn) => fn())
    cleanups = []
  })
}
