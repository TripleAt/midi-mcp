# midi-mcp ドキュメント

MIDI ファイルを編集・生成する MCP サーバーと CLI のドキュメントです。

## 目次

| ドキュメント | 内容 |
|---|---|
| [architecture.md](architecture.md) | 構成、セッション管理、保存・復元、MIDI エンコードの方針 |
| [tools.md](tools.md) | MCP ツール 36 個のリファレンス |
| [cli.md](cli.md) | `midi-cli` のコマンドと使い方 |
| [development.md](development.md) | セットアップ、ビルド、テスト、レビュー運用、フォルダ規約 |
| [samples.md](samples.md) | サンプル素材と WAV 書き出し |

作曲のためのスキルは [../skills/README.md](../skills/README.md) にあります。

## 30秒でわかる全体像

```
MCP クライアント ──stdio──> main/dist/mcp/index.js ──┐
                                                      ├─> main/src/core/（MIDI の実処理）
ターミナル ──> main/dist/cli/index.js ───────────────┘
```

- サーバーは MIDI を**メモリ上のセッション**として保持し、`midiId` で操作する
- 編集は即時にはファイルへ書かれない。`commit` / `save_as` で保存する
- すべてのパスは**プロジェクトルート**（既定はサーバー/CLI のカレントディレクトリ）基準
- 保存時の MIDI 書き出しは自前エンコーダ（`midi-file` ベース）で、CC127 やピッチベンドも欠落しない

## すぐ試す

```bash
npm ci
npm run build

# MCP サーバー
node main/dist/mcp/index.js

# CLI
node main/dist/cli/index.js create --composition song.json --output song.mid
node main/dist/cli/index.js validate song.mid

# MIDI -> WAV
node main/tools/render-wav.mjs song.mid song.wav
```
