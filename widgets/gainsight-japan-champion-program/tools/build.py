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
/* top-right translucent menu (static, scrolls with the page) */
.gjcp-menubar{position:relative;z-index:5;height:0;display:flex;justify-content:flex-end;pointer-events:none}
.gjcp-menu{margin-top:16px;pointer-events:auto}
.gjcp-menu ul{list-style:none;margin:0;padding:6px;display:flex;gap:2px;border-radius:999px;background:rgba(255,255,255,.58);border:1px solid rgba(255,255,255,.75);box-shadow:0 8px 28px rgba(13,37,56,.13),inset 0 1px 0 rgba(255,255,255,.8);-webkit-backdrop-filter:blur(16px) saturate(1.5);backdrop-filter:blur(16px) saturate(1.5)}
.gjcp-menu a{display:flex;align-items:center;gap:8px;min-height:40px;padding:6px 16px;border-radius:999px;color:var(--ink,#0D2538);font-size:.84rem;font-weight:600;line-height:1.3;text-decoration:none;white-space:nowrap;transition:background .2s,color .2s}
.gjcp-menu a:hover{background:rgba(36,104,237,.1)}
.gjcp-menu a[aria-current="page"]{background:rgba(36,104,237,.16);color:var(--blue,#2468ED)}
.gjcp-menu-icon{width:18px;height:18px;flex:none}
.gjcp-menu-short{display:none}
@media(max-width:1000px) and (min-width:761px){
  .gjcp-menu a{padding:6px 11px;font-size:.8rem}
  .gjcp-menu-icon{display:none}
}
/* phones: menu sits in the flow right under the breadcrumb */
@media(max-width:760px){
  .gjcp-menubar{height:auto;display:block;padding:12px 0 0;background:linear-gradient(#fff,#fff0)}
  .gjcp-menu{margin:0}
  .gjcp-menu ul{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:2px;padding:5px;border-radius:22px;background:rgba(233,244,255,.9)}
  .gjcp-menu a{flex-direction:column;gap:2px;padding:6px 2px;min-height:50px;font-size:.68rem;border-radius:17px;text-align:center}
  .gjcp-menu-icon{display:block;width:20px;height:20px}
  .gjcp-menu-label{display:none}
  .gjcp-menu-short{display:block}
}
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
