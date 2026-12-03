# 開発ガイド

## 必要環境

- Node.js 20.11 以上（`import.meta.dirname` と `node --test` を使用）
- npm

## セットアップ

```bash
npm ci
npm run build
npm test
```

## npm スクリプト

| スクリプト | 内容 |
|---|---|
| `npm run build` | `tsc` で `main/src` → `main/dist` |
| `npm start` | MCP サーバーを stdio で起動（`main/dist/mcp/index.js`） |
| `npm run cli` | CLI を実行（`main/dist/cli/index.js`） |
| `npm run render` | MIDI → WAV（`main/tools/render-wav.mjs`） |
| `npm run dissonance` | 半音衝突・低音域の密集を一覧（`main/tools/check-dissonance.mjs`） |
| `npm run voicing` | コード記号とボイシングの一致を監査（`main/tools/check-voicing.mjs`） |
| `npm run song` | スキル違反を warning 形式で一覧（`main/tools/check-song.mjs`） |
| `npm run example` | サンプルジングル生成（`main/tools/make-jingle.mjs`） |
| `npm test` | ビルドして `node --test`（`main/tests/*.test.mjs` を自動探索） |

## フォルダ規約

```
main/     製品（src / tools / tests / dist）
sample/   サンプル素材
doc/      ドキュメント
```

- 製品コードは `main/src/`、補助ツールは `main/tools/`、テストは `main/tests/`
- ビルド生成物は `main/dist/`（gitignore）
- サンプル素材と生成物は `sample/`（生成物は gitignore）
- 実行時の一時ファイルは `tmp/`、レポートは `reports/`（どちらも gitignore）

## テスト

`node:test` を使い、`main/tests/*.test.mjs` に置きます。

| ファイル | 対象 |
|---|---|
| `create-midi.test.mjs` | `create_midi` の ppq と入力検証 |
| `handler-behaviors.test.mjs` | タイムライン、オーバーラップ、レガートなど |
| `mcp-e2e.test.mjs` | ビルド済み MCP サーバーを stdio で起動して一連の操作 |
| `cli.test.mjs` | CLI の create / inspect / validate と MCP との一致 |
| `render-wav.test.mjs` | WAV 出力のヘッダ・長さ・音量 |
| `dissonance-check.test.mjs` | 半音衝突・低音域の密集の検出 |
| `voicing-check.test.mjs` | コード記号とボイシングの一致の監査 |
| `song-lint.test.mjs` | 旋律・和声・編成のスキル違反の検出 |
| `review-findings.test.mjs` | レビューで見つかった不具合の回帰テスト |
| `codex-findings.test.mjs` | Codex レビュー指摘の回帰テスト |

テストは**ビルド済みの `main/dist` と `main/tools` を起動して**検証します。
`npm test` はビルドを含むため、`dist` が古いままテストが通ることはありません。

## レビュー運用

`master` には ruleset `master-review-gate` が有効です。

- PR 必須（直 push 不可）
- `CodeRabbit` のステータスチェック必須
- force push / ブランチ削除は禁止

手順:

1. ブランチを切る
2. 実装・テスト
3. PR を作成
4. `gh pr checks <n>` で CodeRabbit の完了を待つ
5. 必要なら `@codex review` をコメントして追加レビューを受ける
6. 指摘を修正し、再レビュー
7. `gh pr merge <n> --merge --delete-branch`
8. `git pull --ff-only` → `npm ci && npm test && npm audit`

## コーディングの注意

- `@tonejs/midi` のヘッダーは派生値 `time` が必須。テンポを代入したら
  `safeUpdateHeader()`（= `header.update()`）を呼ぶ
- 保存経路は `encodeMidi()` を使う。`midi.toArray()` は CC127 とピッチベンドで壊れる
- 秒指定の長さは開始と終了の両方を tick に変換して差を取る
- パスを扱うときは `MidiRepository.resolveProjectPath()` を通す（symlink も検査される）
