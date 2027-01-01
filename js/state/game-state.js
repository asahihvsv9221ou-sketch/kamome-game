"use strict";
var G=null, gameSeq=0;
/* スタート画面（ホーム）: 開いたときはホームを出し、保存は
   「続きから」を選ぶまで読み込まない。対戦中はメニューから
   戻れ、戻っている間は相手の操作・効果発生・ラウンド表示を
   止める（homeOpen を各タイマー／再生ループで見る） */
var homeOpen=!IS_SIM, homeConfirm=false, homeOmikuji=false, homeShop=false, homeMakai=false;
/* ホームで選んだステージ（開始確認を挟む場合に保持する） */
var homeStagePending=null;
var homeFocusPending=!IS_SIM, tutorialAfterDeal=false;
/* おみくじ（おまけ）の状態。1日1回だけ引ける。当日引いた結果は
   端末に保存し（OMIKUJI_DAILY_KEY）、その日は開き直しても同じ結果を
   表示し続けて引き直しはできない。日付が変わればまた引ける */
var omikuji={phase:"ready",num:null,history:[]};
var omikujiTimer=null, omikujiFocusPending=false;
/* おみくじの詳しい説明（「？」ボタンで開閉する）の表示状態 */
var omikujiHelp=false;
/* 普通のロト（魔改造前のもとのロシア式ロト）の状態。魔改造版の
   対戦とは別で、状態は魔改造版と同じ方式で別のキーに自動保存し、
   ホームに戻っても、再読み込みしても続きから再開できる */
var classicOpen=false, classic=null, classicTimer=null;
/* 普通のロトの説明ポップアップは、その端末で最初に開いたときだけ出す。
   閉じるボタンを押した時点で表示済みを端末に残し（チュートリアルの
   既読と同じ方式）、次回以降は出さない */
var classicShowIntro=false;
var CLASSIC_INTRO_SEEN_KEY="loto-classic-intro-seen-v1";
function classicIntroSeen(){
  try{return localStorage.getItem(CLASSIC_INTRO_SEEN_KEY)==="1";}
  catch(e){return false;}
}
function markClassicIntroSeen(){
  try{localStorage.setItem(CLASSIC_INTRO_SEEN_KEY,"1");}catch(e){}
}
/* ドラフト中・抽選の開示中に手札確認を開いているか。対戦状態ではないので保存しない */
var draftHandsOpen=false;
/* ドラフトでリロールを使うモード（駒ボタンが引き直し先になる） */
var draftRerollMode=false;
var draftHandsFoeOpen=false;
function makeActor(key,name){
  return {key:key,name:name,score:0,shield:0,focus:0,cards:[],
    items:[],doubleActive:false,
    dicePenaltyActive:false,dicePenaltyNext:false,recFreeRound:false,
    onesShieldGained:false,tensFocusGained:false,focusShieldUsedTurn:false};
}
function newGame(stageIdx){
  gameSeq++;
  draftHandsOpen=false;
  /* ステージ: 指定がなければ、今挑戦できる先端のステージ。
     シミュレーションでは setSimStage で指定したステージを使う */
  if(typeof stageIdx!=="number"||stageIdx<0||stageIdx>=STAGES.length)
    stageIdx=(simStageIndex!==null&&simStageIndex!==undefined)
      ?simStageIndex:currentStageIndex();
  var stage=stageDef(stageIdx);
  /* 山札の段階解禁は、対戦数ベースの進行（finishedMatches）と
     ステージの下限の大きい方。ステージが進んだ相手が不自然に
     弱くならないようにするための統合で、解禁条件は両者共通
     （山札そのものは v0.28.0 から側ごとに別に組む） */
  var deckLevel=Math.max(finishedMatches,stageTierFloor(stageIdx));
  var deck=[];
  CARD_DEFS.forEach(function(d){
    /* 強い段階は、対戦を終えるまで山札に入らない */
    if(!tierUnlockedFor(d.tier,deckLevel))return;
    for(var i=0;i<d.copies;i++)deck.push(makeCard(d));
  });
  shuffle(deck);
  /* 相手の山札は別に組む（傾向＋専用カード入り。buildFoeDeck） */
  var foeDeck=buildFoeDeck(stageIdx,deckLevel);
  var pool=[], poolCounts=Array(CFG.poolMax+1).fill(CFG.poolCopies);
  for(var n=1;n<=CFG.poolMax;n++)for(var k=0;k<CFG.poolCopies;k++)pool.push(n);
  shuffle(pool);
  G={
    deck:deck, discard:[], foeDeck:foeDeck, foeDiscard:[], pool:pool, poolCounts:poolCounts,
    refillCards:[], dealCards:[],
    round:1, drawInRound:0, totalDraws:0, first:"player",
    drawn:null, roundDraws:[], selectedPiece:null, aiRemaining:[], draft:null, draftTimer:null,
    enemyPlan:null,
    displayAssignments:null, displayOrder:[], dealTimer:null, dealStage:null, dealRevealed:0,
    history:[], order:[], turnPos:0,
    phase:"transition", focusCardUid:null,
    choice:{pieces:[],order:[],focusShield:false,focusLeftover:false,focusWild:null,doubleItem:false}, confirming:false,
    /* 置き場のヒントをこのラウンドコペイカで買ったか（ラウンドごとにリセット） */
    recPaidPlace:false,
    log:[], events:[], over:false, winner:null, showResult:false, tieLoggedRound:0,
    busy:false, overlay:null, infoTitle:"", infoText:"", infoRows:null, toast:null, fxSkip:false, skipTapAt:0,
    deferring:false, effectQueue:[], pendingFills:[], pendingCardRemovals:[],
    turnLogLines:[], queueSeq:0, drawnDone:false, focusFlash:null, logTimer:null,
    turnBaseline:null, turnLogShown:0, turnLogFx:null, deltaBuffer:[],
    barFx:null, bannerTimer:null, suppressBannerOnce:false,
    resolveSide:null, displayStats:null, displayPenalty:null,
    pendingSentences:[], sentenceSeq:0, currentSentenceId:null,
    drawAnim:null, drawRevealCount:0, drawTimer:null,
    draftNotice:null,
    saveOk:true, restored:false, lastFill:null, rowFlash:null,
    glowUids:[], glowTs:0, floaters:[], scoreShake:null, currentOutcome:null,
    foeName:stage.ru,
    stageIndex:stageIdx,
    stageIntroPending:!IS_SIM,
    stageNewClear:false, stageAllCleared:false,
    progressCounted:false, unlockedTier:null,
    unlockedSkinId:null, enhOffer:null, enhDone:false, enhAppliedName:null,
    player:makeActor("player","あなた"),
    enemy:makeActor("enemy","相手"),
    stats:{player:freshStats(), enemy:freshStats()}
  };
  lastFoeNameRu=stage.ru;
  /* ステージの初期資金ボーナス: 相手の開始スコアにだけ足す
     （内部の点数。₽表示では bonus 分） */
  G.enemy.score+=Math.round(stage.bonus/100);
  /* アイテムは開始時に自分と相手がランダムで1個ずつ持つ */
  grantItem(G.player);
  grantItem(G.enemy);
  /* 開始は1枚。配布で候補3枚が同時にめくれて表示され、1枚選んで始める。
     相手も同じ条件で候補3枚から1枚選ぶ（選ばなかった候補は捨て札へ）。
     段階は配布からそのまま付いている（別の抽選はない） */
  G.dealCards=drawChoiceCards(G.player,false);
  var foeCands=drawChoiceCards(G.enemy,false);
  var foeBest=foeCardIndex(foeCands);
  foeCands.forEach(function(c,i){ if(i!==foeBest)G.foeDiscard.push(c); });
  if(foeCands[foeBest])G.enemy.cards.push(foeCands[foeBest]);
  G.focusCardUid=null;
  addLog("sys","STAGE "+(stageIdx+1)+" "+stage.ru+
    (stage.bonus>0?"。相手の初期資金+"+rub(Math.round(stage.bonus/100)):""));
  var dedDef=foeCardDef(stageIdx);
  if(dedDef)
    addLog("sys","相手専用カード『"+dedDef.name+"』："+
      effectDescFull({def:dedDef})+
      (dedDef.round?roundDescFull({def:dedDef}):"")+
      "山札は"+stage.biasLabel+"です");
  addLog("sys","全"+CFG.maxRounds+"ラウンド、多く稼いだ方の勝ち。"+
    "同額なら決着がつくまで延長。駒を選ぶ順番はサイコロで決め、"+
    "置くときは相手の見込みを見てから決める");
  addLog("sys","アイテム あなた『"+itemNames(G.player).join("・")+
    "』／相手『"+itemNames(G.enemy).join("・")+
    "』（列完成でもう1個、上限"+CFG.itemMax+"個）");
  addEvent("sys","対戦開始");
  if(!IS_SIM){var fx=document.getElementById("fx"); if(fx)fx.innerHTML="";}
  if(IS_SIM){chooseDealCard(bestCardIndex(G.dealCards,G.player));return;}
  /* 配布画面: 候補3枚が裏向き（裏面はロシア語の「ЛОТО」だけ）から
     同時にめくれて表示され、1枚タップで選んで対戦開始。
     相手の候補は配布画面に出さない */
  G.phase="dealing"; G.busy=true; G.dealStage="choose"; G.dealRevealed=0;
  G.dealFlipStarted=false;
  render();
  scheduleDealFlip();
}
function freshStats(){return {exact:0,ones:0,tens:0,
  discard:0,rowsDone:0,rolePoints:0,roleCount:0,focusGain:0,focusSpend:0,
  itemUse:0,itemGain:0,
  focusShieldUse:0,focusLeftoverUse:0,focusWildUse:0,
  miniRoleCount:0,miniRolePoints:0,
  scoreGross:0,scoreBlocked:0,shieldBlocked:0,bonusPoints:0};}
