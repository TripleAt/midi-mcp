# MIDI MCP Server

stdio 上で動作する MCP (Model Context Protocol) サーバーとして MIDI ファイル操作ユーティリティを提供します。

## ドキュメント
詳細は [`doc/`](doc/README.md) にあります:

- [architecture.md](doc/architecture.md) — 構成、セッション、保存・復元、MIDI エンコード
- [tools.md](doc/tools.md) — MCP ツール 36 個のリファレンス
- [cli.md](doc/cli.md) — `midi-cli` の使い方
- [development.md](doc/development.md) — ビルド、テスト、レビュー運用、フォルダ規約
- [samples.md](doc/samples.md) — サンプル素材と WAV 書き出し

## スキル
作曲スキルは [`skills/`](skills/README.md) にあります（旋律、和声、リズム、対位法、
構成、編成、MIDI 制作、ケルト／ファンクのスタイル別）。

## 概要
- パス指定で MIDI ファイルを開く / 編集 / 保存
- トラック、イベント、テンポ / 拍子マップの取得
- 変換の適用（クオンタイズ、ヒューマナイズ、トランスポーズ、スケール制約など）
- JSON コンポジションから MIDI を生成
- バリデーションレポートの出力

## インストール
```bash
npm install
```

## ビルド
```bash
npm run build
```

## 起動（stdio MCP サーバー）
```bash
node main/dist/mcp/index.js
```

## 実行（CLI、MCP なし）
同じコア処理を CLI からも使えます:
```bash
node main/dist/cli/index.js create --composition song.json --output song.mid
node main/dist/cli/index.js inspect song.mid
node main/dist/cli/index.js validate song.mid
```
- `create` の composition は `create_midi` ツールと同じ形式
- `--project <dir>` でプロジェクトルートを指定（既定: カレントディレクトリ）
- `validate` は問題があると終了コード 1

## ディレクトリ構成
- `main/src/core/` 共通の MIDI ロジック（リポジトリ、ハンドラ、スキーマ、ユーティリティ）
- `main/src/mcp/` MCP サーバーのエントリとツール登録
- `main/src/cli/` CLI のエントリとコマンド
- `main/tools/` 製品に付属する補助ツール（WAV レンダラー、不協和チェック、サンプル生成）。ビルド対象外
- `main/tests/` node:test のテスト
- `sample/` サンプル素材（パッケージには含めない）
- `doc/` 詳細ドキュメント
- `skills/` 作曲スキル（1 スキル = 1 ディレクトリ、Unity 形式の `SKILL.md`）

## WAV 書き出し
`main/tools/render-wav.mjs` は MIDI をステレオ 16bit WAV に変換します（内蔵の簡易シンセ:
プラック / ベース / フルート / ブラス / リード / パッド / ドラム）。音声ライブラリも
外部バイナリも不要です:
```bash
node main/tools/render-wav.mjs song.mid song.wav
```
MP3 変換は意図的に含めていません（LGPL のエンコーダを依存に加えないため）。

## 不協和チェック
`main/tools/check-dissonance.mjs` は、トラック間で 8 分以上重なる半音・短 9 度と、
低音域の密集を書き出し前に列挙します（下の音が C3 未満の短 9 度は対象外）:
```bash
node main/tools/check-dissonance.mjs song.mid
```
既定では検出結果のみでは失敗しません（終了コード 0）。`--strict` で 1 件でもあれば
exit 1、引数エラーや読み込み失敗は exit 2、`--json` で機械可読な出力になります。

`main/tools/check-voicing.mjs` は、コード進行 JSON の各記号が要求する音
（root / 3度 / 記号が名乗る 7th・9th、スラッシュのベース）が実際のボイシングに
入っているかを監査します。

```bash
node main/tools/check-voicing.mjs chart.json
```

`main/tools/check-song.mjs` は、旋律のフレーズ、保持音、記号とボイシング、音程、
編成のルールをまとめて検査し、コンパイラの警告のように出します（自動修正はしません）。

```bash
node main/tools/check-song.mjs song.mid --chart song-chart.json
```

