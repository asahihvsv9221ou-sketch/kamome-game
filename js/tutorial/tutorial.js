"use strict";
/* ===== チュートリアル =====
   実盤面の上に重ねて順に案内する。対戦状態（G）には触れないので、
   途中の対戦から開いても、終わればそのまま戻れる。表示中はフェーズの
   重ね画面（配布・抽選など）を出さず、終了後にその画面へ戻る。
   初回（保存がない状態で開いたとき）だけ自動で始め、終わる／
   スキップしたら見たことにして次からは出さない。メニューからはいつでも */
var tutorial=null;
var TUTORIAL_SEEN_KEY="loto-card-tutorial-seen-v1";
function tutorialSeen(){
  try{return localStorage.getItem(TUTORIAL_SEEN_KEY)==="1";}
  catch(e){return false;}
}
function markTutorialSeen(){
  try{localStorage.setItem(TUTORIAL_SEEN_KEY,"1");}catch(e){}
}
function tutorialSteps(){
  var kegs=[[42,"先攻","first"],[7,"後攻","second"],[18,"先攻","first"],
    [63,"後攻","second"],[29,"残り","left"]].map(function(k){
      return '<div class="tut-keg">'+kegSVG(k[0])+
        '<span class="tut-owner '+k[2]+'">'+k[1]+"</span></div>";
    }).join("");
  var rowCells=[4,18,27,35,42].map(function(n){
    return '<span class="tut-cell">'+n+"</span>";
  }).join("");
  return [
    {target:"race",pos:"bottom",
     title:"全"+CFG.maxRounds+"ラウンド、多く稼いだ方の勝ち",
     body:CFG.maxRounds+"ラウンド終了時の<b>所持金</b>で勝敗が決まります。"+
       "<b>中央のお金メーター</b>で自分と相手の金額を確認できます。",
     visual:'<div class="tut-facts"><span>完全一致 +'+rub(CFG.exactScore)+
       '</span><span>列完成 +'+rub(CFG.rowScore)+
       '</span><span>同額なら延長</span></div>'},
    {target:"cards",pos:"top",title:"あなたのカード",
     body:"画面下半分が<b>手札</b>です。横5マスがすべて埋まると<b>列完成</b>。"+
       "カードの<b>「効果」</b>から発動条件を確認できます。"+
       "<b>段階</b>はN＜R＜SR＜SSRの順に強く、出現しにくくなります。",
     visual:'<div class="tut-facts"><span>列＝横5マス</span>'+
       '<span>段階 N＜R＜SR＜SSR</span></div>'},
    {target:"center",pos:"bottom",title:"抽選とドラフト",
     body:"毎ラウンド駒を抽選し、サイコロで決まった順に交互に取ります。"+
       "自分に必要な駒だけでなく、<b>相手に渡したくない駒</b>も考えて選びましょう。"+
       "<b>「おすすめ」</b>は強い候補の目印です。"+
       "<b>「手札を見る」</b>で相手のカードも確認できます。",
     visual:'<div class="tut-kegs">'+kegs+"</div>"},
    {target:"enemy",pos:"bottom",title:"相手の予定を確認する",
     body:"駒を取り終えると、相手の<b>配置予定</b>と<b>獲得見込み</b>が表示されます。"+
       "相手が大きく稼ぐときは、<b>課税</b>で儲けを減らすか、"+
       "自分も稼いで対抗しましょう。"+
       "相手が残り駒を使う予定でも、大きく勝っているとき以外は"+
       "コペイカで先に取って予定を取り消せます。",
     visual:'<div class="tut-facts"><span>42→42 完全一致</span>'+
       '<span>列完成</span><span>合計見込み +'+rub(CFG.rowScore+CFG.exactScore)+
       '</span></div>'},
    {target:"controls",pos:"top",title:"駒を配置する",
     body:"駒を選んでマスをタップすると配置できます。配置方法は3種類です。<br>"+
       "完全一致：+"+rub(CFG.exactScore)+"<br>"+
       "一の位一致：<b>相手に課税</b> −"+rub(1)+"<br>"+
       "十の位一致：コペイカ+1<br>"+
       "使わない駒は<b>破棄</b>してコペイカに換えられます。"+
       "コペイカ"+CFG.focusRecommendCost+"枚の<b>「ヒント」</b>を使うと、"+
       "置けるマスに<b>置き場の印</b>が出ます。"+
       "<b>「見込み」</b>で収入を確認し、配置を決めたら<b>「決定」</b>を押しましょう。",
     visual:'<div class="tut-match">'+
       '<div><span class="legend-chip match-exact">42</span>'+
       '<span class="tut-match-label">完全一致</span>'+
       '<span class="tut-match-sub">+'+rub(CFG.exactScore)+'</span></div>'+
       '<div><span class="legend-chip match-ones">32</span>'+
       '<span class="tut-match-label">一の位一致</span>'+
       '<span class="tut-match-sub">相手に課税 −'+rub(1)+'</span></div>'+
       '<div><span class="legend-chip match-tens">47</span>'+
       '<span class="tut-match-label">十の位一致</span>'+
       '<span class="tut-match-sub">コペイカ'+focusPizzaHTML(CFG.focusMax,{mini:true,after:true})+'+1</span></div>'+
       '<div><span class="legend-chip match-none">35</span>'+
       '<span class="tut-match-label">配置不可</span>'+
       '<span class="tut-match-sub">破棄する</span></div></div>'},
    {target:"cards",pos:"top",title:"列完成・役・ミニ役",
     body:"横5マスが埋まると<b>"+rub(CFG.rowScore)+"</b>を獲得し、そのカードは終了。"+
       "ラウンド終了時に新しいカードを<b>補充</b>します。"+
       "<b>役</b>は列完成時に数字の並びに応じて加算されるボーナス。"+
       "<b>ミニ役</b>は隣り合う3マスがそろうと発生します。"+
       "<b>「あと1」</b>の赤枠や<b>「◆」</b>を目印にしましょう。",
     visual:'<div class="tut-row">'+rowCells+
       '<span class="tut-banner">列完成 +'+rub(CFG.rowScore)+'</span></div>'+
       '<div class="tut-facts" style="margin-top:6px"><span>役＝列完成時の上乗せ</span>'+
       '<span>◆ミニ役 +'+rub(CFG.miniRoleScore)+'</span></div>'},
    {target:"focus",pos:"bottom",title:"コペイカの使い道",
     body:"<b>コペイカ</b>は破棄や十の位一致などで獲得できる資源です。"+
       "コペイカバーから以下の機能を使えます。"+
       "残り駒が相手の予定に入っていても、<b>"+rub(CFG.comebackGap)+
       "以上勝っているとき以外</b>は先に取れて、相手の予定は取り消しに"+
       "なります（相手はコペイカを消費しません）。",
     visual:'<div class="tut-opts"><div class="tut-opt"><b>'+
       focusPizzaHTML(CFG.focusRecommendCost)+CFG.focusRecommendCost+
       '枚</b>置き場のヒント</div><div class="tut-opt"><b>'+
       focusPizzaHTML(CFG.focusShieldCost)+CFG.focusShieldCost+"枚</b>課税 −"+
       rub(CFG.focusShieldValue)+'</div><div class="tut-opt"><b>'+
       focusPizzaHTML(CFG.focusCost)+CFG.focusCost+
       '枚</b>残り駒を取る</div><div class="tut-opt"><b>'+
       focusPizzaHTML(CFG.focusWildCost)+CFG.focusWildCost+
       '枚</b>駒の強制割当</div></div>'},
    {target:"controls",pos:"top",title:"アイテム",
     body:"開始時にランダムで1個、列完成時にもう1個獲得できます"+
       "（所持上限"+CFG.itemMax+"個）。<br>"+
       "<b>リロール</b>：未選択の駒を引き直す<br>"+
       "<b>トリック</b>：自分の駒と相手の駒をランダム交換<br>"+
       "<b>二重取り</b>：このターンの儲けと非課税が"+CFG.doubleRate+"倍<br>"+
       "アイテムは相手も所持・使用します。相手が使用すると<b>「相手の予定」</b>に表示されます。",
     visual:'<div class="tut-facts"><span>↻ リロール</span>'+
       '<span>⇄ トリック</span><span>×'+CFG.doubleRate+' 二重取り</span></div>'},
    {target:"race",pos:"bottom",title:"課税と逆転補正",
     body:"<b>課税</b>は相手の儲けから差し引く仕組みです。"+
       "お金メーターの<b>紫色の札</b>が課税、<b>緑色の表示</b>が非課税を示します。"+
       "非課税分は差し引かれません。"+
       "大きく負けている側には<b>逆転補正</b>が付き、サイコロの出目+1、"+
       "課税額の増加、強いカードの出現率上昇などの恩恵があります。"+
       "※細かいルールやカード一覧は、メニューの<b>「ルール」</b>から確認できます。",
     visual:'<div class="tut-facts"><span>紫＝課税</span><span>緑＝非課税</span>'+
       '<span style="white-space:normal">逆転補正＝出目+1・課税増加・強いカードが出やすい</span></div>'}
  ];
}
function tutorialHTML(){
  var steps=tutorialSteps();
  var i=Math.max(0,Math.min(steps.length-1,tutorial.step));
  var step=steps[i], last=i===steps.length-1;
  return '<div class="tutorial-layer" role="dialog" aria-modal="true" '+
    'aria-label="チュートリアル">'+
    '<div class="tutorial-spot" id="tutorialSpot" aria-hidden="true"></div>'+
    '<div class="tutorial-coach pos-'+step.pos+'" id="tutorialCoach">'+
    '<div class="tut-head"><span class="tut-count">'+(i+1)+" / "+steps.length+"</span>"+
    '<button class="tut-skip" data-act="tut-skip">スキップ</button></div>'+
    '<div class="tut-scroll"><div aria-live="polite">'+
    '<div class="tut-title">'+esc(step.title)+"</div>"+
    '<div class="tut-body">'+step.body+"</div></div>"+
    (step.visual?'<div class="tut-visual">'+step.visual+"</div>":"")+"</div>"+
    '<div class="tut-foot">'+
    (i>0?'<button class="btn tut-back" data-act="tut-back">戻る</button>'
        :'<span class="tut-spacer"></span>')+
    '<button class="btn primary tut-next" data-act="tut-next">'+
    (last?(tutorial.first?"始める":"対戦に戻る"):"次へ")+"</button>"+
    "</div></div></div>";
}
/* スポットライトを対象の場所へ合わせ、説明カードは対象に
   重ならない側の空きに置く。盤面が作り直されても描画のたびに
   測り直すので、対象がずれても追いつく。カードの高さは空きに
   収まるよう制限し、収まらない分はカード内スクロールにする
   （説明している場所が常に見える形を優先する） */
