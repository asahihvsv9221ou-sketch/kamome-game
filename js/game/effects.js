"use strict";
/* ===== 結果の見せ方: バーのアニメーション =====
   ターン結果のログポップアップは廃止した。効果が1つ発生するたびに、
   盤面のお金メーターで境目がゆっくり動き、増えた部分が金色に光り、
   「+300₽」「課税 −200₽／課税 −200₽解除」「コペイカ+1」のチップがバーの上に
   出て、金額表示も数え上がる。減った分（課税で引かれた・消滅した・
   コペイカを奪われた）も同じチップとバッジの反応で分かる。
   詳しい内訳はメニューの「ログ」で見られる */
function setBarFx(before,chain,afterState){
  var after=afterState||snapshotStats();
  var agg={player:{score:0,shield:0,focus:0,notes:[]},
           enemy:{score:0,shield:0,focus:0,notes:[]}};
  var any=false;
  ["player","enemy"].forEach(function(key){
    ["score","shield","focus"].forEach(function(kind){
      agg[key][kind]=after[key][kind]-before[key][kind];
      if(agg[key][kind])any=true;
    });
  });
  /* 数値が動かなかった結果（上限・課税で全て引かれた・空振り・
     サイコロ-1）も、チップの文字で分かるようにする */
  (chain||[]).forEach(function(e){
    var note=null, key=null;
    if(e.delta==="課税は上限"||e.delta==="コペイカは上限"||e.delta==="集中は上限"||
       e.delta==="引かれた"||e.delta==="空振り"){
      note=e.delta==="引かれた"?"課税で引かれた":e.delta;
      key=e.who==="me"?"player":e.who==="foe"?"enemy":e.targetKey;
    }else if(e.delta==="出目1↓"||e.delta==="サイコロ-1"){
      note="出目1↓"; key=e.targetKey;
    }
    if(note&&key&&agg[key]&&agg[key].notes.indexOf(note)<0){
      agg[key].notes.push(note); any=true;
    }
  });
  G.barFx=any?{fromState:before,agg:agg,ts:Date.now()}:null;
  return any;
}
/* 金額表示を変化前の値から数え上げる。
   盤面が作り直されたら、その時点で最終値の表示に戻る */
