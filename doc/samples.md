# サンプルと音声書き出し

## サンプル素材（`sample/`）

| ファイル | 内容 |
|---|---|
| `orchestral_jingle_10s.mid` | 10 秒のオーケストラ風ジングル（MIDI） |
| `orchestral_jingle_10s.wav` | Studio One で書き出した WAV |

`samples/` には**素材だけ**を置きます。生成スクリプトは `main/tools/` にあります。

## サンプル生成

```bash
npm run example
# または
node main/tools/make-jingle.mjs
```

`sample/jingle-5s.mid` を生成します（生成物は gitignore 対象）。
中身は 120 BPM・4/4・メロディ＋ベースの短いジングルです。

## MIDI → WAV

```bash
node main/tools/render-wav.mjs song.mid song.wav
# 出力名を省略すると song.wav になります
```

内蔵の簡易シンセでレンダリングします。外部の音源や ffmpeg は不要です。

| GM プログラム | 音色 |
|---|---|
| 7 | クラビネット（プラック） |
| 32–39 | ベース |
| 40–43 | 弓弦（フィドル等） |
| 46 | ハープ（プラック） |
| 56–63 | ブラス |
| 64–71 | リード（リード系） |
| 72–79 | フルート |
| 80–87 | シンセリード（ソウ） |
| 88–95 | パッド |
| チャンネル 10 | ドラム（キック / スネア / ハット / クラップ / シェイカー など） |

### 挙動

- 未対応の打楽器音は `warning: no voice for percussion note(s): ...` を stderr に出します
- 全サンプルが無音になった場合はエラー（終了コード 1）にします
- 出力は 44.1kHz / 16bit / ステレオ

## 構成と拡張

```
main/tools/render-wav.mjs   CLI（引数解析だけ）
main/tools/render/
  index.mjs                 レンダリング本体
  voices.mjs                音色の実装
  map.mjs                   プログラム/ドラム → 音色、設定読み込み
  mix.mjs                   リバーブとマスター
  wav.mjs                   WAV 書き出し
```

GM の 0–127 はファミリー単位で既定の音色が割り当て済みです。楽器を足すために
本体を編集する必要はありません。個別の上書きはカレントディレクトリ（または
`--config`）の `render.config.json` で行います。

```json
{
  "programs": { "12": "bell", "4": "piano" },
  "drums": { "39": "snare" }
}
```

使える音色名は `voices.mjs` が返すキー（piano, bell, organ, guitar, bass, sub,
bowed, strings, brass, reed, flute, supersaw, pad, pluck, clav, harp とドラム名）。

## 不協和チェック

```
main/tools/check-dissonance.mjs   CLI
main/tools/check/dissonance.mjs   解析本体（トラック間の重なりを見る）
```

- トラック間（同じトラック内も可）で 8 分以上重なる半音・短 9 度を `clash`
  - ただし下の音が C3 未満の短 9 度は maj7 の 7th と root を誤検出しないため除外
- C4 未満の長 2 度、C3 未満の 3 度を `low`（low interval limit）
- 打楽器（チャンネル 10）は対象外。既定は報告のみ、`--strict` で exit 1
- `--monophonic <track>` を付けると、そのトラック内の重なりを音程に関係なくすべて
  `overlap` として報告する（単旋律の確認用）
- 引数エラーや読み込み失敗は exit 2
- 検出は `--max-findings`（既定 200）で打ち切られ、その場合は上限到達を表示する。
  全件見るには `--max-findings` を大きくして再実行する

```bash
node main/tools/check-dissonance.mjs song.mid
```

## コード記号とボイシングの監査

```
main/tools/check-voicing.mjs   CLI
main/tools/check/voicing.mjs   記号の解釈と監査
```

曲で使ったコード進行を JSON にしておき、記号が要求する音（root / 3度 /
記号が名乗る 7th・9th・6th、スラッシュのベース）が実際のボイシングに入っているかを
確認します。5度は省略可（シェルボイシングを許容）。

```json
{ "chords": [
  { "symbol": "Bm7", "notes": [47, 54, 57, 62] },
  { "symbol": "A/C#", "notes": [49, 52, 57, 61] }
]}
```

```bash
node main/tools/check-voicing.mjs chart.json
```

7th を意図的に省いたなら、記号も `Gmaj7` ではなく `G` にします。記号と音が
食い違うと、次のレビューで問題が見えなくなります。

## スキル違反のリンタ

```
main/tools/check-song.mjs   CLI
main/tools/check/song.mjs   ルール判定
```

曲全体をスキルのルールで検査し、コンパイラの警告のように出します。編集はしません。

```bash
node main/tools/check-song.mjs song.mid --chart song-chart.json
```

- `--chart` は省略可（省略時はコード依存の検査だけをスキップ）
- `bar / beat / severity / rule / message` の形式で、ルール名は
  `melody/climax`, `melody/rest`, `melody/leap`, `melody/cadence`, `melody/hold`,
  `melody/monophonic`, `harmony/voicing`, `harmony/clash`, `arrangement/register`,
`chart/length`（譜面より MIDI が長い場合の不一致）

`song-chart.json` はコード表（記号 → ボイシング）と、小節ごとの記号を持ちます。

```json
{
  "chords": {
    "Dadd9": [50, 57, 64, 66],
    "A/C#": [49, 52, 57, 61],
    "Bm7": [47, 54, 57, 62],
    "G": [43, 50, 55, 59]
  },
  "bars": ["Dadd9", "A/C#", "Bm7", "G"]
}
```

既定はエラーがあれば exit 1、`--strict` ですべての警告でも exit 1、`--json` で
機械可読。**警告は提示してから、直すものを選びます**（自動修正はしません）。


## MP3 について

MP3 エンコードはリポジトリに含めていません。`lamejs` などは LGPL のため、
公開リポジトリの依存には加えない方針です。必要なら外部の `lame` / `ffmpeg` を
別プロセスとして呼び出してください。
