"use strict";
/* ===== 進行: 操作 → まとめて解決 → ログ → ターンエンド ===== */
function queueEffect(entry){
  entry.seq=++G.queueSeq;
  entry.sourceUid=(entry.sourceUid!==undefined?entry.sourceUid:(G.chainSourceUid||null));
  entry.who=entry.who||G.chainWho||"sys";
  entry.sentenceId=(entry.sentenceId!==undefined?entry.sentenceId:G.currentSentenceId);
  if(entry.clause){
    if(entry.clause.sentenceId===undefined)entry.clause.sentenceId=entry.sentenceId;
    entry.clause.seq=entry.seq;
  }
  G.effectQueue.push(entry);
}
function startRound(){
  G.recPaidPlace=false;
  G.drawInRound=0; G.drawn=null; G.roundDraws=[]; G.selectedPiece=null;
  G.aiRemaining=[]; G.displayAssignments=null; G.displayOrder=[]; G.draft=null;
  G.enemyPlan=null;
  G.choice=emptyChoice(); G.confirming=false; G.drawnDone=false;
  G.effectQueue=[]; G.pendingFills=[]; G.pendingCardRemovals=[]; G.turnLogLines=[];
  G.pendingSentences=[]; G.currentSentenceId=null;
  /* ラウンド開始前の値を控える */
  G.turnBaseline=snapshotStats(); G.turnLogShown=0; G.turnLogFx=null; G.deltaBuffer=[];
  /* チュートリアルの成功イベント判定用に、列完成数も控える */
  if(G.tut)G.tut.rowsAtStart={player:tutRowDoneCount(G.player),
    enemy:tutRowDoneCount(G.enemy)};
  [G.player,G.enemy].forEach(function(a){
    /* 取引停止のサイコロ-1は、かけられた次のラウンドだけ有効 */
    a.dicePenaltyActive=!!a.dicePenaltyNext; a.dicePenaltyNext=false;
    a.onesShieldGained=false; a.tensFocusGained=false; a.focusShieldUsedTurn=false;
    /* 見切り: ヒントが無料になるのはラウンドごと半分だけ（開始時に決まる） */
    a.recFreeRound=a.cards.some(function(c){
      return c.def.round&&c.def.round.kind==="recFree";})&&Math.random()<0.5;
    /* 二重取りはそのターンだけ */
    a.doubleActive=false;
  });
  addLog("sys",roundLabel()+" 開始"+(roundsLeftLabel()?"（"+roundsLeftLabel()+"）":""));
  /* ポップアップはターン表示だけ: ラウンド番号を短く出して自動で消す
     （タップでも進める）。結果やログはここに出さない。
     初回のチュートリアルが始まる回だけは、説明と重なるので出さない */
  if(!IS_SIM&&!G.suppressBannerOnce){
    G.phase="turnbanner"; G.busy=true; G.fxSkip=false;
    render();
    scheduleTurnBanner(reducedMotion()?900:1450);
    return;
  }
  G.suppressBannerOnce=false;
  beginRoundEffects();
}
function scheduleTurnBanner(delay){
  if(G.bannerTimer)clearTimeout(G.bannerTimer);
  /* 実践チュートリアルの案内フェーズ（R1〜R3）は自動で消さない。
     タップで進める。R4 以降は通常どおり自動で消える */
  if(tutGuided())return;
  var seq=gameSeq;
  G.bannerTimer=setTimeout(function(){
    G.bannerTimer=null;
    if(seq!==gameSeq||G.over||G.phase!=="turnbanner")return;
    if(tutorial||homeOpen){scheduleTurnBanner(700);return;}
    beginRoundEffects();
  },delay);
}
function skipTurnBanner(){
  if(G.phase!=="turnbanner")return;
  if(G.bannerTimer){clearTimeout(G.bannerTimer);G.bannerTimer=null;}
  beginRoundEffects();
}
function beginRoundEffects(){
  G.phase="roundStart"; G.busy=false;
  applyRoundEffects();
  /* 毎ラウンド効果がなければ、盤面を一瞬見せてから抽選画面を出す形に
     せず、そのまま抽選画面へ進む（画面の明るさが跳ねて見えるため） */
  if(!IS_SIM&&!G.effectQueue.length){ nextDraw(); return; }
  render();
  if(IS_SIM){
    resolveQueueSync();
    nextDraw(); return;
  }
  var seq=gameSeq;
  var retry=function(){
    if(seq!==gameSeq||G.over||G.phase!=="roundStart")return;
    if(homeOpen){setTimeout(retry,400);return;}
    /* 実践チュートリアルの案内フェーズ（R1〜R3）は毎ラウンド効果も
       自動で流さない。案内を読んで「次へ」を押すまで待つ */
    if(tutGuided()){
      G.tut.pending=function(){
        if(seq===gameSeq&&G&&G.tut&&!G.over&&
           G.phase==="roundStart")resolveRoundStart();
      };
      render();
      return;
    }
    resolveRoundStart();
  };
  setTimeout(retry,G.effectQueue.length?300:520);
}
async function resolveRoundStart(){
  var seq=gameSeq;
  G.busy=true; G.fxSkip=false; render();
  await resolveQueueAnimated();
  if(seq!==gameSeq)return;
  G.busy=false;
  /* 勝敗はラウンド終了時点でだけ判定する。毎ラウンド効果で
     差が開いても、そのラウンドを最後までプレイする */
  nextDraw();
}
function applyRoundEffects(){
  G.glowUids=[]; G.glowTs=Date.now();
  G.deferring=true;
  var order = G.first==="player" ? [G.player,G.enemy] : [G.enemy,G.player];
  order.forEach(function(actor){
    actor.cards.forEach(function(card){
      var re=card.def.round; if(!re)return;
      /* サイコロ+1は常時、ヒント無料はラウンド開始時に決まる
         （recFreeRound）形で、開始時の処理はない */
      if(re.kind==="diceBonus"||re.kind==="recFree")return;
      G.glowUids.push(card.uid);
      G.chainSourceUid=card.uid;
      G.chainWho=actor.key==="player"?"me":"foe";
      var label=actor.name+"『"+card.def.name+"』の毎ラウンド効果";
      var v=roundValue(card);
      beginSentence(G.chainWho,"『"+card.def.name+"』毎ラウンド効果");
      if(re.kind==="shield")
        gainShield(actor,v,label,{subject:"課税 −"});
      else if(re.kind==="bonus"||re.kind==="focusInterest")
        gainBonus(actor,
          re.kind==="focusInterest"&&actor.focus>=3?v+1:v,
          label,{subject:"非課税"});
      else if(re.kind==="focusGain")
        gainFocus(actor,v,label,{subject:"コペイカ"});
      else if(re.kind==="focusDrain")
        queueEffect({kind:"focusDrain",category:2,actorKey:actor.key,
          targetKey:foe(actor).key,amount:v,label:label,
          clause:{subject:"相手のコペイカ"}});
      G.currentSentenceId=null;
    });
  });
  G.deferring=false; G.chainSourceUid=null; G.chainWho=null;
}
/* ===== 抽選フェーズ =====
   ラウンド開始時に袋の画面を出し、「5個抽選する」ボタンで1ラウンド分の
   5個を一気に引く。数字はボタンを押した瞬間に確定して保存される
   （render時の自動保存）。引いた5個はまず裏向きで並び、左から1個ずつ
   ゆっくりめくれて開示され、全部開いてからサイコロへ進む。開示中は
   タップで次の1個をすぐ開ける（全部開いたあとのタップはサイコロへ）。
   演出の途中に画面を切り替えても、復元時は開いた個数から続きが開き、
   数字が変わったり二重に引いたりしない。抽選前に離れた場合は
   抽選前のまま戻る。 */
