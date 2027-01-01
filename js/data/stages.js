"use strict";
/* ===== 相手専用カード（v0.28.0） =====
   ステージごとに1種だけ、その相手の山札にだけ入るカード。
   あなたの山札・配布・補充候補には絶対に入らない（相手の山札と
   捨て札はあなたの分と別に持ち、復元時も定義を引けるよう
   deserializeCard はこの表も引く）。
   作りは既存の発動条件・種類の範囲だけで、重複の基準
   （発動条件×種類×実効額がすべて同じカードは作らない。強化後の
   形も含む）も既存カード・強化と重ならないよう選んである:
   喪の蓄え=完全一致／非課税／300₽（強化後の奇数商売は
   完全一致／非課税／400₽で額が違う）、小銭集め=閉じる度／
   儲け+コペイカ／100₽+1枚、取り立て=完全一致／課税／200₽
   （強化後の数字泥棒は完全一致／課税／300₽で額が違う）、
   往診=3個閉じる度／非課税／200₽＋毎ラウンド非課税100₽、
   原稿料=列で2個閉じる度／儲け／400₽、大女優の取り分=
   3個閉じる度／儲け+課税／500₽+200₽。
   段階は、ステージの下限段階に左右されず常に出るよう R を基本に
   し（段階の金額上乗せは付かない）、大女優の取り分だけ SR
   （ステージ6の下限は SSR 解禁なので常に出る。効果は
   500₽=400₽+段階上乗せ100₽で設計）。
   強さは初期資金ボーナスではなく、この専用カードと山札の
   傾向で相手ごとに付け、検証は設定冒頭の v0.28.0 参照 */
var FOE_CARD_DEFS=[
  {id:"foe_masha",   name:"喪の蓄え",       cat:"heal", catLabel:"非課税",
   trigger:"exact",   kind:"bonus",       value:3, tier:"R", copies:3, foeOnly:true},
  {id:"foe_polina",  name:"小銭集め",       cat:"comp", catLabel:"複合",
   trigger:"fill",    kind:"scoreFocus",  value:1, value2:1, tier:"R", copies:2, foeOnly:true},
  {id:"foe_shamraev",name:"取り立て",       cat:"def",  catLabel:"課税",
   trigger:"exact",   kind:"shield",      value:2, tier:"R", copies:3, foeOnly:true},
  {id:"foe_dorn",    name:"往診",           cat:"heal", catLabel:"非課税",
   trigger:"cardProg",kind:"bonus",       value:2, tier:"R", copies:2, foeOnly:true,
   round:{kind:"bonus", value:1}},
  {id:"foe_trigorin",name:"原稿料",         cat:"atk",  catLabel:"儲け",
   trigger:"rowProg", kind:"score",       value:4, tier:"R", copies:3, foeOnly:true},
  {id:"foe_arkadina",name:"大女優の取り分", cat:"comp", catLabel:"複合",
   trigger:"cardProg",kind:"scoreShield", value:4, value2:2, tier:"SR", copies:2, foeOnly:true}
];
function foeCardDef(stageIdx){
  return FOE_CARD_DEFS[Math.max(0,Math.min(FOE_CARD_DEFS.length-1,stageIdx||0))]||null;
}
/* 専用カードも含めて定義を引く（保存の復元用。あなたの強化は
   専用カードには適用しないので baseDefById とは分ける） */
function anyDefById(id){
  var d=baseDefById(id);
  if(d)return d;
  for(var i=0;i<FOE_CARD_DEFS.length;i++)
    if(FOE_CARD_DEFS[i].id===id)return FOE_CARD_DEFS[i];
  return null;
}
/* 相手の山札を組む: 通常カードは段階解禁をあなたの山札と
   同じ条件で通し、カテゴリごとの傾向（bias）で枚数を寄せて
   （最低1枚は残す）、最後に専用カードを加えてシャッフルする */
function buildFoeDeck(stageIdx,deckLevel){
  var bias=stageDef(stageIdx).bias||{};
  var deck=[];
  CARD_DEFS.forEach(function(d){
    if(!tierUnlockedFor(d.tier,deckLevel))return;
    var w=typeof bias[d.cat]==="number"?bias[d.cat]:1;
    var n=Math.max(1,Math.round(d.copies*w));
    for(var i=0;i<n;i++)deck.push(makeCard(d));
  });
  var ded=foeCardDef(stageIdx);
  if(ded&&tierUnlockedFor(ded.tier,deckLevel))
    for(var j=0;j<ded.copies;j++)deck.push(makeCard(ded));
  return shuffle(deck);
}
function stageDef(idx){
  return STAGES[Math.max(0,Math.min(STAGES.length-1,idx||0))];
}
function stageIndexByRu(ru){
  for(var i=0;i<STAGES.length;i++)if(STAGES[i].ru===ru)return i;
  return -1;
}
/* クリア済みステージ数（= 解禁済みの先端ステージの次の番号）。
   0ならステージ1だけが解禁済み。端末に残す */
