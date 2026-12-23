# ビルド・配布手順

再配布する際は [MIT ライセンス](../LICENSE) と [第三者ライセンス・通知](../THIRD_PARTY_NOTICES.txt) を同梱してください。.NET 同梱版ではランタイムのライセンスと通知も必要です。

## ビルド

Windows x64、PowerShell 7、Node.js 22 と npm、.NET 10 SDK を使用します。初回は npm と NuGet への接続が必要です。実行確認には WebView2 Runtime が必要です。インストーラーの作成には Visual Studio Build Tools の C++ デスクトップ開発環境（MSVC x64、Windows SDK、C++/WinRT、vswhere）も必要です。

リポジトリのルートで次のいずれかを実行します。

```powershell
# .NET 10 Desktop Runtime を別途使う軽量版
./build.ps1

# .NET 同梱版のアプリ本体
./build.ps1 -SelfContained

# .NET 同梱版の作成からインストーラー生成まで
./installer/build.ps1
```

アプリ本体の出力先は `dist/framework-dependent` と `dist/self-contained` です。WebView2 Runtime は両方とも別途必要です。前者は .NET 10 Desktop Runtime も必要です。

セットアップの生成には [NSIS](https://nsis.sourceforge.io/) 3.13 を使用しています。標準パス以外では `-MakeNSIS 'C:\Tools\NSIS\makensis.exe'` で指定します。既定の同梱ランタイムは 10.0.16 です。更新時は `-RuntimeVersion` でバージョンを指定できます。出力は `dist/VRMPippi-<バージョン>-Setup-x64.exe` と同名の `.sha256` です。署名する場合は署名後にハッシュを再生成してください。

検証時は `./installer/build.ps1 -QA` で別のインストール先、登録名、COM クラス ID、拡張子（`.vrmpeekqa`）を使う検証用セットアップを生成できます。アプリ本体と設定保存先は共通です。検証用の Setup-QA.exe は公開対象に含めません。

インストーラーのビルド時に `explorer/build.cmd` が x64 の PippiShell.dll を生成します。QA 版と配布版で DLL が異なるため、必ず対応する引数でビルドスクリプトを実行してください。インストール先ではバージョンを含む DLL 名を使用します。

検証版のサイレント実行例は `Setup-QA.exe /S /THUMB=1 /PREVIEW=1 /MENU=0` です。各オプションは 1 で有効、0 で解除です。省略時は既存の選択を引き継ぎ、初回は有効になります。既存の他アプリの登録と競合する場合は無効になります。

1. npm ci が package-lock.json の依存を復元します。esbuild はビルド時のみ使用します。
2. build.cjs が main.js と依存を束ね、圧縮した Peek/app.gz を生成します。
3. dotnet publish が HTML と JavaScript を埋め込み、Windows x64 向けに発行します。
4. ビルドスクリプトが各パッケージのライセンスと通知を照合し、配布フォルダへコピーします。依存更新時は `./build.ps1 -RefreshNotices` を実行し、差分と利用条件を確認してからコミットします。

## リリース前の確認

v0.2.0 で表示名を VRM Peek から VRM Pippi に変更しました。上書き更新のため、NSIS の ID、ProgID、実行ファイル名、設定フォルダー、WebView2 のオリジンと保存キーは維持しています。旧版と新版の QA セットアップを順に実行し、スタートメニューの切り替え、登録コマンド、アンインストール項目が一つだけ残ることを確認します。

- 最新のサポート対象 .NET 10 SDK でクリーンビルドし、同梱ランタイムと依存パッケージの更新状況を確認する。
- VRM 0.x と 1.0 で、ファイル選択、ドロップ、空白や日本語を含むパスの起動引数を確認する。
- 顔・全身・真横、歩行、うさ耳、手動表情、画質切り替え、一時停止からの再起動を確認する。
- インストーラーでは VRMPeek.exe、WebView2Loader.dll、必要なランタイムファイル、LICENSE、README.md、THIRD_PARTY_NOTICES.txt、同梱ランタイムのライセンスと第三者通知を含める。
- WebView2 が未導入の PC での案内、既定アプリの選択、上書き更新、アンインストールを検証する。ユーザーの既定アプリは自動変更しない。
- バージョン、署名の有無、動作環境、変更点、SHA-256 をリリースに明記する。モデルや撮影画像を掲載する場合は、公開・再配布の条件を事前に確認する。
- QA 版で連携3項目の切り替え、再実行時の選択保持、競合時のスキップ、解除後の他社登録の維持を確認する。右クリックのコマンドがパスを引用符で囲むこと、サムネイルとプレビューを個別に利用できることも確認する。

## 参照

- [WebView2 Runtime の配布](https://learn.microsoft.com/microsoft-edge/webview2/concepts/distribution)
- [.NET アプリの発行](https://learn.microsoft.com/dotnet/core/deploying/)
- [GitHub 利用規約](https://docs.github.com/site-policy/github-terms/github-terms-of-service)
