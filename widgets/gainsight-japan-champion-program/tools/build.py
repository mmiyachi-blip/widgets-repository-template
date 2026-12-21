#!/usr/bin/env python3
"""Build dist/ of the gainsight-japan-champion-program widget from the static site.

Usage: python3 tools/build.py "<path to site dist>"
Generates dist/content.html (CSS + shell), dist/pages.js (page HTML), copies images.
app.js is hand-written and is NOT touched by this script.
"""
import json, re, shutil, sys
from pathlib import Path

SRC = Path(sys.argv[1]).resolve()
OUT = Path(__file__).resolve().parent.parent / "dist"
OUT.mkdir(exist_ok=True)

# ---------- routing ----------
def slug_of(fn):
    return re.sub(r"\.html$", "", fn)

PAGE_ROUTES = {"index.html": "home", "champions.html": "champions", "activities.html": "activities", "join.html": "join"}
PROFILE_FILES = sorted(p.name for p in SRC.glob("champion-*.html")) + sorted(p.name for p in SRC.glob("contributor-*.html") if p.name != "contributors.html")
def route_for(fn):
    if fn in PAGE_ROUTES: return PAGE_ROUTES[fn]
    if fn == "contributors.html": return "champions"
    if fn in PROFILE_FILES: return "profile:" + slug_of(fn)
    return None

def rewrite_links(html):
    # href="xxx.html#anchor" -> data-route / data-anchor
    def repl(m):
        fn, anchor = m.group(1), m.group(2)
        route = route_for(fn)
        if not route: return m.group(0)
        if fn == "contributors.html": anchor = "contributors"
        s = f'href="#" data-route="{route}"'
        if anchor: s += f' data-anchor="{anchor}"'
        return s
    html = re.sub(r'href="([\w\-]+\.html)(?:#([\w\-]+))?"', repl, html)
    # same-page anchors
    html = re.sub(r'href="#(?!")([\w\-]+)"', lambda m: f'href="#" data-anchor="{m.group(1)}"', html)
    return html

def main_of(fn):
    t = (SRC / fn).read_text(encoding="utf-8")
    m = re.search(r'<main[^>]*>(.*)</main>', t, re.S)
    return m.group(1)

def profile_content(fn):
    inner = main_of(fn)
    m = re.search(r'data-profile-content="">(.*)</div></section>\s*$', inner, re.S)
    return m.group(1)

def profile_title(fn):
    inner = main_of(fn)
    return re.search(r'<h1>(.*?)</h1>', inner).group(1)

pages = {}
for fn, route in PAGE_ROUTES.items():
    pages[route] = rewrite_links(main_of(fn))

# profile pages: full page (hero + content) rendered in the widget
profile_pages, profiles = {}, {}
for fn in PROFILE_FILES:
    s = slug_of(fn)
    profile_pages[s] = rewrite_links(main_of(fn))
    profiles[s] = {"title": profile_title(fn), "html": rewrite_links(profile_content(fn))}
# profile links: replace file href with a profile id
for route in list(pages):
    pages[route] = re.sub(r'data-profile-link=""\s+data-profile-name="([^"]*)"\s+href="#" data-route="profile:([\w\-]+)"',
                          r'data-profile-link="\2" data-profile-name="\1" href="#" data-route="profile:\2"', pages[route])

# 申し込みCTAは申し込みフロー(route=apply)へ。活動ページのコミュニティ導線は「実際の活動を見る」に。
for route in list(pages):
    h = pages[route]
    h = re.sub(r'<a class="pill( join-closing-cta)?" href="#" data-route="join"(?: data-anchor="recruitment")?>お申し込みはこちら',
               lambda m: f'<a class="pill{m.group(1) or ""}" href="#" data-route="apply">お申し込みはこちら', h)
    h = h.replace('<a class="pill" data-apply-link="" aria-disabled="true">お申し込みはこちら</a>',
                  '<a class="pill" href="#" data-route="apply">お申し込みはこちら</a>')
    h = re.sub(r'<a class="pill" href="https://communities\.gainsight\.com/\?lang=ja" target="_blank" rel="noopener">コミュニティを見る',
               '<a class="pill" data-activities-link="" href="https://communities.gainsight.com/?lang=ja" target="_blank" rel="noopener">実際の活動を見る', h)
    pages[route] = h
print("apply CTAs:", sum(h.count('data-route="apply"') for h in pages.values()), "activities link:", sum(h.count('data-activities-link') for h in pages.values()))