var STAGE_KEY="loto-stage-progress-v1";
var clearedStageCount=(function(){
  if(IS_SIM)return STAGES.length;
  try{
    var n=parseInt(localStorage.getItem(STAGE_KEY),10);
    return (isNaN(n)||n<0)?0:Math.min(STAGES.length,n);
  }catch(e){return 0;}
})();
function saveStageProgress(){
  try{localStorage.setItem(STAGE_KEY,String(clearedStageCount));}
  catch(e){}
}
/* 今挑戦できる先端のステージ（0始まり）。全クリア後は最終面 */
function currentStageIndex(){
  return Math.min(clearedStageCount,STAGES.length-1);
}
function stageUnlocked(idx){
  return idx>=0&&idx<STAGES.length&&idx<=clearedStageCount;
}
/* シミュレーション用: ステージを指定して newGame を呼ぶための
   入口（ブラウザでは使わない）。あわせて、そのステージでの
   山札の下限段階が効くよう、対戦数の見かけも合わせる */
var simStageIndex=null;
function setSimStage(idx){simStageIndex=idx;}
/* 相手の段階解禁の下限: ステージが進んだ相手が、対戦数ベースの
   進行だけでは不自然に弱くならないよう、ステージ2でSR・
   ステージ3以降でSSRまでを下限として保証する。段階解禁の
   条件（deckLevel）は両者の山札で共通なので、この下限は
   両方に効く（プレイヤー側の対戦数ベースの解禁が進んで
   いれば、そちらが優先される） */
function stageTierFloor(stageIdx){
  if(typeof stageIdx!=="number"||stageIdx<0)return 0;
  return stageIdx>=2?2:stageIdx>=1?1:0;
}
function tierUnlockedFor(tier,level){
  if(tier==="SR")return level>=1;
  if(tier==="SSR")return level>=2;
  return true;
}
/* 強いカードの追加: 最初の対戦の山札はN・Rだけ。魔改造版を
   1戦終えるとSR、2戦終えるとSSRが、次の対戦から山札に追加される。
   終わった対戦数はこの端末に残る。シミュレーションでは全段階を
   入れた従来の山札で測る */
var PROGRESS_KEY="loto-card-progress-v1";
var finishedMatches=(function(){
  if(IS_SIM)return 99;
  try{
    var n=parseInt(localStorage.getItem(PROGRESS_KEY),10);
    return (isNaN(n)||n<0)?0:n;
  }catch(e){return 0;}
})();
function tierUnlocked(tier){
  if(tier==="SR")return finishedMatches>=1;
  if(tier==="SSR")return finishedMatches>=2;
  return true;
}
function deckTierLabel(){
  return finishedMatches>=2?"N・R・SR・SSR"
    :finishedMatches>=1?"N・R・SR":"N・Rのみ";
}
/* 対戦が終わったときに1回だけ数える。追加された段階があれば
   その段階名を返し、結果画面で知らせる */
