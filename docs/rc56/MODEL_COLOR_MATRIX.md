# RC56 モデル別カラー展開確認表

確認日：2026-12-07（日本時間）。対象はFOCUS監修のVIBESオリーブ／霞オリーブのみ。FORODOXカラー、キビパニのダイゴリミテッドブラウン、別製品のFOCUSカラーは含めない。

| モデル | 全長 / 重量 | VIBESオリーブ JAN | 霞オリーブ JAN | 判定 |
| --- | --- | --- | --- | --- |
| PaniCra' SR | 32mm / 3.0g | 4525807316162 | 4525807316179 | 2色登録 |
| PaniCra' MR | 32mm / 3.4g | 4525807316315 | 4525807316322 | 2色登録 |
| PaniCra' DR | 32mm / 3.6g | 4525807316469 | 4525807316476 | 2色登録 |
| PaniCra' DR-HF | 32mm / 2.9g | 4525807316612 | 4525807316629 | 2色登録 |
| PaniCra' DR Rattle | 32mm / 3.2g | 4525807316766 | 4525807316773 | 2色登録 |
| PaniCra' DDR | 32mm / 3.8g | 4525807279467 | 4525807285918 | 2色登録 |
| Chibi PaniCra SR | 25mm / 1.4g | 4525807340242 | 4525807340259 | 既存2色を再利用 |
| Chibi PaniCra SR-SS | 25mm / 1.5g | 4525807340266 | 4525807340273 | 既存2色を再利用 |
| Chibi PaniCra DR | 25mm / 1.4g | 4525807340280 | 4525807340297 | 既存2色を再利用 |
| Chibi PaniCra DR-SS | 25mm / 1.6g | 4525807340303 | 4525807340310 | 既存2色を再利用 |

JAN・仕様は[TIMON パニクラ'公式](https://www.jackall.co.jp/timon/products/lure/crank/panicra/)と[ちびパニクラ公式](https://www.jackall.co.jp/timon/products/lure/crank/chibi_panicra/)でモデル別に確認した。実行時にも各色のDOM内のJANとモデル別仕様表を照合する。[公式・販売店の検証明細](SOURCE_REVIEW.json)。

[Fish Hook ダッシュ](https://www.fish-hook.net/products/timon-panicra-dash-series)および[ちびパニクラFOCUS](https://www.fish-hook.net/products/timon-focus-chibi-panicra)では、表示されるモデル・色の選択肢だけでなく公開商品JSONの実在variantを20組個別に照合した。色番号はダッシュでは店舗表示#14/#15、ちびでは#1/#2。メーカー共通カラー番号と確認できないため、標準マスターのcolorCodeは全組空欄とし、店舗番号はモデル内の表示別名と調査資料にだけ保持する。JANは各組の個別確認値であり、連番推測や別モデルからの流用はしていない。

旧PaniCraのMR 3.3g・DR-HF 2.8gと、ダッシュのMR 3.4g・DR-HF 2.9gは別製品として扱う。SRやDRのように重量が同じ場合も、アポストロフィーなしの旧モデル名をダッシュの別名に含めない。ダッシュは専用シリーズ`PaniCra'`として追加する。ちびパニクラは既存シリーズ・モデルを使う。全角英字・空白・ダッシュ記号・バイブス表記等は明示した別名と既存の正規化規則で照合し、保存済みの名称・IDは書き換えない。

未確認モデルは[保留表](PENDING.md)に分離する。