# ---------- members (sample cards, same content as the CC draft articles) ----------
import html as _h
MEMBERS = json.loads((Path(__file__).resolve().parent / "members" / "members.json").read_text(encoding="utf-8"))
E = _h.escape
def photo(m): return f'<div class="photo-ring"><div aria-hidden="true" class="photo"><img src="assets/people/{m["photo"]}" alt=""></div></div>'
def asks(m): return '<div class="ask">' + "".join(f"<span>{E(a)}</span>" for a in m["ask"]) + "</div>"
def ul(items, cls=""): return f'<ul class="plain {cls}">' + "".join(f"<li>{E(i)}</li>" for i in items) + "</ul>"
def stats(m): return '<div class="stats">' + "".join(f'<div class="stat"><p class="stat-v">{E(s["v"])}<small>{E(s["u"])}</small></p><p class="stat-k">{E(s["k"])}</p></div>' for s in m["stats"]) + "</div>"
def is_ch(m): return m["level"] == "champion"
def card_champion(m):
    return f"""<article class="champion" data-domain="{m['domain_key']}">
<div class="champion-top">
{photo(m)}
<div class="champion-id">
<div class="champion-meta"><span class="badge badge-champion"><span class="badge-dot"></span>Champion</span><span class="domain">{E(m['domain'])}</span></div>
<h3 class="name">{E(m['name'])}</h3>
<p class="org"><span class="org-company">{E(m['company'])}</span><span class="org-role">{E(m['dept'])}　{E(m['role'])}</span></p>
</div>
</div>
<p class="block-t">代表的な成果</p>
<p class="headline">{E(m['signature'])}</p>
<p class="motto">「{E(m['motto'])}」</p>
{stats(m)}
<p class="block-t">今挑戦していること</p>
<p class="bio">{E(m['now'])}</p>
<div class="champion-foot"><a class="link" data-profile-link="champion-{m['slug']}" data-profile-name="{E(m['name'])}" href="#" data-route="profile:champion-{m['slug']}">プロフィールを見る</a></div>
</article>
"""
def card_contributor(m):
    return f"""<article class="contributor" data-domain="{m['domain_key']}">
<div class="contributor-top">{photo(m)}<div class="contributor-id"><h3 class="name">{E(m['name'])}</h3><p class="org"><span class="org-company">{E(m['company'])}</span><span class="org-role">{E(m['dept'])}　{E(m['role'])}</span></p></div></div>
<div class="contributor-meta"><span class="badge badge-contributor"><span class="badge-dot"></span>Contributor</span><span class="domain">{E(m['domain'])}</span></div>
<p class="block-t">代表的な成果</p>
<p class="headline">{E(m['signature'])}</p>
<p class="motto">「{E(m['motto'])}」</p>
<p class="block-t">今挑戦していること</p>
<p class="contrib-foot" style="border:0;padding:0;margin:0 0 8px">{E(m['now'])}</p>
<p class="contrib-foot">{E(m['foot'])}</p>
<a class="link contrib-link" data-profile-link="contributor-{m['slug']}" data-profile-name="{E(m['name'])}" href="#" data-route="profile:contributor-{m['slug']}">プロフィールを見る</a>
</article>
"""
def sec(title, inner): return f"<section><h2>{E(title)}</h2>{inner}</section>\n"
def profile_inner(m):
    inits = "".join(f'<div class="init"><h3>{E(i["t"])}</h3><dl><div><dt>背景</dt><dd>{E(i["bg"])}</dd></div><div><dt>取り組み</dt><dd>{E(i["do"])}</dd></div><div><dt>結果</dt><dd>{E(i["res"])}</dd></div></dl></div>' for i in m["initiatives"])
    voices = "".join(f'<blockquote class="voice"><p>{E(v["q"])}</p><cite>— {E(v["by"])}</cite></blockquote>' for v in m["voices"])
    hl = '<ul class="track-list" role="list">' + "".join(f'<li><span class="yr">{E(h["y"])}</span><span>{E(h["t"])}</span></li>' for h in m["highlights"]) + "</ul>"
    def rs(title, inner): return f'<section class="rs"><h2>{E(title)}</h2>{inner}</section>\n'
    def ls(title, inner): return f'<section class="ls"><h3>{E(title)}</h3>{inner}</section>\n'
    lvl = "Champion" if is_ch(m) else "Contributor"
    side = f"""<aside class="rside">
<div class="rphoto">{photo(m)}</div>
<h2 class="rname">{E(m['name'])}</h2>
<p class="rrole">{E(m['role'])}</p>
<p class="rlevel"><span class="badge badge-{lvl.lower()}"><span class="badge-dot"></span>{lvl}</span>{(' <span class="rcert">'+E(m['certified'])+'</span>') if is_ch(m) else ''}</p>
{ls("プロフィール", f"<p>{E(m['company'])}<br>{E(m['dept'])}</p>")}
{ls("専門領域", f"<p>{E(m['domain'])}</p>")}
{ls("相談できること", ul(m['ask']))}
{ls("活動のハイライト", "<ul class='plain'>" + "".join(f"<li><b>{E(h['y'])}</b><br>{E(h['t'])}</li>" for h in m['highlights']) + "</ul>")}
</aside>"""
    main = rs("ひとこと", f"<p class='profile-intro'>{E(m['headline'])}</p><p class='motto'>「{E(m['motto'])}」</p>")
    main += rs("経歴", "".join(f"<p>{E(x)}</p>" for x in m["story"]))
    main += rs("代表的な成果", f"<p>{E(m['signature'])}</p>")
    main += rs("代表的な取り組み", inits)
    if is_ch(m): main += rs("アウトプットの実績", stats(m))
    main += rs("今挑戦していること", f"<p>{E(m['now'])}</p>")
    main += rs("みなさんへ一言", f"<p>{E(m['message'])}</p>")
    out = f"""<p class="demo-profile-note">サンプル表示です。内容は、仮のものです。</p>
<div class="resume-wrap"><div class="resume">{side}<div class="rmain">{main}<p class="hint-updated">最終更新：2026年12月</p></div></div></div>
"""
    return out
