"use strict";
/* ===== 選択状態（「決定」を押すまでは何度でも変えられる） =====
   駒の行き先は「置く（埋める）」と「破棄」だけ。
   choice.pieces: 引いた駒ごとの選択（roundDrawsと同じ並び）
     {type:"fill",ci,r,c} / {type:"discard"} / null
     強制割当で置く場合は {type:"fill",ci,r,c,wild:true}
   choice.order: 選んだ順番（駒の番号の配列）。効果はこの順に発生する
   choice.focusShield / focusLeftover / focusWild: コペイカ消費の選択。
     どれか1つだけ（強制割当はコペイカ5を全部使う）。
     focusWild は強制割当する駒の番号（roundDrawsの添字）か null
   G.selectedPiece: 行き先を選んでいる最中の駒 */
function emptyChoice(){
  return {pieces:(G&&G.roundDraws?G.roundDraws:[]).map(function(){return null;}),
    order:[],focusShield:false,focusLeftover:false,focusWild:null,
    doubleItem:false};
}
function pieceChoiceAt(ci,r,c){
  if(!G.choice||!G.choice.pieces)return null;
  for(var i=0;i<G.choice.pieces.length;i++){
    var a=G.choice.pieces[i];
    if(a&&a.type==="fill"&&a.ci===ci&&a.r===r&&a.c===c)
      return {index:i,choice:a};
  }
  return null;
}
function drawnChoiceAt(ci,r,c){return !!pieceChoiceAt(ci,r,c);}
function assignedCount(){
  if(!G.choice||!G.choice.pieces)return 0;
  return ownPickIndices("player").filter(function(i){
    return !!G.choice.pieces[i];}).length;
}
function allAssigned(){
  var picks=ownPickIndices("player");
  return picks.length>0&&assignedCount()>=picks.length;
}
function firstUnassignedPiece(){
  var picks=ownPickIndices("player");
  if(!G.choice||!G.choice.pieces)return picks.length?picks[0]:0;
  for(var k=0;k<picks.length;k++)
    if(!G.choice.pieces[picks[k]])return picks[k];
  return picks.length?picks[picks.length-1]:0;
}
/* 駒を選ぶ（選択直したら順番の最後へ移る） */
function assignPiece(index,assignment){
  G.choice.pieces[index]=assignment;
  G.choice.order=G.choice.order.filter(function(i){return i!==index;});
  G.choice.order.push(index);
}
function unassignPiece(index){
  G.choice.pieces[index]=null;
  G.choice.order=G.choice.order.filter(function(i){return i!==index;});
}
/* 選んだら次の未選択駒へ選択を進める（全部選んだらそのまま） */
function advancePieceSelection(fromIndex){
  var picks=ownPickIndices("player");
  var pos=picks.indexOf(fromIndex);
  for(var k=1;k<=picks.length;k++){
    var i=picks[(pos+k)%picks.length];
    if(!G.choice.pieces[i]){
      G.selectedPiece=i; G.drawn=G.roundDraws[i]; return;
    }
  }
  G.selectedPiece=fromIndex; G.drawn=G.roundDraws[fromIndex];
}
/* 一緒に選んでいる他の埋め方の一覧。exclude は {piece:n}。
   order は選択順 */
function otherChoiceFills(exclude){
  var out=[];
  if(G.choice&&G.choice.pieces){
    G.choice.pieces.forEach(function(a,i){
      if(!a||a.type!=="fill")return;
      if(exclude&&exclude.piece===i)return;
      var card=G.player.cards[a.ci];
      var cell=card&&card.rows[a.r]?card.rows[a.r][a.c]:null;
      /* 強制割当の駒は置くマスの数字として扱う（完全一致） */
      out.push({ci:a.ci,r:a.r,c:a.c,
        number:a.wild&&cell?cell.num:G.roundDraws[i],
        cellNum:cell?cell.num:null,
        order:G.choice.order.indexOf(i)});
    });
  }
  return out;
}
function validFillChoice(ci,r,c,number,wild){
  var card=G.player.cards[ci];
  if(!card||!card.rows[r])return false;
  var cell=card.rows[r][c];
  /* 強制割当の駒は、数字のある空きマスならどこにでも置ける */
  return !!cell&&!cell.filled&&(wild||canFill(cell.num,number));
}
/* 保存されていた選択を、今の盤面で成り立つものだけに絞って復元する */
function sanitizeChoice(raw){
  var ch=emptyChoice();
  if(!raw||G.phase!=="player")return ch;
  /* 強制割当の選択（コペイカ5・自分の駒・残り駒ではない）が成り立てば、
     他のコペイカ消費の選択より優先する */
  var wildValid=typeof raw.focusWild==="number"&&
    G.player.focus>=CFG.focusWildCost&&
    ownPickIndices("player").indexOf(raw.focusWild)>=0&&
    !(G.draft&&raw.focusWild===G.draft.leftover);
  if(wildValid){
    ch.focusWild=raw.focusWild;
    if(G.draft&&G.draft.leftoverTakenBy==="player"){
      G.draft.picks.player=G.draft.picks.player.filter(function(i){
        return i!==G.draft.leftover;});
      G.draft.leftoverTakenBy=null;
    }
  }
  else if(raw.focusLeftover&&!planBlocksLeftover()&&
     G.player.focus>=CFG.focusCost&&G.draft&&
     G.draft.leftoverTakenBy==="player"&&
     ownPickIndices("player").indexOf(G.draft.leftover)>=0)
    ch.focusLeftover=true;
  else if(G.draft&&G.draft.leftoverTakenBy==="player"){
    /* 選択が成り立たない保存では、残り駒を取った状態も戻す */
    G.draft.picks.player=G.draft.picks.player.filter(function(i){
      return i!==G.draft.leftover;});
    G.draft.leftoverTakenBy=null;
  }
  else if(raw.focusShield&&G.player.focus>=CFG.focusShieldCost&&
          G.player.shield<CFG.shieldMax)
    ch.focusShield=true;
  var usedCells={};
  if(Array.isArray(raw.pieces)){
    raw.pieces.forEach(function(a,i){
      if(i>=G.roundDraws.length||!a)return;
      if(ownPickIndices("player").indexOf(i)<0)return;
      var number=G.roundDraws[i];
      if(a.type==="discard")ch.pieces[i]={type:"discard"};
      /* v5保存の保持（stockin）は未選択に戻し、置くか破棄かを選び直す */
      else if(a.type==="fill"&&
              validFillChoice(a.ci,a.r,a.c,number,
                !!(a.wild&&ch.focusWild===i))&&
              !usedCells[a.ci+"-"+a.r+"-"+a.c]){
        ch.pieces[i]={type:"fill",ci:a.ci,r:a.r,c:a.c};
        if(a.wild&&ch.focusWild===i)ch.pieces[i].wild=true;
        usedCells[a.ci+"-"+a.r+"-"+a.c]=true;
      }
    });
  }
  if(Array.isArray(raw.order)){
    raw.order.forEach(function(i){
      if(ch.pieces[i]&&ch.order.indexOf(i)<0)ch.order.push(i);
    });
  }
  ch.pieces.forEach(function(a,i){
    if(a&&ch.order.indexOf(i)<0)ch.order.push(i);
  });
  /* 強制割当する駒を破棄する選択が残っていたら、強制割当だけ戻す */
  if(ch.focusWild!==null&&ch.pieces[ch.focusWild]&&
     ch.pieces[ch.focusWild].type==="discard")
    ch.focusWild=null;
  /* 二重取りの選択は、アイテムを持っているときだけ復元する */
  ch.doubleItem=!!raw.doubleItem&&actorHasItem(G.player,"double");
  return ch;
}
/* ===== 操作の適用（埋めたマスの表示と効果の積み込み。効果自体はあとでまとめて発生） ===== */
function applyAction(actor,action){
  var who=actor.key==="player"?"me":"foe";
  G.chainWho=who; G.chainSourceUid=null;
  if(action.type==="fill"){
    var number=(action.number!==undefined&&action.number!==null)
      ?action.number:G.drawn;
    var card=actor.cards[action.ci];
    var out=applyFill(actor,card,action.r,action.c,number,action);
    G.chainWho=null;
    return out;
  }
  var actNumber=(action.number!==undefined&&action.number!==null)
    ?action.number:G.drawn;
  var outcome={type:action.type,actorKey:actor.key,number:actNumber};
  if(action.type==="discard"){
    G.stats[actor.key].discard++;
    beginSentence(who,actNumber+"を破棄");
    gainFocus(actor,1,actor.name+"が破棄した",{subject:"コペイカ"});
    actor.cards.forEach(function(card){
      if(card.def.trigger==="discard")applyEffect(actor,card);
    });
  }
  else if(action.type==="focus"){
    actor.focus-=CFG.focusCost;
    G.focusFlash={actorKey:actor.key,ts:Date.now()};
    G.stats[actor.key].focusSpend++;
    G.stats[actor.key].focusLeftoverUse=
      (G.stats[actor.key].focusLeftoverUse||0)+1;
    var leftIdx=leftoverIndex();
    if(leftIdx!==null&&leftIdx!==undefined&&G.draft){
      if(G.draft.picks[actor.key].indexOf(leftIdx)<0)
        G.draft.picks[actor.key].push(leftIdx);
      G.draft.leftoverTakenBy=actor.key;
    }
    /* あなたが相手の予定の残り駒を先に取ったら、相手のその予定は
       取り消し（相手はコペイカを消費しない）。選択時に取り消し済み
       なら何もしない */
    if(actor.key==="player")cancelEnemyLeftoverPlan();
    var focusSentenceId=beginSentence(who,null,"コペイカ"+CFG.focusCost+"枚を消費"+
      " 残り駒"+(leftIdx!==null&&leftIdx!==undefined?G.roundDraws[leftIdx]:"")+"を取る");
    recordDelta(focusSentenceId,actor.key,"focus",-CFG.focusCost);
  }
  else if(action.type==="focusShield"){
    actor.focus-=CFG.focusShieldCost;
    G.focusFlash={actorKey:actor.key,ts:Date.now()};
    actor.focusShieldUsedTurn=true;
    G.stats[actor.key].focusSpend++;
    G.stats[actor.key].focusShieldUse=
      (G.stats[actor.key].focusShieldUse||0)+1;
    var shieldSentenceId=beginSentence(who,"コペイカ"+CFG.focusShieldCost+"枚を消費");
    recordDelta(shieldSentenceId,actor.key,"focus",-CFG.focusShieldCost);
    gainShield(actor,CFG.focusShieldValue,actor.name+"のコペイカ消費",
      {subject:"課税 −"});
  }
  else if(action.type==="itemDouble"){
    /* 二重取り: このターンの儲けと非課税が1.5倍になる */
    if(consumeItem(actor,"double"))actor.doubleActive=true;
    beginSentence(who,null,"二重取り このターンの儲けと非課税が"+
      CFG.doubleRate+"倍");
  }
  else if(action.type==="focusWild"){
    /* コペイカ5で駒を強制割当する。実際の置き場所は続く fill で決まる */
    actor.focus-=CFG.focusWildCost;
    G.focusFlash={actorKey:actor.key,ts:Date.now()};
    G.stats[actor.key].focusSpend++;
    G.stats[actor.key].focusWildUse=
      (G.stats[actor.key].focusWildUse||0)+1;
    var wildSentenceId=beginSentence(who,null,"コペイカ"+CFG.focusWildCost+
      "枚を消費 駒"+(actNumber!==null&&actNumber!==undefined?actNumber:"")+
      "を強制割当する");
    recordDelta(wildSentenceId,actor.key,"focus",-CFG.focusWildCost);
  }
  G.currentSentenceId=null;
  G.chainWho=null;
  return outcome;
}

