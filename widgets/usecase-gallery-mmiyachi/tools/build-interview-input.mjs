// 事例記事作成ツール(Artifacts用の単一HTML)を作る。
//   ・本文の作り方は dist/article-format.js と同じものを埋め込む。
//   ・「ウィジェット表示のプレビュー」用に、実際のウィジェット(dist/app.js・cases.js・article-format.js・content.html)を、そのまま埋め込む。
//   ・担当CSMの一覧は tools/csm-roster.json([{ "name": "氏名", "role": "役職", "photo": "顔写真のURL" }, …])を埋め込む。
//   node tools/build-interview-input.mjs  →  tools/interview-input.html
import { readFileSync, writeFileSync } from 'node:fs'
const dir = new URL('.', import.meta.url)
const read = (p) => readFileSync(new URL(p, dir), 'utf8')
const fmt = read('../dist/article-format.js').replace(/^export /gm, '')
const roster = JSON.stringify(JSON.parse(read('csm-roster.json')))
const tpl = read('interview-input.template.html')

// ウィジェットの ES モジュールを、1つのスクリプト(関数で包んだもの)にまとめる
const mod = (src) => {
  const names = []
  const code = src
    .replace(/^import [^\n]*\n/gm, '')
    .replace(/^export (async function|function|const|let) ([A-Za-z0-9_$]+)/gm, (_, k, n) => (names.push(n), `${k} ${n}`))
  return { code, names }
}
const cases = mod(read('../dist/cases.js')), af = mod(read('../dist/article-format.js')), app = mod(read('../dist/app.js'))
const bundle = `const UCW=(()=>{
const __fmt=(()=>{${af.code}\nreturn {${af.names.join(',')}}})();
const __cases=((FEATURES)=>{${cases.code}\nreturn {${cases.names.join(',')}}})(__fmt.FEATURES);
return (()=>{const {AXES,AI_TOOLS,AI_KINDS}=__cases;const {INTERVIEW_TAG,parseInterviewArticle,sanitizeHtml,FEATURE_GROUPS,FEATURE_GROUP_OF,canonicalFeature}=__fmt;const web=undefined,connectors={};
${app.code}\nreturn {mount,articleToCase}})()})();`
const widgetHtml = read('../dist/content.html').replace(/<script[\s\S]*?<\/script>/g, '')
const safe = (s) => s.replace(/<\/script/gi, '<\\/script')

writeFileSync(
  new URL('interview-input.html', dir),
  tpl
    .replace('/*__ARTICLE_FORMAT__*/', () => fmt)
    .replace('/*__WIDGET_BUNDLE__*/', () => safe(bundle))
    .replace('/*__WIDGET_HTML__*/""', () => JSON.stringify(widgetHtml).replace(/</g, '\\u003c'))
    .replace('/*__CSM_ROSTER__*/[]', () => roster.replace(/</g, '\\u003c')),
)
console.log('written tools/interview-input.html')