def profile_page(m):
    lvl = "Champion" if is_ch(m) else "Contributor"
    back = '<a class="link" href="#" data-route="champions"' + ('' if is_ch(m) else ' data-anchor="contributors"') + f'>{lvl}一覧に戻る</a>'
    return f"""
<section class="subhero"><div class="wrap">
<p class="eyebrow">Gainsight Japan {lvl}</p><h1>{E(m['name'])}</h1>
{back}
</div></section>
<section class="block"><div class="wrap readable profile-content" data-profile-content="">{profile_inner(m)}</div></section>
"""
ch = pages["champions"]
def swap_list(h, list_attr, cards):
    a = h.index(f'<div class="{list_attr}" data-list="{list_attr}">\n') + len(f'<div class="{list_attr}" data-list="{list_attr}">\n')
    b = h.index('</div>\n<p class="empty"', a)
    return h[:a] + cards + h[b:]
ch = swap_list(ch, "champions", "".join(card_champion(m) for m in MEMBERS if m["level"] == "champion"))
ch = swap_list(ch, "contributors", "".join(card_contributor(m) for m in MEMBERS if m["level"] == "contributor"))
ch = ch.replace('<p class="demo-profile-note">デモ用の架空プロフィールです。人物名・企業名・実績はすべて架空です。</p>',
                '<p class="demo-profile-note">Gainsight Japanメンバーによるサンプル表示です。内容は、仮のものです。</p>')
for _w in ("CHAMPIONS", "CONTRIBUTORS"):
    _old = f'<div><p class="benefits-kicker">{_w}</p>'
    assert _old in ch, _w
    ch = ch.replace(_old, f'<div class="people-title" data-wm="{_w}"><p class="benefits-kicker">{_w}</p>', 1)
_note = '<p class="people-note">※ 今年設立初年度のため、2027.1〜12の活動によりCONTRIBUTORSから今年の年末に決定されます。</p>\n'
_anchor = '<div class="champions" data-list="champions">'
assert _anchor in ch
ch = ch.replace(_anchor, _note + _anchor, 1)
pages["champions"] = ch
_next = """<section class="block next-links"><div class="wrap"><div class="next-grid">
<a class="next-card" href="#" data-route="champions"><span class="next-kicker">MEMBERS</span><h3>現在のChampion / Contributorの紹介を見る</h3><p>各専門領域で活動するメンバーの、経歴や取り組みをご覧いただけます。</p><span class="next-arrow" aria-hidden="true">→</span></a>
<a class="next-card" href="#" data-route="join"><span class="next-kicker">HOW TO JOIN</span><h3>申し込み概要・フローを確認する</h3><p>参加の要件と、お申し込みから認定までの流れをご確認いただけます。</p><span class="next-arrow" aria-hidden="true">→</span></a>
</div></div></section>
"""
pages["activities"] = pages["activities"].rstrip("\n") + "\n" + _next
import re as _re
_cta = lambda k: ('<a class="apply-cta" href="#" data-route="apply"><span class="apply-cta-kicker">%s</span>'
  '<span class="apply-cta-main">お申し込みはこちら</span>'
  '<span class="apply-cta-sub">応募フォームへ進む（ログインが必要です）</span>'
  '<span class="apply-cta-arrow" aria-hidden="true">→</span></a>') % k