/* 山札と捨て札は側ごとに持つ（相手の専用カードがあなたの
   山札・捨て札に混ざらないようにするため） */
function deckOf(actor){return actor&&actor.key==="enemy"?G.foeDeck:G.deck;}
function discardOf(actor){return actor&&actor.key==="enemy"?G.foeDiscard:G.discard;}
function refillDeckIfEmpty(actor){
  if(deckOf(actor).length>0)return true;
  var disc=discardOf(actor);
  if(disc.length===0)return false;
  /* 捨て札を戻すときは数字を引き直した新しいカードにする
     （終わったカードの埋まったマスや、見た候補の数字を持ち越さない） */
  var fresh=shuffle(disc.map(function(c){return makeCard(c.def);}));
  if(actor&&actor.key==="enemy"){G.foeDeck=fresh;G.foeDiscard=[];}
  else{G.deck=fresh;G.discard=[];}
  addLog("sys","山札補充（捨て札シャッフル）");
  return true;
}
function drawCard(actor){
  if(!refillDeckIfEmpty(actor))return null;
  return deckOf(actor).pop();
}
/* 逆転補正中の補充候補は、強い段階が出やすい重みで山札から引く
   （重みはN1／R1.5／SR3／SSR4。山札が満タンのときの候補の割合は
   おおよそN31%／R29%／SR24%／SSR16%で、通常の50/31/13/6%より
   SR・SSRがはっきり出やすくなる） */
var COMEBACK_TIER_WEIGHT={N:1,R:1.5,SR:3,SSR:4};
function drawCardComeback(actor){
  if(!refillDeckIfEmpty(actor))return null;
  var deck=deckOf(actor);
  var total=0;
  deck.forEach(function(c){total+=COMEBACK_TIER_WEIGHT[c.def.tier]||1;});
  var r=Math.random()*total, idx=deck.length-1;
  for(var i=0;i<deck.length;i++){
    r-=COMEBACK_TIER_WEIGHT[deck[i].def.tier]||1;
    if(r<=0){idx=i;break;}
  }
  return deck.splice(idx,1)[0];
}
/* 補充候補を引くのは補充のタイミングだけ。引いた3枚は同時に
   自動でめくれて表示され、そのまま1枚選ぶ。候補は保存され、
   画面を切り替えて戻っても同じ3枚が表示される */
/* 候補3枚を引く（配布・補充共通）。補充で逆転補正が付いている側は、
   強い段階が出やすい重み付けで引く */