function scoreCell(actor,opt,number){
  var card=opt.card, s=0;
  if(opt.exact){ s+=500;
    if(card.def.trigger==="exact")s+=140;
    if(card.def.trigger==="exactOdd"&&number%2===1)s+=170; }
  if(card.def.trigger==="adjacent"&&adjacentFilled(card,opt.r,opt.c))s+=90;
  /* 列完成は1500₽＋役。完全一致より優先して狙う。
     役の高い列は、埋まってきたら優先して育てる */
  if(rowFilledCount(card,opt.r)===4)s+=750+rowRoleTotal(card,opt.r)*60;
  else if(rowFilledCount(card,opt.r)>=3)s+=rowRoleTotal(card,opt.r)*8;
  if(milestoneEffect(card,rowFilledCount(card,opt.r)+1,cardFilledCount(card)+1))s+=120;
  if(card.def.trigger==="fill")s+=35;
  /* ミニ役がそろう埋め方は+100₽ぶん、そろいかけを作る埋め方は少しだけ */
  s+=miniCompleteCount(card,opt.r,opt.c)*115;
  s+=miniSetupCount(card,opt.r,opt.c)*16;
  if(!opt.exact&&opt.ones&&!actor.onesShieldGained&&actor.shield<CFG.shieldMax)s+=110;
  if(!opt.exact&&opt.tens&&!actor.tensFocusGained&&actor.focus<CFG.focusMax)
    s+=actor.focus===CFG.focusWildCost-1?150:80;
  s+=tierBonus(card.def)*14;
  if(!opt.exact)s+=G.poolCounts[opt.card.rows[opt.r][opt.c].num]>0?-28:28;
  s+=rowFilledCount(card,opt.r)*13;
  s+=cardFilledCount(card)*2;
  return s;
}
function bestFill(actor,number){
  var opts=fillableCells(actor,number);
  if(!opts.length)return null;
  var scored=opts.map(function(o){
    return {opt:o,score:scoreCell(actor,o,number)};});
  scored.sort(function(a,b){return b.score-a.score;});
  return scored[0].opt;
}
/* コペイカ5の強制割当で一番よい置き方。どの駒を強制割当するか（元の駒の
   使い道が小さいもの）と、どのマスに置くか（完全一致として評価し、
   列完成・カード効果・ミニ役を含む）を合わせて選ぶ。
   他の駒で完全一致できるマスは、強制割当を使う必要がないので除く */