_j = pages["join"]
_m = _re.search(r'<div class="status-card">.*?</div>', _j, _re.S)
assert _m
_j = _j.replace(_m.group(0), '<div class="status-card apply-box"><h3>自薦・他薦を随時受け付けています</h3>' + _cta("APPLY") + '</div>', 1)
_h='<a href="#" data-anchor="recruitment">応募・推薦方法</a>\n</nav>'
assert _h in _j
_j=_j.replace(_h,_h+'\n<p class="hero-apply"><a class="pill" href="#" data-route="apply">お申し込みはこちら</a></p>',1)
pages["join"] = _j
_sc='<p class="selection-cta"><a class="pill" href="#" data-route="apply">'
assert _sc in pages["champions"]
pages["champions"]=pages["champions"].replace(_sc,'<p class="selection-cta"><a class="pill" href="#" data-route="join">',1)
profile_pages, profiles = {}, {}
for m in MEMBERS:
    k = f"{m['level']}-{m['slug']}"
    profile_pages[k] = profile_page(m)
    profiles[k] = {"title": m["name"], "html": profile_inner(m)}
print("members:", len(MEMBERS))

# ---------- CSS ----------
css = ""
for f in ("tokens.css", "site.css", "glean-additions.css"):
    css += (SRC / "assets" / f).read_text(encoding="utf-8") + "\n"