function recordFinishedMatch(){
  if(!G||G.progressCounted)return null;
  G.progressCounted=true;
  if(IS_SIM)return null;
  /* 駒スキンの解放: 対戦を1戦終えるごとに、勝敗に関係なく
     リストの順で未入手のスキンが1つ手に入る。結果画面で
     知らせる。あわせて、勝ったときは未強化のカード種から
     最大3つを強化候補として用意する（選ぶ・見送るは
     結果画面で決める） */
  var wonMatch=G.winner==="player";
  G.unlockedSkinId=null;
  var newSkin=unlockNextSkin();
  if(newSkin){
    G.unlockedSkinId=newSkin.id;
    var skinText="新しい駒スキン『"+newSkin.name+"』を手に入れた";
    addLog("sys",skinText);
    addEvent("sys",skinText);
  }
  G.enhOffer=null; G.enhDone=false; G.enhAppliedName=null;
  if(wonMatch){
    var unenh=CARD_DEFS.filter(function(d){return !ownedEnhancements[d.id];});
    if(unenh.length){
      shuffle(unenh);
      G.enhOffer=unenh.slice(0,3).map(function(d){return d.id;});
    }
  }
  var before=finishedMatches;
  finishedMatches++;
  try{localStorage.setItem(PROGRESS_KEY,String(finishedMatches));}
  catch(e){}
  var added=before===0?"SR":before===1?"SSR":null;
  G.unlockedTier=added;
  if(added){
    var text=added+"カードが次の対戦から山札に追加される";
    addLog("sys",text);
    addEvent("sys",text);
  }
  /* ステージ進行: 勝ったときだけ次のステージを解禁する。
     負け・引き分けでは解禁は進まず、進行はすべて保持したまま
     同じステージに再挑戦できる。すでにクリア済みのステージを
     遊び直して勝っても、解禁は変わらない */
  G.stageNewClear=false;
  var won=(G.winner?G.winner==="player":G.player.score>G.enemy.score);
  if(won&&typeof G.stageIndex==="number"&&
     G.stageIndex>=clearedStageCount&&
     clearedStageCount<STAGES.length){
    clearedStageCount=Math.min(STAGES.length,G.stageIndex+1);
    saveStageProgress();
    G.stageNewClear=true;
  }
  G.stageAllCleared=clearedStageCount>=STAGES.length;
  return added;
}
/* 結果画面のステージ行: クリアしたかどうかと、次の解禁を知らせる */
function stageResultNoteHTML(){
  if(!G||typeof G.stageIndex!=="number")return "";
  var stage=stageDef(G.stageIndex);
  var head="STAGE "+(G.stageIndex+1)+' <span lang="ru">'+esc(stage.ru)+"</span>";
  if(G.winner==="player"){
    if(G.stageAllCleared&&G.stageIndex>=STAGES.length-1)
      return '<div class="stage-result-note" role="status">'+head+
        " クリア<small>全ステージクリア！</small></div>";
    if(G.stageNewClear&&G.stageIndex+1<STAGES.length){
      var next=stageDef(G.stageIndex+1);
      return '<div class="stage-result-note" role="status">'+head+
        " クリア<small>STAGE "+(G.stageIndex+2)+' <span lang="ru">'+
        esc(next.ru)+"</span>が解禁されました</small></div>";
    }
    return '<div class="stage-result-note" role="status">'+head+
      " クリア</div>";
  }
  return '<div class="stage-result-note" role="status">'+head+
    "<small>負けても進行は保持されます。同じステージに再挑戦できます</small></div>";
}
/* 結果画面のボタン: 勝って次のステージがあれば「次のステージへ」を
   主ボタンにし、同じステージの再戦も残す。負けたら再挑戦が主ボタン */
function stageResultButtonsHTML(){
  var btnStyle=' style="flex:none;font-size:16px;padding:12px 32px"';
  /* 実践チュートリアルの結果画面（v0.42.0）: 表示は通常対戦と
     同じだが、進行ボタンだけは勝敗にかかわらずチュートリアル
     完了として次のステージへ進めるようにする。再戦は通常対戦の
     ステージ1として始まる */
  if(G.tut&&G.tut.resultPhase)
    return '<button class="btn" data-act="restart"'+btnStyle+">"+
      (G.winner==="player"?"再戦する":"再挑戦する")+"</button>"+
      '<button class="btn primary" data-act="tutp-result-next"'+btnStyle+
      ">次のステージへ</button>";
  if(G.winner==="player"&&typeof G.stageIndex==="number"&&
     G.stageIndex+1<STAGES.length)
    return '<button class="btn" data-act="restart"'+btnStyle+">再戦する</button>"+
      '<button class="btn primary" data-act="stage-next"'+btnStyle+">次のステージへ</button>";
  if(G.winner==="player")
    return '<button class="btn primary" data-act="restart"'+btnStyle+">再戦する</button>";
  return '<button class="btn primary" data-act="restart"'+btnStyle+">再挑戦する</button>";
}
function unlockNoteHTML(){
  if(!G||!G.unlockedTier)return "";
  var names=CARD_DEFS.filter(function(d){
    return d.tier===G.unlockedTier;
  }).map(function(d){return d.name;}).join("・");
  return '<div class="unlock-note" role="status">'+G.unlockedTier+
    'カード追加<small>次の対戦から山札に入る：'+esc(names)+"</small></div>";
}
/* 結果画面のスキン入手表示: この対戦で新しく手に入れた駒スキン */
function skinResultHTML(){
  if(!G||!G.unlockedSkinId)return "";
  var sk=skinById(G.unlockedSkinId);
  if(!sk)return "";
  var last=G.unlockedSkinId==="matryoshka";
  return '<div class="skin-get-note" role="status">'+
    '<svg class="skin-get-thumb" viewBox="0 0 60 60" aria-hidden="true">'+
    skinBattleFrontArt(sk.id,"42")+"</svg>"+
    "<span>新しい駒スキン『"+esc(sk.name)+"』を手に入れた！"+
    "<small>"+(last?"これで駒スキンは全種類そろいました"
      :"対戦を終えるごとに、順に1つずつ手に入ります")+
    "</small></span></div>";
}