function nextDraw(){
  if(G.over)return;
  if(G.pool.length===0){
    var winner=G.player.score===G.enemy.score?null:
      (G.player.score>G.enemy.score?"player":"enemy");
    gameOver(winner,"駒がなくなった 儲け あなた"+rub(G.player.score)+
      "／相手"+rub(G.enemy.score)+"、"+
      (winner==="player"?"勝利":winner==="enemy"?"敗北":"引き分け"));
    return;
  }
  if(IS_SIM){
    performDrawNumbers();
    /* リロールはドラフトで自分の番に使う（performDiceDraftSync内） */
    performDiceDraftSync(); beginTurn(); return;
  }
  enterDrawPhase();
}
function enterDrawPhase(){
  clearDrawTimer();
  var fx=fxLayer(); if(fx)fx.innerHTML=""; /* 前フェーズの因果ラベルを残さない */
  G.phase="draw"; G.drawn=null; G.roundDraws=[]; G.selectedPiece=null;
  G.aiRemaining=[]; G.displayAssignments=null; G.displayOrder=[]; G.draft=null;
  G.enemyPlan=null;
  G.choice=emptyChoice(); G.confirming=false; G.drawnDone=false;
  G.draftNotice=null;
  G.busy=false; G.drawAnim=null; G.drawRevealCount=0;
  G.effectQueue=[]; G.pendingFills=[]; G.pendingCardRemovals=[]; G.turnLogLines=[];
  G.pendingSentences=[]; G.currentSentenceId=null;
  /* 毎ラウンド効果が終わったあとの値を控える */
  G.turnBaseline=snapshotStats(); G.turnLogShown=0; G.turnLogFx=null; G.deltaBuffer=[];
  G.deferring=true;
  [G.player,G.enemy].forEach(function(a){a.focusShieldUsedTurn=false;});
  render();
}
function performDrawNumbers(){
  var count=Math.min(CFG.drawsPerRound,G.pool.length);
  G.roundDraws=[];
  for(var i=0;i<count;i++){
    var n=G.pool.pop(); G.poolCounts[n]--;
    G.roundDraws.push(n);
  }
  G.drawInRound=count; G.totalDraws+=count;
  G.history=G.roundDraws.slice().reverse().concat(G.history).slice(0,10);
  G.drawn=G.roundDraws.length?G.roundDraws[0]:null;
  G.selectedPiece=G.roundDraws.length?0:null;
  G.draft=null; G.enemyPlan=null;
  G.order = G.first==="player" ? ["player","enemy"] : ["enemy","player"];
  G.turnPos=0; G.drawnDone=false;
  G.effectQueue=[]; G.pendingFills=[]; G.pendingCardRemovals=[]; G.turnLogLines=[];
  /* 操作が始まる前の値を控える（抽選画面で控えた値と同じ） */
  G.turnBaseline=snapshotStats(); G.turnLogShown=0; G.turnLogFx=null; G.deltaBuffer=[];
  G.deferring=true;
  [G.player,G.enemy].forEach(function(a){a.focusShieldUsedTurn=false;});
  addLog("sys","ROUND "+G.round+" 駒 "+G.roundDraws.join("・"));
}
function clearDrawTimer(){
  if(G&&G.drawTimer){clearTimeout(G.drawTimer);G.drawTimer=null;}
}
function scheduleDraw(fn,ms){
  clearDrawTimer();
  var seq=gameSeq;
  G.drawTimer=setTimeout(function(){
    if(seq===gameSeq&&!G.over)fn();
  },ms);
}
function startDraw(){
  if(G.busy||G.phase!=="draw"||G.roundDraws.length||G.pool.length===0)return;
  G.toast=null;
  seDraw();
  performDrawNumbers();
  G.busy=true; G.fxSkip=false; G.drawRevealCount=0;
  if(reducedMotion()){
    /* 回転はせず、裏向きの5個を1個ずつ表に切り替えて開示する */
    G.drawAnim="revealing"; render();
    scheduleDraw(flipNextDraw,350);
  }else{
    G.drawAnim="spin"; render(); /* この時点で引いた5個が保存される */
    scheduleDraw(beginDrawReveal,800);
  }
}
/* 袋から出た5個を裏向きで並べ、少し置いてから1個ずつ開く */
function beginDrawReveal(){
  if(G.phase!=="draw"||!G.roundDraws.length)return;
  G.drawAnim="revealing"; render();
  scheduleDraw(flipNextDraw,reducedMotion()?300:600);
}
/* 次の1個をめくって開示する。描画し直さず既存の駒にクラスを付けるので、
   めくり済みの駒まで演出が再始動しない。全部開いたら少し置いて
   サイコロへ進む（開示が終わる前にサイコロへは進まない） */
function flipNextDraw(){
  if(G.phase!=="draw"||G.drawAnim!=="revealing"||!G.roundDraws.length)return;
  if((G.drawRevealCount||0)>=G.roundDraws.length){ markDrawRevealed(); return; }
  G.drawRevealCount=(G.drawRevealCount||0)+1;
  seFlip();
  var node=document.querySelectorAll(".keg-flip")[G.drawRevealCount-1];
  if(node)node.classList.add("is-flipped");
  else render();
  var shown=G.roundDraws.slice(0,G.drawRevealCount);
  var live=document.querySelector(".draw-live");
  if(live)live.textContent=G.drawRevealCount+"個目 "+
    G.roundDraws[G.drawRevealCount-1]+"を開示（"+
    G.drawRevealCount+"/"+G.roundDraws.length+"）";
  var ov=document.querySelector(".draw-overlay");
  if(ov)ov.setAttribute("aria-label","抽選結果を開示中 "+shown.join("・"));
  saveGame(); /* 開いた個数を保存し、離れても続きから開けるようにする */
  if(G.drawRevealCount>=G.roundDraws.length)
    scheduleDraw(markDrawRevealed,reducedMotion()?450:1150);
  else
    scheduleDraw(flipNextDraw,reducedMotion()?300:680);
}
/* 全部開いた状態。少し置いて自動でサイコロへ進み、
   タップでも進める */
function markDrawRevealed(){
  if(G.phase!=="draw"||!G.roundDraws.length)return;
  G.drawAnim="revealed"; render();
  /* 実践チュートリアルの案内フェーズ（R1〜R3）は自動でサイコロへ
     進まない。案内を読んで「次へ」を押すまで待つ */
  if(tutGuided()){
    G.tut.pending=function(){
      if(G&&G.tut&&G.phase==="draw")finishDraw();
    };
    render();
    return;
  }
  scheduleDraw(finishDraw,reducedMotion()?500:700);
}
function finishDraw(){
  clearDrawTimer();
  if(G.phase!=="draw"||!G.roundDraws.length)return;
  G.drawAnim=null; G.busy=false;
  enterDicePhase();
}
/* ===== サイコロとドラフト =====
   5個引いたら、あなたと相手がサイコロを振って大きい目が先に選ぶ
   （同点は振り直し）。先攻から交互に1個ずつ、2個ずつ選ぶ。
   残った1個は通常使われない。サイコロは駒を選ぶ順番だけを決め、
   置く順番はスレスパ型で固定する（相手の予定を表示→あなたが決める→
   相手が予定どおり動く）。得点の発生順はサイコロの勝者から交互。
   引いた5個・サイコロの目・
   選んだ駒はすべて自動保存され、途中で離れてもそのまま復元される */
function draftTargetPicks(){
  return Math.min(CFG.draftPicksEach*2,G.roundDraws.length);
}
function ownPickIndices(actorKey){
  if(G.draft&&G.draft.picks&&Array.isArray(G.draft.picks[actorKey]))
    return G.draft.picks[actorKey].slice();
  return G.roundDraws.map(function(_,i){return i;});
}
/* コペイカ消費で残り駒（ドラフトで余った1個）を取る。
   残り駒は先に取った側だけが使える */
function leftoverIndex(){
  return (G.draft&&G.draft.complete)?G.draft.leftover:null;
}
function leftoverAvailable(){
  var i=leftoverIndex();
  return i!==null&&i!==undefined&&!G.draft.leftoverTakenBy;
}
function draftTakenIndices(){
  if(!G.draft||!G.draft.picks)return [];
  return G.draft.picks.player.concat(G.draft.picks.enemy);
}
function currentDraftPicker(){
  if(!G.draft||G.draft.complete)return null;
  if(G.draft.turn>=draftTargetPicks())return null;
  return G.draft.order[G.draft.turn%2];
}
function enterDicePhase(){
  G.phase="dice"; G.busy=false; G.drawAnim=null;
  G.draft={stage:"ready",dicePlayer:null,diceEnemy:null,winner:null,
    order:[],turn:0,picks:{player:[],enemy:[]},leftover:null,leftoverTakenBy:null,
    lastPick:null,complete:false};
  G.selectedPiece=null;
  render();
}
/* 転がっている間の目の切り替え。高速点滅にならないよう270ms間隔で、
   確定した目とは無関係な目を順に見せる（結果は止まってから出る） */
