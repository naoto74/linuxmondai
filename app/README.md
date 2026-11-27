# Linux Cards

Linuxコマンドの暗記・復習用Webアプリです。React / TypeScript / Viteを使い、サーバーなしでGitHub Pagesに公開できます。

## 起動と公開

```sh
npm ci
npm run dev
npm run build
```

`main` ブランチへのpushで GitHub Actions が `app/dist` をGitHub Pagesにデプロイします。アプリ内ルーティングは使わず、相対アセットパス (`base: './'`) を使うため、リポジトリ名のサブパスで動作します。

## 学習データとFSRS

- 問題定義は `src/cards.ts`、FSRS状態・レビュー履歴・設定は `src/storage.ts` のIndexedDBに分離しています。
- `ts-fsrs` v6の `DefaultScheduler({ version: 'FSRS-7' })` を使用します。評価後のカード状態と復習期限はFSRS APIの戻り値をそのまま保存します。
- JSONバックアップはカード定義、状態、履歴、設定を含み、復元時は日付フィールドをDateとして戻します。
- Service Workerがアプリシェルと同一オリジンのアセットをキャッシュします。学習データはブラウザー内に残るため、ネット接続なしでも利用できます。

## 資料分析とカード作成

添付の8画像をすべて確認しました。1.jpgの目次では、1 基本コマンド1、2 正規表現とパイプ、3 基本コマンド2、4 viコマンド、5 管理者コマンド、6 ユーザ権限とアクセス権、7 プロセス管理、8 ファイル管理、9 付録・便利コマンドの順です。目標の指定に従い1〜7を対象、8〜9を除外しました。

第1〜7章から63枚を作成し、カードごとに `id / category / subcategory / question / answer / explanation / example / tags / sourceImage / sourceDescription` を持たせています。コマンド記法と説明は写真の表を要約・言い換えています。出典番号は元写真のファイル名です。写真が端で切れているviコマンドの下部など、不確実な行はカードにしていません。Linuxディストリビューション差がありうる説明は資料に書かれた範囲に限定しています。

カテゴリ構成:

| カテゴリ | 参照画像 |
| --- | --- |
| 基本コマンド1 | 1〜3.jpg |
| 正規表現とパイプ | 3.jpg |
| 基本コマンド2 | 4.jpg |
| viコマンド | 5.jpg |
| 管理者コマンド | 5〜7.jpg |
| ユーザ権限とアクセス権 | 7.jpg |
| プロセス管理 | 8.jpg |

出典画像と目標文書は親フォルダーの `.gitignore` でGit追跡対象から除外し、Pagesへ公開しないようにしています。
