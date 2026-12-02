# skills

楽曲制作のスキル集です。構成は [Unity-Technologies/skills](https://github.com/Unity-Technologies/skills)
に合わせ、1 スキル = 1 ディレクトリ + `SKILL.md`（YAML frontmatter）にしています。

```
skills/
  <skill-name>/
    SKILL.md
    references/   必要に応じて
```

## 一覧

| スキル | 使う場面 |
|---|---|
| [melody-writing](melody-writing/SKILL.md) | 旋律・モチーフ・フレーズ |
| [harmony-and-voicing](harmony-and-voicing/SKILL.md) | コード進行とボイシング |
| [rhythm-and-groove](rhythm-and-groove/SKILL.md) | 拍子・シンコペーション・グルーヴ |
| [counterpoint](counterpoint/SKILL.md) | 対旋律・2声/3声 |
| [form-and-structure](form-and-structure/SKILL.md) | 曲全体の構成と時間配分 |
| [arrangement-and-instrumentation](arrangement-and-instrumentation/SKILL.md) | 編成・音域・密度・パン |
| [midi-production](midi-production/SKILL.md) | tick・velocity・CC・保存・書き出し |
| [review-and-revise](review-and-revise/SKILL.md) | 完成後の監査（記号とボイシング、音程、試聴） |
| [style-celtic](style-celtic/SKILL.md) | ケルト風（ジグ/リール、モード） |
| [style-funk](style-funk/SKILL.md) | ファンク（16分シンコペ、7#9） |

## 進め方

1. [form-and-structure](form-and-structure/SKILL.md) で長さとセクションを決める
2. [harmony-and-voicing](harmony-and-voicing/SKILL.md) でコード進行を置く
3. [rhythm-and-groove](rhythm-and-groove/SKILL.md) で土台のリズムを作る
4. [melody-writing](melody-writing/SKILL.md) / [counterpoint](counterpoint/SKILL.md) で旋律を書く
5. [arrangement-and-instrumentation](arrangement-and-instrumentation/SKILL.md) で編成を整える
6. [midi-production](midi-production/SKILL.md) の手順で保存・検証・書き出し
7. [review-and-revise](review-and-revise/SKILL.md) で記号とボイシング・音程・試聴を監査する

不協和は耳だけで判断せず、`node main/tools/check-dissonance.mjs song.mid` で
半音の衝突と低音域の密集を先に洗い出します（[harmony-and-voicing/references/avoid-notes.md](harmony-and-voicing/references/avoid-notes.md)）。
コード記号と実際のボイシングの一致は `node main/tools/check-voicing.mjs chart.json` で確認します。

ジャンルが決まっている場合は `style-celtic` / `style-funk` を先に読んで、
テンポ・拍子・音色の初期値を決めると迷いません。

## 共通の前提

- 分解能は `ppq = 480`（4/4 の 1 小節 = 1920 tick、16 分 = 120 tick）
- velocity は 0–1（保存時に MIDI の 1–127 へ変換）
- 保存時に同音・同チャンネルの重なりは自動で整理される
- 音域は GM 音色の実用域に収める（[arrangement-and-instrumentation/references/gm-ranges.md](arrangement-and-instrumentation/references/gm-ranges.md)）

## 書き方

各 `SKILL.md` は次の並びです。

1. frontmatter（`name`, `description` — "Use when ..." を含む）
2. `## Important` — 守るべき制約
3. `## Full topic map` — 先に読む資料
4. 番号付きのワークフロー（必要なら `WAIT` で承認を待つ）
5. `## Check` / チェックリスト
6. `## Final report` / `## See Also`