var diceFaceTimer=null;
function stopDiceFaceCycle(){
  if(diceFaceTimer){clearInterval(diceFaceTimer);diceFaceTimer=null;}
}
function startDiceFaceCycle(){
  stopDiceFaceCycle();
  if(IS_SIM||reducedMotion())return;
  var seq=gameSeq;
  diceFaceTimer=setInterval(function(){
    if(seq!==gameSeq||!G||G.phase!=="dice"||!G.draft||
       G.draft.stage!=="rolling"){stopDiceFaceCycle();return;}
    document.querySelectorAll(".die.rolling").forEach(function(el){
      el.innerHTML=dieFaceHTML(1+Math.floor(Math.random()*6),false);
    });
  },270);
}
function rollDice(){
  if(G.phase!=="dice"||!G.draft)return;
  if(G.draft.stage!=="ready"&&G.draft.stage!=="tie")return;
  G.draft.dicePlayer=1+Math.floor(Math.random()*6);
  G.draft.diceEnemy=1+Math.floor(Math.random()*6);
  /* 実践チュートリアル（R1〜R3）は、あなたが先に選ぶ固定シナリオ */
  if(G.tut&&G.round<=3){G.draft.dicePlayer=6;G.draft.diceEnemy=1;}
  G.draft.winner=null; G.draft.stage="rolling";
  seDice(!reducedMotion());
  render(); /* 目はこの時点で確定して保存される */
  startDiceFaceCycle();
  /* 跳ねて転がる動き（1.4秒）が終わってから結果を出す */
  scheduleDraw(finishDiceRoll,reducedMotion()?250:1450);
}
function finishDiceRoll(){
  clearDrawTimer();
  stopDiceFaceCycle();
  if(G.phase!=="dice"||!G.draft)return;
  /* 逆転補正: 負けている側は目に加算が付く（表示は生の目＋補正チップ） */
  var totalPlayer=G.draft.dicePlayer+diceModifier(G.player);
  var totalEnemy=G.draft.diceEnemy+diceModifier(G.enemy);
  if(totalPlayer===totalEnemy){
    G.draft.stage="tie"; G.draft.winner=null;
    addLog("sys","サイコロ あなた "+totalPlayer+"／相手 "+
      totalEnemy+"、同点のため振り直し");
  }else{
    G.draft.stage="result";
    G.draft.winner=totalPlayer>totalEnemy?"player":"enemy";
    G.first=G.draft.winner;
    G.draft.order=[G.draft.winner,
      G.draft.winner==="player"?"enemy":"player"];
    G.order=G.draft.order.slice();
    addLog("sys","サイコロ あなた "+totalPlayer+"／相手 "+
      totalEnemy+"、先に選ぶのは"+(G.first==="player"?"あなた":"相手"));
  }
  G.busy=false;
  seDiceStop();
  render();
}
function enterDraftPhase(){
  if(G.phase!=="dice"||!G.draft||G.draft.stage!=="result")return;
  draftHandsOpen=false;
  draftRerollMode=false;
  G.phase="draft"; G.draft.stage="picking"; G.busy=false;
  render();
  scheduleCpuDraftPick();
}
function clearDraftTimer(){
  if(G&&G.draftTimer){clearTimeout(G.draftTimer);G.draftTimer=null;}
}
function scheduleCpuDraftPick(){
  clearDraftTimer();
  if(G.phase!=="draft"||currentDraftPicker()!=="enemy")return;
  /* 実践チュートリアルでも相手の選択は止めない。「相手が選んでいる」
     という案内は出さず、相手が選んで赤い印が付いてから一度だけ
     知らせる（案内文側）。間は通常より少しだけ長く取る */
  var seq=gameSeq;
  G.draftTimer=setTimeout(function(){
    G.draftTimer=null;
    if(seq===gameSeq&&!G.over&&G.phase==="draft"&&
       currentDraftPicker()==="enemy")cpuDraftPick();
  },G.tut?1100:(reducedMotion()?300:1000));
}
function makeDraftPick(actorKey,index){
  if(!G.draft||G.draft.complete)return false;
  if(draftTakenIndices().indexOf(index)>=0)return false;
  if(index<0||index>=G.roundDraws.length)return false;
  draftRerollMode=false;
  G.draft.picks[actorKey].push(index);
  G.draft.lastPick={actorKey:actorKey,index:index};
  G.draft.turn++;
  addLog(actorKey==="player"?"me":"foe",
    "駒"+G.roundDraws[index]+"選択（"+G.draft.picks[actorKey].length+
    "/"+CFG.draftPicksEach+"）");
  if(G.draft.turn>=draftTargetPicks()){
    G.draft.complete=true;
    var taken=draftTakenIndices(), left=null;
    G.roundDraws.forEach(function(_,i){if(taken.indexOf(i)<0)left=i;});
    G.draft.leftover=left;
    if(left!==null)addLog("sys","残り駒"+G.roundDraws[left]+"不使用");
  }
  seFlip();
  return true;
}
function playerDraftPick(index){
  if(G.phase!=="draft"||currentDraftPicker()!=="player")return;
  /* 実践チュートリアル（R1〜R3）は取る駒が固定シナリオ。
     違う駒は受け付けず、案内を出す */
  if(G.tut&&TUT_PICKS[G.round]){
    var want=TUT_PICKS[G.round].player[G.draft.picks.player.length];
    if(G.roundDraws[index]!==want){
      tutNudge("このラウンドは「"+want+"」を取ろう。");
      return;
    }
  }
  if(!makeDraftPick("player",index))return;
  tutClearNudge();
  render();
  scheduleCpuDraftPick();
}
function cpuDraftPick(){
  if(G.phase!=="draft"||currentDraftPicker()!=="enemy")return;
  /* 実践チュートリアル（R1〜R3）は相手の取る駒も固定シナリオ */
  if(G.tut&&TUT_PICKS[G.round]){
    var tutVal=TUT_PICKS[G.round].enemy[G.draft.picks.enemy.length];
    var tutIdx=G.roundDraws.indexOf(tutVal);
    if(tutIdx>=0&&draftTakenIndices().indexOf(tutIdx)<0){
      makeDraftPick("enemy",tutIdx);
      render();
      return;
    }
  }
  /* 相手も自分の番にリロールを使う（使ったら知らせが出る） */
  maybeEnemyDraftReroll();
  var taken=draftTakenIndices(), best=null;
  /* 格上げ: ドラフトの続きまで進めてみて駒の組の実額で選ぶ */
  if(foeSkill().pro){
    var proIdx=proDraftIndex();
    if(proIdx!==null)best={index:proIdx,sc:0};
  }
  if(!best)G.roundDraws.forEach(function(number,i){
    if(taken.indexOf(i)>=0)return;
    var sc=foeDraftScore(G.enemy,G.player,number);
    if(!best||sc>best.sc)best={index:i,sc:sc};
  });
  if(!best)return;
  /* 弱い相手はドラフトでミスをする（無作為な駒を取る） */
  if(foeMisses()){
    var open=G.roundDraws.map(function(_,i){return i;})
      .filter(function(i){return taken.indexOf(i)<0;});
    if(open.length)
      best={index:open[Math.floor(Math.random()*open.length)]};
  }
  makeDraftPick("enemy",best.index);
  render(); /* 相手が選んだ駒がハイライトされて見える */
}
function finishDraft(){
  if(G.phase!=="draft"||!G.draft||!G.draft.complete)return;
  /* 駒選びが終われば、R4 のリロール案内は出し終えた扱いに
     する（「次へ」で読み終わる形でなくなったため。v0.39.0） */
  if(G.tut)G.tut.rerollNoteDone=true;
  draftHandsOpen=false;
  clearDraftTimer();
  G.busy=false;
  beginTurn();
}
/* ===== アイテムの使用 =====
   リロール: ドラフトで自分の番に、まだ選ばれていない場の駒1個を
   袋から引き直す（元の駒は袋に戻る）。使っても自分の番は続き、
   そのまま駒を選べる。相手も自分の番に同じ条件で使い、使った
   ことはドラフト画面で知らせる。
   トリック: 選択していない自分の駒1個を相手の駒1個とランダムに
   交換する。相手が使う場合は、あなたの番が始まる前に交換して、
   予定表示のチップで知らせる（交換後の駒で予定が決まる）。
   二重取り: このターンの儲けと非課税が1.5倍。相手が使う場合は
   予定表示のチップと合計金額に最初から入る */