function bestWildFill(actor,remaining){
  if(!remaining||!remaining.length||!actor.cards.length)return null;
  var best=null;
  remaining.forEach(function(piece){
    var number=G.roundDraws[piece];
    var normalOpt=bestFill(actor,number);
    var normalValue=normalOpt?scoreCell(actor,normalOpt,number):0;
    actor.cards.forEach(function(card,ci){
      card.rows.forEach(function(row,r){
        row.forEach(function(cell,c){
          if(!cell||cell.filled)return;
          var duplicate=remaining.some(function(other){
            return other!==piece&&G.roundDraws[other]===cell.num;});
          if(duplicate)return;
          var opt={card:card,ci:ci,r:r,c:c,exact:true,ones:true,tens:true};
          var score=scoreCell(actor,opt,cell.num);
          /* 他の駒で列完成できるマスを強制割当で取るのは無駄 */
          var otherRow=remaining.some(function(other){
            return other!==piece&&rowFilledCount(card,r)===4&&
              canFill(cell.num,G.roundDraws[other]);});
          if(otherRow)score-=500;
          var net=score-normalValue;
          if(!best||net>best.net)
            best={piece:piece,ci:ci,r:r,c:c,cellNum:cell.num,
              score:score,net:net,
              rowDone:rowFilledCount(card,r)===4,
              effect:card.def.trigger==="exact"||
                card.def.trigger==="fill"||
                milestoneEffect(card,rowFilledCount(card,r)+1,
                  cardFilledCount(card)+1),
              mini:miniCompleteCount(card,r,c)};
        });
      });
    });
  });
  return best;
}
function decideFocus(actor,allowLeftover,remaining){
  var shieldReady=actor.focus>=CFG.focusShieldCost&&
    actor.shield<CFG.shieldMax&&!actor.focusShieldUsedTurn;
  var opp=foe(actor);
  if(!remaining)remaining=ownPickIndices(actor.key);
  /* 残り駒が相手の予定に入っていても、1000₽以上勝っている時だけ取れない。
     それ以外は先手のあなたが先に取れる */
  if(actor.key==="player"&&planBlocksLeftover())allowLeftover=false;
  /* 予定が見えている側（シミュレーションのあなた側AI）だけが使う、
     相手の儲けの見込み */
  var intentScore=(actor.key==="player"&&G.enemyPlan&&
    !G.enemyPlan.executed)?G.enemyPlan.totalScore:0;
  /* コペイカ5: 強制割当。列完成できるなら迷わず使い、効果やミニ役まで
     付く強い置き方・終盤・最終ラウンドでも使う。それ以外は上限のまま
     ためて、次のラウンドの列完成などに残す（小さい使い道では崩さない） */
  if(actor.focus>=CFG.focusWildCost&&remaining.length){
    var wild=bestWildFill(actor,remaining);
    if(wild){
      if(wild.rowDone||isFinalRound()||wild.net>=620||
         (G.round>=7&&wild.net>=430)||
         (G.round>=5&&wild.effect&&wild.net>=520))
        return {type:"focusWild",piece:wild.piece,ci:wild.ci,r:wild.r,
          c:wild.c,number:G.roundDraws[wild.piece],cellNum:wild.cellNum};
      return null;
    }
  }
  /* ためる判断: コペイカ3以上（最終ラウンド以外）は、強制割当に届くまで
     小さい使い道を控える。残り駒は列完成・完全一致級のときだけ、
     課税は相手の大きな儲けが見えているときや大きく負けているときだけ */
  var saving=!isFinalRound()&&actor.focus>=3;
  /* コペイカ3で残り駒を取る（コペイカ2の課税と競合させる）。完全一致・マイルストーン・
     ボーナス・進んだ列への部分一致に使えるか、相手の完全一致・列完成の駒を
     相手に取らせないために破棄するとき */
  if(allowLeftover!==false&&actor.focus>=CFG.focusCost&&leftoverAvailable()){
    var number=G.roundDraws[leftoverIndex()];
    var opt=bestFill(actor,number);
    var valuable=false;
    if(opt){
      valuable=opt.exact||rowFilledCount(opt.card,opt.r)===4||
        milestoneEffect(opt.card,rowFilledCount(opt.card,opt.r)+1,
          cardFilledCount(opt.card)+1)||
        opt.card.def.trigger==="fill"||
        miniCompleteCount(opt.card,opt.r,opt.c)>0||
        (!opt.exact&&opt.ones&&!actor.onesShieldGained)||
        (!opt.exact&&opt.tens&&!actor.tensFocusGained)||
        rowFilledCount(opt.card,opt.r)>=2;
      /* ためている間は、列完成か完全一致級の残り駒だけ取る
         （コペイカ4では列完成だけ。あと1枚で強制割当に届くため） */
      if(saving)
        valuable=rowFilledCount(opt.card,opt.r)===4||
          (actor.focus<CFG.focusWildCost-1&&opt.exact);
      /* 格上げ: ためている間も、通常の基準で価値がある残り駒や
         あなたの完全一致・列完成を止める残り駒は取る */
      if(!valuable&&actor.key==="enemy"&&foeSkill().pro){
        valuable=opt.exact||rowFilledCount(opt.card,opt.r)===4||
          milestoneEffect(opt.card,rowFilledCount(opt.card,opt.r)+1,
            cardFilledCount(opt.card)+1)||
          opt.card.def.trigger==="fill"||
          miniCompleteCount(opt.card,opt.r,opt.c)>0||
          (!opt.exact&&opt.ones&&!actor.onesShieldGained)||
          (!opt.exact&&opt.tens&&!actor.tensFocusGained)||
          rowFilledCount(opt.card,opt.r)>=2;
        if(!valuable){
          var pOpt=bestFill(G.player,number);
          valuable=!!pOpt&&(pOpt.exact||
            rowFilledCount(pOpt.card,pOpt.r)===4);
        }
      }
    }
    if(!valuable&&!saving){
      var opp2=foe(actor), oppOpt=bestFill(opp2,number);
      valuable=!!oppOpt&&(oppOpt.exact||
        rowFilledCount(oppOpt.card,oppOpt.r)===4);
    }
    if(valuable)return {type:"focus"};
  }
  /* コペイカ2: 相手が自分より先行しているとき、または最終ラウンド
     （コペイカを持ち越しても意味がない）なら課税 −200₽（1ターン1回まで）。
     残り駒を取る判断は上で済んでいるので、最終ラウンドでも
     駒取りを優先できる */
  if(shieldReady){
    if(saving){
      /* ためている間は、相手の列完成級の儲けが見えているときや
         大きく負けているときだけ課税で崩す */
      if(intentScore-actor.shield>=
           (actor.focus>=CFG.focusWildCost-1?8:6))
        return {type:"focusShield"};
      if(actor.focus<CFG.focusWildCost-1&&
         opp.score-actor.score>=CFG.comebackGap)
        return {type:"focusShield"};
    }else{
      /* 予定が見えている側（シミュレーションのあなた側AI）:
         相手の儲けの見込みが、今かかっている課税では引き切れない
         ほど大きいラウンドは、コペイカ2の課税で引く */
      if(intentScore-actor.shield>=3)return {type:"focusShield"};
      if(opp.score>actor.score||isFinalRound())
        return {type:"focusShield"};
    }
  }
  return null;
}
function decideDrawn(actor,number){
  var opt=bestFill(actor,number);
  if(opt){
    var rowDone=rowFilledCount(opt.card,opt.r)===4;
    var onesBonus=!opt.exact&&opt.ones&&!actor.onesShieldGained&&actor.shield<CFG.shieldMax;
    var tensBonus=!opt.exact&&opt.tens&&!actor.tensFocusGained&&actor.focus<CFG.focusMax;
    var milestone=milestoneEffect(opt.card,rowFilledCount(opt.card,opt.r)+1,
      cardFilledCount(opt.card)+1);
    var mini=miniCompleteCount(opt.card,opt.r,opt.c)>0;
    if(opt.exact||rowDone||onesBonus||tensBonus||milestone||mini)
      return {type:"fill",ci:opt.ci,r:opt.r,c:opt.c,number:number};
    /* ボーナスの付かない低価値の部分一致は、コペイカがたまっていない間は
       破棄してコペイカに換える。進んだ列・効果の進捗に近い埋め方は置く。
       あと1枚で強制割当に届くコペイカ4では、まずまずの部分一致でも
       破棄してため切る */
    if(discardBonusTotal(actor)>=2&&!rowDone&&!milestone&&mini===0)
      return {type:"discard",number:number};
    if(actor.focus<CFG.focusMax&&scoreCell(actor,opt,number)<
         (actor.focus===CFG.focusWildCost-1&&!isFinalRound()?170:45))
      return {type:"discard",number:number};
    return {type:"fill",ci:opt.ci,r:opt.r,c:opt.c,number:number};
  }
  return {type:"discard",number:number};
}
/* ドラフトで駒を選ぶ判断: 自分のカードに完全一致する駒を最優先し、
   次に相手の完全一致を奪う。列完成（1500₽）の駒は最優先で取り、相手の列完成も強く止める */
function draftPieceValue(actor,number){
  var opt=bestFill(actor,number);
  /* 破棄でコペイカ+1。あと1枚で強制割当に届くコペイカ4では破棄の価値が上がる */
  if(!opt)return actor.focus===CFG.focusWildCost-1?90:
    actor.focus<CFG.focusMax?35:12;
  var rowDone=rowFilledCount(opt.card,opt.r)===4;
  var milestone=milestoneEffect(opt.card,rowFilledCount(opt.card,opt.r)+1,
    cardFilledCount(opt.card)+1);
  var mini=miniCompleteCount(opt.card,opt.r,opt.c);
  var v;
  if(opt.exact){
    v=1000+(rowDone?450+rowRoleTotal(opt.card,opt.r)*45:0)+
      (opt.card.def.trigger==="exact"?90:0)+(milestone?120:0)+mini*70;
  }else if(rowDone)v=1150+rowRoleTotal(opt.card,opt.r)*45+mini*70;
  else if(milestone)v=420+mini*70;
  else if(mini>0)v=340;
  else if((opt.ones&&!actor.onesShieldGained&&actor.shield<CFG.shieldMax)||
          (opt.tens&&!actor.tensFocusGained&&actor.focus<CFG.focusMax))v=230;
  else v=90+rowFilledCount(opt.card,opt.r)*15+cardFilledCount(opt.card)*2;
  return v+tierBonus(opt.card.def)*10+miniSetupCount(opt.card,opt.r,opt.c)*10;
}
function draftScore(actor,opp,number){
  var own=draftPieceValue(actor,number);
  var oppOpt=bestFill(opp,number), deny=0;
  if(oppOpt){
    if(oppOpt.exact)deny=620+(rowFilledCount(oppOpt.card,oppOpt.r)===4
      ?rowRoleTotal(oppOpt.card,oppOpt.r)*45:0);
    else if(rowFilledCount(oppOpt.card,oppOpt.r)===4)
      deny=850+rowRoleTotal(oppOpt.card,oppOpt.r)*45;
    else if(miniCompleteCount(oppOpt.card,oppOpt.r,oppOpt.c)>0)deny=110;
    else if((oppOpt.ones&&!opp.onesShieldGained)||
            (oppOpt.tens&&!opp.tensFocusGained))deny=90;
  }
  return own+deny;
}
/* 相手の選択順: 選んだ駒のうち価値の高い埋め方ができるものから選ぶ */
function decideNextPiece(actor,remaining){
  var best=null;
  remaining.forEach(function(i){
    var number=G.roundDraws[i];
    var opt=bestFill(actor,number);
    var score=opt?scoreCell(actor,opt,number):-50;
    if(!best||score>best.score)best={index:i,score:score};
  });
  if(!best)return null;
  return {index:best.index,action:decideDrawn(actor,G.roundDraws[best.index])};
}
/* ===== 相手の予定（意図表示） =====
   ドラフト直後に、相手のこのラウンドの行動を全部先に決める。
   決め方は今までの相手AI（decideFocus／decideNextPiece）そのままで、
   盤面を変えないよう複製の上で試してから、行動の列と
   入る金額の見込み（儲け・非課税・課税・コペイカ・列完成・役）を
   覚えておく。あなたの操作で相手の予定が成り立たなくなることは
   ない: 効果は両者の操作が終わってからまとめて発生するので、
   あなたの課税やコペイカ奪取で相手の置き場所が変わることはない。
   残り駒だけは例外で、あなたが1000₽以上勝っている時だけ予定が
   優先してあなたは取れない。それ以外（差が1000₽未満か負けている
   時）は、置く順で先手のあなたが先に取れて、その場合は相手の
   残り駒の予定だけが取り消しになる（相手はコペイカを消費しない） */