function positionTutorial(){
  if(!tutorial)return;
  var spot=document.getElementById("tutorialSpot");
  if(!spot)return;
  var coach=document.getElementById("tutorialCoach");
  var steps=tutorialSteps();
  var step=steps[Math.max(0,Math.min(steps.length-1,tutorial.step))];
  var board=document.getElementById("boardLayer");
  var target=board?board.querySelector('[data-tut="'+step.target+'"]'):null;
  if(!target&&step.target==="center")
    target=board?board.querySelector("#centerBand"):null;
  var rect=target?target.getBoundingClientRect():null;
  if(!rect||!rect.width){
    spot.style.left="8px";spot.style.top="8px";
    spot.style.width=Math.max(0,window.innerWidth-16)+"px";
    spot.style.height=Math.max(0,window.innerHeight-16)+"px";
    return;
  }
  var pad=6;
  var left=Math.max(2,rect.left-pad), top=Math.max(2,rect.top-pad);
  var right=Math.min(window.innerWidth-2,rect.right+pad);
  var bottom=Math.min(window.innerHeight-2,rect.bottom+pad);
  spot.style.left=left+"px";spot.style.top=top+"px";
  spot.style.width=Math.max(0,right-left)+"px";
  spot.style.height=Math.max(0,bottom-top)+"px";
  if(coach){
    /* 対象の上と下、空きが広い側に寄せ、高さはその空きまで。
       下側はスマホの下部バー分も空ける（--bottombar） */
    var vh=window.innerHeight;
    /* --bottombar は max()/env() を含む式なので、実寸を測る */
    var probe=document.createElement("div");
    probe.style.cssText="position:fixed;left:0;bottom:0;width:0;"+
      "height:var(--bottombar);visibility:hidden;pointer-events:none";
    document.body.appendChild(probe);
    var bottomBar=probe.offsetHeight||0;
    probe.remove();
    var spaceAbove=top-20;
    var spaceBelow=vh-bottom-20-bottomBar;
    /* 最低でもヘッダー・見出し・「戻る／次へ」が収まる高さにする
       （空きがそれより狭い画面では対象に少し重なっても、
       進むボタンが見えなくなる方を避ける） */
    if(spaceBelow>=spaceAbove){
      coach.style.top="auto";
      coach.style.bottom=(12+bottomBar)+"px";
      coach.style.maxHeight=Math.max(176,spaceBelow)+"px";
    }else{
      coach.style.bottom="auto";
      coach.style.top="12px";
      coach.style.maxHeight=Math.max(176,spaceAbove)+"px";
    }
  }
}
function startTutorial(first){
  tutorial={step:0,first:!!first,focusStep:-1};
  if(G)G.overlay=null;
  render();
}
function endTutorial(){
  var wasFirst=tutorial&&tutorial.first;
  tutorial=null;
  markTutorialSeen();
  render();
  /* 戻った画面の操作場所へフォーカスを返す（重ね画面がある間はしない） */
  var sel=wasFirst?'[data-act="draw-start"],[data-act="open-menu"]'
    :(G&&!G.overlay&&!G.over&&
      ["player","enemy","resolve","roundStart"].indexOf(G.phase)>=0
      ?'[data-act="open-menu"]':null);
  if(sel){
    var el=document.querySelector(sel);
    if(el&&el.focus)el.focus({preventScroll:true});
  }
}
function tutorialNext(){
  if(!tutorial)return;
  if(tutorial.step>=tutorialSteps().length-1){endTutorial();return;}
  tutorial.step++;
  render();
}
function tutorialBack(){
  if(!tutorial||tutorial.step<=0)return;
  tutorial.step--;
  render();
}

/* ===== 実践チュートリアル（ストーリー仕立て・固定シナリオ） =====
   「はじめから」を選ぶと、説明を読むだけの旧チュートリアルでは
   なく、固定シナリオの対戦を実際に操作しながら学ぶこちらが
   始まる。導入には旅の場面（会話画面）が入り、その後ろに
   今の入り方がつながる。話者は「女」（名乗りはしない）。進行は:
     R1 駒選び・完全一致・破棄でコペイカ獲得
     R2 相手の予定・見込み・十の位一致・一の位一致（課税）
     R3 コペイカでヒント購入・列完成
     R4 アイテムの使い方を説明してアイテムを渡す
     R4〜R9 固定シナリオを外し、通常ルールで最後まで自由に遊ぶ
   9ラウンドの対戦が終わるとチュートリアル完了になり、ステージ1
   はクリア済みになって次のステージへ進む。スキップしたときだけ、
   ステージ1の通常対戦が始まる。
   固定値: あなたの完成対象は上段 [12, 25, 37, 58, 69]、
   抽選は R1: 12, 73, 34, 91, 71／R2: 21, 77, 11, 66, 89／
   R3: 58, 79, 14, 82, 90（R4 は通常どおり抽選）。
   盤面はプレイヤー・相手とも全マス固定で、各駒の置ける場所が
   指定の1か所だけ（73 は本当にどこにも置けない）になるよう
   数字を組んである:
     12→12のマスだけ／73→置けるマスなし（破棄）／
     21→25だけ（十の位）／77→37だけ（一の位）／
     58→58だけ／79→69だけ（一の位）
   R1 の破棄を教える場面（2回目の駒選び）では、その時点で
   残っている駒（73・91・71）がどれもあなたの盤面に置けない
   ようにしてある（91・71 は十の位 9・7 と一の位 1 の組み合わせで、
   あなたの盤面には十の位 7・9 のマスも一の位 1・3 のマスも
   ない）。どれを取っても破棄になるので、73 を取る指示が
   不自然にならない（v0.39.0）
   シナリオ外の操作（違う駒を取る・違うマスに置く・コペイカの
   別の使い道など）は、案内文を出して受け付けない形で誘導する。
   案内フェーズ（R1〜R3）は、案内の文章が出ている間は自動で次へ
   進まない（相手の番・効果発生・抽選の確定は「次へ」を押すまで
   待つ。相手の駒選びだけは止めず、選ばれてから一度だけ知らせる）。
   R4 以降は通常対戦と同じ自動進行で、案内もアイテムの使い方
   以外は出さない。
   案内文は1文字ずつタイプ表示し、出切るまで「次へ」は出さない。
   「次へ」を出すのは、押さないと進まない場面（待ちがある時と、
   読むだけの説明）だけ。画面の操作を促す場面では出さず、タイプ
   表示が終われば案内は畳まれ、促された操作そのもので次へ進む。
   ルール自体は通常対戦と同じで、セーブのキー・構造・版番号は
   変えない（G.tut は保存対象に含めないので、途中で離れると
   通常のステージ1対戦として復元される） */
var TUT_DRAWS={1:[12,73,34,91,71],2:[21,77,11,66,89],3:[58,79,14,57,90]};
var TUT_PICKS={1:{player:[12,73],enemy:[34,91]},
               2:{player:[21,77],enemy:[11,89]},
               3:{player:[58,79],enemy:[14,57]}};