function playerCanReroll(){
  return !!G&&G.phase==="draft"&&G.draft&&!G.draft.complete&&
    currentDraftPicker()==="player"&&G.pool.length>0&&
    actorHasItem(G.player,"reroll")&&
    draftTakenIndices().length<G.roundDraws.length;
}
function performReroll(actor,index){
  if(!actorHasItem(actor,"reroll"))return null;
  if(index<0||index>=G.roundDraws.length||G.pool.length===0)return null;
  if(!consumeItem(actor,"reroll"))return null;
  var old=G.roundDraws[index];
  var drawn=G.pool.pop();
  G.poolCounts[drawn]--;
  /* 元の駒は袋に戻す（戻す位置はランダム） */
  G.pool.splice(Math.floor(Math.random()*(G.pool.length+1)),0,old);
  G.poolCounts[old]++;
  G.roundDraws[index]=drawn;
  var histIdx=G.roundDraws.length-1-index;
  if(G.history[histIdx]===old)G.history[histIdx]=drawn;
  var who=actor.key==="player"?"me":"foe";
  var text=actor.name+"がリロール：駒"+old+"→"+drawn;
  addLog(who,text);
  addEvent(who,text);
  return {old:old,drawn:drawn,index:index};
}
/* リロールを使う判断（相手AIとシミュレーションのあなた側AI共通）。
   対象はまだ選ばれていない駒だけ。相手が完全一致・列完成できる駒で、
   自分には使い道が小さいものがあればそれを引き直して止める。
   自分の未選択の駒が全部弱いときは、中盤以降に一番弱い駒を引き直す */
function decideRerollIndex(actor,opp){
  if(!actorHasItem(actor,"reroll")||!G.roundDraws.length||
     G.pool.length===0)return null;
  var taken=draftTakenIndices();
  var values=G.roundDraws.map(function(n,i){
    if(taken.indexOf(i)>=0)return null;
    return {own:draftPieceValue(actor,n),opp:draftPieceValue(opp,n),
      threat:(function(o){return o.exact||o.row;})(draftOpp(opp,n))};
  });
  var threat=null;
  values.forEach(function(v,i){
    if(v&&v.threat&&v.own<500&&
       (!threat||v.opp-v.own>values[threat].opp-values[threat].own))
      threat=i;
  });
  if(threat!==null)return threat;
  var open=values.filter(function(v){return v;});
  if(!open.length)return null;
  var bestOwn=Math.max.apply(null,open.map(function(v){return v.own;}));
  if(bestOwn<150&&(G.round>=4||isFinalRound())){
    var worst=null;
    values.forEach(function(v,i){
      if(v&&(worst===null||v.own<values[worst].own||
         (v.own===values[worst].own&&v.opp>values[worst].opp)))worst=i;
    });
    return worst;
  }
  return null;
}
/* 相手のリロール（ドラフトで相手の番に判定する）。
   使ったらドラフト画面に知らせを出す */
function maybeEnemyDraftReroll(){
  var notices=[];
  for(var guard=0;guard<CFG.itemMax;guard++){
    /* 弱い相手はリロールを見送ることがある */
    if(foeMisses())break;
    var idx=decideRerollIndex(G.enemy,G.player);
    if(idx===null)break;
    var res=performReroll(G.enemy,idx);
    if(!res)break;
    notices.push("相手がリロール：駒"+res.old+"→"+res.drawn);
  }
  if(notices.length)G.draftNotice=notices.join("／");
  return notices.length>0;
}
function useRerollPiece(index){
  if(!playerCanReroll())return;
  if(draftTakenIndices().indexOf(index)>=0)return;
  var res=performReroll(G.player,index);
  if(!res)return;
  seItemUse();
  seDraw();
  draftRerollMode=false;
  G.draftNotice="リロール：駒"+res.old+"→"+res.drawn;
  render();
}
/* 二重取りを使う判断（相手AIとシミュレーションのあなた側AI共通）。
   儲けと非課税の見込み合計が大きいターンに使い、最終ラウンドは
   残しても意味がないので小さくても使う */
function decideDoubleUse(score,bonus){
  var total=(score||0)+(bonus||0);
  if(total>=9)return true;
  if(isFinalRound()&&total>=3)return true;
  return false;
}
/* すでに行き先を割り当て済みの駒。トリックの交換対象にはしない
   （割り当てた駒まで入れ替わると、決めた配置が壊れてしまうため）。
   あなたは選択中の割り当て（置く・破棄）と強制割当の選択、
   相手は予定（G.enemyPlan）のうち実行済みの手の駒だけ。
   予定は予告にすぎず、未実行の手はトリックで交換したあと
   新しい駒で決め直されるので、対象から外すと相手の駒が
   常に全て「割り当て済み」になりトリックが使えなくなる */
function trickAssignedIndices(actorKey){
  var out={};
  if(actorKey==="player"){
    if(G.choice&&G.choice.pieces)
      Object.keys(G.choice.pieces).forEach(function(k){
        if(G.choice.pieces[k])out[k]=true;});
    if(G.choice&&G.choice.focusWild!==null&&
       G.choice.focusWild!==undefined)
      out[G.choice.focusWild]=true;
  }else if(G.enemyPlan&&G.enemyPlan.actions){
    var planDone=G.enemyPlan.done||0;
    G.enemyPlan.actions.forEach(function(e,idx){
      if(idx<planDone&&e&&(e.type==="fill"||e.type==="discard")&&
         e.piece!==null&&e.piece!==undefined)out[e.piece]=true;});
  }
  return out;
}
/* トリックで交換できる駒: 自分側は選択中の駒と残り駒と
   割り当て済みの駒を除く。相手側も残り駒と割り当て済みの駒を
   除く（コペイカで取った駒は交換の対象にしない） */
function trickOwnCandidates(actorKey,selectedPiece){
  if(!G.draft||!G.draft.picks)return [];
  var leftover=G.draft.leftover;
  var assigned=trickAssignedIndices(actorKey);
  return (G.draft.picks[actorKey]||[]).filter(function(i){
    return i!==selectedPiece&&i!==leftover&&!assigned[i];});
}
function trickFoeCandidates(actorKey){
  var foeKey=actorKey==="player"?"enemy":"player";
  if(!G.draft||!G.draft.picks)return [];
  var leftover=G.draft.leftover;
  var assigned=trickAssignedIndices(foeKey);
  return (G.draft.picks[foeKey]||[]).filter(function(i){
    return i!==leftover&&!assigned[i];});
}
function performTrick(actorKey,selectedPiece,forceOwn){
  var actor=G[actorKey];
  if(!actorHasItem(actor,"trick"))return null;
  var foeCands=trickFoeCandidates(actorKey);
  if(!foeCands.length)return null;
  var ownIndex;
  if(forceOwn===null||forceOwn===undefined){
    var ownCands=trickOwnCandidates(actorKey,selectedPiece);
    if(!ownCands.length)return null;
    ownIndex=ownCands[Math.floor(Math.random()*ownCands.length)];
  }else{
    /* プレイヤーの実操作専用: 選択中の駒そのものを交換に出す */
    if((G.draft.picks[actorKey]||[]).indexOf(forceOwn)<0)return null;
    if(forceOwn===G.draft.leftover)return null;
    ownIndex=forceOwn;
  }
  if(!consumeItem(actor,"trick"))return null;
  var foeIndex=foeCands[Math.floor(Math.random()*foeCands.length)];
  var foeKey=actorKey==="player"?"enemy":"player";
  var ownPos=G.draft.picks[actorKey].indexOf(ownIndex);
  var foePos=G.draft.picks[foeKey].indexOf(foeIndex);
  G.draft.picks[actorKey][ownPos]=foeIndex;
  G.draft.picks[foeKey][foePos]=ownIndex;
  return {ownIndex:ownIndex,foeIndex:foeIndex,
    ownNumber:G.roundDraws[ownIndex],foeNumber:G.roundDraws[foeIndex]};
}
/* トリックを使う判断（相手AIとシミュレーションのあなた側AI共通）。
   交換はランダムなので、相手の駒の平均の価値が自分の交換候補の
   平均より十分高いときだけ使う */