function cloneActorForPlan(actor){
  var c=makeActor(actor.key,actor.name);
  c.score=actor.score; c.shield=actor.shield; c.focus=actor.focus;
  c.items=actorItems(actor).slice(); c.doubleActive=!!actor.doubleActive;
  c.dicePenaltyActive=actor.dicePenaltyActive;
  c.dicePenaltyNext=actor.dicePenaltyNext;
  c.onesShieldGained=actor.onesShieldGained;
  c.tensFocusGained=actor.tensFocusGained;
  c.focusShieldUsedTurn=actor.focusShieldUsedTurn;
  c.cards=actor.cards.map(function(card){
    return {uid:card.uid,def:card.def,
      rowDone:card.rowDone.slice(),pendingDone:card.pendingDone,
      _miniTriples:card._miniTriples,
      rows:card.rows.map(function(row){
        return row.map(function(cell){
          return cell?{num:cell.num,filled:cell.filled}:null;});})};
  });
  return c;
}
/* カード効果が発動したときの見込みを entry に足す（課税は逆転補正込み） */
function planEffectAmounts(actor,card,entry){
  var d=card.def, v=effectValue(card), v2=effectValue2(card);
  switch(d.kind){
    case "score": entry.score+=v; break;
    case "shieldPct": entry.shield+=shieldAmount(actor,pctEstimate(d.pct)); break;
    case "scorePct": entry.score+=pctEstimate(d.pct); break;
    case "shield": entry.shield+=shieldAmount(actor,v); break;
    case "bonus": entry.bonus+=v; break;
    case "disFocusShield":
      entry.shield+=shieldAmount(actor,v); entry.steal=v2; break;
    case "disDice": entry.dice=true; entry.focus+=v; break;
    case "scoreShield":
      entry.score+=v; entry.shield+=shieldAmount(actor,v2); break;
    case "scoreBonus": entry.score+=v; entry.bonus+=v2; break;
    case "scoreFocus": entry.score+=v; entry.focus+=v2; break;
  }
}
function planEnemyTurn(remainingOverride){
  var clone=cloneActorForPlan(G.enemy);
  var remaining=(remainingOverride&&remainingOverride.length)
    ?remainingOverride.slice():ownPickIndices("enemy");
  var actions=[];
  function newEntry(type,piece,number){
    return {type:type,piece:(piece===undefined?null:piece),
      number:(number===undefined?null:number),
      ci:null,r:null,c:null,cellNum:null,exact:false,rowDone:false,
      roleTotal:0,effect:false,score:0,bonus:0,shield:0,focus:0,
      steal:0,dice:false,mini:0,wild:false};
  }
  /* 置く手の見込みを複製の上で計算する（強制割当は完全一致として扱う） */
  function planFill(piece,number,ci,r,c,wild){
    var entry=newEntry("fill",piece,number);
    var card=clone.cards[ci], cell=card.rows[r][c];
    entry.ci=ci; entry.r=r; entry.c=c; entry.cellNum=cell.num;
    entry.cardUid=card.uid; entry.wild=!!wild;
    var effNumber=wild?cell.num:number;
    entry.exact=cell.num===effNumber;
    var rowAfter=rowFilledCount(card,r)+1;
    var filledAfter=cardFilledCount(card)+1;
    if(entry.exact)entry.score+=CFG.exactScore;
    if(!entry.exact&&onesMatch(cell.num,effNumber)&&
       !clone.onesShieldGained){
      clone.onesShieldGained=true;
      entry.shield+=shieldAmount(clone,1);
    }
    if(!entry.exact&&tensMatch(cell.num,effNumber)&&
       !clone.tensFocusGained){
      clone.tensFocusGained=true;
      entry.focus+=1;
    }
    entry.mini=miniCompleteCount(card,r,c);
    if(entry.mini>0)entry.score+=entry.mini*CFG.miniRoleScore;
    if(!card.rowDone[r]&&rowAfter===5){
      entry.rowDone=true;
      entry.roleTotal=rowRoleTotal(card,r);
      entry.score+=CFG.rowScore+entry.roleTotal;
      card.rowDone[r]=true;
      rowDoneAnyAmounts(clone,entry);
    }
    entry.effect=fillTriggerFires(card,entry.exact,effNumber,
      rowAfter,filledAfter,adjacentFilled(card,r,c),entry.rowDone);
    if(entry.effect)planEffectAmounts(clone,card,entry);
    cell.filled=true;
    return entry;
  }
  /* ===== 判断の質（ステージ別の強さ。FOE_SKILL） =====
     skill.err の相手は、コペイカの使いどころを逃し、置く駒と
     マスを間違える。skill.pro の相手は、試し置きで実際の
     見込み額を比べて最善の手を選ぶ */
  var skill=foeSkill();
  /* 試し置きのための盤面の控えと復元（planFill が変えるのは
     マスの filled・列完成フラグ・一の位／十の位の済みフラグだけ） */
  function snapshotClone(){
    return {ones:clone.onesShieldGained,tens:clone.tensFocusGained,
      cards:clone.cards.map(function(card){
        return {rowDone:card.rowDone.slice(),
          filled:card.rows.map(function(row){
            return row.map(function(cell){
              return cell?!!cell.filled:false;});})};
      })};
  }
  function restoreClone(snap){
    clone.onesShieldGained=snap.ones;
    clone.tensFocusGained=snap.tens;
    clone.cards.forEach(function(card,ci){
      card.rowDone=snap.cards[ci].rowDone.slice();
      card.rows.forEach(function(row,r){
        row.forEach(function(cell,c){
          if(cell)cell.filled=snap.cards[ci].filled[r][c];});
      });
    });
  }
  /* 見込み額の金額換算（点）: 儲けと非課税はそのまま、課税は
     相手の儲けを引く分、コペイカは使い道の分だけ少し割り引く */
  function entryGain(e){
    return e.score+e.bonus*1.05+e.shield*0.85+e.focus*1.25+
      (e.steal||0)*0.85;
  }
  /* 試し置きの評価: 実際の見込み額に、従来の評価（列の進み・
     布石など先の価値）の縮小分を足す。実額だけだと、目先の
     得点のない布石まで切り捨ててしまうため */
  function trialFillGain(piece,number,ci,r,c,wild){
    var card=clone.cards[ci], cellNum=card.rows[r][c].num;
    var opt={card:card,ci:ci,r:r,c:c,
      exact:wild||cellNum===number,
      ones:onesMatch(cellNum,number),tens:tensMatch(cellNum,number)};
    var sc=scoreCell(clone,opt,wild?cellNum:number);
    var snap=snapshotClone();
    var e=planFill(piece,number,ci,r,c,wild);
    var g=entryGain(e)+sc*0.007;
    restoreClone(snap);
    return g;
  }
  /* 1手の評価（破棄はコペイカ+1と破棄で発動する効果の実額） */
  function planActionGain(piece,action){
    if(action.type==="fill")
      return trialFillGain(piece,G.roundDraws[piece],
        action.ci,action.r,action.c,false);
    return (clone.focus<CFG.focusMax?0.9:0)+
      discardBonusTotal(clone);
  }
  /* 配置の格上げ: 従来の判断をまず取り、試し置きの評価が
     はっきり上回る手があるときだけ差し替える。従来の判断が
     見落とす「効果の実額の大きい埋め方」を拾うのが狙い */
  function proNextPiece(){
    var best=decideNextPiece(clone,remaining);
    if(!best)return null;
    var bestGain=planActionGain(best.index,best.action);
    remaining.forEach(function(piece){
      var number=G.roundDraws[piece];
      var dg=planActionGain(piece,{type:"discard",number:number});
      if(dg>bestGain+0.25){
        best={index:piece,action:{type:"discard",number:number}};
        bestGain=dg;
      }
      fillableCells(clone,number).forEach(function(opt){
        var g=trialFillGain(piece,number,opt.ci,opt.r,opt.c,false);
        if(g>bestGain+0.25){
          best={index:piece,
            action:{type:"fill",ci:opt.ci,r:opt.r,c:opt.c,
              number:number}};
          bestGain=g;
        }
      });
    });
    return best;
  }
  /* 強制割当の格上げ判断: 全ての駒×マスを試し置きし、通常の
     埋め方との実額の差が大きいときだけ使う */
  function proWildChoice(){
    var best=null;
    remaining.forEach(function(piece){
      var number=G.roundDraws[piece];
      var normalOpt=bestFill(clone,number);
      var normalGain=normalOpt
        ?trialFillGain(piece,number,normalOpt.ci,normalOpt.r,
            normalOpt.c,false)
        :(clone.focus<CFG.focusMax?1.25:0)+discardBonusTotal(clone);
      clone.cards.forEach(function(card,ci){
        card.rows.forEach(function(row,r){
          row.forEach(function(cell,c){
            if(!cell||cell.filled)return;
            /* 他の駒で完全一致できるマスは強制割当の無駄 */
            var duplicate=remaining.some(function(other){
              return other!==piece&&G.roundDraws[other]===cell.num;});
            if(duplicate)return;
            var g=trialFillGain(piece,number,ci,r,c,true);
            var net=g-normalGain;
            if(!best||net>best.net)
              best={piece:piece,ci:ci,r:r,c:c,cellNum:cell.num,
                net:net,rowDone:rowFilledCount(card,r)===4};
          });
        });
      });
    });
    if(!best)return null;
    if(best.rowDone||isFinalRound()||best.net>=4.6||
       (G.round>=7&&best.net>=3.2)||(G.round>=5&&best.net>=5.2))
      return best;
    return null;
  }
  /* ミスの手: 無作為な残り駒を、置けるマスがあれば無作為な
     マスへ（時々、置けるのに破棄する） */
  function sloppyPieceAction(){
    if(!remaining.length)return null;
    var piece=remaining[Math.floor(Math.random()*remaining.length)];
    var number=G.roundDraws[piece];
    var opts=fillableCells(clone,number);
    if(opts.length&&Math.random()<0.75){
      var opt=opts[Math.floor(Math.random()*opts.length)];
      return {index:piece,action:{type:"fill",ci:opt.ci,r:opt.r,
        c:opt.c,number:number}};
    }
    return {index:piece,action:{type:"discard",number:number}};
  }
  /* 配置の総当たり（格上げ）: 残り駒全部の置き方の組み合わせを
     試し置きで評価し、見込み額の合計が最大の組み合わせを選ぶ。
     1個ずつ貪欲に決めるより、列完成や一の位・十の位の取り合いを
     含めた組み合わせで最適になる */
  function proComboActions(){
    var startSnap=snapshotClone();
    var best=null;
    function fillGain(piece,ci,r,c){
      var number=G.roundDraws[piece];
      var card=clone.cards[ci], cellNum=card.rows[r][c].num;
      var opt={card:card,ci:ci,r:r,c:c,exact:cellNum===number,
        ones:onesMatch(cellNum,number),tens:tensMatch(cellNum,number)};
      var sc=scoreCell(clone,opt,number);
      var e=planFill(piece,number,ci,r,c,false);
      return entryGain(e)+sc*0.007;
    }
    function search(rest,chosen,gain){
      if(!rest.length){
        if(!best||gain>best.gain)
          best={gain:gain,actions:chosen.slice()};
        return;
      }
      rest.forEach(function(piece){
        var number=G.roundDraws[piece];
        var nextRest=rest.filter(function(i){return i!==piece;});
        chosen.push({index:piece,
          action:{type:"discard",number:number}});
        search(nextRest,chosen,gain+
          (clone.focus<CFG.focusMax?0.9:0)+discardBonusTotal(clone));
        chosen.pop();
        fillableCells(clone,number).forEach(function(o){
          var snap=snapshotClone();
          var g=fillGain(piece,o.ci,o.r,o.c);
          chosen.push({index:piece,
            action:{type:"fill",ci:o.ci,r:o.r,c:o.c,number:number}});
          search(nextRest,chosen,gain+g);
          chosen.pop();
          restoreClone(snap);
        });
      });
    }
    search(remaining.slice(),[],0);
    restoreClone(startSnap);
    return best?best.actions:null;
  }
  function planFocus(allowLeftover){
    for(var guard=0;guard<12;guard++){
      /* 弱い相手はコペイカの使いどころを逃す */
      if(skill.err&&Math.random()<skill.err)break;
      var f=decideFocus(clone,allowLeftover,remaining);
      if(!f){
        /* 格上げ: あなたの儲けの見込みが大きいラウンドは、
           通常の判断が見送っても課税で引く（コペイカをためて
           いる間は、見込みが特に大きいときだけ崩す） */
        if(skill.pro&&clone.focus>=CFG.focusShieldCost&&
           !clone.focusShieldUsedTurn&&clone.shield<CFG.shieldMax){
          var est=foeExpectedGain();
          if(est-clone.shield>=CFG.focusShieldValue&&
             (clone.focus<3||isFinalRound()||est-clone.shield>=5))
            f={type:"focusShield"};
        }
        /* 格上げ: 通常の判断が見送った強制割当も、実額で
           割に合うなら使う */
        if(skill.pro&&clone.focus>=CFG.focusWildCost&&
           remaining.length){
          var w=proWildChoice();
          if(w)f={type:"focusWild",piece:w.piece,ci:w.ci,r:w.r,
            c:w.c,number:G.roundDraws[w.piece],cellNum:w.cellNum};
        }
        if(!f)break;
      }
      if(f.type==="focusWild"){
        actions.push(newEntry("focusWild",null,f.number));
        clone.focus-=CFG.focusWildCost;
        remaining=remaining.filter(function(i){return i!==f.piece;});
        actions.push(planFill(f.piece,f.number,f.ci,f.r,f.c,true));
      }else if(f.type==="focus"){
        var li=leftoverIndex();
        if(li===null||li===undefined)break;
        var e=newEntry("focus",null,G.roundDraws[li]);
        e.leftoverPiece=li;
        actions.push(e);
        clone.focus-=CFG.focusCost;
        if(remaining.indexOf(li)<0)remaining.push(li);
      }else if(f.type==="focusShield"){
        var e2=newEntry("focusShield",null,null);
        e2.shield+=shieldAmount(clone,CFG.focusShieldValue);
        actions.push(e2);
        clone.focus-=CFG.focusShieldCost;
        clone.focusShieldUsedTurn=true;
      }else break;
    }
  }
  planFocus(true);
  if(skill.pro){
    var combo=proComboActions();
    if(combo)combo.forEach(function(step){
      remaining=remaining.filter(function(i){return i!==step.index;});
      var sa=step.action, snumber=G.roundDraws[step.index];
      if(sa.type==="fill"){
        actions.push(planFill(step.index,snumber,sa.ci,sa.r,sa.c,false));
      }else{
        var sentry=newEntry(sa.type,step.index,snumber);
        sentry.focus+=1;
        sentry.bonus+=discardBonusTotal(clone);
        actions.push(sentry);
      }
    });
  }
  while(remaining.length){
    var next=skill.pro?proNextPiece()
      :decideNextPiece(clone,remaining);
    if(!next)break;
    /* 弱い相手は置く駒と置き方を間違える */
    if(skill.err&&Math.random()<skill.err){
      var sloppy=sloppyPieceAction();
      if(sloppy)next=sloppy;
    }
    remaining=remaining.filter(function(i){return i!==next.index;});
    var a=next.action, number=G.roundDraws[next.index];
    if(a.type==="fill"){
      actions.push(planFill(next.index,number,a.ci,a.r,a.c,false));
    }else{
      var entry=newEntry(a.type,next.index,number);
      /* 破棄でコペイカ+1（上限で増えない場合もあるので見込み） */
      entry.focus+=1;
      entry.bonus+=discardBonusTotal(clone);
      actions.push(entry);
    }
  }
  planFocus(false);
  var plan={actions:actions,done:0,executed:false,
    reservedLeftover:actions.some(function(e){return e.type==="focus";}),
    totalScore:0,totalBonus:0,totalShield:0,totalFocus:0,
    rowCount:0,roleTotal:0};
  actions.forEach(function(e){
    plan.totalScore+=e.score; plan.totalBonus+=e.bonus;
    plan.totalShield+=e.shield; plan.totalFocus+=e.focus;
    if(e.rowDone){plan.rowCount++; plan.roleTotal+=e.roleTotal;}
  });
  /* 二重取り: 見込みが大きいターンに使う。予定表示の金額は
     駒ごとも合計も1.5倍で出し、アイテムの消費は実行したとき。
     予定を作り直して見込みが下がれば、使わない予定に戻る */
  if(actorHasItem(G.enemy,"double")&&
     !(skill.err&&Math.random()<skill.err)&&
     (decideDoubleUse(plan.totalScore,plan.totalBonus)||
      (skill.pro&&plan.totalScore+plan.totalBonus>=6))){
    plan.doubleItem=true;
    actions.forEach(function(e){
      e.score*=CFG.doubleRate; e.bonus*=CFG.doubleRate;
    });
    plan.totalScore*=CFG.doubleRate;
    plan.totalBonus*=CFG.doubleRate;
    actions.unshift(newEntry("itemDouble",null,null));
  }
  return plan;
}
/* 残り駒が相手の予定に入っているか */
function planReservedLeftover(){
  return !!(G&&G.enemyPlan&&G.enemyPlan.reservedLeftover&&
    !G.enemyPlan.executed);
}
/* あなたが1000₽（CFG.comebackGap=10点）以上勝っているか。
   このときだけ相手の予定が優先し、残り駒は取れない */