/* 置くべきマス（数字→数字）。73 は置けるマスがなく破棄が正解 */
var TUT_FILLS={12:12,21:25,77:37,58:58,79:69};
/* ===== マーシャのコメント台詞（v0.40.0・正式文） =====
   自由区間（R4〜R9）で時々出るコメントと、試合終了時の
   コメント。出す仕組みとは分離して、ここにデータとして置く。
   トリガーごとに配列を分けてある（汎用／あなたの良い手／
   マーシャの良い手／終盤／試合終了） */
var TUT_MASHA_FREE_LINES=[
  "ふうん、なかなか手早いじゃないの。あたしなんか、何をするにもぐずぐずしてしまうわ。",
  "どこへ置くかで、あとが違ってくるのね。人生だって、そういうものかもしれないわ。",
  "そんなに急がなくたっていいじゃないの。どうせ、先のことなんかわかりゃしないんですもの。",
  "あら、それを捨てるの？　まあ、いらないものをいつまでも持っていたって仕方がないわね。",
  "こういう時くらい、欲張ったっていいでしょう。遠慮したところで、誰かが代わりに幸せにしてくれるわけじゃないんですもの。"
];
/* あなたが良い手をした時（列完成・大きな儲けの時だけ出す） */
var TUT_MASHA_GOOD_LINES=[
  "まあ、見事なものね。あたしには、あんなふうにうまくやれそうもないわ。",
  "ずいぶん儲けたじゃないの。今日はあなたに運がついているのね。",
  "いいところへ置いたわね。そういう思い切りのよさは、あたしにはないわ。"
];
/* マーシャ側が良い手をした時 */
var TUT_MASHA_FOE_GOOD_LINES=[
  "あら、うまくいったわ。あたしにも、たまにはこんなことがあるのね。",
  "これで少しはましになったわ。……ええ、喜んでおきましょうよ。めったにないことですもの。"
];
/* 終盤（残り2ラウンドで1回目、残り1ラウンドで2回目） */
var TUT_MASHA_LATE_LINES=[
  "もうじきおしまいね。始まる前は長いと思っていたのに、過ぎてしまえば早いものだわ。",
  "最後までわからないものね。まあ、何事もそうでしょうけれど。"
];
var TUT_MASHA_END_LINES={
  win:[
    "あなたの勝ちね。おめでとう。今日はあたしの負け。仕方がないわ。",
    "負けるのは愉快じゃないけれど、あなたが勝ったんですもの。お祝いくらい言わなくちゃね。またいらっしゃい。"
  ],
  lose:[
    "あたしの勝ちね。ふふ、こんな日もあるものだわ。",
    "あなたも、なかなかやるじゃないの。でも勝負は勝負よ。今日はあたしの勝ち。"
  ],
  draw:"引き分けね。いい勝負だったわ。"
};
var TUT_PLAYER_ROWS=[[12,25,37,58,69],[4,30,45,64,85],[6,36,40,65,84]];
/* 相手の盤面も全マス固定で、相手の駒も置ける場所が1か所だけ
   （34→34／91→11（一の位）／11→11／89→89／57→57。14 は
   置けるマスがなく破棄になる）よう数字を組んである */
var TUT_ENEMY_ROWS=[[5,25,34,40,66],[3,11,28,43,89],[8,22,45,57,75]];
function tutColOf(n){return n===90?8:Math.floor(n/10);}
function tutFixedCard(def,rowNums){
  var rows=rowNums.map(function(list){
    var row=Array(9).fill(null);
    list.forEach(function(n){row[tutColOf(n)]={num:n,filled:false};});
    return row;
  });
  return {uid:++cardUidSeq,def:def,rows:rows,rowDone:[false,false,false]};
}
function tutOverwriteRows(card,rowNums){
  card.rows=rowNums.map(function(list){
    var row=Array(9).fill(null);
    list.forEach(function(n){row[tutColOf(n)]={num:n,filled:false};});
    return row;
  });
  /* ミニ役の並びはカードにキャッシュされる（miniTriples）ので、
     数字配置を差し替えたら捨てる。残すと旧配置のマスを指して
     描画時に落ちる */
  card._miniTriples=null;
  card.rowDone=[false,false,false];
}
/* 固定抽選: R1〜R3 の引く順がそのまま出るよう、袋（pool）の
   並びを組み替える。個数構成は変えないので poolCounts は不変 */
function tutArrangePool(){
  var seq=[];
  [1,2,3].forEach(function(r){
    TUT_DRAWS[r].forEach(function(n){seq.push(n);});});
  seq.forEach(function(n){
    var i=G.pool.indexOf(n);
    if(i>=0)G.pool.splice(i,1);
  });
  for(var k=seq.length-1;k>=0;k--)G.pool.push(seq[k]);
}
function startPracticalTutorial(){
  if(G&&G.bannerTimer)clearTimeout(G.bannerTimer);
  if(G&&G.logTimer)clearTimeout(G.logTimer);
  if(G&&G.dealTimer)clearTimeout(G.dealTimer);
  clearDrawTimer(); clearDraftTimer();
  classicStopAuto(); classicOpen=false;
  homeOpen=false; homeConfirm=false; homeOmikuji=false;
  homeShop=false; homeMakai=false;
  clearSave();
  if(!recommendOn)setRecommendOn(true); /* R3 のヒント購入に必要 */
  newGame(0);
  G.tut={nudge:null,nudgeRound:0,nudgePhase:"",
    pending:null,readText:null,gateText:null,passResolve:false,
    planSeen:false,
    typeFor:null,typeCount:0,typeDone:false,
    itemsGiven:false,rerollNoteDone:false,doubleNoteDone:false,
    freeText:null,endText:null,endShown:false,resultPhase:false,
    eventText:null,eventRound:0,rowsAtStart:null,
    lastFreeIdx:-1,lastGoodIdx:-1,lastFoeGoodIdx:-1};
  G.stageIntroPending=false;
  G.suppressBannerOnce=true; /* 初回バナーは案内バーと重ねない */
  /* あなたのカードは固定シナリオ用に差し替える（配布は挟まない）。
     効果は通常カード（列の商売）そのままで、ルールは変えない */
  var pDef=baseDefById("atk2")||CARD_DEFS[0];
  var pc=tutFixedCard(pDef,TUT_PLAYER_ROWS);
  G.player.cards=[pc];
  G.focusCardUid=pc.uid;
  G.dealCards=[];
  /* 相手のカードも数字だけ固定に差し替える。効果は通常カードに
     そろえ、毎ラウンド効果や妨害でシナリオが崩れないようにする */
  if(G.enemy.cards[0]){
    G.enemy.cards[0].def=pDef;
    tutOverwriteRows(G.enemy.cards[0],TUT_ENEMY_ROWS);
  }
  /* アイテムはシナリオ外の操作になるので持たせない */
  G.player.items=[]; G.enemy.items=[];
  G.log=G.log.filter(function(l){
    return l.text.indexOf("アイテム")!==0&&
      l.text.indexOf("相手専用カード")!==0;});
  G.events=G.events.filter(function(l){return l.text.indexOf("アイテム")!==0;});
  tutArrangePool();
  G.busy=false; G.dealStage=null;
  startRound();
  /* 導入として、まず旅の場面（会話）を出す。湖畔の場面の後に
     家の中の場面（ロトを知る場面）が続き、読み終えるか
     「会話をとばす」と、抽選の案内から実践が始まる */
  tutStory={line:0,scene:0,typeFor:-1,typeCount:0,typeDone:false};
  render();
}
/* スキップ／完了: 完了したらステージ1はチュートリアルで
   終わったものとしてクリア済みにし、次のステージへ進む。
   スキップしたときだけ、ステージ1の通常対戦が始まる */
function exitPracticalTutorial(done){
  if(!G||!G.tut)return;
  G.tut=null;
  tutStory=null;
  markTutorialSeen();
  if(done){
    /* クリア状態の付け方は既存の進行データ（clearedStageCount）の
       範囲で。キーの名前・構造は変えない */
    if(clearedStageCount<1){
      clearedStageCount=1;
      saveStageProgress();
    }
    startStageGame(Math.min(clearedStageCount,STAGES.length-1));
    return;
  }
  /* ステージ1の通常対戦へ。開始時のステージ紹介が本番の合図になる */
  startStageGame(0);
}
function finishPracticalTutorial(){
  exitPracticalTutorial(true);
}
/* 試合終了時のコメント（v0.39.0）。チュートリアル中の対戦が
   終わったら、チュートリアル完了へ進む前に、勝敗に応じた
   コメントを1回だけ出す。「次へ」（gate）で、通常対戦と同じ
   勝敗リザルト画面へ進む（v0.42.0）。
   台詞は TUT_MASHA_END_LINES（データ分離。後で差し替え可能）。
   コメントを出したら true を返し、呼び出し側はここで止まる */
