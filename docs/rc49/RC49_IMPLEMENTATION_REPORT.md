# RC49 釣果ビジュアル分析 実装・検証報告

検証日：2026-11-29。RC48がマージされた `origin/main`（`e20d519`）から `feat/rc49-visual-analysis` を作成した。RC48の一覧表示・更新は既存E2Eでも回帰確認している。

## 実装内容と設計判断

個別釣行の既存サマリーに以下を追加した。

1. キャッチ・バラシの件数、キャッチ成功率と横積み上げバー。分母は記録されたキャッチ＋バラシで、未記録のアタリを含まない。0件の率は「—」、バーは空。率は表示時のみ小数1桁まで丸める。
2. 表層・上層・中層・下層・ボトムの水深帯と魚アイコン。初期表示は両結果で、キャッチのみ／バラシのみに切り替えられる。未設定と未知値は水深帯の外に別々に表示する。
3. 上から沖・手前・キャッチ直前・岸と釣り人を並べた、バラシ発生位置の模式図。既存 `landing` も独立して表示し、未設定・未知値から距離を推定しない。

水深と距離の模式図であること、魚アイコンと結果の対応を明記した。キャッチとバラシは色に加えて×印でも識別できる。原則1アイコン＝1記録とし、各区分・結果につき最大12個、その先は「ほか」の正確な件数を表示する。最大24個の魚は幅に合わせて折り返すため、大量記録でも横スクロールが生じない。帯の名称と全件数は省略しない。

集計は `buildTripVisualAnalysis(tripId, records)` に分離した。対象釣行だけを1回走査し、RC48・既存サマリーの `isCatch` を再利用する。`lost` のみをバラシとし、区分未設定の旧データや未知の結果区分は既存仕様どおりキャッチ扱い。新しいDBクエリ・派生値の保存・スキーマ変更・バックアップ形式変更はない。既存の釣果配列更新から再計算するため、登録・編集・削除・復元後も反映される。

画面とサマリーPNGは同一の集計オブジェクトと `TripVisualAnalysis.vue` を共有する。切替対象はヒットレンジで、比率・バラシ位置は常に全記録。PNGにも現在のレンジ表示条件を記載する。「画像に含める項目」に3図をまとめたチェック項目を追加し、既定では含める。除外しても画面の分析は維持する。ルアー表画像とタイムラインPNGには追加しない。既存1080×1350px、既存項目とカード全体の収まり調整を維持する。記録・表示条件・出力項目を変えたら古いプレビューを無効化する。

SVGはすべてアプリ内の図形で、外部画像・CDN・追加依存はない。帯はSVGの矩形、魚は楕円・尾・目・×印、釣り人もSVGで描く。ネイティブのラジオボタンを使い、キーボードで切替可能。図の区分には読み上げ用の名称と件数を付け、装飾アイコンは読み上げ対象外にした。画面のダーク配色とPNGの固定ライト配色を分け、下層の小さい文字は背景に対し約4.63:1となる暗色、ボトムは約7.63:1の白を採用した。

オフラインPNGの画素検証で、画像生成用の複製ドキュメントではCSSの再取得に失敗して無装飾になるケースを確認した。サマリーPNG生成時に読み込み済みCSSルールを複製ドキュメントへ引き継ぐ修正を加えた。タイムラインPNG生成処理は変更していない。

## 原本との集計照合

提供バックアップはローカルで読み取り、新しい集計関数で照合した。アプリの実DBへの復元や書き込みは行っていない。テスト用fixtureは期待集計値を再現した合成データで、原本の個別記録・釣り場名・メモを含まない。

| 項目 | tripId 19 | tripId 15 |
| --- | --- | --- |
| キャッチ | 13匹 | 11匹 |
| バラシ | 7件 | 6件 |
| 成功率 | 65% | 64.7%（内部値11/17） |
| キャッチのレンジ | 上層11・中層1・下層1 | 上層11 |
| バラシのレンジ | 上層6・未設定1 | 上層6 |
| バラシ位置 | 沖7・手前0・キャッチ直前0 | 沖1・手前5・キャッチ直前0 |

tripId 19は提供 `expected-trip19.json` の期待値と一致。原本の読み取り前後のバイト列も一致した。SHA-256：`93227307e8b3988e5cfe37b0e3246793b2673c38983d45337f2d6b2819b9f951`。原本・実装パッケージおよび既存の無関係な `docs/rc45/` はコミット対象に含めない。

## 検証