function drawChoiceCards(actor,isRefill){
  var boosted=isRefill&&!!actor&&comebackActive(actor);
  var cards=[];
  while(cards.length<CFG.refillChoices){
    var c=boosted?drawCardComeback(actor):drawCard(actor); if(!c)break;
    cards.push(c);
  }
  /* あなたの候補には強化を適用する（相手の候補には適用しない） */
  if(actor&&actor.key==="player")cards.forEach(applyEnhancementToCard);
  return cards;
}
function drawRefillCards(){
  G.refillCards=drawChoiceCards(G.player,true);
  return G.refillCards.length;
}
/* 候補から選ぶときの評価（相手の配布・補充とシミュレーション用）:
   段階が高く、袋に残っている数字が多いカードを優先する */
function cardChoiceScore(card){
  var sc=({SSR:120,SR:65,R:20,N:0}[card.def.tier]||0)+
    cardRoleMax(card)*14;
  cardNumbers(card).forEach(function(n){ if(G.poolCounts[n]>0)sc+=2; });
  return sc;
}
function bestCardIndex(cards,actor){
  var best=0,bestScore=-1;
  (cards||[]).forEach(function(card,i){
    var sc=cardChoiceScore(card);
    if(sc>bestScore){bestScore=sc;best=i;}
  });
  return best;
}
function foe(actor){return actor.key==="player"?G.enemy:G.player;}
function addLog(who,text){G.log.unshift({who:who,text:text});}
/* ログの文: 行動とその結果を分けず、1つの行動を1文にまとめる。
   効果は両者の操作が終わってからまとめて発生するので、行動の前半
   （head）を先に覚えておき、効果が発生した時点で結果の節を付け足し、
   解決が終わったところで全ログへ同じ文を出す。
   途中で画面を切り替えても残るよう、蓄積中の文も自動保存する */
function beginSentence(who,head,finalText){
  var id=++G.sentenceSeq;
  G.pendingSentences.push({id:id,who:who,head:head,final:finalText||null,clauses:[],deltas:[]});
  G.currentSentenceId=id;
  return id;
}
/* 得点・シールド・コペイカの変化を行動の文へ記録する。
   ログの行が出るタイミングで、その行に記録された変化だけを上部の表示へ
   反映するので、「今これが起きた」が行とバーの動きで対応する。
   上限で増えなかった場合も delta:0＋note で記録し、光らせる */
function recordDelta(sentenceId,actorKey,kind,delta,note){
  var entry={actorKey:actorKey,kind:kind,delta:delta};
  if(note)entry.note=note;
  if(sentenceId!==null&&sentenceId!==undefined){
    for(var i=0;i<G.pendingSentences.length;i++){
      if(G.pendingSentences[i].id===sentenceId){
        if(!Array.isArray(G.pendingSentences[i].deltas))
          G.pendingSentences[i].deltas=[];
        G.pendingSentences[i].deltas.push(entry);
        return;
      }
    }
  }
  /* 文に結び付かない変化（旧保存からの再開など）は一時バッファへ置き、
     その効果の行が作られるときに付ける */
  if(!Array.isArray(G.deltaBuffer))G.deltaBuffer=[];
  G.deltaBuffer.push(entry);
}
function snapshotStats(){
  function one(a){return {score:a.score,shield:a.shield,focus:a.focus};}
  return {player:one(G.player),enemy:one(G.enemy)};
}
function appendClause(clause,text){
  if(!clause||clause.sentenceId===null||clause.sentenceId===undefined)return false;
  for(var i=0;i<G.pendingSentences.length;i++){
    if(G.pendingSentences[i].id===clause.sentenceId){
      G.pendingSentences[i].clauses.push({seq:clause.seq||0,text:text});
      return true;
    }
  }
  return false;
}
function flushSentences(){
  if(!G.pendingSentences.length)return;
  var list=G.pendingSentences.slice().sort(function(a,b){return a.id-b.id;});
  G.pendingSentences=[];
  list.forEach(function(sent){
    var text;
    if(sent.final)text=sent.final;
    else{
      var clauses=sent.clauses.slice().sort(function(a,b){return a.seq-b.seq;})
        .map(function(c){return c.text;});
      text=sent.head+(clauses.length?" "+clauses.join(" "):"");
    }
    G.turnLogLines.push({who:sent.who,text:text,
      deltas:Array.isArray(sent.deltas)?sent.deltas:[]});
    addLog(sent.who,text);
    addEvent(sent.who,text);
  });
  /* 文に結び付かなかった変化が残っていたら、最後の行に付けて
     最終値と食い違わないようにする */
  if(Array.isArray(G.deltaBuffer)&&G.deltaBuffer.length&&G.turnLogLines.length){
    var last=G.turnLogLines[G.turnLogLines.length-1];
    if(!Array.isArray(last.deltas))last.deltas=[];
    last.deltas=last.deltas.concat(G.deltaBuffer);
    G.deltaBuffer=[];
  }
}
function addEvent(who,text){G.events.unshift({who:who,text:text}); if(G.events.length>30)G.events.pop();}
function addFloater(actorKey,text,kind){
  G.floaters.push({actorKey:actorKey,text:text,kind:kind||"score",ts:Date.now()});
  if(G.floaters.length>6)G.floaters.shift();
}
/* 因果チェーン: 原因→結果を順に記録し、演出とイベント表示の両方に使う */
function pushChain(entry){
  if(!G.currentOutcome||!G.currentOutcome.chain)return;
  entry.sourceUid=(entry.sourceUid!==undefined?entry.sourceUid:(G.chainSourceUid||null));
  entry.who=entry.who||G.chainWho||"sys";
  G.currentOutcome.chain.push(entry);
}
function addEventBlock(entries){
  var lines=entries.map(function(e){return {who:e.who,text:e.cause+" → "+e.result};});
  G.events=lines.concat(G.events).slice(0,30);
}

/* ===== 自動保存・復元 =====
   状態が変わるたび（render時）にこの端末のブラウザ保存領域へ書き、開いたときに復元する。
   解決・ログ表示・アニメーションの途中で離れても、保存済みの残りキューから再開できる。 */