function tutEndIntercept(){
  if(!G||!G.tut||G.tut.endShown)return false;
  G.tut.endShown=true;
  /* 勝敗別の台詞は複数あるので、その中から1つ選ぶ（v0.40.0） */
  var endPool=TUT_MASHA_END_LINES[
    G.winner==="player"?"win":G.winner==="enemy"?"lose":"draw"];
  G.tut.endText=Array.isArray(endPool)
    ?endPool[Math.floor(Math.random()*endPool.length)]:endPool;
  G.tut.pending=function(){
    if(G&&G.tut)tutShowResult();};
  G.phase="over"; G.showResult=false; G.busy=false;
  render();
  return true;
}
/* 終了コメントを読み終えたら、通常対戦と同じ勝敗リザルトを
   出す（v0.42.0）。ステージ1クリア扱いと次のステージへの
   移行は、リザルト画面のボタン側で行う */
function tutShowResult(){
  if(!G||!G.tut)return;
  G.tut.endText=null;
  G.tut.resultPhase=true;
  G.phase="over"; G.showResult=true; G.busy=false;
  render();
}
/* リザルト画面から「次のステージへ」以外（再戦・ホーム等）で
   離れるときの後片付け。完了の印とステージ1クリア扱いだけ
   済ませて、行き先は押されたボタンの通常の動きに任せる */
function tutFinalizeResult(){
  if(!G||!G.tut)return;
  G.tut=null;
  tutStory=null;
  markTutorialSeen();
  if(clearedStageCount<1){
    clearedStageCount=1;
    saveStageProgress();
  }
}
/* シナリオ外の操作への案内。フェーズが変わるまでの間だけ
   コーチ文の代わりに出す */
function tutNudge(msg){
  if(!G||!G.tut)return;
  G.tut.nudge=msg; G.tut.nudgeRound=G.round; G.tut.nudgePhase=G.phase;
  G.tut.readText=null; /* 新しい案内は必ず表示する */
  render();
}
function tutClearNudge(){
  if(G&&G.tut)G.tut.nudge=null;
}
/* その駒について、割り当て済みかどうか */
function tutAssigned(val){
  var idx=G.roundDraws.indexOf(val);
  if(idx<0)return false;
  if(G.choice&&G.choice.pieces[idx])return true;
  /* 「決定」直後の確定演出中は choice が空に戻っているので、
     表示用に残してある割り当てでも判定する（案内文が最初の
     文に戻ってしまわないように） */
  return !!(G.displayAssignments&&G.displayAssignments[idx]);
}
/* 案内フェーズかどうか（R1〜R3）。この間だけ、進行は「次へ」
   待ちで止まる。R4 以降は通常対戦と同じ自動進行になる */
function tutGuided(){
  return !!(typeof G!=="undefined"&&G&&G.tut&&G.round<=3);
}
/* コーチ文（女）。1回3行程度に収める。状態から毎回組み立てる。
   見れば分かること（引いた駒の列挙など）は言わない */
function tutCoachText(){
  if(!G||!G.tut)return "";
  var t=G.tut;
  /* 試合終了時のマーシャのコメントが最優先 */
  if(t.endText)return t.endText;
  if(t.nudge&&t.nudgeRound===G.round&&t.nudgePhase===G.phase)
    return t.nudge;
  if(t.pending&&t.gateText)return t.gateText;
  var r=G.round, ph=G.phase;
  if(r>=4){
    /* 成功イベントへのマーシャのコメント（v0.40.0）。結果表示
       （解決・補充）の間だけ出す。台詞は TUT_MASHA_GOOD_LINES／
       TUT_MASHA_FOE_GOOD_LINES（データ分離） */
    if(t.eventText&&t.eventText.round===r&&
       (ph==="resolve"||ph==="refill"))
      return t.eventText.text;
    /* 自由区間のマーシャのコメント。あなたの番の初めに出し、
       何か割り当てるまでの間だけ表示する。汎用は
       TUT_MASHA_FREE_LINES、終盤は TUT_MASHA_LATE_LINES */
    if(t.freeText&&t.freeText.round===r&&ph==="player"&&
       !(G.choice&&G.choice.order&&G.choice.order.length))
      return t.freeText.text;
    /* R4 以降は通常ルールで自由に遊ぶ。案内はアイテムの使い方
       だけ、使う場面で1回ずつ出す */
    if(ph==="draft"&&!t.rerollNoteDone&&
       currentDraftPicker()==="player"&&
       actorHasItem(G.player,"reroll"))
      return "「リロール」は、駒を選ぶ番に、場の駒を1個引き直せるアイテムです。下の「リロール」ボタンから使えますよ。";
    if(ph==="player"&&!t.doubleNoteDone&&
       actorHasItem(G.player,"double"))
      return "「二重取り」は、手元の「アイテム」ボタンから使います。このターンの儲けと非課税が1.5倍になるんです。トリック、つまり駒の交換も、同じボタンからできますよ。";
    return "";
  }
  if(ph==="draw"){
    if(G.drawAnim==="revealed")
      return "さあ、次はサイコロね。「次へ」を押して先へ進みましょう。";
    if(r===1)return "さあ、実際に駒を動かして覚えていきましょう。まずは袋から5個、引いてごらんなさい。";
    return "ラウンド"+r+"ね。袋から駒を5個引きましょう。";
  }
  if(ph==="turnbanner")
    return "ラウンド"+r+"が始まります。画面を押して先へ進みましょう。";
  if(ph==="dice")
    return "サイコロで駒を選ぶ順番を決めるんです。大きい目を出した方が、先に選べますよ。";
  if(ph==="draft"){
    var d=G.draft;
    if(d&&d.complete)return "駒は選び終わりましたね。「ターンへ」を押してくださいな。";
    var picker=currentDraftPicker();
    /* 相手が選んでいる間は案内を出さない。相手が選んで赤い印が
       付いてから、最初の1回だけ次の自分の番で知らせる */
    if(picker==="enemy")return "";
    if(picker==="player"){
      var want=TUT_PICKS[r].player[G.draft.picks.player.length];
      if(r===1&&want===12)return "まずは「12」を取りましょう。あなたのカードの12と、ぴったり同じ数字です。";
      if(r===1&&want===73)return "相手が取った駒には赤い印がつきましたね。次は「73」を。置けるマスはありませんけれど、破棄すればコペイカが1枚もらえますよ。";
      if(r===2&&want===21)return "「21」を取りましょう。25と十の位が同じですから、25のマスに置けます。";
      if(r===2&&want===77)return "今度は「77」を。37と一の位が同じですね。37のマスに置けますよ。";
      if(r===3&&want===58)return "「58」を取りましょう。カードの58と完全に一致しています。";
      if(r===3&&want===79)return "「79」も取っておきましょう。69と一の位が同じです。これで上段の列がそろいますよ。";
    }
    return "さあ、駒を選びましょう。";
  }
  if(ph==="player"){
    if(r===1){
      if(!tutAssigned(12))return "駒の「12」を選んで、カード上段にある「12」のマスを押してください。同じ数字どうしは完全一致。得点は＋"+rub(CFG.exactScore)+"です。";
      if(!tutAssigned(73))return "73はどのマスにも置けませんね。こういう駒は「破棄」すればいいんです。コペイカが1枚もらえますから。";
      return "これで駒は全部割り当てましたね。「決定」を押して確定しましょう。";
    }
    if(r===2){
      if(!tutAssigned(21)&&!tutAssigned(77)&&!t.planSeen)
        return "相手のカードのまわりには「相手の予定」、その下には「見込み」が出ていますね。置く前に、相手がどれくらい稼ぎそうかも見ておくといいですよ。";
      if(!tutAssigned(21))return "21は25のマスへ置きましょう。十の位が一致していますね。置けばコペイカが1枚もらえます。";
      if(!tutAssigned(77))return "77は37のマスへ。こちらは一の位が一致しています。一の位一致は、相手に課税をかける置き方ですよ。";
      return "これで全部そろいましたね。「決定」を押してください。";
    }
    if(r===3){
      if(!G.recPaidPlace){
        if(G.player.focus>=recommendCost())
          return "コペイカがたまりましたね。せっかくですから、「ヒント」を買ってみましょう。置ける場所に印が出ますよ。";
        return "ヒントを買うには、もう少しコペイカが必要ね。先に駒を置いていきましょう。";
      }
      if(!tutAssigned(58))return "58は58のマスへ。完全一致ですね。ヒントの印も見ておくといいでしょう。";
      if(!tutAssigned(79))return "79は69のマスへ。一の位が一致しています。これで上段の5マスが全部埋まりますね。";
      return "さあ、「決定」を押してごらんなさい。横に5マスそろうと、どうなるか見ていてください。";
    }
  }
  if(ph==="enemy")return "今度は相手の番ですね。さっき表示された予定どおりに置いていきますよ。";
  if(ph==="roundStart")return "ラウンドの初めには、カードの毎ラウンド効果が発生します。まずはそこを見ておきましょう。";
  if(ph==="resolve"){
    if(r===3)return "さあ、結果をよく見てください。用語は、実際に成功したときの表示で覚えるのがいちばんですよ。";
    return "お互いの操作が終わりましたね。さて、どんな効果が発生するのか、結果を見てみましょう。";
  }
  if(ph==="refill")return "新しいカードを1枚補充します。タップして受け取ってください。";
  /* 演出だけのフェーズでは案内を出さない（文章のない場面で
     バーだけが残らないように） */
  if(ph==="dealing"||ph==="turnlog"||ph==="refillReveal"||ph==="over")
    return "";
  return "迷ったら、まず駒を選んでみることです。";
}
/* 今の案内の場面の種類（v0.39.0 で出し分けを決め直した）。
   gate: 進行の待ち（pending）があり、「次へ」を押さないと
     進まない場面。この時だけ「次へ」を画面右下の固定ボタン
     （#tutNextBtn）で出し、盤面・シートの操作は止める。
     「次へ」で進むのは待ちの進行だけで、ゲーム側のアシスト
     表示（一致ガイド等）には触らない
   action: 画面の操作（駒を取る・マスをタップ・ボタンを押す）
     で進む場面。「次へ」は出さず、操作も止めない。文章と
     スポットライトは出したまま、促された操作そのもので
     次へ進む
   info: 読むだけの説明（自動で切り替わる演出の途中など）。
     「次へ」は出さず、操作も止めない */
