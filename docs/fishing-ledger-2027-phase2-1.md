# Fishing Ledger 2027 工程2.1 UI改善

## 対応結果

| 課題 | 対応 |
| --- | --- |
| UI-001 | 詳細釣行の3操作を既存の配色に合わせたボタンにし、最小高さ44 CSS px、間隔8 CSS pxを確保。狭い幅では操作を次の行に折り返す。 |
| UI-003 | 集計形式のボタンに釣行日・総釣果数だけでも登録できる旨を、詳細形式のボタンに実際の開始・終了日時と個別釣果を記録できる旨を添えた。 |
| UI-004 | 通常は入力部分をスクロールし、下部に合計・保存結果・保存・閉じる操作を表示する。セーフエリアと可視領域の変化を反映し、高さが460 CSS px未満ではモーダル全体をスクロールできる配置に切り替える。 |
| UI-005 | 「費用は未登録」「保存済み：入力途中」「保存済み：確認済み」と「未保存の変更があります」を表示する。金額や交通区分を戻しても、外れた確認チェックが保存済み状態と異なる間は未保存と表示する。確認チェックも戻すと表示が消える。保存成功時は保存済み状態を更新し、失敗時は入力値と差分を保持する。 |
| UI-007 | 終了済み釣行の概要ラベルと釣果履歴の見出しを「この釣行の釣果」に揃えた。 |

## 変更ファイル

| ファイル | 変更理由 |
| --- | --- |
| `src/components/FishingScreen.vue` | 詳細釣行の操作ボタンと終了済み釣行の釣果表記 |
| `src/components/LedgerRecordsScreen.vue` | 事後登録の各ボタンに説明を関連付け |
| `src/components/TripExpenseEditor.vue` | モーダル内の配置、スクロール、保存済み状態と入力の差分表示 |
| `tests/e2e/fishing-ledger-records.spec.ts` | 既存の登録試験にUIと再読み込みの確認を追加し、比較用画面を撮影 |
| 本報告書と `docs/fishing-ledger-2027-phase2-1-screenshots/` | レビュー用の検証記録と合成データの画面 |

## 検証

| 実行範囲 | 結果 |
| --- | --- |
| 費用・購入・事後登録の単体試験 | 7件成功、0件失敗 |
| 実績登録と釣行編集の対象E2E（デスクトップ／モバイル相当のChromium） | 18件成功、0件失敗 |
| 実績登録の対象オフライン試験（デスクトップ／モバイル相当のChromium） | 2件成功、0件失敗 |
| アプリとE2EのTypeScript型検査、本番ビルド、`git diff --check` | すべて成功。本番ビルドに既存のチャンクサイズ警告あり。 |

合成データで、320 CSS px幅での操作ボタンの折り返しとタップ領域、入力スクロール中の合計・保存の表示、320 × 320 CSS pxの可視領域での入力と操作欄への到達を確認した。保存成功・失敗・入力を戻したときの表示、消去確認の取消・承認、ブラウザー再読み込み後の費用と購入の保持も確認した。オフライン試験ではブラウザープロファイルの再起動後の保持を確認した。

iOS Safariなどの実機で、ソフトウェアキーボード表示時のスクロールや端末固有のセーフエリアは未検証。全単体・全E2E・全オフラインスイートの一括実行は対象外。

## 代表画面

| 画面 | デスクトップ | モバイル相当 |
| --- | --- | --- |
| 終了済みの詳細釣行 | [詳細釣行](fishing-ledger-2027-phase2-1-screenshots/desktop-trip-detail.png) | [詳細釣行](fishing-ledger-2027-phase2-1-screenshots/mobile-trip-detail.png) |
| 事後登録形式の選択 | [登録形式の選択](fishing-ledger-2027-phase2-1-screenshots/desktop-registration-options.png) | [登録形式の選択](fishing-ledger-2027-phase2-1-screenshots/mobile-registration-options.png) |
| 保存済みの費用を編集中 | [釣行費用](fishing-ledger-2027-phase2-1-screenshots/desktop-detail-expense.png) | [釣行費用](fishing-ledger-2027-phase2-1-screenshots/mobile-detail-expense.png) |

## Git

指定の作業ブランチ `feat/fishing-ledger-2027` を継続使用。HEADは `afa93f7`。工程2.1の変更は未ステージ・未コミットでレビュー承認待ち。
