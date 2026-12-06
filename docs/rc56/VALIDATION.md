# RC56 検証結果

対象ブランチ：`feat/rc56-panicra-focus`。最終アプリコードに対して実行。すべてローカルの隔離DB・テスト専用originで、ユーザーの稼働DBには書き込んでいない。

| 検証 | コマンド | 結果 |
| --- | --- | --- |
| 全単体テスト | `npm.cmd test` | 745件：739成功、既存スキップ6、失敗0 |
| 全通常E2E | `npx.cmd playwright test` | 262成功（PC・モバイル）、失敗0 |
| 関連単体テスト | `node --test tests/rc56-panicra-focus.test.mjs tests/rc34-planner.test.mjs tests/rc34-apply.test.mjs` | 48成功 |
| PC・モバイルの関連E2E | `npx.cmd playwright test tests/e2e/rc34-management.spec.ts tests/e2e/lure-external-catalog.spec.ts tests/e2e/rc56-panicra-focus.spec.ts` | 28成功 |
| 関連オフライン | `npx.cmd playwright test -c playwright.offline.config.ts tests/offline/rc56-panicra-focus.spec.ts tests/offline/rc55-noaw.spec.ts tests/offline/rc54-kurun.spec.ts tests/offline/rc53-lesley.spec.ts` | 8成功（PC・モバイル） |
| アプリ型チェック・ビルド | `npm.cmd run build` | 成功。既存のチャンクサイズ警告あり |
| E2E型チェック | `npm.cmd run test:e2e:typecheck` | 成功 |
| 公式仕様・モデル別JAN・販売店商品リンク | `node scripts/check-panicra-rc56.mjs` | 20組・20 URL確認、全HTTP 200 |
| 補足資料・派生モデル・指定カテゴリ | `python scripts/research-panicra-rc56.py --report` | 11出典。指定shop-pro 2 URLの証明書不一致を記録、同店comドメインで調査継続 |
| Version 12実バックアップ | `RC56_DEVICE_BACKUP`に既存ローカル原本を指定してRC56単体テストを実行 | 成功。原本不変・全行保持・再追加0、個人レコードは成果物に保存していない |

最終アプリコードを固定して全単体・全通常E2E・関連オフラインを実行した。キャスティングから検証済みFish Hookへの参照変更に合わせて、既存E2Eの期待URLも更新した。統一マスターの件数を検証する既存単体テストにはRC56分を含め、釣果登録テストの独立コンパイルにも新しい依存を追加した。検証項目の削除・無効化・スキップ追加はしていない。

RC56の単体テストは、既存行の全値保持、トランザクション途中失敗のロールバック、旧モデルとの分離、表記別名によるID再利用、重複モデルの保留、別モデル・FORODOX名に対するリンク拒否、バックアップ再インポートと冪等性を確認する。既存8色がある場合の追加12色と、対象色が未登録の場合の追加20色の両方を検証した。

通常E2Eではカラー辞書の20組のリンクとSVG、全20組の釣果選択、保存された釣果のモデル・カラーID、所有登録の重複防止、RC53〜55と旧モデル行の保持を確認した。オフラインE2Eではオンライン準備後にブラウザーを終了し、圏外で再起動して追加・再適用・再起動後の辞書表示を確認した。実機iPhone Safariと全オフラインスイートは未実施。
