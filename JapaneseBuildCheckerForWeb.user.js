// ==UserScript==
// @name         Japanese Build Checker for Web
// @namespace    https://github.com/hanzoh-games/JapaneseBuildCheckerForWeb
// @version      0.13.0
// @description  pob.cool の Path of Building(Path of Exile 1・Path of Exile 2)を日本語で表示します。アイテム・ジェム・パッシブの名前と効果の文、左の一覧の数値、マウスカーソルを合わせた時のウィンドウ、メニューなど、全ての画面の言葉を日本語にし、日本語の名前でも検索できるようにします。ゲームの言葉の日本語データは、RePoE から利用者のブラウザが取得します(Path of Exile 2 のゲームの言葉は、公式の日本語データが公開されるまで英語で表示します)。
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
// 日本語データ: RePoE(https://github.com/repoe-fork)。このスクリプトには入っていない(利用者のブラウザが取得する)。
// 貼り付けた装備の文の見出しの日本語(「アイテムクラス」など)は、Sidekick(Copyright (c) 2020 Dominique Alexandre。MIT)の
// data/poe1/ja/texts.json に合わせた。
//
// 仕組み:
// 1. pob.cool は、PoB のファイル一式(root.zip)を「broker」という worker の中で読み込む。
// 2. このスクリプトは、ページを開いた時点で Worker を包み、broker の中で root.zip の読み込みを横取りする。
//    包んだ broker は blob の URL で動くので、broker の中の相対の URL(fetch と、PoB の小さな処理の worker)は pob.cool の URL で補う
//    (補わないと、通信・ログイン(Path of Exile で認証)・URL からの読み込みが止まる)。
// 3. root.zip の中の Launch.lua の頭に、文字を描く関数(DrawString・DrawStringWidth・DrawStringCursorIndex)を包む Lua を入れる。
//    その Lua が、描く文字を英語から日本語の対応表で置き換える。
// 4. 対応表は、RePoE の英語と日本語のデータから作り、ブラウザの Cache Storage に保存して使い回す。
//    24時間に1回、RePoE の更新を確かめ、更新があれば作り直す。
//    名前が入る効果の文(アノイントの「Allocates 〇〇」など)は、公式データで名前が入る所(index_handlers)を覚えておき、
//    名前を日本語の名前にして日本語の文に入れる(名前の表に無い名前が入る時は、文を英語のままにする)。
//    英語と日本語で文の数が違う物(タイムレスジュエルなど)は、条件が同じ文どうしを組にする。日本語だけにある、名前ごとに分けて書いた文からは、
//    名前の日本語(タイムレスジュエルの征服者・国、ジュエルのリングの大きさ)を取り出し、PoB のデータの英語の名前と組にする
//    (征服者: ModParser.lua の conquerorList と PassiveSpec.lua の表。国と名前の書き方: PoB のユニークの文。リング: PoB の data.jewelRadius)。
//    国の名前などは、公式データのモッドの英語と日本語の文(mods.json の text)からも、英語と日本語の組を取り出す(こちらを先に使う)。
//    PoB が、ゲームで複数の行の文を1行で書く物(不可能な逃避)は、つないだ1行の形でも置き換える。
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

