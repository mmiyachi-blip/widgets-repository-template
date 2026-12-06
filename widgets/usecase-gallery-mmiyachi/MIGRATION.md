# 別のコミュニティへの移管(リポジトリを複製する方法)

> プラットフォームの仕様はオンラインのドキュメントが正です(Developer Studio、コネクタ、Secrets/Variables)。ここでは、このウィジェットの移管手順だけを書きます。

## 1. 書き出す
このリポジトリで次を実行すると、事例サイトに必要なファイルだけを、空のフォルダに書き出します(他のサンプルや他のウィジェットは含みません)。

```bash
bin/export-usecase-site.sh ../usecase-site
```

書き出されるもの: ビルドツール(`bin/build-registry.sh`)、手順書、`widgets/usecase-gallery-mmiyachi/`(ウィジェット・コネクタ定義・入稿画面を含む)、作り直したレジストリ。

## 2. 新しいリポジトリにする
GitHub で、移管先用の空のリポジトリを作り、書き出したフォルダを push します。

```bash
cd ../usecase-site
git init -b main && git add -A && git commit -m "Initial commit: use case site"
git remote add origin <新しいリポジトリのURL>
git push -u origin main
```

別の GitHub 組織に置く場合は、先に、その組織を移管先の Developer Studio に接続しておきます(Integrations → Developer Studio → Sources)。

## 3. 移管先のコミュニティで変えるもの

| 場所 | 何を変えるか |
|---|---|
| `widgets/usecase-gallery-mmiyachi/connectors.json` | APIのホスト(いまは `api2-us-west-2.insided.com`)。`url` と `token_url` の4か所。カテゴリIDは書かない(ウィジェットの設定から渡す) |
| Secrets and Variables(移管先の画面) | Secret `cc_api_client_id` / `cc_api_client_secret`(移管先の Integrations → API で OAuth2 クライアントを作る。Allowed domains はAPIのホスト名)、Variable `cc_moderator_id` |
| ウィジェットの設定(ページに置いたあと) | **Category ID**(事例記事を置くカテゴリのID)、Data source(`connector`)、Detail mode、Submit mode |
| `dist/cases.js` の `AXES` と `AI_TOOLS` | 目的・プロダクトのタグ名の並び。移管先で使うタグ名に合わせる(絞り込みはこの文字列で動く) |
| `dist/cases.js` のサンプル事例 | 不要なら削除(Data source が `connector` なら表示されない) |
| `tools/interview-input.html` | 入稿画面の「カテゴリID」欄に、移管先のIDを入れる(コードの変更は不要) |

ホストを書き換えたら、`./bin/build-registry.sh` を実行して、`connectors_registry.json` も一緒にコミットします。

任意: ウィジェットのフォルダ名・コネクタの permalink に付いている `-mmiyachi` は、名前の区別のためだけのものです。変える場合は、フォルダ名、`connectors.json` の `permalink`、`widget.json` の `list_connector` / `submit_connector` の初期値を、そろえて変えてください。

## 4. 移管先に接続する
移管先の Developer Studio → Sources で、新しいリポジトリと、監視するブランチ(`main`)を接続して、有効にします。ビルドが「完了」になれば、ウィジェットが No-Code Builder の一覧に出て、コネクタが Connectors に出ます。

## 5. 動作確認
1. カテゴリページ(またはカスタムページ)に、ウィジェットを全幅で置く。
2. 設定: Category ID、Data source `connector`、Debug log(一時的に有効)。
3. 一覧に、公開済みの記事が出るか。タグと本文の項目名が合っているか。
4. テスト投稿(AI事例)で、移管先のカテゴリに下書きができるか。
5. 入稿画面の本文を、管理画面に貼って、事例ページとして表示されるか。

## 注意
- 移管元の記事は、自動では移りません。記事の移行は別の作業です。
- Montserrat は、ウィジェット内では読み込めない可能性があります。移管先のテーマを確認してください。
- 投稿用のコネクタの登録先カテゴリは、ウィジェットの設定の Category ID を使います。ブラウザから送られる値のため、悪意のあるユーザーが別のカテゴリに下書きを作れる可能性があります(作られるのは下書きだけで、公開は運営が行います)。
