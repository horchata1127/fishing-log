# RC56 商品リンク検証

採用20 URLすべてについて実ChromiumでHTTP 200とモデル・カラー対応を確認した。城峰釣具店の色別単品11 URL、Fish Hookのモデル・色指定variant 9 URL。JAN別の20組は[カラー展開確認表](MODEL_COLOR_MATRIX.md)、URL・タイトル・判定は[SOURCE_REVIEW.json](SOURCE_REVIEW.json)のproductsに記録している。`node scripts/check-panicra-rc56.mjs`で再検証できる。

| モデル | VIBESオリーブ | 霞オリーブ |
| --- | --- | --- |
| パニクラ' SR | [城峰](https://www.fishing-shop-jh.com/?pid=188051493) | [Fish Hook](https://www.fish-hook.net/products/timon-panicra-dash-series?variant=50169910100272) |
| パニクラ' MR | [城峰](https://www.fishing-shop-jh.com/?pid=188051782) | [城峰](https://www.fishing-shop-jh.com/?pid=188051819) |
| パニクラ' DR | [城峰](https://www.fishing-shop-jh.com/?pid=188052213) | [城峰](https://www.fishing-shop-jh.com/?pid=188052214) |
| パニクラ' DR-HF | [城峰](https://www.fishing-shop-jh.com/?pid=188052428) | [城峰](https://www.fishing-shop-jh.com/?pid=188052435) |
| パニクラ' DRラトル | [城峰](https://www.fishing-shop-jh.com/?pid=188052977) | [城峰](https://www.fishing-shop-jh.com/?pid=188052981) |
| パニクラ' DDR | [城峰](https://www.fishing-shop-jh.com/?pid=188052791) | [城峰](https://www.fishing-shop-jh.com/?pid=188052795) |
| ちびパニクラ SR | [Fish Hook](https://www.fish-hook.net/products/timon-focus-chibi-panicra?variant=68489952133424) | [Fish Hook](https://www.fish-hook.net/products/timon-focus-chibi-panicra?variant=68490117873968) |
| ちびパニクラ SR-SS | [Fish Hook](https://www.fish-hook.net/products/timon-focus-chibi-panicra?variant=68489953050928) | [Fish Hook](https://www.fish-hook.net/products/timon-focus-chibi-panicra?variant=68490117906736) |
| ちびパニクラ DR | [Fish Hook](https://www.fish-hook.net/products/timon-focus-chibi-panicra?variant=68490117939504) | [Fish Hook](https://www.fish-hook.net/products/timon-focus-chibi-panicra?variant=68490117972272) |
| ちびパニクラ DR-SS | [Fish Hook](https://www.fish-hook.net/products/timon-focus-chibi-panicra?variant=68490118005040) | [Fish Hook](https://www.fish-hook.net/products/timon-focus-chibi-panicra?variant=68490118037808) |

城峰の単品はタイトルの型・色・記載仕様を照合し、11件中10件は本文JANも公式と一致した。SRのVIBESオリーブの商品番号は`452580726162`（12桁）で公式JANと一致しないため、JANの根拠には使用していない。この行のJANは公式のSR専用値`4525807316162`を採用し、販売店リンクは品名・型・3.0g・32mm・色名の一致に基づく。釣具のポイントの同色SR個別ページも追加照合した。Fish Hookは各variantの実在・モデル・色を公開商品JSONで照合し、そのvariant URLが200で製品ページを返すことも確認した。複数モデルの選択肢の直積から展開を推測していない。

既存ちびパニクラ7組のキャスティング参照は、今回すべてHTTP 202・空タイトルの確認画面となった。[CASTING_HELD.json](CASTING_HELD.json)に結果を保持し、同じ既存カラーに対する外部参照を検証済みFish Hook variantへ差し替えた。旧参照定義は元ファイルに保持するが、参照リストの組立時に置き換え、二重一致でリンクが消えることを防ぐ。残るDRのVIBESにも確認済みvariant参照を追加した。既存DBのカラー行は変更しない。

指定されたshop-proのwww付き2 URLは証明書のホスト名不一致で取得できず、証明書検証を無効にせず同店のwww.fishing-shop-jh.comで対象グループを調査した。釣具のポイントのSR個別商品、上州屋の入荷情報、吉やのロデオ版、キビパニ等の公式ページも追加調査した。[追加調査記録](ADDITIONAL_RESEARCH.json)。

TIMON公式個別ページは調査資料に限定し、アプリには販売店の通常外部リンクを登録する。[城峰の公開方針](https://fishing-shop-jh.com/?mode=privacy)・[Fish Hook利用規約](https://www.fish-hook.net/policies/terms-of-service)・[キャスティング利用規約](https://store.castingnet.jp/shop/customer/agree.aspx)も確認した。従来の方針どおり別タブで原ページを開く。画像転載・埋め込みの許諾は未確認のため、新規画像・配色推測は登録せず汎用SVGを使う。