function decideTrickUse(actor,opp,selectedPiece){
  if(!actorHasItem(actor,"trick"))return false;
  var ownCands=trickOwnCandidates(actor.key,selectedPiece);
  var foeCands=trickFoeCandidates(actor.key);
  if(!ownCands.length||!foeCands.length)return false;
  function avg(cands,who){
    return cands.reduce(function(a,i){
      return a+draftPieceValue(who,G.roundDraws[i]);},0)/cands.length;
  }
  var gain=avg(foeCands,actor)-avg(ownCands,actor);
  return gain>=(isFinalRound()?120:250);
}
/* 相手の予定を用意する。トリックはあなたの番が始まる前だけ判定し、
   交換してから予定を決める（予定表示の先頭チップで知らせる）。
   あなたの番の途中で予定を作り直す場合はトリックを判定しない */
function ensureEnemyPlan(allowTrick){
  if(G.enemyPlan)return G.enemyPlan;
  var trickEntry=null;
  if(allowTrick&&!foeMisses()&&decideTrickUse(G.enemy,G.player,null)){
    var res=performTrick("enemy",null);
    if(res){
      var text="相手がトリック：相手の駒"+res.ownNumber+
        "とあなたの駒"+res.foeNumber+"を交換";
      addLog("foe",text);
      addEvent("foe",text);
      G.toast={text:text,ts:Date.now()};
      trickEntry={type:"itemTrick",piece:null,number:null,
        ci:null,r:null,c:null,cellNum:null,exact:false,rowDone:false,
        roleTotal:0,effect:false,score:0,bonus:0,shield:0,focus:0,
        steal:0,dice:false,mini:0,wild:false,
        trickMine:res.ownNumber,trickYours:res.foeNumber};
    }
  }
  G.enemyPlan=planEnemyTurn();
  if(trickEntry)G.enemyPlan.actions.unshift(trickEntry);
  return G.enemyPlan;
}
/* あなたのトリック（アイテムボタンから）。交換したら相手の予定は
   新しい駒で決め直され、予定表示がその場で変わる。
   相手が先に使ったトリックのチップは予定に残す */
function playerUseTrick(){
  if(!playerCanSelect())return false;
  if(G.selectedPiece===null||G.selectedPiece===undefined)return false;
  var res=performTrick("player",G.selectedPiece,G.selectedPiece);
  if(!res)return false;
  seItemUse();
  /* 交換に出した駒の行き先と強制割当の選択は戻す */
  if(G.choice.pieces[res.ownIndex])unassignPiece(res.ownIndex);
  if(G.choice.focusWild===res.ownIndex)G.choice.focusWild=null;
  /* 選択は受け取った駒へ引き継ぐ */
  G.selectedPiece=res.foeIndex;
  G.drawn=G.roundDraws[res.foeIndex];
  var oldPlan=G.enemyPlan;
  var trickEntry=oldPlan?oldPlan.actions.filter(function(e){
    return e.type==="itemTrick";})[0]:null;
  G.enemyPlan=planEnemyTurn();
  if(trickEntry)G.enemyPlan.actions.unshift(trickEntry);
  var text="トリック：自分の駒"+res.ownNumber+
    "と相手の駒"+res.foeNumber+"を交換";
  addLog("me",text);
  addEvent("me",text);
  G.toast={text:text,ts:Date.now()};
  G.overlay=null;
  render();
  return true;
}
/* あなたの二重取り（アイテムボタンから）。「決定」までは
   選び直せる選択として扱い、実際に消費するのは確定したとき */
function playerToggleDouble(){
  if(!playerCanSelect())return false;
  if(G.choice.doubleItem){
    G.choice.doubleItem=false;
    seClick();
  }else{
    if(!actorHasItem(G.player,"double"))return false;
    G.choice.doubleItem=true;
    seItemUse();
  }
  G.overlay=null;
  G.toast=null;
  render();
  return true;
}
/* シミュレーション用: サイコロとドラフトを同期で済ませる */
function performDiceDraftSync(){
  var dp=0,de=0,bp=diceModifier(G.player),be=diceModifier(G.enemy);
  do{dp=1+Math.floor(Math.random()*6)+bp;de=1+Math.floor(Math.random()*6)+be;}
  while(dp===de);
  var winner=dp>de?"player":"enemy";
  G.first=winner;
  G.draft={stage:"picking",dicePlayer:dp,diceEnemy:de,winner:winner,
    order:[winner,winner==="player"?"enemy":"player"],turn:0,
    picks:{player:[],enemy:[]},leftover:null,leftoverTakenBy:null,lastPick:null,complete:false};
  G.order=G.draft.order.slice();
  while(!G.draft.complete){
    var picker=currentDraftPicker();
    var actor=G[picker], opp=foe(actor), taken=draftTakenIndices(), best=null;
    /* リロールは自分の番に、まだ選ばれていない駒だけ引き直す
       （本編のドラフトと同じ条件・同じ判断）。
       弱い相手はリロールを見送ることがある */
    for(var guard=0;guard<CFG.itemMax;guard++){
      if(picker==="enemy"&&foeMisses())break;
      var ri=decideRerollIndex(actor,opp);
      if(ri===null||!performReroll(actor,ri))break;
    }
    taken=draftTakenIndices();
    /* 格上げ: ドラフトの続きまで進めてみて駒の組の実額で選ぶ */
    if(picker==="enemy"&&foeSkill().pro){
      var proIdx2=proDraftIndex();
      if(proIdx2!==null)best={index:proIdx2,sc:0};
    }
    if(!best)G.roundDraws.forEach(function(number,i){
      if(taken.indexOf(i)>=0)return;
      var sc=picker==="enemy"?foeDraftScore(actor,opp,number)
        :draftScore(actor,opp,number);
      if(!best||sc>best.sc)best={index:i,sc:sc};
    });
    if(!best)break;
    /* 弱い相手はドラフトでミスをする（無作為な駒を取る） */
    if(picker==="enemy"&&foeMisses()){
      var openIdx=G.roundDraws.map(function(_,i){return i;})
        .filter(function(i){return taken.indexOf(i)<0;});
      if(openIdx.length)
        best={index:openIdx[Math.floor(Math.random()*openIdx.length)]};
    }
    makeDraftPick(picker,best.index);
  }
}
/* 演出中のタップ: 袋を揺らす間なら裏向きの5個を出し、開示中は次の
   1個をすぐ開く。全部開いたあとはサイコロへ進む */
function skipDraw(){
  if(G.phase!=="draw"||!G.roundDraws.length)return;
  /* タップで進めたら、チュートリアルの待ち（次へ）も解く */
  if(G.tut)G.tut.pending=null;
  if(G.drawAnim==="spin")beginDrawReveal();
  else if(G.drawAnim==="revealing"&&
      (G.drawRevealCount||0)<G.roundDraws.length)flipNextDraw();
  else finishDraw();
}
/* 行動の順番（スレスパ型）: 駒を取る順番はサイコロのドラフトで
   決まるが、置く順番は固定する。ドラフトが終わったらまず相手の
   予定を決めて盤面に表示し、あなたはそれを見て決める。あなたが
   終えたら相手が予定どおりに動き、効果はまとめて発生する。
   課税は効果発生の順番（課税→儲け）で、そのラウンドの儲け全体に
   かかるので、置く順番が変わっても課税の効き方は変わらない */