css = css.replace(":root", ":host")
css = re.sub(r"html\{scroll-behavior:smooth\}", "", css)
css = re.sub(r"@media\(prefers-reduced-motion:reduce\)\{html\{scroll-behavior:auto\}\}", "", css)
css = re.sub(r"(^|\})body\{", r"\1.gjcp{", css)
css = css.replace(".filter-bar{position:sticky;top:0;", ".filter-bar{position:static;")
# the community page provides its own skip link
css += """

/* ---- people section titles ---- */
.gjcp .people-title{position:relative;z-index:0;padding-top:6px}
.gjcp .people-title::before{content:attr(data-wm);position:absolute;left:-4px;top:-34px;z-index:-1;font-family:Montserrat,sans-serif;font-weight:800;font-size:clamp(3.6rem,9vw,7.2rem);letter-spacing:.02em;line-height:1;color:transparent;-webkit-text-stroke:1px rgba(36,104,237,.24);white-space:nowrap;pointer-events:none;user-select:none}
.gjcp .people-title .benefits-kicker{display:flex;align-items:center;gap:14px;margin:0 0 16px;font-size:.9rem;letter-spacing:.3em}
.gjcp .people-title .benefits-kicker::before{content:"";width:44px;height:3px;border-radius:3px;background:linear-gradient(90deg,#2468ED,#7FB2F5)}
.gjcp .people-head h2{font-weight:500;letter-spacing:-.01em}
.gjcp .people-head h2 strong{background:linear-gradient(100deg,#1D4FD8 0%,#2468ED 45%,#5BA3F5 100%);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;color:#2468ED;font-weight:800;letter-spacing:.01em}
.gjcp .people-note{margin:-14px 0 26px;font-size:.9rem;line-height:1.8;color:#7d8491}
@media(max-width:720px){.gjcp .people-title::before{top:-22px;font-size:3.4rem}}

/* ---- next links (activities page) ---- */
.gjcp .next-links{padding-block:clamp(40px,6vw,72px)}
.gjcp .next-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}
.gjcp .next-card{position:relative;display:block;padding:28px 64px 28px 30px;border:1px solid rgba(13,37,56,.12);border-radius:22px;background:#fff;color:var(--ink,#0D2538);text-decoration:none;box-shadow:0 12px 24px rgba(13,37,56,.06);transition:transform .2s,box-shadow .2s,border-color .2s}
.gjcp .next-card:hover{transform:translateY(-3px);box-shadow:0 18px 32px rgba(13,37,56,.12);border-color:#2468ED}
.gjcp .next-kicker{display:block;margin-bottom:10px;font-size:.75rem;font-weight:700;letter-spacing:.24em;color:#2468ED}
.gjcp .next-card h3{margin:0 0 8px;font-size:1.2rem;line-height:1.5}
.gjcp .next-card p{margin:0;font-size:.9rem;line-height:1.8;color:#5F6C7A}
.gjcp .next-arrow{position:absolute;right:26px;top:50%;transform:translateY(-50%);display:flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;background:#2468ED;color:#fff;font-size:1.1rem}
@media(max-width:720px){.gjcp .next-grid{grid-template-columns:1fr}}
.gjcp .apply-cta{position:relative;display:flex;flex-direction:column;align-items:center;gap:6px;margin-top:22px;padding:34px 72px;border-radius:24px;background:linear-gradient(135deg,#2468ED,#6B3FD4);color:#fff;text-decoration:none;text-align:center;box-shadow:0 18px 40px rgba(36,104,237,.35);transition:transform .2s,box-shadow .2s}
.gjcp .apply-cta:hover{transform:translateY(-3px);box-shadow:0 24px 48px rgba(36,104,237,.45)}
.gjcp .apply-cta-kicker{font:700 .78rem/1 var(--gs-font);letter-spacing:.2em;opacity:.8}
.gjcp .apply-cta-main{font:800 clamp(1.6rem,4vw,2.4rem)/1.3 var(--gs-font)}
.gjcp .apply-cta-sub{font-size:.95rem;opacity:.9}
.gjcp .apply-cta-arrow{position:absolute;right:30px;top:50%;transform:translateY(-50%);font-size:2.2rem;font-weight:700}
.gjcp .apply-bottom .apply-cta{margin-top:0}
.gjcp .hero-apply{margin:26px 0 0}
@media(max-width:640px){.gjcp .apply-cta-main{font-size:1.35rem}.gjcp .apply-cta{padding:26px 44px 26px 20px}.gjcp .apply-cta-arrow{right:16px;font-size:1.6rem}}
/* orbit: 右の詳細が伸びても円が動かないよう固定高さの枠の中で中央寄せ(ホバーのブレ対策) */
.gjcp .role-structure{align-items:start}
.gjcp .role-map{margin:0;align-self:start;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;min-height:clamp(510px,47vw,610px)}
.gjcp .role-map .role-orbit{width:min(72%,390px);flex:0 1 auto}
.gjcp .orbit-layer.is-active{transform:translate(-50%,-50%)}
@media(max-width:900px){.gjcp .role-map{min-height:0}}
/* ---- resume-style profile ---- */
.gjcp .photo-init{width:100%;height:100%;display:flex;align-items:center;justify-content:center;font-weight:600;font-size:1.4rem;color:#8a93a6;background:#eef0f5}
.gjcp .rphoto .photo-init{font-size:3rem;font-weight:300}
.gjcp .profile-dialog{width:min(1040px,calc(100% - 32px))}
.gjcp .wrap.readable.profile-content{max-width:1040px}
.gjcp .resume-wrap{container-type:inline-size}
.gjcp .resume{display:grid;grid-template-columns:minmax(240px,30%) 1fr;background:#fff;border-radius:4px;overflow:hidden}
.gjcp .rside{background:#D5D8E0;padding:24px 22px 32px;color:#1b2a4a}
.gjcp .rphoto .photo-ring{width:100%;max-width:none;height:auto;aspect-ratio:1/1.05;border-radius:0 56px 0 0;padding:0;background:none;border:0}
.gjcp .rphoto .photo{width:100%;height:100%;border-radius:0 56px 0 0}
.gjcp .rphoto .photo img{border-radius:0;object-position:center top}
.gjcp .rname{font-size:1.7rem;font-weight:300;letter-spacing:.12em;margin:22px 0 4px;line-height:1.3}
.gjcp .rrole{font-size:.95rem;letter-spacing:.1em;margin:0 0 10px;opacity:.85}
.gjcp .rlevel{margin:0 0 6px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.gjcp .rcert{font-size:.8rem}
.gjcp .ls{margin-top:26px;position:relative;padding:0;border:0}
.gjcp .ls::before{content:"";position:absolute;left:-22px;top:6px;width:14px;height:14px;border-radius:50%;background:#fff}
.gjcp .ls h3{font-size:1.05rem;letter-spacing:.14em;font-weight:700;margin:0 0 8px}
.gjcp .ls p,.gjcp .ls li{font-size:.85rem;line-height:1.7;margin:0}
.gjcp .ls ul,.gjcp .ls ul.plain{margin:0;padding:0;list-style:none}.gjcp .ls ul.plain li{padding-left:0}
.gjcp .ls li{margin-bottom:8px}
.gjcp .rmain{padding:28px 32px 28px 36px;min-width:0}
.gjcp .rs,.gjcp .ls{border:0;padding:0}
.gjcp .rs{margin-bottom:30px;position:relative}
.gjcp .rphoto .photo-ring,.gjcp .rphoto .photo{box-shadow:none;border:0}
.gjcp .rs::before{content:"";position:absolute;left:-44px;top:6px;width:14px;height:14px;border-radius:50%;background:#D5D8E0}
.gjcp .rs h2{font-size:1.05rem;letter-spacing:.14em;font-weight:700;color:#14214a;margin:0 0 10px}
.gjcp .rs p,.gjcp .rs li,.gjcp .rs dd{font-size:.92rem;line-height:1.8}
.gjcp .rs .init h3{font-size:.95rem;margin:12px 0 6px;color:#14214a}
.gjcp .rmain .hint-updated{margin:0}
@container (max-width:620px){
.gjcp .resume{grid-template-columns:1fr}
.gjcp .rmain{padding:24px 20px}
.gjcp .rs::before,.gjcp .ls::before{display:none}
.gjcp .rphoto .photo-ring{max-width:260px}
}

/* ---- widget shell ---- */
:host{display:block}
.gjcp{position:relative;min-width:0}
.gjcp [data-anchor-target]{scroll-margin-top:90px}
.gjcp a[data-route],.gjcp a[data-anchor]{cursor:pointer}
.gjcp a[aria-disabled="true"]{opacity:.55;cursor:not-allowed;pointer-events:none}

/* breadcrumb (matches the community's own breadcrumb) */
.gjcp-bc{background:#F0F2F6;padding:14px 0;font-size:.875rem;line-height:1.4}
.gjcp-bc ol{list-style:none;margin:0 auto;padding:0;display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.gjcp-bc li{display:flex;align-items:center;gap:6px;color:var(--gs-deep-blue-700,#153D5E)}
.gjcp-bc li+li::before{content:"\\203A";opacity:.7}
.gjcp-bc a{color:inherit;text-decoration:none}
.gjcp-bc a:hover{text-decoration:underline}
.gjcp-bc li:last-child a{pointer-events:none}
/* top-right text menu (static, no background) */
.gjcp-menubar{position:relative;z-index:5;height:0;width:min(1400px,calc(100% - 2 * clamp(20px,3vw,40px)));margin-inline:auto;display:flex;justify-content:flex-end;pointer-events:none}
.gjcp-menu{margin-top:18px;pointer-events:auto}
.gjcp-menu ul{list-style:none;margin:0;padding:0;display:flex;gap:6px}
.gjcp-menu a{display:flex;align-items:center;gap:8px;min-height:40px;padding:6px 14px;border-bottom:2px solid transparent;color:var(--ink,#0D2538);font-size:.86rem;font-weight:600;line-height:1.3;text-decoration:none;white-space:nowrap;transition:color .2s,border-color .2s}
.gjcp-menu a:hover{border-bottom-color:rgba(13,37,56,.35)}
.gjcp-menu a[aria-current="page"]{color:var(--blue,#2468ED);border-bottom-color:var(--blue,#2468ED)}
.gjcp-menu-icon{width:18px;height:18px;flex:none}
.gjcp-menu-short{display:none}
@media(max-width:1000px) and (min-width:761px){
  .gjcp-menu a{padding:6px 9px;font-size:.8rem}
  .gjcp-menu-icon{display:none}
}
/* phones: menu sits in the flow right under the breadcrumb */
@media(max-width:760px){
  .gjcp-menubar{height:auto;display:block;width:auto;padding:10px 8px 0}
  .gjcp-menu{margin:0}
  .gjcp-menu ul{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:2px}
  .gjcp-menu a{flex-direction:column;gap:2px;padding:6px 2px;min-height:50px;font-size:.68rem;text-align:center;justify-content:center}
  .gjcp-menu-icon{display:block;width:20px;height:20px}
  .gjcp-menu-label{display:none}
  .gjcp-menu-short{display:block}
}
.gjcp-page[hidden]{display:none}
link[rel="preload"]{display:none}
/* ---- apply form ---- */
.gjcp button.pill{cursor:pointer;font:600 .94rem/1.45 var(--gs-font)}
.gjcp button.pill[disabled]{opacity:.55;cursor:wait}
.gjcp .apply-card{background:#fff;border:1px solid var(--line);border-radius:28px;padding:clamp(22px,4vw,48px);box-shadow:0 14px 40px rgba(13,37,56,.06)}
.gjcp .apply-card h2{margin:0 0 .5em}
.gjcp .apply-lede{margin:0 0 28px;color:#3b4a5a}
.gjcp .apply-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px 24px}
.gjcp .apply-field{display:grid;gap:8px;min-width:0;border:0;padding:0;margin:0}
.gjcp .apply-field.is-wide{grid-column:1/-1}
.gjcp .apply-field[hidden]{display:none}
.gjcp .apply-field>label,.gjcp .apply-field>legend{font-weight:700;font-size:.94rem;padding:0}
.gjcp .apply-field .req{color:#c0392b;margin-left:.3em;font-size:.82em}
.gjcp .apply-field .hint{margin:0;font-size:.82rem;color:var(--gs-text-muted,#5F6C7A)}
.gjcp .apply-field input[type=text],.gjcp .apply-field select,.gjcp .apply-field textarea{width:100%;font:inherit;color:inherit;background:#fff;border:1px solid var(--gs-bone-500,#B9AFA3);border-radius:14px;padding:12px 14px;line-height:1.6}
.gjcp .apply-field textarea{min-height:140px;resize:vertical}
.gjcp .apply-field input:focus-visible,.gjcp .apply-field select:focus-visible,.gjcp .apply-field textarea:focus-visible{outline:3px solid var(--gs-electric-blue-300,#96BAE9);outline-offset:1px;border-color:var(--blue)}
.gjcp .apply-choices{display:flex!important;flex-flow:row wrap!important;align-items:center;gap:8px;width:100%;min-width:0}
.gjcp fieldset.apply-field{width:100%;min-inline-size:0;box-sizing:border-box}
.gjcp .wrap.readable:has(>form.apply-card){max-width:980px}
.gjcp .apply-choice{position:relative;display:inline-flex!important;flex:0 0 auto;width:auto!important;margin:0}
.gjcp .apply-choice input{position:absolute;opacity:0;inset:0;cursor:pointer;margin:0}
.gjcp .apply-choice span{display:inline-flex;align-items:center;min-height:44px;padding:8px 14px;border:1px solid var(--gs-bone-500,#B9AFA3);border-radius:999px;font-size:.88rem;white-space:nowrap;font-weight:600;background:#fff;transition:background .15s,border-color .15s,color .15s}
.gjcp .apply-choice input:checked+span{background:var(--blue);border-color:var(--blue);color:#fff}
.gjcp .apply-choice input:focus-visible+span{outline:3px solid var(--gs-electric-blue-300,#96BAE9);outline-offset:2px}
.gjcp .apply-consent{display:flex;gap:12px;align-items:flex-start;padding:16px 18px;border-radius:18px;background:var(--pale,#E9F4FF);font-size:.92rem}
.gjcp .apply-consent input{width:22px;height:22px;margin:2px 0 0;flex:none;accent-color:var(--blue)}
.gjcp .apply-actions{display:flex;flex-wrap:wrap;align-items:center;gap:14px 24px;margin-top:28px}
.gjcp .apply-error{margin:18px 0 0;padding:14px 18px;border-radius:14px;background:#FDDFDC;color:#8a2218;font-weight:600}
.gjcp .apply-note{margin:16px 0 0;font-size:.88rem;color:var(--gs-text-muted,#5F6C7A)}
.gjcp .apply-done{text-align:center}
.gjcp .apply-done .apply-mark{width:72px;height:72px;margin:0 auto 18px;border-radius:50%;display:grid;place-items:center;background:var(--pale,#E9F4FF);color:var(--blue)}
@media(max-width:700px){.gjcp .apply-grid{grid-template-columns:1fr}}
/* ---- tweaks (v2) ---- */
/* Champion & Contributor 紹介ページ: 1行に収める */
.gjcp .subhero-split h1{font-size:clamp(2rem,4.2vw,3.6rem);line-height:1.25;white-space:normal}
/* CHAMPIONS / CONTRIBUTORS の見出しラベルを大きく */
.gjcp .photo{overflow:hidden}
.gjcp .champion .stats{grid-template-columns:repeat(4,minmax(0,1fr))}
.gjcp .champion .stat{min-width:0;padding-inline:8px}
.gjcp .block-t+.headline{margin-top:4px}
.gjcp .motto{margin:8px 0;font-weight:700;color:var(--blue);line-height:1.6}
.gjcp ul.plain{margin:6px 0;padding-left:1.2em;display:grid;gap:4px}
.gjcp ul.qlist{margin:4px 0 10px;font-size:.92rem}
.gjcp .init{margin:12px 0;padding:14px 16px;border:1px solid var(--line);border-radius:14px;background:#fff}
.gjcp .init h3{margin:0 0 8px;font-size:1.02rem}
.gjcp .init dl{margin:0;display:grid;gap:8px}
.gjcp .init dl div{display:grid;grid-template-columns:5.5em 1fr;gap:10px}
.gjcp .init dt{font-weight:700;color:var(--gs-text-muted,#5F6C7A)}
.gjcp .init dd{margin:0}
.gjcp blockquote.voice{margin:10px 0;padding:10px 16px;border-left:4px solid var(--gs-electric-blue-300,#96BAE9);background:var(--pale);border-radius:0 12px 12px 0}
.gjcp blockquote.voice p{margin:0 0 4px}
.gjcp blockquote.voice cite{font-size:.84rem;color:var(--gs-text-muted,#5F6C7A);font-style:normal}
.gjcp .hint-updated{margin-top:18px;font-size:.82rem;color:var(--gs-text-muted,#5F6C7A)}
.gjcp .photo img{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%}
.gjcp .badge{flex:none;min-width:max-content;max-width:none}
.gjcp .badge-dot{flex:none}
.gjcp .contributor-meta{flex-wrap:wrap}
.gjcp .contributor-meta .domain{min-width:0;overflow-wrap:anywhere}
.gjcp .people-head .benefits-kicker{margin:0 0 12px;font-size:clamp(1.4rem,2.6vw,2rem);font-weight:700;letter-spacing:.1em;line-height:1.2}
/* 活動内容ページ: コミュニティ誘導ブロックを大きく */
.gjcp .feature.feature-single h3{font-size:clamp(2rem,4.2vw,3.2rem);line-height:1.25;margin-bottom:.4em}
.gjcp .feature.feature-single p{font-size:clamp(1.05rem,1.8vw,1.3rem);line-height:1.8}
.gjcp .feature.feature-single .pill{min-height:60px;padding:14px 38px;font-size:1.1rem}
"""
leftover = re.findall(r"(?<![\w-])(?:html|body)(?![\w-])\s*[{,]", css)
print("leftover html/body selectors:", leftover)

