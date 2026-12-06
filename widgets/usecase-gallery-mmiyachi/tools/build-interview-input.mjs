// 入力画面(Artifacts用の単一HTML)を作る。本文の作り方は dist/article-format.js と同じものを埋め込む。
//   node tools/build-interview-input.mjs  →  tools/interview-input.html
import { readFileSync, writeFileSync } from 'node:fs'
const dir = new URL('.', import.meta.url)
const fmt = readFileSync(new URL('../dist/article-format.js', dir), 'utf8').replace(/^export /gm, '')
const tpl = readFileSync(new URL('interview-input.template.html', dir), 'utf8')
writeFileSync(new URL('interview-input.html', dir), tpl.replace('/*__ARTICLE_FORMAT__*/', () => fmt))
console.log('written tools/interview-input.html')