function animateAmounts(fromState,toStateOverride){
  if(reducedMotion()||G.fxSkip||!fromState)return;
  var toState=toStateOverride||snapshotStats();
  if(fromState.player.score===toState.player.score&&
     fromState.enemy.score===toState.enemy.score)return;
  var els={};
  document.querySelectorAll("[data-amount]").forEach(function(el){
    els[el.getAttribute("data-amount")]=el;});
  if(!els.player&&!els.enemy)return;
  var startTs=null, dur=FX_SLIDE_MS;
  function frame(ts){
    if(G.fxSkip)return;
    if(startTs===null)startTs=ts;
    var t=Math.min(1,(ts-startTs)/dur);
    var e=t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2; /* バーのスライドと同じ緩急 */
    var vals={};
    ["player","enemy"].forEach(function(key){
      vals[key]=Math.round(fromState[key].score+
        (toState[key].score-fromState[key].score)*e);
      if(els[key]&&els[key].isConnected)
        els[key].textContent=rub(vals[key]);
    });
    if(t<1)requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
function advanceAfterTurn(){
  /* 通常は解決フェーズで判定済み。旧ルールの保存から再開して
     最終ラウンドを過ぎていた場合だけ、ここで判定して終わる */
  if(checkWin()){
    if(G.tut){if(!tutEndIntercept())finishPracticalTutorial();return;}
    G.phase="over";G.showResult=true;render();return;
  }
  roundEnd();
}
function roundEnd(){
  /* 実践チュートリアルは R4 以降も通常ルールで R9 まで続ける。
     完了は対戦そのものが終わった時点（resolvePhase／gameOver 側で
     受けて finishPracticalTutorial へつなぐ） */
  /* 通常は効果発生の最後に消滅済み。旧保存から再開した場合だけここで消す */
  [G.player,G.enemy].forEach(function(a){
    if(a.shield>0){
      var who=a.key==="player"?"me":"foe";
      var text="課税 −"+rub(a.shield)+"が消滅";
      addLog(who,text);
      addEvent(who,text);
      a.shield=0;
    }
  });
  if(startPlayerRefill())return;
  /* 相手の補充はログと盤面で分かる簡略表示。めくり画面は挟まない */
  enemyRefill();
  nextRound();
}
/* 手札が次のラウンドの上限未満なら補充候補3枚を引いて選択画面へ。
   列完成で複数枚終わった場合は、不足分だけ繰り返す */
function startPlayerRefill(){
  /* 実践チュートリアルは R1・R2 の終わりだけ補充を挟まない
     （固定カード1枚のまま進める）。R3 の終わりは列完成で
     カードが終了するので R4 の練習用に補充するが、候補を
     引き直し続ける形にはせず、ランダムな1枚だけを候補に
     出して1回で終わらせる */
  if(G.tut&&G.round<=3){
    if(G.round!==3||G.player.cards.length>=1)return false;
    var tutCard=drawCard(G.player);
    if(!tutCard)return false;
    applyEnhancementToCard(tutCard);
    G.refillCards=[tutCard];
    G.phase="refill";
    addEvent("sys","補充");
    addLog("sys","補充の候補は1枚");
    render();
    scheduleRefillFlip();
    return true;
  }
  if(G.player.cards.length>=refillCap())return false;
  if(drawRefillCards()<=0)return false;
  /* ここで初めて候補3枚を引いて、同時にめくれて表示する */
  G.phase="refill";
  addEvent("sys","補充");
  addLog("sys","補充の候補は"+G.refillCards.length+"枚");
  render();
  scheduleRefillFlip();
  return true;
}
/* 相手の補充も自分と同じく、候補3枚から1枚選ぶ形にする
   （候補を見ずに1枚引く形だと、補充のたびに自分だけ選択の得をして
   AI同士の勝率が60%近くまで偏ったため） */
function enemyRefill(){
  /* 実践チュートリアルの案内フェーズ（R1〜R3）は相手の盤面も固定の
     ままにする（補充でランダムなカードが増えると固定盤面と矛盾
     する）。R4 以降は通常どおり補充する */
  if(G.tut&&G.round<=3)return null;
  var last=null;
  while(G.enemy.cards.length<refillCap()){
    var cands=drawChoiceCards(G.enemy,true);
    if(!cands.length)break;
    var best=foeCardIndex(cands);
    cands.forEach(function(c,i){ if(i!==best)G.foeDiscard.push(c); });
    var c=cands[best];
    G.enemy.cards.push(c);
    last=c;
    var cpuRefillText="補充『"+c.def.name+"』"+tierLabel(c.def);
    addLog("foe",cpuRefillText);
    addEvent("foe",cpuRefillText);
  }
  return last;
}
function nextRound(){
  G.round++;
  /* 実践チュートリアルは R4 から通常ルールで自由に遊ぶ。入る時に
     アイテムの使い方を説明し、使えるアイテムを渡す（相手にも通常
     どおり1個）。説明は読み終わるまで「次へ」待ちにする */
  if(G.tut&&G.round===4&&!G.tut.itemsGiven){
    G.tut.itemsGiven=true;
    if(Array.isArray(G.player.items)){
      if(G.player.items.indexOf("reroll")<0)G.player.items.push("reroll");
      if(G.player.items.indexOf("double")<0)G.player.items.push("double");
    }
    grantItem(G.enemy);
    G.tut.gateText="ここからは9ラウンド目まで、通常のルールで自由に"+
      "遊んでください。アイテムを2つお渡ししました。リロールは駒を選ぶ番に、"+
      "二重取りは自分の番に、手元の「アイテム」から使えます。";
    G.tut.pending=function(){};
  }
  /* 先攻は各ラウンドのサイコロで決まる */
  startRound();
}
function chooseRefill(idx){
  if(G.phase!=="refill"||G.busy)return;
  /* 裏面の静止中・めくり中は選べない（表が見えてから選ぶ。
     配布の dealFlipReady と同じ守り） */
  if(!IS_SIM&&!G.refillFlipReady)return;
  var chosen=G.refillCards[idx]; if(!chosen)return;
  sePaperFlip(); /* 補充カード（紙）を選ぶ: ペラッという紙めくりの音 */
  G.refillCards.forEach(function(c,i){ if(i!==idx)G.discard.push(c); });
  G.refillCards=[];
  G.player.cards.push(chosen);
  G.focusCardUid=chosen.uid;
  var refillText="補充『"+chosen.def.name+"』"+tierLabel(chosen.def);
  addLog("me",refillText);
  addEvent("me",refillText);
  /* まだ不足していれば続けて次の補充候補を選ぶ */
  if(startPlayerRefill())return;
  enemyRefill();
  /* 選んだらそのまま次のラウンドへ。相手の補充はログと盤面で分かる */
  nextRound();
}
function gameOver(winner,text){
  G.over=true; G.winner=winner; G.phase="over"; G.showResult=true; G.busy=false;
  recordFinishedMatch();
  addLog("sys",text);
  addEvent("sys",text);
  seGameEnd(winner==="player"?"win":winner==="enemy"?"lose":"draw");
  /* 実践チュートリアル中に対戦が終わったら、まず終了コメントを
     出し（v0.39.0）、その「次へ」で通常対戦と同じ勝敗リザルトを
     出す。ステージ1クリア扱いと次のステージへの移行はリザルト
     画面から行う（v0.42.0） */
  if(G.tut){if(!tutEndIntercept())finishPracticalTutorial();return;}
  render();
}
function restartGame(){
  /* 再戦・ニューゲームは、今の対戦と同じステージで始める */
  startStageGame(G&&typeof G.stageIndex==="number"
    ?G.stageIndex:currentStageIndex());
}
/* 配布候補のめくり開始。候補3枚はまず裏面「ЛОТО」のまま描き、
   裏面がはっきり見えるだけ静止させてから（900ms後）
   .flip-started を付けてめくりアニメーションを始める。
   描画と同時にアニメーションを始めたり静止が短かったりすると、
   ニューゲーム時に裏面が見える前に表になってしまうため。
   DOMへ直接クラスを付けるので、描画し直しでめくりが
   再始動することはない。表が見えるまでは選択も受け付けない */
function scheduleDealFlip(){
  if(IS_SIM||!G||G.phase!=="dealing")return;
  var seq=gameSeq;
  G.dealFlipStarted=false;
  G.dealFlipReady=false;
  setTimeout(function(){
    if(seq!==gameSeq||!G||G.phase!=="dealing"||G.dealFlipStarted)return;
    G.dealFlipStarted=true;
    /* めくり（2.15秒＋3枚目の遅れ）／フェード（0.85秒＋遅れ）が
       終わって表が読めるようになってから選べるようにする */
    setTimeout(function(){
      if(seq===gameSeq&&G&&G.phase==="dealing")G.dealFlipReady=true;
    },reducedMotion()?1400:2600);
    var el=document.querySelector(".deal-cards");
    if(el)el.classList.add("flip-started");
    else render();
  },900);
}
/* 補充候補のめくり開始。配布（scheduleDealFlip）と同方式で
   状態をゲーム側に持つ。再描画で候補の DOM が作り直されても、
   めくりとタップ不可のロックが最初からやり直しにならない
   ようにする（v0.44.4。以前は CSS アニメーション任せで、
   再描画のたびにめくり直しになり1回目のタップが無効化した）。
   補充は静止400msと短め（配布は900ms） */
function scheduleRefillFlip(){
  if(IS_SIM||!G||G.phase!=="refill")return;
  var seq=gameSeq;
  G.refillFlipStarted=false;
  G.refillFlipReady=false;
  setTimeout(function(){
    if(seq!==gameSeq||!G||G.phase!=="refill"||G.refillFlipStarted)return;
    G.refillFlipStarted=true;
    /* めくり（2.15秒＋3枚目の遅れ）が終わって表が読めるように
       なってから選べるようにする */
    setTimeout(function(){
      if(seq!==gameSeq||!G||G.phase!=="refill")return;
      G.refillFlipReady=true;
      var doneEl=document.querySelector(".refill-choices");
      if(doneEl)doneEl.classList.add("flip-done");
    },reducedMotion()?1400:2600);
    var el=document.querySelector(".refill-choices");
    if(el)el.classList.add("flip-started");
    else render();
  },400);
}
/* 配布: 同時にめくれた候補3枚から1枚選んで対戦開始。
   選ばなかった候補は捨て札へ回る */
function chooseDealCard(idx){
  if(!G||(G.phase!=="dealing"&&!IS_SIM))return;
  /* 裏面の静止中・めくり中は選べない（表が見えてから選ぶ） */
  if(!IS_SIM&&!G.dealFlipReady)return;
  var chosen=(G.dealCards||[])[idx]; if(!chosen)return;
  sePaperFlip(); /* カード（紙）を選ぶ: ペラッという紙めくりの音 */
  G.dealCards.forEach(function(c,i){ if(i!==idx)G.discard.push(c); });
  G.dealCards=[];
  G.player.cards=[chosen];
  G.focusCardUid=chosen.uid;
  G.busy=false; G.dealStage=null;
  var dealText="配布『"+chosen.def.name+"』を選んだ（相手も候補"+
    CFG.dealChoices+"枚から1枚）";
  addLog("me",dealText);
  addEvent("me",dealText);
  var wantTutorial=!IS_SIM&&(!tutorialSeen()||tutorialAfterDeal);
  if(wantTutorial)G.suppressBannerOnce=true;
  startRound();
  if(wantTutorial){tutorialAfterDeal=false;startTutorial(true);}
}

/* ===== 儲け・効果（操作中はキューに積み、解決フェーズでまとめて適用） =====
   儲け（gainScore）は相手がかけた課税で引かれる。非課税（gainBonus）は
   旧・回復系の換算で、課税で引かれない代わりに課税・コペイカと同じ
   category 0 で先に発生する。課税（gainShield）は自分の行に表示され、
   相手の儲けからその分を引く（引いた分だけ減り、残りはラウンド終了で消える） */
function gainScore(actor,amount,label,tokenLabel,clause){
  if(amount<=0)return;
  if(actor.doubleActive){
    /* 二重取り: 金額は1.5倍。ログの節には元の金額と倍率後の
       金額を並べて、増減表示と食い違わないようにする */
    var doubled=amount*CFG.doubleRate;
    if(clause&&clause.lead){
      clause=Object.assign({},clause);
      clause.lead+="（二重取り→"+rub(doubled)+"）";
    }
    if(tokenLabel&&/^\+\d+₽$/.test(tokenLabel))
      tokenLabel="+"+rub(doubled);
    amount=doubled;
  }
  if(G.deferring){
    queueEffect({kind:"score",category:1,
      actorKey:actor.key,targetKey:foe(actor).key,amount:amount,
      label:label,token:tokenLabel||("+"+rub(amount)),clause:clause||null,
      who:actor.key==="player"?"me":"foe"});
    return;
  }
  var defender=foe(actor);
  var absorbed=Math.min(defender.shield,amount);
  defender.shield-=absorbed;
  var gained=amount-absorbed;
  actor.score+=gained;
  var sentenceId=clause?clause.sentenceId:null;
  if(gained>0)
    recordDelta(sentenceId,actor.key,"score",gained);
  else
    recordDelta(sentenceId,actor.key,"score",0,"儲けは課税で引かれた");
  if(absorbed>0)
    recordDelta(sentenceId,defender.key,"shield",-absorbed);
  /* 結果画面の集計。儲けの総量は課税で引かれた分も含み、
     引かれた分と課税で引いた分を別々に数える */
  var actorStats=G.stats[actor.key], defenderStats=G.stats[defender.key];
  if(typeof actorStats.scoreGross==="number")actorStats.scoreGross+=amount;
  if(typeof actorStats.scoreBlocked==="number")actorStats.scoreBlocked+=absorbed;
  if(typeof defenderStats.shieldBlocked==="number")defenderStats.shieldBlocked+=absorbed;
  if(gained>0)G.scoreShake={actorKey:actor.key,ts:Date.now()};
  var absorbNote=absorbed===0?"":absorbed>=amount?"（課税で全て引かれた）"
    :"（課税で"+rub(absorbed)+"引かれた）";
  var result=gained>0?actor.name+" +"+rub(gained)+absorbNote
    :actor.name+"の儲け"+rub(amount)+"は課税で全て引かれた";
  pushChain({cause:label,result:result,
    delta:gained>0?"+"+rub(gained):"引かれた",
    targetKey:gained>0?actor.key:defender.key,
    targetKind:gained>0?"score":"shield",
    kind:"score",big:amount>=CFG.rowScore,
    who:actor.key==="player"?"me":"foe"});
  var lead=(clause&&clause.lead)||("+"+rub(amount));
  if(absorbed>0&&gained>0)lead+="→"+rub(gained);
  if(!appendClause(clause,lead+absorbNote))
    addLog(actor.key==="player"?"me":"foe",label+" → "+result);
}
function gainShield(actor,amount,label,clause){
  /* 逆転補正中は課税が100₽分増える。ログの節にも補正込みだと分かるようにする */
  if(amount>0&&comebackActive(actor)&&!(clause&&clause.boosted)&&
     (clause||!G.deferring)){
    amount+=1;
    if(clause){
      clause.boosted=true;
      if(clause.subject&&clause.subject.indexOf("逆転補正")<0)
        clause.subject+="（逆転補正込み）";
    }
  }
  if(G.deferring){
    queueEffect({kind:"shield",category:0,actorKey:actor.key,targetKey:actor.key,
      amount:amount,label:label,clause:clause||null,
      who:actor.key==="player"?"me":"foe"});
    return amount;
  }
  var before=actor.shield;
  actor.shield=Math.min(CFG.shieldMax,actor.shield+amount);
  var gained=actor.shield-before;
  recordDelta(clause?clause.sentenceId:null,actor.key,"shield",gained,
    gained===0?"課税は上限":null);
  var subject=(clause&&clause.subject)||"課税 −";
  pushChain({cause:label,
    result:gained>0?"課税 −"+rub(gained)+(gained<amount?"（上限）":"")
      :"課税は上限",
    delta:gained>0?"課税 −"+rub(gained):"課税は上限",targetKey:actor.key,targetKind:"shield",kind:"info",
    noToken:false,who:actor.key==="player"?"me":"foe"});
  if(!appendClause(clause,gained>0
      ?subject+rub(gained)+(gained<amount?"（上限）":"")
      :subject.replace(/ −$/,"")+"は上限"))
    addLog(actor.key==="player"?"me":"foe",
      label+" → "+actor.name+"が相手に課税 −"+rub(gained));
  return gained;
}
function gainBonus(actor,amount,label,clause){
  if(amount<=0)return 0;
  /* 二重取り: 非課税も1.5倍（課税で引かれないのはそのまま） */
  if(actor.doubleActive)amount*=CFG.doubleRate;
  if(G.deferring){
    queueEffect({kind:"bonus",category:0,actorKey:actor.key,targetKey:actor.key,
      amount:amount,label:label,clause:clause||null,
      who:actor.key==="player"?"me":"foe"});
    return amount;
  }
  actor.score+=amount;
  recordDelta(clause?clause.sentenceId:null,actor.key,"score",amount);
  if(typeof G.stats[actor.key].bonusPoints==="number")
    G.stats[actor.key].bonusPoints+=amount;
  G.scoreShake={actorKey:actor.key,ts:Date.now()};
  var subject=(clause&&clause.subject)||"非課税";
  pushChain({cause:label,
    result:"非課税+"+rub(amount),
    delta:"+"+rub(amount),targetKey:actor.key,targetKind:"score",kind:"good",
    noToken:false,who:actor.key==="player"?"me":"foe"});
  if(!appendClause(clause,subject+"+"+rub(amount)))
    addLog(actor.key==="player"?"me":"foe",
      label+" → "+actor.name+"の非課税+"+rub(amount));
  return amount;
}
function gainFocus(actor,amount,label,clause){
  if(G.deferring){
    queueEffect({kind:"focus",category:0,actorKey:actor.key,targetKey:actor.key,
      amount:amount,label:label,clause:clause||null,
      who:actor.key==="player"?"me":"foe"});
    return true;
  }
  var before=actor.focus;
  actor.focus=Math.min(CFG.focusMax,actor.focus+amount);
  var gained=actor.focus-before;
  recordDelta(clause?clause.sentenceId:null,actor.key,"focus",gained,
    gained===0?"コペイカは上限":null);
  if(gained>0){
    G.stats[actor.key].focusGain+=gained;
    G.focusFlash={actorKey:actor.key,ts:Date.now()};
  }
  var subject=(clause&&clause.subject)||"コペイカ";
  pushChain({cause:label,
    result:gained>0?"コペイカ+"+gained+
      (actor.focus>=CFG.focusWildCost?"（強制割当・残り駒・課税に使える）"
        :actor.focus>=CFG.focusCost?"（残り駒・課税に使える）"
        :actor.focus>=CFG.focusShieldCost?"（課税に使える）":"")
      :"コペイカは上限",
    delta:gained>0?"コペイカ+"+gained:"コペイカは上限",targetKey:actor.key,targetKind:"focus",kind:"info",
    noToken:false,who:actor.key==="player"?"me":"foe"});
  if(!appendClause(clause,gained>0
      ?subject+"+"+gained
      :subject.replace(/ −$/,"")+"は上限"))
    addLog(actor.key==="player"?"me":"foe",
      label+" → "+actor.name+"のコペイカ+"+gained+(gained===0?"（上限）":""));
  return gained>0;
}
function applyEffect(actor,card){
  var d=card.def, target=foe(actor);
  var label=actor.name+"『"+d.name+"』のカード効果";
  var v=effectValue(card), v2=effectValue2(card);
  G.chainSourceUid=card.uid;
  G.chainWho=actor.key==="player"?"me":"foe";
  var eff="『"+d.name+"』効果";
  switch(d.kind){
    case "score":
      gainScore(actor,v,label,"+"+rub(v),{lead:eff+" 追加の儲け"+rub(v)});
      break;
    case "shieldPct":
      queueEffect({kind:"shieldPct",category:0,actorKey:actor.key,
        targetKey:target.key,pct:d.pct||0,label:label,clause:{lead:eff}});
      break;
    case "scorePct":
      queueEffect({kind:"scorePct",category:0,actorKey:actor.key,
        targetKey:actor.key,pct:d.pct||0,label:label,clause:{lead:eff}});
      break;
    case "shield": gainShield(actor,v,label,{subject:eff+" 課税 −"}); break;
    case "bonus": gainBonus(actor,v,label,{subject:eff+" 非課税"}); break;
    case "disFocusShield":
      /* 数字泥棒: 相手のコペイカを奪う＋課税。コペイカが0でも課税分は残る */
      queueEffect({kind:"focusSteal",category:2,actorKey:actor.key,targetKey:target.key,
        amount:v2,label:label,clause:{lead:eff}});
      gainShield(actor,v,label,{subject:"課税 −"});
      break;
    case "disDice":
      /* 取引停止: 相手は次ラウンドのサイコロ-1＋自分のコペイカ */
      queueEffect({kind:"dicePenalty",category:2,actorKey:actor.key,targetKey:target.key,
        amount:1,label:label,clause:{lead:eff}});
      gainFocus(actor,v,label,{subject:"コペイカ"});
      break;
    case "scoreShield":
      gainScore(actor,v,label,"+"+rub(v),{lead:eff+" 儲け"+rub(v)});
      gainShield(actor,v2,label,{subject:"課税 −"});
      break;
    case "scoreBonus":
      gainScore(actor,v,label,"+"+rub(v),{lead:eff+" 儲け"+rub(v)});
      gainBonus(actor,v2,label,{subject:"非課税"});
      break;
    case "scoreFocus":
      gainScore(actor,v,label,"+"+rub(v),{lead:eff+" 儲け"+rub(v)});
      gainFocus(actor,v2,label,{subject:"コペイカ"});
      break;
  }
}
function applyFill(actor,card,rowIdx,colIdx,number,action){
  var cell=card.rows[rowIdx][colIdx];
  /* すでに埋まっているマスへの埋めは無効にする。閉じたはずのマスが
     もう一度埋めた扱いになると、完全一致・ミニ役・一の位／十の位
     ボーナス・カード効果まで二重に発生して、盤面の見た目（閉じて
     いる）と実際の扱いが食い違う。強制割当の重ね掛けや予定の
     再実行があっても、1つのマスの支払いは1回だけにする */
  if(cell.filled){
    return {type:"fill",actorKey:actor.key,number:number,
      exact:false,tensOnly:false,wild:!!(action&&action.wild),
      cardUid:card.uid,r:rowIdx,c:colIdx,alreadyFilled:true};
  }
  var exact = cell.num===number;
  var tensOnly = !exact && tensMatch(cell.num,number);
  var wild=!!(action&&action.wild);
  var outcome={type:"fill",actorKey:actor.key,number:number,exact:exact,tensOnly:tensOnly,
    wild:wild,cardUid:card.uid,r:rowIdx,c:colIdx};
  G.chainSourceUid=card.uid;
  G.chainWho=actor.key==="player"?"me":"foe";
  /* ミニ役は埋める前に数える（このマスでそろう並びの数） */
  var miniCount=miniCompleteCount(card,rowIdx,colIdx);
  var adjBefore=adjacentFilled(card,rowIdx,colIdx);
  cell.filled=true;
  G.pendingFills.push({actorKey:actor.key,cardUid:card.uid,r:rowIdx,c:colIdx});
  G.lastFill={actorKey:actor.key,cardUid:card.uid,r:rowIdx,c:colIdx,ts:Date.now()};
  var st=G.stats[actor.key];
  if(exact)st.exact++;
  else if(tensOnly)st.tens++;
  else st.ones++;
  var kindLabel = exact?"完全一致":tensOnly?"十の位一致":"一の位一致";
  var who=actor.key==="player"?"me":"foe";
  /* 行動の前半。結果（儲け・列完成・カード効果など）は節として
     この文に付け足され、全ログでも同じ1文になる。
     カード名は効果が発動した節にだけ入れ、現在の儲けは併記しない */
  beginSentence(who,wild
    ?(action.originalNumber!==undefined&&action.originalNumber!==null
        ?action.originalNumber+"を強制割当→":"強制割当→")+cell.num+" 完全一致"
    :number+"→"+cell.num+" "+kindLabel);
  var queuedBefore=G.effectQueue.length;
  if(exact) gainScore(actor,CFG.exactScore,actor.name+"の完全一致",
    "+"+rub(CFG.exactScore),{lead:"儲け"+rub(CFG.exactScore)});
  if(exact && (card.def.trigger==="exact"||
      (card.def.trigger==="exactOdd"&&number%2===1)))
    applyEffect(actor,card);
  if(card.def.trigger==="fill") applyEffect(actor,card);
  if(card.def.trigger==="adjacent"&&adjBefore) applyEffect(actor,card);
  /* 一の位一致ボーナス（完全一致を除く・1ラウンド1回）: 課税 −100₽を解決時に */
  if(!exact && onesMatch(cell.num,number) && !actor.onesShieldGained){
    actor.onesShieldGained=true;
    gainShield(actor,1,actor.name+"の一の位一致",
      {subject:"課税 −"});
  }
  /* 十の位一致ボーナス（完全一致を除く・1ラウンド1回）: コペイカ+1を解決時に。
     一の位（課税 −100₽）と対。コペイカ上限でも消費扱いにし、
     gainFocus側で「上限で増えなかった」と表示する */
  if(!exact && tensMatch(cell.num,number) && !actor.tensFocusGained){
    actor.tensFocusGained=true;
    gainFocus(actor,1,actor.name+"の十の位一致",
      {subject:"コペイカ"});
  }
  /* ミニ役: 横・縦・斜めに隣り合う3マスがそろった時点で、
     1つにつき+100₽（課税で引かれる儲け） */
  if(miniCount>0){
    var miniAmount=miniCount*CFG.miniRoleScore;
    st.miniRoleCount=(st.miniRoleCount||0)+miniCount;
    st.miniRolePoints=(st.miniRolePoints||0)+miniAmount;
    gainScore(actor,miniAmount,actor.name+"のミニ役",
      "+"+rub(miniAmount),
      {lead:"ミニ役"+(miniCount>1?"×"+miniCount:"")+" 儲け"+rub(miniAmount)});
  }
  /* 列完成（基礎の儲け15点=1500₽、勝負の中心）＋列進捗
     マイルストーン効果（同じ列で2個閉じる度）。列が完成したカードは
     そのラウンドで終了し、手札から外れる（除去は解決フェーズの
     最後。同じラウンドの他の埋め・効果はそのまま発生する）。
     不足分はラウンド終了時に補充で選ぶ */
  if(!card.rowDone[rowIdx] && rowFilledCount(card,rowIdx)===5){
    card.rowDone[rowIdx]=true; st.rowsDone++;
    seRowDone();
    G.rowFlash={cardUid:card.uid,r:rowIdx,ts:Date.now()};
    gainScore(actor,CFG.rowScore,actor.name+"『"+card.def.name+"』の列完成",
      "+"+rub(CFG.rowScore),{lead:"列完成 儲け"+rub(CFG.rowScore)+" カード終了"});
    /* 役は列完成の直後にまとめて入る（課税で引かれる儲けとして扱う） */
    var roles=rowRoles(rowNumbers(card,rowIdx));
    var roleTotal=roles.reduce(function(a,x){return a+x.amount;},0);
    if(roleTotal>0){
      if(typeof st.rolePoints==="number")st.rolePoints+=roleTotal;
      if(typeof st.roleCount==="number")st.roleCount+=roles.length;
      card.pendingRoleTotal=(card.pendingRoleTotal||0)+roleTotal;
      gainScore(actor,roleTotal,actor.name+"『"+card.def.name+"』の役",
        "+"+rub(roleTotal),
        {lead:"役 "+roles.map(roleLabel).join("・")+" 儲け"+rub(roleTotal)});
    }
    actor.cards.forEach(function(c){
      if(c.def.trigger==="rowDoneAny")applyEffect(actor,c);
    });
    if(!card.pendingDone){
      card.pendingDone=true;
      G.pendingCardRemovals.push({actorKey:actor.key,uid:card.uid});
    }
    /* 列完成でアイテムをもう1個（上限まで持っていたら渡らない） */
    var grantedItem=grantItem(actor);
    appendClause({sentenceId:G.currentSentenceId,seq:9999},
      grantedItem
        ?"アイテム『"+itemDef(grantedItem).name+"』入手"
        :"アイテムは上限"+CFG.itemMax+"個");
  }
  if(card.def.trigger==="rowProg" && isRowMilestone(rowFilledCount(card,rowIdx)))
    applyEffect(actor,card);
  if(card.def.trigger==="cardProg" && isCardMilestone(cardFilledCount(card)))
    applyEffect(actor,card);
  /* 列の祝いは列完成の処理の中で発動する */
  if(G.effectQueue.length===queuedBefore){
    queueEffect({kind:"note",category:2,actorKey:actor.key,targetKey:actor.key,
      label:actor.name+"が"+kindLabel+"で埋めた",
      result:"儲けなし",delta:"0",
      clause:{lead:"儲けなし"}});
  }
  G.currentSentenceId=null;
  G.chainSourceUid=null; G.chainWho=null;
  return outcome;
}

/* 埋められるマス一覧（完全一致・一の位一致・十の位一致） */
function fillableCells(actor,number){
  var out=[];
  actor.cards.forEach(function(card,ci){
    card.rows.forEach(function(row,r){
      row.forEach(function(cell,c){
        if(!cell||cell.filled)return;
        if(canFill(cell.num,number))
          out.push({card:card,ci:ci,r:r,c:c,exact:cell.num===number,
            tensOnly:cell.num!==number&&tensMatch(cell.num,number),
            ones:onesMatch(cell.num,number), tens:tensMatch(cell.num,number)});
      });
    });
  });
  return out;
}
/* 埋めた結果のプレビュー（マス下部の帯バッジ用。数字には重ねない）。
   otherFills は一緒に選んでいる他の埋め方で、
   合わせて列完成になる場合もプレビューに反映する */
function previewBadge(actor,card,ci,r,c,number,otherFills,selfOrder){
  var cell=card.rows[r][c];
  var exact=cell.num===number;
  var tensOnly=!exact&&tensMatch(cell.num,number);
  var myOrder=(selfOrder===undefined||selfOrder===null)?Infinity:selfOrder;
  var otherInRow=0, otherInCard=0;
  (otherFills||[]).forEach(function(f){
    if(f.ci===ci){otherInCard++; if(f.r===r)otherInRow++;}
  });
  var rowDone=rowFilledCount(card,r)+otherInRow===4;
  /* 効果の発動判定は、実際の解決と同じく選択順に1個ずつ埋めたものとして
     数える。この埋め方より先に選んだ埋め方だけが「埋めた後の個数」に
     入り、あとから選んだ埋め方はまだ埋まっていないものとして扱う。
     全部まとめて数えると、同じ列の2マスを同じターンに閉じたとき、
     途中で踏むはずの「同じ列で数字を2個閉じる度」（2・4個目）や
     「数字を3個閉じる度」の判定が両方のマスで外れてしまい、
     効果が付かないように見える */
  var earlierInRow=0, earlierInCard=0, earlierFilled={};
  (otherFills||[]).forEach(function(f){
    if(f.ci!==ci||!(f.order<myOrder))return;
    earlierInCard++; if(f.r===r)earlierInRow++;
    earlierFilled[f.r+"-"+f.c]=true;});
  var adj=adjacentFilled(card,r,c)||
    [[-1,0],[1,0],[0,-1],[0,1]].some(function(dir){
      return earlierFilled[(r+dir[0])+"-"+(c+dir[1])];});
  var rowCompletedNow=!card.rowDone[r]&&
    rowFilledCount(card,r)+earlierInRow+1===5;
  var effect=(rowDone&&actor.cards.some(function(c){
      return c.def.trigger==="rowDoneAny";}))||
    fillTriggerFires(card,exact,number,
      rowFilledCount(card,r)+earlierInRow+1,
      cardFilledCount(card)+earlierInCard+1,adj,rowCompletedNow);
  /* 一の位・十の位ボーナスは1ラウンド1回で、選択順で先の駒が取る。
     先に選んだ別の駒が取る場合は、このマスでは付かない */
  var onesClaimedEarlier=(otherFills||[]).some(function(f){
    return f.order<myOrder&&f.cellNum!==f.number&&
      onesMatch(f.cellNum,f.number);});
  var tensClaimedEarlier=(otherFills||[]).some(function(f){
    return f.order<myOrder&&f.cellNum!==f.number&&
      tensMatch(f.cellNum,f.number);});
  var onesBonus=!exact&&onesMatch(cell.num,number)&&
    !actor.onesShieldGained&&!onesClaimedEarlier&&actor.shield<CFG.shieldMax;
  var tensCell=!exact&&tensMatch(cell.num,number);
  var tensBonus=tensCell&&!actor.tensFocusGained&&!tensClaimedEarlier;
  var tensFull=tensBonus&&actor.focus>=CFG.focusMax;
  /* バッジは結果があるときだけ出す（ボーナスが付かない埋め方には出さない。
     一の位・十の位の区別はマスの枠の色で分かる） */
  var parts=[], cls=tensOnly?"tens":"ones", dim=false;
  var roleTotal=rowDone?rowRoleTotal(card,r):0;
  /* 二重取りを選んでいる間は、儲けのプレビューも1.5倍で出す */
  var dbl=(actor.key==="player"&&G.choice&&G.choice.doubleItem)
    ?CFG.doubleRate:1;
  if(exact){parts.push("★"+(CFG.exactScore*dbl*100));cls="exact";}
  if(rowDone){parts.push("列+"+((CFG.rowScore+roleTotal)*dbl*100));if(!exact)cls="row";}
  var effectMatters=effect&&!(card.def.trigger==="fill"&&!exact&&!rowDone);
  if(effectMatters)parts.push("効果");
  if(onesBonus)parts.push("課税 −"+(shieldAmount(actor,1)*100));
  if(tensBonus&&!tensFull)parts.push("コペイカ+1");
  /* ミニ役: 解決の順序どおり、この埋め方より先に選んだ埋め方と
     合わせてそろう分だけを数える（あとの埋め方でそろう分は、
     その埋め方自身のバッジに出る） */
  var miniCount=miniCompleteCount(card,r,c,earlierFilled);
  if(miniCount>0)parts.push("◆+"+(miniCount*CFG.miniRoleScore*dbl*100));
  var info={text:parts.length?parts.join("・"):null,cls:cls,exact:exact,tensOnly:tensOnly,
    dim:dim&&parts.length===1,rowDone:rowDone,effect:effectMatters,
    onesBonus:onesBonus,tensBonus:tensBonus&&!tensFull,roleTotal:roleTotal,
    miniCount:miniCount,
    roleText:rowDone?"列完成"+rub(CFG.rowScore)+
      (roleTotal?"＋役"+rub(roleTotal):""):null,
    ones:onesMatch(cell.num,number),tens:tensMatch(cell.num,number)};
  return info;
}

