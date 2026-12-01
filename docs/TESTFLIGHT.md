# TestFlight で配る手順（改善10）

ここまではリポジトリに入れてある：`eas.json`（development / preview / production）、`expo-asset` のずれの直し（`npx expo export --platform web` が通るようになった）、暗号の申告（`ios.config.usesNonExemptEncryption: false`）。
ビルド番号は EAS 側で数える（`appVersionSource: remote`、production は自動で +1）。

ここから先は Apple 開発者アカウント（年 12,980円くらい）と、よしのログインが要る。

1. `npm i -g eas-cli` → `eas login`（Expo のアカウント）
2. `eas init`（app.json に projectId が入る。これはコミットしてOK）
3. `eas build -p ios --profile production`
   - 最初の1回は Apple ID でログインして、証明書とプロファイルを EAS に作ってもらう（「はい」でOK）
4. `eas submit -p ios --latest` → App Store Connect に上がる
5. App Store Connect の TestFlight で、自分（と友達2〜3人）を「内部テスター」に入れる → iPhone の TestFlight アプリから入れる

## 実機で見ること
- 振動（アウト・セーフ・罰）、傾け・シェイクの効き、マナーモードの時の音
- カメラ・マイクの許可の出方（許可しない → ほかの遊び方で続けられるか）
- 改行（文の途中で切れへんか）、ノッチ・下のバーと重ならへんか
- 全30ゲームを1回ずつ最後まで

## まだ要るもの（審査の前）
- アイコンとスプラッシュの画像（`assets/` にまだない）
- プライバシーポリシーの連絡先
- ストアの説明文（「パーティーゲーム」寄りに。「お酒ありも選べる」くらいに抑える）
