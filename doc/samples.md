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

## MP3 について

MP3 エンコードはリポジトリに含めていません。`lamejs` などは LGPL のため、
公開リポジトリの依存には加えない方針です。必要なら外部の `lame` / `ffmpeg` を
別プロセスとして呼び出してください。