function tutIsActionState(){
  var ph=G.phase;
  if(ph==="player"||ph==="refill"||ph==="turnbanner")return true;
  if(ph==="draw")return G.drawAnim!=="revealed";
  if(ph==="dice"){
    var d=G.draft;
    return !!d&&(d.stage==="ready"||d.stage==="tie"||d.stage==="result");
  }
  if(ph==="draft")
    return !!G.draft&&(G.draft.complete||currentDraftPicker()==="player");
  return false;
}
/* 「相手の予定」の説明場面（R2・あなたの番の初め）かどうか
   （v0.41.0）。この場面は以前 action 扱いで「次へ」が無く、
   説明文が下部のボックスで駒トレイと操作ボタンを覆い、
   盤面はスポットライトの暗転で操作できないように見えたため、
   読んでも先へ進む手がかりが無く進行不可になった。読むだけの
   場面として gate にし、「次へ」で説明を閉じてから配置の
   案内（21は25のマスへ）に切り替える */
function tutPlanGate(){
  return !!(G&&G.tut&&G.round===2&&G.phase==="player"&&
    !G.tut.planSeen&&!tutAssigned(21)&&!tutAssigned(77));
}
function tutStepKind(){
  if(!G||!G.tut)return "info";
  if(G.tut.endText||G.tut.pending)return "gate";
  if(tutPlanGate())return "gate";
  return tutIsActionState()?"action":"info";
}
/* 案内を読み終わったことにする。R4 のアイテム案内は、読み終わった
   ものを繰り返さないよう印も付ける */
function tutMarkRead(txt){
  var t=G.tut;
  t.readText=txt;
  if(G.round>=4&&txt&&txt!==t.gateText){
    if(txt.indexOf("リロール")>=0)t.rerollNoteDone=true;
    if(txt.indexOf("二重取り")>=0)t.doubleNoteDone=true;
  }
}
/* バー・帯の話者チップ。チュートリアル内の表示は場面に
   かかわらず「女」に統一する（v0.42.0。自由区間・試合終了時の
   コメントも「女」名義で出す） */
function tutSpeaker(){
  return "女";
}
/* 案内バーの中身（盤面の重ねバー／シート内の帯で共用）。
   文章は1文字ずつタイプ表示する。「次へ」はバーに入れない
   （gate の場面だけ画面右下の固定ボタンで出す。v0.39.0）。
   文章は、その場面の案内である間は出したままにする。タイプ
   表示が終わった途端に自動で畳むと読み終わる前に消えて
   しまうため、畳むのは場面が切り替わった時だけ。スポット
   ライトも文章と同じ寿命で、セットで消える */
function tutBarInnerHTML(){
  var t=G.tut;
  var txt=tutCoachText();
  var typing=txt!==""&&t.typeFor===txt&&!t.typeDone;
  var h='<span class="tutp-speaker">'+esc(tutSpeaker())+"</span>";
  if(txt!==""){
    /* タイプ表示中も全文を（未表示分は不可視で）入れておく。
       バーの高さが最初から全文ぶんに決まるので、表示の途中で
       行数が増えてバーやスポットライトの対象がズレない */
    h+='<span class="tutp-text">'+
      (typing
        ?esc(txt.slice(0,t.typeCount))+
         '<span class="tutp-rest" aria-hidden="true">'+
         esc(txt.slice(t.typeCount))+"</span>"
        :esc(txt))+"</span>";
  }
  /* スキップはここに入れない。「次へ」と隣り合って押し間違える
     ため、画面右上の隅チップ（#tutSkip）として別に出す。
     出すのはセリフが表示されている間だけ（v0.37.0） */
  return h;
}
/* バーに中身があるか（セリフを実際に表示している最中か）。
   案内文がある間は中身あり。セリフが無い場面で、話者チップ
   だけの空のボックスを出さないため、バーは中身がある時だけ
   描く。スキップの隅チップ（#tutSkip）も、セリフが表示
   されている間だけ出す（v0.37.0。本人の実機スクリーン
   ショットで、抽選画面にセリフの無い空ボックスが残る
   不具合があった） */
function tutBarHasContent(){
  if(!G||!G.tut)return false;
  return tutCoachText()!=="";
}
function tutBarSlim(){
  return !tutBarHasContent();
}
/* テキストボックスを自分のカードの上に被せる場面かどうか
   （v0.41.0。旧 .low の下部配置は廃止）。
   既定の位置は敵（相手）の画面の辺り（上部）。下部に出すと
   画面右下の「次へ」固定ボタンと重なる（相手の番で実際に
   重なった）ため、相手の番では、操作しない自分のカードの
   上に被さる位置（下部の操作行より上）に出す。相手のカードや
   予定は隠れない。「相手の予定／見込み」の説明（R2 で最初に
   相手の予定を指す案内・読むだけの gate）も同じ位置にする:
   説明対象（相手の予定）は上部にあり隠れず、gate の間は
   盤面を操作しないので被さってよい */
function tutBoxOverCards(){
  if(!G||!G.tut)return false;
  if(G.phase==="enemy")return true;
  if(G.phase==="player"&&G.round===2&&!G.tut.planSeen&&
     !tutAssigned(21)&&!tutAssigned(77))return true;
  return false;
}
function tutBarHTML(){
  if(!G||!G.tut)return "";
  if(!tutBarHasContent())return "";
  /* 重ね画面（抽選・サイコロ・駒選び・補充）が出ている間は、
     案内はシート内の帯に一本化する。盤面側のバーを出すと
     「次へ」が二重になってしまうため出さない */
  if(["draw","dice","draft","refill"].indexOf(G.phase)>=0)return "";
  return '<div class="tutp-bar tutp-float'+(tutBoxOverCards()?" overcards":"")+
    '" role="status">'+tutBarInnerHTML()+"</div>";
}
function tutStripHTML(){
  if(!G||!G.tut)return "";
  if(!tutBarHasContent())return "";
  /* gate の帯だけ、シート内の操作を止める（CSS の .gate 付き
     セレクタ）。action の帯は出したまま操作できる（v0.39.0） */
  return '<div class="tutp-bar tutp-strip'+
    (tutStepKind()==="gate"?" gate":"")+'" role="status">'+
    tutBarInnerHTML()+"</div>";
}
/* 「次へ」（画面右下の固定ボタン）: 待ちがあればそれを進め、
   なければ今の案内を消す。進めるのは待ちの進行とバーの
   表示だけで、ゲーム側のアシスト表示には触らない */
function tutNext(){
  if(!G||!G.tut)return;
  var t=G.tut;
  /* タイプ表示の途中は「次へ」を出さない決まりだが、保険として
     押されたらまず表示を出し切る */
  if(t.typeFor===tutCoachText()&&!t.typeDone){
    tutTypeStop();
    t.typeCount=t.typeFor.length; t.typeDone=true;
    render();
    return;
  }
  /* 「相手の予定」の説明（gate）は、待ちの処理ではなく
     読了の印だけ付けて配置の案内へ切り替える（v0.41.0） */
  if(tutPlanGate()){
    t.planSeen=true; t.readText=null;
    render();
    return;
  }
  if(t.pending){
    var fn=t.pending;
    t.pending=null; t.gateText=null; t.readText=null;
    fn();
    return;
  }
  tutMarkRead(tutCoachText());
  render();
}
/* 案内文のタイプ表示。render のたびに現在の案内文と付き合わせ、
   新しい文なら1文字ずつ出す。出切ったら（gate の場面では
   「次へ」の固定ボタンを出すために）描き直すだけで、案内は
   畳まない（畳むのは場面が切り替わった時だけ）。表示中は
   未表示分を不可視で入れておき、バーの高さを全文ぶんに
   固定する。速度は読みやすい一定間隔で、点滅や震えは
   入れない */
