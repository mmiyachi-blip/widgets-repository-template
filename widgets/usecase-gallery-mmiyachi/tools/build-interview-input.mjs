// 事例記事作成ツール(Artifacts用の単一HTML)を作る。本文の作り方は dist/article-format.js と同じものを埋め込む。
// 担当CSMの一覧は tools/csm-roster.json([{ "name": "氏名", "role": "役職", "photo": "顔写真のURL" }, …])を埋め込む。
//   node tools/build-interview-input.mjs  →  tools/interview-input.html
import { readFileSync, writeFileSync } from 'node:fs'
const dir = new URL('.', import.meta.url)
const fmt = readFileSync(new URL('../dist/article-format.js', dir), 'utf8').replace(/^export /gm, '')
const roster = JSON.stringify(JSON.parse(readFileSync(new URL('csm-roster.json', dir), 'utf8')))
const tpl = readFileSync(new URL('interview-input.template.html', dir), 'utf8')
writeFileSync(
  new URL('interview-input.html', dir),
  tpl.replace('/*__ARTICLE_FORMAT__*/', () => fmt).replace('/*__CSM_ROSTER__*/[]', () => roster.replace(/</g, '\\u003c')),
)
console.log('written tools/interview-input.html')