function playerLeadingBig(){
  return !!(G&&G.player&&G.enemy&&
    (G.player.score-G.enemy.score>=CFG.comebackGap));
}
/* 相手の予定が残り駒取りを実際に阻むか（1000₽以上勝っている時だけ） */
function planBlocksLeftover(){
  return planReservedLeftover()&&playerLeadingBig();
}
/* 差が1000₽未満の拮抗か負けている時は、置く順で先手のあなたが
   相手の予定より先に残り駒を取れる（相手の予定は取り消しになる） */
function canStealReservedLeftover(){
  return planReservedLeftover()&&!playerLeadingBig();
}
function recomputePlanTotals(plan){
  if(!plan)return;
  plan.totalScore=0; plan.totalBonus=0; plan.totalShield=0;
  plan.totalFocus=0; plan.rowCount=0; plan.roleTotal=0;
  plan.actions.forEach(function(e){
    plan.totalScore+=e.score||0; plan.totalBonus+=e.bonus||0;
    plan.totalShield+=e.shield||0; plan.totalFocus+=e.focus||0;
    if(e.rowDone){plan.rowCount++; plan.roleTotal+=e.roleTotal||0;}
  });
}
/* あなたが残り駒を先に取ったとき、相手のその予定を取り消す。
   取り消した手は覚えておき、あなたが取りを取り消したら戻せる。
   相手はまだ実行していないのでコペイカは消費しない */