function beginTurn(){
  if(G.over)return;
  G.choice=emptyChoice(); G.confirming=false; G.drawnDone=false;
  ensureEnemyPlan(true);
  G.order=["player","enemy"]; G.turnPos=0;
  G.phase="player"; G.busy=false; G.fxSkip=false;
  var picks=ownPickIndices("player");
  G.selectedPiece=picks.length?picks[0]:null;
  G.drawn=G.selectedPiece!==null?G.roundDraws[G.selectedPiece]:null;
  /* 自由区間（R4〜R9）のマーシャのコメント（v0.40.0）。
     毎ターンではなく、あなたの番の初めにだけ出す。終盤は
     残り2ラウンド／残り1ラウンドで専用の台詞（各1回）、
     それ以外は R5・R7（延長は奇数ラウンド）で汎用の台詞を
     ランダムに出し、直前と同じ行は続けない */
  if(G.tut&&G.round>=4){
    var ft=null;
    if(G.round===CFG.maxRounds-1)ft=TUT_MASHA_LATE_LINES[0];
    else if(G.round===CFG.maxRounds)ft=TUT_MASHA_LATE_LINES[1];
    else if(G.round===5||G.round===7||
            (G.round>CFG.maxRounds&&G.round%2===1)){
      var fi;
      do{ fi=Math.floor(Math.random()*TUT_MASHA_FREE_LINES.length); }
      while(TUT_MASHA_FREE_LINES.length>1&&fi===G.tut.lastFreeIdx);
      G.tut.lastFreeIdx=fi;
      ft=TUT_MASHA_FREE_LINES[fi];
    }
    if(ft)G.tut.freeText={round:G.round,text:ft};
  }
  render();
}
function beginEnemyTurn(){
  if(G.over)return;
  /* あなたの番が終われば、R4 の二重取り案内は出し終えた扱い
     にする（「次へ」で読み終わる形でなくなったため。v0.39.0） */
  if(G.tut)G.tut.doubleNoteDone=true;
  ensureEnemyPlan(false);
  G.turnPos=1;
  G.phase="enemy";
  G.aiRemaining=G.enemyPlan.actions.slice(G.enemyPlan.done||0)
    .filter(function(e){return e.piece!==null&&e.piece!==undefined;})
    .map(function(e){return e.piece;});
  G.selectedPiece=null;
  G.drawn=G.aiRemaining.length?G.roundDraws[G.aiRemaining[0]]:null;
  render();
  if(IS_SIM)return;
  /* 実践チュートリアルの案内フェーズ（R1〜R3）は相手の番も自動で
     始めない。案内を読んで「次へ」を押すまで待つ */
  if(tutGuided()){
    G.tut.pending=function(){
      if(G&&G.tut&&!G.over&&G.phase==="enemy")aiSequence();
    };
    render();
    return;
  }
  var seq=gameSeq;
  setTimeout(function(){ if(seq===gameSeq&&!G.over&&G.phase==="enemy")aiSequence(); },460);
}
/* 操作フェーズ終了。あなたのあとは相手が予定どおり動き、
   両者終わったら解決フェーズへ */
function endOperation(actor){
  if(G.over)return;
  G.choice=emptyChoice(); G.selectedPiece=null;
  if(actor.key==="player"&&G.enemyPlan&&!G.enemyPlan.executed)
    beginEnemyTurn();
  else resolvePhase();
}
/* 効果の発生順: 防御・追加得点・コペイカ（category 0）→得点（1）→妨害（2）。
   得点は先攻側から1つずつ交互に発生する（同じ側の中では選んだ順）。
   最終ラウンドでも残りの効果は全部発生させ、ラウンド終了時点の
   金額で判定する。同額なら延長ラウンドで決着する */
function sortQueue(){
  var rank={player:0,enemy:0};
  G.effectQueue.slice().sort(function(a,b){return (a.seq||0)-(b.seq||0);})
    .forEach(function(e){
      if(e.category===1&&e.scoreRank===undefined)e.scoreRank=rank[e.actorKey]++;
      else if(e.category===1&&e.scoreRank>=rank[e.actorKey])
        rank[e.actorKey]=e.scoreRank+1;
    });
  var firstKey=G.first;
  G.effectQueue.sort(function(a,b){
    if(a.category!==b.category)return a.category-b.category;
    if(a.category===1){
      var ar=a.scoreRank||0, br=b.scoreRank||0;
      if(ar!==br)return ar-br;
      var af=a.actorKey===firstKey?0:1, bf=b.actorKey===firstKey?0:1;
      if(af!==bf)return af-bf;
    }
    return (a.seq||0)-(b.seq||0);
  });
}
function applyQueuedEffect(entry){
  var actor=G[entry.actorKey], target=G[entry.targetKey];
  G.currentOutcome={chain:[],changes:[],scores:[],effectNames:[],notes:[]};
  G.chainSourceUid=entry.sourceUid||null;
  G.chainWho=entry.who||"sys";
  /* 儲け・非課税の金額は、キューに入れた時点で二重取りの
     1.5倍が既に掛かっている。解決時に gainScore/gainBonus が
     もう一度掛けないよう、その間だけ doubleActive を外す */
  if(entry.kind==="score"||entry.kind==="bonus"){
    var savedDouble=actor.doubleActive;
    actor.doubleActive=false;
    if(entry.kind==="score")
      gainScore(actor,entry.amount,entry.label,entry.token,entry.clause);
    else gainBonus(actor,entry.amount,entry.label,entry.clause);
    actor.doubleActive=savedDouble;
  }
  else if(entry.kind==="shield")gainShield(actor,entry.amount,entry.label,entry.clause);
  else if(entry.kind==="shieldPct"){
    /* %課税: 相手のそのラウンドの儲け（キューに残っている得点効果の
       合計）の pct% を、そのまま課税の点数に換算してかける。
       得点効果は category 1 で %課税（category 0）より後に発生するので、
       この時点では全額がキューに残っている。相手の儲けが大きい
       ラウンドほど課税も大きく、小さいラウンドでは空振りになる */
    var foeGross=0;
    G.effectQueue.forEach(function(e){
      if(e.kind==="score"&&e.actorKey===target.key)foeGross+=e.amount;
    });
    var taxPts=Math.round(foeGross*(entry.pct||0)/100);
    G.pctTaxPts=(G.pctTaxPts||0)+taxPts;
    if(taxPts>0){
      var pctClause=Object.assign({},entry.clause||{},
        {boosted:true,subject:"課税 −"});
      gainShield(actor,taxPts,entry.label,pctClause);
    }else{
      if(!appendClause(entry.clause,"課税なし"))
        addLog(entry.who,entry.label+" → 相手の儲けがなく課税なし");
      pushChain({cause:entry.label,result:"相手の儲けがなく、課税なし",
        delta:"0",targetKey:actor.key,targetKind:"shield",kind:"info",
        noToken:true,who:entry.who});
    }
  }
  else if(entry.kind==="scorePct"){
    /* %儲け: 自分のそのラウンドの儲け（キューに残っている自分の
       得点効果の合計）の pct% を追加の儲けとして得る。追加分も
       通常の儲けと同じく相手の課税で引かれる */
    var ownGross=0;
    G.effectQueue.forEach(function(e){
      if(e.kind==="score"&&e.actorKey===actor.key)ownGross+=e.amount;
    });
    var pctGain=Math.round(ownGross*(entry.pct||0)/100);
    G.pctScorePts=(G.pctScorePts||0)+pctGain;
    if(pctGain>0){
      var savedDouble2=actor.doubleActive;
      actor.doubleActive=false;
      gainScore(actor,pctGain,entry.label,"+"+rub(pctGain),entry.clause);
      actor.doubleActive=savedDouble2;
    }else{
      if(!appendClause(entry.clause,"儲けなし"))
        addLog(entry.who,entry.label+" → 儲けなし");
      pushChain({cause:entry.label,result:"儲けなし",
        delta:"0",targetKey:actor.key,targetKind:"score",kind:"info",
        noToken:true,who:entry.who});
    }
  }
  else if(entry.kind==="focus")gainFocus(actor,entry.amount,entry.label,entry.clause);
  else if(entry.kind==="focusDrain"){
    var before=target.focus;
    target.focus=Math.max(0,target.focus-entry.amount);
    var drained=before-target.focus;
    recordDelta(entry.sentenceId,target.key,"focus",-drained,
      drained===0?"コペイカは0":null);
    var drainSubject=(entry.clause&&entry.clause.subject)||"相手のコペイカ";
    if(!appendClause(entry.clause,drained>0
        ?drainSubject+"-"+drained
        :drainSubject+"は0"))
      addLog(entry.who,entry.label+" → "+target.name+"のコペイカ-"+drained);
    pushChain({cause:entry.label,
      result:drained>0?target.name+"のコペイカ-"+drained
        :target.name+"のコペイカは0",
      delta:"コペイカ-"+drained,targetKey:target.key,targetKind:"focus",
      kind:"bad",noToken:drained===0});
  }
  else if(entry.kind==="focusSteal"){
    /* 数字泥棒: 相手のコペイカを奪って自分のコペイカにする（上限を超えた分は消える） */
    var drainedF=Math.min(target.focus,entry.amount);
    target.focus-=drainedF;
    var gainedF=Math.min(CFG.focusMax-actor.focus,drainedF);
    actor.focus+=gainedF;
    if(drainedF>0)recordDelta(entry.sentenceId,target.key,"focus",-drainedF);
    recordDelta(entry.sentenceId,actor.key,"focus",gainedF,
      gainedF===0?(drainedF>0?"コペイカは上限":"相手のコペイカは0"):null);
    if(gainedF>0){
      G.stats[actor.key].focusGain+=gainedF;
      G.focusFlash={actorKey:actor.key,ts:Date.now()};
    }
    var stealText=drainedF===0?"相手のコペイカは0"
      :"相手のコペイカ-"+drainedF+(gainedF>0?"・コペイカ+"+gainedF:"・コペイカは上限");
    if(!appendClause(entry.clause,
        ((entry.clause&&entry.clause.lead)||"")+(entry.clause&&entry.clause.lead?" ":"")+stealText))
      addLog(entry.who,entry.label+" → "+stealText);
    pushChain({cause:entry.label,result:stealText,
      delta:drainedF>0?"コペイカ"+drainedF+"枚を奪う":"空振り",
      targetKey:target.key,targetKind:"focus",kind:"bad",noToken:drainedF===0});
  }
  else if(entry.kind==="dicePenalty"){
    /* 取引停止: 相手は次のラウンド、サイコロの出目1↓（重なっても1まで） */
    target.dicePenaltyNext=true;
    var penText="相手は次のラウンド、サイコロの出目1↓";
    if(!appendClause(entry.clause,
        ((entry.clause&&entry.clause.lead)||"")+(entry.clause&&entry.clause.lead?" ":"")+penText))
      addLog(entry.who,entry.label+" → "+target.name+"は次のラウンド、サイコロの出目1↓");
    pushChain({cause:entry.label,
      result:target.name+"は次のラウンド、サイコロの出目1↓",
      delta:"出目1↓",targetKey:target.key,targetKind:"dice",kind:"bad"});
  }
  else if(entry.kind==="note"){
    pushChain({cause:entry.label,result:entry.result,delta:entry.delta||"0",
      targetKey:entry.targetKey,targetKind:"card",kind:"info",noToken:true});
    if(!appendClause(entry.clause,(entry.clause&&entry.clause.lead)||entry.result))
      addLog(entry.who,entry.label+" → "+entry.result);
  }
  var chain=G.currentOutcome.chain;
  G.currentOutcome=null; G.chainSourceUid=null; G.chainWho=null;
  return chain;
}
function resolveQueueSync(){
  G.deferring=false;
  sortQueue();
  while(G.effectQueue.length){
    var entry=G.effectQueue.shift();
    var chain=applyQueuedEffect(entry);
    if(entry.sentenceId===null||entry.sentenceId===undefined){
      /* 旧バージョンの保存から再開した場合だけ、従来の行のまま出す */
      chain.forEach(function(e,ci){
        G.turnLogLines.push({who:e.who,text:e.cause+" → "+e.result,
          deltas:ci===0&&Array.isArray(G.deltaBuffer)?G.deltaBuffer.splice(0):[]});
      });
      if(chain.length)addEventBlock(chain);
    }
  }
  flushSentences();
  finishResolveState();
}
/* リザルトの間隔: 効果1つごとに、バーがスライドし終わって
   チップと金額を読み取れるまで待ってから次へ進む（タップで早送り可）。
   バーのスライドと金額の数え上がりはどちらもFX_SLIDE_MS。
   見せ方は側ごとにまとめる: あなたの効果を全部見せてから、
   相手の効果を全部見せる（ラベルは出さず、反対側のカードは
   静かに落とす）。
   ただし効果の計算そのものは従来の順序（課税・非課税・コペイカ→
   儲け→妨害）で先に確定させる。先にあなたの分だけ計算すると、
   相手がかけた課税があなたの儲けから引かれなくなるなど、
   結果そのものが変わってしまうため。計算で確定した増減を
   1つずつ記録しておき、表示用の値（G.displayStats）に
   あなたの分→相手の分の順で足し直して再生するので、
   最終的な金額・課税・コペイカは計算結果と必ず一致する */