/* v8: 段階を1つに統一（効果+の別抽選を廃止）。v7以前の保存は
   カードの bonus/rarity を読み捨ててそのまま続きから再開できる。
   v6: ストック廃止。v5（ストックあり）の保存は、ストックと保持の選択を
   落としてそのまま続きから再開できる。旧HP制（v4以前）は読み込まず、
   新しい対戦から始める */
var SAVE_KEY="loto-card-proto-save", SAVE_VERSION=9;
function serializeCard(card){
  return {uid:card.uid,defId:card.def.id,
    rowDone:card.rowDone.slice(),pendingDone:!!card.pendingDone,
    protoRowDoneFired:!!card.protoRowDoneFired,
    pendingRoleTotal:card.pendingRoleTotal||0,
    rows:card.rows.map(function(r){return r.map(function(c){
      return c?{num:c.num,filled:!!c.filled}:null;});})};
}
function deserializeCard(data){
  if(!data||!Array.isArray(data.rows)||data.rows.length!==3)return null;
  var def=anyDefById(data.defId);
  if(!def)return null;
  var rows=data.rows.map(function(r){
    if(!Array.isArray(r)||r.length!==9)throw new Error("bad card");
    return r.map(function(c){return c?{num:c.num,filled:!!c.filled}:null;});
  });
  return {uid:data.uid,def:def,rows:rows,
    rowDone:Array.isArray(data.rowDone)?data.rowDone.slice(0,3):[false,false,false],
    pendingDone:!!data.pendingDone,
    protoRowDoneFired:!!data.protoRowDoneFired,
    pendingRoleTotal:data.pendingRoleTotal||0};
}
function serializeActor(a){
  return {key:a.key,name:a.name,score:a.score,shield:a.shield,focus:a.focus,
    cards:a.cards.map(serializeCard),
    items:actorItems(a).slice(),doubleActive:!!a.doubleActive,
    dicePenaltyActive:!!a.dicePenaltyActive,dicePenaltyNext:!!a.dicePenaltyNext,
    recFreeRound:!!a.recFreeRound,
    onesShieldGained:!!a.onesShieldGained,tensFocusGained:!!a.tensFocusGained,focusShieldUsedTurn:!!a.focusShieldUsedTurn};
}
function deserializeActor(data){
  var a=makeActor(data.key,data.key==="player"?"あなた":"相手");
  a.score=Math.max(0,data.score||0);
  a.shield=Math.max(0,Math.min(CFG.shieldMax,data.shield||0));
  a.focus=Math.max(0,Math.min(CFG.focusMax,data.focus||0));
  a.cards=(data.cards||[]).map(deserializeCard);
  if(a.cards.indexOf(null)>=0)throw new Error("bad actor card");
  /* 復元したあなたの手札には、保存時点の定義ではなく現在の
     強化状態を適用し直す（相手の手札には適用しない） */
  if(data.key==="player")a.cards.forEach(applyEnhancementToCard);
  /* アイテムのない旧保存は、開始時と同じくランダムで1個渡す */
  if(Array.isArray(data.items))
    a.items=data.items.filter(function(id){return !!itemDef(id);})
      .slice(0,CFG.itemMax);
  else a.items=[randomItemId()];
  a.doubleActive=!!data.doubleActive;
  /* v5保存のストック・保持不可は読み捨てる */
  a.dicePenaltyActive=!!data.dicePenaltyActive;
  a.dicePenaltyNext=!!data.dicePenaltyNext;
  a.recFreeRound=!!data.recFreeRound;
  a.onesShieldGained=!!data.onesShieldGained;
  a.tensFocusGained=!!data.tensFocusGained;
  a.focusShieldUsedTurn=!!data.focusShieldUsedTurn;
  return a;
}
function saveGame(){
  if(IS_SIM||!G)return;
  try{
    var data={version:SAVE_VERSION,savedAt:Date.now(),
      deck:G.deck.map(serializeCard),discard:G.discard.map(serializeCard),
      foeDeck:(G.foeDeck||[]).map(serializeCard),foeDiscard:(G.foeDiscard||[]).map(serializeCard),
      refillCards:G.refillCards.map(serializeCard),
      dealCards:(G.dealCards||[]).map(serializeCard),
      pool:G.pool.slice(),poolCounts:G.poolCounts.slice(),
      round:G.round,drawInRound:G.drawInRound,totalDraws:G.totalDraws,
      first:G.first,drawn:G.drawn,roundDraws:(G.roundDraws||[]).slice(),
      selectedPiece:G.selectedPiece,aiRemaining:(G.aiRemaining||[]).slice(),draft:G.draft||null,
      enemyPlan:G.enemyPlan||null,
      displayAssignments:G.displayAssignments,
      displayOrder:(G.displayOrder||[]).slice(),
      history:G.history.slice(),
      order:G.order.slice(),turnPos:G.turnPos,phase:G.phase,
      drawnDone:!!G.drawnDone,
      /* 引いた駒の開示が全部終わったかどうか。終わったあとに離れて
         戻ったら、開示を繰り返さず同じ数字でサイコロへ進む。
         開示の途中なら、開いた個数（drawRevealCount）から続きを開く */
      drawRevealed:G.phase==="draw"&&G.drawAnim==="revealed"&&
        (G.roundDraws||[]).length>0,
      drawRevealCount:G.drawRevealCount||0,
      draftNotice:G.draftNotice||null,
      /* 選択途中の状態（選んだマス・破棄・コペイカ）も保存し、
         画面を切り替えて戻ってもそのまま復元する */
      choice:G.choice,focusCardUid:G.focusCardUid,
      recPaidPlace:!!G.recPaidPlace,
      confirming:!!G.confirming,dealStage:G.dealStage||null,dealRevealed:G.dealRevealed||0,
      log:G.log.slice(0,140),events:G.events.slice(0,30),
      over:!!G.over,winner:G.winner,tieLoggedRound:G.tieLoggedRound||0,stats:G.stats,
      foeName:G.foeName||null,progressCounted:!!G.progressCounted,
      stageIndex:(typeof G.stageIndex==="number"?G.stageIndex:null),
      unlockedTier:G.unlockedTier||null,
      unlockedSkinId:G.unlockedSkinId||null,
      enhOffer:Array.isArray(G.enhOffer)?G.enhOffer.slice():null,
      enhDone:!!G.enhDone,enhAppliedName:G.enhAppliedName||null,
      effectQueue:G.effectQueue,pendingFills:G.pendingFills,
      pendingCardRemovals:G.pendingCardRemovals,turnLogLines:G.turnLogLines,
      /* ターン開始前の得点・シールド・コペイカ（旧保存との互換用） */
      turnBaseline:G.turnBaseline||null,
      queueSeq:G.queueSeq||0,lastFill:G.lastFill,glowUids:G.glowUids||[],
      pendingSentences:G.pendingSentences,sentenceSeq:G.sentenceSeq||0,
      player:serializeActor(G.player),enemy:serializeActor(G.enemy)};
    localStorage.setItem(SAVE_KEY,JSON.stringify(data));
    G.saveOk=true;
  }catch(e){ G.saveOk=false; }
}
function clearSave(){
  try{localStorage.removeItem(SAVE_KEY);}catch(e){}
}
function cleanWording(t){
  /* 保存済みログの言い方を今の言い方へ直す。HP制・シールド制・点表示の
     頃の表現が混ざっていても、表示は儲けと課税の₽表記にそろえる
     （旧い点数は1点=100₽で換算する） */
  function money(prefix){return function(m,n){return prefix+rub(+n);};}
  return String(t)
    .replace(/CPU/g,"相手")
    /* 旧称「集中」で保存されたログも今の呼び名で出す */
    .replace(/集中/g,"コペイカ")
    .replace(/赤い一撃/g,"出来高払い").replace(/列の砲撃/g,"列の商売")
    .replace(/小銭稼ぎ/g,"出来高払い")
    .replace(/湖畔の大砲/g,"大口取引").replace(/薄い壁/g,"小口課税")
    .replace(/列の防壁/g,"列の課税").replace(/羽根の盾/g,"比例課税")
    .replace(/増税/g,"比例課税")
    .replace(/湖の水/g,"副収入").replace(/幕間の休息/g,"棚ぼた")
    .replace(/沈黙の列/g,"取引停止").replace(/棘の羽根/g,"商売上手")
    .replace(/反撃の列/g,"二重収入")
    .replace(/(\d+)点先取/g,function(m,n){return rub(+n)+"先取";})
    /* 目標到達制の頃の開始・同点ログを今の勝敗の言い方へ直す */
    .replace(/\d+₽先取。同じラウンドで両者が到達したら儲けが多い方の勝ち、完全同点なら次のラウンドで決着/g,
      function(){return "全"+CFG.maxRounds+
        "ラウンド、多く稼いだ方の勝ち。同額なら決着がつくまで延長";})
    .replace(/両者(\d+₽)で同点 次のラウンドで決着/g,"両者$1で同額 延長ラウンドへ")
    .replace(/点が多い方/g,"儲けが多い方")
    .replace(/両者(\d+)点で同点/g,function(m,n){return "両者"+rub(+n)+"で同点";})
    .replace(/(?:得点|儲け) あなた ?(\d+)／相手 ?(\d+)/g,
      function(m,a,b){return "儲け あなた"+rub(+a)+"／相手"+rub(+b);})
    .replace(/追加の与ダメージ (\d+)/g,money("追加の儲け"))
    .replace(/与ダメージ (\d+)/g,money("儲け"))
    .replace(/被ダメージ (\d+)/g,money("儲け"))
    .replace(/相手(\d+)ダメージ/g,money("儲け"))
    .replace(/追加(\d+)ダメージ/g,money("追加の儲け"))
    .replace(/ダメージ0/g,"儲けなし")
    .replace(/ダメージなし/g,"儲けなし")
    .replace(/HP回復 (\d+)/g,money("非課税+"))
    .replace(/HP\+(\d+)回復/g,money("非課税+"))
    .replace(/相手コペイカ/g,"相手のコペイカ")
    .replace(/相手のコペイカ0/g,"相手のコペイカは0")
    .replace(/得点は防がれた/g,"儲けは課税で引かれた")
    .replace(/盾で全軽減/g,"課税で全て引かれた")
    .replace(/盾で全て防いだ/g,"課税で全て引かれた")
    .replace(/盾で全て防がれた/g,"課税で全て引かれた")
    .replace(/盾(\d+)軽減/g,function(m,n){return "課税で"+rub(+n)+"引かれた";})
    .replace(/盾で(\d+)防いだ/g,function(m,n){return "課税で"+rub(+n)+"引かれた";})
    .replace(/盾で(\d+)防がれた/g,function(m,n){return "課税で"+rub(+n)+"引かれた";})
    .replace(/盾ボーナス済み/g,"一の位ボーナス済み")
    .replace(/シールド上限/g,"課税は上限")
    .replace(/盾は上限/g,"課税は上限")
    .replace(/コペイカ上限/g,"コペイカは上限")
    .replace(/シールド(\d+)が消滅/g,function(m,n){return "課税 −"+rub(+n)+"が消滅";})
    .replace(/シールド(\d+)消滅/g,function(m,n){return "課税 −"+rub(+n)+"が消滅";})
    .replace(/税金(\d+)が消滅/g,function(m,n){return "課税 −"+rub(+n)+"が消滅";})
    .replace(/追加得点 ?\+?(\d+)/g,money("非課税+"))
    .replace(/臨時収入\+(\d+)(?![\d₽])/g,money("非課税+"))
    .replace(/非課税\+(\d+)(?![\d₽])/g,money("非課税+"))
    .replace(/追加の得点 (\d+)/g,money("追加の儲け"))
    .replace(/追加の儲け (\d+)(?![\d₽])/g,money("追加の儲け"))
    .replace(/得点 (\d+)→(\d+)/g,
      function(m,a,b){return "儲け"+rub(+a)+"→"+rub(+b);})
    .replace(/儲け (\d+)→(\d+)(?![\d₽])/g,
      function(m,a,b){return "儲け"+rub(+a)+"→"+rub(+b);})
    .replace(/得点 \+(\d+)/g,money("+"))
    .replace(/得点 (\d+)/g,money("儲け"))
    .replace(/儲け (\d+)(?![\d₽])/g,money("儲け"))
    .replace(/シールド\+(\d+)/g,money("課税 −"))
    .replace(/盾\+(\d+)/g,money("課税 −"))
    .replace(/税金\+(\d+)(?![\d₽])/g,money("課税 −"))
    .replace(/追加の得点/g,"追加の儲け")
    .replace(/得点/g,"儲け")
    .replace(/税金\+(\d+₽)/g,"課税 −$1")
    .replace(/税金(\d+₽)/g,"課税 −$1")
    .replace(/税金/g,"課税")
    .replace(/シールド/g,"課税")
    .replace(/盾/g,"課税")
    .replace(/防御/g,"課税")
    .replace(/毎R効果/g,"毎ラウンド効果")
    .replace(/決着のため不発/g,"決着したため発動しない")
    .replace(/効果不発/g,"効果は発動しない")
    .replace(/毎R/g,"毎ラウンド")
    .replace(/。効果は解決フェーズで発生。/g,"。")
    .replace(/（解決待ち）/g,"")
    .replace(/を解決待ちに積んだ/g,"")
    .replace(/解決待ち/g,"埋めた")
    .replace(/仮置きした/g,"埋めた")
    .replace(/仮置き/g,"埋めた")
    .replace(/解決時に/g,"")
    .replace(/解決中/g,"効果発動中")
    .replace(/解決/g,"効果発生");
}
function loadGame(){
  var raw=null;
  try{raw=localStorage.getItem(SAVE_KEY);}catch(e){return false;}
  if(!raw)return false;
  try{
    var d=JSON.parse(raw);
    if(!d||[SAVE_VERSION,8,7,6,5].indexOf(d.version)<0)throw new Error("old save");
    /* refillReveal は旧保存用。その画面で離れていた保存は
       resumeRestored で次ラウンドへ進める */
    var phases=["dealing","turnbanner","roundStart","draw","dice","draft","player","enemy","resolve","turnlog","refill","refillReveal","over"];
    if(phases.indexOf(d.phase)<0)throw new Error("bad phase");
    gameSeq++;
    G={
      deck:d.deck.map(deserializeCard),discard:d.discard.map(deserializeCard),
      foeDeck:(d.foeDeck||[]).map(deserializeCard),
      foeDiscard:(d.foeDiscard||[]).map(deserializeCard),
      /* 旧保存では補充候補が preview に事前に引かれていた */
      refillCards:(d.refillCards||d.preview||[]).map(deserializeCard),
      dealCards:(d.dealCards||[]).map(deserializeCard),
      pool:d.pool.slice(),poolCounts:d.poolCounts.slice(),
      round:d.round,drawInRound:d.drawInRound,totalDraws:d.totalDraws,
      first:d.first,drawn:d.drawn,
      roundDraws:Array.isArray(d.roundDraws)?d.roundDraws.slice():[],
      selectedPiece:(d.selectedPiece===undefined?null:d.selectedPiece),
      aiRemaining:Array.isArray(d.aiRemaining)?d.aiRemaining.slice():[],
      draft:(d.draft&&typeof d.draft==="object")?d.draft:null, draftTimer:null,
      enemyPlan:(d.enemyPlan&&Array.isArray(d.enemyPlan.actions))
        ?d.enemyPlan:null,
      displayAssignments:d.displayAssignments||null,
      displayOrder:Array.isArray(d.displayOrder)?d.displayOrder.slice():[],
      dealTimer:null,
      /* 配布画面の途中で離れていたら、めくった枚数のまま再開する */
      dealStage:d.dealStage||null,dealRevealed:d.dealRevealed||0,
      history:d.history.slice(),
      order:d.order.slice(),turnPos:d.turnPos,phase:d.phase,
      focusCardUid:(d.focusCardUid===undefined?null:d.focusCardUid),
      choice:{pieces:[],order:[],focusShield:false,focusLeftover:false,focusWild:null,doubleItem:false},confirming:!!d.confirming,
      recPaidPlace:!!d.recPaidPlace,
      drawnDone:!!d.drawnDone,
      log:d.log||[],events:d.events||[],over:!!d.over,winner:d.winner||null,
      tieLoggedRound:d.tieLoggedRound||0,
      showResult:!!d.over,busy:false,overlay:null,infoTitle:"",infoText:"",infoRows:null,
      toast:{text:"前回の続きから再開しました（自動保存）",ts:Date.now()},
      fxSkip:false,skipTapAt:0,lastFill:d.lastFill||null,rowFlash:null,
      glowUids:d.glowUids||[],glowTs:0,floaters:[],scoreShake:null,currentOutcome:null,
      deferring:["player","playerPost","enemy"].indexOf(d.phase)>=0,
      effectQueue:Array.isArray(d.effectQueue)?d.effectQueue:[],
      pendingFills:Array.isArray(d.pendingFills)?d.pendingFills:[],
      pendingCardRemovals:Array.isArray(d.pendingCardRemovals)?d.pendingCardRemovals:[],
      turnLogLines:Array.isArray(d.turnLogLines)?d.turnLogLines:[],
      turnBaseline:(d.turnBaseline&&d.turnBaseline.player&&d.turnBaseline.enemy)
        ?d.turnBaseline:null,
      /* ログ表示中に離れていたら、途中からではなく最終状態で表示する */
      turnLogShown:Array.isArray(d.turnLogLines)?d.turnLogLines.length:0,
      turnLogFx:null,deltaBuffer:[],barFx:null,bannerTimer:null,
      resolveSide:null,displayStats:null,displayPenalty:null,
      suppressBannerOnce:false,
      queueSeq:d.queueSeq||0,focusFlash:null,logTimer:null,saveOk:true,restored:true,
      pendingSentences:Array.isArray(d.pendingSentences)?d.pendingSentences:[],
      sentenceSeq:d.sentenceSeq||0,currentSentenceId:null,
      /* 抽選フェーズの復元: 数字が保存済みなら開示の続きから、
         なければ抽選前。開示が全部終わっていたか（drawRevealed）と
         開いた個数だけを覚えておき、数字が変わったり二重に
         引いたりしない */
      drawAnim:(d.phase==="draw"&&Array.isArray(d.roundDraws)&&d.roundDraws.length)?"revealing":null,
      drawRevealCount:Math.max(0,Math.min(
        Array.isArray(d.roundDraws)?d.roundDraws.length:0,
        d.drawRevealCount||0)),
      drawWasRevealed:!!d.drawRevealed,
      draftNotice:d.draftNotice||null,
      drawTimer:null,
      foeName:foeNameObj(d.foeName)?d.foeName:pickFoeName().ru,
      /* ステージ: 保存にあればそれを、なければ相手の名前から
         推定する（旧保存はステージ1扱いではなく名前で合わせる） */
      stageIndex:(typeof d.stageIndex==="number"&&
          d.stageIndex>=0&&d.stageIndex<STAGES.length)
        ?d.stageIndex
        :(stageIndexByRu(d.foeName)>=0?stageIndexByRu(d.foeName):0),
      stageIntroPending:false,
      stageNewClear:false, stageAllCleared:false,
      progressCounted:!!d.progressCounted||!!d.over,
      unlockedTier:(d.unlockedTier==="SR"||d.unlockedTier==="SSR")
        ?d.unlockedTier:null,
      unlockedSkinId:(d.unlockedSkinId&&skinById(d.unlockedSkinId))?d.unlockedSkinId:null,
      enhOffer:Array.isArray(d.enhOffer)?d.enhOffer.slice(0,3):null,
      enhDone:!!d.enhDone,enhAppliedName:d.enhAppliedName||null,
      player:deserializeActor(d.player),enemy:deserializeActor(d.enemy),
      stats:d.stats||{player:freshStats(),enemy:freshStats()}
    };
    lastFoeNameRu=G.foeName;
    /* 配布・補充の候補（あなたの分）にも強化を適用し直す */
    G.dealCards.forEach(applyEnhancementToCard);
    G.refillCards.forEach(applyEnhancementToCard);
    /* 相手の山札が無い旧保存（専用カード実装前）は、その
       ステージの相手山札を新しく組んで続きから再開する */
    if(!Array.isArray(d.foeDeck)){
      var fixStage=(typeof G.stageIndex==="number"&&G.stageIndex!==null)
        ?G.stageIndex:stageIndexByRu(G.foeName);
      if(fixStage<0)fixStage=0;
      G.foeDeck=buildFoeDeck(fixStage,
        Math.max(finishedMatches,stageTierFloor(fixStage)));
      G.foeDiscard=[];
    }
    /* 補充フェーズ以外で候補が引かれていたら（旧保存の事前候補）、
       見えていた可能性があるので山札へ戻してシャッフルし、
       補充のタイミングで引き直す */
    if(G.phase!=="dealing"&&G.dealCards.length){
      G.deck=shuffle(G.deck.concat(
        G.dealCards.map(function(c){return makeCard(c.def);})));
      G.dealCards=[];
    }
    if(G.phase!=="refill"&&G.refillCards.length){
      G.deck=shuffle(G.deck.concat(
        G.refillCards.map(function(c){return makeCard(c.def);})));
      G.refillCards=[];
    }
    G.choice=sanitizeChoice(d.choice);
    if(G.phase!=="player"){G.choice=emptyChoice();G.confirming=false;}
    /* 相手の予定がない旧保存の移行: 自分の番で、旧ルールで相手が
       先に動いていた保存は予定を実行済みにして解決へ進める。
       まだ相手が動いていない保存は、ここで予定を決めて表示する
       （残り駒をすでに取っていた選択はそのまま尊重される） */
    if(!G.enemyPlan&&G.draft&&G.draft.complete&&
       (G.phase==="player"||G.phase==="enemy")){
      if(G.phase==="player"&&d.enemyPlan===undefined&&
         Array.isArray(d.order)&&d.order[0]==="enemy")
        G.enemyPlan={actions:[],done:0,executed:true,
          reservedLeftover:false,totalScore:0,totalBonus:0,
          totalShield:0,totalFocus:0,rowCount:0,roleTotal:0};
      else if(G.phase==="player")
        ensureEnemyPlan(false);
      /* 相手の番の旧保存は、再開時に残りの駒から予定を決める */
    }
    if(G.enemyPlan&&G.phase==="player"&&planBlocksLeftover()&&
       G.choice.focusLeftover){
      /* 1000₽以上勝っていて予定と食い違う選択が残っていたら戻す */
      untakeLeftoverChoice();
    }else if(G.enemyPlan&&G.phase==="player"&&
       G.choice.focusLeftover&&canStealReservedLeftover()){
      /* 差が1000₽未満なら、先取りした選択に合わせて相手の予定を取り消す */
      cancelEnemyLeftoverPlan();
    }
    /* v5保存の移行: ストック破壊・保持不可の効果は発生させず、
       ストックに触れるログ行も残さない。保持の選択は sanitizeChoice で
       未選択に戻るので、置くか破棄かを選び直せる */
    if(d.version===5){
      G.effectQueue=G.effectQueue.filter(function(e){
        return e.kind!=="disStock"&&e.kind!=="disNoStock";});
      [ "log","events","turnLogLines"].forEach(function(key){
        G[key]=G[key].filter(function(e){
          return !(e&&e.text&&/ストック|保持|熟成/.test(e.text));});
      });
      G.turnLogShown=G.turnLogLines.length;
      if(Array.isArray(G.displayAssignments))
        G.displayAssignments=G.displayAssignments.map(function(a){
          return a&&a.type==="stockin"?null:a;});
      G.pendingSentences=G.pendingSentences.filter(function(sent){
        return !/ストック|保持|熟成/.test(
          (sent.head||"")+(sent.final||""));});
      var fresh=freshStats();
      ["player","enemy"].forEach(function(key){
        var old=G.stats[key]||{};
        Object.keys(fresh).forEach(function(f){
          if(typeof old[f]==="number")fresh[f]=old[f];});
        G.stats[key]=fresh; fresh=freshStats();
      });
    }
    /* 選択中の駒を復元する（範囲外なら未選択の先頭） */
    if(["dice","draft","player","enemy"].indexOf(G.phase)>=0){
      if(!G.draft||!G.draft.picks||!Array.isArray(G.draft.picks.player)||
         !Array.isArray(G.draft.picks.enemy))throw new Error("bad draft");
      if((G.phase==="player"||G.phase==="enemy")&&!G.draft.complete)
        throw new Error("draft incomplete");
    }
    if(G.phase==="player"&&G.roundDraws.length){
      var ownPicks=ownPickIndices("player");
      if(ownPicks.indexOf(G.selectedPiece)<0)
        G.selectedPiece=firstUnassignedPiece();
      G.drawn=G.roundDraws[G.selectedPiece];
    }
    if(G.turnBaseline){
      ["player","enemy"].forEach(function(key){
        var b=G.turnBaseline[key];
        b.score=Math.max(0,b.score||0);
        b.shield=Math.max(0,Math.min(CFG.shieldMax,b.shield||0));
        b.focus=Math.max(0,Math.min(CFG.focusMax,b.focus||0));
      });
    }
    /* 旧バージョンの保存ログに残る言い方を、表示前に今の言い方へ直す */
    [G.log,G.events,G.turnLogLines].forEach(function(list){
      list.forEach(function(e){ if(e&&e.text)e.text=cleanWording(e.text); });
    });
    G.effectQueue.forEach(function(e){
      if(e.label)e.label=cleanWording(e.label);
      if(e.result)e.result=cleanWording(e.result);
      if(e.clause){
        if(e.clause.lead)e.clause.lead=cleanWording(e.clause.lead);
        if(e.clause.subject)e.clause.subject=cleanWording(e.clause.subject);
        if(e.clause.emptyText)e.clause.emptyText=cleanWording(e.clause.emptyText);
      }
    });
    (G.pendingSentences||[]).forEach(function(sent){
      if(sent.head)sent.head=cleanWording(sent.head);
      if(sent.final)sent.final=cleanWording(sent.final);
      (sent.clauses||[]).forEach(function(c){ if(c.text)c.text=cleanWording(c.text); });
    });
    if(G.deck.indexOf(null)>=0||G.discard.indexOf(null)>=0||G.foeDeck.indexOf(null)>=0||G.foeDiscard.indexOf(null)>=0||G.refillCards.indexOf(null)>=0||G.dealCards.indexOf(null)>=0)
      throw new Error("bad deck");
    var maxUid=0;
    [G.deck,G.discard,G.foeDeck,G.foeDiscard,G.refillCards,G.dealCards,G.player.cards,G.enemy.cards].forEach(function(list){
      list.forEach(function(c){if(c.uid>maxUid)maxUid=c.uid;});
    });
    cardUidSeq=Math.max(cardUidSeq,maxUid);
    var fx=document.getElementById("fx"); if(fx)fx.innerHTML="";
    ensureFocusCard();
    render();
    resumeRestored();
    return true;
  }catch(e){
    clearSave();
    return false;
  }
}
function resumeRestored(){
  var seq=gameSeq;
  if(G.phase==="refill"){
    /* 補充の途中で離れていたら、候補は見た済みとして
       表向き・タップ可能なまま再開する（めくり直しにしない） */
    G.refillFlipStarted=true; G.refillFlipReady=true;
  }
  if(G.phase==="dealing"){
    /* 配布の途中で離れていたら、同じ候補3枚のまま再開する。
       旧保存（配布で自分のカードが配られていた頃）は、その手札のまま開始 */
    if(!G.dealCards.length&&G.player.cards.length){
      G.busy=false; G.dealStage=null; startRound(); return;
    }
    if(!G.dealCards.length)G.dealCards=drawChoiceCards(G.player,false);
    G.busy=true; G.dealFlipStarted=false; render();
    scheduleDealFlip();
  }else if(G.phase==="draw"){
    if(G.roundDraws.length){
      /* 引いた5個は保存済みで、二重に引くことはない。
         開示が全部終わったあとに離れていたら、開示を繰り返さず
         サイコロへ進む。開示の途中（袋を揺らす間も含む）なら、
         開いた個数から続きを1個ずつ開く */
      if(!G.order||G.order.length!==2)
        G.order=G.first==="player"?["player","enemy"]:["enemy","player"];
      if(G.drawWasRevealed){
        /* 開示が全部終わっていたら、繰り返さずサイコロへ進む */
        finishDraw(); return;
      }
      G.drawAnim="revealing"; G.busy=true; render();
      scheduleDraw(flipNextDraw,reducedMotion()?350:650);
    }else{
      G.drawAnim=null; G.busy=false; render();
    }
  }else if(G.phase==="dice"){
    /* サイコロを振る演出の途中で離れていたら、決まった目を表示する */
    if(G.draft&&G.draft.stage==="rolling")finishDiceRoll();
    else{G.busy=false;render();}
  }else if(G.phase==="draft"){
    G.busy=false;render();
    scheduleCpuDraftPick();
  }else if(G.phase==="enemy"){
    G.busy=false;render();
    setTimeout(function(){if(seq===gameSeq&&!G.over&&G.phase==="enemy")aiSequence();},520);
  }else if(G.phase==="resolve"){
    resolvePhase();
  }else if(G.phase==="turnbanner"){
    G.busy=true; render();
    scheduleTurnBanner(reducedMotion()?900:1450);
  }else if(G.phase==="turnlog"){
    /* 旧保存のターン結果画面。ポップアップは廃止したので、そのまま次へ進む */
    G.busy=false;
    if(G.over){G.phase="over";G.showResult=true;render();}
    else advanceAfterTurn();
  }else if(G.phase==="roundStart"){
    resolveRoundStart();
  }else if(G.phase==="refillReveal"){
    /* 旧保存で補充めくり画面の途中だったら、めくらずそのまま次へ */
    nextRound();
  }else if(G.phase==="player"&&G.confirming){
    /* 「決定」を押した直後（演出中）に離れていたら、
       選択はすでに確定済みなのでそのまま次の操作へ進む */
    G.confirming=false; G.busy=false;
    endOperation(G.player);
  }
  else if(G.phase==="refill"&&!G.refillCards.length){
    /* 候補がないまま補充フェーズで保存されていたら、ここで引く。
       引けなければ補充なしで次へ */
    if(drawRefillCards()>0){G.busy=false;render();}
    else{enemyRefill();nextRound();}
  }
  /* player（選択途中を含む）/ refill（候補3枚表示のまま）/ over はそのまま操作可能 */
}

