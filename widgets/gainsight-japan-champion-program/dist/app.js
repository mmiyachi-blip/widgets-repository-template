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
  function shellHtml() {
    const wordmarkDark = assetUrls['assets/gainsight-wordmark-deep-blue.svg'] || 'assets/gainsight-wordmark-deep-blue.svg'
    const wordmarkWhite = assetUrls['assets/gainsight-wordmark-white.svg'] || 'assets/gainsight-wordmark-white.svg'
    const header = props.show_header === false ? '' : `
<header class="top"><div class="wrap top-inner">
<a class="brand" href="#" data-route="home" aria-label="Gainsight Japan Champion Program トップ"><img src="${wordmarkDark}" alt="Gainsight"></a>
<nav class="nav" aria-label="主なページ"><a href="#" data-route="champions">Championの紹介</a><a href="#" data-route="activities">活動内容</a><a href="#" data-route="join" class="pill">参加案内</a></nav>
</div></header>`
    const footer = props.show_footer === false ? '' : `
<footer><div class="wrap footer-inner">
<a class="brand" href="#" data-route="home" aria-label="Gainsight Japan Champion Program トップ"><img src="${wordmarkWhite}" alt="Gainsight"></a>
<small>Gainsight Japan Champion Program</small>
</div></footer>`
    return `${header}<main id="gjcp-main"></main>${footer}`
  }

  function navKey(r) {
    return r.startsWith('profile:') ? 'champions' : r
  }

  function markNav() {
    root.querySelectorAll('.nav a[data-route]').forEach((a) => {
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
  function mount() {
    root.innerHTML = shellHtml()
    render(route, null, { keepScroll: true })
  }

  route = VALID_PAGES.includes(props.initial_page) ? props.initial_page : 'home'
  mount()

  sdk.on('propsChanged', (next) => {
    const prev = props
    props = next || {}
    if (prev.show_header !== props.show_header || prev.show_footer !== props.show_footer) mount()
    else applyApplyLink()
  })

  sdk.on('destroy', () => {
    cleanups.forEach((fn) => fn())
    cleanups = []
  })
}