var tutTypeTimer=null;
function tutTypeStop(){
  if(tutTypeTimer){clearInterval(tutTypeTimer);tutTypeTimer=null;}
}
function tutTypeSync(){
  if(!G||!G.tut){tutTypeStop();return;}
  /* 旅の会話が出ている間は、裏で案内文を進めない */
  if(tutStory){tutTypeStop();return;}
  var t=G.tut;
  var txt=tutCoachText();
  if(txt===""){tutTypeStop();return;}
  if(t.typeFor!==txt){t.typeFor=txt;t.typeCount=0;t.typeDone=false;}
  if(t.typeDone){tutTypeStop();return;}
  if(tutTypeTimer)return;
  tutTypeTimer=setInterval(function(){
    if(!G||!G.tut||tutStory){tutTypeStop();return;}
    /* 文章が切り替わっていたら、このタイマーは捨てて現在の
       文章でタイマーを張り直す（張り直しのきっかけになる描画が
       もう来ない場合でも、タイプ表示が止まったままにならない
       ようにする） */
    if(G.tut.typeFor!==txt){tutTypeStop();tutTypeSync();return;}
    G.tut.typeCount++;
    var sub=txt.slice(0,G.tut.typeCount);
    var rest=txt.slice(G.tut.typeCount);
    document.querySelectorAll(".tutp-text").forEach(function(n){
      n.innerHTML=esc(sub)+(rest
        ?'<span class="tutp-rest" aria-hidden="true">'+
         esc(rest)+"</span>":"");});
    if(G.tut.typeCount>=txt.length){
      tutTypeStop();
      G.tut.typeDone=true;
      render();
    }
  },30);
}

/* ===== 旅の導入（チュートリアルの前に出す会話場面） =====
   素材は GitHub ブランチ refactor/split-css-foe-skill の
   ストーリー導入（storyIntro）。第一場面（ページ0）は湖畔の
   旅の場面、第二場面（ページ1）は家の中でロトを知る場面。
   台詞は v0.40.0 で改訂版（GitHub main の文章）に差し替え、
   湖畔→家の中を1つの流れにした。湖畔の場面→家の中の場面と
   続けて読み終えるか「会話をとばす」と、実践チュートリアルの
   今の入り方（抽選の案内）へつながる */
var tutStory=null;
/* タイプ表示の対象を一意に指すキー（場面×行） */
function tutStoryKey(){
  return tutStory?((tutStory.scene||0)*1000+tutStory.line):-1;
}
function tutStoryLines(){
  if(tutStory&&tutStory.scene===1)return [
    {speaker:"",text:"（テーブルには数字の書かれたカードと、いくつかの駒が並んでいる）"},
    {speaker:"あなた",text:"これは何ですか？"},
    {speaker:"女",text:"ロトーよ。知らない？　古い遊びですけれど。"},
    {speaker:"あなた",text:"知ってはいますが……これが？"},
    {speaker:"女",text:"ああ、ここの人たちが勝手に決まりを増やしてしまったの。今じゃ、もとの遊びがどんなものだったのか、あたしにもよくわからないわ。"},
    {speaker:"あなた",text:"皆さんで遊ぶんですか？"},
    {speaker:"女",text:"ええ。ほかにすることもないんですもの。気晴らしにはなるわ。"},
    {speaker:"あなた",text:"一体何が何だか……。"},
    {speaker:"女",text:"ふふ、心配しなくたっていいわ。やってみればわかるでしょう。あたしが教えてあげる。"},
    {speaker:"あなた",text:"では、お願いします。"},
    {speaker:"女",text:"さあ、始めましょう。"}
  ];
  return [
    {speaker:"",text:"どこだ、ここは……。"},
    {speaker:"",text:"歩いていた。来る日も来る日も、あてもなく。とうとう湖畔まで来てしまった。"},
    {speaker:"",text:"いつから歩いていたのか、もう覚えていない。\n気がつけば、見知らぬ場所に来ていた。"},
    {speaker:"？？？",text:"あなた、そこで何をしているの？"},
    {speaker:"あなた",text:"え？　それって……"},
    {speaker:"女",text:"あなたのことよ。ほかに誰がいるっていうの？"},
    {speaker:"あなた",text:"すみません。少し道に迷ってしまって。"},
    {speaker:"女",text:"迷った？"},
    {speaker:"あなた",text:"ええ。ずいぶん長いこと歩いてきたもので……ここは一体……？"},
    {speaker:"女",text:"Сорин家の領地よ。"},
    {speaker:"あなた",text:"そうでしたか。これは失礼。すぐに立ち去ります……。"},
    {speaker:"女",text:"立ち去るって、どこへ行くつもり？"},
    {speaker:"あなた",text:"それが、まだ決まっていないんです。"},
    {speaker:"女",text:"まあ、行くあてもないのね。歩き疲れたでしょう。少し休んでいけばいいわ。"},
    {speaker:"あなた",text:"いいんですか？"},
    {speaker:"女",text:"少し休むくらい、かまわないわ。"}
  ];
}
function tutStorySceneHTML(){
  /* 第二場面は家の中（ブランチ版 storySceneArtHTML の部屋の絵） */
  if(tutStory&&tutStory.scene===1)
    return '<svg class="story-scene-svg" viewBox="0 0 1000 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
      '<defs><linearGradient id="storyRoomWall" x2="0" y2="1"><stop stop-color="#c8b99b"/><stop offset="1" stop-color="#8c765c"/></linearGradient></defs>'+
      '<rect width="1000" height="640" fill="url(#storyRoomWall)"/>'+
      '<path d="M0 0 H1000 V80 H0Z" fill="#6a4c37"/><path d="M80 80 V350 M920 80 V350" stroke="#6b513c" stroke-width="18"/>'+
      '<rect x="120" y="115" width="250" height="210" fill="#d6d0b6" stroke="#6b513c" stroke-width="18"/>'+
      '<path d="M245 115 V325 M120 220 H370" stroke="#8d775c" stroke-width="12"/>'+
      '<rect x="142" y="135" width="206" height="170" fill="#9aaca0"/>'+
      '<path d="M142 265 Q220 210 275 245 T348 230 V305 H142Z" fill="#607a67"/>'+
      '<path d="M0 410 L1000 380 V640 H0Z" fill="#59402d"/>'+
      '<path d="M115 430 L850 410 L960 535 L40 560Z" fill="#8d6847" stroke="#503927" stroke-width="16"/>'+
      '<path d="M220 440 L700 430 L790 510 L150 530Z" fill="#d7c69f" stroke="#6c4b31" stroke-width="8"/>'+
      '<g transform="translate(300 450) rotate(-5)"><rect width="150" height="70" rx="5" fill="#eee5ca" stroke="#65513a" stroke-width="5"/><path d="M20 22H130 M20 42H130" stroke="#9b8968" stroke-width="4"/><g fill="#4d5d4a"><circle cx="35" cy="18" r="8"/><circle cx="85" cy="46" r="8"/><circle cx="120" cy="20" r="8"/></g></g>'+
      '<g transform="translate(530 445) rotate(7)"><rect width="135" height="72" rx="5" fill="#e8dfc4" stroke="#65513a" stroke-width="5"/><path d="M20 22H115 M20 46H115" stroke="#9b8968" stroke-width="4"/><g fill="#7b4938"><circle cx="32" cy="22" r="8"/><circle cx="72" cy="46" r="8"/><circle cx="108" cy="22" r="8"/></g></g>'+
      '<g fill="#b28a4f" stroke="#503927" stroke-width="5"><circle cx="770" cy="470" r="24"/><circle cx="820" cy="490" r="18"/><circle cx="740" cy="515" r="15"/></g>'+
      '</svg>';
  return '<svg class="story-scene-svg" viewBox="0 0 1000 640" preserveAspectRatio="xMidYMid slice" aria-hidden="true">'+
    '<defs><linearGradient id="storyLakeSky" x2="0" y2="1"><stop stop-color="#b9c9c4"/><stop offset="1" stop-color="#e5d9b9"/></linearGradient><linearGradient id="storyLakeWater" x2="0" y2="1"><stop stop-color="#6f9994"/><stop offset="1" stop-color="#345d5b"/></linearGradient></defs>'+
    '<rect width="1000" height="640" fill="url(#storyLakeSky)"/>'+
    '<circle cx="760" cy="135" r="58" fill="#e8d5a6" opacity=".8"/>'+
    '<path d="M0 280 Q160 180 330 255 T680 235 T1000 245 V420 H0Z" fill="#64796a"/>'+
    '<path d="M0 330 Q170 260 360 320 T720 300 T1000 310 V445 H0Z" fill="#8c987b"/>'+
    '<path d="M0 355 Q210 310 430 350 T1000 335 V640 H0Z" fill="url(#storyLakeWater)"/>'+
    '<path d="M0 395 Q180 370 350 395 T700 390 T1000 400 M70 455 Q230 438 390 458 M520 475 Q720 455 930 474 M130 535 Q300 518 450 536" fill="none" stroke="#c2c8b0" stroke-width="5" opacity=".48"/>'+
    '<path d="M0 300 Q80 190 135 150 Q170 235 160 340Z M845 310 Q865 180 935 115 Q965 230 930 335Z" fill="#435b48"/>'+
    '<g fill="#344c3d"><circle cx="85" cy="170" r="74"/><circle cx="145" cy="205" r="68"/><circle cx="915" cy="150" r="88"/><circle cx="850" cy="210" r="70"/></g>'+
    '<path d="M0 570 Q190 530 330 565 T700 560 T1000 550 V640 H0Z" fill="#58664c"/>'+
    '<path d="M0 595 Q150 570 300 596 M650 590 Q800 565 1000 585" fill="none" stroke="#a6a07a" stroke-width="8" opacity=".55"/>'+
    '</svg>';
}
/* 第二場面の冒頭に出すロトの卓の挿絵（ブランチ版
   storyTablePopupHTML のまま） */