function cancelEnemyLeftoverPlan(){
  var plan=G&&G.enemyPlan;
  if(!plan||plan.executed||!plan.reservedLeftover)return false;
  var li=leftoverIndex();
  if(li===null||li===undefined)return false;
  var removed=[], kept=[];
  plan.actions.forEach(function(e,i){
    if(e.type==="focus"||e.piece===li)removed.push({index:i,entry:e});
    else kept.push(e);
  });
  if(!removed.length)return false;
  plan.cancelledLeftover=removed;
  plan.leftoverStolen=true;
  if(G)G.leftoverStolenPlan=true;
  plan.actions=kept;
  plan.reservedLeftover=false;
  recomputePlanTotals(plan);
  return true;
}
function restoreEnemyLeftoverPlan(){
  var plan=G&&G.enemyPlan;
  if(!plan||!plan.cancelledLeftover||!plan.cancelledLeftover.length)
    return false;
  var removed=plan.cancelledLeftover.slice().sort(function(a,b){
    return a.index-b.index;});
  removed.forEach(function(r){
    plan.actions.splice(Math.min(r.index,plan.actions.length),0,r.entry);
  });
  plan.cancelledLeftover=null;
  plan.leftoverStolen=false;
  if(G)G.leftoverStolenPlan=false;
  plan.reservedLeftover=true;
  recomputePlanTotals(plan);
  return true;
}
/* 予定の1手を実際の操作に直す。予定どおりが原則で、盤面が
   食い違っていた場合（旧保存からの再開など）だけ、その駒の
   行き先をその場で決め直して破綻しないようにする */
function planEntryAction(entry){
  var ai=G.enemy;
  if(entry.type==="fill"){
    var card=ai.cards[entry.ci];
    var cell=card&&card.rows[entry.r]?card.rows[entry.r][entry.c]:null;
    if(entry.wild){
      if(cell&&!cell.filled)
        return {type:"fill",ci:entry.ci,r:entry.r,c:entry.c,
          number:cell.num,wild:true,originalNumber:entry.number};
      return decideDrawn(ai,entry.number);
    }
    if(cell&&!cell.filled&&canFill(cell.num,entry.number))
      return {type:"fill",ci:entry.ci,r:entry.r,c:entry.c,
        number:entry.number};
    return decideDrawn(ai,entry.number);
  }
  if(entry.type==="focusWild"){
    if(ai.focus<CFG.focusWildCost)return null;
    return {type:"focusWild",number:entry.number};
  }
  if(entry.type==="focus"){
    if(ai.focus<CFG.focusCost)return null;
    if(G.draft&&G.draft.leftoverTakenBy&&
       G.draft.leftoverTakenBy!=="enemy")return null;
    return {type:"focus"};
  }
  if(entry.type==="focusShield"){
    if(ai.focus<CFG.focusShieldCost||ai.focusShieldUsedTurn)return null;
    return {type:"focusShield"};
  }
  if(entry.type==="itemDouble"){
    if(!actorHasItem(ai,"double")||ai.doubleActive)return null;
    return {type:"itemDouble"};
  }
  /* トリックは予定を決める前に交換済みなので、実行時は知らせるだけ */
  if(entry.type==="itemTrick")return null;
  return {type:entry.type,number:entry.number};
}
async function aiSequence(){
  var ai=G.enemy, seq=gameSeq;
  if(!G.enemyPlan)
    G.enemyPlan=planEnemyTurn(
      Array.isArray(G.aiRemaining)&&G.aiRemaining.length
        ?G.aiRemaining:null);
  var plan=G.enemyPlan;
  /* 予定を1手ずつそのまま実行する。実行済みの手数は先に進めて
     保存するので、演出中に画面を切り替えても二重に動かない */
  while(seq===gameSeq&&!G.over&&(plan.done||0)<plan.actions.length){
    while(homeOpen&&seq===gameSeq&&!G.over)await sleep(250);
    if(seq!==gameSeq||G.over)break;
    var entry=plan.actions[plan.done];
    plan.done=(plan.done||0)+1;
    if(entry.piece!==null&&entry.piece!==undefined)
      G.aiRemaining=(G.aiRemaining||[]).filter(function(i){
        return i!==entry.piece;});
    if(entry.number!==null&&entry.number!==undefined)
      G.drawn=entry.number;
    var action=planEntryAction(entry);
    if(action)await animateAction(ai,action);
    else render();
  }
  if(seq!==gameSeq||G.over)return;
  plan.executed=true;
  endOperation(ai);
}
/* シミュレーション用: 1人分の選択を同期実行し、両者終われば解決まで進める。
   相手は表示していた予定どおりに動く */
