# asobi-lab（遊びラボ）

ブラウザで遊べるゲームのシリーズ。Claude（Claude Code）と一緒に作っています。
姉妹プロジェクト: [manabi-lab（学びラボ）](https://github.com/sishiya/manabi-lab)

| フォルダ | ゲーム |
|---|---|
| `dino-race/` | 恐竜かけっこ牧場 — 恐竜をかけ合わせて育て、物理で走らせて 100m のかけっこ（ver. 1.2。入口に掲載。日本語・英語） |
| `pathstones/` | みちいし — 暗い野で、灯りの中だけ見える跡を読み、自分の尾をわなに置いて積み木のムカデを切り、奪った節で提灯をともす。リアルタイムに作り直した段階Aの試作（2026-10-19 にいったん保管庫から外した） |
| `parasite-pilot/` | 宿主をあやつれ — 寄生者になって、宿主を鳥・ネコ・川へ連れて行く3面。図鑑・エンディング・音つき（2026-10-20 にいったん保管庫から外した） |
| `heaven-spheres/` | 天をまわす箱庭 — 天動説の世界で月と太陽の天球を回し、潮の満ち引きで海の生き物を陸へ上げ、種を分けたり出会わせたりする（試作。2026-10-20 にいったん保管庫から外した） |
| `edge-falls/` | 果ての滝の箱庭 — 深淵に浮かぶ平らな大地に泉をわかせ、土を動かし、草と生き物を放して、水と命がめぐる世界をつくる十の年。生き物は遺伝子で進化する（入口に掲載。日本語・英語） |
| `flat-history/` | ぺらぺら世界の歴史係 — 1秒ずつのぺらぺらな世界のページのあいだを歩き、形を置くと断面だけが現れて歴史が書きかわる。住人を巣へ（入口に掲載。日本語・英語） |
| `porter/` | 勇者は今日も腹をこわす — 剣と魔法の世界に迷いこんだ一般人が勇者の荷物持ちになり、荷物・道・水やはちみつ・野営の世話で勇者を勝たせる。戦いのあとに原因の鎖で答え合わせ（試作。2026-10-22 にいったん保管庫から外した） |
| `voice-pet/` | こえのこ — 声で羊毛のたまごを生み、かえった子が自分の体で歩き方を練習する。いっしょにでかけて庭に花を咲かせる。声は送らず保存もしない（ver. 0.1。日本語・英語。2026-11-11 に入口へ） |
| `retro-8bit/` | 8ビット互換機 — 一から書いた8ビットのゲーム機の互換機（エミュレータ）と、そのためのオリジナルゲーム（カエルのよる・ダンゴムシのみち・とべ! トビウオ・カワセミ ダイブ・タコの かくれんぼ）。ブラウン管の画面・ROM のダウンロード・自分のファイルを開く（試作。2026-10-25 に入口へ） |
| `face-in-frame/` | 名画の顔ハメ — パブリックドメインの名画の顔をくり抜いた顔ハメ看板に、カメラで自分の顔をはめて、絵の表情をまねして撮る。最後に似ていた点が出る。映像は送らず保存もしない（日本語・英語。入口に掲載） |
| `chicken-garden/` | にわとりの庭 — にわとりとひよこが歩く庭をながめる作品。「旅立ち」「夜明け」を押すと、庭のようすがおかしくなっていく短編が始まる。とちゅうに短い操縦つき。3D・音つき（ver. 0.2。入口に掲載。日本語・英語。`hen-garden/` は飛ぶだけ） |
| `flower-brook/` | 花の小川 — 花の咲きみだれる小川を、しずくの列が下る。とどまるほど岸の花が咲き、しずくは乾いてアーチでちぎれる。3D の水彩の花畑（試作。保管庫に掲載） |
| `dusk-diorama/` | 夜明けまでの島 — 火の光がとどかない所から、浮かぶ島が闇に崩れていく。村の物をつまんで火にくべれば輪は広がるが、くべた物はもどらない。夜明けに何が残るか（試作。保管庫に掲載） |
| `resistance/` | 退治するほど手ごわくなる — 10夜で台所の虫を全滅させる。生き残りの子は退治のしかたに強く進化する。タイトル・つづきから・音つき（保管庫に掲載。まなびラボから移した） |

- **公開中**: https://sishiya.github.io/asobi-lab/ （GitHub Pages。push で更新）。作りかけ・試作は保管庫（`archive.html`、入口の下の注記から）
- **新着のお知らせ（RSS／Atom）**: https://sishiya.github.io/asobi-lab/feed.xml （英語は `feed-en.xml`）。入口のゲームの公開と更新が届きます。`node tools/feed.mjs` が入口の `GAMES` から作ります。
- 各ゲームの `index.html` が最新版、`launcher.html` から過去の版（`versions/`）。仕組みや確認のしかたは各フォルダの `DEVNOTES.md`、企画は `PLAN.md`。
- サムネイルは `thumbs/`。静止画 `<game>.jpg` と、マウスを乗せる（スマホはまんなかの1枚）と動く `<game>.mp4`（4秒・音なし）。どちらも `tools/make-motion-thumbs.ps1` で撮る（場面は `tools/thumb.html`、再生は `assets/motion-thumbs.js`）。動画のないゲームの静止画は `tools/make-thumbs.ps1`。

## ローカルで動かす（Windows）

ゲームは css/js に分かれていて Web Worker も使うので、file:// では動きません。小さなサーバーを使います。

いちばん簡単なのは、このフォルダの **`start.bat` をダブルクリック**すること（サーバーを起動して、入口のページをブラウザで開きます。サーバーは最小化したウィンドウで動き、閉じると止まります。8780 が使えないときは別のポートを使います）。`start.bat dino-race` のようにフォルダ名を付けると、そのゲームを直接開きます。手で起動するなら:

```
powershell -NoProfile -ExecutionPolicy Bypass -File .claude/serve.ps1 -Port 8780
```

## はじめてクローンしたとき

```
git config core.hooksPath .githooks
git config core.quotepath false
```

1行目で、コミットの前に公開前チェック（`tools/check-public.ps1`）が自動で走ります。

## ライセンス

- **プログラムのコード**: MIT（`LICENSE`）
- **ゲームの中身**（名前・文章・キャラクターやステージのデザイン・画像・音・企画書などの文書。コードの中に書かれていても）: CC BY-NC 4.0（`LICENSE-CONTENT`）。作者を表示すれば共有・改変してよく、営利目的には使えません。
- 実行時に読み込む Planck.js（MIT、恐竜かけっこ牧場の物理）や Google Fonts のフォント（SIL Open Font License。果ての滝の箱庭の DotGothic16 など）は、それぞれのライセンスに従います。
- こえのこの物理の Rapier 3D（@dimforge/rapier3d-compat）は Apache License 2.0、3D の Three.js は MIT。どちらも CDN から読む。
- 8ビット互換機のブラウン管の画面（`retro-8bit/js/crt/`）は、まなびラボ「ブラウン管のドット絵」のコード（同じ作者・MIT）。その土台の考え方は Timothy Lottes の crt-lottes（パブリックドメイン）。
- 名画の顔ハメの絵（`face-in-frame/art/`）はパブリックドメイン（出典は `face-in-frame/CREDITS.md`）。顔の読み取りの MediaPipe Tasks Vision とそのモデル（`face-in-frame/vendor/mediapipe/`）は Apache License 2.0（Google）。筆のタッチの TensorFlow.js（`face-in-frame/vendor/tfjs/`）と、Magenta の任意スタイル変換のネットワーク（`face-in-frame/vendor/style-transfer/`、reiinakano/arbitrary-image-stylization-tfjs）も Apache License 2.0。
- 2026-10-13 より前のコミットは、すべて MIT で公開していました。