function storyTablePopupHTML(){
  var rows=[
    [4,11,27,null,42,null,68,null,null],
    [null,null,29,null,45,null,69,74,85],
    [8,18,null,36,null,58,null,null,90]
  ];
  return '<div class="story-table-popup" aria-label="ロトのカードと木製の番号駒">'+
    '<div class="story-table-card"><div class="story-table-card-title">ЛОТО</div>'+
    '<div class="story-table-numbers">'+rows.map(function(row){return '<div class="story-table-row">'+row.map(function(n){return n===null?'<span class="empty" aria-hidden="true"></span>':'<span>'+n+'</span>';}).join("")+'</div>';}).join("")+
    '</div></div><div class="story-table-kegs"><span>'+kegSVG(18)+'</span>'+
    '<span>'+kegSVG(42)+'</span><span>'+kegSVG(68)+'</span></div></div>';
}
function tutStoryHTML(){
  var lines=tutStoryLines();
  var line=lines[Math.min(tutStory.line,lines.length-1)];
  var speaker=line.speaker
    ?'<div class="story-box-speaker">'+esc(line.speaker)+"</div>"
    :'<div class="story-box-speaker story-box-speaker-empty"></div>';
  var last=tutStory.line>=lines.length-1;
  /* 女の姿は湖畔の場面だけ。第二場面はロトの卓の挿絵を出す */
  var masha=(!tutStory.scene&&tutStory.line>=5)
    ?'<div class="story-masha-art" aria-label="女">'+
      foePortraitHTML(stageDef(0),"story-masha-face")+"</div>"
    :"";
  var tablePopup=tutStory.scene===1?storyTablePopupHTML():"";
  /* セリフは1文字ずつタイプ表示。出切るまでは「次へ」を出さない */
  var typed=tutStory.typeFor===tutStoryKey();
  var shown=typed?line.text.slice(0,tutStory.typeCount):"";
  return '<div class="overlay story-intro-overlay" role="dialog" aria-modal="true" aria-label="会話">'+
    '<div class="story-intro-scene">'+tutStorySceneHTML()+"</div>"+
    tablePopup+masha+
    '<div class="story-textbox">'+speaker+
    '<div class="story-box-text">'+
    esc(shown).replace(/\n/g,"<br>")+"</div>"+
    '<div class="story-box-controls">'+
    '<button class="story-box-skip" data-act="tutstory-skip">会話をとばす</button>'+
    (typed&&tutStory.typeDone
      ?'<button class="story-box-next" data-act="tutstory-next">'+
       (last&&tutStory.scene===1?"チュートリアルをはじめる":"次へ")+"</button>"
      :"")+
    "</div></div></div>";
}
function tutStoryNext(){
  if(!tutStory)return;
  /* タイプ表示の途中は、まず表示を出し切る */
  if(!tutStory.typeDone){
    tutStoryTypeStop();
    var lines=tutStoryLines();
    tutStory.typeCount=lines[Math.min(tutStory.line,lines.length-1)].text.length;
    tutStory.typeDone=true;
    render();
    return;
  }
  if(tutStory.line>=tutStoryLines().length-1){
    /* 湖畔の場面が終わったら、家の中の第二場面へ続く。
       第二場面の最後で実践チュートリアルへ入る */
    if(!tutStory.scene){
      tutStory.scene=1; tutStory.line=0; render(); return;
    }
    tutStoryTypeStop(); tutStory=null; render(); return;
  }
  tutStory.line++;
  render();
}
function tutStorySkip(){
  if(!tutStory)return;
  tutStoryTypeStop();
  tutStory=null;
  render();
}
/* 会話セリフのタイプ表示（案内文と同じ一定間隔） */
var tutStoryTimer=null;
function tutStoryTypeStop(){
  if(tutStoryTimer){clearInterval(tutStoryTimer);tutStoryTimer=null;}
}
function tutStoryTypeSync(){
  if(!tutStory){tutStoryTypeStop();return;}
  var lines=tutStoryLines();
  var line=lines[Math.min(tutStory.line,lines.length-1)];
  var txt=line.text;
  if(tutStory.typeFor!==tutStoryKey()){
    tutStory.typeFor=tutStoryKey(); tutStory.typeCount=0;
    tutStory.typeDone=false;
  }
  if(tutStory.typeDone){tutStoryTypeStop();return;}
  if(tutStoryTimer)return;
  tutStoryTimer=setInterval(function(){
    if(!tutStory){tutStoryTypeStop();return;}
    /* 行や場面が切り替わっていたら、現在の行でタイマーを張り直す */
    if(tutStory.typeFor!==tutStoryKey()){
      tutStoryTypeStop();tutStoryTypeSync();return;}
    tutStory.typeCount++;
    var sub=txt.slice(0,tutStory.typeCount);
    document.querySelectorAll(".story-box-text").forEach(function(n){
      n.innerHTML=esc(sub).replace(/\n/g,"<br>");});
    if(tutStory.typeCount>=txt.length){
      tutStoryTypeStop();
      tutStory.typeDone=true;
      render();
    }
  },30);
}

/* ===== 案内対象のスポットライト =====
   案内が指している対象（取る駒・置くマス・破棄ボタン・ヒント
   ボタン・相手の予定・アイテムボタンなど）だけを光らせ、周りを
   暗くする。暗転してもセリフのテキストボックスは暗くならない
   （positionTutSpot がボックスの範囲を穴として抜く）。
   出すのは説明文が表示されている間だけ。文章とスポットライトは
   セットで、消えるのは場面が切り替わった時（操作で進む場面では
   その操作をした時、gate の場面では「次へ」を押した時）。
   ゲーム側のアシスト表示はスポットライトとは別で、通常表示の
   まま残る（v0.39.0） */
function tutSpotSelector(){
  if(!G||!G.tut||G.tut.pending)return null;
  var t=G.tut;
  var txt=tutCoachText();
  var showing=txt!=="";
  /* スポットライトと暗転は、案内文が実際に表示されている間
     だけ出す。セリフも説明対象もない場面で、対象のない空の枠
     だけが浮いたり画面全体が暗転したりしないようにする */
  if(!showing)return null;
  var ph=G.phase;
  /* 「相手の予定」の説明中は、説明している相手の予定そのものを
     光らせる */
  if(ph==="player"&&G.round===2&&showing&&!t.planSeen&&
     !tutAssigned(21)&&!tutAssigned(77))
    return ".intent-strip";
  /* R4 のアイテム案内は、使うボタンそのものを光らせる */
  if(G.round===4&&showing&&ph==="draft"&&!t.rerollNoteDone&&
     actorHasItem(G.player,"reroll"))
    return '[data-act="draft-reroll-mode"]';
  if(G.round===4&&showing&&ph==="player"&&!t.doubleNoteDone&&
     actorHasItem(G.player,"double"))
    return '[data-act="open-items"]';
  if(G.round>3)return null;
  if(ph==="draw"){
    return G.roundDraws.length?null:'[data-act="draw-start"]';
  }
  if(ph==="dice"){
    var d=G.draft;
    if(!d)return null;
    if(d.stage==="ready"||d.stage==="tie")return '[data-act="dice-roll"]';
    if(d.stage==="result")return '[data-act="dice-next"]';
    return null;
  }
  if(ph==="draft"){
    if(!G.draft)return null;
    /* 選び終わりの案内は「ターンへ」を押すよう指示しているので、
       そのボタンそのものを光らせる（v0.41.0） */
    if(G.draft.complete)return '[data-act="draft-next"]';
    if(currentDraftPicker()!=="player")return null;
    var picks=TUT_PICKS[G.round];
    if(!picks)return null;
    var want=picks.player[G.draft.picks.player.length];
    if(want===undefined)return null;
    var idx=G.roundDraws.indexOf(want);
    return idx>=0?'.draft-piece[data-i="'+idx+'"]':null;
  }
  if(ph==="player"){
    /* 駒を全部割り当て済みで、案内が「決定」を押すよう指示して
       いる場面では、決定ボタンそのものを光らせる（v0.41.0。
       以前は選択中の駒の行き先や破棄ボタンが光ったままになり、
       指示された決定ボタンが光らなかった） */
    var tutPicks=TUT_PICKS[G.round];
    if(tutPicks&&tutPicks.player.every(function(v){
        return tutAssigned(v);}))
      return '[data-act="finish"]';
    if(G.round===3&&!G.recPaidPlace&&recommendOn&&
       G.player.focus>=recommendCost())
      return '[data-act="buy-recommend"]';
    var i=G.selectedPiece;
    if(i===null||i===undefined)return null;
    var target=TUT_FILLS[G.roundDraws[i]];
    if(target===undefined)return '[data-act="discard"]';
    for(var ci=0;ci<G.player.cards.length;ci++){
      var card=G.player.cards[ci];
      for(var r=0;r<card.rows.length;r++)
        for(var c=0;c<card.rows[r].length;c++){
          var cell=card.rows[r][c];
          if(cell&&cell.num===target&&!cell.filled)
            return '[data-act="fill"][data-ci="'+ci+
              '"][data-r="'+r+'"][data-c="'+c+'"]';
        }
    }
    return null;
  }
  return null;
}
/* スポットライトの追従（v0.39.0）: スポットライトが出ている
   間は、毎フレーム対象の位置を取り直し続ける。フォントの
   読み込み・画像の読み込み・シートや盤面のアニメーション・
   スクロール・画面サイズの変化など、表示後に起きるレイアウト
   変化は発生タイミングが読めない。v0.38.0 の「約2秒で追従を
   止める」方式では、その後にずれた位置のまま枠が残ることが
   あり（間欠的にズレて見えた原因）、常時追従に変えた。
   位置が前回と同じなら描き直さないので、毎フレーム呼んでも
   実際に書き換わるのは対象が動いた時だけ。スクロールと
   フォント読み込み完了でも取り直す */
