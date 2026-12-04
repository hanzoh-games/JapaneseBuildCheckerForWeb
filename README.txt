Pob.cool（勝手に！）日本語翻訳ツール
========================================

pob.cool(ブラウザで動く Path of Building)の画面を日本語で表示するツールです。Path of Exile 1 と Path of Exile 2 の両方で使えます。
アイテム・ジェム・パッシブの名前と効果の文、左の一覧の数値、マウスカーソルを合わせた時のウィンドウ、メニューなど、全ての画面の言葉を日本語で表示します。
PC に Path of Building をインストールしなくても、ブラウザでビルドの攻撃力と防御力を日本語で確認できます。

この機能を動作させるために、別途ブラウザ用の拡張機能(Tampermonkey)を使用します。
Pob.cool（勝手に！）日本語翻訳ツールは、その拡張機能の土台を利用して動作するスクリプトです。


■ できること

・ゲームの言葉(アイテム・ジェム・パッシブの名前など)は公式の日本語で、Path of Building にしかない言葉は分かりやすい日本語で表示します。
・日本語の名前や効果の文で、アイテムとジェムを検索できます(英語でも検索できます)。
・入力欄を右クリックすると、日本語で入力できます。
・ゲームの日本語画面でコピーした装備の文を、そのまま貼り付けて読み込めます。
・左の一覧の大事な行に「★」、弱い値に「▼」を付けます。「★」が付いた DPS の行にマウスカーソルを合わせると、その数値の意味を表示します。
・ノードや装備にマウスカーソルを合わせた時のウィンドウの一番上に、総合 DPS と耐久値の変化を表示します。
・画面の右上の枠で、計算の想定を「ボス想定」と「隠れ家想定」(ゲーム画面の数値と比べる時)で切り替えられます。
・アイテム画面の並びを見やすくし、右クリックのメニューで装備・取り外しなどができるようにしました。


■ インストール方法

1. Tampermonkey をインストールする
   ① 下のアドレスをコピーして、ブラウザの一番上のアドレス欄に貼り付け、Enter キーを押す
      ・Chrome: https://chromewebstore.google.com/detail/dhdgffkkebhmkfjojejmpbldmpobfkfo
      ・Edge: https://microsoftedge.microsoft.com/addons/detail/iikmkjmpaadaobahmlepeloendndfphd
   ② 開いた Tampermonkey のページの右上にある、青いボタン「Chrome に追加」(Edge は「インストール」)を押す
   ③ 確認画面の「拡張機能を追加」(Edge は「拡張機能の追加」)を押す
2. Tampermonkey の「ユーザー スクリプトを許可する」を有効にする
   ① ブラウザの一番上のアドレス欄に chrome://extensions(Edge は edge://extensions)を入力して、Enter キーを押す
   ② Tampermonkey の「詳細」ボタンを押す
   ③ 「ユーザー スクリプトを許可する」の右のスイッチを押して、青くする
3. Pob.cool（勝手に！）日本語翻訳ツールをインストールする
   ① 下のアドレスをコピーして、ブラウザの一番上のアドレス欄に貼り付け、Enter キーを押す
      https://raw.githubusercontent.com/hanzoh-games/JapaneseBuildCheckerForWeb/main/JapaneseBuildCheckerForWeb.user.js
   ② 開いた Tampermonkey の画面の「インストール」ボタンを押す
      ・Tampermonkey の画面では、プログラム名の「Japanese Build Checker for Web」と表示されます

「全部のサイトのデータの読み取りと変更」と表示されても大丈夫です
これは Tampermonkey が、いろいろなサイト用の機能を動かせる道具だから表示されます。Pob.cool（勝手に！）日本語翻訳ツールが動くのは pob.cool だけで、他のサイトでは何もしません。


■ 最初にすること

① 下のアドレスをコピーして、ブラウザの一番上のアドレス欄に貼り付け、Enter キーを押す
   ・Path of Exile 1: https://pob.cool/poe1
   ・Path of Exile 2: https://pob.cool/poe2
② 画面の上の真ん中に表示されるお知らせの、青いボタン「OK」を押す
③ 画面の左上の「読み込み/書き出し」を押す
④ キャラクターデータを、次の(1)か(2)の方法で読み込む

・初めて開いた時は、日本語データの準備に少し時間がかかります(画面の上のお知らせに、進み具合を表示します)。

