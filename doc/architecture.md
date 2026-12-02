# アーキテクチャ

## レイヤ構成

```
main/
  src/
    core/      MIDI の実処理（MCP にも CLI にも依存しない）
      midi-repo.ts      セッションとバックアップの保持、パス解決
      midi-handlers.ts  ツール実装の本体（各操作）
      midi-encode.ts    MIDI ファイル書き出し（midi-file ベース）
      midi-utils.ts     時間変換、フィルタ、スケール、検証
      tool-schemas.ts   zod スキーマ
    mcp/       MCP サーバー
      index.ts          stdio トランスポートと起動
      tools.ts          ツール登録（名前・説明・入力スキーマ）
    cli/       CLI
      index.ts          引数解析とディスパッチ
      commands.ts       create / inspect / validate
  tools/       ビルドしない補助ツール（WAV レンダラー、サンプル生成）
  tests/       node:test
sample/        サンプル素材
```

`core` は純粋な処理、`mcp` と `cli` は入口だけを持つ。CLI は MCP と同じ
`createMidiHandlers()` を呼ぶため、両者の結果は一致する。

## セッション

`open_midi` は次のようなエントリをメモリに作る（`create_midi` はファイルを書くだけで
セッションは作らない。編集を続けるには `open_midi` で開く）。

| フィールド | 意味 |
|---|---|
| `midiId` | セッション ID |
| `midi` | `@tonejs/midi` の `Midi` インスタンス |
| `path` | 保存先（絶対パス） |
| `dirty` | 編集されたか |
| `savedBytes` | 最後に読んだ/書いたバイト列 |

- プロジェクトは `default` のみで、ルートはプロセス起動時のカレントディレクトリ
- パスは `path.resolve` したうえで**ルート外に出ていないか**を検証する
- 検証は `realpath` でシンボリックリンクを解決した後にも行うため、
  ルート内のリンクから外を読み書きすることはできない

## 保存と復元

| 操作 | 挙動 |
|---|---|
| `commit` | 現在の内容をエンコードし、`savedBytes` と**バイト比較**。同じなら `noop`、違えば書き込む |
| `save_as` | 別パスに書き込み、以後の保存先をそのパスへ付け替える |
| `backup` | 現在の内容をメモリに退避（ファイルは書かない） |
| `restore` | バックアップから新しい `midiId` を作る（未保存扱い） |
| `revert` | セッションを最後のバックアップへ戻し、未保存扱いにする |

`dirty` フラグだけに頼ると「revert したのに commit が noop になる」ため、
保存判定は必ずバイト比較で行う。

## 時間表現

- `ppq`（tick 分解能）と tick が基本。`to_ticks` / `to_bbt` で BBT・拍・秒と相互変換する
- 秒指定の音符は、**開始秒と終了秒をそれぞれ tick に変換して差を取る**。
  途中でテンポが変わっても長さが伸びない
- `duration` は整数なら tick、`time` 併用または小数なら秒として扱う

## MIDI 書き出し

`@tonejs/midi` のエンコーダは CC 127 を落とし、ピッチベンドを 14bit に
スケールしないため、`midi-encode.ts` でイベント列を自前で組み立てている。

- CC は 0–127 をすべて出力（値は 0–127 に量子化）
- ピッチベンドは `value * 8192` を `[-8192, 8191]` にクランプして出力
- コンダクターの End of Track は**最終イベントの tick** に置く
- `header.keySignatures` と `header.meta`（marker / lyrics / cuePoint / text）も出力
- 保存前に同音・同チャンネルの重複ノートを整理する（SMF では重複を表現できないため）

## 既知の制約

- 同じ音高・同じチャンネルのノートが重なると、SMF 上は note-off の対応が
  曖昧になる。保存時は**先に始まるノートの終端を、後続ノートの開始位置へ
  切り詰める**（開始 tick が同じ重複は削除する）
- `@tonejs/midi` の `header.tempos` は派生値 `time` が無いと秒変換で無限ループ
  する。ヘッダーを組み立てたら必ず `update()` を通す

## セキュリティ

- すべてのパスはプロジェクトルート配下に制限（`Path escapes project root`）
- シンボリックリンク/junction を解決してから再検証
- `notes_file` もインライン入力と同じ zod スキーマで検証する