var tutSpotSig=null;
var tutSpotOn=false;
var tutSpotRAF=0;
function tutSpotTrack(){
  if(tutSpotRAF)return;
  var step=function(){
    tutSpotRAF=0;
    if(!tutSpotOn)return;
    positionTutSpot();
    if(tutSpotOn&&!tutSpotRAF)
      tutSpotRAF=requestAnimationFrame(step);
  };
  tutSpotRAF=requestAnimationFrame(step);
}
function positionTutSpot(){
  var spot=document.getElementById("tutSpot");
  if(!spot){
    spot=document.createElement("div");
    spot.id="tutSpot";
    spot.setAttribute("aria-hidden","true");
    document.body.appendChild(spot);
  }
  var dim=document.getElementById("tutDim");
  if(!dim){
    dim=document.createElement("div");
    dim.id="tutDim";
    dim.setAttribute("aria-hidden","true");
    document.body.appendChild(dim);
  }
  /* スキップの隅チップ: 「次へ」と隣り合うと押し間違えるため
     バーには入れず、画面右上の隅に別レイヤーで小さく出す。
     出すのはセリフが表示されている間だけ（v0.37.0） */
  var skipBtn=document.getElementById("tutSkip");
  if(!skipBtn){
    skipBtn=document.createElement("button");
    skipBtn.id="tutSkip";
    skipBtn.type="button";
    skipBtn.textContent="スキップ";
    skipBtn.setAttribute("aria-label","チュートリアルをスキップ");
    skipBtn.addEventListener("click",function(){
      if(typeof G!=="undefined"&&G&&G.tut)
        /* 試合終了時のコメントが出ている間は、対戦は終わって
           いるので完了扱いで進む */
        exitPracticalTutorial(!!G.tut.endText);
    });
    document.body.appendChild(skipBtn);
  }
  var skipShow=false;
  if(typeof G!=="undefined"&&G&&G.tut&&!homeOpen&&!classicOpen&&
     !tutorial&&!tutStory&&!G.overlay&&!draftHandsOpen&&
     !shareOpen&&!soundOpen&&!G.stageIntroPending)
    skipShow=tutBarHasContent();
  skipBtn.style.display=skipShow?"block":"none";
  /* 「次へ」の固定ボタン（v0.39.0）: 押さないと進まない場面
     （gate）だけ、画面右下に出す。テキストボックスの位置に
     よらず押しやすい場所に置くため、バーには入れず別レイヤー
     で管理する。画面操作で進む場面（action）・読むだけの
     場面（info）では出さない。タイプ表示が出切るまでは
     出さない（セリフの表示とセットにする） */
  var nextBtn=document.getElementById("tutNextBtn");
  if(!nextBtn){
    nextBtn=document.createElement("button");
    nextBtn.id="tutNextBtn";
    nextBtn.type="button";
    nextBtn.textContent="次へ";
    nextBtn.setAttribute("aria-label","次へ進む");
    nextBtn.addEventListener("click",function(){
      if(typeof G!=="undefined"&&G&&G.tut)tutNext();
    });
    document.body.appendChild(nextBtn);
  }
  var nextShow=false;
  if(typeof G!=="undefined"&&G&&G.tut&&!homeOpen&&!classicOpen&&
     !tutorial&&!tutStory&&!G.overlay&&!draftHandsOpen&&
     !shareOpen&&!soundOpen&&!G.stageIntroPending&&
     tutBarHasContent()&&tutStepKind()==="gate"){
    var ntxt=tutCoachText();
    nextShow=!(G.tut.typeFor===ntxt&&!G.tut.typeDone);
  }
  nextBtn.style.display=nextShow?"block":"none";
  var sel=null;
  if(typeof G!=="undefined"&&G&&G.tut&&!homeOpen&&!classicOpen&&
     !tutorial&&!tutStory&&!G.overlay&&!draftHandsOpen&&
     !shareOpen&&!soundOpen&&!G.stageIntroPending)
    sel=tutSpotSelector();
  var el=sel?document.querySelector(sel):null;
  if(!el){
    spot.style.display="none";dim.style.display="none";
    tutSpotOn=false;tutSpotSig=null;return;
  }
  var rect=el.getBoundingClientRect();
  if(!rect.width&&!rect.height){
    spot.style.display="none";dim.style.display="none";
    tutSpotOn=false;tutSpotSig=null;return;
  }
  var pad=4;
  /* 周りの暗転。対象の範囲と、セリフのテキストボックス（案内
     バー／シート内の帯）の範囲は穴として抜き、セリフは暗く
     しない */
  var holes=[[rect.left-pad,rect.top-pad,
    rect.width+pad*2,rect.height+pad*2]];
  var sheetOpen=!!document.querySelector(".overlay");
  document.querySelectorAll(".tutp-bar").forEach(function(bar){
    if(bar.classList.contains("slim"))return;
    /* シート表示中は、盤面側のバーはシートに隠れているので
       穴に含めない（見えている帯だけを抜く） */
    if(sheetOpen&&!(bar.closest&&bar.closest(".overlay")))return;
    var br=bar.getBoundingClientRect();
    if(br.width>0&&br.height>0&&br.bottom>0&&br.top<window.innerHeight)
      holes.push([br.left-4,br.top-4,br.width+8,br.height+8]);
  });
  var W=window.innerWidth,H=window.innerHeight;
  /* 対象・穴・画面の大きさが前回と同じなら描き直さない
     （追従ループで毎フレーム呼ばれても無駄な再描画をしない） */
  var sig=sel+"|"+W+"x"+H+"|"+holes.map(function(h){
    return h.map(function(v){return Math.round(v*10)/10;}).join(",");
  }).join(";");
  if(sig===tutSpotSig&&spot.style.display==="block"){
    tutSpotOn=true; return;
  }
  tutSpotSig=sig;
  spot.style.display="block";
  spot.style.left=(rect.left-pad)+"px";
  spot.style.top=(rect.top-pad)+"px";
  spot.style.width=(rect.width+pad*2)+"px";
  spot.style.height=(rect.height+pad*2)+"px";
  /* 暗転は SVG の evenodd パスで描く（clip-path の多角形だと
     穴と穴のつなぎ目に斜めの漏れが出るため） */
  var d="M0 0H"+W+"V"+H+"H0Z";
  holes.forEach(function(h){
    var x=Math.max(0,h[0]),y=Math.max(0,h[1]);
    var x2=Math.min(W,h[0]+h[2]),y2=Math.min(H,h[1]+h[3]);
    if(x2<=x||y2<=y)return;
    d+="M"+x+" "+y+"h"+(x2-x)+"v"+(y2-y)+"H"+x+"Z";
  });
  dim.innerHTML='<svg viewBox="0 0 '+W+" "+H+'" preserveAspectRatio="none" '+
    'aria-hidden="true"><path fill-rule="evenodd" '+
    'fill="rgba(24,20,10,.55)" d="'+d+'"/></svg>';
  dim.style.display="block";
  tutSpotOn=true;
  tutSpotTrack();
}

