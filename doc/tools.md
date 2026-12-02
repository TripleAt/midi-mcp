# MCP ツールリファレンス

`main/src/mcp/tools.ts` に登録されている 36 個のツールです。
`midiId` は `open_midi` が返すセッション ID です（`create_midi` はセッションを作りません）。

## 共通の引数

| 名前 | 型 | 説明 |
|---|---|---|
| `midiId` | string | 対象セッション |
| `trackId` | integer | トラック番号（0 始まり） |
| `range` | `{startTicks?, endTicks?}` | 対象 tick 範囲（`endTicks` は排他） |
| `filter` | `{types?, noteNumbers?, ccNumbers?, channels?}` | 対象イベントの絞り込み |

## プロジェクト・ファイル

| ツール | 説明 |
|---|---|
| `list_projects` | 利用可能なプロジェクト一覧 `() -> [{id, path}]` |
| `open_midi` | 相対パスで開く `({projectId, relativePath}) -> {midiId, path}` |
| `close_midi` | セッションを閉じる `({midiId}) -> ok`（未知の ID はエラー） |
| `save_as` | 別パスへ保存し、以後の保存先を切り替える `({midiId, projectId?, relativePath}) -> {midiId, path}` |
| `commit` | 元のパスへ保存 `({midiId}) -> ok\|noop`（内容が同じなら `noop`） |
| `backup` | バックアップを作る `({midiId}) -> {backupId}` |
| `restore` | バックアップから復元 `({backupId}) -> {midiId}` |
| `revert` | 最後のバックアップへ戻す `({midiId}) -> ok` |

## タイムライン

| ツール | 説明 |
|---|---|
| `get_timeline` | `{ppq, tempos, timeSignatures}` を取得 |
| `to_ticks` | `bbt` / `quarterNotes` / `seconds` のいずれかから tick へ |
| `to_bbt` | tick から `{bar, beat, tick}` へ |
| `set_timeline` | テンポ・拍子を設定。**指定した tick 以外の既存エントリは保持**（アップサート） |

```json
{"midiId":"midi_123","changes":[{"type":"tempo","ticks":1920,"bpm":90}]}
```

## トラック

| ツール | 説明 |
|---|---|
| `get_tracks` | `[{trackId, name, channel, instrument, instrumentName, noteCount}]` |
| `add_track` | トラック追加 `({midiId, name?, channel?, instrument?}) -> {trackId}` |
| `remove_track` | トラック削除 `({midiId, trackId}) -> ok` |
| `set_track_props` | 名前・チャンネル・音色の変更 |

## イベント

| ツール | 説明 |
|---|---|
| `get_events` | 範囲・フィルタ・ページング付き取得 `-> {total, nextOffset, events}` |
| `get_all_events` | ページングなしで全件取得 |
| `insert_events` | `events` / `notes` / `cc` / `pitchbends` をまとめて挿入（上級者向け） |
| `insert_notes` | ノート挿入。`notes` か `notes_file`（JSON）を指定 |
| `insert_controllers` | CC とピッチベンドを挿入 |
| `remove_events` | ノート・CC・ピッチベンドをまとめて削除 |
| `remove_notes` | ノートだけ削除 |
| `remove_controllers` | CC とピッチベンドだけ削除 |
| `copy_events` | トラック間コピー `({srcTrackId, dstTrackId, deltaTicks})` |

### insert_notes の入力規則

- `midi` か `noteNumber` の**どちらか一方**
- `ticks` か `time` のどちらか
- `durationTicks` / `duration` / `durationSeconds` のどれか 1 つ
- 整数の `duration` は tick、`time` 併用または小数なら秒
- 大量のノートは `notes_file` を使う（プロジェクトルートからの相対パス）

## 編集

| ツール | 説明 |
|---|---|
| `quantize` | `grid`（`"1/8"` など）へクオンタイズ。`strength` / `swing` 対応 |
| `humanize` | タイミング（ms）とベロシティを揺らす |
| `transpose` | 半音単位の移調（0–127 にクランプ） |
| `constrain_to_scale` | `key` / `scale` に寄せる。`strategy`: `nearest` \| `up` \| `down` |
| `fix_overlaps` | 同音の重なりを `trim`（切り詰め）または `remove`（削除） |
| `legato` | 次の発音まで伸ばす。同時発音（和音）は同じ長さで揃える |
| `trim_notes` | `minDuration` 未満のノートを削除 |

## 検証・出力

| ツール | 説明 |
|---|---|
| `validate` | 負の tick、範囲外の値などを検査 `-> issues[]`。同音の重なりは検査しない（保存時に自動で整理される） |
| `diff` | 2 つのセッションをイベント内容で比較 `-> {tracksA, tracksB, notesA, notesB, eventsA, eventsB, added, removed, identical}` |
| `export_report` | 検証結果を `reports/` に出力 `({format: "json"\|"txt"})` |
| `create_midi` | コンポジションから MIDI を生成 `({projectId?, composition?, composition_file?, outputPath}) -> {filePath}`。**ファイルを書くだけでセッションは作らない**。続けて編集するには `open_midi` で開く |

`diff` は件数ではなくイベントの内容（音高・tick・長さ・ベロシティ・CC 値・
ピッチベンド）を比較するため、同数でも変更を検出できる。

## エラーの返し方

ツールの失敗は `isError: true` と `Error: <message>` のテキストで返る。
例: `Error: midiId not found: midi_xxx`、`Error: Path escapes project root`。
