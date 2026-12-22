# ビルド・配布手順

再配布する際は [MIT ライセンス](../LICENSE) と [第三者ライセンス・通知](../THIRD_PARTY_NOTICES.txt) を同梱してください。.NET 同梱版ではランタイムのライセンスと通知も必要です。

## ビルド

Windows x64、PowerShell 7、Node.js 22 と npm、.NET 10 SDK を使用します。初回は npm と NuGet への接続が必要です。実行確認には WebView2 Runtime が必要です。

リポジトリのルートで次のいずれかを実行します。

```powershell
# .NET 10 Desktop Runtime を別途使う軽量版
./build.ps1

# インストーラーへの収録を想定した .NET 同梱版
./build.ps1 -SelfContained
```

出力先はそれぞれ `dist/framework-dependent` と `dist/self-contained` です。どちらもアプリ本体と付属ファイルを出力します。セットアップ用の EXE はまだ生成しません。WebView2 Runtime は両方とも別途必要です。

1. npm ci が package-lock.json の依存を復元します。esbuild はビルド時のみ使用します。
2. build.cjs が main.js と依存を束ね、圧縮した Peek/app.gz を生成します。
3. dotnet publish が HTML と JavaScript を埋め込み、Windows x64 向けに発行します。
4. ビルドスクリプトが各パッケージのライセンスと通知を照合し、配布フォルダへコピーします。依存更新時は `./build.ps1 -RefreshNotices` を実行し、差分と利用条件を確認してからコミットします。

## リリース前の確認

- 最新のサポート対象 .NET 10 SDK でクリーンビルドし、同梱ランタイムと依存パッケージの更新状況を確認する。
- VRM 0.x と 1.0 で、ファイル選択、ドロップ、空白や日本語を含むパスの起動引数を確認する。
- 顔・全身・真横、歩行、うさ耳、手動表情、画質切り替え、一時停止からの再起動を確認する。
- インストーラーでは VRMPeek.exe、WebView2Loader.dll、必要なランタイムファイル、LICENSE、README.md、THIRD_PARTY_NOTICES.txt、同梱ランタイムのライセンスと第三者通知を含める。
- WebView2 が未導入の PC での案内、既定アプリの選択、上書き更新、アンインストールを検証する。ユーザーの既定アプリは自動変更しない。
- バージョン、署名の有無、動作環境、変更点、SHA-256 をリリースに明記する。モデルや撮影画像を掲載する場合は、公開・再配布の条件を事前に確認する。

## 参照

- [WebView2 Runtime の配布](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution)
- [.NET アプリの発行](https://learn.microsoft.com/dotnet/core/deploying/)
- [GitHub 利用規約](https://docs.github.com/site-policy/github-terms/github-terms-of-service)
