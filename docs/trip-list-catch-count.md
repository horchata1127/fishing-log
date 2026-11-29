# 釣行一覧のキャッチ数表示

ホームの「最近の釣行」の各行右側に「13匹」の形式でキャッチ数を表示する。釣り場名・日付・詳細への遷移を維持し、釣り種別を日付の下に移動した。長い釣り場名は折り返し、件数の表示領域を確保する。ソースを確認した範囲で、他の釣行一覧画面は存在しない。

## 集計と更新

- 詳細・サマリーと共通の `isCatch` を再利用する。`resultType === 'lost'` のみ除外し、区分未設定の旧データはキャッチとして数える。0件・バラシのみは「0匹」。
- 一覧読み込み時は、同一の読み取りトランザクション内で釣行一覧を取得し、全釣果を1回走査して釣行IDごとに集計する。釣行ごとの追加DB問い合わせは行わない。
- 釣果の登録・編集・削除後は、既存の詳細データ再取得時に対象釣行の件数を更新する。バックアップ復元・釣行削除・再読み込み時は一覧読み込みにより再集計する。
- 件数は画面のメモリ内にのみ保持する。DBスキーマ・既存データ・バックアップ形式は変更しない。集計はローカルDBのみを使う。

## 検証結果（2026-11-29）

- `npm run build`、`npm run test:e2e:typecheck`、`git diff --check`：成功。
- `npm test`：727件成功、6件スキップ、失敗なし。
- `npx playwright test tests/e2e/trip-list.spec.ts`：PC・iPhone 13幅のChromiumで2件成功。
- `npx playwright test -c playwright.offline.config.ts tests/offline/trip-list.spec.ts`：PC・iPhone幅で2件成功。Service Workerのキャッシュ準備後、ブラウザを終了しオフラインで再起動して検証。
- 新規E2Eでは、キャッチのみ／混在／バラシのみ／0件／区分未設定の旧形式／13匹表示／長い釣り場名の幅／詳細への遷移／登録・キャッチとバラシの相互編集・削除後の件数／再読み込みを確認。
- 既存の `catch-edit`、`catch-summary`、`rc23-lost-fish`、`trip-delete`、`fishing-log`、`rc29-trip-edit` のE2E：PC・モバイルで44件成功。
- 一時設定で既存Playwright設定のprojectを `devices['iPhone 13']` のWebKitに置き換え、新規 `trip-list.spec.ts` を実行：1件成功。一時設定ファイルは削除済み。iPhone Safari実機での検証は未実施。

テストデータはすべて合成データを使用し、実バックアップは読み書きしていない。