# ---------- assets ----------
(OUT / "assets").mkdir(exist_ok=True)
(OUT / "assets" / "photos").mkdir(exist_ok=True)
copied = []
for p in sorted((SRC / "assets" / "photos").glob("*")):
    shutil.copy2(p, OUT / "assets" / "photos" / p.name); copied.append(f"assets/photos/{p.name}")
(OUT / "assets" / "people").mkdir(exist_ok=True)
for p in sorted((Path(__file__).resolve().parent / "members").glob("*.jpg")):
    shutil.copy2(p, OUT / "assets" / "people" / p.name); copied.append(f"assets/people/{p.name}")
for n in ("champion-portrait.webp", "gainsight-wordmark-deep-blue.svg", "gainsight-wordmark-white.svg"):
    shutil.copy2(SRC / "assets" / n, OUT / "assets" / n); copied.append(f"assets/{n}")

preloads = "\n".join(f'<link rel="preload" as="image" href="{c}" id="img-{i}" data-asset="{c}">' for i, c in enumerate(copied))

# ---------- content.html ----------
content = f"""<style>
{css}
</style>

{preloads}

<div class="gjcp" id="gjcp-root"></div>

<script type="module" src="app.js"></script>
"""
(OUT / "content.html").write_text(content, encoding="utf-8")

# ---------- pages.js ----------
def js(o): return json.dumps(o, ensure_ascii=False)
(OUT / "pages.js").write_text(
    "// Generated by tools/build.py - do not edit by hand.\n"
    f"export const PAGES = {js(pages)};\n"
    f"export const PROFILE_PAGES = {js(profile_pages)};\n"
    f"export const PROFILES = {js(profiles)};\n", encoding="utf-8")
print("pages:", list(pages), "profiles:", len(profiles), "css KB:", len(css)//1024)
