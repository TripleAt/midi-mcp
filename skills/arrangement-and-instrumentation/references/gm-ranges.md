# GM 音色と実用音域

MIDI のノート番号（C4 = 60）。実用域は「その音色で無理なく鳴る範囲」。

## ベース

| Program | 音色 | 実用域 |
|---|---|---|
| 32 | Acoustic Bass | 28–55 |
| 33 | Electric Bass (finger) | 28–55 |
| 36 | Slap Bass 1 | 28–55 |
| 37 | Slap Bass 2 | 28–55 |

## ハーモニー / パッド

| Program | 音色 | 実用域 |
|---|---|---|
| 46 | Orchestral Harp | 36–84 |
| 48 | String Ensemble 1 | 36–84 |
| 49 | String Ensemble 2 | 36–84 |
| 88 | Pad 1 (new age) | 36–84 |
| 89 | Pad 2 (warm) | 36–84 |

## コード楽器

| Program | 音色 | 実用域 |
|---|---|---|
| 4 | Electric Piano 1 | 40–84 |
| 7 | Clavinet | 40–84 |
| 11 | Vibraphone | 48–84 |

## 旋律

| Program | 音色 | 実用域 |
|---|---|---|
| 40 | Violin | 55–96 |
| 42 | Cello | 36–76 |
| 56 | Trumpet | 55–84 |
| 61 | Brass Section | 48–84 |
| 65 | Alto Sax | 49–80 |
| 72 | Piccolo | 72–96 |
| 73 | Flute | 60–96 |
| 78 | Whistle | 60–96 |
| 80 | Lead 1 (square) | 48–84 |
| 81 | Lead 2 (sawtooth) | 48–84 |

## ドラム（チャンネル 10）

| Note | 音 |
|---|---|
| 35 / 36 | キック |
| 37 / 38 / 40 | スネア / リム |
| 39 | クラップ |
| 42 / 44 | クローズドハット |
| 46 | オープンハット |
| 49 / 51 / 57 | クラッシュ / ライド |
| 54 | タンバリン |
| 70 / 73 / 82 | シェイカー |
| 75 / 76 | ウッドブロック |

## レンダラーの対応

`main/tools/render-wav.mjs` は上記の主要 program に音色を持っている。
未対応の打楽器は `warning: no voice for percussion note(s): ...` を出し、
全部が無音ならエラーになる。