## クイックスタート
1. サーバーを起動: `node main/dist/mcp/index.js`
2. MCP クライアントから `open_midi`, `get_tracks`, `insert_notes`, `commit` などを呼び出す

## ツール概要
このサーバーは、メモリ上の MIDI セッションに対して MCP ツールを公開します。典型的な流れ:
1. `open_midi` → `midiId` を取得
2. `get_tracks` → `trackId` を選択
3. `insert_notes`, `insert_events`, `quantize` などで編集
4. `commit` または `save_as`

## insert_notes
Signature (TypeScript-ish):
```ts
insert_notes({
  midiId: string,
  trackId: number,
  notes?: Array<{
    midi?: number,
    noteNumber?: number,
    ticks?: number,
    time?: number,
    durationTicks?: number,
    duration?: number,
    durationSeconds?: number,
    velocity?: number
  }>,
  notes_file?: string
})
```

Rules:
- `notes` または `notes_file` のどちらか必須（両方指定も可）
- `midi` と `noteNumber` はどちらか一方のみ
- `ticks` か `time` のどちらか必須
- `durationTicks` / `duration` / `durationSeconds` のいずれか必須

Notes on time fields:
- `ticks` / `durationTicks` を推奨（明確・安全）
- `time` / `durationSeconds` は秒指定として処理
- `duration` は `time` がある場合や小数の場合は秒として解釈

Large payloads:
- 大量ノートは `notes_file` を推奨（MCP のメッセージサイズ制限回避）
- `notes_file` はプロジェクトルートからの相対パス

Small examples:
```json
{"midiId":"midi_123","trackId":0,"notes":[{"noteNumber":60,"ticks":0,"durationTicks":240}]}
```
```json
{"midiId":"midi_123","trackId":0,"notes_file":"jingles/bass_30s.json"}
```

## insert_events
Signature (TypeScript-ish):
```ts
insert_events({
  midiId: string,
  trackId: number,
  events?: Array<
    | { type: "note", midi?: number, noteNumber?: number, ticks: number, durationTicks?: number, duration?: number, velocity?: number }
    | { type: "cc", number: number, value: number, ticks: number }
    | { type: "pitchbend", value: number, ticks: number }
  >,
  notes?: Array<{ midi?: number, noteNumber?: number, ticks: number, durationTicks?: number, duration?: number, velocity?: number }>,
  cc?: Array<{ number: number, value: number, ticks: number }>,
  pitchbends?: Array<{ value: number, ticks: number }>,
})
```

Rules:
- `events`, `notes`, `cc`, `pitchbends` のいずれかは必須
- `events` とショートカット配列は併用可能（マージされます）

Small examples:
```json
{"midiId":"midi_123","trackId":0,"events":[{"type":"note","noteNumber":60,"ticks":0,"duration":240}]}
```
```json
{"midiId":"midi_123","trackId":0,"notes":[{"midi":60,"ticks":0,"durationTicks":240}],"cc":[{"number":64,"value":1,"ticks":0}]}
```

## 使用ライブラリ
- @modelcontextprotocol/sdk (MCP server/transport)
- @tonejs/midi (MIDI read/write + manipulation)
- zod (input validation)

## 注意事項
- パスは登録されたプロジェクトルートからの相対パスとして解決されます。
- `open_midi`, `get_tracks`, `quantize` などのツールを提供します。

## ライセンスと利用上の注意
- このリポジトリにはライセンスファイルは同梱していません（明示的な許諾がないため、実質的に All rights reserved 相当の扱いになります）。
- もし公開・紹介する場合は、作者へのリンクを貼っていただけると嬉しいです: `https://x.com/OrotiYamatano`
- 依存ライブラリにはそれぞれのライセンスが適用されます。配布・公開時は各ライブラリのライセンス条項を確認してください。
- MIDI ファイルや音源、楽曲の権利は別途管理されます。第三者のコンテンツを扱う場合は、権利と利用許諾に注意してください。

## Samples
- Studio Oneで書き出したWAV: [orchestral_jingle_10s.wav](sample/orchestral_jingle_10s.wav)
- 生成プロンプト: 「オーケストラのジングル10秒」

<audio controls src="sample/orchestral_jingle_10s.wav"></audio>