(1) Path of Exile から直接読み込む(自分のキャラクターだけ)
  ① 右側の一番上の「自分のアカウントから読み込む」(Path of Exile 2 は「キャラクターの読み込み」)にある、「Path of Exile で認証」を押す
  ② 開いたウィンドウで、Path of Exile のアカウントでログインする
  ③ 表示される許可画面(英語)で、チェックマークを入れて許可する(許可画面は2つ表示されます)
  ④ 「データを読み込むキャラクターを選択:」の下の「リーグ:」の右の欄で、リーグを選ぶ
  ⑤ その下の欄で、読み込むキャラクターを選ぶ
  ⑥ その下の「読み込み:」の右の「パッシブツリーとジュエル」を押す(パッシブツリーとジュエルを読み込みます)
     ・「パッシブツリーを読み込むと、現在のツリーは上書きされます。」と表示された時は、「読み込み」を押す
  ⑦ その下の「アイテムとスキル」を押す(装備とスキルを読み込みます)

(2) poe.ninja のデータを読み込む(自分のキャラクターと、参考にするキャラクター)
  ① poe.ninja のキャラクターのページで、インポートコードをコピーする
  ② 右側の「ビルドを読み込むには、URL かコードをここに入力:」の下の欄を右クリックし、メニューの「貼り付け」を押す
  ③ その下の「読み込み」を押す


■ 更新について

Pob.cool（勝手に！）日本語翻訳ツールが新しくなると、Tampermonkey が自動で入れ替えます(Tampermonkey の初期設定では、約1日ごとに確認します)。開いたままの pob.cool の画面では、F5 キーを押して読み込み直してください。


■ 困った時

・日本語で表示されない
  「インストール方法」の2番を、もう一度行ってください。
・ブラウザのメモリ使用量が多い
  Web 版の Path of Building は、メモリを 2〜3GB 程度使用します。使い終わったら、pob.cool のタブを閉じてください。
・Path of Exile 2 のキャラクターを読み込むと、左手の武器が外れて、DPS が表示されない
  「読み込み/書き出し」画面の「アイテムとスキル」(アプリ版は「Items and Skills」)を、もう一度押してください。
・アプリ版の Path of Building と数値が違う
  ① 両方とも、新しいビルドを作成してから、キャラクターを読み込んでください(画面の左上の「<< 戻る」を押し、次の画面の「新規」を押すと、新しいビルドになります。アプリ版は「<< Back」と「New」です)。別のキャラクターのビルドに読み込むと、前のキャラクターの設定が残り、数値が変わります。
  ② 両方とも、画面の左の「メインスキル:」(アプリ版は「Main Skill:」)の下の欄で、同じスキルを選んでください。
  ③ 両方の「条件設定」画面(アプリ版は「Configuration」)の設定を同じにしてください。ビルドのコードを読み込むと、コードに保存された条件設定も一緒に読み込まれます。
  ④ それでも違う時は、Web 版とアプリ版の Path of Building の更新時期が異なっている可能性があります。画面の左下の「Version」を確認してください。


■ データについて

Pob.cool（勝手に！）日本語翻訳ツールには、ゲームデータが入っていません。ゲームの言葉の日本語は、利用者のブラウザが次の公開データを取得して使います。利用者の情報をどこかへ送ることはありません。ゲームのファイルを読んだり、書き換えたりすることもありません。

・RePoE(Path of Exile 1 の英語と日本語): https://github.com/repoe-fork
・dat-export(名前と説明の英語と日本語): https://github.com/repoe-fork/dat-export
・go-pob-data(Path of Exile 2 の効果の文の英語と日本語): https://github.com/Vilsol/go-pob-data

計算と画面には、次の物をそのまま使っています。
・Path of Building Community: https://github.com/PathOfBuildingCommunity/PathOfBuilding
・Path of Building Community(Path of Exile 2 用): https://github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2
・pob.cool(Path of Building をブラウザで動かすサイト): https://pob.cool/

貼り付けた装備の文の見出しの日本語は、次の物に合わせています。
・Sidekick: https://github.com/Sidekick-Poe/Sidekick

Pob.cool（勝手に！）日本語翻訳ツールは、Grinding Gear Games とは関係ありません。また、Path of Building Community と pob.cool の公式の物ではありません。
This product isn't affiliated with or endorsed by Grinding Gear Games in any way.


ライセンス: MIT(LICENSE を参照してください)
