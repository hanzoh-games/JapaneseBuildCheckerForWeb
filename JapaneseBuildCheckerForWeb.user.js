// ==UserScript==
// @name         Japanese Build Checker for Web
// @namespace    https://github.com/hanzoh-games/JapaneseBuildCheckerForWeb
// @version      0.15.4
// @description  pob.cool の Path of Building(Path of Exile 1・Path of Exile 2)を日本語で表示します。アイテム・ジェム・パッシブの名前と効果の文、左の一覧の数値、マウスカーソルを合わせた時のウィンドウ、メニューなど、全ての画面の言葉を日本語にし、日本語の名前でも検索できるようにします。ゲームの言葉の日本語データは、公開データ(RePoE など)から利用者のブラウザが取得します。
// @author       hanzoh-games
// @license      MIT
// @match        https://pob.cool/*
// @run-at       document-start
// @grant        none
// @sandbox      raw
// @homepageURL  https://github.com/hanzoh-games/JapaneseBuildCheckerForWeb
// @supportURL   https://github.com/hanzoh-games/JapaneseBuildCheckerForWeb/issues
// @updateURL    https://raw.githubusercontent.com/hanzoh-games/JapaneseBuildCheckerForWeb/main/JapaneseBuildCheckerForWeb.user.js
// @downloadURL  https://raw.githubusercontent.com/hanzoh-games/JapaneseBuildCheckerForWeb/main/JapaneseBuildCheckerForWeb.user.js
// ==/UserScript==

// This product isn't affiliated with or endorsed by Grinding Gear Games in any way.
// 計算と画面: Path of Building Community(Copyright (c) 2016 David Gowor。MIT)を、pob.cool(atty303/pob-web。Copyright (c) 2024 Koji AGAWA。MIT)で動かした物。
// ライセンスの全文は、同じ置き場所の LICENSE にある。
// 日本語データ: POE1 は RePoE(https://github.com/repoe-fork)と dat-export(https://github.com/repoe-fork/dat-export)。POE2 は、名前・説明が dat-export、
// 効果の文が go-pob-data(https://github.com/Vilsol/go-pob-data)。このスクリプトには入っていない(利用者のブラウザが取得する)。
// 貼り付けた装備の文の見出しの日本語(「アイテムクラス」など)は、Sidekick(Copyright (c) 2020 Dominique Alexandre。MIT)の
// data/poe1/ja/texts.json に合わせた(POE2 だけの見出しは、公式の日本語データの言葉)。
//
// 仕組み:
// 1. pob.cool は、PoB のファイル一式(root.zip)を「broker」という worker の中で読み込む。
// 2. このスクリプトは、ページを開いた時点で Worker を包み、broker の中で root.zip の読み込みを横取りする。
//    包んだ broker は blob の URL で動くので、broker の中の相対の URL(fetch と、PoB の小さな処理の worker)は pob.cool の URL で補う
//    (補わないと、通信・ログイン(Path of Exile で認証)・URL からの読み込みが止まる)。
// 3. root.zip の中の Launch.lua の頭に、文字を描く関数(DrawString・DrawStringWidth・DrawStringCursorIndex)を包む Lua を入れる。
//    その Lua が、描く文字を英語から日本語の対応表で置き換える。
// 4. 対応表は、公式データの英語と日本語から作り、ブラウザの Cache Storage に保存して使い回す。
//    24時間に1回、公式データの更新を確かめ、更新があれば作り直す。
//    POE1 は、RePoE(名前・効果の文など)と、dat-export の表(レアアイテムの名前の言葉・ツリーのノード・パンテオンなど)から作る。
//    POE2 は、dat-export の表(英語と日本語が同じ行にある。名前・ジェムの説明・フレーバーテキストなど)と、go-pob-data の効果の文
//    (英語と日本語のファイル。brotli で縮めた msgpack なので、google/brotli の部品で開く)から作る。
//    名前が入る効果の文(アノイントの「Allocates 〇〇」など)は、公式データで名前が入る所(index_handlers)を覚えておき、
//    名前を日本語の名前にして日本語の文に入れる(名前の表に無い名前が入る時は、文を英語のままにする)。
//    英語と日本語で文の数が違う物(タイムレスジュエルなど)は、条件が同じ文どうしを組にする。日本語だけにある、名前ごとに分けて書いた文からは、
//    名前の日本語(タイムレスジュエルの征服者・国、ジュエルのリングの大きさ)を取り出し、PoB のデータの英語の名前と組にする
//    (征服者: ModParser.lua の conquerorList と PassiveSpec.lua の表。国と名前の書き方: PoB のユニークの文。リング: PoB の data.jewelRadius)。
//    国の名前などは、公式データのモッドの英語と日本語の文(mods.json の text)からも、英語と日本語の組を取り出す(こちらを先に使う)。
//    PoB が、ゲームで複数の行の文を1行で書く物(不可能な逃避)は、つないだ1行の形でも置き換える。
//    数字を除いた形が同じで、英語の文にそのまま書いてある数字だけが違う文は、全部持ち、数字が合う物を使う(数字の違う日本語を表示しないため)。
//    英語では2行に分かれ、日本語では1つの文になる効果の文は、ツリーのノード(JBC_SdLines)とジェムの窓(JBC_DescLines)では、1つの文にまとめてから
//    日本語にする。装備の窓では、日本語を表示する行のほかの行を、窓に足さない(JBC_TipSkip)。
//    マジックアイテムの名前は、公式と同じ「接頭 接尾 ベース」の並びにする(空白で区切る)。
// 5. PoB 自体の言葉(左の数値の一覧・窓の見出しなど)は、公式の日本語データに無いので、このスクリプトの表(UI_WORDS)で置き換える。
//    ゲームにもある言葉は、公式の日本語データと同じ言葉にしてある。表の元は「PoBの言葉の日本語.tsv」。
//    読み取れない効果の行の後ろの「(Not supported in PoB yet)」は、行の後ろにある時だけ置き換える。
//    番号の付いた欄の名前(「Socket #1」「Abyssal #1」)は、番号の前の言葉(「Socket #」)を表で引く。
//    表の「\n」は行の区切り、「{}」「{*}」は名前や数値が入る所(例: 「Sort by {}」。{} は表で引ける言葉か数値の時だけ、{*} はどんな言葉でも)。
//    メニューと全ての画面(ボタン・欄の名前・窓・説明)も、この表で置き換える。ボタンの幅に入らない言葉は、短い言葉にしてある。
//    200字より長い文は、表に同じ文がある時だけ置き換える(読み込みの欄の長いコードなどは置き換えない)。表の「\x60」はバッククォート。
//    表の日本語が「=」で始まる物は、公式データの名前の英語を指す(例: 条件設定画面の見出し「Carrion Golem」→ ジェム「Summon Carrion Golem」の日本語の名前)。
//    文の途中で色が変わる行は、色の所ごとに置き換え、英語が残る時は、色を除いた1行全体で引き直す(先頭の色だけ残す)。
//    計算画面の内訳の「数値 (説明)」「= 数値 言葉」の形は、後ろの説明・言葉だけを表で引く。名前の並びは、半分以上が日本語になる時だけ、ある物を日本語にする。
//    計算画面の行の名前(CalcSectionControl.lua)と、条件設定画面のチェックマークの欄の名前(ConfigTab.lua・CheckBoxControl.lua)は、
//    日本語が欄に入らない時に字を小さくする。PoB が英語の単語で折り返す文(Main.lua の main:WrapString)は、先に日本語にしてから字で折り返す。
//    言葉の表の3列目の頭が「[POE1]」「[POE2]」の行は、そのゲームの画面だけで使う(「[POE12]」の行と、印の無い行は、両方で使う)。
//    「@」で始まる行は、計算画面の内訳の表に出る、PoB の中の名前。「src 〇〇」は装備の入手元の文、「var 〇〇」はバリエーションの名前の言葉、
//    「lg 〇〇」はリーグの名前、「mapmod 〇〇」はマップのモッドの名前。
//    表示した装備を閉じるボタン(幅 60)は、「キャンセル」が入らないので、ItemsTab.lua の「Cancel」を働きどおりの「Close」に書き換える。
// 6. 検索(ユニークの一覧・ツリー・アノイントなど)は string.matchOrPattern を包み、日本語でも探せるようにする。
//    ジェムの選択(GemSelectControl.lua)と、選択の一覧の検索(SearchHost.lua・DropDownControl.lua)は、root.zip の中のファイルを書き換える。
//    入力欄(EditControl.lua)は、日本語の文字を Backspace キー・Delete キーで1文字ずつ消せるようにし、入力欄の文字(利用者が入力した文字)は
//    置き換えずに表示する(ジェムの欄は、一覧から選んだジェムの名前なので、入力中の時だけ)。
//    PoB の Version が変わって同じ文が無いファイルは、書き換えない(Launch.lua だけは必ず書き換える)。
// 7. 左の一覧の大事な行に★、弱い値に▼を付け(案C)、窓の「〜した場合:」の下に総合 DPS と耐久値の変化を1行で出す(案D)。
//    ヒット DPS と総合 DPS の★の行にマウスを乗せると、数字の意味の説明の窓を一覧の右に出す
//    (PoB の内訳の窓と重なる時は、その下。PoB の一覧が覚えている、マウスを乗せている行(hoveredLine)で決める。
//    POE2 の PoB の一覧は覚えないので、同じ決め方で、マウスの位置から行を探す)。
// 8. 右クリックは、その場でできることのメニューを出す(マウスだけで操作できるように。メニューは PoB の画面の中に描く)。
//    入力欄: 日本語で入力・貼り付け・切り取り・コピー・すべて選択・入力を消す・元に戻す・やり直す(EditControl.lua・GemSelectControl.lua から呼ぶ)。
//    pob.cool の入力欄は日本語入力の変換を受け取れないので、「日本語で入力」でブラウザの入力欄を出し、「入力」ボタンか Enter キーで1文字ずつ入れる。
//    入力欄を選んでいる時に、ほかの所を右クリックした時は、入力欄の選択を外して、右クリックした物に渡す(EditControl.lua。左クリックと同じ)。
//    画面の右の端に、日本語入力の状態(半角・全角)と、PoB の入力欄を選んでいる間を表示する。PoB からの知らせは、タブの題名の後ろの見えない文字で受け取る。
//    入力欄を選んでいる間は、1コマを描き終えた時に決める(launch:OnFrame を包む。pob.cool は操作がある時だけ描くので、時刻では決めない)。
// 9. Items 画面は、「このビルドの装備の一覧」と「ユニークの一覧」を「今の装備」の下に、右端をそろえて並べ(ItemsTab.lua)、
//    その右に細い縦のスクロールバー、右側の下に細い横のスクロールバーを置く。左の列は縦にだけ、右側の窓は横にだけ回し、
//    ホイールは、細いスクロールバーから左では縦、右では横に回す。説明と貼り付けの案内は、右側の一番上にいつも出す。
//    表示した装備の窓と、装備した時の効果の窓(欄ごと)は分けて横に並べ、右側の範囲の中だけに描く(画面の高さに入らない分は、右の列へ)。
//    今付けていない装備の行に灰色の帯を付ける。一覧の名前・装備の欄・表示した装備・空いている所の右クリックで、その場でできることのメニューを出す
//    (装備する・外す・内容を表示・コピー・削除・閉じる・保存・元に戻すなど。launch:OnKeyDown を包んで、PoB に渡す前に見る)。
//    マウスを乗せた時の窓は、一覧の外に出す(ListControl.lua)。窓が画面の右に入らない時は、窓を出した元の物ごと Items 画面を左へずらし、
//    窓が消えたら戻す(ItemsTab.lua・Tooltip.lua。ずらした後もマウスが元の物の上にあることにする: ListControl.lua・DropDownControl.lua・Control.lua)。
//    ツリーの窓は、ノードと反対側の上の端に出す(PassiveTreeView.lua)。
// 10. 起動中は、画面の上に帯(題「Pob.cool（勝手に！）日本語翻訳ツール(POE1 用) ver〜」)を表示し、読み込みの進み具合と、利用者への知らせ
//     (メモリの量・アプリ版の PoB との違い)を表示する。PoB の準備ができたら「準備ができました」にし、OK を押すまで表示する。
//     pob.cool の最初のページの「Start for Path of Exile 1」から
//     開いた時(ページを開き直さずに /poe1 に変わる)も、broker を作る時に帯を出す。入力の表示などの POE1 の画面だけの物も、毎回アドレスで決める。
// 11. Items 画面などを縦に回す時に、ホイールで▼の欄の値(装備など)が変わらないように、PoB の設定「Disable control scroll interaction」に、
//     最初の1回だけチェックマークを入れて保存する(入れたかどうかは pob.cool の localStorage に覚える。後で利用者が外した時は、外したまま)。
// 12. Items 画面に貼り付けた装備の文(Ctrl+V キーと、メニューの「装備を貼り付け」)は、ゲームの日本語画面でコピーした文なら、
//     公式の日本語データの対応表で英語に直してから PoB に渡す(ItemsTab.lua。PoB は英語の文しか読めないため)。
//     レアアイテムの日本語の名前と、読み取れなかった行は、PoB が「?」にしないようにする(Common.lua)。
//     読み込めなかった時・読み取れない行があった時・Chrome がクリップボードの読み取りの許可を求めている間は、画面に知らせを表示する。
// 13. PoB の画面の右上(上の帯の下)に小さな枠を出し、左クリックするたびに、計算の想定を「ボス想定」と「隠れ家想定」で切り替える
//     (選んでいる方を明るくする。右クリックでメニュー、ドラッグで枠を動かす。場所は PoB の利用者のフォルダのファイルに覚える)。
//     ボス想定: 条件設定のとおり(PoB の元の計算)。隠れ家想定: ゲーム画面の数字と比べる時の想定で、
//     計算方法「バフあり」(CalcSetup.lua)、敵はボスではない・エンブレースマッドネスなし・常にフルライフ状態(ライフをリザーブしている時は
//     フルライフにしない)(ConfigTab.lua の BuildModList)、
//     ダブルダメージを含めない(CalcOffence.lua)で計算する。ビルドの条件設定は変えない。隠れ家想定の時は、計算画面の「計算方法」の欄を
//     「バフあり」にして変えられないようにし(CalcsTab.lua)、条件設定画面の置き換える欄と「計算方法」の欄を黄色の枠で囲む。
// 14. pob.cool 自体が表示する英語の画面(最初のページ・設定・ヘルプ・エラーの画面・画面の端のボタンの説明・認証のウィンドウ・ログアウトの確認)は、
//     ページの中の文を日本語に置き換える(PAGE_WORDS)。タブの題名は、PoB が付けた名前(Unnamed build)とクラスの名前を日本語にする。
//
// PoB の計算と読み込みの動きは、アプリ版と同じにする(このスクリプトの役目は、見た目と翻訳。2026-12-04 ユーザーの指示)。

(function () {
  'use strict';
  if (window.__jbcInstalled) return;
  window.__jbcInstalled = true;

  // ---------------------------------------------------------------------------
  // broker worker の中で動く部分(この関数の文字列を worker に渡す。外の変数は使えない)
  // ---------------------------------------------------------------------------
  function workerMain(opts) {
    const ORIGIN = self.location.origin + '/';
    // どのゲームの PoB か('poe1'・'poe2')。公式データの置き場所と、保存する対応表の名前を、ゲームごとに分ける
    const GAME = opts && opts.game === 'poe2' ? 'poe2' : 'poe1';
    // POE1 の公式データ: RePoE(名前・効果の文など)と、dat-export の表(レアアイテムの名前の言葉・ツリーのノード・パンテオンなど)
    const REPOE_REPO = 'repoe-fork/repoe-fork.github.io';
    const REPOE = 'https://raw.githubusercontent.com/' + REPOE_REPO + '/';
    const COMMIT_API = 'https://api.github.com/repos/' + REPOE_REPO + '/commits?path=data&per_page=1';
    // POE2 の公式データ: 名前・ジェムの説明の文などは dat-export の表(英語と日本語が同じ行にある)、
    // 効果の文は go-pob-data(英語と日本語のファイル。Version ごとのフォルダの中の manifest.json に、ファイルの名前がある)
    const DAT_REPO = 'repoe-fork/dat-export';
    const DAT = 'https://raw.githubusercontent.com/' + DAT_REPO + '/';
    const DAT_GAME = 'current/' + (GAME === 'poe2' ? 'poe2' : 'poe');
    const DAT_DIR = '/' + DAT_GAME + '/heuristics/csv/';
    const DAT_API = 'https://api.github.com/repos/' + DAT_REPO + '/commits?sha=develop&path=' + DAT_GAME + '&per_page=1';
    const GOPOB = 'https://go-pob-data.pages.dev/data/';
    const GOPOB_API = 'https://api.github.com/repos/Vilsol/go-pob-data/contents/data';
    const CHECK_HOURS = 24;      // 公式データの更新を確かめる間隔(MouseoverDetailViewer と同じ)
    // 対応表の作り方を変えた時に上げる(保存してある古い対応表を作り直す)
    const TABLE_VERSION = GAME === 'poe2' ? '21' : '19';
    const CACHE_NAME = 'jbc-ja';
    const KEY_META = ORIGIN + (GAME === 'poe2' ? '__jbc/poe2/meta' : '__jbc/meta');
    const KEY_TABLES = ORIGIN + (GAME === 'poe2' ? '__jbc/poe2/tables' : '__jbc/tables');
    const origFetch = self.fetch.bind(self);
    const bc = new BroadcastChannel('jbc-status');
    const say = (m) => { try { bc.postMessage(m); } catch (e) { /* 知らせられなくても続ける */ } };
    // broker の中で作る worker(PoB の小さな処理。通信・ログイン・URL からの読み込みなどに使う)は、相対の URL(/assets/…)で作られる。
    // この broker は blob の URL で動かしているので、相対の URL を pob.cool の URL で補う(補わないと worker を作れず、それらの機能が止まる)
    const OrigSubWorker = self.Worker;
    if (typeof OrigSubWorker === 'function') {
      const SubWorker = function (url, wopts) {
        if (typeof url === 'string' && !/^[a-z][a-z0-9+.-]*:/i.test(url)) url = new URL(url, ORIGIN).href;
        return new OrigSubWorker(url, wopts);
      };
      SubWorker.prototype = OrigSubWorker.prototype;
      self.Worker = SubWorker;
    }

    // PoB 自体の言葉の日本語(英語・日本語・表示する場所の TSV。1行目は見出し)。
    // 下の2つの印の間は「試作/作るための道具/inject_ui_words.ps1」で「PoBの言葉の日本語.tsv」から作り直す(手で直さない)。
    // <<UI_WORDS_BEGIN>>
    const UI_WORDS = String.raw`
英語	日本語	表示する場所
%Inc Armour from Tree	ツリーのアーマー増加	左の一覧
%Inc ES from Tree	ツリーの ES 増加	左の一覧
%Inc Evasion from Tree	ツリーの回避力増加	左の一覧
%Inc Life from Tree	ツリーのライフ増加	左の一覧
%Inc Mana from Tree	ツリーのマナ増加	左の一覧
Activations per Brand	アクティベート回数	左の一覧
Active Minion Limit	ミニオンの最大数	左の一覧
AoE Radius	効果範囲の半径	左の一覧
Armour	アーマー	左の一覧・装備の窓
Attachment Range	ブランド付着距離	左の一覧
Attack Dodge Chance	アタックドッジ率	左の一覧
Attack Rate	秒間アタック回数	左の一覧
Attack/Cast Rate	秒間使用回数	左の一覧
Aura Duration	オーラ持続時間	左の一覧
Aura Effect Mod	オーラ効果の倍率	左の一覧
Average Burst Damage	平均バーストダメージ	左の一覧
Average Damage	平均ダメージ	左の一覧
Average Dmg. inc. Ignite	発火込み平均ダメージ	左の一覧
Average Hit	平均ヒット	左の一覧
Avg. Mines per Throw	1回の平均マイン数	左の一覧
Avg. Traps per Throw	1回の平均トラップ数	左の一覧
Bleed DPS	出血 DPS	左の一覧
Block Chance	アタックブロック率	左の一覧
Bounces Count	跳ね返り数	左の一覧
Burning Ground DPS	燃焼領域 DPS	左の一覧
Cast Rate	秒間キャスト回数	左の一覧
Cast Time	キャスト時間	左の一覧
Caustic Ground DPS	腐食領域 DPS	左の一覧
Channel Time	チャネリング時間	左の一覧
Chaos Max Hit	混沌の最大被弾	左の一覧
Chaos Res. Over Max	混沌耐性の超過分	左の一覧
Chaos Resistance	混沌耐性	左の一覧
Cold Max Hit	冷気の最大被弾	左の一覧
Cold Res. Over Max	冷気耐性の超過分	左の一覧
Cold Resistance	冷気耐性	左の一覧
Combined DPS	総合 DPS	左の一覧
Combined Total Damage	総合ダメージ	左の一覧
Corrupting Blood DPS	穢れた血 DPS	左の一覧
Crit Chance	クリティカル率	左の一覧
Crit Multiplier	クリティカル倍率	左の一覧
Culling DPS	カリング DPS	左の一覧
Curse Effect Mod	呪い効果の倍率	左の一覧
Damage inc. Impale	串刺し込みダメージ	左の一覧
Decay DPS	ディケイ DPS	左の一覧
Devotion	信仰心	左の一覧
Dexterity	器用さ	左の一覧
Dexterity Required	必要な器用さ	左の一覧
DoT DPS	継続ダメージ DPS	左の一覧
Effective Crit Chance	実効クリティカル率	左の一覧
Effective Hit Pool	耐久値(EHP)	左の一覧
Effective Trigger Rate	秒間トリガー回数	左の一覧
Elemental Max Hit	元素の最大被弾	左の一覧
Enemy Life Equivalent	敵ライフ換算	左の一覧
Energy Shield	エナジーシールド	左の一覧・装備の窓
Energy Shield Cost	ES コスト	左の一覧
ES Cost per second	毎秒の ES コスト	左の一覧
ES Leech/Gain per Hit	ヒット毎の ES 回復	左の一覧
ES Leech/On Hit Rate	リーチ等の ES 回復	左の一覧
ES Recovery	ES 回復	左の一覧
ES Regen	ES 自動回復	左の一覧
Evade Chance	回避率	左の一覧
Evasion rating	回避力	左の一覧
Fire Max Hit	火の最大被弾	左の一覧
Fire Res. Over Max	火耐性の超過分	左の一覧
Fire Resistance	火耐性	左の一覧
Fork Count	分岐数	左の一覧
Full Dot DPS	全スキル継続 DPS	左の一覧
Full DPS	全スキル DPS	左の一覧
Hit Chance	命中率	左の一覧
Hit DPS	ヒット DPS	左の一覧
Hit Rate	秒間ヒット回数	左の一覧
Ignite DPS	発火 DPS	左の一覧
Impale Damage	串刺しダメージ	左の一覧
Impale DPS	串刺し DPS	左の一覧
Intelligence	知性	左の一覧
Intelligence Required	必要な知性	左の一覧
Item Quantity	アイテム数量	左の一覧
Item Rarity	アイテムレアリティ	左の一覧
Life Cost	ライフコスト	左の一覧
Life Cost per second	毎秒のライフコスト	左の一覧
Life Leech/Gain per Hit	ヒット毎のライフ回復	左の一覧
Life Leech/On Hit Rate	リーチ等のライフ回復	左の一覧
Life Recharge	ライフリチャージ	左の一覧
Life Recoverable	回復できるライフ	左の一覧
Life Recovery	ライフ回復	左の一覧
Life Regen	ライフ自動回復	左の一覧
Lightning Max Hit	雷の最大被弾	左の一覧
Lightning Res. Over Max	雷耐性の超過分	左の一覧
Lightning Resistance	雷耐性	左の一覧
Mana Cost	マナコスト	左の一覧
Mana Cost per second	毎秒のマナコスト	左の一覧
Mana Leech/Gain per Hit	ヒット毎のマナ回復	左の一覧
Mana Leech/On Hit Rate	リーチ等のマナ回復	左の一覧
Mana Recovery	マナ回復	左の一覧
Mana Regen	マナ自動回復	左の一覧
Max Chain Count	最大連鎖数	左の一覧
Max Eff. KF Attack Rate	KF の最大アタック回数	左の一覧
Max Number of Seals	最大シール数	左の一覧
Melee Evade Chance	近接の回避率	左の一覧
MH Accuracy	メインハンド命中力	左の一覧
Mine Throwing Time	マイン投擲時間	左の一覧
Mirage Burning Ground DPS	ミラージュ燃焼 DPS	左の一覧
Mirage Caustic Ground DPS	ミラージュ腐食 DPS	左の一覧
Movement Speed Modifier	移動スピード補正	左の一覧
Net ES Recovery	正味の ES 回復	左の一覧
Net Life Recovery	正味のライフ回復	左の一覧
Net Mana Recovery	正味のマナ回復	左の一覧
OH Accuracy	オフハンド命中力	左の一覧
Omniscience	オムニセンス	左の一覧
Omniscience Required	必要なオムニセンス	左の一覧
Phys Max Hit	物理の最大被弾	左の一覧
Phys. Damage Reduction	物理ダメージ軽減	左の一覧
Pierce Count	貫通数	左の一覧
Poison DPS	毒 DPS	左の一覧
Proj, Split Count	投射物の分裂数	左の一覧
Proj. Speed Mod	投射物スピードの倍率	左の一覧
Projectile Count	投射物の数	左の一覧
Projectile Evade Chance	投射物の回避率	左の一覧
PvP Average Damage	PvP 平均ダメージ	左の一覧
PvP Average Hit	PvP 平均ヒット	左の一覧
PvP Hit DPS	PvP ヒット DPS	左の一覧
PvP Hit Taken	PvP 受けるヒット	左の一覧
Quantity Multiplier	数量の倍率	左の一覧
Rage	憤怒	左の一覧
Rage Cost	憤怒コスト	左の一覧
Rage Cost per second	毎秒の憤怒コスト	左の一覧
Rage Regen	憤怒自動回復	左の一覧
Recoverable ES	回復できる ES	左の一覧
Reservation DPS	リザーブ DPS	左の一覧
Reserve Duration	リザーブ持続時間	左の一覧
Seal Gain Frequency	シール獲得頻度	左の一覧
Secondary Duration	第2の持続時間	左の一覧
Single Poison DPS	毒1つの DPS	左の一覧
Skill Cooldown	スキルクールダウン	左の一覧
Skill DPS	スキル DPS	左の一覧
Skill Duration	スキル持続時間	左の一覧
Soul Cost	ソウルコスト	左の一覧
Soul Gain Prevent.	ソウル獲得妨害	左の一覧
Spell Block Chance	スペルブロック率	左の一覧
Spell Dodge Chance	スペルドッジ率	左の一覧
Spell Suppression Chance	スペルダメージ抑制率	左の一覧
Stored Uses	ストック数	左の一覧
Strength	筋力	左の一覧
Strength Required	必要な筋力	左の一覧
Sustainable Trauma	維持できるトラウマ	左の一覧
Time to Gain Max Seals	最大シールまでの時間	左の一覧
Total Damage per Bleed	出血1回の合計ダメージ	左の一覧
Total Damage per Ignite	発火1回の合計ダメージ	左の一覧
Total Damage per Poison	毒1つの合計ダメージ	左の一覧
Total Degen	受ける継続ダメージ	左の一覧
Total DoT DPS	継続ダメージ合計 DPS	左の一覧
Total DPS inc. Bleed	出血込み DPS	左の一覧
Total DPS inc. DoT	継続ダメージ込み DPS	左の一覧
Total DPS inc. Ignite	発火込み DPS	左の一覧
Total DPS inc. Impale	串刺し込み DPS	左の一覧
Total DPS inc. Poison	毒込み DPS	左の一覧
Total Explode Chance	爆発する確率の合計	左の一覧
Total Life	最大ライフ	左の一覧
Total Mana	最大マナ	左の一覧
Total Mirage DPS	ミラージュ合計 DPS	左の一覧
Total Net Recovery	正味の回復の合計	左の一覧
Total Wisp DPS	ウィスプ合計 DPS	左の一覧
Totem Placement Time	トーテム設置時間	左の一覧
Trap Cooldown	トラップクールダウン	左の一覧
Trap Throwing Time	トラップ投擲時間	左の一覧
Unreserved Life	未リザーブライフ	左の一覧
Unreserved Mana	未リザーブマナ	左の一覧
Ward	ワード	左の一覧・装備の窓
Minion	ミニオン	左の一覧・窓の共通
Player	プレイヤー	左の一覧・窓の共通
Skill disabled	スキルが無効	左の一覧
Main Skill	メインスキル	左の一覧
Current build	現在のビルド	左上
(Guard)	(ガード)	左の一覧
(Immune)	(完全無効)	左の一覧
Unallocating this node will give you:	このノードを外した場合:	ツリーの窓
Allocating this node will give you:	このノードを割り当てた場合:	ツリーの窓
Reallocating this node will give you:	このノードを割り当て直した場合:	ツリーの窓
This node is granted by an item. Removing it will give you:	このノードはアイテムで付与されています。外した場合:	ツリーの窓
Unallocating this node and all nodes depending on it will give you:	このノードと、その先のノードを全て外した場合:	ツリーの窓
Allocating this node and all nodes leading to it will give you:	このノードと、ここまでのノードを全て割り当てた場合:	ツリーの窓
No changes from allocating this node.	このノードを割り当てても、変化はありません。	ツリーの窓
No changes from unallocating this node.	このノードを外しても、変化はありません。	ツリーの窓
No changes from allocating this node or the nodes leading to it.	このノードと、ここまでのノードを割り当てても、変化はありません。	ツリーの窓
No changes from unallocating this node or the nodes leading to it.	このノードと、ここまでのノードを外しても、変化はありません。	ツリーの窓
This node is granted by an item. Removing it will cause no changes	このノードはアイテムで付与されています。外しても、変化はありません。	ツリーの窓
Available Mastery node options are:	選択できるマスタリーの効果:	ツリーの窓
Compared build	比較するビルド	ツリーの窓
(empty socket)	(空きソケット)	ツリーの窓
This node is only in the compared build	このノードは、比較するビルドにだけあります	ツリーの窓
(Can be allocated without pathing to it)	(道をつながなくても割り当てられます)	ツリーの窓
required to unallocate these nodes	(これらのノードを外すのに必要)	ツリーの窓
required to unallocate this node	(このノードを外すのに必要)	ツリーの窓
Can support		ツリーの窓
threshold jewels	のしきい値ジュエルに対応	ツリーの窓
tattoo	タトゥー	ツリーの窓
Tip: Press Ctrl+D to disable the display of stat differences.	ヒント: Ctrl+D キーで、数値の変化を非表示にします。	窓の共通
Tip: Press Ctrl+D to enable the display of stat differences.	ヒント: Ctrl+D キーで、数値の変化を表示します。	窓の共通
Tip: Press Ctrl+D in the Items tab to disable the display of stat differences.	ヒント: 「アイテム」の画面で Ctrl+D キーを押すと、数値の変化を非表示にします。	装備の窓
Tip: Press Ctrl+D in the Items tab to enable the display of stat differences.	ヒント: 「アイテム」の画面で Ctrl+D キーを押すと、数値の変化を表示します。	装備の窓
Tip: Hold Shift or Ctrl to hide this tooltip.	ヒント: Shift キーか Ctrl キーを押している間は、この窓を隠します。	ツリーの窓
Tip: Hold Ctrl to hide this tooltip.	ヒント: Ctrl キーを押している間は、この窓を隠します。	ツリーの窓
Tip: Press Ctrl+C to copy this node's text.	ヒント: Ctrl+C キーで、このノードの文をコピーします。	ツリーの窓
Tip: Right click to select a different effect	ヒント: 右クリックで、別の効果を選択します。	ツリーの窓
Tip: Right click to edit the runegraft for this node	ヒント: 右クリックで、このノードのルーングラフトを編集します。	ツリーの窓(マスタリー。ルーングラフトは公式の日本語)
Tip: Right click this socket to go to the items page and choose the jewel for this socket.	ヒント: このソケットを右クリックすると、アイテムの画面に移動して、このソケットのジュエルを選択できます。	ツリーの窓
Tip: To reach this node by a different path, hold Shift, then trace the path and click this node	ヒント: 別の道でこのノードまで割り当てるには、Shift キーを押しながら道をなぞり、このノードを押します。	ツリーの窓
Tip: Hold Shift to display a tooltip for the granted skill.	ヒント: Shift キーを押している間は、付与されるスキルの説明を表示します。	装備の窓
Tip: Hold Shift to display a tooltip for the granted skills.	ヒント: Shift キーを押している間は、付与されるスキルの説明を表示します。	装備の窓
Selecting this gem will give you:	このジェムを選択した場合:	ジェムの窓
Setting to 20 quality will give you:	品質を20にした場合:	ジェムの窓
Disabling this gem will give you:	このジェムを無効にした場合:	ジェムの窓
Enabling this gem will give you:	このジェムを有効にした場合:	ジェムの窓
Switching to this tree will give you:	このツリーに切り替えた場合:	ツリーの窓
Disabling this group will give you:	このグループを無効にした場合:	窓の共通
Enabling this group will give you:	このグループを有効にした場合:	窓の共通
Deactivating this flask will give you:	このフラスコを無効にした場合:	装備の窓
Activating this flask will give you:	このフラスコを有効にした場合:	装備の窓
Deactivating this tincture will give you:	このチンキを無効にした場合:	装備の窓
Activating this tincture will give you:	このチンキを有効にした場合:	装備の窓
No changes.	変化はありません。	装備の窓
(replacing	(入れ替え:	装備の窓
Quality	品質	装備の窓
Physical Damage	物理ダメージ	装備の窓
Elemental Damage	元素ダメージ	装備の窓
Elemental DPS	元素 DPS	装備の窓
Chaos Damage	混沌ダメージ	装備の窓
Total DPS	合計 DPS	装備の窓
Critical Strike Chance	クリティカル率	装備の窓
Attacks per Second	秒間アタック回数	装備の窓
Weapon Range	武器の攻撃範囲	装備の窓
metres	メートル	装備の窓
Chance to Block	ブロック率	装備の窓
Evasion Rating	回避力	装備の窓
Recovers	回復:	装備の窓(フラスコ)
Life over	ライフ /	装備の窓(フラスコ)
Mana over	マナ /	装備の窓(フラスコ)
Life instantly	ライフ(即時)	装備の窓(フラスコ)
Mana instantly	マナ(即時)	装備の窓(フラスコ)
Seconds	秒	装備の窓(フラスコ)
Lasts	持続時間:	装備の窓(フラスコ)
Consumes	使用時に消費するチャージ:	装備の窓(フラスコ)
of	/	装備の窓(フラスコ)
Charges on use		装備の窓(フラスコ)
Inflicts Mana Burn every	マナ燃焼の付与間隔:	装備の窓(チンキ)
Second Cooldown When Deactivated	秒(無効にした時のクールダウン)	装備の窓(チンキ)
Limited to	装着数の上限	装備の窓(ジュエル)
Requires Class	必要なクラス:	装備の窓(ジュエル)
Radius	範囲	装備の窓(ジュエル)
Small	小	装備の窓(ジュエル)
Medium	中	装備の窓(ジュエル)
Large	大	装備の窓(ジュエル)
Very Large	巨大	装備の窓(ジュエル。公式データのリングの大きさと同じ言葉)
Massive	特大	装備の窓(ジュエル。公式データのリングの大きさと同じ言葉)
Attributes in Radius	範囲内の能力値	装備の窓(ジュエル)
Requires	装備条件:	装備の窓
Level	レベル	装備の窓
Str	筋力	装備の窓
Dex	器用さ	装備の窓
Int	知性	装備の窓
Omni	オムニセンス	装備の窓
Sockets	ソケット	装備の窓
Talisman Tier	タリスマンのティア	装備の窓
Memory Strands	メモリーストランド	装備の窓
Split	スプリット	装備の窓(ゲームの日本語画面と同じ言葉。Sidekick の texts.json)
Mirrored	ミラー状態	装備の窓(ゲームの日本語画面と同じ言葉。Sidekick の texts.json)
Corrupted	コラプト状態	装備の窓(ゲームの日本語画面と同じ言葉。Sidekick の texts.json)
Fractured Item	フラクチャーアイテム	装備の窓
Synthesised Item	シンセシスアイテム	装備の窓
Shaper Item	シェイパーアイテム	装備の窓
Elder Item	エルダーアイテム	装備の窓
Crusader Item	クルセイダーアイテム	装備の窓
Redeemer Item	レディーマーアイテム	装備の窓
Hunter Item	ハンターアイテム	装備の窓
Warlord Item	ウォーロードアイテム	装備の窓
Searing Exarch Item	シアリング・エグザークアイテム	装備の窓
Eater of Worlds Item	イーター・オブ・ワールズアイテム	装備の窓
Weapon 1	武器1	装備の窓・Items 画面
Weapon 2	武器2	装備の窓・Items 画面
Weapon 1 Swap	武器1(持ち替え)	装備の窓・Items 画面
Weapon 2 Swap	武器2(持ち替え)	装備の窓・Items 画面
Helmet	兜	装備の窓・Items 画面
Body Armour	鎧	装備の窓・Items 画面
Gloves	手袋	装備の窓・Items 画面
Boots	靴	装備の窓・Items 画面
Amulet	アミュレット	装備の窓・Items 画面
Ring 1	指輪1	装備の窓・Items 画面
Ring 2	指輪2	装備の窓・Items 画面
Ring 3	指輪3	装備の窓・Items 画面
Belt	ベルト	装備の窓・Items 画面
Flask 1	フラスコ1	装備の窓・Items 画面
Flask 2	フラスコ2	装備の窓・Items 画面
Flask 3	フラスコ3	装備の窓・Items 画面
Flask 4	フラスコ4	装備の窓・Items 画面
Flask 5	フラスコ5	装備の窓・Items 画面
Head	頭部	Items 画面(Wickerman の欄。公式の臓器の種類の名前。poedb の日本語の臓器のページで確かめた)
Body	胴体	Items 画面(Wickerman の欄。公式の臓器の種類の名前)
Arm	腕	Items 画面(Wickerman の欄。公式の臓器の種類の名前)
Leg	足	Items 画面(Wickerman の欄。公式の臓器の種類の名前)
One Handed Sword	片手剣	装備の窓(武器の種類)
One Handed Axe	片手斧	装備の窓(武器の種類)
One Handed Mace	片手メイス	装備の窓(武器の種類)
Two Handed Sword	両手剣	装備の窓(武器の種類)
Two Handed Axe	両手斧	装備の窓(武器の種類)
Two Handed Mace	両手メイス	装備の窓(武器の種類)
Sceptre	セプター	装備の窓(武器の種類)
Bow	弓	装備の窓(武器の種類)
Claw	鉤爪	装備の窓(武器の種類)
Dagger	短剣	装備の窓(武器の種類)
Wand	ワンド	装備の窓(武器の種類)
Staff	スタッフ	装備の窓(武器の種類)
Warstaff	ウォースタッフ	装備の窓(武器の種類)
Fishing Rod	釣り竿	装備の窓(武器の種類)
Variable	可変	装備の窓(ジュエル)
(Unused)	(未使用)	Items 画面の一覧
(Not supported in PoB yet)	(PoB では未対応)	装備の窓・ツリーの窓(読み取れない効果の行の後ろ)
Socket #	ソケット #	Items 画面(ツリーのジュエルソケットの欄。後ろに番号が付く)・装備の窓
Abyssal #	アビス #	Items 画面(装備のアビスソケットの欄。後ろに番号が付く)・装備の窓
<< Back	<< 戻る	上の帯(ビルドの一覧に戻る)
Save	保存	上の帯・Items 画面・窓のボタン
Save As	別名保存	上の帯(ボタンの幅に入る言葉)
Manual	手動	上の帯(レベルの決め方)
Auto	自動	上の帯(レベルの決め方)
Experience multiplier	経験値の倍率	上の帯(レベルの欄の窓)
None	なし	上の帯・▼の一覧
Class Change	クラスの変更	上の帯(クラスを変更する時の窓)
Changing class to {} will reset your passive tree.\nThis can be avoided by connecting one of the {} starting nodes to your tree.	クラスを{}に変更すると、パッシブツリーがリセットされます。\n{}の開始地点のノードのどれかをツリーにつなぐと、リセットされません。	上の帯(クラスを変更する時の窓)
Continue	続ける	窓のボタン
Connect Path	道をつなぐ	上の帯(クラスを変更する時の窓)
Cancel	キャンセル	窓のボタン
Set Name	名前の設定	上の帯(ロードアウトの名前の窓)
Save Changes	変更の保存	上の帯(保存していない時の窓)
This build has unsaved changes.\nDo you want to save them now?	このビルドには、保存していない変更があります。\n今すぐ保存しますか？	上の帯(保存していない時の窓)
This build has unsaved changes.\nDo you want to save them before exiting?	このビルドには、保存していない変更があります。\n終了する前に保存しますか？	上の帯(保存していない時の窓)
This build has unsaved changes.\nDo you want to save them before updating?	このビルドには、保存していない変更があります。\n更新する前に保存しますか？	上の帯(保存していない時の窓)
Don't Save	保存しない	上の帯(保存していない時の窓)
Enter new build name:	新しいビルドの名前:	上の帯(別名で保存の窓)
Folder	フォルダー	上の帯(別名で保存の窓)
New Folder...	新しいフォルダー...	上の帯(別名で保存の窓)
Sort By Name	名前順	上の帯(別名で保存の窓)
Sort By Last Edited	更新日時順	上の帯(別名で保存の窓)
Sort folders by name or date modified.	フォルダーを、名前か更新日時の順に並べます。	上の帯(別名で保存の窓)
Error	エラー	窓の題名
Couldn't save the build file:	ビルドのファイルを保存できませんでした:	上の帯(保存できなかった時の窓)
Import/Export Build	読み込み/書き出し	左の欄(画面の切り替え)
Notes	メモ	左の欄(画面の切り替え)
Configuration	条件設定	左の欄(画面の切り替え)
Tree	ツリー	左の欄(画面の切り替え)
Skills	スキル	左の欄(画面の切り替え)
Items	アイテム	左の欄(画面の切り替え)
Calcs	計算	左の欄(画面の切り替え)
Party	パーティー	左の欄(画面の切り替え)
Compare	比較	左の欄(画面の切り替え)
Stages	ステージ	左の欄(メインスキル)
Active Mines	設置中のマイン	左の欄(メインスキル)
Manage Spectres...	スペクターの管理...	左の欄(メインスキル)
<No skills added yet>	<スキルがありません>	左の欄(メインスキル)
Options	設定	左の欄の下(ボタンの幅に入る言葉)
About	ヘルプ	左の欄の下
Item set	装備セット	Items 画面
Manage...	管理...	Items 画面・Tree 画面
Trade for these items	これらの装備をトレードサイトで探す	Items 画面
Contains searches from the official trading site to help find	公式のトレードサイトで、このビルドに合う	Items 画面(トレードのボタンの窓)
similar or better items for this build	似た装備や、より良い装備を探します。	Items 画面(トレードのボタンの窓)
Equipped items	装備中のアイテム	Items 画面
Weapon Set	武器セット	Items 画面
Passive tree	ツリー	Items 画面
Import from	読み込み元	Items 画面
Uniques	ユニーク	Items 画面(読み込み元)
Rare Templates	レアアイテムの見本	Items 画面(読み込み元)
Craft item...	アイテムを作成...	Items 画面
Create custom...	貼り付けて作成...	Items 画面
Shared items	共有アイテム	Items 画面
This is a list of items that will be shared between all of\nyour builds.\nYou can add items to this list by dragging them from\none of the other lists.	全てのビルドで共有する\nアイテムの一覧です。\nほかの一覧からドラッグして\n追加できます。	Items 画面(共有アイテムの欄)
This is the list of items that have been added to this build.\nYou can add items to this list by dragging them from\none of the other lists, or by clicking 'Add to build' when\nviewing an item.	このビルドに追加したアイテムの一覧です。\nほかの一覧からドラッグするか、アイテムを\n表示している時に「ビルドに追加」を押すと、\n追加できます。	Items 画面(このビルドの装備一覧)
Add to build	ビルドに追加	Items 画面(表示した装備)
Edit...	編集...	Items 画面(表示した装備)
Buy similar	類似品を探す	Items 画面(表示した装備)
Change Enchantment...	エンチャントを変更...	Items 画面(表示した装備)
Change Enchantment 2...	エンチャント2を変更...	Items 画面(表示した装備)
Anoint...	アノイント...	Items 画面(表示した装備)
Anoint 2...	アノイント2...	Items 画面(表示した装備)
Anoint 3...	アノイント3...	Items 画面(表示した装備)
Anoint 4...	アノイント4...	Items 画面(表示した装備)
Corrupt...	コラプト...	Items 画面(表示した装備)
Add Implicit...	暗黙モッド追加...	Items 画面(表示した装備。ボタンの幅に入る言葉)
Add modifier...	モッドを追加...	Items 画面(表示した装備)
Added Passives	パッシブの数	Items 画面(表示した装備・クラスタージュエル)
Modifier sorting	モッドの並べ方	Items 画面(表示した装備)
No available variants	選べる種類がありません	Items 画面(表示した装備)
Rarity	レア度	Items 画面(アイテムを作成の窓。欄の名前の幅に入る言葉)
Type	種類	計算画面(内訳の列)
Base	ベース	Items 画面(アイテムを作成の窓)
Name	名前	Items 画面(アイテムを作成の窓)・並べ方
Craft Item	アイテムを作成	Items 画面(アイテムを作成の窓)
Create	作成	Items 画面(アイテムを作成の窓)
Normal	ノーマル	Items 画面(レアリティ)
Magic	マジック	Items 画面(レアリティ)
Rare	レア	Items 画面(レアリティ)
Unique	ユニーク	Items 画面(レアリティ)
Relic	レリック	Items 画面(レアリティ)
Create Custom Item from Text	テキストからアイテムを作成	Items 画面(貼り付けて作成の窓)
Edit Item Text	アイテムのテキストを編集	Items 画面(編集の窓)
The item is invalid.	アイテムが正しくありません。	Items 画面(作成できない時の窓)
Check that the item's title and base name are in the correct format.	アイテムの名前とベースの名前が、正しい形で書かれているかを確認してください。	Items 画面(作成できない時の窓)
For Rare and Unique items, the first 2 lines must be the title and base name. E.g.:	レアとユニークのアイテムは、1行目に名前、2行目にベースの名前を書いてください。例:	Items 画面(作成できない時の窓)
For Normal and Magic items, the base name must be somewhere in the first line. E.g.:	ノーマルとマジックのアイテムは、1行目にベースの名前を入れてください。例:	Items 画面(作成できない時の窓)
Skill	スキル	Items 画面(エンチャントの窓)
All skills	全てのスキル	Items 画面(エンチャントの窓)
Show all skills, not just those used by this build.	このビルドで使っていないスキルも表示します。	Items 画面(エンチャントの窓)
Source	入手元	Items 画面(エンチャント・コラプト・モッドの窓)
Sort by	並べ方	Items 画面(エンチャント・コラプト・モッドの窓)
Enchantment	エンチャント	Items 画面(エンチャントの窓)
Enchant Item	エンチャントを選択	Items 画面(エンチャントの窓)
Anoint Item	アノイントを選択	Items 画面(アノイントの窓)
Remove {}	{}を外す	Items 画面(アノイントの窓)
Corrupt Item	コラプトの結果を選択	Items 画面(コラプトの窓)
Implicit #	暗黙 #	Items 画面(コラプトの窓。後ろに番号が付く。欄の名前の幅に入る言葉)
Corrupt	コラプト	Items 画面(コラプトの窓のボタン)
Scourge	スカージ	Items 画面(コラプトの窓)
This Items Implicits Cannot Be Changed	このアイテムの暗黙モッドは変更できません	Items 画面(コラプトの窓)
Implicits	暗黙モッド	Items 画面(コラプトの窓)
Roll Ranges	値の範囲	Items 画面(コラプトの窓)
Add Implicit to Item	暗黙モッドを追加	Items 画面(暗黙モッドの窓)
Custom	カスタム	Items 画面(暗黙モッド・モッドの窓)
Add	追加	Items 画面(暗黙モッド・モッドの窓)
Add Modifier to Item	モッドを追加	Items 画面(モッドの窓)
Modifier	モッド	Items 画面(モッドの窓)
Crafting Bench	クラフトベンチ	Items 画面(モッドの窓)
Essence	エッセンス	Items 画面(モッドの窓)
Veiled	ヴェール	Items 画面(モッドの窓)
Beastcraft	ビーストクラフト	Items 画面(モッドの窓)
Necropolis	死者の都	Items 画面(モッドの窓)
Fossil	化石	Items 画面(モッドの窓)
Prefix	プレフィックス	Items 画面(モッドの窓)
Suffix	サフィックス	Items 画面(モッドの窓)
(Prefix)	(プレフィックス)	Items 画面(モッドの窓)
(Suffix)	(サフィックス)	Items 画面(モッドの窓)
Manage Item Sets	装備セットの管理	Items 画面(装備セットの窓)
New	新規	Items 画面(装備セットの窓)
Copy	コピー	Items 画面(装備セットの窓)
Rename	名前変更	Items 画面(装備セットの窓)
Delete	削除	Items 画面
Done	完了	窓のボタン
(Current)	(使用中)	Items 画面(装備セットの窓)
This is a list of item sets that will be shared\nbetween all of your builds.\nYou can add sets to this list by dragging them\nfrom the build's set list.	全てのビルドで共有する\n装備セットの一覧です。\nビルドのセットの一覧から\nドラッグして追加できます。	Items 画面(装備セットの窓)
Delete Item Set	装備セットの削除	Items 画面(装備セットの窓)
Are you sure you want to delete '{*}'?\nThis will not delete any items used by the set.	「{}」を削除しますか？\nこのセットで使っているアイテムは削除されません。	Items 画面(装備セットの窓)
Are you sure you want to delete '{*}' from the shared item set list?	「{}」を、共有の装備セットの一覧から削除しますか？	Items 画面(装備セットの窓)
Delete Item	アイテムの削除	Items 画面(共有アイテムの欄)
Are you sure you want to remove '{*}' from the shared item list?	「{}」を、共有アイテムの一覧から外しますか？	Items 画面(共有アイテムの欄)
Default	デフォルト	Items 画面・▼の一覧
Sort	整列	Items 画面(このビルドの装備一覧。ボタンの幅に入る言葉)
Del Unused	未使用を削除	Items 画面(このビルドの装備一覧)
Del All	全削除	Items 画面(このビルドの装備一覧)
Delete All	全て削除	Items 画面(このビルドの装備一覧)
Are you sure you want to delete all items in this build?	このビルドのアイテムを全て削除しますか？	Items 画面(このビルドの装備一覧)
Any Loadout	全て	Items 画面(このビルドの装備一覧。欄の幅に入る言葉)
Current Loadout	今の構成	Items 画面(このビルドの装備一覧。欄の幅に入る言葉)
Unused Items	未使用	Items 画面(このビルドの装備一覧。欄の幅に入る言葉)
Any slot	全ての部位	Items 画面(ユニークの一覧の絞り込み)
Any type	全ての種類	Items 画面(ユニークの一覧の絞り込み)
Jewellery	アクセサリー	Items 画面(ユニークの一覧の絞り込み)
One Handed Melee	片手近接武器	Items 画面(ユニークの一覧の絞り込み)
Two Handed Melee	両手近接武器	Items 画面(ユニークの一覧の絞り込み)
Ring	指輪	Items 画面(ユニークの一覧の絞り込み)
Jewel	ジュエル	Items 画面(ユニークの一覧の絞り込み)
Flask	フラスコ	Items 画面(ユニークの一覧の絞り込み)
Sort by {}	並べ替え: {}	Items 画面(ユニークの一覧の絞り込み)
Any league	全てのリーグ	Items 画面(ユニークの一覧の絞り込み)
No league	リーグなし	Items 画面(ユニークの一覧の絞り込み)
Any requirements	装備要求を問わない	Items 画面(ユニークの一覧の絞り込み)
Current level	今のレベルで装備可能	Items 画面(ユニークの一覧の絞り込み)
Current attributes	今の能力値で装備可能	Items 画面(ユニークの一覧の絞り込み)
Current useable	今すぐ装備可能	Items 画面(ユニークの一覧の絞り込み)
Obtainable	入手可能	Items 画面(ユニークの一覧の絞り込み)
Any source	全ての入手方法	Items 画面(ユニークの一覧の絞り込み)
Unobtainable	入手不可	Items 画面(ユニークの一覧の絞り込み)
Vendor Recipe	ベンダーレシピ	Items 画面(ユニークの一覧の絞り込み)
Upgraded	アップグレード	Items 画面(ユニークの一覧の絞り込み)
Boss Item	ボスのアイテム	Items 画面(ユニークの一覧の絞り込み)
Corruption	コラプト	Items 画面(ユニークの一覧の絞り込み)
Core Drop Pool	通常のドロップ	Items 画面(ユニークの一覧の絞り込み)
Search	検索	Items 画面(ユニークの一覧の絞り込み)・検索の欄
Anywhere	全て	Items 画面(ユニークの一覧の絞り込み)
Names	名前	Items 画面(ユニークの一覧の絞り込み)
Modifiers	モッド	Items 画面(ユニークの一覧の絞り込み)
No items found that match those filters.	条件に合うアイテムがありません。	Items 画面(ユニークの一覧)
Loading...	読み込み中...	Items 画面(ユニークの一覧)・窓
Sorting... ({}%)	並べ替え中...({}%)	Items 画面(ユニークの一覧)
Offence/Defence	攻撃/防御	並べ方(ユニークの一覧など)
Impale + Hit DPS	串刺し + ヒット DPS	並べ方(ユニークの一覧など)
Attack/Cast Speed	アタック/キャストスピード	並べ方(ユニークの一覧など)
Life	ライフ	並べ方(ユニークの一覧など)
Life regen	ライフ自動回復	並べ方(ユニークの一覧など)
Life leech	ライフリーチ	並べ方(ユニークの一覧など)
Evasion	回避力	並べ方(ユニークの一覧など)・類似品を探すの窓
Energy Shield regen	ES 自動回復	並べ方(ユニークの一覧など)
Energy Shield leech	ES リーチ	並べ方(ユニークの一覧など)
Mana	マナ	並べ方(ユニークの一覧など)
Mana regen	マナ自動回復	並べ方(ユニークの一覧など)
Mana leech	マナリーチ	並べ方(ユニークの一覧など)
Total Attributes	能力値の合計	並べ方(ユニークの一覧など)
Melee avoid chance	近接の回避率	並べ方(ユニークの一覧など)
Spell avoid chance	スペルの回避率	並べ方(ユニークの一覧など)
Projectile avoid chance	投射物の回避率	並べ方(ユニークの一覧など)
Eff. Maximum Hit Taken	実効の最大被弾	並べ方(ユニークの一覧など)
Taken Phys dmg	受ける物理ダメージ	並べ方(ユニークの一覧など)
Taken Lightning dmg	受ける雷ダメージ	並べ方(ユニークの一覧など)
Taken Cold dmg	受ける冷気ダメージ	並べ方(ユニークの一覧など)
Taken Fire dmg	受ける火ダメージ	並べ方(ユニークの一覧など)
Taken Chaos dmg	受ける混沌ダメージ	並べ方(ユニークの一覧など)
Bleed Chance	出血の確率	並べ方(ユニークの一覧など)
Freeze Chance	凍結の確率	並べ方(ユニークの一覧など)
Ignite Chance	発火の確率	並べ方(ユニークの一覧など)
Shock Chance	感電の確率	並べ方(ユニークの一覧など)
Move speed	移動スピード	並べ方(ユニークの一覧など)
Light Radius	光源半径	並べ方(ユニークの一覧など)
Minion {}	ミニオンの{}	並べ方(ミニオンの数値)
Buy Similar	類似品を探す	Items 画面(類似品を探すの窓)
Realm	機種	Items 画面(類似品を探す・トレードの窓。PC・Xbox・PlayStation の選択。後ろの欄が右へずれないように短い言葉)
League	リーグ	Items 画面(類似品を探す・トレードの窓)
Listed	出品	Items 画面(類似品を探すの窓。欄の間に入る言葉)
Instant Buyout	即時購入	Items 画面(類似品を探すの窓)
Instant Buyout & In Person	即時購入と対面取引	Items 画面(類似品を探すの窓)
In Person (Online)	対面取引(オンライン)	Items 画面(類似品を探すの窓)
Any	全て	Items 画面(類似品を探すの窓)
Category	種類	Items 画面(類似品を探すの窓)
Category: {}	種類: {}	Items 画面(類似品を探すの窓)
Use specific base	ベースを指定	Items 画面(類似品を探すの窓)
Use specific base: {}	ベースを指定: {}	Items 画面(類似品を探すの窓)
Item Level	アイテムレベル	Items 画面(類似品を探すの窓)
Min	最小	Items 画面(類似品を探すの窓)
Max	最大	Items 画面(類似品を探すの窓)
Open URL	URL を開く	Items 画面(類似品を探すの窓)
Close	閉じる	窓のボタン
The URL is also copied to the clipboard.	URL はクリップボードにもコピーされます。	Items 画面(類似品を探すの窓)
Trader	トレード	Items 画面(トレードの窓)
Not authenticated	認証されていません	読み込み/書き出し画面
Instant buyout	即時購入	Items 画面(トレードの窓)
Instant buyout and in person	即時購入と対面取引	Items 画面(トレードの窓)
In person (online)	対面取引(オンライン)	Items 画面(トレードの窓)
In person (online in league)	対面取引(リーグ内でオンライン)	Items 画面(トレードの窓)
Any (includes offline)	全て(オフラインを含む)	Items 画面(トレードの窓)
Fetch Pages	ページ数	Items 画面(トレードの窓。入力欄の中に入る言葉)
Sort By	並べ方	Items 画面(トレードの窓)
(Highest) Stat Value	(高い順) 能力値	Items 画面(トレードの窓)
(Lowest) Price	(安い順) 価格	Items 画面(トレードの窓)
(Highest) Weighted Sum	(高い順) 重み付きの合計	Items 画面(トレードの窓)
Adjust search weights	検索の重みを調整	Items 画面(トレードの窓)
Find best	最良品検索	Items 画面(トレードの窓。ボタンの幅に入る言葉)
Paste trade URL here...	トレードの URL を貼り付け...	Items 画面(トレードの窓)
Price Item	価格を調べる	Items 画面(トレードの窓)
Other trades	その他のトレード	Items 画面(トレードの窓)
Searching...	検索中...	Items 画面(トレードの窓)
Total Price	合計価格	Items 画面(トレードの窓)
<< Search	<< 検索	Items 画面(トレードの窓)
Import Item	アイテムを読み込む	Items 画面(トレードの窓)
Stat Weight Multipliers	能力値の重みの倍率	Items 画面(トレードの窓)
Disabled	無効	Items 画面(トレードの窓)
Reset	リセット	Items 画面(トレードの窓)
Sorted by	並べ方	Items 画面(トレードの窓)
Activate this flask.	このフラスコを使用します。	Items 画面(フラスコの欄のチェックマーク)
Loadouts	構成	上の帯(構成の欄)
New Loadout	新しい構成	上の帯(構成の欄)
Sync	同期	上の帯(構成の欄)
Help >>	ヘルプ >>	上の帯(構成の欄)
No Loadouts	構成なし	上の帯(構成の欄)
Enter name for this loadout:	この構成の名前:	上の帯(新しい構成の窓)
Spectre Library	スペクターのライブラリー	左の欄(スペクターの管理の窓)
Spectres in your Library must be assigned to an active	ライブラリーのスペクターのバフと呪いを有効にするには、	左の欄(スペクターの管理の窓)
Raise Spectre gem for their buffs and curses to activate	有効なスペクター召喚のジェムに割り当ててください。	左の欄(スペクターの管理の窓)
Reset Tree/Tattoos	リセット	Tree 画面(下の帯・リセットの窓)
Warning: resetting your passive tree or removing all tattoos cannot be undone.	注意: パッシブツリーのリセットと、タトゥーを全て外す操作は、元に戻せません。	Tree 画面(リセットの窓)
Reset Tree	ツリー初期化	Tree 画面(リセットの窓)
Remove All Tattoos	タトゥーを全て外す	Tree 画面(リセットの窓)
Game Version: {}	ゲームの Version: {}	Tree 画面(ツリーの一覧の窓)
{} (ruthless)	{} (ルースレス)	Tree 画面(Version の一覧)
{} (ruthless alternate)	{} (ルースレス・別ツリー)	Tree 画面(Version の一覧)
{} (alternate)	{} (別ツリー)	Tree 画面(Version の一覧)
Uses Lua pattern matching for complex searches.	複雑な検索には、Lua のパターンを使えます。	Tree 画面(検索の欄の窓)
Prefix your search with "oil:" to search by anoint recipe.	頭に「oil:」を付けると、アノイントのオイルで探します。	Tree 画面(検索の欄の窓)
To search for multiple terms: (increased.fire.damage|increased.area.of.effect|etc)	複数の言葉で探す時: (increased.fire.damage|increased.area.of.effect|etc)	Tree 画面(検索の欄の窓)
Uses Lua pattern matching for complex searches.\nPrefix your search with "oil:" to search by anoint recipe.\nTo search for multiple terms: (increased.fire.damage|increased.area.of.effect|etc)	複雑な検索には、Lua のパターンを使えます。\n頭に「oil:」を付けると、アノイントのオイルで探します。\n複数の言葉で探す時: (increased.fire.damage|increased.area.of.effect|etc)	Tree 画面(検索の欄の窓)
Find Timeless Jewel	タイムレスを探す	Tree 画面(下の帯)
Show Node Power	強さを表示	Tree 画面(下の帯。左のボタンに重ならない短い言葉)
Show Masteries	マスタリーを表示	Tree 画面(下の帯)
When enabled, an estimate of the offensive and defensive strength of	チェックマークを入れると、まだ割り当てていない各パッシブの	Tree 画面(強さを表示の窓)
each unallocated passive is calculated and displayed visually.	攻撃と防御の強さを計算して、色で表示します。	Tree 画面(強さを表示の窓)
Offensive power shows as {}, defensive power as {}.	攻撃の強さは{}、防御の強さは{}で表示します。	Tree 画面(強さを表示の窓)
red	赤	Tree 画面(強さを表示の窓の色)
blue	青	Tree 画面(強さを表示の窓の色)
green	緑	Tree 画面(強さを表示の窓の色)
Building Power Report...	強さの一覧を作成中...	Tree 画面(左の欄の下)
Building Power Report... ({}%)	強さの一覧を作成中...({}%)	Tree 画面(左の欄の下)
Dismiss	閉じる	Tree 画面(左の欄の下)
Show Power Report	強さの一覧を表示	Tree 画面(下の帯)
Hide Power Report	強さの一覧を隠す	Tree 画面(下の帯)
Limit of Node distance to search (lower = faster)	探すノードの距離の上限(小さいほど速い)	Tree 画面(下の帯の距離の欄の窓)
All	全て	▼の一覧
Manage trees... (ctrl-m)	ツリーの管理...(Ctrl+M)	Tree 画面(ツリーの欄の一覧)
Manage Passive Trees	パッシブツリーの管理	Tree 画面(ツリーの管理の窓)
Import Tree	読み込み	Tree 画面(ツリーの管理の窓のボタン。ボタンの幅に入る言葉)
Export Tree	書き出し	Tree 画面(ツリーの管理の窓のボタン・窓の題名。ボタンの幅に入る言葉)
{*} ({}, {} points)	{} ({}、{} ポイント)	Tree 画面(ツリーの管理の窓の一覧)
Are you sure you want to delete '{*}'?	「{}」を削除しますか？	窓(削除の確認)
Delete Tree	ツリーの削除	Tree 画面(ツリーの管理の窓)
Convert to Version	Version を変換	Tree 画面(Version の変換の窓)
Convert all to Version	全ての Version を変換	Tree 画面(Version の変換の窓)
Tree Converted	ツリーを変換しました	Tree 画面(Version の変換の窓)
Unknown Passive Tree Version	分からないパッシブツリーの Version	Tree 画面(ビルドを読み込んだ時の窓)
The build you are trying to load uses an unrecognised version of the passive skill tree.\nYou may need to update the program before loading this build.	読み込もうとしているビルドは、分からない Version のパッシブツリーを使っています。\nこのビルドを読み込む前に、PoB の更新が必要かもしれません。	Tree 画面(ビルドを読み込んだ時の窓)
This is an older tree version, which may not be fully compatible with the current game version.	古い Version のツリーです。今のゲームの Version とは、合わない所があるかもしれません。	Tree 画面(古いツリーの時)
Resolving PoEURL link...	PoEURL のリンクを取得中...	Tree 画面(ツリーを読み込むの窓)
Shrinking...	短くしています...	Tree 画面(ツリーを書き出すの窓)
Failed to get PoEURL link. Try again later.	PoEURL のリンクを取得できませんでした。後でもう一度試してください。	Tree 画面(ツリーを書き出すの窓)
Replace Modifier of Node	ノードのモッドを置き換え	Tree 画面(タトゥーの窓)
Show Legacy Tattoos	古いタトゥーを表示	Tree 画面(タトゥーの窓)
Find a Timeless Jewel	タイムレスジュエルを探す	Tree 画面(タイムレスの窓)
Jewel Type	ジュエルの種類	Tree 画面(タイムレスの窓)
Conqueror	征服者	Tree 画面(タイムレスの窓)
Jewel Socket	ジュエルソケット	Tree 画面(タイムレスの窓)
All Sockets	全てのソケット	Tree 画面(タイムレスの窓)
Filter Nodes	ノードを絞り込む	Tree 画面(タイムレスの窓)
Socket Jewel	ソケットに装着	Tree 画面(タイムレスの窓)
Protect allocated nodes from changing	割り当てたノードを変えない	Tree 画面(タイムレスの窓)
Required ascendancy outcome	必要なアセンダンシーの結果	Tree 画面(タイムレスの窓)
Devotion modifiers	信仰心のモッド	Tree 画面(タイムレスの窓)
Node Distance	ノードの距離	Tree 画面(タイムレスの窓)
Primary Node Weight	1つ目の能力値の重み	Tree 画面(タイムレスの窓)
Secondary Node Weight	2つ目の能力値の重み	Tree 画面(タイムレスの窓)
Minimum Node Weight	ノードの重みの最小	Tree 画面(タイムレスの窓)
Search for Node	ノードを探す	Tree 画面(タイムレスの窓)
Fallback Weight Mode	予備の重みの作り方	Tree 画面(タイムレスの窓)
Generate	作成	Tree 画面(タイムレスの窓)
Total Minimum Weight	重みの合計の最小	Tree 画面(タイムレスの窓)
Search Maximum Amount	最大数まで探す	Tree 画面(タイムレスの窓)
Desired Nodes	欲しいノード	Tree 画面(タイムレスの窓)
Fallback Nodes	予備のノード	Tree 画面(タイムレスの窓)
Open Trade URL	トレードの URL を開く	Tree 画面(タイムレスの窓)
Open Next Trade URL	次のトレードの URL を開く	Tree 画面(タイムレスの窓)
Required	必須	Tree 画面(タイムレスの窓)
Total	合計	Tree 画面(タイムレスの窓)
Totem Damage	トーテムダメージ	Tree 画面(タイムレスの窓の信仰心のモッド)
Brand Damage	ブランドダメージ	Tree 画面(タイムレスの窓の信仰心のモッド)
Channelling Damage	チャネリングダメージ	Tree 画面(タイムレスの窓の信仰心のモッド)
Area Damage	範囲ダメージ	Tree 画面(タイムレスの窓の信仰心のモッド)
Elemental Resistances	元素耐性	Tree 画面(タイムレスの窓の信仰心のモッド)
Effect of non-Damaging Ailments	ダメージを与えない状態異常の効果	Tree 画面(タイムレスの窓の信仰心のモッド)
Elemental Ailment Duration	元素状態異常の持続時間	Tree 画面(タイムレスの窓の信仰心のモッド)
Duration of Curses	呪いの持続時間	Tree 画面(タイムレスの窓の信仰心のモッド)
Minion Attack and Cast Speed	ミニオンのアタックとキャストスピード	Tree 画面(タイムレスの窓の信仰心のモッド)
Minions Accuracy Rating	ミニオンの命中力	Tree 画面(タイムレスの窓の信仰心のモッド)
Mana Cost (legacy)	マナコスト(旧)	Tree 画面(タイムレスの窓の信仰心のモッド)
Mana Cost Efficiency	マナコスト効率	Tree 画面(タイムレスの窓の信仰心のモッド)
Non-Curse Aura Effect	呪い以外のオーラの効果	Tree 画面(タイムレスの窓の信仰心のモッド)
Defences from Shield	盾の防御力	Tree 画面(タイムレスの窓の信仰心のモッド)
Doryani ({})	Doryani ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Xibaqua ({})	Xibaqua ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Mazcotl ({})	Mazcotl ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Kaom ({})	Kaom ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Rakiata ({})	Rakiata ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Akoya ({})	Akoya ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Asenath ({})	Asenath ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Nasima ({})	Nasima ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Balbala ({})	Balbala ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Avarius ({})	Avarius ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Dominus ({})	Dominus ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Maxarius ({})	Maxarius ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Cadiro ({})	Cadiro ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Victario ({})	Victario ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Caspiro ({})	Caspiro ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Vorana ({})	Vorana ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Uhtred ({})	Uhtred ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Medved ({})	Medved ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Tecrod ({})	Tecrod ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Ulaman ({})	Ulaman ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Kurgal ({})	Kurgal ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Amanamu ({})	Amanamu ({})	Tree 画面(タイムレスの窓の征服者。括弧の中のキーストーンの名前だけ日本語にする)
Enable this option to exclude nodes that you do not have allocated on your active passive skill tree.	チェックマークを入れると、今のパッシブツリーで割り当てていないノードを除きます。	Tree 画面(タイムレスの窓)
This can be useful if you're never going to path towards those excluded nodes and don't care what happens to them.	除いたノードまで道をつなぐことが無く、変わっても構わない時に役立ちます。	Tree 画面(タイムレスの窓)
Double clicking a result also equips the jewel in its jewel socket.	結果をダブルクリックすると、そのジュエルソケットにジュエルを装着します。	Tree 画面(タイムレスの窓)
The socket must be allocated on your current tree; if it isn't, the jewel is only added to your item list.	ソケットが今のツリーで割り当てられていない時は、アイテムの一覧に追加するだけです。	Tree 画面(タイムレスの窓)
A jewel already in that socket is replaced.	そのソケットに装着しているジュエルは、入れ替わります。	Tree 画面(タイムレスの窓)
This controls the maximum amount of points that need to be spent to grab a node before its filtered out	ノードを取るのに使うポイントがこの数を超える時は、結果から除きます	Tree 画面(タイムレスの窓)
For nodes with multiple stats this slider controls the weight of the first stat listed.	能力値が複数あるノードで、1つ目の能力値の重みを決めます。	Tree 画面(タイムレスの窓)
For nodes with multiple stats this slider controls the weight of the second stat listed.	能力値が複数あるノードで、2つ目の能力値の重みを決めます。	Tree 画面(タイムレスの窓)
This slider controls the weight of the following stat:	次の能力値の重みを決めます:	Tree 画面(タイムレスの窓)
Seeds that do not meet the minimum weight threshold for a desired node are excluded from the search results.	欲しいノードの重みが最小に届かないシードは、検索の結果から除きます。	Tree 画面(タイムレスの窓)
Click this button to generate new fallback node weights, replacing your old ones.	予備のノードの重みを新しく作り、前の重みと入れ替えます。	Tree 画面(タイムレスの窓)
Optional: Only show results where total weight meets or exceeds this value.	入れなくても構いません: 重みの合計がこの値以上の結果だけを表示します。	Tree 画面(タイムレスの窓)
This contains a list of your desired nodes along with their primary, secondary, and minimum weights.	欲しいノードと、その1つ目・2つ目・最小の重みの一覧です。	Tree 画面(タイムレスの窓)
This list can be updated manually or by selecting the node you want to update via the search dropdown list and then moving the node weight sliders.	一覧は、直接書き換えるか、検索の▼の一覧でノードを選んで、重みのつまみを動かして変更できます。	Tree 画面(タイムレスの窓)
This contains a list of your fallback nodes along with their primary, secondary, and minimum weights.	予備のノードと、その1つ目・2つ目・最小の重みの一覧です。	Tree 画面(タイムレスの窓)
Fallback node weights are only used when no matching entry exists in the desired nodes list, allowing you to override or disable specific automatic weights.	予備のノードの重みは、欲しいノードの一覧に無いノードの時だけ使います。自動の重みを、ノードごとに変更したり、使わないようにしたりできます。	Tree 画面(タイムレスの窓)
Fallback node weights typically contain automatically generated stat weights based on your current build.	予備のノードの重みには、ふつうは、今のビルドから自動で作った能力値の重みが入っています。	Tree 画面(タイムレスの窓)
Any manual changes made to your fallback nodes are lost when you click the generate button, as it completely replaces them.	作成のボタンを押すと、予備のノードを全て入れ替えるので、手で変更した所は消えます。	Tree 画面(タイムレスの窓)
Click to generate and open a trade URL for searching for jewels in this list.	この一覧のジュエルを探すトレードの URL を作って開きます。	Tree 画面(タイムレスの窓)
Paste the URL in a web browser to search.	ブラウザに URL を貼り付けて探してください。	Tree 画面(タイムレスの窓)
You can click to select a row so that search begins from there.	行をクリックして選ぶと、その行から探します。	Tree 画面(タイムレスの窓)
After selecting a row You can also shift+click on another row to select a range of rows to search.	行を選んだ後、Shift キーを押しながら別の行をクリックすると、その間の行を選べます。	Tree 画面(タイムレスの窓)
Error fetching league list, default league will be used	リーグの一覧を取得できませんでした。標準のリーグを使います	Tree 画面(タイムレスの窓)
Double click to add this jewel to your build.	ダブルクリックで、このジュエルをビルドに追加します。	Tree 画面(タイムレスの窓の結果)
It will be socketed into {*}	装着するソケット: {}	Tree 画面(タイムレスの窓の結果)
Node List	ノードの一覧	Tree 画面(タイムレスの窓の結果)
Combined Node Weight	ノードの重みの合計	Tree 画面(タイムレスの窓の結果)
Skill set	セット	Skills 画面(スキルセットの欄。欄の名前の幅に入る言葉)
Socket Groups	ソケットグループ	Skills 画面
Usage Tips:\n- You can copy/paste socket groups using Ctrl+C and Ctrl+V.\n- Ctrl + Click to enable/disable socket groups.\n- Ctrl + Right click to include/exclude in FullDPS calculations.\n- Right click to set as the Main skill group.	使い方のヒント:\n- Ctrl+C キーと Ctrl+V キーで、ソケットグループをコピー・貼り付けできます。\n- Ctrl キーを押しながらクリックすると、ソケットグループの有効・無効を切り替えます。\n- Ctrl キーを押しながら右クリックすると、全スキル DPS の計算に含めるかを切り替えます。\n- 右クリックで、メインのスキルグループにします。	Skills 画面
Gem Options	ジェムの設定	Skills 画面
Sort gems by DPS	ジェムを DPS で並べる	Skills 画面
Default gem level	ジェムの初期レベル	Skills 画面
Default gem quality	ジェムの初期品質	Skills 画面
Show support gems	サポートジェムの表示	Skills 画面
Show legacy gems	古いジェムを表示	Skills 画面
Normal Maximum	通常の最大	Skills 画面(ジェムの初期レベル)
Corrupted Maximum	コラプトの最大	Skills 画面(ジェムの初期レベル)
Awakened Maximum	覚醒の最大	Skills 画面(ジェムの初期レベル)
Match Character Level	キャラのレベルに合わせる	Skills 画面(ジェムの初期レベル)
Level 1	レベル1	Skills 画面(ジェムの初期レベル)
All gems default to their highest valid non-corrupted gem level.	全てのジェムを、コラプトなしで上げられる一番高いレベルにします。	Skills 画面(ジェムの初期レベルの窓)
Normal gems default to their highest valid corrupted gem level.	通常のジェムを、コラプトで上げられる一番高いレベルにします。	Skills 画面(ジェムの初期レベルの窓)
Awakened gems default to their highest valid non-corrupted gem level.	覚醒ジェムを、コラプトなしで上げられる一番高いレベルにします。	Skills 画面(ジェムの初期レベルの窓)
All gems default to their highest valid corrupted gem level.	全てのジェムを、コラプトで上げられる一番高いレベルにします。	Skills 画面(ジェムの初期レベルの窓)
All gems default to their highest valid non-corrupted gem level that your character meets the level requirement for.	全てのジェムを、キャラのレベルで使える範囲で、コラプトなしの一番高いレベルにします。	Skills 画面(ジェムの初期レベルの窓)
This hides gems with a minimum level requirement above your character level, preventing them from showing up in the dropdown list.	キャラのレベルより必要なレベルが高いジェムは、一覧に表示しません。	Skills 画面(ジェムの初期レベルの窓)
All gems default to level 1.	全てのジェムをレベル1にします。	Skills 画面(ジェムの初期レベルの窓)
Label	ラベル	Skills 画面
Socketed in	装備の場所	Skills 画面
Select the item in which this skill is socketed.	このスキルをソケットしている装備を選択します。	Skills 画面(装備の場所の窓)
This will allow the skill to benefit from modifiers on the item that affect socketed gems.	装備の「ソケットされたジェム」に効くモッドが、このスキルに効くようになります。	Skills 画面(装備の場所の窓)
No item is equipped in this slot.	この場所には、装備がありません。	Skills 画面(装備の場所の窓)
Enabled	有効	Skills 画面
Include in Full DPS	全スキル DPS	Skills 画面(チェックマークの欄。左の欄に重ならない短い言葉)
Item sockets: {*}	ソケット: {}	Skills 画面
This item cannot have sockets	この装備にはソケットがありません	Skills 画面
Optimise Sockets	ソケットを最適化	Skills 画面
Rebuild the item's sockets to match the groups assigned to it.	割り当てたグループに合うように、装備のソケットを作り直します。	Skills 画面(ソケットを最適化の窓)
Count	数	Skills 画面
Note: \x60count\x60 integer value scales the DPS of associated skill by a scalar.	注: 「数」の値で、スキルの DPS を何倍にするかを決めます。	Skills 画面(数の窓)
To be used with totems, minions, shot-gunning of projectiles (e.g., VD, magma-orbs),	トーテム・ミニオン・投射物が複数当たるスキル(例: VD・マグマオーブ)、	Skills 画面(数の窓)
multi-hit projectiles (e.g. ball-lightning), traps, mines.	何度も当たる投射物(例: ボールライトニング)・トラップ・マインに使います。	Skills 画面(数の窓)
Gem name	ジェム名	Skills 画面
Remove this gem.	このジェムを外します。	Skills 画面
Active Skill #	アクティブスキル #	Skills 画面(ソケットグループの窓。後ろに番号が付く)
Active Skill #{}'s Main Minion Skill:	アクティブスキル #{}のミニオンのメインスキル:	Skills 画面(ソケットグループの窓)
Inactive Gems	効いていないジェム	Skills 画面(ソケットグループの窓)
(Unsupported)	(サポートできない)	Skills 画面(ソケットグループの窓)
(Disabled)	(無効)	Skills 画面
(Superseded)	(上位のジェムがある)	Skills 画面(ソケットグループの窓)
(Cannot apply to any of the active skills)	(どのアクティブスキルにも効かない)	Skills 画面(ソケットグループの窓)
{} (Disabled)	{} (無効)	Skills 画面(ソケットグループの一覧)
(Active)	(メイン)	Skills 画面(ソケットグループの一覧)
(Forced Active)	(強制でメイン)	Skills 画面(ソケットグループの一覧)
(FullDPS)	(全スキル DPS)	Skills 画面(ソケットグループの一覧)
Custom Modifiers	カスタムモッド	Skills 画面(ソケットグループの窓)
Note: this group is disabled because it is socketed in the inactive weapon set.	注: このグループは、使っていない武器セットにソケットされているので、無効です。	Skills 画面(ソケットグループの窓)
Manage Skill Sets	スキルセットの管理	Skills 画面(スキルセットの窓)
Are you sure you want to delete all socket groups in this build?	このビルドのソケットグループを全て削除しますか？	Skills 画面(すべて削除の確認)
Delete Socket Group	ソケットグループの削除	Skills 画面
This socket group cannot be deleted as it is created by an equipped item.	このソケットグループは、装備で付いているので削除できません。	Skills 画面
Weapon 1 (Swap)	武器1(持ち替え)	Skills 画面(装備の場所)
Weapon 2 (Swap)	武器2(持ち替え)	Skills 画面(装備の場所)
Only show Support gems	サポートジェムだけを表示	Skills 画面(ジェムの一覧)
Only show Active gems	アクティブジェムだけを表示	Skills 画面(ジェムの一覧)
Item sockets	ソケット	Skills 画面(後ろにソケットの色が付く。右のボタンに重ならない短い言葉)
Creating link...	リンクを作成中...	読み込み/書き出し画面
Share	共有	読み込み/書き出し画面
Logout from Path of Exile API	Path of Exile の API からログアウト	読み込み/書き出し画面
Authorize with Path of Exile	Path of Exile で認証	読み込み/書き出し画面
Passive Tree and Jewels	パッシブツリーとジュエル	読み込み/書き出し画面
Items and Skills	アイテムとスキル	読み込み/書き出し画面
Start	開始	読み込み/書き出し画面
Import	読み込み	読み込み/書き出し画面
Choose character to import data from:	データを読み込むキャラクターを選択:	読み込み/書き出し画面
League:	リーグ:	読み込み/書き出し画面
Import:	読み込み:	読み込み/書き出し画面
To start importing a character, enter the character's account name:	キャラクターを読み込むには、そのキャラクターのアカウント名を入力してください:	読み込み/書き出し画面
Missing discriminator e.g. #1234	アカウント名の後ろの番号がありません(例: #1234)	読み込み/書き出し画面
Missing discriminator e.g. {*}#1234	アカウント名の後ろの番号がありません(例: {}#1234)	読み込み/書き出し画面
Note: if the account name contains non-ASCII characters it must be pasted into the textbox,	注意: アカウント名に英数字以外の文字が含まれる場合は、	読み込み/書き出し画面(次の行に続く)
not typed manually.	手で入力せずに、入力欄に貼り付けてください。	読み込み/書き出し画面
Tip: After you finish importing a character, make sure you update the bandit choice,	ヒント: キャラクターを読み込んだ後は、山賊クエストの選択を確認してください。	読み込み/書き出し画面(次の行に続く)
as it can only be imported by logging in above.	山賊クエストの選択は、上でログインした時だけ読み込まれます。	読み込み/書き出し画面
Generate a code to share this build with other Path of Building users:	ほかの Path of Building 利用者と共有するためのコードを作成:	読み込み/書き出し画面
Note: this code can be very long; you can use 'Share' to shrink it.	注意: このコードは非常に長くなります。「共有」で短くできます。	読み込み/書き出し画面
To import a build, enter URL or code here:	ビルドを読み込むには、URL かコードをここに入力:	読み込み/書き出し画面
Delete jewels:	ジュエルを削除:	読み込み/書き出し画面
Delete skills:	スキルを削除:	読み込み/書き出し画面
Delete equipment:	装備を削除:	読み込み/書き出し画面
Ignore weapon swap:	持ち替え武器を無視:	読み込み/書き出し画面
Export Support	支援も書き出す	読み込み/書き出し画面(パーティー画面用の書き出し)
Removes account from the dropdown list	一覧からアカウントを削除します	読み込み/書き出し画面
Character Import	キャラクターの読み込み	読み込み/書き出し画面(窓の題)
Build Import	ビルドの読み込み	読み込み/書き出し画面(窓の題)
Import Error	読み込みエラー	窓の題
Importing the passive tree will overwrite your current tree.	パッシブツリーを読み込むと、現在のツリーは上書きされます。	読み込み/書き出し画面(窓)
Error creating link:	リンクの作成エラー:	読み込み/書き出し画面(窓)
Failed to import build for comparison.	比較用のビルドを読み込めませんでした。	読み込み/書き出し画面(窓)
Code	コード	読み込み/書き出し画面
Import to this build	このビルドに読み込む	読み込み/書き出し画面(▼の一覧)
Import to a new build	新しいビルドとして読み込む	読み込み/書き出し画面(▼の一覧)
Import as comparison	比較用に読み込む	読み込み/書き出し画面(▼の一覧)
Hide Color Codes	色の記号を隠す	メモ画面
Show Color Codes	色の記号を表示	メモ画面
DEFAULT	標準の色	メモ画面(色のボタン)
Destination for Import/clear	読み込み・消去の対象	パーティー画面
Currently Links Skills do not export	現在、リンクスキルは書き出されません	パーティー画面
Clears all the party tab imported data	パーティー画面に読み込んだデータを全て消去します	パーティー画面
Removes the effects of the supports, without removing the data	データを残したまま、味方からの効果を外します	パーティー画面
Use "rebuild all" to apply the effects again	効果を戻すには「全て読み直す」を押します	パーティー画面
Reparse all the inputs in case they have been disabled or they have changed since loading the build or importing	ビルドを開いた後や読み込んだ後に、無効にした入力や変わった入力を全て読み直します	パーティー画面
Clear	消去	パーティー画面
Disable Party Effects	効果を無効	パーティー画面(ボタンの幅に入る言葉)
Rebuild All	全て読み直す	パーティー画面
Enter a build code/URL below:	下にビルドのコードか URL を入力:	パーティー画面
Auras	オーラ	パーティー画面
Warcry Skills	ウォークライスキル	パーティー画面
Link Skills	リンクスキル	パーティー画面
Party Member Stats	メンバーのステータス	パーティー画面
Enemy Conditions	敵の状態	パーティー画面
Enemy Modifiers	敵のモッド	パーティー画面
Curses	呪い	パーティー画面
Append	追加	パーティー画面(欄の名前の幅に入る言葉)
Show Advanced Info	詳しい情報を表示	パーティー画面
Aura	オーラ	パーティー画面(▼の一覧)
Curse	呪い	パーティー画面(▼の一覧)
Unbuffed	バフなし	計算画面・比較画面(計算の方法)
Buffed	バフあり	計算画面・比較画面(計算の方法)
In Combat	戦闘中	計算画面・比較画面(計算の方法)
Effective DPS	実効 DPS	計算画面・比較画面(計算の方法)
-- Select Metric --	-- 指標を選択 --	比較画面
Aura/Buff Skills	オーラ・バフのスキル	比較画面
Combat Buffs	戦闘中のバフ	計算画面・比較画面
Curses/Debuffs	呪い・デバフ	比較画面
Import...	読み込み...	比較画面
Re-import Current	読み込み直す	比較画面(ボタンの幅に入る言葉)
Remove	削除	比較画面
Copy tree	ツリーをコピー	比較画面
Copy and use	コピーして使う	比較画面
Open	開く	比較画面
Compare with:	比較対象:	比較画面
Tree set:	ツリーセット:	比較画面
Skill set:	スキル構成:	比較画面・Skills 画面(Skills 画面の欄の左に入る長さにした。「スキルセット:」は頭の字が欠けた)
Item set:	装備セット:	比較画面
Config set:	条件セット:	比較画面・条件設定画面
Skill:	スキル:	比較画面
Stages:	段階:	比較画面・条件設定画面
Mines:	マイン:	比較画面
Re-import character from the game server:	ゲームのサーバーからキャラクターを読み込み直します:	比較画面
Re-import the currently selected character.	現在選択しているキャラクターを読み込み直します。	比較画面
Refreshes passive tree, jewels, items, and skills.	パッシブツリー・ジュエル・アイテム・スキルを更新します。	比較画面
No character selected.	キャラクターが選択されていません。	比較画面
Go to Import/Export Build tab and select a character first.	先に「読み込み/書き出し」画面でキャラクターを選択してください。	比較画面
Select a metric to calculate power report	強さの一覧を計算する指標を選択してください	比較画面
Couldn't open '{*}'.	「{}」を開けませんでした。	窓
Couldn't open '{*}': {*}	「{}」を開けませんでした: {}	窓
Couldn't create '{*}' : {*}	「{}」を作成できませんでした: {}	窓
Couldn't create '{*}': {*}	「{}」を作成できませんでした: {}	窓
Couldn't move '{*}' to '{*}' : {*}	「{}」を「{}」へ移動できませんでした: {}	窓
Couldn't move '{*}' to '{*}': {*}	「{}」を「{}」へ移動できませんでした: {}	窓
Build file is empty or unreadable.	ビルドのファイルが空か、読み取れません。	比較画面(窓)
Import Comparison Build	比較用のビルドを読み込む	比較画面(窓の題)
Import from Folder	フォルダから読み込む	比較画面(窓の題)
(e.g. class:assassin myfilename)	(例: class:assassin ファイル名)	比較画面(入力欄)
Summary	概要	比較画面
Config	条件設定	比較画面
SUMMARY	概要	比較画面
TREE	ツリー	比較画面
SKILLS	スキル	比較画面
ITEMS	アイテム	比較画面
CALCS	計算	比較画面
CONFIG	条件設定	比較画面
Use system default	システムの標準を使う	設定画面
Red & Blue	赤と青	設定画面
Red & Green	赤と緑	設定画面
Green & Blue	緑と青	設定画面
Changes which protocol is used when downloading updates and importing builds.	更新のダウンロードとビルドの読み込みで使う接続方式を変更します。	設定画面
Overrides Windows DPI scaling inside Path of Building.	Path of Building の中の Windows の DPI 拡大率を上書きします。	設定画面
Choose a percentage between 100% and 250% or revert to the system default.	100% から 250% の間で選択するか、システムの標準に戻します。	設定画面
Overrides the default save location for builds.	ビルドの標準の保存先を上書きします。	設定画面
The default location is: '{*}'	標準の保存先: '{}'	設定画面
Changes the colour scheme used for the node power display on the passive tree.	パッシブツリーのノードの強さの表示に使う色の組み合わせを変更します。	設定画面
Overrides the default hex colour for positive values in breakdowns.	内訳のプラスの値の色(16進数)を上書きします。	設定画面
Expected format is 0x000000. The default value is {*}.	形式は 0x000000、初期値は {} です。	設定画面
Expected format is 0x000000. The default value is {*}	形式は 0x000000、初期値は {} です。	設定画面
Overrides the default hex colour for negative values in breakdowns.	内訳のマイナスの値の色(16進数)を上書きします。	設定画面
Overrides the default hex colour for highlighting nodes in passive tree search.	パッシブツリーの検索で強調するノードの色(16進数)を上書きします。	設定画面
If updating while inside a build, please re-load the build after saving.	ビルドを開いたまま変更した時は、保存した後にビルドを開き直してください。	設定画面
Display all item affix slots as a stacked list instead of hiding them in dropdowns.	装備のモッドの欄を、▼の一覧に隠さずに、全て並べて表示します。	設定画面
Disable changing the values in controls such as dropdowns or numeric inputs when using the scroll wheel.	ホイールで、▼の一覧や数値の欄の値を変更しないようにします。	設定画面
Set the default quality that can be overwritten by build-related quality settings in the skill panel.	ジェムの品質の初期値を設定します(スキル画面のビルドごとの設定が優先されます)。	設定画面
Set the default level of your builds. If this is higher than 1, manual level mode will be enabled by default in new builds.	ビルドのレベルの初期値を設定します。1より大きい時は、新しいビルドで、レベルを手で入力する形が最初から有効になります。	設定画面
Apply Eldritch Implicits from current gear when comparing new gear, given the new item doesn't have any influence	新しい装備と比べる時、新しい装備に影響が無ければ、現在の装備のエルドリッチの暗黙モッドを付けて比べます	設定画面
Show (Not supported in PoB yet) next to unsupported mods	未対応のモッドの後ろに「(PoB では未対応)」を表示します	設定画面
Default scroll direction is:	標準のホイールの向き:	設定画面
Scroll Up = Move right	上に回す = 右へ動く	設定画面
Scroll Down = Move left	下に回す = 左へ動く	設定画面
Do not Autosave builds while on Dev branch	開発ブランチの時は、ビルドを自動保存しません	設定画面
Update Ready	更新の準備完了	設定画面
Version history:	Version 履歴:	ヘルプ画面
Help:	ヘルプ:	ヘルプ画面
Connection Protocol:	接続方式:	設定画面
Proxy server:	プロキシサーバー:	設定画面
UI scaling override:	UI 拡大率の上書き:	設定画面
Build save path:	ビルドの保存先:	設定画面
Node Power colours:	ノードの強さの色:	設定画面
Hex colour for positive values:	プラスの値の色(16進数):	設定画面
Hex colour for negative values:	マイナスの値の色(16進数):	設定画面
Hex colour for highlight nodes:	強調するノードの色(16進数):	設定画面
Thousands separator:	3桁の区切り:	設定画面
Decimal separator:	小数点:	設定画面
Default gem quality:	ジェム品質の初期値:	設定画面
Default character level:	キャラクターレベルの初期値:	設定画面
Default item affix quality:	モッドの値の初期値:	設定画面
Opt-in to weekly beta test builds:	毎週のベータテストに参加:	設定画面
Show search circles at viewport edge	検索の円を画面の端に表示	設定画面
Show Latest/Trending builds:	最新・人気のビルドを表示:	設定画面
Styled Tooltips with Flavour Text:	フレーバーテキスト付きの装飾した窓:	設定画面
Show Animations:	アニメーションを表示:	設定画面
Show all item affixes sliders:	モッドのスライダーを全て表示:	設定画面
Disable control scroll interaction:	ホイールで欄の値を変更しない:	設定画面
Show thousands separators:	3桁の区切りを表示:	設定画面
Compact large numbers (e.g. 12.3K):	大きな数を縮めて表示(例: 12.3K):	設定画面
Show build name in window title:	タイトルにビルド名を表示:	設定画面
Show build warnings:	ビルドの警告を表示:	設定画面
Show tooltips only for affected slots:	装着できる欄の比較だけを表示:	設定画面
Copy Eldritch Implicits onto Display Item:	エルドリッチの暗黙モッドを写す:	設定画面(欄の名前の幅に入る言葉)
Show tooltip for unsupported mods :	未対応のモッドの説明を表示:	設定画面
Invert slider scroll direction:	スライダーのホイールの向きを逆にする:	設定画面
Disable Dev AutoSave:	開発ブランチで自動保存しない:	設定画面
Change Settings Path	設定の保存先を変更	設定画面(窓の題)
Update Available	更新があります	窓の題
New Folder	新しいフォルダ	窓の題
Couldn't delete '{*}' : {*}	「{}」を削除できませんでした: {}	窓
Couldn't copy '{*}' to '{*}' : {*}	「{}」を「{}」へコピーできませんでした: {}	窓
Couldn't copy '{*}' to '{*}': {*}	「{}」を「{}」へコピーできませんでした: {}	窓
Resistance penalty:	耐性ペナルティ:	条件設定画面
Act 5 (-30%)	アクト5 (-30%)	条件設定画面
Act 10 (-60%)	アクト10 (-60%)	条件設定画面
Bandit quest:	山賊クエスト:	条件設定画面
Kill all	全員を倒す	条件設定画面
Help Oak	Oak を助ける	条件設定画面(山賊の名前は公式の日本語が分からないので英語)
Help Kraityn	Kraityn を助ける	条件設定画面(山賊の名前は公式の日本語が分からないので英語)
Help Alira	Alira を助ける	条件設定画面(山賊の名前は公式の日本語が分からないので英語)
Major God:	上位神:	条件設定画面(パンテオンの神の名前は公式の日本語が分からないので英語)
Nothing	なし	条件設定画面
Minor God:	下位神:	条件設定画面
Enemy Corpse Life:	敵の死体ライフ:	条件設定画面
Time spent stationary	静止していた時間	条件設定画面
Are you always moving?	常に移動中?	条件設定画面
Are you always on Full Life?	常にフルライフ状態?	条件設定画面
Missing unreserved Life % (override):	非リザーブライフの減少%(上書き):	条件設定画面
Are you always on Low Life?	常に低ライフ状態?	条件設定画面
Are you always on Full Mana?	常にフルマナ状態?	条件設定画面
Are you always on Low Mana?	常に低マナ状態?	条件設定画面
Are you always on Full Energy Shield?	常にフルエナジーシールド状態?	条件設定画面
Are you always on Low Energy Shield?	常に低エナジーシールド状態?	条件設定画面
Do you always have Energy Shield?	常にエナジーシールドがある?	条件設定画面
Do you have unbroken Ward?	ワードが壊れていない?	条件設定画面
Are your Minions always on Full Life?	ミニオンは常にフルライフ状態?	条件設定画面
Are your Minions always on Low Life?	ミニオンは常に低ライフ状態?	条件設定画面
Minion is always on Full Energy Shield?	ミニオンは常にフル ES 状態?	条件設定画面(欄の名前の幅に入る言葉)
Have your Minions been created Recently?	直近ミニオンを生成した?	条件設定画面
Ailment calculation mode:	状態異常の計算方法:	条件設定画面
Average	平均	条件設定画面(▼の一覧)
Crits Only	クリティカルのみ	条件設定画面(▼の一覧)
Random element mode:	ランダムな元素の扱い:	条件設定画面
Fire	火	条件設定画面(▼の一覧)
Cold	冷気	条件設定画面(▼の一覧)
Lightning	雷	条件設定画面(▼の一覧)
Physical	物理	条件設定画面(▼の一覧)
Chaos	混沌	条件設定画面(▼の一覧)
Life regen calculation mode:	ライフ自動回復の計算方法:	条件設定画面
Minimum	最小	条件設定画面(▼の一覧)
Burst	バースト	条件設定画面(▼の一覧)
Resource gain calculation mode:	リソース獲得の計算方法:	条件設定画面
Maximum	最大	条件設定画面(▼の一覧)
EHP calc unlucky:	EHP 計算の不運:	条件設定画面
Unlucky	不運	条件設定画面(▼の一覧)
Very Unlucky	非常に不運	条件設定画面(▼の一覧)
Disable EHP gain when hit:	被弾時の回復を EHP に含めない:	条件設定画面
Armour calculation mode:	アーマーの計算方法:	条件設定画面
Exerted/Boosted calc mode:	奮起・強化の計算方法:	条件設定画面
Max Hit	最大ヒット	条件設定画面(▼の一覧)
Pact calc mode:	契約の計算方法:	条件設定画面
Disable {} Bypass	{}のバイパスを無効	条件設定画面({} はユニークの名前)
Don't disable items	装備を無効にする効果を無視	条件設定画面
Ignore Jewel Limits	ジュエルの制限を無視	条件設定画面
# of Empty Red Sockets	空いている赤ソケットの数	条件設定画面
# of Empty Green Sockets	空いている緑ソケットの数	条件設定画面
# of Empty Blue Sockets	空いている青ソケットの数	条件設定画面
# of Empty White Sockets	空いている白ソケットの数	条件設定画面
Include in Mana spent Recently?	直近消費したマナに含める?	条件設定画面
# of Lunar Protection:	ルナープロテクションの数:	条件設定画面
# of Lunar Resistance:	ルナーレジスタンスの数:	条件設定画面
# of Sunscald Stacks:	サンスカルドのスタック数:	条件設定画面
Is Avian's Might active?	鳥の力が有効?	条件設定画面
Is Avian's Flight active?	鳥の飛行が有効?	条件設定画面
Is Cat's Stealth active?	猫のステルスが有効?	条件設定画面
Is Cat's Agility active?	猫の敏捷さが有効?	条件設定画面
# of Crab Barriers (if not maximum):	クラブバリア数(最大未満):	条件設定画面
# of Spider's Web Stacks:	蜘蛛の巣のスタック数:	条件設定画面
Banner Skills:	バナースキル:	条件設定画面
Is Banner Planted?	バナーを設置している?	条件設定画面
Banner Valour:	バナーの勇猛:	条件設定画面
# of Barkskin Stacks:	Barkskin のスタック数:	条件設定画面
Are you Unbound?	アンバウンド中?	条件設定画面
Are you in a Bloodstorm?	Bloodstorm の中にいる?	条件設定画面
Are you in a Sandstorm?	Sandstorm の中にいる?	条件設定画面
Bloodsoaked Banner	=Bloodsoaked Banner Support	条件設定画面(見出し。公式データのサポートジェムの名前)
# of Bloodsoaked Banner stacks on enemy	敵へのスタック数	条件設定画面
Count Skill Reservation towards eHP?	スキルのリザーブを EHP に含める?	条件設定画面
Brand Skills:	ブランドスキル:	条件設定画面
# of active Brands:	有効なブランドの数:	条件設定画面
# of Brands attached to enemy (if not maximum):	敵に付いたブランド数(最大未満):	条件設定画面
Skill is targeting the Branded enemy	スキルがブランドの付いた敵を狙う	条件設定画面
Last 25% of attached duration?	付いている時間の最後の25%?	条件設定画面
Last 50% of attached duration?	付いている時間の最後の50%?	条件設定画面
Carrion Golem	=Summon Carrion Golem	条件設定画面(見出し。公式データのジェムの名前)
# of Nearby Non-Golem Minions:	近くのゴーレム以外のミニオン数:	条件設定画面
# of Cinderflame stacks on enemy:	敵のシンダーフレイムのスタック数:	条件設定画面
Close Combat	=Close Combat Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Is Combat Rush active?	Combat Rush が有効?	条件設定画面
Bypass CD?	クールダウンを無視?	条件設定画面
Corrupting Cry	=Corrupting Cry Support	条件設定画面(見出し。公式データのサポートジェムの名前)
# of Corrupting Cry stacks on enemy	敵へのスタック数	条件設定画面
Cruelty	=Cruelty Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Damage % (if not maximum):	ダメージ%(最大未満):	条件設定画面
Are you Channelling {}?	{}をチャネリング中?	条件設定画面({} はスキルの名前)
Skeleton Life:	スケルトンのライフ:	条件設定画面
{} Auras:	{}のオーラ:	条件設定画面({} はスキルの名前)
Phys as Fire	物理を追加の火として獲得	条件設定画面
Phys as Lightning	物理を追加の雷として獲得	条件設定画面
Regen Life	ライフ自動回復	条件設定画面
Mana Regeneration Rate	マナ自動回復率	条件設定画面
Curse Effect on Self	自身への呪いの効果	条件設定画面
{} Trigger Source:	{}のトリガー元:	条件設定画面({} はスキルの名前)
Curse Expiration	呪いの期限切れ	条件設定画面(▼の一覧)
Curse Replacement	呪いの入れ替え	条件設定画面(▼の一覧)
{} Replacement	{}による入れ替え	条件設定画面(▼の一覧。{} はスキルの名前)
Curse overlaps:	呪いの重なり:	条件設定画面
Elemental Army	=Elemental Army Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Exposure Type:	曝露の種類:	条件設定画面
Is {} active?	{}が有効?	条件設定画面({} はスキルなどの名前)
Is {*} active?	{} が有効?	条件設定画面(名前の日本語が無い時は英語のまま)
Is {*} active?:	{} が有効?	条件設定画面(名前の日本語が無い時は英語のまま)
Glorious Madness Stacks	栄光の狂気のスタック	条件設定画面
Feeding Frenzy	=Feeding Frenzy Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Projectile Travelled through {}?	投射物が{}を通過した?	条件設定画面({} はスキルの名前)
Fresh Meat	=Fresh Meat Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Gluttony	=Gluttony Support	条件設定画面(見出し。公式データのサポートジェムの名前)
# of Blooms nearby (if not maximum):	近くの花の数(最大未満):	条件設定画面
Greater Harbinger of Time	=Summon Greater Harbinger of Time	条件設定画面(見出し。公式データのジェムの名前)
Harbinger of Time	=Summon Harbinger of Time	条件設定画面(見出し。公式データのジェムの名前)
Hex:	ヘックス:	条件設定画面
Doom on Hex:	ヘックスのドゥーム:	条件設定画面
# of Virulence Stacks:	毒性のスタック数:	条件設定画面
Overkill damage:	オーバーキルダメージ:	条件設定画面
# of Otherworldly Pressure Stacks:	Otherworldly Pressure のスタック数:	条件設定画面
Invention	=Invention Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Placed duration of Mine / Traps:	マイン・トラップの設置時間:	条件設定画面
Cast on {}?	{}に向けてキャスト?	条件設定画面({} はスキルの名前)
Infusion	インフュージョン	条件設定画面
Is Infusion active?	インフュージョンが有効?	条件設定画面
Innervate	=Innervate Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Intensify	=Intensify Support	条件設定画面(見出し。公式データのサポートジェムの名前)
# of Intensity:	インテンシティの数:	条件設定画面
# of Overloaded Intensity:	Overloaded Intensity の数:	条件設定画面
Link Skills:	リンクスキル:	条件設定画面
# of linked Targets:	リンクした対象の数:	条件設定画面
Linked To Minion?	ミニオンにリンク?	条件設定画面
Source rate for {}	{}の元の頻度	条件設定画面({} はスキルの名前)
Missing Unreserved Mana %:	非リザーブマナの減少%:	条件設定画面
Communion	=Communion Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Damageable Minion Life:	ダメージを受けるミニオンのライフ:	条件設定画面
Eldritch Blasphemy	=Eldritch Blasphemy Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Enemy has Malignant Madness?	敵が悪意の狂気状態?	条件設定画面
Meat Shield	=Meat Shield Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Is the enemy near you?	敵が近くにいる?	条件設定画面
Enemy hit by Misty Reflection?	Misty Reflection が敵にヒットした?	条件設定画面
Momentum	=Momentum Support	条件設定画面(見出し。公式データのサポートジェムの名前)
# of Momentum (if not average):	モーメンタムの数(平均以外):	条件設定画面
Swiftness # of Momentum Removed:	Swiftness で失ったモーメンタム数:	条件設定画面
State:	状態:	条件設定画面
Incubating	培養中	条件設定画面(▼の一覧)
Infecting	感染中	条件設定画面(▼の一覧)
# of Overlapping Spikes:	重なったスパイクの数:	条件設定画面
Is {} depleted?	{}が尽きた?	条件設定画面({} はスキルの名前)
Predator	=Predator Support	条件設定画面(見出し。公式データのサポートジェムの名前)
Is the enemy marked with {}?	敵に{}の印が付いている?	条件設定画面({} はスキルの名前)
{} Aura Effect:	{}のオーラの効果:	条件設定画面({} はスキルの名前)
Initial effect	最初の効果	条件設定画面(▼の一覧)
Maximum effect	最大の効果	条件設定画面(▼の一覧)
Amount of Rage Sacrificed (if not maximum):	捧げた憤怒の量(最大未満):	条件設定画面
Enable buffs:	バフを有効:	条件設定画面
Enable curses:	呪いを有効:	条件設定画面
Summoned Spectre in past 8 Seconds?	過去8秒間にスペクターを召喚した?	条件設定画面
{} blade count:	{}の刃の数:	条件設定画面({} はスキルの名前)
{} Totem stage count:	{}のトーテムの段階数:	条件設定画面({} はスキルの名前)
Enable Summoned Ursa's Rallying Cry:	ウルサのラリイングクライを有効:	条件設定画面
Disable Slashing Horror's Enrage:	Slashing Horror の激怒を無効:	条件設定画面
Sanguimancer Demon not on Low Life:	Sanguimancer Demon が低ライフでない:	条件設定画面
# of Spiders:	スパイダーの数:	条件設定画面
Summoned Zombie in past 8 Seconds?	過去8秒間にゾンビを召喚した?	条件設定画面
Are you animating Lingering Blades?	残存する刃を操っている?	条件設定画面
# of Shotgunning Projectiles:	同時に当たる投射物の数:	条件設定画面
# of Enemies affected:	影響を受ける敵の数:	条件設定画面
# of {} stages:	{}の段階数:	条件設定画面({} はスキルの名前)
# of Active Spectral Tigers:	Spectral Tiger の数:	条件設定画面
Spectral Wolf	=Summon Spectral Wolf	条件設定画面(見出し。公式データのジェムの名前)
# of Active Spectral Wolves:	スペクトラルウルフの数:	条件設定画面
Stance Skills:	スタンススキル:	条件設定画面
Stance:	スタンス:	条件設定画面
Blood Stance	ブラッドスタンス	条件設定画面(▼の一覧)
Sand Stance	サンドスタンス	条件設定画面(▼の一覧)
Changed Stance recently?	直近スタンスを変更した?	条件設定画面
Steel Skills:	スティールスキル:	条件設定画面
Steel Shards consumed:	消費したスティールシャード:	条件設定画面
Steel Wards:	スティールワード:	条件設定画面
# of Overlapping Beams:	重なったビームの数:	条件設定画面
# of Active Arrows:	有効な矢の数:	条件設定画面
Enable {} Aura:	{}のオーラを有効:	条件設定画面({} はスキルの名前)
Reaper Consumed recently?	直近リーパーが消費した?	条件設定画面
# of Weeping Black stacks on enemy:	敵の嘆きの黒のスタック数:	条件設定画面
# of Nearby Bleeding Enemies:	近くの出血中の敵の数:	条件設定画面
% chance for second proj to hit:	2つ目の投射物が当たる確率%:	条件設定画面
# of Overlapping Pods:	重なった胞子嚢の数:	条件設定画面
Trauma	=Trauma Support	条件設定画面(見出し。公式データのサポートジェムの名前)
# of Trauma Stacks:	トラウマのスタック数:	条件設定画面
Lowest Resonance Count:	一番少ない共鳴の数:	条件設定画面
Are you Insane?	狂気状態?	条件設定画面
# of Casts currently waiting:	待機中のキャストの数:	条件設定画面
Warcry Skills:	ウォークライスキル:	条件設定画面
Warcry Power:	ウォークライのパワー:	条件設定画面
% {} duration expired:	{}の経過した時間%:	条件設定画面({} はスキルの名前)
# of burning debuffs on enemy:	敵の燃焼デバフの数:	条件設定画面
Dom. Blow	=Dominating Blow	条件設定画面(公式データのスキルの名前)
{}: Count skill damage once	{}は1回だけ数える	条件設定画面({} はスキルの名前。欄の名前の幅に入る言葉)
Damage mitigated:	軽減したダメージ:	条件設定画面
Multi-part area skills:	複数部分の範囲スキル:	条件設定画面
Enemy size preset:	敵の大きさ:	条件設定画面
Huge	特大	条件設定画面(▼の一覧)
Enemy radius:	敵の半径:	条件設定画面
Minion Life override:	ミニオンのライフ(上書き):	条件設定画面
Total Spectre Life override:	スペクターのライフ合計(上書き):	条件設定画面
Nearest Totem Life override:	一番近いトーテムのライフ(上書き):	条件設定画面
Total Void Spawn Life override:	ヴォイドスポーンのライフ合計(上書き):	条件設定画面
Stone Golem Life override:	ストーンゴーレムのライフ(上書き):	条件設定画面
{} Life override:	{}のライフ(上書き):	条件設定画面({} はスキルの名前)
{*} Life override:	{} のライフ(上書き):	条件設定画面(名前の日本語が無い時は英語のまま)
{} Curse Disable:	{}の呪いを無効:	条件設定画面({} はユニークの名前)
{} self-only	{}は自分だけ	条件設定画面({} は呪いの名前)
# of Sextants affecting the area	エリアに影響している六分儀の数	条件設定画面
% increased effect of map mods	マップのモッドの効果の増加%	条件設定画面
Map Tier	マップティア	条件設定画面
Red	赤	条件設定画面(▼の一覧)
Yellow	黄	条件設定画面(▼の一覧)
White	白	条件設定画面(▼の一覧)
Map Prefix Modifiers:	マップのプレフィックス:	条件設定画面
Map Suffix Modifiers:	マップのサフィックス:	条件設定画面
Unique Map Modifiers:	ユニークマップのモッド:	条件設定画面
Player is cursed by:	プレイヤーにかかっている呪い:	条件設定画面
Do you use Power Charges?	パワーチャージを使う?	条件設定画面
# of Power Charges (if not maximum):	パワーチャージ数(最大未満):	条件設定画面
Do you use Frenzy Charges?	フレンジーチャージを使う?	条件設定画面
# of Frenzy Charges (if not maximum):	フレンジーチャージ数(最大未満):	条件設定画面
Do you use Endurance Charges?	エンデュランスチャージを使う?	条件設定画面
# of Endurance Charges (if not maximum):	エンデュランスチャージ数(最大未満):	条件設定画面
Do you use Siphoning Charges?	サイフォニングチャージを使う?	条件設定画面
# of Siphoning Charges (if not maximum):	サイフォニングチャージ数(最大未満):	条件設定画面
Do you use Challenger Charges?	チャレンジャーチャージを使う?	条件設定画面
# of Challenger Charges (if not maximum):	チャレンジャーチャージ数(最大未満):	条件設定画面
Do you use Blitz Charges?	ブリッツチャージを使う?	条件設定画面
# of Blitz Charges (if not maximum):	ブリッツチャージ数(最大未満):	条件設定画面
# of Gale Force:	強風の数:	条件設定画面
# of Inspiration Charges (if not maximum):	インスピレーション数(最大未満):	条件設定画面(欄の名前の幅に入る言葉)
Do you use Ghost Shrouds?	ゴーストシュラウドを使う?	条件設定画面
# of Ghost Shrouds (if not maximum):	ゴーストシュラウド数(最大未満):	条件設定画面
Do you wait for Max Unleash Seals?	アンリーシュのシールが最大になるまで待つ?	条件設定画面
Repeat Mode:	繰り返しの計算方法:	条件設定画面
Final only	最後だけ	条件設定画面(▼の一覧)
Final (all hits use final)	最後(全てのヒットに最後の値を使う)	条件設定画面(▼の一覧)
Ruthless Support Mode:	ルースレスの計算方法:	条件設定画面
Max Effect	最大の効果	条件設定画面(▼の一覧)
Chance To Ignore PDR Mode:	物理軽減を無視する確率の計算方法:	条件設定画面
# of Blood Charges (if not maximum):	ブラッドチャージ数(最大未満):	条件設定画面
# of Spirit Charges:	スピリットチャージの数:	条件設定画面
# of Spirit Infusions:	スプリットインフュージョンの数:	条件設定画面(公式の日本語のとおり)
Do your Minions use Power Charges?	ミニオンはパワーチャージを使う?	条件設定画面
Do your Minions use Frenzy Charges?	ミニオンはフレンジーチャージを使う?	条件設定画面
Do your Minions use Endur. Charges?	ミニオンはエンデュランスチャージを使う?	条件設定画面
# of Rampage Kills:	ランページのキル数:	条件設定画面
# of Soul Eater Stacks:	ソウルイーターのスタック数:	条件設定画面
# of Minion Soul Eater Stacks:	ミニオンのソウルイーターのスタック数:	条件設定画面
Are you Focused?	フォーカス中?	条件設定画面
Do you have Lifetap?	ライフタップがある?	条件設定画面
Do you have Onslaught?	猛攻がある?	条件設定画面
Do you have Arcane Surge?	アーケインサージがある?	条件設定画面
Do your minions have Onslaught?	ミニオンに猛攻がある?	条件設定画面
Do you have Unholy Might?	アンホーリーマイトがある?	条件設定画面
Do your minions have Unholy Might?	ミニオンにアンホーリーマイトがある?	条件設定画面
Do you have Chaotic Might?	カオティックマイトがある?	条件設定画面
Do you have Sacrificial Zeal?	犠牲的熱意がある?	条件設定画面
Do your minions have Chaotic Might?	ミニオンにカオティックマイトがある?	条件設定画面
Do you have Phasing?	透明化がある?	条件設定画面
Are you Fortified?	堅牢化している?	条件設定画面
# of Fortification Stacks (if not maximum):	堅牢化のスタック数(最大未満):	条件設定画面
Do you have Tailwind?	追い風がある?	条件設定画面
Do you have Adrenaline?	アドレナリンがある?	条件設定画面
Changed Stance in the last 1s?	過去1秒間にスタンスを変更した?	条件設定画面
Do you have Alchemist's Genius?	錬金術師の天才がある?	条件設定画面
Do you have {}'s Lucky Buff?	{}の幸運のバフがある?	条件設定画面({} はスキルの名前)
Are you Elusive?	身躱しがある?	条件設定画面
Effect of Elusive (if not average):	身躱しの効果(平均以外):	条件設定画面
Do you have Divinity?	神性がある?	条件設定画面
Defiance:	ディファイアンス:	条件設定画面
Do you have Wild Savagery?	野生の獰猛さがある?	条件設定画面
Are you Leeching?	リーチ中?	条件設定画面
Are you Leeching Life?	ライフをリーチ中?	条件設定画面
Are you Leeching Energy Shield?	エナジーシールドをリーチ中?	条件設定画面
Are you Leeching Mana?	マナをリーチ中?	条件設定画面
Minion is Leeching Energy Shield?	ミニオンがエナジーシールドをリーチ中?	条件設定画面
Do you have a Flask active?	フラスコが有効?	条件設定画面
Used an {} recently?	直近{}を使った?	条件設定画面({} はフラスコの名前)
Used a {} recently?	直近{}を使った?	条件設定画面({} はフラスコの名前)
Do you have a Tincture active?	チンキが有効?	条件設定画面
Mana Burn Stacks:	マナ燃焼のスタック数:	条件設定画面
Do you have a Totem summoned?	トーテムを召喚している?	条件設定画面
Have you Summoned a Totem Recently?	直近トーテムを召喚した?	条件設定画面
# of Summoned Totems (if not maximum):	召喚したトーテム数(最大未満):	条件設定画面
Summoned Golem in past 8 Seconds?	過去8秒間にゴーレムを召喚した?	条件設定画面
Summoned Golem in past 10 Seconds?	過去10秒間にゴーレムを召喚した?	条件設定画面
# of Nearby Allies:	近くの味方の数:	条件設定画面
# of Nearby Corpses:	近くの死体の数:	条件設定画面
# of Summoned Minions (if not maximum):	召喚したミニオン数(最大未満):	条件設定画面
# of non-vaal skill Summoned Minions:	ヴァール以外で召喚したミニオン数:	条件設定画面
# of Permanent Minions (if not maximum):	永続ミニオン数(最大未満):	条件設定画面
Are you on Consecrated Ground?	神聖領域の上にいる?	条件設定画面
Are you on Profane Ground?	不浄領域の上にいる?	条件設定画面
Minion on Profane Ground?	ミニオンが不浄領域の上にいる?	条件設定画面
Are you on Brine Ground?	海水領域の上にいる?	条件設定画面
Minion on Brine Ground?	ミニオンが海水領域の上にいる?	条件設定画面
Are you on Caustic Ground?	腐食領域の上にいる?	条件設定画面
Are you on Fungal Ground?	真菌領域の上にいる?	条件設定画面
Are you on Burning Ground?	燃焼領域の上にいる?	条件設定画面
Are you on Chilled Ground?	冷却領域の上にいる?	条件設定画面
Are you on Shocked Ground?	感電領域の上にいる?	条件設定画面
Are you Blinded?	盲目状態?	条件設定画面
Are you Burning?	燃焼状態?	条件設定画面
Are you Ignited?	発火状態?	条件設定画面
Are you Scorched?	焦げ状態?	条件設定画面
Are you Chilled?	冷却状態?	条件設定画面
Effect of Chill:	冷却の効果:	条件設定画面
Are you Frozen?	凍結状態?	条件設定画面
Are you Brittle?	脆弱状態?	条件設定画面
Are you Shocked?	感電状態?	条件設定画面
Effect of Shock:	感電の効果:	条件設定画面
Are you Sapped?	消耗状態?	条件設定画面
Are you Bleeding?	出血状態?	条件設定画面
Are you Poisoned?	毒状態?	条件設定画面
Are you Immune to Curses?	呪いを完全無効化している?	条件設定画面
# of Poison on You:	自身に付いた毒の数:	条件設定画面
# of Withered Stacks on you:	自身の衰弱のスタック数:	条件設定画面
# of nearby Enemies:	近くの敵の数:	条件設定画面
# of nearby Rare or Unique Enemies:	近くのレア・ユニークの敵の数:	条件設定画面
Have you Hit Recently?	直近ヒットを与えた?	条件設定画面
Have you Hit with a Spell Recently?	直近スペルでヒットを与えた?	条件設定画面
Have you Crit Recently?	直近クリティカルを与えた?	条件設定画面
Have your Skills Crit Recently?	直近スキルがクリティカルを与えた?	条件設定画面
Have your Herald Skills Crit Recently?	直近ヘラルドスキルがクリティカル?	条件設定画面
# of times your Attacks have Crit Recently:	直近アタックがクリティカルした回数:	条件設定画面
Lost a Non-Vaal Guard Skill buff recently?	直近ヴァール以外のガードバフを失った?	条件設定画面
Have you dealt a Non-Crit Recently?	直近クリティカルでないヒットを与えた?	条件設定画面
Are you Channelling?	チャネリング中?	条件設定画面
Channeling for # seconds:	チャネリングしている秒数:	条件設定画面
Have you Hit Recently with Your Weapon?	直近武器でヒットを与えた?	条件設定画面
Have you Killed Recently?	直近敵を倒した?	条件設定画面
# of Enemies Killed Recently:	直近倒した敵の数:	条件設定画面
Have you Killed in the last 3 Seconds?	過去3秒間に敵を倒した?	条件設定画面
Killed a poisoned enemy in the last 2 Seconds?	過去2秒間に毒状態の敵を倒した?	条件設定画面
Killed a taunted enemy recently?	直近挑発状態の敵を倒した?	条件設定画面
No summoned Totems in the past 2 seconds?	過去2秒間にトーテムを召喚していない?	条件設定画面
Have your Totems Killed Recently?	直近トーテムが敵を倒した?	条件設定画面
Have your Totems Hit Recently?	直近トーテムがヒットを与えた?	条件設定画面
Have your Totems Hit with a Spell Recently?	直近トーテムがスペルでヒットした?	条件設定画面
Have you used a Brand Skill recently?	直近ブランドスキルを使った?	条件設定画面
# of Enemies Killed by Totems Recently:	直近トーテムが倒した敵の数:	条件設定画面
Have your Minions Killed Recently?	直近ミニオンが敵を倒した?	条件設定画面
Has a Minion Died Recently?	直近ミニオンが死んだ?	条件設定画面
# of Enemies Killed by Minions Recently:	直近ミニオンが倒した敵の数:	条件設定画面
Killed enemy affected by your DoT Recently?	直近継続ダメージを受けた敵を倒した?	条件設定画面
# of Shocked Enemies Killed Recently:	直近倒した感電状態の敵の数:	条件設定画面
# of Non-Shocked Enemies Shocked  Recently:	直近感電させた感電していない敵の数:	条件設定画面
Have you Frozen an enemy Recently?	直近敵を凍結させた?	条件設定画面
Have you Chilled an enemy Recently?	直近敵を冷却させた?	条件設定画面
Have you Shattered an enemy Recently?	直近敵を粉砕した?	条件設定画面
Have you Ignited an enemy Recently?	直近敵を発火させた?	条件設定画面
# of Ignites applied Recently:	直近付与した発火の数:	条件設定画面
Have you Shocked an enemy Recently?	直近敵を感電させた?	条件設定画面
Have you Stunned an enemy Recently?	直近敵をスタンさせた?	条件設定画面
Have you been Stunned Recently?	直近スタンを受けた?	条件設定画面
Have you Poisoned an enemy Recently?	直近敵に毒を付与した?	条件設定画面
# of Poisons applied Recently:	直近付与した毒の数:	条件設定画面
# of Life spent Recently:	直近消費したライフ:	条件設定画面
# of Mana spent Recently:	直近消費したマナ:	条件設定画面
Has your Ward broken in the past 2s?	過去2秒間にワードが壊れた?	条件設定画面
Have you been Hit Recently?	直近ヒットを受けた?	条件設定画面
# of times you have been Hit Recently:	直近ヒットを受けた回数:	条件設定画面
Have you been Hit by an Attack Recently?	直近アタックのヒットを受けた?	条件設定画面
Have you been Crit Recently?	直近クリティカルを受けた?	条件設定画面
Consumed 12 Steel Shards Recently?	直近スティールシャードを12個消費した?	条件設定画面
Consumed 8 Steel Shards Recently?	直近スティールシャードを8個消費した?	条件設定画面
Gained a Power Charge Recently?	直近パワーチャージを獲得した?	条件設定画面
Gained a Frenzy Charge Recently?	直近フレンジーチャージを獲得した?	条件設定画面
Have you taken a Savage Hit Recently?	直近サベージヒットを受けた?	条件設定画面
Have you been hit by Fire Recently?	直近火のヒットを受けた?	条件設定画面
Have you been hit by Cold Recently?	直近冷気のヒットを受けた?	条件設定画面
Have you been hit by Light. Recently?	直近雷のヒットを受けた?	条件設定画面
Have you taken Spell Damage Recently?	直近スペルダメージを受けた?	条件設定画面
Taken Fire Damage from enemy Hit Recently?	直近敵のヒットで火ダメージを受けた?	条件設定画面
Have you Blocked Recently?	直近ブロックした?	条件設定画面
Have you Blocked an Attack Recently?	直近アタックをブロックした?	条件設定画面
Have you Blocked a Spell Recently?	直近スペルをブロックした?	条件設定画面
Energy Shield Recharge started Recently?	直近 ES のリチャージが開始した?	条件設定画面
ES Recharge started past 2 seconds?	過去2秒間に ES のリチャージが開始した?	条件設定画面
Have you stopped taking DoT recently?	直近継続ダメージが止まった?	条件設定画面
Do you have Convergence?	コンバージェンスがある?	条件設定画面
Area of Effect	効果範囲	条件設定画面
Conflux Buff:	コンフラックスのバフ:	条件設定画面
Chilling	冷却コンフラックス	条件設定画面(▼の一覧)
Shocking	感電コンフラックス	条件設定画面(▼の一覧)
Igniting	発火コンフラックス	条件設定画面(▼の一覧)
Chill + Shock + Ignite	冷却 + 感電 + 発火	条件設定画面(▼の一覧)
Highest damage type Override:	一番高いダメージの種類(上書き):	条件設定画面
{} Mode:	{}の効果:	条件設定画面({} はユニークの名前)
Hit	ヒット	条件設定画面(▼の一覧)
Damage over Time	継続ダメージ	条件設定画面・計算画面
Are you in Her Embrace?	彼女の抱擁状態?	条件設定画面
Is Champion's Intimidate active?	チャンピオンの威嚇が有効?	条件設定画面
Have you used a Skill Recently?	直近スキルを使った?	条件設定画面
# of Skills Used Recently:	直近使ったスキルの数:	条件設定画面
Have you Attacked Recently?	直近アタックした?	条件設定画面
Have you Cast a Spell Recently?	直近スペルをキャストした?	条件設定画面
# of Non-Instant Spells Cast Recently:	直近キャストした即時でないスペル数:	条件設定画面
# of Recently Applied Ailments:	直近付与した状態異常の数:	条件設定画面
Have you Linked recently?	直近リンクした?	条件設定画面
Stunned while Casting Recently?	直近キャスト中にスタンを受けた?	条件設定画面
Have you Cast a Spell in the last second?	過去1秒間にスペルをキャストした?	条件設定画面
How many spells cast in the last 8 seconds?	過去8秒間にキャストしたスペルの数:	条件設定画面
Have you Suppressed Recently?	直近抑制した?	条件設定画面
# of Hits Suppressed Recently:	直近抑制したヒットの数:	条件設定画面
Have you used a Fire Skill Recently?	直近火スキルを使った?	条件設定画面
Have you used a Cold Skill Recently?	直近冷気スキルを使った?	条件設定画面
Have you used a Minion Skill Recently?	直近ミニオンスキルを使った?	条件設定画面
Have you used a Travel Skill Recently?	直近トラベルスキルを使った?	条件設定画面
Have you cast Dash Recently?	直近ダッシュをキャストした?	条件設定画面
Have you used a Movement Skill Recently?	直近移動スキルを使った?	条件設定画面
Have you used a Vaal Skill Recently?	直近ヴァールスキルを使った?	条件設定画面
# of Vaal Skills used in the past 8 Seconds:	過去8秒間に使ったヴァールスキル数:	条件設定画面
Do you have Soul Gain Prevention?	ソウル獲得阻害がある?	条件設定画面
Sacrifice Minion on Attack	アタック時にミニオンを捧げる	条件設定画面
Have you used a Warcry Recently?	直近ウォークライを使った?	条件設定画面
Used a Warcry in the past 8 seconds?	過去8秒間にウォークライを使った?	条件設定画面
# of seconds Affected by a Warcry Buff:	ウォークライのバフを受けている秒数:	条件設定画面
Have you Detonated a Mine Recently	直近マインを起爆した?	条件設定画面
# of Mines Detonated Recently:	直近起爆したマインの数:	条件設定画面
# of Mines per throw:	1回に投げるマインの数:	条件設定画面
Have you Triggered a Trap Recently?	直近トラップを起動した?	条件設定画面
# of Traps Triggered Recently:	直近起動したトラップの数:	条件設定画面
Have you thrown a Trap or Mine Recently?	直近トラップかマインを投げた?	条件設定画面
# of Traps per throw:	1回に投げるトラップの数:	条件設定画面
Have you Cursed an enemy Recently?	直近敵に呪いをかけた?	条件設定画面
Have you cast a Mark Spell Recently?	直近呪印スペルをキャストした?	条件設定画面
Spawned a corpse Recently?	直近死体を生成した?	条件設定画面
Consumed a corpse Recently?	直近死体を消費した?	条件設定画面
Consumed a corpse in the past 2s?	過去2秒間に死体を消費した?	条件設定画面
# of Corpses Consumed Recently:	直近消費した死体の数:	条件設定画面
Has {} consumed a corpse?	{}が死体を消費した?	条件設定画面({} はスキルの名前)
# of Warcries Used Recently:	直近使ったウォークライの数:	条件設定画面
Taunted an enemy Recently?	直近敵を挑発した?	条件設定画面
Lost an Endurance Charge in the past 8s?	過去8秒間にエンデュランスを失った?	条件設定画面
# of Endurance Charges lost Recently:	直近失ったエンデュランスチャージ数:	条件設定画面
Blocked a Hit from a Unique enemy in the past 10s?	過去10秒間にユニークの敵をブロック?	条件設定画面
Killed a Rare or Unique enemy Recently?	直近レア・ユニークの敵を倒した?	条件設定画面
Number of times you've Blocked in the past 10s	過去10秒間にブロックした回数	条件設定画面
Impaled an enemy recently?	直近敵を串刺しにした?	条件設定画面
# of Impales on enemy (if not maximum):	敵の串刺しの数(最大未満):	条件設定画面
Have you caused Bleeding Recently?	直近出血を付与した?	条件設定画面
# of Bleeds on enemy (if not maximum):	敵の出血の数(最大未満):	条件設定画面
# of Fragile Regrowth Stacks:	儚い再生のスタック数:	条件設定画面
Do you have {}?	{}を持っている?	条件設定画面({} はキーストーンなどの名前)
Avatar Of Fire	=Avatar of Fire	条件設定画面(公式データのキーストーンの名前)
{} rotating buff:	{}の交代するバフ:	条件設定画面({} はユニークの名前)
Do you have {}'s Buff?	{}のバフがある?	条件設定画面({} はユニークの名前)
{} Movement Speed	{}の移動スピード	条件設定画面({} はユニークの名前)
Do you have Fanaticism?	ファナティシズムがある?	条件設定画面
Do your hits always stun?	ヒットが常にスタンさせる?	条件設定画面
PvP Tvalue override (ms):	PvP の Tvalue(上書き、ms):	条件設定画面
Custom PvP Damage multiplier percent:	PvP のダメージ倍率(%):	条件設定画面
Have Acceleration Shrine?	加速のシュラインがある?	条件設定画面
Have Brutal Shrine?	ブルータルシュラインがある?	条件設定画面
Have Diamond Shrine?	ダイアモンドシュラインがある?	条件設定画面
Have Divine Shrine?	神のシュラインがある?	条件設定画面
Have Echoing Shrine?	反響のシュラインがある?	条件設定画面
Have Gloom Shrine?	暗闇のシュラインがある?	条件設定画面
Have Greater Freezing Shrine?	グレーター凍結のシュラインがある?	条件設定画面
Have Greater Shocking Shrine?	グレーター感電のシュラインがある?	条件設定画面
Have Greater Skeletal Shrine?	グレータースケルトンのシュラインがある?	条件設定画面
Have Impenetrable Shrine?	鉄壁のシュラインがある?	条件設定画面
Have Massive Shrine?	巨大化のシュラインがある?	条件設定画面
Have Replenishing Shrine?	補充のシュラインがある?	条件設定画面
Have Resistance Shrine?	耐性のシュラインがある?	条件設定画面
Have Resonating Shrine?	共鳴のシュラインがある?	条件設定画面
Have Lesser Acceleration Shrine?	Lesser Acceleration Shrine がある?	条件設定画面(公式の日本語が分からないので英語)
Have Lesser Brutal Shrine?	レッサーブルータルシュラインがある?	条件設定画面
Have Lesser Impenetrable Shrine?	Lesser Impenetrable Shrine がある?	条件設定画面(公式の日本語が分からないので英語)
Have Lesser Massive Shrine?	レッサーマッシブシュラインがある?	条件設定画面
Have Lesser Replenishing Shrine?	Lesser Replenishing Shrine がある?	条件設定画面(公式の日本語が分からないので英語)
Have Lesser Resistance Shrine?	Lesser Resistance Shrine がある?	条件設定画面(公式の日本語が分からないので英語)
Have Blood Shrine of Rats?	ブラッドシュライン(Rats)がある?	条件設定画面
Have Blood Shrine of Locusts?	ブラッドシュライン(Locusts)がある?	条件設定画面
Have Blood Shrine of Toads?	ブラッドシュライン(Toads)がある?	条件設定画面
Have Blood Shrine of Crows?	ブラッドシュライン(Crows)がある?	条件設定画面
Have Blood Shrine of Bats?	ブラッドシュライン(Bats)がある?	条件設定画面
# of times Skill has Forked:	スキルが分岐した回数:	条件設定画面
# of times Skill has Chained:	スキルが連鎖した回数:	条件設定画面
# of times Skill has Pierced:	スキルが貫通した回数:	条件設定画面
Melee distance to enemy:	敵との近接距離:	条件設定画面
Projectile travel distance:	投射物の飛距離:	条件設定画面
Is the enemy at Close Range?	敵が近距離にいる?	条件設定画面
Enemy in Your Presence Duration	敵がプレイヤーの存在下にいる時間	条件設定画面
Is the enemy Moving?	敵が移動中?	条件設定画面
Is the enemy on Full Life?	敵がフルライフ状態?	条件設定画面
Is the enemy on Low Life?	敵が低ライフ状態?	条件設定画面
Is the enemy Cursed?	敵に呪いがかかっている?	条件設定画面
Is the enemy Stunned?	敵がスタン状態?	条件設定画面
Is the enemy Bleeding?	敵が出血状態?	条件設定画面
Bleed Stack Potential override:	出血のスタック見込み(上書き):	条件設定画面
Cap to Single Bleed on enemy?	敵の出血を1つに制限?	条件設定画面
# of Rupture stacks?	Rupture のスタック数:	条件設定画面
Is the enemy Poisoned?	敵が毒状態?	条件設定画面
# of Poison on enemy:	敵の毒の数:	条件設定画面
Is the enemy non-Poisoned?	敵が毒状態でない?	条件設定画面
#% of Curse Expired on enemy:	敵の呪いの経過%:	条件設定画面
Curse Duration Expired on enemy:	敵の呪いの経過時間:	条件設定画面
# of Withered Stacks:	衰弱のスタック数:	条件設定画面
# of Corrosion Stacks:	腐食のスタック数:	条件設定画面
# of Ensnare Stacks:	スネアのスタック数:	条件設定画面
Is the enemy Maimed?	敵が重傷状態?	条件設定画面
Is the enemy Hindered?	敵が阻害状態?	条件設定画面
Is the enemy Excommunicated?	敵が破門状態?	条件設定画面
Is the enemy Blinded?	敵が盲目状態?	条件設定画面
Effect of Blind (if not maximum):	盲目の効果(最大未満):	条件設定画面
Is the enemy Taunted?	敵が挑発状態?	条件設定画面
Is the enemy Debilitated?	敵が弱体化状態?	条件設定画面
Is the enemy Pacified?	敵が鎮静状態?	条件設定画面
Is the enemy Burning?	敵が燃焼状態?	条件設定画面
Is the enemy Ignited?	敵が発火状態?	条件設定画面
Ignite Stack Potential override:	発火のスタック見込み(上書き):	条件設定画面
Is the enemy Scorched?	敵が焦げ状態?	条件設定画面
Effect of Scorched:	焦げの効果:	条件設定画面
Scorch Stacks	焦げのスタック数	条件設定画面
Is the enemy on Scorched Ground?	敵が焦げ領域の上にいる?	条件設定画面
Is the enemy Chilled?	敵が冷却状態?	条件設定画面
Seconds of chill on enemy?	敵の冷却の秒数:	条件設定画面
Is the enemy Chilled by your Hits?	敵がヒットで冷却状態?	条件設定画面
Hoarfrost Stacks	白霜のスタック数	条件設定画面
Barnacle Stacks	Barnacle のスタック数	条件設定画面
Is the enemy Frozen?	敵が凍結状態?	条件設定画面
Seconds of freeze on enemy?	敵の凍結の秒数:	条件設定画面
Is the enemy Brittle?	敵が脆弱状態?	条件設定画面
Effect of Brittle:	脆弱の効果:	条件設定画面
Is the enemy on Brittle Ground?	敵が脆弱領域の上にいる?	条件設定画面
Is the enemy Shocked?	敵が感電状態?	条件設定画面
Shock Stacks	感電のスタック数	条件設定画面
Is the enemy on Shocked Ground?	敵が感電領域の上にいる?	条件設定画面
Is the enemy Sapped?	敵が消耗状態?	条件設定画面
Effect of Sap:	消耗の効果:	条件設定画面
Is the enemy on Sapped Ground?	敵が消耗領域の上にいる?	条件設定画面
# of Freeze / Shock / Ignite on enemy:	敵の凍結・感電・発火の数:	条件設定画面
Is the enemy Exposed to Fire?	敵に火の曝露がある?	条件設定画面
Is the enemy Exposed to Cold?	敵に冷気の曝露がある?	条件設定画面
Is the enemy Exposed to Lightning?	敵に雷の曝露がある?	条件設定画面
Is the enemy Intimidated?	敵が威嚇状態?	条件設定画面
Is the enemy Crushed?	敵が破砕状態?	条件設定画面
Is enemy affected by Hallowing Flame?	敵が聖別の炎の影響を受けている?	条件設定画面
Hallowing Flame stacks	聖別の炎のスタック数	条件設定画面
Hallowing Flames removed by an ally recently	直近味方が取り除いた聖別の炎	条件設定画面
Inc. magnitude of Hallowing Flame stacks	聖別の炎の強度の増加	条件設定画面
Is the enemy near you Linked target?	近くの敵がリンクの対象?	条件設定画面
Is the enemy Unnerved?	敵が狼狽状態?	条件設定画面
Is the enemy covered in Ash?	敵が灰まみれ状態?	条件設定画面
Is the enemy covered in Frost?	敵が霜まみれ状態?	条件設定画面
Is the enemy on Consecrated Ground?	敵が神聖領域の上にいる?	条件設定画面
Does the enemy have Energy Shield?	敵にエナジーシールドがある?	条件設定画面
Is the enemy on Profane Ground?	敵が不浄領域の上にいる?	条件設定画面
# of Grasping Vines affecting enemy:	敵の束縛する蔦の数:	条件設定画面
Is the enemy on Fungal Ground?	敵が真菌領域の上にいる?	条件設定画面
Is the enemy on Brine Ground?	敵が海水領域の上にいる?	条件設定画面
Is the enemy in a Chilling area?	敵が冷却エリアの中にいる?	条件設定画面
Is the enemy in the {} area?	敵が{}の範囲内にいる?	条件設定画面({} はスキルの名前)
Is the enemy Life% higher than yours?	敵のライフ%がプレイヤーより高い?	条件設定画面
Enemy was Hit by Fire Damage?	敵が火ダメージのヒットを受けた?	条件設定画面
Enemy was Hit by Cold Damage?	敵が冷気ダメージのヒットを受けた?	条件設定画面
Enemy was Hit by Light. Damage?	敵が雷ダメージのヒットを受けた?	条件設定画面
Is the enemy in RF or Scorching Ray:	敵が RF・スコーチングレイの範囲内:	条件設定画面
Ignore Skill Hit Damage?	スキルのヒットダメージを無視?	条件設定画面
Is the enemy in your Link beams?	敵がリンクのビームの中にいる?	条件設定画面
Enemy hit you with Fire Damage?	敵から火ダメージのヒットを受けた?	条件設定画面
Enemy hit you with Cold Damage?	敵から冷気ダメージのヒットを受けた?	条件設定画面
Enemy hit you with Light. Damage?	敵から雷ダメージのヒットを受けた?	条件設定画面
# of Mania Stacks	躁病のスタック数	条件設定画面
Enemy Level:	敵のレベル:	条件設定画面
Is the enemy Rare or Unique?	敵がレアまたはユニーク?	条件設定画面
Is the enemy a Boss?	敵がボス?	条件設定画面
No	いいえ	条件設定画面(▼の一覧)
Standard Boss	通常のボス	条件設定画面(▼の一覧)
Guardian/Pinnacle Boss	ピナクルボス	条件設定画面(▼の一覧。欄の幅に入る言葉)
Uber Pinnacle Boss	Uber ピナクル	条件設定画面(▼の一覧。欄の幅に入る言葉)
Delirious Effect:	せん妄度:	条件設定画面
20% Delirious	せん妄度 20%	条件設定画面(▼の一覧)
40% Delirious	せん妄度 40%	条件設定画面(▼の一覧)
60% Delirious	せん妄度 60%	条件設定画面(▼の一覧)
80% Delirious	せん妄度 80%	条件設定画面(▼の一覧)
100% Delirious	せん妄度 100%	条件設定画面(▼の一覧)
Enemy Phys. Damage Reduction:	敵の物理ダメージ軽減率:	条件設定画面
Enemy Lightning Resistance:	敵の雷耐性:	条件設定画面
Enemy Cold Resistance:	敵の冷気耐性:	条件設定画面
Enemy Fire Resistance:	敵の火耐性:	条件設定画面
Enemy Chaos Resistance:	敵の混沌耐性:	条件設定画面
Enemy Max Resistance is always 75%	敵の最大耐性を常に75%にする	条件設定画面
Enemy Block Chance:	敵のブロック率:	条件設定画面
Enemy Base Evasion:	敵の基礎回避力:	条件設定画面
Enemy Base Armour:	敵の基礎アーマー:	条件設定画面
Boss Skill Preset	ボスのスキル	条件設定画面
Enemy Skill Roll Range %:	敵のスキルの振れ幅%:	条件設定画面
Enemy Damage Type:	敵のダメージの種類:	条件設定画面
Untyped	種類なし	条件設定画面(▼の一覧)
Damage Over Time	継続ダメージ	条件設定画面(▼の一覧)
Melee	近接	条件設定画面(▼の一覧)
Projectile	投射物	条件設定画面(▼の一覧)
Spell	スペル	条件設定画面(▼の一覧)
Projectile Spell	投射物スペル	条件設定画面(▼の一覧)
Enemy attack / cast time in ms:	敵のアタック・キャスト時間(ms):	条件設定画面
Enemy critical strike chance:	敵のクリティカル率:	条件設定画面
Enemy critical strike multiplier:	敵のクリティカルダメージ倍率:	条件設定画面
Enemy Skill Physical Damage:	敵のスキルの物理ダメージ:	条件設定画面
Enemy Skill Physical Overwhelm:	敵のスキルの物理圧倒:	条件設定画面
Enemy Skill Lightning Damage:	敵のスキルの雷ダメージ:	条件設定画面
Enemy Skill Lightning Pen:	敵のスキルの雷貫通:	条件設定画面
Enemy Skill Cold Damage:	敵のスキルの冷気ダメージ:	条件設定画面
Enemy Skill Cold Pen:	敵のスキルの冷気貫通:	条件設定画面
Enemy Skill Fire Damage:	敵のスキルの火ダメージ:	条件設定画面
Enemy Skill Fire Pen:	敵のスキルの火貫通:	条件設定画面
Enemy Skill Chaos Damage:	敵のスキルの混沌ダメージ:	条件設定画面
Sets the maximum life of the target corpse for {} and similar skills.	{}などのスキルで対象にする死体の最大ライフを設定します。	条件設定画面(説明。{} はスキルの名前)
For reference, a level 70 monster has {} base life, and a level 80 monster has {}.	参考: 基礎ライフは、レベル70のモンスターで {}、レベル80のモンスターで {} です。	条件設定画面(説明)
Applies mods that use \x60while stationary\x60 and \x60per / every second while stationary\x60	「静止中」と「静止中の毎秒」のモッドに使います	条件設定画面(説明)
For recovery scaling per missing unreserved Life.	減っている非リザーブライフに応じて回復が増える効果に使います。	条件設定画面(説明)
Blank assumes full unreserved Life, or {}'s non-flask recovery limit:	空欄の時は、非リザーブライフが満タン、または{}のフラスコ以外の回復の上限と見なします:	条件設定画面(説明。{} はスキルの名前)
50% maximum Life (55% with the Low Life mastery), accounting for reservation.	最大ライフの50%(低ライフのマスタリーがある時は55%)。リザーブも含めて計算します。	条件設定画面(説明)
An explicit value, including 0, overrides this assumption.	値を入力すると(0も含む)、この見なしを上書きします。	条件設定画面(説明)
Does not change other Full/Low Life settings.	ほかのフルライフ・低ライフの設定は変わりません。	条件設定画面(説明)
You will automatically be considered to be on Low Mana if you have at least 50% mana reserved,	マナを50%以上リザーブしている時は、自動で低マナ状態と見なします。	条件設定画面(説明)
but you can use this option to force it if necessary.	必要な時は、この設定で強制できます。	条件設定画面(説明)
You will automatically be considered to be on Low Energy Shield if you have at least 50% ES reserved,	ES を50%以上リザーブしている時は、自動で低エナジーシールド状態と見なします。	条件設定画面(説明)
You will automatically be considered to have unbroken Ward if you have {} active or	次の時は、自動でワードが壊れていないと見なします: {}が有効、または	条件設定画面(説明。{} はユニークの名前)
an {} with enough Flask Charges gained on Ward Break.	ワードが壊れた時に十分なチャージを得る{}がある。	条件設定画面(説明。{} はフラスコの名前)
Controls how the base damage for applying Ailments is calculated:	状態異常を付与する基礎ダメージの計算方法を決めます:	条件設定画面(説明)
Average: damage is based on the average application, including both crits and non-crits	平均: クリティカルとそれ以外の両方を含む、平均の付与に基づくダメージ	条件設定画面(説明)
Crits Only: damage is based solely on Ailments inflicted with crits	クリティカルのみ: クリティカルで付与した状態異常だけに基づくダメージ	条件設定画面(説明)
Controls how modifiers which choose a random element will function.	ランダムに元素を選ぶモッドの扱いを決めます。	条件設定画面(説明)
Average: Modifiers will grant one third of their value to Fire, Cold, and Lightning simultaneously	平均: モッドの値の3分の1ずつを、火・冷気・雷に同時に与えます	条件設定画面(説明)
Fire / Cold / Lightning: Modifiers will grant their full value as the specified element	火・冷気・雷: モッドの値の全てを、選択した元素に与えます	条件設定画面(説明)
If a modifier chooses between just two elements, the full value can only be given as those two elements.	2つの元素から選ぶモッドの時は、値の全てを、その2つの元素にだけ与えられます。	条件設定画面(説明)
Controls how life regeneration is calculated:	ライフ自動回復の計算方法を決めます:	条件設定画面(説明)
Minimum: does not include burst regen	最小: バーストの自動回復を含めない	条件設定画面(説明)
Average: includes burst regen, averaged based on uptime	平均: バーストの自動回復を、効果時間の割合で平均して含める	条件設定画面(説明)
Burst: includes full burst regen	バースト: バーストの自動回復を全て含める	条件設定画面(説明)
Controls how resource on hit/kill is calculated:	ヒット時・キル時のリソース獲得の計算方法を決めます:	条件設定画面(説明)
Minimum: does not include chances	最小: 確率で得る分を含めない	条件設定画面(説明)
Average: includes chance gains, averaged based on uptime	平均: 確率で得る分を、平均して含める	条件設定画面(説明)
Maximum: treats all chances as certain	最大: 全ての確率を、必ず起きるとして扱う	条件設定画面(説明)
Sets the EHP calc to pretend its unlucky and reduce the effects of random events such as	EHP の計算で不運と見なし、次のようなランダムな出来事の効果を下げます:	条件設定画面(説明)
Block/Spell Block Chance	ブロック率・スペルブロック率	条件設定画面(説明)
Dodge/Spell Dodge Chance	ドッジ率・スペルドッジ率	条件設定画面(説明)
Avoidance Chance	無効化の確率	条件設定画面(説明)
Sets the EHP calc to not apply gain on block, suppress or {} effects	EHP の計算で、ブロック時・抑制時の獲得と、{}の効果を使わないようにします	条件設定画面(説明。{} はユニークの名前)
Controls how Defending with Double Armour is calculated:	2倍のアーマーで防御する効果の計算方法を決めます:	条件設定画面(説明)
Minimum: never Defend with Double Armour	最小: 2倍のアーマーで防御しない	条件設定画面(説明)
Average: Damage Reduction from Defending with Double Armour is proportional to chance	平均: 2倍のアーマーで防御する時のダメージ軽減を、確率に比例させる	条件設定画面(説明)
Maximum: always Defend with Double Armour	最大: 常に2倍のアーマーで防御する	条件設定画面(説明)
This setting has no effect if you have 100% chance to Defend with Double Armour.	2倍のアーマーで防御する確率が100%の時は、この設定は効きません。	条件設定画面(説明)
Controls how exerted attacks from Warcries are calculated:	ウォークライで奮起したアタックの計算方法を決めます:	条件設定画面(説明)
Average: Averages out Warcry usage with cast time, attack speed and warcry cooldown.	平均: キャスト時間・アタックスピード・ウォークライのクールダウンから、ウォークライの使用を平均します。	条件設定画面(説明)
Max Hit: Shows maximum hit for lining up all warcries.	最大ヒット: 全てのウォークライを重ねた時の最大のヒットを表示します。	条件設定画面(説明)
Controls how Empowered spells from Pacts are calculated:	契約で強化したスペルの計算方法を決めます:	条件設定画面(説明)
Average: Averages the effect based on Pact uptime.	平均: 契約の効果時間の割合で、効果を平均します。	条件設定画面(説明)
Max Hit: Applies the full effect to one Empowered spell.	最大ヒット: 強化したスペル1回に、効果を全て使います。	条件設定画面(説明)
Ignore the effects of things which disable items, like {}	{}など、装備を無効にする物の効果を無視します	条件設定画面(説明。{} はユニークの名前)
Ignore the limits on jewels	ジュエルの制限を無視します	条件設定画面(説明)
This option allows you to override the default calculation for the number of Empty Red Sockets.	空いている赤ソケットの数の標準の計算を上書きします。	条件設定画面(説明)
The default calculation assumes enabled gems in skill socket groups fill the item in socket order disregarding gem colour.	標準の計算では、スキルのソケットグループの有効なジェムが、色に関係なくソケットの順に装備を埋めると見なします。	条件設定画面(説明)
Leave blank for default calculation.	標準の計算を使う時は空欄にします。	条件設定画面(説明)
This option allows you to override the default calculation for the number of Empty Green Sockets.	空いている緑ソケットの数の標準の計算を上書きします。	条件設定画面(説明)
This option allows you to override the default calculation for the number of Empty Blue Sockets.	空いている青ソケットの数の標準の計算を上書きします。	条件設定画面(説明)
This option allows you to override the default calculation for the number of Empty White Sockets.	空いている白ソケットの数の標準の計算を上書きします。	条件設定画面(説明)
When enabled, the mana spent by {} used at full mana	チェックマークを入れると、マナが満タンの時に使った{}の消費マナを、	条件設定画面(説明。{} はスキルの名前。次の行に続く)
will be added to the value provided in # of Mana spent Recently.	「直近消費したマナ」の値に足します。	条件設定画面(説明)
Gained when you take Physical Damage, up to 8 stacks.	物理ダメージを受けた時に獲得します(最大8スタック)。	条件設定画面(説明)
Gained when you take Elemental Damage, up to 8 stacks.	元素ダメージを受けた時に獲得します(最大8スタック)。	条件設定画面(説明)
Each Sunscald increases the effect of Fire Exposure on affected enemies by 15%, up to 5 stacks.	サンスカルド1スタックごとに、影響を受けている敵への火の曝露の効果が15%増えます(最大5スタック)。	条件設定画面(説明)
The amount of valour consumed for the placed banner	設置したバナーに消費した勇猛の量	条件設定画面(説明)
Use this option to disable the skill reservation factoring into eHP calculations	EHP の計算にスキルのリザーブを含めない時に使います	条件設定画面(説明)
Combat Rush grants 20% more Attack Speed to Travel Skills not Supported by {}.	Combat Rush は、{}でサポートされていないトラベルスキルのアタックスピードを20%上昇させます。	条件設定画面(説明。{} はサポートジェムの名前)
Cruelty is a buff provided by Cruelty Support which grants	クルエルティは、サポートしたスキルに付くバフで、	条件設定画面(説明。次の行に続く)
up to 40% more damage over time to the skills it supports.	そのスキルの継続ダメージを最大40%上昇させます。	条件設定画面(説明)
Sets the maximum Life of the Skeleton that is being targeted.	対象にするスケルトンの最大ライフを設定します。	条件設定画面(説明)
Grants your Sentinel Minion as Aura that grants	センチネルのミニオンに、次の効果のオーラを与えます:	条件設定画面(説明)
Glorious Madness Stacks grants:	栄光の狂気のスタックの効果:	条件設定画面(説明)
Eroding Touch: 6% inc Damage Taken per stack	Eroding Touch: スタックごとに受けるダメージが6%増加	条件設定画面(説明)
Paralysing Touch: 6% reduced Action Speed per stack	Paralysing Touch: スタックごとにアクションスピードが6%減少	条件設定画面(説明)
Diluting Touch: 9% reduced Flask charges gained and 9% reduced Flask Effect per stack	Diluting Touch: スタックごとに、獲得するフラスコのチャージが9%減少し、フラスコの効果が9%減少	条件設定画面(説明)
Wasting Touch: 9% reduced Life and Energy Shield recovery rate per stack	Wasting Touch: スタックごとにライフとエナジーシールドの回復速度が9%減少	条件設定画面(説明)
{} grants:	{}の効果:	条件設定画面(説明。{} はスキルの名前)
10% more Minion Damage	ミニオンのダメージが10%上昇	条件設定画面(説明)
10% increased Minion Movement Speed	ミニオンの移動スピードが10%増加	条件設定画面(説明)
10% increased Minion Attack and Cast Speed	ミニオンのアタックスピードとキャストスピードが10%増加	条件設定画面(説明)
{} Slipstream buff grants:	{}の Slipstream のバフの効果:	条件設定画面(説明。{} はスキルの名前)
Buff affects the player and allies	バフはプレイヤーと味方に効きます	条件設定画面(説明)
Buff has a base duration of 8s with a 10s Cooldown	バフの基礎持続時間は8秒、クールダウンは10秒です	条件設定画面(説明)
Buff affects the player, allies and enemies in a small radius	バフは狭い範囲のプレイヤー・味方・敵に効きます	条件設定画面(説明)
Buff has a base duration of 8s with a 20s Cooldown	バフの基礎持続時間は8秒、クールダウンは20秒です	条件設定画面(説明)
{}'s base Burning damage is equal to 25% of Overkill damage.	{}の基礎燃焼ダメージは、オーバーキルダメージの25%です。	条件設定画面(説明。{} はスキルの名前)
Ignores values outside the 0-100 range, defaults to 100% if not specified.	0〜100 の外の値は無視します。入力しない時は100%です。	条件設定画面(説明)
A more realistic value would be to match your {} spend %.	{}の消費%に合わせると、より実際に近い値になります。	条件設定画面(説明。{} はスキルの名前)
Sets the maximum life of the target minion for {}.	{}で対象にするミニオンの最大ライフを設定します。	条件設定画面(説明。{} はスキルの名前)
A debuff that applies:	次の効果を与えるデバフ:	条件設定画面(説明)
Misty Reflection debuff lasts 4 seconds and makes enemies have:	Misty Reflection のデバフは4秒間続き、敵に次の効果を与えます:	条件設定画面(説明)
30% increased Damage Taken	受けるダメージが30%増加	条件設定画面(説明)
Affects the DPS of {} in Blood Stance.	ブラッドスタンスの{}の DPS に影響します。	条件設定画面(説明。{} はスキルの名前)
Maximum is limited by the number of Spikes of {}.	最大は、{}のスパイクの数までです。	条件設定画面(説明。{} はスキルの名前)
Enable any buff skills that your spectres have.	スペクターが持つバフスキルを有効にします。	条件設定画面(説明)
Enable any curse skills that your spectres have.	スペクターが持つ呪いのスキルを有効にします。	条件設定画面(説明)
Sets the blade count for {} skills used by spectres.	スペクターが使う{}の刃の数を設定します。	条件設定画面(説明。{} はスキルの名前)
Default is 1; maximum is 5.	初期値は1、最大は5です。	条件設定画面(説明)
Sets the number of active Spiders.	有効なスパイダーの数を設定します。	条件設定画面(説明)
The base maximum number of Spiders is 20.	スパイダーの基礎の最大数は20です。	条件設定画面(説明)
Enables additional damage given to Lingering Blades	残存する刃に与える追加のダメージを有効にします	条件設定画面(説明)
The exact weapon is unknown but should be similar to {}	正確な武器は不明ですが、{}に近いはずです	条件設定画面(説明。{} はベースアイテムの名前)
Maximum is limited by the number of Projectiles., default of 1, if Arrow nova then default of maximum projectiles	最大は投射物の数まで。初期値は1、アローノヴァの時は投射物の最大数です	条件設定画面(説明)
Sets the number of enemies affected by {}.	{}の影響を受ける敵の数を設定します。	条件設定画面(説明。{} はスキルの名前)
Sets the number of stages reached before releasing {}.	{}を放つ前に達した段階の数を設定します。	条件設定画面(説明。{} はスキルの名前)
Sets the number of active Spectral Tigers.	有効な Spectral Tiger の数を設定します。	条件設定画面(説明)
The base maximum number of Spectral Tigers is 5.	Spectral Tiger の基礎の最大数は5です。	条件設定画面(説明)
Sets the number of active Spectral Wolves.	有効なスペクトラルウルフの数を設定します。	条件設定画面(説明)
The base maximum number of Spectral Wolves is 10.	スペクトラルウルフの基礎の最大数は10です。	条件設定画面(説明)
Steel Wards are gained from using {} with at least 2 Steel Shards.	スティールワードは、スティールシャードが2個以上ある時に{}を使うと獲得します。	条件設定画面(説明。{} はスキルの名前)
You can have up to 6 Steel Wards, and each grants +8% chance to Block Projectile Attack Damage.	スティールワードは最大6個まで持てて、1個ごとに投射物のアタックダメージのブロック率が+8%されます。	条件設定画面(説明)
Override to the percent chance for the secondary projectiles to hit, default of 60% or 80% with helm enchant. (20% per secondary projectile)	2つ目以降の投射物が当たる確率%を上書きします。初期値は60%、兜のエンチャントがある時は80%です(2つ目以降の投射物1つごとに20%)。	条件設定画面(説明)
Maximum is limited by the number of Projectiles.	最大は投射物の数までです。	条件設定画面(説明)
Sets the amount of resonance on the lowest element.	一番少ない元素の共鳴の量を設定します。	条件設定画面(説明)
Sets the amount of unholy resonance on the lowest element.	一番少ない元素の不浄な共鳴の量を設定します。	条件設定画面(説明)
Power determines how strong your Warcry buffs will be, and is based on the total strength of nearby enemies.	パワーはウォークライのバフの強さを決め、近くの敵の強さの合計で決まります。	条件設定画面(説明)
Power is assumed to be 20 if your target is a Boss, but you can override it here if necessary.	対象がボスの時はパワーを20と見なしますが、必要な時はここで上書きできます。	条件設定画面(説明)
Each Normal enemy grants 1 Power	ノーマルの敵1体ごとにパワー1	条件設定画面(説明)
Each Magic enemy grants 2 Power	マジックの敵1体ごとにパワー2	条件設定画面(説明)
Each Rare enemy grants 10 Power	レアの敵1体ごとにパワー10	条件設定画面(説明)
Each Unique enemy grants 20 Power	ユニークの敵1体ごとにパワー20	条件設定画面(説明)
Bonfires fire an additional projectile at a target for each burning debuff on it after the first.	Bonfire は、対象の燃焼デバフが2つ目以降1つ増えるごとに、その対象へ投射物を1つ追加で放ちます。	条件設定画面(説明)
Your {} Skill Damage will not be scaled with Count setting.	{}のスキルのダメージを、数の設定で倍にしません。	条件設定画面(説明。{} はスキルの名前)
By default it multiplies both minion count and skill hit count which leads to incorrect	標準では、ミニオンの数とスキルのヒット数の両方を掛けるため、	条件設定画面(説明。次の行に続く)
Total DPS calculation since {} cannot inherently shotgun.	{}は本来同時に複数回当たらないので、合計 DPS が正しくなくなります。	条件設定画面(説明。{} はスキルの名前)
Do not enable if you use Spell Totem support, Spell Cascade support or similar supports	スペルトーテム・スペルカスケードなどのサポートを使う時は、有効にしないでください	条件設定画面(説明)
{} reflects damage to the enemy,	{}は、敵にダメージを反射します。	条件設定画面(説明。{} はスキルの名前。次の行に続く)
based on the amount of damage it has mitigated.	(軽減したダメージの量に応じます)	条件設定画面(説明)
based on the amount of damage it has mitigated in the last second.	(過去1秒間に軽減したダメージの量に応じます)	条件設定画面(説明)
Configure the radius of an enemy hitbox which is used in calculating some area multi-hitting (shotgunning) effects.	一部の範囲の多段ヒット(ショットガン)の計算に使う、敵の当たり判定の半径を設定します。	条件設定画面(説明)
Small sets the radius to 2.	小: 半径を2にします。	条件設定画面(説明)
Most monsters and the players' character are this size.	ほとんどのモンスターとプレイヤーのキャラクターは、この大きさです。	条件設定画面(説明)
Medium sets the radius to 3.	中: 半径を3にします。	条件設定画面(説明)
This is the size of most humanoid bosses (i.e. The Maven; The Shaper; Izaro)	ほとんどの人型のボスの大きさです(例: The Maven、The Shaper、Izaro)	条件設定画面(説明)
Large sets the radius to 5.	大: 半径を5にします。	条件設定画面(説明)
This is the size of some larger bosses (i.e. King Kaom; Vaal Oversoul)	一部の大きなボスの大きさです(例: King Kaom、Vaal Oversoul)	条件設定画面(説明)
Huge sets the radius to 11.	特大: 半径を11にします。	条件設定画面(説明)
This is the size of some of the largest bosses (i.e. Nucleus of the Maven; Tsoagoth, The Brine King)	最も大きなボスの一部の大きさです(例: Nucleus of the Maven、Tsoagoth, The Brine King)	条件設定画面(説明)
Configure the radius of an enemy hitbox to calculate some area overlapping (shotgunning) effects.	一部の範囲の重なり(ショットガン)の計算に使う、敵の当たり判定の半径を設定します。	条件設定画面(説明)
Companionship	=Companionship Support	条件設定画面(公式データのサポートジェムの名前)
Overrides the automatically calculated Life of the minion supported by {}.	{}でサポートしたミニオンの、自動で計算したライフを上書きします。	条件設定画面(説明。{} はサポートジェムの名前)
Overrides the automatically calculated total Life of your Spectres that can be taken before yours (used by {}).	プレイヤーより先にダメージを受けるスペクターの、自動で計算したライフの合計を上書きします({}で使用)。	条件設定画面(説明。{} はユニークの名前)
Overrides the automatically calculated Life of your nearest Totem (excluding {}) that can be taken before yours (used by Totem Mastery).	プレイヤーより先にダメージを受ける一番近いトーテム({}を除く)の、自動で計算したライフを上書きします(トーテムのマスタリーで使用)。	条件設定画面(説明。{} はスキルの名前)
Overrides the automatically calculated Life of your {*} that can be taken before yours.	プレイヤーより先にダメージを受ける{}の、自動で計算したライフを上書きします。	条件設定画面(説明。名前の日本語が無い時は英語のまま)
Overrides the automatically calculated total Life of your Void Spawns that can be taken before yours.	プレイヤーより先にダメージを受けるヴォイドスポーンの、自動で計算したライフの合計を上書きします。	条件設定画面(説明)
Counts {} as self-cast for {} without applying it to enemies.	{}を敵に付与せずに、{}の自己キャストとして数えます。	条件設定画面(説明。{} は呪いとユニークの名前)
Sets the level of {} to apply to the player.	プレイヤーにかかる{}のレベルを設定します。	条件設定画面(説明。{} は呪いの名前)
Sets the level of {*} to apply to the player.	プレイヤーにかかる{}のレベルを設定します。	条件設定画面(説明。名前の日本語が無い時は英語のまま)
In mid tier maps, '{*}' applies level 10.	中位ティアのマップでは、'{}' はレベル10です。	条件設定画面(説明)
In high tier maps, '{*}' applies level 15.	上位ティアのマップでは、'{}' はレベル15です。	条件設定画面(説明)
Base maximum Gale Force is 10.	強風の基礎の最大数は10です。	条件設定画面(説明)
Controls how the hit/ailment effect of {} is calculated:	{}のヒット・状態異常の効果の計算方法を決めます:	条件設定画面(説明。{} はサポートジェムの名前)
Average: damage is based on the average application	平均: 平均の付与に基づくダメージ	条件設定画面(説明)
Max Effect: damage is based on maximum effect	最大の効果: 最大の効果に基づくダメージ	条件設定画面(説明)
Controls how the chance on hit to ignore enemy physical damage reduction is calculated:	ヒット時に敵の物理ダメージ軽減率を無視する確率の計算方法を決めます:	条件設定画面(説明)
Minimum: never ignores unless chance is at least 100%	最小: 確率が100%以上でない時は無視しない	条件設定画面(説明)
Max Effect: always ignores if you have any chance	最大の効果: 少しでも確率があれば常に無視する	条件設定画面(説明)
Each stack of Spirit Infusion grants:	スプリットインフュージョン1スタックごとの効果:	条件設定画面(説明)
15% faster start of Energy Shield Recharge,	エナジーシールドのリチャージの開始が15%早くなり、	条件設定画面(説明)
Channelling Spells deal 5% more Damage and	チャネリングスペルのダメージが5%上昇し、	条件設定画面(説明)
Channelling Spells have 10% more Cost	チャネリングスペルのコストが10%上昇	条件設定画面(説明)
Maximum 10 stacks	最大10スタック	条件設定画面(説明)
Rampage grants the following, up to 1000 stacks:	ランページの効果(最大1000スタック):	条件設定画面(説明)
1% increased Movement Speed per 20 Rampage	ランページ20ごとに移動スピードが1%増加	条件設定画面(説明)
2% increased Damage per 20 Rampage	ランページ20ごとにダメージが2%増加	条件設定画面(説明)
You lose Rampage if you do not get a Kill within 5 seconds.	5秒以内に敵を倒さないと、ランページを失います。	条件設定画面(説明)
Soul Eater grants the following, up to a base of 45 stacks:	ソウルイーターの効果(基礎の最大45スタック):	条件設定画面(説明)
1% increased character size per stack.	スタックごとにキャラクターの大きさが1%増加。	条件設定画面(説明)
In addition to allowing any 'while you have Onslaught' modifiers to apply,	「猛攻がある時」のモッドを効かせるのに加えて、	条件設定画面(説明。次の行に続く)
this will enable the Onslaught buff itself. (Grants 20% increased Attack, Cast, and Movement Speed)	猛攻のバフ自体も有効にします(アタックスピード・キャストスピード・移動スピードが20%増加)。	条件設定画面(説明)
In addition to allowing any 'while you have Arcane Surge' modifiers to apply,	「アーケインサージがある時」のモッドを効かせるのに加えて、	条件設定画面(説明。次の行に続く)
this will enable the Arcane Surge buff itself. (Grants 20% increased cast speed and 30% increased Mana Regeneration rate)	アーケインサージのバフ自体も有効にします(キャストスピードが20%増加、マナ自動回復率が30%増加)。	条件設定画面(説明)
In addition to allowing any 'while your minions have Onslaught' modifiers to apply,	「ミニオンに猛攻がある時」のモッドを効かせるのに加えて、	条件設定画面(説明。次の行に続く)
This will enable the Unholy Might buff.	アンホーリーマイトのバフを有効にします。	条件設定画面(説明)
(Grants 100% of Physical Damage converted to Chaos Damage)	(物理ダメージの100%を混沌ダメージに変換)	条件設定画面(説明)
(25% chance to apply Wither on Hit)	(ヒット時に25%の確率で衰弱を付与)	条件設定画面(説明)
This will enable the Unholy Might buff on your minions.	ミニオンのアンホーリーマイトのバフを有効にします。	条件設定画面(説明)
This will enable the Chaotic Might buff.	カオティックマイトのバフを有効にします。	条件設定画面(説明)
(Grants 30% of Physical Damage as Extra Chaos Damage)	(物理ダメージの30%を追加の混沌ダメージとして獲得)	条件設定画面(説明)
This will enable the Sacrificial Zeal buff.	犠牲的熱意のバフを有効にします。	条件設定画面(説明)
(Grants 25% of the skill's mana cost as Physical Damage and causes you to take physical damage over time equal to a percentage of the skill's mana cost.)	(スキルのマナコストの25%を物理ダメージとして獲得し、スキルのマナコストの一定割合の物理継続ダメージを受けます。)	条件設定画面(説明)
This will enable the Chaotic Might buff on your minions.	ミニオンのカオティックマイトのバフを有効にします。	条件設定画面(説明)
You have 1% less damage taken from hits per stack of fortification:	堅牢化1スタックごとに、ヒットから受けるダメージが1%低下します:	条件設定画面(説明)
Has a default cap of 20 stacks.	標準の上限は20スタックです。	条件設定画面(説明)
In addition to allowing any 'while you have Tailwind' modifiers to apply,	「追い風がある時」のモッドを効かせるのに加えて、	条件設定画面(説明。次の行に続く)
this will enable the Tailwind buff itself. (Grants 8% increased Action Speed)	追い風のバフ自体も有効にします(アクションスピードが8%増加)。	条件設定画面(説明)
This will enable the Adrenaline buff, which grants:	アドレナリンのバフを有効にします。効果:	条件設定画面(説明)
25% increased Attack, Cast and Movement Speed	アタックスピード・キャストスピード・移動スピードが25%増加	条件設定画面(説明)
'Changing Stance' occurs by activating a Stance skill while it's toggled on	「スタンスの変更」は、有効にしているスタンススキルを、もう一度使うと起きます	条件設定画面(説明)
This will enable the Alchemist's Genius buff:	錬金術師の天才のバフを有効にします:	条件設定画面(説明)
10% increased effect of Flasks	フラスコの効果が10%増加	条件設定画面(説明)
Causes Damage with {} Hits to be rolled twice, and the maximum roll used.	{}のヒットダメージを2回振り、大きい方を使います。	条件設定画面(説明。{} はスキルの名前)
In addition to allowing any 'while Elusive' modifiers to apply,	「身躱しがある時」のモッドを効かせるのに加えて、	条件設定画面(説明。次の行に続く)
this will enable the Elusive buff itself:	身躱しのバフ自体も有効にします:	条件設定画面(説明)
15% Chance to Avoid all Damage from Hits	15%の確率でヒットからの全てのダメージを無効化	条件設定画面(説明)
The effect of Elusive decays over time.	身躱しの効果は、時間とともに弱まります。	条件設定画面(説明)
If you have a guaranteed source of Elusive, the strongest one will apply.	必ず身躱しを得る効果がある時は、一番強い物が効きます。	条件設定画面(説明)
You can change this to see various buff values	この値を変えると、いろいろなバフの値を確かめられます	条件設定画面(説明)
This will enable the Divinity buff, which grants:	神性のバフを有効にします。効果:	条件設定画面(説明)
25% less Elemental Damage taken	受ける元素ダメージが25%低下	条件設定画面(説明)
Base Maximum Rage is 30, and inherently grants 1% More Attack Damage per 1 Rage	憤怒の基礎の最大値は30で、憤怒1ごとにアタックダメージが1%上昇します	条件設定画面(説明)
You lose 10 Rage every second if you have not been Hit or gained Rage in the last 2 seconds.	過去2秒間にヒットを受けず、憤怒も獲得していない時は、毎秒憤怒を10失います。	条件設定画面(説明)
From {*}, grants:	{}の効果:	条件設定画面(説明)
You will automatically be considered to be Leeching if you have 'Life Leech effects are not removed at Full Life',	「フルライフでもライフリーチの効果が消えない」効果がある時は、自動でリーチ中と見なします。	条件設定画面(説明)
This is automatically enabled if you have a flask active,	フラスコが有効な時は、自動で有効になります。	条件設定画面(説明)
This is automatically enabled if you have a tincture active,	チンキが有効な時は、自動で有効になります。	条件設定画面(説明)
Mana Burn Applies a 1% of mana degen per stack	マナ燃焼は、スタックごとにマナを毎秒1%失わせます	条件設定画面(説明)
This also applies {} if the Keystone is Allocated	キーストーンを割り当てている時は、{}にも使います	条件設定画面(説明。{} はキーストーンの名前)
You will automatically be considered to have a Totem if your main skill is a Totem,	メインスキルがトーテムの時は、自動でトーテムがあると見なします。	条件設定画面(説明)
You will automatically be considered to have Summoned a Totem Recently if your main skill is a Totem,	メインスキルがトーテムの時は、自動で直近トーテムを召喚したと見なします。	条件設定画面(説明)
This also implies that you have a Totem summoned.	トーテムを召喚していることにもなります。	条件設定画面(説明)
This will affect all 'per Summoned Totem' modifiers, even for non-Totem skills.	トーテム以外のスキルでも、「召喚したトーテムごと」のモッド全てに影響します。	条件設定画面(説明)
Use this to override the count if you do not have all your minions summoned	ミニオンを全て召喚していない時に、数を上書きします	条件設定画面(説明)
Use this to override the count if you do not have all your permanent minions summoned	永続ミニオンを全て召喚していない時に、数を上書きします	条件設定画面(説明)
In addition to allowing any 'while on Consecrated Ground' modifiers to apply,	「神聖領域の上にいる時」のモッドを効かせるのに加えて、	条件設定画面(説明。次の行に続く)
Consecrated Ground grants 5% Life Regeneration to players and allies.	神聖領域は、プレイヤーと味方にライフ自動回復5%を与えます。	条件設定画面(説明)
Allies on your Brine Ground gain 10% of Physical Damage as extra Cold Damage and as extra Lightning Damage	海水領域の上の味方は、物理ダメージの10%を追加の冷気ダメージと追加の雷ダメージとして獲得します	条件設定画面(説明)
Allies on your Fungal Ground gain +25% Chaos Resistance.	真菌領域の上の味方は、混沌耐性が +25% されます。	条件設定画面(説明)
This also implies that you are Burning.	燃焼状態であることにもなります。	条件設定画面(説明)
This also implies that you are Chilled.	冷却状態であることにもなります。	条件設定画面(説明)
This also implies that you are Shocked.	感電状態であることにもなります。	条件設定画面(説明)
This also implies that you are Poisoned.	毒状態であることにもなります。	条件設定画面(説明)
Withered applies 6% increased Chaos Damage Taken to the self, up to 15 stacks.	衰弱は、自身が受ける混沌ダメージを6%増加させます(最大15スタック)。	条件設定画面(説明)
You will automatically be considered to have Hit Recently if your main skill Hits and is self-cast,	メインスキルが、自分で使うヒットのスキルの時は、自動で直近ヒットを与えたと見なします。	条件設定画面(説明)
This also implies that you have Hit Recently.	直近ヒットを与えたことにもなります。	条件設定画面(説明)
This also implies that your Skills have Crit Recently.	直近スキルがクリティカルを与えたことにもなります。	条件設定画面(説明)
You will automatically be considered to be Channeling if your main skill is a channelled skill,	メインスキルがチャネリングスキルの時は、自動でチャネリング中と見なします。	条件設定画面(説明)
This also implies that you are channelling	チャネリング中であることにもなります	条件設定画面(説明)
This also implies that you have Killed Recently.	直近敵を倒したことにもなります。	条件設定画面(説明)
This also implies that you have killed and taunted recently.	直近敵を倒し、挑発したことにもなります。	条件設定画面(説明)
This also implies that you Totems have Hit Recently.	直近トーテムがヒットを与えたことにもなります。	条件設定画面(説明)
This also implies that your Totems have Killed Recently.	直近トーテムが敵を倒したことにもなります。	条件設定画面(説明)
This also implies that your Minions have Killed Recently.	直近ミニオンが敵を倒したことにもなります。	条件設定画面(説明)
This also implies that you have been Hit Recently.	直近ヒットを受けたことにもなります。	条件設定画面(説明)
This also implies that you have Blocked Recently.	直近ブロックしたことにもなります。	条件設定画面(説明)
Determines whether modifiers that depend on the highest damage type apply.	一番高いダメージの種類で決まるモッドを効かせるかを決めます。	条件設定画面(説明)
This option is specific to {}.	この設定は{}専用です。	条件設定画面(説明。{} はユニークなどの名前)
This option is specific to {*}.	この設定は {} 専用です。	条件設定画面(説明。名前の日本語が無い時は英語のまま)
This option is specific to '{}'.	この設定は「{}」専用です。	条件設定画面(説明。{} はノードの名前)
This option is specific to '{*}'.	この設定は「{}」専用です。	条件設定画面(説明。名前の日本語が無い時は英語のまま)
This also implies that you have used a Skill Recently.	直近スキルを使ったことにもなります。	条件設定画面(説明)
You will automatically be considered to have Attacked Recently if your main skill is an attack,	メインスキルがアタックの時は、自動で直近アタックしたと見なします。	条件設定画面(説明)
You will automatically be considered to have Cast a Spell Recently if your main skill is a spell,	メインスキルがスペルの時は、自動で直近スペルをキャストしたと見なします。	条件設定画面(説明)
Only the number of different spells you cast count	キャストしたスペルの種類の数だけを数えます	条件設定画面(説明)
Number of recently applied ailments	直近付与した状態異常の数	条件設定画面(説明)
Only non-instant spells you cast count	キャストした即時でないスペルだけを数えます	条件設定画面(説明)
This also implies that you have Suppressed Recently.	直近抑制したことにもなります。	条件設定画面(説明)
You will automatically be considered to have used a Minion skill Recently if your main skill is a Minion skill,	メインスキルがミニオンスキルの時は、自動で直近ミニオンスキルを使ったと見なします。	条件設定画面(説明)
This also implies that you have used a Skill Recently..	直近スキルを使ったことにもなります。	条件設定画面(説明)
You will automatically be considered to have used a Movement skill Recently if your main skill is a movement skill,	メインスキルが移動スキルの時は、自動で直近移動スキルを使ったと見なします。	条件設定画面(説明)
You will automatically be considered to have used a Vaal skill Recently if your main skill is a Vaal skill,	メインスキルがヴァールスキルの時は、自動で直近ヴァールスキルを使ったと見なします。	条件設定画面(説明)
Each Attack is sacrificing a damage minion to grant you extra projectiles.	アタックのたびに、ダメージを与えるミニオンを捧げて、投射物を追加します。	条件設定画面(説明)
This will override the number of Mines per throw	1回に投げるマインの数を上書きします	条件設定画面(説明)
This will override the number of Traps per throw	1回に投げるトラップの数を上書きします	条件設定画面(説明)
This also implies you have 'Consumed a corpse Recently'	「直近死体を消費した」ことにもなります	条件設定画面(説明)
Corpse must be the same type as the monster you're fighting.	死体は、戦っているモンスターと同じ種類である必要があります。	条件設定画面(説明)
This also implies you have 'Used a Warcry Recently', 'Used a Warcry in the past 8 seconds', and 'Used a Skill Recently'	「直近ウォークライを使った」「過去8秒間にウォークライを使った」「直近スキルを使った」ことにもなります	条件設定画面(説明)
Sets current number of Bleeds on the enemy if using the {} keystone.	{}のキーストーンを使う時の、敵の出血の数を設定します。	条件設定画面(説明。{} はキーストーンの名前)
This also implies that the enemy is Bleeding.	敵が出血状態であることにもなります。	条件設定画面(説明)
This option enables {}'s Lightning Damage Buff.	{}の雷ダメージのバフを有効にします。	条件設定画面(説明。{} はユニークの名前)
(When you cast a Spell, Sacrifice all Mana to gain Added Maximum Lightning Damage	(スペルをキャストした時に、マナを全て捧げ、4秒間、	条件設定画面(説明。次の行に続く)
equal to 50% of Sacrificed Mana for 4 seconds)	捧げたマナの50%に等しい最大雷ダメージを追加で獲得します)	条件設定画面(説明)
This option sets the Movement Speed from {} boots.	{}の移動スピードを設定します。	条件設定画面(説明。{} はユニークの名前)
This option enables the {} buff that grants +5% to all maximum resists.	全ての最大耐性を +5% する{}のバフを有効にします。	条件設定画面(説明。{} はキーストーンの名前)
This will enable the Fanaticism buff itself. (Grants 75% more cast speed, reduced skill cost, and increased area of effect)	ファナティシズムのバフ自体を有効にします(キャストスピードが75%上昇し、スキルのコストが減少し、効果範囲が増加)。	条件設定画面(説明)
This enables the conditional culling strike from the mace mastery.	メイスのマスタリーの条件付きカリングストライクを有効にします。	条件設定画面(説明)
Tvalue in milliseconds. This overrides the Tvalue of a given skill, for instance any with fixed Tvalues, or modified Tvalues	Tvalue(ミリ秒)。スキルの Tvalue を上書きします(固定の Tvalue や、変更された Tvalue を持つスキルなど)	条件設定画面(説明)
This multiplies the damage of a given skill in pvp, for instance any with damage multiplier specific to pvp (from skill or support or item like sire of shards)	PvP でのスキルのダメージに掛けます(スキル・サポート・装備(sire of shards など)による PvP 専用のダメージ倍率がある時など)	条件設定画面(説明)
This will enable the Acceleration Shrine buff.	加速のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Brutal Shrine buff.	ブルータルシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Diamond Shrine buff.	ダイアモンドシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Divine Shrine buff.	神のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Echoing Shrine buff.	反響のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Gloom Shrine buff.	暗闇のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Greater Freezing Shrine buff.	グレーター凍結のシュラインのバフを有効にします。	条件設定画面(説明)
Ice Novas happen around you	周囲でアイスノヴァが発生します	条件設定画面(説明)
This will enable the Greater Shocking Shrine buff.	グレーター感電のシュラインのバフを有効にします。	条件設定画面(説明)
Shock Novas happen around you	周囲でショックノヴァが発生します	条件設定画面(説明)
This will enable the Greater Skeletal Shrine buff.	グレータースケルトンのシュラインのバフを有効にします。	条件設定画面(説明)
Skeletons are summoned to you	スケルトンが召喚されます	条件設定画面(説明)
This will enable the Impenetrable Shrine buff.	鉄壁のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Massive Shrine buff.	巨大化のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Replenishing Shrine buff.	補充のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Resistance Shrine buff.	耐性のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Resonating Shrine buff.	共鳴のシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Lesser Acceleration Shrine buff.	Lesser Acceleration Shrine のバフを有効にします。	条件設定画面(説明)
This will enable the Lesser Brutal Shrine buff.	レッサーブルータルシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Lesser Impenetrable Shrine buff.	Lesser Impenetrable Shrine のバフを有効にします。	条件設定画面(説明)
This will enable the Lesser Massive Shrine buff.	レッサーマッシブシュラインのバフを有効にします。	条件設定画面(説明)
This will enable the Lesser Replenishing Shrine buff.	Lesser Replenishing Shrine のバフを有効にします。	条件設定画面(説明)
This will enable the Lesser Resistance Shrine buff.	Lesser Resistance Shrine のバフを有効にします。	条件設定画面(説明)
This will enable the Blood Shrine of Rats buff.	ブラッドシュライン(Rats)のバフを有効にします。	条件設定画面(説明)
This will enable the Blood Shrine of Locusts buff.	ブラッドシュライン(Locusts)のバフを有効にします。	条件設定画面(説明)
This will enable the Blood Shrine of Toads buff.	ブラッドシュライン(Toads)のバフを有効にします。	条件設定画面(説明)
Explosive Toad has an additional 25% chance to Trigger when you kill an Enemy	敵を倒した時に、Explosive Toad がトリガーする確率が25%追加されます	条件設定画面(説明)
This will enable the Blood Shrine of Crows buff.	ブラッドシュライン(Crows)のバフを有効にします。	条件設定画面(説明)
10% of Physical Damage taken as Chaos Damage	受ける物理ダメージの10%を混沌ダメージとして受ける	条件設定画面(説明)
This will enable the Blood Shrine of Bats buff.	ブラッドシュライン(Bats)のバフを有効にします。	条件設定画面(説明)
10 units equals 1 metre	10ユニットは1メートル	条件設定画面(説明)
Number of seconds the enemy has been in your presence.	敵がプレイヤーの存在下にいる秒数です。	条件設定画面(説明)
The enemy will automatically be considered to be Cursed if you have at least one curse enabled,	呪いを1つ以上有効にしている時は、自動で敵に呪いがかかっていると見なします。	条件設定画面(説明)
Allows you to manually set the Stack Potential value for a skill.	スキルのスタック見込みの値を手で設定します。	条件設定画面(説明)
Stack Potential equates to the number of times you are able to inflict a Bleed on an enemy before the duration of your first Bleed expires	スタック見込みは、最初の出血の持続時間が切れる前に、敵に出血を付与できる回数です	条件設定画面(説明)
This is for {}, but will limit you to only applying a single Bleed on the enemy	{}用の設定ですが、敵に付与できる出血を1つに制限します	条件設定画面(説明。{} はチンキの名前)
Rupture applies more bleed damage and faster bleeds for 3 seconds, up to 4 stacks	Rupture は3秒間、出血のダメージを上昇させ、出血を速くします(最大4スタック)	条件設定画面(説明)
This is for low tolerance, but will limit you to only applying poison a single time	low tolerance 用の設定ですが、毒の付与を1回に制限します	条件設定画面(説明)
(Note that you can still apply multiple stacks via 'inflict additional poison' mods)	(「追加の毒を付与する」モッドで、複数のスタックを付与することはできます)	条件設定画面(説明)
Withered applies 6% increased Chaos Damage Taken to the enemy, up to 15 stacks.	衰弱は、敵が受ける混沌ダメージを6%増加させます(最大15スタック)。	条件設定画面(説明)
Each stack of Corrosion applies -5000 to total Armour and -1000 to total Evasion Rating to the enemy.	腐食1スタックごとに、敵のアーマーの合計が -5000、回避力の合計が -1000 されます。	条件設定画面(説明)
Corrosion lasts 4 seconds and refreshes the duration of existing Corrosion stacks	腐食は4秒間続き、付いている腐食のスタックの持続時間を更新します	条件設定画面(説明)
Corrosion has no stack limit	腐食のスタックに上限はありません	条件設定画面(説明)
While ensnared, enemies take increased Projectile Damage from Attack Hits	スネアを受けている敵は、アタックのヒットから受ける投射物ダメージが増加します	条件設定画面(説明)
Ensnared enemies always count as moving, and have less movement speed while trying to break the snare.	スネアを受けている敵は常に移動中と見なされ、スネアを壊そうとしている間は移動スピードが低下します。	条件設定画面(説明)
Excommunicated Enemies cannot deal Chaos Damage.	破門状態の敵は、混沌ダメージを与えられません。	条件設定画面(説明)
In addition to allowing 'against Blinded Enemies' modifiers to apply,	「盲目状態の敵に対する」モッドを効かせるのに加えて、	条件設定画面(説明。次の行に続く)
Blind applies the following effects.	盲目は次の効果を与えます。	条件設定画面(説明)
-20% Accuracy	命中力 -20%	条件設定画面(説明)
-20% Evasion	回避力 -20%	条件設定画面(説明)
If you have a guaranteed source of Blind, the strongest one will apply.	必ず盲目を付与する効果がある時は、一番強い物が効きます。	条件設定画面(説明)
Debilitated enemies deal 10% less damage.	弱体化状態の敵が与えるダメージは、10%低下します。	条件設定画面(説明)
Enemies are Pacified after 60% of {}'s duration has expired	{}の持続時間の60%が経過すると、敵は鎮静状態になります	条件設定画面(説明。{} はスキルの名前)
This also implies that the enemy is Burning.	敵が燃焼状態であることにもなります。	条件設定画面(説明)
Stack Potential equates to the number of times you are able to inflict an Ignite on an enemy before the duration of your first Ignite expires	スタック見込みは、最初の発火の持続時間が切れる前に、敵に発火を付与できる回数です	条件設定画面(説明)
Scorched enemies have lowered elemental resistances, up to -30%.	焦げ状態の敵は、元素耐性が下がります(最大 -30%)。	条件設定画面(説明)
This option will also allow you to input the effect of Scorched.	この設定では、焦げの効果も入力できます。	条件設定画面(説明)
This effect will only be applied while you can inflict Scorched.	この効果は、焦げを付与できる時だけ使います。	条件設定画面(説明)
Amount of stacks of Scorch applied to the enemy.	敵に付与した焦げのスタック数です。	条件設定画面(説明)
This also implies that the enemy is Scorched.	敵が焦げ状態であることにもなります。	条件設定画面(説明)
Amount of stacks of Hoarfrost applied to the enemy.	敵に付与した白霜のスタック数です。	条件設定画面(説明)
Amount of stacks of Barnacle applied to the enemy.	敵に付与した Barnacle のスタック数です。	条件設定画面(説明)
(Enemies affected by Barnacles Convert 5% of Physical Damage to Cold and have 5% increased duration of Chill and Freeze on them.	(Barnacle の影響を受けている敵は、物理ダメージの5%を冷気に変換し、受ける冷却と凍結の持続時間が5%増加します。	条件設定画面(説明。次の行に続く)
Each instance of Barnacles lasts 30 seconds and can be inflicted up to 10 times)	Barnacle は1つごとに30秒間続き、最大10回まで付与できます)	条件設定画面(説明)
Hits against Brittle enemies have up to +6% Critical Strike Chance.	脆弱状態の敵へのヒットは、クリティカル率が最大 +6% されます。	条件設定画面(説明)
This option will also allow you to input the effect of Brittle.	この設定では、脆弱の効果も入力できます。	条件設定画面(説明)
This effect will only be applied while you can inflict Brittle.	この効果は、脆弱を付与できる時だけ使います。	条件設定画面(説明)
This also implies that the enemy is Brittle.	敵が脆弱状態であることにもなります。	条件設定画面(説明)
In addition to allowing any 'against Shocked Enemies' modifiers to apply,	「感電状態の敵に対する」モッドを効かせるのに加えて、	条件設定画面(説明。次の行に続く)
this will allow you to input the effect of the Shock applied to the enemy.	敵に付与した感電の効果を入力できます。	条件設定画面(説明)
If you have a guaranteed source of Shock,	必ず感電を付与する効果がある時は、	条件設定画面(説明。次の行に続く)
the strongest one will apply instead unless this option would apply a stronger Shock.	この設定の感電の方が強い時を除いて、一番強い物が効きます。	条件設定画面(説明)
Amount of stacks of Shock applied to the enemy.	敵に付与した感電のスタック数です。	条件設定画面(説明)
This also implies that the enemy is Shocked.	敵が感電状態であることにもなります。	条件設定画面(説明)
Sapped enemies deal less damage, up to 20%.	消耗状態の敵が与えるダメージは低下します(最大20%)。	条件設定画面(説明)
If you have a guaranteed source of Sap,	必ず消耗を付与する効果がある時は、	条件設定画面(説明。次の行に続く)
the strongest one will apply instead unless this option would apply a stronger Sap.	この設定の消耗の方が強い時を除いて、一番強い物が効きます。	条件設定画面(説明)
This also implies that the enemy is Sapped.	敵が消耗状態であることにもなります。	条件設定画面(説明)
This applies -10% Fire Resistance to the enemy.	敵の火耐性を -10% します。	条件設定画面(説明)
This applies -10% Cold Resistance to the enemy.	敵の冷気耐性を -10% します。	条件設定画面(説明)
This applies -10% Lightning Resistance to the enemy.	敵の雷耐性を -10% します。	条件設定画面(説明)
Intimidated enemies take 10% increased Attack Damage.	威嚇状態の敵が受けるアタックダメージは、10%増加します。	条件設定画面(説明)
Crushed enemies have 15% reduced Physical Damage Reduction.	破砕状態の敵は、物理ダメージ軽減率が15%減少します。	条件設定画面(説明)
Amount of Hallowing Flame stacks applied to the enemy.	敵に付与した聖別の炎のスタック数です。	条件設定画面(説明)
Amount of Hallowing Flame stacks removed from enemies by allies recently.	直近味方が敵から取り除いた聖別の炎のスタック数です。	条件設定画面(説明)
The magnitude of Hallowing Flame stacks applied to the enemy	敵に付与した聖別の炎のスタックの強度	条件設定画面(説明)
Unnerved enemies take 10% increased Spell Damage.	狼狽状態の敵が受けるスペルダメージは、10%増加します。	条件設定画面(説明)
Covered in Ash applies the following to the enemy:	灰まみれは、敵に次の効果を与えます:	条件設定画面(説明)
Covered in Frost applies the following to the enemy:	霜まみれは、敵に次の効果を与えます:	条件設定画面(説明)
Enemies on Profane Ground receive the following modifiers:	不浄領域の上の敵は、次のモッドを受けます:	条件設定画面(説明)
10% increased Effect of Curses	呪いの効果が10%増加	条件設定画面(説明)
100% increased chance to be Critically Hit	クリティカルヒットを受ける確率が100%増加	条件設定画面(説明)
Enemies on your Fungal Ground have -10% to all Resistances	真菌領域の上の敵は、全ての耐性が -10% されます	条件設定画面(説明)
Enemies on your Brine Ground have	海水領域の上の敵は、	条件設定画面(説明。次の行に続く)
30% increased effect of Lightning and Cold Ailments on them and	受ける雷と冷気の状態異常の効果が30%増加し、	条件設定画面(説明。次の行に続く)
have 25% reduced Armour and Evasion Rating.	アーマーと回避力が25%減少します。	条件設定画面(説明)
This option prevents EE from being reset by the hit damage of your main skill.	メインスキルのヒットダメージで、エレメンタルイクイリブリアムがリセットされないようにします。	条件設定画面(説明)
This option sets whether an enemy is between you and your linked target.	プレイヤーとリンクの対象の間に敵がいるかを設定します。	条件設定画面(説明)
This option sets whether or not the enemy has hit you with Fire Damage in the last 4 seconds.	過去4秒間に、敵から火ダメージのヒットを受けたかを設定します。	条件設定画面(説明)
This option sets whether or not the enemy has hit you with Cold Damage in the last 4 seconds.	過去4秒間に、敵から冷気ダメージのヒットを受けたかを設定します。	条件設定画面(説明)
This option sets whether or not the enemy has hit you with Lightning Damage in the last 4 seconds.	過去4秒間に、敵から雷ダメージのヒットを受けたかを設定します。	条件設定画面(説明)
Mania Stacks apply:	躁病のスタックの効果:	条件設定画面(説明)
4% inc Damage Taken per stack	スタックごとに受けるダメージが4%増加	条件設定画面(説明)
2% reduced Action Speed per stack	スタックごとにアクションスピードが2%減少	条件設定画面(説明)
10% reduced Life and Energy Shield Recovery Rate per stack	スタックごとにライフとエナジーシールドの回復速度が10%減少	条件設定画面(説明)
This overrides the default enemy level used to estimate your hit and evade chance.	命中率と回避率の見積もりに使う、敵のレベルの初期値を上書きします。	条件設定画面(説明)
The default level for normal enemies and standard bosses is 83.	通常の敵と通常のボスのレベルの初期値は83です。	条件設定画面(説明)
Their default level is capped by your character level.	このレベルの初期値は、キャラクターのレベルを上限にします。	条件設定画面(説明)
The default level for pinnacle bosses is 84, and the default level for uber pinnacle bosses is 85.	ピナクルボスのレベルの初期値は84、Uber ピナクルボスは85です。	条件設定画面(説明)
Their default level is not capped by your character level.	このレベルの初期値は、キャラクターのレベルを上限にしません。	条件設定画面(説明)
The enemy will automatically be considered to be Unique if they are a Boss,	敵がボスの時は、自動でユニークと見なします。	条件設定画面(説明)
Delirium scales enemy 'less Damage Taken' as well as enemy 'increased Damage dealt'	デリリウムは、敵の「受けるダメージの低下」と「与えるダメージの増加」を強めます	条件設定画面(説明)
At 100% effect:	効果100%の時:	条件設定画面(説明)
Enemies Deal 30% Increased Damage	敵が与えるダメージが30%増加	条件設定画面(説明)
Enemies take 80% Less Damage	敵が受けるダメージが80%低下	条件設定画面(説明)
Enemy Maximum resistance is increased by the resistance configurations	敵の最大耐性は、耐性の設定で上がります	条件設定画面(説明)
This locks it at the default value	これで初期値に固定します	条件設定画面(説明)
The percentage of the roll range the enemy hits for	敵のヒットのダメージが、振れ幅のどこになるかの%	条件設定画面(説明)
eg at 100% the enemy deals its maximum damage	例: 100%の時、敵は最大のダメージを与えます	条件設定画面(説明)
Controls which types of damage the EHP calculation uses:	EHP の計算に使うダメージの種類を決めます:	条件設定画面(説明)
Average: uses the Average of all typed damage types (except Damage Over Time and Untyped)	平均: 全ての種類のダメージの平均を使います(継続ダメージと種類なしを除く)	条件設定画面(説明)
If a specific damage type is selected, that will be the only type used.	特定のダメージの種類を選択した時は、その種類だけを使います。	条件設定画面(説明)
This overrides the default damage amount used to estimate your damage reduction from armour.	アーマーによるダメージ軽減の見積もりに使う、ダメージ量の初期値を上書きします。	条件設定画面(説明)
The default is 1.5 times the enemy's base damage, which is the same value	初期値は敵の基礎ダメージの1.5倍で、	条件設定画面(説明。次の行に続く)
used in-game to calculate the estimate shown on the character sheet.	ゲームのキャラクター画面の見積もりの計算と同じ値です。	条件設定画面(説明)
General	全般	条件設定画面(見出し)
Skill Options	スキルの設定	条件設定画面(見出し)
Map Modifiers and Player Debuffs	マップのモッドとプレイヤーのデバフ	条件設定画面(見出し)
When In Combat	戦闘中	条件設定画面(見出し)
For Effective DPS	実効 DPS 用	条件設定画面(見出し)
Enemy Stats	敵のステータス	条件設定画面(見出し)
Used to fill in defaults for specific boss skills if the boss config is not set	ボスの設定がない時に、特定のボスのスキルの初期値を入れるのに使います	条件設定画面(説明)
Bosses' damage is modified by roll range configuration, defaulted at a 70% roll, at the normal monster level for your character level (capped at 85)	ボスのダメージは振れ幅の設定で変わります。初期値は70%で、キャラクターのレベルに対する通常のモンスターレベル(上限85)です	条件設定画面(説明)
Fill in the exact damage numbers if more precision is needed	より正確にする時は、正確なダメージの数値を入力します	条件設定画面(説明)
Low	低	条件設定画面(▼の一覧)
Med	中	条件設定画面(▼の一覧)
High	高	条件設定画面(▼の一覧)
Fist of War	フィストオブウォー	計算画面(公式のサポートジェムの名前から「サポート」を除いた言葉)
Pinpoint	=Pinpoint Support	条件設定画面(公式データのサポートジェムの名前)
Add Mod	追加	条件設定画面(独自のモッド。ボタンの幅に入る言葉)
Add Mod Group	グループ追加	条件設定画面(独自のモッド。ボタンの幅に入る言葉)
Manage Config Sets	条件セットの管理	条件設定画面
Toggling this option will give you:	この欄のチェックマークを入れた(外した)場合:	条件設定画面(窓)
Selecting this option will give you:	この項目を選択した場合:	条件設定画面(窓)
Skill Hit Damage	スキルのヒットダメージ	計算画面(小見出し)
Added Min	追加最小	計算画面
Player modifiers	プレイヤーのモッド	計算画面(内訳)
Enemy modifiers	敵のモッド	計算画面(内訳)
Added Max	追加最大	計算画面
Total Increased	増加合計	計算画面
Total More	上昇合計	計算画面
Effective DPS Mod	実効 DPS 倍率	計算画面
Conversions	変換	計算画面
Skill Average Hit	スキル平均ヒット	計算画面
Skill PvP Average Hit	PvP 平均ヒット	計算画面
Tvalue Override (ms)	Tvalue 上書き(ms)	計算画面
PvP Multiplier	PvP 倍率	計算画面
MH Total Increased	MH 増加合計	計算画面
MH Total More	MH 上昇合計	計算画面
MH Eff. DPS Mod	MH 実効倍率	計算画面
MH Hit Damage	MH ヒットダメージ	計算画面
MH Average Hit	MH 平均ヒット	計算画面
MH PvP Average Hit	MH PvP 平均ヒット	計算画面
OH Total Increased	OH 増加合計	計算画面
OH Total More	OH 上昇合計	計算画面
OH Eff. DPS Mod	OH 実効倍率	計算画面
OH Hit Damage	OH ヒットダメージ	計算画面
OH Average Hit	OH 平均ヒット	計算画面
OH PvP Average Hit	OH PvP 平均ヒット	計算画面
Chance to Hit	命中率	計算画面
Enemy Block	敵のブロック率	計算画面
Block Chance Reduction	ブロック率低下	計算画面
Chance to Explode	爆発の確率	計算画面
PvP Average Dmg	PvP 平均ダメージ	計算画面
DPS Multiplier	DPS 倍率	計算画面
Skill PvP DPS	スキル PvP DPS	計算画面
Exerting Warcries	奮起するウォークライ	計算画面(小見出し)
Exerted Attacks	奮起したアタック	計算画面
Empowered Spells	強化したスペル	計算画面(小見出し)
Skill Damage over Time	スキルの継続ダメージ	計算画面(小見出し)
Total Multiplier	倍率合計	計算画面
Skill DoT DPS	スキル継続 DPS	計算画面
MH Inc. Att. Speed	MH アタック増加	計算画面
MH More Att. Speed	MH アタック上昇	計算画面
MH Att. per second	MH アタック/秒	計算画面
OH Inc. Att. Speed	OH アタック増加	計算画面
OH More Att. Speed	OH アタック上昇	計算画面
OH Att. per second	OH アタック/秒	計算画面
Attacks per second	アタック/秒	計算画面
Attack time	アタック時間	計算画面
Inc. Cast Speed	キャスト増加	計算画面
More Cast Speed	キャスト上昇	計算画面
Casts per second	キャスト/秒	計算画面
Trigger Rate Cap	トリガー上限	計算画面
Eff. Source Rate	元の実効頻度	計算画面
Skill Trigger Rate	トリガー頻度	計算画面
Cast time	キャスト時間	計算画面
CWDT Threshold	CWDT しきい値	計算画面
Channel time	チャネリング時間	計算画面
Inc. Warcry Speed	ウォークライ増加	計算画面
More Warcry Speed	ウォークライ上昇	計算画面
Uses per second	使用/秒	計算画面
Warcry Cast Time	ウォークライ時間	計算画面
Crits	クリティカル	計算画面(小見出し)
Inc. Crit Chance	クリティカル率増加	計算画面
Crit Bifurcates	二重クリティカル	計算画面
Crit Effect Mod	クリティカル効果	計算画面
MH Inc. Crit Chance	MH クリティカル増加	計算画面
MH Crit Chance	MH クリティカル率	計算画面
MH Crit Multiplier	MH クリティカル倍率	計算画面
MH Crit Effect Mod	MH クリティカル効果	計算画面
OH Inc. Crit Chance	OH クリティカル増加	計算画面
OH Crit Chance	OH クリティカル率	計算画面
OH Crit Multiplier	OH クリティカル倍率	計算画面
OH Crit Effect Mod	OH クリティカル効果	計算画面
Impale	串刺し	計算画面
Max Impale Stacks	串刺しの最大数	計算画面
Stacks on Enemy	敵のスタック数	計算画面
Impale Chance	串刺しの確率	計算画面
Crit Impale Chance	クリティカル串刺し	計算画面
Impale Dur. Mod	串刺し時間倍率	計算画面
Impale Duration	串刺しの持続時間	計算画面
Stored Damage	蓄積ダメージ	計算画面
Damage Mod.	ダメージ倍率	計算画面
MH Impale Chance	MH 串刺しの確率	計算画面
MH Stored Damage	MH 蓄積ダメージ	計算画面
MH DMG Mod.	MH ダメージ倍率	計算画面
OH Impale Chance	OH 串刺しの確率	計算画面
OH Stored Damage	OH 蓄積ダメージ	計算画面
OH DMG Mod.	OH ダメージ倍率	計算画面
Skill type-specific Stats	スキル種類別ステータス	[POE12] 計算画面(小見出し。右のボタンに重ならない長さ)
Gem Level	ジェムレベル	計算画面
Gem Quality	ジェム品質	計算画面
Mana % Cost	マナ%コスト	計算画面
Mana per second	マナ/秒	計算画面
Mana % per second	マナ%/秒	計算画面
Life % Cost	ライフ%コスト	計算画面
Life per second	ライフ/秒	計算画面
Life % per second	ライフ%/秒	計算画面
ES Cost	ES コスト	計算画面
ES per second	ES/秒	計算画面
ES % per second	ES%/秒	計算画面
Rage per second	憤怒/秒	計算画面
Duration Mod	持続時間倍率	計算画面
Tertiary Duration	第3の持続時間	計算画面
Soul Refund Chance	ソウル返還の確率	計算画面
Uptime	稼働率	計算画面
Secondary Uptime	第2の稼働率	計算画面
Tertiary Uptime	第3の稼働率	計算画面
Aura Uptime	オーラの稼働率	計算画面
Reserve Uptime	リザーブの稼働率	計算画面
Repeat Count	繰り返し回数	計算画面
Split Count	分裂の回数	計算画面
Self hit Damage	自身へのヒット	計算画面
Herald Buff Mod	ヘラルド倍率	計算画面
Mana Reserve Mod	マナリザーブ倍率	計算画面
Life Reserve Mod	ライフリザーブ倍率	計算画面
Curse Limit	呪いの上限	計算画面
Warcry Effect Mod	ウォークライ効果	計算画面
Link Effect Mod	リンクの効果倍率	計算画面
Area of Effect Mod	効果範囲倍率	計算画面
Secondary Radius	第2の半径	計算画面
Area of Effect modifiers	効果範囲のモッド	計算画面(内訳)
Tertiary Radius	第3の半径	計算画面
Strike Targets	ストライク対象	計算画面
Max Sust. Fuses	維持できる矢	計算画面
{} Fuses	{} 本	計算画面
Explosions /s	爆発/秒	計算画面
Overlap Chance	重なる確率	計算画面
Wave Pulse Rate	波動の頻度	計算画面
Pulses Per Trap	トラップごとの波動	計算画面
Small Explosions	小さな爆発	計算画面
Normal Hits/Cast	通常ヒット数	計算画面
Super Hits/Cast	強力ヒット数	計算画面
Average Seq More	連続の平均上昇	計算画面
Max Effective APS	実効 APS 最大	計算画面
Avg. Active Traps	平均トラップ数	計算画面
Active Trap Limit	トラップの上限	計算画面
Trap Throw Rate	トラップ投げ頻度	計算画面
Trap Throw Time	トラップ投げ時間	計算画面
Trap Trigg. Radius	トラップ起動半径	計算画面
Seal Gain Rate	シール獲得頻度	計算画面
Active Mine Limit	マインの上限	計算画面
Mine Throw Rate	マイン投げ頻度	計算画面
Mine Throw Time	マイン投げ時間	計算画面
Mine Deton. Radius	マイン起爆半径	計算画面
Mine Aura Radius	マインオーラ半径	計算画面
Totem Place Time	トーテム設置時間	計算画面
Active Totem Limit	トーテムの上限	計算画面
Totem Dur. Mod	トーテム時間倍率	計算画面
Totem Duration	トーテム持続時間	計算画面
Totem Life Mod	トーテムライフ倍率	計算画面
Totem Life	トーテムのライフ	計算画面
Totem ES	トーテムの ES	計算画面
Totem Block Chance	トーテムブロック率	計算画面
Totem Armour	トーテムアーマー	計算画面
Active Brand Limit	ブランドの上限	計算画面
Totem Fire Res	トーテム火耐性	計算画面
Totem Cold Res	トーテム冷気耐性	計算画面
Totem Light. Res	トーテム雷耐性	計算画面
Totem Chaos Res	トーテム混沌耐性	計算画面
Corpse Level	死体のレベル	計算画面
Corpse Life	死体のライフ	計算画面
Burst Damage	バーストダメージ	計算画面
Accuracy	命中力	計算画面(小見出し)
MH Chance to Hit	MH 命中率	計算画面
Enemy Evasion modifiers	敵の回避力のモッド	計算画面(内訳)
OH Chance to Hit	OH 命中率	計算画面
Effect of Blind	盲目の効果	計算画面
Bleed	出血	計算画面(小見出し)
Max Bleed Stacks	出血の最大数	計算画面
Stack Potential	スタック見込み	計算画面
Average Bleed Roll	出血の平均値	計算画面
Chance to Bleed	出血の確率	計算画面
Main Hand	メインハンド	計算画面
Off Hand	オフハンド	計算画面
MH Eff. DoT Multi	MH 実効継続倍率	計算画面
OH Eff. DoT Multi	OH 実効継続倍率	計算画面
MH Source Physical	MH 元の物理	計算画面
OH Source Physical	OH 元の物理	計算画面
Bleed Duration	出血の持続時間	計算画面
Poison	毒	計算画面(小見出し)
Chance to Poison	毒の確率	計算画面
Poison Stacks	毒のスタック数	計算画面
% chance to inflict 1 additional poison	毒を1つ追加で付与する確率%	計算画面(内訳)
% chance to inflict 1 additional poison (Main Hand)	毒を1つ追加で付与する確率%(メインハンド)	計算画面(内訳)
% chance to inflict 1 additional poison (Off Hand)	毒を1つ追加で付与する確率%(オフハンド)	計算画面(内訳)
inflict # additional poisons	追加で付与する毒の数	計算画面(内訳)
inflict # additional poisons (Main Hand)	追加で付与する毒の数(メインハンド)	計算画面(内訳)
inflict # additional poisons (Off Hand)	追加で付与する毒の数(オフハンド)	計算画面(内訳)
Poison Stack Limits	毒のスタック上限	計算画面
Eff. DoT Multi	実効継続倍率	計算画面
Source Physical	元の物理	計算画面
Source Lightning	元の雷	計算画面
MH Source Lightning	MH 元の雷	計算画面
OH Source Lightning	OH 元の雷	計算画面
Source Cold	元の冷気	計算画面
MH Source Cold	MH 元の冷気	計算画面
OH Source Cold	OH 元の冷気	計算画面
Source Fire	元の火	計算画面
MH Source Fire	MH 元の火	計算画面
OH Source Fire	OH 元の火	計算画面
Source Chaos	元の混沌	計算画面
MH Source Chaos	MH 元の混沌	計算画面
OH Source Chaos	OH 元の混沌	計算画面
Caustic Ground	腐食領域	計算画面
Poison Duration	毒の持続時間	計算画面
Dmg. per Poison	毒ごとのダメージ	計算画面
Total Poison DPS	毒の合計 DPS	計算画面
Ignite	発火	計算画面(小見出し)
Max Ignite Stacks	発火の最大数	計算画面
Average Ignite Roll	発火の平均値	計算画面
Chance to Ignite	発火の確率	計算画面
Burning Ground	燃焼領域	計算画面
Ignite Duration	発火の持続時間	計算画面
Dmg. per Ignite	発火ごとのダメージ	計算画面
Decay	ディケイ	計算画面(小見出し)
Decay Duration	ディケイ持続時間	計算画面
Leech & Gain on Hit	リーチとヒット時の獲得	計算画面(小見出し)
Life Leech Cap	ライフリーチ上限	計算画面
Life Leech Rate	ライフリーチ速度	計算画面
Totem modifiers	トーテムのモッド	計算画面(内訳)
Life Leech per Hit	ライフリーチ/ヒット	計算画面
Life Gain Rate	ライフ獲得速度	計算画面
Life Gain per Hit	ライフ獲得/ヒット	計算画面
Life Gain on Kill	キル時ライフ獲得	計算画面
ES Leech Cap	ES リーチ上限	計算画面
ES Leech Rate	ES リーチ速度	計算画面
ES Leech per Hit	ES リーチ/ヒット	計算画面
ES Gain Rate	ES 獲得速度	計算画面
ES Gain per Hit	ES 獲得/ヒット	計算画面
ES Gain on Kill	キル時 ES 獲得	計算画面
Mana Leech Cap	マナリーチ上限	計算画面
Mana Leech Rate	マナリーチ速度	計算画面
Mana Leech per Hit	マナリーチ/ヒット	計算画面
Mana Gain Rate	マナ獲得速度	計算画面
Mana Gain per Hit	マナ獲得/ヒット	計算画面
Mana Gain on Kill	キル時マナ獲得	計算画面
Non-Damaging Ailments	非ダメージ性状態異常	計算画面(小見出し)
Scorch Effect Mod	焦げの効果倍率	計算画面
Chance to Scorch	焦げの確率	計算画面
Scorch Duration	焦げの持続時間	計算画面
Maximum Scorch	焦げの最大	計算画面
Current Scorch	現在の焦げ	計算画面
Configured Scorch	設定した焦げ	計算画面
Guaranteed Scorches	確定の焦げ	計算画面
Total Scorch	焦げの合計	計算画面
Effect of Chill	冷却の効果	計算画面
Chill Effect Mod	冷却の効果倍率	計算画面
Chill Duration	冷却の持続時間	計算画面
Maximum Chill	冷却の最大	計算画面
Current Chill	現在の冷却	計算画面
Configured Chill	設定した冷却	計算画面
Guaranteed Chills	確定の冷却	計算画面
Chance to Freeze	凍結の確率	計算画面
Freeze Duration	凍結の持続時間	計算画面
Brittle Effect Mod	脆弱の効果倍率	計算画面
Chance to Brittle	脆弱の確率	計算画面
Brittle Duration	脆弱の持続時間	計算画面
Maximum Brittle	脆弱の最大	計算画面
Current Brittle	現在の脆弱	計算画面
Configured Brittle	設定した脆弱	計算画面
Guaranteed Brittles	確定の脆弱	計算画面
Shock Effect Mod	感電の効果倍率	計算画面
Main hand modifiers	メインハンドのモッド	計算画面(内訳)
Off hand modifiers	オフハンドのモッド	計算画面(内訳)
Chance to Shock	感電の確率	計算画面
Shock Duration	感電の持続時間	計算画面
Maximum Shock	感電の最大	計算画面
Current Shock	現在の感電	計算画面
Configured Shock	設定した感電	計算画面
Guaranteed Shocks	確定の感電	計算画面
Total Shock	感電の合計	計算画面
Sap Effect Mod	消耗の効果倍率	計算画面
Chance to Sap	消耗の確率	計算画面
Sap Duration	消耗の持続時間	計算画面
Maximum Sap	消耗の最大	計算画面
Current Sap	現在の消耗	計算画面
Configured Sap	設定した消耗	計算画面
Guaranteed Saps	確定の消耗	計算画面
Other Effects	その他の効果	計算画面(小見出し)
Stun Threshold	スタンのしきい値	計算画面
Stun Duration	スタンの持続時間	計算画面
MH Stun Threshold	MH スタンしきい値	計算画面
MH Stun Duration	MH スタン時間	計算画面
OH Stun Threshold	OH スタンしきい値	計算画面
OH Stun Duration	OH スタン時間	計算画面
Knockback Chance	ノックバック率	計算画面
Knockback Dist.	ノックバック距離	計算画面
MH K.B. Chance	MH ノックバック率	計算画面
MH K.B. Dist.	MH ノックバック距離	計算画面
OH K.B. Chance	OH ノックバック率	計算画面
OH K.B. Dist.	OH ノックバック距離	計算画面
Inc. Item Quantity	アイテム数量増加	計算画面
IIQ for Normal Mobs	ノーマル敵の数量	計算画面
Inc. Item Rarity	レアリティ増加	計算画面
IIR for Magic Mobs	マジック敵レアリティ	計算画面
Culling Strike	カリングストライク	計算画面
Enemy Life Recovery	敵のライフ回復	計算画面
Enemy Mana Recovery	敵のマナ回復	計算画面
Enemy ES Recovery	敵の ES 回復	計算画面
Attributes	能力値	計算画面(小見出し)
Str. Required	必要筋力	計算画面
Dex. Required	必要器用さ	計算画面
Int. Required	必要知性	計算画面
Omni. Required	必要オムニセンス	計算画面
Base from Gear	装備の基礎	計算画面
Inc. from Tree	ツリーの増加	計算画面
Total Base	基礎の合計	計算画面
Reserved	リザーブ	計算画面
Unreserved	非リザーブ	計算画面
Total Recoverable	回復できる合計	計算画面
Recharge Rate	リチャージ速度	計算画面
Recharge Delay	リチャージ遅延	計算画面
Recovery	回復	計算画面
Sources	出どころ	計算画面
Increased Life Regeneration Rate	ライフ自動回復率の増加	計算画面(内訳)
More Life Regeneration Rate	ライフ自動回復率の上昇	計算画面(内訳)
Recovery modifiers	回復のモッド	計算画面(内訳)
Recoup	回収	計算画面
Phys Recoup	物理の回収	計算画面
Light Recoup	雷の回収	計算画面
Cold Recoup	冷気の回収	計算画面
Fire Recoup	火の回収	計算画面
Chaos Recoup	混沌の回収	計算画面
Dmg. Mit. Regen	軽減分の自動回復	計算画面
Increased Mana Regeneration Rate	マナ自動回復率の増加	計算画面(内訳)
More Mana Regeneration Rate	マナ自動回復率の上昇	計算画面(内訳)
Base from Armours	防具の基礎	計算画面
Global Base	全体の基礎	計算画面
Increased Energy Shield Regeneration Rate	ES 自動回復率の増加	計算画面(内訳)
More Energy Shield Regeneration Rate	ES 自動回復率の上昇	計算画面(内訳)
Resists	耐性	計算画面(小見出し)
Fire Resist	火耐性	計算画面
Cold Resist	冷気耐性	計算画面
Lightning Resist	雷耐性	計算画面
Chaos Resist	混沌耐性	計算画面
Armour Defense	アーマー防御	計算画面
Phys. Dmg. Reduct	物理軽減率	計算画面
Fire Dmg. Reduct	火軽減率	計算画面
Cold Dmg. Reduct	冷気軽減率	計算画面
Light. Dmg. Reduct	雷軽減率	計算画面
Chaos Dmg. Reduct	混沌軽減率	計算画面
Melee Evade Ch.	近接回避率	計算画面
Proj. Evade Ch.	投射物回避率	計算画面
Damage Avoidance	ダメージ無効化	計算画面(小見出し)
Avoid All Dmg Ch.	全ダメージ無効化	計算画面
Avoid Physical Ch.	物理無効化率	計算画面
Avoid Lightning Ch.	雷無効化率	計算画面
Avoid Cold Chance	冷気無効化率	計算画面
Avoid Fire Chance	火無効化率	計算画面
Avoid Chaos Chance	混沌無効化率	計算画面
Avoid Proj Ch.	投射物無効化率	計算画面
Block	ブロック	計算画面(小見出し)
Taken From Block	ブロック時被弾	計算画面
Life on Block	ブロック時ライフ	計算画面
Mana on Block	ブロック時マナ	計算画面
ES on Block	ブロック時 ES	計算画面
ES on Spell Block	スペルブロック時 ES	計算画面
Dodge	ドッジ	計算画面(小見出し)
Dodge Chance	ドッジ率	計算画面
Spell Ddg. Chance	スペルドッジ率	計算画面
Spell Suppression	スペルダメージ抑制	計算画面(小見出し)
Suppression Ch.	抑制率	計算画面
Suppression Effect	抑制の効果	計算画面
Life on Suppression	抑制時ライフ	計算画面
ES on Suppression	抑制時 ES	計算画面
Flasks	フラスコ	計算画面(小見出し)
Inc. Effect	効果の増加	計算画面
Inc. Duration	持続時間の増加	計算画面
Inc. Charges Gain	チャージ獲得増加	計算画面
Inc. Charges Used	チャージ消費増加	計算画面
% to not Consume	消費しない確率%	計算画面
Charge on crit %	クリティカル時獲得率	計算画面
Charges/s	チャージ/秒	計算画面
Utility Flasks	ユーティリティフラスコ	計算画面
Inc. Magic Effect	マジックの効果増加	計算画面
Magic Utility Flask Effect	マジックユーティリティフラスコの効果	計算画面(内訳)
Generic Flask Effect	フラスコ全般の効果	計算画面(内訳)
Utility Flask Charges/s	ユーティリティフラスコのチャージ/秒	計算画面(内訳)
Generic Flask Charges/s	フラスコ全般のチャージ/秒	計算画面(内訳)
Life Flasks	ライフフラスコ	計算画面
Inc. Recovery	回復量の増加	計算画面
More Recovery	回復量の上昇	計算画面
Inc. Recovery Rate	回復速度の増加	計算画面
Life Flask Recovery Rate	ライフフラスコの回復速度	計算画面(内訳)
Generic Flask Recovery Rate	フラスコ全般の回復速度	計算画面(内訳)
More Recovery Rate	回復速度の上昇	計算画面
Life Flask Charges/s	ライフフラスコのチャージ/秒	計算画面(内訳)
Mana Flasks	マナフラスコ	計算画面
Mana Flask Recovery Rate	マナフラスコの回復速度	計算画面(内訳)
Mana Flask Charges/s	マナフラスコのチャージ/秒	計算画面(内訳)
Tinctures	チンキ	計算画面(小見出し)
Tincture Limit	チンキの上限	計算画面
ManaBurn inc Rate	マナ燃焼速度増加	計算画面
ManaBurn more Rate	マナ燃焼速度上昇	計算画面
% Not Inflict ManaBurn	マナ燃焼なし%	計算画面
Cooldown Recovery	クールダウン解消	計算画面
Rage Effect	憤怒の効果	計算画面
Maximum Rage	憤怒の最大値	計算画面
Increased Rage Regeneration Rate	憤怒自動回復率の増加	計算画面(内訳)
More Rage Regeneration Rate	憤怒自動回復率の上昇	計算画面(内訳)
Rage Loss Delay	憤怒を失う遅延	計算画面
Inherent Rage Loss	本来の憤怒の減少	計算画面
Charges	チャージ	計算画面(小見出し)
Endurance	エンデュランス	計算画面
Current	現在	計算画面
Spendable	消費できる数	計算画面
Duration	持続時間	計算画面
Frenzy	フレンジー	計算画面
Power	パワー	計算画面
Other Defences	その他の防御	計算画面(小見出し)
Movement Speed	移動スピード	計算画面
Effect of Elusive	身躱しの効果	計算画面
Light Radius Mod	光半径倍率	計算画面
Curse Effect on You	自身への呪い効果	計算画面
Exposure Effect	曝露の効果	計算画面
Wither Effect	衰弱の効果	計算画面
Debuff Dur. Mult.	デバフ時間倍率	計算画面
Fortification	堅牢化	計算画面(小見出し)
Maximum Stacks	最大スタック数	計算画面
Minimum Stacks	最小スタック数	計算画面
Less Dmg. Taken	被ダメージ低下	計算画面
Stun Avoid Chance	スタン無効化率	計算画面
Stun Chance	スタンの確率	計算画面
Interrupt Avoid Ch.	妨害の無効化率	計算画面
Block Stun Duration	ブロックスタン時間	計算画面
Other Avoidance	その他の無効化	計算画面(小見出し)
Blind Avoid Ch.	盲目無効化率	計算画面
Shock Avoid Ch.	感電無効化率	計算画面
Freeze Avoid Ch.	凍結無効化率	計算画面
Chill Avoid Ch.	冷却無効化率	計算画面
Ignite Avoid Ch.	発火無効化率	計算画面
Sap Avoid Ch.	消耗無効化率	計算画面
Brittle Avoid Ch.	脆弱無効化率	計算画面
Scorch Avoid Ch.	焦げ無効化率	計算画面
Bleed Avoid Ch.	出血無効化率	計算画面
Poison Avoid Ch.	毒無効化率	計算画面
Impale Avoid Ch.	串刺し無効化率	計算画面
Curse Avoid Ch.	呪い無効化率	計算画面
Silence Avoid Ch.	サイレンス無効化率	計算画面
Crit Reduction	クリティカル軽減	計算画面
Corr Blood Immune	穢れた血の無効	計算画面
Maim Immune	重傷の完全無効	計算画面
Hinder Immune	阻害の完全無効	計算画面
Knockback Immune	ノックバック無効	計算画面
Blind Duration	盲目の持続時間	計算画面
Other Ailment Defences	その他の状態異常の防御	計算画面(小見出し)
Freeze Effect	凍結の効果	計算画面
Chill Effect	冷却の効果	計算画面
Shock Effect	感電の効果	計算画面
Ignite Effect	発火の効果	計算画面
Sap Effect	消耗の効果	計算画面
Brittle Effect	脆弱の効果	計算画面
Scorch Effect	焦げの効果	計算画面
Bleed Effect	出血の効果	計算画面
Poison Effect	毒の効果	計算画面
Damage Taken	受けるダメージ	計算画面(小見出し)
Enemy Damage	敵のダメージ	計算画面
Enemy Conversion modifiers	敵の変換のモッド	計算画面(内訳)
Taken As	変換して受ける	計算画面
Physical Taken as	物理の変換	計算画面
Taken as Physical	物理として受ける	計算画面
Lightning Taken as	雷の変換	計算画面
Taken as Lightning	雷として受ける	計算画面
Cold Taken as	冷気の変換	計算画面
Taken as Cold	冷気として受ける	計算画面
Fire Taken as	火の変換	計算画面
Taken as Fire	火として受ける	計算画面
Chaos Taken as	混沌の変換	計算画面
Taken as Chaos	混沌として受ける	計算画面
Damaging Hits	ダメージを与えるヒット	計算画面(小見出し)
Hit taken Mult.	被ヒット倍率	計算画面
Reflect taken	反射の被ダメージ	計算画面
Hit taken	被ヒット	計算画面
PvP Hit taken	PvP 被ヒット	計算画面
Enemy PvP Multiplier	敵の PvP 倍率	計算画面
ES Bypass %	ES 貫通%	計算画面
Prevented Life Loss	ライフ損失の防止	計算画面
Guard	ガード	計算画面
Aegis	イージス	計算画面
Minion Ally	味方ミニオン	計算画面
Spectre Ally	味方スペクター	計算画面
Totem Ally	味方トーテム	計算画面
Void Spawn Ally	味方ヴォイドスポーン	計算画面
Stone Golem Ally	味方ストーンゴーレム	計算画面
Hits before death	死亡までの被弾数	計算画面
Effective "Health" Pool	実効ヘルスプール	計算画面(小見出し)
Unmitigated %	未軽減%	計算画面
Mitigated hits	軽減したヒット	計算画面
Enemy miss chance	敵の外す確率	計算画面
Time before death	死亡までの時間	計算画面
Maximum Hit Taken	最大被弾	計算画面(小見出し)
Recoup and Hit Taken Over Time	回収と時間あたりの被弾	計算画面(小見出し)
Recoup Max.	回収の最大	計算画面
Faster Recoup	速い回収	計算画面
Recoup Avg.	回収の平均	計算画面
Hit Over Time Max.	時間被弾の最大	計算画面
Hit Over Time Avg.	時間被弾の平均	計算画面
Net Max.	差し引き最大	計算画面
Net Avg.	差し引き平均	計算画面
Dots and Build Degens	継続ダメージとビルドの減少	計算画面(小見出し)
DoT taken	被継続ダメージ	計算画面
Total Pool	プールの合計	計算画面
Effective DoT Pool	実効継続プール	計算画面
Degens	毎秒の減少	計算画面
Enemy Degens	敵の毎秒減少	計算画面(小見出し)
View Skill Details	スキルの詳細を表示	計算画面
Socket Group	ソケットグループ	計算画面
Active Skill	アクティブスキル	計算画面
Skill Part	スキルの部分	計算画面
Skill Stages	スキルの段階	計算画面
Show Minion Stats	ミニオンの値を表示	計算画面
Minion Skill	ミニオンのスキル	計算画面
Calculation Mode	計算方法	計算画面
Aura and Buff Skills	オーラとバフのスキル	計算画面
Curses and Debuffs	呪いとデバフ	計算画面
More/less	上昇/低下	計算画面(内訳の列)
Inc/red	増加/減少	計算画面(内訳の列)
Efficiency	効率	計算画面(内訳の列)
Efficiency More/less	効率の上昇/低下	計算画面(内訳の列)
Reservation	リザーブ	計算画面(内訳の列)
From	変換元	計算画面(内訳の列)
Converted Damage	変換したダメージ	計算画面(内訳の列)
Conversion	変換	計算画面(内訳の列)
Gain	獲得	計算画面(内訳の列)
Value	値	計算画面(内訳の列)
Stat	ステータス	計算画面(内訳の列)
Skill types	スキルの種類	計算画面(内訳の列)
Source Name	入手元の名前	計算画面(内訳の列)
Total from {}:	{}からの合計:	計算画面(内訳の窓)
True	はい	計算画面(値)
Physical:	物理:	計算画面(値)
All Types:	全種類:	計算画面(値)
Total:	合計:	計算画面(値)
Shared:	共有:	計算画面(値)
{} total DoT	継続ダメージ合計 {}	計算画面(小見出しの値)
{} Avg Combined Impact  |  {} Max Combined Impact	平均の合計効果 {}  |  最大の合計効果 {}	計算画面(小見出しの値)
Projectiles	投射物	計算画面
Number of Exerts	奮起の回数	計算画面
Max 1-Hit Impact	1回の最大効果	計算画面
Effective Impact	実効の効果	計算画面
Cascades	カスケード数	計算画面
Beam Chains	ビームの連鎖数	計算画面
Avg Dmg Effect	平均ダメージ効果	計算画面
# of Empowered	強化の数	計算画面
(more/less)	(上昇/低下)	計算画面(内訳)
(increased/reduced)	(増加/減少)	計算画面(内訳)
(base)	(基礎)	計算画面(内訳)
(total)	(合計)	計算画面(内訳)
(average)	(平均)	計算画面(内訳)
(multiplier)	(倍率)	計算画面(内訳)
(rate modifier)	(速度の倍率)	計算画面(内訳)
(base damage per second)	(毎秒の基礎ダメージ)	計算画面(内訳)
(base radius)	(基礎の半径)	計算画面(内訳)
(dot multiplier for crits)	(クリティカル時の継続ダメージ倍率)	計算画面(内訳)
(dot multiplier for non-crits)	(クリティカル以外の継続ダメージ倍率)	計算画面(内訳)
(increased/reduced damage taken)	(受けるダメージの増加/減少)	計算画面(内訳)
(more/less damage taken)	(受けるダメージの上昇/低下)	計算画面(内訳)
(aura effect modifier)	(オーラの効果の倍率)	計算画面(内訳)
(effective DPS modifier)	(実効 DPS の倍率)	計算画面(内訳)
(size of leech destination pool)	(リーチで回復する量の大きさ)	計算画面(内訳)
(resistance)	(耐性)	計算画面(内訳)
(inverted hit after penetration)	(貫通後の反転したヒット)	計算画面(内訳)
(non-inverted hit after penetration)	(貫通後の反転していないヒット)	計算画面(内訳)
(penetration)	(貫通)	計算画面(内訳)
per second	/秒	計算画面(内訳)
(weighted average from {}% inversion chance)	(反転の確率 {}% による加重平均)	計算画面(内訳)
Contribution from Crits:	クリティカルの分:	計算画面(内訳)
Contribution from Non-crits:	クリティカル以外の分:	計算画面(内訳)
Effective DPS modifier:	実効 DPS の倍率:	計算画面(内訳)
Effective DoT Multiplier:	実効継続ダメージ倍率:	計算画面(内訳)
Effective resistance:	実効の耐性:	計算画面(内訳)
Enemy {}: {}%	敵の{}: {}%	計算画面(内訳)
Instant Leech per second: {}	即時リーチ/秒: {}	計算画面(内訳)
Instant Leech: {}	即時リーチ: {}	計算画面(内訳)
Leech rate cap: {}	リーチ速度の上限: {}	計算画面(内訳)
Maximum leech rate against one target:	1体の対象に対するリーチ速度の最大:	計算画面(内訳)
Rate per instance:	1回ごとの速度:	計算画面(内訳)
Time to reach cap: {}s	上限になるまで: {}秒	計算画面(内訳)
Time to reach max: {}s	最大になるまで: {}秒	計算画面(内訳)
Total leeched per instance:	1回ごとのリーチの合計:	計算画面(内訳)
Next 0.1m breakpoint: {}% increased AoE / a {}% more AoE multiplier	次の 0.1m の区切り: 効果範囲 {}% 増加 / 効果範囲倍率 {}% 上昇	計算画面(内訳)
Previous 0.1m breakpoint: {}% reduced AoE / a {}% less AoE multiplier	前の 0.1m の区切り: 効果範囲 {}% 減少 / 効果範囲倍率 {}% 低下	計算画面(内訳)
(average instances)	(平均の回数)	計算画面(内訳)
(base leech rate is {}% per second)	(基礎のリーチ速度は毎秒 {}%)	計算画面(内訳)
(final radius modifier)	(最終の半径の倍率)	計算画面(内訳)
(leech rate modifier)	(リーチ速度の倍率)	計算画面(内訳)
(square root of area of effect modifier)	(効果範囲倍率の平方根)	計算画面(内訳)
(instance duration)	(1回の持続時間)	計算画面(内訳)
(portion of instances created by crits)	(クリティカルで発生した割合)	計算画面(内訳)
(portion of instances created by non-crits)	(クリティカル以外で発生した割合)	計算画面(内訳)
(resistance ignored)	(無視した耐性)	計算画面(内訳)
physical damage reduction	物理ダメージ軽減率	計算画面(内訳)
resistance	耐性	計算画面(内訳)
Source damage:	元のダメージ:	計算画面(内訳)
(total damage)	(ダメージの合計)	計算画面(内訳)
base outer radius	基礎の外側の半径	計算画面(内訳)
per Seal	シールごと	計算画面(内訳)
All targets	全ての対象	計算画面(内訳)
(effect modifiers)	(効果の倍率)	計算画面(内訳)
(uptime)	(稼働率)	計算画面(内訳)
(total modifier)	(倍率の合計)	計算画面(内訳)
(skill use)	(スキルの使用)	計算画面(内訳)
(skill uses)	(スキルの使用)	計算画面(内訳)
(total use)	(使用の合計)	計算画面(内訳)
(total uses)	(使用の合計)	計算画面(内訳)
Totem level:	トーテムのレベル:	計算画面(内訳)
(base life for a level {} totem)	(レベル {} のトーテムの基礎ライフ)	計算画面(内訳)
(life multiplier for this totem type)	(このトーテムの種類のライフ倍率)	計算画面(内訳)
(totem life modifier)	(トーテムのライフ倍率)	計算画面(内訳)
(base corpse life)	(死体の基礎ライフ)	計算画面(内訳)
(debuff expires slower/faster)	(デバフの期限が遅く/速くなる)	計算画面(内訳)
(base {} cost)	(基礎の{}コスト)	計算画面(内訳)
(cost multiplier)	(コスト倍率)	計算画面(内訳)
(more/less cost)	(コストの上昇/低下)	計算画面(内訳)
({}% paid for with life)	({}%をライフで払う)	計算画面(内訳)
Max Damage comes from {}	最大ダメージの元: {}	計算画面(内訳)
(attack speed)	(アタックスピード)	計算画面(内訳)
(trauma per attack)	(アタックごとのトラウマ)	計算画面(内訳)
(repeats)	(繰り返し)	計算画面(内訳)
(lower of cast rates)	(キャスト頻度の低い方)	計算画面(内訳)
(hit time override)	(ヒット時間の上書き)	計算画面(内訳)
(attack time)	(アタック時間)	計算画面(内訳)
(cast time)	(キャスト時間)	計算画面(内訳)
(hit time)	(ヒット時間)	計算画面(内訳)
(warcry casttime)	(ウォークライのキャスト時間)	計算画面(内訳)
(stored uses)	(貯めた使用回数)	計算画面(内訳)
(double damage multiplier)	(ダブルダメージの倍率)	計算画面(内訳)
(average exerted damage)	(奮起したダメージの平均)	計算画面(内訳)
(uptime %)	(稼働率%)	計算画面(内訳)
(average damage multiplier per ally)	(味方ごとの平均ダメージ倍率)	計算画面(内訳)
Maximum of:	最大:	計算画面(内訳)
Exerted Attack Damage	奮起したアタックのダメージ	計算画面(内訳)
Uptime Scaled Exerted Attacks	稼働率を掛けた奮起アタック	計算画面(内訳)
Uptime Scaled Exerted Attack Damage	稼働率を掛けた奮起アタックのダメージ	計算画面(内訳)
(pact cast time)	(契約のキャスト時間)	計算画面(内訳)
Uptime Scaled	稼働率を掛けた値	計算画面(内訳)
(average Pact modifier)	(契約の平均倍率)	計算画面(内訳)
(fist of war damage multiplier)	(フィストオブウォーのダメージ倍率)	計算画面(内訳)
(fist of war uptime ratio)	(フィストオブウォーの稼働率)	計算画面(内訳)
Critical Strike Bifurcates:	二重クリティカル:	計算画面(内訳)
(crit every 3rd use)	(3回に1回クリティカル)	計算画面(内訳)
(crit every 5th use)	(5回に1回クリティカル)	計算画面(内訳)
(crit every 6th use)	(6回に1回クリティカル)	計算画面(内訳)
(extra crit damage)	(追加のクリティカルダメージ)	計算画面(内訳)
(crit Bifurcates effect)	(二重クリティカルの効果)	計算画面(内訳)
Base damage:	基礎ダメージ:	計算画面(内訳)
(base damage from {})	({}からの基礎ダメージ)	計算画面(内訳)
(base damage multiplier)	(基礎ダメージ倍率)	計算画面(内訳)
(added damage)	(追加ダメージ)	計算画面(内訳)
(added damage multiplier)	(追加ダメージ倍率)	計算画面(内訳)
Hit damage:	ヒットダメージ:	計算画面(内訳)
(ruthless blow effect modifier)	(ルースレスの効果倍率)	計算画面(内訳)
(fist of war effect modifier)	(フィストオブウォーの効果倍率)	計算画面(内訳)
(aggregated warcry exerted effect modifier)	(ウォークライで奮起した効果の倍率の合計)	計算画面(内訳)
(aggregated max warcry exerted effect modifier)	(ウォークライで奮起した効果の最大倍率の合計)	計算画面(内訳)
Party Member	パーティーメンバー	計算画面(内訳)
(average from crits)	(クリティカルによる平均)	計算画面(内訳)
(damage from crits)	(クリティカルによるダメージ)	計算画面(内訳)
(average hit)	(平均ヒット)	計算画面(内訳)
(repeat damage total)	(繰り返しのダメージの合計)	計算画面(内訳)
(first hit)	(最初のヒット)	計算画面(内訳)
(total burst damage)	(バーストダメージの合計)	計算画面(内訳)
(average pvp hit)	(PvP の平均ヒット)	計算画面(内訳)
average damage	平均ダメージ	計算画面(内訳)
(average damage)	(平均ダメージ)	計算画面(内訳)
(hit rate)	(ヒット頻度)	計算画面(内訳)
(attack rate)	(アタック頻度)	計算画面(内訳)
(trigger rate)	(トリガー頻度)	計算画面(内訳)
(cast rate)	(キャスト頻度)	計算画面(内訳)
(DPS multiplier for this skill)	(このスキルの DPS 倍率)	計算画面(内訳)
(dps multiplier for this skill)	(このスキルの DPS 倍率)	計算画面(内訳)
(stack multiplier for this skill)	(このスキルのスタック倍率)	計算画面(内訳)
({} rate)	({}の頻度)	計算画面(内訳)
Total damage:	ダメージの合計:	計算画面(内訳)
(source damage)	(元のダメージ)	計算画面(内訳)
Damage from Crits:	クリティカルによるダメージ:	計算画面(内訳)
(source damage from crits)	(クリティカルによる元のダメージ)	計算画面(内訳)
Ratio of bleed stacks to maximum active bleeds:	最大の出血の数に対する出血のスタックの割合:	計算画面(内訳)
Average Bleed Roll:	出血の平均値:	計算画面(内訳)
(Bleed DoT Multi)	(出血の継続ダメージ倍率)	計算画面(内訳)
(Bleed DoT Multi for Crit)	(クリティカル時の出血の継続ダメージ倍率)	計算画面(内訳)
Total Bleed DPS:	出血の合計 DPS:	計算画面(内訳)
(damage rate modifier)	(ダメージ速度の倍率)	計算画面(内訳)
(avg bleed stacks)	(出血のスタックの平均)	計算画面(内訳)
(Capped Bleed DPS)	(上限後の出血 DPS)	計算画面(内訳)
{}% of Maximum Bleed DPS	出血の最大 DPS の {}%	計算画面(内訳)
(effect mult)	(効果の倍率)	計算画面(内訳)
(capped at {}%)	(上限 {}%)	計算画面(内訳)
(more/less effect of chill)	(冷却の効果の上昇/低下)	計算画面(内訳)
Effect	効果	計算画面(内訳)
(base value)	(基礎値)	計算画面(内訳)
(stored damage)	(蓄積ダメージ)	計算画面(内訳)
(impale damage multiplier)	(串刺しのダメージ倍率)	計算画面(内訳)
(OH impale damage multiplier)	(OH の串刺しのダメージ倍率)	計算画面(内訳)
(base {} damage)	(基礎{}ダメージ)	計算画面(内訳)
({} trauma)	(トラウマ {})	計算画面(内訳)
Max:	最大:	計算画面(内訳)
Base:	基礎:	計算画面(内訳)
(maximum life)	(最大ライフ)	計算画面(内訳)
(recovery rate modifier)	(回復速度の倍率)	計算画面(内訳)
Recharge rate:	リチャージ速度:	計算画面(内訳)
Effective Recharge rate:	実効リチャージ速度:	計算画面(内訳)
(faster start)	(開始が速い)	計算画面(内訳)
(base from {})	({}からの基礎)	計算画面(内訳)
Total life protected:	守られたライフの合計:	計算画面(内訳)
{} life ({} life is protected)	ライフ {}(ライフ {} が守られる)	計算画面(内訳)
(guard limit)	(ガードの上限)	計算画面(内訳)
Life: {}	ライフ: {}	計算画面(内訳)
TotalPool: {}	プールの合計: {}	計算画面(内訳)
Total Pool: {}	プールの合計: {}	計算画面(内訳)
Total Effective Dot Pool: {}	実効継続プールの合計: {}	計算画面(内訳)
x {} damage mult	x {} ダメージ倍率	計算画面(内訳)
Limited to Level {}	レベル {} まで	計算画面(内訳)
socket colour	ソケットの色	計算画面(内訳)
cast time	キャスト時間	計算画面(内訳)
Trigger rate:	トリガー頻度:	計算画面(内訳)
Skill Name	スキル名	計算画面(内訳)
Slot Name	欄の名前	計算画面(内訳)
cast rate	キャスト頻度	計算画面(内訳)
attack rate	アタック頻度	計算画面(内訳)
Triggered skill	トリガーされたスキル	計算画面(内訳)
Trigger	トリガー	計算画面(内訳)
Used by mirage	ミラージュが使う	計算画面(内訳)
This skill requires a Shield	このスキルには盾が必要です	計算画面
This skill requires a Staff	このスキルにはスタッフが必要です	計算画面
Skills of this type are disabled	この種類のスキルは無効です	計算画面
Max Level	最大レベル	計算画面
Max Quality	最大品質	計算画面
Socket Quality	ソケットの品質	計算画面
Mod: {*}	モッド: {}	計算画面(内訳)
Keyword: {*}	キーワード: {}	計算画面(内訳)
Skill #{}:	スキル #{}:	計算画面(内訳)
Skill Damage	スキルのダメージ	計算画面
Best Bleed DPS	最良の出血 DPS	計算画面
Full Impale DPS	串刺し込みの DPS	計算画面
Full Decay DPS	ディケイ込みの DPS	計算画面
Full DoT DPS	継続ダメージ込みの DPS	計算画面
{} Power Charges	パワーチャージ {}	計算画面(内訳)
{} Brutal Charges	ブルータルチャージ {}	計算画面(内訳)
{} Blitz Charges	ブリッツチャージ {}	計算画面(内訳)
{} Ghost Shrouds	ゴーストシュラウド {}	計算画面(内訳)
{} Crab Barriers	クラブバリア {}	計算画面(内訳)
{} Blood Charges	ブラッドチャージ {}	計算画面(内訳)
{} Spirit Charges	スピリットチャージ {}	計算画面(内訳)
stack	スタック	計算画面(内訳)
Skill type:	スキルの種類:	計算画面(内訳)
{} base	基礎 {}	計算画面(内訳の値)
{}% increased	{}% 増加	計算画面(内訳の値)
{}% reduced	{}% 減少	計算画面(内訳の値)
{}% more	{}% 上昇	計算画面(内訳の値)
{}% less	{}% 低下	計算画面(内訳の値)
Override:	上書き:	計算画面(内訳)
Modifier:	モッド:	計算画面(内訳)
Sentinel of Radiance	光輝のセンチネル	計算画面
Sentinel of Radiance Life override:	光輝のセンチネルのライフ(上書き):	条件設定画面
Overrides the automatically calculated Life of your Sentinel of Radiance that can be taken before yours.	プレイヤーより先にダメージを受ける光輝のセンチネルの、自動で計算したライフを上書きします。	条件設定画面(説明)
Show All Configurations	全ての設定を表示	条件設定画面
Hide Ineligible Configurations	使わない設定を隠す	条件設定画面
Note: if the account name contains non-ASCII characters it must be pasted into the textbox,\nnot typed manually.	注意: アカウント名に英数字以外の文字が含まれる場合は、\n手で入力せずに、入力欄に貼り付けてください。	読み込み/書き出し画面(2行の文)
Tip: After you finish importing a character, make sure you update the bandit choice,\nas it can only be imported by logging in above.	ヒント: キャラクターを読み込んだ後は、山賊クエストの選択を確認してください。\n山賊クエストの選択は、上でログインした時だけ読み込まれます。	読み込み/書き出し画面(2行の文)
Import By Account Name	アカウント名で読み込む	読み込み/書き出し画面
Import From Your Account	自分のアカウントから読み込む	読み込み/書き出し画面
Build Sharing	ビルドの共有	読み込み/書き出し画面
Character import status:	読み込みの状態:	読み込み/書き出し画面(欄に入る短い言葉)
Character import status: {*}	読み込みの状態: {}	読み込み/書き出し画面(欄に入る短い言葉)
Idle	待機中	読み込み/書き出し画面
Code is valid	コードは有効です	読み込み/書き出し画面・パーティー画面
JSON is valid	JSON は有効です	読み込み/書き出し画面
URL is valid ({*})	URL は有効です({})	読み込み/書き出し画面・パーティー画面
Error: {*}	エラー: {}	読み込み/書き出し画面
Fetched	取得済み	読み込み/書き出し画面
Fetch Characters	キャラクターを取得	読み込み/書き出し画面
Failed to retrieve character list.	キャラクターの一覧を取得できませんでした。	読み込み/書き出し画面
Character list successfully retrieved.	キャラクターの一覧を取得しました。	読み込み/書き出し画面
Export support	支援も書き出す	パーティー画面
Stats	ステータス	パーティー画面
FIRE	火	メモ画面(色のボタン)
COLD	冷気	メモ画面(色のボタン)
LIGHTNING	雷	メモ画面(色のボタン)
CHAOS	混沌	メモ画面(色のボタン)
STRENGTH	筋力	メモ画面(色のボタン)
DEXTERITY	器用さ	メモ画面(色のボタン)
INTELLIGENCE	知性	メモ画面(色のボタン)
NORMAL	ノーマル	メモ画面(色のボタン)
MAGIC	マジック	メモ画面(色のボタン)
RARE	レア	メモ画面(色のボタン)
UNIQUE	ユニーク	メモ画面(色のボタン)
Tree:	ツリー:	比較画面
Items:	アイテム:	比較画面
Skill gems:	スキルジェム:	比較画面
Support gems:	サポートジェム:	比較画面
Your Build	このビルド	比較画面
Yes	はい	比較画面
(not set)	(未設定)	比較画面
Imported from {*}	{}から読み込み	比較画面
Failed to decode build data	ビルドのデータを読み取れませんでした	比較画面
Compare Build	比較するビルド	比較画面
No comparison build loaded.	比較するビルドが読み込まれていません。	比較画面
Click Import... above to import a build to compare against.	上の「読み込み...」を押して、比較するビルドを読み込みます。	比較画面
Paste a build code or URL to import as comparison:	比較用に読み込むビルドのコードか URL を貼り付けてください:	比較画面(窓)
(empty group)	(空のグループ)	比較画面
(best socket)	(一番良いソケット)	比較画面
Compare power (gem): {*}	比較の強さ(ジェム): {}	比較画面
Compare power (support gem): {*}	比較の強さ(サポートジェム): {}	比較画面
Skill gem	スキルジェム	比較画面
Support gem	サポートジェム	比較画面
Compare Power Report	強さの比較の一覧	比較画面
Metric:	指標:	比較画面
Phys DPS:	物理 DPS:	比較画面
Ele DPS:	元素 DPS:	比較画面
Chaos DPS:	混沌 DPS:	比較画面
Total DPS:	合計 DPS:	比較画面
Crit	クリティカル	比較画面・計算画面
Charges:	チャージ:	比較画面
Quality:	品質:	比較画面
-- Jewels --	-- ジュエル --	比較画面
Group	グループ	比較画面・条件設定画面
Calc Mode	計算方法	比較画面
Calc time: {} ms	計算時間: {} ms	計算画面
Check for Update	更新を確認	設定画面
Dev Mode	開発モード	設定画面
Build List	ビルドの一覧	上の帯
Update	更新	窓
Ok	OK	窓
Help (web)	ヘルプ(Web)	ヘルプ画面
Boss	ボス	条件設定画面(▼の一覧)
weapon	武器	計算画面(内訳)
(total average number of hits you can take)	(耐えられるヒット数の平均の合計)	計算画面(内訳)
= {}% over 4 seconds	= 4秒間で {}%	計算画面(内訳)
casts per second	キャスト/秒	計算画面(内訳)
= {} casts per second	= {} キャスト/秒	計算画面(内訳)
Maximum hit is calculated in reverse -	最大被弾は逆から計算します:	計算画面(内訳)
from health pools, via damage reductions, to the max hit:	ライフなどの量から、ダメージ軽減を通して最大被弾を求めます:	計算画面(内訳)
(used pool)	(使った量)	計算画面(内訳)
(modifiers to damage taken)	(受けるダメージの倍率)	計算画面(内訳)
maximum survivable enemy damage	耐えられる敵のダメージの最大	計算画面(内訳)
Such a hit would drain the following resources:	そのヒットは次の量を減らします:	計算画面(内訳)
({} remaining)	(残り {})	計算画面(内訳)
Maximum hit damage breakdown	最大被弾の内訳	計算画面(内訳)
Pool	量	計算画面(内訳の列)
Incoming	受けるダメージ	計算画面(内訳の列)
Multi	倍率	計算画面(内訳の列)
Mult	倍率	計算画面(内訳の列)
Final	最終	計算画面(内訳の列)
Taken	受ける	計算画面(内訳の列)
{}% as {}	{}% を{}として	計算画面(内訳)
(chance to be hit by an Average hit)	(平均ヒットを受ける確率)	計算画面(内訳)
Base: {}	基礎: {}	計算画面(内訳)
Max: {}	最大: {}	計算画面(内訳)
Min: {}	最小: {}	計算画面(内訳)
Total: {}	合計: {}	計算画面(内訳)
rounded up to nearest server tick	サーバーの更新間隔に切り上げ	計算画面(内訳)
Enemy level: {}	敵のレベル: {}	計算画面(内訳)
(can be overridden in the Configuration tab)	(条件設定画面で上書きできます)	計算画面(内訳)
Enemy evasion: {}	敵の回避力: {}	計算画面(内訳)
Approximate hit chance: {}%	命中率の目安: {}%	計算画面(内訳)
Dmg Derivation:	ダメージの求め方:	計算画面(内訳)
min combined sources + (max combined sources - min combined sources) * average ignite roll	元の合計の最小 + (元の合計の最大 - 元の合計の最小) × 発火の平均値	計算画面(内訳)
(Ignite DoT Multi)	(発火の継続ダメージ倍率)	計算画面(内訳)
seconds per attack	秒/アタック	計算画面(内訳)
= {} seconds per attack	= {} 秒/アタック	計算画面(内訳)
Chance on Non-crit: {}%	クリティカル以外の確率: {}%	計算画面(内訳)
Chance on Crit: {}%	クリティカル時の確率: {}%	計算画面(内訳)
(physical damage reduction)	(物理ダメージ軽減率)	計算画面(内訳)
Portion of total damage: {}%	ダメージ全体に占める割合: {}%	計算画面(内訳)
(chance to hit)	(命中率)	計算画面(内訳)
Resistance: {}	耐性: {}	計算画面(内訳)
enemy attack/cast time	敵のアタック・キャスト時間	計算画面(内訳)
= {} seconds	= {} 秒	計算画面(内訳)
(total time it would take to die)	(死ぬまでにかかる時間の合計)	計算画面(内訳)
Dot Damage Taken modifier: {}	受ける継続ダメージの倍率: {}	計算画面(内訳)
(modifiers to enemy damage)	(敵のダメージの倍率)	計算画面(内訳)
(enemy crit effect)	(敵のクリティカルの効果)	計算画面(内訳)
Total damage taken from the enemy after taken as	「〜として受ける」の後の、敵から受けるダメージの合計	計算画面(内訳)
{} Overkill damage	オーバーキルダメージ {}	計算画面(内訳)
Non-bypassed Energy Shield: {}	貫通されないエナジーシールド: {}	計算画面(内訳)
Final {} Damage taken:	最終的に受ける{}ダメージ:	計算画面(内訳)
{} incoming damage	受けるダメージ {}	計算画面(内訳)
({} total)	(合計 {})	計算画面(内訳)
Total damage from the enemy	敵からのダメージの合計	計算画面(内訳)
Total damage taken after mitigation	軽減後に受けるダメージの合計	計算画面(内訳)
Rage Regeneration:	憤怒の自動回復:	計算画面(内訳)
Ailment mode: {}	状態異常の計算方法: {}	計算画面(内訳)
(can be changed in the Configuration tab)	(条件設定画面で変更できます)	計算画面(内訳)
NOTE: Having any energy shield when the hit occurs grants 50% chance to avoid stun.	注意: ヒットの時にエナジーシールドが少しでもあると、50%の確率でスタンを無効化します。	計算画面(内訳)
POB only applies this modifier when ES > Total incoming damage.	PoB では、ES が受けるダメージの合計より多い時だけ、このモッドを使います。	計算画面(内訳)
(number of hits)	(ヒット数)	計算画面(内訳)
(stun multiplier)	(スタンの倍率)	計算画面(内訳)
(effective enemy stun damage)	(敵の実効スタンダメージ)	計算画面(内訳)
(stun threshold)	(スタンのしきい値)	計算画面(内訳)
({}% per second)	(毎秒 {}%)	計算画面(内訳)
(maximum mana)	(最大マナ)	計算画面(内訳)
(maximum energy shield)	(最大エナジーシールド)	計算画面(内訳)
percentage of mana to maximum leech	最大リーチに対するマナの割合	計算画面(内訳)
(percentage of mana to maximum leech rate)	(最大リーチ速度に対するマナの割合)	計算画面(内訳)
percentage of life to maximum leech	最大リーチに対するライフの割合	計算画面(内訳)
(percentage of life to maximum leech rate)	(最大リーチ速度に対するライフの割合)	計算画面(内訳)
percentage of energy shield to maximum leech	最大リーチに対するエナジーシールドの割合	計算画面(内訳)
(percentage of energy shield to maximum leech rate)	(最大リーチ速度に対するエナジーシールドの割合)	計算画面(内訳)
This is the average roll of an ignite affecting the enemy if you are constantly attacking	攻撃し続けた時に、敵に付いている発火の平均値です	計算画面(内訳)
If attacking constantly, your average strongest Ignite currently achieves {}% of its max damage	攻撃し続けた時、一番強い発火は、平均で最大ダメージの {}% になります	計算画面(内訳)
(averaging <= {} ignites)	(発火 {} 個以下で平均)	計算画面(内訳)
(frost shield limit)	(フロストシールドの上限)	計算画面(内訳)
(portion taken from frost shield)	(フロストシールドが受ける割合)	計算画面(内訳)
(portion taken from life and energy shield)	(ライフとエナジーシールドが受ける割合)	計算画面(内訳)
(portion taken from life)	(ライフが受ける割合)	計算画面(内訳)
NOTE: Calculation uses a Weighted Avg formula	注意: 加重平均の式で計算します	計算画面(内訳)
(chance to ignite)	(発火の確率)	計算画面(内訳)
(Ignite Duration / Attack Time)	(発火の持続時間 / アタック時間)	計算画面(内訳)
(max number of stacks)	(スタックの最大数)	計算画面(内訳)
Average enemy accuracy: {}	敵の平均命中力: {}	計算画面(内訳)
Approximate evade chance: {}%	回避率の目安: {}%	計算画面(内訳)
Effective Evasion: {}	実効回避力: {}	計算画面(内訳)
Approximate projectile evade chance: {}%	投射物の回避率の目安: {}%	計算画面(内訳)
Approximate melee evade chance: {}%	近接の回避率の目安: {}%	計算画面(内訳)
+ Enemy Pen: {}	+ 敵の貫通: {}	計算画面(内訳)
Energy Shield Regeneration:	エナジーシールドの自動回復:	計算画面(内訳)
(effective movement speed modifier)	(実効移動スピードの倍率)	計算画面(内訳)
(total incoming damage)	(受けるダメージの合計)	計算画面(内訳)
(total damage you can take)	(受けられるダメージの合計)	計算画面(内訳)
(chance for block to fail)	(ブロックに失敗する確率)	計算画面(内訳)
(block effect)	(ブロックの効果)	計算画面(内訳)
(of damage taken from an Average hit)	(平均ヒットから受けるダメージに対して)	計算画面(内訳)
Disable {*} Bypass	{} のバイパスを無効	条件設定画面(名前の日本語が無い時は英語のまま)
{*} Curse Disable:	{} の呪いを無効:	条件設定画面(名前の日本語が無い時は英語のまま)
Do you have {*}'s Buff?	{} のバフがある?	条件設定画面(名前の日本語が無い時は英語のまま)
Enable Holy Relic's Boon Aura:	ホーリーレリックの恩恵のオーラを有効:	条件設定画面
This config option is conditional with missing source and is invalid.	この設定は、条件の元が無いため無効です。	条件設定画面(説明)
Damage taken	受けるダメージ	計算画面(内訳)
Selecting an influence here will also allow the modifier dropdowns to contain influenced mods.	ここで影響を選択すると、モッドの▼の一覧に、影響を受けたモッドも出ます。	アイテム画面(アイテムを作成の窓の説明)
Show only differences	差分だけを表示	比較画面
Overlay comparison	重ねて比較	比較画面
Expanded mode	広げて表示	比較画面
{}% over 4 seconds	4秒間で {}%	計算画面(内訳)
from {*}: {}	{} から: {}	計算画面(内訳)
This part of the hit drains the following resources:	ヒットのこの部分は、次の量を減らします:	計算画面(内訳)
Overkill damage	オーバーキルダメージ	計算画面(内訳)
DoT Multiplier:	継続ダメージ倍率:	計算画面(内訳)
(Number of mitigated hits)	(軽減したヒットの数)	計算画面(内訳)
(Chance to even be hit)	(そもそもヒットを受ける確率)	計算画面(内訳)
Mod Flag Or	いずれかの種類	計算画面(内訳のメモ)
Attack	アタック	計算画面(内訳のスキルの種類)
Cast	キャスト	計算画面(内訳のスキルの種類)
Dot	継続ダメージ	計算画面(内訳のスキルの種類)
Area	範囲	計算画面(内訳のスキルの種類)
Ailment	状態異常	計算画面(内訳のスキルの種類)
Melee Hit	近接ヒット	計算画面(内訳のスキルの種類)
Weapon	武器	計算画面(内訳のスキルの種類)
Axe	斧	計算画面(内訳のスキルの種類)
Mace	メイス	計算画面(内訳のスキルの種類)
Sword	剣	計算画面(内訳のスキルの種類)
Unarmed	素手	計算画面(内訳のスキルの種類)
Weapon 1 H	片手武器	計算画面(内訳のスキルの種類)
Weapon 2 H	両手武器	計算画面(内訳のスキルの種類)
Weapon Melee	近接武器	計算画面(内訳のスキルの種類)
Weapon Ranged	遠隔武器	計算画面(内訳のスキルの種類)
Totem	トーテム	計算画面(内訳のスキルの種類)
Trap	トラップ	計算画面(内訳のスキルの種類)
Mine	マイン	計算画面(内訳のスキルの種類)
Warcry	ウォークライ	計算画面(内訳のスキルの種類)
Movement	移動	計算画面(内訳のスキルの種類)
Vaal	ヴァール	計算画面(内訳のスキルの種類)
Brand	ブランド	計算画面(内訳のスキルの種類)
Arrow	矢	計算画面(内訳のスキルの種類)
Channelling	チャネリング	計算画面(内訳のスキルの種類)
Herald	ヘラルド	計算画面(内訳のスキルの種類)
Link	リンク	計算画面(内訳のスキルの種類)
Name (optional):	名前(任意):	比較画面(窓の入力欄)
You can use Ctrl +/- (or Ctrl+Scroll) to zoom in and out and Ctrl+0 to reset.\nThis field also supports different colors.  Using the caret symbol (^) followed by a Hex code or a number (0-9) will set the color.\nBelow are some common color codes PoB uses:	Ctrl +/-(または Ctrl+ホイール)で拡大・縮小、Ctrl+0 で元の大きさに戻します。\nこの欄では色も使えます。キャレット記号(^)の後に16進数のコードか数字(0〜9)を付けると、色が変わります。\nPoB でよく使う色のコード:	メモ画面(3行の説明)
To import a build it must be exported with "Export support" enabled in the import/export tab\nAuras with the highest effect will take priority, your curses will take priority over a support's\n\nAll of these effects can be found in the Calcs tab	読み込むビルドは、読み込み/書き出し画面で\n「支援も書き出す」にチェックマークを入れて書き出してください。\n効果が一番高いオーラが優先されます。呪いは、味方の物よりプレイヤーの物が優先されます。\n\nこれらの効果は全て、計算画面で確かめられます。	パーティー画面(説明。行の頭の字下げを除いた文)
Application options	アプリの設定	設定画面(見出し)
Build-related options	ビルドの設定	設定画面(見出し)
Based on Openarl's Path of Building	Openarl の Path of Building を元にしています	ヘルプ画面
GitHub page:	GitHub のページ:	ヘルプ画面
(ruthless)	(ルースレス)	ツリー画面(ツリーの Version の一覧)
(ruthless alternate)	(ルースレス・別のツリー)	ツリー画面(ツリーの Version の一覧)
(alternate)	(別のツリー)	ツリー画面(ツリーの Version の一覧)
Global	全体	計算画面(内訳)
Logging in... ({}) - URL copied to clipboard{*}	ログイン中...(残り {} 秒){}	読み込み/書き出し画面(pob.cool では URL がクリップボードにコピーされないので、その部分は訳さない)
Authenticated	認証済み	読み込み/書き出し画面(ログインの状態)
Retrieving character list...	キャラクターの一覧を取得中...	読み込み/書き出し画面(読み込みの状態)
Retrieving character passive tree...	キャラクターのパッシブツリーを取得中...	読み込み/書き出し画面(読み込みの状態)
Retrieving character items...	キャラクターの装備を取得中...	読み込み/書き出し画面(読み込みの状態)
Account profile is private or does not exist.	アカウントのプロフィールが非公開か、アカウントが存在しません。	読み込み/書き出し画面(読み込みの状態)
Account name is incorrect.	アカウント名が正しくありません。	読み込み/書き出し画面(読み込みの状態)
Error retrieving character list, try again ({*})	キャラクターの一覧を取得できませんでした({})	読み込み/書き出し画面(欄に入る短い言葉)
Error processing character list, try again later	キャラクターの一覧を処理できませんでした。後でもう一度試してください	読み込み/書き出し画面(読み込みの状態)
The account has no characters to import.	このアカウントには、読み込めるキャラクターがありません。	読み込み/書き出し画面(読み込みの状態)
Error importing character data, try again ({*})	キャラクターのデータを読み込めませんでした({})	読み込み/書き出し画面(欄に入る短い言葉)
Failed to retrieve character data, try again.	キャラクターのデータを取得できませんでした。もう一度試してください。	読み込み/書き出し画面(読み込みの状態)
Response code: {}	応答コード: {}	読み込み/書き出し画面(エラーの番号)
Auth token is invalid. Please login again.	認証の情報が無効です。もう一度ログインしてください。	読み込み/書き出し画面(ログインのエラー)
Could not import: {*}	読み込めませんでした: {}	読み込み/書き出し画面(ログインのエラー)
Could not import character	キャラクターを読み込めませんでした	読み込み/書き出し画面(ログインのエラー)
No auth token	認証の情報がありません	読み込み/書き出し画面(ログインのエラー)
OAuth state mismatch	認証の確認の値が一致しません	読み込み/書き出し画面(ログインのエラー)
Malformed response	応答の形が正しくありません	読み込み/書き出し画面(ログインのエラー)
PoE authorization window timed out	認証の窓が時間切れになりました	読み込み/書き出し画面(pob.cool のログインのエラー)
Unable to open the PoE authorization window	認証の窓を開けません(ポップアップの許可が必要)	読み込み/書き出し画面(pob.cool のログインのエラー。欄に入る短い言葉)
Path of Exile authorization failed	Path of Exile の認証に失敗しました	読み込み/書き出し画面(pob.cool のログインのエラー)
Path of Exile authorization did not update the application session	認証が反映されませんでした	読み込み/書き出し画面(pob.cool のログインのエラー。欄に入る短い言葉)
Auth0 token did not contain a PoE access token	ログインの情報に認証の情報がありません	読み込み/書き出し画面(pob.cool のログインのエラー。欄に入る短い言葉)
Error retrieving character list, try again (Response code: 429)	取得の回数が多すぎて断られました(応答コード: 429)	読み込み/書き出し画面(GGG の取得の回数の制限)
Delete Unused	未使用を削除	POE2: Items 画面(このビルドの装備一覧)
Custom:	カスタム:	POE2: Items 画面
Copy Trade URL	トレードの URL をコピー	POE2: Tree 画面(ジュエルの一覧)
Copy Next Trade URL	次のトレードの URL をコピー	POE2: Tree 画面(ジュエルの一覧)
Search Results:	検索結果:	POE2: Tree 画面
Show All	全て表示	POE2: ビルドの画面
Delete Skill Set	スキル構成を削除	POE2: Skills 画面(スキル構成の窓)
Delete Loadout	構成を削除	POE2: 上の帯(構成の管理の窓)
Rename Loadout	構成の名前を変更	POE2: 上の帯(構成の管理の窓)
Copy Loadout	構成をコピー	POE2: 上の帯(構成の管理の窓)
New/Copy Custom	個別に作成・コピー	POE2: 上の帯(構成の管理の窓。ボタンの幅に入る言葉)
Copy from Tree:	ツリーからコピー:	POE2: 上の帯(構成の管理の窓)
Copy from Item Set:	装備セットからコピー:	POE2: 上の帯(構成の管理の窓)
Copy from Skill Set:	スキル構成からコピー:	POE2: 上の帯(構成の管理の窓)
Copy from Config Set:	条件セットからコピー:	POE2: 上の帯(構成の管理の窓)
Distance to enemy:	敵との距離:	POE2: 条件設定画面
Updates are limited to once per hour and not necessary more than once per day	更新は1時間に1回までです。1日に2回以上更新する必要はありません。	POE2: トレードの窓(通貨の換算レートの説明)
To start importing a character, select your character's realm:	キャラクターを読み込むには、キャラクターの機種を選択してください:	POE2: 読み込み/書き出し画面
Note: \x60count\x60 numeric value scales the DPS of associated skill by a scalar.	注意: 「数」の値は、そのスキルの DPS に掛ける倍率です。	POE2: Skills 画面
World area not found:	エリアが見つかりません:	POE2: スペクターの窓
{} Warnings	警告 {}件	左の一覧の下(注意の数)
You have too many passive points allocated	パッシブポイントを割り当てすぎています	左の一覧の下(注意の窓)
You have too many ascendancy points allocated	アセンダンシーポイントを割り当てすぎています	左の一覧の下(注意の窓)
You have too many secondary ascendancy points allocated	2つ目のアセンダンシーのポイントを割り当てすぎています	左の一覧の下(注意の窓)
You do not have enough {} to use: {*}	{}が足りないため、使用できません: {}	左の一覧の下(注意の窓)
You do not have enough {}% to use: {*}	{}の割合が足りないため、使用できません: {}	左の一覧の下(注意の窓)
Energy Shield and Mana	エナジーシールドとマナ	左の一覧の下(注意の窓)
You have more than one Aspect skill active	アスペクトスキルが2つ以上有効になっています	左の一覧の下(注意の窓)
You are exceeding jewel limit with the jewel {*}	ジュエルの装備数の上限を超えています: {}	左の一覧の下(注意の窓)
You have too many gems in your {} slot	{}の欄のジェムが多すぎます	左の一覧の下(注意の窓)
You have too many gems in your {*} socket group	ソケットグループ「{}」のジェムが多すぎます	POE2: 左の一覧の下(注意の窓)
You have eligible items missing an anoint: {*}	アノイントできるのに、アノイントしていない装備があります: {}	左の一覧の下(注意の窓)
{} exceeds in game limit	{} がゲームの上限を超えています	左の一覧の下(注意の窓)
Minion Bleed DPS	ミニオンの出血 DPS	左の一覧の下(注意の窓)
Minion Ignite DPS	ミニオンの発火 DPS	左の一覧の下(注意の窓)
Minion Poison dps	ミニオンの毒 DPS	左の一覧の下(注意の窓)
You do not meet the Strength requirement of {*}	筋力が足りないため、{}を使用できません	左の一覧の下(注意の窓)
You do not meet the Dexterity requirement of {*}	器用さが足りないため、{}を使用できません	左の一覧の下(注意の窓)
You do not meet the Intelligence requirement of {*}	知性が足りないため、{}を使用できません	左の一覧の下(注意の窓)
You do not meet the Omniscience requirement of {*}	オムニセンスが足りないため、{}を使用できません	左の一覧の下(注意の窓)
your total Strength support gems.	筋力のサポートジェムの合計	POE2: 左の一覧の下(注意の窓)
your total Dexterity support gems.	器用さのサポートジェムの合計	POE2: 左の一覧の下(注意の窓)
your total Intelligence support gems.	知性のサポートジェムの合計	POE2: 左の一覧の下(注意の窓)
You do not have enough Accuracy for {}	命中力が足りないため、{}の条件を満たしていません	左の一覧の下(注意の窓)
Your unreserved Life is below 1	リザーブしていないライフが1未満です	左の一覧の下(注意の窓)
Your unreserved Mana is negative	リザーブしていないマナが0未満です	左の一覧の下(注意の窓)
You have allocated {} too many weapon set 1 passives	武器セット1のパッシブを、{}ポイント割り当てすぎています	POE2: 左の一覧の下(注意の窓)
You have allocated {} too many weapon set 2 passives	武器セット2のパッシブを、{}ポイント割り当てすぎています	POE2: 左の一覧の下(注意の窓)
You have {} Weapon set 1 passives available	武器セット1のパッシブポイントが、{}ポイント残っています	POE2: 左の一覧の下(注意の窓)
You have {} Weapon set 2 passives available	武器セット2のパッシブポイントが、{}ポイント残っています	POE2: 左の一覧の下(注意の窓)
You have too many gem groups allocated. Max allowed is {}. You have {} non-item/non-granted gem groups allocated.	ジェムのグループが多すぎます。上限は{}で、今は{}です(装備などで付与された物を除く)。	POE2: 左の一覧の下(注意の窓)
Are you sure you want to delete build:\n{*}\nThis cannot be undone.	次のビルドを削除しますか？\n{}\nこの操作は元に戻せません。	ビルドの一覧(削除の確認)
The folder is not empty.\nAre you sure you want to delete folder:\n{*}\nThis cannot be undone.	フォルダが空ではありません。\n次のフォルダを削除しますか？\n{}\nこの操作は元に戻せません。	ビルドの一覧(削除の確認)
The folder is not empty.	フォルダが空ではありません。	ビルドの一覧
Couldn't rename '{*}' to '{*}': {*}	「{}」の名前を「{}」に変更できませんでした: {}	窓
Couldn't copy build: {*}	ビルドをコピーできませんでした: {}	ビルドの一覧
Enter the new name for this folder:	このフォルダの新しい名前:	ビルドの一覧
Enter the new name for this build:	このビルドの新しい名前:	ビルドの一覧
Confirm Delete	削除の確認	ビルドの一覧
Confirm Folder Delete	フォルダの削除の確認	ビルドの一覧
Enter folder name:	フォルダの名前:	ビルドの一覧
A folder cannot be copied into itself.	フォルダを、そのフォルダの中にコピーすることはできません。	ビルドの一覧
A folder cannot be moved into itself.	フォルダを、そのフォルダの中に移動することはできません。	ビルドの一覧
Delete Folder	フォルダを削除	ビルドの一覧
See All	全て表示	ビルドの一覧
Similar Builds	似ているビルド	ビルドの一覧
Sort by Class	クラス順	ビルドの一覧
Sort by Last Edited	最終更新順	ビルドの一覧
Game Version	ゲームの Version	ビルドの画面
Delete Config Set	条件セットを削除	条件設定画面(条件セットの窓)
Enter name for this config set:	この条件セットの名前:	条件設定画面(条件セットの窓)
Enter name for this item set:	この装備セットの名前:	Items 画面(装備セットの窓)
Enter name for this passive tree:	このツリーの名前:	Tree 画面(ツリーの管理の窓)
Enter name for this skill set:	このスキル構成の名前:	Skills 画面(スキル構成の窓)
Enter passive tree link:	ツリーのリンクを入力:	Tree 画面(読み込みの窓)
Passive tree link:	ツリーのリンク:	Tree 画面(書き出しの窓)
Convert	変換	Tree 画面(Version の変換の窓)
Copy + Convert	コピーして変換	Tree 画面(Version の変換の窓)
Building Tree...	計算しています...	Tree 画面(強さの一覧)
Show Allocated	割り当て済み	Tree 画面(強さの一覧)
Show Unallocated	未割り当て	Tree 画面(強さの一覧)
Show Unallocated & Clusters	未割り当てとクラスター	Tree 画面(強さの一覧)
Node Name	ノードの名前	Tree 画面(強さの一覧)
Node	ノード	Items 画面
Points	ポイント	Tree 画面(強さの一覧)
Per Point	1ポイントあたり	Tree 画面(強さの一覧)
Add Dexterity	器用さの追加	Tree 画面(タイムレスジュエルの窓)
Add Strength	筋力の追加	Tree 画面(タイムレスジュエルの窓)
Abrasive (Attack)	研磨(アタック)	Items 画面(カタリストの欄)
Accelerating (Speed)	加速(スピード)	Items 画面(カタリストの欄)
Dextral (Suffix)	右側(接尾)	Items 画面(カタリストの欄)
Fertile (Life & Mana)	生命力(ライフとマナ)	Items 画面(カタリストの欄)
Imbued (Caster)	教示(キャスター)	Items 画面(カタリストの欄)
Intrinsic (Attribute)	本質(能力値)	Items 画面(カタリストの欄)
Noxious (Physical & Chaos Damage)	有毒(物理と混沌ダメージ)	Items 画面(カタリストの欄)
Prismatic (Resistance)	プリズム(耐性)	Items 画面(カタリストの欄)
Sinistral (Prefix)	左側(接頭)	Items 画面(カタリストの欄)
Tempering (Defense)	焼き直し(防御)	Items 画面(カタリストの欄)
Turbulent (Elemental)	大荒れ(元素)	Items 画面(カタリストの欄)
Unstable (Critical)	不安定(クリティカル)	Items 画面(カタリストの欄)
Life and Mana	ライフとマナ	装備の窓(カタリストの品質)
Physical and Chaos	物理と混沌	装備の窓(カタリストの品質)
Add Crucible Modifier to Item	クルーシブルモッドの追加	Items 画面(窓の題)
Add Crucible mod...	クルーシブル追加...	Items 画面(ボタンの幅に入る言葉)
Delve Drop-restricted	デルブ限定ドロップ	Items 画面(モッドの追加の窓)
Incursion Drop-restricted	インカージョン限定ドロップ	Items 画面(モッドの追加の窓)
Eater of Worlds	イーター・オブ・ワールズ	Items 画面(暗黙モッドの窓)
Searing Exarch	シアリング・エグザーク	Items 画面(暗黙モッドの窓)
Effective flask stats:	フラスコの実際の効果:	装備の窓(フラスコ)
Effective tincture stats:	チンキの実際の効果:	装備の窓(チンキ)
Graft 1	グラフト1	Items 画面
Graft 2	グラフト2	Items 画面
Notable positions (relative to entrance):	ノータブルの位置(入口からの順):	Items 画面(クラスタージュエル)
Exceptional	希少	Skills 画面(サポートジェムの表示)
Non-Exceptional	希少以外	Skills 画面(サポートジェムの表示)
Remove this imbued support.	この付与サポートを外します。	Skills 画面
# of Empty Sockets:	空のソケットの数:	トレードの窓
# of Links:	リンクの数:	トレードの窓
Acceptable Range is: 1 to 10	入力できる範囲: 1〜10	トレードの窓
Blocked Stats	除外する効果	トレードの窓
Required Stats	必要な効果	トレードの窓
Click to modify this stats weight multiplier.	クリックすると、この効果の重みの倍率を変更します。	トレードの窓
Control + click to open in web-browser	Ctrl キーを押しながらクリックすると、ブラウザで開きます	トレードの窓
Copy Current	現在の物を写す	トレードの窓
Keep regular	通常のみ残す	トレードの窓
Keep regular+presence	条件付きも残す	トレードの窓
Corrupted Mods:	コラプトモッド:	トレードの窓
Eldritch Mods:	エルドリッチモッド:	トレードの窓
Scourge Mods:	スカージモッド:	トレードの窓
Talisman Mods:	タリスマンモッド:	トレードの窓
Currently sorting by:	現在の並べ替え:	トレードの窓
Dagger: Rune Dagger	短剣: ルーンの短剣	トレードの窓
One Handed Sword: Thrusting	片手剣: 刺突剣	トレードの窓
Staff: Warstaff	スタッフ: ウォースタッフ	トレードの窓
Jewel: Abyss	ジュエル: アビス	トレードの窓
Shield: Armour	盾: アーマー	トレードの窓
Shield: Armour/Energy Shield	盾: アーマー/エナジーシールド	トレードの窓
Shield: Armour/Evasion	盾: アーマー/回避力	トレードの窓
Shield: Energy Shield	盾: エナジーシールド	トレードの窓
Shield: Evasion	盾: 回避力	トレードの窓
Shield: Evasion/Energy Shield	盾: 回避力/エナジーシールド	トレードの窓
Each page fetches up to 10 items.	1ページで、最大10個のアイテムを取得します。	トレードの窓
Enter a valid trade URL	正しいトレード URL を入力してください	トレードの窓
Execute	実行	トレードの窓
Include all {} mods:	{}の全モッドを含める:	トレードの窓
Include mods that could not have a weight calculated for them at weight 0.	重みを計算できなかったモッドも、重み 0 で含めます。	トレードの窓
Jewel Slot:	ジュエルの欄:	トレードの窓
Ring Slot:	指輪の欄:	トレードの窓
Max Price:	最高価格:	トレードの窓
Mirrored Items:	ミラー状態のアイテム:	トレードの窓
Please Wait	お待ちください	トレードの窓
Query Options	検索の設定	トレードの窓
Requires an active Jewel Socket	有効なジュエルソケットが必要です	トレードの窓
Score Breakdown:	点数の内訳:	トレードの窓
Sorts the weights by the stats selected multiplied by a value	選択した効果に値を掛けて、重みの順に並べ替えます	トレードの窓
Specify maximum number of item pages to retrieve per search from PoE Trade.	1回の検索で、トレードサイトから取得するページ数の上限を指定します。	トレードの窓
Stat to Sort By:	並べ替えに使う効果:	トレードの窓
You must log in to use the search feature	検索を使うには、ログインが必要です	トレードの窓
Available Spectres:	選択できるスペクター:	スペクターの窓
Spectres in Build:	ビルドのスペクター:	スペクターの窓
Common:	共通:	比較画面
Name (optional)	名前(省略可)	比較画面
Mod Browser	モッドの一覧	条件設定画面
# {} = # {}:	{}の数 = {}の数:	条件設定画面
Ignore the effects of things which disable items, like Bringer of Rain	アイテムを無効にする効果を無視します(Bringer of Rain など)。	条件設定画面(説明)
Overrides the automatically calculated total Life of your Spectres that can be taken before yours (used by Jinxed Juju).	自分より先にダメージを受けるスペクターのライフの合計を、自動で計算した値の代わりに使います(Jinxed Juju で使用)。	条件設定画面(説明)
Vaal Rejuv. Totem	=Vaal Rejuvenation Totem	計算画面
<No matches>	<一致する物がありません>	▼の一覧
Main Hand weapon is not usable with this skill	メインハンドの武器では使用できません	左の一覧(スキルが無効な理由)
Off Hand weapon is not usable with this skill	オフハンドの武器では使用できません	左の一覧(スキルが無効な理由)
No usable weapon equipped	使用できる武器を装備していません	左の一覧(スキルが無効な理由)
This skill is supported by more than one trigger	2つ以上のトリガーでサポートされています	左の一覧(スキルが無効な理由)
This skill requires reserving Mana	マナのリザーブが必要です	左の一覧(スキルが無効な理由)
This skill is requires you to be phasing	透明化が必要です	左の一覧(スキルが無効な理由)
{*} requires recent kills	{}には、直近のキルが必要です	左の一覧(スキルが無効な理由)
{*} requires Ignited enemies	{}には、発火状態の敵が必要です	左の一覧(スキルが無効な理由)
Not enough {*} stages to trigger this skill	{}のステージが足りません	左の一覧(スキルが無効な理由)
No {*} active skill found	{}で使うスキルがありません	左の一覧(スキルが無効な理由)
No active skill for {*} found	{}で使うスキルがありません	左の一覧(スキルが無効な理由)
DPS reported assuming Self-Cast	自分でキャストする想定の DPS です	左の一覧(スキルの注記)
Triggered by a Crit from {*}	{}のクリティカルでトリガー	左の一覧(スキルの注記)
Copy Config from Compare Build	比較するビルドから条件設定をコピー	比較画面
Difference	差	比較画面
Preview	プレビュー	ビルドの一覧
Reset Node	ノードを元に戻す	Tree 画面
Tattoo Count:	タトゥーの数:	Tree 画面
Missing slot	欄がありません	トレードの窓
Shrink with PoEURL	PoEURL で短縮	Tree 画面(書き出しの窓)
PoEURL Shortener	PoEURL での短縮	Tree 画面(書き出しの窓)
Sorting {}%	並べ替え中 {}%	Skills 画面(ジェムの欄)
Chaos Golem	=Summon Chaos Golem	条件設定画面(公式データのジェムの名前)
Stone Golem	=Summon Stone Golem	条件設定画面(公式データのジェムの名前)
(empty)	(なし)	POE2: 比較画面
All items:	全てのアイテム:	POE2: Items 画面
Allocate	割り当て	POE2: Tree 画面
Choose Attribute	能力値の選択	POE2: Tree 画面(窓の題)
Copy Config Set	条件セットをコピー	POE2: 条件設定画面(条件セットの窓)
Copy Item Set	装備セットをコピー	POE2: Items 画面(装備セットの窓)
Copy Skill Set	スキル構成をコピー	POE2: Skills 画面(スキル構成の窓)
Create Config Set	条件セットを作成	POE2: 条件設定画面(条件セットの窓)
Create Item Set	装備セットを作成	POE2: Items 画面(装備セットの窓)
Create Skill Set	スキル構成を作成	POE2: Skills 画面(スキル構成の窓)
Create Custom Loadout	構成を個別に作成	POE2: 上の帯(構成の管理の窓)
Manage Loadouts	構成の管理	POE2: 上の帯(構成の管理の窓)
Enter name for new config set:	新しい条件セットの名前:	POE2: 条件設定画面(条件セットの窓)
Enter name for new item set:	新しい装備セットの名前:	POE2: Items 画面(装備セットの窓)
Enter name for new skill set:	新しいスキル構成の名前:	POE2: Skills 画面(スキル構成の窓)
Currency Conversion rates are pulled from PoE Ninja	カレンシーの換算レートは、poe.ninja から取得します	POE2: トレードの窓
Get Currency Conversion Rates	カレンシーの換算レートを取得	POE2: トレードの窓
Default item quality:	アイテムの初期品質:	POE2: 設定画面
Set the default quality that will be applied to newly created or pasted items.	新しく作成したアイテムと、貼り付けたアイテムに付ける品質の初期値です。	POE2: 設定画面(説明)
Requires PoB to restart for it to take effect	PoB の再起動後に反映されます	POE2: 設定画面(説明)
Not Corrupted	コラプト状態ではない	POE2: Skills 画面
Corrupted Item	コラプト状態のアイテム	POE2: Items 画面
Protect allocated nodes during search.	検索の時に、割り当て済みのノードを残します。	POE2: Tree 画面
This can be useful if transforming certain notables would break your build.	一部のノータブルが変わると困る時に使用します。	POE2: Tree 画面
Click to generate and copy a trade URL for searching for jewels in this list.	クリックすると、この一覧のジュエルを探すトレード URL を作成してコピーします。	POE2: Tree 画面
Skill Cost	スキルのコスト	POE2: Tree 画面
Sort by Attack Speed	アタックスピード順	POE2: スペクターの窓
Sort by Base Damage	基礎ダメージ順	POE2: スペクターの窓
Sort by Life + ES	ライフ+ES 順	POE2: スペクターの窓
Sort by Total Resistance	耐性の合計順	POE2: スペクターの窓
Sort by Spectre Reservation	スペクターのリザーブ順	POE2: スペクターの窓
Spectres:	スペクター:	POE2: スペクターの窓
Warning: resetting your passive tree cannot be undone.\n{*}	注意: パッシブツリーのリセットは、元に戻せません。\n{}	POE2: Tree 画面(リセットの窓)
You can switch attributes quicker by holding hotkeys while allocating:\n{*}	次のキーを押しながら割り当てると、能力値を早く切り替えられます:\n{}	POE2: Tree 画面
Uncap. Hit Chance	上限なしの命中率	POE2: 左の一覧
%Inc Life	ライフ増加	POE2: 左の一覧
Spell Evade Chance	スペル回避率	POE2: 左の一覧
Spell Proj. Evade Chance	スペル投射物回避率	POE2: 左の一覧
+1 to Gem Level	ジェムレベル +1	POE2: Skills 画面
-1 to Gem Level	ジェムレベル -1	POE2: Skills 画面
Level:	レベル:	POE2: 窓
Skills Repeat an additional Time	スキルは追加で1回繰り返す	条件設定画面(説明)
This also applies {*} if the Keystone is Allocated	キーストーンを割り当てている時は、{}も適用します	条件設定画面(説明)
The tree has been converted to {*}.	ツリーを {} に変換しました。	Tree 画面(Version の変換の窓)
Note that some or all of the passives may have been de-allocated due to changes in the tree.	ツリーの変更により、一部または全てのパッシブの割り当てが外れている場合があります。	Tree 画面(Version の変換の窓)
You can switch back to the old tree using the tree selector at the bottom left.	元のツリーには、左下のツリーの選択欄で戻せます。	Tree 画面(Version の変換の窓)
Warning: some or all of the passives may be de-allocated due to changes in the tree.\n\nConvert will replace your current tree.\nCopy + Convert will backup your current tree.	注意: ツリーの変更により、一部または全てのパッシブの割り当てが外れる場合があります。\n\n「変換」は、現在のツリーを置き換えます。\n「コピーして変換」は、現在のツリーを残します。	Tree 画面(Version の変換の窓)
Warning: some or all of the passives may be de-allocated due to changes in the tree.\n\nConvert will replace all trees that are not Version {*}.\nThis action cannot be undone.	注意: ツリーの変更により、一部または全てのパッシブの割り当てが外れる場合があります。\n\n「変換」は、Version {} ではない全てのツリーを置き換えます。\nこの操作は元に戻せません。	Tree 画面(Version の変換の窓)
Quality ({} Modifiers)	品質({}モッド)	装備の窓(カタリストの品質)
Are you sure you want to delete build:	次のビルドを削除しますか？	ビルドの一覧(削除の確認)
Are you sure you want to delete folder:	次のフォルダを削除しますか？	ビルドの一覧(削除の確認)
This cannot be undone.	この操作は元に戻せません。	ビルドの一覧(削除の確認)
Speed	スピード	装備の窓(カタリストの品質)
Caster	キャスター	装備の窓(カタリストの品質)
Attribute	能力値	装備の窓(カタリストの品質)
Resistance	耐性	装備の窓(カタリストの品質)
Defense	防御	装備の窓(カタリストの品質)
Elemental	元素	装備の窓(カタリストの品質)
Critical	クリティカル	装備の窓(カタリストの品質)
Elemental Resistance penalty:	元素耐性ペナルティ:	[POE2] 条件設定画面
Act 1 (0%)	アクト1 (0%)	[POE2] 条件設定画面
Act 2 (-10%)	アクト2 (-10%)	[POE2] 条件設定画面
Act 3 (-20%)	アクト3 (-20%)	[POE2] 条件設定画面
Act 4 (-30%)	アクト4 (-30%)	[POE2] 条件設定画面
Act 5 (-40%)	アクト5 (-40%)	[POE2] 条件設定画面
Act 6 (-50%)	アクト6 (-50%)	[POE2] 条件設定画面
Endgame (-60%)	エンドゲーム (-60%)	[POE2] 条件設定画面
Current Energy Shield percentage:	現在のエナジーシールド(%):	[POE2] 条件設定画面
Cooldown calculation mode:	クールダウンの計算方法:	[POE2] 条件設定画面
Disable EHP gain on block/suppress:	ブロック・抑制の回復を EHP に含めない:	[POE2] 条件設定画面
Boosted calc mode:	先祖の加護の計算方法:	[POE2] 条件設定画面
Lightning Infused?	ライトニングインフュージョンを使った?	[POE2] 条件設定画面
Are you Sacrificing?	エナジーシールドを捧げている?	[POE2] 条件設定画面
Power of Culled Enemy?	カリングした敵のパワー:	[POE2] 条件設定画面
# of Brands attached to the enemy:	敵に付いたブランドの数:	[POE2] 条件設定画面
Clash Support:	死闘:	[POE2] 条件設定画面
Enemy Life % higher than Player?	敵のライフ%がプレイヤーより高い?	[POE2] 条件設定画面
Consumed an Ailment?	状態異常を消費した?	[POE2] 条件設定画面
Consumed Ignite	発火を消費した?	[POE2] 条件設定画面
Consumed Freeze	凍結を消費した?	[POE2] 条件設定画面
Consumed Shock	感電を消費した?	[POE2] 条件設定画面
# of Corrupted Blood stacks:	穢れた血のスタック数:	[POE2] 条件設定画面
Are you in Demon Form?	デーモン形態中?	[POE2] 条件設定画面
Demonflame Stacks	デーモンフレイムのスタック数	[POE2] 条件設定画面
Vixen's Curse	ヴィクセンの罠の呪い	[POE12] 条件設定画面
Eye of Winter gained Cold Damage:	アイオブウィンターが冷気を獲得:	[POE2] 条件設定画面
Eye of Winter gained Fire Damage:	アイオブウィンターが火を獲得:	[POE2] 条件設定画面
Eye of Winter gained Lightning Damage:	アイオブウィンターが雷を獲得:	[POE2] 条件設定画面
Projectile Travelled through?	投射物が通過した?	[POE2] 条件設定画面
Elemental Conflux Element:	エレメンタルコンフラックスの元素:	[POE2] 条件設定画面
Incision Support:	切開:	[POE2] 条件設定画面
# of Incisions consumed recently:	直近消費した切開の数:	[POE2] 条件設定画面
Inexorable Critical Support:	クリティカル蓄積:	[POE2] 条件設定画面
# of seconds since Inevitable Crit:	クリティカル必然からの秒数:	[POE2] 条件設定画面
Purple Flames collected:	集めた紫の炎の数:	[POE2] 条件設定画面
Moved 2m during Skill use?	スキル使用中に2m 移動した?	[POE2] 条件設定画面
Seconds building Stoicism:	不動の覚悟の秒数:	[POE2] 条件設定画面
Enemy has Parry Debuff	敵にパリィのデバフがある?	[POE2] 条件設定画面
Raise Spectre:	スペクター召喚:	[POE2] 条件設定画面
Lightning Skill used Recently:	直近雷スキルを使った?	[POE2] 条件設定画面
Cold Skill used Recently:	直近冷気スキルを使った?	[POE2] 条件設定画面
Fire Skill used Recently:	直近火スキルを使った?	[POE2] 条件設定画面
# of Scavenged Plating Stacks:	スカベンジドプレーティングの数:	[POE2] 条件設定画面
Spear older than 0.5s?	槍が出てから0.5秒以上?	[POE2] 条件設定画面
# of Active Mist Ravens:	有効なミストレイヴンの数:	[POE2] 条件設定画面
Trauma:	外傷:	[POE2] 条件設定画面
# of Trauma Stacks:	外傷のスタック数:	[POE2] 条件設定画面
Total Resonance Count:	レゾナンスの合計数:	[POE2] 条件設定画面
Twister gained Cold Element:	ツイスターが冷気を獲得:	[POE2] 条件設定画面
Twister gained Fire Element:	ツイスターが火を獲得:	[POE2] 条件設定画面
Twister gained Lightning Element:	ツイスターが雷を獲得:	[POE2] 条件設定画面
Acolyte's Unravelling:	チャユラの門弟の流転:	[POE2] 条件設定画面
Unravelling Frost	流転の氷	[POE2] 条件設定画面
Unravelling Flame	流転の炎	[POE2] 条件設定画面
Unravelling Bolt	流転の雷	[POE2] 条件設定画面
Whirlwind Stages:	ワールウィンドの段階:	[POE2] 条件設定画面
# of Whirlwind Stages:	ワールウィンドの段階数:	[POE2] 条件設定画面
Whirlwind Buffs:	ワールウィンドのバフ:	[POE2] 条件設定画面
Whirlwind gained Cold Element:	ワールウィンドが冷気を獲得:	[POE2] 条件設定画面
Whirlwind gained Fire Element:	ワールウィンドが火を獲得:	[POE2] 条件設定画面
Whirlwind gained Lightning Element:	ワールウィンドが雷を獲得:	[POE2] 条件設定画面
# of Wind Dancer Stacks:	ウィンドダンサーのスタック数:	[POE2] 条件設定画面
Is the skill Empowered?	スキルが強化状態?	[POE2] 条件設定画面
Total Totem Life:	トーテムのライフ合計:	[POE2] 条件設定画面
Total life pool of Sentinel of Radiance	Sentinel of Radiance のライフ合計	[POE2] 条件設定画面
Total Companion Life override:	コンパニオンのライフ合計(上書き):	[POE2] 条件設定画面
# of Boss's Faces Broken:	ぶちのめしたボスの顔の数:	[POE2] 条件設定画面
Do you wait for Max Seals?	シールが最大になるまで待つ?	[POE2] 条件設定画面
Are you Sprinting?	スプリント中?	[POE2] 条件設定画面
# of Tailwind Stacks:	追い風のスタック数:	[POE2] 条件設定画面
Combo:	コンボ:	[POE2] 条件設定画面
Are you out of Life Flask uses?	ライフフラスコの使用回数がない?	[POE2] 条件設定画面
Do you have a Charm active?	チャームが有効?	[POE2] 条件設定画面
Is a Companion in your Presence?	コンパニオンが存在下にいる?	[POE2] 条件設定画面
# of Minions in your Presence:	存在下にいるミニオンの数:	[POE2] 条件設定画面
Are you on Ignited Ground?	発火領域の上にいる?	[POE2] 条件設定画面
Did you Chill yourself?	自身を冷却させた?	[POE2] 条件設定画面
Are you surrounded?	包囲状態?	[POE2] 条件設定画面
Have you Melee Hit Recently?	直近近接ヒットを与えた?	[POE2] 条件設定画面
Have you Hit with a Proj. Att. Recently?	直近投射物アタックでヒットを与えた?	[POE2] 条件設定画面
Have you Crit in the past 8s?	過去8秒間にクリティカルを与えた?	[POE2] 条件設定画面
Killed a Shocked enemy in the last 3 Seconds?	過去3秒間に感電状態の敵を倒した?	[POE2] 条件設定画面
Have you Pinned an enemy Recently?	直近敵を足止めした?	[POE2] 条件設定画面
# of Life spent in past 8s:	過去8秒間に消費したライフ:	[POE2] 条件設定画面
# of times Stunned Recently:	直近スタンを受けた回数:	[POE2] 条件設定画面
Currently Shapeshifted?	シェープシフト中?	[POE2] 条件設定画面
Shapeshifted to animal recently?	直近動物形態にシェープシフトした?	[POE2] 条件設定画面
Shapeshifted to human recently?	直近人間形態にシェープシフトした?	[POE2] 条件設定画面
Infusion consumed recently?	直近インフュージョンを消費した?	[POE2] 条件設定画面
Are you in dodge roll?	ドッジロール中?	[POE2] 条件設定画面
Have you Active Blocked Recently?	直近アクティブなブロックをした?	[POE2] 条件設定画面
Have you Parried Recently?	直近パリィに成功した?	[POE2] 条件設定画面
Have you Dodge Rolled Recently?	直近ドッジロールをした?	[POE2] 条件設定画面
Is Bastion of Hope active?	希望の要塞が有効?	[POE2] 条件設定画面
Have you Triggered a skill Recently?	直近スキルをトリガーした?	[POE2] 条件設定画面
Have you used a Mark Recently?	直近呪印を使った?	[POE2] 条件設定画面
Have you Reloaded Recently?	直近リロードした?	[POE2] 条件設定画面
Do your hits always Stun?	ヒットが常にスタンさせる?	[POE2] 条件設定画面
Do your hits always Heavy Stun?	ヒットが常にヘビースタンさせる?	[POE2] 条件設定画面
Reserved Darkness:	リザーブしたダークネス:	[POE2] 条件設定画面
# of Hazards triggered recently:	直近トリガーしたハザードの数:	[POE2] 条件設定画面
# bolts reloaded past 6 seconds	過去6秒間にリロードしたボルト数	[POE2] 条件設定画面
# bolts reloaded past 8 seconds	過去8秒間にリロードしたボルト数	[POE2] 条件設定画面
# different Ammo Types Shot past 10s	過去10秒間に撃った弾薬の種類数	[POE2] 条件設定画面
# different Grenade Types Shot past 10s	過去10秒間に撃ったグレネードの種類数	[POE2] 条件設定画面
Enemy exited Presence Recently?	直近敵が存在下から出た?	[POE2] 条件設定画面
Enemy entered Presence Recently?	直近敵が存在下に入った?	[POE2] 条件設定画面
Is the Bleed Aggravated?	出血が悪化している?	[POE2] 条件設定画面
Is enemy Armour Broken?	敵のアーマーが破壊されている?	[POE2] 条件設定画面
# of Broken Armour (if not maximum):	アーマー破壊の量(最大未満):	[POE2] 条件設定画面
Is the enemy Dazed?	敵が眩暈状態?	[POE2] 条件設定画面
Is the enemy Heavy Stunned?	敵がヘビースタン状態?	[POE2] 条件設定画面
# of Bleeds on enemy (if not average):	敵の出血の数(平均以外):	[POE2] 条件設定画面
# of Rupture stacks?	裂傷のスタック数:	[POE2] 条件設定画面
# of Incision Stacks:	切開のスタック数:	[POE2] 条件設定画面
# of Faerie Fire Stacks:	フェアリーファイヤーのスタック数:	[POE2] 条件設定画面
# of Poisons on enemy (if not average):	敵の毒の数(平均以外):	[POE2] 条件設定画面
Is the enemy Pinned?	敵が足止め状態?	[POE2] 条件設定画面
Is the enemy Immobilised?	敵が移動不可状態?	[POE2] 条件設定画面
Enemy affected by Hazard recently?	直近敵がハザードの影響を受けた?	[POE2] 条件設定画面
# of Ignites on enemy (if not average):	敵の発火の数(平均以外):	[POE2] 条件設定画面
Chill Stacks	冷却のスタック数	[POE2] 条件設定画面
Is the enemy on Chilled Ground?	敵が冷却領域の上にいる?	[POE2] 条件設定画面
Effect of Shock (if not maximum):	感電の効果(最大未満):	[POE2] 条件設定画面
Is the enemy Electrocuted?	敵が麻痺状態?	[POE2] 条件設定画面
Is the enemy Isolated?	敵が孤立状態?	[POE2] 条件設定画面
Is the enemy Critically Weak	敵がクリティカルウィークネス状態?	[POE2] 条件設定画面
Critical weakness stacks:	クリティカルウィークネスの数:	[POE2] 条件設定画面
Does enemy have Open Weakness?	敵がオープンウィークネス状態?	[POE2] 条件設定画面
Enemy Open Weakness Presence?	存在下の敵がオープンウィークネス?	[POE2] 条件設定画面
Is the enemy in the Frost Shield area?	敵がフロストシールドの範囲内にいる?	[POE2] 条件設定画面
Is the enemy Rare?	敵がレア?	[POE2] 条件設定画面
Uber Pinnacle Boss	Uber ピナクル	[POE2] 条件設定画面
Atziri Flameblast	アッツィリのフレイムブラスト	[POE12] 条件設定画面(▼の一覧)
Shaper Ball	シェイパーの弾	[POE12] 条件設定画面(▼の一覧)
Shaper Slam	シェイパーのスラム	[POE12] 条件設定画面(▼の一覧)
Shaper Beam	シェイパーのビーム	[POE12] 条件設定画面(▼の一覧)
Sirus Meteor	シラスのメテオ	[POE12] 条件設定画面(▼の一覧)
Cortex Ground Degen	コーテックスの地面の継続ダメージ	[POE12] 条件設定画面(▼の一覧)
Exarch Ball	エグザルクの弾	[POE12] 条件設定画面(▼の一覧)
Eater Beam	イーターのビーム	[POE12] 条件設定画面(▼の一覧)
Maven Fireball	メイヴェンのファイヤーボール	[POE12] 条件設定画面(▼の一覧)
Maven Memory Game	メイヴェンのメモリーゲーム	[POE12] 条件設定画面(▼の一覧)
Quest Rewards	クエスト報酬	[POE2] 条件設定画面(クエスト報酬)
Act {}: {}	アクト{}: {}	[POE12] 条件設定画面(クエスト報酬)
Interlude {}: {}	幕間{}: {}	[POE2] 条件設定画面(クエスト報酬)
One of the following:	次のいずれか:	[POE2] 条件設定画面(クエスト報酬)
Beira	ベイラ	[POE2] 条件設定画面(クエスト報酬)
King In The Mists	霧の王	[POE2] 条件設定画面(クエスト報酬)
Candlemass	キャンドルマス	[POE2] 条件設定画面(クエスト報酬)
Medallion	メダリオン	[POE2] 条件設定画面(クエスト報酬)
Sisters of Garukhan Shrine	ガルカーンの姉妹達のシュライン	[POE2] 条件設定画面(クエスト報酬)
Ignagduk	イグナグドゥク	[POE2] 条件設定画面(クエスト報酬)
Venom Draught	毒の霊薬	[POE2] 条件設定画面(クエスト報酬)
Blackjaw	黒き顎	[POE2] 条件設定画面(クエスト報酬)
Silent Hall	静寂の殿堂	[POE2] 条件設定画面(クエスト報酬)
Tribal Medicine	部族の薬	[POE2] 条件設定画面(クエスト報酬)
Tawhoa's Test	タウホアの試練	[POE2] 条件設定画面(クエスト報酬)
Tasalio's Test	タサリオの試練	[POE2] 条件設定画面(クエスト報酬)
Ngamahu's Test	ナマフの試練	[POE2] 条件設定画面(クエスト報酬)
Goddess of Justice	正義の女神	[POE2] 条件設定画面(クエスト報酬)
Molten Shrine	マグマの神殿	[POE2] 条件設定画面(クエスト報酬)
Seven Pillars	七本の柱	[POE2] 条件設定画面(クエスト報酬)
Lythara	リサラ	[POE2] 条件設定画面(クエスト報酬)
Blind Beast	盲目の獣	[POE2] 条件設定画面(クエスト報酬)
Clearing The Way	道を掃討	[POE2] 条件設定画面(クエスト報酬)
Crowbell	クロウベル	[POE2] 条件設定画面(クエスト報酬)
Hinekora	ヒネコラ	[POE12] 条件設定画面(クエスト報酬)
Kabala	カバラ	[POE2] 条件設定画面(クエスト報酬)
Oswin	オスウィン	[POE2] 条件設定画面(クエスト報酬)
Siege Of Oriath	オリアスの包囲	[POE2] 条件設定画面(クエスト報酬)
Abominable Yeti	アボミネーションのイエティ	[POE2] 条件設定画面(クエスト報酬)
Epilog	エピローグ	[POE2] 条件設定画面(クエスト報酬)
Interlude 1	幕間1	[POE2] 条件設定画面(クエスト報酬)
Interlude 2	幕間2	[POE2] 条件設定画面(クエスト報酬)
Interlude 3	幕間3	[POE2] 条件設定画面(クエスト報酬)
Azak Bog	=The Azak Bog	[POE2] 条件設定画面(場所の名前)
Halls Of The Dead	=Halls of the Dead	[POE2] 条件設定画面(場所の名前)
Isle Of Kin	=Isle of Kin	[POE2] 条件設定画面(場所の名前)
Khari Bazaar	=The Khari Bazaar	[POE2] 条件設定画面(場所の名前)
Khari Crossing	=The Khari Crossing	[POE2] 条件設定画面(場所の名前)
Spires of Deshar	=The Spires of Deshar	[POE2] 条件設定画面(場所の名前)
Trial Of The Ancestors	=Trial of the Ancestors	[POE2] 条件設定画面(場所の名前)
Venom Crypts	=The Venom Crypts	[POE2] 条件設定画面(場所の名前)
{} (Act {})	{} (アクト{})	[POE12] 場所の名前(モンスターの管理の窓)
{} (Map)	{} (マップ)	[POE2] 場所の名前(モンスターの管理の窓)
{} (Interlude {})	{} (幕間{})	[POE2] 場所の名前(モンスターの管理の窓)
Used in calculations for Silks of Veneration and The Mutable Star.	畏敬の衣と通変星の計算に使います。	[POE2] 条件設定画面(説明)
Overflowed Energy Shield is allowed, up to 150%.	オーバーフローしたエナジーシールドも、150%まで入力できます。	[POE2] 条件設定画面(説明)
Controls how the cooldown for skills is calculated:	スキルのクールダウンの計算方法を決めます:	[POE2] 条件設定画面(説明)
Base: The cooldown is calculated with normal behavior.	基礎: 通常の動作でクールダウンを計算します。	[POE2] 条件設定画面(説明)
Average: The cooldown is adjusted to reflect the average time between uses, factoring in effects such as a chance to not consume a cooldown.	平均: クールダウンを消費しない確率などを含めた、使用の間隔の平均に合わせます。	[POE2] 条件設定画面(説明)
Controls how Life regeneration is calculated:	ライフ自動回復の計算方法を決めます:	[POE2] 条件設定画面(説明)
Sets the EHP calc to not apply gain on block and suppress effects	EHP の計算で、ブロック時・抑制時の獲得を使わないようにします	[POE2] 条件設定画面(説明)
Controls how ancestrally boosted attacks are calculated:	先祖の加護を受けたアタックの計算方法を決めます:	[POE2] 条件設定画面(説明)
Average: Averages out Boost usage with cast time, attack speed and cooldown.	平均: キャストタイム・アタックスピード・クールダウンから、加護の使用を平均します。	[POE2] 条件設定画面(説明)
Max Hit: Shows maximum hit for lining up all sources of ancestral boost.	最大ヒット: 全ての先祖の加護を重ねた時の最大のヒットを表示します。	[POE2] 条件設定画面(説明)
Ignore the effects of things which disable items, like Bringer of Rain	雨をもたらすものなど、装備を無効にする物の効果を無視します	[POE2] 条件設定画面(説明)
Sacrifice 5% Energy Shield when you cast a Spell to give that Spell 30% more Damage.	スペルをキャストした時にエナジーシールドの5%を捧げ、そのスペルのダメージが30%上昇します。	[POE2] 条件設定画面(説明)
Offerings created by culling enemies gain 1% increased effect per Power.	敵をカリングして作成したオファリングは、パワーごとに効果が1%増加します。	[POE2] 条件設定画面(説明)
Unique enemies always have 20 Power.	ユニークの敵のパワーは、常に20です。	[POE2] 条件設定画面(説明)
Does the Enemy have a higher percentage of Life remaining than the player	敵の残りのライフの割合が、プレイヤーより高いかを設定します	[POE2] 条件設定画面(説明)
Players need a minimum of 2 Life to enter Demon Form, so you cannot use it with Chaos Inoculation	デーモン形態に入るには、ライフが2以上必要です。そのため、カオスイノキュレーションとは一緒に使えません	[POE2] 条件設定画面
Eye of Winter has passed over Cold Ground Effect or Orb.	アイオブウィンターが、冷気の領域かオーブの上を通過した時に使います。	[POE2] 条件設定画面(説明)
Eye of Winter has passed over Fire Ground Effect or Orb.	アイオブウィンターが、火の領域かオーブの上を通過した時に使います。	[POE2] 条件設定画面(説明)
Eye of Winter has passed over Lightning Ground Effect or Orb.	アイオブウィンターが、雷の領域かオーブの上を通過した時に使います。	[POE2] 条件設定画面(説明)
Eroding Touch: 6% inc Damage Taken per stack	浸食の気配: スタックごとに受けるダメージが6%増加	[POE2] 条件設定画面(説明)
Paralysing Touch: 6% reduced Action Speed per stack	麻痺の気配: スタックごとにアクションスピードが6%減少	[POE2] 条件設定画面(説明)
Diluting Touch: 9% reduced Flask charges gained and 9% reduced Flask Effect per stack	希釈の気配: スタックごとに、獲得するフラスコのチャージが9%減少し、フラスコの効果が9%減少	[POE2] 条件設定画面(説明)
Wasting Touch: 9% reduced Life and Energy Shield recovery rate per stack	消耗の気配: スタックごとにライフとエナジーシールドの回復速度が9%減少	[POE2] 条件設定画面(説明)
Also implies you've crit recently if the value is 3s or below	値が3秒以下の時は、直近クリティカルを与えたことにもなります	[POE2] 条件設定画面(説明)
Number of Purple Flames of Chayula collected (max 10).	集めた「紫のチャユラの炎」の数です(最大10)。	[POE2] 条件設定画面(説明)
Seconds since last reset. Stoicism I: 1%/s (full 20s). Stoicism II: 2%/s (full 10s).	最後にリセットしてからの秒数です。不動の覚悟 I: 毎秒1%(20秒で最大)。不動の覚悟 II: 毎秒2%(10秒で最大)。	[POE2] 条件設定画面(説明)
The Parry debuff grants:	パリィのデバフの効果:	[POE2] 条件設定画面(説明)
Enemies take 50% more Attack Damage	敵が受けるアタックダメージが50%上昇	[POE2] 条件設定画面(説明)
Sets the number of active Spiraling Conspiracy.	有効なスパイラリングコンスピラシーの数を設定します。	[POE2] 条件設定画面(説明)
The maximum number of Spiraling Conspiracy is 30.	スパイラリングコンスピラシーの最大数は30です。	[POE2] 条件設定画面(説明)
Enable any buff skills that your Companions have.	コンパニオンが持つバフスキルを有効にします。	[POE2] 条件設定画面(説明)
Enable any curse skills that your Companions have.	コンパニオンが持つ呪いのスキルを有効にします。	[POE2] 条件設定画面(説明)
Sets the total Resonance Count.	レゾナンスの合計数を設定します。	[POE2] 条件設定画面(説明)
Twister has passed over Cold Ground or consumed a Cold Whirlwind.	ツイスターが冷気の領域の上を通過したか、冷気のワールウィンドを消費した時に使います。	[POE2] 条件設定画面(説明)
Twister has passed over Fire Ground or consumed a Fire Whirlwind.	ツイスターが火の領域の上を通過したか、火のワールウィンドを消費した時に使います。	[POE2] 条件設定画面(説明)
Twister has passed over Lightning Ground or consumed a Lightning Whirlwind.	ツイスターが雷の領域の上を通過したか、雷のワールウィンドを消費した時に使います。	[POE2] 条件設定画面(説明)
While affected by Unravelling, your Chaos Damage randomly either also contributes to Freeze buildup,	流転の影響を受けている間、混沌ダメージは、凍結蓄積・発火の確率と強度・	[POE2] 条件設定画面(説明)
Ignite chance and magnitude, or Shock chance - changing which it contributes to every two seconds.	感電の確率のいずれかに、ランダムに寄与します(2秒ごとに変わります)。	[POE2] 条件設定画面(説明)
Whirlwind has passed over Cold Ground.	ワールウィンドが冷気の領域の上を通過した時に使います。	[POE2] 条件設定画面(説明)
Whirlwind has passed over Fire Ground.	ワールウィンドが火の領域の上を通過した時に使います。	[POE2] 条件設定画面(説明)
Whirlwind has passed over Lightning Ground.	ワールウィンドが雷の領域の上を通過した時に使います。	[POE2] 条件設定画面(説明)
Skills can be temporarily Empowered by certain buff skills.	一部のバフスキルは、スキルを一時的に強化状態にします。	[POE2] 条件設定画面(説明)
Overrides the automatically calculated total Life of your damageable Spectres that can be taken before yours	プレイヤーより先にダメージを受けるスペクターの、自動で計算したライフの合計を上書きします	[POE2] 条件設定画面(説明)
The total life of your Totems (excluding Vaal Rejuvenation Totem) that can be taken before yours (used by totem mastery)	プレイヤーより先にダメージを受けるトーテム(ヴァールリジュヴェネーショントーテムを除く)のライフの合計です(トーテムのマスタリーで使用)	[POE2] 条件設定画面(説明)
Overrides the automatically calculated total Life of your damageable Companions	プレイヤーより先にダメージを受けるコンパニオンの、自動で計算した	[POE2] 条件設定画面(説明)
that can be taken before yours (e.g. Starkonja's Head, Loyalty)	ライフの合計を上書きします(スターコンジャの頭・忠誠など)	[POE2] 条件設定画面(説明)
Boss's Face Broken refers to unique bosses defeated in the campaign that have a skull marker on the World Screen. Rare monster encounters with the skull marker do not count.	「ぶちのめしたボスの顔」は、キャンペーンで倒した、ワールド画面にドクロの印があるユニークボスの数です。ドクロの印があるレアモンスターは数えません。	[POE2] 条件設定画面(説明)
Controls how the hit/ailment effect of Ruthless Support is calculated:	ルースレスのヒット・状態異常の効果の計算方法を決めます:	[POE2] 条件設定画面(説明)
this will enable the Arcane Surge buff itself. (Grants 15% increased Cast Speed and 20% more Mana Regeneration rate)	アーケインサージのバフ自体を有効にします。(キャストスピードが15%増加し、マナ自動回復レートが20%上昇)	[POE2] 条件設定画面(説明)
this will enable the Quicksand Hourglass buff itself.	流砂の砂時計のバフ自体を有効にします。	[POE2] 条件設定画面(説明)
(Grants 30% of All Damage as extra Chaos Damage)	(全てのダメージの30%を追加の混沌ダメージとして獲得)	[POE2] 条件設定画面(説明)
Tailwind grants the following, up to a base of 10 stacks:	追い風は、次の効果を与えます(基本の最大は10スタック):	[POE2] 条件設定画面(説明)
You lose 5 Rage every second if you have not been Hit or gained Rage in the last 4 seconds.	過去4秒間にヒットを受けず、憤怒も獲得していない時は、毎秒5の憤怒を失います。	[POE2] 条件設定画面(説明)
Some skills and effects require a certain Combo count to use.	一部のスキルと効果は、使用に一定のコンボの数が必要です。	[POE2] 条件設定画面(説明)
Combo is built by successfully Striking Enemies.	コンボは、敵へのストライクに成功すると増えます。	[POE2] 条件設定画面(説明)
This is automatically enabled if you have a charm active,	チャームが有効な時は、自動で有効になります。	[POE2] 条件設定画面(説明)
This also implies that you are Ignited.	発火状態であることにもなります。	[POE2] 条件設定画面(説明)
Withered applies 5% increased Chaos Damage Taken to the self, up to 10 stacks.	衰弱は、自身が受ける混沌ダメージを5%増加させます(最大10スタック)。	[POE2] 条件設定画面(説明)
Withered applies 5% increased Chaos Damage Taken to the enemy, up to 10 stacks.	衰弱は、敵が受ける混沌ダメージを5%増加させます(最大10スタック)。	[POE2] 条件設定画面(説明)
You are surrounded if there are at least 5 Enemies within 3 metres of you	3m 以内に敵が5体以上いる時、包囲状態になります	[POE2] 条件設定画面(説明)
This multiplies the damage of a given skill in pvp, for instance any with damage multiplier specific to pvp (from skill or support or item like sire of shards)	PvP でのスキルのダメージに掛けます(スキル・サポート・装備(欠片の主権など)による PvP 専用のダメージ倍率がある時など)	[POE2] 条件設定画面(説明)
Player and Minion Attacks incur an Accuracy penalty based on distance from the origin of the damage to the target,	プレイヤーとミニオンのアタックは、ダメージの発生元から対象までの距離に応じて、命中力が下がります。	[POE2] 条件設定画面(説明)
with no penalty for targets within 2 metres and up to 90% less Accuracy for targets further than 12 metres away-	2m 以内の対象では下がらず、12m より遠い対象では最大90%低下します。	[POE2] 条件設定画面(説明)
Override number of bolts reloaded in the past 6 seconds.	過去6秒間にリロードしたボルトの数を上書きします。	[POE2] 条件設定画面(説明)
Override number of bolts reloaded in the past 8 seconds.	過去8秒間にリロードしたボルトの数を上書きします。	[POE2] 条件設定画面(説明)
Used to calculate damage bonus from Fresh Clip I support.	新弾倉 I のダメージボーナスの計算に使います。	[POE2] 条件設定画面(説明)
Used to calculate damage bonus from Fresh Clip II support.	新弾倉 II のダメージボーナスの計算に使います。	[POE2] 条件設定画面(説明)
Assumes calculated average if no value is specified.	空欄の時は、計算した平均を使います。	[POE2] 条件設定画面(説明)
Number of different Ammunition types used in tha past 10s	過去10秒間に使った弾薬の種類の数	[POE2] 条件設定画面(説明)
Number of different Grenade types used in tha past 10s	過去10秒間に使ったグレネードの種類の数	[POE2] 条件設定画面(説明)
Enemy has exited your Presence recently	直近敵がプレイヤーの存在下から出た場合	[POE2] 条件設定画面(説明)
Enemy has entered your Presence recently	直近敵がプレイヤーの存在下に入った場合	[POE2] 条件設定画面(説明)
Bleeding deals an extra 100% damage while the target is moving, or if the Bleeding is Aggravated	対象が移動中か、出血が悪化している時、出血は追加で100%のダメージを与えます	[POE2] 条件設定画面(説明)
Some Skills, Items, Support Gems and other effects can Break Armour, which lowers a target's Armour by a specified amount.	スキル・アイテム・サポートジェムなどの一部の効果は、アーマー破壊で、対象のアーマーを一定の量だけ下げます。	[POE2] 条件設定画面(説明)
If this brings the target's Armour value to 0, their Armour is Fully Broken for 12 seconds.	対象のアーマーが0になると、12秒間、アーマー完全破壊になります。	[POE2] 条件設定画面(説明)
Use this field to set a custom Armour Break value.	アーマー破壊の値を入力する欄です。	[POE2] 条件設定画面(説明)
If left empty or set to 0, Fully Broken Armour will be assumed.	空欄か0の時は、アーマー完全破壊と見なします。	[POE2] 条件設定画面(説明)
Armour cannot be broken below 0 unless stated otherwise.	特に記載がない限り、アーマーは0より下には破壊されません。	[POE2] 条件設定画面(説明)
If so, Armour can be broken up to the inverse of its original value.	記載がある時は、元の値と同じ大きさのマイナスの値まで破壊できます。	[POE2] 条件設定画面(説明)
Dazed enemies take 50% more stun buildup for 8 seconds.	眩暈状態の敵が受けるスタン蓄積は、8秒間、50%上昇します。	[POE2] 条件設定画面(説明)
This also implies that the enemy is stunned.	敵がスタン状態であることにもなります。	[POE2] 条件設定画面(説明)
This also implies that the enemy is Chilled.	敵が冷却状態であることにもなります。	[POE2] 条件設定画面(説明)
Rupture applies more bleed damage and faster bleeds for 3 seconds, up to 3 stacks	裂傷は3秒間、出血のダメージを上昇させ、出血を速くします(最大3スタック)	[POE2] 条件設定画面(説明)
Incision applies 10% chance to Bleed the enemy, up to 10 stacks.	切開は、1スタックごとに、敵に出血を付与する確率を10%与えます(最大10スタック)。	[POE2] 条件設定画面(説明)
Each Faerie Fire Debuff causes Hits against the affected target to Gain 2% of damage as Extra Damage of a random Element.	フェアリーファイヤーのデバフ1つごとに、影響を受けた対象へのヒットは、ダメージの2%をランダムな元素の追加ダメージとして獲得します。	[POE2] 条件設定画面(説明)
The Debuff lasts 8 seconds, and up to 10 can be applied to each target.	デバフは8秒間続き、1体の対象に最大10個まで付与できます。	[POE2] 条件設定画面(説明)
In addition to allowing 'against Maimed Enemies' modifiers to apply,	「重傷状態の敵に対する」モッドを効かせるのに加えて、	[POE2] 条件設定画面(説明)
Maim applies the following effects.	重傷は次の効果を与えます。	[POE2] 条件設定画面(説明)
-15% Reduced Evasion	回避力 -15%	[POE2] 条件設定画面(説明)
-20% Less Accuracy	命中力 -20%	[POE2] 条件設定画面(説明)
-20% Less Evasion	回避力 -20%	[POE2] 条件設定画面(説明)
Pinned enemies cannot move and cannot evade 4 seconds.	足止め状態の敵は、4秒間、移動も回避もできません。	[POE2] 条件設定画面(説明)
They are also Light Stunned when they become pinned.	足止めされた時に、ライトスタンも受けます。	[POE2] 条件設定画面(説明)
A target is immobilised if it cannot move, for example due to being Frozen, Pinned, Heavy Stunned, or Electrocuted.	凍結・足止め・ヘビースタン・麻痺などで移動できない対象は、移動不可状態です。	[POE2] 条件設定画面(説明)
Amount of stacks of Chill applied to the enemy.	敵に付与した冷却のスタック数です。	[POE2] 条件設定画面(説明)
This applies -20% Fire Resistance to the enemy.	敵の火耐性を -20% します。	[POE2] 条件設定画面(説明)
This applies -20% Cold Resistance to the enemy.	敵の冷気耐性を -20% します。	[POE2] 条件設定画面(説明)
This applies -20% Lightning Resistance to the enemy.	敵の雷耐性を -20% します。	[POE2] 条件設定画面(説明)
A target is Isolated if none of its allies are within 6m of it.	対象の味方が6m 以内にいない時、孤立状態です。	[POE2] 条件設定画面(説明)
Intimidate is a Debuff that inflicts 10% increased damage taken and 10% reduced damage dealt.	威嚇は、受けるダメージが10%増加し、与えるダメージが10%減少するデバフです。	[POE2] 条件設定画面(説明)
Hits against Critically Weak enemies have up to +10% Critical Strike Chance.	クリティカルウィークネス状態の敵へのヒットは、クリティカル率が最大 +10% されます。	[POE2] 条件設定画面(説明)
This option will also allow you to input the effect of Critical Weakness.	この設定では、クリティカルウィークネスの効果も入力できます。	[POE2] 条件設定画面(説明)
Each stack of critical weakness applies +0.5% to critical strike chance against the affected target	1スタックごとに、影響を受けた対象へのクリティカル率が +0.5% されます	[POE2] 条件設定画面(説明)
50% less Critical Strike Chance	クリティカル率が50%低下	[POE2] 条件設定画面(説明)
Enemies on your Fungal Ground have -10% to all Resistances.	真菌領域の上の敵は、全ての耐性が -10% されます。	[POE2] 条件設定画面(説明)
This overrides the default enemy level used to estimate your hit, evade chance, and damage reduction.	命中率・回避率・ダメージ軽減の見積もりに使う、敵のレベルの初期値を上書きします。	[POE2] 条件設定画面(説明)
The maximum level for normal enemies and all bosses is 85.	通常の敵と全てのボスのレベルの最大は85です。	[POE2] 条件設定画面(説明)
The default level of normal enemies and bosses scales with player level unless manually set.	入力しない限り、通常の敵とボスのレベルの初期値は、プレイヤーのレベルに合わせて変わります。	[POE2] 条件設定画面(説明)
The default and minimum level for pinnacle bosses and uber pinnacle bosses is 82.	ピナクルボスと Uber ピナクルボスのレベルの初期値と最小は82です。	[POE2] 条件設定画面(説明)
The enemy will automatically be considered to be Unique if they are a Boss.	敵がボスの時は、自動でユニークと見なします。	[POE2] 条件設定画面(説明)
Used to set base Culling Strike Threshold.	カリングストライクの基礎閾値の設定に使います。	[POE2] 条件設定画面(説明)
Bosses' damage is monster damage scaled to an average damage of their attacks	ボスのダメージは、モンスターのダメージを、ボスのアタックの平均のダメージに合わせた値です	[POE12] 条件設定画面(説明)
This is divided by 4.40 to represent 4 damage types + some (40% as much) chaos	4種類のダメージと、混沌(40%の量)を表すため、4.40で割っています	[POE12] 条件設定画面(説明)
Bosses' armour and evasion multiplier are calculated using the average of the boss type	ボスのアーマーと回避力の倍率は、ボスの種類ごとの平均で計算しています	[POE12] 条件設定画面(説明)
Standard Boss adds the following modifiers:	通常のボスは、次のモッドを追加します:	[POE12] 条件設定画面(説明)
Guardian / Pinnacle Boss adds the following modifiers:	ピナクルボスは、次のモッドを追加します:	[POE12] 条件設定画面(説明)
Uber Pinnacle Boss adds the following modifiers:	Uber ピナクルボスは、次のモッドを追加します:	[POE12] 条件設定画面(説明)
+{}% to enemy Elemental Resistances	敵の元素耐性 +{}%	[POE12] 条件設定画面(説明)
{}% of monster Damage of each type	各種類のモンスターダメージの{}%	[POE12] 条件設定画面(説明)
{}% of monster Damage total	モンスターダメージの合計 {}%	[POE12] 条件設定画面(説明)
{}% of monster Armour	モンスターのアーマーの{}%	[POE12] 条件設定画面(説明)
{}% of monster Evasion	モンスターの回避力の{}%	[POE12] 条件設定画面(説明)
{}% less to enemy Damage taken	敵が受けるダメージが{}%低下	[POE12] 条件設定画面(説明)
{}% penetration	貫通 {}%	[POE12] 条件設定画面(説明)
Empowered Stats	強化状態のステータス	[POE2] 計算画面
Empowered Attacks	強化したアタック	[POE2] 計算画面
Boosted Attacks	加護のアタック	[POE2] 計算画面
AncestralEmpower+	先祖の強化+	[POE2] 計算画面
Anc. Empowerment	先祖による強化	[POE2] 計算画面
Firing Rate	発射頻度	[POE2] 計算画面
Total Firing Time	発射時間の合計	[POE2] 計算画面
Inc. Reload Speed	リロード増加	[POE2] 計算画面
More Reload Speed	リロード上昇	[POE2] 計算画面
Reload Time	リロード時間	[POE2] 計算画面
Eff. Reload Time	実効リロード時間	[POE2] 計算画面
MH Crit Bifurcates	MH 二重クリティカル	[POE2] 計算画面
OH Crit Bifurcates	OH 二重クリティカル	[POE2] 計算画面
Spirit Cost	スピリットコスト	[POE2] 計算画面
Spirit % Cost	スピリット%コスト	[POE2] 計算画面
Armour Break / hit	アーマー破壊/ヒット	[POE2] 計算画面
Minion Revival Time	ミニオン復活時間	[POE2] 計算画面
Perfect Timing	完璧なタイミング	[POE2] 計算画面
Detonation Time	起爆時間	[POE2] 計算画面
2 Add. Proj. Chance	投射物2つ追加率	[POE2] 計算画面
Terrain Chain	地形からの連鎖	[POE2] 計算画面
Bolt Count	ボルト数	[POE2] 計算画面
No Ammo Consume	弾薬不消費率	[POE2] 計算画面
Eff. Bolt Count	実効ボルト数	[POE2] 計算画面
Spirit Reserve Mod	スピリットリザーブ	[POE2] 計算画面
Curse Delay	呪いの遅延	[POE2] 計算画面
Ice Crystal Life	氷の結晶のライフ	[POE2] 計算画面
Mark Effect Mod	呪印の効果倍率	[POE2] 計算画面
Mark Limit	呪印の上限	[POE2] 計算画面
Remnant Effect Mod	レムナント効果倍率	[POE2] 計算画面
Life per Remnant	ライフ/レムナント	[POE2] 計算画面
Mana per Remnant	マナ/レムナント	[POE2] 計算画面
Chaos Gain/Flame	混沌獲得/炎	[POE2] 計算画面
Life Leech/Flame	ライフリーチ/炎	[POE2] 計算画面
Mana Leech/Flame	マナリーチ/炎	[POE2] 計算画面
Parry Effect Mod	パリィの効果倍率	[POE2] 計算画面
Parry Magnitude	パリィの強度	[POE2] 計算画面
Debuff Effect	デバフの効果	[POE2] 計算画面
Parry Duration	パリィの持続時間	[POE2] 計算画面
Parry Range	パリィの範囲	[POE2] 計算画面
Range modifiers	範囲のモッド	[POE2] 計算画面
Parry Range Proj	パリィ範囲(投射物)	[POE2] 計算画面
Ailment modifiers	状態異常のモッド	[POE2] 計算画面
Magnitude Effect	強度の効果	[POE2] 計算画面
Dmg. of all Bleeds	全出血のダメージ	[POE2] 計算画面
Max Poison Stacks	毒の最大数	[POE2] 計算画面
Average Poison Roll	毒の平均値	[POE2] 計算画面
Dmg. of all Poisons	全毒のダメージ	[POE2] 計算画面
Enemy Ail. Thresh.	敵の状態異常閾値	[POE2] 計算画面
Dmg. of all Ignites	全発火のダメージ	[POE2] 計算画面
Leech Conversion	リーチの変換	[POE2] 計算画面
Presence Mod	存在下の範囲倍率	[POE2] 計算画面
Presence Radius	存在下の半径	[POE2] 計算画面
Surrounded Mod	包囲の範囲倍率	[POE2] 計算画面
Surrounded Radius	包囲の半径	[POE2] 計算画面
Chance to Blind	盲目の確率	[POE2] 計算画面
Chance to Daze	眩暈の確率	[POE2] 計算画面
Chance to Rearm	再設置の確率	[POE2] 計算画面
Inc. Quiver Effect	矢筒の効果増加	[POE2] 計算画面
MS While Casting	キャスト中の移動	[POE2] 計算画面
Gem Req Mod	ジェム要求倍率	[POE2] 計算画面
Item Req Mod	装備要求倍率	[POE2] 計算画面
Weapon Req Mod	武器要求倍率	[POE2] 計算画面
Increased Life Recovery	ライフ回復量の増加	[POE2] 計算画面
More Life Recovery	ライフ回復量の上昇	[POE2] 計算画面
FasterRecoup	回収の速さ	[POE12] 計算画面
Increased Mana Recovery	マナ回復量の増加	[POE2] 計算画面
More Mana Recovery	マナ回復量の上昇	[POE2] 計算画面
Override	上書き	[POE12] 計算画面
Increased Energy Shield Recovery	ES 回復量の増加	[POE2] 計算画面
More Energy Shield Recovery	ES 回復量の上昇	[POE2] 計算画面
Ele Recoup	元素の回収	[POE2] 計算画面
Spell Evade Ch.	スペル回避率	[POE2] 計算画面
Spell Proj. Evade Ch.	スペル投射物回避率	[POE2] 計算画面
Eva. as Deflection	回避力の受け流し力	[POE2] 計算画面
Arm. as Deflection	アーマーの受け流し力	[POE2] 計算画面
Deflect Effect	受け流しの効果	[POE2] 計算画面
Deflect Chance	受け流し確率	[POE2] 計算画面
Charm Limit	チャームの上限	[POE2] 計算画面
Weap. Swap Speed	武器スワップ速度	[POE2] 計算画面
Mind over Matter %	マインドオーバーマター%	[POE12] 計算画面
Frost Shield	フロストシールド	[POE2] 計算画面
Vaal Rejuv. Totem	ヴァール回復トーテム	[POE2] 計算画面
Companion Ally	コンパニオン	[POE2] 計算画面
Stat Set	効果の組	[POE2] 計算画面
Minion Skill Stat Set	ミニオンスキルの効果の組	[POE2] 計算画面
Beast Library	ビーストのライブラリー	[POE2] 計算画面
Manage Beasts...	ビーストの管理...	[POE2] 計算画面
Disabled by Umbral Well	闇の井戸により無効	[POE2] 計算画面
Crit Bifurcate Chance	二重クリティカル率	[POE2] 左の一覧
Total Darkness	最大ダークネス	[POE2] 左の一覧
Total Spirit	最大スピリット	[POE2] 左の一覧
Unreserved Spirit	未リザーブスピリット	[POE2] 左の一覧
Charm 1	チャーム1	[POE2] Items 画面
Charm 2	チャーム2	[POE2] Items 画面
Charm 3	チャーム3	[POE2] Items 画面
Arm 1	腕1	[POE2] Items 画面
Arm 2	腕2	[POE2] Items 画面
Leg 1	足1	[POE2] Items 画面
Leg 2	足2	[POE2] Items 画面
Activate this charm.	このチャームを使用します。	[POE2] Items 画面
Rune #	ルーン #	[POE2] Items 画面
Desecrated	冒涜	[POE2] Items 画面
Emotion	感情	[POE2] Items 画面
Emotions:	感情:	[POE2] Items 画面
Quality (Life Modifiers)	品質(ライフモッド)	[POE2] Items 画面
Quality (Mana Modifiers)	品質(マナモッド)	[POE2] Items 画面
Quality (Defence Modifiers)	品質(防御モッド)	[POE12] Items 画面
Quality (Physical)	品質(物理)	[POE2] Items 画面
Flesh (Life)	肉体(ライフ)	[POE2] Items 画面
Neural (Mana)	神経(マナ)	[POE2] Items 画面
Carapace (Defense)	甲羅(防御)	[POE2] Items 画面
Uul-Netol's (Physical)	ウール・ネトル(物理)	[POE2] Items 画面
Xoph's (Fire)	ゾフ(火)	[POE2] Items 画面
Tul's (Cold)	トゥル(冷気)	[POE2] Items 画面
Esh's (Lightning)	エシュ(雷)	[POE2] Items 画面
Chayula's (Chaos)	チャユラ(混沌)	[POE2] Items 画面
Reaver (Attack)	強奪者(アタック)	[POE2] Items 画面
Sibilant (Caster)	歯擦音(キャスター)	[POE2] Items 画面
Skittering (Speed)	軽快(スピード)	[POE2] Items 画面
Adaptive (Attribute)	適応(能力値)	[POE2] Items 画面
Necrotic (Minion)	死霊術(ミニオン)	[POE2] Items 画面
Armour/Energy Shield	アーマー/エナジーシールド	[POE12] Items 画面
Armour/Evasion	アーマー/回避力	[POE12] Items 画面
Evasion/Energy Shield	回避力/エナジーシールド	[POE12] Items 画面
Armour/Evasion/Energy Shield	アーマー/回避力/エナジーシールド	[POE12] Items 画面
Timeless	タイムレス	[POE12] Items 画面
Effective charm stats:	チャームの実際の効果:	[POE2] 装備の窓(チャーム)
Charm effect modifier:	チャームの効果倍率:	[POE2] 装備の窓(チャーム)
Charm effect duration:	チャームの効果時間:	[POE2] 装備の窓(チャーム)
Activating this charm will give you:	このチャームを有効にした場合:	[POE2] 装備の窓(チャーム)
Deactivating this charm will give you:	このチャームを無効にした場合:	[POE2] 装備の窓(チャーム)
Rune Behaviour:	ルーンの扱い:	[POE2] トレードの窓
Anoint Behaviour:	アノイントの扱い:	[POE12] トレードの窓
Keep	残す	[POE12] トレードの窓
+ Add Required Stat	+ 必須の効果を追加	[POE12] トレードの窓
Controls how augments are used in the search.	検索でのオーグメントの扱いを決めます。	[POE2] トレードの窓
Copy Current: augments in weights are skipped and augments are replaced with the current augments when possible.	現在の物を写す: 重みにオーグメントを含めず、できる時は、今付けているオーグメントに置き換えます。	[POE2] トレードの窓
Usually the best opinion as this ensures the augments makes sense for your build.	ビルドに合うオーグメントになるので、ふつうはこれが最適です。	[POE2] トレードの窓
Keep: augments will be included in weights and will not be changed on items.	残す: 重みにオーグメントを含め、アイテムのオーグメントを変更しません。	[POE2] トレードの窓
Best used when you value an augment greatly, and cannot add it yourself.	特に欲しいオーグメントがあり、自分では付けられない時に使います。	[POE2] トレードの窓
Remove: augments are completely ignored, and removed from items.	削除: オーグメントを全て無視し、アイテムから削除します。	[POE2] トレードの窓
Controls how anoints are used in the search.	検索でのアノイントの扱いを決めます。	[POE2] トレードの窓
Copy Current: anoints are replaced with the current anoint when possible.	現在の物を写す: できる時は、今のアノイントに置き換えます。	[POE2] トレードの窓
Usually the best opinion as this ensures the anoint makes sense for your build.	ビルドに合うアノイントになるので、ふつうはこれが最適です。	[POE2] トレードの窓
Keep: anoints will not be changed on items.	残す: アイテムのアノイントを変更しません。	[POE2] トレードの窓
Best used when you cannot add one yourself. Note that weights cannot be generated for anoints.	自分ではアノイントを付けられない時に使います。アノイントの重みは計算できません。	[POE2] トレードの窓
Remove: anoints are completely ignored, and removed from items.	削除: アノイントを全て無視し、アイテムから削除します。	[POE2] トレードの窓
Beasts in your Library must be assigned to an active	ライブラリーのビーストのバフと呪いを有効にするには、	[POE2] モンスターの管理の窓
Companion gem for their buffs and curses to activate	有効なコンパニオンのジェムに割り当ててください。	[POE2] モンスターの管理の窓
LIFE	ライフ	[POE12] モンスターの管理の窓
ENERGY SHIELD	エナジーシールド	[POE2] モンスターの管理の窓
ARMOUR	アーマー	[POE12] モンスターの管理の窓
EVASION	回避力	[POE12] モンスターの管理の窓
BLOCK	ブロック	[POE2] モンスターの管理の窓
RESISTS	耐性	[POE2] モンスターの管理の窓
MOVEMENT SPEED	移動スピード	[POE2] モンスターの管理の窓
Lineage	リネージュ	[POE2] Skills 画面
Non-Lineage	リネージュ以外	[POE2] Skills 画面
Copy augments onto display item:	表示したアイテムにオーグメントをコピー:	[POE2] 設定画面
Apply augments and anoints from current gear when comparing new gear, given they are possible to add to the new item.	新しい装備と比べる時に、追加できる場合は、今の装備のオーグメントとアノイントを付けます。	[POE2] 設定画面
Tier	ティア	[POE12] ジェムの窓
Category	カテゴリー	[POE2] ジェムの窓
Cost	コスト	[POE12] ジェムの窓
Cost Multiplier	コスト倍率	[POE2] ジェムの窓
Reservation	リザーブ	[POE2] ジェムの窓
Reservation Multiplier	リザーブ倍率	[POE12] ジェムの窓
Cost & Reservation Multiplier	コスト・リザーブ倍率	[POE12] ジェムの窓
Additional Reservation	追加のリザーブ	[POE2] ジェムの窓
Cooldown Time	クールダウン時間	[POE12] ジェムの窓
Attack Time	アタックタイム	[POE12] ジェムの窓
Cast Time	キャストタイム	[POE2] ジェムの窓
Attack Damage	アタックダメージ	[POE2] ジェムの窓
Critical Hit Chance	クリティカルヒット率	[POE2] ジェムの窓
Instant	インスタント	[POE12] ジェムの窓
{}% of base	基本の{}%	[POE2] ジェムの窓
{} sec ({} uses)	{}秒 ({}回使用可)	[POE2] ジェムの窓
{} sec	{}秒	[POE12] ジェムの窓
{} Levels from Gem	ジェムから {}レベル	[POE12] ジェムの窓
{} Levels from Gem (Max)	ジェムから {}レベル (最大)	[POE2] ジェムの窓
{} (Max)	{} (最大)	[POE12] ジェムの窓
{} Level from Corruption	穢れにより {} レベル	[POE2] ジェムの窓
{} Levels from Global Modifiers	グローバルモッドから {}レベル	[POE2] ジェムの窓
{} Levels from Supports	サポートジェムにより{}レベル	[POE2] ジェムの窓
Additional Effects From Quality:	品質による追加の効果:	[POE2] ジェムの窓
Legacy Gem	レガシージェム	[POE12] ジェムの窓
Gem only exists in Standard League	スタンダードリーグだけにあるジェム	[POE12] ジェムの窓
Requires:	装備条件:	[POE2] ジェムの窓
Requires	装備条件:	[POE2] ジェムの窓
Spirit	スピリット	[POE12] ジェムの窓
Ward	ルーンワード	[POE2] ジェムの窓
Runic Ward	ルーンワード	[POE2] ジェムの窓
Grants Skill: Level {} {}	スキルを付与: レベル {} {}	[POE2] 装備の窓
Grants Skill: {}	付与するスキル: {}	[POE2] 装備の窓
Bonded: {}	絆: {}	[POE2] 装備の窓
Small Passive Skills in Radius also grant {}	範囲内のスモールパッシブスキルは{}も付与する	[POE2] 装備の窓
Notable Passive Skills in Radius also grant {}	範囲内のノータブルパッシブスキルは{}も付与する	[POE2] 装備の窓
Grants {} Passive Skill Point	{} パッシブポイントを得る	[POE12] 装備の窓
Grants {} Passive Skill Points	{} パッシブポイントを得る	[POE12] 装備の窓
{} Passive Skill Points become Weapon Set Skill Points	{}パッシブスキル ポイントが武器セットスキルポイントとなる。	[POE2] 装備の窓
{} Weapon Set Passive Skill Points	武器セットパッシブスキルポイント {}	[POE2] 装備の窓
{} to Level of all {} Skills	全ての{}スキルのレベル {}	[POE12] 装備の窓
Runic Ward recovery can can Overflow maximum Runic Ward	ルーンワード回復は最大ルーンワードをオーバーフローできる	[POE2] 装備の窓
Eat a Soul on Hitting an enemy with an Open Weakness	オープンウィークネス状態の敵に対するヒット時に魂を喰らう	[POE2] 装備の窓
Non-Channelling Spells have {}% increased Critical Hit Chance per 100 maximum Mana	チャネリング以外のスペルは最大マナ100ごとにクリティカルヒット率が{}%増加する	[POE2] 装備の窓
{}% of Chaos Damage from Hits taken as a Damage of a random Element	ヒットから受ける混沌ダメージの{}%をランダムな元素属性のダメージとして受ける	[POE2] 装備の窓
Pustule Detonation radius is {} metres	胞子嚢の爆発の半径は{}m	[POE2] 装備の窓
Supported Skills deal {}% more Projectile Damage if you have Damaged an Enemy with a Melee Hit in the last eight seconds	過去8秒間にプレイヤーが近接ヒットで敵にダメージを与えていれば、サポートされたスキルの投射物ダメージが{}%上昇する	[POE2] 装備の窓
Supported Skills deal {}% more Projectile Damage if you have Damaged an Enemy with a Melee Hit in the last two seconds	過去2秒間にプレイヤーが近接ヒットで敵にダメージを与えていれば、サポートされたスキルの投射物ダメージが{}%上昇する	[POE2] 装備の窓
Acid Spit	酸吐き	[POE2] モンスターのスキルの効果の組
Artillery Impact	砲撃の着弾	[POE2] モンスターのスキルの効果の組
Average of All Sources	全ての発生元の平均	[POE2] モンスターのスキルの効果の組
This Source Only	この発生元のみ	[POE12] モンスターのスキルの効果の組
This Source Only, Ignoring Chance	この発生元のみ(確率を無視)	[POE12] モンスターのスキルの効果の組
Basic Attack (Cold)	基本アタック(冷気)	[POE2] モンスターのスキルの効果の組
Basic Attack (Fire)	基本アタック(火)	[POE2] モンスターのスキルの効果の組
Basic Attack (Lightning)	基本アタック(雷)	[POE2] モンスターのスキルの効果の組
Beam Impact	ビームの着弾	[POE2] モンスターのスキルの効果の組
Big Slam	大スラム	[POE2] モンスターのスキルの効果の組
Bite	噛みつき	[POE12] モンスターのスキルの効果の組
Blood Spit Impact	血吐きの着弾	[POE2] モンスターのスキルの効果の組
Blood Spray Impact	血しぶきの着弾	[POE2] モンスターのスキルの効果の組
Boiling Blood	沸騰する血	[POE12] モンスターのスキルの効果の組
Bolt Impact	ボルトの着弾	[POE12] モンスターのスキルの効果の組
Charge Impact	突進の衝撃	[POE2] モンスターのスキルの効果の組
Cold Spell	冷気スペル	[POE2] モンスターのスキルの効果の組
Corrupted Blood	穢れた血	[POE2] モンスターのスキルの効果の組
Death Explosion	死亡時の爆発	[POE2] モンスターのスキルの効果の組
Death Mortar	死亡時の砲撃	[POE2] モンスターのスキルの効果の組
Dive	急降下	[POE12] モンスターのスキルの効果の組
Empowered Headbutt	強化した頭突き	[POE2] モンスターのスキルの効果の組
Empowered Punch	強化したパンチ	[POE2] モンスターのスキルの効果の組
Empowered Slam	強化したスラム	[POE2] モンスターのスキルの効果の組
Enraged Kick	激怒のキック	[POE2] モンスターのスキルの効果の組
Enraged Leap Slam	激怒のリープスラム	[POE2] モンスターのスキルの効果の組
Firehose	炎の噴射	[POE2] モンスターのスキルの効果の組
Flamethrower	火炎放射	[POE12] モンスターのスキルの効果の組
Fissure	亀裂	[POE2] モンスターのスキルの効果の組
Fissure Explosion	亀裂の爆発	[POE2] モンスターのスキルの効果の組
Goop Ball Impact	粘液弾の着弾	[POE2] モンスターのスキルの効果の組
Goop Explosion	粘液の爆発	[POE2] モンスターのスキルの効果の組
Grenade Explosion	グレネードの爆発	[POE2] モンスターのスキルの効果の組
Ground Laser	地面のレーザー	[POE2] モンスターのスキルの効果の組
Ground Slash	地面の斬撃	[POE2] モンスターのスキルの効果の組
Headbutt	頭突き	[POE2] モンスターのスキルの効果の組
Ice Beam	氷のビーム	[POE2] モンスターのスキルの効果の組
Large Ball Flame Geyser	大きな弾の炎の間欠泉	[POE2] モンスターのスキルの効果の組
Large Ball Impact	大きな弾の着弾	[POE2] モンスターのスキルの効果の組
Small Ball Impact	小さな弾の着弾	[POE2] モンスターのスキルの効果の組
Laser	レーザー	[POE12] モンスターのスキルの効果の組
Leap Attach	跳躍アタック	[POE2] モンスターのスキルの効果の組
Left Cleave	左のクリーヴ	[POE2] モンスターのスキルの効果の組
Right Cleave	右のクリーヴ	[POE2] モンスターのスキルの効果の組
Lightning Blast	雷の爆発	[POE2] モンスターのスキルの効果の組
Lightning Ground Slash	雷の地面の斬撃	[POE2] モンスターのスキルの効果の組
Lightning Nova	ライトニングノヴァ	[POE2] モンスターのスキルの効果の組
Mass Mortar	一斉砲撃	[POE2] モンスターのスキルの効果の組
Omega Beam	オメガビーム	[POE12] モンスターのスキルの効果の組
Orb Donut Explosion	オーブの輪状の爆発	[POE2] モンスターのスキルの効果の組
Orb Explosion	オーブの爆発	[POE2] モンスターのスキルの効果の組
Overhead Slam	頭上からのスラム	[POE2] モンスターのスキルの効果の組
Pillar Slam	柱のスラム	[POE2] モンスターのスキルの効果の組
Poison Spray	毒のしぶき	[POE2] モンスターのスキルの効果の組
Pus Ground	膿の領域	[POE2] モンスターのスキルの効果の組
Pustule	胞子嚢	[POE12] モンスターのスキルの効果の組
Pyramid Beam	ピラミッドのビーム	[POE2] モンスターのスキルの効果の組
Rail Shot	レールショット	[POE2] モンスターのスキルの効果の組
Raise Bugs	虫の召喚	[POE2] モンスターのスキルの効果の組
Self-Destruct	自爆	[POE2] モンスターのスキルの効果の組
Shock Rifle	ショックライフル	[POE2] モンスターのスキルの効果の組
Smite	スマイト	[POE2] モンスターのスキルの効果の組
Snowball Impact	雪玉の着弾	[POE2] モンスターのスキルの効果の組
Sonic Projectile	音波の投射物	[POE2] モンスターのスキルの効果の組
Sonic Pulse	音波の波動	[POE2] モンスターのスキルの効果の組
Spear Dash	槍のダッシュ	[POE2] モンスターのスキルの効果の組
Spike Burst	棘のバースト	[POE2] モンスターのスキルの効果の組
Spike Mortar	棘の砲撃	[POE2] モンスターのスキルの効果の組
Spike Nova	棘のノヴァ	[POE2] モンスターのスキルの効果の組
Spike Shrapnel	棘の弾片	[POE2] モンスターのスキルの効果の組
Stab Attack	刺突アタック	[POE12] モンスターのスキルの効果の組
Sulphur Gas	硫黄ガス	[POE2] モンスターのスキルの効果の組
Summon Maggots	蛆の召喚	[POE2] モンスターのスキルの効果の組
Summon Minions	ミニオンの召喚	[POE2] モンスターのスキルの効果の組
Sword Barrage	剣の連撃	[POE2] モンスターのスキルの効果の組
Tail Swipe	尻尾の薙ぎ払い	[POE2] モンスターのスキルの効果の組
Tail Whip	尻尾の打撃	[POE2] モンスターのスキルの効果の組
Volatile Mote	ヴォラタイルモート	[POE2] モンスターのスキルの効果の組
Vomit	嘔吐	[POE2] モンスターのスキルの効果の組
Vomit Ground	嘔吐の領域	[POE2] モンスターのスキルの効果の組
Vomit Impact	嘔吐の着弾	[POE2] モンスターのスキルの効果の組
Web Ground	蜘蛛の巣の領域	[POE2] モンスターのスキルの効果の組
Web Impact	蜘蛛の巣の着弾	[POE2] モンスターのスキルの効果の組
Web Projectile	蜘蛛の巣の投射物	[POE2] モンスターのスキルの効果の組
Zap	電撃	[POE12] モンスターのスキルの効果の組
Any Martial Weapon	いずれかのマーシャル武器	[POE2] ジェムの窓(武器の条件)
Any Melee Martial Weapon	いずれかの近接マーシャル武器	[POE2] ジェムの窓(武器の条件)
Any Melee Martial Weapon or Unarmed	全ての近接マーシャル武器または素手	[POE2] ジェムの窓(武器の条件)
Any non-Talisman Martial Weapon	任意のタリスマン以外のマーシャル武器	[POE2] ジェムの窓(武器の条件)
Any non-Talisman Melee Martial Weapon	タリスマン以外のいずれかの近接マーシャル武器	[POE2] ジェムの窓(武器の条件)
Any Shield	任意の盾	[POE2] ジェムの窓(武器の条件)
Armoured Shield	アーマーシールド	[POE2] ジェムの窓(武器の条件)
Unarmed	素手	[POE2] ジェムの窓(武器の条件)
One Hand Mace	片手メイス	[POE2] ベースの種類
Two Hand Mace	両手メイス	[POE2] ベースの種類
One Hand Axe	片手斧	[POE2] ベースの種類
Two Hand Axe	両手斧	[POE2] ベースの種類
One Hand Sword	片手剣	[POE2] ベースの種類
Two Hand Sword	両手剣	[POE2] ベースの種類
Quarterstaff	クォータースタッフ	[POE2] ベースの種類
Talisman	タリスマン	[POE12] ベースの種類
Charm	チャーム	[POE12] ベースの種類
Flail	フレイル	[POE2] ベースの種類
Focus	フォーカス	[POE12] ベースの種類
Quiver	矢筒	[POE12] ベースの種類
Shield	盾	[POE12] ベースの種類
Transcendent Limb	超越の手足	[POE2] ベースの種類
Energy Blade One Handed	エナジーブレード(片手)	[POE12] ベースの種類
Energy Blade Two Handed	エナジーブレード(両手)	[POE12] ベースの種類
Purity of Lighting	=Purity of Lightning	[POE2] PoB の書き間違いの名前
Devestating Devices	=Devastating Devices	[POE2] PoB の書き間違いの名前
Life Leech. Armour and Evasion while Leeching	=Life Leech, Armour and Evasion while Leeching	[POE2] PoB の書き間違いの名前
Defenses and Companion Life	=Defences and Companion Life	[POE2] PoB の書き間違いの名前
The Final Letter	=Final Letter	[POE2] PoB の書き間違いの名前
Mjolner	=Mjölner	[POE12] PoB の書き間違いの名前
Summon Spectre	スペクター召喚	[POE2] スキルの名前
Tamed Companion	テイムコンパニオン	[POE2] スキルの名前
Ballista Bolt	バリスタボルト	[POE2] スキルの名前
Deal your thorns damage.	プレイヤーの棘ダメージを与える。	[POE2] スキルの名前
Deal twice your thorns damage.	プレイヤーの棘ダメージの2倍を与える。	[POE2] スキルの名前
{} (Floor {})	{} (第{}層)	[POE2] 場所の名前(モンスターの管理の窓)
Has {} Augment Sockets	オーグメントソケットを{}個持つ	[POE2] 装備の窓
Requires Level {}	装備条件: レベル {}	[POE12] 装備の窓
Abyssal Wasting also applies {0:-d}% to Cold Resistance	アビスの消耗は冷気耐性{0:-d}%も付与する	[POE2] 装備の窓
Abyssal Wasting also applies {0:-d}% to Fire Resistance	アビスの消耗は火耐性{0:-d}%も付与する	[POE2] 装備の窓
Abyssal Wasting also applies {0:-d}% to Lightning Resistance	アビスの消耗は雷耐性{0:-d}%も付与する	[POE2] 装備の窓
Legacy of Amethyst	アメジストの遺産	[POE2] 装備の窓
Legacy of Basalt	バサルトの遺産	[POE2] 装備の窓
Legacy of Bismuth	ビスマスの遺産	[POE2] 装備の窓
Legacy of Granite	グラナイトの遺産	[POE2] 装備の窓
Legacy of Jade	ヒスイの遺産	[POE2] 装備の窓
Legacy of Quicksilver	水銀の遺産	[POE2] 装備の窓
Legacy of Silver	シルバーの遺産	[POE2] 装備の窓
Legacy of Stibnite	スティブナイトの遺産	[POE2] 装備の窓
Legacy of Sulphur	硫黄の遺産	[POE2] 装備の窓
Legacy of Topaz	トパーズの遺産	[POE2] 装備の窓
Weapon Range	武器攻撃距離	[POE2] 装備の窓
Limited to	個数制限	[POE2] 装備の窓
Very Small	極小	[POE2] 装備の窓
Medium-Large	中大	[POE2] 装備の窓
Very Large	特大	[POE2] 装備の窓
Massive	巨大	[POE2] 装備の窓
Variable	変更可能	[POE2] 装備の窓
Reserved Darkness	リザーブしたダークネス	[POE2] 左の一覧
Movement Speed Modifier	移動スピードモッド	[POE2] 左の一覧
Light Radius	光半径	[POE2] 並べ方(ユニークの一覧など)
Stun Threshold	スタン閾値	[POE2] 計算画面
Skill Movement Speed	スキル中の移動スピード	[POE2] 左の一覧
Block Chance	ブロック率	[POE2] 左の一覧
MH Stun Threshold	MH スタン閾値	[POE2] 計算画面
OH Stun Threshold	OH スタン閾値	[POE2] 計算画面
Purity of Cold	=Purity of Ice	[POE2] スキルの名前
Oisin's Oath	=Oisín's Oath	[POE2] スキルの名前
Morrigan's Insight	=Mórrigan's Insight	[POE2] スキルの名前
(Map)	(マップ)	[POE2] 場所の名前(モンスターの管理の窓)
Anoint {}	{}をアノイント	[POE12] Items 画面(アノイントの窓)
No Anoint	アノイントなし	[POE12] Items 画面(アノイントの窓)
Enchants	エンチャント	[POE12] Items 画面(コラプトの窓)
Enchant #	エンチャント #	[POE2] Items 画面(コラプトの窓)
(stun threshold)	(スタン閾値)	[POE2] 計算画面(内訳)
CWDT Threshold	CWDT 閾値	[POE2] 計算画面(内訳)
(Fire)	(火)	[POE12] 計算画面(内訳)
(Cold)	(冷気)	[POE12] 計算画面(内訳)
(Lightning)	(雷)	[POE12] 計算画面(内訳)
(Chaos)	(混沌)	[POE12] 計算画面(内訳)
(Physical)	(物理)	[POE12] 計算画面(内訳)
mana	マナ	[POE12] 計算画面(内訳)
life	ライフ	[POE12] 計算画面(内訳)
rage	憤怒	[POE12] 計算画面(内訳)
soul	ソウル	[POE12] 計算画面(内訳)
ES	ES	[POE12] 計算画面(内訳)
mana/s	マナ/秒	[POE12] 計算画面(内訳)
life/s	ライフ/秒	[POE12] 計算画面(内訳)
ES/s	ES/秒	[POE12] 計算画面(内訳)
skill	スキル	[POE12] 計算画面(内訳)
attack	アタック	[POE12] 計算画面(内訳)
cast	キャスト	[POE12] 計算画面(内訳)
trigger	トリガー	[POE12] 計算画面(内訳)
normal	ノーマル	[POE12] 計算画面(内訳)
magic	マジック	[POE12] 計算画面(内訳)
rare	レア	[POE12] 計算画面(内訳)
unique	ユニーク	[POE12] 計算画面(内訳)
SpellProjectile	スペル投射物	[POE12] 計算画面(内訳)
HeavyStun	ヘビースタン	[POE12] 計算画面(内訳)
Item	アイテム	[POE12] 計算画面(内訳)
Gem	ジェム	[POE12] 計算画面(内訳)
Quest	クエスト	[POE12] 計算画面(内訳)
Many Sources	複数の入手元	[POE12] 計算画面(内訳)
EnemyConfig	敵の設定	[POE12] 計算画面(内訳)
Withered	衰弱	[POE12] 計算画面(内訳)
Xesht	ゼシュト	[POE12] 計算画面(内訳)
Chill	冷却	[POE12] 計算画面(内訳)
(Pinnacle)	(ピナクル)	[POE2] 計算画面(内訳)
(minimum)	(最小)	[POE2] 計算画面(内訳)
(maximum)	(最大)	[POE2] 計算画面(内訳)
(current config)	(今の条件設定)	[POE12] 計算画面(内訳)
Strength Support Gems	筋力のサポートジェム	[POE12] 計算画面(内訳)
Dexterity Support Gems	器用さのサポートジェム	[POE12] 計算画面(内訳)
Intelligence Support Gems	知性のサポートジェム	[POE12] 計算画面(内訳)
{}% {} Bonus Effect	{}% {}のボーナス効果	[POE12] 計算画面(内訳)
(negative resistance unaffected by penetration)	(マイナスの耐性は貫通の影響を受けない)	[POE12] 計算画面(内訳)
(Negative resistance unaffected by penetration)	(マイナスの耐性は貫通の影響を受けない)	[POE12] 計算画面(内訳)
(penetration cannot bring resistances below {}%)	(貫通で耐性は {}% より下がらない)	[POE12] 計算画面(内訳)
(Penetration cannot bring resistances below {})	(貫通で耐性は {} より下がらない)	[POE12] 計算画面(内訳)
(converted from)	(変換した後の残り)	[POE12] 計算画面(内訳)
(converted to)	(変換で得た分)	[POE12] 計算画面(内訳)
(Base Damage)	(基礎ダメージ)	[POE12] 計算画面(内訳)
(Damage taken as {})	({}として受けるダメージ)	[POE12] 計算画面(内訳)
({} Damage)	({}ダメージ)	[POE12] 計算画面(内訳)
(Damage taken multi)	(受けるダメージの倍率)	[POE12] 計算画面(内訳)
({} Damage taken)	(受ける{}ダメージ)	[POE12] 計算画面(内訳)
{} Damage Taken	受ける{}ダメージ	[POE12] 計算画面(内訳)
Frost Shield Life	フロストシールドのライフ	[POE12] 計算画面(内訳)
Total Spectre Life	スペクターのライフ合計	[POE12] 計算画面(内訳)
Total Totem Life	トーテムのライフ合計	[POE12] 計算画面(内訳)
Total Companion Life	コンパニオンのライフ合計	[POE12] 計算画面(内訳)
Total Allied Energy shield	味方のエナジーシールド合計	[POE12] 計算画面(内訳)
{} Aegis charge	{}イージスの残量	[POE12] 計算画面(内訳)
Elemental Aegis charge	元素イージスの残量	[POE12] 計算画面(内訳)
Shared Aegis charge	共通イージスの残量	[POE12] 計算画面(内訳)
{} Guard charge	{}ガードの残量	[POE12] 計算画面(内訳)
Shared Guard charge	共通ガードの残量	[POE12] 計算画面(内訳)
Life change prevented by {}	{}で防いだライフの変化	[POE12] 計算画面(内訳)
Loss Prevented	防いだ喪失	[POE12] 計算画面(内訳)
{} to {} conversion	{}から{}への変換	[POE12] 計算画面(内訳)
(overridden from the Configuration tab)	(条件設定画面で上書き)	[POE12] 計算画面(内訳)
(overridden from the Configuration tab	(条件設定画面で上書き)	[POE12] 計算画面(内訳)
Approximate spell evade chance: {}%	スペルの回避率の目安: {}%	[POE12] 計算画面(内訳)
Approximate spell projectile evade chance: {}%	スペル投射物の回避率の目安: {}%	[POE12] 計算画面(内訳)
Approximate deflect chance: {}%	受け流し確率の目安: {}%	[POE12] 計算画面(内訳)
{} Regeneration:	{}の自動回復:	[POE12] 計算画面(内訳)
Unaffected by {} Regen	{}の自動回復の影響を受けない	[POE12] 計算画面(内訳)
(degen)	(減少)	[POE12] 計算画面(内訳)
(recovery)	(回復)	[POE12] 計算画面(内訳)
(overflow recovery)	(あふれた回復)	[POE12] 計算画面(内訳)
Excess recovery applied to Energy Shield	余った回復はエナジーシールドに適用	[POE12] 計算画面(内訳)
= {}% over {} seconds	= {}%({}秒間)	[POE12] 計算画面(内訳)
{}% over {} seconds	{}%({}秒間)	[POE12] 計算画面(内訳)
(regeneration rate modifier)	(自動回復率の倍率)	[POE12] 計算画面(内訳)
(enemy damage conversion)	(敵のダメージの変換)	[POE12] 計算画面(内訳)
{}% percent of Armour applies	アーマーの {}% を適用	[POE12] 計算画面(内訳)
{}% percent of Evasion applies	回避力の {}% を適用	[POE12] 計算画面(内訳)
{}% percent of Energy Shield applies	エナジーシールドの {}% を適用	[POE12] 計算画面(内訳)
Armour contributing to reduction: {}	軽減に使うアーマー: {}	[POE12] 計算画面(内訳)
{} contributing to reduction: {}	軽減に使う{}: {}	[POE12] 計算画面(内訳)
Reduction from Armour: {}	アーマーによる軽減: {}	[POE12] 計算画面(内訳)
Combined Defence used for reduction: {}	軽減に使う防御力の合計: {}	[POE12] 計算画面(内訳)
Reduction from combined Defence: {}	防御力の合計による軽減: {}	[POE12] 計算画面(内訳)
Enemy Hit Damage After Resistance: {}	耐性適用後の敵のヒットダメージ: {}	[POE12] 計算画面(内訳)
Enemy Hit Damage: {}	敵のヒットダメージ: {}	[POE12] 計算画面(内訳)
Base {} Damage Reduction: {}	基礎{}ダメージ軽減率: {}	[POE12] 計算画面(内訳)
Enemy Overwhelm {} Damage: {}	敵の{}ダメージ圧倒: {}	[POE12] 計算画面(内訳)
+ Enemy Overwhelm {} Damage: {}	+ 敵の{}ダメージ圧倒: {}	[POE12] 計算画面(内訳)
Total {} Damage Reduction: {}	{}ダメージ軽減率の合計: {}	[POE12] 計算画面(内訳)
Base {} Damage Taken: {}	受ける{}ダメージの基礎: {}	[POE12] 計算画面(内訳)
+ Flat: {}	+ 固定値: {}	[POE12] 計算画面(内訳)
x Taken: {}	x 受けるダメージ: {}	[POE12] 計算画面(内訳)
x Spell Suppression: {}	x スペルダメージ抑制: {}	[POE12] 計算画面(内訳)
x Deflection: {}	x 受け流し: {}	[POE12] 計算画面(内訳)
+ Impale: {}	+ 串刺し: {}	[POE12] 計算画面(内訳)
Enemy Pen: {}	敵の貫通: {}	[POE12] 計算画面(内訳)
Taken: {}	受けるダメージ: {}	[POE12] 計算画面(内訳)
(increased threshold)	(閾値の増加)	[POE12] 計算画面(内訳)
(more threshold)	(閾値の上昇)	[POE12] 計算画面(内訳)
(increased duration)	(持続時間の増加)	[POE12] 計算画面(内訳)
(increased/reduced recovery)	(復帰の増加/減少)	[POE12] 計算画面(内訳)
(increased/reduced block recovery)	(ブロックからの復帰の増加/減少)	[POE12] 計算画面(内訳)
Stun Chance has to be more than {}% to stun.	スタン率が {}% を超えるとスタンします。	[POE12] 計算画面(内訳)
(1 - chance to avoid stun)	(1 - スタンを無効化する確率)	[POE12] 計算画面(内訳)
(portion taken over 4 seconds instead)	(代わりに4秒間で受ける割合)	[POE12] 計算画面(内訳)
(initial portion taken by petrified blood)	(ペトリファイドブラッドが最初に受ける割合)	[POE12] 計算画面(内訳)
(portion not already taken over time)	(まだ時間をかけて受けていない割合)	[POE12] 計算画面(内訳)
(portion of life on low life)	(低ライフ分のライフの割合)	[POE12] 計算画面(内訳)
(final portion taken by petrified blood)	(ペトリファイドブラッドが最終的に受ける割合)	[POE12] 計算画面(内訳)
(portion taken by petrified blood)	(ペトリファイドブラッドが受ける割合)	[POE12] 計算画面(内訳)
(portion taken from mana)	(マナが受ける割合)	[POE12] 計算画面(内訳)
Effective life: {}	実効ライフ: {}	[POE12] 計算画面(内訳)
(portion taken from guard)	(ガードが受ける割合)	[POE12] 計算画面(内訳)
(from config)	(条件設定画面の値)	[POE12] 計算画面(内訳)
(taken from hits)	(ヒットから受ける割合)	[POE12] 計算画面(内訳)
(taken from deflected hits, scaled by deflect chance)	(受け流したヒットから受ける割合。受け流し確率を掛けた値)	[POE12] 計算画面(内訳)
Mana through MoM: {}	MoM のマナ: {}	[POE2] 計算画面(内訳)
Energy Shield: {}true	エナジーシールド: {}(混沌ダメージを2倍受ける)	[POE12] 計算画面(内訳)
Energy Shield: {}	エナジーシールド: {}	[POE12] 計算画面(内訳)
Energy Shieldtrue	エナジーシールド(混沌ダメージを2倍受ける)	[POE12] 計算画面(内訳)
(ES takes double damage from chaos)	(ES は混沌ダメージを2倍受ける)	[POE12] 計算画面(内訳)
(suppression effect)	(抑制の効果)	[POE12] 計算画面(内訳)
(deflect effect)	(受け流しの効果)	[POE12] 計算画面(内訳)
(chance for avoidance to fail)	(無効化に失敗する確率)	[POE12] 計算画面(内訳)
(of damage taken from a {} hit)	({}ヒットから受けるダメージに対して)	[POE12] 計算画面(内訳)
(of damage taken from an {} hit)	({}ヒットから受けるダメージに対して)	[POE2] 計算画面(内訳)
(chance for evasion to fail)	(回避に失敗する確率)	[POE12] 計算画面(内訳)
(chance for dodge to fail)	(ドッジに失敗する確率)	[POE12] 計算画面(内訳)
(chance for damage avoidance to fail)	(ダメージの無効化に失敗する確率)	[POE12] 計算画面(内訳)
unlucky worst of {}	不運: {}回のうち最悪の結果	[POE12] 計算画面(内訳)
(chance to be hit by a {} hit)	({}ヒットを受ける確率)	[POE12] 計算画面(内訳)
(chance to be hit by an {} hit)	({}ヒットを受ける確率)	[POE2] 計算画面(内訳)
(total damage taken during ehp calcs)	(EHP の計算で受けるダメージの合計)	[POE12] 計算画面(内訳)
(percent of damage recouped)	(ダメージを回収する割合)	[POE12] 計算画面(内訳)
(total elemental damage taken during ehp calcs)	(EHP の計算で受ける元素ダメージの合計)	[POE12] 計算画面(内訳)
(total {} damage taken during ehp calcs)	(EHP の計算で受ける{}ダメージの合計)	[POE12] 計算画面(内訳)
(total damage recoup amount)	(ダメージの回収量の合計)	[POE12] 計算画面(内訳)
(over {} seconds)	({}秒間)	[POE12] 計算画面(内訳)
(total damage mitigated pseudo recoup amount)	(軽減したダメージから回収する量の合計)	[POE12] 計算画面(内訳)
(total time of the recoup (survival time + {} seconds))	(回収にかかる時間の合計(生存時間 + {}秒))	[POE12] 計算画面(内訳)
(total time of the recoup (survival time + {} seconds)	(回収にかかる時間の合計(生存時間 + {}秒)	[POE12] 計算画面(内訳)
(total damage prevented by {} / {})	({} / {}で防いだダメージの合計)	[POE12] 計算画面(内訳)
(percent of damage taken from {})	({}から受けるダメージの割合)	[POE12] 計算画面(内訳)
(total damage prevented by petrified blood)	(ペトリファイドブラッドで防いだダメージの合計)	[POE12] 計算画面(内訳)
(percent of damage taken from petrified blood)	(ペトリファイドブラッドから受けるダメージの割合)	[POE12] 計算画面(内訳)
(total time of the degen (survival time + 4 seconds))	(減少にかかる時間の合計(生存時間 + 4秒))	[POE12] 計算画面(内訳)
(total life recouped per second)	(毎秒のライフの回収の合計)	[POE12] 計算画面(内訳)
(total life taken over time per second)	(毎秒失うライフの合計)	[POE12] 計算画面(内訳)
Pvp Formula is (D/(T*M))^E*T*M*P, where D is the damage, T is the time taken,	PvP の計算式は (D/(T*M))^E*T*M*P です。D はダメージ、T はかかる時間、	[POE12] 計算画面(内訳)
Pvp Formula is (D/(T*M))^E*T*M, where D is the damage, T is the time taken,	PvP の計算式は (D/(T*M))^E*T*M です。D はダメージ、T はかかる時間、	[POE12] 計算画面(内訳)
M is the multiplier, E is the exponent and P is the percentage of that type (ele or non ele)	M は倍率、E は指数、P はその種類(元素・元素以外)の割合です	[POE2] 計算画面(内訳)
M is the multiplier and E is the exponent	M は倍率、E は指数です	[POE2] 計算画面(内訳)
(M= {} for ele and {} for non-ele)(E= {} for ele and {} for non-ele)	(M= 元素 {}、元素以外 {})(E= 元素 {}、元素以外 {})	[POE12] 計算画面(内訳)
(M= {} for non-ele)(E= {} for non-ele)	(M= 元素以外 {})(E= 元素以外 {})	[POE12] 計算画面(内訳)
(M= {} for ele)(E= {} for ele)	(M= 元素 {})(E= 元素 {})	[POE12] 計算画面(内訳)
(portionNonElemental + portionElemental) * PvP multiplier	(元素以外の分 + 元素の分) * PvP の倍率	[POE2] 計算画面(内訳)
(portionNonElemental + portionElemental)	(元素以外の分 + 元素の分)	[POE12] 計算画面(内訳)
(portionNonElemental * PvP multiplier)	(元素以外の分 * PvP の倍率)	[POE12] 計算画面(内訳)
(portionElemental * PvP multiplier)	(元素の分 * PvP の倍率)	[POE12] 計算画面(内訳)
maximum survivable enemy damage (approximate)	耐えられる敵のダメージの最大(概算)	[POE12] 計算画面(内訳)
Base Type	元の種類	[POE12] 計算画面(内訳)
Final Type	最終の種類	[POE12] 計算画面(内訳)
Taken As Percent	受ける割合	[POE12] 計算画面(内訳)
Multiplier	倍率	[POE12] 計算画面(内訳)
Degen	減少	[POE12] 計算画面(内訳)
Total Life Degen	ライフの減少の合計	[POE12] 計算画面(内訳)
Total Mana Degen	マナの減少の合計	[POE12] 計算画面(内訳)
Total Energy Shield Degen	エナジーシールドの減少の合計	[POE12] 計算画面(内訳)
(total life regen)	(ライフ自動回復の合計)	[POE12] 計算画面(内訳)
(total life degen)	(ライフの減少の合計)	[POE12] 計算画面(内訳)
(total mana regen)	(マナ自動回復の合計)	[POE12] 計算画面(内訳)
(total mana degen)	(マナの減少の合計)	[POE12] 計算画面(内訳)
(total energy shield regen)	(エナジーシールド自動回復の合計)	[POE12] 計算画面(内訳)
(total energy shield degen)	(エナジーシールドの減少の合計)	[POE12] 計算画面(内訳)
Net Life Regen: {}	正味のライフ自動回復: {}	[POE12] 計算画面(内訳)
+ Net Mana Regen: {}	+ 正味のマナ自動回復: {}	[POE12] 計算画面(内訳)
+ Net Energy Shield Regen: {}	+ 正味のエナジーシールド自動回復: {}	[POE12] 計算画面(内訳)
= Total Net Regen: {}	= 正味の自動回復の合計: {}	[POE12] 計算画面(内訳)
(average life recoup)	(ライフの回収の平均)	[POE12] 計算画面(内訳)
(average life lost over time)	(時間をかけて失うライフの平均)	[POE12] 計算画面(内訳)
(average mana recoup)	(マナの回収の平均)	[POE12] 計算画面(内訳)
(average energy shield recoup)	(エナジーシールドの回収の平均)	[POE12] 計算画面(内訳)
(base cooldown of triggered skill)	(トリガーされるスキルの基礎クールダウン)	[POE12] 計算画面(内訳)
(increased/reduced cooldown recovery)	(クールダウン解消の増加/減少)	[POE12] 計算画面(内訳)
(final cooldown of triggered skill)	(トリガーされるスキルの最終クールダウン)	[POE12] 計算画面(内訳)
(effective trigger cooldown)	(トリガーの実効クールダウン)	[POE12] 計算画面(内訳)
(biggest of trigger cooldown and triggered skill cooldown)	(トリガーと、トリガーされるスキルのうち、長い方のクールダウン)	[POE12] 計算画面(内訳)
(adjusted for server tick rate)	(サーバーの更新間隔に合わせた値)	[POE12] 計算画面(内訳)
Next AoE breakpoint: {}% increased or {}% more	次の効果範囲の区切り: {}% 増加 か {}% 上昇	[POE12] 計算画面(内訳)
Next Proj. Speed breakpoint: {}% increased or {}% more	次の投射物スピードの区切り: {}% 増加 か {}% 上昇	[POE12] 計算画面(内訳)
Previous AoE breakpoint: {}% increased or {}% more	前の効果範囲の区切り: {}% 増加 か {}% 上昇	[POE12] 計算画面(内訳)
Previous Proj. Speed breakpoint: {}% increased or {}% more	前の投射物スピードの区切り: {}% 増加 か {}% 上昇	[POE12] 計算画面(内訳)
Inputs	計算に使う値	[POE12] 計算画面(内訳)
Description	説明	[POE12] 計算画面(内訳)
fixed deadzone radius	固定の内側の半径	[POE12] 計算画面(内訳)
net AoE multiplier (scales area)	効果範囲の倍率(面積に掛かる)	[POE12] 計算画面(内訳)
net projectile speed multiplier (scales range)	投射物スピードの倍率(距離に掛かる)	[POE12] 計算画面(内訳)
chance of	の確率で	[POE12] 計算画面(内訳)
base radius resulting in	の基礎の半径 →	[POE12] 計算画面(内訳)
final radius	の最終の半径	[POE12] 計算画面(内訳)
Next closest 0.1m breakpoint: {}% increased AoE / a {}% more AoE multiplier	次に近い 0.1m の区切り: 効果範囲 {}% 増加 / 効果範囲倍率 {}% 上昇	[POE12] 計算画面(内訳)
Previous closest 0.1m breakpoint: {}% reduced AoE / a {}% less AoE multiplier	前に近い 0.1m の区切り: 効果範囲 {}% 減少 / 効果範囲倍率 {}% 低下	[POE12] 計算画面(内訳)
On average, the radius is {}m	半径の平均は {}m	[POE12] 計算画面(内訳)
{}: {}% attack time per add. projectile	{}: 追加の投射物ごとにアタック時間 {}%	[POE12] 計算画面(内訳)
Gain frequency:	獲得頻度:	[POE12] 計算画面(内訳)
(base cast time)	(基礎キャスト時間)	[POE12] 計算画面(内訳)
(increased/reduced gain frequency)	(獲得頻度の増加/減少)	[POE12] 計算画面(内訳)
(of cast time)	(キャスト時間に対して)	[POE12] 計算画面(内訳)
(increased/reduced cast speed)	(キャストスピードの増加/減少)	[POE12] 計算画面(内訳)
(reservation efficiency)	(リザーブ効率)	[POE12] 計算画面(内訳)
(delay modifier)	(遅延の倍率)	[POE12] 計算画面(内訳)
(activation modifier)	(起動の倍率)	[POE12] 計算画面(内訳)
(Base Timing)	(基礎のタイミング)	[POE12] 計算画面(内訳)
(Perfect Timing Window)	(完璧なタイミングの猶予)	[POE12] 計算画面(内訳)
(Base Revival Time)	(基礎の復活時間)	[POE12] 計算画面(内訳)
(Total Revival Time)	(復活時間の合計)	[POE12] 計算画面(内訳)
* 100% uptime (WarcryMaxHit Override)	* 稼働率 100%(ウォークライの最大ヒットの設定による上書き)	[POE12] 計算画面(内訳)
(base life per remnant)	(レムナントごとの基礎ライフ)	[POE12] 計算画面(内訳)
(remnant effect modifier)	(レムナントの効果の倍率)	[POE12] 計算画面(内訳)
(life per remnant)	(レムナントごとのライフ)	[POE12] 計算画面(内訳)
(base mana per remnant)	(レムナントごとの基礎マナ)	[POE12] 計算画面(内訳)
(mana per remnant)	(レムナントごとのマナ)	[POE12] 計算画面(内訳)
(base chaos gain per flame)	(炎ごとに混沌として獲得する基礎値)	[POE12] 計算画面(内訳)
(damage gained as chaos per flame)	(炎ごとに混沌として獲得するダメージ)	[POE12] 計算画面(内訳)
(base life leech per flame)	(炎ごとの基礎ライフリーチ)	[POE12] 計算画面(内訳)
(life leech per flame)	(炎ごとのライフリーチ)	[POE12] 計算画面(内訳)
(base mana leech per flame)	(炎ごとの基礎マナリーチ)	[POE12] 計算画面(内訳)
(mana leech per flame)	(炎ごとのマナリーチ)	[POE12] 計算画面(内訳)
(Base Crystal Life)	(氷の結晶の基礎ライフ)	[POE12] 計算画面(内訳)
(Ice Crystal Life)	(氷の結晶のライフ)	[POE12] 計算画面(内訳)
Throwing rate:	投擲頻度:	[POE12] 計算画面(内訳)
(base throwing rate)	(基礎の投擲頻度)	[POE12] 計算画面(内訳)
(increased/reduced throwing speed)	(投擲スピードの増加/減少)	[POE12] 計算画面(内訳)
(more/less throwing speed)	(投擲スピードの上昇/低下)	[POE12] 計算画面(内訳)
Throwing time:	投擲時間:	[POE12] 計算画面(内訳)
(base throwing time)	(基礎の投擲時間)	[POE12] 計算画面(内訳)
seconds per throw	秒/投擲	[POE12] 計算画面(内訳)
(additional mine thrown)	(追加で投げるマイン)	[POE12] 計算画面(内訳)
Effective Cooldown:	実効クールダウン:	[POE12] 計算画面(内訳)
(effect of {}% chance to not consume cooldown)	({}% の確率でクールダウンを消費しない効果)	[POE12] 計算画面(内訳)
(additional use)	(追加の使用)	[POE2] 計算画面(内訳)
(additional uses)	(追加の使用)	[POE2] 計算画面(内訳)
Placement speed:	設置スピード:	[POE12] 計算画面(内訳)
(base placement speed)	(基礎の設置スピード)	[POE12] 計算画面(内訳)
(increased/reduced placement speed)	(設置スピードの増加/減少)	[POE12] 計算画面(内訳)
(more/less placement speed)	(設置スピードの上昇/低下)	[POE12] 計算画面(内訳)
Totems Summoned: {}	召喚したトーテム: {}	[POE12] 計算画面(内訳)
(base life of a level {} monster)	(レベル {} のモンスターの基礎ライフ)	[POE12] 計算画面(内訳)
({} variety multiplier)	({}の種類の倍率)	[POE12] 計算画面(内訳)
(map level {} monster life multiplier from config)	(条件設定のレベル {} のマップのモンスターのライフ倍率)	[POE12] 計算画面(内訳)
(corpse maximum life increases)	(死体の最大ライフの増加)	[POE12] 計算画面(内訳)
Primary duration:	1つ目の持続時間:	[POE12] 計算画面(内訳)
Secondary duration:	2つ目の持続時間:	[POE12] 計算画面(内訳)
Tertiary duration:	3つ目の持続時間:	[POE12] 計算画面(内訳)
(duration modifier)	(持続時間の倍率)	[POE12] 計算画面(内訳)
(increased/reduced detonation time)	(起爆時間の増加/減少)	[POE12] 計算画面(内訳)
(more/less detonation time)	(起爆時間の上昇/低下)	[POE12] 計算画面(内訳)
(additional {} cost)	(追加の{}コスト)	[POE12] 計算画面(内訳)
(mana cost conversion)	(マナコストの変換)	[POE12] 計算画面(内訳)
(increased/reduced {} cost)	({}コストの増加/減少)	[POE12] 計算画面(内訳)
(more/less {} cost)	({}コストの上昇/低下)	[POE12] 計算画面(内訳)
({} cost efficiency)	({}コスト効率)	[POE12] 計算画面(内訳)
(total {} cost)	({}コストの合計への加算)	[POE12] 計算画面(内訳)
Contribution from Main Hand:	メインハンドの分:	[POE12] 計算画面(内訳)
(portion of instances created by main hand)	(メインハンドで発生した割合)	[POE12] 計算画面(内訳)
Contribution from Off Hand:	オフハンドの分:	[POE12] 計算画面(内訳)
(portion of instances created by off hand)	(オフハンドで発生した割合)	[POE12] 計算画面(内訳)
{}% of ailment stacks use maximum damage	状態異常のスタックの {}% が最大ダメージを使う	[POE12] 計算画面(内訳)
{}% of ailment stacks use non-maximum damage	状態異常のスタックの {}% が最大以外のダメージを使う	[POE12] 計算画面(内訳)
All ailment stacks comes from {}	状態異常のスタックの元は全て{}	[POE12] 計算画面(内訳)
Effective Accuracy vs Enemy	敵に対する実効命中力	[POE12] 計算画面(内訳)
(distance penalty)	(距離のペナルティ)	[POE12] 計算画面(内訳)
Using Main Hand Accuracy due to Mastery: {}	マスタリーによりメインハンドの命中力を使用: {}	[POE12] 計算画面(内訳)
Approximate hit chance at:	距離ごとの命中率の目安:	[POE12] 計算画面(内訳)
Accuracy Hit Chance: {}	命中力による命中率: {}	[POE12] 計算画面(内訳)
Note: Your hit chance can exceed 100%.	注意: 命中率は100%を超えることがあります。	[POE12] 計算画面(内訳)
Excess values are shown as (+x%)	超えた分は (+x%) で表示します	[POE12] 計算画面(内訳)
Trauma	トラウマ	[POE2] 計算画面(内訳)
trauma	トラウマ	[POE12] 計算画面(内訳)
(duration)	(持続時間)	[POE12] 計算画面(内訳)
Maximum Sustainable Trauma Stacks	維持できるトラウマの最大スタック数	[POE12] 計算画面(内訳)
Attack Speed before increased Attack Speed	増加前のアタックスピード	[POE12] 計算画面(内訳)
attacks per second	アタック/秒	[POE12] 計算画面(内訳)
Trauma per second before increased Attack Speed	アタックスピード増加前の毎秒のトラウマ	[POE12] 計算画面(内訳)
trauma per second	トラウマ/秒	[POE12] 計算画面(内訳)
(1 / duration - trauma per second * increased attack speed per trauma / 100)	(1 / 持続時間 - 毎秒のトラウマ * トラウマごとのアタックスピード増加 / 100)	[POE12] 計算画面(内訳)
Attack Speed exceeds cap; Recalculating	アタックスピードが上限を超えたため、計算し直します	[POE12] 計算画面(内訳)
bolts per second	ボルト/秒	[POE12] 計算画面(内訳)
(firing rate)	(発射頻度)	[POE12] 計算画面(内訳)
(time per bolt)	(ボルトごとの時間)	[POE12] 計算画面(内訳)
(eff. bolt count)	(実効ボルト数)	[POE12] 計算画面(内訳)
(total firing time)	(発射時間の合計)	[POE12] 計算画面(内訳)
(base reload time)	(基礎のリロード時間)	[POE12] 計算画面(内訳)
(base reload rate)	(基礎のリロード頻度)	[POE12] 計算画面(内訳)
Note: modifiers to attack speed also affect reload speed	注意: アタックスピードのモッドは、リロードスピードにも影響します	[POE12] 計算画面(内訳)
(reload rate)	(リロード頻度)	[POE12] 計算画面(内訳)
(reload time)	(リロード時間)	[POE12] 計算画面(内訳)
(eff. reload time)	(実効リロード時間)	[POE12] 計算画面(内訳)
(total attack time)	(アタック時間の合計)	[POE12] 計算画面(内訳)
(eff. attack time)	(実効アタック時間)	[POE12] 計算画面(内訳)
(eff. attack rate)	(実効アタック頻度)	[POE12] 計算画面(内訳)
(skill cooldown)	(スキルのクールダウン)	[POE12] 計算画面(内訳)
(repeat count)	(繰り返し回数)	[POE12] 計算画面(内訳)
(casts per second)	(キャスト/秒)	[POE12] 計算画面(内訳)
(hits twice per attack)	(アタックごとに2回ヒット)	[POE12] 計算画面(内訳)
Use Offhand Weapon Attack Speed:	オフハンドの武器のアタックスピードを使用:	[POE12] 計算画面(内訳)
Combined hit from both weapons:	両方の武器を合わせたヒット:	[POE12] 計算画面(内訳)
Simultaneous hits from each weapon:	それぞれの武器の同時ヒット:	[POE12] 計算画面(内訳)
Alternating both weapons:	両方の武器を交互に使用:	[POE12] 計算画面(内訳)
Only Final Repeat	最後の繰り返しだけ	[POE12] 計算画面(内訳)
(minimum channel time)	(最短のチャネリング時間)	[POE12] 計算画面(内訳)
(attack time per stage)	(ステージごとのアタック時間)	[POE12] 計算画面(内訳)
(cast time per stage)	(ステージごとのキャスト時間)	[POE12] 計算画面(内訳)
(channel time multiplier)	(チャネリング時間の倍率)	[POE12] 計算画面(内訳)
NOTE: First stage has a {}x channel time multiplier	注意: 最初のステージのチャネリング時間の倍率は {} です	[POE12] 計算画面(内訳)
min(hit time, cooldown)	min(ヒット時間, クールダウン)	[POE12] 計算画面(内訳)
(hit time + cooldown)	(ヒット時間 + クールダウン)	[POE12] 計算画面(内訳)
Minimum Movement Speed while using this skill	このスキル使用中の移動スピードの最小	[POE12] 計算画面(内訳)
(This is the lowest movement speed you will reach while using this skill,	(このスキルの使用中に下がる、一番遅い移動スピードです。	[POE12] 計算画面(内訳)
subject to acceleration and deceleration)	加速と減速の影響を受けます)	[POE12] 計算画面(内訳)
(movement speed penalty from using skill)	(スキル使用中の移動スピードのペナルティ)	[POE12] 計算画面(内訳)
(increased/reduced penalty)	(ペナルティの増加/減少)	[POE12] 計算画面(内訳)
(more/less penalty)	(ペナルティの上昇/低下)	[POE12] 計算画面(内訳)
(movement speed penalty)	(移動スピードのペナルティ)	[POE12] 計算画面(内訳)
(100 - movement speed penalty)	(100 - 移動スピードのペナルティ)	[POE12] 計算画面(内訳)
(movement speed while casting)	(スキル使用中の移動スピード)	[POE12] 計算画面(内訳)
(movement speed modifier)	(移動スピードの倍率)	[POE12] 計算画面(内訳)
(action speed modifier)	(アクションスピードの倍率)	[POE12] 計算画面(内訳)
({} damage reduction)	({}ダメージ軽減率)	[POE12] 計算画面(内訳)
(number of exerts)	(強化する回数)	[POE12] 計算画面(内訳)
(attacks per second)	(アタック/秒)	[POE12] 計算画面(内訳)
(warcry cooldown)	(ウォークライのクールダウン)	[POE12] 計算画面(内訳)
(average warcry cooldown)	(ウォークライの平均クールダウン)	[POE12] 計算画面(内訳)
(number of empowered)	(強化の数)	[POE12] 計算画面(内訳)
(warcry cast time)	(ウォークライのキャスト時間)	[POE12] 計算画面(内訳)
Uptime Scaled {}	稼働率を掛けた{}	[POE12] 計算画面(内訳)
Average {} Damage:	{}の平均ダメージ:	[POE12] 計算画面(内訳)
(base double damage increase to hit 100%)	(100%になるまでのダブルダメージの増加)	[POE2] 計算画面(内訳)
(number of nearby allies (max=5))	(付近の味方の数(最大5))	[POE12] 計算画面(内訳)
capped at 100%	上限 100%	[POE12] 計算画面(内訳)
(second per attack)	(秒/アタック)	[POE12] 計算画面(内訳)
(fist of war cooldown)	(フィストオブウォーのクールダウン)	[POE12] 計算画面(内訳)
(fist of war damage multiplier)	(フィストオブウォーのダメージ倍率)	[POE2] 計算画面(内訳)
(fist of war uptime ratio)	(フィストオブウォーの稼働率)	[POE2] 計算画面(内訳)
(ancestral call cooldown)	(アンセストラルコールのクールダウン)	[POE12] 計算画面(内訳)
(ancestral call damage multiplier)	(アンセストラルコールのダメージ倍率)	[POE12] 計算画面(内訳)
(ancestral call uptime ratio)	(アンセストラルコールの稼働率)	[POE12] 計算画面(内訳)
(ancestral empowerment cooldown)	(先祖による強化のクールダウン)	[POE12] 計算画面(内訳)
(ancestral empowerment damage multiplier)	(先祖による強化のダメージ倍率)	[POE12] 計算画面(内訳)
(ancestral empowerment uptime ratio)	(先祖による強化の稼働率)	[POE12] 計算画面(内訳)
(combined ancestral boost damage multiplier x uptime ratio)	(先祖の加護のダメージ倍率 x 稼働率 の合計)	[POE12] 計算画面(内訳)
({} Uptime)	({}の稼働率)	[POE12] 計算画面(内訳)
Uptime Scaled Empowered Attacks	稼働率を掛けた強化アタック	[POE12] 計算画面(内訳)
Ancestrally Boosted Attacks	先祖の加護のアタック	[POE12] 計算画面(内訳)
Uptime Scaled Ancestrally Boosted Attacks	稼働率を掛けた先祖の加護のアタック	[POE12] 計算画面(内訳)
Uptime Scaled Ancestrally Boosted AoE	稼働率を掛けた先祖の加護の効果範囲	[POE12] 計算画面(内訳)
(average Boosted damage)	(加護のダメージの平均)	[POE12] 計算画面(内訳)
(number of repeats)	(繰り返し回数)	[POE12] 計算画面(内訳)
= {}% average critical strike chance	= 平均クリティカル率 {}%	[POE12] 計算画面(内訳)
(base from main weapon)	(メイン武器の基礎値)	[POE2] 計算画面(内訳)
(base from parent main weapon)	(親のメイン武器の基礎値)	[POE2] 計算画面(内訳)
(crit chance)	(クリティカル率)	[POE12] 計算画面(内訳)
Crit is overcapped by {}% ({}% increased Critical Hit Chance)	クリティカル率が上限を {}% 超えています(クリティカル率増加 {}% に相当)	[POE12] 計算画面(内訳)
Effective Crit Chance:	実効クリティカル率:	[POE12] 計算画面(内訳)
Crit Chance is Lucky:	クリティカル率は幸運:	[POE12] 計算画面(内訳)
Inevitable Critical Hits:	クリティカル必然:	[POE12] 計算画面(内訳)
(override)	(上書き)	[POE12] 計算画面(内訳)
(pre-bifurcate crit chance)	(二重クリティカル前のクリティカル率)	[POE12] 計算画面(内訳)
(chance both crit rolls succeed)	(2回とも成功する確率)	[POE12] 計算画面(内訳)
(chance at least one crit roll succeeds)	(1回以上成功する確率)	[POE12] 計算画面(内訳)
Bifurcated Crit Damage Bonus	二重クリティカルのダメージボーナス	[POE12] 計算画面(内訳)
(additional extra damage)	(追加のクリティカルダメージへの加算)	[POE12] 計算画面(内訳)
(increased/reduced extra crit damage taken by enemy)	(敵が受ける追加のクリティカルダメージの増加/減少)	[POE12] 計算画面(内訳)
(portion of damage from non-crits)	(クリティカル以外のダメージの割合)	[POE12] 計算画面(内訳)
(portion of damage from crits)	(クリティカルのダメージの割合)	[POE12] 計算画面(内訳)
(cull override)	(カリングの上書き)	[POE12] 計算画面(内訳)
(cull against {} enemy)	({}の敵へのカリング)	[POE12] 計算画面(内訳)
(critical cull override)	(クリティカル時のカリングの上書き)	[POE12] 計算画面(内訳)
(critical cull against {} enemy)	({}の敵へのクリティカル時のカリング)	[POE12] 計算画面(内訳)
(increased cull threshold)	(カリング閾値の増加)	[POE12] 計算画面(内訳)
(damage from {})	({}のダメージ)	[POE12] 計算画面(内訳)
({}% converted to other damage types)	({}% をほかのダメージ属性に変換)	[POE12] 計算画面(内訳)
(damage converted from other damage types)	(ほかのダメージ属性から変換したダメージ)	[POE12] 計算画面(内訳)
(damage gained from other damage types)	(ほかのダメージ属性から獲得したダメージ)	[POE12] 計算画面(内訳)
(1 + {} + {} multiplier from {}% chance to deal double damage and {}% chance to deal triple damage)	(1 + {} + {} の倍率。ダブルダメージの確率 {}%、トリプルダメージの確率 {}%)	[POE12] 計算画面(内訳)
(multiplier from {}% chance to deal double damage)	(ダブルダメージの確率 {}% による倍率)	[POE12] 計算画面(内訳)
(multiplier from {}% chance to deal triple damage)	(トリプルダメージの確率 {}% による倍率)	[POE12] 計算画面(内訳)
(ancestral call effect modifier)	(アンセストラルコールの効果倍率)	[POE12] 計算画面(内訳)
(ancestral empowerment effect modifier)	(先祖による強化の効果倍率)	[POE12] 計算画面(内訳)
(ancestral empowerment combined effect modifier)	(先祖による強化を合わせた効果倍率)	[POE12] 計算画面(内訳)
(average from non-crits)	(クリティカル以外による平均)	[POE12] 計算画面(内訳)
(damage from non-crits)	(クリティカル以外によるダメージ)	[POE12] 計算画面(内訳)
(repeat penalty)	(繰り返しのペナルティ)	[POE12] 計算画面(内訳)
(bolt count)	(ボルト数)	[POE12] 計算画面(内訳)
(chance to not consume)	(消費しない確率)	[POE12] 計算画面(内訳)
(effective bolt count)	(実効ボルト数)	[POE12] 計算画面(内訳)
(chance to reload instantly)	(即座にリロードする確率)	[POE12] 計算画面(内訳)
(effective reload time)	(実効リロード時間)	[POE12] 計算画面(内訳)
Both weapons:	両方の武器:	[POE12] 計算画面(内訳)
(skill hits with both weapons at once)	(両方の武器で同時にヒット)	[POE12] 計算画面(内訳)
(skill hits once with each weapon)	(それぞれの武器で1回ずつヒット)	[POE12] 計算画面(内訳)
(skill alternates weapons)	(武器を交互に使用)	[POE12] 計算画面(内訳)
(quantity multiplier for this skill)	(このスキルの数の倍率)	[POE12] 計算画面(内訳)
Combined chance:	合わせた確率:	[POE12] 計算画面(内訳)
(chance from non-crits)	(クリティカル以外の確率)	[POE12] 計算画面(内訳)
(chance from crits)	(クリティカルの確率)	[POE12] 計算画面(内訳)
Total base DPS per {}:	{}ごとの基礎 DPS の合計:	[POE12] 計算画面(内訳)
(inflicting as though dealing more damage)	(より多くのダメージを与えたものとして付与)	[POE12] 計算画面(内訳)
Damage from Non-crits:	クリティカル以外によるダメージ:	[POE12] 計算画面(内訳)
(source damage from non-crits)	(クリティカル以外による元のダメージ)	[POE12] 計算画面(内訳)
The percentage of your max stacks that are applied on average if you are attacking constantly	攻撃し続けた時に、最大スタック数のうち平均で付与される割合です	[POE12] 計算画面(内訳)
(ailment stacks config override)	(条件設定画面の状態異常のスタックで上書き)	[POE12] 計算画面(内訳)
(chance to apply)	(付与の確率)	[POE12] 計算画面(内訳)
Cast on Death override	死亡時キャストの上書き	[POE12] 計算画面(内訳)
(Duration / max(Cooldown, Cast Time))	(持続時間 / max(クールダウン, キャスト時間))	[POE12] 計算画面(内訳)
(Duration / Attack Time)	(持続時間 / アタック時間)	[POE12] 計算画面(内訳)
This is the average roll of an ailment affecting the enemy if you are constantly attacking	攻撃し続けた時に、敵に付いている状態異常の平均値です	[POE12] 計算画面(内訳)
Uses a weighted average formula when stack potential is over 100%	スタック見込みが100%を超える時は、加重平均の式を使います	[POE12] 計算画面(内訳)
If hitting constantly, your average strongest ailment currently achieves	ヒットし続けた時、一番強い状態異常は、平均で最大ダメージの	[POE12] 計算画面(内訳)
of its max damage	になります	[POE12] 計算画面(内訳)
Average Roll:	平均値:	[POE12] 計算画面(内訳)
{}% (averaging <= {} applications)	{}%({}個以下の平均)	[POE12] 計算画面(内訳)
Non-Crit Dmg Derivation:	クリティカル以外のダメージの求め方:	[POE12] 計算画面(内訳)
Crit Dmg Derivation:	クリティカルのダメージの求め方:	[POE12] 計算画面(内訳)
min combined sources + (max combined sources - min combined sources) * average roll	元の合計の最小 + (元の合計の最大 - 元の合計の最小) × 平均値	[POE12] 計算画面(内訳)
(ignite damage per second)	(発火の毎秒ダメージ)	[POE12] 計算画面(内訳)
(percent as Burning ground)	(燃焼領域になる割合)	[POE12] 計算画面(内訳)
(single poison damage per second)	(毒1つの毎秒ダメージ)	[POE12] 計算画面(内訳)
(percent as Caustic ground)	(腐食領域になる割合)	[POE12] 計算画面(内訳)
(ailment deals {}% per second)	(状態異常は毎秒 {}% を与える)	[POE12] 計算画面(内訳)
(ailment magnitude effect)	(状態異常の強度の効果)	[POE12] 計算画面(内訳)
Average DPS for all {}s:	全ての{}の平均 DPS:	[POE12] 計算画面(内訳)
(ailment effect modifier)	(状態異常の効果の倍率)	[POE12] 計算画面(内訳)
(avg ailment stacks)	(状態異常のスタックの平均)	[POE12] 計算画面(内訳)
(effective DPS modifier from enemy debuffs)	(敵のデバフによる実効 DPS の倍率)	[POE12] 計算画面(内訳)
(Uncapped raw ailment DPS)	(上限前の状態異常の DPS)	[POE12] 計算画面(内訳)
(Raw ailment DPS is	(状態異常の DPS が	[POE12] 計算画面(内訳)
(Raw Min ailment DPS is	(状態異常の最小 DPS が	[POE12] 計算画面(内訳)
(Raw Max ailment DPS is	(状態異常の最大 DPS が	[POE12] 計算画面(内訳)
overcapped	上限を超過	[POE12] 計算画面(内訳)
by	超過分	[POE12] 計算画面(内訳)
(Capped ailment DPS)	(上限後の状態異常の DPS)	[POE12] 計算画面(内訳)
{}% of Maximum ailment DPS	状態異常の最大 DPS の {}%	[POE12] 計算画面(内訳)
DPS Range:	DPS の範囲:	[POE12] 計算画面(内訳)
(ailment DPS Range)	(状態異常の DPS の範囲)	[POE12] 計算画面(内訳)
(Uncapped ailment DPS Range)	(上限前の状態異常の DPS の範囲)	[POE12] 計算画面(内訳)
(Capped ailment DPS Range)	(上限後の状態異常の DPS の範囲)	[POE12] 計算画面(内訳)
(DPS of all stacks)	(全てのスタックの DPS)	[POE12] 計算画面(内訳)
(ailment duration)	(状態異常の持続時間)	[POE12] 計算画面(内訳)
total damage of all stacks	全てのスタックのダメージの合計	[POE12] 計算画面(内訳)
(base duration)	(基礎の持続時間)	[POE12] 計算画面(内訳)
(burn rate modifier)	(燃焼速度の倍率)	[POE12] 計算画面(内訳)
Enemy poise: {}	敵の蓄積の閾値: {}	[POE12] 計算画面(内訳)
Regular Hit {} buildup	通常ヒットの{}蓄積	[POE12] 計算画面(内訳)
Crit {} buildup	クリティカルの{}蓄積	[POE12] 計算画面(内訳)
Average {} buildup	{}蓄積の平均	[POE12] 計算画面(内訳)
Avg: {}	平均: {}	[POE12] 計算画面(内訳)
Crit Min: {}	クリティカルの最小: {}	[POE12] 計算画面(内訳)
Crit Max: {}	クリティカルの最大: {}	[POE12] 計算画面(内訳)
Crit Avg: {}	クリティカルの平均: {}	[POE12] 計算画面(内訳)
For freeze to apply for the minimum of 0.3 seconds, target must have no more than {} Ailment Threshold.	凍結が最短の0.3秒で付与されるのは、対象の状態異常閾値が {} 以下の時です。	[POE12] 計算画面(内訳)
Resulting ailment effect	付与される状態異常の効果	[POE12] 計算画面(内訳)
(with a	(敵に	[POE12] 計算画面(内訳)
{} on the enemy)	の{}が付いている時)	[POE12] 計算画面(内訳)
(increased/reduced effect of chill)	(冷却の効果の増加/減少)	[POE12] 計算画面(内訳)
(increased/reduced duration)	(持続時間の増加/減少)	[POE12] 計算画面(内訳)
(more/less duration)	(持続時間の上昇/低下)	[POE12] 計算画面(内訳)
(increased/reduced stun duration)	(スタン持続時間の増加/減少)	[POE12] 計算画面(内訳)
(more/less stun duration)	(スタン持続時間の上昇/低下)	[POE12] 計算画面(内訳)
(chance to double stun duration)	(スタン持続時間が2倍になる確率)	[POE12] 計算画面(内訳)
(increased/reduced enemy stun recovery)	(敵のスタン復帰の増加/減少)	[POE12] 計算画面(内訳)
(minimum: {}s, maximum: {}s)	(最小: {}秒、最大: {}秒)	[POE12] 計算画面(内訳)
(enemy action speed)	(敵のアクションスピード)	[POE12] 計算画面(内訳)
= {}s (note that for effects that care about duration this is ignored)	= {}秒(持続時間を見る効果では無視します)	[POE12] 計算画面(内訳)
(increased effectiveness)	(効果の増加)	[POE12] 計算画面(内訳)
(number of stacks, can be overridden in the Configuration tab)	(スタックの数。条件設定画面で上書きできます)	[POE12] 計算画面(内訳)
(impale chance)	(串刺しの確率)	[POE12] 計算画面(内訳)
(impale enemy physical damage reduction)	(串刺しに対する敵の物理ダメージ軽減率)	[POE12] 計算画面(内訳)
(impale enemy damage taken)	(串刺しで敵が受けるダメージ)	[POE12] 計算画面(内訳)
(Damage per Instance)	(1回ごとのダメージ)	[POE12] 計算画面(内訳)
(hits per second)	(ヒット/秒)	[POE12] 計算画面(内訳)
(skill duration)	(スキルの持続時間)	[POE12] 計算画面(内訳)
({} speed)	({}スピード)	[POE12] 計算画面(内訳)
trap throwing	トラップ投擲	[POE12] 計算画面(内訳)
mine laying	マイン設置	[POE12] 計算画面(内訳)
totem placement	トーテム設置	[POE12] 計算画面(内訳)
full unleash	フルアンリーシュ	[POE12] 計算画面(内訳)
effective reload	実効リロード	[POE12] 計算画面(内訳)
Modifiers to Parry Debuff Magnitude:	パリィのデバフの強度のモッド:	[POE12] 計算画面(内訳)
(increased magnitude)	(強度の増加)	[POE12] 計算画面(内訳)
(more magnitude)	(強度の上昇)	[POE12] 計算画面(内訳)
Resulting Parry Debuff Magnitude:	パリィのデバフの強度:	[POE12] 計算画面(内訳)
{}% more damage taken	受けるダメージ {}% 上昇	[POE12] 計算画面(内訳)
= {}% more damage taken	= 受けるダメージ {}% 上昇	[POE12] 計算画面(内訳)
(base magnitude)	(基礎の強度)	[POE12] 計算画面(内訳)
Note: Only the highest Parry Debuff magnitude will be counted	注意: パリィのデバフは、強度が一番高い物だけを数えます	[POE12] 計算画面(内訳)
Duration of parry debuff on enemy:	敵に付くパリィのデバフの持続時間:	[POE12] 計算画面(内訳)
(modifier)	(倍率)	[POE12] 計算画面(内訳)
(buff expiration multiplier)	(バフの期限の倍率)	[POE12] 計算画面(内訳)
Max Parry distance vs. non-projectiles:	投射物以外をパリィできる最大距離:	[POE12] 計算画面(内訳)
(base parry range for non-projectiles)	(投射物以外のパリィの基礎範囲)	[POE12] 計算画面(内訳)
Max Parry distance vs. projectiles:	投射物をパリィできる最大距離:	[POE12] 計算画面(内訳)
(base parry range for projectiles)	(投射物のパリィの基礎範囲)	[POE12] 計算画面(内訳)
(MH average physical hit before mitigation)	(軽減前の MH の物理ヒットの平均)	[POE12] 計算画面(内訳)
(MH chance to hit)	(MH の命中率)	[POE12] 計算画面(内訳)
(MH impale damage multiplier)	(MH の串刺しのダメージ倍率)	[POE12] 計算画面(内訳)
(OH average physical hit before mitigation)	(軽減前の OH の物理ヒットの平均)	[POE12] 計算画面(内訳)
(OH chance to hit)	(OH の命中率)	[POE12] 計算画面(内訳)
Combined total:	合計:	[POE12] 計算画面(内訳)
(average physical hit before mitigation)	(軽減前の物理ヒットの平均)	[POE12] 計算画面(内訳)
(inc)	(増加)	[POE12] 計算画面(内訳)
(more)	(上昇)	[POE12] 計算画面(内訳)
(Power / per = base)	(パワー / 単位 = 基礎)	[POE12] 計算画面(内訳)
((base + extra) x more)	((基礎 + 追加) x 上昇)	[POE12] 計算画面(内訳)
(level from gem)	(ジェムのレベル)	[POE12] 計算画面(内訳)
(level from support)	(サポートによるレベル)	[POE2] 計算画面(内訳)
(level from items)	(装備によるレベル)	[POE2] 計算画面(内訳)
(level from corruption)	(コラプトによるレベル)	[POE12] 計算画面(内訳)
Best Corr. Blood DPS	穢れた血の最大 DPS	[POE12] 計算画面(内訳)
Best Ignite DPS	発火の最大 DPS	[POE12] 計算画面(内訳)
Best Burning Ground DPS	燃焼領域の最大 DPS	[POE12] 計算画面(内訳)
Best Poison DPS	毒の最大 DPS	[POE12] 計算画面(内訳)
Best Caustic Ground DPS	腐食領域の最大 DPS	[POE12] 計算画面(内訳)
Full Culling DPS	全スキルのカリング DPS	[POE12] 計算画面(内訳)
{} Frenzy Charges	フレンジーチャージ {}	[POE12] 計算画面(内訳)
{} Endurance Charges	エンデュランスチャージ {}	[POE12] 計算画面(内訳)
{} Absorption Charges	アブゾープションチャージ {}	[POE12] 計算画面(内訳)
{} Affliction Charges	アフリクションチャージ {}	[POE12] 計算画面(内訳)
{} Challenger Charges	チャレンジャーチャージ {}	[POE12] 計算画面(内訳)
Unholy Might	アンホーリーマイト	[POE12] 計算画面(内訳)
Alchemist's Genius	錬金術師の天才	[POE12] 計算画面(内訳)
Diamond Shrine	金剛石のシュライン	[POE12] 計算画面(内訳)
On Kill Monster Explosion	キル時のモンスターの爆発	[POE12] 計算画面(内訳)
(base cast time of {})	({}の基礎キャスト時間)	[POE12] 計算画面(内訳)
(base cooldown of trigger)	(トリガーの基礎クールダウン)	[POE12] 計算画面(内訳)
(final cooldown of trigger)	(トリガーの最終クールダウン)	[POE12] 計算画面(内訳)
No {} Triggering Skill Found	{}をトリガーするスキルが見つかりません	[POE12] 計算画面(内訳)
(hard override of cooldown of {})	({}のクールダウンの上書き)	[POE12] 計算画面(内訳)
({} adds cast time as cooldown to trigger)	({}はキャスト時間をトリガーのクールダウンに加える)	[POE12] 計算画面(内訳)
(extra ICDR of {}% would reach next breakpoint)	(クールダウン解消があと {}% 増加すると、次の区切りに届く)	[POE12] 計算画面(内訳)
(extra Cast Rate Increase of {}% would reach next breakpoint)	(キャスト頻度があと {}% 増加すると、次の区切りに届く)	[POE12] 計算画面(内訳)
(extra ICS of {}% would reach next breakpoint)	(キャストスピードがあと {}% 増加すると、次の区切りに届く)	[POE12] 計算画面(内訳)
(trigger rate adjusted for triggering interval)	(トリガーの間隔に合わせたトリガー頻度)	[POE12] 計算画面(内訳)
{} casts per second	{} キャスト/秒	[POE2] 計算画面(内訳)
({} triggers per second)	({} トリガー/秒)	[POE12] 計算画面(内訳)
{} triggers per second	{} トリガー/秒	[POE12] 計算画面(内訳)
{} activations per second	{} 起動/秒	[POE12] 計算画面(内訳)
(Estimated impact of linked spells)	(リンクしたスペルの影響の見積もり)	[POE12] 計算画面(内訳)
Rate	頻度	[POE12] 計算画面(内訳)
Gem Index	ジェムの番号	[POE12] 計算画面(内訳)
(base activation cooldown of {})	({}の起動の基礎クールダウン)	[POE12] 計算画面(内訳)
(more activation frequency)	(起動頻度の上昇)	[POE12] 計算画面(内訳)
(increased activation frequency)	(起動頻度の増加)	[POE12] 計算画面(内訳)
(activation rate of {})	({}の起動頻度)	[POE12] 計算画面(内訳)
Assuming every attack kills	全てのアタックで敵を倒す想定	[POE12] 計算画面(内訳)
(due to dual wielding)	(二刀流のため)	[POE12] 計算画面(内訳)
(multiplier from Unleash)	(アンリーシュによる倍率)	[POE12] 計算画面(内訳)
({} projectiles hit)	(投射物 {} 個がヒット)	[POE12] 計算画面(内訳)
(repeated attacks/casts do not count as they don't use mana)	(繰り返しのアタック・キャストは、マナを使わないため数えません)	[POE12] 計算画面(内訳)
(min({} * {}, {}) = {} average number of exerted attacks capped by exerted count)	(min({} * {}, {}) = {} 強化アタックの平均回数。強化回数が上限)	[POE12] 計算画面(内訳)
(the calculated number of exerted attacks happens every cooldown + duration)	(計算した回数の強化アタックが、クールダウン + 持続時間ごとに起きる)	[POE12] 計算画面(内訳)
(Mana cost of trigger source)	(トリガー元のマナコスト)	[POE12] 計算画面(内訳)
(Mana Cost of triggered)	(トリガーされるスキルのマナコスト)	[POE12] 計算画面(内訳)
(Skill usages required)	(必要なスキルの使用回数)	[POE12] 計算画面(内訳)
({} Skill usages required)	(必要なスキルの使用回数 {})	[POE12] 計算画面(内訳)
Source skill has no mana cost	トリガー元のスキルにマナコストがありません	[POE12] 計算画面(内訳)
(source curse duration)	(元の呪いの持続時間)	[POE12] 計算画面(内訳)
(If a curse expires instantly curse expiration is equivalent to curse replacement)	(呪いがすぐに切れる時は、期限切れは置き換えと同じです)	[POE12] 計算画面(内訳)
({} cast rate)	({}のキャスト頻度)	[POE12] 計算画面(内訳)
{} has no base cooldown or cooldown override	{}には、基礎クールダウンもクールダウンの上書きもありません	[POE12] 計算画面(内訳)
{} has no base cooldown	{}に基礎クールダウンはありません	[POE12] 計算画面(内訳)
(flat added cooldown)	(固定で加わるクールダウン)	[POE12] 計算画面(内訳)
Trigger rate based on {} cooldown	{}のクールダウンに基づくトリガー頻度	[POE12] 計算画面(内訳)
(base cooldown of {})	({}の基礎クールダウン)	[POE12] 計算画面(内訳)
(this skill adds cast time to cooldown when triggered)	(このスキルは、トリガー時にキャスト時間をクールダウンに加える)	[POE12] 計算画面(内訳)
Assuming cast on every kill/attack/hit	キル・アタック・ヒットのたびにキャストする想定	[POE12] 計算画面(内訳)
(Effective source rate)	(トリガー元の実効頻度)	[POE12] 計算画面(内訳)
Effective source rate	トリガー元の実効頻度	[POE12] 計算画面(内訳)
({} effective hit chance for skills that hit with both weapons)	({}の実効命中率。両方の武器でヒットするスキル)	[POE12] 計算画面(内訳)
({} hit chance)	({}の命中率)	[POE12] 計算画面(内訳)
({} effective crit chance for skills that hit with both weapons)	({}の実効クリティカル率。両方の武器でヒットするスキル)	[POE12] 計算画面(内訳)
({} crit chance)	({}のクリティカル率)	[POE12] 計算画面(内訳)
(chance to trigger)	(トリガーの確率)	[POE12] 計算画面(内訳)
({} overlaps)	(重なり {})	[POE12] 計算画面(内訳)
(Estimated impact of skill rotation, cooldown alignment and trigger chance)	(スキルの順番・クールダウンのずれ・トリガーの確率の影響の見積もり)	[POE12] 計算画面(内訳)
(Effective chance to trigger)	(トリガーの実効確率)	[POE12] 計算画面(内訳)
(Base chance)	(基礎の確率)	[POE12] 計算画面(内訳)
(hits per triggered skill cast)	(トリガーされたスキル1回ごとのヒット)	[POE12] 計算画面(内訳)
Simulation duration: {}	シミュレーションの長さ: {}	[POE12] 計算画面(内訳)
(In game source skill usage duration in seconds)	(ゲーム内でトリガー元のスキルを使う時間。秒)	[POE12] 計算画面(内訳)
The trigger needs to be triggered for any skill to be triggered.	スキルをトリガーするには、トリガー自体がトリガーされる必要があります。	[POE12] 計算画面(内訳)
(base threshold)	(基礎の閾値)	[POE12] 計算画面(内訳)
(threshold modifier)	(閾値の倍率)	[POE12] 計算画面(内訳)
{}'s Trigger: {}	{}のトリガー: {}	[POE12] 計算画面(内訳)
{}'s attack Trigger: {}	{}のアタックのトリガー: {}	[POE12] 計算画面(内訳)
{} Triggered on Death	死亡時にトリガー: {}	[POE12] 計算画面(内訳)
Custom source	カスタム	[POE12] 計算画面(内訳)
Support Count	サポートの数	[POE12] 計算画面(内訳)
Weapon Types Need to be Different	武器の種類を変える必要があります	[POE12] 計算画面(内訳)
{} Damage Multiplier	{}のダメージ倍率	[POE12] 計算画面(内訳)
{} Max Resistance Conversion	{}の最大耐性の変換	[POE12] 計算画面(内訳)
{} Resistance Conversion	{}耐性の変換	[POE12] 計算画面(内訳)
{} instead applies to {}	{}は代わりに{}に適用	[POE12] 計算画面(内訳)
{} Regeneration Recovers {}	{}の自動回復で{}を回復	[POE12] 計算画面(内訳)
{}% of Energy Shield	エナジーシールドの {}%	[POE12] 計算画面(内訳)
{}% of Mana	マナの {}%	[POE12] 計算画面(内訳)
Life before {}	{}前のライフ	[POE12] 計算画面(内訳)
unreserved mana	リザーブされていないマナ	[POE12] 計算画面(内訳)
unreserved mana + non-bypassed energy shield	リザーブされていないマナ + バイパスされないエナジーシールド	[POE12] 計算画面(内訳)
{} Mirage Archers using {}	{}体のミラージュアーチャーが使用: {}	[POE12] 計算画面(内訳)
Smaller explosions have between 30% reduced and 30% increased base radius at random	小さい爆発の基礎の半径は、30%減少から30%増加の間でランダムです	[POE12] 計算画面(内訳)
{} Repeats	{}の繰り返し	[POE12] 計算画面(内訳)
Grenade Activate Twice	グレネードの2回起動	[POE12] 計算画面(内訳)
Hits with both weapons	両方の武器でヒット	[POE12] 計算画面(内訳)
Cannot split	分裂不可	[POE12] 計算画面(内訳)
Cannot fork	分岐不可	[POE12] 計算画面(内訳)
Chance To Rearm	再設置の確率	[POE12] 計算画面(内訳)
Your Chaos Resistance	プレイヤーの混沌耐性	[POE12] 計算画面(内訳)
Party Member Chaos Resistance	パーティーメンバーの混沌耐性	[POE12] 計算画面(内訳)
Your Fire Resistance	プレイヤーの火耐性	[POE12] 計算画面(内訳)
Party Member Fire Resistance	パーティーメンバーの火耐性	[POE12] 計算画面(内訳)
Bear Form	クマ形態	[POE12] 計算画面(内訳)
Wolf Form	ウェアウルフ形態	[POE12] 計算画面(内訳)
Wyvern Form	ワイバーン形態	[POE12] 計算画面(内訳)
Max Skill Effect	スキルの効果の最大	[POE12] 計算画面(内訳)
Fully Broken Armour	アーマー完全破壊	[POE12] 計算画面(内訳)
Covered in Ash	灰まみれ	[POE12] 計算画面(内訳)
Covered in Frost	霜まみれ	[POE12] 計算画面(内訳)
Consecrated Ground	神聖領域	[POE12] 計算画面(内訳)
Shocked Ground	感電領域	[POE12] 計算画面(内訳)
Shock Ground	感電領域	[POE12] 計算画面(内訳)
Minion Attacks always hit	ミニオンのアタックは必ず命中	[POE12] 計算画面(内訳)
Hidden Level Scaling	隠れたレベル補正	[POE12] 計算画面(内訳)
Warcries have infinite power	ウォークライのパワーは無限	[POE12] 計算画面(内訳)
{} ES to Life Conversion	{}の ES からライフへの変換	[POE12] 計算画面(内訳)
Body Armour Armour And Evasion Rating to Ward Conversion	胴体防具のアーマーと回避力のルーンワードへの変換	[POE12] 計算画面(内訳)
Life change prevented by {}: {}	{}で防いだライフの変化: {}	[POE12] 計算画面(内訳)
You can't deal {} damage	{}ダメージを与えられません	[POE12] 計算画面(内訳)
(base life for a level {} monster)	(レベル {} のモンスターの基礎ライフ)	[POE12] 計算画面(内訳)
{} Siphoning Charges	サイフォニングチャージ {}	[POE12] 計算画面(内訳)
{} Inspiration Charges	インスピレーションチャージ {}	[POE12] 計算画面(内訳)
Chaotic Might	カオティックマイト	[POE12] 計算画面(内訳)
Her Embrace	彼女の抱擁	[POE12] 計算画面(内訳)
Massive Shrine	壮大なシュライン	[POE12] 計算画面(内訳)
Lesser Massive Shrine	レッサーマッシブシュライン	[POE12] 計算画面(内訳)
Brutal Shrine	残忍なシュライン	[POE12] 計算画面(内訳)
Lesser Brutal Shrine	レッサーブルータルシュライン	[POE12] 計算画面(内訳)
Adrenaline	アドレナリン	[POE12] 計算画面(内訳)
Fanaticism	ファナティシズム	[POE12] 計算画面(内訳)
Elusive	身躱し	[POE12] 計算画面(内訳)
Malediction	呪詛	[POE12] 計算画面(内訳)
Exposure	曝露	[POE12] 計算画面(内訳)
ArmourBreak	アーマー破壊	[POE12] 計算画面(内訳)
Gigantic	巨大	[POE12] 計算画面(内訳)
Map Boss	マップボス	[POE12] 計算画面(内訳)
Spectres	スペクター	[POE12] 計算画面(内訳)
Companions	コンパニオン	[POE12] 計算画面(内訳)
Damage Fixup	ダメージの補正	[POE12] 計算画面(内訳)
Faerie Fire	フェアリーファイヤー	[POE12] 計算画面(内訳)
FistOfWar	フィストオブウォー	[POE12] 計算画面(内訳)
Fist Of War	フィストオブウォー	[POE12] 計算画面(内訳)
AncestralEmpowerment	先祖による強化	[POE12] 計算画面(内訳)
AncestralCall	アンセストラルコール	[POE12] 計算画面(内訳)
Max Seismic Exert AoE	サイズミッククライの効果範囲(最大)	[POE12] 計算画面(内訳)
Avg Seismic Exert AoE	サイズミッククライの効果範囲(平均)	[POE12] 計算画面(内訳)
<No active skills>	<アクティブスキルなし>	[POE12] スキル画面(スキルグループの一覧)
Is the enemy Crushed?	敵がクラッシュ状態?	[POE2] 条件設定画面
Crushed enemies have 15% reduced Physical Damage Reduction.	クラッシュ状態の敵は、物理ダメージ軽減率が15%減少します。	[POE2] 条件設定画面
ES Bypass %	ES バイパス%	[POE2] 計算画面(内訳)
Non-bypassed Energy Shield: {}	バイパスされないエナジーシールド: {}	[POE2] 計算画面(内訳)
@D Physical	物理	[POE12] 内訳の名前(部品)
@D Lightning	雷	[POE12] 内訳の名前(部品)
@D Cold	冷気	[POE12] 内訳の名前(部品)
@D Fire	火	[POE12] 内訳の名前(部品)
@D Chaos	混沌	[POE12] 内訳の名前(部品)
@D Elemental	元素	[POE12] 内訳の名前(部品)
@R Life	ライフ	[POE12] 内訳の名前(部品)
@R Mana	マナ	[POE12] 内訳の名前(部品)
@R EnergyShield	エナジーシールド	[POE12] 内訳の名前(部品)
@R Rage	憤怒	[POE12] 内訳の名前(部品)
@R Spirit	スピリット	[POE12] 内訳の名前(部品)
@R ES	ES	[POE12] 内訳の名前(部品)
@R Soul	ソウル	[POE12] 内訳の名前(部品)
@R Ward	ルーンワード	[POE12] 内訳の名前(部品)
@A Bleed	出血	[POE12] 内訳の名前(部品)
@A Poison	毒	[POE12] 内訳の名前(部品)
@A Ignite	発火	[POE12] 内訳の名前(部品)
@A Shock	感電	[POE12] 内訳の名前(部品)
@A Chill	冷却	[POE12] 内訳の名前(部品)
@A Freeze	凍結	[POE12] 内訳の名前(部品)
@A Brittle	脆弱	[POE12] 内訳の名前(部品)
@A Scorch	焦げ	[POE12] 内訳の名前(部品)
@A Sap	消耗	[POE12] 内訳の名前(部品)
@A Electrocute	麻痺	[POE12] 内訳の名前(部品)
@A Pin	足止め	[POE12] 内訳の名前(部品)
@A Stun	スタン	[POE12] 内訳の名前(部品)
@A HeavyStun	ヘビースタン	[POE12] 内訳の名前(部品)
@A Impale	串刺し	[POE12] 内訳の名前(部品)
@A Blind	盲目	[POE12] 内訳の名前(部品)
@A Maim	重傷	[POE12] 内訳の名前(部品)
@A Hinder	阻害	[POE12] 内訳の名前(部品)
@A Knockback	ノックバック	[POE12] 内訳の名前(部品)
@A Silence	サイレンス	[POE12] 内訳の名前(部品)
@A CorruptedBlood	穢れた血	[POE12] 内訳の名前(部品)
@A Curse	呪い	[POE12] 内訳の名前(部品)
@A Daze	眩暈	[POE12] 内訳の名前(部品)
@A Immobilisation	移動不可	[POE12] 内訳の名前(部品)
@A Ailment	状態異常	[POE12] 内訳の名前(部品)
@A Ailments	状態異常	[POE12] 内訳の名前(部品)
@A ElementalAilment	元素状態異常	[POE12] 内訳の名前(部品)
@A ElementalAilments	元素状態異常	[POE12] 内訳の名前(部品)
@A DamagingAilment	ダメージを与える状態異常	[POE12] 内訳の名前(部品)
@A Elusive	身躱し	[POE12] 内訳の名前(部品)
@A Wither	衰弱	[POE12] 内訳の名前(部品)
@A Exposure	曝露	[POE12] 内訳の名前(部品)
@C Frenzy	フレンジー	[POE12] 内訳の名前(部品)
@C Endurance	エンデュランス	[POE12] 内訳の名前(部品)
@C Power	パワー	[POE12] 内訳の名前(部品)
@S Weapon1	武器1	[POE12] 内訳の名前(部品)
@S Weapon2	武器2	[POE12] 内訳の名前(部品)
@S BodyArmour	鎧	[POE12] 内訳の名前(部品)
@S Helmet	兜	[POE12] 内訳の名前(部品)
@S Gloves	手袋	[POE12] 内訳の名前(部品)
@S Boots	靴	[POE12] 内訳の名前(部品)
@S AllArmourItems	全ての防具	[POE12] 内訳の名前(部品)
@n {D}Damage	{}ダメージ	[POE12] 内訳の名前
@n {D}DamageTaken	受ける{}ダメージ	[POE12] 内訳の名前
@n {D}DamageTakenOverTime	受ける{}継続ダメージ	[POE12] 内訳の名前
@n {D}DamageTakenWhenHit	ヒットで受ける{}ダメージ	[POE12] 内訳の名前
@n {D}DamageTakenAs{D}	{}ダメージを{}として受ける	[POE12] 内訳の名前
@n {D}DamageFromHitsTakenAs{D}	ヒットの{}ダメージを{}として受ける	[POE12] 内訳の名前
@n {D}DamageGainAs{D}	{}ダメージを{}として獲得	[POE12] 内訳の名前
@n DamageGainAs{D}	ダメージを{}として獲得	[POE12] 内訳の名前
@n {D}DamageConvertTo{D}	{}ダメージを{}に変換	[POE12] 内訳の名前
@n {D}DamageSkillConvertTo{D}	{}ダメージを{}に変換(スキル)	[POE12] 内訳の名前
@n {D}Damage{R}Leech	{}ダメージの{}リーチ	[POE12] 内訳の名前
@n Damage{R}Leech	ダメージの{}リーチ	[POE12] 内訳の名前
@n Damage{R}LeechToPlayer	ダメージの{}リーチ(プレイヤーへ)	[POE12] 内訳の名前
@n SelfDamage{R}Leech	この対象へのダメージの{}リーチ	[POE12] 内訳の名前
@n DamageLeech	ダメージのリーチ	[POE12] 内訳の名前
@n {R}LeechBasedOn{D}Damage	{2}ダメージに基づく{1}リーチ	[POE12] 内訳の名前
@n Condition:No{R}LeechFrom{D}Damage	{2}ダメージから{1}をリーチしない	[POE12] 内訳の名前
@n Max{R}LeechRate	毎秒の{}リーチの上限	[POE12] 内訳の名前
@n {D}DamageReduction	{}ダメージ軽減率	[POE12] 内訳の名前
@n {D}DamageReductionMax	{}ダメージ軽減率の上限	[POE12] 内訳の名前
@n {D}DamageReductionWhenHit	ヒット時の{}ダメージ軽減率	[POE12] 内訳の名前
@n {D}Resist	{}耐性	[POE12] 内訳の名前
@n {D}ResistMax	最大{}耐性	[POE12] 内訳の名前
@n Totem{D}Resist	トーテムの{}耐性	[POE12] 内訳の名前
@n Totem{D}ResistMax	トーテムの最大{}耐性	[POE12] 内訳の名前
@n {D}Penetration	{}耐性貫通	[POE12] 内訳の名前
@n Ignore{D}Resistance	{}耐性を無視	[POE12] 内訳の名前
@n Ignore{D}Resistances	{}耐性を無視	[POE12] 内訳の名前
@n SelfIgnore{D}Resistance	受けるヒットが{}耐性を無視	[POE12] 内訳の名前
@n IgnoreNonNegativeEleRes	0%以上の元素耐性を無視	[POE12] 内訳の名前
@n {D}Min	追加{}ダメージ(最小)	[POE12] 内訳の名前
@n {D}Max	追加{}ダメージ(最大)	[POE12] 内訳の名前
@n Self{D}Min	受ける追加{}ダメージ(最小)	[POE12] 内訳の名前
@n Self{D}Max	受ける追加{}ダメージ(最大)	[POE12] 内訳の名前
@n {D}{R}Recoup	{}ダメージの{}回収	[POE12] 内訳の名前
@n {D}{R}Bypass	{}ダメージの{}バイパス	[POE12] 内訳の名前
@n ChaosNotBypassEnergyShield	混沌ダメージがエナジーシールドをバイパスしない	[POE12] 内訳の名前
@n {D}GuardAbsorbLimit	{}ガードの吸収の上限	[POE12] 内訳の名前
@n {D}GuardAbsorbRate	{}ガードの吸収率	[POE12] 内訳の名前
@n GuardAbsorbLimit	ガードの吸収の上限	[POE12] 内訳の名前
@n GuardAbsorbRate	ガードの吸収率	[POE12] 内訳の名前
@n {D}AegisValue	{}イージスの量	[POE12] 内訳の名前
@n sharedAegisValue	共通イージスの量	[POE12] 内訳の名前
@n {D}DotMultiplier	{}継続ダメージ倍率	[POE12] 内訳の名前
@n DotMultiplier	継続ダメージ倍率	[POE12] 内訳の名前
@n {D}Degen	毎秒受ける{}ダメージ	[POE12] 内訳の名前
@n {D}ReflectedDamageTaken	受ける反射された{}ダメージ	[POE12] 内訳の名前
@n Avoid{D}DamageChance	{}ダメージを無効化する確率	[POE12] 内訳の名前
@n ArmourAppliesTo{D}DamageTaken	アーマーを受ける{}ダメージに適用	[POE12] 内訳の名前
@n ArmourDoesNotApplyTo{D}DamageTaken	アーマーを受ける{}ダメージに適用しない	[POE12] 内訳の名前
@n {D}HeavyStunBuildup	{}ヘビースタン蓄積	[POE12] 内訳の名前
@n {D}DamageMitigated{R}PseudoRecoup	軽減した{}ダメージからの{}回収	[POE12] 内訳の名前
@n {D}DamageTakenFromManaBeforeLife	{}ダメージをライフより先にマナで受ける	[POE12] 内訳の名前
@n DamageTakenFromManaBeforeLife	ダメージをライフより先にマナで受ける	[POE12] 内訳の名前
@n ArmourBreak{D}DamageTaken	アーマー破壊で受ける{}ダメージ	[POE12] 内訳の名前
@n {R}	{}	[POE12] 内訳の名前
@n Max{R}	最大{}	[POE12] 内訳の名前
@n Maximum{R}	最大{}	[POE12] 内訳の名前
@n {R}Regen	{}自動回復	[POE12] 内訳の名前
@n {R}RegenPercent	{}自動回復(割合)	[POE12] 内訳の名前
@n {R}Recoup	{}回収	[POE12] 内訳の名前
@n 3Second{R}Recoup	3秒間の{}回収	[POE12] 内訳の名前
@n 3SecondRecoup	3秒間の回収	[POE12] 内訳の名前
@n {R}Recovery	{}の回復	[POE12] 内訳の名前
@n {R}RecoveryRate	{}回復率	[POE12] 内訳の名前
@n {R}Degen	{}の減少	[POE12] 内訳の名前
@n {R}DegenPercent	{}の減少(割合)	[POE12] 内訳の名前
@n {R}OnHit	ヒット時の{}	[POE12] 内訳の名前
@n {R}OnKill	キル時の{}	[POE12] 内訳の名前
@n {R}OnBlock	ブロック時の{}	[POE12] 内訳の名前
@n {R}OnSpellBlock	スペルブロック時の{}	[POE12] 内訳の名前
@n {R}OnSuppress	スペル抑制時の{}	[POE12] 内訳の名前
@n Self{R}OnHit	この対象にヒットした時の{}	[POE12] 内訳の名前
@n {R}Cost	{}コスト	[POE12] 内訳の名前
@n {R}CostNoMult	{}コスト(倍率なし)	[POE12] 内訳の名前
@n {R}NoMult	{}(倍率なし)	[POE12] 内訳の名前
@n {R}Reserved	{}リザーブ	[POE12] 内訳の名前
@n {R}Unreserved	リザーブされていない{}	[POE12] 内訳の名前
@n {R}ReservationEfficiency	{}リザーブ効率	[POE12] 内訳の名前
@n {R}FlaskChargesGained	{}フラスコの獲得チャージ	[POE12] 内訳の名前
@n {R}FlaskChargesGenerated	{}フラスコのチャージの生成	[POE12] 内訳の名前
@n {R}FlaskChargesUsed	{}フラスコの使用チャージ	[POE12] 内訳の名前
@n {R}FlaskChargeConsumed	消費した{}フラスコのチャージ	[POE12] 内訳の名前
@n {R}FlaskMaxChargesPercent	{}フラスコの最大チャージ(%)	[POE12] 内訳の名前
@n {R}Flask1MaxCharges	{}フラスコ1の最大チャージ	[POE12] 内訳の名前
@n {R}Flask2MaxCharges	{}フラスコ2の最大チャージ	[POE12] 内訳の名前
@n {R}FlaskRecovery	{}フラスコの回復量	[POE12] 内訳の名前
@n Flask{R}Recovery	フラスコの{}回復量	[POE12] 内訳の名前
@n Flask{R}RecoveryRate	フラスコの{}回復速度	[POE12] 内訳の名前
@n Extra{R}	追加の{}	[POE12] 内訳の名前
@n EnergyShieldRecharge	エナジーシールドリチャージ	[POE12] 内訳の名前
@n EnergyShieldRechargeFaster	エナジーシールドリチャージの開始の速さ	[POE12] 内訳の名前
@n EnergyShieldRechargeAppliesToLife	エナジーシールドリチャージをライフに適用	[POE12] 内訳の名前
@n NoEnergyShieldRecharge	エナジーシールドリチャージなし	[POE12] 内訳の名前
@n CannotGainEnergyShield	エナジーシールドを獲得できない	[POE12] 内訳の名前
@n EnergyShieldTotal	エナジーシールドの合計	[POE12] 内訳の名前
@n AlliedEnergyShield	味方のエナジーシールド	[POE12] 内訳の名前
@n MaximumEnergyShield	最大エナジーシールド	[POE12] 内訳の名前
@n LifeLossPrevented	防いだライフの減少	[POE12] 内訳の名前
@n LifeLossBelowHalfPrevented	防いだライフの減少(ライフ半分以下)	[POE12] 内訳の名前
@n LifeLossLost	後から受けるライフの減少	[POE12] 内訳の名前
@n LifeLossBelowHalfLost	後から受けるライフの減少(ライフ半分以下)	[POE12] 内訳の名前
@n {A}Immune	{}の完全無効化	[POE12] 内訳の名前
@n Avoid{A}	{}を無効化する確率	[POE12] 内訳の名前
@n AvoidInterruptStun	スタンによる中断を無効化する確率	[POE12] 内訳の名前
@n AvoidShockAppliesToElementalAilments	感電の無効化を全ての元素状態異常に適用	[POE12] 内訳の名前
@n SelfIgniteDurationToElementalAilments	受ける発火の持続時間を全ての元素状態異常に適用	[POE12] 内訳の名前
@n {A}Chance	{}の確率	[POE12] 内訳の名前
@n Enemy{A}Chance	{}の確率	[POE12] 内訳の名前
@n Enemy{A}Duration	敵に付く{}の持続時間	[POE12] 内訳の名前
@n Enemy{A}Effect	敵に付く{}の効果	[POE12] 内訳の名前
@n Enemy{A}Magnitude	敵に付く{}の強度	[POE12] 内訳の名前
@n Enemy{A}Buildup	敵への{}蓄積	[POE12] 内訳の名前
@n Enemy{A}Threshold	敵の{}閾値	[POE12] 内訳の名前
@n Enemy{A}Distance	敵への{}の距離	[POE12] 内訳の名前
@n Enemy{A}DurationOnCrit	敵に付く{}の持続時間(クリティカル時)	[POE12] 内訳の名前
@n {A}Buildup	{}蓄積	[POE12] 内訳の名前
@n {A}Duration	{}の持続時間	[POE12] 内訳の名前
@n {A}Effect	{}の効果	[POE12] 内訳の名前
@n {A}Magnitude	{}の強度	[POE12] 内訳の名前
@n {A}Threshold	{}閾値	[POE12] 内訳の名前
@n {A}StacksMax	{}の最大スタック数	[POE12] 内訳の名前
@n {A}Stacks	{}のスタック数	[POE12] 内訳の名前
@n {A}Stack	{}のスタック数	[POE12] 内訳の名前
@n {A}AsThoughDealing	ダメージが多いものとして{}を付与	[POE12] 内訳の名前
@n {A}Max	{}の最大効果	[POE12] 内訳の名前
@n {A}Override	{}の上書き	[POE12] 内訳の名前
@n {A}Val	{}の値	[POE12] 内訳の名前
@n {A}Faster	{}のダメージの速さ	[POE12] 内訳の名前
@n {A}Slower	{}のダメージの遅さ	[POE12] 内訳の名前
@n {A}ExpireRate	{}の期限の速さ	[POE12] 内訳の名前
@n {A}ChanceOnCrit	{}の確率(クリティカル時)	[POE12] 内訳の名前
@n {A}AdditionalDurationChance	{}の持続時間が延びる確率	[POE12] 内訳の名前
@n {A}EffectOnSelf	自分への{}の効果	[POE12] 内訳の名前
@n Self{A}Chance	{}を受ける確率	[POE12] 内訳の名前
@n Self{A}Duration	受ける{}の持続時間	[POE12] 内訳の名前
@n Self{A}Effect	受ける{}の効果	[POE12] 内訳の名前
@n Self{A}Magnitude	受ける{}の強度	[POE12] 内訳の名前
@n Self{A}Faster	受ける{}のダメージの速さ	[POE12] 内訳の名前
@n Self{A}DebuffExpirationRate	受ける{}のデバフの期限の速さ	[POE12] 内訳の名前
@n DoubleEnemyStunDurationChance	敵のスタンの持続時間が2倍になる確率	[POE12] 内訳の名前
@n SelfDoubleStunDurationChance	受けるスタンの持続時間が2倍になる確率	[POE12] 内訳の名前
@n HoarfrostFreezeDuration	霜化の凍結の持続時間	[POE12] 内訳の名前
@n ElementalResistByScorch	焦げによる元素耐性の低下	[POE12] 内訳の名前
@n DamageTakenByShock	感電による受けるダメージの増加	[POE12] 内訳の名前
@n {C}Charge	{}チャージ	[POE12] 内訳の名前
@n {C}Charges	{}チャージ	[POE12] 内訳の名前
@n {C}ChargesMax	最大{}チャージ	[POE12] 内訳の名前
@n {C}ChargesMin	最小{}チャージ	[POE12] 内訳の名前
@n {C}ChargesDuration	{}チャージの持続時間	[POE12] 内訳の名前
@n HaveMaximum{C}Charges	{}チャージが最大	[POE12] 内訳の名前
@n Removable{C}Charge	消費できる{}チャージ	[POE12] 内訳の名前
@n RemovableTotalCharges	消費できるチャージの合計	[POE12] 内訳の名前
@n TotalCharges	チャージの合計	[POE12] 内訳の名前
@n PartyMemberMaximumEnduranceChargesEqualToYours	パーティーメンバーの最大エンデュランスチャージがあなたと同じ	[POE12] 内訳の名前
@n CurseLimitIsMaximumPowerCharges	呪いの上限は最大パワーチャージと同じ	[POE12] 内訳の名前
@n ChargeDuration	チャージの持続時間	[POE12] 内訳の名前
@n ArmourOn{S}	{}のアーマー	[POE12] 内訳の名前
@n EvasionOn{S}	{}の回避力	[POE12] 内訳の名前
@n EnergyShieldOn{S}	{}のエナジーシールド	[POE12] 内訳の名前
@n AccuracyOn{S}	{}の命中力	[POE12] 内訳の名前
@n LowestOfArmourAndEvasionOn{S}	{}のアーマーと回避力の低い方	[POE12] 内訳の名前
@n StrRequirementsOn{S}	{}の筋力の装備条件	[POE12] 内訳の名前
@n RunesSocketedIn{S}	{}のルーンの数	[POE12] 内訳の名前
@n Accuracy	命中力	[POE12] 内訳の名前
@n ActionSpeed	アクションスピード	[POE12] 内訳の名前
@n MinimumActionSpeed	最小アクションスピード	[POE12] 内訳の名前
@n TemporalChainsActionSpeed	テンポラルチェインのアクションスピード	[POE12] 内訳の名前
@n ActiveBallistaLimit	バリスタの最大数	[POE12] 内訳の名前
@n ActiveBrandLimit	ブランドの最大数	[POE12] 内訳の名前
@n ActiveMineLimit	マインの最大数	[POE12] 内訳の名前
@n ActiveMinionLimit	ミニオンの最大数	[POE12] 内訳の名前
@n ActiveTotemLimit	トーテムの最大数	[POE12] 内訳の名前
@n ActiveTrapLimit	トラップの最大数	[POE12] 内訳の名前
@n AdditionalCooldownUses	クールダウンの追加使用回数	[POE12] 内訳の名前
@n AdditionalStrikeTarget	追加のストライク対象	[POE12] 内訳の名前
@n AdditionalProjectilesAddSplitsInstead	追加の投射物の代わりに分裂回数が増える	[POE12] 内訳の名前
@n AdditionalChainsAddSplitsInstead	追加の連鎖の代わりに分裂回数が増える	[POE12] 内訳の名前
@n AncestralBoostDamage	先祖の加護のダメージ	[POE12] 内訳の名前
@n AncestralBoostMoreDamage	先祖の加護のダメージ上昇	[POE12] 内訳の名前
@n AncestralBoostEffect	先祖の加護の効果	[POE12] 内訳の名前
@n AncestralCallDamageMultiplier	アンセストラルコールのダメージ倍率	[POE12] 内訳の名前
@n AncestralEmpowermentDamageMultiplier	先祖による強化のダメージ倍率	[POE12] 内訳の名前
@n FistOfWarDamageMultiplier	フィストオブウォーのダメージ倍率	[POE12] 内訳の名前
@n AreaOfEffect	効果範囲	[POE12] 内訳の名前
@n AreaOfEffectSecondary	2つ目の効果範囲	[POE12] 内訳の名前
@n AreaOfEffectTertiary	3つ目の効果範囲	[POE12] 内訳の名前
@n Armour	アーマー	[POE12] 内訳の名前
@n ArmourAndEvasion	アーマーと回避力	[POE12] 内訳の名前
@n ArmourBreakPerHit	ヒットごとのアーマー破壊	[POE12] 内訳の名前
@n ArmourDefense	アーマーで防御する割合	[POE12] 内訳の名前
@n ArmourGainAsDeflection	アーマーを受け流し力として獲得	[POE12] 内訳の名前
@n ArmourTotal	アーマーの合計	[POE12] 内訳の名前
@n AttackCritIsEqualToParentMainHand	アタックのクリティカル率が親のメインハンドと同じ	[POE12] 内訳の名前
@n MainHandCritIsEqualToParent	メインハンドのクリティカル率が親と同じ	[POE12] 内訳の名前
@n MainHandCritIsEqualToPartyMember	メインハンドのクリティカル率がパーティーメンバーと同じ	[POE12] 内訳の名前
@n AttackDamageTaken	アタックから受けるダメージ	[POE12] 内訳の名前
@n AttackDodgeChance	アタックのドッジ率	[POE12] 内訳の名前
@n AuraEffect	オーラの効果	[POE12] 内訳の名前
@n SkillAuraEffectOnSelf	自分へのオーラスキルの効果	[POE12] 内訳の名前
@n AvoidAllDamageFromHitsChance	ヒットの全てのダメージを無効化する確率	[POE12] 内訳の名前
@n AvoidProjectilesChance	投射物を無効化する確率	[POE12] 内訳の名前
@n BASE	基礎	[POE12] 内訳の名前
@n BifurcateCrit	二重クリティカル	[POE12] 内訳の名前
@n BlockChance	ブロック率	[POE12] 内訳の名前
@n BlockChanceMax	最大ブロック率	[POE12] 内訳の名前
@n BlockEffect	ブロックの効果	[POE12] 内訳の名前
@n BlockRecovery	ブロックからの復帰	[POE12] 内訳の名前
@n ReplaceShieldBlock	盾のブロック率の置き換え	[POE12] 内訳の名前
@n BlockedDamageDoesntBypassES	ブロックしたダメージが ES をバイパスしない	[POE12] 内訳の名前
@n UnblockedDamageDoesBypassES	ブロックしていないダメージが ES をバイパスする	[POE12] 内訳の名前
@n BounceCount	跳ね返りの回数	[POE12] 内訳の名前
@n BrandAttachmentRange	ブランドの付着範囲	[POE12] 内訳の名前
@n BrandsAttachedToEnemy	敵に付いたブランドの数	[POE12] 内訳の名前
@n BuffEffect	バフの効果	[POE12] 内訳の名前
@n BuffEffectOnSelf	自分へのバフの効果	[POE12] 内訳の名前
@n BuffExpireFaster	バフの期限の速さ	[POE12] 内訳の名前
@n CannotBeBlocked	ブロックされない	[POE12] 内訳の名前
@n CannotBeDodged	ドッジされない	[POE12] 内訳の名前
@n CannotBeEvaded	回避されない	[POE12] 内訳の名前
@n CannotBeSuppressed	抑制されない	[POE12] 内訳の名前
@n CannotChain	連鎖不可	[POE12] 内訳の名前
@n CannotEvade	回避不可	[POE12] 内訳の名前
@n CannotFork	分岐不可	[POE12] 内訳の名前
@n CannotPierce	貫通不可	[POE12] 内訳の名前
@n CannotSplit	分裂不可	[POE12] 内訳の名前
@n ChainChance	連鎖の確率	[POE12] 内訳の名前
@n ChainCountMax	最大連鎖回数	[POE12] 内訳の名前
@n Chain	連鎖回数	[POE12] 内訳の名前
@n ChainRemaining	残りの連鎖回数	[POE12] 内訳の名前
@n ChanceToNotConsumeAmmo	弾薬を消費しない確率	[POE12] 内訳の名前
@n CharmChargesGained	チャームの獲得チャージ	[POE12] 内訳の名前
@n CharmChargesGenerated	チャームのチャージの生成	[POE12] 内訳の名前
@n CharmChargesUsed	チャームの使用チャージ	[POE12] 内訳の名前
@n CharmDuration	チャームの持続時間	[POE12] 内訳の名前
@n CharmEffect	チャームの効果	[POE12] 内訳の名前
@n CharmLimit	チャームスロット	[POE12] 内訳の名前
@n EmptyCharms	空のチャームスロットの数	[POE12] 内訳の名前
@n CooldownChanceNotConsume	クールダウンを消費しない確率	[POE12] 内訳の名前
@n CooldownRecovery	クールダウン解消	[POE12] 内訳の名前
@n CooldownRecoveryFromTemporalis	テンポラリスによるクールダウン解消	[POE12] 内訳の名前
@n FocusCooldownRecovery	フォーカスのクールダウン解消	[POE12] 内訳の名前
@n CorpseLevel	死体のレベル	[POE12] 内訳の名前
@n CorpseLife	死体のライフ	[POE12] 内訳の名前
@n Cost	コスト	[POE12] 内訳の名前
@n CritChance	クリティカル率	[POE12] 内訳の名前
@n CritMultiplier	クリティカルダメージボーナス	[POE12] 内訳の名前
@n ReduceCritExtraDamage	受けるクリティカルダメージボーナスの減少	[POE12] 内訳の名前
@n SelfCritChance	クリティカルを受ける確率	[POE12] 内訳の名前
@n SelfCritMultiplier	受けるクリティカルダメージボーナス	[POE12] 内訳の名前
@n WeaponBaseCritChance	武器の基礎クリティカル率	[POE12] 内訳の名前
@n InevitableCriticalHits	クリティカル必然	[POE12] 内訳の名前
@n InevitableCritCap	クリティカル必然の上限	[POE12] 内訳の名前
@n InevitableCritMultCap	クリティカル必然のダメージボーナスの上限	[POE12] 内訳の名前
@n SpellSkillsAlwaysDealCriticalStrikesOnFinalRepeat	スペルの最後の繰り返しは常にクリティカル	[POE12] 内訳の名前
@n SpellSkillsCannotDealCriticalStrikesExceptOnFinalRepeat	スペルは最後の繰り返し以外でクリティカルしない	[POE12] 内訳の名前
@n CrossbowBoltCount	クロスボウのボルト数	[POE12] 内訳の名前
@n CullPercent	カリング閾値	[POE12] 内訳の名前
@n CriticalCullPercent	カリング閾値(クリティカル時)	[POE12] 内訳の名前
@n CurseActivation	呪いの起動	[POE12] 内訳の名前
@n CurseDelay	呪いの遅延	[POE12] 内訳の名前
@n EnemyCurseLimit	敵への呪いの上限	[POE12] 内訳の名前
@n EnemyMarkLimit	敵への呪印の上限	[POE12] 内訳の名前
@n CurseOnEnemy	敵に付いた呪いの数	[POE12] 内訳の名前
@n CurseOnSelf	自分に付いた呪いの数	[POE12] 内訳の名前
@n CurseExpired	呪いの経過%	[POE12] 内訳の名前
@n DPS	DPS	[POE12] 内訳の名前
@n Damage	ダメージ	[POE12] 内訳の名前
@n DamageReductionMax	ダメージ軽減率の上限	[POE12] 内訳の名前
@n DamageTaken	受けるダメージ	[POE12] 内訳の名前
@n DamageTakenOverTime	受ける継続ダメージ	[POE12] 内訳の名前
@n DamageTakenWhenHit	ヒットで受けるダメージ	[POE12] 内訳の名前
@n DebuffEffect	デバフの効果	[POE12] 内訳の名前
@n SelfDebuffExpirationRate	自分のデバフの期限の速さ	[POE12] 内訳の名前
@n Defences	防御力	[POE12] 内訳の名前
@n DeflectChance	受け流し確率	[POE12] 内訳の名前
@n DeflectEffect	受け流しの効果	[POE12] 内訳の名前
@n DeflectionRating	受け流し力	[POE12] 内訳の名前
@n DetonationTime	起爆時間	[POE12] 内訳の名前
@n Str	筋力	[POE12] 内訳の名前
@n Dex	器用さ	[POE12] 内訳の名前
@n Int	知性	[POE12] 内訳の名前
@n LowestAttribute	一番低い能力値	[POE12] 内訳の名前
@n Duration	持続時間	[POE12] 内訳の名前
@n PrimaryDuration	1つ目の持続時間	[POE12] 内訳の名前
@n SecondaryDuration	2つ目の持続時間	[POE12] 内訳の名前
@n TertiaryDuration	3つ目の持続時間	[POE12] 内訳の名前
@n EffectOfBonusesFromQuiver	矢筒のボーナスの効果	[POE12] 内訳の名前
@n EmpoweredIncrease	強化アタックのダメージ増加	[POE12] 内訳の名前
@n ExertIncrease	強化アタックのダメージ増加	[POE12] 内訳の名前
@n ExertAttackIncrease	強化アタックのダメージ増加	[POE12] 内訳の名前
@n EvadeChance	回避率	[POE12] 内訳の名前
@n MeleeEvadeChance	近接の回避率	[POE12] 内訳の名前
@n ProjectileEvadeChance	投射物の回避率	[POE12] 内訳の名前
@n SpellEvadeChance	スペルの回避率	[POE12] 内訳の名前
@n SpellProjectileEvadeChance	スペルの投射物の回避率	[POE12] 内訳の名前
@n Evasion	回避力	[POE12] 内訳の名前
@n EvasionTotal	回避力の合計	[POE12] 内訳の名前
@n EvasionGainAsDeflection	回避力を受け流し力として獲得	[POE12] 内訳の名前
@n ExtraTrauma	追加のトラウマ	[POE12] 内訳の名前
@n FlaskChanceNotConsumeCharges	フラスコがチャージを消費しない確率	[POE12] 内訳の名前
@n FlaskChargeOnCritChance	クリティカル時にフラスコのチャージを得る確率	[POE12] 内訳の名前
@n FlaskChargesGained	フラスコの獲得チャージ	[POE12] 内訳の名前
@n FlaskChargesGenerated	フラスコのチャージの生成	[POE12] 内訳の名前
@n FlaskChargesUsed	フラスコの使用チャージ	[POE12] 内訳の名前
@n FlaskDuration	フラスコの持続時間	[POE12] 内訳の名前
@n FlaskEffect	フラスコの効果	[POE12] 内訳の名前
@n FlaskRecoveryRate	フラスコの回復速度	[POE12] 内訳の名前
@n ForkCountMax	最大分岐回数	[POE12] 内訳の名前
@n ForkedCount	分岐した回数	[POE12] 内訳の名前
@n GemLevel	ジェムのレベル	[POE12] 内訳の名前
@n GemCorruptionLevel	ジェムのレベル(コラプト)	[POE12] 内訳の名前
@n GemItemLevel	ジェムのレベル(装備)	[POE12] 内訳の名前
@n GemSupportLevel	ジェムのレベル(サポート)	[POE12] 内訳の名前
@n Level	レベル	[POE12] 内訳の名前
@n GlobalAttributeRequirements	能力値の装備条件(全て)	[POE12] 内訳の名前
@n GlobalGemAttributeRequirements	能力値の装備条件(ジェム)	[POE12] 内訳の名前
@n GlobalItemAttributeRequirements	能力値の装備条件(アイテム)	[POE12] 内訳の名前
@n GlobalWeaponAttributeRequirements	能力値の装備条件(武器)	[POE12] 内訳の名前
@n HazardRearmChance	ハザードの再設置の確率	[POE12] 内訳の名前
@n HitChance	命中率	[POE12] 内訳の名前
@n IgnoreBlindHitChance	盲目による命中率の低下を無視	[POE12] 内訳の名前
@n ExcessHitChance	超過した命中率	[POE12] 内訳の名前
@n IceCrystalLife	氷の結晶のライフ	[POE12] 内訳の名前
@n InherentRageLoss	憤怒の自然減少	[POE12] 内訳の名前
@n InherentRageLossDelay	憤怒の自然減少が始まるまでの時間	[POE12] 内訳の名前
@n InherentRageLossIsPrevented	憤怒が自然減少しない	[POE12] 内訳の名前
@n RageEffect	憤怒の効果	[POE12] 内訳の名前
@n LightRadius	光半径	[POE12] 内訳の名前
@n LinkEffect	リンクの効果	[POE12] 内訳の名前
@n LootQuantity	アイテムの数量	[POE12] 内訳の名前
@n LootRarity	アイテムのレアリティ	[POE12] 内訳の名前
@n LootQuantityNormalEnemies	アイテムの数量(ノーマルの敵)	[POE12] 内訳の名前
@n LootRarityMagicEnemies	アイテムのレアリティ(マジックの敵)	[POE12] 内訳の名前
@n Magnitude	強度	[POE12] 内訳の名前
@n MarkEffect	呪印の効果	[POE12] 内訳の名前
@n MineLayingSpeed	マイン設置スピード	[POE12] 内訳の名前
@n MineThrowCount	マインの投擲数	[POE12] 内訳の名前
@n MineDetonationAreaOfEffect	マインの起爆の効果範囲	[POE12] 内訳の名前
@n MinionRevivalSpeed	ミニオンの復活スピード	[POE12] 内訳の名前
@n MovementSpeed	移動スピード	[POE12] 内訳の名前
@n MovementSpeedPenalty	移動スピードのペナルティ	[POE12] 内訳の名前
@n MovementSpeedEqualHighestLinkedPlayers	移動スピードがリンクした一番速いプレイヤーと同じ	[POE12] 内訳の名前
@n SkillMovementSpeed	スキル使用中の移動スピード	[POE12] 内訳の名前
@n MultiplierPvpDamage	PvP ダメージの倍率	[POE12] 内訳の名前
@n PvpDamageMultiplier	PvP ダメージの倍率	[POE12] 内訳の名前
@n MultiplierPvpTvalueOverride	PvP の T 値の上書き	[POE12] 内訳の名前
@n NoAdditionalChains	追加の連鎖なし	[POE12] 内訳の名前
@n NoAdditionalProjectiles	追加の投射物なし	[POE12] 内訳の名前
@n ParryDebuffDuration	パリィのデバフの持続時間	[POE12] 内訳の名前
@n ParryDebuffMagnitude	パリィのデバフの強度	[POE12] 内訳の名前
@n ParryRangeNonProj	投射物以外をパリィできる距離	[POE12] 内訳の名前
@n ParryRangeProj	投射物をパリィできる距離	[POE12] 内訳の名前
@n PerfectTiming	完璧なタイミング	[POE12] 内訳の名前
@n PierceAllTargets	全ての対象を貫通	[POE12] 内訳の名前
@n PierceChance	貫通の確率	[POE12] 内訳の名前
@n PierceCount	貫通回数	[POE12] 内訳の名前
@n PiercedCount	貫通した回数	[POE12] 内訳の名前
@n PoiseThreshold	蓄積の閾値	[POE12] 内訳の名前
@n PresenceArea	存在下の範囲	[POE12] 内訳の名前
@n PresenceRadius	存在下の半径	[POE12] 内訳の名前
@n SurroundedArea	包囲の範囲	[POE12] 内訳の名前
@n SurroundedRadius	包囲の半径	[POE12] 内訳の名前
@n ProjectileCount	投射物の数	[POE12] 内訳の名前
@n ProjectileSpeed	投射物スピード	[POE12] 内訳の名前
@n SurpassingProjectileChance	投射物の超過可能確率	[POE12] 内訳の名前
@n TwoAdditionalProjectilesChance	投射物が2つ増える確率	[POE12] 内訳の名前
@n QuantityMultiplier	数の倍率	[POE12] 内訳の名前
@n ReloadSpeed	リロードスピード	[POE12] 内訳の名前
@n RemnantEffect	レムナントの効果	[POE12] 内訳の名前
@n RepeatCount	繰り返し回数	[POE12] 内訳の名前
@n ReservationEfficiency	リザーブ効率	[POE12] 内訳の名前
@n ReservationMultiplier	リザーブ倍率	[POE12] 内訳の名前
@n Reserved	リザーブ	[POE12] 内訳の名前
@n SealGainFrequency	シールの獲得頻度	[POE12] 内訳の名前
@n SmallExplosions	小さな爆発の数	[POE12] 内訳の名前
@n Speed	スピード	[POE12] 内訳の名前
@n SpellDamageTaken	スペルから受けるダメージ	[POE12] 内訳の名前
@n SpellDodgeChance	スペルのドッジ率	[POE12] 内訳の名前
@n SpellDodgeChanceMax	スペルの最大ドッジ率	[POE12] 内訳の名前
@n SpellSuppressionChance	スペルダメージ抑制率	[POE12] 内訳の名前
@n SpellSuppressionEffect	スペルダメージ抑制の効果	[POE12] 内訳の名前
@n SplitCount	分裂回数	[POE12] 内訳の名前
@n SelfSplitCount	受ける投射物の分裂回数	[POE12] 内訳の名前
@n StunRecovery	スタン復帰	[POE12] 内訳の名前
@n StunThresholdEnergyShieldPercent	スタン閾値に使うエナジーシールドの割合	[POE12] 内訳の名前
@n StunThresholdManaPercent	スタン閾値に使うマナの割合	[POE12] 内訳の名前
@n TakenFromCompanionBeforeYou	コンパニオンが先に受ける割合	[POE12] 内訳の名前
@n TakenFromCompanionBeforeYouFromDeflected	コンパニオンが先に受ける割合(受け流し時)	[POE12] 内訳の名前
@n TakenFromParentESBeforeYou	親の ES が先に受ける割合	[POE12] 内訳の名前
@n TakenFromSpectresBeforeYou	スペクターが先に受ける割合	[POE12] 内訳の名前
@n TakenFromTotemsBeforeYou	トーテムが先に受ける割合	[POE12] 内訳の名前
@n takenFromVaalRejuvenationTotemsBeforeYou	ヴァールリジュヴェネーショントーテムが先に受ける割合	[POE12] 内訳の名前
@n TotalCompanionLife	コンパニオンのライフの合計	[POE12] 内訳の名前
@n TotalSpectreLife	スペクターのライフの合計	[POE12] 内訳の名前
@n TotalTotemLife	トーテムのライフの合計	[POE12] 内訳の名前
@n TotalVaalRejuvenationTotemLife	ヴァールリジュヴェネーショントーテムのライフの合計	[POE12] 内訳の名前
@n TerrainChainChance	地形で連鎖する確率	[POE12] 内訳の名前
@n TotemArmour	トーテムのアーマー	[POE12] 内訳の名前
@n TotemBlockChance	トーテムのブロック率	[POE12] 内訳の名前
@n TotemDuration	トーテムの持続時間	[POE12] 内訳の名前
@n TotemEnergyShield	トーテムのエナジーシールド	[POE12] 内訳の名前
@n TotemLife	トーテムのライフ	[POE12] 内訳の名前
@n TotemPlacementSpeed	トーテム設置スピード	[POE12] 内訳の名前
@n TrapThrowCount	トラップの投擲数	[POE12] 内訳の名前
@n TrapThrowingSpeed	トラップ投擲スピード	[POE12] 内訳の名前
@n TrapTriggerAreaOfEffect	トラップのトリガーの効果範囲	[POE12] 内訳の名前
@n WarcryEffect	ウォークライの効果	[POE12] 内訳の名前
@n WeaponSwapSpeed	武器の切り替えスピード	[POE12] 内訳の名前
@n reduceEnemyBlock	敵のブロック率の減少	[POE12] 内訳の名前
@n reduceEnemyDodge	敵のドッジ率の減少	[POE12] 内訳の名前
@n skill	スキル	[POE12] 内訳の名前
@n BeenHitRecently	直近ヒットを受けた回数	[POE12] 内訳の名前
@n enemyDistance	敵との距離	[POE12] 内訳の名前
@n StunnedRecently	直近スタンを受けた回数	[POE12] 内訳の名前
@n ValourStacks	勇猛のスタック数	[POE12] 内訳の名前
@n BannerValour	バナーの勇猛	[POE12] 内訳の名前
@n RefractionMinimumValour	屈折装甲の最小の勇猛	[POE12] 内訳の名前
@n ManaSpentRecently	直近消費したマナ	[POE12] 内訳の名前
@n LifeSpentRecently	直近消費したライフ	[POE12] 内訳の名前
@n MinionPresenceCount	存在下にいるミニオンの数	[POE12] 内訳の名前
@n SummonedMinion	召喚したミニオンの数	[POE12] 内訳の名前
@n PersistentMinionTypes	常駐ミニオンの種類数	[POE12] 内訳の名前
@n Tailwind	追い風のスタック数	[POE12] 内訳の名前
@n CurrentEnergyShield	現在のエナジーシールド(%)	[POE12] 内訳の名前
@n CurrentManaPercentage	現在のマナ(%)	[POE12] 内訳の名前
@n WhirlwindStageAfterFirst	ワールウィンドの段階数	[POE12] 内訳の名前
@n WindDancerStacks	ウィンドダンサーのスタック数	[POE12] 内訳の名前
@n WindDancerStacksLimit	ウィンドダンサーのスタックの上限	[POE12] 内訳の名前
@n ResonanceCount	レゾナンスの合計数	[POE12] 内訳の名前
@n EnemyPresenceSeconds	敵が存在下にいる秒数	[POE12] 内訳の名前
@n IncisionStack	切開のスタック数	[POE12] 内訳の名前
@n IncisionConsumedRecently	直近消費した切開の数	[POE12] 内訳の名前
@n ScavengedPlatingStacks	スカベンジドプレーティングの数	[POE12] 内訳の名前
@n ScavengedPlatingStacksLimit	スカベンジドプレーティングの上限	[POE12] 内訳の名前
@n SecondsSinceInevitableCrit	クリティカル必然からの秒数	[POE12] 内訳の名前
@n CorruptingCryStageAfterFirst	穢れた血のスタック数	[POE12] 内訳の名前
@n NearbyAlly	近くの味方の数	[POE12] 内訳の名前
@n NearbyEnemies	近くの敵の数	[POE12] 内訳の名前
@n FragileRegrowthCount	儚い再生のスタック数	[POE12] 内訳の名前
@n BossFaceBroken	ぶちのめしたボスの顔の数	[POE12] 内訳の名前
@n ComboStacks	コンボ	[POE12] 内訳の名前
@n ComboStacksMax	最大コンボ	[POE12] 内訳の名前
@n CorrosionStack	腐食のスタック数	[POE12] 内訳の名前
@n WitheredStack	衰弱のスタック数	[POE12] 内訳の名前
@n Rampage	ランページのキル数	[POE12] 内訳の名前
@n MistRavenCount	有効なミストレイヴンの数	[POE12] 内訳の名前
@n DemonFlameStacks	デーモンフレイムのスタック数	[POE12] 内訳の名前
@n DemonFlameMaximum	デーモンフレイムの最大スタック数	[POE12] 内訳の名前
@n ChannellingTime	チャネリングしている秒数	[POE12] 内訳の名前
@n BlockedPast10Sec	過去10秒間にブロックした回数	[POE12] 内訳の名前
@n HazardsTriggeredRecently	直近トリガーしたハザードの数	[POE12] 内訳の名前
@n PoisonAppliedRecently	直近付与した毒の数	[POE12] 内訳の名前
@n DifferentAmmoFired	過去10秒間に撃った弾薬の種類数	[POE12] 内訳の名前
@n DifferentGrenadeFired	過去10秒間に撃ったグレネードの種類数	[POE12] 内訳の名前
@n AmmoTypes	弾薬の種類数	[POE12] 内訳の名前
@n GrenadeTypes	グレネードの種類数	[POE12] 内訳の名前
@n WarcryUsedRecently	直近使ったウォークライの数	[POE12] 内訳の名前
@n UnwillingOfferingPower	カリングした敵のパワー	[POE12] 内訳の名前
@n NonInstantSpellCastRecently	直近キャストした即時でないスペルの数	[POE12] 内訳の名前
@n CorpseConsumedRecently	直近消費した死体の数	[POE12] 内訳の名前
@n StoicismSeconds	不動の覚悟の秒数	[POE12] 内訳の名前
@n StoicismCap	不動の覚悟の上限	[POE12] 内訳の名前
@n ArmourBreakStack	アーマー破壊の量	[POE12] 内訳の名前
@n SoulEaterStack	ソウルイーターのスタック数	[POE12] 内訳の名前
@n SoulEater	ソウルイーターのスタック数	[POE12] 内訳の名前
@n FaerieFireStack	フェアリーファイヤーのスタック数	[POE12] 内訳の名前
@n WhirlwindStages	ワールウィンドの段階数	[POE12] 内訳の名前
@n ElementalConflux{D}Effect	エレメンタルコンフラックスの{}の効果	[POE12] 内訳の名前
@n SigilOfPowerStage	シギルオブパワーの段階数	[POE12] 内訳の名前
@n SigilOfPowerMaxStages	シギルオブパワーの最大段階数	[POE12] 内訳の名前
@n EnemyPower	敵のパワー	[POE12] 内訳の名前
@n DifferentElementalSkillUsedRecently	直近使った元素スキルの種類数	[POE12] 内訳の名前
@n StationarySeconds	静止していた秒数	[POE12] 内訳の名前
@n BoltsReloadedPastSixSeconds	過去6秒間にリロードしたボルト数	[POE12] 内訳の名前
@n BoltsReloadedPastEightSeconds	過去8秒間にリロードしたボルト数	[POE12] 内訳の名前
@n EnsnareStackCount	スネアのスタック数	[POE12] 内訳の名前
@n Tribute	トリビュート	[POE12] 内訳の名前
@n Devotion	献身	[POE12] 内訳の名前
@n TotemsSummoned	召喚したトーテムの数	[POE12] 内訳の名前
@n SuperchargedSlamStage	スーパーチャージドスラムの段階数	[POE12] 内訳の名前
@n SnipeStages	スナイプの段階数	[POE12] 内訳の名前
@n FlameblastStage	フレイムブラストの段階数	[POE12] 内訳の名前
@n IncinerateStage	インシネレートの段階数	[POE12] 内訳の名前
@n BlueSupportGems	青のサポートジェムの数	[POE12] 内訳の名前
@n RedSupportGems	赤のサポートジェムの数	[POE12] 内訳の名前
@n GreenSupportGems	緑のサポートジェムの数	[POE12] 内訳の名前
@n GrandSpectrum	グランド・スペクトラムの数	[POE12] 内訳の名前
@n SupportCount	サポートジェムの数	[POE12] 内訳の名前
@n IdolsInEquipment	装備のアイドルの数	[POE12] 内訳の名前
@n NonIdolAugmentsInEquipment	装備のアイドル以外のオーグメントの数	[POE12] 内訳の名前
@n AllocatedConnectedNotable	つながっている取得済みのノータブルパッシブスキルの数	[POE12] 内訳の名前
@n BurgeonDamageCap	チャネリング蓄積のダメージの上限	[POE12] 内訳の名前
@n AttritionMaxDamage	アトリションの最大ダメージ	[POE12] 内訳の名前
@n AttritionCullSeconds	アトリションのカリングの秒数	[POE12] 内訳の名前
@n PredatorsMarkLimit	プレデターの呪印の上限	[POE12] 内訳の名前
@n DauntlessMaxDamage	断固の一撃の最大ダメージ	[POE12] 内訳の名前
@n UnholyMightMagnitude	アンホーリーマイトの強度	[POE12] 内訳の名前
@n ChaosDebuff	混沌のデバフの数	[POE12] 内訳の名前
@n LocalEffect	この装備の効果	[POE12] 内訳の名前
@c Combat	戦闘中	[POE12] 内訳の名前(条件)
@c Effective	実効 DPS の計算	[POE12] 内訳の名前(条件)
@c Shapeshifted	シェープシフト中	[POE12] 内訳の名前(条件)
@c ShapeshiftToAnimal	直近動物形態にシェープシフトした	[POE12] 内訳の名前(条件)
@c ShapeshiftToHuman	直近人間形態にシェープシフトした	[POE12] 内訳の名前(条件)
@c FullLife	フルライフ状態	[POE12] 内訳の名前(条件)
@c LowLife	低ライフ状態	[POE12] 内訳の名前(条件)
@c FullMana	フルマナ状態	[POE12] 内訳の名前(条件)
@c LowMana	低マナ状態	[POE12] 内訳の名前(条件)
@c FullEnergyShield	フルエナジーシールド状態	[POE12] 内訳の名前(条件)
@c LowEnergyShield	低エナジーシールド状態	[POE12] 内訳の名前(条件)
@c HaveEnergyShield	エナジーシールドがある	[POE12] 内訳の名前(条件)
@c UseCurrentEnergyShield	現在のエナジーシールドで計算	[POE12] 内訳の名前(条件)
@c Frozen	凍結状態	[POE12] 内訳の名前(条件)
@c Ignited	発火状態	[POE12] 内訳の名前(条件)
@c Shocked	感電状態	[POE12] 内訳の名前(条件)
@c Chilled	冷却状態	[POE12] 内訳の名前(条件)
@c Bleeding	出血状態	[POE12] 内訳の名前(条件)
@c BleedAggravated	出血が悪化している	[POE12] 内訳の名前(条件)
@c Poisoned	毒状態	[POE12] 内訳の名前(条件)
@c Scorched	焦げ状態	[POE12] 内訳の名前(条件)
@c Brittle	脆弱状態	[POE12] 内訳の名前(条件)
@c Sapped	消耗状態	[POE12] 内訳の名前(条件)
@c ChilledConfig	冷却状態	[POE12] 内訳の名前(条件)
@c ShockedConfig	感電状態	[POE12] 内訳の名前(条件)
@c ScorchedConfig	焦げ状態	[POE12] 内訳の名前(条件)
@c BrittleConfig	脆弱状態	[POE12] 内訳の名前(条件)
@c SappedConfig	消耗状態	[POE12] 内訳の名前(条件)
@c Surrounded	包囲状態	[POE12] 内訳の名前(条件)
@c Immobilised	移動不可状態	[POE12] 内訳の名前(条件)
@c Slowed	減速状態	[POE12] 内訳の名前(条件)
@c Electrocuted	麻痺状態	[POE12] 内訳の名前(条件)
@c HeavyStunned	ヘビースタン状態	[POE12] 内訳の名前(条件)
@c Stunned	スタン状態	[POE12] 内訳の名前(条件)
@c Pinned	足止め状態	[POE12] 内訳の名前(条件)
@c Dazed	眩暈状態	[POE12] 内訳の名前(条件)
@c Blinded	盲目状態	[POE12] 内訳の名前(条件)
@c Maimed	重傷状態	[POE12] 内訳の名前(条件)
@c Intimidated	威嚇状態	[POE12] 内訳の名前(条件)
@c Unnerved	狼狽状態	[POE12] 内訳の名前(条件)
@c Crushed	クラッシュ状態	[POE12] 内訳の名前(条件)
@c Hindered	阻害状態	[POE12] 内訳の名前(条件)
@c Debilitated	弱体化状態	[POE12] 内訳の名前(条件)
@c Isolated	孤立状態	[POE12] 内訳の名前(条件)
@c Cursed	呪い状態	[POE12] 内訳の名前(条件)
@c Curse	呪い	[POE12] 内訳の名前(条件)
@c Marked	呪印状態	[POE12] 内訳の名前(条件)
@c HasExposure	曝露状態	[POE12] 内訳の名前(条件)
@c Burning	燃焼状態	[POE12] 内訳の名前(条件)
@c Party:Intimidated	威嚇状態(パーティー)	[POE12] 内訳の名前(条件)
@c Party:Unnerved	狼狽状態(パーティー)	[POE12] 内訳の名前(条件)
@c ArmourFullyBroken	アーマー完全破壊	[POE12] 内訳の名前(条件)
@c ArmourBroken	アーマー破壊状態	[POE12] 内訳の名前(条件)
@c ArmourBrokenBelowZeroMax	アーマーが0未満の下限まで破壊されている	[POE12] 内訳の名前(条件)
@c CanArmourBreakBelowZero	アーマーを0未満まで破壊できる	[POE12] 内訳の名前(条件)
@c ApplyCriticalWeakness	クリティカルウィークネス状態	[POE12] 内訳の名前(条件)
@c EnemyHasOpenWeakness	敵がオープンウィークネス状態	[POE12] 内訳の名前(条件)
@c OpenWeaknessEnemyPresence	存在下の敵がオープンウィークネス状態	[POE12] 内訳の名前(条件)
@c EnemyInPresence	敵が存在下にいる	[POE12] 内訳の名前(条件)
@c CompanionInPresence	コンパニオンが存在下にいる	[POE12] 内訳の名前(条件)
@c HaveCompanion	コンパニオンがいる	[POE12] 内訳の名前(条件)
@c EnteredPresenceRecently	直近敵が存在下に入った	[POE12] 内訳の名前(条件)
@c ExitedPresenceRecently	直近敵が存在下から出た	[POE12] 内訳の名前(条件)
@c RareOrUnique	レア・ユニーク	[POE12] 内訳の名前(条件)
@c Unique	ユニーク	[POE12] 内訳の名前(条件)
@c NearbyRareOrUniqueEnemy	近くにレア・ユニークの敵がいる	[POE12] 内訳の名前(条件)
@c AtCloseRange	近距離にいる	[POE12] 内訳の名前(条件)
@c EnemyHigherLifePercent	敵のライフ%がプレイヤーより高い	[POE12] 内訳の名前(条件)
@c Moving	移動中	[POE12] 内訳の名前(条件)
@c Stationary	静止中	[POE12] 内訳の名前(条件)
@c Sprinting	スプリント中	[POE12] 内訳の名前(条件)
@c CanSprint	スプリントできる	[POE12] 内訳の名前(条件)
@c CannotSprint	スプリントできない	[POE12] 内訳の名前(条件)
@c InDodgeRoll	ドッジロール中	[POE12] 内訳の名前(条件)
@c DodgeRolledRecently	直近ドッジロールをした	[POE12] 内訳の名前(条件)
@c CannotDodgeRoll	ドッジロールできない	[POE12] 内訳の名前(条件)
@c Moved2m	スキル使用中に2m 移動した	[POE12] 内訳の名前(条件)
@c Channelling	チャネリング中	[POE12] 内訳の名前(条件)
@c UsingFlask	フラスコが有効	[POE12] 内訳の名前(条件)
@c UsingLifeFlask	ライフフラスコが有効	[POE12] 内訳の名前(条件)
@c UsingManaFlask	マナフラスコが有効	[POE12] 内訳の名前(条件)
@c NoLifeFlaskUsesLeft	ライフフラスコの使用回数がない	[POE12] 内訳の名前(条件)
@c UsingCharm	チャームが有効	[POE12] 内訳の名前(条件)
@c Leeching	リーチ中	[POE12] 内訳の名前(条件)
@c LeechingLife	ライフをリーチ中	[POE12] 内訳の名前(条件)
@c LeechingMana	マナをリーチ中	[POE12] 内訳の名前(条件)
@c LeechingEnergyShield	エナジーシールドをリーチ中	[POE12] 内訳の名前(条件)
@c KilledRecently	直近敵を倒した	[POE12] 内訳の名前(条件)
@c KilledShockedLast3Seconds	過去3秒間に感電状態の敵を倒した	[POE12] 内訳の名前(条件)
@c CritRecently	直近クリティカルを与えた	[POE12] 内訳の名前(条件)
@c CritInPast8Sec	過去8秒間にクリティカルを与えた	[POE12] 内訳の名前(条件)
@c NonCritRecently	直近クリティカルでないヒットを与えた	[POE12] 内訳の名前(条件)
@c HitRecently	直近ヒットを与えた	[POE12] 内訳の名前(条件)
@c HitProjectileRecently	直近投射物アタックでヒットを与えた	[POE12] 内訳の名前(条件)
@c HitMeleeRecently	直近近接ヒットを与えた	[POE12] 内訳の名前(条件)
@c HitSpellRecently	直近スペルでヒットを与えた	[POE12] 内訳の名前(条件)
@c BeenHitRecently	直近ヒットを受けた	[POE12] 内訳の名前(条件)
@c StunnedRecently	直近スタンを受けた	[POE12] 内訳の名前(条件)
@c AttackedRecently	直近アタックした	[POE12] 内訳の名前(条件)
@c CastSpellRecently	直近スペルをキャストした	[POE12] 内訳の名前(条件)
@c CastMarkRecently	直近呪印を使った	[POE12] 内訳の名前(条件)
@c UsedTravelSkillRecently	直近トラベルスキルを使った	[POE12] 内訳の名前(条件)
@c UsedWarcryRecently	直近ウォークライを使った	[POE12] 内訳の名前(条件)
@c TriggeredSkillRecently	直近スキルをトリガーした	[POE12] 内訳の名前(条件)
@c BlockedRecently	直近ブロックした	[POE12] 内訳の名前(条件)
@c ParriedRecently	直近パリィに成功した	[POE12] 内訳の名前(条件)
@c ReloadedRecently	直近リロードした	[POE12] 内訳の名前(条件)
@c ConsumedCorpseRecently	直近死体を消費した	[POE12] 内訳の名前(条件)
@c InfusionConsumedRecently	直近インフュージョンを消費した	[POE12] 内訳の名前(条件)
@c GainedPowerChargeRecently	直近パワーチャージを獲得した	[POE12] 内訳の名前(条件)
@c SummonedTotemRecently	直近トーテムを召喚した	[POE12] 内訳の名前(条件)
@c HaveTotem	トーテムを召喚している	[POE12] 内訳の名前(条件)
@c MinionsDiedRecently	直近ミニオンが死んだ	[POE12] 内訳の名前(条件)
@c FrozenEnemyRecently	直近敵を凍結させた	[POE12] 内訳の名前(条件)
@c ShockedEnemyRecently	直近敵を感電させた	[POE12] 内訳の名前(条件)
@c ChilledEnemyRecently	直近敵を冷却させた	[POE12] 内訳の名前(条件)
@c IgnitedEnemyRecently	直近敵を発火させた	[POE12] 内訳の名前(条件)
@c StunnedEnemyRecently	直近敵をスタンさせた	[POE12] 内訳の名前(条件)
@c PinnedEnemyRecently	直近敵を足止めした	[POE12] 内訳の名前(条件)
@c AffectedByHazardRecently	直近敵がハザードの影響を受けた	[POE12] 内訳の名前(条件)
@c EnergyShieldRechargePastTwoSec	過去2秒間に ES のリチャージが開始した	[POE12] 内訳の名前(条件)
@c OnShockedGround	感電領域の上にいる	[POE12] 内訳の名前(条件)
@c OnChilledGround	冷却領域の上にいる	[POE12] 内訳の名前(条件)
@c OnIgnitedGround	発火領域の上にいる	[POE12] 内訳の名前(条件)
@c OnConsecratedGround	神聖領域の上にいる	[POE12] 内訳の名前(条件)
@c OnProfaneGround	不浄領域の上にいる	[POE12] 内訳の名前(条件)
@c Empowered	スキルが強化状態	[POE12] 内訳の名前(条件)
@c AncestrallyBoosted	先祖の加護がある	[POE12] 内訳の名前(条件)
@c FinalStrike	最終ストライク	[POE12] 内訳の名前(条件)
@c CriticalStrike	クリティカルヒット	[POE12] 内訳の名前(条件)
@c AlwaysHeavyStunning	ヒットが常にヘビースタンさせる	[POE12] 内訳の名前(条件)
@c NeverCrit	クリティカルしない	[POE12] 内訳の名前(条件)
@c LuckyHits	ダメージが幸運	[POE12] 内訳の名前(条件)
@c CanBeLucky	幸運になれる	[POE12] 内訳の名前(条件)
@c PerfectTiming	完璧なタイミング	[POE12] 内訳の名前(条件)
@c DemonForm	デーモン形態中	[POE12] 内訳の名前(条件)
@c BannerPlanted	バナーを設置している	[POE12] 内訳の名前(条件)
@c BloodStance	ブラッドスタンス	[POE12] 内訳の名前(条件)
@c SandStance	サンドスタンス	[POE12] 内訳の名前(条件)
@c ArmourMax	アーマーを最大で計算	[POE12] 内訳の名前(条件)
@c ArmourAvg	アーマーを平均で計算	[POE12] 内訳の名前(条件)
@c AverageResourceGain	リソースの獲得を平均で計算	[POE12] 内訳の名前(条件)
@c MaxResourceGain	リソースの獲得を最大で計算	[POE12] 内訳の名前(条件)
@c ArcLightningInfused	ライトニングインフュージョンを使った	[POE12] 内訳の名前(条件)
@c CannotConsumeInfusion	インフュージョンを消費できない	[POE12] 内訳の名前(条件)
@c CannotConsumeCharges	チャージを消費できない	[POE12] 内訳の名前(条件)
@c IgniteConsumed	発火を消費した	[POE12] 内訳の名前(条件)
@c FreezeConsumed	凍結を消費した	[POE12] 内訳の名前(条件)
@c ShockConsumed	感電を消費した	[POE12] 内訳の名前(条件)
@c AilmentConsumed	状態異常を消費した	[POE12] 内訳の名前(条件)
@c EldritchEmpowermentSacrifice	エナジーシールドを捧げている	[POE12] 内訳の名前(条件)
@c Elusive	身躱し状態	[POE12] 内訳の名前(条件)
@c CanBeElusive	身躱し状態になれる	[POE12] 内訳の名前(条件)
@c UsingStoicism	不動の覚悟を使用中	[POE12] 内訳の名前(条件)
@c TargetingBrandedEnemy	ブランドの付いた敵を狙う	[POE12] 内訳の名前(条件)
@c WhirlwindBuffFire	ワールウィンドが火を獲得	[POE12] 内訳の名前(条件)
@c WhirlwindBuffCold	ワールウィンドが冷気を獲得	[POE12] 内訳の名前(条件)
@c WhirlwindBuffLightning	ワールウィンドが雷を獲得	[POE12] 内訳の名前(条件)
@c TwisterFire	ツイスターが火を獲得	[POE12] 内訳の名前(条件)
@c TwisterCold	ツイスターが冷気を獲得	[POE12] 内訳の名前(条件)
@c TwisterLightning	ツイスターが雷を獲得	[POE12] 内訳の名前(条件)
@c EyeOfWinterFire	アイオブウィンターが火を獲得	[POE12] 内訳の名前(条件)
@c EyeOfWinterCold	アイオブウィンターが冷気を獲得	[POE12] 内訳の名前(条件)
@c EyeOfWinterLightning	アイオブウィンターが雷を獲得	[POE12] 内訳の名前(条件)
@c FlameWallAddedDamage	投射物がフレイムウォールを通過した	[POE12] 内訳の名前(条件)
@c SpearOlderThanHalfSecond	槍が出てから0.5秒以上	[POE12] 内訳の名前(条件)
@c ReturningProjectile	戻る投射物	[POE12] 内訳の名前(条件)
@c Fanaticism	ファナティシズムがある	[POE12] 内訳の名前(条件)
@c CanGainFanaticism	ファナティシズムを得られる	[POE12] 内訳の名前(条件)
@c Onslaught	猛攻がある	[POE12] 内訳の名前(条件)
@c UnholyMight	アンホーリーマイトがある	[POE12] 内訳の名前(条件)
@c ChaoticMight	カオティックマイトがある	[POE12] 内訳の名前(条件)
@c Adrenaline	アドレナリンがある	[POE12] 内訳の名前(条件)
@c AlchemistsGenius	錬金術師の天才がある	[POE12] 内訳の名前(条件)
@c CanHaveAlchemistGenius	錬金術師の天才を得られる	[POE12] 内訳の名前(条件)
@c Convergence	コンバージェンスがある	[POE12] 内訳の名前(条件)
@c CanGainConvergence	コンバージェンスを得られる	[POE12] 内訳の名前(条件)
@c CanGainHerEmbrace	彼女の抱擁を得られる	[POE12] 内訳の名前(条件)
@c CanGainRage	憤怒を得られる	[POE12] 内訳の名前(条件)
@c HaveMaximumRage	憤怒が最大	[POE12] 内訳の名前(条件)
@c HaveGamblesprint	ギャンブルスプリントがある	[POE12] 内訳の名前(条件)
@c Fortify	堅牢化状態	[POE12] 内訳の名前(条件)
@c Fortified	堅牢化状態	[POE12] 内訳の名前(条件)
@c StrategicEmbankments	戦略的防壁	[POE12] 内訳の名前(条件)
@c SorceryWard	ソーサリーワード	[POE12] 内訳の名前(条件)
@c EverlastingSacrifice	エバーラスティングサクリファイス	[POE12] 内訳の名前(条件)
@c HollowPalm	ホローパームテクニック	[POE12] 内訳の名前(条件)
@c AffectedByGloriousMadness	燦然たる狂気の影響を受けている	[POE12] 内訳の名前(条件)
@c AffectedByArcaneSurge	アーケインサージの影響を受けている	[POE12] 内訳の名前(条件)
@c AffectedByHerald	ヘラルドの影響を受けている	[POE12] 内訳の名前(条件)
@c AffectedByHeraldofPlague	ヘラルドオブプレイグの影響を受けている	[POE12] 内訳の名前(条件)
@c AffectedByHeraldofIce	ヘラルドオブアイスの影響を受けている	[POE12] 内訳の名前(条件)
@c AffectedByHeraldofAsh	ヘラルドオブアッシュの影響を受けている	[POE12] 内訳の名前(条件)
@c AffectedByHeraldofThunder	ヘラルドオブサンダーの影響を受けている	[POE12] 内訳の名前(条件)
@c AffectedByHeraldofBlood	ヘラルドオブブラッドの影響を受けている	[POE12] 内訳の名前(条件)
@c DiamondShrine	金剛石のシュラインがある	[POE12] 内訳の名前(条件)
@c MassiveShrine	壮大なシュラインがある	[POE12] 内訳の名前(条件)
@c LesserMassiveShrine	レッサーマッシブシュラインがある	[POE12] 内訳の名前(条件)
@c LesserBrutalShrine	レッサーブルータルシュラインがある	[POE12] 内訳の名前(条件)
@c MainHandAttack	メインハンドのアタック	[POE12] 内訳の名前(条件)
@c OffHandAttack	オフハンドのアタック	[POE12] 内訳の名前(条件)
@c OffHandIsEmpty	オフハンドが空	[POE12] 内訳の名前(条件)
@c DualWielding	二刀流	[POE12] 内訳の名前(条件)
@c Unarmed	素手	[POE12] 内訳の名前(条件)
@c UsingShield	盾を装備している	[POE12] 内訳の名前(条件)
@c UsingFocus	フォーカスを装備している	[POE12] 内訳の名前(条件)
@c UsingMeleeWeapon	近接武器を装備している	[POE12] 内訳の名前(条件)
@c UsingOneHandedWeapon	片手武器を装備している	[POE12] 内訳の名前(条件)
@c UsingTwoHandedWeapon	両手武器を装備している	[POE12] 内訳の名前(条件)
@c UsingAxe	斧を装備している	[POE12] 内訳の名前(条件)
@c UsingBow	弓を装備している	[POE12] 内訳の名前(条件)
@c UsingClaw	鉤爪を装備している	[POE12] 内訳の名前(条件)
@c UsingDagger	短剣を装備している	[POE12] 内訳の名前(条件)
@c UsingMace	メイスを装備している	[POE12] 内訳の名前(条件)
@c UsingStaff	スタッフを装備している	[POE12] 内訳の名前(条件)
@c UsingSword	剣を装備している	[POE12] 内訳の名前(条件)
@c UsingWand	ワンドを装備している	[POE12] 内訳の名前(条件)
@c WeaponSet	武器セット	[POE12] 内訳の名前(条件)
@c WeaponSet1	武器セット1	[POE12] 内訳の名前(条件)
@c WeaponSet2	武器セット2	[POE12] 内訳の名前(条件)
@c BallistaSkill	バリスタのスキル	[POE12] 内訳の名前(条件)
@c CommandableSkill	コマンドできるスキル	[POE12] 内訳の名前(条件)
@c InvocationSkill	インボケーションのスキル	[POE12] 内訳の名前(条件)
@c CastOnFrostbolt	フロストボルトに当ててキャスト	[POE12] 内訳の名前(条件)
@c ColdHasDamage	冷気ダメージがある	[POE12] 内訳の名前(条件)
@c CannotBeBlinded	盲目にならない	[POE12] 内訳の名前(条件)
@c CanCorrode	腐食を付与できる	[POE12] 内訳の名前(条件)
@c CanApplyFireExposure	火の曝露を付与できる	[POE12] 内訳の名前(条件)
@c CanApplyColdExposure	冷気の曝露を付与できる	[POE12] 内訳の名前(条件)
@c CanApplyLightningExposure	雷の曝露を付与できる	[POE12] 内訳の名前(条件)
@c GemCorrupted	ジェムがコラプト状態	[POE12] 内訳の名前(条件)
@c DexHigherThanInt	器用さが知性より高い	[POE12] 内訳の名前(条件)
@c HelmetArmourHigherThanEvasion	兜のアーマーが回避力より高い	[POE12] 内訳の名前(条件)
@c HelmetEvasionHigherThanArmour	兜の回避力がアーマーより高い	[POE12] 内訳の名前(条件)
@c MostNumerousRedSocketedSupports	赤のサポートジェムが最も多い	[POE12] 内訳の名前(条件)
@c MostNumerousGreenSocketedSupports	緑のサポートジェムが最も多い	[POE12] 内訳の名前(条件)
@c MostNumerousBlueSocketedSupports	青のサポートジェムが最も多い	[POE12] 内訳の名前(条件)
@c MajorityRedSocketedSupports	赤のサポートジェムが過半数	[POE12] 内訳の名前(条件)
@c MajorityGreenSocketedSupports	緑のサポートジェムが過半数	[POE12] 内訳の名前(条件)
@c MajorityBlueSocketedSupports	青のサポートジェムが過半数	[POE12] 内訳の名前(条件)
@c NoInherentManaRegen	マナの固有の自動回復がない	[POE12] 内訳の名前(条件)
@c NoExtraBleedDamageToMovingEnemy	移動中の敵への出血の追加ダメージがない	[POE12] 内訳の名前(条件)
@c PrideMaxEffect	プライドの最大効果	[POE12] 内訳の名前(条件)
@k Attack	アタック	[POE12] 内訳の名前(スキルの種類など)
@k Spell	スペル	[POE12] 内訳の名前(スキルの種類など)
@k Hit	ヒット	[POE12] 内訳の名前(スキルの種類など)
@k Dot	継続ダメージ	[POE12] 内訳の名前(スキルの種類など)
@k Cast	キャスト	[POE12] 内訳の名前(スキルの種類など)
@k Thorns	棘	[POE12] 内訳の名前(スキルの種類など)
@k Melee	近接	[POE12] 内訳の名前(スキルの種類など)
@k MeleeHit	近接ヒット	[POE12] 内訳の名前(スキルの種類など)
@k Area	範囲	[POE12] 内訳の名前(スキルの種類など)
@k Projectile	投射物	[POE12] 内訳の名前(スキルの種類など)
@k Ailment	状態異常	[POE12] 内訳の名前(スキルの種類など)
@k Physical	物理	[POE12] 内訳の名前(スキルの種類など)
@k Fire	火	[POE12] 内訳の名前(スキルの種類など)
@k Cold	冷気	[POE12] 内訳の名前(スキルの種類など)
@k Lightning	雷	[POE12] 内訳の名前(スキルの種類など)
@k Chaos	混沌	[POE12] 内訳の名前(スキルの種類など)
@k Strike	ストライク	[POE12] 内訳の名前(スキルの種類など)
@k Slam	スラム	[POE12] 内訳の名前(スキルの種類など)
@k Buff	バフ	[POE12] 内訳の名前(スキルの種類など)
@k Debuff	デバフ	[POE12] 内訳の名前(スキルの種類など)
@k Aura	オーラ	[POE12] 内訳の名前(スキルの種類など)
@k AuraDebuff	オーラのデバフ	[POE12] 内訳の名前(スキルの種類など)
@k Curse	呪い	[POE12] 内訳の名前(スキルの種類など)
@k AppliesCurse	呪いを付与する	[POE12] 内訳の名前(スキルの種類など)
@k Mark	呪印	[POE12] 内訳の名前(スキルの種類など)
@k Hex	ヘックス	[POE12] 内訳の名前(スキルの種類など)
@k Global	全体	[POE12] 内訳の名前(スキルの種類など)
@k Guard	ガード	[POE12] 内訳の名前(スキルの種類など)
@k Warcry	ウォークライ	[POE12] 内訳の名前(スキルの種類など)
@k Herald	ヘラルド	[POE12] 内訳の名前(スキルの種類など)
@k Banner	バナー	[POE12] 内訳の名前(スキルの種類など)
@k Blessing	ブレッシング	[POE12] 内訳の名前(スキルの種類など)
@k Offering	オファリング	[POE12] 内訳の名前(スキルの種類など)
@k Minion	ミニオン	[POE12] 内訳の名前(スキルの種類など)
@k CreatesMinion	ミニオンを召喚する	[POE12] 内訳の名前(スキルの種類など)
@k CreatesUndeadMinion	アンデッドミニオンを召喚する	[POE12] 内訳の名前(スキルの種類など)
@k CreatesCompanion	コンパニオンを召喚する	[POE12] 内訳の名前(スキルの種類など)
@k Golem	ゴーレム	[POE12] 内訳の名前(スキルの種類など)
@k SummonsTotem	トーテムを召喚する	[POE12] 内訳の名前(スキルの種類など)
@k TotemsAreBallistae	バリスタ	[POE12] 内訳の名前(スキルの種類など)
@k Totem	トーテム	[POE12] 内訳の名前(スキルの種類など)
@k Trap	トラップ	[POE12] 内訳の名前(スキルの種類など)
@k Trapped	トラップ	[POE12] 内訳の名前(スキルの種類など)
@k Mine	マイン	[POE12] 内訳の名前(スキルの種類など)
@k RemoteMined	マイン	[POE12] 内訳の名前(スキルの種類など)
@k Brand	ブランド	[POE12] 内訳の名前(スキルの種類など)
@k Channel	チャネリング	[POE12] 内訳の名前(スキルの種類など)
@k Triggered	トリガーされたスキル	[POE12] 内訳の名前(スキルの種類など)
@k Triggerable	トリガーできる	[POE12] 内訳の名前(スキルの種類など)
@k Grenade	グレネード	[POE12] 内訳の名前(スキルの種類など)
@k Hazard	ハザード	[POE12] 内訳の名前(スキルの種類など)
@k CrossbowSkill	クロスボウのスキル	[POE12] 内訳の名前(スキルの種類など)
@k RangedAttack	遠隔アタック	[POE12] 内訳の名前(スキルの種類など)
@k NonWeaponAttack	武器を使わないアタック	[POE12] 内訳の名前(スキルの種類など)
@k Storm	嵐	[POE12] 内訳の名前(スキルの種類など)
@k Plant	植物	[POE12] 内訳の名前(スキルの種類など)
@k Vaal	ヴァール	[POE12] 内訳の名前(スキルの種類など)
@k Detonator	起爆	[POE12] 内訳の名前(スキルの種類など)
@k Retaliation	報復	[POE12] 内訳の名前(スキルの種類など)
@k Link	リンク	[POE12] 内訳の名前(スキルの種類など)
@k Travel	トラベル	[POE12] 内訳の名前(スキルの種類など)
@k Movement	移動	[POE12] 内訳の名前(スキルの種類など)
@k RandomElement	ランダムな元素	[POE12] 内訳の名前(スキルの種類など)
@k RequiresShield	盾が必要	[POE12] 内訳の名前(スキルの種類など)
@k ActiveBlock	アクティブブロック	[POE12] 内訳の名前(スキルの種類など)
@k Meta	メタ	[POE12] 内訳の名前(スキルの種類など)
@k Shapeshift	シェープシフト	[POE12] 内訳の名前(スキルの種類など)
@k UsableWhileShapeshifted	シェープシフト中に使用できる	[POE12] 内訳の名前(スキルの種類など)
@k Bear	熊	[POE12] 内訳の名前(スキルの種類など)
@k Stance	スタンス	[POE12] 内訳の名前(スキルの種類など)
@k Persistent	常駐	[POE12] 内訳の名前(スキルの種類など)
@k ComboStacking	コンボを蓄積する	[POE12] 内訳の名前(スキルの種類など)
@k Cascadable	カスケードできる	[POE12] 内訳の名前(スキルの種類など)
@k Multicastable	マルチキャストできる	[POE12] 内訳の名前(スキルの種類など)
@k Instant	即時	[POE12] 内訳の名前(スキルの種類など)
@k Nova	ノヴァ	[POE12] 内訳の名前(スキルの種類など)
@k Aegis	イージス	[POE12] 内訳の名前(スキルの種類など)
@k Cooldown	クールダウン	[POE12] 内訳の名前(スキルの種類など)
@k Chains	連鎖	[POE12] 内訳の名前(スキルの種類など)
@k MeleeSingleTarget	近接の単体対象	[POE12] 内訳の名前(スキルの種類など)
@k duration	持続時間	[POE12] 内訳の名前(スキルの種類など)
@k Weapon	武器	[POE12] 内訳の名前(スキルの種類など)
@k Weapon1H	片手武器	[POE12] 内訳の名前(スキルの種類など)
@k Weapon2H	両手武器	[POE12] 内訳の名前(スキルの種類など)
@k WeaponMelee	近接武器	[POE12] 内訳の名前(スキルの種類など)
@k WeaponRanged	遠隔武器	[POE12] 内訳の名前(スキルの種類など)
@k Axe	斧	[POE12] 内訳の名前(スキルの種類など)
@k Bow	弓	[POE12] 内訳の名前(スキルの種類など)
@k Claw	鉤爪	[POE12] 内訳の名前(スキルの種類など)
@k Dagger	短剣	[POE12] 内訳の名前(スキルの種類など)
@k Mace	メイス	[POE12] 内訳の名前(スキルの種類など)
@k Staff	スタッフ	[POE12] 内訳の名前(スキルの種類など)
@k Warstaff	クォータースタッフ	[POE12] 内訳の名前(スキルの種類など)
@k Sword	剣	[POE12] 内訳の名前(スキルの種類など)
@k Wand	ワンド	[POE12] 内訳の名前(スキルの種類など)
@k Unarmed	素手	[POE12] 内訳の名前(スキルの種類など)
@k Crossbow	クロスボウ	[POE12] 内訳の名前(スキルの種類など)
@k Flail	フレイル	[POE12] 内訳の名前(スキルの種類など)
@k Spear	槍	[POE12] 内訳の名前(スキルの種類など)
@k Talisman	タリスマン	[POE12] 内訳の名前(スキルの種類など)
@k Arrow	矢	[POE12] 内訳の名前(スキルの種類など)
@k Poison	毒	[POE12] 内訳の名前(スキルの種類など)
@k Bleed	出血	[POE12] 内訳の名前(スキルの種類など)
@k Ignite	発火	[POE12] 内訳の名前(スキルの種類など)
@k PhysicalDot	物理継続ダメージ	[POE12] 内訳の名前(スキルの種類など)
@k LightningDot	雷継続ダメージ	[POE12] 内訳の名前(スキルの種類など)
@k ColdDot	冷気継続ダメージ	[POE12] 内訳の名前(スキルの種類など)
@k FireDot	火継続ダメージ	[POE12] 内訳の名前(スキルの種類など)
@k ChaosDot	混沌継続ダメージ	[POE12] 内訳の名前(スキルの種類など)
@k MatchAll	全てに一致	[POE12] 内訳の名前(スキルの種類など)
@k SocketedIn	この装備のジェム	[POE12] 内訳の名前(スキルの種類など)
@k InSlot	欄の指定	[POE12] 内訳の名前(スキルの種類など)
@k SlotName	欄の指定	[POE12] 内訳の名前(スキルの種類など)
@k SkillPart	スキルの部分の指定	[POE12] 内訳の名前(スキルの種類など)
@k ItemCondition	装備の条件	[POE12] 内訳の名前(スキルの種類など)
@k DistanceRamp	距離による変化	[POE12] 内訳の名前(スキルの種類など)
@k DisablesItem	装備を無効にする	[POE12] 内訳の名前(スキルの種類など)
@k ModFlagOr	種類のどれか	[POE12] 内訳の名前(スキルの種類など)
@k IgnoreCond	条件を無視	[POE12] 内訳の名前(スキルの種類など)
@k Condition	条件	[POE12] 内訳の名前(スキルの種類など)
@k Limit	上限	[POE12] 内訳の名前(スキルの種類など)
@a enemy	敵の	[POE12] 内訳の名前(文の形)
@a parent	親の	[POE12] 内訳の名前(文の形)
@a player	プレイヤーの	[POE12] 内訳の名前(文の形)
@a minion	ミニオンの	[POE12] 内訳の名前(文の形)
@a partymembers	パーティーメンバーの	[POE12] 内訳の名前(文の形)
@f Condition	条件: {}	[POE12] 内訳の名前(文の形)
@f ConditionNot	条件(満たさない時): {}	[POE12] 内訳の名前(文の形)
@f Per	{}ごとに {}	[POE12] 内訳の名前(文の形)
@f PerAdd	{} + {}ごとに {}	[POE12] 内訳の名前(文の形)
@f PercentOf	{}の {}%	[POE12] 内訳の名前(文の形)
@f AtLeast	{}が {} 以上の時	[POE12] 内訳の名前(文の形)
@f AtMost	{}が {} 以下の時	[POE12] 内訳の名前(文の形)
@f Skill	スキル: {}	[POE12] 内訳の名前(文の形)
@f SkillType	スキルの種類: {}	[POE12] 内訳の名前(文の形)
@f SkillTypeNot	スキルの種類(除く): {}	[POE12] 内訳の名前(文の形)
@f GemTag	ジェムのタグ: {}	[POE12] 内訳の名前(文の形)
@f GemTagNot	ジェムのタグ(除く): {}	[POE12] 内訳の名前(文の形)
@f BaseFlag	スキルの種類: {}	[POE12] 内訳の名前(文の形)
@f BaseFlagNot	スキルの種類(除く): {}	[POE12] 内訳の名前(文の形)
@f Slot	{}番目の欄にある時	[POE12] 内訳の名前(文の形)
@f Limit	上限 {}	[POE12] 内訳の名前(文の形)
@f MonsterTag	モンスターの種類: {}	[POE12] 内訳の名前(文の形)
@f Modifier	モディファイア: {}	[POE12] 内訳の名前(文の形)
@f Doubled	{}の2倍	[POE12] 内訳の名前(文の形)
@f Line	{}: {}	[POE12] 内訳の名前(文の形)
@n Power	パワー	[POE12] 内訳の名前
@n MinionInstabilityBaseDamage	ミニオンインスタビリティの基礎ダメージ	[POE12] 内訳の名前
@n LivingLightningAttackTime	リビングライトニングのアタック時間	[POE12] 内訳の名前
@n DetonatingArrowStage	デトネーティングアローの段階数	[POE12] 内訳の名前
@c CeremonialAblution	儀式の清め	[POE12] 内訳の名前
@c ColdUnravel	冷気の流転	[POE12] 内訳の名前
@c FireUnravel	火の流転	[POE12] 内訳の名前
@c LightningUnravel	雷の流転	[POE12] 内訳の名前
@n IgnoreArmour	アーマーを無視	[POE12] 内訳の名前
@c IgnoreMovementPenalties	移動スピードのペナルティを無視	[POE12] 内訳の名前
Alchemists Boon	=Alchemist's Boon	[POE2] 計算画面(オーラとバフのスキル)
BlackenedHeart	=Blackened Heart	[POE2] 計算画面(オーラとバフのスキル)
Breachlords Rift	=Breachlord's Rift	[POE2] 計算画面(オーラとバフのスキル)
EternalRage	=Eternal Rage	[POE2] 計算画面(オーラとバフのスキル)
FaerieFire	フェアリーファイヤー	[POE2] 計算画面(オーラとバフのスキル)
ImplodingImpacts	=Imploding Impacts	[POE2] 計算画面(オーラとバフのスキル)
Refractive Plating	屈折の装甲	[POE2] 計算画面(オーラとバフのスキル)
Parry Debuff	パリィのデバフ	[POE2] 計算画面(オーラとバフのスキル)
Convergence	コンバージェンス	[POE12] 計算画面(オーラとバフのスキル)
Sockets: {*}	ソケット: {}	[POE12] 装備の窓
Show stats for the minion instead of the player.	プレイヤーの代わりに、ミニオンの数値を表示します。	[POE12] 計算画面(説明)
Comparison Build	比較するビルド	[POE12] 比較画面
Default Item Set	デフォルトの装備セット	[POE12] 比較画面
<No spectres in build>	<スペクターなし>	[POE12] 比較画面
Select a metric above to generate the power report.	上の欄で指標を選択すると、強さの一覧を作成します。	[POE12] 比較画面
No differences found.	違いはありません。	[POE12] 比較画面
Show only rows that differ between both builds. Disable to include unchanged rows.	2つのビルドで違う行だけを表示します。チェックマークを外すと、同じ行も表示します。	[POE12] 比較画面
Include passive tree nodes from compared build	比較するビルドのパッシブツリーのノードを含めます	[POE12] 比較画面
Include items from compared build	比較するビルドのアイテムを含めます	[POE12] 比較画面
Include skill gem groups unique to compared build	比較するビルドにだけあるスキルジェムのグループを含めます	[POE12] 比較画面
Include support gems from compared build's active skill	比較するビルドのアクティブスキルのサポートジェムを含めます	[POE12] 比較画面
Include config option differences from compared build	比較するビルドとの条件設定の違いを含めます	[POE12] 比較画面
Imported comparison	読み込んだビルド	[POE12] 比較画面
Imported build	読み込んだビルド	[POE12] 比較画面
Invalid build code	ビルドのコードが正しくありません	[POE12] 比較画面
(both empty)	(両方とも空)	[POE12] 比較画面
(tree missing allocated node)	(ツリーで、このノードが割り当てられていません)	[POE12] 比較画面
No configuration options to display.	表示する条件設定がありません。	[POE12] 比較画面
New Config Set	新しい条件セット	[POE2] 条件設定画面(条件セットの窓)
Rename Config Set	条件セットの名前を変更	[POE2] 条件設定画面(条件セットの窓)
Authentication failed: {*}	認証に失敗しました: {}	[POE2] 読み込み/書き出し画面
Delete all existing jewels when importing.	読み込む時に、今あるジュエルを全て削除します。	[POE2] 読み込み/書き出し画面
Delete all existing skills when importing.	読み込む時に、今あるスキルを全て削除します。	[POE12] 読み込み/書き出し画面
Delete all equipped items when importing.	読み込む時に、装備中のアイテムを全て削除します。	[POE12] 読み込み/書き出し画面
Ignore items and skills in weapon swap.	持ち替え武器のアイテムとスキルを読み込みません。	[POE12] 読み込み/書き出し画面
This is for party play, to export support character, it enables the exporting of auras, curses and modifiers to the enemy	パーティーで遊ぶ時に、サポート役のキャラクターを書き出すための設定です。オーラ・呪い・敵へのモッドも書き出します。	[POE12] 読み込み/書き出し画面
Invalid input	入力が正しくありません	[POE12] 読み込み/書き出し画面
Invalid JSON format (decode error)	JSON の形式が正しくありません(読み取りエラー)	[POE12] 読み込み/書き出し画面
Invalid JSON format (character missing)	JSON の形式が正しくありません(キャラクターがありません)	[POE12] 読み込み/書き出し画面
Invalid JSON format (equipment or passives missing)	JSON の形式が正しくありません(装備かパッシブがありません)	[POE12] 読み込み/書き出し画面
Importing to the current build will erase ALL existing data for this build.	今のビルドに読み込むと、このビルドの今のデータは全て消えます。	[POE12] 読み込み/書き出し画面
Retrieving paste..	取得中...	[POE12] 読み込み/書き出し画面
Sign-in is required.	サインインが必要です。	[POE2] 読み込み/書き出し画面
Account profile is private.	アカウントのプロフィールが非公開です。	[POE2] 読み込み/書き出し画面
Requests are being sent too fast, try again in {} seconds.	通信の回数が多すぎます。{}秒後にもう一度試してください。	[POE2] 読み込み/書き出し画面
Retrieving character data...	キャラクターのデータを取得中...	[POE2] 読み込み/書き出し画面
Error processing character data, try again later.	キャラクターのデータを処理できませんでした。後でもう一度試してください。	[POE2] 読み込み/書き出し画面
Passive tree and jewels successfully imported.	パッシブツリーとジュエルを読み込みました。	[POE12] 読み込み/書き出し画面
Items and skills successfully imported.	アイテムとスキルを読み込みました。	[POE12] 読み込み/書き出し画面
{*} is currently equipped in a Socket in set '{*}'.	{}は、装備セット「{}」のソケットに装備中です。	[POE2] アイテム画面(削除の確認)
{*} is currently equipped in a Socket.	{}は、ソケットに装備中です。	[POE2] アイテム画面(削除の確認)
{*} is currently equipped in passive tree '{*}'.	{}は、パッシブツリー「{}」に装備中です。	[POE12] アイテム画面(削除の確認)
{*} is currently equipped in {*} in set '{*}'.	{}は、装備セット「{}」の{}に装備中です。	[POE12] アイテム画面(削除の確認)
{*} is currently equipped in {*}.	{}は、{}に装備中です。	[POE12] アイテム画面(削除の確認)
Are you sure you want to delete it?	削除しますか？	[POE12] アイテム画面(削除の確認)
New Item Set	新しい装備セット	[POE2] アイテム画面
Rename Item Set	装備セットの名前を変更	[POE2] アイテム画面
{*} can appear on:	{}が付く物:	[POE12] アイテム画面
Adding this mod will give:	このモッドを追加した場合:	[POE12] アイテム画面
Anointing {*} changes nothing.	{}をアノイントしても、変化はありません。	[POE12] アイテム画面
Unknown Item	不明なアイテム	[POE12] アイテム画面
Item base is not supported by the current version.	今の Version は、このアイテムのベースに対応していません。	[POE12] アイテム画面
Not yet available	まだ入手できません	[POE12] アイテム画面
Charm Slots:	チャームスロット:	[POE2] 装備の窓
Socketed Jewel Effect:	ソケットしたジュエルの効果:	[POE2] 装備の窓
Tip: Hold Shift to display a tooltip for the granted skill.	ヒント: Shift キーを押している間、付与されるスキルの説明を表示します。	[POE2] 装備の窓
Tip: Hold Shift to display a tooltip for the granted skills.	ヒント: Shift キーを押している間、付与されるスキルの説明を表示します。	[POE2] 装備の窓
Life recovered:	ライフ回復:	[POE12] 装備の窓(フラスコ)
Energy Shield recovered:	エナジーシールド回復:	[POE12] 装備の窓(フラスコ)
Mana recovered:	マナ回復:	[POE12] 装備の窓(フラスコ)
instantly, plus	即時 +	[POE12] 装備の窓(フラスコ)
instantly, and an additional	即時 + その後	[POE12] 装備の窓(フラスコ)
, and an additional	 + その後	[POE12] 装備の窓(フラスコ)
over subsequent	/	[POE12] 装備の窓(フラスコ)
instantly	即時	[POE12] 装備の窓(フラスコ)
over	/	[POE12] 装備の窓(フラスコ)
Flask effect modifier:	フラスコの効果倍率:	[POE12] 装備の窓(フラスコ)
Charges used:	使用するチャージ:	[POE12] 装備の窓(フラスコ)
uses)	回)	[POE12] 装備の窓(フラスコ)
Charge gain modifier:	チャージ獲得の倍率:	[POE12] 装備の窓(フラスコ)
Charges generated:	得るチャージ:	[POE12] 装備の窓(フラスコ)
Chance to not consume charges:	チャージを消費しない確率:	[POE12] 装備の窓(フラスコ)
Flask uptime:	フラスコの稼働率:	[POE12] 装備の窓(フラスコ)
average,	(平均)、	[POE12] 装備の窓(フラスコ)
minimum	(最低)	[POE12] 装備の窓(フラスコ)
Spectre Reservation:	スペクターのリザーブ:	[POE2] モンスターの管理の窓
Companion Reservation:	コンパニオンのリザーブ:	[POE2] モンスターの管理の窓
Life Multiplier: x{}	ライフの倍率: x{}	[POE12] モンスターの管理の窓
Energy Shield: {}% of base Life	エナジーシールド: 基礎ライフの{}%	[POE12] モンスターの管理の窓
Armour Multiplier: x{}	アーマーの倍率: x{}	[POE12] モンスターの管理の窓
Evasion Multiplier: x{}	回避力の倍率: x{}	[POE12] モンスターの管理の窓
Base Damage: x{}	基礎ダメージ: x{}	[POE12] モンスターの管理の窓
Base Attack Speed: {}	基礎アタックスピード: {}	[POE12] モンスターの管理の窓
Base Movement Speed: {}	基礎移動スピード: {}	[POE2] モンスターの管理の窓
Available Items:	選択できる物:	[POE2] モンスターの管理の窓
Area Level: {}	エリアレベル: {}	[POE2] モンスターの管理の窓
Faridun City	ファリドゥンの都市	[POE2] モンスターの管理の窓
Ezomyte City	エゾマイトの都市	[POE2] モンスターの管理の窓
Vaal City	ヴァールの都市	[POE2] モンスターの管理の窓
Found in Maps	マップに出現	[POE2] モンスターの管理の窓
World area not found: {*}	エリアが見つかりません: {}	[POE2] モンスターの管理の窓
Bosses:	ボス:	[POE2] モンスターの管理の窓
Biome: {*}	バイオーム: {}	[POE2] モンスターの管理の窓
No notables found that match those filters.	条件に合うノータブルがありません。	[POE12] ツリー画面(ノータブルの一覧)
This sets the import button to append to the current party lists instead of replacing them (curses will still replace)	読み込みのボタンを押した時に、今のパーティーの一覧を置き換えずに、後ろに追加します(呪いは置き換えます)。	[POE12] パーティー画面(説明)
This shows the advanced info like what stats each aura/curse etc are adding, as well as enables the ability to edit them without a re-export	オーラや呪いなどが加える数値の詳しい内容を表示し、書き出し直さずに編集できるようにします。	[POE12] パーティー画面(説明)
Do not edit any boxes unless you know what you are doing, use copy/paste or import instead	内容が分からない時は編集せずに、コピーと貼り付け、または読み込みを使用してください。	[POE12] パーティー画面(説明)
Copy Tree	ツリーをコピー	[POE12] ツリー画面
Rename Tree	ツリーの名前を変更	[POE12] ツリー画面
New Tree	新しいツリー	[POE12] ツリー画面
Requires allocation of node: {*}	先に割り当てが必要なノード: {}	[POE2] ツリー画面
Cannot allocate keystones while weapon set {} is selected	武器セット{}を選択している間は、キーストーンを割り当てできません	[POE2] ツリー画面
Cannot allocate jewel sockets while weapon set {} is selected	武器セット{}を選択している間は、ジュエルソケットを割り当てできません	[POE2] ツリー画面
Tip: Switch to main tree (Alt+scroll) to allocate keystones	ヒント: メインのツリーに切り替えると(Alt キーを押しながらホイール)、キーストーンを割り当てできます	[POE2] ツリー画面
Tip: Switch to main tree (Alt+scroll) to allocate jewel sockets	ヒント: メインのツリーに切り替えると(Alt キーを押しながらホイール)、ジュエルソケットを割り当てできます	[POE2] ツリー画面
Cannot allocate keystones - connected to weapon set nodes	武器セットのノードにつながっているため、キーストーンを割り当てできません	[POE2] ツリー画面
Cannot allocate jewel sockets - connected to weapon set nodes	武器セットのノードにつながっているため、ジュエルソケットを割り当てできません	[POE2] ツリー画面
Tip: Deallocate weapon set nodes in the connection path to allow allocation	ヒント: つながっている道にある、武器セットのノードの割り当てを外すと、割り当てできます	[POE2] ツリー画面
Cannot deallocate global keystones from weapon set {}	武器セット{}からは、メインのツリーのキーストーンの割り当てを外せません	[POE2] ツリー画面
Cannot deallocate global jewel sockets from weapon set {}	武器セット{}からは、メインのツリーのジュエルソケットの割り当てを外せません	[POE2] ツリー画面
Tip: Switch to main tree (Alt+scroll) to deallocate keystones	ヒント: メインのツリーに切り替えると(Alt キーを押しながらホイール)、キーストーンの割り当てを外せます	[POE2] ツリー画面
Tip: Switch to main tree (Alt+scroll) to deallocate jewel sockets	ヒント: メインのツリーに切り替えると(Alt キーを押しながらホイール)、ジュエルソケットの割り当てを外せます	[POE2] ツリー画面
Allocating Weapon set {} Mode	武器セット{}の割り当て中	[POE2] ツリー画面
Click to focus node on tree	クリックすると、ツリーでそのノードを表示します	[POE12] ツリー画面
"{*}" not supported.  Select a specific stat from the dropdown.	「{}」には対応していません。一覧から別の数値を選択してください。	[POE12] ツリー画面
required to switch to this tree.	が、このツリーへの切り替えに必要です。	[POE12] ツリー画面
{} Passive node to be refunded.	払い戻すパッシブノード: {}	[POE2] ツリー画面
{} Passive nodes to be refunded.	払い戻すパッシブノード: {}	[POE2] ツリー画面
{} Ascendancy node to be refunded.	払い戻すアセンダンシーノード: {}	[POE2] ツリー画面
{} Ascendancy nodes to be refunded.	払い戻すアセンダンシーノード: {}	[POE2] ツリー画面
Convert all trees to {*}	全てのツリーを{}に変換	[POE12] ツリー画面
Warning: resetting your passive tree cannot be undone.	注意: パッシブツリーのリセットは、元に戻せません。	[POE2] ツリー画面
You can switch attributes quicker by holding hotkeys while allocating:	割り当てる時に次のキーを押していると、能力値を素早く選択できます:	[POE2] ツリー画面
"1" or "I" for Intelligence,	「1」か「I」: 知性 	[POE2] ツリー画面
"2" or "S" for Strength,	「2」か「S」: 筋力 	[POE2] ツリー画面
"3" or "D" for Dexterity	「3」か「D」: 器用さ	[POE2] ツリー画面
Right-click	右クリック	[POE2] ツリー画面
an allocated node to toggle attribute types or to set an	で、割り当て済みのノードの能力値を切り替えます。	[POE2] ツリー画面
unallocated node to your last used attribute	割り当てていないノードは、最後に使用した能力値になります。	[POE2] ツリー画面
This is a hybrid node containing all additions to {*}	{}に追加される物を全て含むノードです	[POE12] ツリー画面
Required Level: {}	必要レベル: {}	[POE12] 上の帯
Estimated Progress:	進み具合の目安:	[POE12] 上の帯
Act: {*}	アクト: {}	[POE12] 上の帯
Extra Skillpoints: {}	追加のスキルポイント: {}	[POE12] 上の帯
Unnamed build	名前のないビルド	[POE12] 上の帯
Imported Build	読み込んだビルド	[POE12] 上の帯
Make sure the save folder exists and is writable.	保存先のフォルダがあり、書き込みできるかを確認してください。	[POE12] 上の帯
Update check failed!	更新を確認できませんでした	[POE12] 上の帯
No update available	更新はありません	[POE12] 上の帯
You are running the latest version.	最新の Version です。	[POE12] 上の帯
An update has been downloaded and is ready	更新をダウンロードしました。	[POE12] 上の帯
to be applied.	適用できます。	[POE12] 上の帯
New Skill Set	新しいスキル構成	[POE2] スキル画面
Rename Skill Set	スキル構成の名前を変更	[POE2] スキル画面
Ambiguous gem name '{*}': matches '{*}', '{*}'	ジェム名「{}」は、1つに決まりません: 「{}」「{}」	[POE12] スキル画面
Unrecognised gem name '{*}'	不明なジェム名です: 「{}」	[POE12] スキル画面
{*} cannot be used as an active skill	{}は、アクティブスキルとして使用できません	[POE2] スキル画面
Prefix tag searches with a colon and exclude tags with a dash. e.g. :fire:lightning:-cold:area	タグで検索する時は、頭に「:」を付けます。除くタグには「-」を付けます。例 :fire:lightning:-cold:area	[POE12] スキル画面
This is a special group created for the enemy explosion effect,	敵の爆発の効果のために作成された、特別なグループです。	[POE12] スキル画面
which comes from the following sources:	爆発の効果の元:	[POE12] スキル画面
You cannot delete this group, but it will disappear if you lose the above sources.	このグループは削除できません。上の元が無くなると消えます。	[POE12] スキル画面
Tip: You can drag items from the Items tab onto this dropdown to equip them onto the minion.	ヒント: アイテム画面からこの欄へアイテムをドラッグすると、ミニオンに装備できます。	[POE12] 左の一覧
Monster Stats	モンスターの数値	[POE2] 左の一覧
Your unreserved Spirit is negative	未リザーブのスピリットがマイナスです	[POE2] 左の一覧
You cannot pay Life costs of skills while You have Energy Shield and have Eternal Life allocated	永遠の命を割り当てている時にエナジーシールドがあると、スキルのライフコストを支払えません	[POE2] 左の一覧
You have too many {*} lineage support gems allocated. Max allowed is {}. Locations: {*}	リネージュサポートジェム「{}」が多すぎます。上限は{}個です。場所: {}	[POE2] 左の一覧
You have too many {*} lineage support gems allocated. Max allowed is {}.	リネージュサポートジェム「{}」が多すぎます。上限は{}個です。	[POE2] 左の一覧
Couldn't delete '{*}': {*}	「{}」を削除できませんでした: {}	[POE12] ビルドの一覧
Error while fetching similar builds: {*}	似たビルドを取得できませんでした: {}	[POE12] ビルドの一覧
No builds found.	ビルドが見つかりませんでした。	[POE12] ビルドの一覧
Match Score	一致度	[POE12] ビルドの一覧
{*} was successfully added to your build.	{}をビルドに追加しました。	[POE12] タイムレスジュエル
Failed to Get PoE League List response	リーグの一覧を取得できませんでした	[POE12] トレードの窓
PoE Ninja Rate Limit Exceeded: {*}	poe.ninja の通信回数の上限を超えました: {}	[POE2] トレードの窓
Failed to Get PoE Ninja response	poe.ninja から応答がありませんでした	[POE2] トレードの窓
Currencies not updated: malformed PoE Ninja response	カレンシーを更新できませんでした: poe.ninja の応答が正しくありません	[POE2] トレードの窓
No currencies received from PoE Ninja	poe.ninja からカレンシーを取得できませんでした	[POE2] トレードの窓
Stat Value / Price	能力値 / 価格	[POE12] トレードの窓
Error while fetching league list: {*}	リーグの一覧を取得できませんでした: {}	[POE12] トレードの窓
Using Fallback Error while fetching league list: {*}	予備の一覧を使用します。リーグの一覧を取得できませんでした: {}	[POE12] トレードの窓
Rate limited. Retrying after {} seconds...	通信回数の上限です。{}秒後にもう一度試します...	[POE12] トレードの窓
Update Currency Conversion Rates	カレンシーの換算レートを更新	[POE2] トレードの窓
Currency Rates are very recent	換算レートは取得したばかりです	[POE2] トレードの窓
Currency Rates are recent	換算レートは最近取得した物です	[POE2] トレードの窓
Conversion Rates are less than an hour old ({} seconds old)	換算レートは、取得してから1時間たっていません({}秒前に取得)	[POE2] トレードの窓
Please update currency rates to sort by price. Falling back to Stat Value sort.	価格で並べ替えるには、換算レートを更新してください。今は能力値で並べ替えています。	[POE2] トレードの窓
No compatible items found for this slot.	この欄に合うアイテムが見つかりませんでした。	[POE12] トレードの窓
Whisper for {*}	ウィスパー: {}	[POE12] トレードの窓
Whisper	ウィスパー	[POE12] トレードの窓
Search for {*}	検索: {}	[POE12] トレードの窓
Copies the item purchase whisper to the clipboard	購入のウィスパーの文を、クリップボードにコピーします	[POE12] トレードの窓
Opens the search page to show the item	このアイテムの検索ページを開きます	[POE12] トレードの窓
Shows comparisons in tooltips only for the slot you are currently placing the item in, instead of all slots.	窓での比較を、全ての欄ではなく、アイテムを置こうとしている欄だけにします。	[POE12] アイテム画面(説明)
Manage	管理	[POE12] 上の帯
Endgame	エンドゲーム	[POE12] 上の帯
Act {}	アクト{}	[POE12] 上の帯
Convert to {*}	{}に変換	[POE12] 上の帯
Warning:	注意:	[POE12] 上の帯
Rarity of Items found	見つかるアイテムのレアリティ	[POE2] アイテム画面
Jewel #{}	ジュエル #{}	[POE2] アイテム画面
Socket	ソケット	[POE12] アイテム画面
Roll:	数値:	[POE12] アイテム画面
Catalyst	カタリスト	[POE12] アイテム画面
EnemyConditions	敵の状態	[POE12] パーティー画面
EnemyMods	敵のモッド	[POE12] パーティー画面
You will automatically be considered to be on Low Life if you have at least {}% Life reserved	ライフを{}%以上リザーブしている時は、自動で低ライフ状態と見なします。	[POE12] 条件設定画面(説明)
You can be considered to be on Full Life if you have at least {}% Life left.	ライフが{}%以上残っている時は、フルライフ状態と見なせます。	[POE12] 条件設定画面(説明)
You will automatically be considered to be on Full Life if you have Chaos Inoculation,	カオスイノキュレーションがある時は、自動でフルライフ状態と見なします。	[POE12] 条件設定画面(説明)
Enable {}:	{}を有効にする:	[POE12] スキル画面
This is a special group created for the '{*}' skill,	「{}」スキルのために作成された、特別なグループです。	[POE12] スキル画面
which is being provided by '{*}'.	「{}」から付与されています。	[POE2] スキル画面
You cannot delete this group, but it will disappear if you un-equip the item.	このグループは削除できません。アイテムを外すと消えます。	[POE2] スキル画面
You cannot delete this group, but it will disappear if you un-allocate the node.	このグループは削除できません。ノードの割り当てを外すと消えます。	[POE2] スキル画面
You cannot add support gems to this group, but support gems in	このグループに、サポートジェムは追加できません。	[POE12] スキル画面
any other group socketed into '{*}'will automatically apply to the skill.	ただし、「{}」にソケットしたほかのグループのサポートジェムは、自動でこのスキルに適用されます。	[POE2] スキル画面
This controls the calculation of the stats shown in this tab.	この画面に表示する数値の計算方法を選択します。	[POE12] 計算画面(計算方法の説明)
The stats in the sidebar are always shown in Effective DPS mode, regardless of this setting.	左の一覧の数値は、この設定に関係なく、いつも「実効 DPS」で計算します。	[POE12] 計算画面(計算方法の説明)
Unbuffed: No auras, buffs, or other support skills or effects will apply. This is equivalent to standing in town.	バフなし: オーラ・バフなどの補助の効果を入れません。町に立っている時と同じです。	[POE12] 計算画面(計算方法の説明)
Buffed: Aura and buff skills apply. This is equivalent to standing in your hideout with auras and buffs turned on.	バフあり: オーラとバフのスキルを入れます。隠れ家で、オーラとバフを有効にして立っている時と同じです。	[POE12] 計算画面(計算方法の説明)
In Combat: Charges and combat buffs such as Onslaught will also apply. This will show your character sheet stats in combat.	戦闘中: チャージと、猛攻などの戦闘中のバフも入れます。戦闘中のキャラクター画面の数値です。	[POE12] 計算画面(計算方法の説明)
Effective DPS: Curses and enemy properties (such as resistances and status conditions) will also apply. This estimates your true DPS.	実効 DPS: 呪いと、敵の耐性や状態なども入れます。実際に敵に与える DPS の見積もりです。	[POE12] 計算画面(計算方法の説明)
The Trader feature supports two modes of operation depending on the authorization availability.	トレードの機能は、認証の有無により、2つの使い方があります。	[POE12] トレードの窓(説明)
You can click this button to authorize PoB by logging in.	このボタンを押してログインすると、PoB を認証できます。	[POE12] トレードの窓(説明)
Session Mode	認証ありの時	[POE12] トレードの窓(説明)
- Requires authorization on pathofexile.com.	- pathofexile.com での認証が必要です。	[POE12] トレードの窓(説明)
- You can search, compare, and quickly import items without leaving Path of Building.	- PoB の中で、アイテムの検索・比較・読み込みができます。	[POE12] トレードの窓(説明)
- You can select an item and search it directly.	- アイテムを選択して、直接検索できます。	[POE12] トレードの窓(説明)
- You can generate and perform searches for the private leagues you are participating.	- 参加しているプライベートリーグの検索を作成し、実行できます。	[POE12] トレードの窓(説明)
No Session Mode	認証なしの時	[POE12] トレードの窓(説明)
- Doesn't require authorization.	- 認証は不要です。	[POE12] トレードの窓(説明)
- You cannot search and compare items in Path of Building.	- PoB の中で、アイテムの検索と比較はできません。	[POE12] トレードの窓(説明)
- You can generate weighted search URLs but have to visit the trade site and manually import items.	- 重み付きの検索の URL を作成できます。アイテムは、トレードサイトを開いて手動で読み込みます。	[POE12] トレードの窓(説明)
- You can only generate weighted searches for public leagues. (Generated searches can be modified	- 重み付きの検索は、公開のリーグだけ作成できます。(作成した検索は、トレードサイトで変更すると、	[POE12] トレードの窓(説明)
on trade site to work on other leagues and realms)	ほかのリーグと機種でも使用できます)	[POE12] トレードの窓(説明)
Weighted Sum searches will always sort using descending weighted sum	重み付きの合計の検索は、いつも合計の高い順に並びます	[POE12] トレードの窓(説明)
Additional post filtering options can be done these include:	検索の後に、次の順に並べ替えできます:	[POE12] トレードの窓(説明)
Highest Stat Value - Sort from highest to lowest Stat Value change of equipping item	(高い順) 能力値 - アイテムを装備した時の能力値の変化が大きい順	[POE12] トレードの窓(説明)
Highest Stat Value / Price - Sorts from highest to lowest by estimated Stat Value per currency	(高い順) 能力値 / 価格 - 価格あたりの能力値の見積もりが高い順	[POE12] トレードの窓(説明)
Lowest Price - Sorts from lowest to highest price of retrieved items	(安い順) 価格 - 取得したアイテムの価格が安い順	[POE12] トレードの窓(説明)
Highest Weight - Displays the order retrieved from trade	(高い順) 重み付きの合計 - トレードサイトから取得した順	[POE12] トレードの窓(説明)
Creates a weighted search to find the highest Stat Value items for this slot.	この欄で、能力値が一番高いアイテムを探す、重み付きの検索を作成します。	[POE12] トレードの窓(説明)
Note that even if you are authenticated, you can click this button again to show the search link.	認証している時も、このボタンをもう一度押すと、検索のリンクを表示します。	[POE12] トレードの窓(説明)
If you have additional requirements that the trade tool doesn't cover (e.g. Adorned Magic jewels),	この機能に無い条件を足したい時は、トレードサイトで条件を足し、	[POE12] トレードの窓(説明)
you can add them, copy the link here, and press "Price Item" to evaluate the items.	リンクをここに貼り付けて「価格を調べる」を押すと、アイテムを比べられます。	[POE12] トレードの窓(説明)
Info:	情報:	[POE12] ビルドの変換の窓
You are trying to load a build created for a version of Path of Exile that is	読み込もうとしているビルドは、今の PoB が対応していない	[POE12] ビルドの変換の窓
not supported by us. You will have to convert it to the current game version to load it.	Path of Exile の Version の物です。読み込むには、今のゲームの Version に変換します。	[POE12] ビルドの変換の窓
To use a build newer than the current supported game version, you may have to update.	今の対応 Version より新しいビルドを使用するには、PoB の更新が必要な場合があります。	[POE12] ビルドの変換の窓
To use a build older than the current supported game version, we recommend loading it	今の対応 Version より古いビルドは、古い Version の Path of Building で	[POE12] ビルドの変換の窓
in an older version of Path of Building Community instead.	読み込むことをお勧めします。	[POE12] ビルドの変換の窓
Converting a build to a different game version may have side effects.	ビルドを別のゲームの Version に変換すると、内容が変わる場合があります。	[POE12] ビルドの変換の窓
For example, if the passive tree has changed, then some passives may be deallocated.	例えば、パッシブツリーが変更されていると、一部のパッシブの割り当てが外れます。	[POE12] ビルドの変換の窓
You should create a backup copy of the build before proceeding.	続ける前に、ビルドの控えを作成してください。	[POE12] ビルドの変換の窓
Abyssal Wasting also applies % to Fire Resistance	アビスの消耗は火耐性 %も付与する	[POE2] 装備の窓
Abyssal Wasting also applies % to Cold Resistance	アビスの消耗は冷気耐性 %も付与する	[POE2] 装備の窓
Abyssal Wasting also applies % to Lightning Resistance	アビスの消耗は雷耐性 %も付与する	[POE2] 装備の窓
@R Ward	ワード	[POE1] 計算画面(内訳)
@n CritMultiplier	クリティカル倍率	[POE1] 計算画面(内訳)
@n ReduceCritExtraDamage	受けるクリティカルの追加ダメージの減少	[POE1] 計算画面(内訳)
@n SelfCritMultiplier	受けるクリティカル倍率	[POE1] 計算画面(内訳)
Diamond Shrine	ダイアモンドシュライン	[POE1] 条件設定画面
Chaotic Might	混沌の力	[POE1] 条件設定画面
Massive Shrine	巨大化のシュライン	[POE1] 条件設定画面
Lesser Massive Shrine	巨大化のレッサーシュライン	[POE1] 条件設定画面
Lesser Brutal Shrine	残忍なレッサーシュライン	[POE1] 条件設定画面
Quality (Defence Modifiers)	品質(防御力モッド)	[POE1] 条件設定画面
Help Oak	オークを助ける	[POE1] 条件設定画面
Help Kraityn	クレイティンを助ける	[POE1] 条件設定画面
Help Alira	アリーラを助ける	[POE1] 条件設定画面
Ignore the effects of things which disable items, like Bringer of Rain	アイテムを無効にする効果を無視します(「雨をもたらすもの」など)。	[POE1] 条件設定画面
# of Barkskin Stacks:	バークスキンのスタック数:	[POE1] 条件設定画面
Are you in a Bloodstorm?	ブラッドストームの中にいる?	[POE1] 条件設定画面
Are you in a Sandstorm?	サンドストームの中にいる?	[POE1] 条件設定画面
Is Combat Rush active?	コンバットラッシュが有効?	[POE1] 条件設定画面
Combat Rush grants 20% more Attack Speed to Travel Skills not Supported by {}.	コンバットラッシュは、{}でサポートされていないトラベルスキルのアタックスピードを20%上昇させます。	[POE1] 条件設定画面
Eroding Touch: 6% inc Damage Taken per stack	浸食の気配: スタックごとに受けるダメージが6%増加	[POE1] 条件設定画面
Paralysing Touch: 6% reduced Action Speed per stack	麻痺の気配: スタックごとにアクションスピードが6%減少	[POE1] 条件設定画面
Diluting Touch: 9% reduced Flask charges gained and 9% reduced Flask Effect per stack	希釈の気配: スタックごとに、獲得するフラスコのチャージが9%減少し、フラスコの効果が9%減少	[POE1] 条件設定画面
Wasting Touch: 9% reduced Life and Energy Shield recovery rate per stack	消耗の気配: スタックごとにライフとエナジーシールドの回復速度が9%減少	[POE1] 条件設定画面
Is Disgorge active?	全方位放出が有効?	[POE1] 条件設定画面
Is Slipstream active?:	スリップストリームが有効?	[POE1] 条件設定画面
{} Slipstream buff grants:	{}のスリップストリームのバフの効果:	[POE1] 条件設定画面
# of Otherworldly Pressure Stacks:	異世界の圧のスタック数:	[POE1] 条件設定画面
Is Innervation active?	電気刺激が有効?	[POE1] 条件設定画面
# of Overloaded Intensity:	オーバーロードインテンシティの数:	[POE1] 条件設定画面
Enemy hit by Misty Reflection?	ミスティーリフレクションがヒット?	[POE1] 条件設定画面
Misty Reflection debuff lasts 4 seconds and makes enemies have:	ミスティーリフレクションのデバフは4秒間続き、敵に次の効果を与えます:	[POE1] 条件設定画面
Swiftness # of Momentum Removed:	迅速で失ったモーメンタム数:	[POE1] 条件設定画面
Disable Slashing Horror's Enrage:	切り裂きの恐怖の激怒を無効:	[POE1] 条件設定画面
Sanguimancer Demon not on Low Life:	サングイマンサーの悪魔が低ライフでない:	[POE1] 条件設定画面
Spectral Tiger	スペクトラルタイガー	[POE1] 条件設定画面
# of Active Spectral Tigers:	スペクトラルタイガーの数:	[POE1] 条件設定画面
Sets the number of active Spectral Tigers.	有効なスペクトラルタイガーの数を設定します。	[POE1] 条件設定画面
The base maximum number of Spectral Tigers is 5.	スペクトラルタイガーの基礎の最大数は5です。	[POE1] 条件設定画面
Bonfires fire an additional projectile at a target for each burning debuff on it after the first.	ボーンファイヤーは、対象の燃焼デバフが2つ目以降1つ増えるごとに、その対象へ投射物を1つ追加で放ちます。	[POE1] 条件設定画面
This is the size of most humanoid bosses (i.e. The Maven; The Shaper; Izaro)	ほとんどの人型のボスの大きさです(例: メイヴェン、シェイパー、イザロ)	[POE1] 条件設定画面
This is the size of some larger bosses (i.e. King Kaom; Vaal Oversoul)	一部の大きなボスの大きさです(例: カオム王、ヴァールオーバーソウル)	[POE1] 条件設定画面
This is the size of some of the largest bosses (i.e. Nucleus of the Maven; Tsoagoth, The Brine King)	最も大きなボスの一部の大きさです(例: メイヴェンの核、ブラインキング ツォアゴス)	[POE1] 条件設定画面
Overrides the automatically calculated total Life of your Spectres that can be taken before yours (used by Jinxed Juju).	自分より先にダメージを受けるスペクターのライフの合計を、自動で計算した値の代わりに使います(「呪われた呪物」で使用)。	[POE1] 条件設定画面
Overrides the automatically calculated Life of your Stone Golem of Safeguarding that can be taken before yours.	プレイヤーより先にダメージを受ける保護のストーンゴーレムの、自動で計算したライフを上書きします。	[POE1] 条件設定画面
Balance of Terror Curse Disable:	恐怖のバランスの呪いを無効:	[POE1] 条件設定画面
Counts {} as self-cast for Balance of Terror without applying it to enemies.	{}を、敵に付与せずに、「恐怖のバランス」の自己キャストとして数えます。	[POE1] 条件設定画面
'Hall of Grandmasters'	「グランドマスターの殿堂」	[POE1] 条件設定画面
In mid tier maps, 'of Elemental Weakness' applies level 10.	中位ティアのマップでは、「元素弱化の」はレベル10です。	[POE1] 条件設定画面
In high tier maps, 'of Elemental Weakness' applies level 15.	上位ティアのマップでは、「元素弱化の」はレベル15です。	[POE1] 条件設定画面
In mid tier maps, 'of Enfeeblement' applies level 10.	中位ティアのマップでは、「弱体化の」はレベル10です。	[POE1] 条件設定画面
In high tier maps, 'of Enfeeblement' applies level 15.	上位ティアのマップでは、「弱体化の」はレベル15です。	[POE1] 条件設定画面
In mid tier maps, 'of Temporal Chains' applies level 10.	中位ティアのマップでは、「時の鎖の」はレベル10です。	[POE1] 条件設定画面
In high tier maps, 'of Temporal Chains' applies level 15.	上位ティアのマップでは、「時の鎖の」はレベル15です。	[POE1] 条件設定画面
In mid tier maps, 'of Vulnerability' applies level 10.	中位ティアのマップでは、「脆弱性の」はレベル10です。	[POE1] 条件設定画面
In high tier maps, 'of Vulnerability' applies level 15.	上位ティアのマップでは、「脆弱性の」はレベル15です。	[POE1] 条件設定画面
Projectile Weakness	プロジェクティルウィークネス	[POE1] 条件設定画面
From Oshabi's Bloodline, grants:	オシャービのブラッドラインの効果:	[POE1] 条件設定画面
This also applies Weeping Wounds if the Keystone is Allocated	キーストーンを割り当てている時は、滲み出す傷も適用します	[POE1] 条件設定画面
Is Pendulum of Destruction active?	破壊の振り子が有効?	[POE1] 条件設定画面
This multiplies the damage of a given skill in pvp, for instance any with damage multiplier specific to pvp (from skill or support or item like sire of shards)	PvP でのスキルのダメージに掛けます(スキル・サポート・装備(「欠片の主権」など)による PvP 専用のダメージ倍率がある時など)	[POE1] 条件設定画面
Have Lesser Acceleration Shrine?	加速のレッサーシュラインがある?	[POE1] 条件設定画面
Have Lesser Impenetrable Shrine?	鉄壁のレッサーシュラインがある?	[POE1] 条件設定画面
Have Lesser Replenishing Shrine?	補充のレッサーシュラインがある?	[POE1] 条件設定画面
Have Lesser Resistance Shrine?	耐性のレッサーシュラインがある?	[POE1] 条件設定画面
This will enable the Lesser Acceleration Shrine buff.	加速のレッサーシュラインのバフを有効にします。	[POE1] 条件設定画面
This will enable the Lesser Impenetrable Shrine buff.	鉄壁のレッサーシュラインのバフを有効にします。	[POE1] 条件設定画面
This will enable the Lesser Replenishing Shrine buff.	補充のレッサーシュラインのバフを有効にします。	[POE1] 条件設定画面
This will enable the Lesser Resistance Shrine buff.	耐性のレッサーシュラインのバフを有効にします。	[POE1] 条件設定画面
Have Blood Shrine of Rats?	ネズミの血のシュラインがある?	[POE1] 条件設定画面
Have Blood Shrine of Locusts?	イナゴの血のシュラインがある?	[POE1] 条件設定画面
Have Blood Shrine of Toads?	カエルの血のシュラインがある?	[POE1] 条件設定画面
Have Blood Shrine of Crows?	カラスの血のシュラインがある?	[POE1] 条件設定画面
Have Blood Shrine of Bats?	コウモリの血のシュラインがある?	[POE1] 条件設定画面
This will enable the Blood Shrine of Rats buff.	ネズミの血のシュラインのバフを有効にします。	[POE1] 条件設定画面
This will enable the Blood Shrine of Locusts buff.	イナゴの血のシュラインのバフを有効にします。	[POE1] 条件設定画面
This will enable the Blood Shrine of Toads buff.	カエルの血のシュラインのバフを有効にします。	[POE1] 条件設定画面
This will enable the Blood Shrine of Crows buff.	カラスの血のシュラインのバフを有効にします。	[POE1] 条件設定画面
This will enable the Blood Shrine of Bats buff.	コウモリの血のシュラインのバフを有効にします。	[POE1] 条件設定画面
Explosive Toad has an additional 25% chance to Trigger when you kill an Enemy	敵を倒した時に、エクスプローシブトードがトリガーする確率が25%追加されます	[POE1] 条件設定画面
# of Rupture stacks?	裂傷のスタック数:	[POE1] 条件設定画面
Rupture applies more bleed damage and faster bleeds for 3 seconds, up to 4 stacks	裂傷は3秒間、出血のダメージを上昇させ、出血を速くします(最大4スタック)	[POE1] 条件設定画面
This is for low tolerance, but will limit you to only applying poison a single time	「低耐性」用の設定ですが、毒の付与を1回に制限します	[POE1] 条件設定画面
Barnacle Stacks	フジツボのスタック数	[POE1] 条件設定画面
Amount of stacks of Barnacle applied to the enemy.	敵に付与したフジツボのスタック数です。	[POE1] 条件設定画面
(Enemies affected by Barnacles Convert 5% of Physical Damage to Cold and have 5% increased duration of Chill and Freeze on them.	(フジツボの影響を受けている敵は、物理ダメージの5%を冷気に変換し、受ける冷却と凍結の持続時間が5%増加します。	[POE1] 条件設定画面
Each instance of Barnacles lasts 30 seconds and can be inflicted up to 10 times)	フジツボは1つごとに30秒間続き、最大10回まで付与できます)	[POE1] 条件設定画面
The default level for pinnacle bosses is 84, and the default level for uber pinnacle bosses is 85.	ピナクルボスのレベルの初期値は84、ウーバーピナクルボスは85です。	[POE1] 条件設定画面
{} to enemy Chaos Resistance	敵の混沌耐性 {}	[POE1] 条件設定画面
Uber Pinnacle Boss adds the following modifiers:	ウーバーピナクルボスは、次のモッドを追加します:	[POE1] 条件設定画面
Uber Pinnacle Boss	ウーバーピナクル	[POE1] 条件設定画面
This option is specific to '{}'.	この設定は「{}」専用です。	[POE1] 条件設定画面
Condition state: {*}	条件の状態: {}	[POE1] 条件設定画面
i.e. Hits before death should be more than 3 to survive	 つまり、耐えるには、耐えられる回数が3回を超えている必要があります	[POE1] 条件設定画面(ボスのスキルの説明)
It is three separate hits, and has a large DoT effect.  Neither is taken into account here.	3回に分かれたヒットで、大きな継続ダメージもあります。どちらも、ここでは計算していません。	[POE1] 条件設定画面(ボスのスキルの説明)
Allocating Cosmic Wounds increases the penetration to 40% (Applied on Uber) and adds 2 projectiles	「宇宙の傷」を割り当てると、貫通が40%になり(ウーバーに適用)、投射物が2つ増えます	[POE1] 条件設定画面(ボスのスキルの説明)
Allocating Insatiable Appetite causes the beam to always shock for at least 30%	「飽くことなき食欲」を割り当てると、ビームが常に30%以上の感電を与えます	[POE1] 条件設定画面(ボスのスキルの説明)
Allocating Throw the Gauntlet increases Damage by a further 100% (Applied on Uber) and causes the fireball to have 30 Fire penetration (Applied on Uber)	「挑戦」を割り当てると、ダメージがさらに100%増加し(ウーバーに適用)、火の玉が火耐性を30貫通します(ウーバーに適用)	[POE1] 条件設定画面(ボスのスキルの説明)
Cannot be Blocked, Dodged, or Suppressed.	ブロック・ドッジ・抑制はできません。	[POE1] 条件設定画面(ボスのスキルの説明)
Cannot be Evaded.  Allocating Cosmic Wounds increases Damage by a further 100% (Applied on Uber) and cannot be blocked or dodged	回避できません。「宇宙の傷」を割り当てると、ダメージがさらに100%増加し(ウーバーに適用)、ブロックとドッジができなくなります	[POE1] 条件設定画面(ボスのスキルの説明)
Damage Over Time skill	継続ダメージのスキルです	[POE1] 条件設定画面(ボスのスキルの説明)
Earlier ones with less walls do less damage. Allocating The Perfect Storm increases Damage by a further 50% (Applied on Uber)	壁が少ない初めの頃の物は、ダメージが低くなります。「完璧な嵐」を割り当てると、ダメージがさらに50%増加します(ウーバーに適用)	[POE1] 条件設定画面(ボスのスキルの説明)
Spawns 8-18 waves of balls depending on which fight and which ball phase, Cannot be Blocked, Dodged, or Suppressed	戦いと玉の段階によって、玉の波が8〜18回出ます。ブロック・ドッジ・抑制はできません	[POE1] 条件設定画面(ボスのスキルの説明)
The Uber variant has 10 Fire penetration (Applied on Pinnacle And Uber)	ウーバー版は、火耐性を10貫通します(ピナクルとウーバーに適用)	[POE1] 条件設定画面(ボスのスキルの説明)
Can Store {} Use ({} Souls)	{}回分保持可能 (ソウル{})	[POE1] ジェムの窓
Cost: {} Souls Per Use	使用ごとの必要ソウル: {}	[POE1] ジェムの窓
Soul Gain Prevention: {} sec	ソウル獲得不能: {}秒	[POE1] ジェムの窓
Soul Gain Prevention	ソウル獲得不能	[POE1] ジェムの窓
Reservation Override: {}	リザーブの上書き: {}	[POE1] ジェムの窓
Reservation Override	リザーブの上書き	[POE1] ジェムの窓
Effectiveness of Added Damage: {}	追加ダメージ効率: {}	[POE1] ジェムの窓
Effectiveness of Added Damage	追加ダメージ効率	[POE1] ジェムの窓
Quality: {}	品質: {}	[POE1] ジェムの窓
Cooldown Time: {} sec ({} uses)	クールダウン時間: {}秒 ({}回使用可)	[POE1] ジェムの窓
{} Levels from Item	アイテムにより{}レベル	[POE1] ジェムの窓
{} Levels from Global Modifiers	グローバルモッドにより{}レベル	[POE1] ジェムの窓
{} Levels from Supports	サポートにより{}レベル	[POE1] ジェムの窓
{} Quality from Item	アイテムにより品質{}	[POE1] ジェムの窓
{} Quality from Global Modifiers	グローバルモッドにより品質{}	[POE1] ジェムの窓
{} Quality from Supports	サポートにより品質{}	[POE1] ジェムの窓
{} Quality from Socket Colour	ソケットの色により品質{}	[POE1] ジェムの窓
Attack Speed: {} of base	アタックスピード: 基礎の{}	[POE1] ジェムの窓
Attack Damage: {} of base	アタックダメージ: 基礎の{}	[POE1] ジェムの窓
Cast Time	キャストタイム	[POE1] ジェムの窓
Vaal {}	ヴァール{}	[POE1] ジェムの窓
{}'s Trigger	{}のトリガー	[POE1] 左の一覧(スキルの注記)
{}'s attack Trigger	{}のアタックのトリガー	[POE1] 左の一覧(スキルの注記)
{} Trigger	{}のトリガー	[POE1] 左の一覧(スキルの注記)
{*} for {} attached Brand	{}(付着したブランド {}個分)	[POE1] 左の一覧(スキルの注記)
{*} for {} attached Brands	{}(付着したブランド {}個分)	[POE1] 左の一覧(スキルの注記)
{} attached Brand	付着したブランド {}個	[POE1] 左の一覧(スキルの注記)
{} attached Brands	付着したブランド {}個	[POE1] 左の一覧(スキルの注記)
{} Mirage Warriors using {}	{}体のミラージュウォーリアーが使用: {}	[POE1] 左の一覧(スキルの注記)
Tawhoa's Chosen using {}	タウホアの精鋭が使用: {}	[POE1] 左の一覧(スキルの注記)
{} Sacred Wisps using {} ({} summoned per trigger)	{}体の聖なるウィスプが使用: {}(トリガーごとに{}体召喚)	[POE1] 左の一覧(スキルの注記)
{} GC Mirages using {}	{}体のジェネラルズクライのミラージュが使用: {}	[POE1] 左の一覧(スキルの注記)
{}s for {} Mirages to finish Attacking	{}秒で{}体のミラージュがアタックを終了	[POE1] 左の一覧(スキルの注記)
Assuming perfect focus Re-Use	フォーカスを最速で使い続ける想定です	[POE1] 左の一覧(スキルの注記)
Doom Blast triggering Hex: {}	ドゥームブラストをトリガーする呪術: {}	[POE1] 左の一覧(スキルの注記)
Doom Blast triggering Hex	ドゥームブラストをトリガーする呪術	[POE1] 左の一覧(スキルの注記)
Cast While Channeling	チャネリング中キャスト	[POE1] 左の一覧(スキルの注記)
Poet's Pen	=The Poet's Pen	[POE1] 左の一覧(スキルの注記)
Svalinn Cast on Block	スヴァリンのブロック時キャスト	[POE1] 左の一覧(スキルの注記)
Festering Resentment Cast on Block	強まる恨みのブロック時キャスト	[POE1] 左の一覧(スキルの注記)
Foulborn Kitava's Thirst	ファウルボーン キタヴァの渇望	[POE1] 左の一覧(スキルの注記)
Hex on Trap	トラップの呪術	[POE1] 左の一覧(スキルの注記)
Trigger Craft	トリガーのクラフト	[POE1] 左の一覧(スキルの注記)
SupportTriggerFireSpellOnHit	ヒット時に火スペルをトリガー	[POE1] 左の一覧(スキルの注記)
Crab Totem	カニトーテム	[POE1] 左の一覧(スキルの注記)
Triggered Summon Phantasm	トリガーによるファンタズム召喚	[POE1] 左の一覧(スキルの注記)
Summon Volatile Anomaly	ヴォラタイルアノマリー召喚	[POE1] 左の一覧(スキルの注記)
Summon Sentinel of Radiance	光輝のセンチネル召喚	[POE1] 左の一覧(スキルの注記)
You may have too much cast speed or too little cooldown reduction to effectively use Vixen's Curse replacement	キャストスピードが高すぎるか、クールダウンの短縮が足りないため、「ヴィクセンの罠」の呪いの置き換えを十分に使えない可能性があります	[POE1] 左の一覧の下(注意の窓)
Vixen's calculation mode for Doom Blast is selected but you do not have Vixen's Entrapment Embroidered Gloves equipped	ドゥームブラストの計算方法に「ヴィクセンの罠」を選択していますが、「ヴィクセンの罠」を装備していません	[POE1] 左の一覧の下(注意の窓)
Unreserved life	リザーブされていないライフ	[POE1] 左の一覧の下(注意の窓)
Unreserved Life	リザーブされていないライフ	[POE1] 左の一覧の下(注意の窓)
(damage effectiveness)	(ダメージ効率)	[POE1] 計算画面(内訳)
Crit confirmation roll:	クリティカルの確認判定:	[POE1] 計算画面(内訳)
Override: {}	上書き: {}	[POE1] 計算画面(内訳)
(quality from gem)	(ジェムの品質)	[POE1] 計算画面(内訳)
(level from items)	(装備によるレベル)	[POE1] 計算画面(内訳)
(level from global modifiers)	(グローバルモッドによるレベル)	[POE1] 計算画面(内訳)
(level from support)	(サポートによるレベル)	[POE1] 計算画面(内訳)
(quality from items)	(装備による品質)	[POE1] 計算画面(内訳)
(quality from global modifiers)	(グローバルモッドによる品質)	[POE1] 計算画面(内訳)
(quality from support)	(サポートによる品質)	[POE1] 計算画面(内訳)
(quality from socket colour)	(ソケットの色による品質)	[POE1] 計算画面(内訳)
(chance to bleed)	(出血の確率)	[POE1] 計算画面(内訳)
(Bleed duration / Attack Time)	(出血の持続時間 / アタックタイム)	[POE1] 計算画面(内訳)
This is the average roll of a Bleed affecting the enemy if you are constantly attacking	アタックを続けた時に、敵にかかっている出血の平均の強さです	[POE1] 計算画面(内訳)
This is the average roll of an Ignite affecting the enemy if you are constantly attacking	アタックを続けた時に、敵にかかっている発火の平均の強さです	[POE1] 計算画面(内訳)
If attacking constantly, your average strongest bleed currently achieves {} of its max damage	アタックを続けた時、一番強い出血の平均は、最大ダメージの{}になります	[POE1] 計算画面(内訳)
If attacking constantly, your average strongest Ignite currently achieves {} of its max damage	アタックを続けた時、一番強い発火の平均は、最大ダメージの{}になります	[POE1] 計算画面(内訳)
min source phys + (max source phys - min source phys) * average bleed roll	元の物理の最小 + (元の物理の最大 - 元の物理の最小) * 出血の平均の強さ	[POE1] 計算画面(内訳)
{} (averaging <= {} bleeds)	{}(出血が{}個以下の時の平均)	[POE1] 計算画面(内訳)
{} (averaging <= {} ignites)	{}(発火が{}個以下の時の平均)	[POE1] 計算画面(内訳)
(Bleed DoT Multi for Non-Crit)	(非クリティカルの出血の継続ダメージ倍率)	[POE1] 計算画面(内訳)
(Bleed DoT Multi for Crit)	(クリティカルの出血の継続ダメージ倍率)	[POE1] 計算画面(内訳)
(Ignite DoT Multi for Non-Crit)	(非クリティカルの発火の継続ダメージ倍率)	[POE1] 計算画面(内訳)
(Ignite DoT Multi for Crit)	(クリティカルの発火の継続ダメージ倍率)	[POE1] 計算画面(内訳)
NOTE: Calculation uses new Weighted Avg formula for critical hits	注意: クリティカルは、加重平均の新しい計算式で計算しています	[POE1] 計算画面(内訳)
NOTE: Calculation uses a Weighted Avg formula	注意: 加重平均の計算式で計算しています	[POE1] 計算画面(内訳)
(bleed deals {} per second)	(出血は毎秒{}のダメージを与えます)	[POE1] 計算画面(内訳)
(poison deals {} per second)	(毒は毎秒{}のダメージを与えます)	[POE1] 計算画面(内訳)
(ignite deals {} per second)	(発火は毎秒{}のダメージを与えます)	[POE1] 計算画面(内訳)
(combined ailment warcry effect modifier)	(状態異常へのウォークライの効果の合計)	[POE1] 計算画面(内訳)
(Uncapped raw Bleed DPS)	(上限を超えた分を含む出血 DPS)	[POE1] 計算画面(内訳)
(Uncapped raw Poison DPS)	(上限を超えた分を含む毒 DPS)	[POE1] 計算画面(内訳)
(Uncapped raw Ignite DPS)	(上限を超えた分を含む発火 DPS)	[POE1] 計算画面(内訳)
(Capped Bleed DPS)	(上限を適用した出血 DPS)	[POE1] 計算画面(内訳)
(Capped Poison DPS)	(上限を適用した毒 DPS)	[POE1] 計算画面(内訳)
(Capped Ignite DPS)	(上限を適用した発火 DPS)	[POE1] 計算画面(内訳)
(Raw Bleed DPS is overcapped by {} : {})	(出血 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Raw Poison DPS is overcapped by {} : {})	(毒 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Raw Ignite DPS is overcapped by {} : {})	(発火 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Raw Min Bleed DPS is overcapped by {} : {})	(最小の出血 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Raw Min Poison DPS is overcapped by {} : {})	(最小の毒 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Raw Min Ignite DPS is overcapped by {} : {})	(最小の発火 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Raw Max Bleed DPS is overcapped by {} : {})	(最大の出血 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Raw Max Poison DPS is overcapped by {} : {})	(最大の毒 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Raw Max Ignite DPS is overcapped by {} : {})	(最大の発火 DPS は、上限を{}超えています: {})	[POE1] 計算画面(内訳)
(Bleed DPS Range)	(出血 DPS の範囲)	[POE1] 計算画面(内訳)
(Poison DPS Range)	(毒 DPS の範囲)	[POE1] 計算画面(内訳)
(Ignite DPS Range)	(発火 DPS の範囲)	[POE1] 計算画面(内訳)
(Uncapped Bleed DPS Range)	(上限を適用する前の出血 DPS の範囲)	[POE1] 計算画面(内訳)
(Uncapped Poison DPS Range)	(上限を適用する前の毒 DPS の範囲)	[POE1] 計算画面(内訳)
(Uncapped Ignite DPS Range)	(上限を適用する前の発火 DPS の範囲)	[POE1] 計算画面(内訳)
(Capped Bleed DPS Range)	(上限を適用した出血 DPS の範囲)	[POE1] 計算画面(内訳)
(Capped Poison DPS Range)	(上限を適用した毒 DPS の範囲)	[POE1] 計算画面(内訳)
(Capped Ignite DPS Range)	(上限を適用した発火 DPS の範囲)	[POE1] 計算画面(内訳)
{} of Maximum Bleed DPS	最大の出血 DPS の{}	[POE1] 計算画面(内訳)
{} of Maximum Poison DPS	最大の毒 DPS の{}	[POE1] 計算画面(内訳)
{} of Maximum Ignite DPS	最大の発火 DPS の{}	[POE1] 計算画面(内訳)
(poison duration)	(毒の持続時間)	[POE1] 計算画面(内訳)
(ignite duration)	(発火の持続時間)	[POE1] 計算画面(内訳)
(bleed duration)	(出血の持続時間)	[POE1] 計算画面(内訳)
(poison chance)	(毒の確率)	[POE1] 計算画面(内訳)
(hit chance)	(命中率)	[POE1] 計算画面(内訳)
(avg. # of poisons inflicted)	(付与する毒の平均の数)	[POE1] 計算画面(内訳)
Assuming 'non-Poisoned' Enemy	敵が毒状態でない場合の計算です	[POE1] 計算画面(内訳)
(time between hits is longer than poison duration)	(ヒットの間隔が、毒の持続時間より長いため)	[POE1] 計算画面(内訳)
(affected by poison stack limit of: {})	(毒のスタックの上限を適用: {})	[POE1] 計算画面(内訳)
(uncapped poison stacks: {})	(上限を適用する前の毒のスタック数: {})	[POE1] 計算画面(内訳)
Calculation	計算	[POE1] 計算画面(内訳)
(damage per second)	(1秒あたりのダメージ)	[POE1] 計算画面(内訳)
damage per poison stack	毒1スタックあたりのダメージ	[POE1] 計算画面(内訳)
damage per ignite stack	発火1スタックあたりのダメージ	[POE1] 計算画面(内訳)
damage per bleed stack	出血1スタックあたりのダメージ	[POE1] 計算画面(内訳)
single poison damage per second	毒1つの1秒あたりのダメージ	[POE1] 計算画面(内訳)
(poison stacks)	(毒のスタック数)	[POE1] 計算画面(内訳)
(avg ignite stacks)	(発火の平均のスタック数)	[POE1] 計算画面(内訳)
(avg bleed stacks)	(出血の平均のスタック数)	[POE1] 計算画面(内訳)
Average Ignite DPS:	平均発火 DPS:	[POE1] 計算画面(内訳)
(stack potential override / max ignite stacks)	(スタック見込みの上書き / 発火の最大スタック数)	[POE1] 計算画面(内訳)
(stack potential override)	(スタック見込みの上書き)	[POE1] 計算画面(内訳)
(stack potential)	(スタック見込み)	[POE1] 計算画面(内訳)
(Ignite Duration / max(Cooldown, Cast Time))	(発火の持続時間 / クールダウンとキャストタイムの長い方)	[POE1] 計算画面(内訳)
(active number of Totems)	(有効なトーテムの数)	[POE1] 計算画面(内訳)
(percent as burning ground)	(燃焼の地面になる割合)	[POE1] 計算画面(内訳)
(ailment threshold is about equal to life, except on bosses that have specific ailment thresholds)	(状態異常しきい値は、ライフとほぼ同じです。専用のしきい値を持つボスは除きます)	[POE1] 計算画面(内訳)
(the above table shows that when the enemy has X ailment threshold, you chill for Y)	(上の表は、敵の状態異常しきい値が X の時に、冷却の効果が Y になることを表します)	[POE1] 計算画面(内訳)
(the above table shows that when the enemy has X ailment threshold, you shock for Y)	(上の表は、敵の状態異常しきい値が X の時に、感電の効果が Y になることを表します)	[POE1] 計算画面(内訳)
(the above table shows that when the enemy has X ailment threshold, you scorch for Y)	(上の表は、敵の状態異常しきい値が X の時に、焼灼の効果が Y になることを表します)	[POE1] 計算画面(内訳)
(the above table shows that when the enemy has X ailment threshold, you brittle for Y)	(上の表は、敵の状態異常しきい値が X の時に、脆化の効果が Y になることを表します)	[POE1] 計算画面(内訳)
(the above table shows that when the enemy has X ailment threshold, you sap for Y)	(上の表は、敵の状態異常しきい値が X の時に、吸引の効果が Y になることを表します)	[POE1] 計算画面(内訳)
Ailment Threshold	状態異常しきい値	[POE1] 計算画面(内訳)
(Pinnacle)	(ピナクル)	[POE1] 計算画面(内訳)
(minimum)	(最小)	[POE1] 計算画面(内訳)
(maximum)	(最大)	[POE1] 計算画面(内訳)
(Ailment Threshold is about equal to Life except on bosses where it is about half of their life)	(状態異常しきい値は、ライフとほぼ同じです。ボスでは、ライフの約半分です)	[POE1] 計算画面(内訳)
{} Wasting Touch Stacks	消耗の気配 {}スタック	[POE1] 計算画面(内訳)
{} Diluting Touch Stacks	希釈の気配 {}スタック	[POE1] 計算画面(内訳)
{} Eroding Touch Stacks	浸食の気配 {}スタック	[POE1] 計算画面(内訳)
{} Paralysing Touch Stacks	麻痺の気配 {}スタック	[POE1] 計算画面(内訳)
MCM	コスト倍率	[POE1] 計算画面(内訳)
Pantheon	パンテオン	[POE1] 計算画面(内訳)
Total Sentinel of Radiance Life	光輝のセンチネルのライフ合計	[POE1] 計算画面(内訳)
Nearest Totem Life	一番近いトーテムのライフ	[POE1] 計算画面(内訳)
Total Vaal Rejuvenation Totem Life	ヴァールリジュベネーショントーテムのライフ合計	[POE1] 計算画面(内訳)
Total Void Spawn Life	ヴォイドスポーンのライフ合計	[POE1] 計算画面(内訳)
Total Stone Golem Life	ストーンゴーレムのライフ合計	[POE1] 計算画面(内訳)
Effective life from Mind over Matter:	マインドオーバーマターによる実効ライフ:	[POE1] 計算画面(内訳)
{} mana ({} mana shadowed by energy shield)	マナ {}(うち{}は、エナジーシールドがあるため使われません)	[POE1] 計算画面(内訳)
{} mana	マナ {}	[POE1] 計算画面(内訳)
{} energy shield	エナジーシールド {}	[POE1] 計算画面(内訳)
(Sentinel of Radiance)	(光輝のセンチネル)	[POE1] 計算画面(内訳)
(chance for evasion to fail, only applies to the attack portion)	(回避に失敗する確率。アタックの部分だけに適用)	[POE1] 計算画面(内訳)
(of damage taken from an {} hit)	({}ヒットから受けるダメージに対して)	[POE1] 計算画面(内訳)
(chance to be hit by an {} hit)	({}ヒットを受ける確率)	[POE1] 計算画面(内訳)
(total damage prevented by Progenesis)	(プロジェネシスで防いだダメージの合計)	[POE1] 計算画面(内訳)
(enemy damage conversion)	(敵のダメージ変換)	[POE1] 計算画面(内訳)
{} percent of armour applies	アーマーの{}を適用	[POE1] 計算画面(内訳)
Mana through MoM: {}	マインドオーバーマターのマナ: {}	[POE1] 計算画面(内訳)
Mana and non-bypassed Energy Shield through MoM: {}	マインドオーバーマターのマナと、貫通されないエナジーシールド: {}	[POE1] 計算画面(内訳)
Non-bypassed Energy Shield: {}	貫通されないエナジーシールド: {}	[POE1] 計算画面(内訳)
Pvp Formula is (D/(T*M))^E*T*{*}, where D is the damage, T is the time taken,	PvP の計算式は (D/(T*M))^E*T*{} です。D はダメージ、T はかかった時間、	[POE1] 計算画面(内訳)
M is the multiplier, E is the exponent and P is the percentage of that type (ele or non ele)	M は倍率、E は指数、P はその種類(元素または元素以外)の割合です	[POE1] 計算画面(内訳)
M is the multiplier and E is the exponent	M は倍率、E は指数です	[POE1] 計算画面(内訳)
(M= {} for ele and {} for non-ele)(E= {} for ele and {} for non-ele)	(M は元素が{}、元素以外が{})(E は元素が{}、元素以外が{})	[POE1] 計算画面(内訳)
(portionNonElemental + portionElemental) * PvP multiplier	(元素以外の分 + 元素の分) * PvP の倍率	[POE1] 計算画面(内訳)
(portionNonElemental + portionElemental)	(元素以外の分 + 元素の分)	[POE1] 計算画面(内訳)
{} To {} Resistance Conversion	{}耐性から{}耐性への変換	[POE1] 計算画面(内訳)
Evasion to Armour	回避力からアーマーへの変換	[POE1] 計算画面(内訳)
Mana to Armour	マナからアーマーへの変換	[POE1] 計算画面(内訳)
Mana to Energy Shield	マナからエナジーシールドへの変換	[POE1] 計算画面(内訳)
Life to Armour	ライフからアーマーへの変換	[POE1] 計算画面(内訳)
Life to Energy Shield	ライフからエナジーシールドへの変換	[POE1] 計算画面(内訳)
{} instead applies to {}	{}への効果を{}に適用	[POE1] 計算画面(内訳)
Life Regen to ES Regen	ライフ自動回復からエナジーシールド自動回復への変換	[POE1] 計算画面(内訳)
{} Regeneration Recovers {}	{}の自動回復で{}を回復	[POE1] 計算画面(内訳)
Life Recoup Conversion	ライフ回収の変換	[POE1] 計算画面(内訳)
Absorption Charges	アブソープションチャージ	[POE1] 計算画面(内訳)
Affliction Charges	アフリクションチャージ	[POE1] 計算画面(内訳)
Chance to Defend from Spell Suppression: Max Calc	スペル抑制による防御の確率(最大の計算)	[POE1] 計算画面(内訳)
Chance to Defend from Spell Suppression: Average Calc	スペル抑制による防御の確率(平均の計算)	[POE1] 計算画面(内訳)
Chance to Defend from Spell Suppression: Min Calc	スペル抑制による防御の確率(最小の計算)	[POE1] 計算画面(内訳)
The Saviour Mirage Warriors	救世主のミラージュウォーリアー	[POE1] 計算画面(内訳)
Used by Tawhoa's Chosen	タウホアの精鋭が使用	[POE1] 計算画面(内訳)
(Tawhoa's Chosen base cooldown)	(タウホアの精鋭の基礎クールダウン)	[POE1] 計算画面(内訳)
Used by Sacred Wisps	聖なるウィスプが使用	[POE1] 計算画面(内訳)
Sacred Wisps cast chance	聖なるウィスプのキャスト確率	[POE1] 計算画面(内訳)
General's Cry Cooldown	ジェネラルズクライのクールダウン	[POE1] 計算画面(内訳)
(life override)	(ライフの上書き)	[POE1] 計算画面(内訳)
(converted to Armour)	(アーマーに変換)	[POE1] 計算画面(内訳)
Divine Shrine	神のシュライン	[POE1] 計算画面(内訳)
Echoing Shrine	反響するシュライン	[POE1] 計算画面(内訳)
Gloom Shrine	暗闇のシュライン	[POE1] 計算画面(内訳)
Greater Freezing Shrine	グレーター凍結のシュライン	[POE1] 計算画面(内訳)
Greater Shocking Shrine	グレーター感電のシュライン	[POE1] 計算画面(内訳)
Greater Skeletal Shrine	グレーター骨のシュライン	[POE1] 計算画面(内訳)
Impenetrable Shrine	鉄壁のシュライン	[POE1] 計算画面(内訳)
Replenishing Shrine	補充のシュライン	[POE1] 計算画面(内訳)
Resistance Shrine	耐性のシュライン	[POE1] 計算画面(内訳)
Resonating Shrine	チャージのシュライン	[POE1] 計算画面(内訳)
Lesser Acceleration Shrine	加速のレッサーシュライン	[POE1] 計算画面(内訳)
Lesser Impenetrable Shrine	鉄壁のレッサーシュライン	[POE1] 計算画面(内訳)
Lesser Replenishing Shrine	補充のレッサーシュライン	[POE1] 計算画面(内訳)
Lesser Resistance Shrine	耐性のレッサーシュライン	[POE1] 計算画面(内訳)
Blood Shrine of Rats	ネズミの血のシュライン	[POE1] 計算画面(内訳)
Blood Shrine of Locusts	イナゴの血のシュライン	[POE1] 計算画面(内訳)
Blood Shrine of Toads	カエルの血のシュライン	[POE1] 計算画面(内訳)
Blood Shrine of Crows	カラスの血のシュライン	[POE1] 計算画面(内訳)
Blood Shrine of Bats	コウモリの血のシュライン	[POE1] 計算画面(内訳)
Str conversion Omniscience	筋力からオムニセンスへの変換	[POE1] 計算画面(内訳)
Dex conversion Omniscience	器用さからオムニセンスへの変換	[POE1] 計算画面(内訳)
Int conversion Omniscience	知性からオムニセンスへの変換	[POE1] 計算画面(内訳)
Reduction from Double/Triple Dipped attributes to Omniscience	オムニセンスで2重・3重に数えた能力値の差し引き	[POE1] 計算画面(内訳)
Spirit Infusion	スピリットインフュージョン	[POE1] 計算画面(内訳)
Wild Savagery	野生の獰猛さ	[POE1] 計算画面(内訳)
Maddening Presence	狂気の存在感	[POE1] 計算画面(内訳)
Shapers Presence	シェイパーの存在感	[POE1] 計算画面(内訳)
Void Spawns	ヴォイドスポーン	[POE1] 計算画面(内訳)
Minimum Warcry Power from CryWolf	「オオカミ少年」の最小のウォークライパワー	[POE1] 計算画面(内訳)
{} ES to Life Conversion	{}のエナジーシールドからライフへの変換	[POE1] 計算画面(内訳)
Hallowing Flame	聖別の炎	[POE1] 計算画面(内訳)
Chilled by Hits	ヒットによる冷却	[POE1] 計算画面(内訳)
Chilling Area	冷却の範囲	[POE1] 計算画面(内訳)
Malignant Madness	悪意ある狂気	[POE1] 計算画面(内訳)
Passive Tree	パッシブツリー	[POE1] 計算画面(内訳)
Spellblade Main Hand	スペルブレードのメインハンド	[POE1] 計算画面(内訳)
Spellblade Off Hand	スペルブレードのオフハンド	[POE1] 計算画面(内訳)
(base gain frequency)	(基礎の獲得頻度)	[POE1] 計算画面(内訳)
(skill use)	(スキルの使用回数)	[POE1] 計算画面(内訳)
(skill uses)	(スキルの使用回数)	[POE1] 計算画面(内訳)
(additional use)	(追加の使用回数)	[POE1] 計算画面(内訳)
(additional uses)	(追加の使用回数)	[POE1] 計算画面(内訳)
(total use)	(使用回数の合計)	[POE1] 計算画面(内訳)
(total uses)	(使用回数の合計)	[POE1] 計算画面(内訳)
Cannot chain	連鎖不可	[POE1] 計算画面(内訳)
Cannot pierce	貫通不可	[POE1] 計算画面(内訳)
Totems Summoned: {} (overridden from the Configuration tab)	召喚したトーテム: {}(条件設定画面で上書き)	[POE1] 計算画面(内訳)
Totems Summoned: {} (can be overridden in the Configuration tab)	召喚したトーテム: {}(条件設定画面で上書きできます)	[POE1] 計算画面(内訳)
{} (base life for a level {} monster)	{}(レベル{}のモンスターの基礎ライフ)	[POE1] 計算画面(内訳)
(increased/reduced {} cost)	({}のコストの増加/減少)	[POE1] 計算画面(内訳)
(more/less {} cost)	({}のコストの上昇/低下)	[POE1] 計算画面(内訳)
({} cost efficiency)	({}のコスト効率)	[POE1] 計算画面(内訳)
Sacrificial Zeal	犠牲的熱意	[POE1] 計算画面(内訳)
(chance of main hand)	(メインハンドの確率)	[POE1] 計算画面(内訳)
(chance of  off hand)	(オフハンドの確率)	[POE1] 計算画面(内訳)
(chance of off hand)	(オフハンドの確率)	[POE1] 計算画面(内訳)
Using Main Hand Accuracy due to Mastery: {}	マスタリーにより、メインハンドの命中力を使用: {}	[POE1] 計算画面(内訳)
Enemy level: {} (overridden from the Configuration tab	敵のレベル: {}(条件設定画面で上書き)	[POE1] 計算画面(内訳)
Enemy evasion: {}	敵の回避力: {}	[POE1] 計算画面(内訳)
Approximate hit chance: {}	おおよその命中率: {}	[POE1] 計算画面(内訳)
Accuracy Hit Chance: {}	命中力による命中率: {}	[POE1] 計算画面(内訳)
Enemy Block Chance: {}	敵のブロック率: {}	[POE1] 計算画面(内訳)
(main hand)	(メインハンド)	[POE1] 計算画面(内訳)
(off hand)	(オフハンド)	[POE1] 計算画面(内訳)
(base double damage increase to hit 100%)	(100%にするためのダブルダメージの基礎の増加)	[POE1] 計算画面(内訳)
({} Cry Uptime)	({}クライの稼働率)	[POE1] 計算画面(内訳)
Max Autoexertion Support	奮起自動化サポートの最大	[POE1] 計算画面(内訳)
Max Echoes of Creation	創造の残響の最大	[POE1] 計算画面(内訳)
(number of Empowered)	(強化された回数)	[POE1] 計算画面(内訳)
(non-repeated casts per second)	(1秒あたりのキャスト回数。繰り返しは除く)	[POE1] 計算画面(内訳)
(pact cooldown)	(契約のクールダウン)	[POE1] 計算画面(内訳)
(pact cast time)	(契約のキャストタイム)	[POE1] 計算画面(内訳)
(before Pact of K'Tash)	(カタッシュの契約を適用する前)	[POE1] 計算画面(内訳)
(average Pact modifier)	(契約の平均の補正)	[POE1] 計算画面(内訳)
Max Fist of War Boosted AoE	フィストオブウォーで強化した範囲の最大	[POE1] 計算画面(内訳)
Avg Fist Of War Boosted AoE	フィストオブウォーで強化した範囲の平均	[POE1] 計算画面(内訳)
(base from main weapon)	(メイン武器の基礎)	[POE1] 計算画面(内訳)
(base from parent main weapon)	(使用者のメイン武器の基礎)	[POE1] 計算画面(内訳)
Crit is overcapped by {} ({} increased Critical Strike Chance)	クリティカル率は、上限を{}超えています(クリティカル率の増加 {} 分)	[POE1] 計算画面(内訳)
Crit Chance is Unexciting:	クリティカル率が「平凡」:	[POE1] 計算画面(内訳)
(uses that can bifurcate)	(二重クリティカルの対象になる使用の割合)	[POE1] 計算画面(内訳)
(effective crit chance)	(実効クリティカル率)	[POE1] 計算画面(内訳)
Cryogenesis Added Damage	クライオジェネシスの追加ダメージ	[POE1] 計算画面(内訳)
You can't deal {} damage	{}ダメージを与えられません	[POE1] 計算画面(内訳)
(refunded every second use)	(2回に1回、戻ります)	[POE1] 計算画面(内訳)
{} base damage: {}	{}の基礎ダメージ: {}	[POE1] 計算画面(内訳)
Total {} damage taken per cast/attack: {} (minions per cast) = {}	{}から受けるダメージの合計(キャスト/アタックごと): {}(キャストごとのミニオンの数) = {}	[POE1] 計算画面(内訳)
Total {} damage taken per cast/attack: {}	{}から受けるダメージの合計(キャスト/アタックごと): {}	[POE1] 計算画面(内訳)
Total {} damage taken per Herald of Thunder Hit: {}	{}から受けるダメージの合計(ヘラルドオブサンダーのヒットごと): {}	[POE1] 計算画面(内訳)
Total {} damage taken per Attack: {}	{}から受けるダメージの合計(アタックごと): {}	[POE1] 計算画面(内訳)
{} base damage: {} (Life) * {} * {} (Avg. Warcry Count) = {}	{}の基礎ダメージ: {}(ライフ) * {} * {}(ウォークライの平均の数) = {}	[POE1] 計算画面(内訳)
{} base damage: {} (Mana Cost) * {} = {}	{}の基礎ダメージ: {}(マナコスト) * {} = {}	[POE1] 計算画面(内訳)
{} (base {} damage) * {} (sustainable trauma) = {} {} damage	{}(基礎の{}ダメージ) * {}(維持できるトラウマ) = {} {}ダメージ	[POE1] 計算画面(内訳)
{} (base {} damage) * {} (current trauma) = {} {} damage	{}(基礎の{}ダメージ) * {}(今のトラウマ) = {} {}ダメージ	[POE1] 計算画面(内訳)
(no Impale Duration)	(串刺しの持続時間なし)	[POE1] 計算画面(内訳)
{} Avg Combined Impact | {} Max Combined Impact	影響の合計: 平均 {} | 最大 {}	[POE1] 計算画面(内訳)
{} total DoT	継続ダメージ合計 {}	[POE1] 計算画面(内訳)
{} Fuses	フューズ {}個	[POE1] 計算画面(内訳)
(focus base cooldown)	(フォーカスの基礎クールダウン)	[POE1] 計算画面(内訳)
(skills are only triggered on activation thus we add focus duration)	(スキルは発動した時だけトリガーされるため、フォーカスの持続時間を足します)	[POE1] 計算画面(内訳)
(effective skill cooldown for trigger purposes)	(トリガーの計算に使うスキルの実効クールダウン)	[POE1] 計算画面(内訳)
{} casts per second (Assuming player uses focus exactly when its cooldown of {}s expires)	毎秒{}回キャスト({}秒のクールダウンが終わった時に、すぐフォーカスを使う想定)	[POE1] 計算画面(内訳)
Cast While Channeling triggers {} every {}s while channeling {}	チャネリング中キャストは、{}を{}秒ごとにトリガーします(チャネリングするスキル: {})	[POE1] 計算画面(内訳)
{} has no base cooldown or cooldown override	{}には、基礎クールダウンも、クールダウンの上書きもありません	[POE1] 計算画面(内訳)
{} has no base cooldown	{}には、基礎クールダウンがありません	[POE1] 計算画面(内訳)
Cast While Channeling had no base cooldown	チャネリング中キャストには、基礎クールダウンがありません	[POE1] 計算画面(内訳)
{} casts per second	{}のキャスト回数(1秒あたり)	[POE1] 計算画面(内訳)
(Trigger bots effectively cause the skill to trigger twice)	(トリガーボットにより、スキルが2回トリガーされます)	[POE1] 計算画面(内訳)
(attached Brands)	(付着したブランドの数)	[POE1] 計算画面(内訳)
(Manaforged threshold multiplier)	(マナフォージのしきい値の倍率)	[POE1] 計算画面(内訳)
(Manaforged trigger threshold)	(マナフォージのトリガーのしきい値)	[POE1] 計算画面(内訳)
(sum of triggered curse and hexblast cast time)	(トリガーされた呪いとヘックスブラストのキャストタイムの合計)	[POE1] 計算画面(内訳)
(extra ICS  of {} would reach next breakpoint)	(クールダウンの回復速度をあと{}増やすと、次の段階になります)	[POE1] 計算画面(内訳)
(extra ICS of {} would reach next breakpoint)	(キャストスピードをあと{}増やすと、次の段階になります)	[POE1] 計算画面(内訳)
(Vixen's trigger cooldown)	(「ヴィクセンの罠」のトリガーのクールダウン)	[POE1] 計算画面(内訳)
(Simulated trigger rate of a curse socketed in Vixen's given {} CD and {} source rate)	(「ヴィクセンの罠」にソケットした呪いのトリガー頻度の見積もり。クールダウン {}、トリガー元の頻度 {})	[POE1] 計算画面(内訳)
(Unseen Strike from The Hidden Blade has no cooldown but is still triggered)	(「隠された刃」の見えざる一撃は、クールダウンがなくても、トリガーされます)	[POE1] 計算画面(内訳)
Shattershard uses duration as pseudo cooldown	「砕けた破片」は、持続時間をクールダウンの代わりに使います	[POE1] 計算画面(内訳)
(Shattershard duration)	(「砕けた破片」の持続時間)	[POE1] 計算画面(内訳)
(Hextoad trigger interval)	(ヘックストードのトリガーの間隔)	[POE1] 計算画面(内訳)
Base flag: {}	基礎のフラグ: {}	[POE1] 計算画面(内訳)
When in slot #{}	ソケット #{} にある時	[POE1] 計算画面(内訳)
Monster Tag: {}	モンスターのタグ: {}	[POE1] 計算画面(内訳)
Reduction from Armour: {}	アーマーによる軽減: {}	[POE1] 計算画面(内訳)
@n UsesWarcryPower	ウォークライパワーの使用	[POE1] 計算画面(内訳)
@n SupportManaMultiplier	サポートのマナ倍率	[POE1] 計算画面(内訳)
@n takenFromRadianceSentinelBeforeYou	自分より先に光輝のセンチネルが受けるダメージ	[POE1] 計算画面(内訳)
@n TotalRadianceSentinelLife	光輝のセンチネルのライフ合計	[POE1] 計算画面(内訳)
@c HaveCarrionGolem	キャリオンゴーレムがいる	[POE1] 計算画面(内訳)
@c ChannellingCyclone	サイクロンをチャネリング中	[POE1] 計算画面(内訳)
@c NonPoisonedOnly	毒状態でない敵だけ	[POE1] 計算画面(内訳)
{} chance to Avoid Elemental Damage from Hits during Soul Gain Prevention	ソウル獲得不能中に{}の確率でヒットから受ける元素ダメージを無効化する	[POE1] ユニークの効果の文
{} chance to gain an Frenzy Charge on Kill	キル時に{}の確率でフレンジーチャージを1個獲得する	[POE1] ユニークの効果の文
{} chance to gain an Power Charge on Kill	キル時に{}の確率でパワーチャージを1個獲得する	[POE1] ユニークの効果の文
{} increased Mine Laying Speed	マイン投擲スピードが{}増加する	[POE1] ユニークの効果の文
{} chance that if you would gain Endurance Charges, you instead gain up to your maximum number of Endurance Charges	プレイヤーがエンデュランスチャージを獲得しようとする時に{}の確率で代わりに最大数のエンデュランスチャージを獲得する	[POE1] ユニークの効果の文
{} increased Critical Strike Chance for Spells	スペルのクリティカル率が{}増加する	[POE1] ユニークの効果の文
{} reduced Reflected Damage taken during Effect	効果時間中に受ける反射ダメージが{}減少する	[POE1] ユニークの効果の文
{} to Weapon Range	武器の攻撃範囲 {}	[POE1] ユニークの効果の文
{} increased Movement Speed for you and nearby Allies	プレイヤーと近くの味方の移動スピードが{}増加する	[POE1] ユニークの効果の文
Action Speed cannot be Slowed below Base Value if you've cast Temporal Chains in the past 10 seconds	過去10秒間にテンポラルチェーンをキャストしていればアクションスピードは基礎値よりも遅くならない	[POE1] ユニークの効果の文
Attack skills can have 1 additional Totem Summoned at a time	アタックスキルのトーテムの最大召喚数 +1	[POE1] ユニークの効果の文
Enemies killed explode dealing {} of their Life as Fire Damage	倒した敵は爆発し、そのライフの{}を火ダメージとして与える	[POE1] ユニークの効果の文
Gain an Endurance Charge every second if you've been Hit Recently	直近ヒットを受けていれば毎秒エンデュランスチャージを1個獲得する	[POE1] ユニークの効果の文
Grants Level {} {} Skill	レベル{} {}スキルを付与する	[POE1] ユニークの効果の文
Grants Level {} {}, which will be used by Shaper Memory	レベル{} {}を付与し、シェイパーの記憶により使用される	[POE1] ユニークの効果の文
Only affects Passives in Small Ring	小リング状の範囲のパッシブにのみ影響する	[POE1] ユニークの効果の文
Projectiles Return to you from final target	投射物は最後の対象からプレイヤーの元に回帰する	[POE1] ユニークの効果の文
Projectiles from Attacks have {} chance to Maim on Hit while you have a Bestial Minion	ベスティアルミニオンがいる時にアタックによる投射物はヒット時に{}の確率で重傷を付与する	[POE1] ユニークの効果の文
Projectiles from Attacks have {} chance to Poison on Hit while you have a Bestial Minion	ベスティアルミニオンがいる時にアタックによる投射物はヒット時に{}の確率で毒を付与する	[POE1] ユニークの効果の文
Projectiles from Attacks have {} chance to inflict Bleeding on Hit while you have a Bestial Minion	ベスティアルミニオンがいる時にアタックによる投射物はヒット時に{}の確率で出血を付与する	[POE1] ユニークの効果の文
Regenerate {} Life over 1 second for each Spell you Cast	スペルをキャストするごとに、1秒間にわたりライフを{}自動回復する	[POE1] ユニークの効果の文
Shock nearby Enemies for {} Seconds when you Focus	フォーカス時に近くの敵に感電を{}秒間付与する	[POE1] ユニークの効果の文
Socketed Gems have {} reduced Mana Reservation Efficiency	ソケットされたジェムのマナリザーブ効率が{}減少する	[POE1] ユニークの効果の文
Socketed Gems have {} reduced Mana Cost	ソケットされたジェムのマナコストが{}減少する	[POE1] ユニークの効果の文
Socketed Lightning Spells deal {} increased Spell Damage if Triggered	ソケットされた雷スペルは、トリガーされた場合スペルダメージが{}増加する	[POE1] ユニークの効果の文
Trigger Socketed Spells when you Focus	フォーカス時にソケットされたスペルをトリガーする	[POE1] ユニークの効果の文
When you Kill a Shocked Enemy, inflict an equivalent Shock on each nearby Enemy	感電状態の敵を倒した時に近くのそれぞれの敵に同量の感電を付与する	[POE1] ユニークの効果の文
Non-Damaging Elemental Ailments you inflict spread to nearby enemies within {} metres	プレイヤーが付与した非ダメージ性元素系状態異常は{}m以内の他の敵に伝染する	[POE1] ユニークの効果の文
1% increased Movement Speed for each Enemy within 6 metres, up to 8%	6m以内の敵1体ごとに移動スピードが1%増加する(最大8%)	[POE1] ユニークの効果の文
1% additional Physical Damage Reduction for each Enemy within 6 metres, up to 8%	6m以内の敵1体ごとに物理ダメージ軽減率 +1%(最大8%)	[POE1] ユニークの効果の文
8% reduced Elemental Damage taken if you haven't been Hit Recently	直近ヒットを受けていなければ受ける元素ダメージが8%減少する	[POE1] ユニークの効果の文
Added Small Passive Skills grant: {}	追加される通常パッシブスキルは付与: {}	[POE1] ユニークの効果の文
While a Unique Enemy is in your Presence, {}	ユニークの敵が付近にいる場合、{}	[POE1] ユニークの効果の文
While a Pinnacle Atlas Boss is in your Presence, {}	アトラスのピナクルボスが付近にいる場合、{}	[POE1] ユニークの効果の文
Requires at least {} adjacent Passive Skills to be allocated	隣接し割り当てられたパッシブスキルが{}個以上であることが必要	[POE1] ユニークの効果の文
Requires that no more than {} adjacent Passive Skills to be allocated	隣接し割り当てられたパッシブスキルが{}個以下であることが必要	[POE1] ユニークの効果の文
Maelstrom Staff	=Maelström Staff	[POE1] 装備の種類と名前
Bound by Destiny	運命の定め	[POE1] アイテムの窓(入手元などの名前)
Graft	グラフト	[POE1] 装備の種類と名前
Tincture	チンキ	[POE1] 装備の種類と名前
Abyss	アビス	[POE1] 装備の種類と名前
Cluster	クラスター	[POE1] 装備の種類と名前
Hybrid	ハイブリッド	[POE1] 装備の種類と名前
Rune Dagger	ルーンの短剣	[POE1] 装備の種類と名前
Thrusting	刺突	[POE1] 装備の種類と名前
Utility	ユーティリティ	[POE1] 装備の種類と名前
Cluster Jewel	クラスタージュエル	[POE1] 装備の種類と名前
Abyss Jewel	アビスジュエル	[POE1] 装備の種類と名前
All Relics	全てのレリック	[POE1] 装備の種類と名前
Aura Effect (Legacy)	オーラの効果(レガシー)	[POE1] 装備の種類と名前
Curse Effect (Legacy)	呪いの効果(レガシー)	[POE1] 装備の種類と名前
Shaper	シェイパー	[POE1] 装備の種類と名前
Elder	エルダー	[POE1] 装備の種類と名前
Hunter	ハンター	[POE1] 装備の種類と名前
Redeemer	レディーマー	[POE1] 装備の種類と名前
Crusader	クルセイダー	[POE1] 装備の種類と名前
Warlord	ウォーロード	[POE1] 装備の種類と名前
Wickerman	ウィッカーマン	[POE1] 装備の種類と名前
Breachlord Bloodline	ブリーチロードのブラッドライン	[POE1] 装備の種類と名前
Delirious Bloodline	デリリウムのブラッドライン	[POE1] 装備の種類と名前
Saresh Bloodline	サレシュのブラッドライン	[POE1] 装備の種類と名前
{} (Fire/Cold)	{}(火/冷気)	[POE1] 装備の種類と名前
{} (Fire/Lightning)	{}(火/雷)	[POE1] 装備の種類と名前
{} (Cold/Lightning)	{}(冷気/雷)	[POE1] 装備の種類と名前
{} (Cold-To-Fire)	{}(冷気→火)	[POE1] 装備の種類と名前
{} (Cold-To-Lightning)	{}(冷気→雷)	[POE1] 装備の種類と名前
{} (Fire-To-Cold)	{}(火→冷気)	[POE1] 装備の種類と名前
{} (Fire-To-Lightning)	{}(火→雷)	[POE1] 装備の種類と名前
{} (Lightning-To-Cold)	{}(雷→冷気)	[POE1] 装備の種類と名前
{} (Lightning-To-Fire)	{}(雷→火)	[POE1] 装備の種類と名前
Flask effect duration: {}s	フラスコの効果の持続時間: {}秒	[POE1] 装備の窓
Charges generated on Ward Break: {}	ワードが壊れた時に得るチャージ: {}	[POE1] 装備の窓
Tincture effect modifier: {}	チンキの効果の補正: {}	[POE1] 装備の窓
Mana Burn Inflicted Every Second: {}	1秒あたりに付与するマナ燃焼: {}	[POE1] 装備の窓
Chance to not inflict Mana Burn: {}	マナ燃焼を付与しない確率: {}	[POE1] 装備の窓
Tincture Cooldown when deactivated: {} seconds	チンキを止めた時のクールダウン: {}秒	[POE1] 装備の窓
Tip: Hold Shift to display a tooltip for the granted skill	ヒント: Shift キーを押すと、付与されるスキルの説明を表示します	[POE1] 装備の窓
Tip: Hold Shift to display a tooltip for the granted skills	ヒント: Shift キーを押すと、付与されるスキルの説明を表示します	[POE1] 装備の窓
an Abyssal Socket	アビスソケット	[POE1] 装備の窓
Tip: Right click to edit the attribute for this node	ヒント: 右クリックすると、このノードの能力値を変更できます	[POE1] ツリー画面
Tip: Right click to edit the tattoo for this node	ヒント: 右クリックすると、このノードのタトゥーを変更できます	[POE1] ツリー画面
DPS power: {}   Defence power: {}	DPS の強さ: {}   防御の強さ: {}	[POE1] ツリー画面
{} Passive node to be refunded.	払い戻すパッシブノード: {}	[POE1] ツリー画面
{} Passive nodes to be refunded.	払い戻すパッシブノード: {}	[POE1] ツリー画面
{} Ascendancy node to be refunded.	払い戻すアセンダンシーノード: {}	[POE1] ツリー画面
{} Ascendancy nodes to be refunded.	払い戻すアセンダンシーノード: {}	[POE1] ツリー画面
Points used: {}	使用したポイント: {}	[POE1] ツリー画面
Jewel sockets: {}	ジュエルソケット: {}	[POE1] ツリー画面
It will be socketed into {}.	装着するソケット: {}	[POE1] ツリー画面
That jewel socket is not allocated, so the jewel will only be added to your items.	このジュエルソケットは割り当てていないため、ジュエルは、アイテムに追加するだけになります。	[POE1] ツリー画面
By default, this tool only searches for 4 or 10 (depending on conqueror) seeds at once to preserve sorting.	初期設定では、並べ替えの順を保つため、一度に4個または10個(征服者によって違います)の番号だけを検索します。	[POE1] ツリー画面
This option searches up to 180 or 60 seeds at once if you don't care about the sorting.	この設定にすると、並べ替えの順は保たれませんが、一度に最大180個または60個の番号を検索します。	[POE1] ツリー画面
Convert will replace all trees that are not Version {}.	「変換」を押すと、Version {} ではない全てのツリーを置き換えます。	[POE1] ツリー画面
This action cannot be undone.	この操作は元に戻せません。	[POE1] ツリー画面
Invalid tree link (unrecognised format).	ツリーのリンクが正しくありません(形式が分かりません)。	[POE1] ツリー画面
Invalid tree link (unrecognised format)	ツリーのリンクが正しくありません(形式が分かりません)	[POE1] ツリー画面
Invalid tree version found in link.	リンクの中のツリーの Version が正しくありません。	[POE1] ツリー画面
Invalid tree link (unknown version number '{}')	ツリーのリンクが正しくありません(分からない Version の番号「{}」)	[POE1] ツリー画面
Invalid tree link (bad class ID '{}')	ツリーのリンクが正しくありません(クラスの番号「{}」)	[POE1] ツリー画面
Failed to resolve PoEURL link	PoEURL のリンクを読み込めませんでした	[POE1] ツリー画面
{} is not supported yet	{}には、まだ対応していません	[POE1] スキル画面
You're doing that too fast. Please wait ({})	操作が早すぎます。お待ちください({})	[POE1] 読み込み/書き出し画面
Delete all equipped jewels when importing.	読み込む時に、装備しているジュエルを全て削除します。	[POE1] 読み込み/書き出し画面
Questpoints: {}	クエストのポイント: {}	[POE1] 上の帯
Could not decode static trade data	トレードのデータを読み取れませんでした	[POE1] トレードの窓
Malformed CX API response	通貨取引所の応答の形が正しくありません	[POE1] トレードの窓
Failed to process CX response	通貨取引所の応答を処理できませんでした	[POE1] トレードの窓
Currency rates unavailable. Falling back to Stat Value sort.	通貨の相場を取得できないため、性能の値で並べ替えます。	[POE1] トレードの窓
Allocating {} will give You:	{}を割り当てた場合:	[POE1] トレードの窓
No matching modifiers found	一致するモッドがありません	[POE1] トレードの窓
Crafted mod	クラフトのモッド	[POE1] トレードの窓
Item mod	アイテムのモッド	[POE1] トレードの窓
Veiled mod	ヴェールのモッド	[POE1] トレードの窓
Cannot read file.	ファイルを読み取れません。	[POE1] 設定画面
Make sure {*} is running then restart {*} and try again.	{}が動いているかを確かめ、{}を起動し直してから、もう一度操作してください。	[POE1] 設定画面
your cloud provider	クラウドのソフト	[POE1] 設定画面
User settings path cannot be loaded: {*}	設定の保存先を読み込めません: {}	[POE1] 設定画面
If this location is managed by OneDrive, navigate to that folder and manually try	保存先が OneDrive の中にある時は、そのフォルダを開き、	[POE1] 設定画面
to open Settings.xml in a text editor before re-opening Path of Building	Settings.xml をメモ帳などで開けるかを確かめてから、Path of Building を起動し直してください	[POE1] 設定画面
Otherwise, specify a new location for your Settings.xml:	開けない時は、Settings.xml の新しい保存先を指定してください:	[POE1] 設定画面
{} Blades	ブレード {}本	[POE1] スキルの部分
Unimproved	強化なし	[POE1] スキルの部分
{} Improvement	強化 {}回	[POE1] スキルの部分
{} Improvements	強化 {}回	[POE1] スキルの部分
1 Orb Tick	オーブの跳躍 1回	[POE1] スキルの部分
1 Wave	波動 1つ	[POE1] スキルの部分
2 Overlapping Waves	重なった波動 2つ	[POE1] スキルの部分
1 charge	1回分	[POE1] スキルの部分
Wait for max charges	最大の回数まで待つ	[POE1] スキルの部分
Aftershock	余震	[POE1] スキルの部分
All Bolts Hitting	全ての稲妻がヒット	[POE1] スキルの部分
Half Bolts Hitting	半分の稲妻がヒット	[POE1] スキルの部分
All Bolts in Range	範囲内の全ての稲妻	[POE1] スキルの部分
One Bolt	稲妻 1本	[POE1] スキルの部分
All Flasks	全てのフラスコ	[POE1] スキルの部分
No Flask	フラスコなし	[POE1] スキルの部分
No Flasks	フラスコなし	[POE1] スキルの部分
Ruby	ルビー	[POE1] スキルの部分
Sapphire	サファイア	[POE1] スキルの部分
Topaz	トパーズ	[POE1] スキルの部分
Sapphire + Ruby	サファイア + ルビー	[POE1] スキルの部分
Sapphire + Topaz	サファイア + トパーズ	[POE1] スキルの部分
Topaz + Ruby	トパーズ + ルビー	[POE1] スキルの部分
All Primary Projectiles	全ての主な投射物	[POE1] スキルの部分
All Projectiles	全ての投射物	[POE1] スキルの部分
All Projectiles Hit	全ての投射物がヒット	[POE1] スキルの部分
Single Projectile	投射物 1つ	[POE1] スキルの部分
Single Projectile Hit	投射物が1つヒット	[POE1] スキルの部分
Combined Average Projectiles	平均の数の投射物の合計	[POE1] スキルの部分
All explosions hitting	全ての爆発がヒット	[POE1] スキルの部分
Average explosions hitting	平均の数の爆発がヒット	[POE1] スキルの部分
One explosion hitting	爆発が1回ヒット	[POE1] スキルの部分
All waves hitting	全ての衝撃波がヒット	[POE1] スキルの部分
Average waves hitting configured size enemy	設定した大きさの敵に、平均の数の衝撃波がヒット	[POE1] スキルの部分
One wave hitting	衝撃波が1回ヒット	[POE1] スキルの部分
Average active traps, all waves	平均の数のトラップ、全ての衝撃波	[POE1] スキルの部分
Average active traps, average waves	平均の数のトラップ、平均の数の衝撃波	[POE1] スキルの部分
Average active traps, one wave	平均の数のトラップ、衝撃波1回	[POE1] スキルの部分
Average # traps (bad placement)	平均の数のトラップ(悪い位置)	[POE1] スキルの部分
Average # traps (good placement)	平均の数のトラップ(良い位置)	[POE1] スキルの部分
One trap (bad placement)	トラップ 1つ(悪い位置)	[POE1] スキルの部分
One trap (good placement)	トラップ 1つ(良い位置)	[POE1] スキルの部分
AoE Explosion	範囲の爆発	[POE1] スキルの部分
Area Hit	範囲のヒット	[POE1] スキルの部分
Autopulse (Frozen & Shocked)	定期的なパルス(凍結と感電)	[POE1] スキルの部分
Autopulse (Frozen)	定期的なパルス(凍結)	[POE1] スキルの部分
Autopulse (Shocked)	定期的なパルス(感電)	[POE1] スキルの部分
Cast (Frozen & Shocked)	キャスト(凍結と感電)	[POE1] スキルの部分
Cast (Frozen)	キャスト(凍結)	[POE1] スキルの部分
Cast (Shocked)	キャスト(感電)	[POE1] スキルの部分
Cast (No Ailment)	キャスト(状態異常なし)	[POE1] スキルの部分
Average Balls Hitting	平均の数の玉がヒット	[POE1] スキルの部分
Average Balls (5th attack)	平均の数の玉(5回目のアタック)	[POE1] スキルの部分
Total Weighted Ball Average	玉の加重平均の合計	[POE1] スキルの部分
Magma Balls	マグマの玉	[POE1] スキルの部分
Magma Balls (5th attack)	マグマの玉(5回目のアタック)	[POE1] スキルの部分
Average DPS	平均 DPS	[POE1] スキルの部分
Average Of All Sources	全ての発生源の平均	[POE1] スキルの部分
Beam	ビーム	[POE1] スキルの部分
Beams	ビーム	[POE1] スキルの部分
Beam Implosion	ビームの爆縮	[POE1] スキルの部分
Blade Hits Per Cast	キャストごとのブレードのヒット数	[POE1] スキルの部分
Blade Hits Per Sec	毎秒のブレードのヒット数	[POE1] スキルの部分
Both Waves	両方の波動	[POE1] スキルの部分
Both slashes	両方の斬撃	[POE1] スキルの部分
One slash	斬撃 1回	[POE1] スキルの部分
Cast on Player	プレイヤーにキャスト	[POE1] スキルの部分
Cast on Skeleton	スケルトンにキャスト	[POE1] スキルの部分
Max Ruin	最大の破滅	[POE1] スキルの部分
Channel & Release	チャネリングと解放	[POE1] スキルの部分
Channelling, Max Stages	チャネリング、最大のステージ	[POE1] スキルの部分
Channelling, No Stages	チャネリング、ステージなし	[POE1] スキルの部分
Release	解放	[POE1] スキルの部分
Cold AoE	冷気の範囲ダメージ	[POE1] スキルの部分
Cold Attack	冷気のアタック	[POE1] スキルの部分
Cold hit	冷気のヒット	[POE1] スキルの部分
Fire AoE	火の範囲ダメージ	[POE1] スキルの部分
Fire Attack	火のアタック	[POE1] スキルの部分
Fire hit	火のヒット	[POE1] スキルの部分
Lightning AoE	雷の範囲ダメージ	[POE1] スキルの部分
Lightning Attack	雷のアタック	[POE1] スキルの部分
Lightning hit	雷のヒット	[POE1] スキルの部分
Fire explosion	炎の爆発	[POE1] スキルの部分
Icy wave	氷の波動	[POE1] スキルの部分
Lightning bolt	稲妻の放電	[POE1] スキルの部分
Cone	扇形の範囲	[POE1] スキルの部分
Cone AoE	扇形の範囲ダメージ	[POE1] スキルの部分
Convert to cold	冷気に変換	[POE1] スキルの部分
Convert to fire	火に変換	[POE1] スキルの部分
Convert to lightning	雷に変換	[POE1] スキルの部分
Corpse Explosion	死体の爆発	[POE1] スキルの部分
Debuff Explosion - 1 Stack	デバフの爆発(1スタック)	[POE1] スキルの部分
Debuff Explosion - 6 Stacks	デバフの爆発(6スタック)	[POE1] スキルの部分
Energy Pulse	エネルギーのパルス	[POE1] スキルの部分
Max Pulse per Brand	ブランドごとの最大のパルス	[POE1] スキルの部分
Explosion	爆発	[POE1] スキルの部分
Explosions	爆発	[POE1] スキルの部分
Explosion (# of fuses)	爆発(フューズの数)	[POE1] スキルの部分
Explosion (Maximum Sustainable Fuses)	爆発(維持できる最大のフューズ数)	[POE1] スキルの部分
Initial Bursts	最初のつらら	[POE1] スキルの部分
Final Burst	最後のつらら	[POE1] スキルの部分
First Wave Area	最初の波動の範囲	[POE1] スキルの部分
Final Wave Area	最後の波動の範囲	[POE1] スキルの部分
First Form, 1 Projectile	第1形態、投射物 1つ	[POE1] スキルの部分
First Form, All Projectiles	第1形態、全ての投射物	[POE1] スキルの部分
Second Form, 1 Projectile	第2形態、投射物 1つ	[POE1] スキルの部分
Second Form, All Projectiles	第2形態、全ての投射物	[POE1] スキルの部分
Holy Hammer	ホーリーハンマー	[POE1] スキルの部分
First Hammer	最初のハンマー	[POE1] スキルの部分
Other Hammers	2つ目以降のハンマー	[POE1] スキルの部分
First Hit	1回目のヒット	[POE1] スキルの部分
Second Hit	2回目のヒット	[POE1] スキルの部分
Third Hit	3回目のヒット	[POE1] スキルの部分
First Impact	最初の着弾	[POE1] スキルの部分
Subsequent Impacts	2回目以降の着弾	[POE1] スキルの部分
Initial hit	最初のヒット	[POE1] スキルの部分
Initial impact	最初の衝撃	[POE1] スキルの部分
Ground DoT	地面の継続ダメージ	[POE1] スキルの部分
Ground Fissure	地面の亀裂	[POE1] スキルの部分
Icy blades	氷の刃	[POE1] スキルの部分
Maim Shockwave	重傷の衝撃波	[POE1] スキルの部分
Shockwave Repeat	繰り返しの衝撃波	[POE1] スキルの部分
Shockwaves	衝撃波	[POE1] スキルの部分
Manual Stacks	スタック数を指定	[POE1] スキルの部分
Manual Stages	ステージ数を指定	[POE1] スキルの部分
Maximum Stages	最大のステージ	[POE1] スキルの部分
Maximum Sustainable Stacks	維持できる最大のスタック	[POE1] スキルの部分
Max Channelled Orbs	最大の数のオーブ	[POE1] スキルの部分
Max Duration Explode	最大の持続時間で爆発	[POE1] スキルの部分
Maximum Hits	最大のヒット数	[POE1] スキルの部分
Melee hit	近接のヒット	[POE1] スキルの部分
Minion Explosion	ミニオンの爆発	[POE1] スキルの部分
Self Explosion	自分の爆発	[POE1] スキルの部分
Multi Target	複数の対象	[POE1] スキルの部分
Single Target	対象 1体	[POE1] スキルの部分
Normal pulse	通常のパルス	[POE1] スキルの部分
Stronger pulse	強いパルス	[POE1] スキルの部分
Pulse	パルス	[POE1] スキルの部分
Outgoing Projectile	飛んで行く投射物	[POE1] スキルの部分
Returning Projectile	戻って来る投射物	[POE1] スキルの部分
Primary Debuff	主なデバフ	[POE1] スキルの部分
Secondary Debuff	副次的デバフ	[POE1] スキルの部分
Rage Storm	憤怒の嵐	[POE1] スキルの部分
Ring + Nova	リング + ノヴァ	[POE1] スキルの部分
Self Cast	自己キャスト	[POE1] スキルの部分
Spike	スパイク	[POE1] スキルの部分
Storm Explosion	嵐の爆発	[POE1] スキルの部分
Target	対象	[POE1] スキルの部分
Thorn Arrows	棘の矢	[POE1] スキルの部分
Wave	波動	[POE1] スキルの部分
Add Accuracy	命中力を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Ailment Duration	状態異常の持続時間を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Ailment Effect	状態異常の効果を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Alchemists Genius	錬金術師の天才を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Armour	アーマーを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Aura Effect	オーラの効果を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Blind	盲目を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Burning Damage	燃焼ダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Cold Resistance	冷気耐性を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Damage From Crits	クリティカルの追加ダメージの減少を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Double Damage	ダブルダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Elemental Damage	元素ダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Endurance Charge On Kill	キル時のエンデュランスチャージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Evasion	回避力を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Faster Ignite	発火の速さを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Faster Poison	毒の速さを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Fire Resistance	火耐性を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Flask Charges	フラスコチャージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Fortify Effect	堅牢化を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Frenzy Charge On Kill	キル時のフレンジーチャージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Global Crit Chance	クリティカル率を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Intimidate	威嚇を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Leech	リーチを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Life	ライフを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Life Regen	ライフ自動回復を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Melee Crit Chance	近接クリティカル率を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Melee Crit Multi	近接クリティカル倍率を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Melee Damage	近接ダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Minion Damage	ミニオンのダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Minion Movement Speed	ミニオンの移動スピードを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Onslaught	猛攻を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Percent Dexterity	器用さの増加を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Percent Strength	筋力の増加を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Physical Added As Cold	物理の追加冷気ダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Physical Added As Fire	物理の追加火ダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Physical Damage	物理ダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Poison Damage	毒ダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Projectile Damage	投射物ダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Rage On Melee Hit	近接ヒット時の憤怒を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Reduced Stun Threshold	スタンしきい値の減少を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Speed	アタックスピードとキャストスピードを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Stun Avoid	スタン無効化を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Stun Duration	スタンの持続時間を追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Totem Damage	トーテムのダメージを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Totem Placement Speed	トーテム設置スピードを追加	[POE1] タイムレスジュエルの窓(追加される効果)
Add Warcry Buff Effect	ウォークライのバフの効果を追加	[POE1] タイムレスジュエルの窓(追加される効果)
All Attributes	全ての能力値	[POE1] タイムレスジュエルの窓(追加される効果)
Area Of Effect	効果範囲	[POE1] タイムレスジュエルの窓(追加される効果)
Attack Block	アタックブロック	[POE1] タイムレスジュエルの窓(追加される効果)
Attack Block if Hit Recently	直近ヒットを受けていればアタックブロック	[POE1] タイムレスジュエルの窓(追加される効果)
Attack Dodge	アタックドッジ	[POE1] タイムレスジュエルの窓(追加される効果)
Attack Speed if Crit Recently	直近クリティカルを与えていればアタックスピード	[POE1] タイムレスジュエルの窓(追加される効果)
Bleed Avoid	出血無効化	[POE1] タイムレスジュエルの窓(追加される効果)
Blind chance with Attacks	アタックで盲目を付与する確率	[POE1] タイムレスジュエルの窓(追加される効果)
Cast Speed if Crit Recently	直近クリティカルを与えていればキャストスピード	[POE1] タイムレスジュエルの窓(追加される効果)
Cast Speed if a Minion was Killed Recently	直近ミニオンが倒されていればキャストスピード	[POE1] タイムレスジュエルの窓(追加される効果)
Chance To Freeze	凍結の確率	[POE1] タイムレスジュエルの窓(追加される効果)
Chance To Ignite	発火の確率	[POE1] タイムレスジュエルの窓(追加される効果)
Chance To Shock	感電の確率	[POE1] タイムレスジュエルの窓(追加される効果)
Critical Strike Chance if Not Crit Recently	直近クリティカルを与えていなければクリティカル率	[POE1] タイムレスジュエルの窓(追加される効果)
Critical Strike Multiplier if Killed Recently	直近敵を倒していればクリティカル倍率	[POE1] タイムレスジュエルの窓(追加される効果)
Damage Recoup as Mana	受けたダメージをマナとして回収	[POE1] タイムレスジュエルの窓(追加される効果)
Damage if Killed Recently	直近敵を倒していればダメージ	[POE1] タイムレスジュエルの窓(追加される効果)
Damage over Time Taken by Maimed Enemies	重傷状態の敵が受ける継続ダメージ	[POE1] タイムレスジュエルの窓(追加される効果)
Damage over Time while Dual Wielding	二刀流時の継続ダメージ	[POE1] タイムレスジュエルの窓(追加される効果)
Damage over Time while Holding a Shield	盾装備時の継続ダメージ	[POE1] タイムレスジュエルの窓(追加される効果)
Damage over Time with a Two Handed Weapon	両手武器装備時の継続ダメージ	[POE1] タイムレスジュエルの窓(追加される効果)
Elemental Penetration if Not Killed Recently	直近敵を倒していなければ元素耐性貫通	[POE1] タイムレスジュエルの窓(追加される効果)
Evasion Rating while Moving	移動中の回避力	[POE1] タイムレスジュエルの窓(追加される効果)
Freeze Avoid	凍結無効化	[POE1] タイムレスジュエルの窓(追加される効果)
Hinder chance with Spells	スペルで妨害を付与する確率	[POE1] タイムレスジュエルの窓(追加される効果)
Ignite Avoid	発火無効化	[POE1] タイムレスジュエルの窓(追加される効果)
Life Regeneration while Moving	移動中のライフ自動回復	[POE1] タイムレスジュエルの窓(追加される効果)
Mana Regeneration while Moving	移動中のマナ自動回復	[POE1] タイムレスジュエルの窓(追加される効果)
Minion Attack and Cast Speed if Killed Recently	直近敵を倒していればミニオンのアタックとキャストスピード	[POE1] タイムレスジュエルの窓(追加される効果)
Minion Damage if a Minion Skill was Used Recently	直近ミニオンスキルを使っていればミニオンのダメージ	[POE1] タイムレスジュエルの窓(追加される効果)
Movement Speed if Not Hit Recently	直近ヒットを受けていなければ移動スピード	[POE1] タイムレスジュエルの窓(追加される効果)
Phasing on Kill	キル時の透明化	[POE1] タイムレスジュエルの窓(追加される効果)
Physical Damage Reduction if not Hit Recently	直近ヒットを受けていなければ物理ダメージ軽減率	[POE1] タイムレスジュエルの窓(追加される効果)
Poison Avoid	毒無効化	[POE1] タイムレスジュエルの窓(追加される効果)
Reduced Critical Strike Chance for Blinded Enemies	盲目状態の敵のクリティカル率の減少	[POE1] タイムレスジュエルの窓(追加される効果)
Reduced Curse Effect on Consecrated Ground	神聖領域にいる時に受ける呪いの効果の減少	[POE1] タイムレスジュエルの窓(追加される効果)
Reduced Life Regeneration for Hindered Enemies	妨害状態の敵のライフ自動回復の減少	[POE1] タイムレスジュエルの窓(追加される効果)
Reduced Resistances for Withered Enemies	衰弱状態の敵の耐性の減少	[POE1] タイムレスジュエルの窓(追加される効果)
Shock Avoid	感電無効化	[POE1] タイムレスジュエルの窓(追加される効果)
Spell Block if Hit Recently	直近ヒットを受けていればスペルブロック	[POE1] タイムレスジュエルの窓(追加される効果)
Spell Dodge	スペルドッジ	[POE1] タイムレスジュエルの窓(追加される効果)
Stun Avoid	スタン無効化	[POE1] タイムレスジュエルの窓(追加される効果)
Stun Duration against Intimidated Enemies	威嚇状態の敵へのスタンの持続時間	[POE1] タイムレスジュエルの窓(追加される効果)
Taunt chance with Attacks	アタックで挑発する確率	[POE1] タイムレスジュエルの窓(追加される効果)
+5 Chaos Staff	スタッフ(混沌ジェム +5)	[POE12] アイテム画面(レアのひな形)
+5 Cold Staff	スタッフ(冷気ジェム +5)	[POE12] アイテム画面(レアのひな形)
+5 Fire Staff	スタッフ(火ジェム +5)	[POE12] アイテム画面(レアのひな形)
+5 Lightning Staff	スタッフ(雷ジェム +5)	[POE12] アイテム画面(レアのひな形)
+5 Physical Staff	スタッフ(物理ジェム +5)	[POE12] アイテム画面(レアのひな形)
+Chaos Shield	盾(混沌ジェム +)	[POE12] アイテム画面(レアのひな形)
+Cold Shield	盾(冷気ジェム +)	[POE12] アイテム画面(レアのひな形)
+Fire Shield	盾(火ジェム +)	[POE12] アイテム画面(レアのひな形)
+Lightning Shield	盾(雷ジェム +)	[POE12] アイテム画面(レアのひな形)
+Minion Shield	盾(ミニオンジェム +)	[POE12] アイテム画面(レアのひな形)
+Physical Shield	盾(物理ジェム +)	[POE12] アイテム画面(レアのひな形)
Additional Curse Hunter Chest	鎧(呪い +1・ハンター)	[POE12] アイテム画面(レアのひな形)
Armour Boots	靴(アーマー)	[POE12] アイテム画面(レアのひな形)
Armour Chest	鎧(アーマー)	[POE12] アイテム画面(レアのひな形)
Armour Gloves	手袋(アーマー)	[POE12] アイテム画面(レアのひな形)
Armour Helmet	兜(アーマー)	[POE12] アイテム画面(レアのひな形)
Armour Shield	盾(アーマー)	[POE12] アイテム画面(レアのひな形)
Armour/Energy Shield Boots	靴(アーマー/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Armour/Energy Shield Chest	鎧(アーマー/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Armour/Energy Shield Gloves	手袋(アーマー/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Armour/Energy Shield Helmet	兜(アーマー/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Armour/Energy Shield Shield	盾(アーマー/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Armour/Evasion Boots	靴(アーマー/回避力)	[POE12] アイテム画面(レアのひな形)
Armour/Evasion Chest	鎧(アーマー/回避力)	[POE12] アイテム画面(レアのひな形)
Armour/Evasion Gloves	手袋(アーマー/回避力)	[POE12] アイテム画面(レアのひな形)
Armour/Evasion Helmet	兜(アーマー/回避力)	[POE12] アイテム画面(レアのひな形)
Armour/Evasion Shield	盾(アーマー/回避力)	[POE12] アイテム画面(レアのひな形)
Chaos Resistance Ring	指輪(混沌耐性)	[POE12] アイテム画面(レアのひな形)
Elemental 1H Axe	片手斧(元素)	[POE12] アイテム画面(レアのひな形)
Elemental 1H Mace	片手メイス(元素)	[POE12] アイテム画面(レアのひな形)
Elemental 1H Sword	片手剣(元素)	[POE12] アイテム画面(レアのひな形)
Elemental 2H Axe	両手斧(元素)	[POE12] アイテム画面(レアのひな形)
Elemental 2H Mace	両手メイス(元素)	[POE12] アイテム画面(レアのひな形)
Elemental 2H Sword	両手剣(元素)	[POE12] アイテム画面(レアのひな形)
Elemental Bow	弓(元素)	[POE12] アイテム画面(レアのひな形)
Elemental Claw	鉤爪(元素)	[POE12] アイテム画面(レアのひな形)
Elemental Dagger	短剣(元素)	[POE12] アイテム画面(レアのひな形)
Elemental Sceptre	セプター(元素)	[POE12] アイテム画面(レアのひな形)
Elemental Staff	スタッフ(元素)	[POE12] アイテム画面(レアのひな形)
Elemental Wand	ワンド(元素)	[POE12] アイテム画面(レアのひな形)
Energy Shield Amulet	アミュレット(エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Energy Shield Belt	ベルト(エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Energy Shield Boots	靴(エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Energy Shield Chest	鎧(エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Energy Shield Gloves	手袋(エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Energy Shield Helmet	兜(エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Energy Shield Ring	指輪(エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Energy Shield Shield	盾(エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Evasion Boots	靴(回避力)	[POE12] アイテム画面(レアのひな形)
Evasion Chest	鎧(回避力)	[POE12] アイテム画面(レアのひな形)
Evasion Gloves	手袋(回避力)	[POE12] アイテム画面(レアのひな形)
Evasion Helmet	兜(回避力)	[POE12] アイテム画面(レアのひな形)
Evasion Shield	盾(回避力)	[POE12] アイテム画面(レアのひな形)
Evasion/Energy Shield Boots	靴(回避力/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Evasion/Energy Shield Chest	鎧(回避力/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Evasion/Energy Shield Gloves	手袋(回避力/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Evasion/Energy Shield Helmet	兜(回避力/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Evasion/Energy Shield Shield	盾(回避力/エナジーシールド)	[POE12] アイテム画面(レアのひな形)
Fire Bow	弓(火)	[POE12] アイテム画面(レアのひな形)
Flask Belt	ベルト(フラスコ)	[POE12] アイテム画面(レアのひな形)
Influence Amulet	アミュレット(影響)	[POE12] アイテム画面(レアのひな形)
Life Ring	指輪(ライフ)	[POE12] アイテム画面(レアのひな形)
Mana Amulet	アミュレット(マナ)	[POE12] アイテム画面(レアのひな形)
Mana Ring	指輪(マナ)	[POE12] アイテム画面(レアのひな形)
Minion Helm	兜(ミニオン)	[POE12] アイテム画面(レアのひな形)
Physical 1H Axe	片手斧(物理)	[POE12] アイテム画面(レアのひな形)
Physical 1H Mace	片手メイス(物理)	[POE12] アイテム画面(レアのひな形)
Physical 1H Sword	片手剣(物理)	[POE12] アイテム画面(レアのひな形)
Physical 2H Axe	両手斧(物理)	[POE12] アイテム画面(レアのひな形)
Physical 2H Mace	両手メイス(物理)	[POE12] アイテム画面(レアのひな形)
Physical 2H Sword	両手剣(物理)	[POE12] アイテム画面(レアのひな形)
Physical Bow	弓(物理)	[POE12] アイテム画面(レアのひな形)
Physical Claw	鉤爪(物理)	[POE12] アイテム画面(レアのひな形)
Physical Dagger	短剣(物理)	[POE12] アイテム画面(レアのひな形)
Physical Sceptre	セプター(物理)	[POE12] アイテム画面(レアのひな形)
Physical Staff	スタッフ(物理)	[POE12] アイテム画面(レアのひな形)
Physical Wand	ワンド(物理)	[POE12] アイテム画面(レアのひな形)
Resistance Ring	指輪(耐性)	[POE12] アイテム画面(レアのひな形)
Shaper Gain On Block Shield	盾(ブロック時獲得・シェイパー)	[POE12] アイテム画面(レアのひな形)
Spell Dagger	短剣(スペル)	[POE12] アイテム画面(レアのひな形)
Spell Sceptre	セプター(スペル)	[POE12] アイテム画面(レアのひな形)
Spell Staff	スタッフ(スペル)	[POE12] アイテム画面(レアのひな形)
Spell Wand	ワンド(スペル)	[POE12] アイテム画面(レアのひな形)
Synthesised Charge Ring	指輪(チャージ・シンセシス)	[POE12] アイテム画面(レアのひな形)
Synthesised Curse Ring	指輪(呪い・シンセシス)	[POE12] アイテム画面(レアのひな形)
Vagan Dagger	短剣(ヴェイガン)	[POE12] アイテム画面(レアのひな形)
Ward Boots	靴(ワード)	[POE12] アイテム画面(レアのひな形)
Ward Gloves	手袋(ワード)	[POE12] アイテム画面(レアのひな形)
Ward Helmet	兜(ワード)	[POE12] アイテム画面(レアのひな形)
Absolution Cascade	アブソリューションカスケード	[POE1] スキル画面(モンスターの技の名前)
AoE Blast	範囲ブラスト	[POE1] スキル画面(モンスターの技の名前)
AoE Slam	範囲スラム	[POE1] スキル画面(モンスターの技の名前)
Arena Master's Presence	アリーナマスターの存在感	[POE1] スキル画面(モンスターの技の名前)
Arrow Shotgun	矢の散弾	[POE1] スキル画面(モンスターの技の名前)
Basic Attack	基本のアタック	[POE1] スキル画面(モンスターの技の名前)
Beam Blast	ビームの爆発	[POE1] スキル画面(モンスターの技の名前)
Beam Nuke	強力なビーム	[POE1] スキル画面(モンスターの技の名前)
Beam Sweep	ビームの薙ぎ払い	[POE1] スキル画面(モンスターの技の名前)
Big Circle	大きな円	[POE1] スキル画面(モンスターの技の名前)
Small Circle	小さな円	[POE1] スキル画面(モンスターの技の名前)
Rectangle	長方形	[POE1] スキル画面(モンスターの技の名前)
Blood Orb Explosion	血のオーブの爆発	[POE1] スキル画面(モンスターの技の名前)
Blood Projectile	血の投射物	[POE1] スキル画面(モンスターの技の名前)
Blood Spray	血しぶき	[POE1] スキル画面(モンスターの技の名前)
Blue Flame	青い炎	[POE1] スキル画面(モンスターの技の名前)
Bombs	爆弾	[POE1] スキル画面(モンスターの技の名前)
Breach Arc	ブリーチの電弧	[POE1] スキル画面(モンスターの技の名前)
Breach Lightning Orbs Commander	ブリーチの雷のオーブ(指揮官)	[POE1] スキル画面(モンスターの技の名前)
Breach Lightning Whip	ブリーチの雷の鞭	[POE1] スキル画面(モンスターの技の名前)
Breach Team Warp	ブリーチのワープ	[POE1] スキル画面(モンスターの技の名前)
Burning Aura	燃焼オーラ	[POE1] スキル画面(モンスターの技の名前)
Cannonball	砲弾	[POE1] スキル画面(モンスターの技の名前)
Cascade	カスケード	[POE1] スキル画面(モンスターの技の名前)
Caustic Bomb	腐食の爆弾	[POE1] スキル画面(モンスターの技の名前)
Chaos Aura	混沌オーラ	[POE1] スキル画面(モンスターの技の名前)
Chaos Ball	混沌の玉	[POE1] スキル画面(モンスターの技の名前)
Chaos Fireball	混沌のファイヤーボール	[POE1] スキル画面(モンスターの技の名前)
Chaos Projectile	混沌の投射物	[POE1] スキル画面(モンスターの技の名前)
Chaos Screech	混沌の金切り声	[POE1] スキル画面(モンスターの技の名前)
Chaos Spikes	混沌のスパイク	[POE1] スキル画面(モンスターの技の名前)
Charge	突進	[POE1] スキル画面(モンスターの技の名前)
Chilling Breath	冷却の息	[POE1] スキル画面(モンスターの技の名前)
Claw Slam	鉤爪のスラム	[POE1] スキル画面(モンスターの技の名前)
Cold Arrow	冷気の矢	[POE1] スキル画面(モンスターの技の名前)
Cold Projectile	冷気の投射物	[POE1] スキル画面(モンスターの技の名前)
Combo Attack	連続アタック	[POE1] スキル画面(モンスターの技の名前)
Combo Slam	連続スラム	[POE1] スキル画面(モンスターの技の名前)
Combo Slash	連続斬り	[POE1] スキル画面(モンスターの技の名前)
Combo Thrust	連続突き	[POE1] スキル画面(モンスターの技の名前)
Cone Arrow	扇形に放つ矢	[POE1] スキル画面(モンスターの技の名前)
Consume Corpse	死体の消費	[POE1] スキル画面(モンスターの技の名前)
Consume	消費	[POE1] スキル画面(モンスターの技の名前)
Corrupted Blood Explode	穢れた血の爆発	[POE1] スキル画面(モンスターの技の名前)
Crusade Slam	聖戦のスラム	[POE1] スキル画面(モンスターの技の名前)
Crystal Impact	結晶の衝撃	[POE1] スキル画面(モンスターの技の名前)
Dagger Trigger Attack	短剣のトリガーアタック	[POE1] スキル画面(モンスターの技の名前)
Damage Buff	ダメージのバフ	[POE1] スキル画面(モンスターの技の名前)
Damage Immunity Buff	ダメージ無効のバフ	[POE1] スキル画面(モンスターの技の名前)
Dash Mortars	突進と迫撃弾	[POE1] スキル画面(モンスターの技の名前)
Dash Slam	突進スラム	[POE1] スキル画面(モンスターの技の名前)
Dash Slash	突進斬り	[POE1] スキル画面(モンスターの技の名前)
Dash thrust	突進突き	[POE1] スキル画面(モンスターの技の名前)
Death Nova	死のノヴァ	[POE1] スキル画面(モンスターの技の名前)
Decapitate Thrust	斬首の突き	[POE1] スキル画面(モンスターの技の名前)
Decapitate	斬首	[POE1] スキル画面(モンスターの技の名前)
Default Attack (Cold DoT)	通常攻撃(冷気の継続ダメージ)	[POE1] スキル画面(モンスターの技の名前)
Default Attack (Cold Hit)	通常攻撃(冷気のヒット)	[POE1] スキル画面(モンスターの技の名前)
Delayed Blast	時間差の爆発	[POE1] スキル画面(モンスターの技の名前)
Double Slash	二連斬り	[POE1] スキル画面(モンスターの技の名前)
Dual Projectile	2つの投射物	[POE1] スキル画面(モンスターの技の名前)
Elemental Hit Fire	エレメンタルヒット(火)	[POE1] スキル画面(モンスターの技の名前)
Empowered Absolution	強化されたアブソリューション	[POE1] スキル画面(モンスターの技の名前)
Empowered Cascade	強化されたカスケード	[POE1] スキル画面(モンスターの技の名前)
Empowered Chaos Aura	強化された混沌オーラ	[POE1] スキル画面(モンスターの技の名前)
Empowering Howl	強化の遠吠え	[POE1] スキル画面(モンスターの技の名前)
Enrage	激怒	[POE1] スキル画面(モンスターの技の名前)
Explode	爆発	[POE1] スキル画面(モンスターの技の名前)
Falling Slam	落下スラム	[POE1] スキル画面(モンスターの技の名前)
Fire Bomb	火の爆弾	[POE1] スキル画面(モンスターの技の名前)
Fire Pillar	火柱	[POE1] スキル画面(モンスターの技の名前)
Fire Projectile	火の投射物	[POE1] スキル画面(モンスターの技の名前)
Fire Roll	炎の転がり	[POE1] スキル画面(モンスターの技の名前)
Flame Vortex	炎の渦	[POE1] スキル画面(モンスターの技の名前)
Flame Wave	炎の波	[POE1] スキル画面(モンスターの技の名前)
Fork Arrow	分裂する矢	[POE1] スキル画面(モンスターの技の名前)
Frigid Roar	冷たい咆哮	[POE1] スキル画面(モンスターの技の名前)
Frost Mortar	霜の迫撃弾	[POE1] スキル画面(モンスターの技の名前)
Frost Projectile	霜の投射物	[POE1] スキル画面(モンスターの技の名前)
Gas	ガス	[POE1] スキル画面(モンスターの技の名前)
Geyser Damage	間欠泉のダメージ	[POE1] スキル画面(モンスターの技の名前)
Goddess Beam	女神のビーム	[POE1] スキル画面(モンスターの技の名前)
Green Projectile	緑の投射物	[POE1] スキル画面(モンスターの技の名前)
Hammer Slam	ハンマーのスラム	[POE1] スキル画面(モンスターの技の名前)
Hammer Smoke	ハンマーの煙	[POE1] スキル画面(モンスターの技の名前)
Heavy Melee	重い近接攻撃	[POE1] スキル画面(モンスターの技の名前)
Ice Mortar	氷の迫撃弾	[POE1] スキル画面(モンスターの技の名前)
Ice Storm	氷の嵐	[POE1] スキル画面(モンスターの技の名前)
Knockback Attack	ノックバックのアタック	[POE1] スキル画面(モンスターの技の名前)
Large Vomit	嘔吐(大)	[POE1] スキル画面(モンスターの技の名前)
Medium Vomit	嘔吐(中)	[POE1] スキル画面(モンスターの技の名前)
Small Vomit	嘔吐(小)	[POE1] スキル画面(モンスターの技の名前)
Vomit Mortar	嘔吐の迫撃弾	[POE1] スキル画面(モンスターの技の名前)
Multi Fireball	複数のファイヤーボール	[POE1] スキル画面(モンスターの技の名前)
Lesser Multi Fireball	複数のファイヤーボール(小)	[POE1] スキル画面(モンスターの技の名前)
Multi Ice Spear	複数のアイススピアー	[POE1] スキル画面(モンスターの技の名前)
Lesser Multi Ice Spear	複数のアイススピアー(小)	[POE1] スキル画面(モンスターの技の名前)
Split Fireball	分裂するファイヤーボール	[POE1] スキル画面(モンスターの技の名前)
Split Ice Spear	分裂するアイススピアー	[POE1] スキル画面(モンスターの技の名前)
Lightning Ball	雷の玉	[POE1] スキル画面(モンスターの技の名前)
Lightning Beam	ライトニングビーム	[POE1] スキル画面(モンスターの技の名前)
Lightning Golem Wrath	ライトニングゴーレムのラース	[POE1] スキル画面(モンスターの技の名前)
Lightning Laser	雷のレーザー	[POE1] スキル画面(モンスターの技の名前)
Lightning Projectile	雷の投射物	[POE1] スキル画面(モンスターの技の名前)
Lightning Surge	雷の奔流	[POE1] スキル画面(モンスターの技の名前)
Living Lightning Zap	リビングライトニングの電撃	[POE1] スキル画面(モンスターの技の名前)
Magma Ball	マグマの玉	[POE1] スキル画面(モンスターの技の名前)
Magma Orb	マグマのオーブ	[POE1] スキル画面(モンスターの技の名前)
Mass Frenzy	集団フレンジー	[POE1] スキル画面(モンスターの技の名前)
Mass Power	集団パワー	[POE1] スキル画面(モンスターの技の名前)
Meteor	メテオ	[POE1] スキル画面(モンスターの技の名前)
Mortar	迫撃弾	[POE1] スキル画面(モンスターの技の名前)
Mortar 2	迫撃弾 2	[POE1] スキル画面(モンスターの技の名前)
Mortar Shards	迫撃弾の破片	[POE1] スキル画面(モンスターの技の名前)
Triple Mortar	3つの迫撃弾	[POE1] スキル画面(モンスターの技の名前)
Triple Mortal	3つの迫撃弾	[POE1] スキル画面(モンスターの技の名前)
Multi Slash	連続斬撃	[POE1] スキル画面(モンスターの技の名前)
Nuke Beam	強力なビーム	[POE1] スキル画面(モンスターの技の名前)
Nuke Beam Channelled	強力なビーム(チャネリング)	[POE1] スキル画面(モンスターの技の名前)
On Death Explode	死亡時の爆発	[POE1] スキル画面(モンスターの技の名前)
Physical Beam	物理のビーム	[POE1] スキル画面(モンスターの技の名前)
Physical Mortar	物理の迫撃弾	[POE1] スキル画面(モンスターの技の名前)
Physical Projectile	物理の投射物	[POE1] スキル画面(モンスターの技の名前)
Poison DoT	毒の継続ダメージ	[POE1] スキル画面(モンスターの技の名前)
Projectile Attack	投射物のアタック	[POE1] スキル画面(モンスターの技の名前)
Projectile Impact	投射物の着弾	[POE1] スキル画面(モンスターの技の名前)
Projectile Large	投射物(大)	[POE1] スキル画面(モンスターの技の名前)
Quicksand	流砂	[POE1] スキル画面(モンスターの技の名前)
Rain of Arrow	矢の雨	[POE1] スキル画面(モンスターの技の名前)
Rain of Boulders	岩の雨	[POE1] スキル画面(モンスターの技の名前)
Ranged Attack	遠隔アタック	[POE1] スキル画面(モンスターの技の名前)
Ranged Shotgun	遠隔の散弾	[POE1] スキル画面(モンスターの技の名前)
Roll	転がり	[POE1] スキル画面(モンスターの技の名前)
Sand Leaper Dodge Left	砂のリーパーの回避(左)	[POE1] スキル画面(モンスターの技の名前)
Sand Leaper Dodge Right	砂のリーパーの回避(右)	[POE1] スキル画面(モンスターの技の名前)
Scorching Ray Totem	スコーチングレイトーテム	[POE1] スキル画面(モンスターの技の名前)
Scourge Arc	スカージの電弧	[POE1] スキル画面(モンスターの技の名前)
Screech	金切り声	[POE1] スキル画面(モンスターの技の名前)
Secret Police Daggers	秘密警察の短剣	[POE1] スキル画面(モンスターの技の名前)
Shock Explode	感電の爆発	[POE1] スキル画面(モンスターの技の名前)
Skeleton Buff	スケルトンのバフ	[POE1] スキル画面(モンスターの技の名前)
Skitterbot Wait	スキッターボットの待機	[POE1] スキル画面(モンスターの技の名前)
Slam Attack	スラムのアタック	[POE1] スキル画面(モンスターの技の名前)
Slash	スラッシュ	[POE1] スキル画面(モンスターの技の名前)
Snow Cloak	雪のマント	[POE1] スキル画面(モンスターの技の名前)
Spider Buff	蜘蛛のバフ	[POE1] スキル画面(モンスターの技の名前)
Spike Barrage	スパイクのバラージ	[POE1] スキル画面(モンスターの技の名前)
Spine Attack	棘のアタック	[POE1] スキル画面(モンスターの技の名前)
Spine Projectile	棘の投射物	[POE1] スキル画面(モンスターの技の名前)
Spinning Beam	回転するビーム	[POE1] スキル画面(モンスターの技の名前)
Spinning Zap	回転する電撃	[POE1] スキル画面(モンスターの技の名前)
Spit	吐き出し	[POE1] スキル画面(モンスターの技の名前)
Stampede	暴走	[POE1] スキル画面(モンスターの技の名前)
Stomp	踏みつけ	[POE1] スキル画面(モンスターの技の名前)
Strafe Attack	横移動のアタック	[POE1] スキル画面(モンスターの技の名前)
Suicide Explosion	自爆	[POE1] スキル画面(モンスターの技の名前)
Sword Cascade	剣のカスケード	[POE1] スキル画面(モンスターの技の名前)
Tail Spike	尾のスパイク	[POE1] スキル画面(モンスターの技の名前)
Tar Projectile	タールの投射物	[POE1] スキル画面(モンスターの技の名前)
Teleport Slam	テレポートスラム	[POE1] スキル画面(モンスターの技の名前)
Throw Fire	炎の投擲	[POE1] スキル画面(モンスターの技の名前)
Thunder Web	雷の網	[POE1] スキル画面(モンスターの技の名前)
Thunderous Roar	轟く咆哮	[POE1] スキル画面(モンスターの技の名前)
Turn Attack	振り向きのアタック	[POE1] スキル画面(モンスターの技の名前)
Turret Projectile	砲塔の投射物	[POE1] スキル画面(モンスターの技の名前)
Ultimate Slash	究極の斬撃	[POE1] スキル画面(モンスターの技の名前)
Ultimate	究極の技	[POE1] スキル画面(モンスターの技の名前)
Unpowered Slam	強化されていないスラム	[POE1] スキル画面(モンスターの技の名前)
Unrighteous Fire	アンライチャスファイヤー	[POE1] スキル画面(モンスターの技の名前)
Volatile Slam	不安定なスラム	[POE1] スキル画面(モンスターの技の名前)
Waterfall	滝	[POE1] スキル画面(モンスターの技の名前)
Whirl	回転	[POE1] スキル画面(モンスターの技の名前)
Whirling Blades Impact	ワーリングブレードの衝撃	[POE1] スキル画面(モンスターの技の名前)
Whirling Charge	回転しながらの突進	[POE1] スキル画面(モンスターの技の名前)
Wyvern Flight	ワイバーンの飛行	[POE1] スキル画面(モンスターの技の名前)
lacerate	ラセレイト	[POE1] スキル画面(モンスターの技の名前)
Enemy Phys D R                                Physical Damage reductionArmoured	敵の物理軽減率                                装甲付き	[POE1] 条件設定画面(マップのモッド)
mapmod Armoured	装甲付き	[POE1] 条件設定画面(マップのモッド)
Enemy is Hexproof?                                Hexproof	敵に呪術無効                                耐呪の	[POE1] 条件設定画面(マップのモッド)
mapmod Hexproof	耐呪の	[POE1] 条件設定画面(マップのモッド)
Less Curse effect                                of Curses on enemyHexwarded	敵の呪い低下                                防呪された	[POE1] 条件設定画面(マップのモッド)
mapmod Hexwarded	防呪された	[POE1] 条件設定画面(マップのモッド)
Enemy Resist                                has Elemental / ChaosResistant	敵の耐性増加                                抵抗の	[POE1] 条件設定画面(マップのモッド)
mapmod Resistant	抵抗の	[POE1] 条件設定画面(マップのモッド)
Enemy Cannot Be Slowed                                 Monsters Taunted Action Speed modified below base valueUnstoppable	減速を受けない                                止まらぬ	[POE1] 条件設定画面(マップのモッド)
mapmod Unstoppable	止まらぬ	[POE1] 条件設定画面(マップのモッド)
avoid Poison and Bleed:                                Enemy Impervious	毒・出血を回避                                無効化する	[POE1] 条件設定画面(マップのモッド)
mapmod Impervious	無効化する	[POE1] 条件設定画面(マップのモッド)
Enemy Inc Damage                                has increased DamageSavage	敵のダメージ増加                                獰猛な	[POE1] 条件設定画面(マップのモッド)
mapmod Savage	獰猛な	[POE1] 条件設定画面(マップのモッド)
Enemy Phys As Fire                                 Monsters deal to extra Physical DamageBurning	追加火ダメージ                                燃える	[POE1] 条件設定画面(マップのモッド)
mapmod Burning	燃える	[POE1] 条件設定画面(マップのモッド)
Enemy Phys As Cold                                 Monsters deal to extra Physical DamageFreezing	追加冷気ダメージ                                凍りつく	[POE1] 条件設定画面(マップのモッド)
mapmod Freezing	凍りつく	[POE1] 条件設定画面(マップのモッド)
Enemy Phys As Lightning                                 Monsters deal to extra Physical DamageShocking	追加雷ダメージ                                電撃の	[POE1] 条件設定画面(マップのモッド)
mapmod Shocking	電撃の	[POE1] 条件設定画面(マップのモッド)
Enemy Phys As Chaos                                 Monsters deal to extra Physical Damage Inflict Withered for seconds on Hit Profane	追加混沌ダメージ                                冒涜的な	[POE1] 条件設定画面(マップのモッド)
mapmod Profane	冒涜的な	[POE1] 条件設定画面(マップのモッド)
Enemy Inc Speed                                 to increased Monster Movement Attack CastFleet	敵の速度増加                                素早い	[POE1] 条件設定画面(マップのモッド)
mapmod Fleet	素早い	[POE1] 条件設定画面(マップのモッド)
Enemy Impale                                 Monsters have chance to with Attacks Impaling	敵の串刺し                                串刺す	[POE1] 条件設定画面(マップのモッド)
mapmod Impaling	串刺す	[POE1] 条件設定画面(マップのモッド)
Hits always Ignites                                 All Monster Damage from Conflagrating	敵が常に発火                                燃え上がる	[POE1] 条件設定画面(マップのモッド)
mapmod Conflagrating	燃え上がる	[POE1] 条件設定画面(マップのモッド)
Elemental Ailments on Hit                                 Monsters have chance to cause Empowered	敵が状態異常付与                                力ある	[POE1] 条件設定画面(マップのモッド)
mapmod Empowered	力ある	[POE1] 条件設定画面(マップのモッド)
Boss Inc Damage / Speed                                 Unique deals increased has Attack and CastOverlord's	ボス強化                                大君の	[POE1] 条件設定画面(マップのモッド)
mapmod Overlord's	大君の	[POE1] 条件設定画面(マップのモッド)
Cannot Leech                                Life / Manaof Congealment	リーチ不可                                凝結の	[POE1] 条件設定画面(マップのモッド)
mapmod of Congealment	凝結の	[POE1] 条件設定画面(マップのモッド)
reduced Flask Charges                                Gainsof Drought	チャージ減少                                干魃の	[POE1] 条件設定画面(マップのモッド)
mapmod of Drought	干魃の	[POE1] 条件設定画面(マップのモッド)
-X% maximum Res                                Resistancesof Exposure	最大耐性低下                                曝露の	[POE1] 条件設定画面(マップのモッド)
mapmod of Exposure	曝露の	[POE1] 条件設定画面(マップのモッド)
Less Area of Effect:                                of Impotence	効果範囲低下                                無力の	[POE1] 条件設定画面(マップのモッド)
mapmod of Impotence	無力の	[POE1] 条件設定画面(マップのモッド)
avoid Elemental Ailments:                                Enemyof Impotence	状態異常を回避                                絶縁体の	[POE1] 条件設定画面(マップのモッド)
mapmod of Insulation	絶縁体の	[POE1] 条件設定画面(マップのモッド)
Enemy has inc. Accuracy: / Players have to amount of Suppressed Spell Damage Prevented                                of Miring	敵の命中力増加                                ぬかるみの	[POE1] 条件設定画面(マップのモッド)
mapmod of Miring	ぬかるみの	[POE1] 条件設定画面(マップのモッド)
Reduced Block Chance / less Armour:                                of Rust	ブロック率減少                                錆の	[POE1] 条件設定画面(マップのモッド)
mapmod of Rust	錆の	[POE1] 条件設定画面(マップのモッド)
Less Recovery Rate of Life and Energy Shield:                                of Smothering	回復量低下                                窒息の	[POE1] 条件設定画面(マップのモッド)
mapmod of Smothering	窒息の	[POE1] 条件設定画面(マップのモッド)
Cannot Regen                                Life, Mana or ESof Stasis	自動回復不可                                停滞の	[POE1] 条件設定画面(マップのモッド)
mapmod of Stasis	停滞の	[POE1] 条件設定画面(マップのモッド)
Enemy takes red. Extra Crit Damage:                                of Toughness	クリティカル軽減                                頑健性の	[POE1] 条件設定画面(マップのモッド)
mapmod of Toughness	頑健性の	[POE1] 条件設定画面(マップのモッド)
Less Cooldown Recovery                                 Players have Rateof Fatigue	クールダウン低下                                疲労の	[POE1] 条件設定画面(マップのモッド)
mapmod of Fatigue	疲労の	[POE1] 条件設定画面(マップのモッド)
Reduced Aura Effect                                 Players have Non-Curse Auras from Skillsof Doubt	オーラ効果減少                                疑念の	[POE1] 条件設定画面(マップのモッド)
mapmod of Doubt	疑念の	[POE1] 条件設定画面(マップのモッド)
Less Accuracy                                 Players have Ratingof Imprecision	命中力低下                                不正確さの	[POE1] 条件設定画面(マップのモッド)
mapmod of Imprecision	不正確さの	[POE1] 条件設定画面(マップのモッド)
Poison On Hit                                 Monsters of Venom	敵が毒付与                                毒液の	[POE1] 条件設定画面(マップのモッド)
mapmod of Venom	毒液の	[POE1] 条件設定画面(マップのモッド)
Enemy Critical Strike                                 Monsters have to increased Chance Monster Multiplierof Deadliness	敵のクリティカル                                危険の	[POE1] 条件設定画面(マップのモッド)
mapmod of Deadliness	危険の	[POE1] 条件設定画面(マップのモッド)
Base flag: Not {}	基礎のフラグ: {}ではない	[POE1] 計算画面(内訳)
Monster Tag: Skeleton	モンスターのタグ: スケルトン	[POE1] 計算画面(内訳)
Monster Tag: Spider	モンスターのタグ: スパイダー	[POE1] 計算画面(内訳)
{}'s Trigger: {}:{} attached Brand	{}のトリガー: {}(付着したブランド {}個)	[POE1] 計算画面(内訳)
{}'s Trigger: {}:{} attached Brands	{}のトリガー: {}(付着したブランド {}個)	[POE1] 計算画面(内訳)
Brine Charges	ブラインチャージ	[POE1] 計算画面(内訳)
Spirit Infusions	スピリットインフュージョン	[POE1] 計算画面(内訳)
{} Mania Stacks	躁病 {}スタック	[POE1] 計算画面(内訳)
Alluring Abyss Map Mod	魅惑的な深淵のマップのモッド	[POE1] 計算画面(内訳)
Full Poison DPS	毒の合計 DPS	[POE1] 計算画面(内訳)
Quality (Attack Modifiers)	品質(アタックモッド)	[POE1] 装備の窓
Quality (Speed Modifiers)	品質(スピードモッド)	[POE1] 装備の窓
Quality (Suffix Modifiers)	品質(サフィックスモッド)	[POE1] 装備の窓
Quality (Life and Mana Modifiers)	品質(ライフとマナのモッド)	[POE1] 装備の窓
Quality (Caster Modifiers)	品質(キャスターモッド)	[POE1] 装備の窓
Quality (Attribute Modifiers)	品質(能力値モッド)	[POE1] 装備の窓
Quality (Physical and Chaos Modifiers)	品質(物理と混沌のモッド)	[POE1] 装備の窓
Quality (Resistance Modifiers)	品質(耐性モッド)	[POE1] 装備の窓
Quality (Prefix Modifiers)	品質(プレフィックスモッド)	[POE1] 装備の窓
Quality (Elemental Modifiers)	品質(元素モッド)	[POE1] 装備の窓
Quality (Critical Modifiers)	品質(クリティカルモッド)	[POE1] 装備の窓
Veiled Prefix	ヴェールプレフィックス	[POE1] 装備の窓
Veiled Suffix	ヴェールサフィックス	[POE1] 装備の窓
Foil Unique ({})	フォイルユニーク({})	[POE1] 装備の窓
Celestial Quartz	天体の水晶	[POE1] 装備の窓
Celestial Ruby	天体の紅玉	[POE1] 装備の窓
Celestial Emerald	天体の翠玉	[POE1] 装備の窓
Celestial Aureate	天体の金色	[POE1] 装備の窓
Celestial Pearl	天体の真珠	[POE1] 装備の窓
Celestial Amethyst	天体の紫水晶	[POE1] 装備の窓
+{}% (augmented)	+{}%(強化)	[POE1] 装備の窓
{} Abyssal Socket {}	{} アビスソケット {}	[POE1] 比較画面
Hardcore Ruthless	ハードコア ルースレス	[POE1] 比較画面
Eternal Labyrinth	永遠なるラビリンス	[POE1] エンチャントの窓
Merciless Labyrinth	無慈悲なラビリンス	[POE1] エンチャントの窓
Cruel Labyrinth	残酷なラビリンス	[POE1] エンチャントの窓
Normal Labyrinth	ノーマルのラビリンス	[POE1] エンチャントの窓
Runecraft Bench	ルーンクラフト台	[POE1] エンチャントの窓
Labyrinth: Normal Lab	ラビリンス: ノーマルのラビリンス	[POE1] 上の帯
Labyrinth: Cruel Lab	ラビリンス: 残酷なラビリンス	[POE1] 上の帯
Labyrinth: Merciless Lab	ラビリンス: 無慈悲なラビリンス	[POE1] 上の帯
Labyrinth: Uber Lab	ラビリンス: 永遠なるラビリンス	[POE1] 上の帯
Bog Shaman	ボグシャーマン	[POE1] 読み込み画面(アセンダンシーの名前)
Architect of Chaos	混沌のアーキテクト	[POE1] 読み込み画面(アセンダンシーの名前)
Servant of Arakaali	アラカーリの従者	[POE1] 読み込み画面(アセンダンシーの名前)
Blind Prophet	ブラインドプロフェット	[POE1] 読み込み画面(アセンダンシーの名前)
Daughter of Oshabi	オシャービの娘	[POE1] 読み込み画面(アセンダンシーの名前)
Ancestral Commander	アンセストラルコマンダー	[POE1] 読み込み画面(アセンダンシーの名前)
Puppeteer	パペティアー	[POE1] 読み込み画面(アセンダンシーの名前)
Doryani ({})	ドリヤニ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Xibaqua ({})	シバクア({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Mazcotl ({})	マズコトル({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Kaom ({})	カオム({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Rakiata ({})	ラキアタ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Akoya ({})	アコヤ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Asenath ({})	アセナス({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Nasima ({})	ナシマ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Balbala ({})	バルバラ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Avarius ({})	アヴァリウス({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Dominus ({})	ドミナス({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Maxarius ({})	マクサリウス({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Cadiro ({})	カディーロ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Victario ({})	ヴィクタリオ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Caspiro ({})	カスピロ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Vorana ({})	ヴォラナ({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Uhtred ({})	ウートレッド({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Medved ({})	メドヴェッド({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Tecrod ({})	テクロッド({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Ulaman ({})	ウラマン({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Kurgal ({})	クルガル({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Amanamu ({})	アマナム({})	[POE1] タイムレスジュエルの窓(征服者の名前)
Zorath	ゾラス	[POE1] タイムレスジュエルの窓(征服者の名前)
Minimum value	最小値	[POE1] タイムレスジュエルの窓
Maximum value	最大値	[POE1] タイムレスジュエルの窓
Minimum value: {}	最小値: {}	[POE1] タイムレスジュエルの窓
Maximum value: {}	最大値: {}	[POE1] タイムレスジュエルの窓
Multi-Socket Search	複数のソケットの検索	[POE1] タイムレスジュエルの窓
"Socketed in" item must be set in order to add an imbued support.	付与サポートを追加するには、先に「ソケット先」のアイテムを設定します。	[POE1] スキル画面
Only one imbued support is allowed per item.	付与サポートは、1つのアイテムに1つまでです。	[POE1] スキル画面
Imbued Support	付与サポート	[POE1] スキル画面
Imbued Support:	付与サポート:	[POE1] スキル画面
Please re-authenticate	認証をやり直してください	[POE1] トレードの窓
Authorization is invalid. Please Re-Log and reset	認証が無効です。ログインし直して、リセットしてください	[POE1] トレードの窓
No Matching Results Found	一致する結果がありません	[POE1] トレードの窓
Failed to Get Trade response	トレードの応答を取得できませんでした	[POE1] トレードの窓
Encountered unknown error, check console for details.	不明なエラーが発生しました。詳細はコンソールに表示されます。	[POE1] トレードの窓
JSON Parse Error: {*}	JSON の読み取りエラー: {}	[POE1] トレードの窓
Failed to Get Trade Items: {*}	トレードのアイテムを取得できませんでした: {}	[POE1] トレードの窓
Failed to parse trade leagues JSON	トレードのリーグの一覧を読み取れませんでした	[POE1] トレードの窓
Download information not found	ダウンロードの情報が見つかりません	[POE1] トレードの窓
{}% of base	基礎の{}%	[POE1] ジェムの窓
src No longer obtainable	現在は入手不可	[POE12] アイテムの窓(入手元の文。「#」は名前)
src Drops from #	#1からドロップ	[POE12] アイテムの窓(入手元の文。「#」は名前)
src Drops from # in #	#2の#1からドロップ	[POE12] アイテムの窓(入手元の文。「#」は名前)
src Steal from a # during a Grand Heist	グランドハイスト中に#1から盗む	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # in a #	#2の#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # (Uber)	#1(ウーバー)からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # (Uber Uber)	#1(ウーバーウーバー)からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # in # (Uber)	#2の#1(ウーバー)からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # (Uber Uber) or # (Uber)	#1(ウーバーウーバー)または#2(ウーバー)からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # or # (Uber)	#1または#2(ウーバー)からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # and #	#1と#2からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # and # in #	#3の#1と#2からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # or #	#1または#2からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # or # or #	#1、#2、または#3からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # (Level 60+)	#1(レベル60以上)からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # (Level 70+)	#1(レベル70以上)からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # (Level 75+)	#1(レベル75以上)からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # in # (3 stats) or in # (4 stats)	#2(モッド3つ)または#3(モッド4つ)の#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # in # while # is active in the #	#4で#3が有効な時に、#2の#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # after winning a duel	決闘に勝利した後、#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # during Betrayal encounters	ビトレイアルのエンカウンター中に#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from # in a Mycotic Blight encounter	菌糸化したブライトのエンカウンターで、#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from a boss empowered by a Fate that rewards this item	このアイテムが報酬のフェイトによって強化されたボスからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from unique Delirium bosses in maps	マップにいるデリリウムのユニークボスからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Expedition monsters	エクスペディションのモンスターからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Crucible monsters	クルーシブルのモンスターからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from the Simulacrum Encounter	シミュラクラムのエンカウンターでドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Viridian Wildwood and Ritual monsters	ヴィリジアンワイルドウッドとリチュアルのモンスターからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Renegade Warband monsters	レネゲードのウォーバンドのモンスターからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Brinerot Warband monsters	ブラインロットのウォーバンドのモンスターからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Redblade Mercenary monsters	レッドブレードのマーセナリーのモンスターからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drop from Mutewind Mercenary monsters	ミュートウィンドのマーセナリーのモンスターからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Mutewind Mercenary monsters	ミュートウィンドのマーセナリーのモンスターからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Vaal Legion	ヴァールのリージョンからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Templar Legion	テンプラーのリージョンからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Maraketh Legion	マラケスのリージョンからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Karui Legion	カルイのリージョンからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Eternal Legion	エターナルのリージョンからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Legion in Mirage	ミラージュのリージョンからドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops from Treasure Clam chests in #	#1の財宝の貝からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in The Lord's Labyrinth	皇帝のラビリンスでドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in The Eternal Labyrinth	永遠なるラビリンスでドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in Blighted Maps	ブライトマップでドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in Blight-ravaged Maps	ブライト荒廃マップでドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in Unrelenting Domain of Timeless Conflict	悠久のタイムレスコンフリクト領域でドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in Chayula Breach or from #	チャユラのブリーチでドロップ、または#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in Xoph Breach or from #	ゾフのブリーチでドロップ、または#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in Uul-Netol Breach or from #	ウール・ネトルのブリーチでドロップ、または#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in Tul Breach or from #	トゥルのブリーチでドロップ、または#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Drops in Esh Breach or from #	エシュのブリーチでドロップ、または#1からドロップ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Use # on #	#2に#1を使用	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Upgrades to # using #	#2を使用して#1にアップグレード可能	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Upgrades to # via #	#2を使用して#1にアップグレード可能	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Upgraded from # using #	#2を使用して#1をアップグレード	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Upgraded from # via #	#2を使用して#1をアップグレード	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Vendor Recipe	ベンダーレシピ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Opening # in #	#2の#1を開ける	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Purchase from Ritual Reward	リチュアルの報酬から購入	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Reward from Mercenary duel	マーセナリーとの決闘の報酬	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Reward from Ultimatum encounters	アルティメイタムのエンカウンターの報酬	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Reward from Nameless Ritual, and rarely a regular Ritual	名もなきもののリチュアルの報酬(まれに通常のリチュアルの報酬)	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Labyrinth	ラビリンス	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Fishing	釣り	[POE1] アイテムの窓(入手元の文。「#」は名前)
src King of The Mists	霧の中の王	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Vaal Aspect Combination	ヴァールアスペクトの組み合わせ	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Double Corrupting Sacrificial Garb	生贄の服をダブルコラプト	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Created from item parts obtained from Boss in The Beachhead	侵攻拠点のボスから入手したアイテムの部品から作成	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Created from # obtained from Uber bosses	ウーバーボスから入手した#1から作成	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Created from 4 different # family corpses in the #	#2で、#1一族の異なる4つの死体から作成	[POE1] アイテムの窓(入手元の文。「#」は名前)
src # in the #	#2の#1	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Obtained from # in #	#2の#1で入手	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Obtained from divination card #	占いカード「#1」で入手	[POE1] アイテムの窓(入手元の文。「#」は名前)
src Kingsmarch Shipping to # or #	キングスマーチから#1または#2への輸送	[POE1] アイテムの窓(入手元の文。「#」は名前)
Conduit of Lightning	雷の導管	[POE1] アイテムの窓(入手元の名前)
Crucible of Flame	炎の坩堝	[POE1] アイテムの窓(入手元の名前)
Crux of Nothingness	無の中枢	[POE1] アイテムの窓(入手元の名前)
Defense Research Lab	防御研究所	[POE1] アイテムの窓(入手元の名前)
Hybridisation Chamber	交雑の間	[POE1] アイテムの窓(入手元の名前)
Sanctum of Immortality	不死性の聖所	[POE1] アイテムの窓(入手元の名前)
Experimental Chest	実験用の箱	[POE1] アイテムの窓(入手元の名前)
Fireproof Chest	耐火箱	[POE1] アイテムの窓(入手元の名前)
Fortified Casket	要塞化された棺	[POE1] アイテムの窓(入手元の名前)
Pools Coffer	水際の金庫	[POE1] アイテムの窓(入手元の名前)
Thunder Coffer	雷の金庫	[POE1] アイテムの窓(入手元の名前)
Curio Display	骨董品展示台	[POE1] アイテムの窓(入手元の名前)
Flawless Breachstone	極限ブリーチストーン	[POE1] アイテムの窓(入手元の名前)
Hive Colony	ハイヴコロニー	[POE1] アイテムの窓(入手元の名前)
Kingsmarch	キングスマーチ	[POE1] アイテムの窓(入手元の名前)
Mastermind's Lair	黒幕の根城	[POE1] アイテムの窓(入手元の名前)
Moment of Loneliness	孤独の瞬間	[POE1] アイテムの窓(入手元の名前)
Moment of Reverence	畏敬の瞬間	[POE1] アイテムの窓(入手元の名前)
Moment of Trauma	トラウマの瞬間	[POE1] アイテムの窓(入手元の名前)
Ngakanu	ナカヌ	[POE1] アイテムの窓(入手元の名前)
Te Onui	テ・オヌイ	[POE1] アイテムの窓(入手元の名前)
Relic Altar	レリックの祭壇	[POE1] アイテムの窓(入手元の名前)
Safehouses	アジト	[POE1] アイテムの窓(入手元の名前)
Shipping encounters	輸送のエンカウンター	[POE1] アイテムの窓(入手元の名前)
The Alluring Abyss	魅惑的な深淵	[POE1] アイテムの窓(入手元の名前)
The Apex of Sacrifice	生贄の頂	[POE1] アイテムの窓(入手元の名前)
The Beyond	ビヨンド	[POE1] アイテムの窓(入手元の名前)
The Cortex	コーテクス	[POE1] アイテムの窓(入手元の名前)
The Sacred Grove	聖なる木立	[POE1] アイテムの窓(入手元の名前)
Altered/Augmented/Rewritten/Twisted Synthete	アルタード・アーグメンティド・リリトゥン・トゥイスティドのシンセーテ	[POE1] アイテムの窓(入手元の名前)
Fortification Leaders	要塞部隊のリーダー	[POE1] アイテムの窓(入手元の名前)
Intervention Leaders	妨害部隊のリーダー	[POE1] アイテムの窓(入手元の名前)
Research Leaders	研究部隊のリーダー	[POE1] アイテムの窓(入手元の名前)
Transportation Leaders	輸送部隊のリーダー	[POE1] アイテムの窓(入手元の名前)
Grattus	グラッタス	[POE1] アイテムの窓(入手元の名前)
Primordial Fragments	原初のフラグメント	[POE1] アイテムの窓(入手元の名前)
Rigwald, The Wolven King	狼の王、リグワルド	[POE1] アイテムの窓(入手元の名前)
Uber Incarnation of Dread	ウーバー畏怖の化身	[POE1] アイテムの窓(入手元の名前)
Uber Incarnation of Fear	ウーバー恐怖の化身	[POE1] アイテムの窓(入手元の名前)
Uber Incarnation of Neglect	ウーバー無視の化身	[POE1] アイテムの窓(入手元の名前)
Elreon, Light's Judge	光の審判者、エルレオン	[POE1] アイテムの窓(入手元の名前)
Effulgent Blightworm	光り輝くブライトワーム	[POE1] アイテムの窓(入手元の名前)
Vaal Temple	ヴァールの神殿	[POE2] アイテムの窓(入手元の名前)
Atziri's Vault	アッツィリの宝物庫	[POE2] アイテムの窓(入手元の名前)
Arbiter of Ash	灰のアービター	[POE2] アイテムの窓(入手元の名前)
Trialmaster	トライアルマスター	[POE2] アイテムの窓(入手元の名前)
var Everything	全て	[POE12] アイテムのバリエーションの名前(両方)
var QoL Test Variant	試し用	[POE12] アイテムのバリエーションの名前(両方)
var Large Ring	大リング	[POE12] アイテムのバリエーションの名前(両方)
var Medium Ring	中リング	[POE12] アイテムのバリエーションの名前(両方)
var Small Ring	小リング	[POE12] アイテムのバリエーションの名前(両方)
var Global Defences	グローバル防御力	[POE12] アイテムのバリエーションの名前(両方)
var Damage	ダメージ	[POE12] アイテムのバリエーションの名前(両方)
var Freeze	凍結	[POE12] アイテムのバリエーションの名前(両方)
var Shock	感電	[POE12] アイテムのバリエーションの名前(両方)
var Attacks	アタック	[POE12] アイテムのバリエーションの名前(両方)
var Spells	スペル	[POE12] アイテムのバリエーションの名前(両方)
var Very Large Ring	巨大リング	[POE1] アイテムのバリエーションの名前
var Massive Ring	特大リング	[POE1] アイテムのバリエーションの名前
var Uber	ウーバー	[POE1] アイテムのバリエーションの名前
var Armour during Soul Gain Prevention	ソウル獲得不能中のアーマー	[POE1] アイテムのバリエーションの名前
var Level of Socketed Support Gems	ソケットしたサポートジェムのレベル	[POE1] アイテムのバリエーションの名前
var Maximum Number of Spectres	スペクターの最大数	[POE1] アイテムのバリエーションの名前
var Spectre Additional Projectiles	スペクターの投射物追加	[POE1] アイテムのバリエーションの名前
var Spectre Flat Crit	スペクターのクリティカル率加算	[POE1] アイテムのバリエーションの名前
var Spectre Increased AoE	スペクターの効果範囲増加	[POE1] アイテムのバリエーションの名前
var Spectre Max Resistances	スペクターの最大耐性	[POE1] アイテムのバリエーションの名前
var Additional Crit Strike Chance With Attacks	アタックのクリティカル率追加	[POE1] アイテムのバリエーションの名前
var Additional Crit Strike Chance With Spells	スペルのクリティカル率追加	[POE1] アイテムのバリエーションの名前
var Additional Curse On Enemies	敵への呪い追加	[POE1] アイテムのバリエーションの名前
var Additional Pierce	貫通追加	[POE1] アイテムのバリエーションの名前
var Consecrated Ground Stationary	静止中に神聖領域	[POE1] アイテムのバリエーションの名前
var Elder	エルダー	[POE1] アイテムのバリエーションの名前
var Hunter	ハンター	[POE1] アイテムのバリエーションの名前
var Redeemer	レディーマー	[POE1] アイテムのバリエーションの名前
var Shaper	シェイパー	[POE1] アイテムのバリエーションの名前
var Crusader	クルセイダー	[POE1] アイテムのバリエーションの名前
var Warlord	ウォーロード	[POE1] アイテムのバリエーションの名前
var Ele Damage Taken As Chaos	元素ダメージを混沌として受ける	[POE1] アイテムのバリエーションの名前
var Ele ES Leech	元素ダメージの ES リーチ	[POE1] アイテムのバリエーションの名前
var Ele Reflect Immune	反射元素ダメージ無効	[POE1] アイテムのバリエーションの名前
var Endurance Charge If Hit Recently	直近ヒットを受けた時にエンデュランスチャージ	[POE1] アイテムのバリエーションの名前
var Fortify On Melee Hit	近接ヒット時に堅牢化	[POE1] アイテムのバリエーションの名前
var Frenzy Charge On Hit Chance	ヒット時にフレンジーチャージ	[POE1] アイテムのバリエーションの名前
var Global Chaos Gem Level	全混沌ジェムのレベル	[POE1] アイテムのバリエーションの名前
var Global Cold Gem Level	全冷気ジェムのレベル	[POE1] アイテムのバリエーションの名前
var Global Fire Gem Level	全火ジェムのレベル	[POE1] アイテムのバリエーションの名前
var Global Lightning Gem Level	全雷ジェムのレベル	[POE1] アイテムのバリエーションの名前
var Global Phys Gem Level	全物理ジェムのレベル	[POE1] アイテムのバリエーションの名前
var Global Support Gem Level	全サポートジェムのレベル	[POE1] アイテムのバリエーションの名前
var Global Cooldown Recovery	クールダウン解消レート	[POE1] アイテムのバリエーションの名前
var Inc Maximum Power Charges	パワーチャージの最大数	[POE1] アイテムのバリエーションの名前
var Maximum Frenzy Charges	フレンジーチャージの最大数	[POE1] アイテムのバリエーションの名前
var Maximum Endurance Charges	エンデュランスチャージの最大数	[POE1] アイテムのバリエーションの名前
var Maximum Block Chance	最大ブロック率	[POE1] アイテムのバリエーションの名前
var Maximum Spell Block Chance	最大スペルブロック率	[POE1] アイテムのバリエーションの名前
var Maximum Chaos Resistance	混沌耐性の最大値	[POE1] アイテムのバリエーションの名前
var Maximum Cold Resist	冷気耐性の最大値	[POE1] アイテムのバリエーションの名前
var Maximum Fire Resist	火耐性の最大値	[POE1] アイテムのバリエーションの名前
var Maximum Lightning Resistance	雷耐性の最大値	[POE1] アイテムのバリエーションの名前
var Maximum Ele Resistance	元素耐性の最大値	[POE1] アイテムのバリエーションの名前
var Maximum Ele Resistances	元素耐性の最大値	[POE1] アイテムのバリエーションの名前
var Maximum Life Increase Percent	最大ライフ増加	[POE1] アイテムのバリエーションの名前
var Maximum Mana Increase Percent	最大マナ増加	[POE1] アイテムのバリエーションの名前
var Nearby Enemies Are Intimidated	近くの敵が威嚇状態	[POE1] アイテムのバリエーションの名前
var Nearby Enemies Are Unnerved	近くの敵が狼狽状態	[POE1] アイテムのバリエーションの名前
var Nearby Enemies Are Blinded	近くの敵が盲目状態	[POE1] アイテムのバリエーションの名前
var Percentage All Attributes	全能力値(%)	[POE1] アイテムのバリエーションの名前
var Percentage Dexterity	器用さ(%)	[POE1] アイテムのバリエーションの名前
var Percentage Intelligence	知性(%)	[POE1] アイテムのバリエーションの名前
var Percentage Strength	筋力(%)	[POE1] アイテムのバリエーションの名前
var Phys Added As Each Element	物理ダメージを各元素として追加	[POE1] アイテムのバリエーションの名前
var Phys Damage Prevented As ES Regen	防いだ物理ダメージを ES として自動回復	[POE1] アイテムのバリエーションの名前
var Phys Damage Taken As Cold	物理ダメージを冷気として受ける	[POE1] アイテムのバリエーションの名前
var Phys Damage Taken As Fire Percent	物理ダメージを火として受ける	[POE1] アイテムのバリエーションの名前
var Phys Damage Taken As Lightning Percent	物理ダメージを雷として受ける	[POE1] アイテムのバリエーションの名前
var Phys ES Leech	物理ダメージの ES リーチ	[POE1] アイテムのバリエーションの名前
var Phys Reflect Immune	反射物理ダメージ無効	[POE1] アイテムのバリエーションの名前
var Power Charge On Hit	ヒット時にパワーチャージ	[POE1] アイテムのバリエーションの名前
var Regenerate Life Over 1 Second	1秒かけてライフを自動回復	[POE1] アイテムのバリエーションの名前
var Deshret	デシュレット	[POE1] アイテムのバリエーションの名前
var Chitus	チタス	[POE1] アイテムのバリエーションの名前
var Zerphi	ゼルフィ	[POE1] アイテムのバリエーションの名前
var One Abyssal Socket	アビスソケット 1個	[POE1] アイテムのバリエーションの名前
var Two Abyssal Sockets	アビスソケット 2個	[POE1] アイテムのバリエーションの名前
var Two Abyssal Socket	アビスソケット 2個	[POE1] アイテムのバリエーションの名前
var Three Abyssal Sockets	アビスソケット 3個	[POE1] アイテムのバリエーションの名前
var Damage Taken is Leeched as Life	受けるダメージをライフとしてリーチ	[POE1] アイテムのバリエーションの名前
var ES on Kill	倒した時に ES	[POE1] アイテムのバリエーションの名前
var Life on Kill	倒した時にライフ	[POE1] アイテムのバリエーションの名前
var Mana on Kill	倒した時にマナ	[POE1] アイテムのバリエーションの名前
var Ignite Leech	発火のリーチ	[POE1] アイテムのバリエーションの名前
var Ignite Spread	発火の拡散	[POE1] アイテムのバリエーションの名前
var Ignited enemies have Malediction	発火状態の敵に呪詛	[POE1] アイテムのバリエーションの名前
var Movement Speed/Stun Avoidance	移動スピード/スタン回避	[POE1] アイテムのバリエーションの名前
var Physical Damage can Ignite	物理ダメージで発火	[POE1] アイテムのバリエーションの名前
var Reduced Reflected Damage Taken	受ける反射ダメージ減少	[POE1] アイテムのバリエーションの名前
var Agony	アゴニー	[POE1] アイテムのバリエーションの名前
var Ash	アッシュ	[POE1] アイテムのバリエーションの名前
var Ice	アイス	[POE1] アイテムのバリエーションの名前
var Purity	ピュリティ	[POE1] アイテムのバリエーションの名前
var Thunder	サンダー	[POE1] アイテムのバリエーションの名前
var Agony Damage	アゴニーのダメージ	[POE1] アイテムのバリエーションの名前
var Buff Effect	バフの効果	[POE1] アイテムのバリエーションの名前
var Damage Reduction	ダメージ軽減率	[POE1] アイテムのバリエーションの名前
var Max Resistance	最大耐性	[POE1] アイテムのバリエーションの名前
var Sentinel Damage	センチネルのダメージ	[POE1] アイテムのバリエーションの名前
var Skill Reservation	スキルのリザーブ	[POE1] アイテムのバリエーションの名前
var Skill Reservationwatcher	スキルのリザーブ	[POE1] アイテムのバリエーションの名前
var Cold Leech	冷気のリーチ	[POE1] アイテムのバリエーションの名前
var Fire Leech	火のリーチ	[POE1] アイテムのバリエーションの名前
var Lightning Leech	雷のリーチ	[POE1] アイテムのバリエーションの名前
var Physical Leech	物理のリーチ	[POE1] アイテムのバリエーションの名前
var Action Speed	アクションスピード	[POE1] アイテムのバリエーションの名前
var Additional Exerted Attack	奮起アタック追加	[POE1] アイテムのバリエーションの名前
var Additional Projectile	投射物追加	[POE1] アイテムのバリエーションの名前
var Additional Projectiles	投射物追加	[POE1] アイテムのバリエーションの名前
var Chance to Freeze, Shock and Ignite	凍結・感電・発火の確率	[POE1] アイテムのバリエーションの名前
var Cold and Lightning taken as Fire	冷気と雷を火として受ける	[POE1] アイテムのバリエーションの名前
var Cold And Lightning Taken As Fire	冷気と雷を火として受ける	[POE1] アイテムのバリエーションの名前
var Fire And Cold Taken As Lightning	火と冷気を雷として受ける	[POE1] アイテムのバリエーションの名前
var Fire And Lightning Taken As Cold	火と雷を冷気として受ける	[POE1] アイテムのバリエーションの名前
var Cold taken as Fire	冷気を火として受ける	[POE1] アイテムのバリエーションの名前
var Cold taken as Lightning	冷気を雷として受ける	[POE1] アイテムのバリエーションの名前
var Fire taken as Cold	火を冷気として受ける	[POE1] アイテムのバリエーションの名前
var Fire taken as Lightning	火を雷として受ける	[POE1] アイテムのバリエーションの名前
var Lightning taken as Cold	雷を冷気として受ける	[POE1] アイテムのバリエーションの名前
var Lightning taken as Fire	雷を火として受ける	[POE1] アイテムのバリエーションの名前
var Damage over Time Multiplier	継続ダメージ倍率	[POE1] アイテムのバリエーションの名前
var Damage Over Time Mult	継続ダメージ倍率	[POE1] アイテムのバリエーションの名前
var Endurance Charge on Kill	倒した時にエンデュランスチャージ	[POE1] アイテムのバリエーションの名前
var Frenzy Charge on Kill	倒した時にフレンジーチャージ	[POE1] アイテムのバリエーションの名前
var Power Charge on Kill	倒した時にパワーチャージ	[POE1] アイテムのバリエーションの名前
var Extra Pierces	貫通追加	[POE1] アイテムのバリエーションの名前
var Freeze Enemies when Hit	ヒットを受けた時に敵を凍結	[POE1] アイテムのバリエーションの名前
var Gain Physical as random Element	物理をランダムな元素として追加	[POE1] アイテムのバリエーションの名前
var Global Physical Damage	グローバル物理ダメージ	[POE1] アイテムのバリエーションの名前
var Herald Gem Levels	ヘラルドジェムのレベル	[POE1] アイテムのバリエーションの名前
var Ignore Physical Damage Reduction	物理ダメージ軽減率を無視	[POE1] アイテムのバリエーションの名前
var Life as Extra Armour	ライフをアーマーとして追加	[POE1] アイテムのバリエーションの名前
var Maximum Spectres	スペクターの最大数	[POE1] アイテムのバリエーションの名前
var Maximum number of Raised Zombies	蘇生ゾンビの最大数	[POE1] アイテムのバリエーションの名前
var Minimum Charges	最小チャージ数	[POE1] アイテムのバリエーションの名前
var Minion Damage over Time Multiplier	ミニオンの継続ダメージ倍率	[POE1] アイテムのバリエーションの名前
var Physical Damage Reduction	物理ダメージ軽減率	[POE1] アイテムのバリエーションの名前
var Phys Damage Reduction	物理ダメージ軽減率	[POE1] アイテムのバリエーションの名前
var Phys. Damage Red.	物理ダメージ軽減率	[POE1] アイテムのバリエーションの名前
var Skill Gem Levels	スキルジェムのレベル	[POE1] アイテムのバリエーションの名前
var Skill Gem Quality	スキルジェムの品質	[POE1] アイテムのバリエーションの名前
var Utility Flask Charges	ユーティリティフラスコのチャージ	[POE1] アイテムのバリエーションの名前
var Withered Effect	衰弱の効果	[POE1] アイテムのバリエーションの名前
var Attack Damage per Zombie	ゾンビごとのアタックダメージ	[POE1] アイテムのバリエーションの名前
var Block per Skeleton	スケルトンごとのブロック率	[POE1] アイテムのバリエーションの名前
var Life Regen per Zombie	ゾンビごとのライフ自動回復	[POE1] アイテムのバリエーションの名前
var Mana Regen per Spectre	スペクターごとのマナ自動回復	[POE1] アイテムのバリエーションの名前
var Minion Damage per Spectre	スペクターごとのミニオンダメージ	[POE1] アイテムのバリエーションの名前
var Speed per Raging Spirit	レイジングスピリットごとのスピード	[POE1] アイテムのバリエーションの名前
var Spell Damage per Skeleton	スケルトンごとのスペルダメージ	[POE1] アイテムのバリエーションの名前
var High Level	高レベル	[POE1] アイテムのバリエーションの名前
var Low Level	低レベル	[POE1] アイテムのバリエーションの名前
var Crushed	破砕	[POE1] アイテムのバリエーションの名前
var Quantity	アイテム数量	[POE1] アイテムのバリエーションの名前
var Skill Effect Duration	スキル効果持続時間	[POE1] アイテムのバリエーションの名前
var Effect Duration	効果持続時間	[POE1] アイテムのバリエーションの名前
var Chance to avoid Ailments	状態異常を回避する確率	[POE1] アイテムのバリエーションの名前
var Min Endurance Charge	エンデュランスチャージの最小数	[POE1] アイテムのバリエーションの名前
var Min Frenzy Charge	フレンジーチャージの最小数	[POE1] アイテムのバリエーションの名前
var Min Power Charge	パワーチャージの最小数	[POE1] アイテムのバリエーションの名前
var Minion Crit Multi	ミニオンのクリティカル倍率	[POE1] アイテムのバリエーションの名前
var Energy Shield Regen	エナジーシールド自動回復	[POE1] アイテムのバリエーションの名前
var Light and Chaos Resistances	雷と混沌の耐性	[POE1] アイテムのバリエーションの名前
var Cold and Chaos Resistances	冷気と混沌の耐性	[POE1] アイテムのバリエーションの名前
var Fire and Chaos Resistances	火と混沌の耐性	[POE1] アイテムのバリエーションの名前
var Lightning and Chaos Resistances	雷と混沌の耐性	[POE1] アイテムのバリエーションの名前
var Lucky Crit Chance while Focused	フォーカス中のクリティカル率が幸運	[POE1] アイテムのバリエーションの名前
var Impale Overwhelm	串刺しの圧倒	[POE1] アイテムのバリエーションの名前
var Accuracy Rating	命中力	[POE1] アイテムのバリエーションの名前
var Add Cold Damage	冷気ダメージ追加	[POE1] アイテムのバリエーションの名前
var Add Fire Damage	火ダメージ追加	[POE1] アイテムのバリエーションの名前
var Add Lightning Damage	雷ダメージ追加	[POE1] アイテムのバリエーションの名前
var Additional Curse	呪い追加	[POE1] アイテムのバリエーションの名前
var Arcane Surge with Spells	スペルでアーケインサージ	[POE1] アイテムのバリエーションの名前
var Block Attacks	アタックのブロック率	[POE1] アイテムのバリエーションの名前
var Chaos Res	混沌耐性	[POE1] アイテムのバリエーションの名前
var Fire as Chaos	火を混沌として追加	[POE1] アイテムのバリエーションの名前
var Cold as Chaos	冷気を混沌として追加	[POE1] アイテムのバリエーションの名前
var Lightning as Chaos	雷を混沌として追加	[POE1] アイテムのバリエーションの名前
var Crit Strike Multi	クリティカル倍率	[POE1] アイテムのバリエーションの名前
var Flask Charge on Crit	クリティカル時にフラスコチャージ	[POE1] アイテムのバリエーションの名前
var Flask Charge On Crit	クリティカル時にフラスコチャージ	[POE1] アイテムのバリエーションの名前
var Gain every second	毎秒獲得	[POE1] アイテムのバリエーションの名前
var Gain on Crit	クリティカル時に獲得	[POE1] アイテムのバリエーションの名前
var Gain on Hit	ヒット時に獲得	[POE1] アイテムのバリエーションの名前
var On Kill	倒した時に獲得	[POE1] アイテムのバリエーションの名前
var Up to Max.	最大数まで獲得	[POE1] アイテムのバリエーションの名前
var Inc. Critical Strike Chance	クリティカル率増加	[POE1] アイテムのバリエーションの名前
var Inc. Damage	ダメージ増加	[POE1] アイテムのバリエーションの名前
var Intimidate	威嚇	[POE1] アイテムのバリエーションの名前
var Unnerve	狼狽	[POE1] アイテムのバリエーションの名前
var Regen. Life	ライフ自動回復	[POE1] アイテムのバリエーションの名前
var Cannot be Stunned	スタンされない	[POE1] アイテムのバリエーションの名前
var Acceleration	加速	[POE1] アイテムのバリエーションの名前
var Brutal	残忍	[POE1] アイテムのバリエーションの名前
var Diamond	ダイアモンド	[POE1] アイテムのバリエーションの名前
var Echoing	反響	[POE1] アイテムのバリエーションの名前
var Gloom	暗闇	[POE1] アイテムのバリエーションの名前
var Greater Freezing	グレーター凍結	[POE1] アイテムのバリエーションの名前
var Greater Shocking	グレーター感電	[POE1] アイテムのバリエーションの名前
var Greater Skeletal	グレーター骨	[POE1] アイテムのバリエーションの名前
var Impenetrable	鉄壁	[POE1] アイテムのバリエーションの名前
var Replenishing	補充	[POE1] アイテムのバリエーションの名前
var Resonating	チャージ	[POE1] アイテムのバリエーションの名前
var Armour and Evasion Rating	アーマーと回避力	[POE1] アイテムのバリエーションの名前
var Evasion Rating and Energy Shield	回避力とエナジーシールド	[POE1] アイテムのバリエーションの名前
var Energy Shield and Life	エナジーシールドとライフ	[POE1] アイテムのバリエーションの名前
var Fire and Lightning Damage	火と雷のダメージ	[POE1] アイテムのバリエーションの名前
var Cast Speed with Minion Skills	ミニオンスキルのキャストスピード	[POE1] アイテムのバリエーションの名前
var Life and Mana Regen	ライフとマナの自動回復	[POE1] アイテムのバリエーションの名前
var Mana and Life Regen	マナとライフの自動回復	[POE1] アイテムのバリエーションの名前
var Life + Mana Regen	ライフとマナの自動回復	[POE1] アイテムのバリエーションの名前
var Mana + Life Regen	マナとライフの自動回復	[POE1] アイテムのバリエーションの名前
var Minion Attack Speed affects you	ミニオンのアタックスピードが自分にも影響	[POE1] アイテムのバリエーションの名前
var Minion Cast Speed affects you	ミニオンのキャストスピードが自分にも影響	[POE1] アイテムのバリエーションの名前
var Minion Damage affects you	ミニオンのダメージが自分にも影響	[POE1] アイテムのバリエーションの名前
var Attack Speed during Flask Effect	フラスコ効果中のアタックスピード	[POE1] アイテムのバリエーションの名前
var Cast Speed during Flask Effect	フラスコ効果中のキャストスピード	[POE1] アイテムのバリエーションの名前
var Crit Chance during Flask Effect	フラスコ効果中のクリティカル率	[POE1] アイテムのバリエーションの名前
var Crit Multi during Flask Effect	フラスコ効果中のクリティカル倍率	[POE1] アイテムのバリエーションの名前
var Movement Speed during Flask Effect	フラスコ効果中の移動スピード	[POE1] アイテムのバリエーションの名前
var Cold Exposure	冷気の曝露	[POE1] アイテムのバリエーションの名前
var Fire Exposure	火の曝露	[POE1] アイテムのバリエーションの名前
var Lightning Exposure	雷の曝露	[POE1] アイテムのバリエーションの名前
var Double Damage	ダブルダメージ	[POE1] アイテムのバリエーションの名前
var Immune to Curses	呪い無効	[POE1] アイテムのバリエーションの名前
var Inflict Withered	衰弱を付与	[POE1] アイテムのバリエーションの名前
var Physical Damage as a Random Element	物理ダメージをランダムな元素として追加	[POE1] アイテムのバリエーションの名前
var Take no Extra Crit Damage	クリティカルの追加ダメージを受けない	[POE1] アイテムのバリエーションの名前
var Take no Crit Damage if Recharge	リチャージ中はクリティカルの追加ダメージを受けない	[POE1] アイテムのバリエーションの名前
var Unaffected by Freeze	凍結の影響を受けない	[POE1] アイテムのバリエーションの名前
var One Modifier remaining	残りモッド 1つ	[POE1] アイテムのバリエーションの名前
var Two Modifiers remaining	残りモッド 2つ	[POE1] アイテムのバリエーションの名前
var Sirus Body	シラス(肉体)	[POE1] アイテムのバリエーションの名前
var Sirus Mind	シラス(精神)	[POE1] アイテムのバリエーションの名前
var Sirus Soul	シラス(魂)	[POE1] アイテムのバリエーションの名前
var Uber Elder	ウーバーエルダー	[POE1] アイテムのバリエーションの名前
var Animated Weapons	アニメイトウェポン	[POE1] アイテムのバリエーションの名前
var Holy Armaments	ホーリーアーマメント	[POE1] アイテムのバリエーションの名前
var Raised Spectres	スペクター蘇生	[POE1] アイテムのバリエーションの名前
var Raised Spiders	スパイダー蘇生	[POE1] アイテムのバリエーションの名前
var Raised Zombies	ゾンビ蘇生	[POE1] アイテムのバリエーションの名前
var Sentinels of Absolution	センチネルオブアブソリューション	[POE1] アイテムのバリエーションの名前
var Sentinels of Dominance	センチネルオブドミナンス	[POE1] アイテムのバリエーションの名前
var Sentinels of Purity	センチネルオブピュリティ	[POE1] アイテムのバリエーションの名前
var Summoned Golems	ゴーレム召喚	[POE1] アイテムのバリエーションの名前
var Summoned Holy Relics	ホーリーレリック召喚	[POE1] アイテムのバリエーションの名前
var Summoned Phantasms	ファンタズム召喚	[POE1] アイテムのバリエーションの名前
var Summoned Raging Spirits	レイジングスピリット召喚	[POE1] アイテムのバリエーションの名前
var Summoned Reapers	リーパー召喚	[POE1] アイテムのバリエーションの名前
var Summoned Skeletons	スケルトン召喚	[POE1] アイテムのバリエーションの名前
var Summoned Spectral Wolves	スペクトラルウルフ召喚	[POE1] アイテムのバリエーションの名前
var +2 AoE Gems + inc AoE	範囲ジェム +2と効果範囲増加	[POE1] アイテムのバリエーションの名前
var +2 Gems	ジェム +2	[POE1] アイテムのバリエーションの名前
var +2 Melee Gems + Strike Range	近接ジェム +2とストライク距離	[POE1] アイテムのバリエーションの名前
var +2 Proj Gems + Pierce	投射物ジェム +2と貫通	[POE1] アイテムのバリエーションの名前
var Additional Minions + Minion Life	ミニオン追加とミニオンのライフ	[POE1] アイテムのバリエーションの名前
var Attack/Cast Speed if consumed corpse	死体を消費した時のアタック/キャストスピード	[POE1] アイテムのバリエーションの名前
var Damage if consumed corpse	死体を消費した時のダメージ	[POE1] アイテムのバリエーションの名前
var Avoid Elemental Damage	元素ダメージの回避	[POE1] アイテムのバリエーションの名前
var Dexterity and Quality	器用さと品質	[POE1] アイテムのバリエーションの名前
var Intelligence and Quality	知性と品質	[POE1] アイテムのバリエーションの名前
var Strength and Quality	筋力と品質	[POE1] アイテムのバリエーションの名前
var Focus Ailment Duration	フォーカスと状態異常の持続時間	[POE1] アイテムのバリエーションの名前
var Focus Spell Trigger	フォーカス時にスペルをトリガー	[POE1] アイテムのバリエーションの名前
var Focus Shock Nearby Enemies	フォーカス時に近くの敵を感電	[POE1] アイテムのバリエーションの名前
var Inc Corpse Life	死体のライフ増加	[POE1] アイテムのバリエーションの名前
var Inc Evasion while Focused	フォーカス中の回避力増加	[POE1] アイテムのバリエーションの名前
var Mine Laying Speed	マイン設置スピード	[POE1] アイテムのバリエーションの名前
var Physical Damage Reduction while Focused	フォーカス中の物理ダメージ軽減率	[POE1] アイテムのバリエーションの名前
var Global Crit Chance	グローバルクリティカル率	[POE1] アイテムのバリエーションの名前
var Brittle	脆弱	[POE1] アイテムのバリエーションの名前
var Sap	消耗	[POE1] アイテムのバリエーションの名前
var Scorch	焦げ	[POE1] アイテムのバリエーションの名前
var Murderous	凶暴な眼	[POE1] アイテムのバリエーションの名前
var Searching	探索する眼	[POE1] アイテムのバリエーションの名前
var Grant Elusive	身躱しを付与	[POE1] アイテムのバリエーションの名前
var Ignore Phys. Dmg. Reduction	物理ダメージ軽減率を無視	[POE1] アイテムのバリエーションの名前
var Ignore resistances	耐性を無視	[POE1] アイテムのバリエーションの名前
var Less souls	必要なソウルの減少	[POE1] アイテムのバリエーションの名前
var Lucky Damage	ダメージが幸運	[POE1] アイテムのバリエーションの名前
var More Damage	ダメージ上昇	[POE1] アイテムのバリエーションの名前
var Proj. Speed	投射物スピード	[POE1] アイテムのバリエーションの名前
var Regain Souls	ソウルの再獲得	[POE1] アイテムのバリエーションの名前
var Soul Gain Prevention Duration	ソウル獲得不能の持続時間	[POE1] アイテムのバリエーションの名前
var Tailwind	追い風	[POE1] アイテムのバリエーションの名前
var Penetration	耐性貫通	[POE1] アイテムのバリエーションの名前
var Proliferation	拡散	[POE1] アイテムのバリエーションの名前
var Adds 1 Small Passive Skill	小さなパッシブスキル 1個追加	[POE1] アイテムのバリエーションの名前
var Adds 3 Small Passive Skills	小さなパッシブスキル 3個追加	[POE1] アイテムのバリエーションの名前
var Adds 5 Small Passive Skills	小さなパッシブスキル 5個追加	[POE1] アイテムのバリエーションの名前
var Adds 7 Small Passive Skills	小さなパッシブスキル 7個追加	[POE1] アイテムのバリエーションの名前
var Arbalists Allowed	アーバリストに有効	[POE1] アイテムのバリエーションの名前
var Chains	連鎖	[POE1] アイテムのバリエーションの名前
var Splits	分岐	[POE1] アイテムのバリエーションの名前
var Deal Double Damage	ダブルダメージ	[POE1] アイテムのバリエーションの名前
var Ignite Freeze Shock	発火・凍結・感電	[POE1] アイテムのバリエーションの名前
var Inflict Cold Exposureon Hit	ヒット時に冷気の曝露	[POE1] アイテムのバリエーションの名前
var Phys Damage Add As Cold	物理ダメージを冷気として追加	[POE1] アイテムのバリエーションの名前
var Phys Damage Add As Fire	物理ダメージを火として追加	[POE1] アイテムのバリエーションの名前
var Phys Damage Add As Lightning	物理ダメージを雷として追加	[POE1] アイテムのバリエーションの名前
var Phys Damage Convert To Cold	物理ダメージを冷気に変換	[POE1] アイテムのバリエーションの名前
var Phys Damage Convert To Fire	物理ダメージを火に変換	[POE1] アイテムのバリエーションの名前
var Phys Damage Convert To Lightning	物理ダメージを雷に変換	[POE1] アイテムのバリエーションの名前
var Phys Added As Fire	物理を火として追加	[POE1] アイテムのバリエーションの名前
var Phys Added As Lightning	物理を雷として追加	[POE1] アイテムのバリエーションの名前
var Phys Converted To Cold	物理を冷気に変換	[POE1] アイテムのバリエーションの名前
var Phys Converted To Fire	物理を火に変換	[POE1] アイテムのバリエーションの名前
var Phys Converted To Lightning	物理を雷に変換	[POE1] アイテムのバリエーションの名前
var Additional Armour	アーマー追加	[POE1] アイテムのバリエーションの名前
var Additional Block	ブロック率追加	[POE1] アイテムのバリエーションの名前
var Additional Spell Block	スペルブロック率追加	[POE1] アイテムのバリエーションの名前
var Additional Chance To Evade	回避率追加	[POE1] アイテムのバリエーションの名前
var Additional Crit Strike Chance	クリティカル率追加	[POE1] アイテムのバリエーションの名前
var Blind Enemies When Hit	ヒットを受けた時に敵を盲目	[POE1] アイテムのバリエーションの名前
var Chance For Double Damage	ダブルダメージの確率	[POE1] アイテムのバリエーションの名前
var Chance To Impale	串刺しの確率	[POE1] アイテムのバリエーションの名前
var Chance to Suppress Spells	スペルダメージ抑制確率	[POE1] アイテムのバリエーションの名前
var Consecrated Ground Effect Lingers For Ms After Leaving The Area	神聖領域から離れた後も効果が続く	[POE1] アイテムのバリエーションの名前
var Consecrated Ground Enemy Damage Taken	神聖領域の敵が受けるダメージ	[POE1] アイテムのバリエーションの名前
var Cooldown Recovery For Movement Skills	移動スキルのクールダウン解消レート	[POE1] アイテムのバリエーションの名前
var Crit Strike Chance Against Enemies On Consecrated Ground	神聖領域の敵へのクリティカル率	[POE1] アイテムのバリエーションの名前
var Crit Strikes Penetrates Ele Resistances	クリティカルの元素耐性貫通	[POE1] アイテムのバリエーションの名前
var Damage Life Leech	ダメージのライフリーチ	[POE1] アイテムのバリエーションの名前
var Fire Damage Life Leech	火ダメージのライフリーチ	[POE1] アイテムのバリエーションの名前
var Lightning Damage ES Leech	雷ダメージの ES リーチ	[POE1] アイテムのバリエーションの名前
var Lightning Damage Mana Leech	雷ダメージのマナリーチ	[POE1] アイテムのバリエーションの名前
var Damage Taken From Mana Before Life	ライフより先にマナで受けるダメージ	[POE1] アイテムのバリエーションの名前
var Damage Taken Gained As Mana	受けたダメージをマナとして獲得	[POE1] アイテムのバリエーションの名前
var Debuffs Expire Faster	デバフが速く消える	[POE1] アイテムのバリエーションの名前
var ES Per Hit	ヒットごとの ES	[POE1] アイテムのバリエーションの名前
var ES Recovery Rate	ES の回復レート	[POE1] アイテムのバリエーションの名前
var ES Regen	ES の自動回復	[POE1] アイテムのバリエーションの名前
var Faster Start Of Recharge	リチャージの開始が速い	[POE1] アイテムのバリエーションの名前
var Flat Life Regen	ライフ自動回復(固定値)	[POE1] アイテムのバリエーションの名前
var Percent Life Regen	ライフ自動回復(%)	[POE1] アイテムのバリエーションの名前
var Gain Arcane Surge For 4 Seconds When You Create Consecrated Ground	神聖領域を作った時に4秒間アーケインサージ	[POE1] アイテムのバリエーションの名前
var Gain Onslaught On Kill	倒した時に猛攻	[POE1] アイテムのバリエーションの名前
var Gain Phasing	透明化を獲得	[POE1] アイテムのバリエーションの名前
var Impale Additional Hits	串刺しのヒット追加	[POE1] アイテムのバリエーションの名前
var Inc Attack Damage	アタックダメージ増加	[POE1] アイテムのバリエーションの名前
var Inc Attack Speed	アタックスピード増加	[POE1] アイテムのバリエーションの名前
var Inc Cold Damage	冷気ダメージ増加	[POE1] アイテムのバリエーションの名前
var Inc Fire Damage	火ダメージ増加	[POE1] アイテムのバリエーションの名前
var Inc Lightning Damage	雷ダメージ増加	[POE1] アイテムのバリエーションの名前
var Inc Phys Damage	物理ダメージ増加	[POE1] アイテムのバリエーションの名前
var Inc Movement Speed	移動スピード増加	[POE1] アイテムのバリエーションの名前
var Inc Crit Strike Chance	クリティカル率増加	[POE1] アイテムのバリエーションの名前
var Inc Crit Strike Mult	クリティカル倍率増加	[POE1] アイテムのバリエーションの名前
var Intimidate On Hit	ヒット時に威嚇	[POE1] アイテムのバリエーションの名前
var Life And ES Recovery Rate	ライフと ES の回復レート	[POE1] アイテムのバリエーションの名前
var Life Gain Per Hit	ヒットごとのライフ	[POE1] アイテムのバリエーションの名前
var Life Recovery From Flasks	フラスコのライフ回復	[POE1] アイテムのバリエーションの名前
var Life Recovery Rate	ライフの回復レート	[POE1] アイテムのバリエーションの名前
var Mana Recovery Rate	マナの回復レート	[POE1] アイテムのバリエーションの名前
var Mana Added As ES	マナを ES として追加	[POE1] アイテムのバリエーションの名前
var Maximum ES Per Second To Maximum ES Leech Rate	毎秒の ES リーチ量の最大値	[POE1] アイテムのバリエーションの名前
var Recover Mana On Skill Use	スキル使用時にマナ回復	[POE1] アイテムのバリエーションの名前
var Red. Extra Damage From Crits	クリティカルの追加ダメージ減少	[POE1] アイテムのバリエーションの名前
var Red. Mana Cost	マナコスト減少	[POE1] アイテムのバリエーションの名前
var Red. Mana Cost Non Channelled	チャネリング以外のマナコスト減少	[POE1] アイテムのバリエーションの名前
var Red. Reflected Ele Damage	受ける反射元素ダメージ減少	[POE1] アイテムのバリエーションの名前
var Red. Reflected Phys Damage	受ける反射物理ダメージ減少	[POE1] アイテムのバリエーションの名前
var Take Phys As Cold	物理を冷気として受ける	[POE1] アイテムのバリエーションの名前
var Take Phys As Ice	物理を冷気として受ける	[POE1] アイテムのバリエーションの名前
var Take Phys As Fire	物理を火として受ける	[POE1] アイテムのバリエーションの名前
var Take Phys As Lightning	物理を雷として受ける	[POE1] アイテムのバリエーションの名前
var Purity Of Elements	=Purity of Elements	[POE1] アイテムのバリエーションの名前
var Purity Of Fire	=Purity of Fire	[POE1] アイテムのバリエーションの名前
var Purity Of Ice	=Purity of Ice	[POE1] アイテムのバリエーションの名前
var Purity Of Lightning	=Purity of Lightning	[POE1] アイテムのバリエーションの名前
var Unaffected By Ele Weakness	エレメンタルウィークネスの影響を受けない	[POE1] アイテムのバリエーションの名前
var Unaffected By Conductivity	コンダクティビティの影響を受けない	[POE1] アイテムのバリエーションの名前
var Unaffected By Enfeeble	エンフィーブルの影響を受けない	[POE1] アイテムのバリエーションの名前
var Unaffected By Flammability	フラマビリティの影響を受けない	[POE1] アイテムのバリエーションの名前
var Unaffected By Frostbite	フロストバイトの影響を受けない	[POE1] アイテムのバリエーションの名前
var Unaffected By Vulnerability	ヴァルナラビリティの影響を受けない	[POE1] アイテムのバリエーションの名前
var Unaffected By Temporal Chains	テンポラルチェインズの影響を受けない	[POE1] アイテムのバリエーションの名前
var Your Ailments Deal Damage Faster	状態異常が速くダメージを与える	[POE1] アイテムのバリエーションの名前
var Rhoa	ロア	[POE1] アイテムのバリエーションの名前
var Snake	スネーク	[POE1] アイテムのバリエーションの名前
var Ursa	ウルサ	[POE1] アイテムのバリエーションの名前
var Attacks Cannot Be Blocked	アタックがブロックされない	[POE1] アイテムのバリエーションの名前
var Avoid Chained Projectiles	連鎖した投射物の回避	[POE1] アイテムのバリエーションの名前
var Burning Ground Immune	火傷領域無効	[POE1] アイテムのバリエーションの名前
var Chilled Ground Immune	冷却領域無効	[POE1] アイテムのバリエーションの名前
var Desecrated Ground Immune	汚染領域無効	[POE1] アイテムのバリエーションの名前
var Shocked Ground Immune	感電領域無効	[POE1] アイテムのバリエーションの名前
var Charges cannot be stolen	チャージを奪われない	[POE1] アイテムのバリエーションの名前
var Enemies Cannot Leech Life	敵がライフをリーチできない	[POE1] アイテムのバリエーションの名前
var No Enemy Pen	敵の耐性貫通無効	[POE1] アイテムのバリエーションの名前
var No Monster Suppress	モンスターの抑制無効	[POE1] アイテムのバリエーションの名前
var Reduced Curse Effect	受ける呪いの効果減少	[POE1] アイテムのバリエーションの名前
var Reduced Extra Damage from Crits	クリティカルの追加ダメージ減少	[POE1] アイテムのバリエーションの名前
var Reflect Immune	反射ダメージ無効	[POE1] アイテムのバリエーションの名前
var Very Large Ring	特大リング	[POE2] アイテムのバリエーションの名前
var Massive Ring	巨大リング	[POE2] アイテムのバリエーションの名前
var Very Small Ring	極小リング	[POE2] アイテムのバリエーションの名前
var Medium-Small Ring	中小リング	[POE2] アイテムのバリエーションの名前
var Medium-Large Ring	中大リング	[POE2] アイテムのバリエーションの名前
var Allocated Non Notables Grant Nothing	取得した通常のノードは効果なし	[POE2] アイテムのバリエーションの名前
var Grant Stats From Non Notables	通常のノードの効果を獲得	[POE2] アイテムのバリエーションの名前
var Damage As Chaos	ダメージを混沌として追加	[POE2] アイテムのバリエーションの名前
var Damage As Cold	ダメージを冷気として追加	[POE2] アイテムのバリエーションの名前
var Damage As Fire	ダメージを火として追加	[POE2] アイテムのバリエーションの名前
var Damage As Lightning	ダメージを雷として追加	[POE2] アイテムのバリエーションの名前
var Freeze Duration On Self	自分への凍結の持続時間	[POE2] アイテムのバリエーションの名前
var Ignite Duration On Self	自分への発火の持続時間	[POE2] アイテムのバリエーションの名前
var Shock Duration On Self	自分への感電の持続時間	[POE2] アイテムのバリエーションの名前
var Increased Life	ライフ増加	[POE2] アイテムのバリエーションの名前
var Increased Mana	マナ増加	[POE2] アイテムのバリエーションの名前
var Max Chaos Resistance	混沌耐性の最大値	[POE2] アイテムのバリエーションの名前
var Max Cold Resistance	冷気耐性の最大値	[POE2] アイテムのバリエーションの名前
var Max Fire Resistance	火耐性の最大値	[POE2] アイテムのバリエーションの名前
var Max Lightning Resistance	雷耐性の最大値	[POE2] アイテムのバリエーションの名前
var Max Res	最大耐性	[POE2] アイテムのバリエーションの名前
var Percent Dexterity	器用さ(%)	[POE2] アイテムのバリエーションの名前
var Percent Intelligence	知性(%)	[POE2] アイテムのバリエーションの名前
var Percent Strength	筋力(%)	[POE2] アイテムのバリエーションの名前
var All Resistances	全耐性	[POE2] アイテムのバリエーションの名前
var Reduced Crit Damage	受けるクリティカルダメージ減少	[POE2] アイテムのバリエーションの名前
var Equipment	装備	[POE2] アイテムのバリエーションの名前
var Boar	ボア	[POE2] アイテムのバリエーションの名前
var Cat	キャット	[POE2] アイテムのバリエーションの名前
var Owl	フクロウ	[POE2] アイテムのバリエーションの名前
var Ox	オックス	[POE2] アイテムのバリエーションの名前
var Primate	霊長類	[POE2] アイテムのバリエーションの名前
var Stag	スタッグ	[POE2] アイテムのバリエーションの名前
var Wolf	ウルフ	[POE2] アイテムのバリエーションの名前
var Amanamu	アマナム	[POE2] アイテムのバリエーションの名前
var Kurgal	クルガル	[POE2] アイテムのバリエーションの名前
var Ulaman	ウラマン	[POE2] アイテムのバリエーションの名前
var Tecrod	テクロッド	[POE2] アイテムのバリエーションの名前
var Kulemak	クーラマク	[POE2] アイテムのバリエーションの名前
var Medved	メドヴェッド	[POE2] アイテムのバリエーションの名前
var Olroth	オルロス	[POE2] アイテムのバリエーションの名前
var Vorana	ヴォラナ	[POE2] アイテムのバリエーションの名前
var Chaos Damage and Curse	混沌ダメージと呪い	[POE2] アイテムのバリエーションの名前
var Chaos Damage and Explode	混沌ダメージと爆発	[POE2] アイテムのバリエーションの名前
var Elemental Damage and Ailment Duration	元素ダメージと状態異常の持続時間	[POE2] アイテムのバリエーションの名前
var Spell Physical Damage and Bleed Chance	スペルの物理ダメージと出血確率	[POE2] アイテムのバリエーションの名前
var Spirit and Spirit Reservation Efficiency	スピリットとスピリットのリザーブ効率	[POE2] アイテムのバリエーションの名前
var 2 Sinister Sockets	不吉のジュエルソケット 2個	[POE2] アイテムのバリエーションの名前
var 3 Sinister Sockets	不吉のジュエルソケット 3個	[POE2] アイテムのバリエーションの名前
var 4 Sinister Sockets	不吉のジュエルソケット 4個	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Doubled Power	アビスの消耗: 力が2倍	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Hinders	アビスの消耗: 阻害	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Increased Effect	アビスの消耗: 効果増加	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Infinite Duration	アビスの消耗: 持続時間が無限	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Onslaught Chance	アビスの消耗: 猛攻の確率	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Prevents Crits	アビスの消耗: クリティカルを防ぐ	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Rage	アビスの消耗: 憤怒	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Reduces Fire Res	アビスの消耗: 火耐性を下げる	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Reduces Cold Res	アビスの消耗: 冷気耐性を下げる	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Reduces Lightning Res	アビスの消耗: 雷耐性を下げる	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Accuracy Rating Plus Percent	アビスの消耗: 命中力(%)	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Debilitates	アビスの消耗: 弱体化	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Instant Mana Leech Percent	アビスの消耗: マナリーチの即時回復	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Instant Life Leech Percent	アビスの消耗: ライフリーチの即時回復	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Phys Explode	アビスの消耗: 物理の爆発	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Prevents Ele Ailments	アビスの消耗: 元素状態異常を防ぐ	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Revive Chance	アビスの消耗: 復活の確率	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Volatility	アビスの消耗: ボラティリティ	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Wither Chance	アビスの消耗: 衰弱の確率	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Ailment Chance Plus Percent	アビスの消耗: 状態異常の確率(%)	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Blinds	アビスの消耗: 盲目	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Grants Flask Charges	アビスの消耗: フラスコチャージを付与	[POE2] アイテムのバリエーションの名前
var Abyssal Wasting Immobilisation Buildup	アビスの消耗: 移動不可の蓄積	[POE2] アイテムのバリエーションの名前
var Armour Applies To Elemental Damage	アーマーを元素ダメージにも適用	[POE2] アイテムのバリエーションの名前
var Damage As Extra Fire	ダメージを追加の火として獲得	[POE2] アイテムのバリエーションの名前
var Damage As Extra Cold	ダメージを追加の冷気として獲得	[POE2] アイテムのバリエーションの名前
var Damage As Extra Lightning	ダメージを追加の雷として獲得	[POE2] アイテムのバリエーションの名前
var Faster Cursed Activation	呪いの発動が速い	[POE2] アイテムのバリエーションの名前
var Flat Spirit If At Least 200 Strength	筋力200以上でスピリット追加	[POE2] アイテムのバリエーションの名前
var Flat Spirit If At Least 200 Intelligence	知性200以上でスピリット追加	[POE2] アイテムのバリエーションの名前
var Flat Spirit If At Least 200 Dexterity	器用さ200以上でスピリット追加	[POE2] アイテムのバリエーションの名前
var Hybrid Armour And Armour Elemental	アーマーと元素ダメージへの適用	[POE2] アイテムのバリエーションの名前
var Hybrid Slow And Slow On Self	減速と自分への減速	[POE2] アイテムのバリエーションの名前
var Hybrid Strength Percent Gain As Fire	筋力と火として獲得	[POE2] アイテムのバリエーションの名前
var Hybrid Intelligence Percent Gain As Cold	知性と冷気として獲得	[POE2] アイテムのバリエーションの名前
var Hybrid Dexterity And Gain As Lightning	器用さと雷として獲得	[POE2] アイテムのバリエーションの名前
var Hybrid Cast Speed And Arcane Surge On Minion Death	キャストスピードとミニオン死亡時のアーケインサージ	[POE2] アイテムのバリエーションの名前
var Hybrid Attack Speed And Onslaught On Minion Death	アタックスピードとミニオン死亡時の猛攻	[POE2] アイテムのバリエーションの名前
var Hybrid Energy Shield And Delay	エナジーシールドとリチャージの速さ	[POE2] アイテムのバリエーションの名前
var Hybrid Mana Percent Taken Before Life	マナとライフより先に受けるダメージ	[POE2] アイテムのバリエーションの名前
var Hybrid Chain Terrain And Fork	地形での連鎖と分岐	[POE2] アイテムのバリエーションの名前
var Hybrid Evasion And Deflection	回避力と受け流し	[POE2] アイテムのバリエーションの名前
var Hybrid Life Recover Life On Death	ライフと死亡時のライフ回復	[POE2] アイテムのバリエーションの名前
var Ignite Magnitude	発火の強度	[POE2] アイテムのバリエーションの名前
var Chill Magnitude	冷却の強度	[POE2] アイテムのバリエーションの名前
var Shock Magnitude	感電の強度	[POE2] アイテムのバリエーションの名前
var Increased Armour Percent	アーマー増加	[POE2] アイテムのバリエーションの名前
var Increased Evasion Percent	回避力増加	[POE2] アイテムのバリエーションの名前
var Increased Energy Shield Percent	エナジーシールド増加	[POE2] アイテムのバリエーションの名前
var Increased Spirit Percent	スピリット増加	[POE2] アイテムのバリエーションの名前
var Increased Strength Percent	筋力増加	[POE2] アイテムのバリエーションの名前
var Increased Intelligence Percent	知性増加	[POE2] アイテムのバリエーションの名前
var Increased Dexterity Percent	器用さ増加	[POE2] アイテムのバリエーションの名前
var Increased Curse Area Of Effect	呪いの効果範囲増加	[POE2] アイテムのバリエーションの名前
var Increased Spell Area Of Effect	スペルの効果範囲増加	[POE2] アイテムのバリエーションの名前
var Increased Attack Area Of Effect	アタックの効果範囲増加	[POE2] アイテムのバリエーションの名前
var Increased Debuff Slow Magnitude	デバフの減速の強度増加	[POE2] アイテムのバリエーションの名前
var Max Endurance Charges	エンデュランスチャージの最大数	[POE2] アイテムのバリエーションの名前
var Maximum Power Charges	パワーチャージの最大数	[POE2] アイテムのバリエーションの名前
var Maximum Frenzy Charges	フレンジーチャージの最大数	[POE2] アイテムのバリエーションの名前
var Maximum Life Percent	最大ライフ(%)	[POE2] アイテムのバリエーションの名前
var Maximum Mana Percent	最大マナ(%)	[POE2] アイテムのバリエーションの名前
var Reduced Incoming Critical Bonus	受けるクリティカルダメージ減少	[POE2] アイテムのバリエーションの名前
var Reduced Incoming Debuff Slow Potency	受ける減速の強度減少	[POE2] アイテムのバリエーションの名前
var Reduced Movement Penalty	移動ペナルティ減少	[POE2] アイテムのバリエーションの名前
var Skill Effect Duration	スキル効果持続時間	[POE2] アイテムのバリエーションの名前
var Spirit Efficiency	スピリットのリザーブ効率	[POE2] アイテムのバリエーションの名前
var Thorns From Consuming Endurance	エンデュランスチャージ消費時の棘	[POE2] アイテムのバリエーションの名前
var You And Ally Chaos Resistance	自分と味方の混沌耐性	[POE2] アイテムのバリエーションの名前
var You And Ally Cooldown Presence	自分と味方のクールダウン解消	[POE2] アイテムのバリエーションの名前
var You And Ally Cast Speed	自分と味方のキャストスピード	[POE2] アイテムのバリエーションの名前
var You And Ally Accuracy Rating Percent	自分と味方の命中力	[POE2] アイテムのバリエーションの名前
var You And Ally Increased Attack Speed	自分と味方のアタックスピード	[POE2] アイテムのバリエーションの名前
var Critical Strike Chance Percent	クリティカル率(%)	[POE2] アイテムのバリエーションの名前
var Critical Damage Bonus	クリティカルダメージボーナス	[POE2] アイテムのバリエーションの名前
var Damage Taken From Mana Before Life	ライフより先にマナで受けるダメージ	[POE2] アイテムのバリエーションの名前
var Enemies Dying In Presence Recover Mana	存在下の敵の死亡時にマナ回復	[POE2] アイテムのバリエーションの名前
var Enemies Dying In Presence Recover Life	存在下の敵の死亡時にライフ回復	[POE2] アイテムのバリエーションの名前
var Faster Start Of Energy Shield Recharge	エナジーシールドのリチャージ開始が速い	[POE2] アイテムのバリエーションの名前
var Gain Arcane Surge On Minion Death	ミニオン死亡時にアーケインサージ	[POE2] アイテムのバリエーションの名前
var Gain Onslaught Surge On Minion Death	ミニオン死亡時に猛攻	[POE2] アイテムのバリエーションの名前
var Mana Regen While Surrounded	包囲されている時のマナ自動回復	[POE2] アイテムのバリエーションの名前
var Life Regen While Surrounded	包囲されている時のライフ自動回復	[POE2] アイテムのバリエーションの名前
var Meta Skills Generate Increased Energy	メタスキルのエナジー獲得増加	[POE2] アイテムのバリエーションの名前
var Percent Cast Speed Per Spirit	スピリットごとのキャストスピード	[POE2] アイテムのバリエーションの名前
var Percent Attack Speed Per Spirit	スピリットごとのアタックスピード	[POE2] アイテムのバリエーションの名前
var Skill Cost Efficiency From Consuming Power	パワーチャージ消費時のコスト効率	[POE2] アイテムのバリエーションの名前
var Triggered Skills Deal Increased Damage	トリガーしたスキルのダメージ増加	[POE2] アイテムのバリエーションの名前
var Additional Projectile Chance While Forking	分岐時の投射物追加の確率	[POE2] アイテムのバリエーションの名前
var Evasion Applies To Deflect Rating	回避力を受け流し力に適用	[POE2] アイテムのバリエーションの名前
var Life Leech Amount From Consuming Frenzy	フレンジーチャージ消費時のライフリーチ量	[POE2] アイテムのバリエーションの名前
var Projectile Chance To Chain Terrain	投射物が地形で連鎖する確率	[POE2] アイテムのバリエーションの名前
var Prefix	プレフィックス	[POE2] アイテムのバリエーションの名前
var Suffix	サフィックス	[POE2] アイテムのバリエーションの名前
var Aggravate Bleed On Attack Hit Chance	アタックヒット時に出血を悪化	[POE2] アイテムのバリエーションの名前
var Attack Speed Percent If Rare Or Unique Enemy Nearby	レアかユニークの敵が近くにいる時のアタックスピード	[POE2] アイテムのバリエーションの名前
var Body Armour From Body Armour	胴体防具のアーマー	[POE2] アイテムのバリエーションの名前
var Evasion Rating From Body Armour	胴体防具の回避力	[POE2] アイテムのバリエーションの名前
var Maximum Energy Shield From Body Armour	胴体防具のエナジーシールド	[POE2] アイテムのバリエーションの名前
var Thorns From Percent Body Armour	胴体防具のアーマーによる棘	[POE2] アイテムのバリエーションの名前
var Chance To Pierce	貫通の確率	[POE2] アイテムのバリエーションの名前
var Charm Chance To Use Other Charm	ほかのチャームも使用する確率	[POE2] アイテムのバリエーションの名前
var Charm Effect	チャームの効果	[POE2] アイテムのバリエーションの名前
var Charm Recover Mana On Use	チャーム使用時にマナ回復	[POE2] アイテムのバリエーションの名前
var Culling Strike Threshold	カリングストライクの閾値	[POE2] アイテムのバリエーションの名前
var Damage Gained As Chaos	ダメージを混沌として獲得	[POE2] アイテムのバリエーションの名前
var Damage Gained As Cold	ダメージを冷気として獲得	[POE2] アイテムのバリエーションの名前
var Damage Gained As Fire	ダメージを火として獲得	[POE2] アイテムのバリエーションの名前
var Damage Gained As Lightning	ダメージを雷として獲得	[POE2] アイテムのバリエーションの名前
var Damage While In Presence Of Companion	コンパニオンが存在下にいる時のダメージ	[POE2] アイテムのバリエーションの名前
var Elemental Exposure Effect	元素の曝露の効果	[POE2] アイテムのバリエーションの名前
var Flask Life Regen For XSeconds	フラスコ使用後のライフ自動回復	[POE2] アイテムのバリエーションの名前
var Global Cooldown Recovery	クールダウン解消レート	[POE2] アイテムのバリエーションの名前
var Ice Crystal Maximum Life	氷の結晶の最大ライフ	[POE2] アイテムのバリエーションの名前
var Increased Skill Speed	スキルスピード増加	[POE2] アイテムのバリエーションの名前
var Lucky Lightning Damage Chance Percent	雷ダメージが幸運になる確率	[POE2] アイテムのバリエーションの名前
var Mana Cost Efficiency	マナコスト効率	[POE2] アイテムのバリエーションの名前
var Mana Regeneration Rate While Moving	移動中のマナ自動回復レート	[POE2] アイテムのバリエーションの名前
var Maximum Elemental Resistance	元素耐性の最大値	[POE2] アイテムのバリエーションの名前
var Minion Life Gain As Energy Shield	ミニオンのライフをエナジーシールドとして獲得	[POE2] アイテムのバリエーションの名前
var Minion Life Regeneration	ミニオンのライフ自動回復	[POE2] アイテムのバリエーションの名前
var Minion Revive Speed	ミニオンの復活スピード	[POE2] アイテムのバリエーションの名前
var Percent Of Leech Is Instant	リーチの即時回復	[POE2] アイテムのバリエーションの名前
var Physical Damage Prevented Recoup	防いだ物理ダメージの回収	[POE2] アイテムのバリエーションの名前
var Recoup Speed	回収の速さ	[POE2] アイテムのバリエーションの名前
var Recover Life On Killing Poisoned Enemy	毒状態の敵を倒した時にライフ回復	[POE2] アイテムのバリエーションの名前
var Thorns Critical Strike Chance	棘のクリティカル率	[POE2] アイテムのバリエーションの名前
var Triggers Refund Energy Spent	トリガー時にエナジーを返還	[POE2] アイテムのバリエーションの名前
var Ailment Chance	状態異常の確率	[POE2] アイテムのバリエーションの名前
var Ailment Thresholdfrom Energy Shield	エナジーシールドによる状態異常閾値	[POE2] アイテムのバリエーションの名前
var Base Chance To Bleed	出血の確率	[POE2] アイテムのバリエーションの名前
var Base Chance To Poison	毒の確率	[POE2] アイテムのバリエーションの名前
var Crit Chance For Jewel	クリティカル率	[POE2] アイテムのバリエーションの名前
var Crit Multiplier For Jewel	クリティカルダメージボーナス	[POE2] アイテムのバリエーションの名前
var Damage Removed From Mana Before Life	ライフより先にマナで受けるダメージ	[POE2] アイテムのバリエーションの名前
var Debuff Time Passed	デバフが速く消える	[POE2] アイテムのバリエーションの名前
var Faster Ailment Damage For Jewel	状態異常が速くダメージを与える	[POE2] アイテムのバリエーションの名前
var Flask Duration	フラスコの持続時間	[POE2] アイテムのバリエーションの名前
var Gain Rage When Hit	ヒットを受けた時に憤怒	[POE2] アイテムのバリエーションの名前
var Rage On Hit	ヒット時に憤怒	[POE2] アイテムのバリエーションの名前
var Increased Ailment Threshold	状態異常閾値増加	[POE2] アイテムのバリエーションの名前
var Increased Stun Threshold	スタン閾値増加	[POE2] アイテムのバリエーションの名前
var Increased Attack Speed	アタックスピード増加	[POE2] アイテムのバリエーションの名前
var Increased Cast Speed For Jewel	キャストスピード増加	[POE2] アイテムのバリエーションの名前
var Increased Flask Charges Gained	フラスコチャージ獲得量増加	[POE2] アイテムのバリエーションの名前
var Life Cost	ライフコスト	[POE2] アイテムのバリエーションの名前
var Life Recoup For Jewel	ライフの回収	[POE2] アイテムのバリエーションの名前
var Life Regeneration Rate	ライフ自動回復レート	[POE2] アイテムのバリエーションの名前
var Mana Gained On Kill Percentage	倒した時にマナ回復	[POE2] アイテムのバリエーションの名前
var Maximum Life On Kill Percent	倒した時にライフ回復	[POE2] アイテムのバリエーションの名前
var Mana Regeneration	マナ自動回復	[POE2] アイテムのバリエーションの名前
var Maximum Cold Resist	冷気耐性の最大値	[POE2] アイテムのバリエーションの名前
var Maximum Fire Resist	火耐性の最大値	[POE2] アイテムのバリエーションの名前
var Maximum Lightning Resist	雷耐性の最大値	[POE2] アイテムのバリエーションの名前
var Minion Attack Speed And Cast Speed	ミニオンのアタックスピードとキャストスピード	[POE2] アイテムのバリエーションの名前
var Minion Critical Strike Chance Increase	ミニオンのクリティカル率増加	[POE2] アイテムのバリエーションの名前
var Minion Elemental Resistance	ミニオンの元素耐性	[POE2] アイテムのバリエーションの名前
var Minion Physical Damage Reduction	ミニオンの物理ダメージ軽減率	[POE2] アイテムのバリエーションの名前
var Movement Velocity	移動スピード	[POE2] アイテムのバリエーションの名前
var Slow Potency	減速の強度	[POE2] アイテムのバリエーションの名前
var Spell Crit Multiplier For Jewel	スペルのクリティカルダメージボーナス	[POE2] アイテムのバリエーションの名前
var Spell Critical Strike Chance	スペルのクリティカル率	[POE2] アイテムのバリエーションの名前
var Stun Damage Increase	スタンの蓄積増加	[POE2] アイテムのバリエーションの名前
var Stun Thresholdfrom Energy Shield	エナジーシールドによるスタン閾値	[POE2] アイテムのバリエーションの名前
var Andvarius	=Andvarius	[POE2] アイテムのバリエーションの名前
var Bereks Grip	=Berek's Grip	[POE2] アイテムのバリエーションの名前
var Bereks Pass	=Berek's Pass	[POE2] アイテムのバリエーションの名前
var Bereks Respite	=Berek's Respite	[POE2] アイテムのバリエーションの名前
var Blackflame	=Blackflame	[POE2] アイテムのバリエーションの名前
var Blackheart	=Blackheart	[POE2] アイテムのバリエーションの名前
var Burrower	=The Burrower	[POE2] アイテムのバリエーションの名前
var Bursting Decay	=Bursting Decay	[POE2] アイテムのバリエーションの名前
var Call Brotherhood	=Call of the Brotherhood	[POE2] アイテムのバリエーションの名前
var Doedres	=Doedre's Damning	[POE2] アイテムのバリエーションの名前
var Evergrasping	=Evergrasping Ring	[POE2] アイテムのバリエーションの名前
var Gifts Above	=Gifts from Above	[POE2] アイテムのバリエーションの名前
var Glowswarm	=Glowswarm	[POE2] アイテムのバリエーションの名前
var Heartbound	=Heartbound Loop	[POE2] アイテムのバリエーションの名前
var Icefang	=Icefang Orbit	[POE2] アイテムのバリエーションの名前
var Mings Heart	=Ming's Heart	[POE2] アイテムのバリエーションの名前
var Perandus Seal	=Perandus Seal	[POE2] アイテムのバリエーションの名前
var Prized Pain	=Prized Pain	[POE2] アイテムのバリエーションの名前
var Seed Of Cataclysm	=Seed of Cataclysm	[POE2] アイテムのバリエーションの名前
var Sekhemas Resolve	セケマの決意	[POE2] アイテムのバリエーションの名前
var The Taming	=The Taming	[POE2] アイテムのバリエーションの名前
var Thiefs Torment	=Thief's Torment	[POE2] アイテムのバリエーションの名前
var Whisper Brotherhood	=Whisper of the Brotherhood	[POE2] アイテムのバリエーションの名前
var Big Range	広い範囲	[POE2] アイテムのバリエーションの名前
var Combined With Base Gold Ring	ゴールドリングと合計	[POE2] アイテムのバリエーションの名前
var Shocked Ground Boost	感電領域の強化	[POE2] アイテムのバリエーションの名前
var Chilled Ground Boost	冷却領域の強化	[POE2] アイテムのバリエーションの名前
var Ignited Ground Boost	発火領域の強化	[POE2] アイテムのバリエーションの名前
var Elemental Ground Boost	元素領域の強化	[POE2] アイテムのバリエーションの名前
var Ignite Deals Chaos Damage Instead	発火が混沌ダメージを与える	[POE2] アイテムのバリエーションの名前
var Wither Also Increases Fire Damage	衰弱が火ダメージにも影響	[POE2] アイテムのバリエーションの名前
var Wither Never Expires On Ignited Enemies	発火状態の敵の衰弱が消えない	[POE2] アイテムのバリエーションの名前
var Cold	冷気	[POE2] アイテムのバリエーションの名前
var Fire	火	[POE2] アイテムのバリエーションの名前
var Lightning	雷	[POE2] アイテムのバリエーションの名前
var Emerald	エメラルド	[POE2] アイテムのバリエーションの名前
var Ruby	ルビー	[POE2] アイテムのバリエーションの名前
var Sapphire	サファイア	[POE2] アイテムのバリエーションの名前
var Pre #1	#1より前	[POE12] アイテムのバリエーションの形
var Current	現在	[POE12] アイテムのバリエーションの形
var Variant: # (# variants)	バリエーション: #1(#2種類)	[POE12] アイテムのバリエーションの形
var Variant: #	バリエーション: #1	[POE12] アイテムのバリエーションの形
var Variants: #	バリエーション: #1	[POE12] アイテムのバリエーションの形
var Version: #	Version: #1	[POE12] アイテムのバリエーションの形
var Exclusive to: #	リーグ限定: #1	[POE12] アイテムのバリエーションの形
var #1 Aura Effect	#1のオーラの効果	[POE12] アイテムのバリエーションの形
var #1 Effect	#1の効果	[POE12] アイテムのバリエーションの形
lg Heist	ハイスト	[POE1] アイテムの窓(限定のリーグの名前)
lg Breach	ブリーチ	[POE1] アイテムの窓(限定のリーグの名前)
lg Legion	リージョン	[POE1] アイテムの窓(限定のリーグの名前)
lg Incursion	インカージョン	[POE1] アイテムの窓(限定のリーグの名前)
lg Delve	デルヴ	[POE1] アイテムの窓(限定のリーグの名前)
lg Bestiary	ベスティアリー	[POE1] アイテムの窓(限定のリーグの名前)
lg Settlers of Kalguur	カルグールの入植者	[POE1] アイテムの窓(限定のリーグの名前)
lg Settlers	セトラーズ	[POE1] アイテムの窓(限定のリーグの名前)
lg Synthesis	シンセシス	[POE1] アイテムの窓(限定のリーグの名前)
lg Ritual	リチュアル	[POE1] アイテムの窓(限定のリーグの名前)
lg Mirage	ミラージュ	[POE1] アイテムの窓(限定のリーグの名前)
lg Harvest	ハーベスト	[POE1] アイテムの窓(限定のリーグの名前)
lg Warbands	ウォーバンド	[POE1] アイテムの窓(限定のリーグの名前)
lg Delirium	デリリウム	[POE1] アイテムの窓(限定のリーグの名前)
lg Race Events	レースイベント	[POE1] アイテムの窓(限定のリーグの名前)
lg Expedition	エクスペディション	[POE1] アイテムの窓(限定のリーグの名前)
lg Blight	ブライト	[POE1] アイテムの窓(限定のリーグの名前)
lg Covens	カヴン	[POE1] アイテムの窓(限定のリーグの名前)
lg Affliction	アフリクション	[POE1] アイテムの窓(限定のリーグの名前)
lg Abyss	アビス	[POE1] アイテムの窓(限定のリーグの名前)
lg Allflame	オールフレイム	[POE1] アイテムの窓(限定のリーグの名前)
lg Talisman Standard	タリスマン(スタンダード)	[POE1] アイテムの窓(限定のリーグの名前)
lg Talisman Hardcore	タリスマン(ハードコア)	[POE1] アイテムの窓(限定のリーグの名前)
lg Talisman	タリスマン	[POE1] アイテムの窓(限定のリーグの名前)
lg Betrayal	ビトレイアル	[POE1] アイテムの窓(限定のリーグの名前)
lg Ultimatum	アルティメイタム	[POE1] アイテムの窓(限定のリーグの名前)
lg Harbinger	ハービンジャー	[POE1] アイテムの窓(限定のリーグの名前)
lg Domination	ドミネーション	[POE1] アイテムの窓(限定のリーグの名前)
lg Nemesis	ネメシス	[POE1] アイテムの窓(限定のリーグの名前)
lg Perandus	ペランダス	[POE1] アイテムの窓(限定のリーグの名前)
lg Necropolis	ネクロポリス	[POE1] アイテムの窓(限定のリーグの名前)
lg Mercenaries of Trarthus	トラーサスの傭兵	[POE1] アイテムの窓(限定のリーグの名前)
lg Tempest	テンペスト	[POE1] アイテムの窓(限定のリーグの名前)
lg Sanctum	サンクタム	[POE1] アイテムの窓(限定のリーグの名前)
lg Torment	トーメント	[POE1] アイテムの窓(限定のリーグの名前)
lg Rampage	ランページ	[POE1] アイテムの窓(限定のリーグの名前)
lg Crucible	クルーシブル	[POE1] アイテムの窓(限定のリーグの名前)
lg Bloodlines	ブラッドライン	[POE1] アイテムの窓(限定のリーグの名前)
lg Beyond	ビヨンド	[POE1] アイテムの窓(限定のリーグの名前)
lg Onslaught	オンスロート	[POE1] アイテムの窓(限定のリーグの名前)
lg Ancestor	アンセスター	[POE1] アイテムの窓(限定のリーグの名前)
lg Anarchy	アナーキー	[POE1] アイテムの窓(限定のリーグの名前)
lg Ambush	アンブッシュ	[POE1] アイテムの窓(限定のリーグの名前)
lg Invasion	インベージョン	[POE1] アイテムの窓(限定のリーグの名前)
lg Kalandra	カランドラ	[POE1] アイテムの窓(限定のリーグの名前)
lg Sentinel	センチネル	[POE1] アイテムの窓(限定のリーグの名前)
Abyssal Depths	アビスの深淵	[POE1] アイテムの窓(入手元などの名前)
Abyssal Liches	アビサルリッチ	[POE1] アイテムの窓(入手元などの名前)
Toxic Grove	毒性の木立	[POE1] アイテムの窓(入手元などの名前)
Grove Vessel	木立の器	[POE1] アイテムの窓(入手元などの名前)
Starfall Crater	星降るクレーター	[POE1] アイテムの窓(入手元などの名前)
Mercenary	マーセナリー	[POE1] アイテムの窓(入手元などの名前)
Shipping	輸送	[POE1] アイテムの窓(入手元などの名前)
Catarina	カタリナ	[POE1] アイテムの窓(入手元などの名前)
Doppelganger Guise	ドッペルゲンガーの装い	[POE1] アイテムの窓(入手元などの名前)
+{} to Melee Strike Range	近接ストライク距離 +{}	[POE1] アイテムの窓(入手元などの名前)
Duelist: +{} to Melee Strike Range	デュエリスト: 近接ストライク距離 +{}	[POE1] アイテムの窓(入手元などの名前)
Taunts nearby Enemies on use	使用した時に周囲の敵を挑発する	[POE1] アイテムの窓(入手元などの名前)
Cold/Lightning	冷気/雷	[POE1] アイテムの窓(入手元などの名前)
Fire/Cold	火/冷気	[POE1] アイテムの窓(入手元などの名前)
Fire/Lightning	火/雷	[POE1] アイテムの窓(入手元などの名前)
Cold-To-Fire	冷気→火	[POE1] アイテムの窓(入手元などの名前)
Cold-To-Lightning	冷気→雷	[POE1] アイテムの窓(入手元などの名前)
Fire-To-Cold	火→冷気	[POE1] アイテムの窓(入手元などの名前)
Fire-To-Lightning	火→雷	[POE1] アイテムの窓(入手元などの名前)
Lightning-To-Cold	雷→冷気	[POE1] アイテムの窓(入手元などの名前)
Lightning-To-Fire	雷→火	[POE1] アイテムの窓(入手元などの名前)
(Frenzy)	(フレンジー)	[POE1] アイテムの窓(入手元などの名前)
(Power)	(パワー)	[POE1] アイテムの窓(入手元などの名前)
var Power Charge	パワーチャージ	[POE1] アイテムのバリエーションの名前
var Frenzy Charge	フレンジーチャージ	[POE1] アイテムのバリエーションの名前
var Endurance Charge	エンデュランスチャージ	[POE1] アイテムのバリエーションの名前
+2 Critical Quiver	矢筒(クリティカル・投射物スキル +2)	[POE2] アイテム画面(レアのひな形)
+2 Poison Quiver	矢筒(毒・投射物スキル +2)	[POE2] アイテム画面(レアのひな形)
+4 Chaos Bow	弓(混沌・スキル +4)	[POE2] アイテム画面(レアのひな形)
+4 Elemental Bow	弓(元素・スキル +4)	[POE2] アイテム画面(レアのひな形)
+4 Physical Bow	弓(物理・スキル +4)	[POE2] アイテム画面(レアのひな形)
+4 Elemental Spear	スピア(元素・スキル +4)	[POE2] アイテム画面(レアのひな形)
+4 Lightning Spear	スピア(雷・スキル +4)	[POE2] アイテム画面(レアのひな形)
+4 Physical Spear	スピア(物理・スキル +4)	[POE2] アイテム画面(レアのひな形)
+4 Minion Sceptre	セプター(ミニオン・スキル +4)	[POE2] アイテム画面(レアのひな形)
+6 Elemental Crossbow	クロスボウ(元素・スキル +6)	[POE2] アイテム画面(レアのひな形)
+6 Physical Crossbow	クロスボウ(物理・スキル +6)	[POE2] アイテム画面(レアのひな形)
Physical Staff	クォータースタッフ(物理)	[POE2] アイテム画面(レアのひな形)
Elemental Staff	クォータースタッフ(元素)	[POE2] アイテム画面(レアのひな形)
Fire Staff	スタッフ(火)	[POE2] アイテム画面(レアのひな形)
Cold Staff	スタッフ(冷気)	[POE2] アイテム画面(レアのひな形)
Lightning Staff	スタッフ(雷)	[POE2] アイテム画面(レアのひな形)
Fire Wand	ワンド(火)	[POE2] アイテム画面(レアのひな形)
Chaos Wand	ワンド(混沌)	[POE2] アイテム画面(レアのひな形)
Physical Talisman	タリスマン(物理)	[POE2] アイテム画面(レアのひな形)
Elemental Talisman	タリスマン(元素)	[POE2] アイテム画面(レアのひな形)
Strength Amulet	アミュレット(筋力)	[POE2] アイテム画面(レアのひな形)
Dexterity Amulet	アミュレット(器用さ)	[POE2] アイテム画面(レアのひな形)
Intelligence Amulet	アミュレット(知性)	[POE2] アイテム画面(レアのひな形)
Attribute Amulet	アミュレット(能力値)	[POE2] アイテム画面(レアのひな形)
Spirit Amulet	アミュレット(スピリット)	[POE2] アイテム画面(レアのひな形)
Spirit Chest	鎧(スピリット)	[POE2] アイテム画面(レアのひな形)
Movement Speed Chest	鎧(移動スピード)	[POE2] アイテム画面(レアのひな形)
Discipline Sceptre	セプター(ディシプリン)	[POE2] アイテム画面(レアのひな形)
Malice Sceptre	セプター(マリス)	[POE2] アイテム画面(レアのひな形)
Purity Aura Sceptre	セプター(ピュリティ)	[POE2] アイテム画面(レアのひな形)
Radius Jewel	ジュエル(範囲)	[POE2] アイテム画面(レアのひな形)
Ezomyte {}	エゾマイト {}	[POE2] アイテムの窓(ユニークアイテムの種類。公式データの Origin の形)
Vaal {}	ヴァール {}	[POE2] アイテムの窓(ユニークアイテムの種類。公式データの Origin の形)
Kalguuran {}	カルグール {}	[POE2] アイテムの窓(ユニークアイテムの種類。公式データの Origin の形)
Enemies permanently take 1% increased Damage for each second they've ever been Chilled by you, up to a maximum of 10%	プレイヤーの冷却を受けている敵は、受けるダメージが1秒ごとに1%、永続的に増加する(最大10%まで)	[POE1] 効果の文(公式の日本語の数字が、英語と違う物)
Consuming Glory grants you 3% increased Attack damage per Glory consumed for 6 seconds, up to 60%	グローリーを消費すると、消費したグローリー1ごとに、アタックダメージが6秒間3%増加する(最大60%まで)	[POE2] 効果の文(公式の日本語の数字が、英語と違う物)
1 Rage Regenerated for every 25 Mana Regeneration per Second	マナの自動回復が秒間25ごとに、憤怒を毎秒1自動回復する	[POE2] 効果の文(公式の日本語の数字が、英語と違う物)
25% chance to Trigger Level 10 Summon Raging Spirit on Kill	敵を倒した時、25%の確率でレベル10のレイジングスピリット召喚をトリガーする	[POE2] 効果の文(公式の日本語の数字が、英語と違う物)
Vaal Molten Shell	ヴァールモルテンシェル	[POE2] 条件設定画面(説明の文の中の名前)
which is being provided by '{*}'.	「{}」から付与されています。	[POE1] スキル画面
You cannot delete this group, but it will disappear if you un-equip the item.	このグループは削除できません。アイテムを外すと消えます。	[POE1] スキル画面
You cannot delete this group, but it will disappear if you un-allocate the node.	このグループは削除できません。ノードの割り当てを外すと消えます。	[POE1] スキル画面
any other group socketed into '{*}'will automatically apply to the skill.	ただし、「{}」にソケットしたほかのグループのサポートジェムは、自動でこのスキルに適用されます。	[POE1] スキル画面
Skills Cost Life instead of Mana	スキルはマナの代わりにライフをコストとして消費する	[POE1] 効果の文(同じ英語のノードの名前がある物)
Avian's Flight	鳥の飛行	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Avian's Might	鳥の力	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Cat's Agility	猫の素早さ	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Cat's Stealth	猫のステルス	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Cold Exposure	曝露(冷気)	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Fire Exposure	曝露(火)	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Lightning Exposure	曝露(雷)	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Pyroclast Mine Fire Exposure	パイロクラストマインの曝露(火)	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Combat Rush	コンバットラッシュ	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Debilitated	弱体化	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Flick Strike	フリッカーストライク	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Hinder	妨害	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Holy Relic's Boon	ホーリーレリックの恩恵	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Holy Relic's Minion Boon	ホーリーレリックの恩恵(ミニオン)	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Innervation	電気刺激	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Lunar Protection	ルナープロテクション	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Lunar Resistance	ルナーレジスタンス	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Phantasmal Might	ファンタズムマイト	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Raised Spider	蘇生したスパイダー	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Spider's Web	蜘蛛の巣	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Virulence Stack Limit	毒性のスタック上限	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Shrines	シュライン	[POE1] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Rhoa Feather Lure	ロアの羽根のルアー	[POE1] 装備の窓(釣り竿の餌の名前。公式データの FishingLureTypes の日本語)
Siren Worm Bait	サイレーンの虫エサ	[POE1] 装備の窓(釣り竿の餌の名前。公式データの FishingLureTypes の日本語)
Totemic Wood Lure	トーテムの材木のルアー	[POE1] 装備の窓(釣り竿の餌の名前。公式データの FishingLureTypes の日本語)
Thaumaturgical Lure	魔術のルアー	[POE1] 装備の窓(釣り竿の餌の名前。公式データの FishingLureTypes の日本語)
Wombgift Bait	母胎ギフトのエサ	[POE1] 装備の窓(釣り竿の餌の名前。公式データの FishingLureTypes の日本語)
Kulemak's Corpsebait	クーラマクの死体エサ	[POE1] 装備の窓(釣り竿の餌の名前。公式データの FishingLureTypes の日本語)
Intimidating Cry	インティミデーティングクライ	[POE2] 計算画面(バフとデバフの名前。公式データの BuffDefinitions の日本語)
Charge Infusion	チャージインフュージョン	[POE2] 計算画面(バフとデバフの名前。POE2 0.1.1 の時の公式データの ActiveSkills の日本語)
Black Scythe Arbalist	黒鎌のアーバリスト	[POE2] スペクターの一覧(モンスターの名前。POE2 0.1.1 の時の公式データの MonsterVarieties の日本語)
Spectre	スペクター	[POE12] スキルとバフの名前(POE2 の「Spectre: モンスターの名前」の頭。公式データの「スペクター: {0}」)
Karui Boss Showcase	カルイボスショーケース	[POE2] 場所の名前(2026-07 の公式データの WorldAreas の日本語)
`;
    // <<UI_WORDS_END>>
    // 3列目の頭に [POE1]・[POE2] のある行は、そのゲームの時だけ使う(同じ英語で、公式の日本語がゲームごとに違う物など)
    // [POE12] の行は両方で使う(POE2 のために作り、POE1 でも使う行)
    // 「{}」の入った行は先の行が使われるので、ゲームの印のある行を先に並べる(「{}」の無い行は、後の行が使われる)
    const UI_ROWS = UI_WORDS.split('\n').filter((l) => l.includes('\t')).slice(1)
      .map((l) => l.split('\t'))
      .filter((c) => !(c[2] || '').startsWith(GAME === 'poe2' ? '[POE1]' : '[POE2]'));
    const OWN_MARK = GAME === 'poe2' ? /^\[POE(2|12)\]/ : /^\[POE1\]/;
    const isOwnForm = (c) => OWN_MARK.test(c[2] || '') && /\{\*?\}|^@/.test(c[0]);
    const UI_LUA = UI_ROWS.filter(isOwnForm).concat(UI_ROWS.filter((c) => !isOwnForm(c)))
      .map((c) => c.slice(0, 2).join('\t')).join('\n') + '\n';

    // Launch.lua の頭に入れる Lua(N: 名前、T: 効果の文の形、U: PoB 自体の言葉。どれも TSV)
    const LUA_BODY = String.raw`
-- PoB の部品を作る。POE1 の PoB は new("X"):X(…)、POE2 の PoB は new("X", …) の形で作る(JBC_GAME は、このスクリプトが頭に入れる)
JBC_New = function(className, ...)
  if JBC_GAME == "poe2" then return new(className, ...) end
  local o = new(className)
  return o[className](o, ...)
end
local names, tmpl, cache = {}, {}, {}
for en, ja in N:gmatch("([^\t\n]+)\t([^\n]+)") do names[en] = ja end
-- tmpl の3つ目は、公式データの並びの番号(貼り付けた文を英語にする時、先にある物を先に試す)
local tmplN = 0
for key, ja, slots in T:gmatch("([^\t\n]+)\t([^\t\n]+)\t([^\n]*)") do
  tmplN = tmplN + 1
  -- 複数の行の文は、行の区切りを \1 にして表に入れてある
  if key:find("\1", 1, true) then key = key:gsub("\1", "\n"); ja = ja:gsub("\1", "\n") end
  -- \2 は、何も表示しない行(日本語では、ほかの行にまとめて書いてある行)
  if ja == "\2" then ja = "" end
  -- 4つ目は、公式データの英語の文に、そのまま書いてある数字の並び(slots の L の順)。形が同じで数字が違う文は、more に入れる
  local sl, lits = slots:match("^([^\t]*)\t(.+)$")
  local t, o = { ja, sl or slots, tmplN, lits }, tmpl[key]
  if not o then tmpl[key] = t
  else
    o.more = o.more or {}
    o.more[#o.more + 1] = t
  end
end
-- 名前(ノード・ジェムの名前など)が入る効果の文の形。kinds は、鍵の # ごとに N(名前)か V(数値)
local namedKinds = {}
for key, kinds in (K or ""):gmatch("([^\t\n]+)\t([^\n]+)") do
  if key:find("\1", 1, true) then key = key:gsub("\1", "\n") end
  namedKinds[key] = kinds
end
-- PoB の言葉の表。「\n」は行の区切り。「{}」「{*}」の入った物は、そこに名前や数値が入る文。
-- {} に入る言葉は、表で引けるか数値の時だけ、文を日本語にする(引けない時は、ほかの文と見なして置き換えない)。
-- {*} は、どんな言葉でもよい所(利用者が付けた名前など。表で引けない時は、そのまま入れる)
-- 日本語の欄が「=」で始まる物は、公式データの名前の英語を指す(例: 条件設定の見出し「Carrion Golem」→「=Summon Carrion Golem」。
-- 公式の日本語の名前を、このスクリプトに書かずに、利用者のブラウザが取得した公式データから引くため)
-- 「@」で始まる行(例: 「@n PhysicalDamage」)は、計算画面の内訳の表に出る、PoB の中の名前(vrows → JBC_VN)
local ui, uiPats, alias, vrows = {}, {}, {}, {}
for en, ja in U:gmatch("([^\t\n]+)\t([^\n]*)") do
  en = en:gsub("\\n", "\n")
  ja = ja:gsub("\\n", "\n")
  -- 「\x60」はバッククォート(このスクリプトの中にそのまま書けないため、表ではこの4文字で書く)
  en = en:gsub("\\x60", string.char(96))
  ja = ja:gsub("\\x60", string.char(96))
  local vk, vn = en:match("^@(%a) (.+)$")
  if vk then
    vrows[#vrows + 1] = { vk, (vn:gsub(" ", "")), ja }
  elseif en:find("{%*?}") then
    local parts, anys, pos = {}, {}, 1
    while true do
      local a, b = en:find("{%*?}", pos)
      if not a then break end
      parts[#parts + 1] = (en:sub(pos, a - 1):gsub("[%^%$%(%)%%%.%[%]%*%+%-%?]", "%%%0"))
      anys[#anys + 1] = (b - a == 2)
      pos = b + 1
    end
    parts[#parts + 1] = (en:sub(pos):gsub("[%^%$%(%)%%%.%[%]%*%+%-%?]", "%%%0"))
    uiPats[#uiPats + 1] = { "^" .. table.concat(parts, "(.-)") .. "$", (ja:gsub("{%*}", "{}")), anys }
  elseif ja:sub(1, 1) == "=" then
    alias[en] = ja:sub(2)
  else
    ui[en] = ja
  end
end
-- 読み取れない効果の行の後ろに PoB が付ける注記(Main.lua の notSupportedTooltipText「 ^8(Not supported in PoB yet)」)。
-- 行の後ろにある時だけ日本語にする(Options 画面の説明の文の中にある同じ言葉は、ほかの言葉と同じく英語のままにするため)
local NS_EN = "(Not supported in PoB yet)"
local nsJa = ui[NS_EN]
ui[NS_EN] = nil
local affix = { fp = {}, fs = {}, ip = {}, is = {}, tp = {}, ts = {}, gp = {}, gs = {} }
for g, en, ja in A:gmatch("(%a%a)\t([^\t\n]+)\t([^\n]+)") do local t = affix[g]; if t and not t[en] then t[en] = ja end end
local flav = {}
for en, ja in F:gmatch("([^\t\n]+)\t([^\n]*)") do flav[en] = ja end
local bases = {}
for en in B:gmatch("([^\n]+)") do bases[en] = true end
-- レアアイテムの名前の言葉(R)。公式の並べ方は、前の言葉と後ろの言葉を続けて書く形(例: 「Dire Abyss」→「恐ろしい深淵」)
local rare1, rare2 = {}, {}
for g, en, ja in (R or ""):gmatch("(%d)\t([^\t\n]+)\t([^\n]+)") do
  local t = g == "1" and rare1 or rare2
  if not t[en] then t[en] = ja end
end
local function rareName(s)
  local pos = 1
  while true do
    local sp = s:find(" ", pos, true)
    if not sp then return nil end
    local a, b = rare1[s:sub(1, sp - 1)], rare2[s:sub(sp + 1)]
    if a and b then return a .. b end
    pos = sp + 1
  end
end
-- スキルの説明の文(D): スキルの番号の並びと、日本語。PoB のデータ(data.skills)の英語の説明の文と組にする(初めて使う時に1回だけ)
local descRows, descJa = D, nil
local function descOf(core)
  if descJa then return descJa[core] end
  if not descRows or type(data) ~= "table" or type(data.skills) ~= "table" or not next(data.skills) then return nil end
  descJa = {}
  for ids, ja in descRows:gmatch("([^\t\n]+)\t([^\n]+)") do
    for id in ids:gmatch("[^,]+") do
      local sk = data.skills[id]
      local en = type(sk) == "table" and sk.description
      if type(en) == "string" then
        en = en:match("^%s*(.-)%s*$")
        if en ~= "" and not descJa[en] then descJa[en] = ja end
      end
    end
  end
  descRows = nil
  return descJa[core]
end
-- 同じ英語の名前が、種類によって違う日本語になる物(Q)。N: ツリーのノード、A: 場所、M: モンスター、G: ジェムのタグ
local own, ownL = { N = {}, A = {}, M = {}, G = {} }, {}
for g, en, ja in (Q or ""):gmatch("(%u)\t([^\t\n]+)\t([^\n]+)") do
  if own[g] then own[g][en] = ja end
  if g == "N" then ownL[en:lower()] = ja end
end
N, T, U, A, F, B, K, D, R, Q = nil, nil, nil, nil, nil, nil, nil, nil, nil, nil
local function word(s)
  local r = ui[s]
  if r == nil then r = names[s] end
  if r == nil and alias[s] then r = names[alias[s]] end
  -- 番号の付いた欄の名前(例: 「Socket #1」「Abyssal #1」)は、番号の前の言葉(「Socket #」)を PoB の言葉の表で引く
  if r == nil then
    local p, n = s:match("^(.- #)(%d+)$")
    if p and ui[p] then r = ui[p] .. n end
  end
  return r
end
-- 装備の効果の行が、ジェムなどの名前と同じ英語の時(例: キーストーンの「Iron Grip」)は、効果の文の日本語にする(ItemTools.lua の formatModLine)
JBC_StatName = function(s)
  local t = names[s] and not ui[s] and tmpl[s]
  if t and t[2] == "" and t[1] ~= "" then return t[1] end
  return s
end
-- その種類の名前(無い時は、英語の名前をそのまま返す)。「Rupture (Map)」のように、後ろにかっこが付く形も引く
JBC_OwnName = function(g, s)
  local t = own[g]
  if not t or type(s) ~= "string" then return s end
  if t[s] then return t[s] end
  local a, b = s:match("^(.-) (%b())$")
  if a and t[a] then return t[a] .. " " .. (word(b) or b) end
  return s
end
-- マジックアイテムの名前(例: 「Wide Divine Life Flask of Allaying」)を、公式データの接頭・接尾の名前とベースの名前で組み立てる。
-- 公式の並べ方(ClientStrings の MagicNamePrefixSuffix)のとおり、接頭・接尾・ベースの順に、空白で区切る
local function splitPrefix(b)
  if bases[b] then return nil, b end
  local s = 1
  while true do
    local sp = b:find(" ", s, true)
    if not sp then return nil, nil end
    local rest = b:sub(sp + 1)
    if bases[rest] then return b:sub(1, sp - 1), rest end
    s = sp + 1
  end
end
local function magicName(core)
  if not core:find(" ", 1, true) then return nil end
  local tries = { { core, nil } }
  local pos = 1
  while true do
    local s = core:find(" of ", pos, true)
    if not s then break end
    tries[#tries + 1] = { core:sub(1, s - 1), core:sub(s + 1) }
    pos = s + 1
  end
  for i = #tries, 1, -1 do
    local p, base = splitPrefix(tries[i][1])
    local sf = tries[i][2]
    if base and (p or sf) and names[base] then
      local g = (base:find("Flask", 1, true) or (JBC_GAME == "poe2" and base:find("Charm", 1, true))) and "f" or "i"
      if JBC_GAME ~= "poe2" then g = base:find("Tincture$") and "t" or base:find("%lgraft$") and "g" or g end
      local pj = p and affix[g .. "p"][p]
      local sj = sf and affix[g .. "s"][sf]
      if (not p or pj) and (not sf or sj) then
        -- ジェムの名前(例: 「Vaal Cyclone of Tumult」)は、空白で区切らない
        local sp = (type(data) == "table" and type(data.itemBases) == "table" and not data.itemBases[base]) and "" or " "
        return (pj and pj .. sp or "") .. (sj and sj .. sp or "") .. names[base]
      end
    end
  end
  return nil
end
-- 「名前:」の形(左の一覧の名前・装備の窓の「Quality:」など)
local function colonLabel(core)
  local l = core:match("^(.-):$")
  if not l or l == "" then return nil end
  local j = word(l)
  if j then return j .. ":" end
  local n, nm = l:match("^(%d+)x (.+)$")
  if n and names[nm] then return n .. "x " .. names[nm] .. ":" end
  return nil
end
-- 窓の数値の変化の行(例: 「-2.9 Average Damage (-0.1%)」)。数値はそのままで、名前だけを置き換える
local function numLabel(core)
  local num, rest = core:match("^([%+%-]?[%d,]*%.?%d+[%%ms]?) (.+)$")
  if not num then num, rest = core:match("^([%+%-]inf%%?) (.+)$") end
  if not num then return nil end
  local label, tail = rest:match("^(.-)( %([%+%-]?[%d.,]+%%%))$")
  if not label then label, tail = rest:match("^(.-)( %([%+%-]?inf%%%))$") end
  if not label then label, tail = rest, "" end
  local j = word(label)
  if j and j ~= "" then return num .. " " .. j .. tail end
  return nil
end
-- ジェムのコスト(例: 「41 Mana per second, 5 Rage」)。公式の並べ方(ClientStrings の SkillPopupCostValue…)のとおり、
-- 「毎秒 41 マナ、5 憤怒」にする
local COSTS = { ["Mana"] = 1, ["Life"] = 1, ["Energy Shield"] = 1, ["Rage"] = 1, ["Ward"] = 1, ["Runic Ward"] = 1, ["Unreserved Mana"] = 1 }
local function costText(core)
  if not core:find("^%(?%d") then return nil end
  local out, special = {}, false
  for p in (core .. ", "):gmatch("(.-), ") do
    local num, pct, res = p:match("^(%(?[%d%.%-]+%)?)(%%?) (%a[%a ]-)%s*$")
    if not num then return nil end
    local per = res:match("^(.-) per second$")
    local j = COSTS[per or res] and word(per or res)
    if not j then return nil end
    if per or pct ~= "" then special = true end
    if pct ~= "" then out[#out + 1] = (per and "毎秒" or "") .. j .. "の " .. num .. "%"
    else out[#out + 1] = (per and "毎秒 " or "") .. num .. " " .. j end
  end
  if not special and #out < 2 then return nil end
  return table.concat(out, "、")
end
-- 文の中に名前や数値が入る物
local pats = {
  { "^Equipping this item in (.+) will give you:$", function(a) local j = word(a); return j and ("この装備を" .. j .. "に装着した場合:") end },
  { "^Removing this item from (.+) will give you:$", function(a) local j = word(a); return j and (j .. "からこの装備を外した場合:") end },
  { "^Anointing nothing will give you:$", function() return "アノイントを外した場合:" end },
  { "^Anointing (.+) changes nothing because this node is already allocated on the tree%.$", function(a) local j = own.N[a] or names[a]; return j and (j .. "はツリーで割り当て済みのため、アノイントしても変化はありません。") end },
  { "^Anointing (.+) changes nothing because this node is already anointed%.$", function(a) local j = own.N[a] or names[a]; return j and (j .. "はアノイント済みのため、変化はありません。") end },
  { "^Anointing (.+) will give you:$", function(a) local j = own.N[a] or names[a]; return j and (j .. "をアノイントした場合:") end },
  { "^Allocating (.+) will give you:$", function(a) local j = own.N[a] or names[a]; return j and (j .. "を割り当てた場合:") end },
  { "^Tip: Right click to edit the (.+) for this node$", function(a) local j = ui[a]; return j and ("ヒント: 右クリックで、このノードの" .. j .. "を編集できます。") end },
  { "^%[(.-) per point%]$", function(a) return "[1ポイントあたり " .. a .. "]" end },
  { "^Distance to start: (%d+)$", function(a) return "開始地点からの距離: " .. a end },
  { "^(%d+) nodes in trace path$", function(a) return "トレースした経路のノード数: " .. a end },
  { "^(%d+) points to node$", function(a) return "このノードまで " .. a .. " ポイント" end },
  { "^(%d+) points gained from unallocating these nodes$", function(a) return "これらのノードを外すと " .. a .. " ポイント戻ります" end },
  { "^([%d,]+) Gold$", function(a) return a .. " ゴールド" end },
  { "^Class: (.+)$", function(a) local j = names[a]; return j and ("クラス: " .. j) end },
  { "^Ascendancy: (.+)$", function(a) local j = names[a]; return j and ("アセンダンシー: " .. j) end },
  { "^Points used: (%d+)$", function(a) return "使用したポイント: " .. a end },
  { "^Jewel sockets: (%d+)$", function(a) return "ジュエルソケット: " .. a end },
  { "^Current build:  (.+)$", function(a) return "現在のビルド:  " .. (a == "Unnamed build" and ui[a] or a) end },
  { "^%(Used in '(.+)'%)$", function(a) return "(「" .. a .. "」で使用中)" end },
  -- 計算画面の数値の幅(例: 「1,234 to 5,678」「= 12 to 34」)。数値の時だけ置き換える
  { "^(=? ?[%d%.,]+%%? to [%d%.,]+%%?)$", function(a) return (a:gsub(" to ", " 〜 ")) end },
}
-- 文の中の数値を # にした鍵と、数値の一覧を返す。範囲「(10-20)」(PoB のユニークの文に出る形)は、1つの数値として扱う。
-- 3つ目と4つ目は、数値の頭の + と - を、鍵の文字として残した形(公式データの英語が「+{0} to ...」の形の文に合わせる)
local function numKey(s)
  if not s:find("%d") then return s, {}, nil, nil end
  local vals, out, outS, valsS, pos = {}, {}, {}, {}, 1
  while true do
    local c, d = s:find("[%+%-]?%d+%.?%d*", pos)
    if not c then break end
    local a, b = s:find("[%+%-]?%(%-?%d+%.?%d*%-%-?%d+%.?%d*%)", pos)
    if a and a <= c then c, d = a, b end
    local pre, num = s:sub(pos, c - 1), s:sub(c, d)
    local sg = num:match("^[%+%-]")
    out[#out + 1] = pre
    out[#out + 1] = "#"
    vals[#vals + 1] = num
    outS[#outS + 1] = pre
    outS[#outS + 1] = (sg or "") .. "#"
    valsS[#valsS + 1] = sg and num:sub(2) or num
    pos = d + 1
  end
  out[#out + 1] = s:sub(pos)
  outS[#outS + 1] = s:sub(pos)
  return table.concat(out), vals, table.concat(outS), valsS
end
-- 公式データの英語にそのまま書いてある数字と、PoB の文の数字が同じかを見て、日本語の形を返す。違う時は、sub なら、
-- 日本語の文の同じ数字(1つだけの時)を PoB の文の数字に置き換える。それもできない時は nil(数字の違う日本語を表示しないため)
local function litJa(t, vals, sub)
  if not t[4] then return t[1] end
  local ja, i, nx = t[1], 0, t[4]:gmatch("[^,]+")
  for slot in t[2]:gmatch("[^,]+") do
    i = i + 1
    if slot == "L" then
      local a, b = (nx() or ""):gsub("^%+", ""), (vals[i] or ""):gsub("^%+", "")
      if a ~= b then
        if not sub or (a:sub(1, 1) == "-") ~= (b:sub(1, 1) == "-") then return nil end
        a, b = a:gsub("^%-", ""), b:gsub("^%-", "")
        local out, pos, n = {}, 1, 0
        while true do
          local p, q = ja:find("%d+%.?%d*", pos)
          if not p then break end
          local x, y = ja:find("{%d+:[^}]*}", pos)
          if x and x < p then
            out[#out + 1] = ja:sub(pos, y)
            pos = y + 1
          else
            local hit = ja:sub(p, q) == a
            if hit then n = n + 1 end
            out[#out + 1] = ja:sub(pos, p - 1)
            out[#out + 1] = hit and b or ja:sub(p, q)
            pos = q + 1
          end
        end
        if n ~= 1 then return nil end
        out[#out + 1] = ja:sub(pos)
        ja = table.concat(out)
      end
    end
  end
  return ja
end
local function fill(t, vals)
  local ja
  if t[4] or t.more then
    for pass = 1, 2 do
      local x, n = t, 0
      while x do
        ja = litJa(x, vals, pass == 2)
        if ja then t = x; break end
        n = n + 1
        x = t.more and t.more[n]
      end
      if ja then break end
    end
    if not ja then return nil end
  else
    ja = t[1]
  end
  local byIdx, i = {}, 0
  for slot in t[2]:gmatch("[^,]+") do i = i + 1; if slot ~= "L" then byIdx[slot] = vals[i] end end
  return (ja:gsub("{(%d+):([^}]*)}", function(idx, fmt)
    local v = byIdx[idx]
    if not v then return "?" end
    v = v:gsub("^%+", "")
    if fmt == "+#" and v:sub(1, 1) ~= "-" then v = "+" .. v end
    return v
  end))
end
-- 効果の文の形の表(tmpl か tmplL)から、文に合う形を探して日本語にする
local function fromTmpl(tbl, s)
  local key, vals, keyS, valsS = numKey(s)
  local t = tbl[key]
  local r = t and fill(t, vals)
  if not r and keyS and keyS ~= key then
    t = tbl[keyS]
    r = t and fill(t, valsS)
  end
  return r or nil
end
-- 小文字の英語の名前 → 日本語の名前(名前が入る効果の文と、検索で使う)
local namesL = {}
do
  -- 大文字と小文字だけが違う名前が2つある時は、いつも同じ方(小文字の多い方)を使う
  local from = {}
  for en, ja in pairs(names) do
    local k = en:lower()
    if not from[k] or en > from[k] then from[k] = en; namesL[k] = ja end
  end
end
-- 名前が入る効果の文(アノイントの「Allocates 〇〇」など): 英語の文の形を、小文字の Lua の探し方にして覚える。
-- 名前は、公式データの名前の表にある時だけ日本語にする(表に無い名前が入る時は、文を英語のままにする)。
-- s は小文字の英語の文(PoB の文と公式データの文で、大文字と小文字が違う物がある。例: 「1 Added Passive Skill is」)
local fromNamed, slotNames
do
  local namedList = {}
  for key, kinds in pairs(namedKinds) do
    local t = tmpl[key]
    if t and t[1] ~= "" then
      local p = key:lower():gsub("[%^%$%(%)%%%.%[%]%*%+%-%?]", "%%%0"):gsub("#", "(.-)")
      -- 「Allocates 〇〇」(アノイントなど)と「1 Added Passive Skill is 〇〇」(クラスタージュエル)に入る名前は、ツリーのノードの名前
      namedList[#namedList + 1] = { pat = "^" .. p .. "$", kinds = kinds, t = t, len = #key, node = key:lower():find("^allocates ") ~= nil or key:lower():find("added passive skill is ", 1, true) ~= nil }
    end
  end
  -- 長い形(ほかの形を含む形)を先に試す
  table.sort(namedList, function(a, b) return a.len > b.len end)
  local function isNum(v)
    return v:find("^[%+%-]?%d+%.?%d*$") ~= nil or v:find("^[%+%-]?%(%-?%d+%.?%d*%-%-?%d+%.?%d*%)$") ~= nil
  end
  -- 公式データの日本語で、名前ごとに分けて書いた文から取り出した名前(V。K: タイムレスジュエルの征服者、W: 国、R: リングの大きさ)。
  -- 公式データの英語には名前の一覧が無いので、PoB のデータの英語の名前と組にする(初めて使う時に1回だけ)
  local rows = {}
  for line in (V or ""):gmatch("[^\n]+") do
    local f = {}
    for x in (line .. "\t"):gmatch("([^\t]*)\t") do f[#f + 1] = x end
    rows[#rows + 1] = f
  end
  V = nil
  -- 小文字の英語の名前 → 日本語の名前。en: 日本語の名前 → PoB の英語の書き方(日本語の装備の文の貼り付けで使う)
  slotNames = { K = {}, W = {}, R = {}, M = {}, P = {}, en = { K = {}, W = {}, R = {}, M = {}, P = {} } }
  -- 公式データのモッドの文から取り出した、英語と日本語の名前の組(P)は、そのまま使う(下の PoB のデータから作る組より先)
  for _, f in ipairs(rows) do
    local t = f[1] == "P" and slotNames.en[f[2] or ""] and slotNames[f[2]]
    if type(t) == "table" and (f[3] or "") ~= "" and (f[4] or "") ~= "" then
      local k = f[3]:lower()
      if not t[k] then t[k] = f[4] end
      if not slotNames.en[f[2]][f[4]] then slotNames.en[f[2]][f[4]] = f[3] end
    end
  end
  local doneR, doneKW = false, false
  local function ensureSlots()
    if not doneR and type(data) == "table" and type(data.jewelRadius) == "table" then
      doneR = true
      -- リングの大きさ: 公式データの値は、PoB の data.jewelRadius の順(1: Small … 5: Massive)と同じ
      for _, f in ipairs(rows) do
        local r = f[1] == "R" and data.jewelRadius[tonumber(f[2]) or 0]
        if type(r) == "table" and type(r.label) == "string" and r.label ~= "Variable" then
          local k = r.label:lower()
          if not slotNames.R[k] then slotNames.R[k] = f[3]; slotNames.en.R[f[3]] = r.label end
        end
      end
    end
    if doneKW or type(JBC_ConquerorList) ~= "table" or type(JBC_TimelessTypes) ~= "table" or type(data) ~= "table" or type(data.uniques) ~= "table" then return end
    doneKW = true
    -- 征服者: ModParser.lua の conquerorList(名前 → 番号・種類)と、PassiveSpec.lua の表(種類 → ジュエルの種類の番号)で、名前ごとの文と組にする。
    -- 番号の「_v2」は改訂後の名前(例: Venarius → Maxarius)
    for key, c in pairs(JBC_ConquerorList) do
      local ver = type(c) == "table" and JBC_TimelessTypes[c.type]
      local id = type(c) == "table" and tostring(c.id) or ""
      local num = tonumber(id:match("^(%d+)") or "")
      local v2 = id:find("_v2", 1, true) ~= nil
      if ver and num then
        for _, f in ipairs(rows) do
          if f[1] == "K" and tonumber(f[2]) == ver and tonumber(f[3]) == num and (f[4] == "" or (f[4] == "1+") == v2) then
            slotNames.K[key] = f[5]
            break
          end
        end
      end
    end
    for _, f in ipairs(rows) do
      local key = f[1] == "C" and f[2]:lower():match("(%S+)$")
      if key and not slotNames.K[key] then slotNames.K[key] = f[3] end
    end
    -- PoB のユニークの文から、征服者の名前の書き方(例: 「High Templar Maxarius」)と、国の名前(例: 「Templars」)を読む
    local kw = {}
    for _, e in ipairs(namedList) do if e.kinds:find("[KW]") then kw[#kw + 1] = e end end
    for _, text in ipairs(data.uniques.jewel or {}) do
      if type(text) == "string" and text:find("Conquered by the", 1, true) then
        local ver, wRaw = nil, {}
        for line in text:gmatch("[^\r\n]+") do
          local l = line
          while l:sub(1, 1) == "{" do
            local nl = l:gsub("^{[^}]*}", "", 1)
            if nl == l then break end
            l = nl
          end
          local low = l:lower()
          for _, e in ipairs(kw) do
            local caps = { low:match(e.pat) }
            if caps[1] then
              for i = 1, #caps do
                local kd, cap = e.kinds:sub(i, i), caps[i]
                local raw = (cap ~= "" and low:sub(-#cap) == cap) and l:sub(-#cap) or cap
                if kd == "K" then
                  local key = cap:match("(%S+)$")
                  local c = key and JBC_ConquerorList[key]
                  if type(c) == "table" then
                    ver = JBC_TimelessTypes[c.type] or ver
                    local ja = slotNames.K[key]
                    if ja and not slotNames.en.K[ja] then slotNames.en.K[ja] = raw end
                  end
                elseif kd == "W" then
                  wRaw[#wRaw + 1] = raw
                end
              end
              break
            end
          end
        end
        for _, raw in ipairs(ver and wRaw or {}) do
          for _, f in ipairs(rows) do
            if f[1] == "W" and tonumber(f[2]) == ver then
              local k = raw:lower()
              if not slotNames.W[k] then slotNames.W[k] = f[3]; slotNames.en.W[f[3]] = raw end
              break
            end
          end
        end
      end
    end
  end
  slotNames.ensure = ensureSlots
  -- o は、元の文(大文字と小文字だけが違う名前を、元の書き方で引くため。無い時は小文字で引く)
  fromNamed = function(s, o)
    if not s:find("%a") then return nil end
    for _, e in ipairs(namedList) do
      local caps = { s:match(e.pat) }
      if caps[1] then
        local vals, ok = {}, true
        for i = 1, #caps do
          local v = caps[i]
          local kd = e.kinds:sub(i, i)
          if kd == "V" then
            if not isNum(v) then ok = false; break end
          elseif kd == "N" then
            local a = o and s:find(v, 1, true)
            v = (e.node and ownL[v]) or (a and names[o:sub(a, a + #v - 1)]) or namesL[v]
            if not v then ok = false; break end
          else
            -- K・W・R・M・P の名前(征服者の名前は、頭に付く言葉(例: 「High Templar」)を除いた名前でも引く)。
            -- 名前の組が無い時は、文を英語のままにする
            ensureSlots()
            local t = slotNames[kd]
            v = type(t) == "table" and kd ~= "en" and (t[v] or (kd == "K" and t[v:match("(%S+)$") or ""])) or nil
            if not v then ok = false; break end
          end
          vals[i] = v
        end
        local r = ok and fill(e.t, vals)
        if r then return r end
      end
    end
    return nil
  end
end
local uiL, tmplL = {}, {}
for en, ja in pairs(ui) do local k = en:lower(); if ja ~= "" and not uiL[k] then uiL[k] = ja end end
do
  -- 大文字と小文字だけが違う形は、公式データの並びの順にまとめる
  local same = {}
  for key, t in pairs(tmpl) do
    local k = key:lower()
    if not tmplL[k] then tmplL[k] = t
    else
      same[k] = same[k] or { tmplL[k] }
      table.insert(same[k], t)
    end
  end
  for k, list in pairs(same) do
    local all = {}
    for _, t in ipairs(list) do
      all[#all + 1] = t
      for _, x in ipairs(t.more or {}) do all[#all + 1] = x end
    end
    table.sort(all, function(a, b) return a[3] < b[3] end)
    local m = { all[1][1], all[1][2], all[1][3], all[1][4], more = {} }
    for i = 2, #all do m.more[i - 1] = { all[i][1], all[i][2], all[i][3], all[i][4] } end
    tmplL[k] = m
  end
end
-- 接頭・接尾の名前(装備を作る画面と、その窓)
local function affixName(s)
  local b = main and main.modes and main.modes.BUILD
  local it = b and b.itemsTab and b.itemsTab.displayItem
  local g = it and (it.type == "Tincture" and "t" or it.type == "Graft" and "g" or it.type == "Flask" and "f")
  local own = g and (affix[g .. "p"][s] or affix[g .. "s"][s])
  if own then return own end
  return affix.ip[s] or affix.is[s] or affix.fp[s] or affix.fs[s] or affix.tp[s] or affix.ts[s] or affix.gp[s] or affix.gs[s]
end
local function plain(s)
  local lead, core, trail = s:match("^(%s*)(.-)(%s*)$")
  if core == "" then return s end
  -- 数値と記号だけの文(例: 「+234」)は、そのまま(効果の文に「+#」→「#」の形があり、記号が消えるため)
  if not core:find("%a") then return s end
  local r = word(core)
  if r then return lead .. r .. trail end
  r = JBC_Variant and JBC_Variant(core)
  if r then return lead .. r .. trail end
  r = flav[core] or descOf(core)
  if r then return lead .. r .. trail end
  r = colonLabel(core)
  if r then return lead .. r .. trail end
  local late
  if core:find(", ", 1, true) then
    local parts, ok = {}, true
    for p in (core .. ", "):gmatch("(.-), ") do
      local q = own.G[p] or names[p]
      if q then parts[#parts + 1] = q else ok = false; break end
    end
    if ok then return lead .. table.concat(parts, ", ") .. trail end
    -- レアアイテムの「名前, ベース」: 前半の名前は、公式データの言葉が無い時は英語のまま、ベースだけを日本語にする
    local a, b = core:match("^([^,]+), ([^,]+)$")
    if a and bases[b] then
      r = fromTmpl(tmpl, core)
      if r then return lead .. r .. trail end
      r = rareName(a) or ui[a]
      if r then return lead .. r .. ", " .. names[b] .. trail end
      late = a .. ", " .. names[b]
    end
  end
  r = magicName(core)
  if r then return lead .. r .. trail end
  do
    -- ダメージの範囲(例: 「162 to 338」「+ 74 to 266」)。効果の文に同じ形(「162から338」)があるので、先に見る
    local r0, r1, r2 = core:match("^([=+x]? ?)([%d%.,]+%%?) to ([%d%.,]+%%?)$")
    if r0 then return lead .. r0 .. r1 .. " 〜 " .. r2 .. trail end
  end
  if core:find("^%d+ %u.-, ") then
    -- 「6 Power Charges, 3 Frenzy Charges」(計算画面の「戦闘中のバフ」)
    local parts3, hit = {}, 0
    for p in (core .. ", "):gmatch("(.-), ") do
      local q = plain(p)
      if q == "" then hit = -99 elseif q ~= p then hit = hit + 1 end
      parts3[#parts3 + 1] = q
    end
    if hit * 2 >= #parts3 then return lead .. table.concat(parts3, ", ") .. trail end
  end
  r = fromTmpl(tmpl, core)
  if r then return lead .. r .. trail end
  do
    -- PoB の文と公式データの文で、大文字と小文字だけが違う物
    r = fromTmpl(tmplL, core:lower())
    if r then return lead .. r .. trail end
    -- 「ベースの名前 (付いているスキルの名前)」(例: 「Shrine Sceptre (Purity of Fire)」)
    local b0, b1 = core:match("^(.-) %((.-)%)$")
    if b0 and bases[b0] and names[b0] then return lead .. names[b0] .. "(" .. (word(b1) or b1) .. ")" .. trail end
    -- 装備を作る画面の「Affix: 名前」「Affix: Tier 3 (名前)」
    local af = core:match("^Affix: (.+)$")
    if af then
      local tier, nm = af:match("^Tier (%d+) %((.+)%)$")
      local aj = affixName(nm or af)
      if aj then return lead .. (tier and "アフィックス: ティア " .. tier .. " (" .. aj .. ")" or "アフィックス: " .. aj) .. trail end
    end
    -- 装備を作る画面の一覧の「[モッドの文/モッドの文] (Suffix) (Desecrated)」
    local inner, tail = core:match("^%[(.+)%]( ?.*)$")
    if inner and (tail == "" or tail:find("^ %b()")) then
      local ij = plain(inner)
      if ij == inner and inner:find("/", 1, true) then
        local parts, hit = {}, false
        for p in (inner .. "/"):gmatch("(.-)/") do
          local q = plain(p)
          if q ~= p then hit = true end
          parts[#parts + 1] = q
        end
        if hit then ij = table.concat(parts, " / ") end
      end
      if ij ~= inner then
        local tj = tail:gsub("%((%a+)%)", function(w) return "(" .. (word(w) or w) .. ")" end)
        return lead .. "[" .. ij .. "]" .. tj .. trail
      end
    end
  end
  r = fromNamed(core:lower(), core)
  if r then return lead .. r .. trail end
  r = costText(core)
  if r then return lead .. r .. trail end
  r = numLabel(core)
  if r then return lead .. r .. trail end
  -- 計算画面の内訳の「数値 (説明)」の形(例: 「* 1.00 (modifiers to enemy damage)」)。後ろの説明だけを日本語にする
  local num, note = core:match("^(.-)%s*(%b())$")
  if num and num ~= "" and num:find("^[%d%s%.,%%x%*/=+%-%(%)~]+$") then
    local j = word(note)
    if not j then local p2 = plain(note); if p2 ~= note then j = p2 end end
    if j then return lead .. num .. " " .. j .. trail end
  end
  -- 「= 37 maximum survivable enemy damage」のように、記号と数値の後ろに言葉が続く形。後ろの言葉だけを日本語にする
  local op, rest = core:match("^([=*/x+%-]%s*[%d,%.]+%%?%s+)(%a.+)$")
  if op then
    local j = word(rest)
    if j then return lead .. op .. j .. trail end
  end
  for i = 1, #pats do
    local a = core:match(pats[i][1])
    if a then
      r = pats[i][2](a)
      if r then return lead .. r .. trail end
    end
  end
  -- PoB の言葉の表の「{}」「{*}」の入った文(例: 「Sort by {}」)
  for i = 1, #uiPats do
    local p = uiPats[i]
    local caps = { core:match(p[1]) }
    if caps[1] then
      local vals, ok = {}, true
      for k = 1, #caps do
        local c = caps[k]
        local j = word(c)
        -- 表で引けない時は、ほかの置き換え(名前の並び・効果の文など)でも日本語にできるかを見る
        if not j and c:find("%a") then
          local p2 = plain(c)
          if p2 ~= c then j = p2 end
        end
        if not j and not p[3][k] and c:find("%a") then ok = false; break end
        vals[k] = j or c
      end
      if ok then
        local k = 0
        r = p[2]:gsub("{}", function()
          k = k + 1
          return vals[k] or ""
        end)
        return lead .. r .. trail
      end
    end
  end
  -- 名前や言葉の並び(例: 計算画面の「オーラとバフのスキル」、内訳の「スキルの種類」)で、日本語が無い物が混じる時は、
  -- 半分以上が日本語になる時だけ、ある物を日本語にする(ほかの置き換えで日本語にならなかった時だけ。数値のある文は扱わない)
  if core:find(", ", 1, true) and not core:find("%d") then
    local parts2, hit, n = {}, 0, 0
    for p in (core .. ", "):gmatch("(.-), ") do
      n = n + 1
      local q = names[p] or word(p)
      if not q then
        -- 「種類: 名前」(例: POE2 の「Spectre: Black Scythe Arbalist」)
        local p0, p1 = p:match("^([^:]+): ([^:]+)$")
        p0, p1 = p0 and word(p0), p1 and word(p1)
        q = p0 and p1 and p0 .. ": " .. p1
      end
      if q and q ~= "" then hit = hit + 1 else q = nil end
      parts2[#parts2 + 1] = q or p
    end
    if hit >= 1 and hit * 2 >= n then return lead .. table.concat(parts2, ", ") .. trail end
  end
  do
    -- 「種類: 細かい種類」(例: 「Body Armour: Armour/Evasion」。アイテムを作る窓の一覧)
    local t0, t1 = core:match("^([^:]+): ([^:]+)$")
    local j0, j1 = t0 and word(t0), t1 and word(t1)
    if j0 and j1 then return lead .. j0 .. ": " .. j1 .. trail end
  end
  do
    -- 「名前 番号」(例: タイムレスジュエルの「Lethal Pride 12345」)
    local n0, n1 = core:match("^(.-) (%d+)$")
    if n0 and names[n0] then return lead .. names[n0] .. " " .. n1 .. trail end
  end
  r = rareName(core) or late
  if r then return lead .. r .. trail end
  return s
end
do
  -- アイテムのバリエーションの名前(▼の欄と、アイテムの窓の「Variant: 〇〇 (3 variants)」の行)と、「Exclusive to: 〇〇」の行。
  -- PoB のデータにあるバリエーションの名前だけを、「〇〇 (△△)」「〇〇: △△」などの部品に分けて日本語にする。
  -- 部品は、ゲームの名前か、言葉の表の「var 〇〇」の行から引く。リーグの名前は「lg 〇〇」の行から引く
  local set, busy, part
  local function known(v)
    if not set then
      if type(data) ~= "table" or type(data.uniques) ~= "table" or not next(data.uniques) then return false end
      set = {}
      local function add(list)
        for _, raw in pairs(type(list) == "table" and list or {}) do
          if type(raw) == "string" then
            for x in raw:gmatch("\n%s*Variant: ([^\r\n]+)") do set[(x:gsub("^{[%w_]+}", ""):gsub("%s+$", ""))] = true end
            for x in raw:gmatch("\n%s*Version: ([^\r\n]+)") do set[(x:gsub("%s+$", ""))] = true end
          end
        end
      end
      for _, list in pairs(data.uniques) do add(list) end
      add(data.rares)
    end
    return set[v]
  end
  local function fill(key, a, b)
    return ((ui["var " .. key] or key):gsub("#(%d)", function(d) return d == "1" and a or b end))
  end
  -- 英語の言葉が残らない時だけ返す(DPS・ES などの略語は残ってよい)
  local function full(v)
    local r = plain(v)
    if r == v then return nil end
    for w in r:gsub("%^x%x%x%x%x%x%x", ""):gmatch("%a%a+") do
      if w:upper() ~= w then return nil end
    end
    return r
  end
  -- 2つに分けた両方が日本語になる時だけ、つなげて返す
  local function two(f, a, b)
    local x = a and part(a)
    local y = x and part(b)
    return y and f:gsub("#(%d)", function(d) return d == "1" and x or y end)
  end
  local FORMS = {
    { "^([^()]-): (.+)$", "#1: #2" },
    { "^(.+) / (.+)$", "#1 / #2" },
    { "^%(([^()]+)%) (.+)$", "(#1) #2" },
    { "^(.-) %- (.+)$", "#1 - #2" },
    { "^(.+) %+ (.+)$", "#1 + #2" },
    { "^([^/]+)/(.+)$", "#1/#2" },
    { "^(.-) and (.+)$", "#1と#2" },
  }
  part = function(v)
    v = v:match("^%s*(.-)%s*$")
    if not v:find("%a") then return v end
    local a, b = v:match("^(%a+) (%d+)$")
    local r = a and word("var " .. a)
    if r then return r .. " " .. b end
    r = word("var " .. v) or full(v)
    if r then return r end
    if v:upper() == v then return v end
    a, b = v:match("^Pre%.? ?([%d%.]+%a?)$")
    if a then return fill("Pre #1", a) end
    a, b = v:match("^(.+) %(([^()]+)%)$")
    if a then r = two("#1(#2)", a, b); if r then return r end end
    a, b = v:match("^(.+) Pre%.? ?([%d%.]+)$")
    if a then a = part(a); return a and a .. "(" .. fill("Pre #1", b) .. ")" end
    a, b = v:match("^Pre%.? ?([%d%.]+) (.+)$")
    if a then b = part(b); return b and b .. "(" .. fill("Pre #1", a) .. ")" end
    a = v:match("^(.+) Current$")
    if a then return two("#1(#2)", a, "Current") end
    for _, f in ipairs(FORMS) do
      a, b = v:match(f[1])
      if a then r = two(f[2], a, b); if r then return r end end
    end
    a = v:match("^(.+) Aura Effect$")
    a = a and part(a)
    if a then return fill("#1 Aura Effect", a) end
    a = v:match("^(.+) Effect$")
    a = a and part(a)
    if a then return fill("#1 Effect", a) end
    a = v:match("^(.+) Big Range$")
    if a then return two("#1(#2)", a, "Big Range") end
    a, b = v:match("^(.+) (%d+)$")
    if a then a = part(a); return a and a .. " " .. b end
    a, b = v:match("^(.- %d+) (.+)$")
    if a then r = two("#1: #2", a, b); if r then return r end end
    -- 「アマナム」「プレフィックス」などの言葉と、その後ろの言葉
    local pos = 1
    while true do
      local sp = v:find(" ", pos, true)
      if not sp then return nil end
      a, b = word("var " .. v:sub(1, sp - 1)), word("var " .. v:sub(sp + 1))
      if a and b then return a .. ": " .. b end
      pos = sp + 1
    end
  end
  JBC_Variant = function(core)
    if busy then return nil end
    local v, n = core:match("^Variant: (.+) %((%d+) variants%)$")
    v = v or core:match("^Variant: (.+)$")
    local vs = not v and core:match("^Variants: (.+)$")
    local ver = not v and not vs and core:match("^Version: (.+)$")
    local lg = not v and not vs and not ver and core:match("^Exclusive to: (.+)$")
    if not v and not vs and not ver and not lg and not known(core) then return nil end
    busy = true
    local ok, r = pcall(function()
      if v then return n and fill("Variant: # (# variants)", part(v) or v, n) or fill("Variant: #", part(v) or v) end
      if ver then return fill("Version: #", part(ver) or ver) end
      if vs or lg then
        local o = {}
        for x in ((vs or lg) .. ", "):gmatch("(.-), ") do o[#o + 1] = lg and (ui["lg " .. x] or x) or part(x) or x end
        return fill(lg and "Exclusive to: #" or "Variants: #", table.concat(o, ", "))
      end
      return part(core)
    end)
    busy = false
    return ok and r or nil
  end
end
-- 計算画面の内訳の表に出る、PoB の中の名前(例: 「PhysicalDamage」「LowLife」)の日本語。言葉の表の「@」で始まる行から引く:
-- 「@n」ステータスと数、「@c」条件、「@k」スキルの種類など、「@f」文の形、「@a」だれの。
-- 「{D}」などの所は、「@D」などの行の言葉を1つずつ当てはめて、初めて使う時に全部の組を作る
local vnames
local function buildV()
  vnames = { n = {}, c = {}, k = {}, f = {}, a = {} }
  local part = {}
  for _, r in ipairs(vrows) do
    if r[1]:find("%u") then
      part[r[1]] = part[r[1]] or {}
      table.insert(part[r[1]], r)
    end
  end
  local function put(t, en, ja, vals)
    local g = en:match("{(%u)}")
    if g and part[g] then
      for _, q in ipairs(part[g]) do
        local v = {}
        for i = 1, #vals do v[i] = vals[i] end
        v[#v + 1] = q[3]
        put(t, (en:gsub("{%u}", function() return q[2] end, 1)), ja, v)
      end
      return
    end
    if #vals > 0 then
      local i = 0
      ja = ja:gsub("{(%d*)}", function(n) i = i + 1; return vals[tonumber(n) or i] end)
    end
    if not t[en] then t[en] = ja end
  end
  -- そのままの名前の行が、当てはめて作る行より先
  for pass = 1, 2 do
    for _, r in ipairs(vrows) do
      local t = vnames[r[1]]
      if t and (r[2]:find("{%u}") == nil) == (pass == 1) then put(t, r[2], r[3], {}) end
    end
  end
  vrows = nil
end
local function vform(k, ...)
  local f, v, i = vnames.f[k], { ... }, 0
  if not f then return nil end
  return (f:gsub("{(%d*)}", function(n) i = i + 1; return v[tonumber(n) or i] end))
end
-- 名前1つの日本語(無い時は nil)
JBC_VN = function(k, s)
  if type(s) ~= "string" then return nil end
  if not vnames then buildV() end
  local key = s:gsub(" ", "")
  local r = vnames[k] and vnames[k][key]
  if r then return r end
  if k == "n" then
    local c = key:match("^Condition:(.+)$")
    if c then
      c = JBC_VN("c", c)
      return c and vform("Condition", c)
    end
    local m = key:match("^Multiplier:(.+)$")
    if m then return JBC_VN("n", m) end
    local d = key:match("^(.+)Doubled$")
    d = d and vnames.n[d]
    if d then return vform("Doubled", d) end
  end
  return nil
end
-- 「A / B」の並び。敵・親などの名前が頭に付く物(例: 「enemy Power」)も引く
local function vlist(k, s)
  local o = {}
  for q in (s .. " / "):gmatch("(.-) / ") do
    local r = JBC_VN(k, q) or (k ~= "n" and JBC_VN("n", q)) or (k ~= "k" and JBC_VN("k", q))
    if not r then
      local a, b = q:match("^(%l%a*) (.+)$")
      if a and vnames.a[a:lower()] then r = vnames.a[a:lower()] .. (JBC_VN(k, b) or b) end
    end
    o[#o + 1] = r or names[q] or q
  end
  return table.concat(o, " / ")
end
-- 内訳の表の「Notes」の文1つ(例: 「Enemy Condition: Low Life」「5% per 10 Strength」)
JBC_Note = function(desc)
  if type(desc) ~= "string" or not desc:find("%a") then return desc end
  if not vnames then buildV() end
  local act, x = desc:match("^(%a-) ?Condition: (.+)$")
  if x then
    local y = x:match("^Not (.+)$")
    local a = act ~= "" and (vnames.a[act:lower()] or act .. " ") or ""
    return a .. (vform(y and "ConditionNot" or "Condition", vlist("c", y or x)) or desc)
  end
  local base, rest = desc:match("^([%d%.%+%-%% ]*)per (.+)$")
  if rest then
    local div, nm = rest:match("^([%d%.]+) (.+)$")
    nm = vlist("n", nm or rest)
    if div and div ~= "1" then nm = nm .. " " .. div .. " " end
    local b0, b1 = base:match("^(%S+) %+ (%S+) *$")
    if b0 then return vform("PerAdd", b0, nm, b1) or desc end
    return (vform("Per", nm, (base:gsub(" +$", ""))) or desc):gsub(" +$", "")
  end
  local pv, of = desc:match("^([%d%.%+%- ]+)%%+ of (.+)$")
  if of then return vform("PercentOf", vlist("n", of), pv) or desc end
  local l, op, rv = desc:match("^If (.-) ([<>]=) (.+)$")
  if l then
    local pc, rn = rv:match("^([%d%.]+%% )(.+)$")
    rn = rn or rv
    if rn:find("%a") then rn = vlist("n", rn) end
    return vform(op == ">=" and "AtLeast" or "AtMost", vlist("n", l), (pc or "") .. rn) or desc
  end
  local sk = desc:match("^Skill: (.+)$")
  if sk then
    local o = {}
    for q in (sk .. " / "):gmatch("(.-) / ") do o[#o + 1] = word(q) or q end
    return vform("Skill", table.concat(o, " / ")) or desc
  end
  for _, h in ipairs({ { "Skill type", "SkillType" }, { "Gem tag", "GemTag" }, { "Base flag", "BaseFlag" } }) do
    local t = desc:match("^" .. h[1] .. ": (.+)$")
    if t then
      local y = t:match("^Not (.+)$")
      return vform(h[2] .. (y and "Not" or ""), vlist("k", y or t)) or desc
    end
  end
  local n = desc:match("^When in slot #(.+)$")
  if n then return vform("Slot", n) or desc end
  n = desc:match("^Limited to (.+)$")
  if n then
    local sg, nm = n:match("^(%-?)(%a.*)$")
    if nm then n = sg .. vlist("n", nm) end
    return vform("Limit", n) or desc
  end
  n = desc:match("^Monster Tag: (.+)$")
  if n then return vform("MonsterTag", n) or desc end
  return JBC_VN("k", desc) or JBC_VN("c", desc) or desc
end
-- 「名前: 値」(入手元の窓)と、「モディファイア: 名前」
JBC_ModLine = function(value, name)
  local j = JBC_VN("n", name)
  return j and vform("Line", j, (plain(tostring(value))))
end
JBC_ModOf = function(name)
  local j = JBC_VN("n", name)
  return j and vform("Modifier", j)
end
-- 検索: PoB は英語の文を小文字にして比べるので、小文字の英語から日本語を引く表も作り、日本語で探した時は日本語の文とも比べる
local function trLowerLine(s)
  local r = namesL[s] or uiL[s]
  -- ノードの名前がほかの物の名前と違う時は、どちらの日本語でも探せるようにする
  if r and ownL[s] then r = r .. " " .. ownL[s] end
  if r then return r end
  -- 効果の文の形を先に探す(「,」のある効果の文を、名前の並びとして一部だけ日本語にしないため)
  r = fromTmpl(tmplL, s)
  if r then return r end
  r = fromNamed(s)
  if r then return r end
  if s:find(", ", 1, true) then
    local parts, hit = {}, false
    for p in (s .. ", "):gmatch("(.-), ") do
      local q = namesL[p]
      if q then hit = true end
      parts[#parts + 1] = q or p
    end
    if hit then return table.concat(parts, ", ") end
  end
  return nil
end
-- 同じ文を何度も調べないように、結果を覚えておく(日本語に無い文は false)
local lowCache = {}
-- ユニークの DB で、ファウルボーンのモッドの行は、PoB が元の行と変わった後の行をつないで探す。つなぐ前の2つを ItemDBControl.lua を書き換えた所で入れる
JBC_Parts = {}
local function trLower(s)
  if type(s) ~= "string" or s == "" then return nil end
  local c = lowCache[s]
  if c ~= nil then return c or nil end
  local r
  local pr = JBC_Parts[s]
  if pr then
    local a, b = trLower(pr[1]), trLower(pr[2])
    if a or b then r = (a or pr[1]) .. "\n" .. (b or pr[2]) end
  elseif s:sub(1, 9) == "foulborn " then
    -- ファウルボーンのモッドを持てるユニークは、PoB が名前の頭に「foulborn 」を付けて探す
    local rest = s:sub(10)
    r = "ファウルボーン" .. (trLower(rest) or rest)
  elseif s:find("\n", 1, true) then
    -- 複数の行の文: 全部で1つの形を先に探し、無ければ1行ずつ日本語にする
    r = trLowerLine(s)
    if not r then
      local out, hit = {}, false
      for line in (s .. "\n"):gmatch("(.-)\n") do
        local q = trLowerLine(line)
        if q then hit = true end
        out[#out + 1] = q or line
      end
      if hit then r = table.concat(out, "\n") end
    end
  else
    r = trLowerLine(s)
  end
  lowCache[s] = r or false
  return r
end
-- ジェムの選択の検索(GemSelectControl.lua を書き換えた所)から使う
JBC_JaName = function(en) return (type(en) == "string" and (names[en] or names[en .. " Support"])) or "" end
-- string.matchOrPattern(Common.lua で作られる)を、作られた時に包む
setmetatable(string, { __newindex = function(t, k, v)
  if k == "matchOrPattern" and type(v) == "function" then
    local orig = v
    v = function(s, p, ...)
      local r = orig(s, p, ...)
      if r or type(p) ~= "string" or not p:find("[\128-\255]") then return r end
      local ja = trLower(s)
      if ja then return orig(ja, p, ...) end
      return r
    end
  end
  rawset(t, k, v)
end })
-- PoB が長い文を「...」で切った物(英語の文の頭 + "...")→ 日本語の文を切った物
local clipped = {}
-- 行の区切りのある文(例: POE2 のクエスト報酬の選択肢)を、1行ずつ日本語にする
local trLines
local function tr(text)
  if type(text) ~= "string" or text == "" then return text end
  local k = clipped[text]
  if k then return k end
  -- 200字より長い文は、PoB の言葉の表に同じ文がある時だけ置き換える(読み込みの欄の1万字のコードなどを置き換えると、PoB が止まるため)
  if #text > 200 then
    local pre, body = text:match("^(%^x%x%x%x%x%x%x)(.*)$")
    if not pre then pre, body = text:match("^(%^%d)(.*)$") end
    if not pre then pre, body = "", text end
    local lead, core, trail = body:match("^(%s*)(.-)(%s*)$")
    local j = ui[core] or descOf(core)
    if not j and #text <= 900 then
      if nsJa and text:sub(-#NS_EN) == NS_EN then return tr(text:sub(1, -#NS_EN - 1)) .. nsJa end
      local c = cache[text]
      if c then return c end
      local bare = core:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")
      j = flav[core] or ui[bare] or fromTmpl(tmpl, bare) or fromTmpl(tmplL, bare:lower())
      if not j then
        local ls = text:find("\n", 1, true) and trLines(text) or text
        cache[text] = ls
        return ls
      end
    end
    if j then
      local res = pre .. lead .. j .. trail
      if #text <= 900 then cache[text] = res end
      return res
    end
    return text
  end
  local c = cache[text]
  if c then return c end
  if nsJa and #text > #NS_EN and text:sub(-#NS_EN) == NS_EN then
    local res = tr(text:sub(1, -#NS_EN - 1)) .. nsJa
    cache[text] = res
    return res
  end
  do
    local nm, rest = text:match("^([^%^]-)(   %^8%[.*)$")
    local aj = nm and affixName(nm)
    if aj then
      local res = aj .. tr(rest)
      cache[text] = res
      return res
    end
  end
  local out, pos, len, nseg, miss = {}, 1, #text, 0, false
  local function seg(t)
    nseg = nseg + 1
    local r = plain(t)
    if r == t and t:find("%a%a") then miss = true end
    return r
  end
  while pos <= len do
    local s, e = text:find("%^x%x%x%x%x%x%x", pos)
    local s2, e2 = text:find("%^%d", pos)
    if s2 and (not s or s2 < s) then s, e = s2, e2 end
    if not s then out[#out + 1] = seg(text:sub(pos)); break end
    if s > pos then out[#out + 1] = seg(text:sub(pos, s - 1)) end
    out[#out + 1] = text:sub(s, e)
    pos = e + 1
  end
  local res = table.concat(out)
  -- 文の途中で色が変わる行(例: 「... on Low ^xE05030Life ^7if you have ...」)で、英語のまま残った所がある時は、
  -- 色を除いた1行全体で日本語を引く(先頭の色だけ残す。途中の色は、日本語の語順では付ける所が無いため)
  if miss and nseg >= 2 then
    local pre, body = text:match("^(%^x%x%x%x%x%x%x)(.*)$")
    if not pre then pre, body = text:match("^(%^%d)(.*)$") end
    if not pre then pre, body = "", text end
    local stripped = body:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")
    local j = plain(stripped)
    if j ~= stripped then res = pre .. j end
  end
  -- 範囲が「(50 to 69)」の形の文は、「(50-69)」の形でもう一度引く
  if res == text then
    local x, n = text:gsub("%((%-?[%d%.]+) to (%-?[%d%.]+)%)", "(%1-%2)")
    if n > 0 then
      local j = tr(x)
      if j ~= x then res = j end
    end
  end
  -- 行の頭に字下げ(空白・タブ)がある文は、字下げを除いて日本語を引く
  if res == text then
    local lead, core = text:match("^([ \t]+)(%S.*)$")
    if lead then
      local j = tr(core)
      if j ~= core then res = lead .. j end
    end
  end
  if res == text and text:find("\n", 1, true) then res = trLines(text) end
  cache[text] = res
  return res
end
trLines = function(text)
  local o = {}
  for line in (text .. "\n"):gmatch("([^\n]*)\n") do o[#o + 1] = tr(line) end
  return table.concat(o, "\n")
end
-- 窓に足す複数の行の文を、全部で1つの文として日本語にする(日本語が無い時は nil。後で1行ずつ日本語にする)。
-- 行の頭と終わりの空白と、途中の色の指定は、除いてから引く。
-- 「Equipping」「Removing」のある文は、PoB が窓の区切りを見つけるのに使うので、そのまま返す
JBC_TipText = function(text)
  if type(text) ~= "string" or #text > 2500 or not text:find("\n", 1, true) then return nil end
  if text:find("Equipping", 1, true) or text:find("Removing", 1, true) then return nil end
  local t, ns = text, ""
  local cut = t:match("^(.-)%s*%^8%(Not supported in PoB yet%)$")
  if cut then t = cut; ns = " ^8" .. (nsJa or NS_EN) end
  local pre = t:match("^%^x%x%x%x%x%x%x") or t:match("^%^%d") or ""
  local raw = t:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""):match("^%s*(.-)%s*$")
  t = raw:gsub("[ \t]*\n[ \t]*", "\n")
  if not t:find("\n", 1, true) then return nil end
  local j = ui[t] or descOf(raw) or flav[t] or fromTmpl(tmpl, t) or fromTmpl(tmplL, t:lower())
  if not j then return nil end
  return pre .. j:gsub("\n", function() return "\n" .. pre end) .. ns
end
-- ツリーのノードの効果の文(sd)で、続いた行が1つの文になる所は、初めの行にまとめ、残りの行は「\1」(窓に足さない印)にする
do
  local seen = {}
  JBC_SdLines = function(sd)
    if type(sd) ~= "table" or not sd[2] then return sd end
    for _, l in ipairs(sd) do if type(l) ~= "string" then return sd end end
    local k = table.concat(sd, "\n")
    if seen[k] then return seen[k] end
    local o, i, n = {}, 1, #sd
    while i <= n do
      local m = math.min(4, n - i + 1)
      while m > 1 do
        local t = table.concat(sd, "\n", i, i + m - 1)
        if ui[t] or fromTmpl(tmpl, t) or fromTmpl(tmplL, t:lower()) then o[i] = t; break end
        m = m - 1
      end
      if m <= 1 then o[i] = sd[i]; m = 1 end
      for x = i + 1, i + m - 1 do o[x] = "\1" end
      i = i + m
    end
    seen[k] = o
    return o
  end
end
-- ジェムの窓の効果の文(list)も、同じようにまとめる。map は、PoB が文から効果の名前を引く表(まとめた文でも引けるようにする)
JBC_DescLines = function(list, map)
  local sd = JBC_SdLines(list)
  if sd == list then return list end
  local o = {}
  for i, l in ipairs(sd) do
    if l ~= "\1" then
      o[#o + 1] = l
      if type(map) == "table" and map[l] == nil then map[l] = map[list[i]] end
    end
  end
  return o
end
-- 窓に足さない行(日本語では、隣の行にまとめて書いてある行)
JBC_TipSkip = function(text)
  if type(text) ~= "string" then return false end
  if text:find("\1", 1, true) then return true end
  if #text > 300 or text:find("\n", 1, true) or not text:find("%a%a%a") then return false end
  if text:find("Equipping", 1, true) or text:find("Removing", 1, true) then return false end
  local r = tr(text):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")
  return not r:find("%S")
end
-- 条件設定画面のマップのモッドの名前(表の「mapmod 名前」の行)
JBC_MapMod = function(v) return ui["mapmod " .. tostring(v)] or v end
-- アイテムの窓の入手元の文(PoB のデータの「Source:」「Upgrade:」の行)。「unique{名前}」などの名前を「#」に置き換えた形で、
-- 表の「src 〇〇」の行を引き、日本語の「#1」「#2」などの所に、日本語にした名前を入れる
JBC_ItemSource = function(text)
  if type(text) ~= "string" then return text end
  local nm = {}
  local key = text:gsub("(%l+){([^}]+)}", function(kind, name)
    nm[#nm + 1] = kind .. "{" .. tr(name) .. "}"
    return "#"
  end)
  local ja = ui["src " .. key]
  if not ja then return nm[1] and text or tr(text) end
  return (ja:gsub("#(%d)", function(d) return nm[tonumber(d)] or "" end))
end
-- 選択の一覧(▼の欄)を開いて文字を入力した時の検索(SearchHost.lua と DropDownControl.lua を書き換えた所)から使う。
-- 探す言葉に日本語がある時は、一覧の日本語の表示の文と比べる(words が無い時は、そのまま日本語の表示の文を返す)
JBC_SearchValue = function(value, words)
  if type(value) ~= "string" or value == "" then return nil end
  if words then
    local ja = false
    for _, w in ipairs(words) do
      if type(w) == "string" and w:find("[\128-\255]") then ja = true; break end
    end
    if not ja then return nil end
  end
  local t = tr(value)
  if type(t) ~= "string" or t == value then return nil end
  return (t:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""))
end
-- 入力欄の文字(EditControl.lua を書き換えた所で JBC_RawBuf に入れる。ジェムの欄は入力中だけ)は、日本語に置き換えずに、入力したとおりに表示する
local function isRaw(text)
  local b = JBC_RawBuf
  if type(b) ~= "string" or type(text) ~= "string" then return false end
  local p = text:gsub("^%^x%x%x%x%x%x%x", ""):gsub("^%^%d", "")
  return p ~= "" and b:find(p, 1, true) ~= nil
end
-- ツリーの窓で、ノードの名前の横に出るオイルの色(高さ 18 の「Azure」など)。名前の表の「Azure Oil」から「オイル」を除いた物にする
local function oilWord(height, text)
  if height ~= 18 or type(text) ~= "string" then return nil end
  local pre, w = text:match("^(%^x%x%x%x%x%x%x)(%a+)$")
  if not w then pre, w = "", text:match("^(%a+)$") end
  local j = w and names[w .. " Oil"]
  if not j then return nil end
  local s = j:gsub("のオイル$", "")
  s = s:gsub("オイル$", "")
  return pre .. s
end
-- 案C「印を付ける」: 左の一覧(TextListControl。名前は x=170 の右寄せ、値は x=174 の左寄せ)で、大事な行に★、弱い値に▼と赤を付ける
local MAXHIT = { ["Phys Max Hit"] = "PhysicalMaximumHitTaken", ["Fire Max Hit"] = "FireMaximumHitTaken", ["Cold Max Hit"] = "ColdMaximumHitTaken",
  ["Lightning Max Hit"] = "LightningMaximumHitTaken", ["Elemental Max Hit"] = "LightningMaximumHitTaken", ["Chaos Max Hit"] = "ChaosMaximumHitTaken" }
local RESIST = { ["Fire Resistance"] = "Fire", ["Cold Resistance"] = "Cold", ["Lightning Resistance"] = "Lightning", ["Chaos Resistance"] = "Chaos" }
local markWeakAt, markPassY, markSection = {}, -1e9, "player"
local function mainOutput()
  local b = main and main.modes and main.modes.BUILD
  return b and b.calcsTab and b.calcsTab.mainOutput
end
local function isWeak(label, o)
  if not o then return false end
  local mh = MAXHIT[label]
  if mh then
    local v = o[mh]
    if type(v) ~= "number" then return false end
    local m = math.huge
    for _, k in pairs(MAXHIT) do local x = o[k]; if type(x) == "number" and x < m then m = x end end
    return v <= m
  end
  local el = RESIST[label]
  if el then
    if el == "Chaos" and o.ChaosInoculation then return false end
    local miss = o["Missing" .. el .. "Resist"]
    return type(miss) == "number" and miss > 0
  end
  return false
end
local function stripLeadColor(s)
  return (s:gsub("^%^x%x%x%x%x%x%x", ""):gsub("^%^%d", ""))
end
-- (Items 画面の右側の窓を、右側の範囲の中の座標で描いている間(JBC_LocalDraw)は、左の一覧の文と見分けられないので、印を付けない)
local function sideLabel(x, y, align, height, text)
  if JBC_LocalDraw or x ~= 170 or align ~= "RIGHT_X" or type(text) ~= "string" then return nil end
  if y < markPassY then markSection = "player" end
  markPassY = y
  local plainText = text:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")
  if height == 18 then
    if plainText == "Minion:" then markSection = "minion" elseif plainText == "Player:" then markSection = "player" end
    return nil
  end
  if height ~= 16 then return nil end
  markWeakAt[y] = nil
  local label = plainText:match("^(.-):$")
  if not label or markSection ~= "player" then return nil end
  local weak = isWeak(label, mainOutput())
  if weak then markWeakAt[y] = true end
  -- ヒット DPS(ゲーム画面のスキルの DPS と同じ種類の数字)と総合 DPS には、いつも★を付ける。
  -- この2つの行にマウスを乗せると、説明の窓を出す(jbcDrawStarTip)
  local star = label == "Combined DPS" or label == "Hit DPS" or label == "Effective Hit Pool" or (weak and MAXHIT[label] ~= nil)
  if not star then return nil end
  SetDrawColor(0.17, 0.14, 0.06)
  DrawImage(nil, 0, y, 280, height)
  SetDrawColor(1, 1, 1)
  return "^xFFD54F★ " .. stripLeadColor(tr(text))
end
local function sideValue(x, y, align, height, text)
  if JBC_LocalDraw or x ~= 174 or align ~= "LEFT" or height ~= 16 or type(text) ~= "string" or not markWeakAt[y] then return nil end
  return "^xFF6B6B" .. stripLeadColor(tr(text)) .. " ▼"
end
-- 案D「窓の頭に要点」: マウスを乗せた時の窓の「〜した場合:」のすぐ下に、総合 DPS と耐久値(EHP)の変化を1行で出す
local jbcBuildPatched = false
local function pct(a, b)
  if type(a) ~= "number" or type(b) ~= "number" or b == 0 then return nil end
  return (a / b - 1) * 100
end
local function partText(name, v)
  if not v then return nil end
  if v > 0.05 then return "^x33FF77" .. name .. " " .. string.format("%+.1f%%", v) end
  if v < -0.05 then return "^xFF6B6B" .. name .. " " .. string.format("%+.1f%%", v) end
  return "^x9AA3AD" .. name .. " ±0%"
end
local function jbcPatchBuild()
  if jbcBuildPatched then return end
  local b = main and main.modes and main.modes.BUILD
  if not b or type(b.AddStatComparesToTooltip) ~= "function" then return end
  jbcBuildPatched = true
  local orig = b.AddStatComparesToTooltip
  b.AddStatComparesToTooltip = function(self, tooltip, baseOutput, compareOutput, header, nodeCount)
    local lines = tooltip and tooltip.lines
    local n0 = lines and #lines or 0
    local count = orig(self, tooltip, baseOutput, compareOutput, header, nodeCount)
    if type(count) == "number" and count > 0 and lines and lines[n0 + 1] and type(baseOutput) == "table" and type(compareOutput) == "table" then
      local comb = type(baseOutput.CombinedDPS) == "number" and baseOutput.CombinedDPS > 0
      local dpsKey = comb and "CombinedDPS" or "TotalDPS"
      local a = partText(comb and "総合 DPS" or "ヒット DPS", pct(compareOutput[dpsKey], baseOutput[dpsKey]))
      local e = partText("耐久値(EHP)", pct(compareOutput.TotalEHP, baseOutput.TotalEHP))
      if a or e then
        local h = lines[n0 + 1]
        local text = (a or "") .. ((a and e) and "^7・" or "") .. (e or "")
        table.insert(lines, n0 + 2, { size = 16, text = text, block = h.block, font = h.font, center = h.center })
        local blk = tooltip.blocks and h.block and tooltip.blocks[h.block]
        if blk and blk.height then blk.height = blk.height + 18 end
      end
    end
    return count
  end
end
-- ツリーの窓(案A): ノードと反対側(左右)の、ツリーの上の端に出す(PassiveTreeView.lua を書き換えた所から呼ぶ)
JBC_TreeTipPos = function(scrX, scrY, size, totalW, totalH, vp)
  local m = 8
  local x
  if scrX >= vp.x + vp.width / 2 then
    x = vp.x + m
  else
    x = vp.x + vp.width - totalW - m
  end
  if x < vp.x then x = vp.x end
  local y = vp.y + m
  x, y = math.floor(x), math.floor(y)
  return x, y, x, y
end
-- Items 画面: 「このビルドの装備の一覧」と「ユニークの一覧」を「今の装備」の下に並べ、画面を縦に回せるようにする(ItemsTab.lua を書き換えた所から呼ぶ)。
-- 縦長の画面の時(PoB の portraitMode)は、PoB の並べ方のままにする
local ITEMS_DB_H = 420        -- 「ユニークの一覧」の高さ
local ITEMS_LIST_GAP = 60     -- 「今の装備」の一番下と「このビルドの装備の一覧」の間(一覧の名前と、上のボタンの行の分)
-- 2026-12-01 ユーザー: ①②③(左の列)の右端をそろえ、その右に細いスクロールバーを付ける。スクロールバーから左はホイールで縦に、右はホイールで横に回す。
-- 右側(説明・表示した装備・装備した時の効果)は、左の列を縦に回しても動かない(右側の物は、右側の基準(jbcRightRoot)に付ける。基準の位置は JBC_ItemsScroll で決める)
JBC_ItemsLayout = function(tab)
  local c = tab.controls
  if not (c and c.itemList and tab.lastSlot and c.setManage and c.craftDisplayItem and tab.anchorDisplayItem) then return end
  local tip = c.displayItemTip
  if main.portraitMode then
    -- 縦長の画面の時は、PoB の並べ方に戻す(PoB が毎回並べ直さない物だけ)
    if tab.jbcRightRoot then
      if tip then tip:SetAnchor("TOPLEFT", c.craftDisplayItem, "BOTTOMLEFT", 0, 8) end
      if c.sharedItemList then c.sharedItemList:SetAnchor("TOPLEFT", c.craftDisplayItem, "BOTTOMLEFT", 0, 232) end
    end
    return
  end
  -- 「このビルドの装備の一覧」(とその下の「ユニークの一覧」)の右端を、「今の装備」の欄の右端にそろえる
  local gap = ITEMS_LIST_GAP
  -- ジュエルのソケットが無い時は、「ツリー:」の行が一番下にあるので、その分だけ下げる(見出しが「ツリー:」の行と重ならないように)
  local spec = c.specSelect
  if spec and spec:IsShown() then
    local _, sy = spec:GetPos()
    local _, sh = spec:GetSize()
    local _, ly = tab.lastSlot:GetPos()
    local _, lh = tab.lastSlot:GetSize()
    if sy + sh > ly + lh then gap = gap + sy + sh - ly - lh end
  end
  c.itemList:SetAnchor("TOPRIGHT", tab.lastSlot, "BOTTOMRIGHT", 0, gap)
  if not tab.jbcRightRoot then tab.jbcRightRoot = JBC_New("Control", nil, { 0, 0, 0, 0 }) end
  local root = tab.jbcRightRoot
  -- 説明と貼り付けの案内は、右側の一番上にいつも出す(装備を表示している間も)
  local tipH = 0
  if tip then
    tip:SetAnchor("TOPLEFT", root, "TOPLEFT", 8, 6)
    local n = 1
    for _ in tostring(tip.label or ""):gmatch("\n") do n = n + 1 end
    tipH = n * 16 + 12
  end
  c.craftDisplayItem:SetAnchor("TOPLEFT", root, "TOPLEFT", 0, tipH + 14)
  tab.anchorDisplayItem:SetAnchor("TOPLEFT", root, "TOPLEFT", 0, tipH + 14)
  if c.sharedItemList then c.sharedItemList:SetAnchor("TOPLEFT", c.craftDisplayItem, "BOTTOMLEFT", 0, 44) end
end
-- 縦に回せる長さ(一番下の一覧の下まで)
JBC_ItemsMaxY = function(tab)
  if main.portraitMode then return nil end
  local c = tab.controls
  local y = select(2, tab.lastSlot:GetPos()) + 24
  for _, k in ipairs({ "uniqueDB", "rareDB", "visceraDB" }) do
    local db = c[k]
    if db and db:IsShown() then
      local _, dy = db:GetPos()
      local _, dh = db:GetSize()
      y = math.max(y, dy + dh + 24)
    end
  end
  return y
end
-- Items 画面の真ん中の列の説明(PoB の英語の説明の代わり)
local ITEMS_TIP = table.concat({
  "^7使い方:",
  "・一覧の装備名・装備欄・表示中の装備・入力欄を右クリックすると、",
  "　操作メニューが表示されます(装備・閉じるなど)。",
  "・メニューの「元に戻す」で、直前の操作を取り消せます。",
  "・ゲームでコピーした装備は、何もない場所を右クリックし、",
  "　「装備を貼り付け」を選択すると表示できます(Ctrl+V キーでも可)。",
  "・マウスホイールは、縦のスクロールバーより左側では上下に、",
  "　右側では左右にスクロールします。",
}, "\n")
-- 「このビルドの装備の一覧」で、今付けていない装備(Unused)の行に灰色の帯を付ける。
-- 帯は、その行の文を描く DrawString の所で描く(PoB の一覧は、行の文を作ってすぐに、その文を描く)。
-- 一覧の Draw は書き換えない(PoB の子のクラスは、親の Draw を「self.ListControl.Draw」で呼ぶので、物の側で書き換えると、ずっと呼び続けるため)
local function unusedBand(list)
  local origGRV = list.GetRowValue
  list.GetRowValue = function(self, column, index, value)
    local t = origGRV(self, column, index, value)
    if column == 1 and type(t) == "string" and t:find("%^9%(Unused%)$") then JBC_NextUnused = t else JBC_NextUnused = nil end
    return t
  end
end
-- DrawString の文が、帯を付ける行の文か(長い名前は、PoB が後ろを「...」にして描く)
local function isUnusedRow(text, exp)
  if text == exp then return true end
  if type(text) ~= "string" or #text < 4 or text:sub(-3) ~= "..." then return false end
  local head = text:sub(1, -4)
  return exp:sub(1, #head) == head
end
-- 説明の文を枠で囲む
local function frameLabel(lbl)
  local origDraw = lbl.Draw
  lbl.Draw = function(self, ...)
    if self:IsShown() then
      local x, y = self:GetPos()
      local w, n = 0, 0
      for line in (tostring(self.label) .. "\n"):gmatch("(.-)\n") do
        n = n + 1
        local lw = DrawStringWidth(16, "VAR", line)
        if lw > w then w = lw end
      end
      SetDrawColor(0.97, 0.65, 0)
      DrawImage(nil, x - 8, y - 6, w + 16, n * 16 + 12)
      SetDrawColor(0.12, 0.1, 0.04)
      DrawImage(nil, x - 6, y - 4, w + 12, n * 16 + 8)
      SetDrawColor(1, 1, 1)
    end
    return origDraw(self, ...)
  end
end
-- ページ(このスクリプトの JavaScript の側)への知らせは、タブの題名の後ろに付ける見えない文字で送る
-- (SetWindowTitle の文を、pob.cool がタブの題名にする)。見えない文字:
--   U+200B: PoB の入力欄を選んでいる間だけ付ける
--   U+2060: ホイールの設定を入れ終わった後に付ける(下の jbcScrollDefault)
--   U+2063 と U+2064: もう1コマ描いてほしい時に入れ替える(画面を横にずらした時など。pob.cool は操作がある時だけ描くため)
--   U+2061 か U+2062: ページに頼む事(U+2061: 日本語入力の欄を開く。U+2062: 貼り付け。
--     U+2061 を2つ: 貼り付けた装備を読み込めなかった知らせ。U+2061 と U+2062: 貼り付けた装備に読み取れない行があった知らせ)
--   U+200C と U+200D: ページに頼む事があるたびに入れ替える(一番後ろ)
local ZW_FOCUS, ZW_A, ZW_B = "\226\128\139", "\226\128\140", "\226\128\141"
local ZW_SCROLL = "\226\129\160"
local ZW_CMD_JA, ZW_CMD_PASTE = "\226\129\161", "\226\129\162"
local ZW_CMD_FAIL, ZW_CMD_PART = ZW_CMD_JA .. ZW_CMD_JA, ZW_CMD_JA .. ZW_CMD_PASTE
local ZW_DRAW_A, ZW_DRAW_B = "\226\129\163", "\226\129\164"
local jbcSWT = SetWindowTitle
local jbcTitle, jbcFocus, jbcParity = nil, false, false
local jbcScrollMark = false
local jbcCmd, jbcDraw = ZW_CMD_JA, false
local function jbcTitleMark()
  return (jbcScrollMark and ZW_SCROLL or "") .. (jbcFocus and ZW_FOCUS or "") .. (jbcDraw and ZW_DRAW_A or ZW_DRAW_B) .. jbcCmd .. (jbcParity and ZW_A or ZW_B)
end
local function jbcSendTitle()
  if type(jbcSWT) == "function" and jbcTitle then jbcSWT(jbcTitle .. jbcTitleMark()) end
end
if type(jbcSWT) == "function" then
  -- タブの題名(「ビルドの名前 (クラス) - Path of Building」)の、PoB が付けた名前とクラスの名前を日本語にする(利用者が付けた名前は変えない)。
  -- キャラクターを読み込んだ後は「ビルドの名前 (キャラクター, クラス, リーグ) - Path of Building」になる
  local function titleJa(t)
    local name, inner, app = t:match("^(.-) %(([^()]*)%)( %- Path of Building.*)$")
    if not name then return t end
    local char, cls, league = inner:match("^(.*), ([^,]+), ([^,]+)$")
    if char then
      inner = char .. ", " .. tr(cls) .. ", " .. tr(league)
    else
      inner = inner:gsub("[^+]+", function(s)
        local a, b, c = s:match("^(%s*)(.-)(%s*)$")
        return a .. tr(b) .. c
      end)
    end
    return (name == "Unnamed build" and tr(name) or name) .. " (" .. inner .. ")" .. app
  end
  SetWindowTitle = function(t, ...)
    jbcTitle = tostring(t or "")
    local ok, ja = pcall(titleJa, jbcTitle)
    if ok then jbcTitle = ja end
    return jbcSWT(jbcTitle .. jbcTitleMark(), ...)
  end
end
-- ページに頼む事(日本語入力の欄を開く・貼り付け)
local function jbcCommand(c)
  jbcCmd = c
  jbcParity = not jbcParity
  jbcSendTitle()
end
-- ページに、もう1コマ描くように頼む
local function jbcRequestDraw()
  jbcDraw = not jbcDraw
  jbcSendTitle()
end
-- 入力欄を選んでいる間: 1コマを描き終えた時に、そのコマで「選ばれている入力欄」が描かれたかで決める
-- (pob.cool は、マウスやキーを動かした時だけ描くので、時刻では決めない)
local jbcFrameNo, jbcFocusFrame = 0, -1
JBC_EditFocusSeen = function() jbcFocusFrame = jbcFrameNo end
local function jbcEndFrame()
  local f = (jbcFocusFrame == jbcFrameNo)
  if f ~= jbcFocus then
    jbcFocus = f
    jbcSendTitle()
  end
end
-- ホイールの設定: 縦に回す画面(Items 画面など)で、ホイールで▼の欄の値(装備など)が変わらないように、PoB の設定
-- 「Disable control scroll interaction」に、最初の1回だけチェックマークを入れて保存する。1回だけかは、ページの側で覚える
-- (ページが JBC_SCROLL_DEFAULT を入れた時だけ動く。入れ終わったら、タブの題名の後ろに U+2060 を付けて知らせる)。
-- 保存は、PoB の画面(ビルドの画面か一覧の画面)が出た後にする(画面が出る前に保存すると、PoB がエラーを出すため)
local function jbcScrollDefault()
  if not JBC_SCROLL_DEFAULT then return end
  if not (main and main.mode and not main.newMode and main.modes and main.modes[main.mode] and type(main.SaveSettings) == "function") then return end
  JBC_SCROLL_DEFAULT = nil
  if main.disableScrollControlInteraction ~= true then
    main.disableScrollControlInteraction = true
    pcall(main.SaveSettings, main)
  end
  jbcScrollMark = true
  jbcSendTitle()
end
-- 1コマの始めと終わり、キーとマウスのボタン: PoB の launch:OnFrame・OnKeyDown・OnKeyUp・OnChar を包む
-- (この Lua は Launch.lua の頭で動くので、それぞれが作られる時に包む)。右クリックのメニューの処理は、下の「右クリックのメニュー」で入れる
local jbcMenuFrame, jbcMenuKeyDown, jbcMenuKeyUp, jbcMenuChar
local jbcSMO = SetMainObject
if type(jbcSMO) == "function" then
  SetMainObject = function(obj, ...)
    if type(obj) == "table" and getmetatable(obj) == nil then
      setmetatable(obj, { __newindex = function(t, k, v)
        if k == "OnFrame" and type(v) == "function" then
          local orig = v
          v = function(...)
            jbcFrameNo = jbcFrameNo + 1
            if jbcMenuFrame then jbcMenuFrame(true) end
            orig(...)
            jbcEndFrame()
            jbcScrollDefault()
            if jbcMenuFrame then jbcMenuFrame(false) end
          end
        elseif (k == "OnKeyDown" or k == "OnKeyUp" or k == "OnChar") and type(v) == "function" then
          local orig, kind = v, k
          v = function(self, key, ...)
            local h
            if kind == "OnKeyDown" then h = jbcMenuKeyDown elseif kind == "OnKeyUp" then h = jbcMenuKeyUp else h = jbcMenuChar end
            if h then
              local ok, eat = pcall(h, key, ...)
              if ok and eat then return end
            end
            return orig(self, key, ...)
          end
        end
        rawset(t, k, v)
      end })
    end
    return jbcSMO(obj, ...)
  end
end
local jbcItemsTab = nil
local function jbcPatchItems()
  local b = main and main.modes and main.modes.BUILD
  local it = b and b.itemsTab
  if not it or it == jbcItemsTab then return end
  local c = it.controls
  if not (c and c.itemList and c.uniqueDB) then return end
  jbcItemsTab = it
  for _, k in ipairs({ "uniqueDB", "rareDB", "visceraDB" }) do
    local db = c[k]
    if db then
      local origH = db.height
      db.height = function(ctl)
        if main.portraitMode then
          if type(origH) == "function" then return origH(ctl) end
          return origH
        end
        return ITEMS_DB_H
      end
    end
  end
  unusedBand(c.itemList)
  c.itemList.label = "^7このビルドの装備一覧:"
  if type(c.itemList.labelPositionOffset) == "table" then c.itemList.labelPositionOffset = { 0, -20 } end
  local tip = c.displayItemTip
  if tip then
    tip.label = ITEMS_TIP
    frameLabel(tip)
  end
end
local ds, dsw, dsci = DrawString, DrawStringWidth, DrawStringCursorIndex
DrawString = function(x, y, align, height, font, text, ...)
  if not jbcBuildPatched then jbcPatchBuild() end
  jbcPatchItems()
  if JBC_NextUnused then
    local exp = JBC_NextUnused
    JBC_NextUnused = nil
    if isUnusedRow(text, exp) then
      SetDrawColor(0.2, 0.2, 0.2)
      DrawImage(nil, x, y + 1, 4000, height - 2)
      SetDrawColor(1, 1, 1)
    end
  end
  if JBC_RawBuf and isRaw(text) then return ds(x, y, align, height, font, text, ...) end
  return ds(x, y, align, height, font, oilWord(height, text) or sideLabel(x, y, align, height, text) or sideValue(x, y, align, height, text) or tr(text), ...)
end
DrawStringWidth = function(height, font, text, ...)
  if JBC_RawBuf and isRaw(text) then return dsw(height, font, text, ...) end
  return dsw(height, font, oilWord(height, text) or tr(text), ...)
end
-- 計算画面の行の名前(CalcSectionControl.lua を書き換えた所から使う)。名前の欄(幅128)に入らない日本語は、字を小さくして入れる
-- (条件設定画面の見出しで PoB がしているのと同じ方法)
JBC_CalcLabel = function(x, y, text)
  local size = 16
  if DrawStringWidth(16, "VAR", text) > 128 then
    size = DrawStringWidth(14, "VAR", text) <= 128 and 14 or DrawStringWidth(12, "VAR", text) <= 128 and 12 or 10
  end
  DrawString(x, y + (16 - size) / 2, "RIGHT_X", size, "VAR", text)
end
-- 一覧の欄で選んでいる物の文字(DropDownControl.lua を書き換えた所から使う。POE2 だけ)。欄に入らない時は、字を小さくして入れる。
-- 行の区切りのある文(クエスト報酬の選択肢)は、1行目だけを表示する
JBC_SelLabel = function(text, w, h)
  local line = tostring(text):match("^[^\n]*")
  -- 空白8個以上の後ろは、検索のための言葉(欄の外に出る。例: 条件設定画面のマップのモッド)なので、幅に入れない
  local head = line:find("        ", 1, true) and tr(line):match("^(.-)        ") or line
  local size, low = h, math.max(10, h - 4)
  while size > low and DrawStringWidth(size, "VAR", head) > w do size = size - 2 end
  if DrawStringWidth(size, "VAR", head) > w then size = h end
  DrawString(0, (h - size) / 2, "LEFT", size, "VAR", line)
end
-- 文を折り返す所(Main.lua の main:WrapString を書き換えた所から使う): 英語の文を先に日本語にして、日本語の文を字で折り返す
-- (英語の単語で折り返した後では、切れた英語の文を日本語にできないため)。日本語にならない文は nil を返し、PoB の折り返しを使う
local wrapCache = {}
-- 行の頭に置かない字(禁則)。折り返す所の次の字がこれらの時は、前の行の最後の字も一緒に次の行へ送る
-- (2026-12-03 パーティー画面で「。」だけが次の行に出た)
local JBC_NO_START = {}
for c in ("。、，．・：；？！」』）】〕〉》ー々ぁぃぅぇぉっゃゅょゎァィゥェォッャュョヮヵヶ)]}:;,.!?%"):gmatch("[\1-\127\194-\244][\128-\191]*") do JBC_NO_START[c] = true end
-- 行の終わりに置かない字(開きかっこ)は、次の行へ送る
local JBC_NO_END = {}
for c in ("「『（【〔〈《([{"):gmatch("[\1-\127\194-\244][\128-\191]*") do JBC_NO_END[c] = true end
-- 行の最後の1字。色の印で終わる時・空白の時・送ると行が空になる時は nil(送らない)
local function jbcLastChar(s)
  if s:match("%^%d$") or s:match("%^x%x%x%x%x%x%x$") then return nil end
  local j = #s
  while j > 0 do
    local b = s:byte(j)
    if b < 128 or b >= 192 then break end
    j = j - 1
  end
  if j < 1 then return nil end
  local c = s:sub(j)
  if c == " " then return nil end
  local rest = s:sub(1, j - 1):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")
  if rest == "" then return nil end
  return c
end
-- 行の最後にある、英字・数字の言葉の全部(「PoB」「25」など)。送ると行が空になる時は nil
local function jbcLastWord(s)
  local p = #s
  while p > 0 and s:sub(p, p):find("[%w%.,'%%%+%-]") do p = p - 1 end
  local w = s:sub(p + 1)
  -- 色の印(^7・^xRRGGBB)は言葉に含めない
  if s:sub(p, p) == "^" then w = w:sub(w:sub(1, 1) == "x" and 8 or 2) end
  if w == "" then return nil end
  local rest = s:sub(1, #s - #w):gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")
  if not rest:find("%S") then return nil end
  return w
end
JBC_WrapJa = function(str, height, width)
  if type(str) ~= "string" or str == "" then return nil end
  local key = str .. "\0" .. tostring(height) .. "\0" .. tostring(width)
  local c = wrapCache[key]
  if c ~= nil then return c or nil end
  -- 行の頭の字下げ(PoB の文の中のタブ)は、表で引く前に除く
  local s0 = str:gsub("\n[ \t]+", "\n"):gsub("<%a+>{([^{}]*)}", "%1")
  local t = tr(s0)
  if t == s0 or not t:find("[\128-\255]") then wrapCache[key] = false; return nil end
  local lines, cur, color, i, n = {}, "", "", 1, #t
  while i <= n do
    local ch
    local code = t:match("^%^x%x%x%x%x%x%x", i) or t:match("^%^%d", i)
    if code then
      color = code
      cur = cur .. code
      i = i + #code
    else
      local b = t:byte(i)
      local len = b >= 240 and 4 or b >= 224 and 3 or b >= 192 and 2 or 1
      ch = t:sub(i, i + len - 1)
      i = i + len
      if ch == "\n" then
        lines[#lines + 1] = cur
        cur = color
      elseif cur:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "") ~= "" and dsw(height, "VAR", cur .. ch) > width then
        -- 禁則: 次の字が行の頭に置かない字なら、前の行の最後の字も送る。前の行が開きかっこで終わるなら、それも送る
        local carry = ""
        -- 英字・数字の言葉の途中では行を変えない
        local word = ch:find("^[%w%.,'%%%+%-]$") and jbcLastWord(cur)
        if word then
          cur = cur:sub(1, #cur - #word)
          carry = word
        elseif JBC_NO_START[ch] then
          local last = jbcLastChar(cur)
          if last then cur = cur:sub(1, #cur - #last); carry = last end
        end
        local last2 = jbcLastChar(cur)
        if last2 and JBC_NO_END[last2] then cur = cur:sub(1, #cur - #last2); carry = last2 .. carry end
        lines[#lines + 1] = cur
        cur = color .. carry .. (ch == " " and "" or ch)
      else
        cur = cur .. ch
      end
    end
  end
  if cur ~= "" then lines[#lines + 1] = cur end
  wrapCache[key] = lines
  return lines
end
-- 条件設定画面のチェックマークの欄の名前(ConfigTab.lua と CheckBoxControl.lua を書き換えた所から使う)。
-- 欄の左(幅228)に入らない日本語は、字を小さくして入れる
JBC_FitCheck = function(o) o.jbcFit = 228; return o end
-- (POE2 の PoB は、部品を new("CheckBoxControl", …) の形で作る)
JBC_NewFit = function(...) return JBC_FitCheck(new(...)) end
JBC_CheckLabel = function(self, x, y, size, label)
  local s = size
  if self.jbcFit and DrawStringWidth(s, "VAR", label) > self.jbcFit then
    s = size - 2
    if DrawStringWidth(s, "VAR", label) > self.jbcFit then s = size - 4 end
  end
  DrawString(x, y + (size - s) / 2, "RIGHT_X", s, "VAR", label)
end
-- 一覧などで長い文を切る時(ListControl・ItemsTab)は、日本語の文で切る所を測る。
-- 呼んだ側は英語の文の頭に "..." を付けて描くので、その文を日本語の文を切った物に結び付けておく。
DrawStringCursorIndex = function(height, font, text, cursorX, cursorY, ...)
  if JBC_RawBuf and isRaw(text) then return dsci(height, font, text, cursorX, cursorY, ...) end
  local t = tr(text)
  if t == text or #text < 4 then return dsci(height, font, text, cursorX, cursorY, ...) end
  local idx = dsci(height, font, t, cursorX, cursorY, ...)
  if idx > #t then return #text + 1 end
  local cut = t:sub(1, idx - 1) .. "..."
  clipped[text:sub(1, #text - 2) .. "..."] = cut
  clipped[text:sub(1, #text - 1) .. "..."] = cut
  return #text - 1
end
-- ===========================================================================
-- 右クリックのメニュー: 右クリックした所でできることを全部、メニューにして出す
-- (Items 画面の一覧の名前・装備の欄・表示した装備・空いている所と、入力欄)。
-- 項目は左クリックで選ぶ。Esc キーを押すか、ほかの所をクリックすると閉じる。
-- メニューを出している間は、PoB からはマウスが画面の外にあるように見せる(下の一覧の窓や、選んだ印が出ないように)
-- ===========================================================================
local MENU_ROW, MENU_PAD, MENU_FONT, MENU_SEP = 22, 10, 16, 9
local jbcMenu, jbcMenuRun = nil, nil
local jbcEatUp = {}
local jbcGCP = GetCursorPos
-- 右上の枠(計算の想定の切り替え。下の「計算の想定の切り替え」): 場所(rect)、マウスで押している間(press)、ドラッグ中(drag)
local jbcPnl = { loaded = false, dx = nil, dy = nil, rect = nil, active = false, press = nil, drag = false }
GetCursorPos = function(...)
  if jbcMenu then return -10000, -10000 end
  -- 枠を押している間と、枠の上にマウスがある間は、PoB からはマウスが画面の外にあるように見せる(枠の下の物の窓を出さない)
  if jbcPnl.press then return -10000, -10000 end
  local r = jbcPnl.active and jbcPnl.rect
  if r then
    local cx, cy = jbcGCP(...)
    if cx >= r[1] and cx < r[1] + r[3] and cy >= r[2] and cy < r[2] + r[4] then return -10000, -10000 end
    return cx, cy
  end
  return jbcGCP(...)
end
local function jbcScreen()
  if type(GetVirtualScreenSize) == "function" then return GetVirtualScreenSize() end
  return GetScreenSize()
end
-- メニューを開く(top と bottom: 右クリックした行の上下。メニューは行のすぐ下に出し、下に入らない時は行の上に出す)
local function jbcOpenMenu(items, top, bottom)
  if type(items) ~= "table" then return false end
  local list = {}
  for _, it in ipairs(items) do
    if not (it.sep and (#list == 0 or list[#list].sep)) then list[#list + 1] = it end
  end
  while #list > 0 and list[#list].sep do list[#list] = nil end
  if #list == 0 then return false end
  local cx, cy = jbcGCP()
  local sw, sh = jbcScreen()
  local w, h = 0, 4
  for _, it in ipairs(list) do
    if it.sep then
      h = h + MENU_SEP
    else
      local tw = dsw(MENU_FONT, "VAR", it.label)
      if tw > w then w = tw end
      h = h + MENU_ROW
    end
  end
  w = w + MENU_PAD * 2 + 4
  local x = cx + 2
  if x + w > sw - 2 then x = math.max(2, sw - 2 - w) end
  top, bottom = top or cy, bottom or cy
  local y = bottom + 1
  if y + h > sh - 2 then
    y = top - h - 1
    if y < 2 then y = math.max(2, sh - 2 - h) end
  end
  jbcMenu = { x = math.floor(x), y = math.floor(y), w = math.floor(w), h = h, items = list }
  return true
end
local function jbcMenuHit()
  local m = jbcMenu
  if not m then return nil end
  local cx, cy = jbcGCP()
  if cx < m.x or cx >= m.x + m.w then return nil end
  local y = m.y + 2
  for i, it in ipairs(m.items) do
    if it.sep then
      y = y + MENU_SEP
    else
      if cy >= y and cy < y + MENU_ROW then return i end
      y = y + MENU_ROW
    end
  end
  return nil
end
local function jbcDrawMenu()
  local m = jbcMenu
  if not m then return end
  local hit = jbcMenuHit()
  if hit then m.key = nil end
  local cur = hit or m.key
  SetDrawLayer(5000, 0)
  SetDrawColor(0.75, 0.75, 0.75)
  DrawImage(nil, m.x, m.y, m.w, m.h)
  SetDrawColor(0.1, 0.11, 0.13)
  DrawImage(nil, m.x + 1, m.y + 1, m.w - 2, m.h - 2)
  local y = m.y + 2
  for i, it in ipairs(m.items) do
    if it.sep then
      SetDrawColor(0.4, 0.4, 0.4)
      DrawImage(nil, m.x + 6, y + 4, m.w - 12, 1)
      y = y + MENU_SEP
    else
      local on = it.enabled ~= false
      if i == cur and on then
        SetDrawColor(0.1, 0.44, 0.76)
        DrawImage(nil, m.x + 2, y, m.w - 4, MENU_ROW)
      end
      SetDrawColor(1, 1, 1)
      ds(m.x + 2 + MENU_PAD, y + 3, "LEFT", MENU_FONT, "VAR", (on and "^7" or "^x7F7F7F") .. it.label)
      y = y + MENU_ROW
    end
  end
  SetDrawLayer(1000, 0)
end
-- Items 画面を表示している時の itemsTab(PoB の別の窓(ポップアップ)が開いている時は nil)
local function jbcItemsView()
  if not main or main.mode ~= "BUILD" or (main.popups and main.popups[1]) then return nil end
  local b = main.modes and main.modes.BUILD
  if not b or b.viewMode ~= "ITEMS" then return nil end
  local it = b.itemsTab
  if not it or not it.controls then return nil end
  return it
end
-- 装備の欄の名前(日本語の画面と同じ言葉)
local function jbcSlotName(slot)
  local l = tostring(slot.label or slot.slotName or "")
  local t = tr("^7" .. l .. ":")
  if type(t) == "string" then
    t = t:gsub("^%^7", ""):gsub("[:：]%s*$", "")
    if t ~= "" and t ~= l then return t end
  end
  local t2 = tr(l)
  if type(t2) == "string" and t2 ~= "" then return t2 end
  return l
end
-- PoB の処理が Ctrl キーと Shift キーを見ている時に、押していないことにして呼ぶ
local function jbcNoMods(f, ...)
  local ik = IsKeyDown
  IsKeyDown = function(k) if k == "CTRL" or k == "SHIFT" then return false end return ik(k) end
  local ok, err = pcall(f, ...)
  IsKeyDown = ik
  if not ok then error(err, 0) end
end
local function jbcDone(it)
  it:PopulateSlots()
  it:AddUndoState()
  it.build.buildFlag = true
end
-- 装備した時、真ん中にその装備を表示していたら、表示を閉じる(2026-12-01 ユーザー「装備した後表示窓が消えない」)
local function jbcCloseShown(it, id, name)
  local d = it.displayItem
  if d and ((id and id ~= 0 and d.id == id) or (name and d.name == name)) then it:SetDisplayItem() end
end
local function jbcEquip(it, slot, id)
  slot:SetSelItemId(id)
  jbcDone(it)
  jbcCloseShown(it, id)
end
-- その装備を付けられる欄(今表示している欄だけ)
local function jbcSlotsFor(it, item)
  local r = {}
  for _, slot in ipairs(it.orderedSlots or {}) do
    if slot:IsShown() and it:IsItemValidForSlot(item, slot.slotName) then r[#r + 1] = slot end
  end
  return r
end
local function jbcAddItem(it, raw)
  local n = JBC_New("Item", raw)
  n:NormaliseQuality()
  it:AddItem(n, true)
  return n
end
-- 元に戻した後に、フラスコの「有効」のチェックマークを、戻した状態に合わせる
-- (PoB の元に戻す処理(RestoreUndoState)は、装備のセットの値だけを戻し、欄のチェックマークと slot.active を戻さないため)
local function jbcSyncFlasks(it)
  local set = it.activeItemSet
  if type(set) ~= "table" then return end
  for slotName, slot in pairs(it.slots or {}) do
    local s = set[slotName]
    if not slot.nodeId and type(s) == "table" and s.active ~= nil then
      slot.active = s.active
      if slot.controls and slot.controls.activate then slot.controls.activate.state = s.active end
    end
  end
end
-- どのメニューにも付ける項目(元に戻す・やり直す・貼り付け・Wiki)
local function jbcCommon(it, items, item, withPaste)
  items[#items + 1] = { sep = true }
  items[#items + 1] = { label = "元に戻す", enabled = it.undo ~= nil and it.undo[2] ~= nil, run = function() it:Undo(); jbcSyncFlasks(it); it.build.buildFlag = true end }
  items[#items + 1] = { label = "やり直す", enabled = it.redo ~= nil and it.redo[1] ~= nil, run = function() it:Redo(); jbcSyncFlasks(it); it.build.buildFlag = true end }
  if withPaste then
    items[#items + 1] = { sep = true }
    items[#items + 1] = { label = "装備を貼り付け", run = function()
      if it.SelectControl then it:SelectControl() end
      jbcCommand(ZW_CMD_PASTE)
    end }
  end
  if item and itemLib and itemLib.wiki and itemLib.wiki.openItem then
    items[#items + 1] = { sep = true }
    items[#items + 1] = { label = "Wiki で調べる(英語のページが開きます)", run = function() itemLib.wiki.openItem(item) end }
  end
end
-- 一覧の行(マウスの下の行の番号と、その行の上下の位置。PoB の ListControl と同じ計算)
local function jbcListRow(list)
  local x, y = list:GetPos()
  local cx, cy = jbcGCP()
  local rr = list:GetRowRegion()
  if cx >= x + rr.x and cy >= y + rr.y and cx < x + rr.x + rr.width and cy < y + rr.y + rr.height then
    local off = list.controls.scrollBarV.offset
    local idx = math.floor((cy - y - rr.y + off) / list.rowHeight) + 1
    if list.list[idx] ~= nil then
      local top = y + rr.y + (idx - 1) * list.rowHeight - off
      return idx, top, top + list.rowHeight
    end
  end
end
-- 「このビルドの装備の一覧」の名前
local function jbcItemListMenu(it, list, idx)
  local itemId = list.list[idx]
  local item = itemId and it.items[itemId]
  if not item then return nil end
  local items = {}
  for _, slot in ipairs(jbcSlotsFor(it, item)) do
    local name = jbcSlotName(slot)
    if slot.selItemId == item.id then
      items[#items + 1] = { label = "「" .. name .. "」から外す", run = function() jbcEquip(it, slot, 0) end }
    else
      items[#items + 1] = { label = "「" .. name .. "」に装備する", run = function() jbcEquip(it, slot, item.id) end }
    end
  end
  items[#items + 1] = { sep = true }
  items[#items + 1] = { label = "内容を表示", run = function() jbcNoMods(list.OnSelClick, list, idx, itemId, true) end }
  items[#items + 1] = { label = "装備のテキストをコピー", run = function() list:OnSelCopy(idx, itemId) end }
  items[#items + 1] = { label = "このビルドから削除", run = function() list:OnSelDelete(idx, itemId) end }
  jbcCommon(it, items, item)
  return items
end
-- 「ユニークの一覧」などの名前
local function jbcDBMenu(it, db, idx)
  local item = db.list[idx]
  if not item then return nil end
  local items = {}
  for _, slot in ipairs(jbcSlotsFor(it, item)) do
    local name = jbcSlotName(slot)
    items[#items + 1] = { label = "このビルドに追加して「" .. name .. "」に装備する", run = function()
      local n = jbcAddItem(it, item.raw)
      slot:SetSelItemId(n.id)
      if it.AddForbiddenJewelCounterpart then it:AddForbiddenJewelCounterpart(n) end
      jbcDone(it)
      jbcCloseShown(it, nil, item.name)
    end }
  end
  items[#items + 1] = { label = "このビルドに追加する(装備しない)", run = function()
    local n = jbcAddItem(it, item.raw)
    if it.AddForbiddenJewelCounterpart then it:AddForbiddenJewelCounterpart(n) end
    jbcDone(it)
    local il = it.controls.itemList
    if il and il.UpdateList then il:UpdateList() end
  end }
  items[#items + 1] = { sep = true }
  items[#items + 1] = { label = "内容を表示", run = function() jbcNoMods(db.OnSelClick, db, idx, item, true) end }
  items[#items + 1] = { label = "装備のテキストをコピー", run = function() db:OnSelCopy(idx, item) end }
  jbcCommon(it, items, item)
  return items
end
-- 装備の欄
local function jbcSlotMenu(it, slot)
  local items = {}
  local id = slot.selItemId or 0
  local item = id ~= 0 and it.items[id] or nil
  items[#items + 1] = { label = "装備を変更(一覧を開く)", enabled = slot:IsEnabled(), run = function()
    it:SelectControl(slot)
    slot.dropped = true
    if slot.ScrollSelIntoView then slot:ScrollSelIntoView() end
  end }
  if item then
    items[#items + 1] = { label = "装備を外す", run = function() jbcEquip(it, slot, 0) end }
    items[#items + 1] = { label = "内容を表示", run = function() jbcNoMods(it.controls.itemList.OnSelClick, it.controls.itemList, 0, id, true) end }
    items[#items + 1] = { label = "装備のテキストをコピー", run = function() Copy((item:BuildRaw():gsub("\n", "\r\n"))) end }
  end
  local cb = slot.controls and slot.controls.activate
  if cb and cb:IsShown() then
    items[#items + 1] = { label = cb.state and "フラスコを無効にする" or "フラスコを有効にする", enabled = cb:IsEnabled(), run = function()
      cb.state = not cb.state
      if cb.changeFunc then cb.changeFunc(cb.state) end
    end }
  end
  jbcCommon(it, items, item)
  return items
end
-- 表示した装備(真ん中の列): PoB のボタンと同じ働き(その装備で出ている物だけ)
local DISP_BTNS = {
  { "removeDisplayItem", "閉じる" },
  { "addDisplayItem" },
  { "editDisplayItem", "装備のテキストを編集..." },
  { sep = true },
  { "displayItemBuySimilar", "類似品をトレードサイトで検索..." },
  { "displayItemAddSocket", "ソケットを追加" },
  { "displayItemEnchant", "エンチャントを変更..." },
  { "displayItemEnchant2", "エンチャント2を変更..." },
  { "displayItemAnoint", "アノイント..." },
  { "displayItemAnoint2", "アノイント2..." },
  { "displayItemAnoint3", "アノイント3..." },
  { "displayItemAnoint4", "アノイント4..." },
  { "displayItemCorrupt", "コラプト..." },
  { "displayItemAddImplicit", "インプリシットを追加..." },
  { "displayItemAddCustom", "モッドを追加..." },
  { "displayItemAddCrucible", "クルーシブルモッドを追加..." },
}
local function jbcDisplayMenu(it)
  local c = it.controls
  local items = {}
  for _, b in ipairs(DISP_BTNS) do
    if b.sep then
      items[#items + 1] = { sep = true }
    else
      local ctl = c[b[1]]
      if ctl and ctl:IsShown() then
        local label = b[2]
        if not label then
          local l = ctl.label
          if type(l) == "function" then l = l() end
          label = (l == "Save") and "保存(このビルドの装備を上書き)" or "このビルドに追加"
        end
        items[#items + 1] = { label = label, enabled = ctl:IsEnabled(), run = function() if ctl.onClick then ctl.onClick() end end }
      end
    end
  end
  jbcCommon(it, items, it.displayItem)
  return items
end
-- Items 画面で右クリックした所のメニュー(一覧・欄・表示した装備・空いている所)。PoB のほかの部品の上では nil(PoB の動きのまま)
local function jbcFindItemsMenu()
  local it = jbcItemsView()
  if not it then return nil end
  local cx, cy = jbcGCP()
  local vp = it.jbcViewPort
  if not vp or cx < vp.x or cx >= vp.x + vp.width or cy < vp.y or cy >= vp.y + vp.height then return nil end
  local sel = it.selControl
  if sel and sel.dropped then return nil end
  local c = it.controls
  local tt = it.displayItemTooltip
  if it.displayItem and tt and tt.jbcRect then
    -- 表示した装備の窓と、装備した時の効果の窓
    local rects = { tt.jbcRect }
    for _, g in ipairs(it.jbcEffects or {}) do if g.jbcRect then rects[#rects + 1] = g.jbcRect end end
    for _, r in ipairs(rects) do
      if cx >= r[1] and cx < r[1] + r[3] and cy >= r[2] and cy < r[2] + r[4] then
        return jbcDisplayMenu(it), cy, cy
      end
    end
  end
  local list = c.itemList
  if list and list:IsShown() and list:IsMouseOver() then
    local idx, top, bottom = jbcListRow(list)
    if idx then return jbcItemListMenu(it, list, idx), top, bottom end
    return nil
  end
  for _, k in ipairs({ "uniqueDB", "rareDB", "visceraDB" }) do
    local db = c[k]
    if db and db:IsShown() and db:IsMouseOver() then
      local idx, top, bottom = jbcListRow(db)
      if idx then return jbcDBMenu(it, db, idx), top, bottom end
      return nil
    end
  end
  for _, slot in ipairs(it.orderedSlots or {}) do
    if slot:IsShown() and slot:IsMouseOver() then
      if slot.dropped then return nil end
      local _, y = slot:GetPos()
      local _, h = slot:GetSize()
      return jbcSlotMenu(it, slot), y, y + h
    end
  end
  local mo = it:GetMouseOverControl()
  if mo and mo._className ~= "LabelControl" and mo._className ~= "Control" then return nil end
  local items = {}
  jbcCommon(it, items, nil, true)
  return items, cy, cy
end
-- 入力欄の右クリック(EditControl.lua と GemSelectControl.lua を書き換えた所から呼ぶ)
JBC_RightClickJa = function(ctl)
  local function selText()
    local b = type(ctl.buf) == "string" and ctl.buf or ""
    local l, r = math.min(ctl.caret, ctl.sel), math.max(ctl.caret, ctl.sel)
    return b:sub(l, r - 1)
  end
  local buf = type(ctl.buf) == "string" and ctl.buf or ""
  local hasSel = ctl.sel ~= nil and ctl.caret ~= nil and ctl.sel ~= ctl.caret
  local items = {
    { label = "日本語で入力", run = function() jbcCommand(ZW_CMD_JA) end },
    { label = "貼り付け", run = function() jbcCommand(ZW_CMD_PASTE) end },
    { sep = true },
    { label = "切り取り", enabled = hasSel and not ctl.protected, run = function() Copy(selText()); ctl:ReplaceSel("") end },
    { label = "コピー", enabled = hasSel and not ctl.protected, run = function() Copy(selText()) end },
    { label = "すべて選択", enabled = #buf > 0, run = function() ctl:SelectAll() end },
    { label = "入力内容を削除", enabled = #buf > 0, run = function() ctl:SetText("", true) end },
    { sep = true },
    { label = "元に戻す", enabled = ctl.undo ~= nil and ctl.undo[2] ~= nil, run = function() ctl:Undo() end },
    { label = "やり直す", enabled = ctl.redo ~= nil and ctl.redo[1] ~= nil, run = function() ctl:Redo() end },
  }
  local _, y = ctl:GetPos()
  local _, h = ctl:GetSize()
  jbcOpenMenu(items, y, y + h)
  return true
end
-- ===========================================================================
-- 貼り付けた装備の文(Items 画面の Ctrl+V キーと、メニューの「装備を貼り付け」。ItemsTab.lua を書き換えた所から呼ぶ)。
-- ゲームの日本語画面でコピーした文は、英語に直してから PoB に渡す(PoB は英語の文しか読めないため)。
-- 見出しの日本語は、Sidekick(MIT)の data/poe1/ja/texts.json と同じ。効果の文の後ろの「 (implicit)」などの印と「 (augmented)」は、
-- 日本語の画面でも英語のまま(Awakened PoE Trade の読み方と同じ)。効果の文は、公式の日本語データの対応表(tmpl)を逆に引く。
-- 読み込めなかった時と、読み取れない行があった時は、ページに知らせを頼む(入力欄を選んでいる時は頼まない)
-- ===========================================================================
-- 装備の文の日本語(レアアイテムの名前・読み取れなかった行)を、PoB が「?」にしないようにする(Common.lua に足した所で見る)
JBC_KeepUtf8 = true
-- Items 画面で入力欄(検索など)を選んでいる時の Ctrl+V キーは、入力欄に渡す(ItemsTab.lua を書き換えた所から呼ぶ)
JBC_PasteToEdit = function(tab)
  local sel = tab.selControl
  return sel ~= nil and sel.buf ~= nil
end
JBC_PasteItem = (function()
  -- 「見出し: 値」の見出し
  local SPEC = {
    ["品質"] = "Quality", ["アーマー"] = "Armour", ["回避力"] = "Evasion Rating", ["エナジーシールド"] = "Energy Shield",
    ["ワード"] = "Ward", ["ブロック率"] = "Chance to Block", ["物理ダメージ"] = "Physical Damage",
    ["元素ダメージ"] = "Elemental Damage", ["混沌ダメージ"] = "Chaos Damage", ["クリティカル率"] = "Critical Strike Chance",
    ["秒間アタック回数"] = "Attacks per Second", ["メモリーストランド"] = "Memory Strands", ["ソケット"] = "Sockets",
    ["アイテムレベル"] = "Item Level", ["レベル"] = "Level", ["筋力"] = "Str", ["器用さ"] = "Dex", ["知性"] = "Int",
  }
  -- 1行だけの印
  local FLAG = {
    ["装備要求"] = "Requirements:", ["コラプト状態"] = "Corrupted", ["二重コラプト"] = "Corrupted", ["ミラー状態"] = "Mirrored",
    ["スプリット"] = "Split", ["未鑑定"] = "Unidentified",
    ["シェイパーアイテム"] = "Shaper Item", ["エルダーアイテム"] = "Elder Item", ["クルセイダーアイテム"] = "Crusader Item",
    ["レディーマーアイテム"] = "Redeemer Item", ["ハンターアイテム"] = "Hunter Item", ["ウォーロードアイテム"] = "Warlord Item",
    ["このアイテムを使用できません。アイテムの効果は無視されます"] = "You cannot use this item. Its stats will be ignored",
  }
  local RARITY = { ["ノーマル"] = "Normal", ["マジック"] = "Magic", ["レア"] = "Rare", ["ユニーク"] = "Unique",
    ["ジェム"] = "Gem", ["カレンシー"] = "Currency", ["占いカード"] = "Divination Card" }
  -- ベースの名前の前に付く言葉
  local HEAD = { { "上質な", "Superior " }, { "シンセサイズされた", "Synthesised " }, { "痕跡", "Vestigial " } }
  -- POE2 のゲームの日本語画面は、見出しと印の言葉が違う(公式の日本語データの言葉)。「規格外の」の付いたベースは、PoB が読めないので外す
  local POE2 = JBC_GAME == "poe2"
  local RADIUS = { ["極小"] = "Very Small", ["小"] = "Small", ["中小"] = "Medium-Small", ["中"] = "Medium", ["中大"] = "Medium-Large",
    ["大"] = "Large", ["特大"] = "Very Large", ["巨大"] = "Massive", ["変更可能"] = "Variable" }
  if POE2 then
    for k, v in pairs({ ["クリティカルヒット率"] = "Critical Hit Chance", ["火ダメージ"] = "Fire Damage", ["冷気ダメージ"] = "Cold Damage",
      ["雷ダメージ"] = "Lightning Damage", ["再装填時間"] = "Reload Time", ["ルーンワード"] = "Ward", ["チャームスロット"] = "Charm Slots",
      ["スピリット"] = "Spirit", ["半径"] = "Radius", ["個数制限"] = "Limited to" }) do SPEC[k] = v end
    for k, v in pairs({ ["ダブルコラプト状態"] = "Twice Corrupted", ["聖別化"] = "Sanctified", ["冒涜プレフィックス"] = "Desecrated Prefix",
      ["冒涜サフィックス"] = "Desecrated Suffix", ["フラクチャーアイテム"] = "Fractured Item", ["変更不可"] = "Unmodifiable" }) do FLAG[k] = v end
    HEAD[#HEAD + 1] = { "規格外の", "" }
  end
  -- Lua の探し方で、文字のまま探すために % を付ける文字
  local MAGIC = "[%^%$%(%)%%%.%[%]%*%+%-%?]"
  local rev
  -- 文の中の数値(効果の文の形の時は {番号} も)を # にした鍵。src: # ごとの {番号}(数値の時は "L")、val: # ごとの数値。
  -- 数値の頭の + と - は、前が数字でない時だけ数値に含める(「10-20」の - は区切り)
  local function tok(s, tm)
    local out, src, val = {}, {}, {}
    local pos = 1
    while true do
      local a, b, idx
      if tm then a, b, idx = s:find("\3(%d+)\4", pos) end
      local c, d = s:find("%d+%.?%d*", pos)
      local ph = a and (not c or a < c)
      if not ph and not c then out[#out + 1] = s:sub(pos); break end
      local st = ph and a or c
      local en = ph and b or d
      local sg = st > pos and s:sub(st - 1, st - 1) or ""
      local signed = (sg == "+" or sg == "-") and not (st > 2 and s:sub(st - 2, st - 2):find("[%d\4]"))
      out[#out + 1] = s:sub(pos, st - 1 - (signed and 1 or 0))
      out[#out + 1] = "#"
      if ph then
        src[#src + 1] = idx
        val[#val + 1] = false
      else
        src[#src + 1] = "L"
        val[#val + 1] = (signed and sg or "") .. s:sub(c, d)
      end
      pos = en + 1
    end
    return table.concat(out), src, val
  end
  -- 日本語から英語を引く表(初めて日本語の文を貼り付けた時に作る)
  local function build()
    if slotNames and slotNames.ensure then slotNames.ensure() end
    rev = { names = {}, base = {}, affP = {}, affS = {}, tmpl = {}, named = {}, uniq = {}, flav = {} }
    for en, ja in pairs(names) do
      local t = rev.names[ja]
      if not t then t = {}; rev.names[ja] = t end
      t[#t + 1] = en
      if (data.itemBases[en] or en == "Two-Toned Boots") and not rev.base[ja] then rev.base[ja] = en end
    end
    for _, g in ipairs({ "ip", "fp", "tp", "gp" }) do for en, ja in pairs(affix[g]) do if not rev.affP[ja] then rev.affP[ja] = en end end end
    for _, g in ipairs({ "is", "fs", "ts", "gs" }) do for en, ja in pairs(affix[g]) do if not rev.affS[ja] then rev.affS[ja] = en end end end
    for _, ja in pairs(flav) do if ja ~= "" then rev.flav[ja] = true end end
    if main.uniqueDB and main.uniqueDB.list then
      for _, it in pairs(main.uniqueDB.list) do if it.title then rev.uniq[it.title] = true end end
    end
    local forms = {}
    for key, t in pairs(tmpl) do
      forms[#forms + 1] = { key, t, true }
      for _, x in ipairs(t.more or {}) do forms[#forms + 1] = { key, x } end
    end
    for _, f in ipairs(forms) do
      local key, t = f[1], f[2]
      local ja = t[1]
      if ja ~= "" and not ja:find("\n", 1, true) then
        local slots = {}
        for s in t[2]:gmatch("[^,]+") do slots[#slots + 1] = s end
        local kinds = f[3] and namedKinds[key]
        if kinds then
          -- 名前が入る文(アノイントなど): 日本語の形を Lua の探し方にして覚える。空白は、あっても無くても合うようにする。
          -- caps: 探し方の () ごとに、名前の種類(N・K・W・R)か数値(V)と {番号}、または文字のままの数値(L。英語の鍵の L の所に入れる)
          local kindOf = {}
          for i, s in ipairs(slots) do if s ~= "L" then kindOf[s] = kinds:sub(i, i) end end
          local caps, parts, pos = {}, {}, 1
          local function lit(s)
            local q, p2 = {}, 1
            while true do
              local a, b = s:find("[%+%-]?%d+%.?%d*", p2)
              if not a then break end
              q[#q + 1] = s:sub(p2, a - 1):gsub(MAGIC, "%%%0"):gsub(" ", "%%s*")
              q[#q + 1] = "([%+%-]?%d+%.?%d*)"
              caps[#caps + 1] = { "L" }
              p2 = b + 1
            end
            q[#q + 1] = s:sub(p2):gsub(MAGIC, "%%%0"):gsub(" ", "%%s*")
            return table.concat(q)
          end
          while true do
            local a, b, idx = ja:find("{(%d+):[^}]*}", pos)
            if not a then break end
            parts[#parts + 1] = lit(ja:sub(pos, a - 1))
            if kindOf[idx] and kindOf[idx] ~= "V" then
              parts[#parts + 1] = "(.+)"
              caps[#caps + 1] = { kindOf[idx], idx }
            else
              parts[#parts + 1] = "([%+%-]?%d+%.?%d*)"
              caps[#caps + 1] = { "V", idx }
            end
            pos = b + 1
          end
          parts[#parts + 1] = lit(ja:sub(pos))
          rev.named[#rev.named + 1] = { pat = "^" .. table.concat(parts) .. "$", caps = caps, en = key, slots = slots }
        else
          local jk, src = tok((ja:gsub("{(%d+):[^}]*}", "\3%1\4")), true)
          if jk:find("[\128-\255]") then
            local list = rev.tmpl[jk]
            if not list then list = {}; rev.tmpl[jk] = list end
            list[#list + 1] = { en = key, slots = slots, src = src, lines = select(2, key:gsub("\n", "")) + 1, ord = t[3] }
          end
        end
      end
    end
    -- 日本語で1行にまとめてある効果は、英語の行の多い形を先に試す。行の数が同じ時は、公式データの並びで先にある物(装備の文)から試す
    for _, list in pairs(rev.tmpl) do
      if #list > 1 then
        table.sort(list, function(x, y)
          if x.lines ~= y.lines then return x.lines > y.lines end
          return x.ord < y.ord
        end)
      end
    end
    -- 名前が入る文は、長い形(ほかの形を含む形)を先に試す
    table.sort(rev.named, function(x, y) return #x.pat > #y.pat end)
  end
  -- 効果の文を英語にする(英語の行の一覧を返す。読めない時は nil)。PoB で読める形を先に選ぶ
  local convMod
  convMod = function(line)
    local core, mark = line:match("^(.-)( %(%l+%))$")
    if not core then core, mark = line, "" end
    -- 詳しいコピー(Ctrl+Alt+C キー)の「52(40-60)」の範囲は除く
    core = core:gsub("(%d)%(%-?%d+%.?%d*%-%-?%d+%.?%d*%)", "%1")
    local k, _, vals = tok(core, false)
    local list = rev.tmpl[k]
    local first
    for _, c in ipairs(list or {}) do
      local byIdx, lits = {}, {}
      for i, s in ipairs(c.src) do
        if s == "L" then lits[#lits + 1] = vals[i] else byIdx[s] = vals[i] end
      end
      local i, li, bad = 0, 0, false
      local en = c.en:gsub("([%+%-]?)#", function(sg)
        i = i + 1
        local s = c.slots[i]
        local v
        if s == nil or s == "L" then li = li + 1; v = lits[li] else v = byIdx[s] end
        if not v then bad = true; return sg .. "#" end
        if sg ~= "" then v = v:gsub("^[%+%-]", "") end
        return sg .. v
      end)
      if not bad then
        local out = {}
        for l in (en .. "\n"):gmatch("(.-)\n") do out[#out + 1] = l end
        local ok = true
        if modLib and modLib.parseMod then
          for _, l in ipairs(out) do
            local ml, extra = modLib.parseMod(l)
            if not ml or extra then ok = false; break end
          end
        end
        for n = 1, #out do out[n] = out[n] .. mark end
        if ok then return out end
        first = first or out
      end
    end
    if first then return first end
    -- POE2 のジュエルの「範囲内の〇〇パッシブスキルは(効果)も付与する」: 効果の所を、もう一度英語にする
    if POE2 then
      for _, w in ipairs({ { "範囲内のノータブルパッシブスキルは", "Notable Passive Skills in Radius also grant " },
        { "範囲内のスモールパッシブスキルは", "Small Passive Skills in Radius also grant " } }) do
        local inner = core:sub(1, #w[1]) == w[1] and core:sub(#w[1] + 1):match("^(.+)も付与する$")
        local x = inner and convMod(inner)
        if x and #x == 1 then return { w[2] .. x[1] .. mark } end
      end
    end
    if not POE2 then
      for _, w in ipairs({ { "ユニークの敵が付近にいる場合、", "While a Unique Enemy is in your Presence, " },
        { "アトラスのピナクルボスが付近にいる場合、", "While a Pinnacle Atlas Boss is in your Presence, " },
        { "追加される通常パッシブスキルは付与: ", "Added Small Passive Skills grant: " } }) do
        local inner = core:sub(1, #w[1]) == w[1] and core:sub(#w[1] + 1)
        local x = inner and convMod(inner)
        if x and #x == 1 then return { w[2] .. x[1] .. mark } end
      end
    end
    -- 名前が入る文: 日本語の名前を英語の名前にして、英語の鍵の # に入れる。
    -- 日本語が同じ形が複数ある時(例: 不可能な逃避の1行目だけの形と、2行目までつないだ形)は、PoB で読める形を先に選ぶ
    local firstNamed
    for _, n in ipairs(rev.named) do
      local cap = { core:match(n.pat) }
      if cap[1] then
        local byIdx, lits, ok = {}, {}, true
        for ci, c in ipairs(n.caps) do
          local v = cap[ci]
          if c[1] == "V" then
            byIdx[c[2]] = v
          elseif c[1] == "L" then
            lits[#lits + 1] = v
          else
            local nm = v:match("^%s*(.-)%s*$")
            local pick
            if c[1] == "N" then
              local cand = rev.names[nm]
              if cand then
                -- サポートジェムは、効果の文では「Support」を付けない名前で書く(例: 「Supported by Level 20 Elemental Focus」)
                pick = cand[1]
                for _, e in ipairs(cand) do if not e:find(" Support$") then pick = e; break end end
              end
            else
              -- タイムレスジュエルの征服者・国の名前と、リングの大きさ(PoB の英語の書き方にする)。名前の組が無い種類(P・M)は読めない
              local enOf = slotNames and slotNames.en[c[1]]
              pick = enOf and enOf[nm]
            end
            if not pick then ok = false; break end
            byIdx[c[2]] = pick
          end
        end
        if ok then
          local i, li = 0, 0
          local en = n.en:gsub("([%+%-]?)#", function(sg)
            i = i + 1
            local s = n.slots[i]
            local v
            if s == nil or s == "L" then li = li + 1; v = lits[li] else v = byIdx[s] end
            if not v then ok = false; return sg .. "#" end
            if sg ~= "" then v = v:gsub("^[%+%-]", "") end
            return sg .. v
          end)
          if ok then
            local readable = true
            if modLib and modLib.parseMod then
              local ml, extra = modLib.parseMod(en)
              readable = ml and not extra
            end
            if readable then return { en .. mark } end
            firstNamed = firstNamed or { en .. mark }
          end
        end
      end
    end
    return firstNamed
  end
  local function baseEn(s)
    local e = rev.base[s]
    if e then return e end
    for _, h in ipairs(HEAD) do
      if s:sub(1, #h[1]) == h[1] then
        local rest = s:sub(#h[1] + 1):match("^%s*(.-)$")
        if rev.base[rest] then return h[2] .. rev.base[rest] end
      end
    end
    return nil
  end
  local function uniqueEn(s)
    local head = ""
    if s:sub(1, #"ファウルボーン") == "ファウルボーン" then
      head = "Foulborn "
      s = s:sub(#"ファウルボーン" + 1):match("^%s*(.-)$")
    end
    local c = rev.names[s]
    if not c then return nil end
    for _, e in ipairs(c) do if rev.uniq[e] then return head .. e end end
    for _, e in ipairs(c) do if not data.itemBases[e] then return head .. e end end
    return head .. c[1]
  end
  -- マジックアイテムの名前: ベースの名前を探し、残りを接頭・接尾の名前として探す(日本語の並べ方は確かめていないので、両方の順で探す)
  local function splitAff(rest)
    rest = rest:match("^%s*(.-)%s*$")
    if rest == "" then return nil, nil end
    if rev.affP[rest] then return rev.affP[rest], nil end
    if rev.affS[rest] then return nil, rev.affS[rest] end
    for cut = 2, #rest do
      local b = rest:byte(cut)
      if b < 128 or b >= 192 then
        local x = rest:sub(1, cut - 1):match("^%s*(.-)%s*$")
        local y = rest:sub(cut):match("^%s*(.-)%s*$")
        if rev.affS[x] and rev.affP[y] then return rev.affP[y], rev.affS[x] end
        if rev.affP[x] and rev.affS[y] then return rev.affP[x], rev.affS[y] end
      end
    end
    return nil, nil
  end
  local function magicEn(s)
    local bj, be
    for ja, en in pairs(rev.base) do
      if (not bj or #ja > #bj) and s:find(ja, 1, true) then bj, be = ja, en end
    end
    if not bj then return nil end
    local a, b = s:find(bj, 1, true)
    local p, sf = splitAff(s:sub(1, a - 1) .. s:sub(b + 1))
    return (p and (p .. " ") or "") .. be .. (sf and (" " .. sf) or "")
  end
  -- 「見出し: 値」を分ける(全角の「：」も)
  local function label(l)
    local a, b = l:match("^(.-)%s*:%s*(.*)$")
    if not a then
      local p = l:find("：", 1, true)
      if p then a, b = l:sub(1, p - 1):match("^(.-)%s*$"), l:sub(p + #"："):match("^%s*(.-)$") end
    end
    return a, b
  end
  -- POE2 の、値も日本語の行を英語にする。2つ目の値は、効果の行(スキルを付与)の時だけ true
  local function poe2Line(a, b)
    if a == "装備条件" then
      local lv = b:match("^レベル%s*(%d+)")
      return lv and ("Requires: Level " .. lv)
    elseif a == "半径" then
      return RADIUS[b] and ("Radius: " .. RADIUS[b])
    elseif a == "スキルを付与" or a == "付与するスキル" then
      local core, mark = b:match("^(.-)( %(%l+%))$")
      if not core then core, mark = b, "" end
      local lv, nm = core:match("^レベル%s*(%d+)%s*(.+)$")
      local first
      for _, e in ipairs(rev.names[nm or core] or {}) do
        local en = "Grants Skill: " .. (lv and ("Level " .. lv .. " ") or "") .. e
        local ml, extra = modLib.parseMod(en)
        if ml and not extra then return en .. mark, true end
        first = first or (en .. mark)
      end
      return first, true
    end
    return nil
  end
  local function toEn(raw)
    if not rev then build() end
    local secs, cur = {}, {}
    for l in (raw:gsub("\r", "") .. "\n"):gmatch("(.-)\n") do
      l = l:match("^%s*(.-)%s*$")
      if l == "--------" then secs[#secs + 1] = cur; cur = {} elseif l ~= "" then cur[#cur + 1] = l end
    end
    secs[#secs + 1] = cur
    local out, miss = {}, 0
    -- 1つ目の区切りまで: アイテムクラス・レアリティ・名前・ベース(レアアイテムの名前は公式データに無いので、日本語のまま)
    local rarity
    for _, l in ipairs(secs[1]) do
      local a, b = label(l)
      if a == "アイテムクラス" then
        local c = rev.names[b]
        if c then out[#out + 1] = "Item Class: " .. c[1] end
      elseif a == "レアリティ" then
        rarity = RARITY[b] or b
        out[#out + 1] = "Rarity: " .. rarity
      else
        local e = baseEn(l)
        if not e and rarity == "Unique" then e = uniqueEn(l) end
        if not e and rarity == "Magic" then e = magicEn(l) end
        out[#out + 1] = e or l
      end
    end
    -- 2つ目から: アイテムレベルの行がある区切りまでは、性能・装備要求・ソケット(読める見出しだけを英語にし、読めない行は除く。
    -- PoB は、これらの数値をベースと効果から計算し直す)。その後は、効果の文と印
    local afterLevel, seenMod = false, false
    for s = 2, #secs do
      local sec = secs[s]
      if #sec > 0 then
        out[#out + 1] = "--------"
        local hadMod, isLevel, conv, fails = seenMod, false, 0, 0
        for _, l in ipairs(sec) do
          local a, b = label(l)
          local f = FLAG[l] or FLAG[l:gsub("%s*:$", "")] or (a and b == "" and FLAG[a])
          local en2, isMod
          if POE2 and a and b and not f then en2, isMod = poe2Line(a, b) end
          if f then
            out[#out + 1] = f
          elseif en2 then
            out[#out + 1] = en2
            if isMod then conv = conv + 1 end
          elseif a and b and b ~= "" and SPEC[a] then
            out[#out + 1] = SPEC[a] .. ": " .. b
            if a == "アイテムレベル" then isLevel = true end
          elseif l:sub(1, 1) == "{" then
            -- 詳しいコピーの見出し(日本語)は、PoB が読めないので除く
          elseif l:find("^%(") and l:find("%)$") and l:find("[\128-\255]") then
            -- 補足の文(日本語)は除く
          else
            local m = convMod(l)
            if m then
              for _, x in ipairs(m) do out[#out + 1] = x end
              conv = conv + 1
            elseif afterLevel then
              out[#out + 1] = l
              if l:find("[\128-\255]") and not rev.flav[l] then fails = fails + 1 end
            end
          end
        end
        if conv > 0 then seenMod = true end
        -- 効果の後ろの区切り(フレーバーテキストなど)の読めない行は、数えない
        if fails > 0 and (conv > 0 or not hadMod) then miss = miss + fails end
        if isLevel then afterLevel = true end
      end
    end
    return table.concat(out, "\n"), miss
  end
  return function(tab, raw)
    local text, miss = raw, 0
    local head = raw:match("^%s*([^\r\n]*)") or ""
    if head:find("^アイテムクラス") or head:find("^レアリティ") then
      local ok, t, m = pcall(toEn, raw)
      if ok and type(t) == "string" then
        text, miss = t, m
      elseif ConPrintf then
        ConPrintf("Japanese Build Checker paste: %s", tostring(t))
      end
    end
    local before = tab.displayItem
    tab:CreateDisplayItemFromRaw(text, true)
    -- 入力欄に貼り付けた時(PoB は、装備の文としても読もうとする)は、知らせない
    local sel = tab.selControl
    if sel and sel.buf ~= nil then return end
    if tab.displayItem == before then
      jbcCommand(ZW_CMD_FAIL)
    elseif miss > 0 then
      jbcCommand(ZW_CMD_PART)
    end
  end
end)()
-- ===========================================================================
-- Items 画面: マウスを乗せた時の窓が画面の右に入らない時は、窓を出した元の物(一覧の行・装備の欄)ごと、画面を左へずらす。
-- 窓が消えたら戻す。ずらした後は、マウスが元の物の上にあることにする(ずらすと、マウスの下から元の物が動くため)。
-- 元の物が画面の左から出るほどは、ずらさない
-- ===========================================================================
local jbcShift = { cur = 0, want = 0, frame = -1, src = nil, ux = 0, y = 0, w = 0, h = 0 }
-- ===========================================================================
-- Items 画面の回し方(2026-12-01 ユーザー): 左の列(①②③)の右に細い縦のスクロールバー、右側の下に細い横のスクロールバーを置く。
-- 左の列は縦にだけ、右側は横にだけ動く。ItemsTab.lua を書き換えた所(self.x を決める所)から呼び、左の列を左へずらす量を返す
-- (窓が入らない時にずらす量。縦長の画面の時は nil を返し、PoB の回し方のままにする)
-- ===========================================================================
local SB_W = 12   -- 細いスクロールバーの太さ
JBC_ItemsScroll = function(tab, viewPort)
  tab.jbcViewPort = viewPort
  if main.portraitMode or not tab.slotAnchor then
    tab.jbcScrollOn = false
    return nil
  end
  -- (PoB の回し方の長さの計算と、装備を表示した時に右の端へ回す動きは、ItemsTab.lua を書き換えた所で止める)
  tab.jbcScrollOn = true
  tab.snapHScroll = nil
  local c = tab.controls
  local shift = jbcShift.cur
  -- 左の列の右端(この時点では、tab の位置は回す前の位置)
  local sx = tab.slotAnchor:GetPos()
  local leftRight = sx + 310
  local sbV, sbH = c.scrollBarV, c.scrollBarH
  -- 縦: 左の列だけ
  sbV.x = leftRight + 6 - shift
  sbV.y = viewPort.y
  sbV.width = SB_W
  sbV.height = viewPort.height
  local maxY = JBC_ItemsMaxY and JBC_ItemsMaxY(tab) or (select(2, tab.lastSlot:GetPos()) + 24)
  sbV:SetContentDimension(maxY - viewPort.y, viewPort.height)
  -- 横: 右側の、表示した装備の窓と効果の窓だけ(説明・ボタン・共有の一覧は動かさない)。横の長さは、前のコマで窓を描いた時に覚えた長さ
  local ax = leftRight + 6 + SB_W + 12 - shift
  local aw = viewPort.x + viewPort.width - ax
  sbH.x = ax
  sbH.y = viewPort.y + viewPort.height - SB_W
  sbH.width = aw
  sbH.height = SB_W
  if not tab.displayItem then tab.jbcRightW = 0 end
  sbH:SetContentDimension(math.max(tab.jbcRightW or 0, 1), aw)
  -- 装備を新しく表示した時は、窓を左の端に戻す(PoB は右の端に回す)
  if tab.displayItem ~= tab.jbcLastDisplay then
    tab.jbcLastDisplay = tab.displayItem
    sbH:SetOffset(0)
  end
  tab.jbcDividerX = sbV.x + SB_W
  -- 右側の範囲(窓は、この範囲の中だけに描く。左の列の下に入らないように)
  tab.jbcArea = { x = ax, w = aw, bottom = viewPort.y + viewPort.height - SB_W - 4 }
  -- 右側の基準(説明・ボタンなどは、ここに付ける)。縦にも横にも回さない
  if tab.jbcRightRoot then
    tab.jbcRightRoot.x = ax
    tab.jbcRightRoot.y = viewPort.y + 4
  end
  return shift
end
-- ホイール(ItemsTab.lua を書き換えた所から呼ぶ): 細いスクロールバーから左は縦、右は横(縦長の画面の時は PoB のまま)
JBC_ItemsWheelV = function(tab, pobV)
  if main.portraitMode or not tab.jbcDividerX then return pobV end
  local sbH = tab.controls.scrollBarH
  if sbH and sbH:IsShown() and sbH:IsMouseOver() then return false end
  local cx = jbcGCP()
  return cx < tab.jbcDividerX
end
-- ホイール(ItemsTab.lua を書き換えた所から呼ぶ。PoB が部品に渡す前): 一覧や入力欄を選んだままの時も、マウスがその部品の上に無ければ、
-- 選んでいない時と同じに、マウスの下の物を回す(PoB は、選んだ部品にホイールを渡すので、一覧をクリックした後は、右側を横に回せなくなるため)
JBC_ItemsWheelFirst = function(tab, events)
  if main.portraitMode or not tab.jbcDividerX then return end
  local sel = tab.selControl
  if not sel or sel.dropped then return end
  for id, ev in ipairs(events) do
    if ev.type == "KeyUp" and (ev.key == "WHEELUP" or ev.key == "WHEELDOWN") and not (sel.IsMouseOver and sel:IsMouseOver()) then
      local m = tab:GetMouseOverControl()
      local used = m and m ~= sel and m.OnKeyUp and m:OnKeyUp(ev.key)
      if not used then
        local d = (ev.key == "WHEELDOWN") and 1 or -1
        if JBC_ItemsWheelV(tab, false) then tab.controls.scrollBarV:Scroll(d) else tab.controls.scrollBarH:Scroll(d) end
      end
      events[id] = nil
    end
  end
end
-- 表示した装備の窓と、「装備した時の効果」の窓を分ける(2026-12-01 ユーザー「表示窓と装備した時の効果表示窓を一緒に表示するからおかしいんだよ」)。
-- PoB は1つの窓に、装備の内容の後ろに、欄ごとの効果(「… will give you:」の行から)を足すので、効果の所を欄ごとに別の窓に移し、装備の内容の窓の右に並べる。
-- PoB が窓を作り直した時(1行目が新しい物になる)だけ分け直す
local function jbcIsEffectHead(text)
  -- 文を折り返す所(JBC_WrapJa)で、見出しが先に日本語になっている(「この装備を〜に装着した場合:」など)
  return type(text) == "string" and (text:find("will give you:", 1, true) ~= nil or text:find("した場合:", 1, true) ~= nil)
end
-- 窓の行を塊に分け直す(PoB は、塊の切れ目でだけ次の列に移る。右側は縦に回さないので、画面の高さに入らない時に、次の列に移せるようにする)
local function jbcSetBlocks(tt, startNew)
  local blocks, b = {}, 0
  for i, l in ipairs(tt.lines) do
    if l.text and (b == 0 or startNew(i, l)) then
      b = b + 1
      blocks[b] = { height = 0 }
    end
    l.block = math.max(b, 1)
    if l.text then blocks[b].height = blocks[b].height + (l.size or 14) + 2 end
  end
  if b == 0 then blocks[1] = { height = 0 } end
  for k in pairs(tt.blocks) do tt.blocks[k] = nil end
  for k, v in ipairs(blocks) do tt.blocks[k] = v end
end
local function jbcSplitDisplay(tab)
  local tt = tab.displayItemTooltip
  local l1 = tt and type(tt.lines) == "table" and tt.lines[1]
  if not l1 then tab.jbcEffects = {}; return end
  if l1.jbcDone then return end
  local first
  for i, l in ipairs(tt.lines) do
    if jbcIsEffectHead(l.text) then first = i; break end
  end
  local groups = {}
  if first then
    local cur
    for i = first, #tt.lines do
      local l = tt.lines[i]
      if jbcIsEffectHead(l.text) then
        cur = {}
        groups[#groups + 1] = cur
      end
      if cur and l.text then cur[#cur + 1] = l end
    end
    for i = #tt.lines, first, -1 do tt.lines[i] = nil end
    while #tt.lines > 1 and not tt.lines[#tt.lines].text do tt.lines[#tt.lines] = nil end
  end
  -- 装備の内容の窓: 区切りの線の所で、次の列に移れるようにする
  jbcSetBlocks(tt, function(i) local p = tt.lines[i - 1]; return p ~= nil and not p.text end)
  -- 効果の窓: 見出し(3行まで)の後は、どの行でも次の列に移れるようにする
  local effects = {}
  for _, g in ipairs(groups) do
    local e = JBC_New("Tooltip")
    e.color = { 0.25, 0.62, 0.3 }
    for _, l in ipairs(g) do
      e.lines[#e.lines + 1] = { size = l.size, text = l.text, font = l.font, center = l.center, block = 1 }
    end
    jbcSetBlocks(e, function(i) return i > 3 end)
    effects[#effects + 1] = e
  end
  tab.jbcEffects = effects
  l1.jbcDone = true
end
-- 表示した装備の窓・効果の窓を描く(ItemsTab.lua を書き換えた所から呼ぶ)。窓は右側の範囲の中だけに描き(SetViewport。中の座標は範囲の左上から)、
-- 横のスクロールバーの分だけ左へずらす。描いた後、窓の場所と、効果の印(装備の効果の行をクリックで切り替える所)の場所を、画面の座標に直す
local function jbcVisibleRect(x0, y0, w, h, area)
  local x1, y1 = x0 + w, y0 + h
  if x0 < area[1] then x0 = area[1] end
  if y0 < area[2] then y0 = area[2] end
  if x1 > area[1] + area[3] then x1 = area[1] + area[3] end
  if y1 > area[2] + area[4] then y1 = area[2] + area[4] end
  if x1 <= x0 or y1 <= y0 then return nil end
  return x0, y0, x1 - x0, y1 - y0
end
JBC_DrawDisplay = function(tab, x, y, viewPort)
  local tt = tab.displayItemTooltip
  local a = tab.jbcArea
  if main.portraitMode or not a or not tab.jbcScrollOn then
    return tt:Draw(x, y, nil, nil, viewPort)
  end
  jbcSplitDisplay(tab)
  local ax, ay, aw = a.x, y, a.w
  local ah = math.max(a.bottom - y, 120)
  local area = { ax, ay, aw, ah }
  local off = tab.controls.scrollBarH.offset or 0
  local vp = { x = 0, y = 0, width = aw, height = ah }
  local kids = tt.childTooltips
  tt.childTooltips = nil
  local rects = {}
  local right = 0
  local function drawOne(t, lx)
    t.jbcRect = nil
    t:Draw(lx, 0, nil, nil, vp)
    local r = t.jbcRect
    if r then
      right = math.max(right, r[1] + r[3])
      rects[#rects + 1] = t
      return r[1] + r[3]
    end
  end
  JBC_LocalDraw = true
  SetViewport(ax, ay, aw, ah)
  local ok, err = pcall(function()
    local nx = drawOne(tt, x - ax - off) or (x - ax - off)
    nx = nx + 10
    -- 装備で使えるスキルの窓(PoB は、装備の窓の1列目の右に重ねて描く。ここでは、装備の窓の右に縦に並べる)
    if kids then
      local ky, kr = 0, nil
      for _, k in ipairs(kids) do
        if k.lines and #k.lines > 0 then
          k.jbcRect = nil
          k:Draw(nx, ky, nil, nil, vp)
          local r = k.jbcRect
          if r then
            ky = r[2] + r[4] + 6
            kr = math.max(kr or 0, r[1] + r[3])
            right = math.max(right, r[1] + r[3])
          end
        end
      end
      if kr then nx = kr + 10 end
    end
    for _, e in ipairs(tab.jbcEffects or {}) do
      local r = drawOne(e, nx)
      if r then nx = r + 8 end
    end
  end)
  SetViewport()
  JBC_LocalDraw = nil
  tt.childTooltips = kids
  if not ok then error(err, 0) end
  -- 窓の場所(右クリックのメニューで使う)を、画面の座標の、見えている所だけにする
  for _, t in ipairs(rects) do
    local r = t.jbcRect
    local x0, y0, w, h = jbcVisibleRect(r[1] + ax, r[2] + ay, r[3], r[4], area)
    t.jbcRect = x0 and { x0, y0, w, h } or nil
  end
  -- 効果の印の切り替え(PoB は、行の場所にマウスがある時に、クリックで切り替える): 画面の座標の、見えている所だけにする
  for _, l in ipairs(tt.lines) do
    local b = l.bounds
    if b then
      local x0, y0, w, h = jbcVisibleRect(b.x + ax, b.y + ay, b.width, b.height, area)
      l.bounds = x0 and { x = x0, y = y0, width = w, height = h } or nil
    end
  end
  -- 横の長さ(横のスクロールバーで使う)
  local w = math.floor(right + off + 20)
  if w ~= tab.jbcRightW then
    tab.jbcRightW = w
    jbcRequestDraw()
  end
end
-- ListControl.lua・DropDownControl.lua・Control.lua を書き換えた所から呼ぶ(マウスの位置を読む所)
JBC_HoldCursor = function(ctl, cx, cy)
  local s = jbcShift
  if ctl ~= nil and s.cur > 0 and s.src == ctl and cy >= s.y and cy < s.y + s.h then
    local ax = s.ux - s.cur
    if cx >= ax and cx < s.ux + s.w then
      local inside = ax + s.w - 22
      if cx > inside then cx = inside end
    end
  end
  return cx, cy
end
-- 窓を出した元の物が、Items 画面の中の物か
local function jbcInItems(it, ctl)
  for _, c in pairs(it.controls) do
    if c == ctl then return true end
    if type(c) == "table" and type(c.controls) == "table" then
      for _, cc in pairs(c.controls) do
        if cc == ctl then return true end
      end
    end
  end
  return false
end
-- 右クリックのメニューを出している間(窓が消えている間)は、ずらさない(元の位置に戻す。2026-12-01 ユーザー「右クリックして表示窓がなくなったら通常の表示画面に戻す」)
local function jbcShiftEndFrame()
  local s = jbcShift
  local want = (not jbcMenu and s.frame == jbcFrameNo) and s.want or 0
  want = math.floor(want + 0.5)
  if want ~= s.cur then
    s.cur = want
    if want == 0 then s.src = nil end
    jbcRequestDraw()
  end
end
-- マウスを乗せた時の窓の左右(Tooltip.lua を書き換えた所から呼ぶ。ListControl.lua・TooltipHost.lua を書き換えた所で、元の物を JBC_TipSource に入れる)。
-- Items 画面の中の物の窓: 右に出し、入らない分は、次のコマで画面ごと左へずらす。
-- ほかの画面: 右に入れば右、左に入れば左。どちらにも入らない時は、広い方に、マウスを乗せた所に重ならないように出す
JBC_TipSource = nil
JBC_HoverTipX = function(x, w, ttX, totalW, vp, y, h, tt)
  local right = vp.x + vp.width
  local rx = x + w + 5
  local src = JBC_TipSource
  local it = src and jbcItemsView()
  if it and jbcInItems(it, src) then
    local s = jbcShift
    if not jbcMenu then
      local ux = x + s.cur
      local want = s.cur + (rx + totalW - right)
      -- 装備の欄は、欄の左にある名前(「武器1:」など。Items 画面の左の 96 の所)も隠さない
      local margin = (src._className == "ItemSlotControl") and 96 or 0
      local maxShift = ux - vp.x - margin
      if want > maxShift then want = maxShift end
      if want < 0 then want = 0 end
      s.frame, s.src, s.ux, s.y, s.w, s.h, s.want = jbcFrameNo, src, ux, y or 0, w, h or 0, want
    end
    return rx
  end
  if rx + totalW <= right then return rx end
  local lx = x - 5 - totalW
  if lx >= vp.x then return lx end
  if (x - 5 - vp.x) > (right - rx) then return lx end
  return rx
end
-- ===========================================================================
-- 計算の想定の切り替え(右上の枠。2026-12-02 ユーザー「右上にフローティングメニューを表示する…押す度に…切り替わって表示を明るくする」
-- 「隠れ家想定で良いでしょ。後ボタンはもっと小さくて良いよ」)。
-- 左クリックするたびに「ボス想定」と「隠れ家想定」を切り替え、選んでいる方を明るくする。右クリックでメニュー、ドラッグで枠を動かす
-- (動かした場所は、PoB の利用者のフォルダのファイルに覚える)。枠は、PoB の窓(マウスを乗せた時の窓など)より下に描く。
-- 隠れ家想定(ゲーム画面の数字と比べる時の想定。ゲーム画面の数字と比べて決めた):
--   計算方法「バフあり」(CalcSetup.lua を書き換えた所。PoB の説明でも、隠れ家に立っている時と同じ)、
--   敵はボスではない・エンブレースマッドネスなし・常にフルライフ状態(ConfigTab.lua の BuildModList を書き換えた所で、条件設定の値の代わりに使う)、
--   ダブルダメージを含めない(CalcOffence.lua を書き換えた所。ゲーム画面の数字は含めない計算で合う)。ビルドの条件設定は変えない。
-- ===========================================================================
JBC_Hideout = false
local HIDEOUT_INPUT = { enemyIsBoss = "None", embraceMadnessActive = false, conditionFullLife = true }
JBC_HideoutInput = function(input)
  if not JBC_Hideout or type(input) ~= "table" then return input end
  local t = {}
  for k, v in pairs(HIDEOUT_INPUT) do t[k] = v end
  -- ライフをリザーブしているビルドは、隠れ家でもライフが満タンにならない
  -- (PoB でも、フルライフはライフが 100% 残っている時だけ。ライフを一定以上リザーブすると、自動でローライフになる)
  local b = main and main.modes and main.modes.BUILD
  local o = b and b.calcsTab and b.calcsTab.mainOutput
  if o and type(o.LifeReserved) == "number" and o.LifeReserved > 0 then t.conditionFullLife = false end
  return setmetatable(t, { __index = input })
end
-- 条件設定画面で、隠れ家想定の時に値を置き換える欄の説明(マウスを乗せた時の窓に足す)
local HIDEOUT_TIPS = {
  enemyIsBoss = "隠れ家想定の時は「いいえ」(ボスではない)で計算します。",
  embraceMadnessActive = "隠れ家想定の時は、チェックマークを外した状態で計算します。",
  conditionFullLife = "隠れ家想定の時は、チェックマークを入れた状態で計算します(ライフをリザーブしている時は、外した状態で計算します)。",
}
-- POE2 の PoB は、チャージを使う3つの欄に「戦闘中だけ」の条件を付けていないので、計算方法「バフあり」でも効く(POE1 の PoB は付けている)。
-- ゲーム画面の数字には入らないので、隠れ家想定では外す(2026-12-03 ゲーム画面の数字と合うことを確かめた)
if JBC_GAME == "poe2" then
  for _, var in ipairs({ "usePowerCharges", "useFrenzyCharges", "useEnduranceCharges" }) do
    HIDEOUT_INPUT[var] = false
    HIDEOUT_TIPS[var] = HIDEOUT_TIPS.embraceMadnessActive
  end
end
local PNL_FONT, PNL_ROW, PNL_PAD = 14, 22, 8
local PNL_FILE = "JapaneseBuildChecker_panel.txt"
local PNL_LABELS = { "ボス想定", "隠れ家想定" }
-- 枠にマウスを乗せた時の説明。どの利用者のビルドでも通じる言葉で書く(特定の装備やスキルの名前を書かない)。
-- ボス想定の敵の行は、ビルドの条件設定画面の「敵がボス?」と敵の値に合わせて変わる(jbcBossLines)
local PNL_TIP_HEAD = {
  "^7左の一覧・計算画面・窓の数字を、どの想定で計算するかを切り替えます。",
  "^7左クリック: 切り替え  右クリック: メニュー  ドラッグ: 枠の移動",
  " ",
  "^xF7A400ボス想定^7: 条件設定画面の設定で計算します(PoB の元の計算)。",
}
local PNL_TIP_TAIL = {
  "^7・戦闘中の効果は、条件設定画面で選択した物を含めます",
  "^7　(チャージ・憤怒・「最近〜した」の条件など)",
  " ",
  "^xF7A400隠れ家想定^7: ゲーム画面(隠れ家に立っている時)と比べる計算です。",
  "^7・戦闘中だけの効果を含めない",
  "^7　(チャージ・フラスコ・憤怒・猛攻・「最近〜した」の条件など)",
  "^7・敵の耐性・アーマー・呪い・状態異常を含めない",
  "^7・敵はボスではない(命中率をゲーム画面に合わせるため)",
  "^7・ライフは満タン(ライフをリザーブしている時を除く)",
  "^7・ダブルダメージ(ダメージが2倍になる確率)を含めない",
  " ",
  "^7(条件設定画面の設定は変更しません)",
}
-- 条件設定画面の「敵がボス?」の名前(▼の一覧と同じ言葉。「いいえ」だけは「ボスではない」にする)
local BOSS_NAMES = { None = "ボスではない", Boss = "通常のボス", Pinnacle = "ピナクルボス", Uber = "Uber ピナクル" }
local jbcBossCache = nil
local function jbcInt(v)
  return string.format("%d", math.floor((tonumber(v) or 0) + 0.5))
end
local function jbcComma(v)
  local s = jbcInt(v)
  local neg = s:sub(1, 1) == "-"
  if neg then s = s:sub(2) end
  s = s:reverse():gsub("(%d%d%d)", "%1,"):reverse()
  if s:sub(1, 1) == "," then s = s:sub(2) end
  return (neg and "-" or "") .. s
end
-- 条件設定の値: 入力した値(0 と空の時は、PoB が置く値。PoB の BuildModList と同じ順で選ぶ)
local function jbcCfgNum(cs, var)
  local v = cs.input[var]
  if type(v) == "number" and v ~= 0 then return v end
  v = cs.placeholder and cs.placeholder[var]
  if type(v) == "number" then return v end
  return 0
end
-- ボス想定の敵。隠れ家想定の時は、PoB が置く値が「ボスではない」敵の値に変わるので、ボス想定の時に読んでおいた値を使う
-- (隠れ家想定の間に「敵がボス?」を変えた時は、数値を出さない)
local function jbcReadBoss()
  local b = main and main.modes and main.modes.BUILD
  local ct = b and b.configTab
  local cs = ct and ct.configSets and ct.configSets[ct.activeConfigSetId]
  if not cs or type(cs.input) ~= "table" then return nil end
  local def = ct.defaultState and ct.defaultState.enemyIsBoss
  local typ = cs.input.enemyIsBoss or def
  local isDefault = def ~= nil and typ == def
  if JBC_Hideout then
    if jbcBossCache and jbcBossCache.typ == typ then return jbcBossCache end
    return { typ = typ, isDefault = isDefault }
  end
  jbcBossCache = { typ = typ, isDefault = isDefault, nums = true,
    fire = jbcCfgNum(cs, "enemyFireResist"), cold = jbcCfgNum(cs, "enemyColdResist"), light = jbcCfgNum(cs, "enemyLightningResist"),
    chaos = jbcCfgNum(cs, "enemyChaosResist"), armour = jbcCfgNum(cs, "enemyArmour"), evasion = jbcCfgNum(cs, "enemyEvasion") }
  return jbcBossCache
end
local function jbcBossLines()
  local c = jbcReadBoss()
  if not c then return {} end
  local out = { "^7・敵: " .. (BOSS_NAMES[c.typ] or tostring(c.typ)) .. (c.isDefault and "(PoB の初期設定)" or "") }
  if c.nums then
    local res
    if c.fire == c.cold and c.cold == c.light then
      res = "火・冷気・雷耐性 " .. jbcInt(c.fire) .. "%"
    else
      res = "火耐性 " .. jbcInt(c.fire) .. "%・冷気耐性 " .. jbcInt(c.cold) .. "%・雷耐性 " .. jbcInt(c.light) .. "%"
    end
    out[#out + 1] = "^7　" .. res .. "、混沌耐性 " .. jbcInt(c.chaos) .. "%"
    out[#out + 1] = "^7　アーマー " .. jbcComma(c.armour) .. "、回避力 " .. jbcComma(c.evasion)
    if c.typ == "Uber" then out[#out + 1] = "^7　受けるダメージ 70% 低下" end
  else
    out[#out + 1] = "^7　(敵の数値は、ボス想定に切り替えると表示されます)"
  end
  return out
end
local function jbcPanelTip()
  local t = {}
  for _, l in ipairs(PNL_TIP_HEAD) do t[#t + 1] = l end
  for _, l in ipairs(jbcBossLines()) do t[#t + 1] = l end
  for _, l in ipairs(PNL_TIP_TAIL) do t[#t + 1] = l end
  return t
end
local function jbcPanelLoad()
  if jbcPnl.loaded then return end
  local path = main and main.userPath
  if not path then return end
  jbcPnl.loaded = true
  local ok, f = pcall(io.open, path .. PNL_FILE, "r")
  if ok and f then
    local s = f:read("*a") or ""
    f:close()
    local a, b = s:match("^%s*(%-?%d+)%s*,%s*(%-?%d+)")
    if a then jbcPnl.dx, jbcPnl.dy = tonumber(a), tonumber(b) end
  end
end
local function jbcPanelSave()
  local path = main and main.userPath
  if not path then return end
  pcall(function()
    local f = io.open(path .. PNL_FILE, "w")
    if f then
      if jbcPnl.dx then f:write(string.format("%d,%d\n", jbcPnl.dx, jbcPnl.dy)) end
      f:close()
    end
  end)
end
-- 枠の場所と大きさ(PoB のビルドの画面だけ。場所は画面の右の端からの距離で覚える)。
-- PoB の別の窓(ポップアップ)が開いている間は、枠を押せないようにする(active)
local function jbcPanelUpdate()
  jbcPnl.rect = nil
  jbcPnl.active = false
  if not (main and main.mode == "BUILD" and not main.newMode and main.modes and main.modes.BUILD) then return end
  jbcPanelLoad()
  local sw, sh = jbcScreen()
  local w = 0
  for _, l in ipairs(PNL_LABELS) do
    local tw = dsw(PNL_FONT, "VAR", "● " .. l)
    if tw > w then w = tw end
  end
  w = math.floor(w + PNL_PAD * 2 + 8)
  local h = PNL_ROW * 2 + 8
  local x, y
  if jbcPnl.dx then x, y = sw - jbcPnl.dx, jbcPnl.dy else x, y = sw - w - 8, 38 end
  x = math.max(2, math.min(x, sw - w - 2))
  y = math.max(34, math.min(y, sh - h - 2))
  jbcPnl.rect = { math.floor(x), math.floor(y), w, h }
  jbcPnl.active = not (main.popups and main.popups[1])
end
local function jbcPanelOver()
  local r = jbcPnl.rect
  if not r or not jbcPnl.active then return false end
  local cx, cy = jbcGCP()
  return cx >= r[1] and cx < r[1] + r[3] and cy >= r[2] and cy < r[2] + r[4]
end
local function jbcSetHideout(on)
  on = on and true or false
  if JBC_Hideout == on then return end
  -- 隠れ家想定にする前に、説明の窓に出すボス想定の敵の値を読んでおく
  if on then pcall(jbcReadBoss) end
  JBC_Hideout = on
  local b = main and main.modes and main.modes.BUILD
  if b then
    if b.configTab and type(b.configTab.BuildModList) == "function" then pcall(b.configTab.BuildModList, b.configTab) end
    b.buildFlag = true
  end
  jbcRequestDraw()
end
local function jbcPanelMenu()
  return {
    { label = "ボス想定で計算する", enabled = JBC_Hideout == true, run = function() jbcSetHideout(false) end },
    { label = "隠れ家想定で計算する", enabled = JBC_Hideout ~= true, run = function() jbcSetHideout(true) end },
    { sep = true },
    { label = "枠を元の場所に戻す", enabled = jbcPnl.dx ~= nil, run = function()
      jbcPnl.dx, jbcPnl.dy = nil, nil
      jbcPanelSave()
      jbcRequestDraw()
    end },
  }
end
-- 枠を押した後: 4 ピクセルより動いたらドラッグにして、マウスの動きに合わせて枠を動かす。
-- 画面の外でボタンを離した時(離した知らせが来ない時)は、1秒たってボタンが上がっていれば、押すのを終える
local function jbcPanelDrag()
  local p = jbcPnl.press
  if not p then return end
  local cx, cy = jbcGCP()
  local mx, my = cx - p.cx, cy - p.cy
  if not jbcPnl.drag and (math.abs(mx) > 4 or math.abs(my) > 4) then jbcPnl.drag = true end
  if jbcPnl.drag then
    local sw = jbcScreen()
    jbcPnl.dx = sw - (p.x + mx)
    jbcPnl.dy = p.y + my
  end
  if type(IsKeyDown) == "function" and not IsKeyDown("LEFTBUTTON") and type(GetTime) == "function" and GetTime() - p.t > 1000 then
    if jbcPnl.drag then jbcPanelSave() end
    jbcPnl.press, jbcPnl.drag = nil, false
  end
end
local function jbcDrawPanel()
  local r = jbcPnl.rect
  if not r then return end
  local x, y, w, h = r[1], r[2], r[3], r[4]
  local b = main.modes.BUILD
  -- ツリーのノード(PoB は 15〜30 の重なりの順で描く)より上、窓(100)より下
  SetDrawLayer(0, (b.viewMode == "TREE") and 40 or 4)
  SetDrawColor(0.79, 0.64, 0.15)
  DrawImage(nil, x, y, w, h)
  SetDrawColor(0.106, 0.086, 0.047)
  DrawImage(nil, x + 2, y + 2, w - 4, h - 4)
  for i, l in ipairs(PNL_LABELS) do
    local on = (i == 2) == (JBC_Hideout == true)
    local ry = y + 4 + (i - 1) * PNL_ROW
    if on then
      SetDrawColor(0.97, 0.64, 0)
      DrawImage(nil, x + 4, ry, w - 8, PNL_ROW)
    end
    SetDrawColor(1, 1, 1)
    ds(x + 4 + PNL_PAD, ry + 4, "LEFT", PNL_FONT, "VAR", (on and "^x111111● " or "^x77705F○ ") .. l)
  end
  -- マウスを乗せている間は、説明の窓を枠の下に出す(メニューを出している間と、押している間は出さない)
  if not jbcMenu and not jbcPnl.press and jbcPanelOver() then
    local tip = jbcPanelTip()
    local tw = 0
    for _, l in ipairs(tip) do
      local lw = dsw(14, "VAR", l)
      if lw > tw then tw = lw end
    end
    tw = math.floor(tw + 20)
    local th = #tip * 18 + 12
    local sw, sh = jbcScreen()
    local tx = math.max(2, math.min(x + w - tw, sw - tw - 2))
    local ty = y + h + 4
    if ty + th > sh - 2 then ty = math.max(2, y - th - 4) end
    SetDrawLayer(5000, 0)
    SetDrawColor(0.79, 0.64, 0.15)
    DrawImage(nil, tx, ty, tw, th)
    SetDrawColor(0.05, 0.05, 0.06)
    DrawImage(nil, tx + 2, ty + 2, tw - 4, th - 4)
    SetDrawColor(1, 1, 1)
    for i, l in ipairs(tip) do
      ds(tx + 10, ty + 6 + (i - 1) * 18, "LEFT", 14, "VAR", l)
    end
  end
  SetDrawColor(1, 1, 1)
  SetDrawLayer(0, 0)
end
-- 左の一覧の★の行(ヒット DPS・総合 DPS)にマウスを乗せた時の説明の窓。一覧の右に、行の上の端にそろえて出す(一覧に重ねない)。
-- PoB の内訳の窓(一覧の数字にマウスを乗せると、一覧の右に出る)と重なる時は、その下(画面に入らない時は上)に出す。
-- どの利用者のビルドでも通じる言葉で書く
local STAR_TIPS = {
  ["Hit DPS"] = {
    "^xF7A400ヒット DPS",
    "^7左上で選択しているスキルの、ヒットだけの",
    "^7秒間ダメージです。ゲーム画面のスキルの DPS と",
    "^7同じ種類の数字です。値を比べる時は、右上の枠で",
    "^7「隠れ家想定」を選択してください。",
  },
  ["Combined DPS"] = {
    "^xF7A400総合 DPS",
    "^7左の一覧の、次の DPS などを足した合計です。",
    "^7・ヒット DPS",
    "^7・継続ダメージ合計 DPS(出血・発火・毒など)",
    "^7・串刺し DPS",
    "^7ゲーム画面には、この合計は表示されません",
    "^7(出血・発火・毒は、ゲーム画面では別に表示されます)。",
  },
}
-- POE2 の PoB の左の一覧(TextListControl)は、マウスを乗せている行を覚えないので、POE1 の PoB と同じ決め方で探す。
-- 行の持ち主(プレイヤーかミニオンか)は、POE1 の行の actorName の代わりに、見出しの行(「Minion:」「Player:」)で決める
local function jbcHoveredStatLine(sb)
  if type(sb.list) ~= "table" or not sb.GetPos or not sb.GetSize then return nil end
  if sb.IsShown and not sb:IsShown() then return nil end
  local x, y = sb:GetPos()
  local width, height = sb:GetSize()
  local cx, cy = GetCursorPos()
  if not (cx >= x + 2 and cx < x + width - 18 and cy >= y + 2 and cy < y + height - 2) then return nil end
  local bar = sb.controls and sb.controls.scrollBar
  local rowY = y - (bar and bar.offset or 0) + 2
  local actor = "player"
  for _, lineInfo in ipairs(sb.list) do
    local h = lineInfo.height or 0
    if h == 18 and type(lineInfo[1]) == "string" then
      local t = lineInfo[1]:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", "")
      if t == "Minion:" then actor = "minion" elseif t == "Player:" then actor = "player" end
    end
    if cy >= rowY and cy < rowY + h then
      return { line = lineInfo, x = x, y = rowY, width = width, actorName = actor }
    end
    rowY = rowY + h
  end
  return nil
end
local function jbcDrawStarTip()
  if jbcMenu or (main.popups and main.popups[1]) then return end
  local b = main and main.mode == "BUILD" and main.modes and main.modes.BUILD
  local sb = b and b.controls and b.controls.statBox
  -- POE1 の PoB の一覧は、マウスを乗せている行を覚えている(TextListControl の hoveredLine。画面の座標)。POE2 は探す
  local hl = sb and (sb.hoveredLine or jbcHoveredStatLine(sb))
  if not hl or type(hl.line) ~= "table" or (hl.line.actorName or hl.actorName) ~= "player" or type(hl.line[1]) ~= "string" then return end
  local label = hl.line[1]:gsub("%^x%x%x%x%x%x%x", ""):gsub("%^%d", ""):match("^(.-):$")
  local tip = label and STAR_TIPS[label]
  if not tip then return end
  local tw = 0
  for _, l in ipairs(tip) do
    local lw = dsw(14, "VAR", l)
    if lw > tw then tw = lw end
  end
  tw = math.floor(tw + 20)
  local th = #tip * 18 + 12
  local sw, sh = jbcScreen()
  local x = math.floor(hl.x + (hl.width or 300) + 5)
  local y = math.floor(hl.y)
  local bd = b.controls.breakdown
  if bd and bd.shown and bd.x and bd.y and bd.width and bd.height then
    if x < bd.x + bd.width and x + tw > bd.x and y < bd.y + bd.height and y + th > bd.y then
      if bd.y + bd.height + 4 + th <= sh - 2 then
        y = bd.y + bd.height + 4
      else
        y = bd.y - th - 4
      end
    end
  end
  y = math.max(34, math.min(y, sh - th - 2))
  x = math.max(2, math.min(x, sw - tw - 2))
  SetDrawLayer(5000, 0)
  SetDrawColor(0.79, 0.64, 0.15)
  DrawImage(nil, x, y, tw, th)
  SetDrawColor(0.05, 0.05, 0.06)
  DrawImage(nil, x + 2, y + 2, tw - 4, th - 4)
  SetDrawColor(1, 1, 1)
  for i, l in ipairs(tip) do
    ds(x + 10, y + 6 + (i - 1) * 18, "LEFT", 14, "VAR", l)
  end
  SetDrawColor(1, 1, 1)
  SetDrawLayer(0, 0)
end
-- 隠れ家想定の時に、条件設定画面の値を置き換える欄(名前も)と、計算画面の「計算方法」の欄を、黄色の枠で囲む。
-- 条件設定画面の欄の窓には、隠れ家想定の時の値を書き足す
local jbcTipWrapped = setmetatable({}, { __mode = "k" })
local function jbcOutline(x, y, w, h)
  SetDrawColor(1, 0.84, 0.31)
  DrawImage(nil, x, y, w, 2)
  DrawImage(nil, x, y + h - 2, w, 2)
  DrawImage(nil, x, y, 2, h)
  DrawImage(nil, x + w - 2, y, 2, h)
end
local function jbcHideoutMarks()
  local b = main and main.mode == "BUILD" and main.modes and main.modes.BUILD
  if not b then return end
  local ct = b.configTab
  if ct and ct.varControls then
    for var, text in pairs(HIDEOUT_TIPS) do
      local c = ct.varControls[var]
      if c and not jbcTipWrapped[c] then
        jbcTipWrapped[c] = true
        local orig = c.tooltipFunc
        c.tooltipFunc = function(tooltip, ...)
          if orig then orig(tooltip, ...) end
          if JBC_Hideout then
            tooltip:AddSeparator(10)
            tooltip:AddLine(14, "^xFFD54F" .. text)
          end
        end
      end
    end
  end
  if not JBC_Hideout or (main.popups and main.popups[1]) then return end
  local list = {}
  if b.viewMode == "CONFIG" and ct and ct.varControls then
    for var in pairs(HIDEOUT_TIPS) do
      local c = ct.varControls[var]
      if c then list[#list + 1] = c end
    end
  elseif b.viewMode == "CALCS" and b.calcsTab and b.calcsTab.sectionList then
    for _, s in ipairs(b.calcsTab.sectionList) do
      if type(s.controls) == "table" and s.controls.mode then
        list[#list + 1] = s.controls.mode
        break
      end
    end
  end
  if #list == 0 then return end
  local _, sh = jbcScreen()
  SetDrawLayer(0, 4)
  for _, c in ipairs(list) do
    local okS, shown = pcall(c.IsShown, c)
    if okS and shown then
      local x, y = c:GetPos()
      local w, h = c:GetSize()
      -- 条件設定画面の欄は、左の名前(幅 228)も囲む
      local x0 = (b.viewMode == "CONFIG") and (x - 232) or (x - 4)
      if y + h > 32 and y < sh then
        jbcOutline(x0 - 2, y - 3, x + w + 6 - x0, h + 6)
      end
    end
  end
  SetDrawColor(1, 1, 1)
  SetDrawLayer(0, 0)
end
-- キーとマウスのボタン(PoB に渡す前に見る。メニューで使った物は PoB に渡さない)
jbcMenuKeyDown = function(key, dc)
  if launch and launch.promptMsg then jbcMenu = nil; return false end
  if jbcMenu then
    local m = jbcMenu
    if key == "LEFTBUTTON" then
      local i = jbcMenuHit()
      jbcMenu = nil
      jbcEatUp.LEFTBUTTON = true
      local it = i and m.items[i]
      if it and not it.sep and it.enabled ~= false and it.run then jbcMenuRun = it.run end
      return true
    elseif key == "RIGHTBUTTON" then
      -- 開いているメニューを閉じて、右クリックした所のメニューを開く(下)
      jbcMenu = nil
    elseif key == "ESCAPE" then
      jbcMenu = nil
      jbcEatUp.ESCAPE = true
      return true
    elseif key == "UP" or key == "DOWN" then
      local n = #m.items
      local i = m.key or jbcMenuHit() or (key == "DOWN" and 0 or n + 1)
      for _ = 1, n do
        i = i + (key == "DOWN" and 1 or -1)
        if i < 1 then i = n elseif i > n then i = 1 end
        local it = m.items[i]
        if not it.sep and it.enabled ~= false then break end
      end
      m.key = i
      jbcEatUp[key] = true
      return true
    elseif key == "RETURN" then
      local i = m.key or jbcMenuHit()
      jbcMenu = nil
      jbcEatUp.RETURN = true
      local it = i and m.items[i]
      if it and not it.sep and it.enabled ~= false and it.run then jbcMenuRun = it.run end
      return true
    elseif key == "SHIFT" or key == "CTRL" or key == "ALT" then
      return false
    else
      jbcMenu = nil
      return false
    end
  end
  -- 右上の枠: 左ボタンを押した所を覚える(離した時に、動いていなければ切り替え、動いていればドラッグの終わり)。右クリックはメニュー
  if (key == "LEFTBUTTON" or key == "RIGHTBUTTON" or key == "MIDDLEBUTTON") and jbcPanelOver() then
    if key == "LEFTBUTTON" then
      local r = jbcPnl.rect
      local cx, cy = jbcGCP()
      jbcPnl.press = { cx = cx, cy = cy, x = r[1], y = r[2], t = type(GetTime) == "function" and GetTime() or 0 }
      jbcPnl.drag = false
      return true
    elseif key == "RIGHTBUTTON" then
      jbcOpenMenu(jbcPanelMenu())
    end
    jbcEatUp[key] = true
    return true
  end
  if key == "RIGHTBUTTON" then
    local items, top, bottom = jbcFindItemsMenu()
    if items and jbcOpenMenu(items, top, bottom) then
      jbcEatUp.RIGHTBUTTON = true
      return true
    end
  end
  return false
end
jbcMenuKeyUp = function(key)
  if key == "LEFTBUTTON" and jbcPnl.press then
    local p = jbcPnl.press
    local cx, cy = jbcGCP()
    local moved = jbcPnl.drag or math.abs(cx - p.cx) > 4 or math.abs(cy - p.cy) > 4
    if moved then
      local sw = jbcScreen()
      jbcPnl.dx = sw - (p.x + cx - p.cx)
      jbcPnl.dy = p.y + cy - p.cy
      jbcPanelSave()
    else
      -- 切り替えは、次のコマの始めにする(メニューで選んだ処理と同じ所。PoB の計算の作り直しは、そのコマの中でする)
      jbcMenuRun = function() jbcSetHideout(not JBC_Hideout) end
    end
    jbcPnl.press, jbcPnl.drag = nil, false
    jbcRequestDraw()
    return true
  end
  -- 枠の上のホイールは、PoB に渡さない(枠の下のツリーなどが動かないように)
  if (key == "WHEELUP" or key == "WHEELDOWN") and not jbcMenu and jbcPanelOver() then return true end
  if jbcEatUp[key] then
    jbcEatUp[key] = nil
    return true
  end
  if jbcMenu then
    if key == "WHEELUP" or key == "WHEELDOWN" then
      jbcMenu = nil
      return true
    end
    if key == "LEFTBUTTON" or key == "RIGHTBUTTON" then return true end
  end
  return false
end
jbcMenuChar = function(key)
  return jbcMenu ~= nil
end
-- 「元に戻す」の初めの状態を直す: PoB は、ビルドを読み込む時、ツリー(ジュエルのソケット)を読む前に Items 画面の
-- 「元に戻す」の初めの状態を作るので、そこまで戻すと、ソケットのジュエルが全部外れる(PoB の Ctrl+Z キーでも同じ)。
-- ビルドを読み込んだコマの終わりに、まだ何も変えていなければ、初めの状態のソケットの記録だけを、今のツリーのジュエルに直す
-- (状態を作り直すと、全部の装備を写すので重い)
local jbcUndoFixed = nil
local function jbcFixUndo()
  if not main or main.mode ~= "BUILD" or main.newMode then return end
  local b = main.modes and main.modes.BUILD
  local it = b and b.itemsTab
  if not it or it == jbcUndoFixed then return end
  jbcUndoFixed = it
  local st = type(it.undo) == "table" and #it.undo == 1 and it.undo[1]
  local spec = it.build and it.build.spec
  if type(st) == "table" and type(st.slotSelItemId) == "table" and spec and type(spec.jewels) == "table" and type(it.sockets) == "table" then
    for nodeId, slot in pairs(it.sockets) do
      if slot.slotName then st.slotSelItemId[slot.slotName] = spec.jewels[nodeId] or 0 end
    end
  end
end
-- 1コマの始め(before = true: メニューで選んだ処理をする)と終わり(元に戻すの作り直し・画面のずらし・メニューを描く)
jbcMenuFrame = function(before)
  if before then
    local okP = pcall(function()
      jbcPanelUpdate()
      if jbcPnl.press then
        jbcPanelDrag()
        jbcPanelUpdate()
      end
    end)
    if not okP then jbcPnl.rect, jbcPnl.active, jbcPnl.press = nil, false, nil end
    local r = jbcMenuRun
    if r then
      jbcMenuRun = nil
      local ok, err = pcall(r)
      if not ok and ConPrintf then ConPrintf("Japanese Build Checker menu: %s", tostring(err)) end
    end
  else
    jbcFixUndo()
    jbcShiftEndFrame()
    local okM, errM = pcall(jbcHideoutMarks)
    if not okM and ConPrintf then ConPrintf("Japanese Build Checker marks: %s", tostring(errM)) end
    local okD, errD = pcall(jbcDrawPanel)
    if not okD then
      SetDrawLayer(0, 0)
      if ConPrintf then ConPrintf("Japanese Build Checker panel: %s", tostring(errD)) end
    end
    local okS, errS = pcall(jbcDrawStarTip)
    if not okS then
      SetDrawLayer(0, 0)
      if ConPrintf then ConPrintf("Japanese Build Checker star tip: %s", tostring(errS)) end
    end
    jbcDrawMenu()
  end
end
`;

    // 公式データの文の中の [記号|表示] と [表示] を、表示の文字だけにする
    const strip = (s) => String(s).replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]|]*)\]/g, '$1');

    // 表の列の名前(英語の列と、日本語の列)
    const J = (c) => [c, c + ' (Japanese)'];
    // dat-export の表1つを取得する(cols の列だけ)
    const getCsv = async (up, name, cols) => {
      const r = await origFetch(DAT + (up.dat || 'develop') + DAT_DIR + name + '.csv');
      if (!r.ok) throw new Error(String(r.status));
      return parseCsv(await r.text(), cols);
    };

    // POE1 の公式データを取得する: RePoE の英語と日本語のファイルと、dat-export の表。
    // 後から足した物(STAT_MORE と dat-export の表)が取れない時は、取れた物だけで作り、次に開いた時に取り直す(partial)
    async function loadPoe1(up) {
      const base = REPOE + up.ref + '/data';
      // 効果の文のファイルのうち、ジェム・チンキ・グラフト・モンスターの物(先にある物を優先する)
      const STAT_MORE = ['skill', 'support_gem', 'active_skill_gem', 'aura_skill', 'banner_aura_skill', 'beam_skill', 'brand_skill', 'buff_skill', 'curse_skill',
        'debuff_skill', 'secondary_debuff_skill', 'offering_skill', 'variable_duration_skill', 'minion_skill', 'minion_attack_skill', 'minion_spell_skill',
        'minion_spell_damage_skill', 'single_minion_spell_skill', 'tincture', 'graft', 'monster'];
      const GODS = ['GodName1', 'GodName2', 'GodName3', 'GodName4'];
      const want = {
        Words: ['Wordlist', ...J('Text2')],
        PassiveSkills: ['Id', ...J('Name'), ...J('FlavourText')],
        AlternatePassiveSkills: ['Id', ...J('Name'), ...J('FlavourText')],
        GemEffects: [...J('SupportName'), ...J('SupportText')],
        GemTags: J('Tag'),
        ActiveSkills: J('DisplayedName'),
        ReminderText: J('Text'),
        PassiveOverrideLimits: J('Description'),
        PantheonPanelLayout: GODS.flatMap(J),
        AlternateTreeVersionKeystones: J('Conqueror'),
        MinionDoublingStatTypes: J('Name'),
        MonsterVarieties: J('Name'),
      };
      // 取ってきたファイルの数を、起動中の帯に知らせる
      let fetched = 0;
      let partial = false;
      const total = 21 + STAT_MORE.length * 2 + Object.keys(want).length;
      const tick = () => { fetched += 1; say({ step: 'repoe', done: fetched, total }); };
      const get = async (p) => {
        const r = await origFetch(base + p);
        if (!r.ok) throw new Error(p + ' ' + r.status);
        const j = await r.json();
        tick();
        return j;
      };
      const getJa = (p) => get('/Japanese' + p);
      const stat = async (name) => {
        const p = '/stat_translations/' + name + '.json';
        try {
          return await Promise.all([get(p), getJa(p)]);
        } catch (e) {
          partial = true;
          say({ warn: e.message });
          return [[], []];
        }
      };
      const t = {};
      const csv = async (name) => {
        try {
          t[name] = await getCsv(up, name, want[name]);
        } catch (e) {
          partial = true;
          t[name] = [];
          say({ warn: name + ': ' + e.message });
        }
        tick();
      };
      const more = Promise.all(STAT_MORE.map(stat));
      const csvs = Promise.all(Object.keys(want).map(csv));
      const [stE, stJ, psE, psJ, paE, paJ, biE, biJ, gmE, gmJ, trE, trJ, icE, icJ, chE, chJ, unJ, moE, moJ, flE, flJ] = await Promise.all([
        get('/stat_translations.json'), getJa('/stat_translations.json'),
        get('/stat_translations/passive_skill.json'), getJa('/stat_translations/passive_skill.json'),
        get('/stat_translations/passive_skill_aura.json'), getJa('/stat_translations/passive_skill_aura.json'),
        get('/base_items.json'), getJa('/base_items.json'),
        get('/gems.json'), getJa('/gems.json'),
        get('/passive_skill_trees/Default.json'), getJa('/passive_skill_trees/Default.json'),
        get('/item_classes.json'), getJa('/item_classes.json'),
        get('/characters.json'), getJa('/characters.json'),
        getJa('/uniques.json'),
        get('/mods.json'), getJa('/mods.json'),
        get('/flavour.json'), getJa('/flavour.json')]);
      const stats = [[psE, psJ], [paE, paJ], [stE, stJ], ...await more];
      await csvs;

      const uniques = Object.assign({}, unJ);
      const rare = [];
      for (const [list, en, ja] of t.Words) {
        if (list === '6' && en.trim()) uniques['words ' + en.trim()] = { id: en, name: ja };
        // レアアイテムの名前の言葉(1: 前の言葉、2: 後ろの言葉)
        if ((list === '1' || list === '2') && en.trim() && ja.trim()) rare.push([list, en.trim(), ja.trim()]);
      }
      // ツリーのノード(アトラスのツリーの物は除く)と、タイムレスジュエルで変わるノード
      const nodes = [...t.PassiveSkills.filter((r) => !/^atlas/i.test(r[0])), ...t.AlternatePassiveSkills];
      nodes.forEach((r, i) => { if (r[3] && r[4]) { flE['passive' + i] = r[3]; flJ['passive' + i] = r[4]; } });
      // 効果の文の下の説明(「(〇〇とは…)」)
      t.ReminderText.forEach((r, i) => { if (r[0] && r[1]) { flE['reminder' + i] = r[0]; flJ['reminder' + i] = r[1]; } });
      // アクティブスキルに付いているサポート(例: スペルスリンガー)の説明
      t.GemEffects.forEach((r, i) => { if (r[2] && r[3]) { flE['support' + i] = r[2]; flJ['support' + i] = r[3]; } });
      // スキルの番号(PoB の data.skills の鍵)→ 説明の文の日本語。同じ文は、番号をまとめる
      const byText = new Map();
      for (const [id, g] of Object.entries(gmJ)) {
        const ja = g && g.active_skill && g.active_skill.description;
        if (!ja || !/[぀-ヿ一-鿿]/.test(ja) || !/^[\w+-]+$/.test(id)) continue;
        if (!byText.has(ja)) byText.set(ja, []);
        byText.get(ja).push(id);
      }
      const desc = [...byText].map(([ja, ids]) => [ids.join(','), strip(ja).replace(/\s*\n\s*/g, '').trim()]);
      // ほかの名前(ノード・ジェムのタグ・パンテオン・モンスター)
      const gods = t.PantheonPanelLayout.flatMap((r) => GODS.map((g, i) => [r[i * 2], r[i * 2 + 1]]));
      const names = [...nodes.map((r) => [r[1], r[2]]), ...t.GemTags, ...gods, ...t.MonsterVarieties, ...t.GemEffects.map((r) => [r[0], r[1]]), ...t.ActiveSkills.filter((r) => !/DNT/.test(r[0] + r[1])),
        ...t.PassiveOverrideLimits.map((r) => ['Limited to ' + r[0], '限定 ' + r[1]])];
      // 文の中に入る名前(C: タイムレスジュエルの征服者、M: ミニオンの種類、P: ペラジックパールの装備の場所)。
      // Ahuana は、Mazcotl の前の名前(前のビルドに残っている)
      const slots = [...t.AlternateTreeVersionKeystones.map((r) => ['C', ...r]), ['C', 'Ahuana', 'アフアナ'], ...t.MinionDoublingStatTypes.map((r) => ['M', ...r]),
        ['P', 'Helmet', '兜'], ['P', 'Gloves', '手袋'], ['P', 'Boots', '靴'], ['P', 'Passive Tree', 'パッシブツリー']];
      // 種類ごとの名前(N: ツリーのノード、M: モンスター、G: ジェムのタグ)
      const own = [...nodes.map((r) => ['N', r[1], r[2]]), ...t.MonsterVarieties.map((r) => ['M', r[0], r[1]]), ...t.GemTags.map((r) => ['G', r[0], r[1]])];
      return { stats, biE, biJ, gmE, gmJ, trE, trJ, icE, icJ, chE, chJ, unJ: uniques, moE, moJ, flE, flJ, more: names, desc, rare, own, slots, partial };
    }

    // 公式データの表(CSV)を読む。cols の列だけを、行ごとの配列にして返す。文の中の「\n」「\"」などは、元の文字に戻す
    const unesc = (s) => (s.includes('\\') ? s.replace(/\\(.)/g, (m, c) => (c === 'n' ? '\n' : c === 'r' ? '' : c === 't' ? ' ' : c)) : s);
    const parseCsv = (text, cols) => {
      const rows = [];
      const n = text.length;
      let i = 0;
      let want = null;
      while (i < n) {
        const row = want ? new Array(cols.length).fill('') : [];
        for (let c = 0; ; c += 1) {
          const w = want ? want[c] : c;
          let v = '';
          if (text.charCodeAt(i) === 34) {
            const a = i + 1;
            let b = text.indexOf('"', a);
            let dq = false;
            while (b >= 0 && text.charCodeAt(b + 1) === 34) {
              dq = true;
              b = text.indexOf('"', b + 2);
            }
            if (b < 0) b = n;
            if (w !== undefined) v = dq ? text.slice(a, b).replace(/""/g, '"') : text.slice(a, b);
            i = b + 1;
          } else {
            let b = i;
            for (; b < n; b += 1) {
              const ch = text.charCodeAt(b);
              if (ch === 44 || ch === 10 || ch === 13) break;
            }
            if (w !== undefined) v = text.slice(i, b);
            i = b;
          }
          if (w !== undefined) row[w] = want ? unesc(v) : v;
          if (text.charCodeAt(i) === 44) {
            i += 1;
            continue;
          }
          if (text.charCodeAt(i) === 13) i += 1;
          if (text.charCodeAt(i) === 10) i += 1;
          break;
        }
        if (want) {
          rows.push(row);
        } else {
          want = row.map((h) => { const k = cols.indexOf(h); return k >= 0 ? k : undefined; });
          if (cols.some((x) => !row.includes(x))) throw new Error('no column');
        }
      }
      return rows;
    };
    // 効果の文のファイル(brotli で縮めた msgpack)を読む。msgpack の読み取り(このデータで使う形だけ)
    const utf8 = new TextDecoder();
    const unpack = (u8) => {
      const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
      let p = 0;
      const str = (n) => { p += n; return utf8.decode(u8.subarray(p - n, p)); };
      const bin = (n) => { p += n; return u8.subarray(p - n, p); };
      const u = (k) => { p += k; return k === 1 ? dv.getUint8(p - 1) : k === 2 ? dv.getUint16(p - 2) : dv.getUint32(p - 4); };
      const big = (signed) => { p += 8; return Number(signed ? dv.getBigInt64(p - 8) : dv.getBigUint64(p - 8)); };
      const arr = (n) => { const a = new Array(n); for (let i = 0; i < n; i += 1) a[i] = read(); return a; };
      const map = (n) => { const o = {}; for (let i = 0; i < n; i += 1) { const k = read(); o[k] = read(); } return o; };
      function read() {
        const c = u(1);
        if (c <= 0x7f) return c;
        if (c >= 0xe0) return c - 256;
        if (c <= 0x8f) return map(c & 15);
        if (c <= 0x9f) return arr(c & 15);
        if (c <= 0xbf) return str(c & 31);
        switch (c) {
          case 0xc0: return null;
          case 0xc2: return false;
          case 0xc3: return true;
          case 0xc4: return bin(u(1));
          case 0xc5: return bin(u(2));
          case 0xc6: return bin(u(4));
          case 0xca: p += 4; return dv.getFloat32(p - 4);
          case 0xcb: p += 8; return dv.getFloat64(p - 8);
          case 0xcc: return u(1);
          case 0xcd: return u(2);
          case 0xce: return u(4);
          case 0xcf: return big(false);
          case 0xd0: p += 1; return dv.getInt8(p - 1);
          case 0xd1: p += 2; return dv.getInt16(p - 2);
          case 0xd2: p += 4; return dv.getInt32(p - 4);
          case 0xd3: return big(true);
          case 0xd9: return str(u(1));
          case 0xda: return str(u(2));
          case 0xdb: return str(u(4));
          case 0xdc: return arr(u(2));
          case 0xdd: return arr(u(4));
          case 0xde: return map(u(2));
          case 0xdf: return map(u(4));
          default: throw new Error('msgpack ' + c);
        }
      }
      return read();
    };
    // 効果の文のファイルの場所(POE2 の一番新しい Version のフォルダから選ぶ。3 以上の Version は POE1)
    async function goPobFiles() {
      let vers = ['0.5'];
      try {
        const r = await origFetch(GOPOB_API, { headers: { Accept: 'application/vnd.github+json' } });
        const list = r.ok ? await r.json() : [];
        const v = list.filter((x) => x.type === 'dir' && /^\d+\.\d+$/.test(x.name) && parseInt(x.name, 10) < 3).map((x) => x.name);
        const num = (s) => parseInt(s, 10) * 1000 + parseInt(s.split('.')[1], 10);
        if (v.length) vers = v.sort((a, b) => num(b) - num(a));
      } catch (e) { /* 一覧が読めない時は、分かっている Version を使う */ }
      for (const v of vers) {
        const r = await origFetch(GOPOB + v + '/manifest.json', { cache: 'no-cache' });
        if (!r.ok) continue;
        const m = await r.json();
        const b = Object.values(m.translationBundles || {}).find((x) => x && x.en && x.jp);
        if (b) return { en: GOPOB + v + '/' + b.en, jp: GOPOB + v + '/' + b.jp };
      }
      throw new Error('no stat descriptions');
    }
    // 使う効果の文のファイル(PoB が使う種類だけ。先にある物を優先する)。この後ろに、スキルごとのファイル(specific_skill_stat_descriptions)を足す
    const STAT_FILES = ['passive_skill_stat_descriptions', 'stat_descriptions', 'passive_skill_aura_stat_descriptions', 'skill_stat_descriptions',
      'gem_stat_descriptions', 'active_skill_gem_stat_descriptions', 'meta_gem_stat_descriptions', 'monster_stat_descriptions',
      'utility_flask_buff_stat_descriptions', 'advanced_mod_stat_descriptions'];
    // 効果の文1つを、RePoE と同じ形にする。文の中の {0}・{0:+d}・{} は、値の入る所。
    // 「見出し@値」の形(ゲームでは、見出しと値を並べた表の行)は、日本語では「見出し: 値」にする(英語は、PoB が「@」のまま表示するので、そのまま)
    const statLine = (v, isJa) => {
      let auto = 0;
      const format = [];
      let string = v[1].replace(/\\n/g, '\n').replace(/\{(\d*)(?::([^{}]*))?\}/g, (m, i, f) => {
        const n = i === '' ? auto : +i;
        if (i === '') auto += 1;
        format[n] = f && f.includes('+') ? '+#' : '#';
        return '{' + n + '}';
      });
      if (isJa && v[2] === 'table_only') string = string.replace(/@/g, ': ');
      const index_handlers = [];
      for (const [name, arg] of v[4] || []) {
        const n = parseInt(arg, 10) - 1;
        if (n >= 0) (index_handlers[n] = index_handlers[n] || []).push(name);
      }
      return { string, format, condition: (v[3] || []).map((c) => ({ min: c[0], max: c[1], negated: c[2] })), index_handlers };
    };

    // POE2 の公式データを取得する。取れない物がある時は、取れた物だけで作り、次に開いた時に取り直す(partial)
    async function loadPoe2(up) {
      let fetched = 0;
      let partial = false;
      const want = {
        Words: ['Wordlist', ...J('Text2')],
        BaseItemTypes: ['Id', ...J('Name')],
        ItemClasses: ['Id', ...J('Name')],
        ActiveSkills: [...J('DisplayedName'), 'Description (Japanese)'],
        GrantedEffects: ['Id', 'ActiveSkill'],
        GemEffects: ['GrantedEffect', 'SupportText (Japanese)'],
        PassiveSkills: [...J('Name'), ...J('FlavourText'), 'IsNotable'],
        AlternatePassiveSkills: J('Name'),
        Characters: J('Name'),
        Ascendancy: J('Name'),
        Mods: ['Id', ...J('Name'), 'Domain', 'GenerationType'],
        FlavourText: ['Id', ...J('Text')],
        GemTags: J('Name'),
        GrantedEffectLabels: J('Text'),
        SupportGemFamily: J('Text'),
        MonsterVarieties: J('Name'),
        WorldAreas: J('Name'),
      };
      const total = Object.keys(want).length + 2;
      const tick = () => { fetched += 1; say({ step: 'repoe', done: fetched, total }); };
      const t = {};
      const csv = async (name) => {
        try {
          t[name] = await getCsv(up, name, want[name]);
        } catch (e) {
          partial = true;
          t[name] = [];
          say({ warn: name + ': ' + e.message });
        }
        tick();
      };
      const bundle = async (url) => {
        const r = await origFetch(url);
        if (!r.ok) throw new Error('stats ' + r.status);
        const u8 = new Int8Array(await r.arrayBuffer());
        tick();
        const out = self.__jbcBrotli(u8);
        return unpack(new Uint8Array(out.buffer, out.byteOffset, out.byteLength));
      };
      const stats = [];
      const loadStats = async () => {
        try {
          const gp = up.gp || await goPobFiles();
          const [en, ja] = await Promise.all([bundle(gp.en), bundle(gp.jp)]);
          const names = [...STAT_FILES, ...Object.keys(en).filter((k) => k.startsWith('specific_skill_stat_descriptions/'))];
          for (const f of names) {
            if (!en[f] || !ja[f]) continue;
            stats.push([
              unpack(en[f])[0].map((d) => ({ ids: d[1], English: d[3].map((v) => statLine(v, false)) })),
              unpack(ja[f])[0].map((d) => ({ ids: d[1], Japanese: d[3].map((v) => statLine(v, true)) }))]);
          }
          if (!stats.length) throw new Error('no stats');
        } catch (e) {
          partial = true;
          say({ warn: 'stats: ' + e.message });
        }
      };
      await Promise.all([loadStats(), ...Object.keys(want).map(csv)]);

      // 下の表は、POE1 のデータ(RePoE)と同じ形に並べ直す
      const two = (rows, key, en, ja, wrap) => {
        const e = {};
        const j = {};
        rows.forEach((r, i) => {
          const k = key == null ? String(i) : r[key];
          e[k] = wrap(r[en], r);
          j[k] = wrap(r[ja], r);
        });
        return [e, j];
      };
      const nameOf = (name) => ({ name });
      const [biE, biJ] = two(t.BaseItemTypes, 0, 1, 2, nameOf);
      const [icE, icJ] = two(t.ItemClasses, 0, 1, 2, nameOf);
      const [gmE, gmJ] = two(t.ActiveSkills, null, 0, 1, (display_name) => ({ active_skill: { display_name } }));
      const [trE, trJ] = two([...t.PassiveSkills, ...t.AlternatePassiveSkills], null, 0, 1, nameOf);
      const unJ = {};
      const rare = [];
      for (const [list, en, ja] of t.Words) {
        if (list === '6') unJ[en.trim()] = { id: en, name: ja };
        // レアアイテムの名前の言葉(1: 前の言葉、2: 後ろの言葉)
        if ((list === '1' || list === '2') && en.trim() && ja.trim()) rare.push([list, en.trim(), ja.trim()]);
      }
      // 接頭・接尾の名前(Domain 2: フラスコとチャーム。GenerationType 1: 接頭、2: 接尾)
      const GEN = { 1: 'prefix', 2: 'suffix' };
      const DOM = { 1: 'item', 2: 'flask', 11: 'misc', 28: 'item' };
      const [moE, moJ] = two(t.Mods.filter((r) => GEN[r[4]] && DOM[r[3]]), 0, 1, 2, (name, r) => ({ name, domain: DOM[r[3]], generation_type: GEN[r[4]] }));
      const [flE, flJ] = two(t.FlavourText, 0, 1, 2, (s) => s);
      t.PassiveSkills.forEach((r, i) => { if (r[2] && r[3]) { flE['passive' + i] = r[2]; flJ['passive' + i] = r[3]; } });
      // スキルの番号(PoB の data.skills の鍵)→ 説明の文の日本語。同じ文は、番号をまとめる
      const supText = new Map();
      for (const [ge, ja] of t.GemEffects) {
        const g = ja && t.GrantedEffects[+ge];
        if (g) supText.set(g[0], ja);
      }
      const byText = new Map();
      for (const [id, as] of t.GrantedEffects) {
        const a = as !== '' ? t.ActiveSkills[+as] : null;
        const ja = supText.get(id) || (a && a[2]);
        if (!ja || !/[぀-ヿ一-鿿]/.test(ja) || !/^[\w+-]+$/.test(id)) continue;
        if (!byText.has(ja)) byText.set(ja, []);
        byText.get(ja).push(id);
      }
      const desc = [...byText].map(([ja, ids]) => [ids.join(','), strip(ja).replace(/\s*\n\s*/g, '').trim()]);
      // ほかの名前(ジェムのタグ・効果の組の名前・サポートジェムの分類・アセンダンシー・モンスター)
      const more = [...t.Characters, ...t.Ascendancy, ...t.GemTags, ...t.GrantedEffectLabels, ...t.SupportGemFamily, ...t.MonsterVarieties, ...t.WorldAreas];
      // 種類ごとの名前(N: ツリーのノード、A: 場所、M: モンスター)
      const own = [...t.PassiveSkills.filter((r) => r[4] === '1').map((r) => ['N', r[0], r[1]]),
        ...t.WorldAreas.map((r) => ['A', r[0], r[1]]), ...t.MonsterVarieties.map((r) => ['M', r[0], r[1]])];
      return { stats, biE, biJ, gmE, gmJ, trE: { passives: trE }, trJ: { passives: trJ }, icE, icJ, chE: [], chJ: [], unJ, moE, moJ, flE, flJ, more, desc, rare, own, partial };
    }

    async function buildTables(up) {
      const src = GAME === 'poe2' ? await loadPoe2(up) : await loadPoe1(up);
      const { biE, biJ, gmE, gmJ, trE, trJ, icE, icJ, chE, chJ, unJ, moE, moJ, flE, flJ } = src;
      say({ step: 'building' });

      // 名前(ユニーク・ベースアイテム・アイテムの種類・ジェム・パッシブ・クラス。アセンダンシーはパッシブの名前に入っている)
      const names = new Map();
      const fold = (e) => e.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const addName = (e, j) => {
        if (typeof e !== 'string' || typeof j !== 'string') return;
        e = strip(e).trim();
        j = strip(j).trim();
        if (!e || !j || e === j || /[\t\n]/.test(e + j)) return;
        if (!names.has(e)) names.set(e, j);
        // PoB は、英字に付いた印を除いて書く(例: 「Maelström Staff」→「Maelstrom Staff」)
        const f = fold(e);
        if (f !== e && !names.has(f)) names.set(f, j);
      };
      for (const u of Object.values(unJ)) addName(u.id, u.name);
      for (const k of Object.keys(biE)) if (biJ[k]) addName(biE[k].name, biJ[k].name);
      for (const k of Object.keys(icE)) if (icJ[k]) addName(icE[k].name, icJ[k].name);
      // ジェムと、装備やツリーから付くスキル(gems.json は、同じ鍵で英語と日本語が対になっている)
      for (const [k, g] of Object.entries(gmE)) {
        const j = gmJ[k];
        if (!g || !j) continue;
        if (g.active_skill && j.active_skill) addName(g.active_skill.display_name, j.active_skill.display_name);
        if (g.base_item && j.base_item) {
          addName(g.base_item.display_name, j.base_item.display_name);
          addName(String(g.base_item.display_name || '').replace(/ Support$/, ''), j.base_item.display_name);
        }
      }
      const pE = trE.passives || {};
      const pJ = trJ.passives || {};
      const passiveJa = new Map(Object.entries(pJ).map(([k, v]) => [String(v.hash != null ? v.hash : k), v]));
      for (const [k, v] of Object.entries(pE)) {
        const j = passiveJa.get(String(v.hash != null ? v.hash : k));
        if (j) addName(v.name, j.name);
      }
      const charJa = new Map((Array.isArray(chJ) ? chJ : Object.values(chJ)).map((c) => [c.metadata_id, c]));
      for (const c of Array.isArray(chE) ? chE : Object.values(chE)) {
        const j = charJa.get(c.metadata_id);
        if (j) addName(c.name, j.name);
      }
      for (const [e, j] of src.more) addName(e, j);

      // 効果の文の形(英語の文の数字を # にした物 → 日本語の形。{番号:形} に値を入れる)
      const tmpl = new Map();
      const sigs = new Map();
      const moreT = [];
      // 複数の行の文は、行の区切りを \u0001 にして表に入れる(Lua の側で行の区切りに戻す)
      const NL = '\u0001';
      // 何も表示しない行(日本語では、ほかの行にまとめて書いてある行)は、日本語の所を \u0002 にして表に入れる
      const EMPTY = '\u0002';
      // 数値ではなく、名前(ノード・ジェムの名前など)が入る所の index_handlers。例: アノイントの「Allocates {0}」の {0} は passive_hash
      const NAME_HANDLERS = new Set(['passive_hash', 'display_indexable_support', 'display_indexable_skill', 'display_indexable_non_active_support',
        'pelagic_pearl_slot', 'alternate_tree_version_name', 'alternate_tree_version_keystone', 'passive_jewel_radius', 'minion_doubling_type',
        'mod_value_to_item_class', 'weapon_tree_unique_base_type_name', 'tree_expansion_jewel_passive',
        'specific_skill', 'passive_keystone_index', 'mages_legacy_index', 'affliction_reward_type']);
      // 名前が入る所のうち、公式データの日本語が名前ごとに別の文になっている物(英語の名前との組は、PoB のデータから作る)。
      // K: タイムレスジュエルの征服者の名前、W: タイムレスジュエルの国の名前、R: ジュエルのリングの大きさ。
      // P: ペラジックパールの装備の場所、M: ミニオンの種類(下の src.slots の一覧から引く)
      const SLOT_KIND = { alternate_tree_version_keystone: 'K', alternate_tree_version_name: 'W', passive_jewel_radius: 'R', pelagic_pearl_slot: 'P', minion_doubling_type: 'M' };
      const slotKindOf = (h) => {
        if (!Array.isArray(h)) return 'V';
        const k = h.map((x) => SLOT_KIND[x]).find(Boolean);
        if (k) return k;
        return h.some((x) => NAME_HANDLERS.has(x)) ? 'N' : 'V';
      };
      // 名前が入る効果の文の形(鍵 → 鍵の # ごとに、名前の種類(N・K・W・R)か V(数値))
      const named = new Map();
      // kinds: 鍵の # ごとに、名前が入る所は N(K・W・R)、数値が入る所は V
      const keyOf = (es, fE, ih) => {
        const slots = [];
        const lits = [];
        let kinds = '';
        const key = es.replace(/\{(\d+)\}|[+-]?\d+(?:\.\d+)?/g, (m, idx) => {
          if (idx !== undefined) {
            if (fE[+idx] === 'ignore') return '';
            slots.push(idx);
            kinds += slotKindOf(ih ? ih[+idx] : null);
            return '#';
          }
          slots.push('L');
          lits.push(m);
          kinds += 'V';
          return '#';
        }).trim();
        return { key, slots, kinds, lits };
      };
      const putTemplate = (es, js, fE, fJ, ih) => {
        // PoB は、行の頭の「•」を除いて表示する
        if (/^•/.test(es)) putTemplate(es.replace(/^•\s*/, ''), js.replace(/^[•・]\s*/, ''), fE, fJ, ih);
        const { key, slots, kinds, lits } = keyOf(es, fE, ih);
        if (!key) return;
        // 形(鍵)が同じでも、英語の文にそのまま書いてある数字(lits)が違う物は、別の文として持つ(moreT。数字が変わる文は、1つだけ)
        const sig = lits.join(',');
        const had = sigs.get(key);
        if (tmpl.has(key) && (!had || had.has(sig) || /[^V]/.test(kinds))) return;
        const jt = js.replace(/\{(\d+)\}/g, (m, idx) => (fJ[+idx] === 'ignore' ? '' : '{' + idx + ':' + (fJ[+idx] || '#') + '}'));
        if (!jt.trim()) return;
        const val = jt + '\t' + slots.join(',') + (sig ? '\t' + sig : '');
        if (had) {
          had.add(sig);
          moreT.push([key, val]);
          return;
        }
        sigs.set(key, new Set([sig]));
        tmpl.set(key, val);
        if (/[^V]/.test(kinds) && /[A-Za-z]/.test(key)) named.set(key, kinds);
      };
      // その英語の文に、新しい日本語を入れられるか(putTemplate の条件と同じ)
      const canPut = (es, fE, ih) => {
        const { key, kinds, lits } = keyOf(es, fE, ih);
        const had = sigs.get(key);
        return !!key && !(tmpl.has(key) && (!had || had.has(lits.join(',')) || /[^V]/.test(kinds)));
      };
      const putEmpty = (es, fE) => {
        const { key, slots } = keyOf(es, fE);
        if (!key || tmpl.has(key)) return;
        tmpl.set(key, EMPTY + '\t' + slots.join(','));
      };
      const slotIds = (s) => new Set([...s.matchAll(/\{(\d+)\}/g)].map((m) => m[1]));
      // 英語が複数の行で、日本語の行の数が違う物(多くは日本語が1行)は、全部を見てから表示の形を作る
      const multiAll = [];
      const multiLater = [];
      // 英語の文1つと日本語の文1つの組を、表示の形にする。letters: 英字の無い文(「{0}」だけの文など)は入れない
      const addPair = (ev, jv, letters, ids) => {
        if (!ev || !jv || typeof ev.string !== 'string' || typeof jv.string !== 'string') return;
        const es = strip(ev.string).replace(/\r/g, '');
        const js = strip(jv.string).replace(/\r/g, '');
        if (/\t/.test(es + js)) return;
        const words = /[A-Za-z]/.test(es.replace(/\{\d+\}/g, ''));
        if (letters && !words) return;
        // 日本語の欄が英語のままの物は入れない(同じ英語の、日本語のある物を使う)
        if (words && !/[\u3040-\u30ff\u4e00-\u9fff]/.test(js) && /[A-Za-z]{3}/.test(js.replace(/\{\d+\}/g, ''))) return;
        const fE = ev.format || [];
        const fJ = jv.format || fE;
        const ih = ev.index_handlers || null;
        const el = es.split('\n').map((s) => s.trim());
        const jl = js.split('\n').map((s) => s.trim());
        if (el.length === 1) {
          // 英語が1行の時は、日本語の行の区切りを詰める(1行に描くため)
          putTemplate(el[0], jl.join(''), fE, fJ, ih);
          return;
        }
        // 英語が複数の行の時: 全部をつないだ形(検索で使う。PoB は1つの効果の文を行の区切り入りで持つ)と、
        // 行の数が同じ時は1行ずつの形(表示で使う。PoB は1行ずつ描く。日本語の行の {番号} が、英語の同じ行にある時だけ)
        putTemplate(el.join(NL), jl.join(NL), fE, fJ, ih);
        multiAll.push({ el, ids });
        // 行の数が同じでも、値の入る行が英語と日本語で違う物は、行の数が違う物と同じに扱う
        const fits = el.length === jl.length && el.every((line, k) => {
          const ei = slotIds(line);
          return [...slotIds(jl[k])].every((x) => ei.has(x));
        });
        if (!fits) {
          multiLater.push({ el, js: jl.join(''), fE, fJ, ih, ids });
          return;
        }
        el.forEach((line, k) => {
          const ei = slotIds(line);
          if ([...slotIds(jl[k])].every((x) => ei.has(x))) putTemplate(line, jl[k], fE, fJ, ih);
        });
      };
      // 文の条件(値の範囲)を比べるための文字
      const condKey = (v) => JSON.stringify((v.condition || []).map((c) => [c && c.min != null ? c.min : null, c && c.max != null ? c.max : null, c && c.negated ? true : null]));
      const addTemplates = (enArr, jaArr) => {
        const jaById = new Map();
        for (const e of jaArr) if (e && e.Japanese && e.ids) jaById.set(e.ids.join('|'), e.Japanese);
        for (const e of enArr) {
          if (!e || !e.English || !e.ids) continue;
          const ja = jaById.get(e.ids.join('|'));
          if (!ja) continue;
          if (ja.length === e.English.length) {
            e.English.forEach((ev, i) => addPair(ev, ja[i], false, e.ids.join('|')));
            continue;
          }
          // 英語と日本語で文の数が違う物(タイムレスジュエルなど): 条件が同じ文どうしを組にする。
          // 日本語だけにある文(名前ごとに分けて書いた文)は、名前の日本語を取り出すのに使う
          const byCond = new Map();
          for (const jv of ja) {
            const k = condKey(jv);
            if (!byCond.has(k)) byCond.set(k, jv);
          }
          const used = new Set();
          const pairs = [];
          for (const ev of e.English) {
            const jv = byCond.get(condKey(ev));
            if (!jv || used.has(jv)) continue;
            used.add(jv);
            pairs.push([ev, jv]);
            addPair(ev, jv, true, e.ids.join('|'));
          }
          const extras = ja.filter((jv) => !used.has(jv));
          if (pairs.length) slotNamesFrom(e.ids, pairs, extras);
        }
      };
      // 名前ごとに分けて書いた日本語の文から、名前の日本語を取り出す(K・W・R の所だけ)。
      // 名前の入る所を含む日本語の文の行(組になった文の行)を探し方にして、名前ごとの文の中を探す。
      // 結果(slotRows): K: 「K 種類の番号 征服者の番号 改訂 日本語」(改訂: 0 は改訂前、1+ は改訂後、空はどちらも)、W: 「W 種類の番号 日本語」、R: 「R 値 日本語」
      const slotRows = new Map();
      const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // 名前だけが入る行(W・R。例: 「Passives in radius are Conquered by the {0}」)の、英語と日本語の探し方(公式データのモッドの文から名前の組を取り出すのに使う)。
      // 鍵: 「種類 タブ 値の名前(stat の id)」
      const slotLines = new Map();
      const lineRe = (line, n, anchored) => {
        const parts = line.split('{' + n + '}');
        if (parts.length !== 2 || /\{\d+\}/.test(parts.join(''))) return null;
        const re = reEsc(parts[0]) + '([^\\n{}]+?)' + reEsc(parts[1]);
        return new RegExp(anchored ? '^' + re + '$' : re);
      };
      const slotNamesFrom = (ids, pairs, extras) => {
        for (const [ev, jv] of pairs) {
          if (typeof ev.string !== 'string' || typeof jv.string !== 'string') continue;
          const ih = ev.index_handlers || [];
          const el = strip(ev.string).replace(/\r/g, '').split('\n').map((s) => s.trim());
          const jl = strip(jv.string).replace(/\r/g, '').split('\n').map((s) => s.trim());
          ih.forEach((h, n) => {
            const kd = slotKindOf(h);
            if ((kd !== 'W' && kd !== 'R') || !ids[n]) return;
            const k = kd + '\t' + ids[n];
            if (!slotLines.has(k)) slotLines.set(k, { kd, statId: ids[n], en: [], ja: [] });
            const sl = slotLines.get(k);
            for (const l of el) { const re = lineRe(l, n, true); if (re && !sl.en.some((x) => x.source === re.source)) sl.en.push(re); }
            for (const l of jl) { const re = lineRe(l, n, false); if (re && !sl.ja.some((x) => x.source === re.source)) sl.ja.push(re); }
          });
        }
        if (!extras.length) return;
        const generics = pairs.map((p) => p[1]);
        const kindAt = {};
        const lines = [];
        for (const g of generics) {
          if (typeof g.string !== 'string') continue;
          const ih = g.index_handlers || [];
          for (const line of strip(g.string).replace(/\r/g, '').split('\n')) {
            const caps = [];
            let re = '';
            let pos = 0;
            for (const m of line.matchAll(/\{(\d+)\}/g)) {
              re += reEsc(line.slice(pos, m.index));
              const kd = slotKindOf(ih[+m[1]]);
              if (kd === 'K' || kd === 'W' || kd === 'R') {
                kindAt[m[1]] = kd;
                re += '([^\\n{}]+?)';
                caps.push({ n: m[1], kd });
              } else re += reEsc(m[0]);
              pos = m.index + m[0].length;
            }
            re += reEsc(line.slice(pos));
            if (caps.length) lines.push({ re: new RegExp(re), caps });
          }
        }
        if (!lines.length) return;
        const wIdx = Object.keys(kindAt).find((n) => kindAt[n] === 'W');
        const revIdx = ids.findIndex((id) => /revision/.test(id));
        for (const x of extras) {
          if (typeof x.string !== 'string') continue;
          const s = strip(x.string).replace(/\r/g, '');
          const cond = x.condition || [];
          const val = (n) => {
            const c = cond[+n];
            return c && c.min != null && c.min === c.max && !c.negated ? c.min : null;
          };
          const got = {};
          for (const l of lines) {
            const m = s.match(l.re);
            if (!m) continue;
            l.caps.forEach((c, i) => {
              const ja = m[i + 1].trim();
              if (!(c.n in got) && ja && !/[\t\n]/.test(ja)) got[c.n] = ja;
            });
          }
          for (const n of Object.keys(got)) {
            const kd = kindAt[n];
            let row = null;
            if (kd === 'R' || kd === 'W') {
              if (val(n) != null) row = [kd, val(n), got[n]];
            } else if (kd === 'K' && wIdx !== undefined && val(wIdx) != null && val(n) != null) {
              const rc = revIdx >= 0 ? cond[revIdx] : null;
              let rev = '';
              if (rc && rc.min === 0 && rc.max === 0) rev = '0';
              else if (rc && rc.min != null && rc.min >= 1 && rc.max == null) rev = '1+';
              row = [kd, val(wIdx), val(n), rev, got[n]];
            }
            if (!row) continue;
            const k = row.slice(0, -1).join('\t');
            if (!slotRows.has(k)) slotRows.set(k, row.join('\t'));
          }
        }
      };
      for (const [e, j] of src.stats) addTemplates(e, j);
      // 装備とノードの、スキルを付与する行(POE1 のゲームの決まった形。{0} はスキルの名前)
      if (GAME !== 'poe2') {
        const SKILL = [['display_indexable_skill'], []];
        putTemplate('Grants Level {1} {0}', 'レベル{1} {0}を付与', ['#', '#'], ['#', '#'], SKILL);
        putTemplate('Grants {0}', '{0}を付与', ['#'], ['#'], SKILL);
      }
      // 文の中に入る名前の一覧(slotRows: 「P 種類 英語 日本語」。征服者は「C 英語 日本語」で、上の文から取り出せなかった名前だけ使う)
      for (const [kd, en, ja] of src.slots || []) {
        const k = (kd === 'C' ? 'C\t' : 'P\t' + kd + '\t') + en;
        if (en && ja && !slotRows.has(k)) slotRows.set(k, k + '\t' + ja);
      }
      // 公式データのモッドの英語と日本語の文(mods.json の text)から、名前の組を直接取り出す(その値が1つに決まっているモッドだけ。
      // 例: 「Passives in radius are Conquered by the Vaal」と「範囲内のパッシブはヴァールに征服される」→ Vaal とヴァール)。
      // 結果(slotRows): 「P 種類 英語 日本語」
      for (const [id, m] of Object.entries(moE)) {
        const j = moJ[id];
        if (!m || !j || typeof m.text !== 'string' || typeof j.text !== 'string' || !Array.isArray(m.stats)) continue;
        for (const sl of slotLines.values()) {
          const st = m.stats.find((s) => s && s.id === sl.statId);
          if (!st || st.min == null || st.min !== st.max) continue;
          let en = null;
          for (const l of strip(m.text).replace(/\r/g, '').split('\n')) {
            for (const re of sl.en) { const mm = l.trim().match(re); if (mm) { en = mm[1].trim(); break; } }
            if (en) break;
          }
          let ja = null;
          const jt = strip(j.text).replace(/\r/g, '');
          for (const re of sl.ja) { const mm = jt.match(re); if (mm) { ja = mm[1].trim(); break; } }
          if (!en || !ja || /[\t\n()[\]<>&]/.test(en + ja)) continue;
          const k = 'P\t' + sl.kd + '\t' + en;
          if (!slotRows.has(k)) slotRows.set(k, k + '\t' + ja);
        }
      }
      // 日本語の行の数が違う物: 日本語の {番号} を全部持つ英語の行に、日本語の文を出す。
      // ほかの行は、ほかの効果の文と共通で日本語がある行なら、その日本語を差し引く。この効果の文だけにある行は、何も表示しない
      const lineUse = new Map();
      const useSeen = new Set();
      for (const { el, ids } of multiAll) {
        for (const l of new Set(el)) {
          // 同じ効果の文の変わり形(値によって言い方が変わる物)は、1つと数える
          const k = ids + NL + l;
          if (useSeen.has(k)) continue;
          useSeen.add(k);
          lineUse.set(l, (lineUse.get(l) || 0) + 1);
        }
      }
      // 日本語の文を表示する行(日本語の {番号} を全部持つ行)
      const headOf = (m) => {
        const jIds = [...slotIds(m.js)];
        return m.el.findIndex((l) => { const s = slotIds(l); return jIds.every((x) => s.has(x)); });
      };
      // その行が、日本語の無い行になる効果の文の数(その行を使う効果の文の全部でそうなる時だけ、何も表示しない行にする)
      const bare = new Map();
      const bareSeen = new Set();
      for (const m of multiLater) {
        const h = headOf(m);
        if (h < 0) continue;
        m.el.forEach((l, k) => {
          const id = m.ids + NL + l;
          if (k === h || bareSeen.has(id) || tmpl.has(keyOf(l, m.fE).key)) return;
          bareSeen.add(id);
          bare.set(l, (bare.get(l) || 0) + 1);
        });
      }
      for (const m of multiLater) {
        const h = headOf(m);
        if (h < 0) continue;
        let rest = m.js;
        const empties = [];
        m.el.forEach((line, k) => {
          if (k === h) return;
          const t = tmpl.get(keyOf(line, m.fE).key);
          if (t) {
            const tj = t.split('\t')[0];
            if (tj !== EMPTY && !tj.includes('{')) {
              if (rest.startsWith(tj)) rest = rest.slice(tj.length);
              else if (rest.endsWith(tj)) rest = rest.slice(0, rest.length - tj.length);
            }
            return;
          }
          if (lineUse.get(line) === 1 || lineUse.get(line) === bare.get(line)) empties.push(line);
        });
        if (!canPut(m.el[h], m.fE, m.ih)) {
          // 日本語の文を出す行に、ほかの効果の文の日本語がもうある時: その日本語を差し引いた残り(できない時は、行と同じ数の文に分けた物)を、
          // 日本語の無い行に出す。決まらない時は、中身が欠けないように、何も表示しない行を作らない
          const ht = tmpl.get(keyOf(m.el[h], m.fE, m.ih).key).split('\t')[0].replace(/\{(\d+):[^{}]*\}/g, '{$1}');
          const sent = rest.split('。').filter(Boolean);
          let parts = [];
          if (ht === rest) { empties.forEach((line) => putEmpty(line, m.fE)); continue; }
          if (ht !== EMPTY && rest.startsWith(ht)) parts = [rest.slice(ht.length)];
          else if (ht !== EMPTY && rest.endsWith(ht)) parts = [rest.slice(0, rest.length - ht.length)];
          else if (sent.length === m.el.length) parts = sent.filter((x, k) => empties.includes(m.el[k]));
          const ok = parts.length > 0 && parts.every((x, k) => x && empties[k] && [...slotIds(x)].every((i) => slotIds(empties[k]).has(i)));
          if (ok) empties.forEach((line, k) => (parts[k] ? putTemplate(line, parts[k], m.fE, m.fJ, m.ih) : putEmpty(line, m.fE)));
          continue;
        }
        putTemplate(m.el[h], rest, m.fE, m.fJ, m.ih);
        for (const line of empties) putEmpty(line, m.fE);
        // 日本語の文に入っている英語の行(何も表示しない行)が、すぐ下に続く時は、つないだ1行の形も入れる。
        // PoB は、ゲームで複数の行の文を1行で書くことがあるため(例: 不可能な逃避の「Passive Skills in radius of 〇〇 can be allocated without being connected to your tree」)
        let last = h;
        while (last + 1 < m.el.length && empties.includes(m.el[last + 1])) last += 1;
        if (last > h) putTemplate(m.el.slice(h, last + 1).join(' '), rest, m.fE, m.fJ, m.ih);
      }

      // マジックアイテムの接頭・接尾の名前(鍵の頭 f: フラスコ、i: そのほか、POE1 の t: チンキ、g: グラフト。p: 接頭、s: 接尾)
      const DOMAIN = { flask: 'f', item: 'i', crafted: 'i', abyss_jewel: 'i', misc: 'i', affliction_jewel: 'i' };
      if (GAME !== 'poe2') Object.assign(DOMAIN, { tincture: 't', brequel_graft: 'g' });
      // POE1 の、ほかの種類の物の名前(上の種類に無い名前だけを、i に足す)
      const REST = GAME === 'poe2' ? [] : ['jewel', 'affliction_charm', 'delve', 'unveiled', 'veiled', 'mercenary'];
      const affixes = new Map();
      for (const rest of [false, true]) {
        for (const [id, m] of Object.entries(moE)) {
          const j = moJ[id];
          if (!m || !j || (m.generation_type !== 'prefix' && m.generation_type !== 'suffix')) continue;
          const g = rest ? (REST.includes(m.domain) ? 'i' : null) : DOMAIN[m.domain];
          if (!g || typeof m.name !== 'string' || typeof j.name !== 'string') continue;
          const e = m.name.trim();
          const jn = j.name.trim();
          if (!e || !jn || e === jn || /[\t\n]/.test(e + jn)) continue;
          const k = g + (m.generation_type === 'prefix' ? 'p' : 's') + '\t' + e;
          if (!affixes.has(k)) affixes.set(k, jn);
        }
      }
      // フレーバーテキスト(英語の行 → 日本語の行。日本語の行が少ない時は、余った英語の行を空にする。多い時は、最後の英語の行にまとめる)
      const flavour = new Map();
      for (const [id, en] of Object.entries(flE)) {
        const ja = flJ[id];
        if (typeof en !== 'string' || typeof ja !== 'string' || !ja.trim() || /^\W*WIP\W*$/i.test(ja)) continue;
        // 「<default>{…}」は、別の色で表示する文の印。英語に無い時は、日本語の文からも除く
        const marks = /<\w+>\{([^{}]*)\}/g;
        const el = (/\[[A-Z]+\]/.test(en) ? en : strip(en)).replace(marks, '$1').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        const jl = (/\[[A-Z]+\]/.test(en) ? ja : strip(ja)).replace(marks, /<\w+>\{/.test(en) ? '$1' : '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        el.forEach((line, i) => {
          // 効果の文と同じ英語の行(「Cannot be Stunned」など)は、効果の文の日本語を使う
          if (!line || /\t/.test(line) || flavour.has(line) || tmpl.has(line)) return;
          let v = i < jl.length ? jl[i] : '';
          if (i === el.length - 1 && jl.length > el.length) v = jl.slice(i).join('');
          if (/\t/.test(v)) return;
          flavour.set(line, v);
        });
      }
      // ベースアイテムの英語の名前(マジックアイテムの名前を組み立てる時と、レアアイテムの「名前, ベース」で使う)
      const baseSet = new Set();
      for (const k of Object.keys(biE)) {
        const e = typeof biE[k].name === 'string' ? strip(biE[k].name).trim() : '';
        if (e && names.has(e)) baseSet.add(e).add(fold(e));
      }

      const NT = [...names].map(([e, j]) => e + '\t' + j).join('\n') + '\n';
      const TT = [...tmpl, ...moreT].map(([k, v]) => k + '\t' + v).join('\n') + '\n';
      const AT = [...affixes].map(([k, v]) => k + '\t' + v).join('\n') + '\n';
      const FT = [...flavour].map(([k, v]) => k + '\t' + v).join('\n') + '\n';
      const BT = [...baseSet].join('\n') + '\n';
      const KT = [...named].map(([k, v]) => k + '\t' + v).join('\n') + '\n';
      const VT = [...slotRows.values()].join('\n') + '\n';
      const L = '==========';
      const block = (n, t) => 'local ' + n + ' = [' + L + '[\n' + t + ']' + L + ']\n';
      let tables = block('N', NT) + block('T', TT) + block('A', AT) + block('F', FT) + block('B', BT) + block('K', KT) + block('V', VT);
      // D: スキルの番号(「,」で区切った並び)と、説明の文の日本語。R: レアアイテムの名前の言葉(1: 前の言葉、2: 後ろの言葉)
      if (src.desc.length) tables += block('D', src.desc.map((r) => r.join('\t')).join('\n') + '\n');
      if (src.rare.length) tables += block('R', src.rare.map((r) => r[0] + '\t' + fold(r[1]) + '\t' + r[2]).join('\n') + '\n');
      // Q: 同じ英語の名前が、種類によって違う日本語になる物(N: ツリーのノード、A: 場所、M: モンスター、G: ジェムのタグ)
      const own = new Map();
      const uiEn = new Set(UI_ROWS.map((c) => c[0]));
      for (const [g, e0, j0] of src.own) {
        const e = strip(e0).trim();
        const j = strip(j0).trim();
        if (e && j && e !== j && !/[\t\n]/.test(e + j) && !own.has(g + '\t' + e)) own.set(g + '\t' + e, j);
      }
      const ownRows = [...own].filter(([k, j]) => names.get(k.slice(2)) !== j || uiEn.has(k.slice(2)));
      if (ownRows.length) tables += block('Q', ownRows.map((r) => r.join('\t')).join('\n') + '\n');
      return { tables, partial: src.partial, counts: { desc: src.desc.length, rare: src.rare.length, names: names.size, templates: tmpl.size, named: named.size, slotNames: slotRows.size, affixes: affixes.size, flavour: flavour.size, bases: baseSet.size, chars: tables.length } };
    }
    // 対応表(保存する物)と、置き換えの Lua(スクリプトの中の物)を合わせる。
    // ホイールの設定をまだ入れていない時は、JBC_SCROLL_DEFAULT を入れる(ページの側で決めて渡す)
    // どのゲームの PoB かを JBC_GAME で Lua に知らせる(ゲームごとに違う所で使う)
    const makeHook = (tables) => 'do\nJBC_GAME = "' + GAME + '"\n' + (opts && opts.scrollDefault ? 'JBC_SCROLL_DEFAULT = true\n' : '') + tables + 'local U = [==========[\n' + UI_LUA + ']==========]\n' + LUA_BODY + '\nend\n';

    async function readCache() {
      try {
        const c = await caches.open(CACHE_NAME);
        const m = await c.match(KEY_META);
        const t = await c.match(KEY_TABLES);
        if (!m || !t) return null;
        return { meta: await m.json(), tables: await t.text() };
      } catch (e) {
        return null;
      }
    }
    async function writeMeta(meta) {
      try {
        const c = await caches.open(CACHE_NAME);
        await c.put(KEY_META, new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
      } catch (e) {
        say({ warn: 'cache: ' + e.message });
      }
    }
    async function writeTables(tables) {
      try {
        const c = await caches.open(CACHE_NAME);
        await c.put(KEY_TABLES, new Response(tables, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }));
      } catch (e) {
        say({ warn: 'cache: ' + e.message });
      }
    }
    async function latestSha(api) {
      const r = await origFetch(api, { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error('GitHub API ' + r.status);
      const list = await r.json();
      const sha = list && list[0] && list[0].sha;
      if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Error('no commit');
      return sha;
    }
    // 公式データの今の場所。key は、更新があったかを比べるための印(2つを空白でつなぐ。POE1 は RePoE と dat-export の表の sha、
    // POE2 は「dat-export の表の sha」と「効果の文のファイル」)
    async function latest() {
      const none = (e) => { say({ warn: 'update check: ' + e.message }); return null; };
      if (GAME !== 'poe2') {
        const [sha, dat1] = await Promise.all([latestSha(COMMIT_API), latestSha(DAT_API).catch(none)]);
        return { key: sha + ' ' + (dat1 || ''), ref: sha, dat: dat1 };
      }
      const [dat, gp] = await Promise.all([latestSha(DAT_API).catch(none), goPobFiles().catch(none)]);
      if (!dat && !gp) throw new Error('no data');
      return { key: (dat || '') + ' ' + (gp ? gp.jp : ''), dat, gp };
    }
    // 保存してある対応表のデータと同じか(確かめられなかった所は、同じと見なす)
    const sameData = (a, b) => {
      const x = String(a || '').split(' ');
      const y = String(b || '').split(' ');
      return x.length === y.length && x.every((v, i) => v === y[i] || !v);
    };

    // 対応表を入れた Lua を返す(保存してある物を使い、24時間に1回だけ公式データの更新を確かめる)
    async function getHook() {
      const cached = await readCache();
      const usable = !!(cached && cached.meta && cached.meta.tableVersion === TABLE_VERSION);
      const due = !usable || Date.now() - (cached.meta.checkedAt || 0) > CHECK_HOURS * 3600 * 1000;
      if (usable && !due) {
        say({ hook: 'cache', sha: cached.meta.sha });
        return makeHook(cached.tables);
      }
      let up = null;
      try {
        up = await latest();
      } catch (e) {
        say({ warn: 'update check: ' + e.message });
      }
      if (usable && (!up || sameData(up.key, cached.meta.sha))) {
        await writeMeta(Object.assign({}, cached.meta, { checkedAt: Date.now() }));
        say({ hook: 'cache (checked)', sha: cached.meta.sha });
        return makeHook(cached.tables);
      }
      try {
        const t0 = Date.now();
        say({ step: 'downloading', ref: up ? up.key : 'latest' });
        const built = await buildTables(up || { ref: 'master' });
        // 取れなかったデータがある時は、前の対応表(全部そろった物)を使う。前の物が無い時は、取れた分だけで表示し、次に開いた時に取り直す
        if (built.partial && usable) {
          say({ hook: 'cache (partial)', sha: cached.meta.sha });
          return makeHook(cached.tables);
        }
        await writeTables(built.tables);
        await writeMeta({ tableVersion: TABLE_VERSION, sha: built.partial || !up ? '' : up.key, checkedAt: built.partial ? 0 : Date.now(), builtAt: Date.now(), counts: built.counts });
        say({ hook: 'built', counts: built.counts, partial: !!built.partial, ms: Date.now() - t0 });
        return makeHook(built.tables);
      } catch (e) {
        say({ error: 'build: ' + e.message });
        if (usable) return makeHook(cached.tables);
        throw e;
      }
    }

    // root.zip の中の Launch.lua の1行目の次に、Lua を入れる(Launch.lua は圧縮しない形で、中央ディレクトリの前に置き直す)
    const CRC_T = (() => {
      const t = new Uint32Array(256);
      for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
        t[n] = c >>> 0;
      }
      return t;
    })();
    const crc32 = (u8) => {
      let c = 0xFFFFFFFF;
      for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    };
    // patches: [{ label, required, test(名前), apply(元の文) → 新しい文 }]。書き換えたファイルは、圧縮しない形で中央ディレクトリの前に置き直す
    async function patchRootZip(buf, patches) {
      const u8 = new Uint8Array(buf);
      const dv = new DataView(buf);
      let eocd = -1;
      for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
        if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
      }
      if (eocd < 0) throw new Error('EOCD not found');
      const total = dv.getUint16(eocd + 10, true);
      const cdOff = dv.getUint32(eocd + 16, true);
      if (cdOff === 0xffffffff || total === 0xffff) throw new Error('zip64');
      const dec = new TextDecoder();
      const entries = [];
      let p = cdOff;
      for (let n = 0; n < total; n++) {
        if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('bad central directory');
        const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true);
        const name = dec.decode(u8.subarray(p + 46, p + 46 + nl));
        entries.push({ p, len: 46 + nl + xl + cl, name, nl });
        p += 46 + nl + xl + cl;
      }
      const added = [];
      const changed = new Map();
      const done = [];
      let addOff = cdOff;
      for (const pt of patches) {
        const e = entries.find((x) => pt.test(x.name));
        if (!e) {
          if (pt.required) throw new Error(pt.label + ' not found');
          continue;
        }
        const tp = e.p;
        const method = dv.getUint16(tp + 10, true);
        const cs = dv.getUint32(tp + 20, true);
        const lho = dv.getUint32(tp + 42, true);
        const ds = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
        const comp = u8.slice(ds, ds + cs);
        let orig;
        if (method === 0) orig = comp;
        else if (method === 8) orig = new Uint8Array(await new Response(new Blob([comp]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
        else throw new Error('method ' + method);
        const ot = new TextDecoder().decode(orig);
        const nt = pt.apply(ot);
        if (typeof nt !== 'string' || nt === ot) {
          if (pt.required) throw new Error(pt.label + ' not changed');
          continue;
        }
        const data = new TextEncoder().encode(nt);
        const crc = crc32(data);
        const nameBytes = u8.slice(tp + 46, tp + 46 + e.nl);
        const flags = dv.getUint16(tp + 8, true) & ~0x0008;
        const lh = new Uint8Array(30 + nameBytes.length);
        const l = new DataView(lh.buffer);
        l.setUint32(0, 0x04034b50, true);
        l.setUint16(4, 20, true);
        l.setUint16(6, flags, true);
        l.setUint16(8, 0, true);
        l.setUint16(10, dv.getUint16(tp + 12, true), true);
        l.setUint16(12, dv.getUint16(tp + 14, true), true);
        l.setUint32(14, crc, true);
        l.setUint32(18, data.length, true);
        l.setUint32(22, data.length, true);
        l.setUint16(26, nameBytes.length, true);
        l.setUint16(28, 0, true);
        lh.set(nameBytes, 30);
        changed.set(e, { crc, size: data.length, off: addOff, flags });
        added.push(lh, data);
        addOff += lh.length + data.length;
        done.push(pt.label);
      }
      const cdParts = entries.map((e) => {
        const b = u8.slice(e.p, e.p + e.len);
        const c = changed.get(e);
        if (c) {
          const d = new DataView(b.buffer);
          d.setUint16(8, c.flags, true);
          d.setUint16(10, 0, true);
          d.setUint32(16, c.crc, true);
          d.setUint32(20, c.size, true);
          d.setUint32(24, c.size, true);
          d.setUint32(42, c.off, true);
        }
        return b;
      });
      const cdSize = cdParts.reduce((a, b) => a + b.length, 0);
      const eo = u8.slice(eocd);
      const ed = new DataView(eo.buffer);
      ed.setUint32(12, cdSize, true);
      ed.setUint32(16, addOff, true);
      return { buf: await new Blob([u8.subarray(0, cdOff), ...added, ...cdParts, eo]).arrayBuffer(), done };
    }
    // PoB の入力欄と検索を、日本語に対応させる書き換え。PoB の Version が変わって同じ文が無い所は、書き換えない。
    // 文の中の \\128 などは、Lua の文字の書き方(バイトの番号)。
    const once = (text, find, rep) => (text.includes(find) ? text.replace(find, () => rep) : text);
    const BYTE_CONT = (pos) => '(self.buf:byte(' + pos + ') or 0) >= 128 and (self.buf:byte(' + pos + ') or 0) < 192';
    // Items 画面のホイールで、縦と横のどちらに回すかを決める所(2か所)
    const WHEEL_FIND = 'if self.controls.scrollBarV:IsMouseOver() or not self.controls.scrollBarH:IsShown() then';
    const WHEEL_REP = 'if (JBC_ItemsWheelV or function(_, v) return v end)(self, self.controls.scrollBarV:IsMouseOver() or not self.controls.scrollBarH:IsShown()) then';
    const PATCHES = {
      // ジェムの選択: 日本語の名前とも比べる。入力欄で日本語の文字を消さない。
      // ジェムの欄を右クリックした時は、ジェムの一覧を開き(PoB の元の動き)、日本語入力の欄も開く(ほかの入力欄と同じ)
      gem: [
        ['((" "..gemData.name:lower()):match(pattern))',
          '((" "..gemData.name:lower()):match(pattern) or (JBC_JaName and (" "..JBC_JaName(gemData.name)):match(pattern)))'],
        ['"^ %a\':-"', '"^ %a\':%-\\128-\\255"'],
        ['elseif key == "RETURN" or key == "RIGHTBUTTON" then',
          'elseif key == "RETURN" or key == "RIGHTBUTTON" then\n\t\tif key == "RIGHTBUTTON" and JBC_RightClickJa and self:IsMouseOver() then JBC_RightClickJa(self) end'],
      ],
      // 入力欄: 貼り付けた日本語を「?」にしない。右クリックは、貼り付けの代わりに日本語入力の欄を開く(貼り付けは、その欄の中で Ctrl+V キー)。
      // 入力欄を選んでいる時に、ほかの所を右クリックした時は、入力欄の選択を外して、右クリックした物に渡す(左クリックと同じ。
      // 検索した後に、ユニークの名前の右クリックで装備する時や、別の入力欄を右クリックした時のため)
      edit: [
        ['text = text:gsub("[\\128-\\255]","?")', '-- (Japanese Build Checker) 貼り付けた日本語を残す'],
        ['elseif key == "v" and ctrl or key == "RIGHTBUTTON" and self.Object:IsMouseOver() then',
          'elseif key == "RIGHTBUTTON" and JBC_RightClickJa and not self.Object:IsMouseOver() then\n\t\treturn\n'
          + '\telseif key == "v" and ctrl or key == "RIGHTBUTTON" and self.Object:IsMouseOver() and not (JBC_RightClickJa and JBC_RightClickJa(self)) then'],
        // POE2 の PoB(同じ所に「and not self.disableRightClickPaste」が付く)。POE2 の PoB は、メモの欄の右クリックの貼り付けを
        // 止めている(disableRightClickPaste)が、右クリックのメニューは、その欄でも出す(貼り付けは、メニューで選んだ時だけ)
        ['elseif key == "v" and ctrl or key == "RIGHTBUTTON" and self.Object:IsMouseOver() and not self.disableRightClickPaste then',
          'elseif key == "RIGHTBUTTON" and JBC_RightClickJa and not self.Object:IsMouseOver() then\n\t\treturn\n'
          + '\telseif key == "RIGHTBUTTON" and JBC_RightClickJa and JBC_RightClickJa(self) then\n'
          + '\t\t-- (Japanese Build Checker) 右クリックのメニューを出した\n'
          + '\telseif key == "v" and ctrl or key == "RIGHTBUTTON" and self.Object:IsMouseOver() and not self.disableRightClickPaste then'],
      ],
      // ユニークの DB: ファウルボーンのモッドの行の、つなぐ前の2つを残す
      itemDb: [
        ['searchLine = searchLine .. table.concat(newMod, " "):lower()',
          'searchLine = searchLine .. table.concat(newMod, " "):lower(); if JBC_Parts then JBC_Parts[searchLine] = { line.line:lower(), table.concat(newMod, "\\n"):lower() } end'],
      ],
      // 選択の一覧の検索: 日本語で探した時は、日本語の表示の文と比べる。Backspace キーで日本語の1文字を消す
      searchHost: [
        ['local searchInfo = { ranges = {}, matches = true }',
          'local jbcValue = JBC_SearchValue and JBC_SearchValue(value, searchWords)\n\tif jbcValue then value = jbcValue end\n\tlocal searchInfo = { ranges = {}, matches = true, jbc = jbcValue and true or nil }'],
        ['self.searchTerm = self.searchTerm:sub(1, -2)', 'self.searchTerm = (self.searchTerm:gsub("[^\\128-\\191][\\128-\\191]*$", ""))'],
      ],
      // 選択の一覧の検索で、一致した所の色を、日本語の表示の文に合わせて付ける
      dropDown: [
        // 選んでいる物の文字が欄に入らない時は、字を小さくする(JBC_SelLabel。例: 「マーシャルアーティスト」)
        ['DrawString(0, 0, "LEFT", lineHeight, "VAR", selLabel or "")', 'JBC_SelLabel(selLabel or "", width - height, lineHeight)'],
        ['local strippedLabel = StripEscapes(label)',
          'local strippedLabel = StripEscapes(label)\n\t\tif searchInfo.jbc and JBC_SearchValue then strippedLabel = JBC_SearchValue(strippedLabel) or strippedLabel end'],
        // POE2 の PoB(色を付ける時に、label をそのまま使う)
        ['SetDrawColor(1, 1, 0, 0.2)\n\t\tfor _, range in ipairs(searchInfo.ranges) do',
          'SetDrawColor(1, 1, 0, 0.2)\n\t\tif searchInfo.jbc and JBC_SearchValue then label = JBC_SearchValue(label) or label end\n\t\tfor _, range in ipairs(searchInfo.ranges) do'],
      ],
      // Items 画面: 一覧を「今の装備」の下に並べ、縦に回せる長さを、一番下の一覧の下までにする
      itemsTab: [
        // アイテムの窓の入手元の文(JBC_ItemSource)
        ['function ItemsTabClass:FormatItemSource(text)\n', 'function ItemsTabClass:FormatItemSource(text)\n\ttext = JBC_ItemSource(text)\n'],
        ['colorCodes.SOURCE.."Source: "..self:FormatItemSource(item.source)', 'colorCodes.SOURCE.."入手元: "..self:FormatItemSource(item.source)'],
        ['return "Anoint " .. node.dn', 'return "Anoint " .. JBC_OwnName("N", node.dn)'],
        ['return "Remove "..curAnoints[self.anointEnchantSlot]', 'return "Remove "..JBC_OwnName("N", curAnoints[self.anointEnchantSlot])'],
        // クラスタージュエルの窓のノードの名前(2か所)
        ['colorCodes.MAGIC .. node.dn, "FONTIN SC"', 'colorCodes.MAGIC .. JBC_OwnName("N", node.dn), "FONTIN SC"'],
        ['colorCodes.MAGIC .. node.dn, "FONTIN SC"', 'colorCodes.MAGIC .. JBC_OwnName("N", node.dn), "FONTIN SC"'],
        // 表示した装備を閉じるボタン(幅 60)は、「Cancel」の日本語「キャンセル」が入らないので、働きどおりの「Close」(閉じる)にする
        ['{8, 0, 60, 20}, "Cancel", function()\n\t\tself:SetDisplayItem()', '{8, 0, 60, 20}, "Close", function()\n\t\tself:SetDisplayItem()'],
        ['local maxY = select(2, self.lastSlot:GetPos()) + 24',
          'local maxY = (JBC_ItemsMaxY and JBC_ItemsMaxY(self)) or (select(2, self.lastSlot:GetPos()) + 24)'],
        ['self.anchorDisplayItem:SetAnchor("TOPLEFT", main.portraitMode and self.controls.setManage or self.controls.itemList, "TOPRIGHT", 20, main.portraitMode and 0)',
          'self.anchorDisplayItem:SetAnchor("TOPLEFT", main.portraitMode and self.controls.setManage or self.controls.itemList, "TOPRIGHT", 20, main.portraitMode and 0)\n\tif JBC_ItemsLayout then JBC_ItemsLayout(self) end'],
        // 回し方(2026-12-01 ユーザー): 左の列は縦にだけ、右側の窓は横にだけ回す(JBC_ItemsScroll)。
        // PoB の回し方の長さの計算と、装備を表示した時に右の端へ回す動きは、こちらで回す時(jbcScrollOn)は使わない
        ['self.controls.scrollBarV:SetContentDimension(contentHeight, viewPort.height - (h and 20 or 0))',
          'if not self.jbcScrollOn then self.controls.scrollBarV:SetContentDimension(contentHeight, viewPort.height - (h and 20 or 0)) end'],
        ['self.controls.scrollBarH:SetContentDimension(contentWidth, viewPort.width - (v and 20 or 0))',
          'if not self.jbcScrollOn then self.controls.scrollBarH:SetContentDimension(contentWidth, viewPort.width - (v and 20 or 0)) end'],
        ['if self.snapHScroll == "RIGHT" then',
          'if self.jbcScrollOn then\n\t\t\tself.snapHScroll = nil\n\t\telseif self.snapHScroll == "RIGHT" then'],
        // 左の列を横に動かすのは、窓が画面の右に入らない時に、窓を出した元の物ごと左へずらす時だけ
        ['self.x = self.x - self.controls.scrollBarH.offset',
          'self.x = self.x - ((JBC_ItemsScroll and JBC_ItemsScroll(self, viewPort)) or self.controls.scrollBarH.offset)'],
        // ホイール: 細いスクロールバーから左は縦、右は横(一覧などを選んだままの時も、マウスの下の物を回す)
        ['self:ProcessControlsInput(inputEvents, viewPort)',
          'if JBC_ItemsWheelFirst then JBC_ItemsWheelFirst(self, inputEvents) end\n\tself:ProcessControlsInput(inputEvents, viewPort)'],
        [WHEEL_FIND, WHEEL_REP],
        [WHEEL_FIND, WHEEL_REP],
        // 表示した装備の窓と、装備した時の効果の窓を分けて、右側の範囲の中に横に並べる
        ['self.displayItemTooltip:Draw(x, y, nil, nil, viewPort)',
          'if JBC_DrawDisplay then JBC_DrawDisplay(self, x, y, viewPort) else self.displayItemTooltip:Draw(x, y, nil, nil, viewPort) end'],
        // 貼り付けた装備の文: ゲームの日本語画面でコピーした文は英語に直してから読み込み、読み込めない時は知らせる(JBC_PasteItem)。
        // 入力欄(検索など)を選んでいる時は、装備の文として読まずに、入力欄に渡す
        // (pob.cool では貼り付けた文を1回しか読めないので、ここで読むと、入力欄に文が入らないため)
        ['if event.key == "v" and IsKeyDown("CTRL") then\n\t\t\t\tlocal newItem = Paste()\n\t\t\t\tif newItem then\n\t\t\t\t\tself:CreateDisplayItemFromRaw(newItem, true)',
          'if event.key == "v" and IsKeyDown("CTRL") and not (JBC_PasteToEdit and JBC_PasteToEdit(self)) then\n\t\t\t\tlocal newItem = Paste()\n\t\t\t\tif newItem then\n\t\t\t\t\tif JBC_PasteItem then JBC_PasteItem(self, newItem) else self:CreateDisplayItemFromRaw(newItem, true) end'],
      ],
      // 一覧にマウスを乗せた時の窓は、一覧の幅の外に出す(一覧の行に重ねない)。窓を出した元の一覧を JBC_TipSource で知らせる
      listControl: [
        ['self.tooltip:Draw(ttX, ttY, ttWidth, rowHeight, viewPort)',
          'JBC_TipSource = self.Object or self\n\t\tself.tooltip:Draw(x, ttY, width, rowHeight, viewPort)\n\t\tJBC_TipSource = nil'],
      ],
      // ツリーの窓(案A): ノードと反対側の上の端に出す
      treeView: [
        ['local ttY = m_floor(scrY - size)',
          'local ttY = m_floor(scrY - size)\n\t\t\tif JBC_TreeTipPos then ttX, ttY, nodeX, nodeY = JBC_TreeTipPos(scrX, scrY, size, totalWidth, totalHeight, viewPort) end'],
        // ノードの名前は、ツリーのノードの名前で表示する(JBC_OwnName。POE1 の PoB には2か所ある)
        ['local nodeName = node.dn', 'local nodeName = JBC_OwnName("N", node.dn)'],
        ['nodeName = "^xF8E6CA" .. node.dn', 'nodeName = "^xF8E6CA" .. nodeName'],
        ['local nodeName = node.dn', 'local nodeName = JBC_OwnName("N", node.dn)'],
        ['nodeName = "^xF8E6CA" .. node.dn', 'nodeName = "^xF8E6CA" .. nodeName'],
      ],
    };
    // マウスを乗せた時の窓: 左右に入らない時も、マウスを乗せた所に重ねない(2つの所を両方書き換えられる時だけ書き換える)
    const TIP_FLIP = /if ttX \+ ttW > viewPort\.x \+ viewPort\.width then\s+ttX = m_max\(viewPort\.x, x - 5 - ttW\)\s+if ttX \+ ttW > x then\s+ttY = ttY \+ h\s+end\s+end/;
    const TIP_SHIFT = /if columns > 1 and isHoverToolTip and totalDrawWidth \+ ttX >= viewPort\.x \+ viewPort\.width then\s+local newX = m_max\(viewPort\.x, viewPort\.x \+ viewPort\.width - totalDrawWidth\)/;
    // 窓を描き終わった所: 描いた場所を覚える(表示した装備の右クリックで使う)
    const TIP_END = /(\n\treturn ttW, ttH\r?\nend)/;
    // 窓に文を足す所: 複数の行の文は、行に分ける前に、JBC_TipText で全部を1つの文として日本語にする
    const TIP_ADD = /(function TooltipClass:AddLine\(size, text[^\n]*\)\r?\n\tif text then\r?\n)/;
    const patchTooltip = (ot) => {
      if (!TIP_FLIP.test(ot) || !TIP_SHIFT.test(ot)) return ot;
      return ot.replace(TIP_ADD, (m) => m + '\t\tif JBC_TipSkip and JBC_TipSkip(text) then return end\n\t\ttext = JBC_TipText and JBC_TipText(text) or text\n').replace(TIP_FLIP, () => '-- (Japanese Build Checker) 左右は、列の数が決まった後で決める')
        .replace(TIP_SHIFT, () => 'local jbcNX = isHoverToolTip and JBC_HoverTipX and JBC_HoverTipX(x, w, ttX, totalDrawWidth, viewPort, y, h, self)\n'
          + '\tif jbcNX and jbcNX ~= ttX then\n\t\tlocal newX = jbcNX')
        .replace(TIP_END, (m) => '\n\tself.jbcRect = { ttX, ttY, totalDrawWidth, maxColumnHeight }' + m);
    };
    // マウスの位置を読む所: Items 画面を左へずらした時に、マウスが元の物の上にあることにする(JBC_HoldCursor)
    const CURSOR_FIND = 'local cursorX, cursorY = GetCursorPos()';
    // (PoB の部品は、親の部品の処理の中では self が別の入れ物(proxy)になるので、self.Object で部品そのものを渡す)
    const CURSOR_REP = 'local cursorX, cursorY = GetCursorPos(); if JBC_HoldCursor then cursorX, cursorY = JBC_HoldCursor(self and self.Object or self, cursorX, cursorY) end';
    const holdCursor = (t) => t.split(CURSOR_FIND).join(CURSOR_REP);
    // 部品(ボタン・▼の欄など)の窓: 窓を出した元の部品を JBC_TipSource で知らせる
    const TIPHOST_FIND = 'self.tooltip:Draw(x, y, width, height, viewPort)';
    const TIPHOST_REP = 'JBC_TipSource = self and self.Object or self; self.tooltip:Draw(x, y, width, height, viewPort); JBC_TipSource = nil';
    const applyAll = (ot, list) => list.reduce((t, [f, r]) => once(t, f, r), ot);
    // ツリーのノードの効果の文を、1行ずつ窓に足す所(JBC_SdLines)
    const sdLines = (t) => t.replace(/for (i, line|_, stat) in ipairs\((mNode\.sd|node\.sd)\) do/g, 'for $1 in ipairs(JBC_SdLines($2)) do')
      .split('for _, line in ipairs(effectData.sd) do').join('for _, line in ipairs(JBC_SdLines(effectData.sd)) do');
    // 入力欄の Backspace キーと Delete キーで、日本語の1文字(UTF-8 の数バイト)をまとめて消す
    const EDIT_BACK = /(elseif key == "BACK" then[\s\S]{0,300}?local len = 1[^\n]*\n)/;
    const EDIT_DEL = /(elseif key == "DELETE" then[\s\S]{0,300}?local len = 1[^\n]*\n)/;
    const EDIT_BACK_ADD = '\t\t\t\twhile self.caret - len > 1 and ' + BYTE_CONT('self.caret - len') + ' do len = len + 1 end\n';
    const EDIT_DEL_ADD = '\t\t\t\twhile self.caret + len <= #self.buf and ' + BYTE_CONT('self.caret + len') + ' do len = len + 1 end\n';
    // 入力欄の文字(利用者が入力した文字。ビルドの名前・メモ・検索の文字など)は、日本語に置き換えずに、入力したとおりに表示する(ファイルの終わりに足す)。
    // ジェムの欄(GemSelectControl)は、一覧から選んだジェムの名前なので、入力中の時だけそのまま表示する
    const EDIT_TAIL = '\n-- (Japanese Build Checker) 入力欄の文字は、日本語に置き換えずに表示する\n'
      + 'if type(EditClass) == "table" and type(rawget(EditClass, "Draw")) == "function" then\n'
      + '\tlocal jbcEditDraw = EditClass.Draw\n'
      + '\tEditClass.Draw = function(self, ...)\n'
      + '\t\tJBC_RawBuf = (self.hasFocus or (self.Object or self)._className ~= "GemSelectControl") and self.buf or nil\n'
      + '\t\tif self.hasFocus and JBC_EditFocusSeen then JBC_EditFocusSeen() end\n'
      + '\t\tlocal ok, err = pcall(jbcEditDraw, self, ...)\n'
      + '\t\tJBC_RawBuf = nil\n'
      + '\t\tif not ok then error(err, 0) end\n'
      + '\tend\n'
      + 'end\n';
    const classFile = (name) => (n) => new RegExp('(^|/)Classes/' + name + '\\.lua$').test(n);
    // 条件設定の値で計算する所(ConfigTab.lua の BuildModList)。隠れ家想定の時は、JBC_HideoutInput が値を一部置き換えた物を使う
    const CONFIG_INPUT_FIND = 'local input = self.configSets[self.activeConfigSetId].input\n\tlocal placeholder = self.configSets[self.activeConfigSetId].placeholder\n\tself:UpdateLevel()';
    const CONFIG_INPUT_REP = 'local input = JBC_HideoutInput and JBC_HideoutInput(self.configSets[self.activeConfigSetId].input) or self.configSets[self.activeConfigSetId].input\n\tlocal placeholder = self.configSets[self.activeConfigSetId].placeholder\n\tself:UpdateLevel()';
    // 装備の文を整える所(sanitiseText)は、英語以外の文字を「?」にし、その前に1バイトの置き換え(Windows-1252 の文字)もするので、
    // 日本語の文字が壊れる。正しい UTF-8 の文の時は、UTF-8 の記号の置き換えだけをして、ほかの文字は残す(ファイルの終わりに足す)
    const SANITISE_TAIL = String.raw`
-- (Japanese Build Checker) 装備の文の日本語(UTF-8 の文字)を「?」にしない(JBC_KeepUtf8 の時の、正しい UTF-8 の文だけ。ほかは元のまま)
if type(sanitiseText) == "function" then
	local jbcSanitise = sanitiseText
	local function jbcUtf8(s)
		local i, n = 1, #s
		while i <= n do
			local c = s:byte(i)
			local k = (c < 128 and 0) or (c >= 194 and c <= 223 and 1) or (c >= 224 and c <= 239 and 2) or (c >= 240 and c <= 244 and 3) or -1
			if k < 0 then return false end
			for j = 1, k do
				local d = s:byte(i + j)
				if not d or d < 128 or d > 191 then return false end
			end
			i = i + k + 1
		end
		return true
	end
	sanitiseText = function(text)
		if JBC_KeepUtf8 and type(text) == "string" and text:find("[\128-\255]") and jbcUtf8(text) then
			return (text:gsub("%b<>", "")
				:gsub("\226\128[\144-\149]", "-")
				:gsub("\226\128\139", "")
				:gsub("\226\136\146", "-")
				:gsub("\195\164", "a")
				:gsub("\195\182", "o"))
		end
		return jbcSanitise(text)
	end
end
`;
    const patchCommon = (ot) => (/^function sanitiseText\(/m.test(ot) && !/(^|\n)\s*return\b[^\n]*\s*$/.test(ot) ? ot.replace(/\s*$/, '\n') + SANITISE_TAIL : ot);
    // タイムレスジュエルの征服者の名前を日本語にするため、PoB の表を Lua の全体から読める所に置く:
    // ModParser.lua の conquerorList(名前 → 番号・種類)と、PassiveSpec.lua の timelessJewelTypeByConqueror(種類 → ジュエルの種類の番号)。
    // PassiveSpec.lua の表は関数の中にあるので、文を読んで ModParser.lua の方に書き足す(PassiveSpec.lua は書き換えない)
    const CONQ_LIST = /\nlocal conquerorList = \{[\s\S]*?\n\}/;
    const TIMELESS_TYPES = /local timelessJewelTypeByConqueror = (\{[^{}]*\})/;
    // 計算画面の内訳の表と入手元の窓に出る、PoB の中の名前を日本語にする(JBC_VN・JBC_Note)
    PATCHES.calcBreakdown = [
      ['row.sourceName = node.dn', 'row.sourceName = JBC_OwnName("N", node.dn)'],
      ['row.sourceName = node.dn', 'row.sourceName = JBC_OwnName("N", node.dn)'],
      ['t_insert(lines, self:FormatModValue(total, modType) .. " " .. modName:gsub("(%l)(%u)","%1 %2"))',
        't_insert(lines, JBC_ModLine(self:FormatModValue(total, modType), modName) or (self:FormatModValue(total, modType) .. " " .. modName:gsub("(%l)(%u)","%1 %2")))'],
      ['row.name = self:FormatModName(row.mod.name)', 'row.name = JBC_VN("n", row.mod.name) or self:FormatModName(row.mod.name)'],
      ['t_insert(flagNames, name)', 't_insert(flagNames, JBC_VN("k", name) or name)'],
      ['row.tags = (row.tags and row.tags .. ", " or "") .. desc', 'row.tags = (row.tags and row.tags .. ", " or "") .. JBC_Note(desc)'],
      ['return "Modifier: "..self:FormatModName(value.mod.name)', 'return JBC_ModOf(value.mod.name) or "Modifier: "..self:FormatModName(value.mod.name)'],
    ];
    const makePatches = (hookLua) => {
      let timelessTypes = null;
      return [
      {
        label: 'PassiveSpec.lua', test: classFile('PassiveSpec'),
        apply: (ot) => {
          const m = ot.match(TIMELESS_TYPES);
          if (m) timelessTypes = m[1];
          return ot;
        },
      },
      {
        label: 'ModParser.lua', test: (n) => /(^|\/)Modules\/ModParser\.lua$/.test(n),
        apply: (ot) => (timelessTypes ? ot.replace(CONQ_LIST, (m) => m + '\nJBC_ConquerorList = conquerorList\nJBC_TimelessTypes = ' + timelessTypes) : ot),
      },
      {
        label: 'Launch.lua', required: true,
        test: (n) => /(^|\/)Launch\.lua$/.test(n),
        apply: (ot) => {
          if (!ot.startsWith('#')) return hookLua + ot;
          const k = ot.indexOf('\n');
          return ot.slice(0, k + 1) + hookLua + ot.slice(k + 1);
        },
      },
      { label: 'GemSelectControl.lua', test: classFile('GemSelectControl'), apply: (ot) => applyAll(ot, PATCHES.gem) },
      {
        label: 'EditControl.lua', test: classFile('EditControl'),
        apply: (ot) => {
          let t = applyAll(ot, PATCHES.edit);
          t = t.replace(EDIT_BACK, (m) => m + EDIT_BACK_ADD).replace(EDIT_DEL, (m) => m + EDIT_DEL_ADD);
          // ファイルの終わりが return の時に足すと、Lua の文の誤りになるので足さない
          if (/^local EditClass = newClass\("EditControl"/m.test(t) && !/(^|\n)\s*return\b[^\n]*\s*$/.test(t)) t = t.replace(/\s*$/, '\n') + EDIT_TAIL;
          return t;
        },
      },
      { label: 'ItemDBControl.lua', test: classFile('ItemDBControl'), apply: (ot) => applyAll(ot, PATCHES.itemDb) },
      { label: 'SearchHost.lua', test: classFile('SearchHost'), apply: (ot) => applyAll(ot, PATCHES.searchHost) },
      // 条件設定画面のマップのモッドの窓: 見出しのモッドの名前を、公式の日本語にする(JBC_MapMod)
      { label: 'ConfigOptions.lua', test: (n) => /(^|\/)Modules\/ConfigOptions\.lua$/.test(n), apply: (ot) => ot.split("tooltip:AddLine(14, '^7'..value.val)").join("tooltip:AddLine(14, '^7'..JBC_MapMod(value.val))") },
      { label: 'DropDownControl.lua', test: classFile('DropDownControl'), apply: (ot) => holdCursor(applyAll(ot, PATCHES.dropDown)) },
      { label: 'ItemsTab.lua', test: classFile('ItemsTab'), apply: (ot) => sdLines(applyAll(ot, PATCHES.itemsTab)) },
      // 装備の効果の行: キーストーンの名前を、同じ名前のサポートジェムと分ける(JBC_StatName)
      { label: 'ItemTools.lua', test: (n) => /(^|\/)Modules\/ItemTools\.lua$/.test(n), apply: (ot) => once(ot, 'return colorCode..line', 'return colorCode..JBC_StatName(line)') },
      // ジェムの窓の効果の文(JBC_DescLines)
      { label: 'GemTooltip.lua', test: classFile('GemTooltip'), apply: (ot) => ot.replace(/for (_|i), line in ipairs\(descriptions\) do/, 'for $1, line in ipairs(JBC_DescLines(descriptions, lineMap)) do') },
      { label: 'SkillsTab.lua', test: classFile('SkillsTab'), apply: (ot) => ot.replace(/for (_|i), line in ipairs\(descriptions\) do/, 'for $1, line in ipairs(JBC_DescLines(descriptions, lineMap)) do') },
      { label: 'ListControl.lua', test: classFile('ListControl'), apply: (ot) => holdCursor(applyAll(ot, PATCHES.listControl)) },
      { label: 'Tooltip.lua', test: classFile('Tooltip'), apply: patchTooltip },
      { label: 'PassiveTreeView.lua', test: classFile('PassiveTreeView'), apply: (ot) => sdLines(applyAll(ot, PATCHES.treeView)) },
      // 同じ英語のジェムなどと日本語が違う名前(ノード・場所・モンスター)を、その種類の名前で表示する(JBC_OwnName)
      { label: 'NotableDBControl.lua', test: classFile('NotableDBControl'), apply: (ot) => sdLines(ot.replace(/(return [^\n]*?)\.\.node\.dn(?=\r?\n)/g, '$1..JBC_OwnName("N", node.dn)')) },
      { label: 'PowerReportListControl.lua', test: classFile('PowerReportListControl'), apply: (ot) => once(once(ot, 'or column == 2 and report.name', 'or column == 2 and JBC_OwnName("N", report.name)'), 'for _, line in ipairs(node.sd) do', 'for _, line in ipairs(JBC_SdLines(node.sd)) do') },
      { label: 'CalcBreakdownControl.lua', test: classFile('CalcBreakdownControl'), apply: (ot) => applyAll(ot, PATCHES.calcBreakdown) },
      {
        // POE2 の上の帯: アセンダンシーの欄を、一番長い名前(マーシャルアーティストなど)が入る幅にする。広げた分は、右のロードアウトの欄から取る
        label: 'Build.lua', test: (n) => /(^|\/)Modules\/Build\.lua$/.test(n),
        apply: (ot) => applyAll(ot, [
          ['self.controls.ascendDrop = new("DropDownControl", {"LEFT",self.controls.classDrop,"RIGHT"}, {8, 0, 120, 20}', 'self.controls.ascendDrop = new("DropDownControl", {"LEFT",self.controls.classDrop,"RIGHT"}, {8, 0, 160, 20}'],
          ['self.controls.buildLoadouts = new("DropDownControl", {"LEFT",self.controls.ascendDrop,"RIGHT"}, {8, 0, 190, 20}', 'self.controls.buildLoadouts = new("DropDownControl", {"LEFT",self.controls.ascendDrop,"RIGHT"}, {8, 0, 150, 20}'],
        ]),
      },
      {
        label: 'MinionListControl.lua', test: classFile('MinionListControl'),
        apply: (ot) => applyAll(ot, [
          ['return minion.name', 'return JBC_OwnName("M", minion.name)'],
          ['"^7"..minion.name', '"^7"..JBC_OwnName("M", minion.name)'],
          ['local mainText, bracket = location:match("^(.-)%s*(%b())%s*$")', 'local mainText, bracket = location:match("^(.-)%s*(%b())%s*$")\n\t\t\t\tmainText = mainText and JBC_OwnName("A", mainText)'],
          ['return spawnLocation', 'return JBC_OwnName("A", spawnLocation)'],
          ['tooltip:AddLine(18, foundArea.name)', 'tooltip:AddLine(18, JBC_OwnName("A", foundArea.name))'],
        ]),
      },
      // 計算画面の行の名前: 日本語が名前の欄に入らない時に字を小さくする(JBC_CalcLabel)
      // (POE2 の PoB は、drawX ではなく x)
      { label: 'CalcSectionControl.lua', test: classFile('CalcSectionControl'), apply: (ot) => ot.split('DrawString(drawX + 132, lineY + 2, "RIGHT_X", 16, "VAR", ').join('JBC_CalcLabel(drawX + 132, lineY + 2, ').split('DrawString(x + 132, lineY + 2, "RIGHT_X", 16, "VAR", ').join('JBC_CalcLabel(x + 132, lineY + 2, ') },
      // 条件設定画面のチェックマークの欄の名前: 日本語が欄の左に入らない時に字を小さくする(JBC_FitCheck・JBC_CheckLabel)。
      // 計算の想定の切り替え(右上の枠): 隠れ家想定の時は、条件設定の値の一部(敵がボス?・エンブレースマッドネス・常にフルライフ状態)を
      // 置き換えて計算する(JBC_HideoutInput。ビルドの条件設定は変えない)
      // (POE2 の PoB は、部品を new("CheckBoxControl", …) の形で作るので、JBC_NewFit で作る)
      { label: 'ConfigTab.lua', test: classFile('ConfigTab'), apply: (ot) => once(ot.split('new("CheckBoxControl"):CheckBoxControl({"TOPLEFT",lastSection,"TOPLEFT"}, {234, 0, 18}, varData.label,').join('JBC_FitCheck(new("CheckBoxControl")):CheckBoxControl({"TOPLEFT",lastSection,"TOPLEFT"}, {234, 0, 18}, varData.label,')
        .split('control = new("CheckBoxControl", {"TOPLEFT",lastSection,"TOPLEFT"}, {234, 0, 18}, varData.label,').join('control = JBC_NewFit("CheckBoxControl", {"TOPLEFT",lastSection,"TOPLEFT"}, {234, 0, 18}, varData.label,'), CONFIG_INPUT_FIND, CONFIG_INPUT_REP) },
      // 計算の想定の切り替え: 隠れ家想定の時は、計算方法を「バフあり」にする(左の一覧・窓・計算画面の全部)
      { label: 'CalcSetup.lua', test: (n) => /(^|\/)Modules\/CalcSetup\.lua$/.test(n), apply: (ot) => once(ot, 'if buffMode == "EFFECTIVE" then', 'if JBC_Hideout then buffMode = "BUFFED" end\n\tif buffMode == "EFFECTIVE" then') },
      // 隠れ家想定の時は、ダブルダメージとトリプルダメージを含めない(ゲーム画面の数字は含めないため)
      { label: 'CalcOffence.lua', test: (n) => /(^|\/)Modules\/CalcOffence\.lua$/.test(n), apply: (ot) => once(ot, 'output.DoubleDamageEffect = output.DoubleDamageChance / 100', 'if JBC_Hideout then output.DoubleDamageChance = 0; output.TripleDamageChance = 0; output.TripleDamageEffect = 0 end\n\t\toutput.DoubleDamageEffect = output.DoubleDamageChance / 100') },
      // 計算画面の「計算方法」の欄: 隠れ家想定の時は「バフあり」を表示し、変えられないようにする(利用者が選んだ値は変えない)
      { label: 'CalcsTab.lua', test: classFile('CalcsTab'), apply: (ot) => once(ot, 'section.controls.mode:SelByValue(self.input.misc_buffMode, "buffMode")', 'section.controls.mode:SelByValue(JBC_Hideout and "BUFFED" or self.input.misc_buffMode, "buffMode")\n\t\tsection.controls.mode.enabled = not JBC_Hideout') },
      { label: 'CheckBoxControl.lua', test: classFile('CheckBoxControl'), apply: (ot) => ot.split('DrawString(x - 5, y + 2, "RIGHT_X", size - 4, "VAR", label)').join('JBC_CheckLabel(self, x - 5, y + 2, size - 4, label)') },
      // 折り返す文: 英語の文を先に日本語にしてから折り返す(JBC_WrapJa)
      { label: 'Main.lua', test: (n) => /(^|\/)Modules\/Main\.lua$/.test(n), apply: (ot) => ot.split('function main:WrapString(str, height, width)').join('function main:WrapString(str, height, width)\n\t\tlocal jbcW = JBC_WrapJa and JBC_WrapJa(str, height, width)\n\t\tif jbcW then return jbcW end') },
      { label: 'Control.lua', test: classFile('Control'), apply: holdCursor },
      { label: 'TooltipHost.lua', test: classFile('TooltipHost'), apply: (ot) => ot.split(TIPHOST_FIND).join(TIPHOST_REP) },
      // 装備の文の日本語(レアアイテムの名前・読み取れなかった行)を「?」にしない(JBC_KeepUtf8。pob.cool は日本語の文字を描けるため)
      { label: 'Common.lua', test: (n) => /(^|\/)Modules\/Common\.lua$/.test(n), apply: patchCommon },
      ];
    };

    // このスクリプトが動くゲームのページを開いた時は、root.zip を待たずに対応表の用意を始める
    let hookPromise = opts && opts.early ? getHook() : null;
    if (hookPromise) hookPromise.catch(() => { /* root.zip の時に扱う */ });

    // broker の fetch を包む(相対の URL は pob.cool の URL で補う。このスクリプトが動くゲームの root.zip だけを書き換える)
    const ROOT_ZIP = new RegExp('/games/' + GAME + '/.+/root\\.zip(?:[?#]|$)');
    self.fetch = async function (input, init) {
      if (typeof input === 'string' && !/^[a-z][a-z0-9+.-]*:/i.test(input)) input = new URL(input, ORIGIN).href;
      const url = typeof input === 'string' ? input : (input && input.url) || String(input);
      if (!ROOT_ZIP.test(url)) return origFetch(input, init);
      if (!hookPromise) hookPromise = getHook();
      const resPromise = origFetch(input, init);
      // root.zip を読みながら、読んだ割合を起動中の帯に知らせる(対応表の用意と同時に進める)
      const bodyPromise = resPromise.then(async (res) => {
        if (!res.ok || !res.body) return null;
        const total = Number(res.headers.get('content-length')) || 0;
        const reader = res.body.getReader();
        const chunks = [];
        let got = 0;
        let last = -1;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          chunks.push(value);
          got += value.length;
          const pct = total ? Math.min(100, Math.floor(got * 100 / total)) : -1;
          if (pct !== last) {
            last = pct;
            say({ step: 'download', pct });
          }
        }
        say({ step: 'download', pct: 100, done: true });
        return new Blob(chunks).arrayBuffer();
      });
      let hook = null;
      try {
        hook = await hookPromise;
      } catch (e) {
        hookPromise = null;
        say({ error: 'no table: ' + e.message });
      }
      const res = await resPromise;
      const buf = await bodyPromise;
      if (!res.ok || !buf) return res;
      if (!hook) return new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers });
      try {
        const patched = await patchRootZip(buf, makePatches(hook));
        say({ step: 'patched', files: patched.done });
        return new Response(patched.buf, { status: 200, headers: { 'Content-Type': 'application/zip' } });
      } catch (e) {
        say({ error: 'patch: ' + e.message });
        return new Response(buf, { status: res.status, statusText: res.statusText, headers: res.headers });
      }
    };
    say({ step: 'worker ready' });
  }

  // ---------------------------------------------------------------------------
  // brotli で縮めたデータ(POE2 の効果の文)を開く部品。google/brotli の js/decode.min.js をそのまま入れた物
  // (Copyright (c) 2009, 2010, 2013-2016 by the Brotli Authors。MIT。https://github.com/google/brotli)。
  // Chrome の DecompressionStream は brotli を開けないため。POE2 の PoB を起動する時だけ、worker に渡す
  // ---------------------------------------------------------------------------
  const BROTLI_SRC = () => ((()=>{const f=Int32Array.from([256,402,436,468,500,534,566,598,630,662,694,726,758,790,822,854,886,920,952,984,1016,1048,1080]),w=Int32Array.from([1,2,3,4,0,5,17,6,16,7,8,9,10,11,12,13,14,15]),b=Int32Array.from([0,3,2,1,0,0,0,0,0,0,3,3,3,3,3,3]),j=Int32Array.from([0,0,0,0,-1,1,-2,2,-3,3,-1,1,-2,2,-3,3]),l=Int32Array.from([131072,131076,131075,196610,131072,131076,131075,262145,131072,131076,131075,196610,131072,131076,131075,262149]),m=Int32Array.from([1,5,9,13,17,25,33,41,49,65,81,97,113,145,177,209,241,305,369,497,753,1265,2289,4337,8433,16625]),p=Int32Array.from([2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,6,6,7,8,9,10,11,12,13,24]),q=Int16Array.from([0,0,0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,7,8,9,10,12,14,24]),o=Int16Array.from([0,0,0,0,0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,7,8,9,10,24]),n=new Int16Array(2816);function g(f){let w=-1,b=16,j=f;for(;b>0;){let f=j>>b;0!==f&&(w+=b,j=f),b>>=1}return w+j}function k(f,w,b){return 16+w+2*(b<<f)}function s(f,w,b,j){if(w<j+(2<<b))return lf(f,-23);const l=4+(w-j>>b),m=g(l)-1;return((m-1<<1|l>>m&1)-1<<b)+(1<<b)+j+16}function t(f){if(0!==f.j)return lf(f,-26);f.l=new Int32Array(3091),f.l[0]=7,f.m=3;let w=s(f,2147483644,3,120);if(w<0)return w;const b=w;return f.p=new Int8Array(b),f.q=new Int32Array(b),w=function(f){return f.o=new Int8Array(4160),f.k=0,f.t=new Int16Array(2080),f.v=32,f.H=2048,f.u=0,E(f)}(f),w<0?w:(f.j=1,0)}function v(f){if(f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),0!==X(f,1)){const w=X(f,3);return 0===w?1:X(f,w)+(1<<w)}return 0}function e(f,w,b){let j=f[w];const l=b.k>>>b.v;j+=255&l;const m=f[j]>>16,p=65535&f[j];if(m<=8)return b.v+=m,p;j+=p;return j+=(l&(1<<m)-1)>>>8,b.v+=8+(f[j]>>16),65535&f[j]}function d(f,w,b){b.v>=16&&(b.k=b.t[b.H++]<<16|b.k>>>16,b.v-=16);const j=e(f,w,b),l=p[j];return b.v>=16&&(b.k=b.t[b.H++]<<16|b.k>>>16,b.v-=16),m[j]+(l<=16?X(b,l):M(b,l))}function H(f,w){let b=w;const j=f[b];for(;b>0;)f[b]=f[b-1],b--;f[0]=j}function a(f,w,b,j,l){const m=new Int32Array(w),p=new Int32Array(4),q=1+g(f-1),o=X(l,2)+1;for(let f=0;f<o;++f){l.v>=16&&(l.k=l.t[l.H++]<<16|l.k>>>16,l.v-=16);const b=X(l,q);if(b>=w)return lf(l,-15);p[f]=b}const n=function(f,w,b){for(let j=0;j<b-1;++j)for(let l=j+1;l<b;++l)if(w[j]===w[l])return lf(f,-7);return 0}(l,p,o);if(n<0)return n;let k=o;switch(4===o&&(k+=X(l,1)),k){case 1:m[p[0]]=1;break;case 2:m[p[0]]=1,m[p[1]]=1;break;case 3:m[p[0]]=1,m[p[1]]=2,m[p[2]]=2;break;case 4:m[p[0]]=2,m[p[1]]=2,m[p[2]]=2,m[p[3]]=2;break;case 5:m[p[0]]=1,m[p[1]]=2,m[p[2]]=3,m[p[3]]=3}return C(b,j,8,m,w)}function u(f,b,j,m,p){const q=new Int32Array(f),o=new Int32Array(18);let n=32,g=0;for(let f=b;f<18;++f){const b=w[f];p.v>=16&&(p.k=p.t[p.H++]<<16|p.k>>>16,p.v-=16);const j=p.k>>>p.v&15;p.v+=l[j]>>16;const m=65535&l[j];if(o[b]=m,0!==m&&(n-=32>>m,g++,n<=0))break}if(0!==n&&1!==g)return lf(p,-4);const k=function(f,w,b,j){let l=0,m=8,p=0,q=0,o=32768;const n=new Int32Array(33);for(C(n,n.length-1,5,f,18);l<w&&o>0;){if(j.H>2030){const f=J(j);if(f<0)return f}j.v>=16&&(j.k=j.t[j.H++]<<16|j.k>>>16,j.v-=16);const f=j.k>>>j.v&31;j.v+=n[f]>>16;const g=65535&n[f];if(g<16)p=0,b[l++]=g,0!==g&&(m=g,o-=32768>>g);else{const f=g-14;let n=0;16===g&&(n=m),q!==n&&(p=0,q=n);const k=p;p>0&&(p-=2,p<<=f),j.v>=16&&(j.k=j.t[j.H++]<<16|j.k>>>16,j.v-=16),p+=X(j,f)+3;const s=p-k;if(l+s>w)return lf(j,-2);for(let f=0;f<s;++f)b[l++]=q;0!==q&&(o-=s<<15-q)}}return 0!==o?lf(j,-18):(b.fill(0,l,w),0)}(o,f,q,p);return k<0?k:C(j,m,8,q,f)}function z(f,w,b,j,l){if(l.H>2030){const f=J(l);if(f<0)return f}l.v>=16&&(l.k=l.t[l.H++]<<16|l.k>>>16,l.v-=16);const m=X(l,2);return 1===m?a(f,w,b,j,l):u(w,m,b,j,l)}function h(w,b,j){let l;if(j.H>2030&&(l=J(j),l<0))return l;const m=v(j)+1;if(1===m)return b.fill(0,0,w),m;j.v>=16&&(j.k=j.t[j.H++]<<16|j.k>>>16,j.v-=16);let p=0;0!==X(j,1)&&(p=X(j,4)+1);const q=m+p,o=f[q+31>>5],n=new Int32Array(o+1),g=n.length-1;if(l=z(q,q,n,g,j),l<0)return l;let k=0;for(;k<w;){if(j.H>2030&&(l=J(j),l<0))return l;j.v>=16&&(j.k=j.t[j.H++]<<16|j.k>>>16,j.v-=16);const f=e(n,g,j);if(0===f)b[k]=0,k++;else if(f<=p){j.v>=16&&(j.k=j.t[j.H++]<<16|j.k>>>16,j.v-=16);let l=(1<<f)+X(j,f);for(;0!==l;){if(k>=w)return lf(j,-3);b[k]=0,k++,l--}}else b[k]=f-p,k++}return j.v>=16&&(j.k=j.t[j.H++]<<16|j.k>>>16,j.v-=16),1===X(j,1)&&function(f,w){const b=new Int32Array(256);for(let f=0;f<256;++f)b[f]=f;for(let j=0;j<w;++j){const w=255&f[j];f[j]=b[w],0!==w&&H(b,w)}}(b,w),m}function i(f,w,b){const j=f.h,l=4+2*w;f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16);let m=e(f.l,2*w,f);const p=d(f.l,2*w+1,f);return 1===m?m=j[l+1]+1:0===m?m=j[l]:m-=2,m>=b&&(m-=b),j[l]=j[l+1],j[l+1]=m,p}function r(f){f.i=i(f,0,f.I);const w=f.h[5];f.R=w<<6,f.K=255&f.T[f.R];const b=f.W[w];f.B=b<<9,f.Y=f.B+256}function I(f){f.A=i(f,1,f.V),f.D=f.h[7]}function R(f){f.F=i(f,2,f.S),f.P=f.h[9]<<2}function K(f){if(0!==f.U)return f.C=10,f.j=12,0;let w;if(f.J=new Int32Array(0),f._=new Int32Array(0),f.X=new Int32Array(0),f.H>2030&&(w=J(f),w<0))return w;if(w=function(f){if(f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),f.U=X(f,1),f.M=0,f.G=0,f.O=0,0!==f.U&&0!==X(f,1))return 0;const w=X(f,2)+4;if(7===w){if(f.O=1,0!==X(f,1))return lf(f,-6);const w=X(f,2);if(0===w)return 0;for(let b=0;b<w;++b){f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16);const j=X(f,8);if(0===j&&b+1===w&&w>1)return lf(f,-8);f.M+=j<<8*b}}else for(let b=0;b<w;++b){f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16);const j=X(f,4);if(0===j&&b+1===w&&w>4)return lf(f,-8);f.M+=j<<4*b}return f.M++,0===f.U&&(f.G=X(f,1)),0}(f),w<0)return w;if(0===f.M&&0===f.O)return 0;if(0!==f.G||0!==f.O){if(w=O(f),w<0)return w;0===f.O?f.j=6:f.j=5}else f.j=3;return 0!==f.O||(f.Z+=f.M,f.Z>1<<30&&(f.Z=1<<30),f.L<f.N&&function(f){let w=f.N;if(w>f.Z){const b=f.Z;for(;w>>1>b;)w>>=1;0===f.U&&w<16384&&f.N>=16384&&(w=16384)}if(w<=f.L)return;const b=new Int8Array(w+37),j=f.$;0!==j.length&&b.set(j.subarray(0,f.L),0),f.$=b,f.L=w}(f)),0}function T(f,w,b){let j=f.l[2*w];if(b<=1)return f.l[2*w+1]=j,f.l[2*w+2]=j,1<<28;const l=b+2;let m=z(l,l,f.l,2*w,f);if(m<0)return m;j+=m,f.l[2*w+1]=j;return m=z(26,26,f.l,2*w+1,f),m<0?m:(j+=m,f.l[2*w+2]=j,d(f.l,2*w+1,f))}function c(f){f.I=v(f)+1;let w=T(f,0,f.I);if(w<0)return w;if(f.i=w,f.V=v(f)+1,w=T(f,1,f.V),w<0)return w;if(f.A=w,f.S=v(f)+1,w=T(f,2,f.S),w<0)return w;if(f.F=w,f.H>2030&&(w=J(f),w<0))return w;f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),f.ff=X(f,2),f.wf=X(f,4)<<f.ff,f.W=new Int8Array(f.I);let b=0;for(;b<f.I;){const j=Math.min(b+96,f.I);for(;b<j;)f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),f.W[b]=X(f,2),b++;if(f.H>2030&&(w=J(f),w<0))return w}const j=f.I<<6;if(f.T=new Int8Array(j),w=h(j,f.T,f),w<0)return w;const l=w;f.bf=1;for(let w=0;w<j;++w)if(f.T[w]!==w>>6){f.bf=0;break}if(f.jf=new Int8Array(f.S<<2),w=h(f.S<<2,f.jf,f),w<0)return w;const m=w;if(f.J=new Int32Array(B(256,l)),w=Y(256,256,l,f,f.J),w<0)return w;if(f._=new Int32Array(B(704,f.V)),w=Y(704,704,f.V,f,f._),w<0)return w;let p=k(f.ff,f.wf,24),q=p;if(1===f.lf){if(p=k(f.ff,f.wf,62),w=s(f,2147483644,f.ff,f.wf),w<0)return w;q=w}return f.X=new Int32Array(B(q,m)),w=Y(p,q,m,f,f.X),w<0?w:(function(f,w){const b=f.p,j=f.q,l=f.ff,m=f.wf,p=1<<l;let q=1,o=0,n=16;for(let f=0;f<m;++f)b[n]=0,j[n]=f+1,++n;for(;n<w;){const f=m+((2+o<<q)-4<<l)+1;for(let w=0;w<p;++w)b[n]=q,j[n]=f+w,++n;q+=o,o^=1}}(f,q),f.R=0,f.P=0,f.B=512*f.W[0],f.Y=f.B+256,f.K=0,f.D=0,f.h[4]=1,f.h[5]=0,f.h[6]=1,f.h[7]=0,f.h[8]=1,f.h[9]=0,0)}function y(f){const w=f.$;let b;if(f.M<=0)return b=G(f),b<0?b:(f.j=2,0);const j=Math.min(f.L-f.mf,f.M);return b=function(f,w,b,j){let l=b,m=j;if(7&f.v)return lf(f,-30);for(;32!==f.v&&0!==m;)w[l++]=f.k>>>f.v,f.v+=8,m--;if(0===m)return 0;const p=Math.min(Z(f),m>>1);if(p>0){const b=f.H<<1,j=p<<1;w.set(f.o.subarray(b,b+j),l),l+=j,m-=j,f.H+=p}if(0===m)return 0;if(Z(f)>0){for(f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16);0!==m;)w[l++]=f.k>>>f.v,f.v+=8,m--;return _(f,0)}for(;m>0;){const b=bf(f,w,l,m);if(b<-1)return b;if(b<=0)return lf(f,-16);l+=b,m-=b}return 0}(f,w,f.mf,j),b<0?b:(f.M-=j,f.mf+=j,f.mf===f.L?(f.C=6,f.j=12,0):(b=G(f),b<0?b:(f.j=2,0)))}function W(f){const w=Math.min(f.pf-f.qf,f.nf-f.gf);return 0!==w&&(f.kf.set(f.$.subarray(f.gf,f.gf+w),f.sf+f.qf),f.qf+=w,f.gf+=w),f.qf<f.pf?0:2}function B(w,b){return b+b*f[w+31>>5]}function Y(f,w,b,j,l){let m=b;for(let p=0;p<b;++p){l[p]=m;const b=z(f,w,l,p,j);if(b<0)return b;m+=b}return 0}function A(f){let w=f.L;return 0!==f.tf&&(w=Math.min(w,f.gf+f.pf-f.qf)),w}function V(f,w){if(f.vf>2147483644)return lf(f,-9);const b=f.vf-f.maxDistance-1-f.ef;if(b<0){const w=function(f,w,b){-1===f.df&&function(f){f.Hf=new Int8Array(256);let w=8;for(;f.ef-1>>w;)w++;w-=8,f.df=w;let b=0,j=0;for(;b<f.ef;){for(;f.af[j+1]<b;)j++;f.Hf[b>>w]=j,b+=1<<w}}(f);let j=f.Hf[w>>f.df];for(;w>=f.af[j+1];)j++;if(f.ef>w+b)return lf(f,-9);return f.m=f.m+1&3,f.h[f.m]=f.vf,f.M-=b,f.uf=j,f.zf=w-f.af[j],f.hf=b,f.if=0,0}(f,-b-1,f.rf);if(w<0)return w;f.j=14}else{const j=N,l=f.rf;if(l>31)return lf(f,-9);const m=ff[l];if(0===m)return lf(f,-9);let p=$[l];const q=b>>m;p+=(b&(1<<m)-1)*l;const o=Q;if(q>=o.If)return lf(f,-9);const n=function(f,w,b,j,l,m,p){let q=w;const o=m.Rf,n=m.Kf,g=m.Tf,k=3*p,s=o[k],t=o[k+1],v=o[k+2];let e=g[s];const d=g[s+1];let H=g[v];const a=g[v+1];let u=t-11,z=t;(u<1||u>9)&&(u=0);(z<1||z>9)&&(z=0);for(;e!==d;)f[q++]=n[e++];let h=l;u>h&&(u=h);let i=j+u;h-=u,h-=z;let r=h;for(;r>0;)f[q++]=b[i++],r--;if(10===t||11===t){let w=q-h;for(10===t&&(h=1);h>0;){const b=255&f[w];b<192?(b>=97&&b<=122&&(f[w]=32^f[w]),w+=1,h-=1):b<224?(f[w+1]=32^f[w+1],w+=2,h-=2):(f[w+2]=5^f[w+2],w+=3,h-=3)}}else if(21===t||22===t){let w=q-h;const b=m.cf[p];let j=16777216-(32768&b)+(32767&b);for(;h>0;){let b=1;const l=255&f[w];if(l<128)j+=l,f[w]=127&j;else if(l<192);else if(l<224)if(h>=2){const m=f[w+1];j+=63&m|(31&l)<<6,f[w]=192|j>>6&31,f[w+1]=192&m|63&j,b=2}else b=h;else if(l<240)if(h>=3){const m=f[w+1],p=f[w+2];j+=63&p|(63&m)<<6|(15&l)<<12,f[w]=224|j>>12&15,f[w+1]=192&m|j>>6&63,f[w+2]=192&p|63&j,b=3}else b=h;else if(l<248)if(h>=4){const m=f[w+1],p=f[w+2],q=f[w+3];j+=63&q|(63&p)<<6|(63&m)<<12|(7&l)<<18,f[w]=240|j>>18&7,f[w+1]=192&m|j>>12&63,f[w+2]=192&p|j>>6&63,f[w+3]=192&q|63&j,b=4}else b=h;w+=b,h-=b,21===t&&(h=0)}}for(;H!==a;)f[q++]=n[H++];return q-w}(f.$,f.mf,j,p,l,o,q);if(f.mf+=n,f.M-=n,f.mf>=w)return f.C=4,f.j=12,0;f.j=4}return 0}function D(f,w){let b=f.mf;const j=b;for(;f.hf!==f.if;){const j=w-b,l=f.af[f.uf+1]-f.af[f.uf]-f.zf;let m=f.hf-f.if;if(m>l&&(m=l),m>j&&(m=j),f.$.set(f.yf[f.uf].subarray(f.zf,f.zf+m),b),b+=m,f.zf+=m,f.if+=m,m===l&&(f.uf++,f.zf=0),b>=w)break}return b-j}function F(f){let w;if(0===f.j)return lf(f,-25);if(f.j<0)return lf(f,-28);if(11===f.j)return lf(f,-22);if(1===f.j){const w=function(f){const w=f.lf;if(f.lf=0,f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),0===X(f,1))return 16;let b=X(f,3);return 0!==b?17+b:(b=X(f,3),0!==b?1===b?0===w?-1:(f.lf=1,1===X(f,1)?-1:(b=X(f,6),b<10||b>30?-1:b)):8+b:17)}(f);if(-1===w)return lf(f,-11);f.N=1<<w,f.Wf=f.N-16,f.j=2}let l=A(f),m=f.L-1,p=f.$;for(;10!==f.j;)switch(f.j){case 2:if(f.M<0)return lf(f,-10);if(w=K(f),w<0)return w;l=A(f),m=f.L-1,p=f.$;continue;case 3:if(w=c(f),w<0)return w;f.j=4;continue;case 4:if(f.M<=0){f.j=2;continue}if(f.H>2030&&(w=J(f),w<0))return w;0===f.A&&I(f),f.A--,f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16);const q=e(f._,f.D,f)<<2,o=n[q],g=n[q+1],k=n[q+2];f.Bf=n[q+3],f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16);const s=255&o;f.Yf=g+(s<=16?X(f,s):M(f,s)),f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16);const t=o>>8;f.rf=k+(t<=16?X(f,t):M(f,t)),f.Af=0,f.j=7;continue;case 7:if(0!==f.bf)for(;f.Af<f.Yf;){if(f.H>2030&&(w=J(f),w<0))return w;if(0===f.i&&r(f),f.i--,f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),p[f.mf]=e(f.J,f.K,f),f.mf++,f.Af++,f.mf>=l){f.C=7,f.j=12;break}}else{let b=255&p[f.mf-1&m],j=255&p[f.mf-2&m];for(;f.Af<f.Yf;){if(f.H>2030&&(w=J(f),w<0))return w;0===f.i&&r(f);const m=x[f.B+b]|x[f.Y+j],q=255&f.T[f.R+m];if(f.i--,j=b,f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),b=e(f.J,q,f),p[f.mf]=b,f.mf++,f.Af++,f.mf>=l){f.C=7,f.j=12;break}}}if(7!==f.j)continue;if(f.M-=f.Yf,f.M<=0){f.j=4;continue}let v=f.Bf;if(v<0)f.vf=f.h[f.m];else{if(f.H>2030&&(w=J(f),w<0))return w;0===f.F&&R(f),f.F--,f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16);const l=255&f.jf[f.P+v];if(v=e(f.X,l,f),v<16){const w=f.m+b[v]&3;if(f.vf=f.h[w]+j[v],f.vf<0)return lf(f,-12)}else{const w=f.p[v];let b;f.v+w<=32?b=X(f,w):(f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),b=w<=16?X(f,w):M(f,w)),f.vf=f.q[v]+(b<<f.ff)}}if(f.maxDistance!==f.Wf&&f.mf<f.Wf?f.maxDistance=f.mf:f.maxDistance=f.Wf,f.vf>f.maxDistance){f.j=9;continue}if(v>0&&(f.m=f.m+1&3,f.h[f.m]=f.vf),f.rf>f.M)return lf(f,-9);f.Af=0,f.j=8;continue;case 8:let d=f.mf-f.vf&m,H=f.mf;const a=f.rf-f.Af,u=d+a,z=H+a;if(u<m&&z<m){if(a<12||u>H&&z>d){const f=a+3>>2;for(let w=0;w<f;++w)p[H++]=p[d++],p[H++]=p[d++],p[H++]=p[d++],p[H++]=p[d++]}else p.copyWithin(H,d,u);f.Af+=a,f.M-=a,f.mf+=a}else for(;f.Af<f.rf;)if(p[f.mf]=p[f.mf-f.vf&m],f.M--,f.mf++,f.Af++,f.mf>=l){f.C=8,f.j=12;break}8===f.j&&(f.j=4);continue;case 9:if(w=V(f,l),w<0)return w;continue;case 14:if(f.mf+=D(f,l),f.mf>=l)return f.C=14,f.j=12,2;f.j=4;continue;case 5:for(;f.M>0;){if(f.H>2030&&(w=J(f),w<0))return w;f.v>=16&&(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16),X(f,8),f.M--}f.j=2;continue;case 6:if(w=y(f),w<0)return w;continue;case 12:f.nf=Math.min(f.mf,f.L),f.j=13;continue;case 13:if(w=W(f),0!==w)return w;f.mf>=f.Wf&&(f.maxDistance=f.Wf),f.mf>=f.L&&(f.mf>f.L&&p.copyWithin(0,f.L,f.mf),f.mf=f.mf&m,f.gf=0),f.j=f.C;continue;default:return lf(f,-28)}return 10!==f.j?lf(f,-29):f.M<0?lf(f,-10):(w=O(f),0!==w?w:(w=_(f,1),0!==w?w:1))}!function(f){const w=new Int32Array(24),b=new Int32Array(24);b[0]=2;for(let f=0;f<23;++f)w[f+1]=w[f]+(1<<q[f]),b[f+1]=b[f]+(1<<o[f]);for(let j=0;j<704;++j){let l=j>>6,m=-4;l>=2&&(l-=2,m=0);const p=(170064>>2*l&3)<<3|j>>3&7,n=(156228>>2*l&3)<<3|7&j,g=b[n],k=m+Math.min(g,5)-2,s=4*j;f[s]=q[p]|o[n]<<8,f[s+1]=w[p],f[s+2]=b[n],f[s+3]=k}}(n);const Q=new function(f,w,b){this.If=0,this.Rf=new Int32Array(0),this.Kf=new Int8Array(0),this.Tf=new Int32Array(0),this.cf=new Int16Array(0),this.If=f,this.Rf=new Int32Array(3*f),this.cf=new Int16Array(f),this.Kf=new Int8Array(w),this.Tf=new Int32Array(b+1)}(121,167,50);function S(f,w){let b=1<<w-1;for(;f&b;)b>>=1;return(f&b-1)+b}function P(f,w,b,j,l){let m=j;for(;m>0;)m-=b,f[w+m]=l}function U(f,w,b){let j=w,l=1<<j-b;for(;j<15&&(l-=f[j],!(l<=0));)j++,l<<=1;return j-b}function C(f,w,b,j,l){const m=f[w],p=new Int32Array(l),q=new Int32Array(16),o=new Int32Array(16);for(let f=0;f<l;++f)q[j[f]]++;o[1]=0;for(let f=1;f<15;++f)o[f+1]=o[f]+q[f];for(let f=0;f<l;++f)0!==j[f]&&(p[o[j[f]]++]=f);let n=b,g=1<<n,k=g;if(1===o[15]){for(let w=0;w<k;++w)f[m+w]=p[0];return k}let s=0,t=0,v=1;for(let w=1;w<=b;++w)for(v<<=1;q[w]>0;)P(f,m+s,v,g,w<<16|p[t++]),s=S(s,w),q[w]--;const e=k-1;let d=-1,H=m;v=1;for(let w=b+1;w<=15;++w)for(v<<=1;q[w]>0;)(s&e)!==d&&(H+=g,n=U(q,w,b),g=1<<n,k+=g,d=s&e,f[m+d]=n+b<<16|H-m-d),P(f,H+(s>>b),v,g,w-b<<16|p[t++]),s=S(s,w),q[w]--;return k}function J(f){if(0!==f.u)return Z(f)>=-2?0:lf(f,-16);const w=f.H<<1;let b=4096-w;for(f.o.copyWithin(0,w,4096),f.H=0;b<4096;){const w=4096-b,j=bf(f,f.o,b,w);if(j<-1)return j;if(j<=0){f.u=1,f.Vf=b,b+=1;break}b+=j}return function(f,w){const b=f.o,j=w>>1,l=f.t;for(let f=0;f<j;++f)l[f]=255&b[2*f]|(255&b[2*f+1])<<8}(f,b),0}function _(f,w){if(0===f.u)return 0;const b=(f.H<<1)+(f.v+7>>3)-4;return b>f.Vf?lf(f,-13):0!==w&&b!==f.Vf?lf(f,-17):0}function X(f,w){const b=f.k>>>f.v&(1<<w)-1;return f.v+=w,b}function M(f,w){const b=X(f,16);return f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16,b|X(f,w-16)<<16}function E(f){if(f.H>2030){const w=J(f);if(0!==w)return w}let w=_(f,0);return 0!==w?w:(f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16,f.k=f.t[f.H++]<<16|f.k>>>16,f.v-=16,0)}function G(f){return 32===f.v?E(f):0}function O(f){const w=32-f.v&7;if(0!==w){if(0!==X(f,w))return lf(f,-5)}return 0}function Z(f){let w=2048;return 0!==f.u&&(w=f.Vf+1>>1),w-f.H}!function(f,w,b,j,l){const m=jf(j),p=m.length;let q=1,o=0;for(let b=0;b<p;++b){const j=m[b];35===j?w[q++]=o:f[o++]=j}for(let f=0;f<363;++f)b[f]=l.charCodeAt(f)-32}(Q.Kf,Q.Tf,Q.Rf,'# #s #, #e #.# the #.com/#\xc2\xa0# of # and # in # to #"#">#\n#]# for # a # that #. # with #\'# from # by #. The # on # as # is #ing #\n\t#:#ed #(# at #ly #="# of the #. This #,# not #er #al #=\'#ful #ive #less #est #ize #ous #',"     !! ! ,  *!  &!  \" !  ) *   * -  ! # !  #!*!  +  ,$ !  -  %  .  / #   0  1 .  \"   2  3!*   4%  ! # /   5  6  7  8 0  1 &   $   9 +   :  ;  < '  !=  >  ?! 4  @ 4  2  &   A *# (   B  C& ) %  ) !*# *-% A +! *.  D! %'  & E *6  F  G% ! *A *%  H! D  I!+!  J!+   K +- *4! A  L!*4  M  N +6  O!*% +.! K *G  P +%(  ! G *D +D  Q +# *K!*G!+D!+# +G +A +4!+% +K!+4!*D!+K!*K");const x=new Int32Array(2048);function L(){this.$=new Int8Array(0),this.W=new Int8Array(0),this.T=new Int8Array(0),this.jf=new Int8Array(0),this.p=new Int8Array(0),this.kf=new Int8Array(0),this.o=new Int8Array(0),this.t=new Int16Array(0),this.Df=new Int32Array(0),this.h=new Int32Array(0),this.l=new Int32Array(0),this.J=new Int32Array(0),this._=new Int32Array(0),this.X=new Int32Array(0),this.q=new Int32Array(0),this.Ff=0,this.j=0,this.C=0,this.k=0,this.v=0,this.H=0,this.Vf=0,this.u=0,this.M=0,this.U=0,this.G=0,this.O=0,this.i=0,this.I=0,this.A=0,this.V=0,this.F=0,this.S=0,this.mf=0,this.maxDistance=0,this.m=0,this.bf=0,this.K=0,this.D=0,this.Af=0,this.Yf=0,this.R=0,this.P=0,this.B=0,this.Y=0,this.Bf=0,this.wf=0,this.ff=0,this.vf=0,this.rf=0,this.Wf=0,this.N=0,this.L=0,this.Z=0,this.sf=0,this.pf=0,this.qf=0,this.gf=0,this.nf=0,this.tf=0,this.lf=0,this.Qf=0,this.ef=0,this.uf=0,this.zf=0,this.hf=0,this.if=0,this.yf=new Array(0),this.af=new Int32Array(0),this.df=0,this.Hf=new Int8Array(0),this.input=new wf(new Int8Array(0)),this.$=new Int8Array(0),this.h=new Int32Array(10),this.h[0]=16,this.h[1]=15,this.h[2]=11,this.h[3]=4}!function(f,w,b){for(let w=0;w<256;++w)f[w]=63&w,f[512+w]=w>>2,f[1792+w]=2+(w>>6);for(let b=0;b<128;++b)f[1024+b]=4*(w.charCodeAt(b)-32);for(let w=0;w<64;++w)f[1152+w]=1&w,f[1216+w]=2+(1&w);let j=1280;for(let w=0;w<19;++w){const l=3&w,m=b.charCodeAt(w)-32;for(let w=0;w<m;++w)f[j++]=l}for(let w=0;w<16;++w)f[1792+w]=1,f[2032+w]=6;f[1792]=0,f[2047]=7;for(let w=0;w<256;++w)f[1536+w]=f[1792+w]<<3}(x,"         !!  !                  \"#$##%#$&'##(#)#++++++++++((&*'##,---,---,-----,-----,-----&#'###.///.///./////./////./////&#'# ","A/*  ':  & : $  \x81 @");let N=new Int8Array(0);const $=new Int32Array(32),ff=new Int32Array(32);{const f=new Int8Array(122784),w=new Int32Array(25);!function(f,w,b,j,l,m){const p=function(f){const w=f.length,b=new Int8Array(w);for(let j=0;j<w;++j)b[j]=f.charCodeAt(j);return b}(w+b),q=jf(j);let o=0;const n=q.length>>1;for(let f=0;f<n;++f){const w=q[2*f]-36,b=q[2*f+1]-36;for(let f=0;f<w;++f)p[o]=3^p[o],o++;for(let f=0;f<b;++f)p[o]=236^p[o],o++}for(let f=0;f<m.length;++f)l[f]=m.charCodeAt(f)-65;f.set(p)}(f,'wjnfgltmojefofewab`h`lgfgbwbpkltlmozpjwf`jwzlsfmivpwojhfeqfftlqhwf{wzfbqlufqalgzolufelqnallhsobzojufojmfkfosklnfpjgfnlqftlqgolmdwkfnujftejmgsbdfgbzpevookfbgwfqnfb`kbqfbeqlnwqvfnbqhbaofvslmkjdkgbwfobmgmftpfufmmf{w`bpfalwkslpwvpfgnbgfkbmgkfqftkbwmbnfOjmhaoldpjyfabpfkfognbhfnbjmvpfq$*#(klogfmgptjwkMftpqfbgtfqfpjdmwbhfkbufdbnfpffm`boosbwktfoosovpnfmvejonsbqwiljmwkjpojpwdllgmffgtbzptfpwilapnjmgboploldlqj`kvpfpobpwwfbnbqnzellghjmdtjoofbpwtbqgafpwejqfSbdfhmltbtbz-smdnlufwkbmolbgdjufpfoemlwfnv`keffgnbmzql`hj`lmlm`follhkjgfgjfgKlnfqvofklpwbib{jmel`ovaobtpofppkboeplnfpv`kylmf233&lmfp`bqfWjnfqb`faovfelvqtffheb`fklsfdbufkbqgolpwtkfmsbqhhfswsbpppkjsqllnKWNOsobmWzsfglmfpbufhffseobdojmhplogejufwllhqbwfwltmivnswkvpgbqh`bqgejofefbqpwbzhjoowkbweboobvwlfufq-`lnwbohpklsulwfgffsnlgfqfpwwvqmalqmabmgefooqlpfvqo+phjmqlof`lnfb`wpbdfpnffwdlog-isdjwfnubqzefowwkfmpfmggqlsUjft`lsz2-3!?,b=pwlsfopfojfpwlvqsb`h-djesbpw`pp<dqbznfbm%dw8qjgfpklwobwfpbjgqlbgubq#effoilkmqj`hslqwebpw$VB.gfbg?,a=sllqajoowzsfV-P-tllgnvpw1s{8JmelqbmhtjgftbmwtbooofbgX3^8sbvotbufpvqf\'+$ tbjwnbppbqnpdlfpdbjmobmdsbjg"..#ol`hvmjwqllwtbohejqntjef{no!plmdwfpw13s{hjmgqltpwlloelmwnbjopbefpwbqnbsp`lqfqbjmeoltabazpsbmpbzp7s{85s{8bqwpellwqfbotjhjkfbwpwfswqjslqd,obhftfbhwlogElqn`bpwebmpabmhufqzqvmpivozwbph2s{8dlbodqftpoltfgdfjg>!pfwp6s{8-ip<73s{je#+pllmpfbwmlmfwvafyfqlpfmwqffgeb`wjmwldjewkbqn2;s{`bnfkjooalogyllnuljgfbpzqjmdejoosfbhjmjw`lpw0s{8ib`hwbdpajwpqloofgjwhmftmfbq?"..dqltIPLMgvwzMbnfpbofzlv#olwpsbjmibyy`logfzfpejpkttt-qjphwbapsqfu23s{qjpf16s{Aovfgjmd033/abooelqgfbqmtjogal{-ebjqob`hufqpsbjqivmfwf`kje+"sj`hfujo\'+! tbqnolqgglfpsvoo/333jgfbgqbtkvdfpslwevmgavqmkqfe`foohfzpwj`hklvqolppevfo21s{pvjwgfboQPP!bdfgdqfzDFW!fbpfbjnpdjqobjgp;s{8mbuzdqjgwjsp :::tbqpobgz`bqp*8#~sks<kfoowbootklnyk9\t),\x0e\t#233kboo-\t\tB4s{8svpk`kbw3s{8`qft),?,kbpk46s{eobwqbqf#%%#wfoo`bnslmwlobjgnjppphjswfmwejmfnbofdfwpsolw733/\x0e\t\x0e\t`lloeffw-sks?aq=fqj`nlpwdvjgafoogfp`kbjqnbwkbwln,jnd% ;1ov`h`fmw3338wjmzdlmfkwnopfoogqvdEQFFmlgfmj`h<jg>olpfmvooubpwtjmgQPP#tfbqqfozaffmpbnfgvhfmbpb`bsftjpkdvoeW109kjwppolwdbwfhj`haovqwkfz26s{$$*8*8!=npjftjmpajqgplqwafwbpffhW2;9lqgpwqffnboo53s{ebqn\x0elupalzpX3^-$*8!SLPWafbqhjgp*8~~nbqzwfmg+VH*rvbgyk9\n.pjy....sqls$*8\x0eojewW2:9uj`fbmgzgfaw=QPPsllomf`haoltW259gllqfuboW249ofwpebjolqbosloomlub`lopdfmf#\x0elxplewqlnfwjooqlpp?k0=slvqebgfsjmh?wq=njmj*\x7f"+njmfyk9\x04abqpkfbq33*8njoh#..=jqlmeqfggjphtfmwpljosvwp,ip,klozW119JPAMW139bgbnpffp?k1=iplm$/#$`lmwW129#QPPollsbpjbnllm?,s=plvoOJMFelqw`bqwW279?k2=;3s{"..?:s{8W379njhf975Ymj`fjm`kZlqhqj`fyk9\b$**8svqfnbdfsbqbwlmfalmg904Y\\le\\$^*8333/yk9\vwbmhzbqgaltoavpk965YIbub03s{\t\x7f~\t&@0&907YifeeF[SJ`bpkujpbdloepmltyk9\x05rvfq-`pppj`hnfbwnjm-ajmggfookjqfsj`pqfmw905YKWWS.132elwltloeFMG#{al{967YALGZgj`h8\t~\tf{jw906Yubqpafbw$~*8gjfw:::8bmmf~~?,Xj^-Obmdhn.^tjqfwlzpbggppfbobof{8\t\n~f`klmjmf-lqd336*wlmziftppbmgofdpqlle333*#133tjmfdfbqgldpallwdbqz`vwpwzofwfnswjlm-{no`l`hdbmd\'+$-63s{Sk-Gnjp`bobmolbmgfphnjofqzbmvmj{gjp`*8~\tgvpw`ojs*-\t\t43s{.133GUGp4^=?wbsfgfnlj((*tbdffvqlskjolswpklofEBRpbpjm.15WobapsfwpVQO#avoh`llh8~\x0e\tKFBGX3^*baaqivbm+2:;ofpkwtjm?,j=plmzdvzpev`hsjsf\x7f.\t"331*mgltX2^8X^8\tOld#pbow\x0e\t\n\nabmdwqjnabwk*x\x0e\t33s{\t~*8hl9\0effpbg=\x0ep9,,#X^8wloosovd+*x\tx\x0e\t#-ip$133sgvboalbw-ISD*8\t~rvlw*8\t\t$*8\t\x0e\t~\x0e1327132613251324132;132:13131312131113101317131613151314131;131:130313021301130013071306130513041320132113221323133:133;133413351336133713301331133213332:::2::;2::42::52::62::72::02::12::22::32:;:2:;;2:;42:;52:;62:;72:;02:;12:;22:;32:4:2:4;2:442:452:462:472:402:412:422:432:5:2:5;2:542:552:562:572:502:512:522:532:6:2:6;2:642:652:662:672:602:612:622:632333231720:73333::::`lnln/Mpfpwffpwbsfqlwlglkb`f`bgbb/]lajfmg/Abbp/Aujgb`bpllwqlelqlplollwqb`vbogjilpjgldqbmwjslwfnbgfafbodlrv/Efpwlmbgbwqfpsl`l`bpbabilwlgbpjmlbdvbsvfpvmlpbmwfgj`fovjpfoobnbzlylmbbnlqsjpllaqb`oj`foolgjlpklqb`bpj<[<\\<Q<\\<R<P=l<\\=l=o=n<\\<Q<Y<S<R<R=n<T<[<Q<R<X<R=n<R<Z<Y<R<Q<T=i<q<\\<Y<Y<]=g<P=g<~=g=m<R<^=g<^<R<q<R<R<]<s<R<W<T<Q<T<L<H<q<Y<p=g=n=g<r<Q<T<P<X<\\<{<\\<x<\\<q=o<r<]=n<Y<t<[<Y<U<Q=o<P<P<N=g=o<Z5m5f4O5j5i4K5i4U5o5h4O5d4]4C5f4K5m5e5k5d5h5i5h5o4K5d5h5k4D4_4K5h4I5j5k5f4O5f5n4C5k5h4G5i4D5k5h5d5h5f4D5h4K5f4D5o4X5f4K5i4O5i5j4F4D5f5h5j4A4D5k5i5i4X5d4Xejqpwujgflojdkwtlqognfgjbtkjwf`olpfaob`hqjdkwpnbooallhpsob`fnvpj`ejfoglqgfqsljmwubovfofufowbaofalbqgklvpfdqlvstlqhpzfbqppwbwfwlgbztbwfqpwbqwpwzofgfbwksltfqsklmfmjdkwfqqlqjmsvwbalvwwfqnpwjwofwllopfufmwol`bowjnfpobqdftlqgpdbnfppklqwpsb`fel`vp`ofbqnlgfoaol`hdvjgfqbgjlpkbqftlnfmbdbjmnlmfzjnbdfmbnfpzlvmdojmfpobwfq`lolqdqffmeqlmw%bns8tbw`kelq`fsqj`fqvofpafdjmbewfqujpjwjppvfbqfbpafoltjmgf{wlwboklvqpobafosqjmwsqfppavjowojmhppsffgpwvgzwqbgfelvmgpfmpfvmgfqpkltmelqnpqbmdfbggfgpwjoonlufgwbhfmbalufeobpkej{fglewfmlwkfqujftp`kf`hofdboqjufqjwfnprvj`hpkbsfkvnbmf{jpwdljmdnlujfwkjqgabpj`sfb`fpwbdftjgwkoldjmjgfbptqlwfsbdfpvpfqpgqjufpwlqfaqfbhplvwkulj`fpjwfpnlmwktkfqfavjogtkj`kfbqwkelqvnwkqffpslqwsbqwz@oj`holtfqojufp`obppobzfqfmwqzpwlqzvpbdfplvmg`lvqwzlvq#ajqwkslsvswzsfpbssozJnbdfafjmdvssfqmlwfpfufqzpkltpnfbmpf{wqbnbw`kwqb`hhmltmfbqozafdbmpvsfqsbsfqmlqwkofbqmdjufmmbnfgfmgfgWfqnpsbqwpDqlvsaqbmgvpjmdtlnbmebopfqfbgzbvgjlwbhfptkjof-`ln,ojufg`bpfpgbjoz`kjogdqfbwivgdfwklpfvmjwpmfufqaqlbg`lbpw`lufqbssofejofp`z`ofp`fmfsobmp`oj`htqjwfrvffmsjf`ffnbjoeqbnflogfqsklwlojnjw`b`kf`jujop`boffmwfqwkfnfwkfqfwlv`kalvmgqlzbobphfgtklofpjm`fpwl`h#mbnfebjwkkfbqwfnswzleefqp`lsfltmfgnjdkwboavnwkjmhaollgbqqbznbilqwqvpw`bmlmvmjlm`lvmwubojgpwlmfPwzofOldjmkbsszl``vqofew9eqfpkrvjwfejonpdqbgfmffgpvqabmejdkwabpjpklufqbvwl8qlvwf-kwnonj{fgejmboZlvq#pojgfwlsj`aqltmbolmfgqbtmpsojwqfb`kQjdkwgbwfpnbq`krvlwfdllgpOjmhpglvawbpzm`wkvnaboolt`kjfezlvwkmlufo23s{8pfqufvmwjokbmgp@kf`hPsb`frvfqzibnfpfrvbowtj`f3/333Pwbqwsbmfoplmdpqlvmgfjdkwpkjewtlqwkslpwpofbgptffhpbuljgwkfpfnjofpsobmfpnbqwboskbsobmwnbqhpqbwfpsobzp`objnpbofpwf{wppwbqptqlmd?,k0=wkjmd-lqd,nvowjkfbqgSltfqpwbmgwlhfmplojg+wkjpaqjmdpkjsppwbeewqjfg`boopevoozeb`wpbdfmwWkjp#,,..=bgnjmfdzswFufmw26s{8Fnbjowqvf!`qlpppsfmwaoldpal{!=mlwfgofbuf`kjmbpjyfpdvfpw?,k7=qlalwkfbuzwqvf/pfufmdqbmg`qjnfpjdmpbtbqfgbm`fskbpf=?"..fm\\VP% 0:8133s{\\mbnfobwjmfmilzbib{-bwjlmpnjwkV-P-#klogpsfwfqjmgjbmbu!=`kbjmp`lqf`lnfpgljmdsqjlqPkbqf2::3pqlnbmojpwpibsbmeboopwqjboltmfqbdqff?,k1=bavpfbofqwlsfqb!.,,T`bqgpkjoopwfbnpSklwlwqvwk`ofbm-sks<pbjmwnfwboolvjpnfbmwsqlleaqjfeqlt!=dfmqfwqv`hollhpUbovfEqbnf-mfw,..=\t?wqz#x\tubq#nbhfp`lpwpsobjmbgvowrvfpwwqbjmobalqkfosp`bvpfnbdj`nlwlqwkfjq163s{ofbpwpwfsp@lvmw`lvogdobpppjgfpevmgpklwfobtbqgnlvwknlufpsbqjpdjufpgvw`kwf{bpeqvjwmvoo/\x7f\x7fX^8wls!=\t?"..SLPW!l`fbm?aq,=eollqpsfbhgfswk#pjyfabmhp`bw`k`kbqw13s{8bojdmgfboptlvog63s{8vqo>!sbqhpnlvpfNlpw#---?,bnlmdaqbjmalgz#mlmf8abpfg`bqqzgqbewqfefqsbdf\\klnf-nfwfqgfobzgqfbnsqlufiljmw?,wq=gqvdp?"..#bsqjojgfboboofmf{b`welqwk`lgfpoldj`Ujft#pffnpaobmhslqwp#+133pbufg\\ojmhdlbopdqbmwdqffhklnfpqjmdpqbwfg03s{8tklpfsbqpf+*8!#Aol`hojmv{ilmfpsj{fo$*8!=*8je+.ofewgbujgklqpfEl`vpqbjpfal{fpWqb`hfnfmw?,fn=abq!=-pq`>wltfqbow>!`baofkfmqz17s{8pfwvsjwbozpkbqsnjmlqwbpwftbmwpwkjp-qfpfwtkffodjqop,`pp,233&8`ovappwveeajaofulwfp#2333hlqfb~*8\x0e\tabmgprvfvf>#x~8;3s{8`hjmdx\x0e\t\n\nbkfbg`ol`hjqjpkojhf#qbwjlpwbwpElqn!zbkll*X3^8Balvwejmgp?,k2=gfavdwbphpVQO#>`foop~*+*821s{8sqjnfwfoopwvqmp3{533-isd!psbjmafb`kwb{fpnj`qlbmdfo..=?,djewppwfuf.ojmhalgz-~*8\t\nnlvmw#+2::EBR?,qldfqeqbmh@obpp1;s{8effgp?k2=?p`lwwwfpwp11s{8gqjmh*#\x7f\x7f#oftjppkboo 30:8#elq#olufgtbpwf33s{8ib9\x0fnpjnlm?elmwqfsoznffwpvmwfq`kfbswjdkwAqbmg*#">#gqfpp`ojspqllnplmhfznlajonbjm-Mbnf#sobwfevmmzwqffp`ln,!2-isdtnlgfsbqbnPWBQWofew#jggfm/#132*8\t~\telqn-ujqvp`kbjqwqbmptlqpwSbdfpjwjlmsbw`k?"..\tl.`b`ejqnpwlvqp/333#bpjbmj((*xbglaf$*X3^jg>23alwk8nfmv#-1-nj-smd!hfujm`lb`k@kjogaqv`f1-isdVQO*(-isd\x7fpvjwfpoj`fkbqqz213!#ptffwwq=\x0e\tmbnf>gjfdlsbdf#ptjpp..=\t\t eee8!=Old-`ln!wqfbwpkffw*#%%#27s{8poffsmwfmwejofgib9\x0fojg>!`Mbnf!tlqpfpklwp.al{.gfowb\t%ow8afbqp97;Y?gbwb.qvqbo?,b=#psfmgabhfqpklsp>#!!8sks!=`wjlm20s{8aqjbmkfoolpjyf>l>&1E#iljmnbzaf?jnd#jnd!=/#eipjnd!#!*X3^NWlsAWzsf!mftozGbmph`yf`kwqbjohmltp?,k6=ebr!=yk.`m23*8\t.2!*8wzsf>aovfpwqvozgbujp-ip$8=\x0e\t?"pwffo#zlv#k1=\x0e\telqn#ifpvp233&#nfmv-\x0e\t\n\x0e\ttbofpqjphpvnfmwggjmda.ojhwfb`kdje!#ufdbpgbmphffpwjpkrjspvlnjplaqfgfpgffmwqfwlglpsvfgfb/]lpfpw/Mwjfmfkbpwblwqlpsbqwfglmgfmvfulkb`fqelqnbnjpnlnfilqnvmglbrv/Ag/Abpp/_olbzvgbef`kbwlgbpwbmwlnfmlpgbwlplwqbppjwjlnv`klbklqbovdbqnbzlqfpwlpklqbpwfmfqbmwfpelwlpfpwbpsb/Apmvfubpbovgelqlpnfgjlrvjfmnfpfpslgfq`kjofpfq/Muf`fpgf`jqilp/Efpwbqufmwbdqvslkf`klfoolpwfmdlbnjdl`lpbpmjufodfmwfnjpnbbjqfpivojlwfnbpkb`jbebulqivmjlojaqfsvmwlavfmlbvwlqbaqjoavfmbwf{wlnbqylpbafqojpwbovfdl`/_nlfmfqlivfdlsfq/Vkbafqfpwlzmvm`bnvifqubolqevfqbojaqldvpwbjdvboulwlp`bplpdv/Absvfglplnlpbujplvpwfggfafmml`kfavp`bebowbfvqlppfqjfgj`kl`vqpl`obuf`bpbpof/_msobylobqdllaqbpujpwbbslzlivmwlwqbwbujpwl`qfbq`bnslkfnlp`jm`l`bqdlsjplplqgfmkb`fm/Mqfbgjp`lsfgql`fq`bsvfgbsbsfonfmlq/Vwjo`obqlilqdf`boofslmfqwbqgfmbgjfnbq`bpjdvffoobppjdol`l`kfnlwlpnbgqf`obpfqfpwlmj/]lrvfgbsbpbqabm`lkjilpujbifsbaol/Epwfujfmfqfjmlgfibqelmgl`bmbomlqwfofwqb`bvpbwlnbqnbmlpovmfpbvwlpujoobufmglsfpbqwjslpwfmdbnbq`loofubsbgqfvmjglubnlpylmbpbnalpabmgbnbqjbbavplnv`kbpvajqqjlibujujqdqbgl`kj`bboo/Ailufmgj`kbfpwbmwbofppbojqpvfolsfplpejmfpoobnbavp`l/Epwboofdbmfdqlsobybkvnlqsbdbqivmwbglaofjpobpalopbab/]lkbaobov`kb/mqfbgj`fmivdbqmlwbpuboofboo/M`bqdbglolqbabilfpw/Edvpwlnfmwfnbqjlejqnb`lpwlej`kbsobwbkldbqbqwfpofzfpbrvfonvpflabpfpsl`lpnjwbg`jfol`kj`lnjfgldbmbqpbmwlfwbsbgfafpsobzbqfgfppjfwf`lqwf`lqfbgvgbpgfpflujfilgfpfbbdvbp%rvlw8glnbjm`lnnlmpwbwvpfufmwpnbpwfqpzpwfnb`wjlmabmmfqqfnlufp`qloovsgbwfdolabonfgjvnejowfqmvnafq`kbmdfqfpvowsvaoj`p`qffm`kllpfmlqnbowqbufojppvfpplvq`fwbqdfwpsqjmdnlgvofnlajofptjw`ksklwlpalqgfqqfdjlmjwpfoepl`jbob`wjuf`lovnmqf`lqgelooltwjwof=fjwkfqofmdwkebnjozeqjfmgobzlvwbvwklq`qfbwfqfujftpvnnfqpfqufqsobzfgsobzfqf{sbmgsloj`zelqnbwglvaofsljmwppfqjfpsfqplmojujmdgfpjdmnlmwkpelq`fpvmjrvftfjdkwsflsoffmfqdzmbwvqfpfbq`kejdvqfkbujmd`vpwlnleepfwofwwfqtjmgltpvanjwqfmgfqdqlvspvsolbgkfbowknfwklgujgflpp`klloevwvqfpkbgltgfabwfubovfpLaif`wlwkfqpqjdkwpofbdvf`kqlnfpjnsofmlwj`fpkbqfgfmgjmdpfbplmqfslqwlmojmfprvbqfavwwlmjnbdfpfmbaofnlujmdobwfpwtjmwfqEqbm`fsfqjlgpwqlmdqfsfbwOlmglmgfwbjoelqnfggfnbmgpf`vqfsbppfgwlddofsob`fpgfuj`fpwbwj``jwjfppwqfbnzfooltbwwb`hpwqffweojdkwkjggfmjmel!=lsfmfgvpfevouboofz`bvpfpofbgfqpf`qfwpf`lmggbnbdfpslqwpf{`fswqbwjmdpjdmfgwkjmdpfeef`wejfogppwbwfpleej`fujpvbofgjwlqulovnfQfslqwnvpfvnnlujfpsbqfmwb``fppnlpwoznlwkfq!#jg>!nbqhfwdqlvmg`kbm`fpvqufzafelqfpznalonlnfmwpsff`knlwjlmjmpjgfnbwwfq@fmwfqlaif`wf{jpwpnjggofFvqlsfdqltwkofdb`znbmmfqfmlvdk`bqffqbmptfqlqjdjmslqwbo`ojfmwpfof`wqbmgln`olpfgwlsj`p`lnjmdebwkfqlswjlmpjnsozqbjpfgfp`bsf`klpfm`kvq`kgfejmfqfbplm`lqmfqlvwsvwnfnlqzjeqbnfsloj`fnlgfopMvnafqgvqjmdleefqppwzofphjoofgojpwfg`boofgpjoufqnbqdjmgfofwfafwwfqaqltpfojnjwpDolabopjmdoftjgdfw`fmwfqavgdfwmltqbs`qfgjw`objnpfmdjmfpbefwz`klj`fpsjqjw.pwzofpsqfbgnbhjmdmffgfgqvppjbsofbpff{wfmwP`qjswaqlhfmbooltp`kbqdfgjujgfeb`wlqnfnafq.abpfgwkflqz`lmejdbqlvmgtlqhfgkfosfg@kvq`kjnsb`wpklvogbotbzpoldl!#alwwlnojpw!=*xubq#sqfej{lqbmdfKfbgfq-svpk+`lvsofdbqgfmaqjgdfobvm`kQfujftwbhjmdujpjlmojwwofgbwjmdAvwwlmafbvwzwkfnfpelqdlwPfbq`kbm`klqbonlpwolbgfg@kbmdfqfwvqmpwqjmdqfolbgNlajofjm`lnfpvssozPlvq`flqgfqpujftfg%maps8`lvqpfBalvw#jpobmg?kwno#`llhjfmbnf>!bnbylmnlgfqmbguj`fjm?,b=9#Wkf#gjboldklvpfpAFDJM#Nf{j`lpwbqwp`fmwqfkfjdkwbggjmdJpobmgbppfwpFnsjqfP`kllofeelqwgjqf`wmfbqoznbmvboPfof`w-\t\tLmfiljmfgnfmv!=SkjojsbtbqgpkbmgofjnslqwLeej`fqfdbqgphjoopmbwjlmPslqwpgfdqfftffhoz#+f-d-afkjmggl`wlqolddfgvmjwfg?,a=?,afdjmpsobmwpbppjpwbqwjpwjppvfg033s{\x7f`bmbgbbdfm`zp`kfnfqfnbjmAqbyjopbnsofoldl!=afzlmg.p`bofb``fswpfqufgnbqjmfEllwfq`bnfqb?,k2=\t\\elqn!ofbufppwqfpp!#,=\x0e\t-dje!#lmolbgolbgfqL{elqgpjpwfqpvqujuojpwfmefnbofGfpjdmpjyf>!bssfbowf{w!=ofufopwkbmhpkjdkfqelq`fgbmjnbobmzlmfBeqj`bbdqffgqf`fmwSflsof?aq#,=tlmgfqsqj`fpwvqmfg\x7f\x7f#x~8nbjm!=jmojmfpvmgbztqbs!=ebjofg`fmpvpnjmvwfafb`lmrvlwfp263s{\x7ffpwbwfqfnlwffnbjo!ojmhfgqjdkw8pjdmboelqnbo2-kwnopjdmvssqjm`feolbw9-smd!#elqvn-B``fppsbsfqpplvmgpf{wfmgKfjdkwpojgfqVWE.;!%bns8#Afelqf-#TjwkpwvgjlltmfqpnbmbdfsqlejwiRvfqzbmmvbosbqbnpalvdkwebnlvpdlldofolmdfqj((*#xjpqbfopbzjmdgf`jgfklnf!=kfbgfqfmpvqfaqbm`ksjf`fpaol`h8pwbwfgwls!=?qb`jmdqfpjyf..%dw8sb`jwzpf{vboavqfbv-isd!#23/333lawbjmwjwofpbnlvmw/#Jm`-`lnfgznfmv!#ozqj`pwlgbz-jmgffg`lvmwz\\oldl-EbnjozollhfgNbqhfwopf#jeSobzfqwvqhfz*8ubq#elqfpwdjujmdfqqlqpGlnbjm~fopfxjmpfqwAold?,ellwfqoldjm-ebpwfqbdfmwp?algz#23s{#3sqbdnbeqjgbzivmjlqgloobqsob`fg`lufqpsovdjm6/333#sbdf!=alpwlm-wfpw+bubwbqwfpwfg\\`lvmwelqvnpp`kfnbjmgf{/ejoofgpkbqfpqfbgfqbofqw+bssfbqPvanjwojmf!=algz!=\t)#WkfWklvdkpffjmdifqpfzMftp?,ufqjezf{sfqwjmivqztjgwk>@llhjfPWBQW#b`qlpp\\jnbdfwkqfbgmbwjufsl`hfwal{!=\tPzpwfn#Gbujg`bm`fqwbaofpsqlufgBsqjo#qfboozgqjufqjwfn!=nlqf!=albqgp`lolqp`bnsvpejqpw#\x7f\x7f#X^8nfgjb-dvjwbqejmjpktjgwk9pkltfgLwkfq#-sks!#bppvnfobzfqptjoplmpwlqfpqfojfeptfgfm@vpwlnfbpjoz#zlvq#Pwqjmd\t\tTkjowbzolq`ofbq9qfplqweqfm`kwklvdk!*#(#!?algz=avzjmdaqbmgpNfnafqmbnf!=lssjmdpf`wlq6s{8!=upsb`fslpwfqnbilq#`leeffnbqwjmnbwvqfkbssfm?,mbu=hbmpbpojmh!=Jnbdfp>ebopftkjof#kpsb`f3%bns8#\t\tJm##sltfqSlophj.`lolqilqgbmAlwwlnPwbqw#.`lvmw1-kwnomftp!=32-isdLmojmf.qjdkwnjoofqpfmjlqJPAM#33/333#dvjgfpubovf*f`wjlmqfsbjq-{no!##qjdkwp-kwno.aol`hqfdF{s9klufqtjwkjmujqdjmsklmfp?,wq=\x0evpjmd#\t\nubq#=$*8\t\n?,wg=\t?,wq=\tabkbpbaqbpjodbofdlnbdzbqslophjpqsphj4]4C5d\bTA\nzk\vBl\bQ\x7f\vUm\x05Gx\bSM\nmC\bTA\twQ\nd}\bW@\bTl\bTF\ti@\tcT\vBM\v|j\x04BV\tqw\tcC\bWI\npa\tfM\n{Z\x05{X\bTF\bVV\bVK\t\x7fm\x04kF\t[]\bPm\bTv\nsI\vpg\t[I\bQp\x04mx\v_W\n^M\npe\vQ}\vGu\nel\npe\x04Ch\x04BV\bTA\tSo\nzk\vGL\vxD\nd[\x05Jz\x05MY\bQp\x04li\nfl\npC\x05{B\x05Nt\vwT\ti_\bTg\x04QQ\n|p\vXN\bQS\vxD\x04QC\bWZ\tpD\vVS\bTW\x05Nt\x04Yh\nzu\x04Kj\x05N}\twr\tHa\n_D\tj`\vQ}\vWp\nxZ\x04{c\tji\tBU\nbD\x04a|\tTn\tpV\nZd\nmC\vEV\x05{X\tc}\tTo\bWl\bUd\tIQ\tcg\vxs\nXW\twR\vek\tc}\t]y\tJn\nrp\neg\npV\nz\\\x05{W\npl\nz\\\nzU\tPc\t`{\bV@\nc|\bRw\ti_\bVb\nwX\tHv\x04Su\bTF\v_W\vWs\vsI\x05m\x7f\nTT\ndc\tUS\t}f\tiZ\bWz\tc}\x04MD\tBe\tiD\v@@\bTl\bPv\t}t\x04Sw\x04M`\vnU\tkW\ved\nqo\vxY\tA|\bTz\vy`\x04BR\x04BM\tia\x04XU\nyu\x04n^\tfL\tiI\nXW\tfD\bWz\bW@\tyj\t\x7fm\tav\tBN\vb\\\tpD\bTf\nY[\tJn\bQy\t[^\vWc\vyu\x04Dl\x04CJ\vWj\vHR\t`V\vuW\tQy\np@\vGu\x05pl\x04Jm\bW[\nLP\nxC\n`m\twQ\x05ui\x05\x7fR\nbI\twQ\tBZ\tWV\x04BR\npg\tcg\x05ti\x04CW\n_y\tRg\bQa\vQB\vWc\nYb\x05le\ngE\x04Su\nL[\tQ\x7f\tea\tdj\v]W\nb~\x04M`\twL\bTV\bVH\nt\x7f\npl\t|b\x05s_\bU|\bTa\x04oQ\x05lv\x04Sk\x04M`\bTv\vK}\nfl\tcC\x04oQ\x04BR\tHk\t|d\bQp\tHK\tBZ\vHR\bPv\vLx\vEZ\bT\x7f\bTv\tiD\x05oD\x05MU\vwB\x04Su\x05k`\x04St\ntC\tPl\tKg\noi\tjY\vxY\x04h}\nzk\bWZ\t\x7fm\ve`\tTB\tfE\nzk\t`z\x04Yh\nV|\tHK\tAJ\tAJ\bUL\tp\\\tql\nYc\x04Kd\nfy\x04Yh\t[I\vDg\x04Jm\n]n\nlb\bUd\n{Z\tlu\tfs\x04oQ\bTW\x04Jm\vwB\tea\x04Yh\x04BC\tsb\tTn\nzU\n_y\vxY\tQ]\ngw\x04mt\tO\\\ntb\bWW\bQy\tmI\tV[\ny\\\naB\vRb\twQ\n]Q\x04QJ\bWg\vWa\bQj\ntC\bVH\nYm\vxs\bVK\nel\bWI\vxY\x04Cq\ntR\vHV\bTl\bVw\tay\bQa\bVV\t}t\tdj\nr|\tp\\\twR\n{i\nTT\t[I\ti[\tAJ\vxs\v_W\td{\vQ}\tcg\tTz\tA|\tCj\vLm\x05N}\x05m\x7f\nbK\tdZ\tp\\\t`V\tsV\np@\tiD\twQ\vQ}\bTf\x05ka\x04Jm\v@@\bV`\tzp\n@N\x04Sw\tiI\tcg\noi\x04Su\bVw\x04lo\x04Cy\tc}\vb\\\tsU\x04BA\bWI\bTf\nxS\tVp\nd|\bTV\vbC\tNo\x05Ju\nTC\t|`\n{Z\tD]\bU|\tc}\x05lm\bTl\tBv\tPl\tc}\bQp\t\x7fm\nLk\tkj\n@N\x04Sb\x04KO\tj_\tp\\\nzU\bTl\bTg\bWI\tcf\x04XO\bWW\ndz\x04li\tBN\nd[\bWO\x04MD\vKC\tdj\tI_\bVV\ny\\\vLm\x05xl\txB\tkV\vb\\\vJW\vVS\tVx\vxD\td{\x04MD\bTa\t|`\vPz\x04R}\vWs\x04BM\nsI\x04CN\bTa\x04Jm\npe\ti_\npV\nrh\tRd\tHv\n~A\nxR\vWh\vWk\nxS\vAz\vwX\nbI\x04oQ\tfw\nqI\nV|\nun\x05z\x7f\vpg\td\\\voA\x05{D\ti_\x05xB\bT\x7f\t`V\x05qr\tTT\x04g]\x04CA\vuR\tVJ\tT`\npw\vRb\tI_\nCx\x04Ro\vsI\x04Cj\x04Kh\tBv\tWV\x04BB\x05oD\x05{D\nhc\x04Km\v^R\tQE\n{I\np@\nc|\x05Gt\tc}\x04Dl\nzU\x05qN\tsV\x05k}\tHh\v|j\nqo\x05u|\tQ]\vek\x05\x7fZ\x04M`\x04St\npe\tdj\bVG\veE\t\x7fm\vWc\x04|I\n[W\tfL\bT\x7f\tBZ\x04Su\vKa\x04Cq\x05Nt\x04Y[\nqI\bTv\tfM\ti@\t}f\x04B\\\tQy\vBl\bWg\x04XD\x05kc\vx[\bVV\tQ]\t\x7fa\tPy\vxD\nfI\t}f\x05oD\tdj\tSG\x05ls\t~D\x04CN\n{Z\t\\v\n_D\nhc\vx_\x04C[\tAJ\nLM\tVx\x04CI\tbj\tc^\tcF\ntC\x04Sx\twr\x04XA\bU\\\t|a\vK\\\bTV\bVj\nd|\tfs\x04CX\ntb\bRw\tVx\tAE\tA|\bT\x7f\x05Nt\vDg\tVc\bTl\x04d@\npo\t\x7fM\tcF\npe\tiZ\tBo\bSq\nfH\x04l`\bTx\bWf\tHE\vF{\tcO\tfD\nlm\vfZ\nlm\veU\tdG\x04BH\bTV\tSi\x05MW\nwX\nz\\\t\\c\x04CX\nd}\tl}\bQp\bTV\tF~\bQ\x7f\t`i\ng@\x05nO\bUd\bTl\nL[\twQ\tji\ntC\t|J\nLU\naB\vxY\x04Kj\tAJ\x05uN\ti[\npe\x04Sk\vDg\vx]\bVb\bVV\nea\tkV\nqI\bTa\x04Sk\nAO\tpD\ntb\nts\nyi\bVg\ti_\v_W\nLk\x05Nt\tyj\tfM\x04R\x7f\tiI\bTl\vwX\tsV\vMl\nyu\tAJ\bVj\x04KO\tWV\vA}\vW\x7f\nrp\tiD\v|o\x05lv\vsI\x04BM\td~\tCU\bVb\x04eV\npC\vwT\tj`\tc}\vxs\vps\vvh\tWV\vGg\vAe\vVK\v]W\trg\vWc\x05F`\tBr\vb\\\tdZ\bQp\nqI\x04kF\nLk\vAR\bWI\bTg\tbs\tdw\n{L\n_y\tiZ\bTA\tlg\bVV\bTl\tdk\n`k\ta{\ti_\x05{A\x05wj\twN\v@@\bTe\ti_\n_D\twL\nAH\viK\vek\n[]\tp_\tyj\bTv\tUS\t[r\n{I\nps\x05Gt\vVK\npl\x04S}\vWP\t|d\x04MD\vHV\bT\x7f\x04R}\x04M`\bTV\bVH\x05lv\x04Ch\bW[\x04Ke\tR{\v^R\tab\tBZ\tVA\tB`\nd|\nhs\x04Ke\tBe\x04Oi\tR{\td\\\x05nB\bWZ\tdZ\tVJ\x05Os\t\x7fm\x04uQ\vhZ\x04Q@\x04QQ\nfI\bW[\x04B\\\x04li\nzU\nMd\x04M`\nxS\bVV\n\\}\vxD\t\x7fm\bTp\x04IS\nc|\tkV\x05i~\tV{\vhZ\t|b\bWt\n@R\voA\vnU\bWI\tea\tB`\tiD\tc}\tTz\x04BR\vQB\x05Nj\tCP\t[I\bTv\t`W\x05uN\vpg\vpg\vWc\tiT\tbs\twL\tU_\tc\\\t|h\vKa\tNr\tfL\nq|\nzu\nz\\\tNr\bUg\t|b\x04m`\bTv\nyd\nrp\bWf\tUX\x04BV\nzk\nd}\twQ\t}f\x04Ce\ved\bTW\bSB\nxU\tcn\bTb\ne\x7f\ta\\\tSG\bU|\npV\nN\\\x04Kn\vnU\tAt\tpD\v^R\vIr\x04b[\tR{\tdE\vxD\vWK\vWA\bQL\bW@\x04Su\bUd\nDM\tPc\x04CA\x04Dl\x04oQ\tHs\x05wi\x04ub\n\x7fa\bQp\x05Ob\nLP\bTl\x04Y[\vK}\tAJ\bQ\x7f\x04n^\vsA\bSM\nqM\bWZ\n^W\vz{\x04S|\tfD\bVK\bTv\bPv\x04BB\tCP\x04dF\tid\vxs\x04mx\vws\tcC\ntC\tyc\x05M`\vW\x7f\nrh\bQp\vxD\x04\\o\nsI\x04_k\nzu\x04kF\tfD\x04Xs\x04XO\tjp\bTv\x04BS\x05{B\tBr\nzQ\nbI\tc{\x04BD\x04BV\x05nO\bTF\tca\x05Jd\tfL\tPV\tI_\nlK\x04`o\twX\npa\tgu\bP}\x05{^\bWf\n{I\tBN\npa\x04Kl\vpg\tcn\tfL\vvh\x04Cq\bTl\vnU\bSq\x04Cm\twR\bUJ\npe\nyd\nYg\x04Cy\vKW\tfD\nea\x04oQ\tj_\tBv\x04nM\vID\bTa\nzA\x05pl\n]n\bTa\tR{\tfr\n_y\bUg\x05{X\x05kk\vxD\x04|I\x05xl\nfy\x04Ce\vwB\nLk\vd]\noi\n}h\tQ]\npe\bVw\x04Hk\x04OQ\nzk\tAJ\npV\bPv\ny\\\tA{\x04Oi\bSB\x04XA\veE\tjp\nq}\tiD\x05qN\v^R\t\x7fm\tiZ\tBr\bVg\noi\n\\X\tU_\nc|\vHV\bTf\tTn\x04\\N\x04\\N\nuB\x05lv\nyu\tTd\bTf\bPL\v]W\tdG\nA`\nw^\ngI\npe\tdw\nz\\\x05ia\bWZ\tcF\x04Jm\n{Z\bWO\x04_k\x04Df\x04RR\td\\\bVV\vxs\x04BN\x05ti\x04lm\tTd\t]y\vHV\tSo\v|j\x04XX\tA|\vZ^\vGu\bTW\x05M`\x04kF\vhZ\vVK\tdG\vBl\tay\nxU\x05qE\x05nO\bVw\nqI\x04CX\ne\x7f\tPl\bWO\vLm\tdL\x05uH\x04Cm\tdT\x04fn\vwB\x05ka\vnU\n@M\nyT\tHv\t\\}\x04Kh\td~\x04Yh\x05k}\neR\td\\\bWI\t|b\tHK\tiD\bTW\x05MY\npl\bQ_\twr\vAx\tHE\bTg\bSq\x05vp\vb\\\bWO\nOl\nsI\nfy\vID\t\\c\n{Z\n^~\npe\nAO\tTT\vxv\x04k_\bWO\v|j\vwB\tQy\ti@\tPl\tHa\tdZ\x05k}\x04ra\tUT\vJc\ved\np@\tQN\nd|\tkj\tHk\x04M`\noi\twr\td\\\nlq\no_\nlb\nL[\tac\x04BB\x04BH\x04Cm\npl\tIQ\bVK\vxs\n`e\viK\npa\x04Oi\tUS\bTp\tfD\nPG\x05kk\x04XA\nz\\\neg\vWh\twR\x05qN\nqS\tcn\x04lo\nxS\n^W\tBU\nt\x7f\tHE\tp\\\tfF\tfw\bVV\bW@\tak\vVK\x05ls\tVJ\bVV\veE\x04\\o\nyX\nYm\x04M`\x05lL\nd|\nzk\tA{\x05sE\twQ\x04XT\nt\x7f\tPl\t]y\vwT\x05{p\x04MD\vb\\\tQ]\x04Kj\tJn\nAH\vRb\tBU\tHK\t\\c\nfI\x05m\x7f\nqM\n@R\tSo\noi\x04BT\tHv\n_y\x04Kh\tBZ\t]i\bUJ\tV{\x04Sr\nbI\vGg\ta_\bTR\nfI\nfl\t[K\tII\x04S|\vuW\tiI\bWI\nqI\v|j\x04BV\bVg\bWZ\x04kF\vx]\bTA\tab\tfr\ti@\tJd\tJd\vps\nAO\bTa\x05xu\tiD\nzk\t|d\t|`\bW[\tlP\tdG\bVV\vw}\vqO\ti[\bQ\x7f\bTz\vVF\twN\x05ts\tdw\bTv\neS\ngi\tNr\x05yS\npe\bVV\bSq\n`m\tyj\tBZ\vWX\bSB\tc\\\nUR\t[J\tc_\x04nM\bWQ\vAx\nMd\tBr\x05ui\vxY\bSM\vWc\v|j\vxs\t}Q\tBO\bPL\bWW\tfM\nAO\tPc\veU\x04e^\bTg\nqI\tac\bPv\tcF\x04oQ\tQ\x7f\vhZ\x05ka\nz\\\tiK\tBU\n`k\tCP\x04S|\x04M`\n{I\tS{\x04_O\tBZ\x04Zi\x04Sk\tps\tp\\\nYu\n]s\nxC\bWt\nbD\tkV\vGu\x05yS\nqA\t[r\neK\x04M`\tdZ\x05lL\bUg\bTl\nbD\tUS\vb\\\tpV\ncc\x04S\\\tct\t`z\bPL\vWs\nA`\neg\bSq\x05uE\x04CR\vDg\t`W\vz{\vWc\x04Sk\x04Sk\tbW\bUg\tea\nxZ\tiI\tUX\tVJ\nqn\tS{\vRb\bTQ\npl\x05Gt\vuW\x05uj\npF\nqI\tfL\t[I\tia\x04XO\nyu\vDg\ved\tq{\x04VG\bQ\x7f\x05ka\tVj\tkV\txB\nd|\np@\tQN\tPc\tps\x04]j\tkV\toU\bTp\nzU\x05nB\vB]\ta{\bV@\n]n\x04m`\tcz\tR{\x04m`\bQa\vwT\bSM\x05MY\x05qN\tdj\x05~s\vQ}\x05MY\vMB\tBv\twR\bRg\vQ}\tql\vKC\nrm\x05xu\x04CC\vwB\vvh\tBq\x04Xq\npV\ti_\x05Ob\x05uE\nbd\nqo\v{i\nC~\tBL\veE\x05uH\bVj\x04Ey\x04Gz\vzR\v{i\tcf\n{Z\n]n\x04XA\vGu\vnU\thS\vGI\nCc\tHE\bTA\tHB\x04BH\x04Cj\nCc\bTF\tHE\nXI\tA{\bQ\x7f\tc\\\vmO\vWX\nfH\np@\x05MY\bTF\nlK\tBt\nzU\tTT\x04Km\vwT\npV\ndt\vyI\tVx\tQ\x7f\tRg\tTd\nzU\bRS\nLM\twA\x04nM\tTn\ndS\t]g\nLc\vwB\t}t\t[I\tCP\x04kX\vFm\vhZ\x05m\x7f\ti[\np@\vQ}\vW\x7f\t|d\nMO\nMd\tf_\tfD\tcJ\tHz\vRb\tio\tPy\x04Y[\nxU\tct\v@@\tww\bPv\x04BM\x04FF\ntb\x05v|\vKm\tBq\tBq\x04Kh\x04`o\nZd\x04XU\ti]\t|`\tSt\x04B\\\bQ\x7f\v_W\tTJ\nqI\t|a\tA{\vuP\x04MD\tPl\nxR\tfL\vws\tc{\td\\\bV`\neg\tHK\x05kc\nd|\bVV\ny\\\x05kc\ti]\bVG\t`V\tss\tI_\tAE\tbs\tdu\nel\tpD\vW\x7f\nqs\x05lv\bSM\x04Zi\vVK\x05ia\vQB\tQ\x7f\n{Z\bPt\vKl\nlK\nhs\ndS\bVK\x05mf\nd^\tkV\tcO\nc|\bVH\t\\]\bTv\bSq\tmI\vDg\tVJ\tcn\ny\\\bVg\bTv\nyX\bTF\t]]\bTp\noi\nhs\veU\nBf\tdj\x05Mr\n|p\t\\g\t]r\bVb\x05{D\nd[\x04XN\tfM\tO\\\x05s_\tcf\tiZ\x04XN\vWc\tqv\n`m\tU^\x05oD\nd|\vGg\tdE\vwf\x04lo\x04u}\nd|\x05oQ\t`i\x04Oi\vxD\ndZ\nCx\x04Yw\nzk\ntb\ngw\tyj\tB`\nyX\vps\ntC\vpP\vqw\bPu\bPX\tDm\npw\x05Nj\tss\taG\vxs\bPt\noL\x04Gz\tOk\ti@\ti]\x04eC\tIQ\tii\tdj\v@J\t|d\x05uh\bWZ\veU\vnU\bTa\tcC\x04g]\nzk\x04Yh\bVK\nLU\np@\ntb\ntR\tCj\vNP\ti@\bP{\n\\}\n{c\nwX\tfL\bVG\tc{\t|`\tAJ\t|C\tfD\x05ln\t|d\tbs\nqI\x05{B\vAx\np@\nzk\vRb\x05Os\vWS\x04e^\vD_\tBv\vWd\bVb\vxs\veE\bRw\n]n\n|p\vg|\tfw\x05kc\bTI\x05ka\n\\T\x04Sp\tju\vps\npe\x05u|\vGr\bVe\tCU\x04]M\x04XU\vxD\bTa\tIQ\vWq\tCU\tam\tdj\bSo\x04Sw\vnU\x04Ch\tQ]\x05s_\bPt\tfS\bTa\t\\}\n@O\x04Yc\tUZ\bTx\npe\vnU\nzU\t|}\tiD\nz\\\bSM\vxD\x04BR\nzQ\tQN\x04]M\x04Yh\nLP\vFm\vLX\x05vc\vql\x05ka\tHK\bVb\ntC\nCy\bTv\nuV\x04oQ\t`z\t[I\tB`\vRb\tyj\tsb\vWs\bTl\tkV\ved\ne\x7f\x05lL\vxN\t\x7fm\nJn\tjY\vxD\bVb\bSq\vyu\twL\vXL\bTA\tpg\tAt\tnD\x04XX\twR\npl\nhw\x05yS\nps\tcO\bW[\v|j\x04XN\tsV\tp\\\tBe\nb~\nAJ\n]e\x05k`\x05qN\tdw\tWV\tHE\vEV\x05Jz\tid\tB`\tzh\x05E]\tfD\bTg\x05qN\bTa\tja\x04Cv\bSM\nhc\bUe\x05t_\tie\x04g]\twQ\nPn\bVB\tjw\bVg\vbE\tBZ\vRH\bP{\tjp\n\\}\ta_\tcC\t|a\vD]\tBZ\ti[\tfD\vxW\no_\td\\\n_D\ntb\t\\c\tAJ\nlK\x04oQ\x04lo\vLx\vM@\bWZ\x04Kn\vpg\nTi\nIv\n|r\v@}\x05Jz\x05Lm\x05Wh\x05k}\x05ln\vxD\n]s\x04gc\vps\tBr\bTW\vBM\x05tZ\nBY\x04DW\tjf\vSW\x04C}\nqo\tdE\tmv\tIQ\bPP\bUb\x05lv\x04BC\nzQ\t[I\vgl\nig\bUs\x04BT\vbC\bSq\tsU\tiW\nJn\tSY\tHK\trg\npV\vID\v|j\x04KO\t`S\t|a`vbmglfmujbqnbgqjgavp`bqjmj`jlwjfnslslqrvf`vfmwbfpwbglsvfgfmivfdlp`lmwqbfpw/Mmmlnaqfwjfmfmsfqejonbmfqbbnjdlp`jvgbg`fmwqlbvmrvfsvfgfpgfmwqlsqjnfqsqf`jlpfd/Vmavfmlpuloufqsvmwlppfnbmbkba/Abbdlpwlmvfulpvmjglp`bqolpfrvjslmj/]lpnv`klpbodvmb`lqqfljnbdfmsbqwjqbqqjabnbq/Abklnaqffnsoflufqgbg`bnajlnv`kbpevfqlmsbpbglo/Amfbsbqf`fmvfubp`vqplpfpwbabrvjfqlojaqlp`vbmwlb``fplnjdvfoubqjlp`vbwqlwjfmfpdqvslppfq/Mmfvqlsbnfgjlpeqfmwfb`fq`bgfn/Mplefqwb`l`kfpnlgfoljwbojbofwqbpbod/Vm`lnsqb`vbofpf{jpwf`vfqslpjfmglsqfmpboofdbqujbifpgjmfqlnvq`jbslgq/Msvfpwlgjbqjlsvfaolrvjfqfnbmvfosqlsjl`qjpjp`jfqwlpfdvqlnvfqwfevfmwf`fqqbqdqbmgffef`wlsbqwfpnfgjgbsqlsjbleqf`fwjfqqbf.nbjoubqjbpelqnbpevwvqllaifwlpfdvjqqjfpdlmlqnbpnjpnlp/Vmj`l`bnjmlpjwjlpqby/_mgfajglsqvfabwlofglwfm/Abifp/Vpfpsfql`l`jmblqjdfmwjfmgb`jfmwl`/Mgjykbaobqpfq/Abobwjmbevfqybfpwjoldvfqqbfmwqbq/E{jwlo/_sfybdfmgbu/Agflfujwbqsbdjmbnfwqlpibujfqsbgqfpe/M`jo`bafyb/Mqfbppbojgbfmu/Alibs/_mbavplpajfmfpwf{wlpoofubqsvfgbmevfqwf`ln/Vm`obpfpkvnbmlwfmjglajoablvmjgbgfpw/Mpfgjwbq`qfbgl<X<W=c=k=n<R<V<\\<V<T<W<T=a=n<R<^=m<Y<Y<_<R<S=l<T=n<\\<V<Y=e<Y=o<Z<Y<v<\\<V<]<Y<[<]=g<W<R<Q<T<~=m<Y<S<R<X<A=n<R=n<R<P=k<Y<P<Q<Y=n<W<Y=n=l<\\<[<R<Q<\\<_<X<Y<P<Q<Y<x<W=c<s=l<T<Q<\\=m<Q<T=i=n<Y<P<V=n<R<_<R<X<^<R=n=n<\\<P<M<D<|<P<\\=c<K=n<R<^<\\=m<^<\\<P<Y<P=o<N<\\<V<X<^<\\<Q<\\<P=a=n<T=a=n=o<~<\\<P=n<Y=i<S=l<R=n=o=n<Q<\\<X<X<Q=c<~<R=n=n=l<T<Q<Y<U<~<\\=m<Q<T<P=m<\\<P=n<R=n=l=o<]<r<Q<T<P<T=l<Q<Y<Y<r<r<r<W<T=j=a=n<\\<r<Q<\\<Q<Y<P<X<R<P<P<R<U<X<^<Y<R<Q<R=m=o<X\fHy\fIk\fHU\fId\fHy\fIl\fHT\fIk\fHy\fHR\fHy\fIg\fHx\fH\\\fHF\fH\\\fHD\fIk\fHc\fHy\fHy\fHS\fHA\fIl\fHk\fHT\fHy\fH\\\fHH\fIg\fHU\fIg\fHj\fHF\fHU\fIl\fHC\fHU\fHC\fHR\fHH\fHy\fHI\fHRibdqbm\fHj\fHp\fHp\fIg\fHi\fH@\fHJ\fIg\fH{\fHd\fHp\fHR\fH{\fHc\fHU\fHB\fHk\fHD\fHY\fHU\fHC\fIk\fHI\fIk\fHI\fIl\fHt\fH\\\fHp\fH@\fHJ\fIl\fHy\fHd\fHp\fIl\fHY\fIk\fHD\fHd\fHD\fHc\fHU\fH\\\fHe\fHT\fHB\fIk\fHy\fHB\fHY\fIg\fH^\fIk\fHT\fH@\fHB\fHd\fHJ\fIk\fH\x7f\fH\\\fHj\fHB\fH@\fHT\fHA\fH\\\fH@\fHD\fHv\fH^\fHB\fHD\fHj\fH{\fHT\fIl\fH^\fIl4U5h5e4I5h5e5k4\\4K4N4B4]4U4C4C4K5h5e5k4\\5k4Y5d4]4V5f4]5o4K5j5d5h4K4D5f5j4U4]4Z4\\5h5o5k5j4K5f5d5i5n4K5h4U5h5f4K5j4K5h5o5j4A4F5e5n4D5h5d4A4E4K4B4]5m5n4[4U4D4C4]5o5j4I4\\4K5o5i4K4K4A4C4I5h4K5m5f5k4D4U4Z5o5f5m4D4A4G5d5i5j5d5k5d4O5j4K4@4C4K5h5k4K4_5h5i4U5j4C5h5f4_4U4D4]4Y5h5e5i5j4\\4D5k4K4O5j5k5i4G5h5o5j4F4K5h4K4A5f4G5i4Y4]4X4]4A4A5d5h5d5m5f4K4\\4K5h5o5h5i4]4E4K5j4F4K5h5m4O4D5d4B4K4Y4O5j4F4K5j5k4K5h5f4U4Z5d5d5n4C4K4D5j4B5f4]4D5j4F5h5o5i4X4K4M5d5k5f4K4D5d5n4Y4Y5d5i4K4]5n5i4O4A4C5j4A5j4U4C5i4]4O5f4K4A4E5o4F4D4C5d5j5f4@4D5i5j5k4F4A4F4@5k4E4_5j4E5f4F5i5o4]4E4V4^4E5j5m4_4D5f4F5h5h5k5h5j4K4F5h5o5n5h4D5h5i4K4U5j5k4O5d5h4X5f4M5j5d4]4O5i4K5m5f5o4D5o5h4\\4K4F4]4F4D4D4O5j5k5i4_4K5j5o4D5f4U5m5n4C4A4_5j5h5k5i4X4U4]4O5k5h4X5k4]5n4[4]4[5h4Dsqlejofpfquj`fgfebvowkjnpfoegfwbjop`lmwfmwpvsslqwpwbqwfgnfppbdfpv``fppebpkjlm?wjwof=`lvmwqzb``lvmw`qfbwfgpwlqjfpqfpvowpqvmmjmdsql`fpptqjwjmdlaif`wpujpjaoftfo`lnfbqwj`ofvmhmltmmfwtlqh`lnsbmzgzmbnj`aqltpfqsqjub`zsqlaofnPfquj`fqfpsf`wgjpsobzqfrvfpwqfpfquftfapjwfkjpwlqzeqjfmgplswjlmptlqhjmdufqpjlmnjoojlm`kbmmfotjmglt-bggqfppujpjwfgtfbwkfq`lqqf`wsqlgv`wfgjqf`welqtbqgzlv#`bmqfnlufgpvaif`w`lmwqlobq`kjuf`vqqfmwqfbgjmdojaqbqzojnjwfgnbmbdfqevqwkfqpvnnbqznb`kjmfnjmvwfpsqjubwf`lmwf{wsqldqbnpl`jfwzmvnafqptqjwwfmfmbaofgwqjddfqplvq`fpolbgjmdfofnfmwsbqwmfqejmboozsfqef`wnfbmjmdpzpwfnphffsjmd`vowvqf%rvlw8/ilvqmbosqlif`wpvqeb`fp%rvlw8f{sjqfpqfujftpabobm`fFmdojpk@lmwfmwwkqlvdkSofbpf#lsjmjlm`lmwb`wbufqbdfsqjnbqzujoobdfPsbmjpkdboofqzgf`ojmfnffwjmdnjppjlmslsvobqrvbojwznfbpvqfdfmfqbopsf`jfppfppjlmpf`wjlmtqjwfqp`lvmwfqjmjwjboqfslqwpejdvqfpnfnafqpklogjmdgjpsvwffbqojfqf{sqfppgjdjwbosj`wvqfBmlwkfqnbqqjfgwqbeej`ofbgjmd`kbmdfg`fmwqbouj`wlqzjnbdfp,qfbplmppwvgjfpefbwvqfojpwjmdnvpw#afp`kllopUfqpjlmvpvboozfsjplgfsobzjmddqltjmdlaujlvplufqobzsqfpfmwb`wjlmp?,vo=\x0e\ttqbssfqboqfbgz`fqwbjmqfbojwzpwlqbdfbmlwkfqgfphwlsleefqfgsbwwfqmvmvpvboGjdjwbo`bsjwboTfapjwfebjovqf`lmmf`wqfgv`fgBmgqljggf`bgfpqfdvobq#%bns8#bmjnbopqfofbpfBvwlnbwdfwwjmdnfwklgpmlwkjmdSlsvobq`bswjlmofwwfqp`bswvqfp`jfm`foj`fmpf`kbmdfpFmdobmg>2%bns8Kjpwlqz#>#mft#@fmwqbovsgbwfgPsf`jboMfwtlqhqfrvjqf`lnnfmwtbqmjmd@loofdfwlloabqqfnbjmpaf`bvpffof`wfgGfvwp`kejmbm`ftlqhfqprvj`hozafwtffmf{b`wozpfwwjmdgjpfbpfPl`jfwztfbslmpf{kjajw%ow8"..@lmwqlo`obppfp`lufqfglvwojmfbwwb`hpgfuj`fp+tjmgltsvqslpfwjwof>!Nlajof#hjoojmdpkltjmdJwbojbmgqlssfgkfbujozfeef`wp.2$^*8\t`lmejqn@vqqfmwbgubm`fpkbqjmdlsfmjmdgqbtjmdajoojlmlqgfqfgDfqnbmzqfobwfg?,elqn=jm`ovgftkfwkfqgfejmfgP`jfm`f`bwboldBqwj`ofavwwlmpobqdfpwvmjelqnilvqmfzpjgfabq@kj`bdlklojgbzDfmfqbosbppbdf/%rvlw8bmjnbwfeffojmdbqqjufgsbppjmdmbwvqboqlvdkoz-\t\tWkf#avw#mlwgfmpjwzAqjwbjm@kjmfpfob`h#lewqjavwfJqfobmg!#gbwb.eb`wlqpqf`fjufwkbw#jpOjaqbqzkvpabmgjm#eb`wbeebjqp@kbqofpqbgj`boaqlvdkwejmgjmdobmgjmd9obmd>!qfwvqm#ofbgfqpsobmmfgsqfnjvnsb`hbdfBnfqj`bFgjwjlm^%rvlw8Nfppbdfmffg#wlubovf>!`lnsof{ollhjmdpwbwjlmafojfufpnboofq.nlajofqf`lqgptbmw#wlhjmg#leEjqfel{zlv#bqfpjnjobqpwvgjfgnb{jnvnkfbgjmdqbsjgoz`ojnbwfhjmdglnfnfqdfgbnlvmwpelvmgfgsjlmffqelqnvobgzmbpwzklt#wl#Pvsslqwqfufmvff`lmlnzQfpvowpaqlwkfqplogjfqobqdfoz`boojmd-%rvlw8B``lvmwFgtbqg#pfdnfmwQlafqw#feelqwpSb`jej`ofbqmfgvs#tjwkkfjdkw9tf#kbufBmdfofpmbwjlmp\\pfbq`kbssojfgb`rvjqfnbppjufdqbmwfg9#ebopfwqfbwfgajddfpwafmfejwgqjujmdPwvgjfpnjmjnvnsfqkbspnlqmjmdpfoojmdjp#vpfgqfufqpfubqjbmw#qlof>!njppjmdb`kjfufsqlnlwfpwvgfmwplnflmff{wqfnfqfpwlqfalwwln9fuloufgboo#wkfpjwfnbsfmdojpktbz#wl##Bvdvpwpznalop@lnsbmznbwwfqpnvpj`bobdbjmpwpfqujmd~*+*8\x0e\tsbznfmwwqlvaof`lm`fsw`lnsbqfsbqfmwpsobzfqpqfdjlmpnlmjwlq#$$Wkf#tjmmjmdf{solqfbgbswfgDboofqzsqlgv`fbajojwzfmkbm`f`bqffqp*-#Wkf#`loof`wPfbq`k#bm`jfmwf{jpwfgellwfq#kbmgofqsqjmwfg`lmplofFbpwfqmf{slqwptjmgltp@kbmmfojoofdbomfvwqbopvddfpw\\kfbgfqpjdmjmd-kwno!=pfwwofgtfpwfqm`bvpjmd.tfahjw`objnfgIvpwj`f`kbswfquj`wjnpWklnbp#nlyjoobsqlnjpfsbqwjfpfgjwjlmlvwpjgf9ebopf/kvmgqfgLoznsj`\\avwwlmbvwklqpqfb`kfg`kqlmj`gfnbmgppf`lmgpsqlwf`wbglswfgsqfsbqfmfjwkfqdqfbwozdqfbwfqlufqboojnsqluf`lnnbmgpsf`jbopfbq`k-tlqpkjsevmgjmdwklvdkwkjdkfpwjmpwfbgvwjojwzrvbqwfq@vowvqfwfpwjmd`ofbqozf{slpfgAqltpfqojafqbo~#`bw`kSqlif`wf{bnsofkjgf+*8EolqjgbbmptfqpbooltfgFnsfqlqgfefmpfpfqjlvpeqffglnPfufqbo.avwwlmEvqwkfqlvw#le#">#mvoowqbjmfgGfmnbqhuljg+3*,boo-ipsqfufmwQfrvfpwPwfskfm\t\tTkfm#lapfquf?,k1=\x0e\tNlgfqm#sqlujgf!#bow>!alqgfqp-\t\tElq#\t\tNbmz#bqwjpwpsltfqfgsfqelqnej`wjlmwzsf#lenfgj`bowj`hfwplsslpfg@lvm`jotjwmfppivpwj`fDflqdf#Afodjvn---?,b=wtjwwfqmlwbaoztbjwjmdtbqebqf#Lwkfq#qbmhjmdskqbpfpnfmwjlmpvqujufp`klobq?,s=\x0e\t#@lvmwqzjdmlqfgolpp#leivpw#bpDflqdjbpwqbmdf?kfbg=?pwlssfg2$^*8\x0e\tjpobmgpmlwbaofalqgfq9ojpw#le`bqqjfg233/333?,k0=\t#pfufqboaf`lnfppfof`w#tfggjmd33-kwnonlmbq`klee#wkfwfb`kfqkjdkoz#ajloldzojef#lelq#fufmqjpf#le%qbrvl8sovplmfkvmwjmd+wklvdkGlvdobpiljmjmd`jq`ofpElq#wkfBm`jfmwUjfwmbnufkj`ofpv`k#bp`qzpwboubovf#>Tjmgltpfmilzfgb#pnboobppvnfg?b#jg>!elqfjdm#Boo#qjklt#wkfGjpsobzqfwjqfgkltfufqkjggfm8abwwofppffhjmd`bajmfwtbp#mlwollh#bw`lmgv`wdfw#wkfIbmvbqzkbssfmpwvqmjmdb9klufqLmojmf#Eqfm`k#ob`hjmdwzsj`bof{wqb`wfmfnjfpfufm#jedfmfqbwgf`jgfgbqf#mlw,pfbq`kafojfep.jnbdf9ol`bwfgpwbwj`-oldjm!=`lmufqwujlofmwfmwfqfgejqpw!=`jq`vjwEjmobmg`kfnjpwpkf#tbp23s{8!=bp#pv`kgjujgfg?,psbm=tjoo#afojmf#leb#dqfbwnzpwfqz,jmgf{-eboojmdgvf#wl#qbjotbz`loofdfnlmpwfqgfp`fmwjw#tjwkmv`ofbqIftjpk#sqlwfpwAqjwjpkeoltfqpsqfgj`wqfelqnpavwwlm#tkl#tbpof`wvqfjmpwbmwpvj`jgfdfmfqj`sfqjlgpnbqhfwpPl`jbo#ejpkjmd`lnajmfdqbskj`tjmmfqp?aq#,=?az#wkf#MbwvqboSqjub`z`llhjfplvw`lnfqfploufPtfgjpkaqjfeozSfqpjbmpl#nv`k@fmwvqzgfsj`wp`lovnmpklvpjmdp`qjswpmf{w#wlafbqjmdnbssjmdqfujpfgiRvfqz+.tjgwk9wjwof!=wllowjsPf`wjlmgfpjdmpWvqhjpkzlvmdfq-nbw`k+~*+*8\t\tavqmjmdlsfqbwfgfdqffpplvq`f>Qj`kbqg`olpfozsobpwj`fmwqjfp?,wq=\x0e\t`lolq9 vo#jg>!slppfppqloojmdskzpj`pebjojmdf{f`vwf`lmwfpwojmh#wlGfebvow?aq#,=\t9#wqvf/`kbqwfqwlvqjpn`obppj`sql`ffgf{sobjm?,k2=\x0e\tlmojmf-<{no#ufkfosjmdgjbnlmgvpf#wkfbjqojmffmg#..=*-bwwq+qfbgfqpklpwjmd eeeeeeqfbojyfUjm`fmwpjdmbop#pq`>!,Sqlgv`wgfpsjwfgjufqpfwfoojmdSvaoj`#kfog#jmIlpfsk#wkfbwqfbeef`wp?pwzof=b#obqdfglfpm$wobwfq/#Fofnfmwebuj`lm`qfbwlqKvmdbqzBjqslqwpff#wkfpl#wkbwNj`kbfoPzpwfnpSqldqbnp/#bmg##tjgwk>f%rvlw8wqbgjmdofew!=\tsfqplmpDlogfm#Beebjqpdqbnnbqelqnjmdgfpwqlzjgfb#le`bpf#lelogfpw#wkjp#jp-pq`#>#`bqwllmqfdjpwq@lnnlmpNvpojnpTkbw#jpjm#nbmznbqhjmdqfufbopJmgffg/frvbooz,pklt\\blvwgllqfp`bsf+Bvpwqjbdfmfwj`pzpwfn/Jm#wkf#pjwwjmdKf#boplJpobmgpB`bgfnz\t\n\n?"..Gbmjfo#ajmgjmdaol`h!=jnslpfgvwjojyfBaqbkbn+f{`fswxtjgwk9svwwjmd*-kwno+\x7f\x7f#X^8\tGBWBX#)hjw`kfmnlvmwfgb`wvbo#gjbof`wnbjmoz#\\aobmh$jmpwboof{sfqwpje+wzsfJw#bopl%`lsz8#!=Wfqnpalqm#jmLswjlmpfbpwfqmwbohjmd`lm`fqmdbjmfg#lmdljmdivpwjez`qjwj`peb`wlqzjwp#ltmbppbvowjmujwfgobpwjmdkjp#ltmkqfe>!,!#qfo>!gfufols`lm`fqwgjbdqbngloobqp`ovpwfqsks<jg>bo`lklo*8~*+*8vpjmd#b=?psbm=ufppfopqfujuboBggqfppbnbwfvqbmgqljgboofdfgjoomfpptbohjmd`fmwfqprvbojeznbw`kfpvmjejfgf{wjm`wGfefmpfgjfg#jm\t\n?"..#`vpwlnpojmhjmdOjwwof#Allh#lefufmjmdnjm-ip<bqf#wkfhlmwbhwwlgbz$p-kwno!#wbqdfw>tfbqjmdBoo#Qjd8\t~*+*8qbjpjmd#Bopl/#`qv`jbobalvw!=gf`obqf..=\t?p`ejqfel{bp#nv`kbssojfpjmgf{/#p/#avw#wzsf#>#\t\x0e\t?"..wltbqgpQf`lqgpSqjubwfElqfjdmSqfnjfq`klj`fpUjqwvboqfwvqmp@lnnfmwSltfqfgjmojmf8slufqwz`kbnafqOjujmd#ulovnfpBmwklmzoldjm!#QfobwfgF`lmlnzqfb`kfp`vwwjmddqbujwzojef#jm@kbswfq.pkbgltMlwbaof?,wg=\x0e\t#qfwvqmpwbgjvntjgdfwpubqzjmdwqbufopkfog#aztkl#bqftlqh#jmeb`vowzbmdvobqtkl#kbgbjqslqwwltm#le\t\tPlnf#$`oj`h$`kbqdfphfztlqgjw#tjoo`jwz#le+wkjp*8Bmgqft#vmjrvf#`kf`hfglq#nlqf033s{8#qfwvqm8qpjlm>!sovdjmptjwkjm#kfqpfoePwbwjlmEfgfqboufmwvqfsvaojpkpfmw#wlwfmpjlmb`wqfpp`lnf#wlejmdfqpGvhf#lesflsof/f{soljwtkbw#jpkbqnlmzb#nbilq!9!kwwsjm#kjp#nfmv!=\tnlmwkozleej`fq`lvm`jodbjmjmdfufm#jmPvnnbqzgbwf#leolzbowzejwmfppbmg#tbpfnsfqlqpvsqfnfPf`lmg#kfbqjmdQvppjbmolmdfpwBoafqwbobwfqbopfw#le#pnboo!=-bssfmggl#tjwkefgfqboabmh#leafmfbwkGfpsjwf@bsjwbodqlvmgp*/#bmg#sfq`fmwjw#eqln`olpjmd`lmwbjmJmpwfbgejewffmbp#tfoo-zbkll-qfpslmgejdkwfqlap`vqfqfeof`wlqdbmj`>#Nbwk-fgjwjmdlmojmf#sbggjmdb#tkloflmfqqlqzfbq#lefmg#le#abqqjfqtkfm#jwkfbgfq#klnf#leqfpvnfgqfmbnfgpwqlmd=kfbwjmdqfwbjmp`olvgeqtbz#le#Nbq`k#2hmltjmdjm#sbqwAfwtffmofpplmp`olpfpwujqwvboojmhp!=`qlppfgFMG#..=ebnlvp#btbqgfgOj`fmpfKfbowk#ebjqoz#tfbowkznjmjnboBeqj`bm`lnsfwfobafo!=pjmdjmdebqnfqpAqbpjo*gjp`vppqfsob`fDqfdlqzelmw#`lsvqpvfgbssfbqpnbhf#vsqlvmgfgalwk#leaol`hfgpbt#wkfleej`fp`lolvqpje+gl`vtkfm#kffmelq`fsvpk+evBvdvpw#VWE.;!=Ebmwbpzjm#nlpwjmivqfgVpvboozebqnjmd`olpvqflaif`w#gfefm`fvpf#le#Nfgj`bo?algz=\tfujgfmwaf#vpfghfz@lgfpj{wffmJpobnj` 333333fmwjqf#tjgfoz#b`wjuf#+wzsflelmf#`bm`lolq#>psfbhfqf{wfmgpSkzpj`pwfqqbjm?walgz=evmfqboujftjmdnjggof#`qj`hfwsqlskfwpkjewfggl`wlqpQvppfoo#wbqdfw`lnsb`wbodfaqbpl`jbo.avoh#lenbm#bmg?,wg=\t#kf#ofew*-ubo+*ebopf*8oldj`boabmhjmdklnf#wlmbnjmd#Bqjylmb`qfgjwp*8\t~*8\telvmgfqjm#wvqm@loojmpafelqf#Avw#wkf`kbqdfgWjwof!=@bswbjmpsfoofgdlggfppWbd#..=Bggjmd9avw#tbpQf`fmw#sbwjfmwab`h#jm>ebopf%Ojm`lomtf#hmlt@lvmwfqIvgbjpnp`qjsw#bowfqfg$^*8\t##kbp#wkfvm`ofbqFufmw$/alwk#jmmlw#boo\t\t?"..#sob`jmdkbqg#wl#`fmwfqplqw#le`ojfmwppwqffwpAfqmbqgbppfqwpwfmg#wlebmwbpzgltm#jmkbqalvqEqffglniftfoqz,balvw--pfbq`kofdfmgpjp#nbgfnlgfqm#lmoz#lmlmoz#wljnbdf!#ojmfbq#sbjmwfqbmg#mlwqbqfoz#b`qlmzngfojufqpklqwfq33%bns8bp#nbmztjgwk>!,)#?"X@wjwof#>le#wkf#oltfpw#sj`hfg#fp`bsfgvpfp#lesflsofp#Svaoj`Nbwwkftwb`wj`pgbnbdfgtbz#elqobtp#lefbpz#wl#tjmgltpwqlmd##pjnsof~`bw`k+pfufmwkjmelal{tfmw#wlsbjmwfg`jwjyfmJ#glm$wqfwqfbw-#Plnf#tt-!*8\talnajmdnbjowl9nbgf#jm-#Nbmz#`bqqjfp\x7f\x7fx~8tjtlqh#lepzmlmzngfefbwpebulqfglswj`bosbdfWqbvmofpp#pfmgjmdofew!=?`lnP`lqBoo#wkfiRvfqz-wlvqjpw@obppj`ebopf!#Tjokfonpvavqapdfmvjmfajpklsp-psojw+dolabo#elooltpalgz#lemlnjmbo@lmwb`wpf`vobqofew#wl`kjfeoz.kjggfm.abmmfq?,oj=\t\t-#Tkfm#jm#alwkgjpnjppF{solqfbotbzp#ujb#wkfpsb/]lotfoebqfqvojmd#bqqbmdf`bswbjmkjp#plmqvof#lekf#wllhjwpfoe/>3%bns8+`boofgpbnsofpwl#nbhf`ln,sbdNbqwjm#Hfmmfgzb``fswpevoo#lekbmgofgAfpjgfp,,..=?,baof#wlwbqdfwpfppfm`fkjn#wl#jwp#az#`lnnlm-njmfqbowl#wbhftbzp#wlp-lqd,obgujpfgsfmbowzpjnsof9je#wkfzOfwwfqpb#pklqwKfqafqwpwqjhfp#dqlvsp-ofmdwkeojdkwplufqobspoltoz#ofppfq#pl`jbo#?,s=\t\n\njw#jmwlqbmhfg#qbwf#levo=\x0e\t##bwwfnswsbjq#lenbhf#jwHlmwbhwBmwlmjlkbujmd#qbwjmdp#b`wjufpwqfbnpwqbssfg!*-`pp+klpwjofofbg#wlojwwof#dqlvsp/Sj`wvqf..=\x0e\t\x0e\t#qltp>!#laif`wjmufqpf?ellwfq@vpwlnU=?_,p`qploujmd@kbnafqpobufqztlvmgfgtkfqfbp">#$vmgelq#boosbqwoz#.qjdkw9Bqbajbmab`hfg#`fmwvqzvmjw#lenlajof.Fvqlsf/jp#klnfqjph#legfpjqfg@ojmwlm`lpw#lebdf#le#af`lnf#mlmf#les%rvlw8Njggof#fbg$*X3@qjwj`ppwvgjlp=%`lsz8dqlvs!=bppfnaonbhjmd#sqfppfgtjgdfw-sp9!#<#qfavjowaz#plnfElqnfq#fgjwlqpgfobzfg@bmlmj`kbg#wkfsvpkjmd`obpp>!avw#bqfsbqwjboAbazolmalwwln#`bqqjfq@lnnbmgjwp#vpfBp#tjwk`lvqpfpb#wkjqggfmlwfpbopl#jmKlvpwlm13s{8!=b``vpfgglvaof#dlbo#leEbnlvp#*-ajmg+sqjfpwp#Lmojmfjm#Ivozpw#(#!d`lmpvowgf`jnbokfosevoqfujufgjp#ufqzq$($jswolpjmd#efnbofpjp#boplpwqjmdpgbzp#lebqqjuboevwvqf#?laif`welq`jmdPwqjmd+!#,=\t\n\nkfqf#jpfm`lgfg-##Wkf#aboollmglmf#az,`lnnlmad`lolqobt#le#Jmgjbmbbuljgfgavw#wkf1s{#0s{irvfqz-bewfq#bsloj`z-nfm#bmgellwfq.>#wqvf8elq#vpfp`qffm-Jmgjbm#jnbdf#>ebnjoz/kwws9,,#%maps8gqjufqpfwfqmbopbnf#bpmlwj`fgujftfqp~*+*8\t#jp#nlqfpfbplmpelqnfq#wkf#mftjp#ivpw`lmpfmw#Pfbq`ktbp#wkftkz#wkfpkjssfgaq=?aq=tjgwk9#kfjdkw>nbgf#le`vjpjmfjp#wkbwb#ufqz#Bgnjqbo#ej{fg8mlqnbo#NjppjlmSqfpp/#lmwbqjl`kbqpfwwqz#wl#jmubgfg>!wqvf!psb`jmdjp#nlpwb#nlqf#wlwboozeboo#le~*8\x0e\t##jnnfmpfwjnf#jmpfw#lvwpbwjpezwl#ejmggltm#wlolw#le#Sobzfqpjm#Ivmfrvbmwvnmlw#wkfwjnf#wlgjpwbmwEjmmjpkpq`#>#+pjmdof#kfos#leDfqnbm#obt#bmgobafofgelqfpwp`llhjmdpsb`f!=kfbgfq.tfoo#bpPwbmofzaqjgdfp,dolabo@qlbwjb#Balvw#X3^8\t##jw/#bmgdqlvsfgafjmd#b*xwkqltkf#nbgfojdkwfqfwkj`boEEEEEE!alwwln!ojhf#b#fnsolzpojuf#jmbp#pffmsqjmwfqnlpw#leva.ojmhqfif`wpbmg#vpfjnbdf!=pv``ffgeffgjmdMv`ofbqjmelqnbwl#kfosTlnfm$pMfjwkfqNf{j`bmsqlwfjm?wbaof#az#nbmzkfbowkzobtpvjwgfujpfg-svpk+xpfoofqppjnsoz#Wkqlvdk-`llhjf#Jnbdf+logfq!=vp-ip!=#Pjm`f#vmjufqpobqdfq#lsfm#wl"..#fmgojfp#jm$^*8\x0e\t##nbqhfwtkl#jp#+!GLN@lnbmbdfglmf#elqwzsfle#Hjmdglnsqlejwpsqlslpfwl#pklt`fmwfq8nbgf#jwgqfppfgtfqf#jmnj{wvqfsqf`jpfbqjpjmdpq`#>#$nbhf#b#pf`vqfgAbswjpwulwjmd#\t\n\nubq#Nbq`k#1dqft#vs@ojnbwf-qfnlufphjoofgtbz#wkf?,kfbg=eb`f#leb`wjmd#qjdkw!=wl#tlqhqfgv`fpkbp#kbgfqf`wfgpklt+*8b`wjlm>allh#lebm#bqfb>>#!kww?kfbgfq\t?kwno=`lmelqneb`jmd#`llhjf-qfoz#lmklpwfg#-`vpwlnkf#tfmwavw#elqpsqfbg#Ebnjoz#b#nfbmplvw#wkfelqvnp-ellwbdf!=Nlajo@ofnfmwp!#jg>!bp#kjdkjmwfmpf..=?"..efnbof#jp#pffmjnsojfgpfw#wkfb#pwbwfbmg#kjpebpwfpwafpjgfpavwwlm\\alvmgfg!=?jnd#Jmelal{fufmwp/b#zlvmdbmg#bqfMbwjuf#`kfbsfqWjnflvwbmg#kbpfmdjmfptlm#wkf+nlpwozqjdkw9#ejmg#b#.alwwlnSqjm`f#bqfb#lenlqf#lepfbq`k\\mbwvqf/ofdboozsfqjlg/obmg#lelq#tjwkjmgv`fgsqlujmdnjppjofol`boozBdbjmpwwkf#tbzh%rvlw8s{8!=\x0e\tsvpkfg#babmglmmvnfqbo@fqwbjmJm#wkjpnlqf#jmlq#plnfmbnf#jpbmg/#jm`qltmfgJPAM#3.`qfbwfpL`wlafqnbz#mlw`fmwfq#obwf#jmGfefm`ffmb`wfgtjpk#wlaqlbgoz`llojmdlmolbg>jw-#Wkfqf`lufqNfnafqpkfjdkw#bppvnfp?kwno=\tsflsof-jm#lmf#>tjmgltellwfq\\b#dllg#qfhobnblwkfqp/wl#wkjp\\`llhjfsbmfo!=Olmglm/gfejmfp`qvpkfgabswjpn`lbpwbopwbwvp#wjwof!#nluf#wlolpw#jmafwwfq#jnsojfpqjuboqzpfqufqp#PzpwfnSfqkbspfp#bmg#`lmwfmgeoltjmdobpwfg#qjpf#jmDfmfpjpujft#leqjpjmd#pffn#wlavw#jm#ab`hjmdkf#tjoodjufm#bdjujmd#`jwjfp-eolt#le#Obwfq#boo#avwKjdktbzlmoz#azpjdm#lekf#glfpgjeefqpabwwfqz%bns8obpjmdofpwkqfbwpjmwfdfqwbhf#lmqfevpfg`boofg#>VP%bnsPff#wkfmbwjufpaz#wkjppzpwfn-kfbg#le9klufq/ofpajbmpvqmbnfbmg#boo`lnnlm,kfbgfq\\\\sbqbnpKbqubqg,sj{fo-qfnlubopl#olmdqlof#leiljmwozphzp`qbVmj`lgfaq#,=\x0e\tBwobmwbmv`ofvp@lvmwz/svqfoz#`lvmw!=fbpjoz#avjog#blm`oj`hb#djufmsljmwfqk%rvlw8fufmwp#fopf#x\tgjwjlmpmlt#wkf/#tjwk#nbm#tkllqd,Tfalmf#bmg`buboqzKf#gjfgpfbwwof33/333#xtjmgltkbuf#wlje+tjmgbmg#jwpplofoz#n%rvlw8qfmftfgGfwqljwbnlmdpwfjwkfq#wkfn#jmPfmbwlqVp?,b=?Hjmd#leEqbm`jp.sqlgv`kf#vpfgbqw#bmgkjn#bmgvpfg#azp`lqjmdbw#klnfwl#kbufqfobwfpjajojwzeb`wjlmAveebolojmh!=?tkbw#kfeqff#wl@jwz#le`lnf#jmpf`wlqp`lvmwfglmf#gbzmfqulvpprvbqf#~8je+dljm#tkbwjnd!#bojp#lmozpfbq`k,wvfpgbzollpfozPlolnlmpf{vbo#.#?b#kqnfgjvn!GL#MLW#Eqbm`f/tjwk#b#tbq#bmgpf`lmg#wbhf#b#=\x0e\t\x0e\t\x0e\tnbqhfw-kjdktbzglmf#jm`wjujwz!obpw!=laojdfgqjpf#wl!vmgfejnbgf#wl#Fbqoz#sqbjpfgjm#jwp#elq#kjpbwkofwfIvsjwfqZbkll"#wfqnfg#pl#nbmzqfbooz#p-#Wkf#b#tlnbm<ubovf>gjqf`w#qjdkw!#aj`z`ofb`jmd>!gbz#bmgpwbwjmdQbwkfq/kjdkfq#Leej`f#bqf#mltwjnfp/#tkfm#b#sbz#elqlm#wkjp.ojmh!=8alqgfqbqlvmg#bmmvbo#wkf#Mftsvw#wkf-`ln!#wbhjm#wlb#aqjfe+jm#wkfdqlvsp-8#tjgwkfmyznfppjnsof#jm#obwfxqfwvqmwkfqbszb#sljmwabmmjmdjmhp!=\t+*8!#qfb#sob`f_v330@bbalvw#bwq=\x0e\t\n\n``lvmw#djufp#b?P@QJSWQbjotbzwkfnfp,wlloal{AzJg+!{kvnbmp/tbw`kfpjm#plnf#je#+tj`lnjmd#elqnbwp#Vmgfq#avw#kbpkbmgfg#nbgf#azwkbm#jmefbq#legfmlwfg,jeqbnfofew#jmulowbdfjm#fb`kb%rvlw8abpf#leJm#nbmzvmgfqdlqfdjnfpb`wjlm#?,s=\x0e\t?vpwlnUb8%dw8?,jnslqwplq#wkbwnlpwoz#%bns8qf#pjyf>!?,b=?,kb#`obppsbppjufKlpw#>#TkfwkfqefqwjofUbqjlvp>X^8+ev`bnfqbp,=?,wg=b`wp#bpJm#plnf=\x0e\t\x0e\t?"lqdbmjp#?aq#,=Afjijmd`bwbo/Lgfvwp`kfvqlsfvfvphbqbdbfjodfpufmphbfpsb/]bnfmpbifvpvbqjlwqbabiln/E{j`ls/Mdjmbpjfnsqfpjpwfnbl`wvaqfgvqbmwfb/]bgjqfnsqfpbnlnfmwlmvfpwqlsqjnfqbwqbu/Epdqb`jbpmvfpwqbsql`fplfpwbglp`bojgbgsfqplmbm/Vnfqlb`vfqgln/Vpj`bnjfnaqllefqwbpbodvmlpsb/Apfpfifnsolgfqf`klbgfn/Mpsqjubglbdqfdbqfmob`fpslpjaofklwfofppfujoobsqjnfql/Vowjnlfufmwlpbq`kjul`vowvqbnvifqfpfmwqbgbbmvm`jlfnabqdlnfq`bgldqbmgfpfpwvgjlnfilqfpefaqfqlgjpf/]lwvqjpnl`/_gjdlslqwbgbfpsb`jlebnjojbbmwlmjlsfqnjwfdvbqgbqbodvmbpsqf`jlpbodvjfmpfmwjglujpjwbpw/Awvol`lml`fqpfdvmgl`lmpfileqbm`jbnjmvwlppfdvmgbwfmfnlpfef`wlpn/Mobdbpfpj/_mqfujpwbdqbmbgb`lnsqbqjmdqfpldbq`/Abb``j/_mf`vbglqrvjfmfpjm`ovplgfafq/Mnbwfqjbklnaqfpnvfpwqbslgq/Abnb/]bmb/Vowjnbfpwbnlplej`jbowbnajfmmjmd/Vmpbovglpslgfnlpnfilqbqslpjwjlmavpjmfppklnfsbdfpf`vqjwzobmdvbdfpwbmgbqg`bnsbjdmefbwvqfp`bwfdlqzf{wfqmbo`kjogqfmqfpfqufgqfpfbq`kf{`kbmdfebulqjwfwfnsobwfnjojwbqzjmgvpwqzpfquj`fpnbwfqjbosqlgv`wpy.jmgf{9`lnnfmwpplewtbqf`lnsofwf`bofmgbqsobwelqnbqwj`ofpqfrvjqfgnlufnfmwrvfpwjlmavjogjmdslojwj`pslppjaofqfojdjlmskzpj`boeffgab`hqfdjpwfqsj`wvqfpgjpbaofgsqlwl`lobvgjfm`fpfwwjmdpb`wjujwzfofnfmwpofbqmjmdbmzwkjmdbapwqb`wsqldqfpplufqujftnbdbyjmff`lmlnj`wqbjmjmdsqfppvqfubqjlvp#?pwqlmd=sqlsfqwzpklssjmdwldfwkfqbgubm`fgafkbujlqgltmolbgefbwvqfgellwaboopfof`wfgObmdvbdfgjpwbm`fqfnfnafqwqb`hjmdsbpptlqgnlgjejfgpwvgfmwpgjqf`wozejdkwjmdmlqwkfqmgbwbabpfefpwjuboaqfbhjmdol`bwjlmjmwfqmfwgqlsgltmsqb`wj`ffujgfm`fevm`wjlmnbqqjbdfqfpslmpfsqlaofnpmfdbwjufsqldqbnpbmbozpjpqfofbpfgabmmfq!=svq`kbpfsloj`jfpqfdjlmbo`qfbwjufbqdvnfmwallhnbqhqfefqqfq`kfnj`bogjujpjlm`booab`hpfsbqbwfsqlif`wp`lmeoj`wkbqgtbqfjmwfqfpwgfojufqznlvmwbjmlawbjmfg>#ebopf8elq+ubq#b``fswfg`bsb`jwz`lnsvwfqjgfmwjwzbjq`qbewfnsolzfgsqlslpfgglnfpwj`jm`ovgfpsqlujgfgklpsjwboufqwj`bo`loobspfbssqlb`ksbqwmfqpoldl!=?bgbvdkwfqbvwklq!#`vowvqboebnjojfp,jnbdfp,bppfnaozsltfqevowfb`kjmdejmjpkfggjpwqj`w`qjwj`bo`dj.ajm,svqslpfpqfrvjqfpfof`wjlmaf`lnjmdsqlujgfpb`bgfnj`f{fq`jpfb`wvbooznfgj`jmf`lmpwbmwb``jgfmwNbdbyjmfgl`vnfmwpwbqwjmdalwwln!=lapfqufg9#%rvlw8f{wfmgfgsqfujlvpPlewtbqf`vpwlnfqgf`jpjlmpwqfmdwkgfwbjofgpojdkwozsobmmjmdwf{wbqfb`vqqfm`zfufqzlmfpwqbjdkwwqbmpefqslpjwjufsqlgv`fgkfqjwbdfpkjssjmdbaplovwfqf`fjufgqfofubmwavwwlm!#ujlofm`fbmztkfqfafmfejwpobvm`kfgqf`fmwozboojbm`felooltfgnvowjsofavoofwjmjm`ovgfgl``vqqfgjmwfqmbo\'+wkjp*-qfsvaoj`=?wq=?wg`lmdqfppqf`lqgfgvowjnbwfplovwjlm?vo#jg>!gjp`lufqKlnf?,b=tfapjwfpmfwtlqhpbowklvdkfmwjqfoznfnlqjbonfppbdfp`lmwjmvfb`wjuf!=plnftkbwuj`wlqjbTfpwfqm##wjwof>!Ol`bwjlm`lmwqb`wujpjwlqpGltmolbgtjwklvw#qjdkw!=\tnfbpvqfptjgwk#>#ubqjbaofjmuloufgujqdjmjbmlqnboozkbssfmfgb``lvmwppwbmgjmdmbwjlmboQfdjpwfqsqfsbqfg`lmwqlopb``vqbwfajqwkgbzpwqbwfdzleej`jbodqbskj`p`qjnjmboslppjaoz`lmpvnfqSfqplmbopsfbhjmdubojgbwfb`kjfufg-isd!#,=nb`kjmfp?,k1=\t##hfztlqgpeqjfmgozaqlwkfqp`lnajmfglqjdjmbo`lnslpfgf{sf`wfgbgfrvbwfsbhjpwbmeloolt!#ubovbaof?,obafo=qfobwjufaqjmdjmdjm`qfbpfdlufqmlqsovdjmp,Ojpw#le#Kfbgfq!=!#mbnf>!#+%rvlw8dqbgvbwf?,kfbg=\t`lnnfq`fnbobzpjbgjqf`wlqnbjmwbjm8kfjdkw9p`kfgvof`kbmdjmdab`h#wl#`bwkloj`sbwwfqmp`lolq9# dqfbwfpwpvssojfpqfojbaof?,vo=\t\n\n?pfof`w#`jwjyfmp`olwkjmdtbw`kjmd?oj#jg>!psf`jej``bqqzjmdpfmwfm`f?`fmwfq=`lmwqbpwwkjmhjmd`bw`k+f*plvwkfqmNj`kbfo#nfq`kbmw`bqlvpfosbggjmd9jmwfqjlq-psojw+!ojybwjlmL`wlafq#*xqfwvqmjnsqlufg..%dw8\t\t`lufqbdf`kbjqnbm-smd!#,=pvaif`wpQj`kbqg#tkbwfufqsqlabaozqf`lufqzabpfabooivgdnfmw`lmmf`w--`pp!#,=#tfapjwfqfslqwfggfebvow!,=?,b=\x0e\tfof`wqj`p`lwobmg`qfbwjlmrvbmwjwz-#JPAM#3gjg#mlw#jmpwbm`f.pfbq`k.!#obmd>!psfbhfqp@lnsvwfq`lmwbjmpbq`kjufpnjmjpwfqqfb`wjlmgjp`lvmwJwbojbml`qjwfqjbpwqlmdoz9#$kwws9$p`qjsw$`lufqjmdleefqjmdbssfbqfgAqjwjpk#jgfmwjezEb`fallhmvnfqlvpufkj`ofp`lm`fqmpBnfqj`bmkbmgojmdgju#jg>!Tjoojbn#sqlujgfq\\`lmwfmwb``vqb`zpf`wjlm#bmgfqplmeof{jaof@bwfdlqzobtqfm`f?p`qjsw=obzlvw>!bssqlufg#nb{jnvnkfbgfq!=?,wbaof=Pfquj`fpkbnjowlm`vqqfmw#`bmbgjbm`kbmmfop,wkfnfp,,bqwj`oflswjlmboslqwvdboubovf>!!jmwfqubotjqfofppfmwjwofgbdfm`jfpPfbq`k!#nfbpvqfgwklvpbmgpsfmgjmd%kfoojs8mft#Gbwf!#pjyf>!sbdfMbnfnjggof!#!#,=?,b=kjggfm!=pfrvfm`fsfqplmbolufqeoltlsjmjlmpjoojmljpojmhp!=\t\n?wjwof=ufqpjlmppbwvqgbzwfqnjmbojwfnsqlsfmdjmffqpf`wjlmpgfpjdmfqsqlslpbo>!ebopf!Fpsb/]loqfofbpfppvanjw!#fq%rvlw8bggjwjlmpznswlnplqjfmwfgqfplvq`fqjdkw!=?sofbpvqfpwbwjlmpkjpwlqz-ofbujmd##alqgfq>`lmwfmwp`fmwfq!=-\t\tPlnf#gjqf`wfgpvjwbaofavodbqjb-pklt+*8gfpjdmfgDfmfqbo#`lm`fswpF{bnsofptjoojbnpLqjdjmbo!=?psbm=pfbq`k!=lsfqbwlqqfrvfpwpb#%rvlw8booltjmdGl`vnfmwqfujpjlm-#\t\tWkf#zlvqpfoe@lmwb`w#nj`kjdbmFmdojpk#`lovnajbsqjlqjwzsqjmwjmdgqjmhjmdeb`jojwzqfwvqmfg@lmwfmw#leej`fqpQvppjbm#dfmfqbwf.;;6:.2!jmgj`bwfebnjojbq#rvbojwznbqdjm93#`lmwfmwujftslqw`lmwb`wp.wjwof!=slqwbaof-ofmdwk#fojdjaofjmuloufpbwobmwj`lmolbg>!gfebvow-pvssojfgsbznfmwpdolppbqz\t\tBewfq#dvjgbm`f?,wg=?wgfm`lgjmdnjggof!=`bnf#wl#gjpsobzpp`lwwjpkilmbwkbmnbilqjwztjgdfwp-`ojmj`bowkbjobmgwfb`kfqp?kfbg=\t\nbeef`wfgpvsslqwpsljmwfq8wlPwqjmd?,pnboo=lhobklnbtjoo#af#jmufpwlq3!#bow>!klojgbzpQfplvq`foj`fmpfg#+tkj`k#-#Bewfq#`lmpjgfqujpjwjmdf{solqfqsqjnbqz#pfbq`k!#bmgqljg!rvj`hoz#nffwjmdpfpwjnbwf8qfwvqm#8`lolq9 #kfjdkw>bssqlubo/#%rvlw8#`kf`hfg-njm-ip!nbdmfwj`=?,b=?,kelqf`bpw-#Tkjof#wkvqpgbzgufqwjpf%fb`vwf8kbp@obppfubovbwflqgfqjmdf{jpwjmdsbwjfmwp#Lmojmf#`lolqbglLswjlmp!`bnsafoo?"..#fmg?,psbm=??aq#,=\x0e\t\\slsvsp\x7fp`jfm`fp/%rvlw8#rvbojwz#Tjmgltp#bppjdmfgkfjdkw9#?a#`obppof%rvlw8#ubovf>!#@lnsbmzf{bnsofp?jeqbnf#afojfufpsqfpfmwpnbqpkboosbqw#le#sqlsfqoz*-\t\tWkf#wb{lmlnznv`k#le#?,psbm=\t!#gbwb.pqwvdv/Fpp`qlooWl#sqlif`w?kfbg=\x0e\tbwwlqmfzfnskbpjppslmplqpebm`zal{tlqog$p#tjogojef`kf`hfg>pfppjlmpsqldqbnns{8elmw.#Sqlif`wilvqmbopafojfufgub`bwjlmwklnsplmojdkwjmdbmg#wkf#psf`jbo#alqgfq>3`kf`hjmd?,walgz=?avwwlm#@lnsofwf`ofbqej{\t?kfbg=\tbqwj`of#?pf`wjlmejmgjmdpqlof#jm#slsvobq##L`wlafqtfapjwf#f{slpvqfvpfg#wl##`kbmdfplsfqbwfg`oj`hjmdfmwfqjmd`lnnbmgpjmelqnfg#mvnafqp##?,gju=`qfbwjmdlmPvanjwnbqzobmg`loofdfpbmbozwj`ojpwjmdp`lmwb`w-olddfgJmbgujplqzpjaojmdp`lmwfmw!p%rvlw8*p-#Wkjp#sb`hbdfp`kf`hal{pvddfpwpsqfdmbmwwlnlqqltpsb`jmd>j`lm-smdibsbmfpf`lgfabpfavwwlm!=dbnaojmdpv`k#bp#/#tkjof#?,psbm=#njpplvqjpslqwjmdwls92s{#-?,psbm=wfmpjlmptjgwk>!1obyzolbgmlufnafqvpfg#jm#kfjdkw>!`qjsw!=\t%maps8?,?wq=?wg#kfjdkw91,sqlgv`w`lvmwqz#jm`ovgf#ellwfq!#%ow8"..#wjwof!=?,irvfqz-?,elqn=\t+\vBl\bQ\x7f*+\vUm\x05Gx*kqubwphjjwbojbmlqln/Nm(ow/Pqh/Kf4K4]4C5dwbnaj/Emmlwj`jbpnfmpbifpsfqplmbpgfqf`klpmb`jlmbopfquj`jl`lmwb`wlvpvbqjlpsqldqbnbdlajfqmlfnsqfpbpbmvm`jlpubofm`jb`lolnajbgfpsv/Epgfslqwfpsqlzf`wlsqlgv`wls/Vaoj`lmlplwqlpkjpwlqjbsqfpfmwfnjoolmfpnfgjbmwfsqfdvmwbbmwfqjlqqf`vqplpsqlaofnbpbmwjbdlmvfpwqlplsjmj/_mjnsqjnjqnjfmwqbpbn/Eqj`bufmgfglqpl`jfgbgqfpsf`wlqfbojybqqfdjpwqlsbobaqbpjmwfq/Epfmwlm`fpfpsf`jbonjfnaqlpqfbojgbg`/_qglabybqbdlybs/Mdjmbppl`jbofpaolrvfbqdfpwj/_mborvjofqpjpwfnbp`jfm`jbp`lnsofwlufqpj/_m`lnsofwbfpwvgjlps/Vaoj`blaifwjulboj`bmwfavp`bglq`bmwjgbgfmwqbgbpb``jlmfpbq`kjulppvsfqjlqnbzlq/Abbofnbmjbevm`j/_m/Vowjnlpkb`jfmglbrvfoolpfgj`j/_mefqmbmglbnajfmwfeb`fallhmvfpwqbp`ojfmwfpsql`fplpabpwbmwfsqfpfmwbqfslqwbq`lmdqfplsvaoj`bq`lnfq`jl`lmwqbwli/_ufmfpgjpwqjwlw/E`mj`b`lmivmwlfmfqd/Abwqbabibqbpwvqjbpqf`jfmwfvwjojybqalofw/Ampboubglq`lqqf`wbwqbabilpsqjnfqlpmfdl`jlpojafqwbggfwboofpsbmwboobsq/_{jnlbonfq/Abbmjnbofprvj/Emfp`lqby/_mpf``j/_mavp`bmglls`jlmfpf{wfqjlq`lm`fswlwlgbu/Abdbofq/Abfp`qjajqnfgj`jmboj`fm`jb`lmpvowbbpsf`wlp`q/Awj`bg/_obqfpivpwj`jbgfafq/Mmsfq/Alglmf`fpjwbnbmwfmfqsfrvf/]lqf`jajgbwqjavmbowfmfqjef`bm`j/_m`bmbqjbpgfp`bqdbgjufqplpnboolq`bqfrvjfqfw/E`mj`lgfafq/Abujujfmgbejmbmybpbgfobmwfevm`jlmb`lmpfilpgje/A`jo`jvgbgfpbmwjdvbpbubmybgbw/Eqnjmlvmjgbgfpp/Mm`kfy`bnsb/]bplewlmj`qfujpwbp`lmwjfmfpf`wlqfpnlnfmwlpeb`vowbg`q/Egjwlgjufqpbppvsvfpwleb`wlqfppfdvmglpsfrvf/]b<_<R<X<\\<Y=m<W<T<Y=m=n=`<]=g<W<R<]=g=n=`=a=n<R<P<y=m<W<T=n<R<_<R<P<Y<Q=c<^=m<Y=i=a=n<R<U<X<\\<Z<Y<]=g<W<T<_<R<X=o<X<Y<Q=`=a=n<R=n<]=g<W<\\=m<Y<]=c<R<X<T<Q=m<Y<]<Y<Q<\\<X<R=m<\\<U=n=h<R=n<R<Q<Y<_<R=m<^<R<T=m<^<R<U<T<_=l=g=n<R<Z<Y<^=m<Y<P=m<^<R=b<W<T=d=`=a=n<T=i<S<R<V<\\<X<Q<Y<U<X<R<P<\\<P<T=l<\\<W<T<]<R=n<Y<P=o=i<R=n=c<X<^=o=i=m<Y=n<T<W=b<X<T<X<Y<W<R<P<T=l<Y=n<Y<]=c=m<^<R<Y<^<T<X<Y=k<Y<_<R=a=n<T<P=m=k<Y=n=n<Y<P=g=j<Y<Q=g=m=n<\\<W<^<Y<X=`=n<Y<P<Y<^<R<X=g=n<Y<]<Y<^=g=d<Y<Q<\\<P<T=n<T<S<\\=n<R<P=o<S=l<\\<^<W<T=j<\\<R<X<Q<\\<_<R<X=g<[<Q<\\=b<P<R<_=o<X=l=o<_<^=m<Y<U<T<X<Y=n<V<T<Q<R<R<X<Q<R<X<Y<W<\\<X<Y<W<Y=m=l<R<V<T=b<Q=c<^<Y=m=`<y=m=n=`=l<\\<[<\\<Q<\\=d<T4K5h5h5k4K5h4F5f4@5i5f4U4B4K4Y4E4K5h4\\5f4U5h5f5k4@4C5f4C4K5h4N5j4K5h4]4C4F4A5o5i4Y5m4A4E5o4K5j4F4K5h5h5f5f5o5d5j4X4D5o4E5m5f5k4K4D5j4K4F4A5d4K4M4O5o4G4]4B5h4K5h4K5h4A4D4C5h5f5h4C4]5d4_4K4Z4V4[4F5o5d5j5k5j4K5o4_4K4A4E5j4K4C5f4K5h4[4D4U5h5f5o4X5o4]4K5f5i5o5j5i5j5k4K4X4]5o4E4]4J5f4_5j4X5f4[5i4K4\\4K4K5h5m5j4X4D4K4D4F4U4D4]4]4A5i4E5o4K5m4E5f5n5d5h5i4]5o4^5o5h5i4E4O4A5i4C5n5h4D5f5f4U5j5f4Y5d4]4E4[4]5f5n4X4K4]5o4@5d4K5h4O4B4]5e5i4U5j4K4K4D4A4G4U4]5d4Z4D4X5o5h5i4_4@5h4D5j4K5j4B4K5h4C5o4F4K4D5o5h5f4E4D4C5d5j4O5f4Z4K5f5d4@4C5m4]5f5n5o4F4D4F4O5m4Z5h5i4[4D4B4K5o4G4]4D4K4]5o4K5m4Z5h4K4A5h5e5j5m4_5k4O5f4K5i4]4C5d4C4O5j5k4K4C5f5j4K4K5h4K5j5i4U4]4Z4F4U5h5i4C4K4B5h5i5i5o5j\x03\x03\x03\x03\x03\x03\x03\x03\x02\x03\x02\x03\x02\x03\x02\x03\x01\x03\x01\x03\x01\x03\x01\x03\x07\x03\x07\x03\x07\x03\x07\x03\x03\x02\x01\0\x07\x06\x05\x04\x04\x05\x06\x07\0\x01\x02\x03\v\n\t\b\x0f\x0e\r\f\f\r\x0e\x0f\b\t\n\v\x13\x12\x11\x10\x17\x16\x15\x14\x14\x15\x16\x17\x10\x11\x12\x13\x1b\x1a\x19\x18\x1f\x1e\x1d\x1c\x1c\x1d\x1e\x1f\x18\x19\x1a\x1b\x13\x13\x13\x13\x03\x03\x03\x03\x03\x03\x03\x03\x13\x13\x13\x13\x02\x03\x03\x03\x01\x03\x03\x03\x01\x03\x03\x03\x02\x03\x03\x03\x02\x03\x03\x03\0\x03\x03\x03\x13\x13\x03\x02\x03\x03\x03\x02\x03\x03\x13\x13\x03\x02\x03\x03\x03\v\x03\v\x03\v\x03\v\x03\x03\x03\x02\x03\x01\x03\0\x03\x07\x03\x06\x03\x05\x03\x04qfplvq`fp`lvmwqjfprvfpwjlmpfrvjsnfmw`lnnvmjwzbubjobaofkjdkojdkwGWG,{kwnonbqhfwjmdhmltofgdfplnfwkjmd`lmwbjmfqgjqf`wjlmpvap`qjafbgufqwjpf`kbqb`wfq!#ubovf>!?,pfof`w=Bvpwqbojb!#`obpp>!pjwvbwjlmbvwklqjwzelooltjmdsqjnbqjozlsfqbwjlm`kboofmdfgfufolsfgbmlmznlvpevm`wjlm#evm`wjlmp`lnsbmjfppwqv`wvqfbdqffnfmw!#wjwof>!slwfmwjbofgv`bwjlmbqdvnfmwppf`lmgbqz`lszqjdkwobmdvbdfpf{`ovpjuf`lmgjwjlm?,elqn=\x0e\tpwbwfnfmwbwwfmwjlmAjldqbskz~#fopf#x\tplovwjlmptkfm#wkf#Bmbozwj`pwfnsobwfpgbmdfqlvppbwfoojwfgl`vnfmwpsvaojpkfqjnslqwbmwsqlwlwzsfjmeovfm`f%qbrvl8?,feef`wjufdfmfqboozwqbmpelqnafbvwjevowqbmpslqwlqdbmjyfgsvaojpkfgsqlnjmfmwvmwjo#wkfwkvnambjoMbwjlmbo#-el`vp+*8lufq#wkf#njdqbwjlmbmmlvm`fgellwfq!=\tf{`fswjlmofpp#wkbmf{sfmpjufelqnbwjlmeqbnftlqhwfqqjwlqzmgj`bwjlm`vqqfmwoz`obppMbnf`qjwj`jpnwqbgjwjlmfopftkfqfBof{bmgfqbssljmwfgnbwfqjbopaqlbg`bpwnfmwjlmfgbeejojbwf?,lswjlm=wqfbwnfmwgjeefqfmw,gfebvow-Sqfpjgfmwlm`oj`h>!ajldqbskzlwkfqtjpfsfqnbmfmwEqbm/KbjpKlooztllgf{sbmpjlmpwbmgbqgp?,pwzof=\tqfgv`wjlmGf`fnafq#sqfefqqfg@bnaqjgdflsslmfmwpAvpjmfpp#`lmevpjlm=\t?wjwof=sqfpfmwfgf{sobjmfgglfp#mlw#tlqogtjgfjmwfqeb`fslpjwjlmpmftpsbsfq?,wbaof=\tnlvmwbjmpojhf#wkf#fppfmwjboejmbm`jbopfof`wjlmb`wjlm>!,babmglmfgFgv`bwjlmsbqpfJmw+pwbajojwzvmbaof#wl?,wjwof=\tqfobwjlmpMlwf#wkbwfeej`jfmwsfqelqnfgwtl#zfbqpPjm`f#wkfwkfqfelqftqbssfq!=bowfqmbwfjm`qfbpfgAbwwof#lesfq`fjufgwqzjmd#wlmf`fppbqzslqwqbzfgfof`wjlmpFojybafwk?,jeqbnf=gjp`lufqzjmpvqbm`fp-ofmdwk8ofdfmgbqzDfldqbskz`bmgjgbwf`lqslqbwfplnfwjnfppfquj`fp-jmkfqjwfg?,pwqlmd=@lnnvmjwzqfojdjlvpol`bwjlmp@lnnjwwffavjogjmdpwkf#tlqogml#olmdfqafdjmmjmdqfefqfm`f`bmmlw#afeqfrvfm`zwzsj`boozjmwl#wkf#qfobwjuf8qf`lqgjmdsqfpjgfmwjmjwjboozwf`kmjrvfwkf#lwkfqjw#`bm#aff{jpwfm`fvmgfqojmfwkjp#wjnfwfofsklmfjwfnp`lsfsqb`wj`fpbgubmwbdf*8qfwvqm#Elq#lwkfqsqlujgjmdgfnl`qb`zalwk#wkf#f{wfmpjufpveefqjmdpvsslqwfg`lnsvwfqp#evm`wjlmsqb`wj`bopbjg#wkbwjw#nbz#afFmdojpk?,eqln#wkf#p`kfgvofggltmolbgp?,obafo=\tpvpsf`wfgnbqdjm9#3psjqjwvbo?,kfbg=\t\tnj`qlplewdqbgvboozgjp`vppfgkf#af`bnff{f`vwjufirvfqz-ipklvpfklog`lmejqnfgsvq`kbpfgojwfqboozgfpwqlzfgvs#wl#wkfubqjbwjlmqfnbjmjmdjw#jp#mlw`fmwvqjfpIbsbmfpf#bnlmd#wkf`lnsofwfgbodlqjwknjmwfqfpwpqfafoojlmvmgfejmfgfm`lvqbdfqfpjybaofjmuloujmdpfmpjwjufvmjufqpbosqlujpjlm+bowklvdkefbwvqjmd`lmgv`wfg*/#tkj`k#`lmwjmvfg.kfbgfq!=Efaqvbqz#mvnfqlvp#lufqeolt9`lnslmfmweqbdnfmwpf{`foofmw`lopsbm>!wf`kmj`bomfbq#wkf#Bgubm`fg#plvq`f#lef{sqfppfgKlmd#Hlmd#Eb`fallhnvowjsof#nf`kbmjpnfofubwjlmleefmpjuf?,elqn=\t\npslmplqfggl`vnfmw-lq#%rvlw8wkfqf#bqfwklpf#tklnlufnfmwpsql`fppfpgjeej`vowpvanjwwfgqf`lnnfmg`lmujm`fgsqlnlwjmd!#tjgwk>!-qfsob`f+`obppj`bo`lbojwjlmkjp#ejqpwgf`jpjlmpbppjpwbmwjmgj`bwfgfulovwjlm.tqbssfq!fmlvdk#wlbolmd#wkfgfojufqfg..=\x0e\t?"..Bnfqj`bm#sqlwf`wfgMlufnafq#?,pwzof=?evqmjwvqfJmwfqmfw##lmaovq>!pvpsfmgfgqf`jsjfmwabpfg#lm#Nlqflufq/balojpkfg`loof`wfgtfqf#nbgffnlwjlmbofnfqdfm`zmbqqbwjufbgul`bwfps{8alqgfq`lnnjwwfggjq>!owq!fnsolzffpqfpfbq`k-#pfof`wfgpv``fpplq`vpwlnfqpgjpsobzfgPfswfnafqbgg@obpp+Eb`fallh#pvddfpwfgbmg#obwfqlsfqbwjmdfobalqbwfPlnfwjnfpJmpwjwvwf`fqwbjmozjmpwboofgelooltfqpIfqvpbofnwkfz#kbuf`lnsvwjmddfmfqbwfgsqlujm`fpdvbqbmwffbqajwqbqzqf`ldmjyftbmwfg#wls{8tjgwk9wkflqz#leafkbujlvqTkjof#wkffpwjnbwfgafdbm#wl#jw#af`bnfnbdmjwvgfnvpw#kbufnlqf#wkbmGjqf`wlqzf{wfmpjlmpf`qfwbqzmbwvqboozl``vqqjmdubqjbaofpdjufm#wkfsobwelqn-?,obafo=?ebjofg#wl`lnslvmgphjmgp#le#pl`jfwjfpbolmdpjgf#..%dw8\t\tplvwktfpwwkf#qjdkwqbgjbwjlmnbz#kbuf#vmfp`bsf+pslhfm#jm!#kqfe>!,sqldqbnnflmoz#wkf#`lnf#eqlngjqf`wlqzavqjfg#jmb#pjnjobqwkfz#tfqf?,elmw=?,Mlqtfdjbmpsf`jejfgsqlgv`jmdsbppfmdfq+mft#Gbwfwfnslqbqzej`wjlmboBewfq#wkffrvbwjlmpgltmolbg-qfdvobqozgfufolsfqbaluf#wkfojmhfg#wlskfmlnfmbsfqjlg#lewllowjs!=pvapwbm`fbvwlnbwj`bpsf`w#leBnlmd#wkf`lmmf`wfgfpwjnbwfpBjq#Elq`fpzpwfn#lelaif`wjufjnnfgjbwfnbhjmd#jwsbjmwjmdp`lmrvfqfgbqf#pwjoosql`fgvqfdqltwk#lekfbgfg#azFvqlsfbm#gjujpjlmpnlof`vofpeqbm`kjpfjmwfmwjlmbwwqb`wfg`kjogkllgbopl#vpfggfgj`bwfgpjmdbslqfgfdqff#leebwkfq#le`lmeoj`wp?,b=?,s=\t`bnf#eqlntfqf#vpfgmlwf#wkbwqf`fjujmdF{f`vwjuffufm#nlqfb``fpp#wl`lnnbmgfqSlojwj`bonvpj`jbmpgfoj`jlvpsqjplmfqpbgufmw#leVWE.;!#,=?"X@GBWBX!=@lmwb`wPlvwkfqm#ad`lolq>!pfqjfp#le-#Jw#tbp#jm#Fvqlsfsfqnjwwfgubojgbwf-bssfbqjmdleej`jboppfqjlvpoz.obmdvbdfjmjwjbwfgf{wfmgjmdolmd.wfqnjmeobwjlmpv`k#wkbwdfw@llhjfnbqhfg#az?,avwwlm=jnsofnfmwavw#jw#jpjm`qfbpfpgltm#wkf#qfrvjqjmdgfsfmgfmw..=\t?"..#jmwfqujftTjwk#wkf#`lsjfp#le`lmpfmpvptbp#avjowUfmfyvfob+elqnfqozwkf#pwbwfsfqplmmfopwqbwfdj`ebulvq#lejmufmwjlmTjhjsfgjb`lmwjmfmwujqwvbooztkj`k#tbpsqjm`jsof@lnsofwf#jgfmwj`bopklt#wkbwsqjnjwjufbtbz#eqlnnlof`vobqsqf`jpfozgjpploufgVmgfq#wkfufqpjlm>!=%maps8?,Jw#jp#wkf#Wkjp#jp#tjoo#kbuflqdbmjpnpplnf#wjnfEqjfgqj`ktbp#ejqpwwkf#lmoz#eb`w#wkbwelqn#jg>!sqf`fgjmdWf`kmj`boskzpj`jpwl``vqp#jmmbujdbwlqpf`wjlm!=psbm#jg>!plvdkw#wlafolt#wkfpvqujujmd~?,pwzof=kjp#gfbwkbp#jm#wkf`bvpfg#azsbqwjboozf{jpwjmd#vpjmd#wkftbp#djufmb#ojpw#leofufop#lemlwjlm#leLeej`jbo#gjpnjppfgp`jfmwjpwqfpfnaofpgvsoj`bwff{solpjufqf`lufqfgboo#lwkfqdboofqjfpxsbggjmd9sflsof#leqfdjlm#lebggqfppfpbppl`jbwfjnd#bow>!jm#nlgfqmpklvog#afnfwklg#leqfslqwjmdwjnfpwbnsmffgfg#wlwkf#Dqfbwqfdbqgjmdpffnfg#wlujftfg#bpjnsb`w#lmjgfb#wkbwwkf#Tlqogkfjdkw#lef{sbmgjmdWkfpf#bqf`vqqfmw!=`bqfevooznbjmwbjmp`kbqdf#le@obppj`bobggqfppfgsqfgj`wfgltmfqpkjs?gju#jg>!qjdkw!=\x0e\tqfpjgfm`fofbuf#wkf`lmwfmw!=bqf#lewfm##~*+*8\x0e\tsqlabaoz#Sqlefpplq.avwwlm!#qfpslmgfgpbzp#wkbwkbg#wl#afsob`fg#jmKvmdbqjbmpwbwvp#lepfqufp#bpVmjufqpbof{f`vwjlmbddqfdbwfelq#tkj`kjmef`wjlmbdqffg#wlkltfufq/#slsvobq!=sob`fg#lm`lmpwqv`wfof`wlqbopznalo#lejm`ovgjmdqfwvqm#wlbq`kjwf`w@kqjpwjbmsqfujlvp#ojujmd#jmfbpjfq#wlsqlefpplq\t%ow8"..#feef`w#lebmbozwj`ptbp#wbhfmtkfqf#wkfwllh#lufqafojfe#jmBeqjhbbmpbp#ebq#bpsqfufmwfgtlqh#tjwkb#psf`jbo?ejfogpfw@kqjpwnbpQfwqjfufg\t\tJm#wkf#ab`h#jmwlmlqwkfbpwnbdbyjmfp=?pwqlmd=`lnnjwwffdlufqmjmddqlvsp#lepwlqfg#jmfpwbaojpkb#dfmfqbojwp#ejqpwwkfjq#ltmslsvobwfgbm#laif`w@bqjaafbmboolt#wkfgjpwqj`wptjp`lmpjmol`bwjlm-8#tjgwk9#jmkbajwfgPl`jbojpwIbmvbqz#2?,ellwfq=pjnjobqoz`klj`f#lewkf#pbnf#psf`jej`#avpjmfpp#Wkf#ejqpw-ofmdwk8#gfpjqf#wlgfbo#tjwkpjm`f#wkfvpfqBdfmw`lm`fjufgjmgf{-sksbp#%rvlw8fmdbdf#jmqf`fmwoz/eft#zfbqptfqf#bopl\t?kfbg=\t?fgjwfg#azbqf#hmltm`jwjfp#jmb``fpphfz`lmgfnmfgbopl#kbufpfquj`fp/ebnjoz#leP`kllo#le`lmufqwfgmbwvqf#le#obmdvbdfnjmjpwfqp?,laif`w=wkfqf#jp#b#slsvobqpfrvfm`fpbgul`bwfgWkfz#tfqfbmz#lwkfqol`bwjlm>fmwfq#wkfnv`k#nlqfqfeof`wfgtbp#mbnfglqjdjmbo#b#wzsj`botkfm#wkfzfmdjmffqp`lvog#mlwqfpjgfmwptfgmfpgbzwkf#wkjqg#sqlgv`wpIbmvbqz#1tkbw#wkfzb#`fqwbjmqfb`wjlmpsql`fpplqbewfq#kjpwkf#obpw#`lmwbjmfg!=?,gju=\t?,b=?,wg=gfsfmg#lmpfbq`k!=\tsjf`fp#le`lnsfwjmdQfefqfm`fwfmmfppfftkj`k#kbp#ufqpjlm>?,psbm=#??,kfbgfq=djufp#wkfkjpwlqjbmubovf>!!=sbggjmd93ujft#wkbwwldfwkfq/wkf#nlpw#tbp#elvmgpvapfw#lebwwb`h#lm`kjogqfm/sljmwp#lesfqplmbo#slpjwjlm9boofdfgoz@ofufobmgtbp#obwfqbmg#bewfqbqf#djufmtbp#pwjoop`qloojmdgfpjdm#lenbhfp#wkfnv`k#ofppBnfqj`bmp-\t\tBewfq#/#avw#wkfNvpfvn#leolvjpjbmb+eqln#wkfnjmmfplwbsbqwj`ofpb#sql`fppGlnjmj`bmulovnf#leqfwvqmjmdgfefmpjuf33s{\x7fqjdknbgf#eqlnnlvpflufq!#pwzof>!pwbwfp#le+tkj`k#jp`lmwjmvfpEqbm`jp`lavjogjmd#tjwklvw#btjwk#plnftkl#tlvogb#elqn#leb#sbqw#leafelqf#jwhmltm#bp##Pfquj`fpol`bwjlm#bmg#lewfmnfbpvqjmdbmg#jw#jpsbsfqab`hubovfp#le\x0e\t?wjwof=>#tjmglt-gfwfqnjmffq%rvlw8#sobzfg#azbmg#fbqoz?,`fmwfq=eqln#wkjpwkf#wkqffsltfq#bmgle#%rvlw8jmmfqKWNO?b#kqfe>!z9jmojmf8@kvq`k#lewkf#fufmwufqz#kjdkleej`jbo#.kfjdkw9#`lmwfmw>!,`dj.ajm,wl#`qfbwfbeqjhbbmpfpsfqbmwleqbm/Kbjpobwujf)Mvojfwvuj)_(`f)Mwjmb(af)Mwjmb\fUh\fT{\fTN\n{I\np@\x04Fr\vBl\bQ\x7f\tA{\vUm\x05Gx\tA{\x01yp\x06YA\0zX\bTV\bWl\bUd\x04BM\vB{\npV\v@x\x04B\\\np@\x04Db\x04Gz\tal\npa\tfM\tuD\bV~\x04mx\vQ}\ndS\tp\\\bVK\bS]\bU|\x05oD\tkV\ved\vHR\nb~\x04M`\nJp\x05oD\x04|Q\nLP\x04Sw\bTl\nAI\nxC\bWt\tBq\x05F`\x04Cm\vLm\tKx\t}t\bPv\ny\\\naB\tV\x7f\nZd\x04XU\x04li\tfr\ti@\tBH\x04BD\x04BV\t`V\n[]\tp_\tTn\n~A\nxR\tuD\t`{\bV@\tTn\tHK\tAJ\vxs\x04Zf\nqI\x04Zf\vBM\v|j\t}t\bSM\nmC\vQ}pfquj`jlpbqw/A`volbqdfmwjmbabq`folmb`vborvjfqsvaoj`bglsqlgv`wlpslo/Awj`bqfpsvfpwbtjhjsfgjbpjdvjfmwfa/Vprvfgb`lnvmjgbgpfdvqjgbgsqjm`jsbosqfdvmwbp`lmwfmjglqfpslmgfqufmfyvfobsqlaofnbpgj`jfnaqfqfob`j/_mmlujfnaqfpjnjobqfpsqlzf`wlpsqldqbnbpjmpwjwvwlb`wjujgbgfm`vfmwqbf`lmln/Abjn/Mdfmfp`lmwb`wbqgfp`bqdbqmf`fpbqjlbwfm`j/_mwfo/Eelml`lnjpj/_m`bm`jlmfp`bsb`jgbgfm`lmwqbqbm/Mojpjpebulqjwlpw/Eqnjmlpsqlujm`jbfwjrvfwbpfofnfmwlpevm`jlmfpqfpvowbgl`bq/M`wfqsqlsjfgbgsqjm`jsjlmf`fpjgbgnvmj`jsbo`qfb`j/_mgfp`bqdbpsqfpfm`jb`lnfq`jbolsjmjlmfpfifq`j`jlfgjwlqjbopbobnbm`bdlmy/Mofygl`vnfmwlsfo/A`vobqf`jfmwfpdfmfqbofpwbqqbdlmbsq/M`wj`bmlufgbgfpsqlsvfpwbsb`jfmwfpw/E`mj`bplaifwjulp`lmwb`wlp\fHB\fIk\fHn\fH^\fHS\fHc\fHU\fId\fHn\fH{\fHC\fHR\fHT\fHR\fHI\fHc\fHY\fHn\fH\\\fHU\fIk\fHy\fIg\fHd\fHy\fIm\fHw\fH\\\fHU\fHR\fH@\fHR\fHJ\fHy\fHU\fHR\fHT\fHA\fIl\fHU\fIm\fHc\fH\\\fHU\fIl\fHB\fId\fHn\fHJ\fHS\fHD\fH@\fHR\fHHgjsolgl`p\fHT\fHB\fHC\fH\\\fIn\fHF\fHD\fHR\fHB\fHF\fHH\fHR\fHG\fHS\fH\\\fHx\fHT\fHH\fHH\fH\\\fHU\fH^\fIg\fH{\fHU\fIm\fHj\fH@\fHR\fH\\\fHJ\fIk\fHZ\fHU\fIm\fHd\fHz\fIk\fH^\fHC\fHJ\fHS\fHy\fHR\fHB\fHY\fIk\fH@\fHH\fIl\fHD\fH@\fIl\fHv\fHB\fI`\fHH\fHT\fHR\fH^\fH^\fIk\fHz\fHp\fIe\fH@\fHB\fHJ\fHJ\fHH\fHI\fHR\fHD\fHU\fIl\fHZ\fHU\fH\\\fHi\fH^\fH{\fHy\fHA\fIl\fHD\fH{\fH\\\fHF\fHR\fHT\fH\\\fHR\fHH\fHy\fHS\fHc\fHe\fHT\fIk\fH{\fHC\fIl\fHU\fIn\fHm\fHj\fH{\fIk\fHs\fIl\fHB\fHz\fIg\fHp\fHy\fHR\fH\\\fHi\fHA\fIl\fH{\fHC\fIk\fHH\fIm\fHB\fHY\fIg\fHs\fHJ\fIk\fHn\fHi\fH{\fH\\\fH|\fHT\fIk\fHB\fIk\fH^\fH^\fH{\fHR\fHU\fHR\fH^\fHf\fHF\fH\\\fHv\fHR\fH\\\fH|\fHT\fHR\fHJ\fIk\fH\\\fHp\fHS\fHT\fHJ\fHS\fH^\fH@\fHn\fHJ\fH@\fHD\fHR\fHU\fIn\fHn\fH^\fHR\fHz\fHp\fIl\fHH\fH@\fHs\fHD\fHB\fHS\fH^\fHk\fHT\fIk\fHj\fHD\fIk\fHD\fHC\fHR\fHy\fIm\fH^\fH^\fIe\fH{\fHA\fHR\fH{\fH\\\fIk\fH^\fHp\fH{\fHU\fH\\\fHR\fHB\fH^\fH{\fIk\fHF\fIk\fHp\fHU\fHR\fHI\fHk\fHT\fIl\fHT\fHU\fIl\fHy\fH^\fHR\fHL\fIl\fHy\fHU\fHR\fHm\fHJ\fIn\fH\\\fHH\fHU\fHH\fHT\fHR\fHH\fHC\fHR\fHJ\fHj\fHC\fHR\fHF\fHR\fHy\fHy\fI`\fHD\fHZ\fHR\fHB\fHJ\fIk\fHz\fHC\fHU\fIl\fH\\\fHR\fHC\fHz\fIm\fHJ\fH^\fH{\fIl`bwfdlqjfpf{sfqjfm`f?,wjwof=\x0e\t@lszqjdkw#ibubp`qjsw`lmgjwjlmpfufqzwkjmd?s#`obpp>!wf`kmloldzab`hdqlvmg?b#`obpp>!nbmbdfnfmw%`lsz8#132ibubP`qjsw`kbqb`wfqpaqfbg`qvnawkfnpfoufpklqjylmwbodlufqmnfmw@bojelqmjbb`wjujwjfpgjp`lufqfgMbujdbwjlmwqbmpjwjlm`lmmf`wjlmmbujdbwjlmbssfbqbm`f?,wjwof=?n`kf`hal{!#wf`kmjrvfpsqlwf`wjlmbssbqfmwozbp#tfoo#bpvmw$/#$VB.qfplovwjlmlsfqbwjlmpwfofujpjlmwqbmpobwfgTbpkjmdwlmmbujdbwlq-#>#tjmglt-jnsqfppjlm%ow8aq%dw8ojwfqbwvqfslsvobwjlmad`lolq>! fpsf`jbooz#`lmwfmw>!sqlgv`wjlmmftpofwwfqsqlsfqwjfpgfejmjwjlmofbgfqpkjsWf`kmloldzSbqojbnfmw`lnsbqjplmvo#`obpp>!-jmgf{Le+!`lm`ovpjlmgjp`vppjlm`lnslmfmwpajloldj`boQfulovwjlm\\`lmwbjmfqvmgfqpwllgmlp`qjsw=?sfqnjppjlmfb`k#lwkfqbwnlpskfqf#lmel`vp>!?elqn#jg>!sql`fppjmdwkjp-ubovfdfmfqbwjlm@lmefqfm`fpvapfrvfmwtfoo.hmltmubqjbwjlmpqfsvwbwjlmskfmlnfmlmgjp`jsojmfoldl-smd!#+gl`vnfmw/alvmgbqjfpf{sqfppjlmpfwwofnfmwAb`hdqlvmglvw#le#wkffmwfqsqjpf+!kwwsp9!#vmfp`bsf+!sbpptlqg!#gfnl`qbwj`?b#kqfe>!,tqbssfq!=\tnfnafqpkjsojmdvjpwj`s{8sbggjmdskjolplskzbppjpwbm`fvmjufqpjwzeb`jojwjfpqf`ldmjyfgsqfefqfm`fje#+wzsflenbjmwbjmfgul`bavobqzkzslwkfpjp-pvanjw+*8%bns8maps8bmmlwbwjlmafkjmg#wkfElvmgbwjlmsvaojpkfq!bppvnswjlmjmwqlgv`fg`lqqvswjlmp`jfmwjpwpf{soj`jwozjmpwfbg#legjnfmpjlmp#lm@oj`h>!`lmpjgfqfggfsbqwnfmwl``vsbwjlmpllm#bewfqjmufpwnfmwsqlmlvm`fgjgfmwjejfgf{sfqjnfmwNbmbdfnfmwdfldqbskj`!#kfjdkw>!ojmh#qfo>!-qfsob`f+,gfsqfppjlm`lmefqfm`fsvmjpknfmwfojnjmbwfgqfpjpwbm`fbgbswbwjlmlsslpjwjlmtfoo#hmltmpvssofnfmwgfwfqnjmfgk2#`obpp>!3s{8nbqdjmnf`kbmj`bopwbwjpwj`p`fofaqbwfgDlufqmnfmw\t\tGvqjmd#wgfufolsfqpbqwjej`jbofrvjubofmwlqjdjmbwfg@lnnjppjlmbwwb`knfmw?psbm#jg>!wkfqf#tfqfMfgfqobmgpafzlmg#wkfqfdjpwfqfgilvqmbojpweqfrvfmwozboo#le#wkfobmd>!fm!#?,pwzof=\x0e\tbaplovwf8#pvsslqwjmdf{wqfnfoz#nbjmpwqfbn?,pwqlmd=#slsvobqjwzfnsolznfmw?,wbaof=\x0e\t#`lopsbm>!?,elqn=\t##`lmufqpjlmbalvw#wkf#?,s=?,gju=jmwfdqbwfg!#obmd>!fmSlqwvdvfpfpvapwjwvwfjmgjujgvbojnslppjaofnvowjnfgjbbonlpw#boos{#plojg# bsbqw#eqlnpvaif`w#wljm#Fmdojpk`qjwj`jyfgf{`fsw#elqdvjgfojmfplqjdjmboozqfnbqhbaofwkf#pf`lmgk1#`obpp>!?b#wjwof>!+jm`ovgjmdsbqbnfwfqpsqlkjajwfg>#!kwws9,,gj`wjlmbqzsfq`fswjlmqfulovwjlmelvmgbwjlms{8kfjdkw9pv``fppevopvsslqwfqpnjoofmmjvnkjp#ebwkfqwkf#%rvlw8ml.qfsfbw8`lnnfq`jbojmgvpwqjbofm`lvqbdfgbnlvmw#le#vmleej`jbofeej`jfm`zQfefqfm`fp`llqgjmbwfgjp`objnfqf{sfgjwjlmgfufolsjmd`bo`vobwfgpjnsojejfgofdjwjnbwfpvapwqjmd+3!#`obpp>!`lnsofwfozjoovpwqbwfejuf#zfbqpjmpwqvnfmwSvaojpkjmd2!#`obpp>!spz`kloldz`lmejgfm`fmvnafq#le#bapfm`f#leel`vpfg#lmiljmfg#wkfpwqv`wvqfpsqfujlvpoz=?,jeqbnf=lm`f#bdbjmavw#qbwkfqjnnjdqbmwple#`lvqpf/b#dqlvs#leOjwfqbwvqfVmojhf#wkf?,b=%maps8\tevm`wjlm#jw#tbp#wkf@lmufmwjlmbvwlnlajofSqlwfpwbmwbddqfppjufbewfq#wkf#Pjnjobqoz/!#,=?,gju=`loof`wjlm\x0e\tevm`wjlmujpjajojwzwkf#vpf#leulovmwffqpbwwqb`wjlmvmgfq#wkf#wkqfbwfmfg)?"X@GBWBXjnslqwbm`fjm#dfmfqbowkf#obwwfq?,elqn=\t?,-jmgf{Le+$j#>#38#j#?gjeefqfm`fgfulwfg#wlwqbgjwjlmppfbq`k#elqvowjnbwfozwlvqmbnfmwbwwqjavwfppl.`boofg#~\t?,pwzof=fubovbwjlmfnskbpjyfgb``fppjaof?,pf`wjlm=pv``fppjlmbolmd#tjwkNfbmtkjof/jmgvpwqjfp?,b=?aq#,=kbp#af`lnfbpsf`wp#leWfofujpjlmpveej`jfmwabphfwabooalwk#pjgfp`lmwjmvjmdbm#bqwj`of?jnd#bow>!bgufmwvqfpkjp#nlwkfqnbm`kfpwfqsqjm`jsofpsbqwj`vobq`lnnfmwbqzfeef`wp#legf`jgfg#wl!=?pwqlmd=svaojpkfqpIlvqmbo#legjeej`vowzeb`jojwbwfb``fswbaofpwzof-`pp!\nevm`wjlm#jmmlubwjlm=@lszqjdkwpjwvbwjlmptlvog#kbufavpjmfppfpGj`wjlmbqzpwbwfnfmwplewfm#vpfgsfqpjpwfmwjm#Ibmvbqz`lnsqjpjmd?,wjwof=\t\ngjsolnbwj``lmwbjmjmdsfqelqnjmdf{wfmpjlmpnbz#mlw#af`lm`fsw#le#lm`oj`h>!Jw#jp#boplejmbm`jbo#nbhjmd#wkfOv{fnalvqdbggjwjlmbobqf#`boofgfmdbdfg#jm!p`qjsw!*8avw#jw#tbpfof`wqlmj`lmpvanjw>!\t?"..#Fmg#fof`wqj`boleej`jboozpvddfpwjlmwls#le#wkfvmojhf#wkfBvpwqbojbmLqjdjmboozqfefqfm`fp\t?,kfbg=\x0e\tqf`ldmjpfgjmjwjbojyfojnjwfg#wlBof{bmgqjbqfwjqfnfmwBgufmwvqfpelvq#zfbqp\t\t%ow8"..#jm`qfbpjmdgf`lqbwjlmk0#`obpp>!lqjdjmp#lelaojdbwjlmqfdvobwjlm`obppjejfg+evm`wjlm+bgubmwbdfpafjmd#wkf#kjpwlqjbmp?abpf#kqfeqfsfbwfgoztjoojmd#wl`lnsbqbaofgfpjdmbwfgmlnjmbwjlmevm`wjlmbojmpjgf#wkfqfufobwjlmfmg#le#wkfp#elq#wkf#bvwklqjyfgqfevpfg#wlwbhf#sob`fbvwlmlnlvp`lnsqlnjpfslojwj`bo#qfpwbvqbmwwtl#le#wkfEfaqvbqz#1rvbojwz#leptelaif`w-vmgfqpwbmgmfbqoz#bootqjwwfm#azjmwfqujftp!#tjgwk>!2tjwkgqbtboeolbw9ofewjp#vpvbooz`bmgjgbwfpmftpsbsfqpnzpwfqjlvpGfsbqwnfmwafpw#hmltmsbqojbnfmwpvssqfppfg`lmufmjfmwqfnfnafqfggjeefqfmw#pzpwfnbwj`kbp#ofg#wlsqlsbdbmgb`lmwqloofgjmeovfm`fp`fqfnlmjbosql`objnfgSqlwf`wjlmoj#`obpp>!P`jfmwjej``obpp>!ml.wqbgfnbqhpnlqf#wkbm#tjgfpsqfbgOjafqbwjlmwllh#sob`fgbz#le#wkfbp#olmd#bpjnsqjplmfgBggjwjlmbo\t?kfbg=\t?nObalqbwlqzMlufnafq#1f{`fswjlmpJmgvpwqjboubqjfwz#leeolbw9#ofeGvqjmd#wkfbppfppnfmwkbuf#affm#gfbop#tjwkPwbwjpwj`pl``vqqfm`f,vo=?,gju=`ofbqej{!=wkf#svaoj`nbmz#zfbqptkj`k#tfqflufq#wjnf/pzmlmznlvp`lmwfmw!=\tsqfpvnbaozkjp#ebnjozvpfqBdfmw-vmf{sf`wfgjm`ovgjmd#`kboofmdfgb#njmlqjwzvmgfejmfg!afolmdp#wlwbhfm#eqlnjm#L`wlafqslpjwjlm9#pbjg#wl#afqfojdjlvp#Efgfqbwjlm#qltpsbm>!lmoz#b#eftnfbmw#wkbwofg#wl#wkf..=\x0e\t?gju#?ejfogpfw=Bq`kajpkls#`obpp>!mlafjmd#vpfgbssqlb`kfpsqjujofdfpmlp`qjsw=\tqfpvowp#jmnbz#af#wkfFbpwfq#fddnf`kbmjpnpqfbplmbaofSlsvobwjlm@loof`wjlmpfof`wfg!=mlp`qjsw=\x0e,jmgf{-sksbqqjubo#le.ippgh$**8nbmbdfg#wljm`lnsofwf`bpvbowjfp`lnsofwjlm@kqjpwjbmpPfswfnafq#bqjwknfwj`sql`fgvqfpnjdkw#kbufSqlgv`wjlmjw#bssfbqpSkjolplskzeqjfmgpkjsofbgjmd#wldjujmd#wkfwltbqg#wkfdvbqbmwffggl`vnfmwfg`lolq9 333ujgfl#dbnf`lnnjppjlmqfeof`wjmd`kbmdf#wkfbppl`jbwfgpbmp.pfqjelmhfzsqfpp8#sbggjmd9Kf#tbp#wkfvmgfqozjmdwzsj`booz#/#bmg#wkf#pq`Fofnfmwpv``fppjufpjm`f#wkf#pklvog#af#mfwtlqhjmdb``lvmwjmdvpf#le#wkfoltfq#wkbmpkltp#wkbw?,psbm=\t\n\n`lnsobjmwp`lmwjmvlvprvbmwjwjfpbpwqlmlnfqkf#gjg#mlwgvf#wl#jwpbssojfg#wlbm#bufqbdffeelqwp#wlwkf#evwvqfbwwfnsw#wlWkfqfelqf/`bsbajojwzQfsvaoj`bmtbp#elqnfgFof`wqlmj`hjolnfwfqp`kboofmdfpsvaojpkjmdwkf#elqnfqjmgjdfmlvpgjqf`wjlmppvapjgjbqz`lmpsjqb`zgfwbjop#lebmg#jm#wkfbeelqgbaofpvapwbm`fpqfbplm#elq`lmufmwjlmjwfnwzsf>!baplovwfozpvsslpfgozqfnbjmfg#bbwwqb`wjufwqbufoojmdpfsbqbwfozel`vpfp#lmfofnfmwbqzbssoj`baofelvmg#wkbwpwzofpkffwnbmvp`qjswpwbmgp#elq#ml.qfsfbw+plnfwjnfp@lnnfq`jbojm#Bnfqj`bvmgfqwbhfmrvbqwfq#lebm#f{bnsofsfqplmboozjmgf{-sks<?,avwwlm=\tsfq`fmwbdfafpw.hmltm`qfbwjmd#b!#gjq>!owqOjfvwfmbmw\t?gju#jg>!wkfz#tlvogbajojwz#lenbgf#vs#lemlwfg#wkbw`ofbq#wkbwbqdvf#wkbwwl#bmlwkfq`kjogqfm$psvqslpf#leelqnvobwfgabpfg#vslmwkf#qfdjlmpvaif`w#lesbppfmdfqpslppfppjlm-\t\tJm#wkf#Afelqf#wkfbewfqtbqgp`vqqfmwoz#b`qlpp#wkfp`jfmwjej``lnnvmjwz-`bsjwbojpnjm#Dfqnbmzqjdkw.tjmdwkf#pzpwfnPl`jfwz#leslojwj`jbmgjqf`wjlm9tfmw#lm#wlqfnlubo#le#Mft#Zlqh#bsbqwnfmwpjmgj`bwjlmgvqjmd#wkfvmofpp#wkfkjpwlqj`bokbg#affm#bgfejmjwjufjmdqfgjfmwbwwfmgbm`f@fmwfq#elqsqlnjmfm`fqfbgzPwbwfpwqbwfdjfpavw#jm#wkfbp#sbqw#le`lmpwjwvwf`objn#wkbwobalqbwlqz`lnsbwjaofebjovqf#le/#pv`k#bp#afdbm#tjwkvpjmd#wkf#wl#sqlujgfefbwvqf#leeqln#tkj`k,!#`obpp>!dfloldj`bopfufqbo#legfojafqbwfjnslqwbmw#klogp#wkbwjmd%rvlw8#ubojdm>wlswkf#Dfqnbmlvwpjgf#lemfdlwjbwfgkjp#`bqffqpfsbqbwjlmjg>!pfbq`ktbp#`boofgwkf#elvqwkqf`qfbwjlmlwkfq#wkbmsqfufmwjlmtkjof#wkf#fgv`bwjlm/`lmmf`wjmdb``vqbwfoztfqf#avjowtbp#hjoofgbdqffnfmwpnv`k#nlqf#Gvf#wl#wkftjgwk9#233plnf#lwkfqHjmdgln#lewkf#fmwjqfebnlvp#elqwl#`lmmf`wlaif`wjufpwkf#Eqfm`ksflsof#bmgefbwvqfg!=jp#pbjg#wlpwqv`wvqboqfefqfmgvnnlpw#lewfmb#pfsbqbwf.=\t?gju#jg#Leej`jbo#tlqogtjgf-bqjb.obafowkf#sobmfwbmg#jw#tbpg!#ubovf>!ollhjmd#bwafmfej`jbobqf#jm#wkfnlmjwlqjmdqfslqwfgozwkf#nlgfqmtlqhjmd#lmbooltfg#wltkfqf#wkf#jmmlubwjuf?,b=?,gju=plvmgwqb`hpfbq`kElqnwfmg#wl#afjmsvw#jg>!lsfmjmd#leqfpwqj`wfgbglswfg#azbggqfppjmdwkfloldjbmnfwklgp#leubqjbmw#le@kqjpwjbm#ufqz#obqdfbvwlnlwjufaz#ebq#wkfqbmdf#eqlnsvqpvjw#leeloolt#wkfaqlvdkw#wljm#Fmdobmgbdqff#wkbwb``vpfg#le`lnfp#eqlnsqfufmwjmdgju#pwzof>kjp#lq#kfqwqfnfmglvpeqffgln#le`lm`fqmjmd3#2fn#2fn8Abphfwaboo,pwzof-`ppbm#fbqojfqfufm#bewfq,!#wjwof>!-`ln,jmgf{wbhjmd#wkfsjwwpavqdk`lmwfmw!=\x0e?p`qjsw=+ewvqmfg#lvwkbujmd#wkf?,psbm=\x0e\t#l``bpjlmboaf`bvpf#jwpwbqwfg#wlskzpj`booz=?,gju=\t##`qfbwfg#az@vqqfmwoz/#ad`lolq>!wbajmgf{>!gjpbpwqlvpBmbozwj`p#bopl#kbp#b=?gju#jg>!?,pwzof=\t?`boofg#elqpjmdfq#bmg-pq`#>#!,,ujlobwjlmpwkjp#sljmw`lmpwbmwozjp#ol`bwfgqf`lqgjmdpg#eqln#wkfmfgfqobmgpslqwvdv/Fp;N;};D;u;F5m4K4]4_7`gfpbqqlool`lnfmwbqjlfgv`b`j/_mpfswjfnaqfqfdjpwqbglgjqf``j/_mvaj`b`j/_msvaoj`jgbgqfpsvfpwbpqfpvowbglpjnslqwbmwfqfpfqubglpbqw/A`volpgjefqfmwfppjdvjfmwfpqfs/Vaoj`bpjwvb`j/_mnjmjpwfqjlsqjub`jgbggjqf`wlqjlelqnb`j/_mslaob`j/_msqfpjgfmwf`lmw','fmjglpb``fplqjlpwf`kmlqbwjsfqplmbofp`bwfdlq/Abfpsf`jbofpgjpslmjaofb`wvbojgbgqfefqfm`jbuboobglojgajaojlwf`bqfob`jlmfp`bofmgbqjlslo/Awj`bpbmwfqjlqfpgl`vnfmwlpmbwvqbofybnbwfqjbofpgjefqfm`jbf`lm/_nj`bwqbmpslqwfqlgq/Advfysbqwj`jsbqfm`vfmwqbmgjp`vpj/_mfpwqv`wvqbevmgb`j/_meqf`vfmwfpsfqnbmfmwfwlwbonfmwf<P<R<Z<Q<R<]=o<X<Y=n<P<R<Z<Y=n<^=l<Y<P=c=n<\\<V<Z<Y=k=n<R<]=g<]<R<W<Y<Y<R=k<Y<Q=`=a=n<R<_<R<V<R<_<X<\\<S<R=m<W<Y<^=m<Y<_<R=m<\\<U=n<Y=k<Y=l<Y<[<P<R<_=o=n=m<\\<U=n<\\<Z<T<[<Q<T<P<Y<Z<X=o<]=o<X=o=n<s<R<T=m<V<[<X<Y=m=`<^<T<X<Y<R=m<^=c<[<T<Q=o<Z<Q<R=m<^<R<Y<U<W=b<X<Y<U<S<R=l<Q<R<P<Q<R<_<R<X<Y=n<Y<U=m<^<R<T=i<S=l<\\<^<\\=n<\\<V<R<U<P<Y=m=n<R<T<P<Y<Y=n<Z<T<[<Q=`<R<X<Q<R<U<W=o=k=d<Y<S<Y=l<Y<X=k<\\=m=n<T=k<\\=m=n=`=l<\\<]<R=n<Q<R<^=g=i<S=l<\\<^<R=m<R<]<R<U<S<R=n<R<P<P<Y<Q<Y<Y=k<T=m<W<Y<Q<R<^=g<Y=o=m<W=o<_<R<V<R<W<R<Q<\\<[<\\<X=n<\\<V<R<Y=n<R<_<X<\\<S<R=k=n<T<s<R=m<W<Y=n<\\<V<T<Y<Q<R<^=g<U=m=n<R<T=n=n<\\<V<T=i=m=l<\\<[=o<M<\\<Q<V=n=h<R=l=o<P<v<R<_<X<\\<V<Q<T<_<T=m<W<R<^<\\<Q<\\=d<Y<U<Q<\\<U=n<T=m<^<R<T<P=m<^=c<[=`<W=b<]<R<U=k<\\=m=n<R=m=l<Y<X<T<v=l<R<P<Y<H<R=l=o<P=l=g<Q<V<Y=m=n<\\<W<T<S<R<T=m<V=n=g=m=c=k<P<Y=m=c=j=j<Y<Q=n=l=n=l=o<X<\\=m<\\<P=g=i=l=g<Q<V<\\<q<R<^=g<U=k<\\=m<R<^<P<Y=m=n<\\=h<T<W=`<P<P<\\=l=n<\\=m=n=l<\\<Q<P<Y=m=n<Y=n<Y<V=m=n<Q<\\=d<T=i<P<T<Q=o=n<T<P<Y<Q<T<T<P<Y=b=n<Q<R<P<Y=l<_<R=l<R<X=m<\\<P<R<P=a=n<R<P=o<V<R<Q=j<Y=m<^<R<Y<P<V<\\<V<R<U<|=l=i<T<^5i5j4F4C5e4I4]4_4K5h4]4_4K5h4E4K5h4U4K5i5o4F4D5k4K4D4]4K5i4@4K5h5f5d5i4K5h4Y5d4]4@4C5f4C4E4K5h4U4Z5d4I4Z4K5m4E4K5h5n4_5i4K5h4U4K4D4F4A5i5f5h5i5h5m4K4F5i5h4F5n5e4F4U4C5f5h4K5h4X4U4]4O4B4D4K4]4F4[5d5f4]4U5h5f5o5i4I4]5m4K5n4[5h4D4K4F4K5h5h4V4E4F4]4F5f4D4K5h5j4K4_4K5h4X5f4B5i5j4F4C5f4K5h4U4]4D4K5h5n4Y4Y4K5m5h4K5i4U5h5f5k4K4F4A4C5f4G4K5h5h5k5i4K5h4U5i5h5i5o4F4D4E5f5i5o5j5o4K5h4[5m5h5m5f4C5f5d4I4C4K4]4E4F4K4]5f4B4K5h4Y4A4E4F4_4@5f5h4K5h5d5n4F4U5j4C5i4K5i4C5f5j4E4F4Y5i5f5i4O4]4X5f5m4K5h4\\5f5j4U4]4D5f4E4D5d4K4D4E4O5h4U4K4D4K5h4_5m4]5i4X4K5o5h4F4U4K5h5e4K5h4O5d5h4K5h4_5j4E4@4K5i4U4E4K5h4Y4A5m4K5h4C5f5j5o5h5i4K4F4K5h4B4K4Y4K5h5i5h5m4O4U4Z4K4M5o4F4K4D4E4K5h4B5f4]4]4_4K4J5h4K5h5n5h4D4K5h4O4C4D5i5n4K4[4U5i4]4K4_5h5i5j4[5n4E4K5h5o4F4D4K5h4]4@5h4K4X4F4]5o4K5h5n4C5i5f4U4[5f5opAzWbdMbnf+-isd!#bow>!2s{#plojg# -dje!#bow>!wqbmpsbqfmwjmelqnbwjlmbssoj`bwjlm!#lm`oj`h>!fpwbaojpkfgbgufqwjpjmd-smd!#bow>!fmujqlmnfmwsfqelqnbm`fbssqlsqjbwf%bns8ngbpk8jnnfgjbwfoz?,pwqlmd=?,qbwkfq#wkbmwfnsfqbwvqfgfufolsnfmw`lnsfwjwjlmsob`fklogfqujpjajojwz9`lszqjdkw!=3!#kfjdkw>!fufm#wklvdkqfsob`fnfmwgfpwjmbwjlm@lqslqbwjlm?vo#`obpp>!Bppl`jbwjlmjmgjujgvbopsfqpsf`wjufpfwWjnflvw+vqo+kwws9,,nbwkfnbwj`pnbqdjm.wls9fufmwvbooz#gfp`qjswjlm*#ml.qfsfbw`loof`wjlmp-ISD\x7fwkvna\x7fsbqwj`jsbwf,kfbg=?algzeolbw9ofew8?oj#`obpp>!kvmgqfgp#le\t\tKltfufq/#`lnslpjwjlm`ofbq9alwk8`llsfqbwjlmtjwkjm#wkf#obafo#elq>!alqgfq.wls9Mft#Yfbobmgqf`lnnfmgfgsklwldqbskzjmwfqfpwjmd%ow8pvs%dw8`lmwqlufqpzMfwkfqobmgpbowfqmbwjufnb{ofmdwk>!ptjwyfqobmgGfufolsnfmwfppfmwjbooz\t\tBowklvdk#?,wf{wbqfb=wkvmgfqajqgqfsqfpfmwfg%bns8mgbpk8psf`vobwjlm`lnnvmjwjfpofdjpobwjlmfof`wqlmj`p\t\n?gju#jg>!joovpwqbwfgfmdjmffqjmdwfqqjwlqjfpbvwklqjwjfpgjpwqjavwfg5!#kfjdkw>!pbmp.pfqje8`bsbaof#le#gjpbssfbqfgjmwfqb`wjufollhjmd#elqjw#tlvog#afBedkbmjpwbmtbp#`qfbwfgNbwk-eollq+pvqqlvmgjmd`bm#bopl#aflapfqubwjlmnbjmwfmbm`ffm`lvmwfqfg?k1#`obpp>!nlqf#qf`fmwjw#kbp#affmjmubpjlm#le*-dfwWjnf+*evmgbnfmwboGfpsjwf#wkf!=?gju#jg>!jmpsjqbwjlmf{bnjmbwjlmsqfsbqbwjlmf{sobmbwjlm?jmsvw#jg>!?,b=?,psbm=ufqpjlmp#lejmpwqvnfmwpafelqf#wkf##>#$kwws9,,Gfp`qjswjlmqfobwjufoz#-pvapwqjmd+fb`k#le#wkff{sfqjnfmwpjmeovfmwjbojmwfdqbwjlmnbmz#sflsofgvf#wl#wkf#`lnajmbwjlmgl#mlw#kbufNjggof#Fbpw?mlp`qjsw=?`lszqjdkw!#sfqkbsp#wkfjmpwjwvwjlmjm#Gf`fnafqbqqbmdfnfmwnlpw#ebnlvpsfqplmbojwz`qfbwjlm#leojnjwbwjlmpf{`ovpjufozplufqfjdmwz.`lmwfmw!=\t?wg#`obpp>!vmgfqdqlvmgsbqboofo#wlgl`wqjmf#lel``vsjfg#azwfqnjmloldzQfmbjppbm`fb#mvnafq#lepvsslqw#elqf{solqbwjlmqf`ldmjwjlmsqfgf`fpplq?jnd#pq`>!,?k2#`obpp>!svaoj`bwjlmnbz#bopl#afpsf`jbojyfg?,ejfogpfw=sqldqfppjufnjoojlmp#lepwbwfp#wkbwfmelq`fnfmwbqlvmg#wkf#lmf#bmlwkfq-sbqfmwMlgfbdqj`vowvqfBowfqmbwjufqfpfbq`kfqpwltbqgp#wkfNlpw#le#wkfnbmz#lwkfq#+fpsf`jbooz?wg#tjgwk>!8tjgwk9233&jmgfsfmgfmw?k0#`obpp>!#lm`kbmdf>!*-bgg@obpp+jmwfqb`wjlmLmf#le#wkf#gbvdkwfq#leb``fpplqjfpaqbm`kfp#le\x0e\t?gju#jg>!wkf#obqdfpwgf`obqbwjlmqfdvobwjlmpJmelqnbwjlmwqbmpobwjlmgl`vnfmwbqzjm#lqgfq#wl!=\t?kfbg=\t?!#kfjdkw>!2b`qlpp#wkf#lqjfmwbwjlm*8?,p`qjsw=jnsofnfmwfg`bm#af#pffmwkfqf#tbp#bgfnlmpwqbwf`lmwbjmfq!=`lmmf`wjlmpwkf#Aqjwjpktbp#tqjwwfm"jnslqwbmw8s{8#nbqdjm.elooltfg#azbajojwz#wl#`lnsoj`bwfggvqjmd#wkf#jnnjdqbwjlmbopl#`boofg?k7#`obpp>!gjpwjm`wjlmqfsob`fg#azdlufqmnfmwpol`bwjlm#lejm#Mlufnafqtkfwkfq#wkf?,s=\t?,gju=b`rvjpjwjlm`boofg#wkf#sfqpf`vwjlmgfpjdmbwjlmxelmw.pjyf9bssfbqfg#jmjmufpwjdbwff{sfqjfm`fgnlpw#ojhfoztjgfoz#vpfggjp`vppjlmpsqfpfm`f#le#+gl`vnfmw-f{wfmpjufozJw#kbp#affmjw#glfp#mlw`lmwqbqz#wljmkbajwbmwpjnsqlufnfmwp`klobqpkjs`lmpvnswjlmjmpwqv`wjlmelq#f{bnsoflmf#lq#nlqfs{8#sbggjmdwkf#`vqqfmwb#pfqjfp#lebqf#vpvboozqlof#jm#wkfsqfujlvpoz#gfqjubwjufpfujgfm`f#lef{sfqjfm`fp`lolqp`kfnfpwbwfg#wkbw`fqwjej`bwf?,b=?,gju=\t#pfof`wfg>!kjdk#p`klloqfpslmpf#wl`lnelqwbaofbglswjlm#lewkqff#zfbqpwkf#`lvmwqzjm#Efaqvbqzpl#wkbw#wkfsflsof#tkl#sqlujgfg#az?sbqbn#mbnfbeef`wfg#azjm#wfqnp#lebssljmwnfmwJPL.;;6:.2!tbp#alqm#jmkjpwlqj`bo#qfdbqgfg#bpnfbpvqfnfmwjp#abpfg#lm#bmg#lwkfq#9#evm`wjlm+pjdmjej`bmw`fofaqbwjlmwqbmpnjwwfg,ip,irvfqz-jp#hmltm#bpwkflqfwj`bo#wbajmgf{>!jw#`lvog#af?mlp`qjsw=\tkbujmd#affm\x0e\t?kfbg=\x0e\t?#%rvlw8Wkf#`lnsjobwjlmkf#kbg#affmsqlgv`fg#azskjolplskfq`lmpwqv`wfgjmwfmgfg#wlbnlmd#lwkfq`lnsbqfg#wlwl#pbz#wkbwFmdjmffqjmdb#gjeefqfmwqfefqqfg#wlgjeefqfm`fpafojfe#wkbwsklwldqbskpjgfmwjezjmdKjpwlqz#le#Qfsvaoj`#lemf`fppbqjozsqlabajojwzwf`kmj`boozofbujmd#wkfpsf`wb`vobqeqb`wjlm#lefof`wqj`jwzkfbg#le#wkfqfpwbvqbmwpsbqwmfqpkjsfnskbpjp#lmnlpw#qf`fmwpkbqf#tjwk#pbzjmd#wkbwejoofg#tjwkgfpjdmfg#wljw#jp#lewfm!=?,jeqbnf=bp#elooltp9nfqdfg#tjwkwkqlvdk#wkf`lnnfq`jbo#sljmwfg#lvwlsslqwvmjwzujft#le#wkfqfrvjqfnfmwgjujpjlm#lesqldqbnnjmdkf#qf`fjufgpfwJmwfqubo!=?,psbm=?,jm#Mft#Zlqhbggjwjlmbo#`lnsqfppjlm\t\t?gju#jg>!jm`lqslqbwf8?,p`qjsw=?bwwb`kFufmwaf`bnf#wkf#!#wbqdfw>!\\`bqqjfg#lvwPlnf#le#wkfp`jfm`f#bmgwkf#wjnf#le@lmwbjmfq!=nbjmwbjmjmd@kqjpwlskfqNv`k#le#wkftqjwjmdp#le!#kfjdkw>!1pjyf#le#wkfufqpjlm#le#nj{wvqf#le#afwtffm#wkfF{bnsofp#lefgv`bwjlmbo`lnsfwjwjuf#lmpvanjw>!gjqf`wlq#legjpwjm`wjuf,GWG#[KWNO#qfobwjmd#wlwfmgfm`z#wlsqlujm`f#letkj`k#tlvoggfpsjwf#wkfp`jfmwjej`#ofdjpobwvqf-jmmfqKWNO#boofdbwjlmpBdqj`vowvqftbp#vpfg#jmbssqlb`k#wljmwfoojdfmwzfbqp#obwfq/pbmp.pfqjegfwfqnjmjmdSfqelqnbm`fbssfbqbm`fp/#tkj`k#jp#elvmgbwjlmpbaaqfujbwfgkjdkfq#wkbmp#eqln#wkf#jmgjujgvbo#`lnslpfg#lepvsslpfg#wl`objnp#wkbwbwwqjavwjlmelmw.pjyf92fofnfmwp#leKjpwlqj`bo#kjp#aqlwkfqbw#wkf#wjnfbmmjufqpbqzdlufqmfg#azqfobwfg#wl#vowjnbwfoz#jmmlubwjlmpjw#jp#pwjoo`bm#lmoz#afgfejmjwjlmpwlDNWPwqjmdB#mvnafq#lejnd#`obpp>!Fufmwvbooz/tbp#`kbmdfgl``vqqfg#jmmfjdkalqjmdgjpwjmdvjpktkfm#kf#tbpjmwqlgv`jmdwfqqfpwqjboNbmz#le#wkfbqdvfp#wkbwbm#Bnfqj`bm`lmrvfpw#letjgfpsqfbg#tfqf#hjoofgp`qffm#bmg#Jm#lqgfq#wlf{sf`wfg#wlgfp`fmgbmwpbqf#ol`bwfgofdjpobwjufdfmfqbwjlmp#ab`hdqlvmgnlpw#sflsofzfbqp#bewfqwkfqf#jp#mlwkf#kjdkfpweqfrvfmwoz#wkfz#gl#mlwbqdvfg#wkbwpkltfg#wkbwsqfglnjmbmwwkfloldj`boaz#wkf#wjnf`lmpjgfqjmdpklqw.ojufg?,psbm=?,b=`bm#af#vpfgufqz#ojwwoflmf#le#wkf#kbg#boqfbgzjmwfqsqfwfg`lnnvmj`bwfefbwvqfp#ledlufqmnfmw/?,mlp`qjsw=fmwfqfg#wkf!#kfjdkw>!0Jmgfsfmgfmwslsvobwjlmpobqdf.p`bof-#Bowklvdk#vpfg#jm#wkfgfpwqv`wjlmslppjajojwzpwbqwjmd#jmwtl#lq#nlqff{sqfppjlmppvalqgjmbwfobqdfq#wkbmkjpwlqz#bmg?,lswjlm=\x0e\t@lmwjmfmwbofojnjmbwjmdtjoo#mlw#afsqb`wj`f#lejm#eqlmw#lepjwf#le#wkffmpvqf#wkbwwl#`qfbwf#bnjppjppjssjslwfmwjboozlvwpwbmgjmdafwwfq#wkbmtkbw#jp#mltpjwvbwfg#jmnfwb#mbnf>!WqbgjwjlmbopvddfpwjlmpWqbmpobwjlmwkf#elqn#lebwnlpskfqj`jgfloldj`bofmwfqsqjpfp`bo`vobwjmdfbpw#le#wkfqfnmbmwp#lesovdjmpsbdf,jmgf{-sks<qfnbjmfg#jmwqbmpelqnfgKf#tbp#bopltbp#boqfbgzpwbwjpwj`bojm#ebulq#leNjmjpwqz#lenlufnfmw#leelqnvobwjlmjp#qfrvjqfg?ojmh#qfo>!Wkjp#jp#wkf#?b#kqfe>!,slsvobqjyfgjmuloufg#jmbqf#vpfg#wlbmg#pfufqbonbgf#az#wkfpffnp#wl#afojhfoz#wkbwSbofpwjmjbmmbnfg#bewfqjw#kbg#affmnlpw#`lnnlmwl#qfefq#wlavw#wkjp#jp`lmpf`vwjufwfnslqbqjozJm#dfmfqbo/`lmufmwjlmpwbhfp#sob`fpvagjujpjlmwfqqjwlqjbolsfqbwjlmbosfqnbmfmwoztbp#obqdfozlvwaqfbh#lejm#wkf#sbpwelooltjmd#b#{nomp9ld>!=?b#`obpp>!`obpp>!wf{w@lmufqpjlm#nbz#af#vpfgnbmveb`wvqfbewfq#afjmd`ofbqej{!=\trvfpwjlm#letbp#fof`wfgwl#af`lnf#baf`bvpf#le#plnf#sflsofjmpsjqfg#azpv``fppevo#b#wjnf#tkfmnlqf#`lnnlmbnlmdpw#wkfbm#leej`jbotjgwk9233&8wf`kmloldz/tbp#bglswfgwl#hffs#wkfpfwwofnfmwpojuf#ajqwkpjmgf{-kwno!@lmmf`wj`vwbppjdmfg#wl%bns8wjnfp8b``lvmw#elqbojdm>qjdkwwkf#`lnsbmzbotbzp#affmqfwvqmfg#wljmuloufnfmwAf`bvpf#wkfwkjp#sfqjlg!#mbnf>!r!#`lmejmfg#wlb#qfpvow#leubovf>!!#,=jp#b`wvboozFmujqlmnfmw\x0e\t?,kfbg=\x0e\t@lmufqpfoz/=\t?gju#jg>!3!#tjgwk>!2jp#sqlabaozkbuf#af`lnf`lmwqloojmdwkf#sqlaofn`jwjyfmp#leslojwj`jbmpqfb`kfg#wkfbp#fbqoz#bp9mlmf8#lufq?wbaof#`fooubojgjwz#legjqf`woz#wllmnlvpfgltmtkfqf#jw#jptkfm#jw#tbpnfnafqp#le#qfobwjlm#wlb``lnnlgbwfbolmd#tjwk#Jm#wkf#obwfwkf#Fmdojpkgfoj`jlvp!=wkjp#jp#mlwwkf#sqfpfmwje#wkfz#bqfbmg#ejmboozb#nbwwfq#le\x0e\t\n?,gju=\x0e\t\x0e\t?,p`qjsw=ebpwfq#wkbmnbilqjwz#lebewfq#tkj`k`lnsbqbwjufwl#nbjmwbjmjnsqluf#wkfbtbqgfg#wkffq!#`obpp>!eqbnfalqgfqqfpwlqbwjlmjm#wkf#pbnfbmbozpjp#lewkfjq#ejqpwGvqjmd#wkf#`lmwjmfmwbopfrvfm`f#leevm`wjlm+*xelmw.pjyf9#tlqh#lm#wkf?,p`qjsw=\t?afdjmp#tjwkibubp`qjsw9`lmpwjwvfmwtbp#elvmgfgfrvjojaqjvnbppvnf#wkbwjp#djufm#azmffgp#wl#af`llqgjmbwfpwkf#ubqjlvpbqf#sbqw#lelmoz#jm#wkfpf`wjlmp#lejp#b#`lnnlmwkflqjfp#legjp`lufqjfpbppl`jbwjlmfgdf#le#wkfpwqfmdwk#leslpjwjlm#jmsqfpfmw.gbzvmjufqpboozwl#elqn#wkfavw#jmpwfbg`lqslqbwjlmbwwb`kfg#wljp#`lnnlmozqfbplmp#elq#%rvlw8wkf#`bm#af#nbgftbp#baof#wltkj`k#nfbmpavw#gjg#mlwlmNlvpfLufqbp#slppjaoflsfqbwfg#az`lnjmd#eqlnwkf#sqjnbqzbggjwjlm#leelq#pfufqbowqbmpefqqfgb#sfqjlg#lebqf#baof#wlkltfufq/#jwpklvog#kbufnv`k#obqdfq\t\n?,p`qjsw=bglswfg#wkfsqlsfqwz#legjqf`wfg#azfeef`wjufoztbp#aqlvdkw`kjogqfm#leSqldqbnnjmdolmdfq#wkbmnbmvp`qjswptbq#bdbjmpwaz#nfbmp#lebmg#nlpw#lepjnjobq#wl#sqlsqjfwbqzlqjdjmbwjmdsqfpwjdjlvpdqbnnbwj`bof{sfqjfm`f-wl#nbhf#wkfJw#tbp#bopljp#elvmg#jm`lnsfwjwlqpjm#wkf#V-P-qfsob`f#wkfaqlvdkw#wkf`bo`vobwjlmeboo#le#wkfwkf#dfmfqbosqb`wj`boozjm#klmlq#leqfofbpfg#jmqfpjgfmwjbobmg#plnf#lehjmd#le#wkfqfb`wjlm#wl2pw#Fbqo#le`vowvqf#bmgsqjm`jsbooz?,wjwof=\t##wkfz#`bm#afab`h#wl#wkfplnf#le#kjpf{slpvqf#wlbqf#pjnjobqelqn#le#wkfbggEbulqjwf`jwjyfmpkjssbqw#jm#wkfsflsof#tjwkjm#sqb`wj`fwl#`lmwjmvf%bns8njmvp8bssqlufg#az#wkf#ejqpw#booltfg#wkfbmg#elq#wkfevm`wjlmjmdsobzjmd#wkfplovwjlm#wlkfjdkw>!3!#jm#kjp#allhnlqf#wkbm#belooltp#wkf`qfbwfg#wkfsqfpfm`f#jm%maps8?,wg=mbwjlmbojpwwkf#jgfb#leb#`kbqb`wfqtfqf#elq`fg#`obpp>!awmgbzp#le#wkfefbwvqfg#jmpkltjmd#wkfjmwfqfpw#jmjm#sob`f#lewvqm#le#wkfwkf#kfbg#leOlqg#le#wkfslojwj`boozkbp#jwp#ltmFgv`bwjlmbobssqlubo#leplnf#le#wkffb`k#lwkfq/afkbujlq#lebmg#af`bvpfbmg#bmlwkfqbssfbqfg#lmqf`lqgfg#jmaob`h%rvlw8nbz#jm`ovgfwkf#tlqog$p`bm#ofbg#wlqfefqp#wl#balqgfq>!3!#dlufqmnfmw#tjmmjmd#wkfqfpvowfg#jm#tkjof#wkf#Tbpkjmdwlm/wkf#pvaif`w`jwz#jm#wkf=?,gju=\x0e\t\n\nqfeof`w#wkfwl#`lnsofwfaf`bnf#nlqfqbgjlb`wjufqfif`wfg#aztjwklvw#bmzkjp#ebwkfq/tkj`k#`lvog`lsz#le#wkfwl#jmgj`bwfb#slojwj`bob``lvmwp#le`lmpwjwvwfptlqhfg#tjwkfq?,b=?,oj=le#kjp#ojefb``lnsbmjfg`ojfmwTjgwksqfufmw#wkfOfdjpobwjufgjeefqfmwozwldfwkfq#jmkbp#pfufqboelq#bmlwkfqwf{w#le#wkfelvmgfg#wkff#tjwk#wkf#jp#vpfg#elq`kbmdfg#wkfvpvbooz#wkfsob`f#tkfqftkfqfbp#wkf=#?b#kqfe>!!=?b#kqfe>!wkfnpfoufp/bowklvdk#kfwkbw#`bm#afwqbgjwjlmboqlof#le#wkfbp#b#qfpvowqfnluf@kjoggfpjdmfg#aztfpw#le#wkfPlnf#sflsofsqlgv`wjlm/pjgf#le#wkfmftpofwwfqpvpfg#az#wkfgltm#wl#wkfb``fswfg#azojuf#jm#wkfbwwfnswp#wllvwpjgf#wkfeqfrvfm`jfpKltfufq/#jmsqldqbnnfqpbw#ofbpw#jmbssql{jnbwfbowklvdk#jwtbp#sbqw#lebmg#ubqjlvpDlufqmlq#lewkf#bqwj`ofwvqmfg#jmwl=?b#kqfe>!,wkf#f`lmlnzjp#wkf#nlpwnlpw#tjgfoztlvog#obwfqbmg#sfqkbspqjpf#wl#wkfl``vqp#tkfmvmgfq#tkj`k`lmgjwjlmp-wkf#tfpwfqmwkflqz#wkbwjp#sqlgv`fgwkf#`jwz#lejm#tkj`k#kfpffm#jm#wkfwkf#`fmwqboavjogjmd#lenbmz#le#kjpbqfb#le#wkfjp#wkf#lmoznlpw#le#wkfnbmz#le#wkfwkf#TfpwfqmWkfqf#jp#mlf{wfmgfg#wlPwbwjpwj`bo`lopsbm>1#\x7fpklqw#pwlqzslppjaof#wlwlsloldj`bo`qjwj`bo#leqfslqwfg#wlb#@kqjpwjbmgf`jpjlm#wljp#frvbo#wlsqlaofnp#leWkjp#`bm#afnfq`kbmgjpfelq#nlpw#leml#fujgfm`ffgjwjlmp#lefofnfmwp#jm%rvlw8-#Wkf`ln,jnbdfp,tkj`k#nbhfpwkf#sql`fppqfnbjmp#wkfojwfqbwvqf/jp#b#nfnafqwkf#slsvobqwkf#bm`jfmwsqlaofnp#jmwjnf#le#wkfgfefbwfg#azalgz#le#wkfb#eft#zfbqpnv`k#le#wkfwkf#tlqh#le@bojelqmjb/pfqufg#bp#bdlufqmnfmw-`lm`fswp#lenlufnfmw#jm\n\n?gju#jg>!jw!#ubovf>!obmdvbdf#lebp#wkfz#bqfsqlgv`fg#jmjp#wkbw#wkff{sobjm#wkfgju=?,gju=\tKltfufq#wkfofbg#wl#wkf\n?b#kqfe>!,tbp#dqbmwfgsflsof#kbuf`lmwjmvbooztbp#pffm#bpbmg#qfobwfgwkf#qlof#lesqlslpfg#azle#wkf#afpwfb`k#lwkfq-@lmpwbmwjmfsflsof#eqlngjbof`wp#lewl#qfujpjlmtbp#qfmbnfgb#plvq`f#lewkf#jmjwjboobvm`kfg#jmsqlujgf#wkfwl#wkf#tfpwtkfqf#wkfqfbmg#pjnjobqafwtffm#wtljp#bopl#wkfFmdojpk#bmg`lmgjwjlmp/wkbw#jw#tbpfmwjwofg#wlwkfnpfoufp-rvbmwjwz#leqbmpsbqfm`zwkf#pbnf#bpwl#iljm#wkf`lvmwqz#bmgwkjp#jp#wkfWkjp#ofg#wlb#pwbwfnfmw`lmwqbpw#wlobpwJmgf{Lewkqlvdk#kjpjp#gfpjdmfgwkf#wfqn#jpjp#sqlujgfgsqlwf`w#wkfmd?,b=?,oj=Wkf#`vqqfmwwkf#pjwf#lepvapwbmwjbof{sfqjfm`f/jm#wkf#Tfpwwkfz#pklvogpolufm(ajmb`lnfmwbqjlpvmjufqpjgbg`lmgj`jlmfpb`wjujgbgfpf{sfqjfm`jbwf`mlold/Absqlgv``j/_msvmwvb`j/_mbsoj`b`j/_m`lmwqbpf/]b`bwfdlq/Abpqfdjpwqbqpfsqlefpjlmbowqbwbnjfmwlqfd/Apwqbwfpf`qfwbq/Absqjm`jsbofpsqlwf``j/_mjnslqwbmwfpjnslqwbm`jbslpjajojgbgjmwfqfpbmwf`qf`jnjfmwlmf`fpjgbgfppvp`qjajqpfbpl`jb`j/_mgjpslmjaofpfubovb`j/_mfpwvgjbmwfpqfpslmpbaofqfplov`j/_mdvbgbobibqbqfdjpwqbglplslqwvmjgbg`lnfq`jbofpelwldqbe/Abbvwlqjgbgfpjmdfmjfq/Abwfofujpj/_m`lnsfwfm`jblsfqb`jlmfpfpwbaof`jglpjnsofnfmwfb`wvbonfmwfmbufdb`j/_m`lmelqnjgbgojmf.kfjdkw9elmw.ebnjoz9!#9#!kwws9,,bssoj`bwjlmpojmh!#kqfe>!psf`jej`booz,,?"X@GBWBX\tLqdbmjybwjlmgjpwqjavwjlm3s{8#kfjdkw9qfobwjlmpkjsgfuj`f.tjgwk?gju#`obpp>!?obafo#elq>!qfdjpwqbwjlm?,mlp`qjsw=\t,jmgf{-kwno!tjmglt-lsfm+#"jnslqwbmw8bssoj`bwjlm,jmgfsfmgfm`f,,ttt-dlldoflqdbmjybwjlmbvwl`lnsofwfqfrvjqfnfmwp`lmpfqubwjuf?elqn#mbnf>!jmwfoof`wvbonbqdjm.ofew92;wk#`fmwvqzbm#jnslqwbmwjmpwjwvwjlmpbaaqfujbwjlm?jnd#`obpp>!lqdbmjpbwjlm`jujojybwjlm2:wk#`fmwvqzbq`kjwf`wvqfjm`lqslqbwfg13wk#`fmwvqz.`lmwbjmfq!=nlpw#mlwbaoz,=?,b=?,gju=mlwjej`bwjlm$vmgfejmfg$*Evqwkfqnlqf/afojfuf#wkbwjmmfqKWNO#>#sqjlq#wl#wkfgqbnbwj`boozqfefqqjmd#wlmfdlwjbwjlmpkfbgrvbqwfqpPlvwk#Beqj`bvmpv``fppevoSfmmpzoubmjbBp#b#qfpvow/?kwno#obmd>!%ow8,pvs%dw8gfbojmd#tjwkskjobgfoskjbkjpwlqj`booz*8?,p`qjsw=\tsbggjmd.wls9f{sfqjnfmwbodfwBwwqjavwfjmpwqv`wjlmpwf`kmloldjfpsbqw#le#wkf#>evm`wjlm+*xpvap`qjswjlmo-gwg!=\x0e\t?kwdfldqbskj`bo@lmpwjwvwjlm$/#evm`wjlm+pvsslqwfg#azbdqj`vowvqbo`lmpwqv`wjlmsvaoj`bwjlmpelmw.pjyf9#2b#ubqjfwz#le?gju#pwzof>!Fm`z`olsfgjbjeqbnf#pq`>!gfnlmpwqbwfgb``lnsojpkfgvmjufqpjwjfpGfnldqbskj`p*8?,p`qjsw=?gfgj`bwfg#wlhmltofgdf#lepbwjpeb`wjlmsbqwj`vobqoz?,gju=?,gju=Fmdojpk#+VP*bssfmg@kjog+wqbmpnjppjlmp-#Kltfufq/#jmwfoojdfm`f!#wbajmgf{>!eolbw9qjdkw8@lnnlmtfbowkqbmdjmd#eqlnjm#tkj`k#wkfbw#ofbpw#lmfqfsqlgv`wjlmfm`z`olsfgjb8elmw.pjyf92ivqjpgj`wjlmbw#wkbw#wjnf!=?b#`obpp>!Jm#bggjwjlm/gfp`qjswjlm(`lmufqpbwjlm`lmwb`w#tjwkjp#dfmfqboozq!#`lmwfmw>!qfsqfpfmwjmd%ow8nbwk%dw8sqfpfmwbwjlml``bpjlmbooz?jnd#tjgwk>!mbujdbwjlm!=`lnsfmpbwjlm`kbnsjlmpkjsnfgjb>!boo!#ujlobwjlm#leqfefqfm`f#wlqfwvqm#wqvf8Pwqj`w,,FM!#wqbmpb`wjlmpjmwfqufmwjlmufqjej`bwjlmJmelqnbwjlm#gjeej`vowjfp@kbnsjlmpkjs`bsbajojwjfp?"Xfmgje^..=~\t?,p`qjsw=\t@kqjpwjbmjwzelq#f{bnsof/Sqlefppjlmboqfpwqj`wjlmppvddfpw#wkbwtbp#qfofbpfg+pv`k#bp#wkfqfnluf@obpp+vmfnsolznfmwwkf#Bnfqj`bmpwqv`wvqf#le,jmgf{-kwno#svaojpkfg#jmpsbm#`obpp>!!=?b#kqfe>!,jmwqlgv`wjlmafolmdjmd#wl`objnfg#wkbw`lmpfrvfm`fp?nfwb#mbnf>!Dvjgf#wl#wkflufqtkfonjmdbdbjmpw#wkf#`lm`fmwqbwfg/\t-mlmwlv`k#lapfqubwjlmp?,b=\t?,gju=\te#+gl`vnfmw-alqgfq9#2s{#xelmw.pjyf92wqfbwnfmw#le3!#kfjdkw>!2nlgjej`bwjlmJmgfsfmgfm`fgjujgfg#jmwldqfbwfq#wkbmb`kjfufnfmwpfpwbaojpkjmdIbubP`qjsw!#mfufqwkfofpppjdmjej`bm`fAqlbg`bpwjmd=%maps8?,wg=`lmwbjmfq!=\tpv`k#bp#wkf#jmeovfm`f#leb#sbqwj`vobqpq`>$kwws9,,mbujdbwjlm!#kboe#le#wkf#pvapwbmwjbo#%maps8?,gju=bgubmwbdf#legjp`lufqz#leevmgbnfmwbo#nfwqlslojwbmwkf#lsslpjwf!#{no9obmd>!gfojafqbwfozbojdm>`fmwfqfulovwjlm#lesqfpfqubwjlmjnsqlufnfmwpafdjmmjmd#jmIfpvp#@kqjpwSvaoj`bwjlmpgjpbdqffnfmwwf{w.bojdm9q/#evm`wjlm+*pjnjobqjwjfpalgz=?,kwno=jp#`vqqfmwozboskbafwj`bojp#plnfwjnfpwzsf>!jnbdf,nbmz#le#wkf#eolt9kjggfm8bubjobaof#jmgfp`qjaf#wkff{jpwfm`f#leboo#lufq#wkfwkf#Jmwfqmfw\n?vo#`obpp>!jmpwboobwjlmmfjdkalqkllgbqnfg#elq`fpqfgv`jmd#wkf`lmwjmvfp#wlMlmfwkfofpp/wfnsfqbwvqfp\t\n\n?b#kqfe>!`olpf#wl#wkff{bnsofp#le#jp#balvw#wkf+pff#afolt*-!#jg>!pfbq`ksqlefppjlmbojp#bubjobaofwkf#leej`jbo\n\n?,p`qjsw=\t\t\n\n?gju#jg>!b``fofqbwjlmwkqlvdk#wkf#Kboo#le#Ebnfgfp`qjswjlmpwqbmpobwjlmpjmwfqefqfm`f#wzsf>$wf{w,qf`fmw#zfbqpjm#wkf#tlqogufqz#slsvobqxab`hdqlvmg9wqbgjwjlmbo#plnf#le#wkf#`lmmf`wfg#wlf{soljwbwjlmfnfqdfm`f#le`lmpwjwvwjlmB#Kjpwlqz#lepjdmjej`bmw#nbmveb`wvqfgf{sf`wbwjlmp=?mlp`qjsw=?`bm#af#elvmgaf`bvpf#wkf#kbp#mlw#affmmfjdkalvqjmdtjwklvw#wkf#bggfg#wl#wkf\n?oj#`obpp>!jmpwqvnfmwboPlujfw#Vmjlmb`hmltofgdfgtkj`k#`bm#afmbnf#elq#wkfbwwfmwjlm#wlbwwfnswp#wl#gfufolsnfmwpJm#eb`w/#wkf?oj#`obpp>!bjnsoj`bwjlmppvjwbaof#elqnv`k#le#wkf#`lolmjybwjlmsqfpjgfmwjbo`bm`foAvaaof#Jmelqnbwjlmnlpw#le#wkf#jp#gfp`qjafgqfpw#le#wkf#nlqf#lq#ofppjm#PfswfnafqJmwfoojdfm`fpq`>!kwws9,,s{8#kfjdkw9#bubjobaof#wlnbmveb`wvqfqkvnbm#qjdkwpojmh#kqfe>!,bubjobajojwzsqlslqwjlmbolvwpjgf#wkf#bpwqlmlnj`bokvnbm#afjmdpmbnf#le#wkf#bqf#elvmg#jmbqf#abpfg#lmpnboofq#wkbmb#sfqplm#tklf{sbmpjlm#lebqdvjmd#wkbwmlt#hmltm#bpJm#wkf#fbqozjmwfqnfgjbwfgfqjufg#eqlnP`bmgjmbujbm?,b=?,gju=\x0e\t`lmpjgfq#wkfbm#fpwjnbwfgwkf#Mbwjlmbo?gju#jg>!sbdqfpvowjmd#jm`lnnjppjlmfgbmboldlvp#wlbqf#qfrvjqfg,vo=\t?,gju=\ttbp#abpfg#lmbmg#af`bnf#b%maps8%maps8w!#ubovf>!!#tbp#`bswvqfgml#nlqf#wkbmqfpsf`wjufoz`lmwjmvf#wl#=\x0e\t?kfbg=\x0e\t?tfqf#`qfbwfgnlqf#dfmfqbojmelqnbwjlm#vpfg#elq#wkfjmgfsfmgfmw#wkf#Jnsfqjbo`lnslmfmw#lewl#wkf#mlqwkjm`ovgf#wkf#@lmpwqv`wjlmpjgf#le#wkf#tlvog#mlw#afelq#jmpwbm`fjmufmwjlm#lenlqf#`lnsof{`loof`wjufozab`hdqlvmg9#wf{w.bojdm9#jwp#lqjdjmbojmwl#b``lvmwwkjp#sql`fppbm#f{wfmpjufkltfufq/#wkfwkfz#bqf#mlwqfif`wfg#wkf`qjwj`jpn#legvqjmd#tkj`ksqlabaoz#wkfwkjp#bqwj`of+evm`wjlm+*xJw#pklvog#afbm#bdqffnfmwb``jgfmwboozgjeefqp#eqlnBq`kjwf`wvqfafwwfq#hmltmbqqbmdfnfmwpjmeovfm`f#lmbwwfmgfg#wkfjgfmwj`bo#wlplvwk#le#wkfsbpp#wkqlvdk{no!#wjwof>!tfjdkw9alog8`qfbwjmd#wkfgjpsobz9mlmfqfsob`fg#wkf?jnd#pq`>!,jkwwsp9,,ttt-Tlqog#Tbq#JJwfpwjnlmjbopelvmg#jm#wkfqfrvjqfg#wl#bmg#wkbw#wkfafwtffm#wkf#tbp#gfpjdmfg`lmpjpwp#le#`lmpjgfqbaozsvaojpkfg#azwkf#obmdvbdf@lmpfqubwjlm`lmpjpwfg#leqfefq#wl#wkfab`h#wl#wkf#`pp!#nfgjb>!Sflsof#eqln#bubjobaof#lmsqlufg#wl#afpvddfpwjlmp!tbp#hmltm#bpubqjfwjfp#leojhfoz#wl#af`lnsqjpfg#lepvsslqw#wkf#kbmgp#le#wkf`lvsofg#tjwk`lmmf`w#bmg#alqgfq9mlmf8sfqelqnbm`fpafelqf#afjmdobwfq#af`bnf`bo`vobwjlmplewfm#`boofgqfpjgfmwp#lenfbmjmd#wkbw=?oj#`obpp>!fujgfm`f#elqf{sobmbwjlmpfmujqlmnfmwp!=?,b=?,gju=tkj`k#booltpJmwqlgv`wjlmgfufolsfg#azb#tjgf#qbmdflm#afkboe#leubojdm>!wls!sqjm`jsof#lebw#wkf#wjnf/?,mlp`qjsw=\x0epbjg#wl#kbufjm#wkf#ejqpwtkjof#lwkfqpkzslwkfwj`boskjolplskfqpsltfq#le#wkf`lmwbjmfg#jmsfqelqnfg#azjmbajojwz#wltfqf#tqjwwfmpsbm#pwzof>!jmsvw#mbnf>!wkf#rvfpwjlmjmwfmgfg#elqqfif`wjlm#lejnsojfp#wkbwjmufmwfg#wkfwkf#pwbmgbqgtbp#sqlabaozojmh#afwtffmsqlefpplq#lejmwfqb`wjlmp`kbmdjmd#wkfJmgjbm#L`fbm#`obpp>!obpwtlqhjmd#tjwk$kwws9,,ttt-zfbqp#afelqfWkjp#tbp#wkfqf`qfbwjlmbofmwfqjmd#wkfnfbpvqfnfmwpbm#f{wqfnfozubovf#le#wkfpwbqw#le#wkf\t?,p`qjsw=\t\tbm#feelqw#wljm`qfbpf#wkfwl#wkf#plvwkpsb`jmd>!3!=pveej`jfmwozwkf#Fvqlsfbm`lmufqwfg#wl`ofbqWjnflvwgjg#mlw#kbuf`lmpfrvfmwozelq#wkf#mf{wf{wfmpjlm#lef`lmlnj`#bmgbowklvdk#wkfbqf#sqlgv`fgbmg#tjwk#wkfjmpveej`jfmwdjufm#az#wkfpwbwjmd#wkbwf{sfmgjwvqfp?,psbm=?,b=\twklvdkw#wkbwlm#wkf#abpjp`foosbggjmd>jnbdf#le#wkfqfwvqmjmd#wljmelqnbwjlm/pfsbqbwfg#azbppbppjmbwfgp!#`lmwfmw>!bvwklqjwz#lemlqwktfpwfqm?,gju=\t?gju#!=?,gju=\x0e\t##`lmpvowbwjlm`lnnvmjwz#lewkf#mbwjlmbojw#pklvog#afsbqwj`jsbmwp#bojdm>!ofewwkf#dqfbwfpwpfof`wjlm#lepvsfqmbwvqbogfsfmgfmw#lmjp#nfmwjlmfgbooltjmd#wkftbp#jmufmwfgb``lnsbmzjmdkjp#sfqplmbobubjobaof#bwpwvgz#le#wkflm#wkf#lwkfqf{f`vwjlm#leKvnbm#Qjdkwpwfqnp#le#wkfbppl`jbwjlmpqfpfbq`k#bmgpv``ffgfg#azgfefbwfg#wkfbmg#eqln#wkfavw#wkfz#bqf`lnnbmgfq#lepwbwf#le#wkfzfbqp#le#bdfwkf#pwvgz#le?vo#`obpp>!psob`f#jm#wkftkfqf#kf#tbp?oj#`obpp>!ewkfqf#bqf#mltkj`k#af`bnfkf#svaojpkfgf{sqfppfg#jmwl#tkj`k#wkf`lnnjppjlmfqelmw.tfjdkw9wfqqjwlqz#lef{wfmpjlmp!=Qlnbm#Fnsjqffrvbo#wl#wkfJm#`lmwqbpw/kltfufq/#bmgjp#wzsj`boozbmg#kjp#tjef+bopl#`boofg=?vo#`obpp>!feef`wjufoz#fuloufg#jmwlpffn#wl#kbuftkj`k#jp#wkfwkfqf#tbp#mlbm#f{`foofmwboo#le#wkfpfgfp`qjafg#azJm#sqb`wj`f/aqlbg`bpwjmd`kbqdfg#tjwkqfeof`wfg#jmpvaif`wfg#wlnjojwbqz#bmgwl#wkf#sljmwf`lmlnj`boozpfwWbqdfwjmdbqf#b`wvboozuj`wlqz#lufq+*8?,p`qjsw=`lmwjmvlvpozqfrvjqfg#elqfulovwjlmbqzbm#feef`wjufmlqwk#le#wkf/#tkj`k#tbp#eqlmw#le#wkflq#lwkfqtjpfplnf#elqn#lekbg#mlw#affmdfmfqbwfg#azjmelqnbwjlm-sfqnjwwfg#wljm`ovgfp#wkfgfufolsnfmw/fmwfqfg#jmwlwkf#sqfujlvp`lmpjpwfmwozbqf#hmltm#bpwkf#ejfog#lewkjp#wzsf#ledjufm#wl#wkfwkf#wjwof#le`lmwbjmp#wkfjmpwbm`fp#lejm#wkf#mlqwkgvf#wl#wkfjqbqf#gfpjdmfg`lqslqbwjlmptbp#wkbw#wkflmf#le#wkfpfnlqf#slsvobqpv``ffgfg#jmpvsslqw#eqlnjm#gjeefqfmwglnjmbwfg#azgfpjdmfg#elqltmfqpkjs#lebmg#slppjaozpwbmgbqgjyfgqfpslmpfWf{wtbp#jmwfmgfgqf`fjufg#wkfbppvnfg#wkbwbqfbp#le#wkfsqjnbqjoz#jmwkf#abpjp#lejm#wkf#pfmpfb``lvmwp#elqgfpwqlzfg#azbw#ofbpw#wtltbp#gf`obqfg`lvog#mlw#afPf`qfwbqz#lebssfbq#wl#afnbqdjm.wls92,]_p(\x7f_p(\',df*xwkqlt#f~8wkf#pwbqw#lewtl#pfsbqbwfobmdvbdf#bmgtkl#kbg#affmlsfqbwjlm#legfbwk#le#wkfqfbo#mvnafqp\n?ojmh#qfo>!sqlujgfg#wkfwkf#pwlqz#le`lnsfwjwjlmpfmdojpk#+VH*fmdojpk#+VP*<p<R<Q<_<R<W<M=l<S=m<V<T=m=l<S=m<V<T=m=l<S=m<V<R5h4U4]4D5f4E\nAO\x05Gx\bTA\nzk\vBl\bQ\x7f\bTA\nzk\vUm\bQ\x7f\bTA\nzk\npe\x05u|\ti@\tcT\bVV\n\\}\nxS\tVp\x05tS\x05k`\t[X\t[X\vHR\bPv\bTW\bUe\n\x7fa\bQp\v_W\vWs\nxS\vAz\n_y\x04Khjmelqnb`j/_mkfqqbnjfmwbpfof`wq/_mj`lgfp`qjs`j/_m`obpjej`bglp`lml`jnjfmwlsvaoj`b`j/_mqfob`jlmbgbpjmelqn/Mwj`bqfob`jlmbglpgfsbqwbnfmwlwqbabibglqfpgjqf`wbnfmwfbzvmwbnjfmwlnfq`bglOjaqf`lmw/M`wfmlpkbajwb`jlmfp`vnsojnjfmwlqfpwbvqbmwfpgjpslpj`j/_m`lmpf`vfm`jbfof`wq/_mj`bbsoj`b`jlmfpgfp`lmf`wbgljmpwbob`j/_mqfbojyb`j/_mvwjojyb`j/_mfm`j`olsfgjbfmefqnfgbgfpjmpwqvnfmwlpf{sfqjfm`jbpjmpwjwv`j/_msbqwj`vobqfppva`bwfdlqjb=n<R<W=`<V<R<L<R=m=m<T<T=l<\\<]<R=n=g<]<R<W=`=d<Y<S=l<R=m=n<R<P<R<Z<Y=n<Y<X=l=o<_<T=i=m<W=o=k<\\<Y=m<Y<U=k<\\=m<^=m<Y<_<X<\\<L<R=m=m<T=c<p<R=m<V<^<Y<X=l=o<_<T<Y<_<R=l<R<X<\\<^<R<S=l<R=m<X<\\<Q<Q=g=i<X<R<W<Z<Q=g<T<P<Y<Q<Q<R<p<R=m<V<^=g=l=o<]<W<Y<U<p<R=m<V<^<\\=m=n=l<\\<Q=g<Q<T=k<Y<_<R=l<\\<]<R=n<Y<X<R<W<Z<Y<Q=o=m<W=o<_<T=n<Y<S<Y=l=`<r<X<Q<\\<V<R<S<R=n<R<P=o=l<\\<]<R=n=o<\\<S=l<Y<W=c<^<R<R<]=e<Y<R<X<Q<R<_<R=m<^<R<Y<_<R=m=n<\\=n=`<T<X=l=o<_<R<U=h<R=l=o<P<Y=i<R=l<R=d<R<S=l<R=n<T<^=m=m=g<W<V<\\<V<\\<Z<X=g<U<^<W<\\=m=n<T<_=l=o<S<S=g<^<P<Y=m=n<Y=l<\\<]<R=n<\\=m<V<\\<[<\\<W<S<Y=l<^=g<U<X<Y<W<\\=n=`<X<Y<Q=`<_<T<S<Y=l<T<R<X<]<T<[<Q<Y=m<R=m<Q<R<^<Y<P<R<P<Y<Q=n<V=o<S<T=n=`<X<R<W<Z<Q<\\=l<\\<P<V<\\=i<Q<\\=k<\\<W<R<L<\\<]<R=n<\\<N<R<W=`<V<R=m<R<^=m<Y<P<^=n<R=l<R<U<Q<\\=k<\\<W<\\=m<S<T=m<R<V=m<W=o<Z<]=g=m<T=m=n<Y<P<S<Y=k<\\=n<T<Q<R<^<R<_<R<S<R<P<R=e<T=m<\\<U=n<R<^<S<R=k<Y<P=o<S<R<P<R=e=`<X<R<W<Z<Q<R=m=m=g<W<V<T<]=g=m=n=l<R<X<\\<Q<Q=g<Y<P<Q<R<_<T<Y<S=l<R<Y<V=n<M<Y<U=k<\\=m<P<R<X<Y<W<T=n<\\<V<R<_<R<R<Q<W<\\<U<Q<_<R=l<R<X<Y<^<Y=l=m<T=c=m=n=l<\\<Q<Y=h<T<W=`<P=g=o=l<R<^<Q=c=l<\\<[<Q=g=i<T=m<V<\\=n=`<Q<Y<X<Y<W=b=c<Q<^<\\=l=c<P<Y<Q=`=d<Y<P<Q<R<_<T=i<X<\\<Q<Q<R<U<[<Q<\\=k<T=n<Q<Y<W=`<[=c=h<R=l=o<P<\\<N<Y<S<Y=l=`<P<Y=m=c=j<\\<[<\\=e<T=n=g<w=o=k=d<T<Y\fHD\fHU\fIl\fHn\fHy\fH\\\fHD\fIk\fHi\fHF\fHD\fIk\fHy\fHS\fHC\fHR\fHy\fH\\\fIk\fHn\fHi\fHD\fIa\fHC\fHy\fIa\fHC\fHR\fH{\fHR\fHk\fHM\fH@\fHR\fH\\\fIk\fHy\fHS\fHT\fIl\fHJ\fHS\fHC\fHR\fHF\fHU\fH^\fIk\fHT\fHS\fHn\fHU\fHA\fHR\fH\\\fHH\fHi\fHF\fHD\fIl\fHY\fHR\fH^\fIk\fHT\fIk\fHY\fHR\fHy\fH\\\fHH\fIk\fHB\fIk\fH\\\fIk\fHU\fIg\fHD\fIk\fHT\fHy\fHH\fIk\fH@\fHU\fIm\fHH\fHT\fHR\fHk\fHs\fHU\fIg\fH{\fHR\fHp\fHR\fHD\fIk\fHB\fHS\fHD\fHs\fHy\fH\\\fHH\fHR\fHy\fH\\\fHD\fHR\fHe\fHD\fHy\fIk\fHC\fHU\fHR\fHm\fHT\fH@\fHT\fIk\fHA\fHR\fH[\fHR\fHj\fHF\fHy\fIk\fH^\fHS\fHC\fIk\fHZ\fIm\fH\\\fIn\fHk\fHT\fHy\fIk\fHt\fHn\fHs\fIk\fHB\fIk\fH\\\fIl\fHT\fHy\fHH\fHR\fHB\fIk\fH\\\fHR\fH^\fIk\fHy\fH\\\fHi\fHK\fHS\fHy\fHi\fHF\fHD\fHR\fHT\fHB\fHR\fHp\fHB\fIm\fHq\fIk\fHy\fHR\fH\\\fHO\fHU\fIg\fHH\fHR\fHy\fHM\fHP\fIl\fHC\fHU\fHR\fHn\fHU\fIg\fHs\fH^\fHZ\fH@\fIa\fHJ\fH^\fHS\fHC\fHR\fHp\fIl\fHY\fHD\fHp\fHR\fHH\fHR\fHy\fId\fHT\fIk\fHj\fHF\fHy\fHR\fHY\fHR\fH^\fIl\fHJ\fIk\fHD\fIk\fHF\fIn\fH\\\fIl\fHF\fHR\fHD\fIl\fHe\fHT\fHy\fIk\fHU\fIg\fH{\fIl\fH@\fId\fHL\fHy\fHj\fHF\fHy\fIl\fHY\fH\\\fIa\fH[\fH{\fHR\fHn\fHY\fHj\fHF\fHy\fIg\fHp\fHS\fH^\fHR\fHp\fHR\fHD\fHR\fHT\fHU\fHB\fHH\fHU\fHB\fIk\fHn\fHe\fHD\fHy\fIl\fHC\fHR\fHU\fIn\fHJ\fH\\\fIa\fHp\fHT\fIn\fHv\fIl\fHF\fHT\fHn\fHJ\fHT\fHY\fHR\fH^\fHU\fIg\fHD\fHR\fHU\fIg\fHH\fIl\fHp\fId\fHT\fIk\fHY\fHR\fHF\fHT\fHp\fHD\fHH\fHR\fHD\fIk\fHH\fHR\fHp\fHR\fH\\\fIl\fHt\fHR\fHC\fH^\fHp\fHS\fH^\fIk\fHD\fIl\fHv\fIk\fHp\fHR\fHn\fHv\fHF\fHH\fIa\fH\\\fH{\fIn\fH{\fH^\fHp\fHR\fHH\fIk\fH@\fHR\fHU\fH\\\fHj\fHF\fHD\fIk\fHY\fHR\fHU\fHD\fHk\fHT\fHy\fHR\fHT\fIm\fH@\fHU\fH\\\fHU\fHD\fIk\fHk\fHT\fHT\fIk\fHT\fHU\fHS\fHH\fH@\fHM\fHP\fIk\fHt\fHs\fHD\fHR\fHH\fH^\fHR\fHZ\fHF\fHR\fHn\fHv\fHZ\fIa\fH\\\fIl\fH@\fHM\fHP\fIl\fHU\fIg\fHH\fIk\fHT\fHR\fHd\fHs\fHZ\fHR\fHC\fHJ\fHT\fHy\fHH\fIl\fHp\fHR\fHH\fIl\fHY\fHR\fH^\fHR\fHU\fHp\fHR\fH\\\fHF\fHs\fHD\fHR\fH\\\fHz\fHD\fIk\fHT\fHM\fHP\fHy\fHB\fHS\fH^\fHR\fHe\fHT\fHy\fIl\fHy\fIk\fHY\fH^\fH^\fH{\fHH\fHR\fHz\fHR\fHD\fHR\fHi\fH\\\fIa\fHI\fHp\fHU\fHR\fHn\fHJ\fIk\fHz\fHR\fHF\fHU\fH^\fIl\fHD\fHS\fHC\fHB\fH@\fHS\fHD\fHR\fH@\fId\fHn\fHy\fHy\fHU\fIl\fHn\fHy\fHU\fHD\fHR\fHJ\fIk\fHH\fHR\fHU\fHB\fH^\fIk\fHy\fHR\fHG\fIl\fHp\fH@\fHy\fHS\fHH\fIm\fH\\\fHH\fHB\fHR\fHn\fH{\fHY\fHU\fIl\fHn\fH\\\fIg\fHp\fHP\fHB\fHS\fH^\fIl\fHj\fH\\\fIg\fHF\fHT\fIk\fHD\fHR\fHC\fHR\fHJ\fHY\fH^\fIk\fHD\fIk\fHz\fHR\fHH\fHR\fHy\fH\\\fIl\fH@\fHe\fHD\fHy\fHR\fHp\fHY\fHR\fH@\fHF\fIn\fH\\\fHR\fH@\fHM\fHP\fHR\fHT\fI`\fHJ\fHR\fHZ\fIk\fHC\fH\\\fHy\fHS\fHC\fIk\fHy\fHU\fHR\fHn\fHi\fHy\fHT\fH\\\fH@\fHD\fHR\fHc\fHY\fHU\fHR\fHn\fHT\fIa\fHI\fH^\fHB\fHS\fH^\fIk\fH^\fIk\fHz\fHy\fHY\fHS\fH[\fHC\fHy\fIa\fH\\\fHn\fHT\fHB\fIn\fHU\fHI\fHR\fHD\fHR4F4_4F4[5f4U5i4X4K4]5o4E4D5d4K4_4[4E4K5h4Y5m4A4E5i5d4K4Z5f4U4K5h4B4K4Y4E4K5h5i4^5f4C4K5h4U4K5i4E4K5h5o4K4F4D4K5h4]4C5d4C4D4]5j4K5i4@4K5h4C5d5h4E4K5h4U4K5h5i4K5h5i5d5n4U4K5h4U4]4D5f4K5h4_4]5f4U4K5h4@5d4K5h4K5h4\\5k4K4D4K5h4A5f4K4E4K5h4A5n5d5n4K5h5o4]5f5i4K5h4U4]4K5n5i4A5m5d4T4E4K5h4G4K5j5f5i4X4K5k4C4E4K5h5i4]4O4E4K5h5n4]4N5j4K5h4X4D4K4D4K5h4A5d4K4]4K5h4@4C5f4C4K5h4O4_4]4E4K5h4U5h5d5i5i4@5i5d4U4E4K5h4]4A5i5j4K5h5j5n4K4[5m5h4_4[5f5j4K5h5o5d5f4F4K5h4C5j5f4K4D4]5o4K4F5k4K5h4]5f4K4Z4F4A5f4K4F5f4D4F5d5n5f4F4K5h4O5d5h5e4K5h4D4]5f4C4K5h5o5h4K5i4K5h4]4K4D4[4K5h4X4B4Y5f4_5f4K4]4K4F4K5h4G4K5h4G4K5h4Y5h4K4E4K5h4A4C5f4G4K5h4^5d4K4]4K5h4B5h5f4@4K5h4@5i5f4U4K5h4U4K5i5k4K5h4@5i4K5h4K5h4_4K4U4E5i4X4K5k4C5k4K5h4]4J5f4_4K5h4C4B5d5h4K5h5m5j5f4E4K5h5o4F4K4D4K5h4C5d4]5f4K5h4C4]5d4_4K4_4F4V4]5n4F4Y4K5i5f5i4K5h4D5j4K4F4K5h4U4T5f5ifmwfqwbjmnfmwvmgfqpwbmgjmd#>#evm`wjlm+*-isd!#tjgwk>!`lmejdvqbwjlm-smd!#tjgwk>!?algz#`obpp>!Nbwk-qbmgln+*`lmwfnslqbqz#Vmjwfg#Pwbwfp`jq`vnpwbm`fp-bssfmg@kjog+lqdbmjybwjlmp?psbm#`obpp>!!=?jnd#pq`>!,gjpwjmdvjpkfgwklvpbmgp#le#`lnnvmj`bwjlm`ofbq!=?,gju=jmufpwjdbwjlmebuj`lm-j`l!#nbqdjm.qjdkw9abpfg#lm#wkf#Nbppb`kvpfwwpwbaof#alqgfq>jmwfqmbwjlmbobopl#hmltm#bpsqlmvm`jbwjlmab`hdqlvmg9 esbggjmd.ofew9Elq#f{bnsof/#njp`foobmflvp%ow8,nbwk%dw8spz`kloldj`bojm#sbqwj`vobqfbq`k!#wzsf>!elqn#nfwklg>!bp#lsslpfg#wlPvsqfnf#@lvqwl``bpjlmbooz#Bggjwjlmbooz/Mlqwk#Bnfqj`bs{8ab`hdqlvmglsslqwvmjwjfpFmwfqwbjmnfmw-wlOltfq@bpf+nbmveb`wvqjmdsqlefppjlmbo#`lnajmfg#tjwkElq#jmpwbm`f/`lmpjpwjmd#le!#nb{ofmdwk>!qfwvqm#ebopf8`lmp`jlvpmfppNfgjwfqqbmfbmf{wqblqgjmbqzbppbppjmbwjlmpvapfrvfmwoz#avwwlm#wzsf>!wkf#mvnafq#lewkf#lqjdjmbo#`lnsqfkfmpjufqfefqp#wl#wkf?,vo=\t?,gju=\tskjolplskj`bool`bwjlm-kqfetbp#svaojpkfgPbm#Eqbm`jp`l+evm`wjlm+*x\t?gju#jg>!nbjmplskjpwj`bwfgnbwkfnbwj`bo#,kfbg=\x0e\t?algzpvddfpwp#wkbwgl`vnfmwbwjlm`lm`fmwqbwjlmqfobwjlmpkjspnbz#kbuf#affm+elq#f{bnsof/Wkjp#bqwj`of#jm#plnf#`bpfpsbqwp#le#wkf#gfejmjwjlm#leDqfbw#Aqjwbjm#`foosbggjmd>frvjubofmw#wlsob`fklogfq>!8#elmw.pjyf9#ivpwjej`bwjlmafojfufg#wkbwpveefqfg#eqlnbwwfnswfg#wl#ofbgfq#le#wkf`qjsw!#pq`>!,+evm`wjlm+*#xbqf#bubjobaof\t\n?ojmh#qfo>!#pq`>$kwws9,,jmwfqfpwfg#jm`lmufmwjlmbo#!#bow>!!#,=?,bqf#dfmfqboozkbp#bopl#affmnlpw#slsvobq#`lqqfpslmgjmd`qfgjwfg#tjwkwzof>!alqgfq9?,b=?,psbm=?,-dje!#tjgwk>!?jeqbnf#pq`>!wbaof#`obpp>!jmojmf.aol`h8b``lqgjmd#wl#wldfwkfq#tjwkbssql{jnbwfozsbqojbnfmwbqznlqf#bmg#nlqfgjpsobz9mlmf8wqbgjwjlmboozsqfglnjmbmwoz%maps8\x7f%maps8%maps8?,psbm=#`foopsb`jmd>?jmsvw#mbnf>!lq!#`lmwfmw>!`lmwqlufqpjbosqlsfqwz>!ld9,{.pkl`htbuf.gfnlmpwqbwjlmpvqqlvmgfg#azMfufqwkfofpp/tbp#wkf#ejqpw`lmpjgfqbaof#Bowklvdk#wkf#`loobalqbwjlmpklvog#mlw#afsqlslqwjlm#le?psbm#pwzof>!hmltm#bp#wkf#pklqwoz#bewfqelq#jmpwbm`f/gfp`qjafg#bp#,kfbg=\t?algz#pwbqwjmd#tjwkjm`qfbpjmdoz#wkf#eb`w#wkbwgjp`vppjlm#lenjggof#le#wkfbm#jmgjujgvbogjeej`vow#wl#sljmw#le#ujftklnlpf{vbojwzb``fswbm`f#le?,psbm=?,gju=nbmveb`wvqfqplqjdjm#le#wkf`lnnlmoz#vpfgjnslqwbm`f#legfmlnjmbwjlmpab`hdqlvmg9# ofmdwk#le#wkfgfwfqnjmbwjlmb#pjdmjej`bmw!#alqgfq>!3!=qfulovwjlmbqzsqjm`jsofp#lejp#`lmpjgfqfgtbp#gfufolsfgJmgl.Fvqlsfbmuvomfqbaof#wlsqlslmfmwp#lebqf#plnfwjnfp`olpfq#wl#wkfMft#Zlqh#@jwz#mbnf>!pfbq`kbwwqjavwfg#wl`lvqpf#le#wkfnbwkfnbwj`jbmaz#wkf#fmg#lebw#wkf#fmg#le!#alqgfq>!3!#wf`kmloldj`bo-qfnluf@obpp+aqbm`k#le#wkffujgfm`f#wkbw"Xfmgje^..=\x0e\tJmpwjwvwf#le#jmwl#b#pjmdofqfpsf`wjufoz-bmg#wkfqfelqfsqlsfqwjfp#lejp#ol`bwfg#jmplnf#le#tkj`kWkfqf#jp#bopl`lmwjmvfg#wl#bssfbqbm`f#le#%bns8mgbpk8#gfp`qjafp#wkf`lmpjgfqbwjlmbvwklq#le#wkfjmgfsfmgfmwozfrvjssfg#tjwkglfp#mlw#kbuf?,b=?b#kqfe>!`lmevpfg#tjwk?ojmh#kqfe>!,bw#wkf#bdf#lebssfbq#jm#wkfWkfpf#jm`ovgfqfdbqgofpp#le`lvog#af#vpfg#pwzof>%rvlw8pfufqbo#wjnfpqfsqfpfmw#wkfalgz=\t?,kwno=wklvdkw#wl#afslsvobwjlm#leslppjajojwjfpsfq`fmwbdf#leb``fpp#wl#wkfbm#bwwfnsw#wlsqlgv`wjlm#leirvfqz,irvfqzwtl#gjeefqfmwafolmd#wl#wkffpwbaojpknfmwqfsob`jmd#wkfgfp`qjswjlm!#gfwfqnjmf#wkfbubjobaof#elqB``lqgjmd#wl#tjgf#qbmdf#le\n?gju#`obpp>!nlqf#`lnnlmozlqdbmjpbwjlmpevm`wjlmbojwztbp#`lnsofwfg#%bns8ngbpk8#sbqwj`jsbwjlmwkf#`kbqb`wfqbm#bggjwjlmbobssfbqp#wl#afeb`w#wkbw#wkfbm#f{bnsof#lepjdmjej`bmwozlmnlvpflufq>!af`bvpf#wkfz#bpzm`#>#wqvf8sqlaofnp#tjwkpffnp#wl#kbufwkf#qfpvow#le#pq`>!kwws9,,ebnjojbq#tjwkslppfppjlm#leevm`wjlm#+*#xwllh#sob`f#jmbmg#plnfwjnfppvapwbmwjbooz?psbm=?,psbm=jp#lewfm#vpfgjm#bm#bwwfnswdqfbw#gfbo#leFmujqlmnfmwbopv``fppevooz#ujqwvbooz#boo13wk#`fmwvqz/sqlefppjlmbopmf`fppbqz#wl#gfwfqnjmfg#az`lnsbwjajojwzaf`bvpf#jw#jpGj`wjlmbqz#lenlgjej`bwjlmpWkf#elooltjmdnbz#qfefq#wl9@lmpfrvfmwoz/Jmwfqmbwjlmbobowklvdk#plnfwkbw#tlvog#aftlqog$p#ejqpw`obppjejfg#bpalwwln#le#wkf+sbqwj`vobqozbojdm>!ofew!#nlpw#`lnnlmozabpjp#elq#wkfelvmgbwjlm#le`lmwqjavwjlmpslsvobqjwz#le`fmwfq#le#wkfwl#qfgv`f#wkfivqjpgj`wjlmpbssql{jnbwjlm#lmnlvpflvw>!Mft#Wfpwbnfmw`loof`wjlm#le?,psbm=?,b=?,jm#wkf#Vmjwfgejon#gjqf`wlq.pwqj`w-gwg!=kbp#affm#vpfgqfwvqm#wl#wkfbowklvdk#wkjp`kbmdf#jm#wkfpfufqbo#lwkfqavw#wkfqf#bqfvmsqf`fgfmwfgjp#pjnjobq#wlfpsf`jbooz#jmtfjdkw9#alog8jp#`boofg#wkf`lnsvwbwjlmbojmgj`bwf#wkbwqfpwqj`wfg#wl\n?nfwb#mbnf>!bqf#wzsj`booz`lmeoj`w#tjwkKltfufq/#wkf#Bm#f{bnsof#le`lnsbqfg#tjwkrvbmwjwjfp#leqbwkfq#wkbm#b`lmpwfoobwjlmmf`fppbqz#elqqfslqwfg#wkbwpsf`jej`bwjlmslojwj`bo#bmg%maps8%maps8?qfefqfm`fp#wlwkf#pbnf#zfbqDlufqmnfmw#ledfmfqbwjlm#lekbuf#mlw#affmpfufqbo#zfbqp`lnnjwnfmw#wl\n\n?vo#`obpp>!ujpvbojybwjlm2:wk#`fmwvqz/sqb`wjwjlmfqpwkbw#kf#tlvogbmg#`lmwjmvfgl``vsbwjlm#lejp#gfejmfg#bp`fmwqf#le#wkfwkf#bnlvmw#le=?gju#pwzof>!frvjubofmw#legjeefqfmwjbwfaqlvdkw#balvwnbqdjm.ofew9#bvwlnbwj`boozwklvdkw#le#bpPlnf#le#wkfpf\t?gju#`obpp>!jmsvw#`obpp>!qfsob`fg#tjwkjp#lmf#le#wkffgv`bwjlm#bmgjmeovfm`fg#azqfsvwbwjlm#bp\t?nfwb#mbnf>!b``lnnlgbwjlm?,gju=\t?,gju=obqdf#sbqw#leJmpwjwvwf#elqwkf#pl.`boofg#bdbjmpw#wkf#Jm#wkjp#`bpf/tbp#bssljmwfg`objnfg#wl#afKltfufq/#wkjpGfsbqwnfmw#lewkf#qfnbjmjmdfeef`w#lm#wkfsbqwj`vobqoz#gfbo#tjwk#wkf\t?gju#pwzof>!bonlpw#botbzpbqf#`vqqfmwozf{sqfppjlm#leskjolplskz#leelq#nlqf#wkbm`jujojybwjlmplm#wkf#jpobmgpfof`wfgJmgf{`bm#qfpvow#jm!#ubovf>!!#,=wkf#pwqv`wvqf#,=?,b=?,gju=Nbmz#le#wkfpf`bvpfg#az#wkfle#wkf#Vmjwfgpsbm#`obpp>!n`bm#af#wqb`fgjp#qfobwfg#wlaf`bnf#lmf#lejp#eqfrvfmwozojujmd#jm#wkfwkflqfwj`boozElooltjmd#wkfQfulovwjlmbqzdlufqmnfmw#jmjp#gfwfqnjmfgwkf#slojwj`bojmwqlgv`fg#jmpveej`jfmw#wlgfp`qjswjlm!=pklqw#pwlqjfppfsbqbwjlm#lebp#wl#tkfwkfqhmltm#elq#jwptbp#jmjwjboozgjpsobz9aol`hjp#bm#f{bnsofwkf#sqjm`jsbo`lmpjpwp#le#bqf`ldmjyfg#bp,algz=?,kwno=b#pvapwbmwjboqf`lmpwqv`wfgkfbg#le#pwbwfqfpjpwbm`f#wlvmgfqdqbgvbwfWkfqf#bqf#wtldqbujwbwjlmbobqf#gfp`qjafgjmwfmwjlmboozpfqufg#bp#wkf`obpp>!kfbgfqlsslpjwjlm#wlevmgbnfmwboozglnjmbwfg#wkfbmg#wkf#lwkfqboojbm`f#tjwktbp#elq`fg#wlqfpsf`wjufoz/bmg#slojwj`bojm#pvsslqw#lesflsof#jm#wkf13wk#`fmwvqz-bmg#svaojpkfgolbg@kbqwafbwwl#vmgfqpwbmgnfnafq#pwbwfpfmujqlmnfmwboejqpw#kboe#le`lvmwqjfp#bmgbq`kjwf`wvqboaf#`lmpjgfqfg`kbqb`wfqjyfg`ofbqJmwfqubobvwklqjwbwjufEfgfqbwjlm#letbp#pv``ffgfgbmg#wkfqf#bqfb#`lmpfrvfm`fwkf#Sqfpjgfmwbopl#jm`ovgfgeqff#plewtbqfpv``fppjlm#legfufolsfg#wkftbp#gfpwqlzfgbtbz#eqln#wkf8\t?,p`qjsw=\t?bowklvdk#wkfzelooltfg#az#bnlqf#sltfqevoqfpvowfg#jm#bVmjufqpjwz#leKltfufq/#nbmzwkf#sqfpjgfmwKltfufq/#plnfjp#wklvdkw#wlvmwjo#wkf#fmgtbp#bmmlvm`fgbqf#jnslqwbmwbopl#jm`ovgfp=?jmsvw#wzsf>wkf#`fmwfq#le#GL#MLW#BOWFQvpfg#wl#qfefqwkfnfp,<plqw>wkbw#kbg#affmwkf#abpjp#elqkbp#gfufolsfgjm#wkf#pvnnfq`lnsbqbwjufozgfp`qjafg#wkfpv`k#bp#wklpfwkf#qfpvowjmdjp#jnslppjaofubqjlvp#lwkfqPlvwk#Beqj`bmkbuf#wkf#pbnffeef`wjufmfppjm#tkj`k#`bpf8#wf{w.bojdm9pwqv`wvqf#bmg8#ab`hdqlvmg9qfdbqgjmd#wkfpvsslqwfg#wkfjp#bopl#hmltmpwzof>!nbqdjmjm`ovgjmd#wkfabkbpb#Nfobzvmlqph#alhn/Iomlqph#mzmlqphpolufm)M(ajmbjmwfqmb`jlmbo`bojej`b`j/_m`lnvmj`b`j/_m`lmpwqv``j/_m!=?gju#`obpp>!gjpbnajdvbwjlmGlnbjmMbnf$/#$bgnjmjpwqbwjlmpjnvowbmflvpozwqbmpslqwbwjlmJmwfqmbwjlmbo#nbqdjm.alwwln9qfpslmpjajojwz?"Xfmgje^..=\t?,=?nfwb#mbnf>!jnsofnfmwbwjlmjmeqbpwqv`wvqfqfsqfpfmwbwjlmalqgfq.alwwln9?,kfbg=\t?algz=>kwws&0B&1E&1E?elqn#nfwklg>!nfwklg>!slpw!#,ebuj`lm-j`l!#~*8\t?,p`qjsw=\t-pfwBwwqjavwf+Bgnjmjpwqbwjlm>#mft#Bqqbz+*8?"Xfmgje^..=\x0e\tgjpsobz9aol`h8Vmelqwvmbwfoz/!=%maps8?,gju=,ebuj`lm-j`l!=>$pwzofpkffw$#jgfmwjej`bwjlm/#elq#f{bnsof/?oj=?b#kqfe>!,bm#bowfqmbwjufbp#b#qfpvow#lesw!=?,p`qjsw=\twzsf>!pvanjw!#\t+evm`wjlm+*#xqf`lnnfmgbwjlmelqn#b`wjlm>!,wqbmpelqnbwjlmqf`lmpwqv`wjlm-pwzof-gjpsobz#B``lqgjmd#wl#kjggfm!#mbnf>!bolmd#tjwk#wkfgl`vnfmw-algz-bssql{jnbwfoz#@lnnvmj`bwjlmpslpw!#b`wjlm>!nfbmjmd#%rvlw8..?"Xfmgje^..=Sqjnf#Njmjpwfq`kbqb`wfqjpwj`?,b=#?b#`obpp>wkf#kjpwlqz#le#lmnlvpflufq>!wkf#dlufqmnfmwkqfe>!kwwsp9,,tbp#lqjdjmbooztbp#jmwqlgv`fg`obppjej`bwjlmqfsqfpfmwbwjufbqf#`lmpjgfqfg?"Xfmgje^..=\t\tgfsfmgp#lm#wkfVmjufqpjwz#le#jm#`lmwqbpw#wl#sob`fklogfq>!jm#wkf#`bpf#lejmwfqmbwjlmbo#`lmpwjwvwjlmbopwzof>!alqgfq.9#evm`wjlm+*#xAf`bvpf#le#wkf.pwqj`w-gwg!=\t?wbaof#`obpp>!b``lnsbmjfg#azb``lvmw#le#wkf?p`qjsw#pq`>!,mbwvqf#le#wkf#wkf#sflsof#jm#jm#bggjwjlm#wlp*8#ip-jg#>#jg!#tjgwk>!233&!qfdbqgjmd#wkf#Qlnbm#@bwkloj`bm#jmgfsfmgfmwelooltjmd#wkf#-dje!#tjgwk>!2wkf#elooltjmd#gjp`qjnjmbwjlmbq`kbfloldj`bosqjnf#njmjpwfq-ip!=?,p`qjsw=`lnajmbwjlm#le#nbqdjmtjgwk>!`qfbwfFofnfmw+t-bwwb`kFufmw+?,b=?,wg=?,wq=pq`>!kwwsp9,,bJm#sbqwj`vobq/#bojdm>!ofew!#@yf`k#Qfsvaoj`Vmjwfg#Hjmdgln`lqqfpslmgfm`f`lm`ovgfg#wkbw-kwno!#wjwof>!+evm`wjlm#+*#x`lnfp#eqln#wkfbssoj`bwjlm#le?psbm#`obpp>!pafojfufg#wl#affnfmw+$p`qjsw$?,b=\t?,oj=\t?ojufqz#gjeefqfmw=?psbm#`obpp>!lswjlm#ubovf>!+bopl#hmltm#bp\n?oj=?b#kqfe>!=?jmsvw#mbnf>!pfsbqbwfg#eqlnqfefqqfg#wl#bp#ubojdm>!wls!=elvmgfq#le#wkfbwwfnswjmd#wl#`bqalm#gjl{jgf\t\t?gju#`obpp>!`obpp>!pfbq`k.,algz=\t?,kwno=lsslqwvmjwz#wl`lnnvmj`bwjlmp?,kfbg=\x0e\t?algz#pwzof>!tjgwk9Wj\rVSmd#Uj\rWkw`kbmdfp#jm#wkfalqgfq.`lolq9 3!#alqgfq>!3!#?,psbm=?,gju=?tbp#gjp`lufqfg!#wzsf>!wf{w!#*8\t?,p`qjsw=\t\tGfsbqwnfmw#le#f``ofpjbpwj`bowkfqf#kbp#affmqfpvowjmd#eqln?,algz=?,kwno=kbp#mfufq#affmwkf#ejqpw#wjnfjm#qfpslmpf#wlbvwlnbwj`booz#?,gju=\t\t?gju#jtbp#`lmpjgfqfgsfq`fmw#le#wkf!#,=?,b=?,gju=`loof`wjlm#le#gfp`fmgfg#eqlnpf`wjlm#le#wkfb``fsw.`kbqpfwwl#af#`lmevpfgnfnafq#le#wkf#sbggjmd.qjdkw9wqbmpobwjlm#lejmwfqsqfwbwjlm#kqfe>$kwws9,,tkfwkfq#lq#mlwWkfqf#bqf#boplwkfqf#bqf#nbmzb#pnboo#mvnafqlwkfq#sbqwp#lejnslppjaof#wl##`obpp>!avwwlmol`bwfg#jm#wkf-#Kltfufq/#wkfbmg#fufmwvboozBw#wkf#fmg#le#af`bvpf#le#jwpqfsqfpfmwp#wkf?elqn#b`wjlm>!#nfwklg>!slpw!jw#jp#slppjaofnlqf#ojhfoz#wlbm#jm`qfbpf#jmkbuf#bopl#affm`lqqfpslmgp#wlbmmlvm`fg#wkbwbojdm>!qjdkw!=nbmz#`lvmwqjfpelq#nbmz#zfbqpfbqojfpw#hmltmaf`bvpf#jw#tbpsw!=?,p`qjsw=\x0e#ubojdm>!wls!#jmkbajwbmwp#leelooltjmd#zfbq\x0e\t?gju#`obpp>!njoojlm#sflsof`lmwqlufqpjbo#`lm`fqmjmd#wkfbqdvf#wkbw#wkfdlufqmnfmw#bmgb#qfefqfm`f#wlwqbmpefqqfg#wlgfp`qjajmd#wkf#pwzof>!`lolq9bowklvdk#wkfqfafpw#hmltm#elqpvanjw!#mbnf>!nvowjsoj`bwjlmnlqf#wkbm#lmf#qf`ldmjwjlm#le@lvm`jo#le#wkffgjwjlm#le#wkf##?nfwb#mbnf>!Fmwfqwbjmnfmw#btbz#eqln#wkf#8nbqdjm.qjdkw9bw#wkf#wjnf#lejmufpwjdbwjlmp`lmmf`wfg#tjwkbmg#nbmz#lwkfqbowklvdk#jw#jpafdjmmjmd#tjwk#?psbm#`obpp>!gfp`fmgbmwp#le?psbm#`obpp>!j#bojdm>!qjdkw!?,kfbg=\t?algz#bpsf`wp#le#wkfkbp#pjm`f#affmFvqlsfbm#Vmjlmqfnjmjp`fmw#lenlqf#gjeej`vowUj`f#Sqfpjgfmw`lnslpjwjlm#lesbppfg#wkqlvdknlqf#jnslqwbmwelmw.pjyf922s{f{sobmbwjlm#lewkf#`lm`fsw#letqjwwfm#jm#wkf\n?psbm#`obpp>!jp#lmf#le#wkf#qfpfnaobm`f#wllm#wkf#dqlvmgptkj`k#`lmwbjmpjm`ovgjmd#wkf#gfejmfg#az#wkfsvaoj`bwjlm#lenfbmp#wkbw#wkflvwpjgf#le#wkfpvsslqw#le#wkf?jmsvw#`obpp>!?psbm#`obpp>!w+Nbwk-qbmgln+*nlpw#sqlnjmfmwgfp`qjswjlm#le@lmpwbmwjmlsoftfqf#svaojpkfg?gju#`obpp>!pfbssfbqp#jm#wkf2!#kfjdkw>!2!#nlpw#jnslqwbmwtkj`k#jm`ovgfptkj`k#kbg#affmgfpwqv`wjlm#lewkf#slsvobwjlm\t\n?gju#`obpp>!slppjajojwz#leplnfwjnfp#vpfgbssfbq#wl#kbufpv``fpp#le#wkfjmwfmgfg#wl#afsqfpfmw#jm#wkfpwzof>!`ofbq9a\x0e\t?,p`qjsw=\x0e\t?tbp#elvmgfg#jmjmwfqujft#tjwk\\jg!#`lmwfmw>!`bsjwbo#le#wkf\x0e\t?ojmh#qfo>!pqfofbpf#le#wkfsljmw#lvw#wkbw{NOKwwsQfrvfpwbmg#pvapfrvfmwpf`lmg#obqdfpwufqz#jnslqwbmwpsf`jej`bwjlmppvqeb`f#le#wkfbssojfg#wl#wkfelqfjdm#sloj`z\\pfwGlnbjmMbnffpwbaojpkfg#jmjp#afojfufg#wlJm#bggjwjlm#wlnfbmjmd#le#wkfjp#mbnfg#bewfqwl#sqlwf`w#wkfjp#qfsqfpfmwfgGf`obqbwjlm#lenlqf#feej`jfmw@obppjej`bwjlmlwkfq#elqnp#lekf#qfwvqmfg#wl?psbm#`obpp>!`sfqelqnbm`f#le+evm`wjlm+*#x\x0eje#bmg#lmoz#jeqfdjlmp#le#wkfofbgjmd#wl#wkfqfobwjlmp#tjwkVmjwfg#Mbwjlmppwzof>!kfjdkw9lwkfq#wkbm#wkfzsf!#`lmwfmw>!Bppl`jbwjlm#le\t?,kfbg=\t?algzol`bwfg#lm#wkfjp#qfefqqfg#wl+jm`ovgjmd#wkf`lm`fmwqbwjlmpwkf#jmgjujgvbobnlmd#wkf#nlpwwkbm#bmz#lwkfq,=\t?ojmh#qfo>!#qfwvqm#ebopf8wkf#svqslpf#lewkf#bajojwz#wl8`lolq9 eee~\t-\t?psbm#`obpp>!wkf#pvaif`w#legfejmjwjlmp#le=\x0e\t?ojmh#qfo>!`objn#wkbw#wkfkbuf#gfufolsfg?wbaof#tjgwk>!`fofaqbwjlm#leElooltjmd#wkf#wl#gjpwjmdvjpk?psbm#`obpp>!awbhfp#sob`f#jmvmgfq#wkf#mbnfmlwfg#wkbw#wkf=?"Xfmgje^..=\tpwzof>!nbqdjm.jmpwfbg#le#wkfjmwqlgv`fg#wkfwkf#sql`fpp#lejm`qfbpjmd#wkfgjeefqfm`fp#jmfpwjnbwfg#wkbwfpsf`jbooz#wkf,gju=?gju#jg>!tbp#fufmwvboozwkqlvdklvw#kjpwkf#gjeefqfm`fplnfwkjmd#wkbwpsbm=?,psbm=?,pjdmjej`bmwoz#=?,p`qjsw=\x0e\t\x0e\tfmujqlmnfmwbo#wl#sqfufmw#wkfkbuf#affm#vpfgfpsf`jbooz#elqvmgfqpwbmg#wkfjp#fppfmwjbooztfqf#wkf#ejqpwjp#wkf#obqdfpwkbuf#affm#nbgf!#pq`>!kwws9,,jmwfqsqfwfg#bppf`lmg#kboe#le`qloojmd>!ml!#jp#`lnslpfg#leJJ/#Kloz#Qlnbmjp#f{sf`wfg#wlkbuf#wkfjq#ltmgfejmfg#bp#wkfwqbgjwjlmbooz#kbuf#gjeefqfmwbqf#lewfm#vpfgwl#fmpvqf#wkbwbdqffnfmw#tjwk`lmwbjmjmd#wkfbqf#eqfrvfmwozjmelqnbwjlm#lmf{bnsof#jp#wkfqfpvowjmd#jm#b?,b=?,oj=?,vo=#`obpp>!ellwfqbmg#fpsf`jboozwzsf>!avwwlm!#?,psbm=?,psbm=tkj`k#jm`ovgfg=\t?nfwb#mbnf>!`lmpjgfqfg#wkf`bqqjfg#lvw#azKltfufq/#jw#jpaf`bnf#sbqw#lejm#qfobwjlm#wlslsvobq#jm#wkfwkf#`bsjwbo#letbp#leej`jbooztkj`k#kbp#affmwkf#Kjpwlqz#lebowfqmbwjuf#wlgjeefqfmw#eqlnwl#pvsslqw#wkfpvddfpwfg#wkbwjm#wkf#sql`fpp##?gju#`obpp>!wkf#elvmgbwjlmaf`bvpf#le#kjp`lm`fqmfg#tjwkwkf#vmjufqpjwzlsslpfg#wl#wkfwkf#`lmwf{w#le?psbm#`obpp>!swf{w!#mbnf>!r!\n\n?gju#`obpp>!wkf#p`jfmwjej`qfsqfpfmwfg#aznbwkfnbwj`jbmpfof`wfg#az#wkfwkbw#kbuf#affm=?gju#`obpp>!`gju#jg>!kfbgfqjm#sbqwj`vobq/`lmufqwfg#jmwl*8\t?,p`qjsw=\t?skjolplskj`bo#pqsphlkqubwphjwj\rVSmd#Uj\rWkw<L=o=m=m<V<T<U=l=o=m=m<V<T<Ujmufpwjdb`j/_msbqwj`jsb`j/_m<V<R=n<R=l=g<Y<R<]<W<\\=m=n<T<V<R=n<R=l=g<U=k<Y<W<R<^<Y<V=m<T=m=n<Y<P=g<q<R<^<R=m=n<T<V<R=n<R=l=g=i<R<]<W<\\=m=n=`<^=l<Y<P<Y<Q<T<V<R=n<R=l<\\=c=m<Y<_<R<X<Q=c=m<V<\\=k<\\=n=`<Q<R<^<R=m=n<T<O<V=l<\\<T<Q=g<^<R<S=l<R=m=g<V<R=n<R=l<R<U=m<X<Y<W<\\=n=`<S<R<P<R=e=`=b=m=l<Y<X=m=n<^<R<]=l<\\<[<R<P=m=n<R=l<R<Q=g=o=k<\\=m=n<T<Y=n<Y=k<Y<Q<T<Y<\x7f<W<\\<^<Q<\\=c<T=m=n<R=l<T<T=m<T=m=n<Y<P<\\=l<Y=d<Y<Q<T=c<M<V<\\=k<\\=n=`<S<R=a=n<R<P=o=m<W<Y<X=o<Y=n=m<V<\\<[<\\=n=`=n<R<^<\\=l<R<^<V<R<Q<Y=k<Q<R=l<Y=d<Y<Q<T<Y<V<R=n<R=l<R<Y<R=l<_<\\<Q<R<^<V<R=n<R=l<R<P<L<Y<V<W<\\<P<\\4K5h5i5j4F4C5e5i5j4F4C5f4K4F4K5h5i5d4Z5d4U4K5h4D4]4K5i4@4K5h5i5d4K5n4U4K5h4]4_4K4J5h5i4X4K4]5o4K4F4K5h4O4U4Z4K4M4K5h4]5f4K4Z4E4K5h4F4Y5i5f5i4K5h4K4U4Z4K4M4K5h5j4F4K4J4@4K5h4O5h4U4K4D4K5h4F4_4@5f5h4K5h4O5n4_4K5i4K5h4Z4V4[4K4F4K5h5m5f4C5f5d4K5h4F4]4A5f4D4K5h4@4C5f4C4E4K5h4F4U5h5f5i4K5h4O4B4D4K4]4K5h4K5m5h4K5i4K5h4O5m5h4K5i4K5h4F4K4]5f4B4K5h4F5n5j5f4E4K5h4K5h4U4K4D4K5h4B5d4K4[4]4K5h5i4@4F5i4U4K5h4C5f5o5d4]4K5h4_5f4K4A4E4U4D4C4K5h5h5k4K5h4F4]4D5f4E4K5h4]5d4K4D4[4K5h4O4C4D5f4E4K5h4K4B4D4K4]4K5h5i4F4A4C4E4K5h4K4V4K5j5f`vqplq9sljmwfq8?,wjwof=\t?nfwb#!#kqfe>!kwws9,,!=?psbm#`obpp>!nfnafqp#le#wkf#tjmglt-ol`bwjlmufqwj`bo.bojdm9,b=#\x7f#?b#kqfe>!?"gl`wzsf#kwno=nfgjb>!p`qffm!#?lswjlm#ubovf>!ebuj`lm-j`l!#,=\t\n\n?gju#`obpp>!`kbqb`wfqjpwj`p!#nfwklg>!dfw!#,algz=\t?,kwno=\tpklqw`vw#j`lm!#gl`vnfmw-tqjwf+sbggjmd.alwwln9qfsqfpfmwbwjufppvanjw!#ubovf>!bojdm>!`fmwfq!#wkqlvdklvw#wkf#p`jfm`f#ej`wjlm\t##?gju#`obpp>!pvanjw!#`obpp>!lmf#le#wkf#nlpw#ubojdm>!wls!=?tbp#fpwbaojpkfg*8\x0e\t?,p`qjsw=\x0e\tqfwvqm#ebopf8!=*-pwzof-gjpsobzaf`bvpf#le#wkf#gl`vnfmw-`llhjf?elqn#b`wjlm>!,~algzxnbqdjm938Fm`z`olsfgjb#leufqpjlm#le#wkf#-`qfbwfFofnfmw+mbnf!#`lmwfmw>!?,gju=\t?,gju=\t\tbgnjmjpwqbwjuf#?,algz=\t?,kwno=kjpwlqz#le#wkf#!=?jmsvw#wzsf>!slqwjlm#le#wkf#bp#sbqw#le#wkf#%maps8?b#kqfe>!lwkfq#`lvmwqjfp!=\t?gju#`obpp>!?,psbm=?,psbm=?Jm#lwkfq#tlqgp/gjpsobz9#aol`h8`lmwqlo#le#wkf#jmwqlgv`wjlm#le,=\t?nfwb#mbnf>!bp#tfoo#bp#wkf#jm#qf`fmw#zfbqp\x0e\t\n?gju#`obpp>!?,gju=\t\n?,gju=\tjmpsjqfg#az#wkfwkf#fmg#le#wkf#`lnsbwjaof#tjwkaf`bnf#hmltm#bp#pwzof>!nbqdjm9-ip!=?,p`qjsw=?#Jmwfqmbwjlmbo#wkfqf#kbuf#affmDfqnbm#obmdvbdf#pwzof>!`lolq9 @lnnvmjpw#Sbqwz`lmpjpwfmw#tjwkalqgfq>!3!#`foo#nbqdjmkfjdkw>!wkf#nbilqjwz#le!#bojdm>!`fmwfqqfobwfg#wl#wkf#nbmz#gjeefqfmw#Lqwklgl{#@kvq`kpjnjobq#wl#wkf#,=\t?ojmh#qfo>!ptbp#lmf#le#wkf#vmwjo#kjp#gfbwk~*+*8\t?,p`qjsw=lwkfq#obmdvbdfp`lnsbqfg#wl#wkfslqwjlmp#le#wkfwkf#Mfwkfqobmgpwkf#nlpw#`lnnlmab`hdqlvmg9vqo+bqdvfg#wkbw#wkfp`qloojmd>!ml!#jm`ovgfg#jm#wkfMlqwk#Bnfqj`bm#wkf#mbnf#le#wkfjmwfqsqfwbwjlmpwkf#wqbgjwjlmbogfufolsnfmw#le#eqfrvfmwoz#vpfgb#`loof`wjlm#leufqz#pjnjobq#wlpvqqlvmgjmd#wkff{bnsof#le#wkjpbojdm>!`fmwfq!=tlvog#kbuf#affmjnbdf\\`bswjlm#>bwwb`kfg#wl#wkfpvddfpwjmd#wkbwjm#wkf#elqn#le#jmuloufg#jm#wkfjp#gfqjufg#eqlnmbnfg#bewfq#wkfJmwqlgv`wjlm#wlqfpwqj`wjlmp#lm#pwzof>!tjgwk9#`bm#af#vpfg#wl#wkf#`qfbwjlm#lenlpw#jnslqwbmw#jmelqnbwjlm#bmgqfpvowfg#jm#wkf`loobspf#le#wkfWkjp#nfbmp#wkbwfofnfmwp#le#wkftbp#qfsob`fg#azbmbozpjp#le#wkfjmpsjqbwjlm#elqqfdbqgfg#bp#wkfnlpw#pv``fppevohmltm#bp#%rvlw8b#`lnsqfkfmpjufKjpwlqz#le#wkf#tfqf#`lmpjgfqfgqfwvqmfg#wl#wkfbqf#qfefqqfg#wlVmplvq`fg#jnbdf=\t\n?gju#`obpp>!`lmpjpwp#le#wkfpwlsSqlsbdbwjlmjmwfqfpw#jm#wkfbubjobajojwz#lebssfbqp#wl#kbuffof`wqlnbdmfwj`fmbaofPfquj`fp+evm`wjlm#le#wkfJw#jp#jnslqwbmw?,p`qjsw=?,gju=evm`wjlm+*xubq#qfobwjuf#wl#wkfbp#b#qfpvow#le#wkf#slpjwjlm#leElq#f{bnsof/#jm#nfwklg>!slpw!#tbp#elooltfg#az%bns8ngbpk8#wkfwkf#bssoj`bwjlmip!=?,p`qjsw=\x0e\tvo=?,gju=?,gju=bewfq#wkf#gfbwktjwk#qfpsf`w#wlpwzof>!sbggjmd9jp#sbqwj`vobqozgjpsobz9jmojmf8#wzsf>!pvanjw!#jp#gjujgfg#jmwl\bTA\nzk#+\vBl\bQ\x7f*qfpslmpbajojgbgbgnjmjpwqb`j/_mjmwfqmb`jlmbofp`lqqfpslmgjfmwf\fHe\fHF\fHC\fIg\fH{\fHF\fIn\fH\\\fIa\fHY\fHU\fHB\fHR\fH\\\fIk\fH^\fIg\fH{\fIg\fHn\fHv\fIm\fHD\fHR\fHY\fH^\fIk\fHy\fHS\fHD\fHT\fH\\\fHy\fHR\fH\\\fHF\fIm\fH^\fHS\fHT\fHz\fIg\fHp\fIk\fHn\fHv\fHR\fHU\fHS\fHc\fHA\fIk\fHp\fIk\fHn\fHZ\fHR\fHB\fHS\fH^\fHU\fHB\fHR\fH\\\fIl\fHp\fHR\fH{\fH\\\fHO\fH@\fHD\fHR\fHD\fIk\fHy\fIm\fHB\fHR\fH\\\fH@\fIa\fH^\fIe\fH{\fHB\fHR\fH^\fHS\fHy\fHB\fHU\fHS\fH^\fHR\fHF\fIo\fH[\fIa\fHL\fH@\fHN\fHP\fHH\fIk\fHA\fHR\fHp\fHF\fHR\fHy\fIa\fH^\fHS\fHy\fHs\fIa\fH\\\fIk\fHD\fHz\fHS\fH^\fHR\fHG\fHJ\fI`\fH\\\fHR\fHD\fHB\fHR\fHB\fH^\fIk\fHB\fHH\fHJ\fHR\fHD\fH@\fHR\fHp\fHR\fH\\\fHY\fHS\fHy\fHR\fHT\fHy\fIa\fHC\fIg\fHn\fHv\fHR\fHU\fHH\fIk\fHF\fHU\fIm\fHm\fHv\fH@\fHH\fHR\fHC\fHR\fHT\fHn\fHY\fHR\fHJ\fHJ\fIk\fHz\fHD\fIk\fHF\fHS\fHw\fH^\fIk\fHY\fHS\fHZ\fIk\fH[\fH\\\fHR\fHp\fIa\fHC\fHe\fHH\fIa\fHH\fH\\\fHB\fIm\fHn\fH@\fHd\fHJ\fIg\fHD\fIg\fHn\fHe\fHF\fHy\fH\\\fHO\fHF\fHN\fHP\fIk\fHn\fHT\fIa\fHI\fHS\fHH\fHG\fHS\fH^\fIa\fHB\fHB\fIm\fHz\fIa\fHC\fHi\fHv\fIa\fHw\fHR\fHw\fIn\fHs\fHH\fIl\fHT\fHn\fH{\fIl\fHH\fHp\fHR\fHc\fH{\fHR\fHY\fHS\fHA\fHR\fH{\fHt\fHO\fIa\fHs\fIk\fHJ\fIn\fHT\fH\\\fIk\fHJ\fHS\fHD\fIg\fHn\fHU\fHH\fIa\fHC\fHR\fHT\fIk\fHy\fIa\fHT\fH{\fHR\fHn\fHK\fIl\fHY\fHS\fHZ\fIa\fHY\fH\\\fHR\fHH\fIk\fHn\fHJ\fId\fHs\fIa\fHT\fHD\fHy\fIa\fHZ\fHR\fHT\fHR\fHB\fHD\fIk\fHi\fHJ\fHR\fH^\fHH\fH@\fHS\fHp\fH^\fIl\fHF\fIm\fH\\\fIn\fH[\fHU\fHS\fHn\fHJ\fIl\fHB\fHS\fHH\fIa\fH\\\fHy\fHY\fHS\fHH\fHR\fH\\\fIm\fHF\fHC\fIk\fHT\fIa\fHI\fHR\fHD\fHy\fH\\\fIg\fHM\fHP\fHB\fIm\fHy\fIa\fHH\fHC\fIg\fHp\fHD\fHR\fHy\fIo\fHF\fHC\fHR\fHF\fIg\fHT\fIa\fHs\fHt\fH\\\fIk\fH^\fIn\fHy\fHR\fH\\\fIa\fHC\fHY\fHS\fHv\fHR\fH\\\fHT\fIn\fHv\fHD\fHR\fHB\fIn\fH^\fIa\fHC\fHJ\fIk\fHz\fIk\fHn\fHU\fHB\fIk\fHZ\fHR\fHT\fIa\fHy\fIn\fH^\fHB\fId\fHn\fHD\fIk\fHH\fId\fHC\fHR\fH\\\fHp\fHS\fHT\fHy\fIkqpp({no!#wjwof>!.wzsf!#`lmwfmw>!wjwof!#`lmwfmw>!bw#wkf#pbnf#wjnf-ip!=?,p`qjsw=\t?!#nfwklg>!slpw!#?,psbm=?,b=?,oj=ufqwj`bo.bojdm9w,irvfqz-njm-ip!=-`oj`h+evm`wjlm+#pwzof>!sbggjmd.~*+*8\t?,p`qjsw=\t?,psbm=?b#kqfe>!?b#kqfe>!kwws9,,*8#qfwvqm#ebopf8wf{w.gf`lqbwjlm9#p`qloojmd>!ml!#alqgfq.`loobspf9bppl`jbwfg#tjwk#Abkbpb#JmglmfpjbFmdojpk#obmdvbdf?wf{w#{no9psb`f>-dje!#alqgfq>!3!?,algz=\t?,kwno=\tlufqeolt9kjggfm8jnd#pq`>!kwws9,,bggFufmwOjpwfmfqqfpslmpjaof#elq#p-ip!=?,p`qjsw=\t,ebuj`lm-j`l!#,=lsfqbwjmd#pzpwfn!#pwzof>!tjgwk92wbqdfw>!\\aobmh!=Pwbwf#Vmjufqpjwzwf{w.bojdm9ofew8\tgl`vnfmw-tqjwf+/#jm`ovgjmd#wkf#bqlvmg#wkf#tlqog*8\x0e\t?,p`qjsw=\x0e\t?!#pwzof>!kfjdkw98lufqeolt9kjggfmnlqf#jmelqnbwjlmbm#jmwfqmbwjlmbob#nfnafq#le#wkf#lmf#le#wkf#ejqpw`bm#af#elvmg#jm#?,gju=\t\n\n?,gju=\tgjpsobz9#mlmf8!=!#,=\t?ojmh#qfo>!\t##+evm`wjlm+*#xwkf#26wk#`fmwvqz-sqfufmwGfebvow+obqdf#mvnafq#le#Azybmwjmf#Fnsjqf-isd\x7fwkvna\x7fofew\x7fubpw#nbilqjwz#lenbilqjwz#le#wkf##bojdm>!`fmwfq!=Vmjufqpjwz#Sqfppglnjmbwfg#az#wkfPf`lmg#Tlqog#Tbqgjpwqjavwjlm#le#pwzof>!slpjwjlm9wkf#qfpw#le#wkf#`kbqb`wfqjyfg#az#qfo>!mleloolt!=gfqjufp#eqln#wkfqbwkfq#wkbm#wkf#b#`lnajmbwjlm#lepwzof>!tjgwk9233Fmdojpk.psfbhjmd`lnsvwfq#p`jfm`falqgfq>!3!#bow>!wkf#f{jpwfm`f#leGfnl`qbwj`#Sbqwz!#pwzof>!nbqdjm.Elq#wkjp#qfbplm/-ip!=?,p`qjsw=\t\npAzWbdMbnf+p*X3^ip!=?,p`qjsw=\x0e\t?-ip!=?,p`qjsw=\x0e\tojmh#qfo>!j`lm!#$#bow>$$#`obpp>$elqnbwjlm#le#wkfufqpjlmp#le#wkf#?,b=?,gju=?,gju=,sbdf=\t##?sbdf=\t?gju#`obpp>!`lmwaf`bnf#wkf#ejqpwabkbpb#Jmglmfpjbfmdojpk#+pjnsof*"y"W"W"["Q"U"V"@=i=l<^<\\=n=m<V<T<V<R<P<S<\\<Q<T<T=c<^<W=c<Y=n=m=c<x<R<]<\\<^<T=n=`=k<Y<W<R<^<Y<V<\\=l<\\<[<^<T=n<T=c<t<Q=n<Y=l<Q<Y=n<r=n<^<Y=n<T=n=`<Q<\\<S=l<T<P<Y=l<T<Q=n<Y=l<Q<Y=n<V<R=n<R=l<R<_<R=m=n=l<\\<Q<T=j=g<V<\\=k<Y=m=n<^<Y=o=m<W<R<^<T=c=i<S=l<R<]<W<Y<P=g<S<R<W=o=k<T=n=`=c<^<W=c=b=n=m=c<Q<\\<T<]<R<W<Y<Y<V<R<P<S<\\<Q<T=c<^<Q<T<P<\\<Q<T<Y=m=l<Y<X=m=n<^<\\4K5h5i5d4K4Z5f4U4K5h4]4J5f4_5f4E4K5h4K5j4F5n4K5h5i4X4K4]5o4K4F5o4K5h4_5f4K4]4K4F4K5h5i5o4F5d4D4E4K5h4_4U5d4C5f4E4K4A4Y4K4J5f4K4F4K5h4U4K5h5i5f4E4K5h4Y5d4F5f4K4F4K5h4K5j4F4]5j4F4K5h4F4Y4K5i5f5i4K5h4I4_5h4K5i5f4K5h5i4X4K4]5o4E4K5h5i4]4J5f4K4Fqlalwp!#`lmwfmw>!?gju#jg>!ellwfq!=wkf#Vmjwfg#Pwbwfp?jnd#pq`>!kwws9,,-isd\x7fqjdkw\x7fwkvna\x7f-ip!=?,p`qjsw=\x0e\t?ol`bwjlm-sqlwl`loeqbnfalqgfq>!3!#p!#,=\t?nfwb#mbnf>!?,b=?,gju=?,gju=?elmw.tfjdkw9alog8%rvlw8#bmg#%rvlw8gfsfmgjmd#lm#wkf#nbqdjm938sbggjmd9!#qfo>!mleloolt!#Sqfpjgfmw#le#wkf#wtfmwjfwk#`fmwvqzfujpjlm=\t##?,sbdfJmwfqmfw#F{solqfqb-bpzm`#>#wqvf8\x0e\tjmelqnbwjlm#balvw?gju#jg>!kfbgfq!=!#b`wjlm>!kwws9,,?b#kqfe>!kwwsp9,,?gju#jg>!`lmwfmw!?,gju=\x0e\t?,gju=\x0e\t?gfqjufg#eqln#wkf#?jnd#pq`>$kwws9,,b``lqgjmd#wl#wkf#\t?,algz=\t?,kwno=\tpwzof>!elmw.pjyf9p`qjsw#obmdvbdf>!Bqjbo/#Kfoufwj`b/?,b=?psbm#`obpp>!?,p`qjsw=?p`qjsw#slojwj`bo#sbqwjfpwg=?,wq=?,wbaof=?kqfe>!kwws9,,ttt-jmwfqsqfwbwjlm#leqfo>!pwzofpkffw!#gl`vnfmw-tqjwf+$?`kbqpfw>!vwe.;!=\tafdjmmjmd#le#wkf#qfufbofg#wkbw#wkfwfofujpjlm#pfqjfp!#qfo>!mleloolt!=#wbqdfw>!\\aobmh!=`objnjmd#wkbw#wkfkwws&0B&1E&1Ettt-nbmjefpwbwjlmp#leSqjnf#Njmjpwfq#lejmeovfm`fg#az#wkf`obpp>!`ofbqej{!=,gju=\x0e\t?,gju=\x0e\t\x0e\twkqff.gjnfmpjlmbo@kvq`k#le#Fmdobmgle#Mlqwk#@bqlojmbprvbqf#hjolnfwqfp-bggFufmwOjpwfmfqgjpwjm`w#eqln#wkf`lnnlmoz#hmltm#bpSklmfwj`#Boskbafwgf`obqfg#wkbw#wkf`lmwqloofg#az#wkfAfmibnjm#Eqbmhojmqlof.sobzjmd#dbnfwkf#Vmjufqpjwz#lejm#Tfpwfqm#Fvqlsfsfqplmbo#`lnsvwfqSqlif`w#Dvwfmafqdqfdbqgofpp#le#wkfkbp#affm#sqlslpfgwldfwkfq#tjwk#wkf=?,oj=?oj#`obpp>!jm#plnf#`lvmwqjfpnjm-ip!=?,p`qjsw=le#wkf#slsvobwjlmleej`jbo#obmdvbdf?jnd#pq`>!jnbdfp,jgfmwjejfg#az#wkfmbwvqbo#qfplvq`fp`obppjej`bwjlm#le`bm#af#`lmpjgfqfgrvbmwvn#nf`kbmj`pMfufqwkfofpp/#wkfnjoojlm#zfbqp#bdl?,algz=\x0e\t?,kwno=\x0e"y"W"W"["Q"U"V"@\twbhf#bgubmwbdf#lebmg/#b``lqgjmd#wlbwwqjavwfg#wl#wkfNj`qlplew#Tjmgltpwkf#ejqpw#`fmwvqzvmgfq#wkf#`lmwqlogju#`obpp>!kfbgfqpklqwoz#bewfq#wkfmlwbaof#f{`fswjlmwfmp#le#wklvpbmgppfufqbo#gjeefqfmwbqlvmg#wkf#tlqog-qfb`kjmd#njojwbqzjplobwfg#eqln#wkflsslpjwjlm#wl#wkfwkf#Log#WfpwbnfmwBeqj`bm#Bnfqj`bmpjmpfqwfg#jmwl#wkfpfsbqbwf#eqln#wkfnfwqlslojwbm#bqfbnbhfp#jw#slppjaofb`hmltofgdfg#wkbwbqdvbaoz#wkf#nlpwwzsf>!wf{w,`pp!=\twkf#JmwfqmbwjlmboB``lqgjmd#wl#wkf#sf>!wf{w,`pp!#,=\t`ljm`jgf#tjwk#wkfwtl.wkjqgp#le#wkfGvqjmd#wkjp#wjnf/gvqjmd#wkf#sfqjlgbmmlvm`fg#wkbw#kfwkf#jmwfqmbwjlmbobmg#nlqf#qf`fmwozafojfufg#wkbw#wkf`lmp`jlvpmfpp#bmgelqnfqoz#hmltm#bppvqqlvmgfg#az#wkfejqpw#bssfbqfg#jml``bpjlmbooz#vpfgslpjwjlm9baplovwf8!#wbqdfw>!\\aobmh!#slpjwjlm9qfobwjuf8wf{w.bojdm9`fmwfq8ib{,ojap,irvfqz,2-ab`hdqlvmg.`lolq9 wzsf>!bssoj`bwjlm,bmdvbdf!#`lmwfmw>!?nfwb#kwws.frvju>!Sqjub`z#Sloj`z?,b=f+!&0@p`qjsw#pq`>$!#wbqdfw>!\\aobmh!=Lm#wkf#lwkfq#kbmg/-isd\x7fwkvna\x7fqjdkw\x7f1?,gju=?gju#`obpp>!?gju#pwzof>!eolbw9mjmfwffmwk#`fmwvqz?,algz=\x0e\t?,kwno=\x0e\t?jnd#pq`>!kwws9,,p8wf{w.bojdm9`fmwfqelmw.tfjdkw9#alog8#B``lqgjmd#wl#wkf#gjeefqfm`f#afwtffm!#eqbnfalqgfq>!3!#!#pwzof>!slpjwjlm9ojmh#kqfe>!kwws9,,kwno7,ollpf-gwg!=\tgvqjmd#wkjp#sfqjlg?,wg=?,wq=?,wbaof=`olpfoz#qfobwfg#wlelq#wkf#ejqpw#wjnf8elmw.tfjdkw9alog8jmsvw#wzsf>!wf{w!#?psbm#pwzof>!elmw.lmqfbgzpwbwf`kbmdf\n?gju#`obpp>!`ofbqgl`vnfmw-ol`bwjlm-#Elq#f{bnsof/#wkf#b#tjgf#ubqjfwz#le#?"GL@WZSF#kwno=\x0e\t?%maps8%maps8%maps8!=?b#kqfe>!kwws9,,pwzof>!eolbw9ofew8`lm`fqmfg#tjwk#wkf>kwws&0B&1E&1Ettt-jm#slsvobq#`vowvqfwzsf>!wf{w,`pp!#,=jw#jp#slppjaof#wl#Kbqubqg#Vmjufqpjwzwzofpkffw!#kqfe>!,wkf#nbjm#`kbqb`wfqL{elqg#Vmjufqpjwz##mbnf>!hfztlqgp!#`pwzof>!wf{w.bojdm9wkf#Vmjwfg#Hjmdglnefgfqbo#dlufqmnfmw?gju#pwzof>!nbqdjm#gfsfmgjmd#lm#wkf#gfp`qjswjlm#le#wkf?gju#`obpp>!kfbgfq-njm-ip!=?,p`qjsw=gfpwqv`wjlm#le#wkfpojdkwoz#gjeefqfmwjm#b``lqgbm`f#tjwkwfof`lnnvmj`bwjlmpjmgj`bwfp#wkbw#wkfpklqwoz#wkfqfbewfqfpsf`jbooz#jm#wkf#Fvqlsfbm#`lvmwqjfpKltfufq/#wkfqf#bqfpq`>!kwws9,,pwbwj`pvddfpwfg#wkbw#wkf!#pq`>!kwws9,,ttt-b#obqdf#mvnafq#le#Wfof`lnnvmj`bwjlmp!#qfo>!mleloolt!#wKloz#Qlnbm#Fnsfqlqbonlpw#f{`ovpjufoz!#alqgfq>!3!#bow>!Pf`qfwbqz#le#Pwbwf`vonjmbwjmd#jm#wkf@JB#Tlqog#Eb`wallhwkf#nlpw#jnslqwbmwbmmjufqpbqz#le#wkfpwzof>!ab`hdqlvmg.?oj=?fn=?b#kqfe>!,wkf#Bwobmwj`#L`fbmpwqj`woz#psfbhjmd/pklqwoz#afelqf#wkfgjeefqfmw#wzsfp#lewkf#Lwwlnbm#Fnsjqf=?jnd#pq`>!kwws9,,Bm#Jmwqlgv`wjlm#wl`lmpfrvfm`f#le#wkfgfsbqwvqf#eqln#wkf@lmefgfqbwf#Pwbwfpjmgjdfmlvp#sflsofpSql`ffgjmdp#le#wkfjmelqnbwjlm#lm#wkfwkflqjfp#kbuf#affmjmuloufnfmw#jm#wkfgjujgfg#jmwl#wkqffbgib`fmw#`lvmwqjfpjp#qfpslmpjaof#elqgjpplovwjlm#le#wkf`loobalqbwjlm#tjwktjgfoz#qfdbqgfg#bpkjp#`lmwfnslqbqjfpelvmgjmd#nfnafq#leGlnjmj`bm#Qfsvaoj`dfmfqbooz#b``fswfgwkf#slppjajojwz#lebqf#bopl#bubjobaofvmgfq#`lmpwqv`wjlmqfpwlqbwjlm#le#wkfwkf#dfmfqbo#svaoj`jp#bonlpw#fmwjqfozsbppfp#wkqlvdk#wkfkbp#affm#pvddfpwfg`lnsvwfq#bmg#ujgflDfqnbmj`#obmdvbdfp#b``lqgjmd#wl#wkf#gjeefqfmw#eqln#wkfpklqwoz#bewfqtbqgpkqfe>!kwwsp9,,ttt-qf`fmw#gfufolsnfmwAlbqg#le#Gjqf`wlqp?gju#`obpp>!pfbq`k\x7f#?b#kqfe>!kwws9,,Jm#sbqwj`vobq/#wkfNvowjsof#ellwmlwfplq#lwkfq#pvapwbm`fwklvpbmgp#le#zfbqpwqbmpobwjlm#le#wkf?,gju=\x0e\t?,gju=\x0e\t\x0e\t?b#kqfe>!jmgf{-skstbp#fpwbaojpkfg#jmnjm-ip!=?,p`qjsw=\tsbqwj`jsbwf#jm#wkfb#pwqlmd#jmeovfm`fpwzof>!nbqdjm.wls9qfsqfpfmwfg#az#wkfdqbgvbwfg#eqln#wkfWqbgjwjlmbooz/#wkfFofnfmw+!p`qjsw!*8Kltfufq/#pjm`f#wkf,gju=\t?,gju=\t?gju#ofew8#nbqdjm.ofew9sqlwf`wjlm#bdbjmpw38#ufqwj`bo.bojdm9Vmelqwvmbwfoz/#wkfwzsf>!jnbdf,{.j`lm,gju=\t?gju#`obpp>!#`obpp>!`ofbqej{!=?gju#`obpp>!ellwfq\n\n?,gju=\t\n\n?,gju=\twkf#nlwjlm#sj`wvqf<}=f<W<_<\\=l=m<V<T<]=f<W<_<\\=l=m<V<T<H<Y<X<Y=l<\\=j<T<T<Q<Y=m<V<R<W=`<V<R=m<R<R<]=e<Y<Q<T<Y=m<R<R<]=e<Y<Q<T=c<S=l<R<_=l<\\<P<P=g<r=n<S=l<\\<^<T=n=`<]<Y=m<S<W<\\=n<Q<R<P<\\=n<Y=l<T<\\<W=g<S<R<[<^<R<W=c<Y=n<S<R=m<W<Y<X<Q<T<Y=l<\\<[<W<T=k<Q=g=i<S=l<R<X=o<V=j<T<T<S=l<R<_=l<\\<P<P<\\<S<R<W<Q<R=m=n=`=b<Q<\\=i<R<X<T=n=m=c<T<[<]=l<\\<Q<Q<R<Y<Q<\\=m<Y<W<Y<Q<T=c<T<[<P<Y<Q<Y<Q<T=c<V<\\=n<Y<_<R=l<T<T<|<W<Y<V=m<\\<Q<X=l\fHJ\fIa\fHY\fHR\fH\\\fHR\fHB\fId\fHD\fIm\fHi\fH^\fHF\fIa\fH\\\fHJ\fHR\fHD\fHA\fHR\fH\\\fHH\fIl\fHC\fHi\fHD\fIm\fHJ\fIk\fHZ\fHU\fHS\fHD\fIa\fHJ\fIl\fHk\fHn\fHM\fHS\fHC\fHR\fHJ\fHS\fH^\fIa\fH^\fIl\fHi\fHK\fHS\fHy\fHR\fH\\\fHY\fIl\fHM\fHS\fHC\fIg\fHv\fHS\fHs\fIa\fHL\fIk\fHT\fHB\fHR\fHv\fHR\fH\\\fHp\fHn\fHy\fIa\fHZ\fHD\fHJ\fIm\fHD\fHS\fHC\fHR\fHF\fIa\fH\\\fHC\fIg\fH{\fHi\fHD\fIm\fHT\fHR\fH\\\fH}\fHD\fH^\fHR\fHk\fHD\fHF\fHR\fH\\\fIa\fHs\fIl\fHZ\fH\\\fIa\fHH\fIg\fHn\fH^\fIg\fHy\fHT\fHA\fHR\fHG\fHP\fIa\fH^\fId\fHZ\fHZ\fH\\\fIa\fHH\fIk\fHn\fHF\fIa\fH\\\fHJ\fIk\fHZ\fHF\fIa\fH^\fIk\fHC\fH\\\fHy\fIk\fHn\fHJ\fIa\fH\\\fHT\fIa\fHI\fHS\fHH\fHS\fHe\fHH\fIa\fHF\fHR\fHJ\fHe\fHD\fIa\fHU\fIk\fHn\fHv\fHS\fHs\fIa\fHL\fHR\fHC\fHR\fHH\fIa\fH\\\fHR\fHp\fIa\fHC\fHR\fHJ\fHR\fHF\fIm\fH\\\fHR\fHD\fIk\fHp\fIg\fHM\fHP\fIk\fHn\fHi\fHD\fIm\fHY\fHR\fHJ\fHZ\fIa\fH\\\fIk\fHO\fIl\fHZ\fHS\fHy\fIa\fH[\fHR\fHT\fH\\\fHy\fHR\fH\\\fIl\fHT\fHn\fH{\fIa\fH\\\fHU\fHF\fH\\\fHS\fHO\fHR\fHB\fH@\fIa\fH\\\fHR\fHn\fHM\fH@\fHv\fIa\fHv\fIg\fHn\fHe\fHF\fH^\fH@\fIa\fHK\fHB\fHn\fHH\fIa\fH\\\fIl\fHT\fHn\fHF\fH\\\fIa\fHy\fHe\fHB\fIa\fHB\fIl\fHJ\fHB\fHR\fHK\fIa\fHC\fHB\fHT\fHU\fHR\fHC\fHH\fHR\fHZ\fH@\fIa\fHJ\fIg\fHn\fHB\fIl\fHM\fHS\fHC\fHR\fHj\fHd\fHF\fIl\fHc\fH^\fHB\fIg\fH@\fHR\fHk\fH^\fHT\fHn\fHz\fIa\fHC\fHR\fHj\fHF\fH\\\fIk\fHZ\fHD\fHi\fHD\fIm\fH@\fHn\fHK\fH@\fHR\fHp\fHP\fHR\fH\\\fHD\fHY\fIl\fHD\fHH\fHB\fHF\fIa\fH\\\fHB\fIm\fHz\fHF\fIa\fH\\\fHZ\fIa\fHD\fHF\fH\\\fHS\fHY\fHR\fH\\\fHD\fIm\fHy\fHT\fHR\fHD\fHT\fHB\fH\\\fIa\fHI\fHD\fHj\fHC\fIg\fHp\fHS\fHH\fHT\fIg\fHB\fHY\fHR\fH\\4K5h5i4X4K4]5o4K4F4K5h5i5j4F4C5f4K4F4K5h5o5i4D5f5d4F4]4K5h5i4X4K5k4C4K4F4U4C4C4K5h4^5d4K4]4U4C4C4K5h4]4C5d4C4K5h4I4_5h4K5i5f4E4K5h5m5d4F5d4X5d4D4K5h5i4_4K4D5n4K4F4K5h5i4U5h5d5i4K4F4K5h5i4_5h4_5h4K4F4K5h4@4]4K5m5f5o4_4K5h4K4_5h4K5i5f4E4K5h4K4F4Y4K5h4K4Fhfztlqgp!#`lmwfmw>!t0-lqd,2:::,{kwno!=?b#wbqdfw>!\\aobmh!#wf{w,kwno8#`kbqpfw>!#wbqdfw>!\\aobmh!=?wbaof#`foosbggjmd>!bvwl`lnsofwf>!lee!#wf{w.bojdm9#`fmwfq8wl#obpw#ufqpjlm#az#ab`hdqlvmg.`lolq9# !#kqfe>!kwws9,,ttt-,gju=?,gju=?gju#jg>?b#kqfe>! !#`obpp>!!=?jnd#pq`>!kwws9,,`qjsw!#pq`>!kwws9,,\t?p`qjsw#obmdvbdf>!,,FM!#!kwws9,,ttt-tfm`lgfVQJ@lnslmfmw+!#kqfe>!ibubp`qjsw9?gju#`obpp>!`lmwfmwgl`vnfmw-tqjwf+$?p`slpjwjlm9#baplovwf8p`qjsw#pq`>!kwws9,,#pwzof>!nbqdjm.wls9-njm-ip!=?,p`qjsw=\t?,gju=\t?gju#`obpp>!t0-lqd,2:::,{kwno!#\t\x0e\t?,algz=\x0e\t?,kwno=gjpwjm`wjlm#afwtffm,!#wbqdfw>!\\aobmh!=?ojmh#kqfe>!kwws9,,fm`lgjmd>!vwe.;!<=\tt-bggFufmwOjpwfmfq<b`wjlm>!kwws9,,ttt-j`lm!#kqfe>!kwws9,,#pwzof>!ab`hdqlvmg9wzsf>!wf{w,`pp!#,=\tnfwb#sqlsfqwz>!ld9w?jmsvw#wzsf>!wf{w!##pwzof>!wf{w.bojdm9wkf#gfufolsnfmw#le#wzofpkffw!#wzsf>!wfkwno8#`kbqpfw>vwe.;jp#`lmpjgfqfg#wl#afwbaof#tjgwk>!233&!#Jm#bggjwjlm#wl#wkf#`lmwqjavwfg#wl#wkf#gjeefqfm`fp#afwtffmgfufolsnfmw#le#wkf#Jw#jp#jnslqwbmw#wl#?,p`qjsw=\t\t?p`qjsw##pwzof>!elmw.pjyf92=?,psbm=?psbm#jg>daOjaqbqz#le#@lmdqfpp?jnd#pq`>!kwws9,,jnFmdojpk#wqbmpobwjlmB`bgfnz#le#P`jfm`fpgju#pwzof>!gjpsobz9`lmpwqv`wjlm#le#wkf-dfwFofnfmwAzJg+jg*jm#`lmivm`wjlm#tjwkFofnfmw+$p`qjsw$*8#?nfwb#sqlsfqwz>!ld9<}=f<W<_<\\=l=m<V<T\t#wzsf>!wf{w!#mbnf>!=Sqjub`z#Sloj`z?,b=bgnjmjpwfqfg#az#wkffmbaofPjmdofQfrvfpwpwzof>%rvlw8nbqdjm9?,gju=?,gju=?,gju=?=?jnd#pq`>!kwws9,,j#pwzof>%rvlw8eolbw9qfefqqfg#wl#bp#wkf#wlwbo#slsvobwjlm#lejm#Tbpkjmdwlm/#G-@-#pwzof>!ab`hdqlvmg.bnlmd#lwkfq#wkjmdp/lqdbmjybwjlm#le#wkfsbqwj`jsbwfg#jm#wkfwkf#jmwqlgv`wjlm#lejgfmwjejfg#tjwk#wkfej`wjlmbo#`kbqb`wfq#L{elqg#Vmjufqpjwz#njpvmgfqpwbmgjmd#leWkfqf#bqf/#kltfufq/pwzofpkffw!#kqfe>!,@lovnajb#Vmjufqpjwzf{sbmgfg#wl#jm`ovgfvpvbooz#qfefqqfg#wljmgj`bwjmd#wkbw#wkfkbuf#pvddfpwfg#wkbwbeejojbwfg#tjwk#wkf`lqqfobwjlm#afwtffmmvnafq#le#gjeefqfmw=?,wg=?,wq=?,wbaof=Qfsvaoj`#le#Jqfobmg\t?,p`qjsw=\t?p`qjsw#vmgfq#wkf#jmeovfm`f`lmwqjavwjlm#wl#wkfLeej`jbo#tfapjwf#lekfbgrvbqwfqp#le#wkf`fmwfqfg#bqlvmg#wkfjnsoj`bwjlmp#le#wkfkbuf#affm#gfufolsfgEfgfqbo#Qfsvaoj`#leaf`bnf#jm`qfbpjmdoz`lmwjmvbwjlm#le#wkfMlwf/#kltfufq/#wkbwpjnjobq#wl#wkbw#le#`bsbajojwjfp#le#wkfb``lqgbm`f#tjwk#wkfsbqwj`jsbmwp#jm#wkfevqwkfq#gfufolsnfmwvmgfq#wkf#gjqf`wjlmjp#lewfm#`lmpjgfqfgkjp#zlvmdfq#aqlwkfq?,wg=?,wq=?,wbaof=?b#kwws.frvju>![.VB.skzpj`bo#sqlsfqwjfple#Aqjwjpk#@lovnajbkbp#affm#`qjwj`jyfg+tjwk#wkf#f{`fswjlmrvfpwjlmp#balvw#wkfsbppjmd#wkqlvdk#wkf3!#`foosbggjmd>!3!#wklvpbmgp#le#sflsofqfgjqf`wp#kfqf-#Elqkbuf#`kjogqfm#vmgfq&0F&0@,p`qjsw&0F!**8?b#kqfe>!kwws9,,ttt-?oj=?b#kqfe>!kwws9,,pjwf\\mbnf!#`lmwfmw>!wf{w.gf`lqbwjlm9mlmfpwzof>!gjpsobz9#mlmf?nfwb#kwws.frvju>![.mft#Gbwf+*-dfwWjnf+*#wzsf>!jnbdf,{.j`lm!?,psbm=?psbm#`obpp>!obmdvbdf>!ibubp`qjswtjmglt-ol`bwjlm-kqfe?b#kqfe>!ibubp`qjsw9..=\x0e\t?p`qjsw#wzsf>!w?b#kqfe>$kwws9,,ttt-klqw`vw#j`lm!#kqfe>!?,gju=\x0e\t?gju#`obpp>!?p`qjsw#pq`>!kwws9,,!#qfo>!pwzofpkffw!#w?,gju=\t?p`qjsw#wzsf>,b=#?b#kqfe>!kwws9,,#booltWqbmpsbqfm`z>![.VB.@lnsbwjaof!#`lmqfobwjlmpkjs#afwtffm\t?,p`qjsw=\x0e\t?p`qjsw#?,b=?,oj=?,vo=?,gju=bppl`jbwfg#tjwk#wkf#sqldqbnnjmd#obmdvbdf?,b=?b#kqfe>!kwws9,,?,b=?,oj=?oj#`obpp>!elqn#b`wjlm>!kwws9,,?gju#pwzof>!gjpsobz9wzsf>!wf{w!#mbnf>!r!?wbaof#tjgwk>!233&!#ab`hdqlvmg.slpjwjlm9!#alqgfq>!3!#tjgwk>!qfo>!pklqw`vw#j`lm!#k5=?vo=?oj=?b#kqfe>!##?nfwb#kwws.frvju>!`pp!#nfgjb>!p`qffm!#qfpslmpjaof#elq#wkf#!#wzsf>!bssoj`bwjlm,!#pwzof>!ab`hdqlvmg.kwno8#`kbqpfw>vwe.;!#booltwqbmpsbqfm`z>!pwzofpkffw!#wzsf>!wf\x0e\t?nfwb#kwws.frvju>!=?,psbm=?psbm#`obpp>!3!#`foopsb`jmd>!3!=8\t?,p`qjsw=\t?p`qjsw#plnfwjnfp#`boofg#wkfglfp#mlw#mf`fppbqjozElq#nlqf#jmelqnbwjlmbw#wkf#afdjmmjmd#le#?"GL@WZSF#kwno=?kwnosbqwj`vobqoz#jm#wkf#wzsf>!kjggfm!#mbnf>!ibubp`qjsw9uljg+3*8!feef`wjufmfpp#le#wkf#bvwl`lnsofwf>!lee!#dfmfqbooz#`lmpjgfqfg=?jmsvw#wzsf>!wf{w!#!=?,p`qjsw=\x0e\t?p`qjswwkqlvdklvw#wkf#tlqog`lnnlm#njp`lm`fswjlmbppl`jbwjlm#tjwk#wkf?,gju=\t?,gju=\t?gju#`gvqjmd#kjp#ojefwjnf/`lqqfpslmgjmd#wl#wkfwzsf>!jnbdf,{.j`lm!#bm#jm`qfbpjmd#mvnafqgjsolnbwj`#qfobwjlmpbqf#lewfm#`lmpjgfqfgnfwb#`kbqpfw>!vwe.;!#?jmsvw#wzsf>!wf{w!#f{bnsofp#jm`ovgf#wkf!=?jnd#pq`>!kwws9,,jsbqwj`jsbwjlm#jm#wkfwkf#fpwbaojpknfmw#le\t?,gju=\t?gju#`obpp>!%bns8maps8%bns8maps8wl#gfwfqnjmf#tkfwkfqrvjwf#gjeefqfmw#eqlnnbqhfg#wkf#afdjmmjmdgjpwbm`f#afwtffm#wkf`lmwqjavwjlmp#wl#wkf`lmeoj`w#afwtffm#wkftjgfoz#`lmpjgfqfg#wltbp#lmf#le#wkf#ejqpwtjwk#ubqzjmd#gfdqffpkbuf#psf`vobwfg#wkbw+gl`vnfmw-dfwFofnfmwsbqwj`jsbwjmd#jm#wkflqjdjmbooz#gfufolsfgfwb#`kbqpfw>!vwe.;!=#wzsf>!wf{w,`pp!#,=\tjmwfq`kbmdfbaoz#tjwknlqf#`olpfoz#qfobwfgpl`jbo#bmg#slojwj`bowkbw#tlvog#lwkfqtjpfsfqsfmgj`vobq#wl#wkfpwzof#wzsf>!wf{w,`ppwzsf>!pvanjw!#mbnf>!ebnjojfp#qfpjgjmd#jmgfufolsjmd#`lvmwqjfp`lnsvwfq#sqldqbnnjmdf`lmlnj`#gfufolsnfmwgfwfqnjmbwjlm#le#wkfelq#nlqf#jmelqnbwjlmlm#pfufqbo#l``bpjlmpslqwvdv/Fp#+Fvqlsfv*<O<V=l<\\={<Q=m=`<V<\\=o<V=l<\\={<Q=m=`<V<\\<L<R=m=m<T<U=m<V<R<U<P<\\=n<Y=l<T<\\<W<R<^<T<Q=h<R=l<P<\\=j<T<T=o<S=l<\\<^<W<Y<Q<T=c<Q<Y<R<]=i<R<X<T<P<R<T<Q=h<R=l<P<\\=j<T=c<t<Q=h<R=l<P<\\=j<T=c<L<Y=m<S=o<]<W<T<V<T<V<R<W<T=k<Y=m=n<^<R<T<Q=h<R=l<P<\\=j<T=b=n<Y=l=l<T=n<R=l<T<T<X<R=m=n<\\=n<R=k<Q<R4K5h5i4F5d4K4@4C5d5j4K5h4K4X4F4]4K5o4K4F4K5h4K5n4F4]4K4A4K4Fkwno8#`kbqpfw>VWE.;!#pfwWjnflvw+evm`wjlm+*gjpsobz9jmojmf.aol`h8?jmsvw#wzsf>!pvanjw!#wzsf#>#$wf{w,ibubp`qj?jnd#pq`>!kwws9,,ttt-!#!kwws9,,ttt-t0-lqd,pklqw`vw#j`lm!#kqfe>!!#bvwl`lnsofwf>!lee!#?,b=?,gju=?gju#`obpp>?,b=?,oj=\t?oj#`obpp>!`pp!#wzsf>!wf{w,`pp!#?elqn#b`wjlm>!kwws9,,{w,`pp!#kqfe>!kwws9,,ojmh#qfo>!bowfqmbwf!#\x0e\t?p`qjsw#wzsf>!wf{w,#lm`oj`h>!ibubp`qjsw9+mft#Gbwf*-dfwWjnf+*~kfjdkw>!2!#tjgwk>!2!#Sflsof$p#Qfsvaoj`#le##?b#kqfe>!kwws9,,ttt-wf{w.gf`lqbwjlm9vmgfqwkf#afdjmmjmd#le#wkf#?,gju=\t?,gju=\t?,gju=\tfpwbaojpknfmw#le#wkf#?,gju=?,gju=?,gju=?,g ujftslqwxnjm.kfjdkw9\t?p`qjsw#pq`>!kwws9,,lswjlm=?lswjlm#ubovf>lewfm#qfefqqfg#wl#bp#,lswjlm=\t?lswjlm#ubov?"GL@WZSF#kwno=\t?"..XJmwfqmbwjlmbo#Bjqslqw=\t?b#kqfe>!kwws9,,ttt?,b=?b#kqfe>!kwws9,,t\fTL\fT^\fTE\fT^\fUh\fT{\fTN\roI\ro|\roL\ro{\roO\rov\rot\nAO\x05Gx\bTA\nzk#+\vUm\x05Gx*\fHD\fHS\fH\\\fIa\fHJ\fIk\fHZ\fHM\fHR\fHe\fHD\fH^\fIg\fHM\fHy\fIa\fH[\fIk\fHH\fIa\fH\\\fHp\fHR\fHD\fHy\fHR\fH\\\fIl\fHT\fHn\fH@\fHn\fHK\fHS\fHH\fHT\fIa\fHI\fHR\fHF\fHD\fHR\fHT\fIa\fHY\fIl\fHy\fHR\fH\\\fHT\fHn\fHT\fIa\fHy\fH\\\fHO\fHT\fHR\fHB\fH{\fIa\fH\\\fIl\fHv\fHS\fHs\fIa\fHL\fIg\fHn\fHY\fHS\fHp\fIa\fHr\fHR\fHD\fHi\fHB\fIk\fH\\\fHS\fHy\fHR\fHY\fHS\fHA\fHS\fHD\fIa\fHD\fH{\fHR\fHM\fHS\fHC\fHR\fHm\fHy\fIa\fHC\fIg\fHn\fHy\fHS\fHT\fIm\fH\\\fHy\fIa\fH[\fHR\fHF\fHU\fIm\fHm\fHv\fHH\fIl\fHF\fIa\fH\\\fH@\fHn\fHK\fHD\fHs\fHS\fHF\fIa\fHF\fHO\fIl\fHy\fIa\fH\\\fHS\fHy\fIk\fHs\fHF\fIa\fH\\\fHR\fH\\\fHn\fHA\fHF\fIa\fH\\\fHR\fHF\fIa\fHH\fHB\fHR\fH^\fHS\fHy\fIg\fHn\fH\\\fHG\fHP\fIa\fHH\fHR\fH\\\fHD\fHS\fH\\\fIa\fHB\fHR\fHO\fH^\fHS\fHB\fHS\fHs\fIk\fHMgfp`qjswjlm!#`lmwfmw>!gl`vnfmw-ol`bwjlm-sqlw-dfwFofnfmwpAzWbdMbnf+?"GL@WZSF#kwno=\t?kwno#?nfwb#`kbqpfw>!vwe.;!=9vqo!#`lmwfmw>!kwws9,,-`pp!#qfo>!pwzofpkffw!pwzof#wzsf>!wf{w,`pp!=wzsf>!wf{w,`pp!#kqfe>!t0-lqd,2:::,{kwno!#{nowzsf>!wf{w,ibubp`qjsw!#nfwklg>!dfw!#b`wjlm>!ojmh#qfo>!pwzofpkffw!##>#gl`vnfmw-dfwFofnfmwwzsf>!jnbdf,{.j`lm!#,=`foosbggjmd>!3!#`foops-`pp!#wzsf>!wf{w,`pp!#?,b=?,oj=?oj=?b#kqfe>!!#tjgwk>!2!#kfjdkw>!2!!=?b#kqfe>!kwws9,,ttt-pwzof>!gjpsobz9mlmf8!=bowfqmbwf!#wzsf>!bssoj.,,T0@,,GWG#[KWNO#2-3#foopsb`jmd>!3!#`foosbg#wzsf>!kjggfm!#ubovf>!,b=%maps8?psbm#qlof>!p\t?jmsvw#wzsf>!kjggfm!#obmdvbdf>!IbubP`qjsw!##gl`vnfmw-dfwFofnfmwpAd>!3!#`foopsb`jmd>!3!#zsf>!wf{w,`pp!#nfgjb>!wzsf>$wf{w,ibubp`qjsw$tjwk#wkf#f{`fswjlm#le#zsf>!wf{w,`pp!#qfo>!pw#kfjdkw>!2!#tjgwk>!2!#>$(fm`lgfVQJ@lnslmfmw+?ojmh#qfo>!bowfqmbwf!#\talgz/#wq/#jmsvw/#wf{wnfwb#mbnf>!qlalwp!#`lmnfwklg>!slpw!#b`wjlm>!=\t?b#kqfe>!kwws9,,ttt-`pp!#qfo>!pwzofpkffw!#?,gju=?,gju=?gju#`obppobmdvbdf>!ibubp`qjsw!=bqjb.kjggfm>!wqvf!=.[?qjsw!#wzsf>!wf{w,ibubpo>38~*+*8\t+evm`wjlm+*xab`hdqlvmg.jnbdf9#vqo+,b=?,oj=?oj=?b#kqfe>!k\n\n?oj=?b#kqfe>!kwws9,,bwlq!#bqjb.kjggfm>!wqv=#?b#kqfe>!kwws9,,ttt-obmdvbdf>!ibubp`qjsw!#,lswjlm=\t?lswjlm#ubovf,gju=?,gju=?gju#`obpp>qbwlq!#bqjb.kjggfm>!wqf>+mft#Gbwf*-dfwWjnf+*slqwvdv/Fp#+gl#Aqbpjo*<R=l<_<\\<Q<T<[<\\=j<T<T<^<R<[<P<R<Z<Q<R=m=n=`<R<]=l<\\<[<R<^<\\<Q<T=c=l<Y<_<T=m=n=l<\\=j<T<T<^<R<[<P<R<Z<Q<R=m=n<T<R<]=c<[<\\=n<Y<W=`<Q<\\?"GL@WZSF#kwno#SVAOJ@#!mw.Wzsf!#`lmwfmw>!wf{w,?nfwb#kwws.frvju>!@lmwfqbmpjwjlmbo,,FM!#!kwws9?kwno#{nomp>!kwws9,,ttt.,,T0@,,GWG#[KWNO#2-3#WGWG,{kwno2.wqbmpjwjlmbo,,ttt-t0-lqd,WQ,{kwno2,sf#>#$wf{w,ibubp`qjsw$8?nfwb#mbnf>!gfp`qjswjlmsbqfmwMlgf-jmpfqwAfelqf?jmsvw#wzsf>!kjggfm!#mbip!#wzsf>!wf{w,ibubp`qj+gl`vnfmw*-qfbgz+evm`wjp`qjsw#wzsf>!wf{w,ibubpjnbdf!#`lmwfmw>!kwws9,,VB.@lnsbwjaof!#`lmwfmw>wno8#`kbqpfw>vwe.;!#,=\tojmh#qfo>!pklqw`vw#j`lm?ojmh#qfo>!pwzofpkffw!#?,p`qjsw=\t?p`qjsw#wzsf>>#gl`vnfmw-`qfbwfFofnfm?b#wbqdfw>!\\aobmh!#kqfe>#gl`vnfmw-dfwFofnfmwpAjmsvw#wzsf>!wf{w!#mbnf>b-wzsf#>#$wf{w,ibubp`qjmsvw#wzsf>!kjggfm!#mbnfkwno8#`kbqpfw>vwe.;!#,=gwg!=\t?kwno#{nomp>!kwws.,,T0@,,GWG#KWNO#7-32#WfmwpAzWbdMbnf+$p`qjsw$*jmsvw#wzsf>!kjggfm!#mbn?p`qjsw#wzsf>!wf{w,ibubp!#pwzof>!gjpsobz9mlmf8!=gl`vnfmw-dfwFofnfmwAzJg+>gl`vnfmw-`qfbwfFofnfmw+$#wzsf>$wf{w,ibubp`qjsw$jmsvw#wzsf>!wf{w!#mbnf>!g-dfwFofnfmwpAzWbdMbnf+pmj`bo!#kqfe>!kwws9,,ttt-@,,GWG#KWNO#7-32#Wqbmpjw?pwzof#wzsf>!wf{w,`pp!=\t\t?pwzof#wzsf>!wf{w,`pp!=jlmbo-gwg!=\t?kwno#{nomp>kwws.frvju>!@lmwfmw.Wzsfgjmd>!3!#`foopsb`jmd>!3!kwno8#`kbqpfw>vwe.;!#,=\t#pwzof>!gjpsobz9mlmf8!=??oj=?b#kqfe>!kwws9,,ttt-#wzsf>$wf{w,ibubp`qjsw$=<X<Y=c=n<Y<W=`<Q<R=m=n<T=m<R<R=n<^<Y=n=m=n<^<T<T<S=l<R<T<[<^<R<X=m=n<^<\\<]<Y<[<R<S<\\=m<Q<R=m=n<T\fHF\fIm\fHT\fIa\fHH\fHS\fHy\fHR\fHy\fHR\fHn\fH{\fIa\fH\\\fIk\fHT\fHe\fHD\fIa\fHU\fIg\fHn\fHD\fIk\fHY\fHS\fHK\fHR\fHD\fHT\fHA\fHR\fHG\fHS\fHy\fIa\fHT\fHS\fHn\fH{\fHT\fIm\fH\\\fHy\fIa\fH[\fHS\fHH\fHy\fIe\fHF\fIl\fH\\\fHR\fHk\fHs\fHY\fHS\fHp\fIa\fHr\fHR\fHF\fHD\fHy\fHR\fH\\\fIa\fH\\\fHY\fHR\fHd\fHT\fHy\fIa\fH\\\fHS\fHC\fHH\fHR',"\u06f7%\u018c'T%\x85'W%\xd7%O%g%\xa6&\u0193%\u01e5&>&*&'&^&\x88\u0178\u0c3e&\u01ad&\u0192&)&^&%&'&\x82&P&1&\xb1&3&]&m&u&E&t&C&\xcf&V&V&/&>&6&\u0f76\u177co&p&@&E&M&P&x&@&F&e&\xcc&7&:&(&D&0&C&)&.&F&-&1&(&L&F&1\u025e*\u03ea\u21f3&\u1372&K&;&)&E&H&P&0&?&9&V&\x81&-&v&a&,&E&)&?&=&'&'&B&\u0d2e&\u0503&\u0316*&*8&%&%&&&%,)&\x9a&>&\x86&7&]&F&2&>&J&6&n&2&%&?&\x8e&2&6&J&g&-&0&,&*&J&*&O&)&6&(&<&B&N&.&P&@&2&.&W&M&%\u053c\x84(,(<&,&\u03da&\u18c7&-&,(%&(&%&(\u013b0&X&D&\x81&j&'&J&(&.&B&3&Z&R&h&3&E&E&<\xc6-\u0360\u1ef3&%8?&@&,&Z&@&0&J&,&^&x&_&6&C&6&C\u072c\u2a25&f&-&-&-&-&,&J&2&8&z&8&C&Y&8&-&d&\u1e78\xcc-&7&1&F&7&t&W&7&I&.&.&^&=\u0f9c\u19d3&8(>&/&/&\u077b')'\u1065')'%@/&0&%\u043e\u09c0*&*@&C\u053d\u05d4\u0274\u05eb4\u0dd7\u071a\u04d16\u0d84&/\u0178\u0303Z&*%\u0246\u03ff&\u0134&1\xa8\u04b4\u0174",w,"AAAAKKLLKKKKKJJIHHIHHGGFF"),function(f,w){const b=$,j=ff;for(let f=0;f<w.length;++f)j[f]=w[f];let l=0;for(let f=0;f<w.length;++f){b[f]=l;const w=j[f];0!==w&&(l+=f<<(31&w))}for(let f=w.length;f<32;++f)b[f]=l;N=f}(f,w)}function wf(f){this.data=new Int8Array(0),this.offset=0,this.data=f}function bf(f,w,b,j){if(null===f.input)return-1;const l=f.input,m=Math.min(l.offset+j,l.data.length),p=m-l.offset;return w.set(l.data.subarray(l.offset,m),b),l.offset+=p,p}function jf(f){const w=f.length,b=new Int32Array(w);for(let j=0;j<w;++j)b[j]=f.charCodeAt(j);return b}function lf(f,w){if(w>=0)return w;throw f.j>=0&&(f.j=w),new Error("Brotli error code: "+w)}return function(f,w){let b=new L;if(b.input=new wf(f),t(b),w){let f=w.customDictionary;f&&function(f,w){1!==f.j?lf(f,-24):(0===f.Qf&&(f.yf=new Array(16),f.af=new Int32Array(16),f.df=-1),15===f.Qf?lf(f,-27):(f.yf[f.Qf]=w,f.Qf++,f.ef+=w.length,f.af[f.Qf]=f.ef))}(b,f)}let j=0,l=[];for(;;){let f=new Int8Array(16384);if(l.push(f),b.kf=f,b.sf=0,b.pf=16384,b.qf=0,F(b),j+=b.qf,b.qf<16384)break}!function(f){0===f.j?lf(f,-25):f.j>0&&(f.j=11)}(b),function(f){f.input=new wf(new Int8Array(0))}(b);let m=new Int8Array(j),p=0;for(let f=0;f<l.length;++f){let w=l[f],b=Math.min(j,p+16384)-p;b<16384?m.set(w.subarray(0,b),p):m.set(w,p),p+=b}return m}})());

  // ---------------------------------------------------------------------------
  // ページの中で動く部分: broker の Worker を作る時だけ、上の処理を足した worker に差し替える
  // ---------------------------------------------------------------------------
  const log = [];
  window.__jbcLog = log;

  // ---------------------------------------------------------------------------
  // 起動中の帯(このスクリプトが動くゲームの画面だけ): 読み込みの進み具合と、利用者への知らせ(メモリ・アプリ版との違い)を、画面の上に表示する。
  // PoB のビルドの画面が出たら「準備ができました」にし、OK を押すまで表示する(2026-12-03 ユーザーの指示。題は「Pob.cool（勝手に！）日本語翻訳ツール」)
  // ---------------------------------------------------------------------------
  // スクリプトの Version(帯の題の後ろに表示する)。Tampermonkey が教える値を使い、教えない時は、この値を使う
  // (上の @version を変える時は、ここも同じ値に変える)
  const SCRIPT_VERSION = (typeof GM_info !== 'undefined' && GM_info && GM_info.script && GM_info.script.version) || '0.15.4';
  // 帯に表示する知らせ(どの利用者のビルドでも通じる言葉で書く)
  const BAR_NOTES = [
    'Web 版の PoB は、メモリを 2〜3GB 程度使用します。メモリを空ける時は、このタブを閉じてください。',
    'Web 版の PoB は、アプリ版の PoB と更新の時期が異なるため、ダメージなどの数値が一致しない場合があります。',
  ];
  // POE2 の画面でも動かすか(2026-12-03 ユーザーの指示で、Version 0.13.0 から動かす)。POE2 のゲームの言葉は、Version 0.14.0 から日本語
  const POE2_READY = true;
  // このスクリプトが動く画面のゲーム('poe1'・'poe2')。動かない画面では null。pob.cool の最初のページ(https://pob.cool/)の
  // 「Start for Path of Exile 1/2」は、ページを開き直さずにアドレスを変えるので、ページを開いた時だけで決めず、使う時に毎回アドレスを見る
  const onGame = () => {
    if (/^\/poe1(?:\/|$)/.test(location.pathname)) return 'poe1';
    if (POE2_READY && /^\/poe2(?:\/|$)/.test(location.pathname)) return 'poe2';
    return null;
  };
  // PoB のビルドの画面が出た時のタブの題名(POE2 は後ろに「 (PoE2)」が付く。その後ろには、PoB からの知らせの見えない文字
  // (U+200B〜U+200D・U+2060〜U+2064)が付くことがある)
  const POB_TITLE = / - Path of Building(?: \(PoE2\))?[​-‍⁠-⁤]*$/;
  const barState = { dl: -1, dlDone: false, repoe: null, repoeDone: false, patched: false, ready: false, error: false, closed: true };
  let bar = null;
  let barWatch = 0;
  const barText = () => {
    const s = barState;
    if (s.error) return { text: '日本語表示の準備に失敗しました(英語のまま表示します)', pct: -1 };
    if (s.ready) return { text: '準備ができました', pct: -1 };
    if (s.patched) return { text: 'PoB を起動しています', pct: -1 };
    if (s.repoe && !s.repoeDone) {
      if (s.repoe.done >= s.repoe.total) return { text: '日本語データを準備しています', pct: -1 };
      return { text: '日本語データを準備しています(' + s.repoe.done + '/' + s.repoe.total + ')', pct: Math.floor(s.repoe.done * 100 / s.repoe.total) };
    }
    if (s.dlDone) return { text: '日本語表示を組み込んでいます', pct: -1 };
    return { text: 'PoB のファイルを読み込んでいます' + (s.dl >= 0 ? '(' + s.dl + '%)' : ''), pct: s.dl };
  };
  const renderBar = () => {
    if (!bar) return;
    const t = barText();
    bar.text.textContent = t.text;
    bar.track.style.display = t.pct >= 0 ? 'block' : 'none';
    bar.fill.style.width = Math.max(0, t.pct) + '%';
  };
  const closeBar = (ms) => {
    if (barState.closed) return;
    barState.closed = true;
    clearInterval(barWatch);
    const b = bar;
    setTimeout(() => {
      if (b) b.wrap.remove();
      if (bar === b) bar = null;
    }, ms);
  };
  const openBar = () => {
    if (bar || barState.closed || !document.documentElement) return;
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;z-index:2147483646;left:50%;top:64px;transform:translateX(-50%);width:520px;max-width:90vw;padding:14px 24px 12px;'
      + 'background:rgba(31,41,51,0.96);border:3px solid #f7a400;border-radius:8px;color:#fff;font:18px/1.5 sans-serif;text-align:center;box-sizing:border-box;';
    // 1行目: 題・どのゲーム用か(将来 POE2 用も作るため)・スクリプトの Version
    const head = document.createElement('div');
    head.textContent = 'Pob.cool（勝手に！）日本語翻訳ツール(' + (onGame() === 'poe2' ? 'POE2' : 'POE1') + ' 用) ver' + SCRIPT_VERSION;
    head.style.cssText = 'font-size:15px;color:#ffd54f;margin-bottom:6px;';
    const text = document.createElement('div');
    const track = document.createElement('div');
    track.style.cssText = 'margin-top:10px;height:14px;background:#3a4652;border-radius:4px;overflow:hidden;display:none;';
    const fill = document.createElement('div');
    fill.style.cssText = 'height:100%;width:0;background:#f7a400;';
    track.appendChild(fill);
    // 知らせ(区切りの線の下に、左寄せで並べる。言葉の途中で折り返さず、読点や空白の所で折り返す)
    const line = document.createElement('div');
    line.style.cssText = 'margin:14px 0 10px;border-top:1px solid #4a5866;';
    const notes = document.createElement('div');
    notes.style.cssText = 'text-align:left;font-size:15px;line-height:1.7;word-break:keep-all;overflow-wrap:anywhere;';
    for (const n of BAR_NOTES) {
      const p = document.createElement('div');
      p.textContent = '・' + n;
      p.style.cssText = 'padding-left:1em;text-indent:-1em;margin-bottom:8px;';
      notes.appendChild(p);
    }
    // OK ボタン(マウスで押す。押すと帯を閉じる)
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.textContent = 'OK';
    ok.style.cssText = 'display:block;margin:8px auto 0;min-width:120px;padding:6px 20px;font:bold 18px/1.3 sans-serif;color:#fff;background:#1971c2;border:1px solid #cfd4da;border-radius:6px;cursor:pointer;';
    ok.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeBar(0);
    });
    const okNote = document.createElement('div');
    okNote.textContent = '(OK を押すと、この帯を閉じます)';
    okNote.style.cssText = 'margin-top:8px;font-size:13px;color:#9aa0a8;';
    // 帯の上のマウスの操作は、下の PoB に渡さない
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel']) {
      wrap.addEventListener(type, (e) => e.stopPropagation());
    }
    wrap.append(head, text, track, line, notes, ok, okNote);
    document.documentElement.appendChild(wrap);
    bar = { wrap, text, track, fill };
    renderBar();
  };
  const onStatus = (m) => {
    if (!m || barState.closed) return;
    if (m.step === 'download') {
      barState.dl = m.pct;
      if (m.done) barState.dlDone = true;
    } else if (m.step === 'downloading') {
      barState.repoe = { done: 0, total: 21 };
    } else if (m.step === 'repoe') {
      barState.repoe = { done: m.done, total: m.total };
    } else if (m.hook === 'built') {
      barState.repoeDone = true;
    } else if (m.step === 'patched') {
      barState.patched = true;
    } else if (m.error) {
      // 失敗した時も、知らせを読んで OK を押すまで表示する
      barState.error = true;
    }
    renderBar();
  };
  // 帯を出し始める。POE1 の画面を開いた時と、POE1 の PoB を起動する時(broker を作る時)に呼ぶ。
  // 出している間は何もしない。前の帯を消した後に、最初のページなどから POE1 をもう一度開いた時は、もう一度出す
  const startBar = () => {
    if (!barState.closed) return;
    Object.assign(barState, { dl: -1, dlDone: false, repoe: null, repoeDone: false, patched: false, ready: false, error: false, closed: false });
    // 前に開いた PoB の題名が残っている時は、題名が一度ほかの題名に変わってから、ビルドの画面の題名になった時に「準備ができました」にする
    let titleReady = !POB_TITLE.test(document.title);
    openBar();
    clearInterval(barWatch);
    // ビルドの画面が出たら(タブの題名が「ビルド名 - Path of Building」になったら)「準備ができました」にする。
    // 帯は OK を押すまで表示する(最初のページなど、POE1 の画面から離れた時は閉じる)
    barWatch = setInterval(() => {
      if (!onGame()) {
        closeBar(0);
        return;
      }
      if (bar && !bar.wrap.isConnected) bar = null;
      if (!bar && !barState.closed) openBar();
      const pobTitle = POB_TITLE.test(document.title);
      if (!pobTitle) titleReady = true;
      if (titleReady && pobTitle && !barState.ready) {
        barState.ready = true;
        renderBar();
      }
    }, 300);
  };
  if (onGame()) startBar();

  try {
    const bc = new BroadcastChannel('jbc-status');
    bc.onmessage = (ev) => {
      log.push(ev.data);
      onStatus(ev.data);
      if (!ev.data || (ev.data.step !== 'download' && ev.data.step !== 'repoe')) console.log('[Japanese Build Checker]', ev.data);
    };
  } catch (e) { /* 知らせが無くても動く */ }

  // ---------------------------------------------------------------------------
  // ホイールの設定: PoB の設定「Disable control scroll interaction」に、最初の1回だけチェックマークを入れる(入れるのは Lua の側)。
  // 入れたかどうかは、このページ(pob.cool)の localStorage に覚える(後で利用者が外した時は、外したまま)。
  // 覚えられない時(localStorage が使えない時)は、毎回入れ直さないように、入れない。
  // 入れるかどうかは、POE1 の PoB を起動する時(broker を作る時)に決める(最初のページから POE1 を開いた時も入れるため)
  // ---------------------------------------------------------------------------
  const SCROLL_KEY = 'jbc-scroll-default-done';
  let scrollDefault = false;
  const readScrollDefault = () => {
    try { return onGame() && !window.localStorage.getItem(SCROLL_KEY); } catch (e) { return false; }
  };
  const markScrollDefault = () => {
    scrollDefault = false;
    try { window.localStorage.setItem(SCROLL_KEY, '1'); } catch (e) { /* 覚えられなくても動く */ }
  };

  // ---------------------------------------------------------------------------
  // pob.cool 自体が表示する英語の画面(最初のページ・設定・ヘルプ・エラーの画面・画面の端のボタンの説明・認証のウィンドウ・ログアウトの確認)を日本語にする
  // (2026-12-04 ユーザー「これを翻訳して表示できないの？」)。PoB の画面は canvas に描かれるので、ここでは扱わない。
  // 文の中身と説明の属性だけを、英語と全く同じ文の時に置き換える(文の入れ物を作り替えると、pob.cool の画面が壊れるため)。
  // GGG とは関係がないという断りの文と、著作権の表示は、英語のまま残す。
  // 左の英語は、pob.cool の画面のプログラムにある文。頭や終わりの空白は、あってもなくても同じ文とみなす(空白まで同じ文が先)。
  // 「TD:」で始まる英語は、表の中にある時だけの日本語(同じ英語が、ほかの所では別の意味で使われているため)
  // ---------------------------------------------------------------------------
  const PAGE_WORDS = new Map([
    // 画面の端のボタンの説明
    ['Toggle Pan Tool', 'ポインターモード(画面移動)'],
    ['Toggle Virtual Keyboard', '画面キーボード'],
    ['Zoom Controls', '拡大・縮小'],
    ['Enter Fullscreen', '全画面で表示'],
    ['Exit Fullscreen', '全画面表示を終了'],
    ['Settings', '設定'],
    ['Help', 'ヘルプ'],
    ['Zoom', '倍率'],
    ['Reset Zoom', '倍率を元に戻す'],
    ['Size', 'サイズ'],
    ['Width', '幅'],
    ['Height', '高さ'],
    ['Auto', '自動'],
    // 設定の画面
    ['Account', 'アカウント'],
    ['Loading account...', 'アカウントを確認しています...'],
    ['Signed in', 'ログインしています'],
    ['Sign out', 'ログアウト'],
    ['Not signed in', 'ログインしていません'],
    ['Sync builds across devices', 'ログインすると、ほかの端末でも同じビルドを開けます'],
    ['Sign in', 'ログイン'],
    ['Sign in to sync your builds', 'ログインして、ビルドを同期します'],
    ['Navigation', '移動'],
    ['Return to Home', '最初のページに戻る'],
    ['Preferences', '表示設定'],
    ['Performance overlay', '動作状況を表示'],
    ['Show frame time and render statistics', '描画時間と描画統計を、画面に表示します'],
    ['(Changelog', '(更新履歴'],
    ['close', '閉じる'],
    // ヘルプの画面
    ['Controls & Navigation', '操作方法'],
    ['Touch Controls', 'タッチ操作'],
    ['Operation', '操作'],
    ['Pointer Mode OFF', 'ポインターモードが無効の時'],
    ['Pointer Mode ON', 'ポインターモードが有効の時'],
    ['Left Click', '左クリック'],
    ['Single tap', '1回タップ'],
    ['Right Click', '右クリック'],
    ['Long press (300ms)', '長押し(0.3秒)'],
    ['Pointer Move', 'カーソル移動'],
    ['Single finger movement', '1本の指でなぞる'],
    ['Drag', 'ドラッグ'],
    ['Wheel', 'ホイール'],
    ['Two finger vertical drag', '2本の指で上下になぞる'],
    ['TD:Zoom', '拡大・縮小'],
    ['Two finger pinch', '2本の指を広げる・狭める'],
    ['Pan Canvas', '画面移動'],
    ['Three finger drag', '3本の指でなぞる'],
    ['Desktop controls follow standard mouse/keyboard conventions. Pointer tool change left click behavior to pan canvas on desktop.', 'PC では、マウスとキーボードで操作します。PC でポインターモードを有効にすると、左クリックが画面移動の操作に変わります。'],
    ['Tips', 'ヒント'],
    ['On mobile, use ', 'スマートフォンでは、'],
    ['Pointer Mode', 'ポインターモード'],
    [' for precise cursor control', 'を有効にすると、カーソルを正確に動かせます'],
    ['Use landscape mode on mobile for more screen space', 'スマートフォンを横向きにすると、画面を広く使えます'],
    ['On iOS, you can hide the browser toolbar in Safari settings for more screen space', 'iPhone と iPad では、Safari の設定でツールバーを非表示にすると、画面を広く使えます'],
    ['Installing as PWA on mobile provides full screen experience without browser UI', 'スマートフォンでは、pob.cool をホーム画面に追加すると、全画面で表示できます'],
    // 最初のページ
    ['The web version of Path of Building. Explore and save your builds anywhere, anytime.', 'ブラウザで動く Path of Building です。いつでもどこでも、ビルドの確認と保存ができます。'],
    ['Start for Path of Exile 2', 'Path of Exile 2 を開始'],
    ['Start for Path of Exile 1', 'Path of Exile 1 を開始'],
    ['Start for Last Epoch', 'Last Epoch を開始'],
    ['Limitations', '制限事項'],
    ['Do not enter ', 'このサイトの PoB に、'],
    [' in the PoB of this site.', ' を入力しないでください。'],
    ['For security reasons, network requests containing the ', '安全のため、'],
    ['cookie will be unconditionally rejected.', 'の Cookie を含む通信は、全て拒否されます。'],
    ['Network access is through our CORS proxy, so all users have the same source IP. This will likely cause rate limiting.', '通信は pob.cool のサーバーを経由するため、全ての利用者の IP アドレスが同じになります。そのため、通信回数の制限を受けることがあります。'],
    ['Key Features', '主な機能'],
    ['Original PoB in Your Browser', 'ブラウザで使える PoB'],
    ['Enjoy the full functionality of the original Path of Building without installing anything locally.', 'PC に何もインストールせずに、Path of Building の全ての機能を使用できます。'],
    ['Switch Between PoB Versions', 'PoB の Version 切り替え'],
    ['Quickly revert to older builds within a few clicks.', '以前の Version にも切り替えられます。'],
    ['Cloud Saving', 'クラウド保存'],
    ['Store your builds in the cloud, and access them from any device.', 'どの端末からでも、同じビルドを開けます。'],
    ['Available Anywhere', 'いろいろな端末に対応'],
    ['Access your builds through modern browsers (Chrome, Firefox, Safari) on multiple platforms.', 'いろいろな端末の新しいブラウザ(Chrome・Firefox・Safari)で、ビルドを開けます。'],
    ['Available Versions', '使用できる Version'],
    ['Release Date', '公開日'],
    ['Compatibility', '動作確認'],
    ['Tested', '確認済み'],
    ['Failed', '動作しません'],
    ['Untested', '未確認'],
    // 認証のウィンドウ
    ['Starting Path of Exile authorization…', 'Path of Exile の認証を開始しています…'],
    ['Completing authorization…', '認証を完了しています…'],
    ['Invalid Path of Exile authorization request', 'Path of Exile の認証を開始できませんでした'],
    ['Redirecting to Path of Exile…', 'Path of Exile のページに移動しています…'],
    // PoB のエラーの画面(エラーの中身は、開発者に伝えるための英語なので、そのまま残す)
    ['Path of Building couldn\'t start', 'Path of Building を起動できませんでした'],
    ['Path of Building encountered an upstream error', 'Path of Building でエラーが発生しました(アプリ版にもある不具合)'],
    ['Path of Building encountered an error', 'Path of Building でエラーが発生しました'],
    ['This error also originates in the original Path of Building application. Reload the page to recover.', 'このエラーは、アプリ版の Path of Building でも発生します。ページを再読み込みすると、元に戻ります。'],
    ['Diagnostic information about this error was collected automatically. Reload the page to try again.', 'エラー情報は、自動で収集されました。ページを再読み込みして、もう一度試してください。'],
    ['Before reporting this to pob.cool', 'pob.cool に報告する前に'],
    ['Try the same build with the original ', '同じビルドを、'],
    [' application at version', ' のアプリ版(Version'],
    ['. If it also happens there, it is not specific to pob.cool and should not be reported here.', ')で試してください。アプリ版でも発生する場合は、pob.cool の不具合ではないため、ここでは報告しないでください。この日本語翻訳ツールを無効にすると発生しない場合も、ここでは報告しないでください。'],
    ['I confirmed this issue does not occur in the original application.', 'アプリ版では発生しないことを確認しました。'],
    ['Copy the diagnostics, then paste them into the GitHub issue.', 'エラー情報をコピーし、GitHub の報告画面に貼り付けてください。'],
    ['Copied', 'コピーしました'],
    ['Copy failed — try again', 'コピーできませんでした。もう一度押してください'],
    ['Copy Diagnostics', 'エラー情報をコピー'],
    ['Report a pob.cool issue', 'pob.cool に不具合を報告'],
    ['Technical details', '詳細情報'],
    ['Error', 'エラー'],
    ['Environment', '環境'],
    ['App', 'pob.cool'],
    ['Game', 'ゲーム'],
    ['Phase', '段階'],
    ['Run ID', '実行 ID'],
    ['User agent', 'ブラウザ'],
    ['Stack Trace', 'エラー発生場所'],
    ['Close', '閉じる'],
    ['Reload Page', 'ページを再読み込み'],
    // ページのエラーの画面
    ['Oops!', 'エラー'],
    ['An unexpected error occurred.', '予期しないエラーが発生しました。'],
    ['The requested page could not be found.', 'ページが見つかりません。'],
    ['copy', 'コピー'],
    ['copied', 'コピーしました'],
    ['copy failed', 'コピーできませんでした'],
    ['Copy to clipboard', 'クリップボードにコピー'],
    ['Go back home', '最初のページに戻る'],
    ['File an issue', '不具合を報告'],
    // 動作状況の表示(設定の画面の「動作状況を表示」を有効にした時)
    ['Render performance', '描画時間'],
    ['Max ', '最大 '],
    ['ms Avg ', 'ms 平均 '],
    ['Render Stats (Frame #', '描画統計(フレーム '],
    ['Backend: ', '描画方式: '],
    ['Layers: ', 'レイヤー: '],
    ['Frame: ', 'フレーム: '],
    ['Total draws: ', '描画合計: '],
    ['Images: ', '画像: '],
    ['Quads: ', '四角形: '],
    ['Text: ', '文字列: '],
    ['Glyphs: ', '文字: '],
    ['Glyph hit/miss: ', '再利用/作成: '],
    ['Glyph upload: ', '文字の転送: '],
    ['Atlas pages: ', '文字のページ: '],
    ['Instances: ', 'インスタンス: '],
    ['Instance upload: ', '転送: '],
    ['Dispatches: ', '描画命令: '],
    ['Layers ', 'レイヤー '],
  ]);
  const PAGE_ATTRS = ['title', 'placeholder', 'aria-label', 'data-tip'];
  const PAGE_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  // 英語の文の日本語(無い時は null。tag: 文が入っている物の種類)
  const pageJa = (text, tag) => {
    const s = text.trim();
    if (!s) return null;
    let ja = PAGE_WORDS.get(tag + ':' + s);
    if (ja === undefined && PAGE_WORDS.has(text)) return PAGE_WORDS.get(text);
    if (ja === undefined) ja = PAGE_WORDS.get(s);
    if (ja === undefined) {
      // 日付(「Nov 24, 2026」の形)
      const d = s.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})$/);
      const m = d ? PAGE_MONTHS.indexOf(d[1]) + 1 : 0;
      if (!m) return null;
      ja = d[3] + '年' + m + '月' + d[2] + '日';
    }
    return text.replace(s, () => ja);
  };
  const pageText = (n) => {
    const p = n.parentNode;
    if (!p || /^(?:SCRIPT|STYLE|PRE|CODE)$/.test(p.nodeName) || (p.nodeName === 'TITLE' && p.parentNode === document.head)) return;
    const ja = pageJa(n.data, p.nodeName);
    if (ja !== null && ja !== n.data) n.data = ja;
  };
  const pageAttr = (el, name) => {
    const v = el.getAttribute(name);
    const ja = v ? pageJa(v, '') : null;
    if (ja !== null && ja !== v) el.setAttribute(name, ja);
  };
  const pageTree = (root) => {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = root; n; n = w.nextNode()) {
      if (n.nodeType === Node.TEXT_NODE) pageText(n);
      else if (n.nodeType === Node.ELEMENT_NODE) PAGE_ATTRS.forEach((a) => pageAttr(n, a));
    }
  };
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'childList') m.addedNodes.forEach(pageTree);
      else if (m.type === 'characterData') pageText(m.target);
      else pageAttr(m.target, m.attributeName);
    }
  }).observe(document, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: PAGE_ATTRS });
  pageTree(document);
  // ログアウトの確認: ブラウザの確認画面で表示されるので、表示する前に日本語にする。「OK」と「キャンセル」で何が起きるかも表示する。
  // PoB の「Path of Exile の API からログアウト」から表示した時は、Path of Exile の認証は、表示する前に解除されている(設定の画面の「ログアウト」の時は、まだ)
  const LOGOUT_EN = 'Logging out will reload the page and discard any unsaved changes. Continue?';
  const origConfirm = window.confirm;
  window.confirm = function (text) {
    if (text !== LOGOUT_EN) return origConfirm.apply(window, arguments);
    const byButton = !!window.event && window.event.type === 'click';
    return origConfirm.call(window, 'ログアウトすると、ページが再読み込みされ、保存していない変更は消えます。続けますか？\n\n'
      + '「OK」を押すと、読み込んだキャラクターも消えます(保存したビルドは残ります)。\n'
      + '「キャンセル」を押すと、読み込んだキャラクターは消えません。' + (byButton ? '' : 'Path of Exile の認証は、すでに解除されています。'));
  };

  const OrigWorker = window.Worker;
  if (typeof OrigWorker !== 'function') return;
  const BROKER = /\/assets\/broker-[^/]+\.js(?:[?#]|$)/;
  function JbcWorker(url, opts) {
    let u = '';
    try { u = new URL(String(url), location.href).href; } catch (e) { /* 包まずに渡す */ }
    if (!BROKER.test(u)) return new OrigWorker(url, opts);
    const game = onGame();
    const early = !!game;
    scrollDefault = readScrollDefault();
    // このスクリプトが動くゲームの PoB を起動する時は、起動中の帯を出す(最初のページからゲームの画面に変わった時も)
    if (early) startBar();
    const src = 'import ' + JSON.stringify(u) + ';\n' + (game === 'poe2' ? 'self.__jbcBrotli = (' + BROTLI_SRC.toString() + ')();\n' : '')
      + '(' + workerMain.toString() + ')(' + JSON.stringify({ early, scrollDefault, game: game || 'poe1' }) + ');\n';
    const blobUrl = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    log.push({ wrapped: u });
    return new OrigWorker(blobUrl, Object.assign({}, opts, { type: 'module' }));
  }
  JbcWorker.prototype = OrigWorker.prototype;
  window.Worker = JbcWorker;

  // ---------------------------------------------------------------------------
  // 日本語入力の欄: pob.cool の入力欄は、日本語入力で変換した文字を受け取れない(キーを1つずつ受け取る作り)。
  // PoB の入力欄を右クリックすると、ブラウザの入力欄を出し、Enter キーで PoB の入力欄に入れる(半角・全角に関係なく同じ動き)。
  // 入れる時は、1文字ずつキーを押した形にする(PoB は、貼り付けた日本語を「?」にし、Items 画面などでは貼り付けを装備の読み込みに使うため)。
  // 画面の右の端に、日本語入力の状態(半角・全角)と、PoB の入力欄を選んでいる間を、いつも表示する。
  // ---------------------------------------------------------------------------
  // 全角の空白・英数字は半角にする(PoB の検索は半角の空白で言葉を分け、公式の日本語データの数字も半角のため)
  const toHalf = (s) => s.replace(/　/g, ' ').replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  // pob.cool は、マウスやキーの操作がある時だけ画面を描き直す。日本語の検索の初めは時間がかかるので、
  // まとめて入れた2文字目から後が、マウスを動かすまで表示されないことがある。入れた後に、マウスの今の位置で「動いた」知らせを数回送る
  let moveX = -1;
  let moveY = -1;
  window.addEventListener('pointermove', (e) => { if (e.isTrusted) { moveX = e.clientX; moveY = e.clientY; } }, true);
  const nudgePob = () => {
    [80, 300, 700, 1300, 2200, 3500].forEach((ms) => setTimeout(() => {
      if (jaBox) return;
      const x = moveX >= 0 ? moveX : lastX;
      const y = moveY >= 0 ? moveY : lastY;
      const t = document.elementFromPoint(x, y);
      if (!t) return;
      const o = { clientX: x, clientY: y, screenX: x, screenY: y, bubbles: true, cancelable: true, view: window };
      t.dispatchEvent(new PointerEvent('pointermove', Object.assign({ pointerId: 1, pointerType: 'mouse', isPrimary: true }, o)));
      t.dispatchEvent(new MouseEvent('mousemove', o));
    }, ms));
  };
  const typeInto = (target, text) => {
    for (const ch of toHalf(text)) {
      // pob.cool は、UTF-16 で1つの文字だけを文字のキーとして受け取る。制御文字は送らない
      if (ch.length !== 1 || ch < ' ') continue;
      target.dispatchEvent(new KeyboardEvent('keydown', { key: ch, bubbles: true, cancelable: true }));
      target.dispatchEvent(new KeyboardEvent('keyup', { key: ch, bubbles: true, cancelable: true }));
    }
    nudgePob();
  };
  let lastX = 40;
  let lastY = 40;
  let rightX = -1;
  let rightY = -1;
  let jaBox = null;
  window.addEventListener('pointerdown', (e) => {
    lastX = e.clientX;
    lastY = e.clientY;
    if (e.button === 2) { rightX = e.clientX; rightY = e.clientY; }
  }, true);
  // PoB の画面(canvas を持ち、キーを受け取る欄)
  const pobTarget = () => {
    const t = document.activeElement;
    if (t instanceof HTMLElement && t !== document.body && t.querySelector('canvas')) return t;
    const c = document.querySelector('canvas');
    let p = c && c.parentElement;
    while (p && p !== document.body) {
      if (p.isContentEditable || p.tabIndex >= 0) return p;
      p = p.parentElement;
    }
    return null;
  };
  const overlayRoot = () => document.fullscreenElement || document.documentElement;
  const closeJaBox = (target, text) => {
    if (!jaBox) return;
    const b = jaBox;
    jaBox = null;
    b.wrap.remove();
    if (!target) return;
    target.focus();
    if (text) typeInto(target, text);
  };
  const openJaBox = (target, px, py) => {
    const wrap = document.createElement('div');
    const W = 380;
    const x = Math.max(4, Math.min(px - 8, window.innerWidth - W - 80));
    const y = Math.max(4, Math.min(py + 16, window.innerHeight - 150));
    wrap.style.cssText = 'position:fixed;z-index:2147483647;left:' + x + 'px;top:' + y + 'px;width:' + W + 'px;font-family:sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.6);';
    const head = document.createElement('div');
    head.textContent = '日本語入力欄(右クリックした入力欄に入力します)';
    head.style.cssText = 'background:#f7a400;color:#111;font:bold 15px/1.4 sans-serif;padding:4px 8px;border-radius:4px 4px 0 0;';
    const input = document.createElement('input');
    input.type = 'text';
    input.lang = 'ja';
    input.style.cssText = 'display:block;width:100%;font-size:17px;padding:6px 8px;border:3px solid #f7a400;border-top:none;background:#fff;color:#111;outline:none;box-sizing:border-box;';
    // マウスだけでも使えるように、「入力」と「閉じる」のボタンを置く(押した時に入力欄から選択が外れないようにする)
    const btnRow = document.createElement('div');
    btnRow.style.cssText = 'display:flex;gap:8px;padding:6px 8px;background:rgba(30,30,30,0.95);';
    const makeBtn = (label, bg, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.style.cssText = 'flex:0 0 auto;min-width:96px;padding:5px 12px;font:bold 15px/1.3 sans-serif;color:#fff;background:' + bg + ';border:1px solid #cfd4da;border-radius:4px;cursor:pointer;';
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); onClick(); });
      return b;
    };
    btnRow.append(makeBtn('入力', '#1971c2', () => closeJaBox(target, input.value)), makeBtn('閉じる', '#495057', () => closeJaBox(target, '')));
    const hint = document.createElement('div');
    hint.textContent = 'Enter キーで入力、Esc キーで閉じることもできます。\n日本語に変換されない場合は、半角/全角キーを押してください。';
    hint.style.cssText = 'white-space:pre-line;font-size:13px;line-height:1.6;color:#fff;background:rgba(30,30,30,0.95);padding:2px 8px 6px;border-radius:0 0 4px 4px;';
    wrap.append(head, input, btnRow, hint);
    overlayRoot().appendChild(wrap);
    // 下に入らない時は、右クリックした所(入力欄)の上に開く(入力欄を隠さない・画面の下で切れない)
    const h = wrap.offsetHeight || 190;
    if (py + 16 + h > window.innerHeight - 4) wrap.style.top = Math.max(4, py - 16 - h) + 'px';
    jaBox = { wrap, input };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;
      if (e.key === 'Enter') { e.preventDefault(); closeJaBox(target, input.value); }
      else if (e.key === 'Escape') { e.preventDefault(); closeJaBox(target, ''); }
    });
    input.addEventListener('keyup', (e) => e.stopPropagation());
    input.addEventListener('blur', () => setTimeout(() => { if (jaBox && jaBox.input === input) closeJaBox(null, ''); }, 0));
    setTimeout(() => input.focus(), 0);
  };
  // ---------------------------------------------------------------------------
  // 入力の表示(画面の右の端の、pob.cool のボタンの列の一番上): 日本語入力の状態と、PoB の入力欄を選んでいる間
  // ---------------------------------------------------------------------------
  const ZW_FOCUS = '​';
  const ZW_A = '‌';
  const ZW_B = '‍';
  const ZW_SCROLL = '⁠';
  let kb = '?';              // 日本語入力の状態: '?'(まだ分からない)・'半角'・'全角'
  let editFocused = false;   // PoB の入力欄を選んでいる間
  let lastParity = null;     // PoB に頼まれる事があるたびに入れ替わる印(タブの題名の後ろの見えない文字)
  let lastDraw = null;       // もう1コマ描いてほしい時に入れ替わる印
  const ZW_CMD_PASTE = '⁢';
  const ZW_DRAW_A = '⁣';
  const ZW_DRAW_B = '⁤';
  let chipWrap = null;
  let chipKb = null;
  let chipEdit = null;
  let toast = null;
  let toastTimer = 0;
  const TIP_KB = {
    '?': ['?', '#495057', '#fff', '入力モードは、いずれかのキーを押すと表示されます。'],
    '半角': ['半角', '#868e96', '#fff', '入力モードは半角英数です。PoB のキー操作(E キーなど)を使用できます。'],
    '全角': ['全角', '#f7a400', '#111', '入力モードは全角(ひらがな)です。PoB のキー操作(E キーなど)は使用できません。半角/全角キーを押して、半角英数に切り替えてください。'],
  };
  const TIP_EDIT = 'PoB の入力欄を選択中です。選択中は、装備欄とユニーク一覧の詳細ウィンドウが表示されません(何もない場所を左クリックすると、選択が解除されます)。入力欄を右クリックすると、日本語入力などのメニューが表示されます。';
  const TOAST_KEYS = '入力モードが全角になっています。PoB のキー操作(E キーなど)を使用する場合は、半角/全角キーを押して半角英数に切り替えてください。';
  const TOAST_EDIT = '入力モードが全角になっています。PoB の入力欄に日本語を入力する場合は、入力欄を右クリックして「日本語で入力」を選択してください。英数字を入力する場合は、半角/全角キーを押して半角英数に切り替えてください。';
  // 貼り付けの知らせ
  const TOAST_CLIP_DENIED = 'クリップボードを読み取れませんでした。Chrome のアドレスバーの左端にあるアイコンを押し、「クリップボード」を許可してください。';
  const TOAST_CLIP_ASK = 'Chrome の画面の左上に表示された確認で、クリップボードの読み取りを許可してください(初回のみ)。';
  const TOAST_CLIP_EMPTY = 'クリップボードに文がありません。ゲームで装備にマウスカーソルを合わせて Ctrl+C キーを押してから、貼り付けてください。';
  const TOAST_PASTE_FAIL = '貼り付けた文を、装備として読み込めませんでした。ゲームで装備にマウスカーソルを合わせて Ctrl+C キーを押し、コピーした文を貼り付けてください。';
  const TOAST_PASTE_PART = '装備を表示しました。ただし、読み取れなかった行があり、その行の効果は計算に入っていません。';
  // PoB に頼まれる事(タブの題名の後ろの見えない文字。PoB の側の jbcCommand と同じ並び)
  const ZW_CMD_JA = '⁡';
  const ZW_CMD_FAIL = '⁡⁡';
  const ZW_CMD_PART = '⁡⁢';
  // 貼り付け(右クリックのメニューの「貼り付け」「装備を貼り付け」): クリップボードの文を読み、PoB の画面に貼り付けた形で渡す
  // (pob.cool は、貼り付けの知らせ(paste)を受けて、PoB に Ctrl+V キーを送る。入力欄を選んでいる時は欄に入り、
  // Items 画面で入力欄を選んでいない時は、装備の文として読み込まれる)。
  // Chrome が読み取りの許可を求めている間は、許可を求めていることを知らせる(何も起きないように見えないように)
  const doPaste = async () => {
    const target = pobTarget();
    if (!target) return;
    let state = '';
    try {
      state = (await navigator.permissions.query({ name: 'clipboard-read' })).state;
    } catch (e) {
      state = '';
    }
    if (state === 'denied') {
      showToast(TOAST_CLIP_DENIED, 10000);
      return;
    }
    let asking = false;
    const askTimer = setTimeout(() => { asking = true; showToast(TOAST_CLIP_ASK, 0); }, state === 'prompt' ? 0 : 700);
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch (e) {
      clearTimeout(askTimer);
      showToast(TOAST_CLIP_DENIED, 10000);
      return;
    }
    clearTimeout(askTimer);
    if (asking) hideToast();
    if (!text || !text.trim()) {
      showToast(TOAST_CLIP_EMPTY, 8000);
      return;
    }
    target.focus();
    const dt = new DataTransfer();
    dt.setData('text/plain', text);
    target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
    nudgePob();
  };
  // もう1コマ描いてもらう(PoB が画面を横にずらした時など): マウスの今の位置で「動いた」知らせを1回送る
  const redrawPob = () => {
    const x = moveX >= 0 ? moveX : lastX;
    const y = moveY >= 0 ? moveY : lastY;
    const t = document.elementFromPoint(x, y);
    if (!t) return;
    const o = { clientX: x, clientY: y, screenX: x, screenY: y, bubbles: true, cancelable: true, view: window };
    t.dispatchEvent(new PointerEvent('pointermove', Object.assign({ pointerId: 1, pointerType: 'mouse', isPrimary: true }, o)));
    t.dispatchEvent(new MouseEvent('mousemove', o));
  };
  // pob.cool のボタンの列(設定のボタンを持つ列)の位置。ボタンの説明は、日本語に置き換えてある(PAGE_WORDS)
  const toolColumn = () => {
    const b = [...document.querySelectorAll('button')].find((x) => /^(?:Settings|設定)$/.test(x.getAttribute('aria-label') || x.getAttribute('title') || ''));
    const col = b && b.parentElement;
    if (!col) return null;
    const r = col.getBoundingClientRect();
    return r.width > 20 && r.width < 120 ? r : null;
  };
  const chipCss = (bg, fg) => 'display:block;width:48px;margin:0 auto 6px;padding:5px 0;border-radius:5px;font:bold 14px/1.3 sans-serif;text-align:center;background:' + bg + ';color:' + fg + ';';
  const renderChips = () => {
    if (!onGame()) return;
    if (!chipWrap) {
      chipWrap = document.createElement('div');
      chipKb = document.createElement('div');
      chipEdit = document.createElement('div');
      chipEdit.textContent = '入力欄';
      chipWrap.append(chipKb, chipEdit);
    }
    const root = overlayRoot();
    if (chipWrap.parentNode !== root) root.appendChild(chipWrap);
    const col = toolColumn();
    chipWrap.style.cssText = 'position:fixed;z-index:2147483645;top:8px;' + (col ? 'left:' + Math.round(col.left) + 'px;width:' + Math.round(col.width) + 'px;' : 'right:4px;width:56px;');
    const k = TIP_KB[kb];
    chipKb.textContent = k[0];
    chipKb.title = k[3];
    chipKb.style.cssText = chipCss(k[1], k[2]);
    chipEdit.title = TIP_EDIT;
    chipEdit.style.cssText = chipCss('#1971c2', '#fff') + (editFocused ? '' : 'display:none;');
  };
  // 知らせを表示する(ms: 表示しておく時間。0 の時は hideToast で消すまで表示する)
  const showToast = (text, ms = 4000) => {
    if (!toast) {
      toast = document.createElement('div');
    }
    const col = toolColumn();
    const right = col ? Math.round(window.innerWidth - col.left + 8) : 72;
    toast.style.cssText = 'position:fixed;z-index:2147483646;top:8px;right:' + right + 'px;max-width:440px;padding:10px 14px;background:rgba(43,36,16,0.97);border:3px solid #f7a400;border-radius:6px;color:#fff;font:15px/1.6 sans-serif;pointer-events:none;';
    toast.textContent = text;
    overlayRoot().appendChild(toast);
    clearTimeout(toastTimer);
    if (ms > 0) toastTimer = setTimeout(() => { if (toast) toast.remove(); }, ms);
  };
  const hideToast = () => {
    clearTimeout(toastTimer);
    if (toast) toast.remove();
  };
  // 日本語入力の状態は、押したキーで知る(ブラウザからは、キーが押されるまで読めない)
  window.addEventListener('keydown', (e) => {
    if (!onGame() || !e.isTrusted) return;
    const inBox = !!(jaBox && e.target === jaBox.input);
    const target = pobTarget();
    const onPob = !inBox && !!target && (e.target === target || (e.target instanceof Node && target.contains(e.target)));
    if (e.key === 'Process' || e.isComposing || e.keyCode === 229) {
      kb = '全角';
      if (onPob) showToast(editFocused ? TOAST_EDIT : TOAST_KEYS);
    } else if (e.key === 'Zenkaku' || e.key === 'Hankaku' || e.key === 'ZenkakuHankaku' || e.key === 'KanjiMode') {
      kb = kb === '全角' ? '半角' : (kb === '半角' ? '全角' : '?');
    } else if (typeof e.key === 'string' && e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
      kb = '半角';
    }
    renderChips();
  }, true);
  // PoB からの知らせ(タブの題名の後ろの見えない文字)を読む: 入力欄を選んでいる間・右クリック
  const readTitle = () => {
    // POE1 の画面でない時(最初のページに戻った時など)は、入力の表示を外す
    if (!onGame()) {
      if (chipWrap && chipWrap.isConnected) chipWrap.remove();
      return;
    }
    const m = (document.title || '').match(/[​-‍⁠-⁤]*$/);
    const tail = m ? m[0] : '';
    const focused = tail.includes(ZW_FOCUS);
    const parity = tail.endsWith(ZW_A) ? 'A' : (tail.endsWith(ZW_B) ? 'B' : null);
    if (parity && lastParity && parity !== lastParity) {
      // PoB に頼まれた事(「もう1コマ描いて」の印と、一番後ろの印の間の文字): 貼り付け・日本語入力の欄を開く・貼り付けた装備の知らせ
      const cm = tail.match(/[⁣⁤]([⁡⁢]*)[‌‍]$/);
      const cmd = cm ? cm[1] : '';
      if (cmd === ZW_CMD_PASTE) {
        doPaste();
      } else if (cmd === ZW_CMD_FAIL) {
        showToast(TOAST_PASTE_FAIL, 10000);
      } else if (cmd === ZW_CMD_PART) {
        showToast(TOAST_PASTE_PART, 10000);
      } else if (cmd === ZW_CMD_JA && !jaBox) {
        const target = pobTarget();
        if (target) openJaBox(target, rightX >= 0 ? rightX : lastX, rightY >= 0 ? rightY : lastY);
      }
    }
    if (parity) lastParity = parity;
    // もう1コマ描いてほしい知らせ
    const draw = tail.includes(ZW_DRAW_A) ? 'A' : (tail.includes(ZW_DRAW_B) ? 'B' : null);
    if (draw && lastDraw && draw !== lastDraw) redrawPob();
    if (draw) lastDraw = draw;
    // ホイールの設定を入れ終わった知らせ: 入れたことを覚える(次からは入れない)
    if (scrollDefault && tail.includes(ZW_SCROLL)) markScrollDefault();
    // 表示がページから外れた時(ページの作り直しなど)も、付け直す
    if (focused !== editFocused || !chipWrap || !chipWrap.isConnected) {
      editFocused = focused;
      renderChips();
    }
  };
  // 最初のページから POE1 に変わった時にも動くように、いつも見張る(POE1 の画面でない時は、readTitle が何もしない)
  {
    setInterval(readTitle, 120);
    window.addEventListener('resize', renderChips);
    document.addEventListener('fullscreenchange', renderChips);
    // タブの題名が変わった時は、すぐに読む(画面をずらした時などに、待たずに描き直すため)
    let titleObserver = null;
    const watchTitle = () => {
      const head = document.head;
      if (!head || (titleObserver && titleObserver.head === head)) return;
      if (titleObserver) titleObserver.disconnect();
      const ob = new MutationObserver(() => readTitle());
      ob.observe(head, { subtree: true, childList: true, characterData: true });
      titleObserver = ob;
      titleObserver.head = head;
    };
    setInterval(watchTitle, 1000);
    watchTitle();
  }
})();