function aiPlayTurnSync(actor){
  if(actor.key==="enemy"){
    ensureEnemyPlan(false);
    var plan=G.enemyPlan;
    while(!G.over&&(plan.done||0)<plan.actions.length){
      var entry=plan.actions[plan.done];
      plan.done=(plan.done||0)+1;
      var action=planEntryAction(entry);
      if(action)applyAction(actor,action);
    }
    plan.executed=true;
    if(!G.over)endOperation(actor);
    return;
  }
  /* シミュレーションのあなた側AIも同じ条件でアイテムを使う。
     トリックで駒が替わったら相手の予定は決め直す */
  if(decideTrickUse(actor,G.enemy,G.selectedPiece)){
    var trickRes=performTrick(actor.key,G.selectedPiece);
    if(trickRes){
      var oldPlan=G.enemyPlan;
      var trickEntry=oldPlan?oldPlan.actions.filter(function(e){
        return e.type==="itemTrick";})[0]:null;
      G.enemyPlan=planEnemyTurn();
      if(trickEntry)G.enemyPlan.actions.unshift(trickEntry);
    }
  }
  if(actorHasItem(actor,"double")){
    var est={score:0,bonus:0};
    ownPickIndices(actor.key).forEach(function(i){
      var number=G.roundDraws[i], opt=bestFill(actor,number);
      if(!opt)return;
      if(opt.exact)est.score+=CFG.exactScore;
      if(rowFilledCount(opt.card,opt.r)===4)
        est.score+=CFG.rowScore+rowRoleTotal(opt.card,opt.r);
      est.score+=miniCompleteCount(opt.card,opt.r,opt.c)*
        CFG.miniRoleScore;
      var entry={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
      if(fillTriggerFires(opt.card,opt.exact,number,
          rowFilledCount(opt.card,opt.r)+1,
          cardFilledCount(opt.card)+1,
          adjacentFilled(opt.card,opt.r,opt.c),
          rowFilledCount(opt.card,opt.r)===4))
        planEffectAmounts(actor,opt.card,entry);
      est.score+=entry.score; est.bonus+=entry.bonus;
    });
    if(decideDoubleUse(est.score,est.bonus))
      applyAction(actor,{type:"itemDouble"});
  }
  var remaining=ownPickIndices(actor.key);
  for(var guard=0;guard<24&&!G.over;guard++){
    var f=decideFocus(actor,true,remaining);
    if(!f)break;
    applyAction(actor,f);
    if(f.type==="focusWild"){
      remaining=remaining.filter(function(i){return i!==f.piece;});
      applyAction(actor,{type:"fill",ci:f.ci,r:f.r,c:f.c,
        number:f.cellNum,wild:true,originalNumber:f.number});
    }
    if(f.type==="focus"){
      var li=leftoverIndex();
      if(li!==null&&li!==undefined&&remaining.indexOf(li)<0)
        remaining.push(li);
    }
  }
  while(!G.over&&remaining.length){
    var next=decideNextPiece(actor,remaining);
    if(!next)break;
    remaining=remaining.filter(function(i){return i!==next.index;});
    applyAction(actor,next.action);
  }
  for(var guard2=0;guard2<24&&!G.over;guard2++){
    var f2=decideFocus(actor,false,remaining);
    if(f2){applyAction(actor,f2);continue;}
    break;
  }
  if(!G.over)endOperation(actor);
}
function chooseRefillAuto(){
  chooseRefill(bestCardIndex(G.refillCards,G.player));
}

/* ===== 演出 ===== */
function reducedMotion(){
  return typeof window!=="undefined"&&window.matchMedia&&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function rectOf(el){ return el?el.getBoundingClientRect():null; }
function centerOf(rect){ return rect?{x:rect.left+rect.width/2,y:rect.top+rect.height/2}:null; }
function fxLayer(){ return document.getElementById("fx"); }
function animateEl(el,frames,duration,delay){
  return new Promise(function(resolve){
    if(!el||duration<=0){ if(el)el.remove(); resolve(); return; }
    var anim=el.animate(frames,{duration:duration,delay:delay||0,easing:"cubic-bezier(.3,.7,.4,1)",fill:"forwards"});
    var done=false;
    function finish(){ if(done)return; done=true; el.remove(); resolve(); }
    anim.onfinish=finish;
    setTimeout(finish,duration+(delay||0)+120);
  });
}
function sleep(ms){return new Promise(function(r){setTimeout(r,ms);});}
function chainTargetEl(entry){
  if(entry.targetKind==="score")
    return document.querySelector('[data-scorebar="'+entry.targetKey+'"]')||
      document.querySelector(".race-track");
  if(entry.targetKind==="shield")
    return document.querySelector('[data-shield="'+entry.targetKey+'"]')||
      document.querySelector('[data-scorebar="'+entry.targetKey+'"]');
  if(entry.targetKind==="focus")
    return document.querySelector('[data-focus="'+entry.targetKey+'"]');
  if(entry.targetKind==="dice")
    return document.querySelector('[data-actorarea="'+entry.targetKey+'"]');
  return null;
}
/* 効果の発生を見せる: 発生源カードを光らせ、バーのスライドと
   増減チップで結果が分かるようにする。盤面にログ的な文章は出さない
   （内訳はログボタンから）。1つの効果の結果はまとめて見せ、
   読み取れる間隔を空けてから次の効果へ進む */
async function animateChain(chain,fallbackRect){
  if(!chain||!chain.length)return;
  var lit=[];
  chain.forEach(function(entry){
    var sourceEl=entry.sourceUid?
      document.querySelector('[data-carduid="'+entry.sourceUid+'"]'):null;
    if(sourceEl&&lit.indexOf(sourceEl)<0){
      sourceEl.classList.add("cause-glow"); lit.push(sourceEl);
    }
    var targetEl=chainTargetEl(entry);
    if(targetEl&&lit.indexOf(targetEl)<0){
      targetEl.classList.add("target-hit"); lit.push(targetEl);
    }
  });
  var big=chain.some(function(e){return e.big;});
  var dwell=big?FX_BIG_DWELL_MS:FX_DWELL_MS;
  /* 結果が複数ある効果は、少しだけ長く見せる */
  if(chain.length>1)dwell+=Math.min(600,(chain.length-1)*300);
  var waited=0;
  while(waited<dwell&&!G.fxSkip){
    if(homeOpen){await sleep(250);continue;}
    var step=Math.min(120,dwell-waited);
    await sleep(step); waited+=step;
  }
  lit.forEach(function(el){
    el.classList.remove("cause-glow"); el.classList.remove("target-hit");
  });
}
/* 操作フェーズの演出: 先に盤面へ反映して保存し、数字が飛ぶ演出はそのあとに見せる。
   演出の途中で画面を切り替えても、確定済みの内容が二重に起きることはない */
async function animateAction(actor,action){
  var seq=gameSeq;
  if(IS_SIM||reducedMotion()){
    var out0=applyAction(actor,action);
    render();
    return out0;
  }
  var ballRect=rectOf(document.getElementById("centerBand"));
  var fromRect=ballRect, toRect=null;
  var number=(action.number!==undefined&&action.number!==null)
    ?action.number:G.drawn;
  var kind="move";
  if(action.type==="fill"){
    var card=actor.cards[action.ci];
    toRect=rectOf(document.querySelector(
      '[data-cell="'+actor.key+"-"+action.ci+"-"+action.r+"-"+action.c+'"]'));
    var cell=card.rows[action.r][action.c];
    kind=matchKind(cell.num,number)||"move";
  }else if(action.type==="discard"){
    toRect=rectOf(document.querySelector('[data-focus="'+actor.key+'"]'));
  }
  var outcome=applyAction(actor,action);
  G.busy=true; render();
  if(action.type==="focus"||action.type==="focusShield"||
     action.type==="focusWild"||action.type==="itemDouble"){
    await sleep(220);
    if(seq!==gameSeq)return outcome;
    G.busy=false; render();
    return outcome;
  }
  /* 駒が飛ぶ・弾ける演出はやめ、盤面の変化そのものを見せる */
  await sleep(420);
  if(seq!==gameSeq)return outcome;
  G.busy=false;
  render();
  return outcome;
}

/* ===== プレイヤー操作（選ぶ →「決定」で確定） =====
   マス・破棄・コペイカ消費はすべて選択として扱い、
   「決定」を押すまでは自由に変えたり取り消したりできる。
   押した時点でまとめて確定し、相手の操作と効果発生へ進む */
/* メイン表示中の自分のカード（uidで覚える。列完成で消えたら先頭へ、
   補充で来たカードはメインになる。自動保存され復元後も維持される） */
function ensureFocusCard(){
  if(!G||!G.player)return -1;
  for(var i=0;i<G.player.cards.length;i++)
    if(G.player.cards[i].uid===G.focusCardUid)return i;
  G.focusCardUid=G.player.cards.length?G.player.cards[0].uid:null;
  return G.player.cards.length?0:-1;
}
function selectFocusCard(ci){
  var card=G.player.cards[ci]; if(!card)return;
  if(G.focusCardUid===card.uid)return;
  sePaperFlip(); /* 手札の切り替えも紙の「ペラッ」（カードを選ぶときと同じ音。
    すでに表示中のカードを押したときは上の早期リターンで鳴らさない） */
  G.focusCardUid=card.uid;
  render(); /* render時の自動保存で選択が残る。選択途中のマスはそのまま */
}
function playerCanSelect(){
  return !G.busy&&!G.confirming&&G.phase==="player"&&!G.over;
}
function selectPiece(i){
  if(!playerCanSelect())return;
  if(ownPickIndices("player").indexOf(i)<0)return;
  if(G.choice.pieces[i]){
    /* 割り当て済みの駒をもう一度押したら、割り当てを外して
       その駒を選んだ状態にする（置き直し・破棄し直しができる） */
    unassignPiece(i);
    seLift();
    G.selectedPiece=i; G.drawn=G.roundDraws[i]; G.toast=null;
    render(); return;
  }
  G.selectedPiece=i; G.drawn=G.roundDraws[i]; G.toast=null;
  render();
}
function playerFill(ci,r,c){
  if(!playerCanSelect())return;
  var card=G.player.cards[ci]; if(!card||!card.rows[r])return;
  var cell=card.rows[r][c];
  if(!cell||cell.filled)return;
  var pieceAt=pieceChoiceAt(ci,r,c);
  if(pieceAt){
    /* 割り当て済みのマスをもう一度押したら、その駒の割り当てを
       外してその駒を選んだ状態にする（バツは出さない） */
    unassignPiece(pieceAt.index);
    seLift();
    G.selectedPiece=pieceAt.index;
    G.drawn=G.roundDraws[pieceAt.index];
    G.toast=null;
    render(); return;
  }
  if(G.selectedPiece===null)return;
  var number=G.roundDraws[G.selectedPiece];
  var wild=G.choice.focusWild===G.selectedPiece;
  /* 実践チュートリアル（R1〜R3）は置き場所も固定シナリオ。
     違うマスは受け付けず、案内を出す */
  if(G.tut&&G.round<=3&&!wild){
    if(G.round===3&&!G.recPaidPlace&&recommendOn&&
       G.player.focus>=recommendCost()){
      tutNudge("まずは「ヒント」を買ってみましょう。コペイカが"+
        recommendCost()+"枚あれば、置ける場所に印が出ますよ。");
      return;
    }
    var tutTarget=TUT_FILLS[number];
    if(tutTarget===undefined){
      tutNudge("駒"+number+"は置けるマスがありませんね。「破棄」してコペイカに換えましょう。");
      return;
    }
    if(cell.num!==tutTarget){
      tutNudge("駒"+number+"は「"+tutTarget+"」のマスに置きましょう。");
      return;
    }
  }
  if(!validFillChoice(ci,r,c,number,wild))return;
  var assignment={type:"fill",ci:ci,r:r,c:c};
  if(wild)assignment.wild=true;
  assignPiece(G.selectedPiece,assignment);
  sePlace(wild||cell.num===number);
  G.toast=null;
  tutClearNudge();
  advancePieceSelection(G.selectedPiece);
  render();
}
function playerDiscard(){
  if(!playerCanSelect()||G.selectedPiece===null)return;
  var i=G.selectedPiece, cur=G.choice.pieces[i];
  if(cur&&cur.type==="discard"){
    unassignPiece(i);
    seLift();
    G.toast=null;
    render(); return;
  }
  /* 実践チュートリアル（R1〜R3）: 置ける駒の破棄は受け付けない */
  if(G.tut&&G.round<=3&&TUT_FILLS[G.roundDraws[i]]!==undefined){
    tutNudge("あら、その駒は置けるマスがありますよ。駒"+G.roundDraws[i]+"は「"+TUT_FILLS[G.roundDraws[i]]+
      "」のマスに置けます。破棄するのは、置けない駒だけにしましょう。");
    return;
  }
  /* 強制割当するつもりだった駒を破棄したら、強制割当の選択も戻す */
  if(G.choice.focusWild===i)G.choice.focusWild=null;
  assignPiece(i,{type:"discard"});
  tutClearNudge();
  seDiscard();
  G.toast=null;
  advancePieceSelection(i);
  render();
}
/* 強制割当の選択を取り消す（強制割当で置くことにしていたマスも戻す） */
function clearWildChoice(){
  var w=G.choice.focusWild;
  if(w===null||w===undefined)return;
  var a=G.choice.pieces[w];
  if(a&&a.type==="fill"&&a.wild)unassignPiece(w);
  G.choice.focusWild=null;
}
/* コペイカ消費で残り駒を取る選択。取る／取り消すで手元の駒が2個⇄3個に変わる。
   コペイカが実際に減るのは「決定」で確定したとき */
function untakeLeftoverChoice(){
  if(!G.choice.focusLeftover)return;
  var li=leftoverIndex();
  /* 先取りで取り消していた相手の予定は、取りを取り消したら戻す。
     トリック等で予定が作り直されて取り消し分が残っていない場合は、
     予定を決め直して残り駒の予定も戻す */
  if(!restoreEnemyLeftoverPlan()&&G.leftoverStolenPlan&&
     G.phase==="player"&&G.enemyPlan&&!G.enemyPlan.executed){
    var oldPlan=G.enemyPlan;
    var trickEntry=oldPlan.actions.filter(function(e){
      return e.type==="itemTrick";})[0]||null;
    G.draft.picks.player=G.draft.picks.player.filter(function(i){
      return i!==li;});
    if(G.draft.leftoverTakenBy==="player")G.draft.leftoverTakenBy=null;
    G.enemyPlan=planEnemyTurn();
    if(trickEntry)G.enemyPlan.actions.unshift(trickEntry);
    G.leftoverStolenPlan=false;
    G.choice.focusLeftover=false;
    if(li!==null&&li!==undefined){
      unassignPiece(li);
      if(G.selectedPiece===li){
        G.selectedPiece=firstUnassignedPiece();
        G.drawn=G.roundDraws[G.selectedPiece];
      }
    }
    return;
  }
  G.choice.focusLeftover=false;
  if(li!==null&&li!==undefined){
    unassignPiece(li);
    G.draft.picks.player=G.draft.picks.player.filter(function(i){return i!==li;});
    if(G.draft.leftoverTakenBy==="player")G.draft.leftoverTakenBy=null;
    if(G.selectedPiece===li){
      G.selectedPiece=firstUnassignedPiece();
      G.drawn=G.roundDraws[G.selectedPiece];
    }
  }
}
function playerFocus(){
  if(!playerCanSelect())return;
  if(G.tut&&G.round<=3){
    tutNudge("コペイカの使い道は、まずラウンド3の「ヒント」で覚えましょう。ほかの使い方は、そのあとでいいんです。");
    return;
  }
  if(G.choice.focusLeftover){
    untakeLeftoverChoice();
    G.toast=null;
  }else{
    if(G.player.focus<CFG.focusCost||!leftoverAvailable()||
       planBlocksLeftover())return;
    var li=leftoverIndex();
    var stealing=canStealReservedLeftover();
    clearWildChoice();
    G.choice.focusLeftover=true; G.choice.focusShield=false;
    G.draft.picks.player.push(li);
    G.draft.leftoverTakenBy="player";
      G.selectedPiece=li; G.drawn=G.roundDraws[li];
    if(stealing&&cancelEnemyLeftoverPlan()){
      var stealText="相手の予定を取り消し：残り駒"+G.roundDraws[li]+
        "をあなたが先に取った（相手はコペイカを消費しない）";
      addLog("me",stealText);
      addEvent("me",stealText);
      G.toast={text:stealText,ts:Date.now()};
    }else G.toast=null;
  }
  render();
}
function playerFocusShield(){
  if(!playerCanSelect())return;
  if(G.tut&&G.round<=3){
    tutNudge("コペイカの使い道は、まずラウンド3の「ヒント」で覚えましょう。ほかの使い方は、そのあとでいいんです。");
    return;
  }
  if(G.choice.focusShield){
    G.choice.focusShield=false;
  }else{
    if(G.player.focus<CFG.focusShieldCost||G.player.shield>=CFG.shieldMax)return;
    G.choice.focusShield=true;
    clearWildChoice();
    untakeLeftoverChoice();
  }
  G.toast=null; render();
}
/* コペイカ5で、選択中の駒を強制割当する選択。強制割当した駒は好きな数字として
   どのマスにも完全一致で置ける。もう一度押すと取り消しで、
   別の駒を選んで押すと強制割当する駒が移る。
   コペイカが実際に減るのは「決定」で確定したとき */
function playerFocusWild(){
  if(!playerCanSelect()||G.selectedPiece===null)return;
  if(G.tut&&G.round<=3){
    tutNudge("コペイカの使い道は、まずラウンド3の「ヒント」で覚えましょう。ほかの使い方は、そのあとでいいんです。");
    return;
  }
  if(G.choice.focusWild===G.selectedPiece){
    clearWildChoice();
  }else{
    if(G.player.focus<CFG.focusWildCost)return;
    if(G.draft&&G.selectedPiece===G.draft.leftover)return;
    G.choice.focusShield=false;
    untakeLeftoverChoice();
    clearWildChoice();
    G.choice.focusWild=G.selectedPiece;
    /* 行き先が決まっていた駒は、強制割当として置き直す */
    if(G.choice.pieces[G.selectedPiece])
      unassignPiece(G.selectedPiece);
  }
  G.toast=null; render();
}
/* 「決定」: 選択をまとめて確定する。
   確定した内容は先に盤面へ反映して保存し、数字が飛ぶ演出はそのあとに見せる。
   演出の途中で画面を切り替えても、確定済みの内容が二重に起きることはない */
async function finishTurn(){
  if(!playerCanSelect())return;
  if(!allAssigned())return;
  var seq=gameSeq;
  var choice=G.choice;
  /* トレイの表示用に選択を残す（相手の番・効果発生中も見える） */
  G.displayAssignments=choice.pieces.map(function(a){
    return a?{type:a.type,ci:a.ci,r:a.r,c:a.c,wild:!!a.wild}:null;});
  G.displayOrder=choice.order.slice();
  G.choice=emptyChoice(); G.toast=null;
  G.confirming=true; G.busy=true;
  seConfirm();
  if(choice.doubleItem)applyAction(G.player,{type:"itemDouble"});
  if(choice.focusShield)applyAction(G.player,{type:"focusShield"});
  if(choice.focusLeftover)applyAction(G.player,{type:"focus"});
  if(choice.focusWild!==null&&choice.focusWild!==undefined)
    applyAction(G.player,{type:"focusWild",
      number:G.roundDraws[choice.focusWild]});
  /* 駒は選んだ順に適用する */
  choice.order.forEach(function(i){
    var a=choice.pieces[i], number=G.roundDraws[i];
    if(a.type==="fill"){
      var cell=G.player.cards[a.ci].rows[a.r][a.c];
      applyAction(G.player,{type:"fill",ci:a.ci,r:a.r,c:a.c,
        number:a.wild?cell.num:number,wild:!!a.wild,
        originalNumber:number});
    }
    else applyAction(G.player,{type:a.type,number:number});
  });
  render();
  /* 駒が飛ぶ・弾ける演出はやめ、確定した盤面を静かに見せる */
  await sleep(reducedMotion()?60:420);
  if(seq!==gameSeq)return;
  G.busy=false; G.confirming=false;
  if(!G.over)endOperation(G.player);
}