(function () {
  'use strict';
  if (window.__jbcInstalled) return;
  window.__jbcInstalled = true;

  // ---------------------------------------------------------------------------
  // broker worker の中で動く部分(この関数の文字列を worker に渡す。外の変数は使えない)
  // ---------------------------------------------------------------------------
  function workerMain(opts) {
    const ORIGIN = self.location.origin + '/';
    // どのゲームの PoB か('poe1'・'poe2')。公式データ(RePoE)の置き場所と、保存する対応表の名前を、ゲームごとに分ける
    const GAME = opts && opts.game === 'poe2' ? 'poe2' : 'poe1';
    const REPOE_REPO = GAME === 'poe2' ? 'repoe-fork/poe2' : 'repoe-fork/repoe-fork.github.io';
    const REPOE = 'https://raw.githubusercontent.com/' + REPOE_REPO + '/';
    const COMMIT_API = 'https://api.github.com/repos/' + REPOE_REPO + '/commits?path=data&per_page=1';
    const CHECK_HOURS = 24;      // RePoE の更新を確かめる間隔(MouseoverDetailViewer と同じ)
    const TABLE_VERSION = '10';  // 対応表の作り方を変えた時に上げる(保存してある古い対応表を作り直す)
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
Tip: Press Ctrl+D in the Items tab to disable the display of stat differences.	ヒント: 「Items」の画面で Ctrl+D キーを押すと、数値の変化を非表示にします。	装備の窓
Tip: Press Ctrl+D in the Items tab to enable the display of stat differences.	ヒント: 「Items」の画面で Ctrl+D キーを押すと、数値の変化を表示します。	装備の窓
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
Requires	要求:	装備の窓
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
# of Mania Stacks	マニアのスタック数	条件設定画面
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
Mania Stacks apply:	マニアのスタックの効果:	条件設定画面(説明)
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
Skill type-specific Stats	スキルの種類ごとのステータス	計算画面(小見出し)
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
Remove this imbued support.	この Imbued Support を外します。	Skills 画面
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
`;
    // <<UI_WORDS_END>>
    const UI_LUA = UI_WORDS.split('\n').filter((l) => l.includes('\t')).slice(1)
      .map((l) => l.split('\t').slice(0, 2).join('\t')).join('\n') + '\n';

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
for key, ja, slots in T:gmatch("([^\t\n]+)\t([^\t\n]+)\t([^\n]*)") do
  -- 複数の行の文は、行の区切りを \1 にして表に入れてある
  if key:find("\1", 1, true) then key = key:gsub("\1", "\n"); ja = ja:gsub("\1", "\n") end
  -- \2 は、何も表示しない行(日本語では、ほかの行にまとめて書いてある行)
  if ja == "\2" then ja = "" end
  tmpl[key] = { ja, slots }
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
local ui, uiPats, alias = {}, {}, {}
for en, ja in U:gmatch("([^\t\n]+)\t([^\n]*)") do
  en = en:gsub("\\n", "\n")
  ja = ja:gsub("\\n", "\n")
  -- 「\x60」はバッククォート(このスクリプトの中にそのまま書けないため、表ではこの4文字で書く)
  en = en:gsub("\\x60", string.char(96))
  ja = ja:gsub("\\x60", string.char(96))
  if en:find("{%*?}") then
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
local affix = { fp = {}, fs = {}, ip = {}, is = {} }
for g, en, ja in A:gmatch("(%a%a)\t([^\t\n]+)\t([^\n]+)") do local t = affix[g]; if t and not t[en] then t[en] = ja end end
local flav = {}
for en, ja in F:gmatch("([^\t\n]+)\t([^\n]*)") do flav[en] = ja end
local bases = {}
for en in B:gmatch("([^\n]+)") do bases[en] = true end
N, T, U, A, F, B, K = nil, nil, nil, nil, nil, nil, nil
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
-- マジックアイテムの名前(例: 「Wide Divine Life Flask of Allaying」)を、公式データの接頭・接尾の名前とベースの名前で組み立てる。
-- 並べ方(接尾 → 接頭 → ベース)は、ゲームの日本語の画面では確かめていない(違う時は MAGIC_SUFFIX_FIRST を false にする)。
local MAGIC_SUFFIX_FIRST = true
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
      local g = base:find("Flask", 1, true) and "f" or "i"
      local pj = p and affix[g .. "p"][p]
      local sj = sf and affix[g .. "s"][sf]
      if (not p or pj) and (not sf or sj) then
        if MAGIC_SUFFIX_FIRST then return (sj or "") .. (pj or "") .. names[base] end
        return (pj or "") .. (sj or "") .. names[base]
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
  if not num then return nil end
  local label, tail = rest:match("^(.-)( %([%+%-]?[%d.,]+%%%))$")
  if not label then label, tail = rest, "" end
  local j = word(label)
  if j and j ~= "" then return num .. " " .. j .. tail end
  return nil
end
-- 文の中に名前や数値が入る物
local pats = {
  { "^Equipping this item in (.+) will give you:$", function(a) local j = word(a); return j and ("この装備を" .. j .. "に装着した場合:") end },
  { "^Removing this item from (.+) will give you:$", function(a) local j = word(a); return j and (j .. "からこの装備を外した場合:") end },
  { "^Anointing nothing will give you:$", function() return "アノイントを外した場合:" end },
  { "^Anointing (.+) changes nothing because this node is already allocated on the tree%.$", function(a) local j = names[a]; return j and (j .. "はツリーで割り当て済みのため、アノイントしても変化はありません。") end },
  { "^Anointing (.+) changes nothing because this node is already anointed%.$", function(a) local j = names[a]; return j and (j .. "はアノイント済みのため、変化はありません。") end },
  { "^Anointing (.+) will give you:$", function(a) local j = names[a]; return j and (j .. "をアノイントした場合:") end },
  { "^Allocating (.+) will give you:$", function(a) local j = names[a]; return j and (j .. "を割り当てた場合:") end },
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
  { "^Current build:  (.+)$", function(a) return "現在のビルド:  " .. a end },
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
local function fill(t, vals)
  local byIdx, i = {}, 0
  for slot in t[2]:gmatch("[^,]+") do i = i + 1; if slot ~= "L" then byIdx[slot] = vals[i] end end
  return (t[1]:gsub("{(%d+):([^}]*)}", function(idx, fmt)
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
  if t then return fill(t, vals) end
  if keyS and keyS ~= key then
    t = tbl[keyS]
    if t then return fill(t, valsS) end
  end
  return nil
end
-- 小文字の英語の名前 → 日本語の名前(名前が入る効果の文と、検索で使う)
local namesL = {}
for en, ja in pairs(names) do local k = en:lower(); if not namesL[k] then namesL[k] = ja end end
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
      namedList[#namedList + 1] = { pat = "^" .. p .. "$", kinds = kinds, t = t, len = #key }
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
  slotNames = { K = {}, W = {}, R = {}, en = { K = {}, W = {}, R = {} } }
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
  fromNamed = function(s)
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
            v = namesL[v]
            if not v then ok = false; break end
          else
            -- K・W・R の名前(征服者の名前は、頭に付く言葉(例: 「High Templar」)を除いた名前でも引く)。
            -- P・M など、名前の組が無い種類は、文を英語のままにする
            ensureSlots()
            local t = slotNames[kd]
            v = type(t) == "table" and kd ~= "en" and (t[v] or (kd == "K" and t[v:match("(%S+)$") or ""])) or nil
            if not v then ok = false; break end
          end
          vals[i] = v
        end
        if ok then return fill(e.t, vals) end
      end
    end
    return nil
  end
end
local function plain(s)
  local lead, core, trail = s:match("^(%s*)(.-)(%s*)$")
  if core == "" then return s end
  local r = word(core)
  if r then return lead .. r .. trail end
  r = flav[core]
  if r then return lead .. r .. trail end
  r = colonLabel(core)
  if r then return lead .. r .. trail end
  if core:find(", ", 1, true) then
    local parts, ok = {}, true
    for p in (core .. ", "):gmatch("(.-), ") do
      local q = names[p]
      if q then parts[#parts + 1] = q else ok = false; break end
    end
    if ok then return lead .. table.concat(parts, ", ") .. trail end
    -- レアアイテムの「名前, ベース」: 前半の名前は公式データに無いので英語のまま、ベースだけを日本語にする
    local a, b = core:match("^([^,]+), ([^,]+)$")
    if a and bases[b] then return lead .. a .. ", " .. names[b] .. trail end
  end
  r = magicName(core)
  if r then return lead .. r .. trail end
  r = fromTmpl(tmpl, core)
  if r then return lead .. r .. trail end
  r = fromNamed(core:lower())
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
      if q and q ~= "" then hit = hit + 1 else q = nil end
      parts2[#parts2 + 1] = q or p
    end
    if hit >= 1 and hit * 2 >= n then return lead .. table.concat(parts2, ", ") .. trail end
  end
  return s
end
-- 検索: PoB は英語の文を小文字にして比べるので、小文字の英語から日本語を引く表も作り、日本語で探した時は日本語の文とも比べる
local uiL, tmplL = {}, {}
for en, ja in pairs(ui) do local k = en:lower(); if ja ~= "" and not uiL[k] then uiL[k] = ja end end
for key, t in pairs(tmpl) do local k = key:lower(); if not tmplL[k] then tmplL[k] = t end end
local function trLowerLine(s)
  local r = namesL[s] or uiL[s]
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
    local j = ui[core]
    if j then return pre .. lead .. j .. trail end
    return text
  end
  local c = cache[text]
  if c then return c end
  if nsJa and #text > #NS_EN and text:sub(-#NS_EN) == NS_EN then
    local res = tr(text:sub(1, -#NS_EN - 1)) .. nsJa
    cache[text] = res
    return res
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
  -- 行の頭に字下げ(空白・タブ)がある文は、字下げを除いて日本語を引く
  if res == text then
    local lead, core = text:match("^([ \t]+)(%S.*)$")
    if lead then
      local j = tr(core)
      if j ~= core then res = lead .. j end
    end
  end
  cache[text] = res
  return res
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
  SetWindowTitle = function(t, ...)
    jbcTitle = tostring(t or "")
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
JBC_WrapJa = function(str, height, width)
  if type(str) ~= "string" or str == "" then return nil end
  local key = str .. "\0" .. tostring(height) .. "\0" .. tostring(width)
  local c = wrapCache[key]
  if c ~= nil then return c or nil end
  -- 行の頭の字下げ(PoB の文の中のタブ)は、表で引く前に除く
  local s0 = str:gsub("\n[ \t]+", "\n")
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
        if JBC_NO_START[ch] then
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
    for _, g in ipairs({ "ip", "fp" }) do for en, ja in pairs(affix[g]) do if not rev.affP[ja] then rev.affP[ja] = en end end end
    for _, g in ipairs({ "is", "fs" }) do for en, ja in pairs(affix[g]) do if not rev.affS[ja] then rev.affS[ja] = en end end end
    for _, ja in pairs(flav) do if ja ~= "" then rev.flav[ja] = true end end
    if main.uniqueDB and main.uniqueDB.list then
      for _, it in pairs(main.uniqueDB.list) do if it.title then rev.uniq[it.title] = true end end
    end
    for key, t in pairs(tmpl) do
      local ja = t[1]
      if ja ~= "" and not ja:find("\n", 1, true) then
        local slots = {}
        for s in t[2]:gmatch("[^,]+") do slots[#slots + 1] = s end
        local kinds = namedKinds[key]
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
            list[#list + 1] = { en = key, slots = slots, src = src, lines = select(2, key:gsub("\n", "")) + 1 }
          end
        end
      end
    end
    -- 日本語で1行にまとめてある効果は、英語の行の多い形を先に試す
    for _, list in pairs(rev.tmpl) do
      if #list > 1 then table.sort(list, function(x, y) return x.lines > y.lines end) end
    end
    -- 名前が入る文は、長い形(ほかの形を含む形)を先に試す
    table.sort(rev.named, function(x, y) return #x.pat > #y.pat end)
  end
  -- 効果の文を英語にする(英語の行の一覧を返す。読めない時は nil)。PoB で読める形を先に選ぶ
  local function convMod(line)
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
          if f then
            out[#out + 1] = f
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

    // RePoE の文の中の [記号|表示] と [表示] を、表示の文字だけにする
    const strip = (s) => String(s).replace(/\[([^\]|]*)\|([^\]]*)\]/g, '$2').replace(/\[([^\]|]*)\]/g, '$1');

    async function buildTables(ref) {
      const base = REPOE + ref + '/data';
      // 取ってきたファイルの数を、起動中の帯に知らせる
      let fetched = 0;
      const FILE_COUNT = 21;
      const get = async (p) => {
        const r = await origFetch(base + p);
        if (!r.ok) throw new Error(p + ' ' + r.status);
        const j = await r.json();
        fetched += 1;
        say({ step: 'repoe', done: fetched, total: FILE_COUNT });
        return j;
      };
      // 日本語のデータ。POE2 は、公式の日本語が出るまで無いので、無い時は空にする(ゲームの言葉は英語のまま、PoB の言葉だけ日本語にする。
      // 公式の日本語が RePoE に入ると、24時間ごとの更新の確かめで作り直されて、ゲームの言葉も日本語になる)。
      // POE2 の日本語の置き場所は、POE1 と同じ「/Japanese/」の形と見込んでいる(データが出たら確かめる)
      const getJa = (p, empty) => (GAME === 'poe2'
        ? get('/Japanese' + p).catch(() => { fetched += 1; say({ step: 'repoe', done: fetched, total: FILE_COUNT }); return empty; })
        : get('/Japanese' + p));
      // ファイルの名前がゲームで違う物(効果の文とジェム)
      const P = GAME === 'poe2'
        ? { st: '/stat_translations/stat_descriptions.json', ps: '/stat_translations/passive_skill_stat_descriptions.json', pa: '/stat_translations/passive_skill_aura_stat_descriptions.json', gm: '/skill_gems.json' }
        : { st: '/stat_translations.json', ps: '/stat_translations/passive_skill.json', pa: '/stat_translations/passive_skill_aura.json', gm: '/gems.json' };
      const [stE, stJ, psE, psJ, paE, paJ, biE, biJ, gmE, gmJ, trE, trJ, icE, icJ, chE, chJ, unJ, moE, moJ, flE, flJ] = await Promise.all([
        get(P.st), getJa(P.st, []),
        get(P.ps), getJa(P.ps, []),
        get(P.pa), getJa(P.pa, []),
        get('/base_items.json'), getJa('/base_items.json', {}),
        get(P.gm), getJa(P.gm, {}),
        get('/passive_skill_trees/Default.json'), getJa('/passive_skill_trees/Default.json', {}),
        get('/item_classes.json'), getJa('/item_classes.json', {}),
        get('/characters.json'), getJa('/characters.json', []),
        getJa('/uniques.json', {}),
        get('/mods.json'), getJa('/mods.json', {}),
        get('/flavour.json'), getJa('/flavour.json', {})]);
      say({ step: 'building' });

      // 名前(ユニーク・ベースアイテム・アイテムの種類・ジェム・パッシブ・クラス。アセンダンシーはパッシブの名前に入っている)
      const names = new Map();
      const addName = (e, j) => {
        if (typeof e !== 'string' || typeof j !== 'string') return;
        e = strip(e).trim();
        j = strip(j).trim();
        if (!e || !j || e === j || /[\t\n]/.test(e + j)) return;
        if (!names.has(e)) names.set(e, j);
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

      // 効果の文の形(英語の文の数字を # にした物 → 日本語の形。{番号:形} に値を入れる)
      const tmpl = new Map();
      // 複数の行の文は、行の区切りを \u0001 にして表に入れる(Lua の側で行の区切りに戻す)
      const NL = '\u0001';
      // 何も表示しない行(日本語では、ほかの行にまとめて書いてある行)は、日本語の所を \u0002 にして表に入れる
      const EMPTY = '\u0002';
      // 数値ではなく、名前(ノード・ジェムの名前など)が入る所の index_handlers。例: アノイントの「Allocates {0}」の {0} は passive_hash
      const NAME_HANDLERS = new Set(['passive_hash', 'display_indexable_support', 'display_indexable_skill', 'display_indexable_non_active_support',
        'pelagic_pearl_slot', 'alternate_tree_version_name', 'alternate_tree_version_keystone', 'passive_jewel_radius', 'minion_doubling_type',
        'mod_value_to_item_class', 'weapon_tree_unique_base_type_name', 'tree_expansion_jewel_passive']);
      // 名前が入る所のうち、公式データの日本語が名前ごとに別の文になっている物(英語の名前との組は、PoB のデータから作る)。
      // K: タイムレスジュエルの征服者の名前、W: タイムレスジュエルの国の名前、R: ジュエルのリングの大きさ。
      // P: ペラジックパールの装備の場所、M: ミニオンの種類(英語の名前との組を作れるデータが無いので、文を英語のままにする。
      // 名前の表の言葉を入れると、公式の日本語と違う言葉になるため。例: 公式は「ブーツにソケットされた」、名前の表の Boots は「靴」)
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
        let kinds = '';
        const key = es.replace(/\{(\d+)\}|[+-]?\d+(?:\.\d+)?/g, (m, idx) => {
          if (idx !== undefined) {
            if (fE[+idx] === 'ignore') return '';
            slots.push(idx);
            kinds += slotKindOf(ih ? ih[+idx] : null);
            return '#';
          }
          slots.push('L');
          kinds += 'V';
          return '#';
        }).trim();
        return { key, slots, kinds };
      };
      const putTemplate = (es, js, fE, fJ, ih) => {
        const { key, slots, kinds } = keyOf(es, fE, ih);
        if (!key || tmpl.has(key)) return;
        const jt = js.replace(/\{(\d+)\}/g, (m, idx) => (fJ[+idx] === 'ignore' ? '' : '{' + idx + ':' + (fJ[+idx] || '#') + '}'));
        if (!jt.trim()) return;
        tmpl.set(key, jt + '\t' + slots.join(','));
        if (/[^V]/.test(kinds) && /[A-Za-z]/.test(key)) named.set(key, kinds);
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
      const addPair = (ev, jv, letters) => {
        if (!ev || !jv || typeof ev.string !== 'string' || typeof jv.string !== 'string') return;
        const es = strip(ev.string).replace(/\r/g, '');
        const js = strip(jv.string).replace(/\r/g, '');
        if (/\t/.test(es + js)) return;
        if (letters && !/[A-Za-z]/.test(es.replace(/\{\d+\}/g, ''))) return;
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
        multiAll.push(el);
        if (el.length !== jl.length) {
          multiLater.push({ el, js: jl.join(''), fE, fJ, ih });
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
            e.English.forEach((ev, i) => addPair(ev, ja[i], false));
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
            addPair(ev, jv, true);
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
      addTemplates(psE, psJ);
      addTemplates(paE, paJ);
      addTemplates(stE, stJ);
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
      for (const el of multiAll) for (const l of new Set(el)) lineUse.set(l, (lineUse.get(l) || 0) + 1);
      for (const m of multiLater) {
        const jIds = [...slotIds(m.js)];
        const h = m.el.findIndex((l) => { const s = slotIds(l); return jIds.every((x) => s.has(x)); });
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
          if (lineUse.get(line) === 1) empties.push(line);
        });
        putTemplate(m.el[h], rest, m.fE, m.fJ, m.ih);
        for (const line of empties) putEmpty(line, m.fE);
        // 日本語の文に入っている英語の行(何も表示しない行)が、すぐ下に続く時は、つないだ1行の形も入れる。
        // PoB は、ゲームで複数の行の文を1行で書くことがあるため(例: 不可能な逃避の「Passive Skills in radius of 〇〇 can be allocated without being connected to your tree」)
        let last = h;
        while (last + 1 < m.el.length && empties.includes(m.el[last + 1])) last += 1;
        if (last > h) putTemplate(m.el.slice(h, last + 1).join(' '), rest, m.fE, m.fJ, m.ih);
      }

      // マジックアイテムの接頭・接尾の名前(鍵の頭 f: フラスコ、i: そのほか。p: 接頭、s: 接尾)
      const ITEM_DOMAINS = ['item', 'crafted', 'abyss_jewel', 'misc', 'affliction_jewel'];
      const affixes = new Map();
      for (const [id, m] of Object.entries(moE)) {
        const j = moJ[id];
        if (!m || !j || (m.generation_type !== 'prefix' && m.generation_type !== 'suffix')) continue;
        const g = m.domain === 'flask' ? 'f' : (ITEM_DOMAINS.includes(m.domain) ? 'i' : null);
        if (!g || typeof m.name !== 'string' || typeof j.name !== 'string') continue;
        const e = m.name.trim();
        const jn = j.name.trim();
        if (!e || !jn || e === jn || /[\t\n]/.test(e + jn)) continue;
        const k = g + (m.generation_type === 'prefix' ? 'p' : 's') + '\t' + e;
        if (!affixes.has(k)) affixes.set(k, jn);
      }
      // フレーバーテキスト(英語の行 → 日本語の行。日本語の行が少ない時は、余った英語の行を空にする。多い時は、最後の英語の行にまとめる)
      const flavour = new Map();
      for (const [id, en] of Object.entries(flE)) {
        const ja = flJ[id];
        if (typeof en !== 'string' || typeof ja !== 'string' || !ja.trim()) continue;
        const el = strip(en).split(/\r?\n/).map((s) => s.trim());
        const jl = strip(ja).split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        el.forEach((line, i) => {
          if (!line || /\t/.test(line) || flavour.has(line)) return;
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
        if (e && names.has(e)) baseSet.add(e);
      }

      const NT = [...names].map(([e, j]) => e + '\t' + j).join('\n') + '\n';
      const TT = [...tmpl].map(([k, v]) => k + '\t' + v).join('\n') + '\n';
      const AT = [...affixes].map(([k, v]) => k + '\t' + v).join('\n') + '\n';
      const FT = [...flavour].map(([k, v]) => k + '\t' + v).join('\n') + '\n';
      const BT = [...baseSet].join('\n') + '\n';
      const KT = [...named].map(([k, v]) => k + '\t' + v).join('\n') + '\n';
      const VT = [...slotRows.values()].join('\n') + '\n';
      const L = '==========';
      const block = (n, t) => 'local ' + n + ' = [' + L + '[\n' + t + ']' + L + ']\n';
      const tables = block('N', NT) + block('T', TT) + block('A', AT) + block('F', FT) + block('B', BT) + block('K', KT) + block('V', VT);
      return { tables, counts: { names: names.size, templates: tmpl.size, named: named.size, slotNames: slotRows.size, affixes: affixes.size, flavour: flavour.size, bases: baseSet.size, chars: tables.length } };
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
    async function latestSha() {
      const r = await origFetch(COMMIT_API, { headers: { Accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error('GitHub API ' + r.status);
      const list = await r.json();
      const sha = list && list[0] && list[0].sha;
      if (!/^[0-9a-f]{40}$/.test(sha || '')) throw new Error('no commit');
      return sha;
    }

    // 対応表を入れた Lua を返す(保存してある物を使い、24時間に1回だけ RePoE の更新を確かめる)
    async function getHook() {
      const cached = await readCache();
      const usable = !!(cached && cached.meta && cached.meta.tableVersion === TABLE_VERSION);
      const due = !usable || Date.now() - (cached.meta.checkedAt || 0) > CHECK_HOURS * 3600 * 1000;
      if (usable && !due) {
        say({ hook: 'cache', sha: cached.meta.sha });
        return makeHook(cached.tables);
      }
      let sha = null;
      try {
        sha = await latestSha();
      } catch (e) {
        say({ warn: 'update check: ' + e.message });
      }
      if (usable && (!sha || sha === cached.meta.sha)) {
        await writeMeta(Object.assign({}, cached.meta, { checkedAt: Date.now() }));
        say({ hook: 'cache (checked)', sha: cached.meta.sha });
        return makeHook(cached.tables);
      }
      try {
        const t0 = Date.now();
        say({ step: 'downloading', ref: sha || 'master' });
        const built = await buildTables(sha || 'master');
        await writeTables(built.tables);
        await writeMeta({ tableVersion: TABLE_VERSION, sha, checkedAt: Date.now(), builtAt: Date.now(), counts: built.counts });
        say({ hook: 'built', counts: built.counts, ms: Date.now() - t0 });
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
        ['local strippedLabel = StripEscapes(label)',
          'local strippedLabel = StripEscapes(label)\n\t\tif searchInfo.jbc and JBC_SearchValue then strippedLabel = JBC_SearchValue(strippedLabel) or strippedLabel end'],
        // POE2 の PoB(色を付ける時に、label をそのまま使う)
        ['SetDrawColor(1, 1, 0, 0.2)\n\t\tfor _, range in ipairs(searchInfo.ranges) do',
          'SetDrawColor(1, 1, 0, 0.2)\n\t\tif searchInfo.jbc and JBC_SearchValue then label = JBC_SearchValue(label) or label end\n\t\tfor _, range in ipairs(searchInfo.ranges) do'],
      ],
      // Items 画面: 一覧を「今の装備」の下に並べ、縦に回せる長さを、一番下の一覧の下までにする
      itemsTab: [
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
      ],
    };
    // マウスを乗せた時の窓: 左右に入らない時も、マウスを乗せた所に重ねない(2つの所を両方書き換えられる時だけ書き換える)
    const TIP_FLIP = /if ttX \+ ttW > viewPort\.x \+ viewPort\.width then\s+ttX = m_max\(viewPort\.x, x - 5 - ttW\)\s+if ttX \+ ttW > x then\s+ttY = ttY \+ h\s+end\s+end/;
    const TIP_SHIFT = /if columns > 1 and isHoverToolTip and totalDrawWidth \+ ttX >= viewPort\.x \+ viewPort\.width then\s+local newX = m_max\(viewPort\.x, viewPort\.x \+ viewPort\.width - totalDrawWidth\)/;
    // 窓を描き終わった所: 描いた場所を覚える(表示した装備の右クリックで使う)
    const TIP_END = /(\n\treturn ttW, ttH\r?\nend)/;
    const patchTooltip = (ot) => {
      if (!TIP_FLIP.test(ot) || !TIP_SHIFT.test(ot)) return ot;
      return ot.replace(TIP_FLIP, () => '-- (Japanese Build Checker) 左右は、列の数が決まった後で決める')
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
      { label: 'DropDownControl.lua', test: classFile('DropDownControl'), apply: (ot) => holdCursor(applyAll(ot, PATCHES.dropDown)) },
      { label: 'ItemsTab.lua', test: classFile('ItemsTab'), apply: (ot) => applyAll(ot, PATCHES.itemsTab) },
      { label: 'ListControl.lua', test: classFile('ListControl'), apply: (ot) => holdCursor(applyAll(ot, PATCHES.listControl)) },
      { label: 'Tooltip.lua', test: classFile('Tooltip'), apply: patchTooltip },
      { label: 'PassiveTreeView.lua', test: classFile('PassiveTreeView'), apply: (ot) => applyAll(ot, PATCHES.treeView) },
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
  const SCRIPT_VERSION = (typeof GM_info !== 'undefined' && GM_info && GM_info.script && GM_info.script.version) || '0.13.0';
  // 帯に表示する知らせ(どの利用者のビルドでも通じる言葉で書く)
  const BAR_NOTES = [
    'Web 版の PoB は、メモリを 2〜3GB 程度使用します。メモリを空ける時は、このタブを閉じてください。',
    'Web 版の PoB は、アプリ版の PoB と更新の時期が異なるため、ダメージなどの数値が一致しない場合があります。',
  ];
  // POE2 の画面でも動かすか(2026-12-03 ユーザーの指示で、Version 0.13.0 から動かす)。POE2 のゲームの言葉は、公式の日本語データが
  // RePoE(repoe-fork/poe2)に出るまで英語で表示する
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
    const src ='import ' + JSON.stringify(u) + ';\n(' + workerMain.toString() + ')(' + JSON.stringify({ early, scrollDefault, game: game || 'poe1' }) + ');\n';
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
  // pob.cool のボタンの列(Settings のボタンを持つ列)の位置
  const toolColumn = () => {
    const b = [...document.querySelectorAll('button')].find((x) => (x.getAttribute('aria-label') || x.getAttribute('title') || '') === 'Settings');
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
