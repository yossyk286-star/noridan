# 字（フォント）

Web版もアプリ版も、端末の字（ヒラギノ・Noto など）に頼らず、同じ字を同梱してる（案07）。

| 使う所 | フォント | 太さ | ライセンス |
| --- | --- | --- | --- |
| ロゴ・見出し・お題札 | Dela Gothic One | 400 | SIL Open Font License 1.1 |
| ふつうの字 | Zen Kaku Gothic New | 500 / 700 / 900 | SIL Open Font License 1.1 |

- **OFL 1.1**：商用アプリに同梱してOK・改変OK。ダメなのは「フォントだけを単体で売る」ことと、改変版に元の名前を使うことだけ。ライセンス文は `web-preview/fonts/OFL-*.txt`（Web版は dist/fonts/ にも出る）、アプリ版は npm の `@expo-google-fonts/*/LICENSE_FONT`。
- **Web版**：`web-preview/fonts/` に、@fontsource の日本語と英数字の切れ端（woff2、476こ・約5.7MB）と `fonts.css` を置いてる。`node web-preview/build.mjs --site` が dist/fonts/ に写して、CSS をページに入れる。スマホは使う字の切れ端だけ読む（ホーム1画面で50こくらい）。Google には取りにいかへん（電波が弱くてもロゴが普通の字にならへん・プラポリの「外に送らへん」とも合う）。
- **アプリ版**：`@expo-google-fonts/dela-gothic-one` と `@expo-google-fonts/zen-kaku-gothic-new` の 500/700/900 の ttf だけ（1本 約2.3MB、足したのは3本で約6.9MB。アプリの大きさは圧縮されて +4MB くらいの見込み）。字は全部 `src/components/JaText.tsx` を通り、fontWeight を見て太さのフォントを選ぶ（600→700、800→900。Web版のブラウザと同じ寄せ方）。入力欄は `bodyFont()`。
- 太さを足したい時：Web は `fonts.css` を作り直す（@fontsource の `{太さ}.css` から日本語 [0〜119] と latin を拾う）、アプリは `App.tsx` の `useFonts` と `theme.ts` の `bodyFamily` に足す。
