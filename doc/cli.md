# CLI (`midi-cli`)

MCP を介さず、同じ `core` の処理を直接呼ぶコマンドラインです。

```bash
npm run build
node main/dist/cli/index.js <command> [options]
```

`package.json` の `bin` に `midi-cli` を登録しているので、`npm link` すれば
`midi-cli` としても実行できます。

## コマンド

### create

コンポジション JSON から MIDI を生成します。

```bash
node main/dist/cli/index.js create --composition song.json --output song.mid
```

| オプション | 必須 | 説明 |
|---|---|---|
| `--composition` | ✔ | コンポジション JSON（`create_midi` の `composition` と同じ形式） |
| `--output` | ✔ | 出力する MIDI のパス（プロジェクトルート基準） |
| `--project` | | プロジェクトルート（既定: カレントディレクトリ） |

出力は `{"filePath":"..."}` の JSON です。

### inspect

MIDI のタイムラインとトラックを表示します。

```bash
node main/dist/cli/index.js inspect song.mid
```

```json
{
  "path": "...",
  "ppq": 480,
  "tempos": [{ "ticks": 0, "bpm": 120 }],
  "timeSignatures": [{ "ticks": 0, "timeSignature": [4, 4] }],
  "tracks": [{ "trackId": 0, "name": "Lead", "noteCount": 3 }]
}
```

### validate

問題点を JSON で出力します。**問題があれば終了コード 1**。

```bash
node main/dist/cli/index.js validate song.mid
```

```json
[]
```

## 共通オプション

- `--project <dir>` … パス解決の基準ディレクトリ。指定するとそのディレクトリへ移動してから実行
- `--help` / `-h` … 使い方を表示

## 終了コード

| コード | 意味 |
|---|---|
| 0 | 成功 |
| 1 | エラー（引数不足、ファイル不在、`validate` の問題検出など） |

## MCP との関係

CLI と MCP は同じ `createMidiHandlers()` を呼ぶため、同じコンポジションからは
**同一バイトの MIDI** が生成されます（テストで検証済み）。
