# ブラウザー確認用パッケージ

ステータス: ENV-R10起動失敗の片付け漏れを修正・状態別の異常時11件限定確認成功。実装再レビュー待ち。公式最新Stable適合・正式試験は未確認
最終更新: 2026-10-29

[構成設計](../../docs/design/01_アーキテクチャ・技術構成.md#ブラウザー試験ツールの適用条件qa-20261029-007)に基づく開発専用の配置。アプリ・配布exeの依存ではなく、正式試験コードや正式試験結果もまだ含まない。

## 固定構成

- Node.js `20.13.1`、npm `10.5.2`
- `@playwright/test` → `playwright` → `playwright-core` はすべて `1.64.1`
- npm生成のロックで版・公式取得元・integrityを固定する。
- `.npmrc` は公式npmへのプロジェクト限定直接接続・専用 `.npm-cache`・厳密engine検査を指定する。ライフサイクルスクリプトを無効化し、ブラウザー取得を行わない。
- 今回の取得・再導入はQA-20261029-009の範囲で承認済み。将来の再取得や版変更へ承認を流用しない。

## 導入済みCLIの確認

このディレクトリで、実体と版を確認したNodeからローカルCLIだけを実行する。

```powershell
& 'C:\Program Files\nodejs\node.exe' --version
& 'C:\Program Files\nodejs\node.exe' 'C:\Program Files\nodejs\node_modules\npm\bin\npm-cli.js' --version
& 'C:\Program Files\nodejs\node.exe' .\node_modules\@playwright\test\cli.js --version
```

期待値は順に `v20.13.1`、`10.5.2`、`Version 1.64.1`。不在・不一致はエラーとして止め、nvm・無指定npx・VS Code拡張内の別版・別ランタイムへ代替しない。

## 限定確認（QA-20261029-012・013）

例外設計レビュー指摘ゼロ後、PMが今回変更分の設計完了・実装再開を承認した(QA-013)。以下は実装者の限定確認用で、正式試験コードではない。

```powershell
& 'C:\Program Files\nodejs\node.exe' .\probe.cjs
& 'C:\Program Files\nodejs\node.exe' .\limited-check.cjs
```

プロジェクト直下から実行する場合はスクリプトを `.\tests\browser\probe.cjs` / `.\tests\browser\limited-check.cjs` と指定する。プローブ成功後に画面確認を実行する。現時点の承認済み端末申告版Chrome `156.0.8078.48`・Edge `156.0.4314.42` に照合を限定している。版変更時は端末側最新版証跡・公式情報・実起動版を再確認し、期待版を無条件に追従変更しない。

`limited-check.cjs` は既存ビルド済みexeと資産を照合し、8765が空いている場合だけ固有の一時LOCALAPPDATAでexeを起動する。新規プロファイルの両ブラウザーで9画面・申込6パターン・101コードポイント拒否/再編集・戻る際の値保持・詳細リンク・ページ通信/資産を確認し、所有プロセスと一時データを片付ける。使用中ポートのサーバーは停止しない。

実行結果は `docs/tests/unit/implementation-20261029-ir02-04-<実行時刻のepochミリ秒>.json` へ排他的に新規保存する。失敗時も非ゼロ終了とエラー詳細を記録し、既存ファイルは上書きしない。[修正前のJSON証跡](../../docs/tests/unit/implementation-20261029-limited.json)も保持する。修正後も両ブラウザー各28項目、計56項目成功。実行モードはheadless、公式最新Stable適合は未確認。正式試験・全描画条件の保証ではなく、今回のexeと記録された条件だけの結果である。

### IR-02〜IR-04の差戻し修正

2026-10-29のENV-R10差戻し後、PID未確定の場合は起動エラー通知またはPID確定を最大10秒待ってから生存/READY照合へ進むよう修正した。同期spawn例外も片付け対象とし、起動失敗が確定した未起動の子をkillしない。起動済みで停止未確認の子は従来どおり隔離先を保持し、元障害と片付け障害を両方記録する。

異常時限定確認は既存8件に、実Nodeの非同期ENOENT・spawn同期例外・起動済みREADYなしの3件を加えた計11件。[最新証跡](../../docs/tests/unit/implementation-20261029-ir02-04-failure-1793252827404.json)は全11件成功。共有8765・通常プロファイル・利用者JSONへ接続せず、動的ポート・固有の一時保存先を用いた。今回ブラウザー画面確認は再実行しておらず、下記56項目は修正前コード状態の履歴である。正式ENV-R10を含む単体再実行は実装再レビュー後に試験者へ依頼する。[状態別引継ぎ](../../docs/tests/unit/handoff.md#env-r10差し戻し修正と再発防止)を参照。

`verification-runtime.cjs` は資産監視Promiseの拒否を生成直後から回収し、10秒以内に結果を集約する。HTTPはヘッダー取得から本文JSON読込みまで同じ10秒のAbortControllerで打ち切る。exe自身のbind成功通知、子の生存、PowerShell `Get-NetTCPConnection` の待受アドレス・ポート・所有PIDを照合し、応答後とブラウザー接続前後にも再確認する。所有照合の失敗や不明は停止し、別PIDを停止しない。通常の失敗と片付けの失敗は両方を記録する。

実装者用の異常時限定確認は、このディレクトリで次を実行する（正式試験ではない）。

```powershell
& 'C:\Program Files\nodejs\node.exe' .\failure-check.cjs
```

ローカルの使い捨て子プロセスと空きポートで、即時拒否、資産エラー集約、HTTPヘッダー/本文停止、誤所有PID、子の起動途中終了、使用済みポートの拒否・既存サーバー維持、正常所有と片付けを確認する。期限の限定確認には150msを指定し、100ms以上3秒未満をassertする。本確認から本番の10秒待ちを測定済みとは扱わない。使用ポートの獲得競合の全タイミングを再現したものでもない。証跡は別の `implementation-20261029-ir02-04-failure-<epochミリ秒>.json` へ保存する。[最新引継ぎ](../../docs/tests/unit/handoff.md#ir-02ir-04差し戻し修正)に結果と未確認範囲を示す。

コマンド・ハッシュ・期待結果・未確認範囲・後片付けは[限定確認まとめ](../../docs/tests/unit/implementation-20261029-limited-summary.log)、実体の起動/終了は[プローブログ](../../docs/tests/unit/implementation-20261029-playwright-probe.log)を参照。

## 過去の停止経緯

導入済みChrome `156.0.8078.48`、Edge `156.0.4314.42` は、2026-10-29の公式Stable情報と一致しない。ブラウザー更新・要件緩和は別のPM判断とし、現状のまま画面確認へ進めない。ブラウザー取得・更新・ポリシー変更は実施していない。

その後、PMは組織で許可された更新後に現要件のまま再確認する方針を選択した(QA-20261029-010)。更新完了の連絡待ちであり、AIが更新を実施する承認ではない。再開時には公式情報を取り直して照合する。

上記は例外設計前の経緯。今回は新たな設計レビュー・PM承認後に限定確認を実施したが、公式最新Stableへの適合は解除していない。

今回のコマンド・確認値・未実施範囲は[導入証跡](../../docs/tests/unit/implementation-20261029-playwright-setup.log)、工程上の扱いは[引継ぎ](../../docs/tests/unit/handoff.md#ブラウザー試験ツール導入とstable版照合)を参照。
