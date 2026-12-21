// Test stub for '@gainsight-hub/sdk' (harness only). ?user=1 -> logged in, ?fail=1 -> apply connector rejects, ?articles=1 -> member article list returns test articles.
const q = new URLSearchParams(location.search)
const img = (n) => `${location.origin}/dist/assets/people/${n}.jpg`
const art = (lvl, name, photo, dom) => ({
  publicId: name.length * 7,
  title: `${name}｜Gainsight Japan ${lvl}`,
  content: `${photo ? `<p><img src="${img(photo)}" alt=""></p>` : '<p><span style="color:#2468ED">【顔写真をここに貼り付けてください(この記事の最初の画像が…)】</span></p>'}<h2>プロフィール</h2><ul><li>区分：${lvl}${lvl === 'Champion' ? '（2026年度 認定）' : ''}</li><li>会社：Gainsight</li><li>部署：Customer Success</li><li>役職：マネージャー</li><li>専門領域：${dom}</li></ul><h2>ひとこと</h2><p>テスト用の紹介文です。</p><p>「テストの信条」</p><h2>経歴</h2><p>経歴の段落1。</p><p>経歴の段落2。</p><h2>代表的な成果</h2><p>テストの成果</p><h2>代表的な取り組み</h2><h3>取り組みA</h3><ul><li>背景：背景A</li><li>取り組み：取り組みA</li><li>結果：結果A</li></ul>${lvl === 'Champion' ? '<h2>アウトプットの実績</h2><ul><li>登壇：6回</li><li>事例掲載：3本</li></ul>' : ''}<h2>活動のハイライト</h2><ul><li>2026　分科会で登壇</li></ul><h2>今挑戦していること</h2><p>整備中です。</p><h2>みなさんへ一言</h2><p>声をかけてください。</p><h2>相談できること</h2><ul><li>設計</li><li>運用</li></ul>`,
})
export const web = { Context: { async User() { return q.get('user') ? { userId: 101, username: 'tester' } : { userId: null, username: 'guest' } } } }
export const connectors = {
  async execute(o) {
    window.__lastExec = o
    if (!q.get('articles')) throw new Error('no articles')
    return { data: [art('Champion', 'Test Champion', 'wakui', 'CS Strategy & Leadership'), art('Contributor', 'Test Contributor', '', 'RevOps & CS Ops'), { publicId: 1, title: 'お知らせ', content: '<p>別の記事</p>' }] }
  },
  composite: { async execute(o) { window.__lastCall = o; await new Promise(r => setTimeout(r, 500)); if (q.get('fail')) throw new Error('boom'); return { ok: true } } },
}