- `npm run build`、`npm run test:e2e:typecheck`：成功。既存同様の大きいチャンクに関するビルド警告あり。
- `npm test`：739件中733件成功、6件スキップ、失敗なし。新規6件では期待値、0件、片側0件、旧形式、未知の結果区分、未設定・未知のレンジ／距離、landing、他釣行、1万件、3種フィルター、再集計と入力非変更を確認。
- Chromium E2E：44件成功。新規分析6件に加え、釣果編集、既存集計、バラシ、基本操作、バックアップ、サマリー出力、タイムライン出力、RC48一覧をPC／モバイルで確認。
- WebKit E2E：12件成功。PCとiPhone 13相当で、新規分析と既存サマリーPNG・全件ルアー表・共有フローを確認。SVGがPNGから欠落しないことを画素で検証。
- 最終キャプチャでダーク表示のフィルター見出しと既存fieldsetスタイルの競合を確認し、背景・文字を分析領域の配色に合わせた。調整後、新規Chromium E2E6件とWebKitの表示・PNG E2E2件、ビルド・型検査を再実行して成功。
- オフラインE2E：8件成功。PWAのキャッシュ準備後にブラウザを終了し、圏外で再起動して分析・初回PNG・キャッチからバラシへの編集（65%→60%）・再読み込み後の保持を確認。既存一覧・サマリーPNG・タイムラインPNGも回帰確認。
- モバイル幅320／375／390px、長い釣り場名、ライト／ダーク、キーボード、折り返し、3種切替、PNGオプション、古い画像の無効化、登録・編集・削除・復元後の更新を確認。
- PNGはヘッダーや保存可否だけでなく、生成画像をcanvasで読み、水深帯・魚・釣り人の座標の色を検証する。キャッチのみ・バラシのみのPNGと、オフラインの両結果表示を確認する。
- E2Eは専用テストorigin・独立BrowserContextまたは一時的な専用プロフィールで実行。実端末データを使用していない。

再実行コマンド（PowerShellでは環境に応じて `npm.cmd`／`npx.cmd` を使用）：

```sh
npm run build
npm run test:e2e:typecheck
npm test
npx playwright test tests/e2e/rc49-visual-analysis.spec.ts tests/e2e/rc36-summary-export.spec.ts tests/e2e/rc39-timeline-image.spec.ts tests/e2e/catch-summary.spec.ts tests/e2e/catch-edit.spec.ts tests/e2e/rc23-lost-fish.spec.ts tests/e2e/trip-list.spec.ts tests/e2e/fishing-log.spec.ts
npx playwright install webkit
npx playwright test -c playwright.rc49.config.ts
npx playwright test -c playwright.offline.config.ts tests/offline/rc49-visual-analysis.spec.ts tests/offline/rc36-summary-export.spec.ts tests/offline/rc39-timeline-image.spec.ts tests/offline/trip-list.spec.ts
```

## 変更ファイル

| ファイル | 内容 |
| --- | --- |
| `src/utils/tripVisualAnalysis.ts` | 純粋集計、表示条件、魚の上限・残件数 |
| `src/components/TripVisualAnalysis.vue` | 画面・PNG共用の3図、表示切替、凡例・注記 |
| `src/components/AnalysisBand.vue`、`AnalysisFish.vue` | 共用水深帯・区分、SVGの魚 |
| `src/components/TripSummaryPanel.vue` | 分析と出力項目の追加、更新時の画像無効化 |
| `src/components/TripReportCard.vue` | サマリーPNGへ同じ3図を配置 |
| `src/utils/tripReport.ts` | 画像オプション追加 |
| `src/utils/reportImage.ts` | 読み込み済みCSSをサマリーPNGへ引き継ぐ |
| `tests/rc49-visual-analysis.test.mjs`、`rc49Fixture.ts`、`rc49UiHelpers.ts` | 集計テスト、合成fixture、PNG画素検証 |
| `tests/e2e/rc49-visual-analysis.spec.ts` | 幅・テーマ・切替・PNG・更新のE2E |
| `tests/offline/rc49-visual-analysis.spec.ts` | 圏外再起動後の描画・初回PNG・編集・再読み込み |
| `playwright.rc49.config.ts`、`tsconfig.e2e.json` | PCとiPhone相当のWebKit検証設定と型検査 |
| `docs/rc49/` | 本報告書と合成データの画面キャプチャ |

## 画面キャプチャ

すべて合成データ。375px／ライト、390px／ダークはiPhone相当のWebKitによるキャプチャで、実機写真ではない。

- [375px・ライト](screenshots/rc49-light-webkit.png)
- [390px・ダーク](screenshots/rc49-dark-webkit.png)
- [WebKitのサマリーPNG（レンジはキャッチのみ）](screenshots/rc49-summary-catch-webkit.png)
- [圏外で作成したサマリーPNG（レンジは両結果）](screenshots/rc49-summary-all-offline.png)

## 未検証・対象外

iPhone Safari実機での確認および実機の画像長押し保存・OS共有先への受け渡しは未実施。PlaywrightのWebKit検証と実機検証は区別する。既存E2Eの全ファイル一括実行は行わず、影響する一覧・詳細・集計・バックアップ・画像出力を選択して回帰確認した。釣行比較画面は対象外。自動マージは行わない。
