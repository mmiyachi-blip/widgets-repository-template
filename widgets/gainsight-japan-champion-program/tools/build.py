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
/* floating translucent side menu */
.gjcp-side{position:fixed;left:14px;top:50%;z-index:20;transform:translate(-14px,-50%);opacity:0;pointer-events:none;transition:opacity .35s ease,transform .35s ease}
.gjcp-side.is-visible{opacity:1;pointer-events:auto;transform:translate(0,-50%)}
.gjcp-side ul{list-style:none;margin:0;padding:8px;display:grid;gap:4px;border-radius:26px;background:rgba(255,255,255,.58);border:1px solid rgba(255,255,255,.75);box-shadow:0 10px 34px rgba(13,37,56,.14),inset 0 1px 0 rgba(255,255,255,.8);-webkit-backdrop-filter:blur(16px) saturate(1.5);backdrop-filter:blur(16px) saturate(1.5)}
.gjcp-side a{display:flex;align-items:center;gap:10px;min-height:44px;padding:8px 12px;border-radius:18px;color:var(--ink,#0D2538);font-size:.82rem;font-weight:600;line-height:1.3;text-decoration:none;white-space:nowrap;transition:background .2s,color .2s}
.gjcp-side a:hover{background:rgba(36,104,237,.1)}
.gjcp-side a[aria-current="page"]{background:rgba(36,104,237,.16);color:var(--blue,#2468ED)}
.gjcp-side-icon{width:22px;height:22px;flex:none}
.gjcp-side-short{display:none}
/* narrower screens: icon rail that expands on hover / focus */
@media(max-width:1599px) and (min-width:761px){
  .gjcp-side-label{max-width:0;overflow:hidden;opacity:0;transition:max-width .3s ease,opacity .2s ease}
  .gjcp-side:hover .gjcp-side-label,.gjcp-side:focus-within .gjcp-side-label{max-width:180px;opacity:1}
  .gjcp-side a{gap:0}
  .gjcp-side:hover a,.gjcp-side:focus-within a{gap:10px}
}
/* phones: bottom floating bar */
@media(max-width:760px){
  .gjcp-side{left:50%;top:auto;bottom:12px;width:min(440px,calc(100% - 20px));transform:translate(-50%,24px)}
  .gjcp-side.is-visible{transform:translate(-50%,0)}
  .gjcp-side ul{grid-auto-flow:column;grid-auto-columns:1fr;gap:2px;padding:6px;border-radius:24px}
  .gjcp-side a{flex-direction:column;gap:2px;padding:6px 2px;min-height:50px;font-size:.66rem;border-radius:18px;text-align:center}
  .gjcp-side-icon{width:20px;height:20px}
  .gjcp-side-label{display:none}
  .gjcp-side-short{display:block}
  .gjcp [data-anchor-target]{scroll-margin-top:20px}
  .gjcp footer{padding-bottom:84px}
}
@media(prefers-reduced-motion:reduce){.gjcp-side,.gjcp-side-label{transition:none}}
.gjcp-page[hidden]{display:none}
link[rel="preload"]{display:none}
"""
leftover = re.findall(r"(?<![\w-])(?:html|body)(?![\w-])\s*[{,]", css)
print("leftover html/body selectors:", leftover)

# ---------- assets ----------
(OUT / "assets").mkdir(exist_ok=True)
(OUT / "assets" / "photos").mkdir(exist_ok=True)
copied = []
for p in sorted((SRC / "assets" / "photos").glob("*")):
    shutil.copy2(p, OUT / "assets" / "photos" / p.name); copied.append(f"assets/photos/{p.name}")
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