var FX_SLIDE_MS=1700, FX_DWELL_MS=2250, FX_BIG_DWELL_MS=3000;
var FX_SIDE_INTRO_MS=600, FX_SIDE_GAP_MS=350;
function cloneStats(s){
  return {player:{score:s.player.score,shield:s.player.shield,
            focus:s.player.focus},
          enemy:{score:s.enemy.score,shield:s.enemy.shield,
            focus:s.enemy.focus}};
}
/* リザルト再生中は、盤面の金額・課税・コペイカを表示用の値で出す */
function displayStat(actor,kind){
  return G.displayStats?G.displayStats[actor.key][kind]:actor[kind];
}
async function sleepFx(ms){
  var waited=0;
  while(waited<ms&&!G.fxSkip){
    if(homeOpen){await sleep(250);continue;}
    var step=Math.min(100,ms-waited);
    await sleep(step); waited+=step;
  }
}
async function resolveQueueAnimated(){
  G.deferring=false;
  sortQueue();
  var fallback=rectOf(document.getElementById("centerBand"));
  var startState=snapshotStats();
  var penaltyBefore={player:!!G.player.dicePenaltyNext,
                     enemy:!!G.enemy.dicePenaltyNext};
  /* まず従来の順序で全部計算し、効果ごとの増減を記録する */
  var steps=[];
  while(G.effectQueue.length){
    var entry=G.effectQueue.shift();
    var before=snapshotStats();
    var chain=applyQueuedEffect(entry);
    if(entry.sentenceId===null||entry.sentenceId===undefined){
      /* 旧バージョンの保存から再開した場合だけ、従来の行のまま出す */
      chain.forEach(function(e,ci){
        G.turnLogLines.push({who:e.who,text:e.cause+" → "+e.result,
          deltas:ci===0&&Array.isArray(G.deltaBuffer)?G.deltaBuffer.splice(0):[]});
      });
      if(chain.length)addEventBlock(chain);
    }
    steps.push({entry:entry,chain:chain,before:before,
      after:snapshotStats(),
      side:entry.actorKey==="player"||entry.actorKey==="enemy"
        ?entry.actorKey:(entry.who==="me"?"player":"enemy")});
  }
  flushSentences();
  if(!steps.length){ finishResolveState(); return; }
  /* 計算中に付いた反応は消し、再生する効果に合わせて出し直す */
  G.focusFlash=null; G.scoreShake=null; G.glowUids=[];
  G.displayStats=cloneStats(startState);
  G.displayPenalty=penaltyBefore;
  G.barFx=null;
  var sides=["player","enemy"];
  for(var si=0;si<sides.length;si++){
    var side=sides[si];
    var sideSteps=steps.filter(function(s){return s.side===side;});
    if(!sideSteps.length)continue;
    if(G.fxSkip)break;
    /* 側の切り替え: ラベルとカードの明暗を先に見せてから始める */
    G.resolveSide=side; G.barFx=null;
    render();
    await sleepFx(reducedMotion()?400:FX_SIDE_INTRO_MS);
    for(var i=0;i<sideSteps.length;i++){
      if(G.fxSkip)break;
      var step=sideSteps[i];
      var dispBefore=cloneStats(G.displayStats);
      ["player","enemy"].forEach(function(key){
        ["score","shield","focus"].forEach(function(kind){
          G.displayStats[key][kind]+=
            step.after[key][kind]-step.before[key][kind];
        });
      });
      if(step.entry.kind==="dicePenalty"&&G.displayPenalty)
        G.displayPenalty[step.entry.targetKey]=true;
      /* 結果はポップアップではなく盤面のバーで見せる: 境目が動き、
         増えた部分が光り、「+いくら／課税 −いくら」のチップが出る。
         内訳の文章は盤面に出さず、ログボタンからだけ見られる */
      setBarFx(dispBefore,step.chain,cloneStats(G.displayStats));
      render(); /* 確定済みの結果が保存されるので、途中で離れても
                   効果が二重に発生することはない */
      animateAmounts(dispBefore,cloneStats(G.displayStats));
      /* お金の増減音: このステップで動いた金額に合わせる
         （発生側を優先し、相手側だけ動いたときはそちらで鳴らす） */
      var foeKey=step.side==="player"?"enemy":"player";
      var dSide=G.displayStats[step.side].score-dispBefore[step.side].score;
      var dFoe=G.displayStats[foeKey].score-dispBefore[foeKey].score;
      if(dSide>0||(dSide===0&&dFoe>0))seMoneyGain();
      else if(dSide<0||(dSide===0&&dFoe<0))seMoneyLoss();
      /* マイナス効果の音: 課税がかかった／妨害（コペイカ奪取・
         コペイカ減少・サイコロ出目1↓）が発動した／儲けが課税で
         引かれたステップでは、金額の音とは別に低い専用の音を鳴らす */
      var minusFired=step.chain.some(function(e){
        return e.kind==="bad"||e.delta==="引かれた"||
          (typeof e.delta==="string"&&e.delta.indexOf("課税 −")===0);});
      if(minusFired)seMinusEffect();
      if(step.chain.length&&!reducedMotion())
        await animateChain(step.chain,fallback);
      else if(step.chain.length)await sleepFx(550);
      else await sleepFx(700);
    }
    if(G.fxSkip)break;
    /* 次の側へ移る前に、最後のチップが引く間を置く */
    if(si===0&&steps.some(function(s){return s.side==="enemy";}))
      await sleepFx(reducedMotion()?200:FX_SIDE_GAP_MS);
  }
  if(!G.fxSkip)await sleepFx(reducedMotion()?150:FX_SIDE_GAP_MS);
  /* 再生が終わったら表示用の値を外し、確定した値そのものを出す。
     列完成で終了したカードもここで初めて手札から外れる */
  G.displayStats=null; G.displayPenalty=null;
  G.resolveSide=null; G.barFx=null;
  finishResolveState();
  render();
}
/* その人のカード全体で完成済みの列の数 */
function tutRowDoneCount(actor){
  var n=0;
  actor.cards.forEach(function(card){
    card.rowDone.forEach(function(d){if(d)n++;});});
  return n;
}
function finishResolveState(){
  G.pendingFills=[];
  G.pendingCardRemovals.forEach(function(rem){
    var actor=G[rem.actorKey];
    for(var i=0;i<actor.cards.length;i++){
      if(actor.cards[i].uid===rem.uid){
        var card=actor.cards.splice(i,1)[0];
        card.pendingDone=false;
        discardOf(actor).push(card);
        break;
      }
    }
  });
  G.pendingCardRemovals=[];
  ensureFocusCard();
  /* 自由区間（R4〜）の成功イベントへのマーシャのコメント
     （v0.40.0）。列完成か、そのラウンドの儲けが列完成分
     （CFG.rowScore）以上だった時だけ、結果表示の間に出す。
     小さな加点では出さない。両方に当てはまる時はあなた側を
     優先し、同じ行は続けて出さない */
  if(G.tut&&G.phase==="resolve"&&G.round>=4&&
     G.tut.eventRound!==G.round&&G.turnBaseline&&G.tut.rowsAtStart){
    var pGain=G.player.score-G.turnBaseline.player.score;
    var eGain=G.enemy.score-G.turnBaseline.enemy.score;
    var pRows=tutRowDoneCount(G.player)-G.tut.rowsAtStart.player;
    var eRows=tutRowDoneCount(G.enemy)-G.tut.rowsAtStart.enemy;
    var pool=null,lastKey=null;
    if(pRows>0||pGain>=CFG.rowScore){
      pool=TUT_MASHA_GOOD_LINES; lastKey="lastGoodIdx";
    }else if(eRows>0||eGain>=CFG.rowScore){
      pool=TUT_MASHA_FOE_GOOD_LINES; lastKey="lastFoeGoodIdx";
    }
    if(pool){
      var gi;
      do{ gi=Math.floor(Math.random()*pool.length); }
      while(pool.length>1&&gi===G.tut[lastKey]);
      G.tut[lastKey]=gi;
      G.tut.eventRound=G.round;
      G.tut.eventText={round:G.round,text:pool[gi]};
    }
  }
}
/* 勝敗判定はラウンド終了時点でだけ行う。全CFG.maxRoundsラウンドを
   終えた時点で多く稼いだ方の勝ち。同額なら延長ラウンドを
   決着がつくまで続ける（延長中も毎ラウンド終了時点で判定）。
   旧ルールの保存（目標到達制でmaxRoundsを超えて進行中）から
   再開した場合も、そのラウンドの終了時点で判定して終わる */
