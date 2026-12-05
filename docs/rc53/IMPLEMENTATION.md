# RC53 Lesley 50HF カタログ追加

同じDraft PR #50へのRC54「SMITH くるん タイプ2」の追加結果は [RC54実装報告書](../rc54/IMPLEMENTATION.md) を参照。RC53の既存コミット `5d829c3` を保持し、同じブランチに独立リビジョンを追加した。両追加後の標準マニフェストは34シリーズ・98モデル・1,752カラー。以下のRC53の件数・検証記録はRC53完了時点のもの。

続くRC55「NOA-W 2.4g」は [RC55実装報告書](../rc55/IMPLEMENTATION.md) を参照。3パック追加後は35シリーズ・99モデル・1,758カラー。同じDraft PR #50内でRC53・54のコミットとデータを保持している。

依頼名はRC50。RC50（PALMS）、RC51（ROB LURE）、RC52（総合監査）が既存文書で使用済みのため、次の空き番号RC53を使用した。2026-12-05時点のorigin/main `e1c4f5e`から、指定の `feat/rc50-lesley-catalog` を作成した。

## 追加内容と件数

既存RODIO CRAFTを再利用し、Lesley / Lesley 50HFを追加。ミノー、50mm、F、詳細浮力「ハイフローティング」。重量1.6gはt-Routeとトラウトアイランドの記載を照合して登録した。ラトル・配色・所有情報は追加しない。メーカー公式Webがないため販売店の名称を採用する、というユーザーの追加指示に従って販売店情報で名称・番号・全8色を確定した。証拠は販売店確認として記録する。

| 集計対象 | 項目 | 追加前 | 追加後 |
| --- | --- | ---: | ---: |
| 統一標準マニフェスト | シリーズ（メーカー別） | 33 | 34 |
| 統一標準マニフェスト | モデル | 96 | 97 |
| 統一標準マニフェスト | カラー（モデル別） | 1,731 | 1,739 |
| 提供Version 12 + RC53のみ適用 | メーカー | 81 | 81 |
| 提供Version 12 + RC53のみ適用 | シリーズ | 158 | 159 |
| 提供Version 12 + RC53のみ適用 | モデル | 386 | 387 |
| 提供Version 12 + RC53のみ適用 | カラー | 3,705 | 3,713 |

提供原本の集計はRC53パック単独の適用結果。アプリの統一更新は過去パックの不足分も対象にするため、端末状態によって全体の追加件数は異なる。標準マニフェストの購入指定は従来のRC33分だけで、本追加に購入指定はない。

## 情報源・商品リンク・画像

