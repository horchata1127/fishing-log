# RC55 RODIO CRAFT NOA-W 2.4g

2026-12-05。RC55が未使用であることを確認し、`feat/rc50-lesley-catalog` を継続使用した。RC53 `5d829c3`、RC54 `bcb0f9b` を保持し、[既存Draft PR #50](https://github.com/horchata1127/fishing-log/pull/50) に追加する。新規ブランチ・PR・自動マージ・マージは行わない。

## 登録内容・件数

RODIO CRAFT / NOA-W / NOA-W 2.4g、スプーン、2.4g。全長24.5mmもウインズとFish Hookの商品情報で確認したため登録した。それ以外の未確認スペックは追加しない。

既存データはNOA、NOA S、NOA Jr.が別シリーズで、NOA(B/Jr./Boss)の未特定モデルも残っている。NOA-Wも専用シリーズとし、これらのID・名称・構成は変更しない。通常NOAの共有外観・写真ファミリーには接続しない。

| 標準マニフェスト | RC55前 | RC55後 |
| --- | ---: | ---: |
| シリーズ（メーカー別） | 34 | 35 |
| モデル | 98 | 99 |
| カラー（モデル別） | 1,752 | 1,758 |

| 提供Version 12にRC53・54適用後 | RC55前 | RC55後 |
| --- | ---: | ---: |
| メーカー | 81 | 81 |
| シリーズ | 159 | 160 |
| モデル | 388 | 389 |
| カラー | 3,726 | 3,732 |
| 外観 | 1,458 | 1,458 |

原本はRC53・54未適用なので、ローカルの隔離DBへインポートし、その2パックを適用してからRC55を比較した。アプリの統一更新では過去パックの不足分も追加対象になる。

## 通常6色・色別商品リンク

[BackLash（全6色）](https://www.backlash.co.jp/item/4573151263984/) と [ウインズ](https://store.shopping.yahoo.co.jp/windsweb2/rodeo-noaw24.html) で番号と名称を照合した。80はウインズの「N.03」を登録名とし、BackLashの「No.3」、他店の「N.O 3」「N 03」も別名として保持する。年度付きシグネイチャー名も、この製品の通常6色に含まれているためstandard区分とした。

| 番号 | 登録名 | JAN | 採用商品ページ |
| --- | --- | --- | --- |
| 01 | ゴールド | 4573151263984 | [城峰](https://www.fishing-shop-jh.com/?pid=177236084) |
| 02 | シルバー | 4573151263991 | [城峰](https://www.fishing-shop-jh.com/?pid=177236087) |
| 80 | N.03 | 4573151264004 | [タックル オール★スター](https://tackleallstar.com/products/4573151264004) |
| 82 | 2014ノブカラー | 4573151264011 | [タックル オール★スター](https://tackleallstar.com/products/4573151264011) |
| 93 | 2018松本カラー | 4573151264028 | [城峰](https://www.fishing-shop-jh.com/?pid=177236108) |
| 94 | 2019早乙女カラー | 4573151264035 | [タックル オール★スター](https://tackleallstar.com/products/4573151264035) |

6 URLすべて実ブラウザーでHTTP 200、NOA-W・2.4g・番号・色名を確認。JANは商品本文、または公開商品JSONのbarcode/SKUで照合した。キャスティングのJAN別URLも調査したが、HTTP 202の確認画面で商品内容を取得できず採用しなかった。

候補画像6点は実ブラウザーでdecode成功。外部表示許諾は未確認のため、外部画像登録0、商品画像のリポジトリ同梱0。全6色は既存の汎用SVGで表示する。通常NOAの同じ番号・名前であっても、外観・写真・共有カラーIDを流用しない。新たな配色推測も行わない。

## 限定色・ショップオリカラ調査

NOA-W / ノアW / ノアダブルと、限定・オリカラ・オリジナルカラー・1091の組み合わせを検索し、城峰のNOA-W専用カテゴリ、BackLash、吉や、HAMA等の掲載情報も調査した。今回の範囲では、NOA-W専用と確定できる追加の限定色・ショップオリカラは確認できなかった。存在しないと断定するものではない。

検索結果に含まれる通常NOA・NOA Jr.・NOA B等の1091／ショップカラーは、NOA-Wとして登録していない。未確認の限定色を作らず、確認済みの通常6色だけを追加した。

## 表記揺れ・重複防止・互換性

NOA W、NOAW、ノアW、ノア-W、ノアダブル、全角文字、空白違い、複数のハイフン表記を明示的な別名で照合する。既存シリーズ・モデルが一致すればIDと表示名を維持する。既存モデルの重量・全長が不明／矛盾する場合、同じ製品が別シリーズにある場合、複数候補がある場合は、追加せず保留する。通常の「NOA 2.4g」をNOA-Wとは解釈しない。

既存の別名表記でも色別商品リンクを利用できるよう、共通外部参照に任意のseriesAliases/modelAliasesを追加した。別名がない既存参照の照合条件は維持し、重量・全長・カラー番号の一致は引き続き必須。

また、旧データで「NOA W」がNOAシリーズ内に登録されていても、通常NOA共有写真の対象から除外する。誤配置を自動移動せず、保留して既存ID・写真ファイルを維持する。

DBスキーマ・DBバージョン・バックアップ形式は変更しない。新カタログに所有情報・購入指定はない。Version 12原本で既存全行のID・値、通常NOAの商品リンク、RC53・54、釣行・釣果・所有・外観の保持を確認した。途中挿入失敗時のロールバック、再エクスポート／インポート後の追加0件、原本のバイト一致・SHA-256一致も確認済み。[LOCAL_BACKUP_VALIDATION.json](LOCAL_BACKUP_VALIDATION.json) は件数とハッシュのみで、個人レコードを含まない。

## 検証方針・実行結果

実装中は変更対象と依存関係に限定した。共通外部参照の別名照合とNOA写真ファミリー判定を変更したため、通常NOA写真、既存外部リンク、カタログ更新トランザクション、釣果登録まで範囲を広げた。RC53レスリーとRC54くるんも回帰対象に含めた。

| 実装中の検証 | 結果 |
| --- | --- |
| 関連単体12ファイル・137件 | 136成功、既存スキップ1、失敗0 |
| 関連E2E 5ファイル・PC/モバイル | 34成功。6色すべての選択、所有登録、釣果保存、別名ID保持、SVG、既存商品リンク、NOA画像障害、RC53・54回帰 |
| 関連オフライン4ファイル・PC/モバイル | 8成功。通常NOA写真、RC53、RC54、RC55をブラウザー終了後の圏外起動・更新・再更新・表示で確認 |
| Version 12実原本の隔離DB検証 | 1成功。カタログ整合性、冪等性、既存全行保持、原本不変 |
| E2E型チェック、アプリ型チェック、ビルド | 成功 |
| 商品リンク6件・候補画像6点 | 6件HTTP 200、6画像decode成功。外部画像登録0 |

最終コードコミットに対して全単体・全通常E2Eを各1回実行し、対象コミットSHAと最終件数を [PR #50の最終検証欄](https://github.com/horchata1127/fishing-log/pull/50) に記録する。コード・テストをその後変更せず、同じコミットをレビュー対象とする。現在のCIはmainへのpush時のビルド／デプロイのみで、同等のPRフルテストがないためローカルで1回行う。実装中に全E2Eを繰り返していない。

未実行は全オフラインスイートと実機iPhone Safari。オフラインは影響のある4ファイルで通常NOA・3追加パック・PWAの圏外再起動を検証できるため、無関係な全ケースは再実行しない。テスト削除・無効化・スキップ追加は行っていない。

関連単体：`rc55-noaw`、`rc53-lesley`、`rc54-kurun`、`lure-external-catalog`、`rodio-rc47`、`noa-external-images`、`noa-followup-links`、`noa-model-photo-links`、`rc43-photos`、`rc34-planner`、`rc34-apply`、`catch-registration`。

## キャプチャ・情報源・未確認事項

全キャプチャは合成データで、個人バックアップの画面は撮影していない。

- [PC 色別リンクと汎用SVG](screenshots/desktop-chromium-catalog.png) / [モバイル](screenshots/mobile-chromium-catalog.png)
- [PC 釣果登録](screenshots/desktop-chromium-catch-selection.png) / [モバイル](screenshots/mobile-chromium-catch-selection.png)
- [PC 別名・ID保持](screenshots/desktop-chromium-alias-preserved.png) / [モバイル](screenshots/mobile-chromium-alias-preserved.png)
- [PC オフライン](screenshots/offline-desktop-catalog.png) / [モバイル](screenshots/offline-mobile-catalog.png)

仕様・全6色の情報源は前記BackLashとウインズ。全長は [Fish Hook](https://www.fish-hook.net/products/%E3%83%AD%E3%83%87%E3%82%AA%E3%82%AF%E3%83%A9%E3%83%95%E3%83%88-noa-w%E3%83%8E%E3%82%A2-%E3%83%80%E3%83%96%E3%83%AB-2-4g) とも照合した。色別画像URL・JAN照合結果・利用条件ページ・限定色の調査範囲は [SOURCE_REVIEW.json](SOURCE_REVIEW.json)。再調査は `node scripts/check-noaw-rc55.mjs`。

未確認事項は、NOA-W専用限定色／ショップオリカラの追加情報、キャスティングの有効な商品内容、外部画像の埋め込み許諾、実機Safari。未確認色・配色・画像は登録していない。
