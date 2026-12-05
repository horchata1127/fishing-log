# RC54 SMITH くるん タイプ2 カタログ追加

2026-12-05。RC54は未使用だったため、その番号を採用した。既存の `feat/rc50-lesley-catalog` を継続使用し、RC53のコミット `5d829c3` を保持して追加した。新しいブランチ・PRは作成しない。[Draft PR #50](https://github.com/horchata1127/fishing-log/pull/50) に両モデルを含める。マージ・自動マージは行わない。

## 仕様・件数

[SMITH公式](https://www.smith.jp/product/trout/kurun/kurun.html) で45mm・1.5g・13色、タイプ2はウエイト球2個であることを確認した。既存タイプ1の名称・カテゴリと揃え、登録名は「くるん タイプ2」、カテゴリは「その他」。タイプⅡ、タイプII、Type 2、Type2、KURUN Type II等の別名を持つ。既存SMITHメーカーと「くるん」シリーズを再利用し、シリーズがなければ保留する。浮力やラトルなど公式に定義されていない仕様は追加しない。

| 標準マニフェスト | RC53前 | RC53後 / RC54前 | RC54後 |
| --- | ---: | ---: | ---: |
| シリーズ（メーカー別） | 33 | 34 | 34 |
| モデル | 96 | 97 | 98 |
| カラー（モデル別） | 1,731 | 1,739 | 1,752 |

| 提供Version 12 + RC53 / RC54のみ適用 | RC54前 | RC54後 |
| --- | ---: | ---: |
| メーカー | 81 | 81 |
| シリーズ | 159 | 159 |
| モデル | 387 | 388 |
| カラー | 3,713 | 3,726 |
| 外観 | 1,445 | 1,458 |

原本はRC53未適用なので、検証では最初にRC53だけを適用し、その状態をRC54の比較元にした。アプリの統一更新では過去パックの不足分も対象になるため、端末の全追加件数は上表とは異なる場合がある。

## 全カラー・外観・商品リンク

全色の番号・名称は公式の13色共通チャートと照合した。01〜13を一括コピーせず、見本の可視面と、取得できたタイプ2のパッケージ写真を色ごとに比較。表の配色は既存48色パレットへの近似であり、不可視面は未登録。重量球の数や形状は配色データに転用しない。

| 番号 | 名称 | 可視面パレット | 属性 | 外観の扱い | 採用商品ページ |
| --- | --- | --- | --- | --- | --- |
| 01 | FLピンク | pink | fluorescent | タイプ1と一致、再利用 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262132) |
| 02 | クリアーピンクBP | pink | transparent | 同上 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262179) |
| 03 | FLレッドピンク | red, pink | fluorescent | 独立登録。赤・ピンクの両色を確認 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262190) |
| 04 | クリアーレッド | red | transparent | タイプ1と一致、再利用 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262198) |
| 05 | FLチャート | chartreuse | fluorescent | 同上 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262204) |
| 06 | クリアーチャート | chartreuse | transparent | 同上 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262210) |
| 07 | FLライムチャート | lime | fluorescent | 同上 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262216) |
| 08 | カラシ | mustard | 追加なし | 共通公式見本のタイプ2・可視面を確認、再利用 | [SMITH公式・両タイプ掲載](https://www.smith.jp/product/trout/kurun/kurun.html) |
| 09 | クリアーオリーブ | olive | transparent | タイプ1と一致、再利用 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262230) |
| 10 | マットクリアーブラウン | brown | transparent, matte | 同上 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262237) |
| 11 | マットブラウン | brown | matte | 同上 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262244) |
| 12 | オリーブドラブ | olive | 追加なし | 同上 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262250) |
| 13 | マットブラック | black | matte | 同上 | [城峰・Type2](https://www.fishing-shop-jh.com/?pid=193262256) |

外観は13/13色を登録し、そのうち12色は照合済みのタイプ1標準データを再利用、03だけ独立した2色データを登録する。タイプ1の「FLレッドピンク」の既存外観（redのみ）やユーザー編集済み外観は変更しない。写真未許諾のため、全13色で既存SVGの配色プレビューを表示する。

色別リンクは12件、残り1色は公式製品ページへのリンク。城峰08の掲載履歴・検索結果は見つかったが、`pid=193262221` は実ブラウザーで404だったため採用しない。タイプ1のSKUで代用しない。公式ページは両タイプの仕様と共通色見本を掲載しており、08もタイプ2の仕様を照合した上で採用した。

## 画像・利用条件・情報源

- [公式製品ページ](https://www.smith.jp/product/trout/kurun/kurun.html)：仕様、全13色の番号・名称、共通色見本。公式画像13点を実ブラウザーでdecode確認。
- [城峰Type2カテゴリ](https://www.fishing-shop-jh.com/?gid=3204460&mode=grp&sort=n)：タイプ2の候補調査。採用した12商品はHTTP 200、商品タイトルのType2・1.5g・色番号・色名と本文45mmを確認。対応する画像12点もdecode成功。
- [キャスティングふじみ野店](https://castingnet.jp/shop/detail.php?no=269650&s=43)：タイプ2の入荷、タイプ1＝1.1g・ウエイト1個とタイプ2＝1.5g・ウエイト2個の相違を確認。色別通販SKUは取得できなかった。
- [SMITH利用条件](https://www.smith.jp/html/201308-attetion.html)、[城峰の利用案内](https://www.fishing-shop-jh.com/?mode=sk)：公開内容を確認したが、外部画像の埋め込み許諾は確認できなかった。

画像候補は公式13 URL＋城峰12 URL＝25 URL、decode成功25、アプリへの外部画像登録0、商品画像のリポジトリ同梱0。確認用の画像一覧はOSの一時ディレクトリだけに保存した。配色の確認と画像の埋め込み許諾は別判定。

詳細な色別URL・画像URL・表示可否・外観は [SOURCE_REVIEW.json](SOURCE_REVIEW.json)。再調査は `node scripts/check-kurun-rc54.mjs`。

## 実装・データ保護

RC54をRC53と独立したカタログパック・履歴リビジョンとして追加。統一マニフェスト、既存の加算専用プランナーとトランザクション、外観保存形式を使用する。RC54の外観は明示確認済みデータだけを使用し、色名からの自動推測へはフォールバックしない。DBスキーマ・DBバージョン・バックアップ形式は変更しない。

外部参照の販売店許可対象を、SMITHについては城峰・個別色商品・確認済みドメインに限定して拡張した。利用条件出典がなければ商品リンクは表示しない。既存のタイプ1の13参照や商品URLは変更していない。メーカー・シリーズ・モデル・重量・長さ・番号・色名の一致でタイプ2を解決する。

原本を読み取り専用でインポートし、RC53適用後にRC54を適用。既存全テーブルのIDと値、釣行・釣果・所有情報、タイプ1商品リンクの維持を検証した。外観3件目の書き込み失敗で新規モデル・カラー・外観が一括ロールバックすることも確認。エクスポート／再インポート後のRC54再適用は追加0件で、外観も増えない。原本の再読み込みによるバイト一致とSHA-256一致を確認した。[LOCAL_BACKUP_VALIDATION.json](LOCAL_BACKUP_VALIDATION.json) には件数とハッシュだけを保存し、個人レコードは含めない。新パックに所有情報・購入指定はない。

## 検証・画面キャプチャ

| 検証 | 結果 |
| --- | --- |
| 全単体テスト | 735成功、6スキップ、失敗0（741件） |
| RC54・提供Version 12バックアップ | 成功：タイプ1・RC53保持、全既存行保持、ロールバック、再適用の冪等性、原本不変 |
| RC53 / RC54のPC・モバイルオフライン | 4件成功：ブラウザー終了後のオフライン再起動、更新、再更新、保存済み外観・商品リンク表示 |
| 全E2E（PC・モバイル） | 256件成功、失敗0（7.0分）。RC53の回帰を含む |
| RC54最終E2E（全13色の選択） | PC・モバイル2件成功。13色を一色ずつ釣果フォームへ反映し、最後に保存。所有登録の重複防止、タイプ1の識別・リンク保持も確認 |
| アプリ型チェック・ビルド | 成功 |
| E2E型チェック | 成功 |

画面は全て合成データ。個人バックアップの画面撮影はしていない。

- [PC・タイプ2の外観と色別リンク](screenshots/desktop-chromium-type2-color.png)
- [モバイル・タイプ2の外観と色別リンク](screenshots/mobile-chromium-type2-color.png)
- [PC・タイプ1のIDとリンクを維持](screenshots/desktop-chromium-type1-preserved.png)
- [モバイル・タイプ1のIDとリンクを維持](screenshots/mobile-chromium-type1-preserved.png)
- [PC・釣果登録の選択](screenshots/desktop-chromium-catch-selection.png)
- [モバイル・釣果登録の選択](screenshots/mobile-chromium-catch-selection.png)
- [PC・オフライン](screenshots/offline-desktop-type2.png)
- [モバイル・オフライン](screenshots/offline-mobile-type2.png)

## 未確認事項

- 城峰08「カラシ」の個別商品ページは404。公式ページへフォールバック済み。
- キャスティングのタイプ2・色別通販URLは未取得。入荷案内まで確認。
- 外部画像の埋め込み許諾は未取得。SVG外観を使用。
- 実機iPhone Safariは未検証。モバイルE2EはChromiumのiPhone相当条件。