調査日2026-12-05。全色共通の情報源は [t-Route商品ページ](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf)、同ページの公開商品JSONとカラーチャート、[釣具アニー](https://any-netshop.shop-pro.jp/?pid=193493678)。サイズ・重量・浮力は [トラウトアイランド](https://www.area-island.com/?pid=195076501) とも照合した。

全8色の色番号・名称はt-Routeのチャートとvariant一覧で一致。アニーでは01「クリア」、04「タケハニシルバー」の表記差があるため別名として保持した。ユーザー承認の販売店情報を採用し、「メーカー正式確認済み」とは扱わない。

| 番号 | 登録名 | 色別商品URL（t-Route） | 画像取得・登録状況 |
| --- | --- | --- | --- |
| 01 | クリアー | [商品](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf?variant=68170365370582) | 共通8色チャート読取済み。画像登録なし、SVG |
| 02 | トメノ神 | [商品](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf?variant=68170365403350) | 同上 |
| 03 | ゴルオリ | [商品](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf?variant=68170365436118) | 同上 |
| 04 | タケハニーシルバー | [商品](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf?variant=68170365468886) | 同上 |
| 05 | きかいだーB | [商品](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf?variant=68170365501654) | 同上 |
| 06 | シルバーバックタケゴリ | [商品](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf?variant=68170365534422) | 同上 |
| 07 | ノブワカサギ | [商品](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf?variant=68170365567190) | 同上 |
| 08 | コパーブラウン | [商品](https://t-route.net/products/lesley-50hf-%E3%83%AC%E3%82%B9%E3%83%AA%E3%83%BC50hf?variant=68170365599958) | 同上 |

色別8 URLすべてHTTP 200、商品HTML中の色名とvariant IDを確認。候補画像2点はChromiumでdecodeできた。うち1点は8色共通チャート、もう1点は商品写真。画像の保存先は一時ディレクトリのみで、商品画像はリポジトリに同梱していない。[利用規約](https://t-route.net/policies/terms-of-service) の著作権記載を確認したが外部埋め込みの許諾は確認できず、全8色で既存SVGフォールバックを使用する。

[城峰Lesleyカテゴリ](https://www.fishing-shop-jh.com/?gid=3232598&mode=grp&sort=n) の下位50HFカテゴリは調査時404で、色別商品URLを確定できなかった。[キャスティング新大宮バイパス店](https://castingnet.jp/shop/detail.php?no=269704&s=46)・[福岡店](https://castingnet.jp/shop/detail.php?no=270222&s=49) は入荷案内を確認できたが、色別通販SKUは確認できなかった。未確認URLは採用しない。

機械可読の照合結果は [SOURCE_REVIEW.json](SOURCE_REVIEW.json)。再照合は `node scripts/check-lesley-rc53.mjs`。

## データ保護と実装

既存の統一マニフェスト・更新プランナーにRC53を追加し、トランザクションと加算専用処理を再利用する。新規メーカーの作成は許可せず、既存RODIO CRAFTがなければ保留する。既存メーカー・モデル・カラーのIDや値は書き換えない。DBの構造とバックアップ形式は変更しない。

RC46〜RC48同様の外部参照解決を使用し、メーカー・シリーズ・モデル・重量・長さ・浮力・アクション・カラーを一致させた場合だけ商品リンクを表示する。別サイズや別色番号にリンクを流用しない。

Version 12原本は読み取りのみ。全テーブルの既存行が適用後にも同じID・値で存在すること、釣行・釣果・所有・配色の全体一致を検証した。意図的な3カラー目の挿入失敗でロールバックを確認。再エクスポート・インポート後の再適用は追加0件。原本の再読込によるバイト一致も確認した。[LOCAL_BACKUP_VALIDATION.json](LOCAL_BACKUP_VALIDATION.json) に件数とSHA-256のみ保存し、原本・個人レコードはコミットしない。

## 検証

| 検証 | 結果 |
| --- | --- |
| 単体全体 `npm.cmd test` | 734成功、6スキップ、失敗0（740件） |
| RC53単体・提供Version 12原本 | 成功：保存、ロールバック、重複防止、リンク一致 |
| RC53 PC / モバイルE2E | 2成功：検索、8色リンク、SVG、所有登録、新規釣果登録・既存釣果編集 |
| RC53 PC / モバイルオフライン | 2成功：SW準備後にブラウザーを終了し、オフライン再起動・更新・再更新・再起動後表示 |
| 全E2E 254件 | 254成功、失敗0（PC / モバイル、7.2分） |
| E2E型チェック | 成功 |
| `npm.cmd run build`（アプリ型チェック含む） | 成功 |
| 商品URL / 候補画像decode | 8 URL成功 / 2画像成功、画像登録0 |

画面キャプチャは全て合成データ。実バックアップを画面表示・撮影していない。

- [PC カタログ](screenshots/desktop-chromium-catalog.png)
- [モバイル カタログ](screenshots/mobile-chromium-catalog.png)
- [PC 色別商品リンクとSVG](screenshots/desktop-chromium-color-detail.png)
- [モバイル 色別商品リンクとSVG](screenshots/mobile-chromium-color-detail.png)
- [PC 釣果の選択](screenshots/desktop-chromium-catch-picker.png)
- [モバイル 釣果の選択](screenshots/mobile-chromium-catch-picker.png)
- [PC 新規釣果登録](screenshots/desktop-chromium-registration-picker.png)
- [モバイル 新規釣果登録](screenshots/mobile-chromium-registration-picker.png)
- [PC オフライン](screenshots/offline-desktop-catalog.png)
- [モバイル オフライン](screenshots/offline-mobile-catalog.png)

## 未確認事項

- メーカー一次情報は未取得。名称・番号・全8色の確定は、ユーザーの追加指示に基づき販売店情報を採用済みで、実装の保留事項ではない。
- 商品画像の外部表示許諾。表示技術確認の成功を許諾と見なしていない。画像は全て未登録。
- 実機iPhone Safariの動作。モバイル検証はChromiumのiPhone相当条件。