function checkWin(){
  if(G.over)return true;
  if(G.round<CFG.maxRounds)return false;
  if(G.player.score===G.enemy.score){
    /* 同額なら延長へ。ログはそのラウンドに1回だけ出す */
    if(G.tieLoggedRound!==G.round){
      G.tieLoggedRound=G.round;
      var tieText="両者"+rub(G.player.score)+"で同額 延長ラウンドへ";
      addLog("sys",tieText);
      G.turnLogLines.push({who:"sys",text:tieText});
      addEvent("sys",tieText);
    }
    return false;
  }
  G.over=true;
  recordFinishedMatch();
  G.winner=G.player.score>G.enemy.score?"player":"enemy";
  var text=(isExtensionRound()?"延長戦の結果 ":"最終結果 ")+
    "あなた"+rub(G.player.score)+"／相手"+rub(G.enemy.score)+" "+
    (G.winner==="player"?"勝利":"敗北");
  addLog("sys",text);
  G.turnLogLines.push({who:"sys",text:text});
  addEvent("sys",text);
  return true;
}
/* 課税の消滅はログに残し、バーでは「課税 −いくら解除」のチップで見せる */
function expireShieldsAtRoundEnd(){
  if(G.over)return;
  [G.player,G.enemy].forEach(function(a){
    if(a.shield<=0)return;
    var amount=a.shield;
    a.shield=0;
    var who=a.key==="player"?"me":"foe";
    var text="課税 −"+rub(amount)+"が消滅";
    G.turnLogLines.push({who:who,text:text,
      deltas:[{actorKey:a.key,kind:"shield",delta:-amount}]});
    addLog(who,text);
    addEvent(who,text);
  });
}
async function resolvePhase(){
  G.phase="resolve"; G.choice=emptyChoice();
  /* 実践チュートリアルの案内フェーズ（R1〜R3）は効果発生も自動で
     始めない。案内を読んで「次へ」を押すまで待つ（通常対戦と
     R4 以降は従来どおり） */
  if(!IS_SIM&&tutGuided()&&!G.tut.passResolve){
    G.tut.passResolve=true;
    G.tut.pending=function(){ if(G&&G.tut)resolvePhase(); };
    render();
    return;
  }
  if(G.tut)G.tut.passResolve=false;
  if(IS_SIM){
    resolveQueueSync();
    checkWin();
    expireShieldsAtRoundEnd();
    if(G.over){G.phase="over";G.showResult=true;render();return;}
    advanceAfterTurn();
    return;
  }
  var seq=gameSeq;
  G.busy=true; G.fxSkip=false; render();
  await sleep(reducedMotion()?60:450);
  if(seq!==gameSeq)return;
  await resolveQueueAnimated();
  if(seq!==gameSeq)return;
  checkWin();
  /* 課税の消滅もバーで見せる（課税 −いくら解除のチップ＋バッジの反応） */
  var beforeExpire=snapshotStats();
  expireShieldsAtRoundEnd();
  if(setBarFx(beforeExpire,null)){
    render();
    if(!reducedMotion()&&!G.fxSkip)await sleep(FX_DWELL_MS);
    if(seq!==gameSeq)return;
  }
  var fx=fxLayer(); if(fx)fx.innerHTML="";
  G.busy=false;
  /* ターン結果のポップアップは出さない。終わりなら結果画面、
     続くなら補充選択か、次のラウンド表示（ターン表示）へ進む。
     実践チュートリアル中に対戦が終わったら、終了コメントを
     挟んでから通常対戦と同じ結果画面を出す（v0.42.0） */
  if(G.over){
    if(G.tut){if(!tutEndIntercept())finishPracticalTutorial();return;}
    G.phase="over";G.showResult=true;render();return;
  }
  advanceAfterTurn();
}
