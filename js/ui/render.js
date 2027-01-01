"use strict";
/* ===== 描画 ===== */
/* 文字ラベルの代わりの小さなアイコン（形で状態を示す） */
function destIconHTML(kind){
  var p={
    /* 未定は印なし（空のSVGで高さだけ保ち、レイアウトをずらさない）。
       置いた駒（埋める）はチェック、破棄=× */
    undecided:'',
    done:'<path d="M2.8 8.6l3.6 3.6L13.2 4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>',
    discard:'<path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
    foe:'',
    leftover:''
  }[kind]||"";
  return '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">'+p+"</svg>";
}
/* コペイカピザ（共通部品）: 上限5を72度ずつ5分割し、欠片は数によらず
   金1色で塗る。色では状態を示さず、塗れた欠片の数だけが量を表す
   （現在量と使用コストには枚数の数字も添える）。
   value=塗る欠片の数。opts.gain（破棄・獲得）: 増える欠片も同じ金で
   縁だけ破線にして、増える分だと分かるようにする */
function focusPizzaHTML(value,opts){
  opts=opts||{};
  value=Math.max(0,Math.min(CFG.focusMax,value));
  var pts=[], sectors="";
  for(var k=0;k<CFG.focusMax;k++){
    var ang=(-90+360/CFG.focusMax*k)*Math.PI/180;
    pts.push([(12+10*Math.cos(ang)).toFixed(2),
              (12+10*Math.sin(ang)).toFixed(2)]);
  }
  var gain=opts.gain||0;
  for(var i=0;i<CFG.focusMax;i++){
    var cls="fsec";
    if(i<value)cls+=" on";
    else if(i<value+gain)cls+=" gain";
    else cls+=" empty";
    var a=pts[i], b=pts[(i+1)%CFG.focusMax];
    sectors+='<path class="'+cls+'" d="M12 12 L'+a[0]+" "+a[1]+
      " A10 10 0 0 1 "+b[0]+" "+b[1]+' Z"/>';
  }
  return '<span class="focus-pizza'+(opts.mini?" mini":"")+
    (opts.after?" after":"")+
    (value===0&&!gain?" is-empty":"")+'"'+
    (opts.dataKey?' data-focus="'+opts.dataKey+'"':"")+
    ' aria-hidden="true"><svg viewBox="0 0 24 24">'+sectors+
    '<circle class="fring" cx="12" cy="12" r="10"/>'+
    /* コペイカ硬貨の刻み目 */
    '<circle class="fcoin" cx="12" cy="12" r="8.4"/></svg></span>';
}
/* 使用ボタン用: 必要な状態のピザをそのまま描き、枚数の数字も添える
   （課税＝欠片2個／残り駒＝欠片3個／強制割当＝欠片5個）。
   現在の残量とは連動させず、残量の円と数字を見比べれば使えるかどうかが
   分かる。選択中はボタンが金地になり欠片は白抜きになる */
function focusCostHTML(cost,selected){
  return '<span class="focus-cost" aria-hidden="true">'+focusPizzaHTML(cost)+
    '<span class="focus-cost-num">'+cost+"</span></span>";
}
/* 破棄ボタン用: 現在量に、増える欠片1個を破線の縁で添える */
function focusGainHTML(){
  return focusPizzaHTML(displayStat(G.player,"focus"),{gain:1});
}
/* ログ・確認表の「コペイカ±N」等に添える小さいピザ（欠片の数＝増減量） */
function focusMarkHTML(text){
  var m=/(?:コペイカ|集中)([+\-])(\d+)/.exec(text);
  if(m&&m[1]==="+")
    return focusPizzaHTML(0,{gain:Math.min(CFG.focusMax,+m[2]),mini:true});
  if(m)return focusPizzaHTML(Math.min(CFG.focusMax,+m[2]),{mini:true});
  if(/(?:コペイカ|集中)は上限/.test(text))return focusPizzaHTML(CFG.focusMax,{mini:true});
  if(/(?:コペイカ|集中)は0/.test(text))return focusPizzaHTML(0,{mini:true});
  return focusPizzaHTML(1,{mini:true});
}
/* カード説明文用: 「コペイカ」の直後にピザのマークをくっ付けて出し、
   コペイカがどのアイコンのことか一目で分かるようにする。
   平文を受けて esc してから差し込む（マーク自体は支援技術に読ませない） */
function escWithFocusIcon(s){
  return esc(s).replace(/コペイカ/g,"コペイカ"+
    focusPizzaHTML(CFG.focusMax,{mini:true,after:true}));
}
function flipDotsHTML(done,total){
  var h='<span class="flip-dots" aria-hidden="true">';
  for(var i=0;i<total;i++)h+='<i'+(i<done?' class="on"':"")+"></i>";
  return h+"</span>";
}
function tapCueHTML(label){
  /* 合図は輪などの記号ではなく、短い文字で出す */
  return '<div class="tap-cue" aria-hidden="true">'+esc(label)+"</div>";
}
function waitDotsHTML(label){
  return '<div class="tap-cue" aria-hidden="true">'+esc(label)+"</div>";
}

/* コペイカの現在量: ピザ型の円＋枚数の数字（0でも常時表示）。欠片は金1色で、
   塗れた欠片の数と数字がそのまま量を示す（上限5）。
   自分の分も相手の分も、お金メーターの名前の横に出す
   （centerHTML の meter-head: 左「相手」の横／右「あなた」の横）。
   手元のコペイカ消費ボタン群と相手の顔の横には出さない。
   コペイカが増えたときの飛翔表示・破棄の数字の飛翔先はこの円（data-focus） */
function focusPipsHTML(actor,opts){
  opts=opts||{};
  var value=opts.value!==undefined?opts.value:actor.focus;
  value=Math.max(0,Math.min(CFG.focusMax,value));
  var pizza=focusPizzaHTML(value,{dataKey:actor.key});
  /* コペイカが増えた瞬間だけ、穏やかに反応させる */
  var flash=opts.interactive!==false&&G.focusFlash&&
    G.focusFlash.actorKey===actor.key&&Date.now()-G.focusFlash.ts<750;
  var cls="focus-pips"+(value>=CFG.focusMax?" full":"")+
    (flash?" flash":"")+(opts.fxClass?" "+opts.fxClass:"");
  var inner=pizza+'<span class="focus-count" aria-hidden="true">'+
    value+"</span>";
  if(opts.interactive===false)
    return '<span class="'+cls+'" role="img" aria-label="'+actor.name+
      'のコペイカ'+value+"/"+CFG.focusMax+'">'+inner+"</span>";
  return '<button class="'+cls+'" data-act="focus-info" '+
    'title="コペイカ（小銭、上限'+CFG.focusMax+'）：破棄・十の位一致・毎ラウンド効果でたまる。'+CFG.focusRecommendCost+
    '枚で置き場のヒントを見る、'+CFG.focusShieldCost+
    '枚で課税 −'+rub(shieldAmount(actor,CFG.focusShieldValue))+'（相手の儲けから引く）、'+CFG.focusCost+'枚で残り駒を取る、'+
    CFG.focusWildCost+'枚で駒を強制割当する（タップで説明）" '+
    'aria-label="'+actor.name+'のコペイカ'+value+"/"+CFG.focusMax+'。タップで説明">'+
    inner+"</button>";
}
/* お金メーター（ナワバリ形式）: 1本のバーを両者の金額の割合で
   分け合う。左=相手（赤）、右=自分（緑）で、境目が割合で動く。
   表示は%ではなく両者の金額（₽）。0対0は真ん中で分け、
   両側とも薄い斜線にする。「相手」「あなた」の名前だけはバーの上に置き、
   金額はバーの中に入れ、課税札もバーの中（金額の横）に置く。
   差額チップはラウンド表示の行には出さない。
   効果が発生した瞬間は G.barFx（変化前の値と増減）を見て、境目が
   ゆっくり動き、増えた部分が光り、「+いくら」のチップがバーの上に
   出る。結果のポップアップは出さず、内訳はメニューのログで見られる */
function splitPct(foeScore,meScore){
  var total=foeScore+meScore;
  return total>0?foeScore/total*100:50;
}
function raceActorData(actor,isPlayer,fx){
  var agg=fx?fx.agg[actor.key]:null;
  var score=displayStat(actor,"score"), shield=displayStat(actor,"shield");
  var shieldDisp=Math.max(0,Math.min(CFG.shieldMax,shield));
  /* 課税札は、かけられた側の行に置く。isPlayer はかけた側が自分か
     どうかで、札の尖る向きと色はかけられた側で決まる */
  var shieldCls="badge-shield "+(isPlayer?"tax-on-foe":"tax-on-me")+
    (agg&&agg.shield>0?" fx-up":
     agg&&agg.shield<0?" fx-down":
     agg&&agg.notes.some(function(n){return n.indexOf("課税")===0;})?" fx-up":"");
  /* コペイカはお金ゲージ（バー）の中には出さない。所持数はメーターの
     名前の横（centerHTML の meter-head）だけに出す。
     課税札は課税がかかっているときだけ出す（0の札は出さない） */
  var taxHTML=shieldDisp>0
    ?'<span class="'+shieldCls+'" data-shield="'+actor.key+
    '" title="課税：'+(isPlayer?"相手":"あなた")+'の儲けからこの金額だけ引く（ラウンド終了で消える、上限'+rub(CFG.shieldMax)+'）" aria-label="'+actor.name+'がかけた課税 −'+rub(shieldDisp)+'（'+(isPlayer?"相手":"あなた")+'の儲けから引く）">'+"課税 −"+rub(shieldDisp)+'</span>'
    :"";
  var amountHTML='<span class="scorenum'+(agg&&agg.score?" fx-pop":"")+
    '" data-amount="'+actor.key+'">'+rub(score)+'</span>';
  /* お金メーターは名前ではなく「相手」「あなた」のまま */
  var nameHTML='<span class="actor-name '+(isPlayer?"me":"foe")+'">'+
    esc(actor.name)+"</span>";
  return {actor:actor,isPlayer:isPlayer,score:score,agg:agg,
    nameHTML:nameHTML,amountHTML:amountHTML,
    taxHTML:taxHTML,
    shake:G.scoreShake&&G.scoreShake.actorKey===actor.key&&
      Date.now()-G.scoreShake.ts<500};
}
/* 増減チップ: お金は「+300₽」、課税は「課税 −200₽／課税 −200₽解除」、
   コペイカは「コペイカ+1」の形でバーの上に出す。課税の増減は、課税バッジが
   ある側（かけられた側）に出すので、バッジの変化と場所がそろう。
   ただし相手のコペイカだけはゲージの上に出さない（hideFocus）:
   相手のコペイカはメーターの「相手」の横の常時表示で追えるようにする */
function deltaChipHTML(ownAgg,shieldAgg,elapsed,hideFocus){
  var parts=[], cls="info";
  if(ownAgg&&ownAgg.score){parts.push("+"+rub(ownAgg.score));cls="score";}
  if(shieldAgg&&shieldAgg.shield){
    parts.push("課税 −"+rub(Math.abs(shieldAgg.shield))+
      (shieldAgg.shield>0?"":"解除"));
    if(!ownAgg||!ownAgg.score)cls=shieldAgg.shield>0?"tax":"tax-down";
  }
  if(ownAgg&&ownAgg.focus&&!hideFocus){
    parts.push("コペイカ"+(ownAgg.focus>0?"+":"")+ownAgg.focus);
    if(parts.length===1)cls="focus";
  }
  var notes=[];
  if(ownAgg)notes=notes.concat(ownAgg.notes.filter(function(n){
    return n.indexOf("課税")!==0&&!(hideFocus&&n.indexOf("コペイカ")===0);}));
  if(shieldAgg)notes=notes.concat(shieldAgg.notes.filter(function(n){
    return n.indexOf("課税")===0;}));
  if(!parts.length&&notes.length){parts.push(notes.join("・"));
    cls=/課税/.test(parts[0])?"tax":/コペイカ/.test(parts[0])?"focus":"info";}
  if(!parts.length)return "";
  return '<span class="floater '+cls+'" style="animation-delay:-'+
    elapsed+'ms" role="status">'+
    (ownAgg&&ownAgg.focus&&!hideFocus
      ?focusMarkHTML("コペイカ"+(ownAgg.focus>0?"+":"")+ownAgg.focus):"")+
    esc(parts.join("・"))+"</span>";
}
/* 差額チップ（「相手 +400₽」のような表示）は出さない。ラウンド表示の
   横は空けておき、差はゲージ内の両者の金額から読み取る形にする */
function raceHTML(){
  var fx=(G.barFx&&Date.now()-G.barFx.ts<2850)?G.barFx:null;
  var elapsed=fx?Math.max(0,Date.now()-fx.ts):0;
  var foe=raceActorData(G.enemy,false,fx);
  var me=raceActorData(G.player,true,fx);
  var split=splitPct(foe.score,me.score);
  var diff=me.score-foe.score;
  /* 効果が発生した瞬間: 変化前の境目から今の境目へゆっくり動かし、
     動いた分（増えた部分）を金色で光らせる。盤面が作り直されても
     経過分だけアニメーションを進めて、最初からやり直さない */
  var fromSplit=null;
  if(fx&&fx.fromState)
    fromSplit=splitPct(fx.fromState.enemy.score,fx.fromState.player.score);
  var anim=fromSplit!==null&&fromSplit!==split&&!reducedMotion();
  var animVars=anim?";--race-from:"+fromSplit+"%;--race-to:"+split+
    "%;animation-delay:-"+elapsed+"ms":"";
  var gainHTML="";
  if(anim){
    var gLeft=Math.min(fromSplit,split), gWidth=Math.abs(split-fromSplit);
    gainHTML='<span class="race-gain" style="left:'+gLeft+"%;width:"+
      gWidth+"%;animation-delay:-"+elapsed+'ms" aria-hidden="true"></span>';
  }
  /* 「相手」「あなた」の名前は ROUND 表示の行の左右に置く
     （centerHTML の meter-head 側で出す）。ここではバーの中には
     金額だけを直接書き込み、課税札もバーの中の金額の横に置く。
     名前の行を別に作らないので、ROUND の行からバーまでの
     距離はなくなる */
  return '<div class="race" data-tut="race">'+
    '<div class="race-track'+(foe.score+me.score===0?" zero":"")+
    '" style="--split:'+split+'%" role="img" aria-label="お金メーター あなた'+
    rub(me.score)+"、相手"+rub(foe.score)+
    (diff===0?"、同額":diff>0?"、あなたが"+rub(diff)+"先行"
      :"、相手が"+rub(-diff)+"先行")+'">'+
    '<span class="race-fillwrap">'+
    '<span class="race-fill foe'+(anim?" anim":"")+
    '" style="width:'+split+"%"+animVars+'"></span>'+
    '<span class="race-fill me"></span>'+
    gainHTML+'</span>'+
    '<span class="race-boundary'+(anim?" anim":"")+'"'+
    (anim?' style="'+animVars.slice(1)+'"':"")+'></span>'+
    '<span class="race-actor foe"><span class="race-id">'+
    foe.amountHTML+'</span>'+me.taxHTML+
    '<span class="floaters">'+
    (fx?deltaChipHTML(foe.agg,me.agg,elapsed,true):"")+'</span></span>'+
    '<span class="race-actor me">'+foe.taxHTML+
    '<span class="race-id">'+me.amountHTML+'</span>'+
    '<span class="floaters">'+
    (fx?deltaChipHTML(me.agg,foe.agg,elapsed):"")+'</span></span>'+
    "</div></div>";
}
/* コペイカの使い道ボタンだけを出す（ボタンは使えない間もグレーで
   コストが見える。並びは消費量順で、置き場のヒント
   （コペイカ1枚・即時消費）だけが別枠）。
   使い道ボタンはプレイヤーの手元（controlsHTML の「コペイカ」
   グループ）のまま。コペイカ所持数（円＋数字）の表示はここには
   出さず、お金メーターの「あなた」の横に出す（centerHTML） */
function focusBarHTML(){
  var p=G.player;
  var myTurn=G.phase==="player"&&!G.busy&&!G.confirming;
  var shieldSel=!!G.choice.focusShield, leftSel=!!G.choice.focusLeftover;
  var wildSel=G.choice.focusWild!==null&&G.choice.focusWild!==undefined;
  var shieldReady=myTurn&&(shieldSel||
    (p.focus>=CFG.focusShieldCost&&p.shield<CFG.shieldMax));
  var leftIdx=leftoverIndex();
  var leftNum=(leftIdx!==null&&leftIdx!==undefined)?G.roundDraws[leftIdx]:null;
  /* 相手の予定が実際に阻むのは1000₽以上勝っている時だけ。
     それ以外は予定があっても先に取れ、取ると予定は取り消しになる */
  var leftReserved=planBlocksLeftover();
  var leftStealable=canStealReservedLeftover();
  var leftReady=myTurn&&(leftSel||
    (p.focus>=CFG.focusCost&&leftoverAvailable()&&!leftReserved));
  var selNum=(G.selectedPiece!==null&&G.selectedPiece!==undefined)
    ?G.roundDraws[G.selectedPiece]:null;
  var wildReady=myTurn&&(wildSel||
    (p.focus>=CFG.focusWildCost&&selNum!==null&&
     !(G.draft&&G.selectedPiece===G.draft.leftover)));
  /* 逆転補正中はコペイカの課税も100₽分増える（ボタン表示も実効量） */
  var focusShieldAmt=shieldAmount(p,CFG.focusShieldValue);
  /* 置き場のヒントを見るボタン。メニューのおすすめ・ヒント表示がOFFの
     ときは出さない（コストもかからない）。払ったラウンドは
     選択済みの見た目で押せなくし、コペイカが足りないときは
     グレーのまま押せなくする（文言は足さない） */
  var recPaid=!!G.recPaidPlace;
  var recReady=canBuyPlacementRecommend();
  var recBtn=!recommendOn?""
    :'<button class="focus-act rec-act'+(recPaid?" selected":recReady?" ready":"")+
    '" data-act="buy-recommend" '+(recReady?"":"disabled")+
    ' aria-pressed="'+recPaid+'" aria-label="'+
    (recPaid?"置き場のヒントを表示中（このラウンドの置き場判断の間）"
      :recReady?(recommendCost()===0
        ?"見切りで無料：置き場のヒントを見る（このラウンドの置き場判断の間、"+
          "置くマスと破棄に「ヒント」マークが付く）"
        :"コペイカ"+CFG.focusRecommendCost+
        "枚消費で置き場のヒントを見る（このラウンドの置き場判断の間、"+
        "置くマスと破棄に「ヒント」マークが付く）")
      :myTurn?"コペイカが足りないため置き場のヒントを見られません（コペイカ"+
        p.focus+"枚、必要"+CFG.focusRecommendCost+"枚"+
        (pendingFocusCost()?"。選択中のコペイカの使い道と合わせると足りません":"")+"）"
      :"コペイカ"+CFG.focusRecommendCost+"枚で置き場のヒントを見る（自分の番に使えます）")+
    '">'+focusCostHTML(recommendCost(),recPaid)+
    '<span class="focus-label">ヒント</span>'+
    '</button>';
  return '<div class="focusbar'+(recommendOn?" has-rec":"")+'" data-tut="focus">'+
    recBtn+
    '<button class="focus-act shield-act'+(shieldSel?" selected":shieldReady?" ready":"")+'" data-act="focus-shield" '+
    (shieldReady?"":"disabled")+' aria-pressed="'+shieldSel+'" aria-label="コペイカ'+CFG.focusShieldCost+'枚消費で相手に課税 −'+
    rub(focusShieldAmt)+'をかける（相手の儲けから'+rub(focusShieldAmt)+'引く）">'+focusCostHTML(CFG.focusShieldCost,shieldSel)+
    '<span class="focus-label">課税−'+rub(focusShieldAmt)+'</span></button>'+
    '<button class="focus-act left-act'+(leftSel?" selected":leftReady?" ready":"")+
    (leftReserved?" reserved":"")+'" data-act="focus" '+
    (leftReady?"":"disabled")+' aria-pressed="'+leftSel+'" aria-label="'+
    (leftReserved?"残り駒"+(leftNum!==null?leftNum:"")+"は相手が取る予定。"+rub(CFG.comebackGap)+"以上勝っているため取れません"
      :leftStealable?"残り駒"+(leftNum!==null?leftNum:"")+"は相手が取る予定ですが、差が"+rub(CFG.comebackGap)+"未満なのでコペイカ"+CFG.focusCost+"枚で先に取れます。取ると相手の予定は取り消され、相手はコペイカを消費しません"
      :"コペイカ"+CFG.focusCost+'枚消費で残り駒'+(leftNum!==null?leftNum:"")+'を取る')+'">'+
    focusCostHTML(CFG.focusCost,leftSel)+
    (leftNum!==null
      ?'<span class="left-keg '+(leftNum%2?"odd":"even")+'">'+leftNum+'</span>'
      :'<span class="left-num">—</span>')+
    (leftReserved?'<span class="focus-tag">相手の見込み</span>'
      :leftStealable?'<span class="focus-tag stealable">先に取れる</span>':"")+
    '</button>'+
    '<button class="focus-act wild-act'+(wildSel?" selected":wildReady?" ready":"")+
    '" data-act="focus-wild" '+
    (wildReady?"":"disabled")+' aria-pressed="'+wildSel+'" aria-label="'+
    (wildSel?"駒"+G.roundDraws[G.choice.focusWild]+
        "を強制割当する選択済み。好きなマスに完全一致で置けます。もう一度押すと取り消し"
      :"コペイカ"+CFG.focusWildCost+"枚消費で選択中の駒"+(selNum!==null?selNum:"")+
        "を好きなマスへ強制割当する（どのマスにも完全一致で置ける）")+'">'+
    focusCostHTML(CFG.focusWildCost,wildSel)+
    '<span class="focus-label">強制割当</span></button></div>';
}
/* 相手の顔＋「相手」の横に名前（ロシア語）。顔自体は装飾。
   アイコンは名前ごとに1種類（女3人・男3人）で、対戦ごとに
   名前と対応する顔が出る。小さいサイズ（32px前後）でも性別と
   人物が分かるよう、違いは髪型・髭・口髭・眼鏡・唇など
   大きな形だけにし、細部は描き込まない。名前が決まっていない
   ときは従来のウシャンカ＋髭の顔を出す */
function foeAvatarInner(icon){
  var eyes='<circle cx="19.5" cy="24" r="1.7" fill="#26231c"/>'+
    '<circle cx="28.5" cy="24" r="1.7" fill="#26231c"/>';
  var nose='<path d="M24 25v4" stroke="#c98a5e" stroke-width="1.8" stroke-linecap="round"/>';
  var face='<ellipse cx="24" cy="25" rx="11" ry="12" fill="#f2c79b"/>';
  if(icon==="arkadina"){
    /* アルカージナ（女・女優）: 金髪の盛り髪とお団子、赤い唇、真珠の耳飾り */
    return '<circle cx="24" cy="24" r="23" fill="#f0dfc8"/>'+
      '<path d="M8 48c1-8 7-12 16-12s15 4 16 12z" fill="#7a2436"/>'+
      '<path d="M16 40.5c3 2.5 13 2.5 16 0" fill="none" stroke="#e0aa3e" stroke-width="1.6" stroke-linecap="round"/>'+
      face+
      '<circle cx="24" cy="5.5" r="5" fill="#c9962e"/>'+
      '<path d="M12 21c-1-10 5-16 12-16s13 6 12 16l-3 1c1-6-3-11-9-11s-10 5-9 11z" fill="#d9a441"/>'+
      '<rect x="10" y="18" width="5" height="12" rx="2.5" fill="#d9a441"/>'+
      '<rect x="33" y="18" width="5" height="12" rx="2.5" fill="#d9a441"/>'+
      '<path d="M17 21h5M26 21h5" stroke="#7a5a1e" stroke-width="1.8" stroke-linecap="round"/>'+
      eyes+nose+
      '<path d="M19 32.5c2-1.5 8-1.5 10 0-2 1.5-8 1.5-10 0z" fill="#b3382c"/>'+
      '<circle cx="11" cy="31.5" r="1.7" fill="#fff8e6" stroke="#c98a12" stroke-width=".8"/>'+
      '<circle cx="37" cy="31.5" r="1.7" fill="#fff8e6" stroke="#c98a12" stroke-width=".8"/>'+
      '<circle cx="24" cy="24" r="23" fill="none" stroke="#d8c49a" stroke-width="1.6"/>';
  }
  if(icon==="polina"){
    /* ポリーナ（女）: 白髪まじりのまとめ髪、落ち着いた色のショールとブローチ */
    return '<circle cx="24" cy="24" r="23" fill="#e9dfe8"/>'+
      '<path d="M8 48c1-8 7-12 16-12s15 4 16 12z" fill="#6b5566"/>'+
      face+
      '<path d="M12 21c-1-10 5-16 12-16s13 6 12 16l-3 1c1-6-3-11-9-11s-10 5-9 11z" fill="#6e5a52"/>'+
      '<path d="M18.5 7.5c-2 3-3 6-3.2 9.5M24 6v9M29.5 7.5c2 3 3 6 3.2 9.5" fill="none" stroke="#cfc8bd" stroke-width="1.7" stroke-linecap="round"/>'+
      '<rect x="10.5" y="17" width="4.5" height="10" rx="2" fill="#6e5a52"/>'+
      '<rect x="33" y="17" width="4.5" height="10" rx="2" fill="#6e5a52"/>'+
      '<path d="M17 21h5M26 21h5" stroke="#5a463e" stroke-width="1.7" stroke-linecap="round"/>'+
      eyes+nose+
      '<path d="M20.5 33c2-1 5-1 7 0" fill="none" stroke="#8a5a44" stroke-width="1.6" stroke-linecap="round"/>'+
      '<circle cx="24" cy="42" r="2" fill="#e0aa3e" stroke="#8a5d06" stroke-width=".8"/>'+
      '<circle cx="24" cy="24" r="23" fill="none" stroke="#cdbfd0" stroke-width="1.6"/>';
  }
  if(icon==="masha"){
    /* マーシャ（女・若い）: 黒いボブと黒い服、白い襟 */
    return '<circle cx="24" cy="24" r="23" fill="#e3e3e8"/>'+
      '<path d="M11 15c0-8 6-13 13-13s13 5 13 13v17c0 2-1.5 3-3.5 3-1.5-6-2.5-12-3-18H17c-.5 6-1.5 12-3 18-2 0-3.5-1-3.5-3z" fill="#241d1a"/>'+
      '<path d="M8 48c1-8 7-12 16-12s15 4 16 12z" fill="#26262b"/>'+
      '<ellipse cx="24" cy="25" rx="11" ry="12" fill="#f5d9b8"/>'+
      '<path d="M13.5 19c0-8 5-13 10.5-13S34.5 11 34.5 19c-3-2.5-6-3.5-10.5-3.5s-7.5 1-10.5 3.5z" fill="#241d1a"/>'+
      '<path d="M19 37l5 4.5L29 37l-2.5 2.5h-5z" fill="#ddd6c4"/>'+
      '<path d="M17 21.5h5M26 21.5h5" stroke="#241d1a" stroke-width="1.6" stroke-linecap="round"/>'+
      eyes+
      '<path d="M24 25v4" stroke="#c99a72" stroke-width="1.8" stroke-linecap="round"/>'+
      '<path d="M20 33c1.8-1.2 6.2-1.2 8 0-1.8 1.3-6.2 1.3-8 0z" fill="#8e4a42"/>'+
      '<circle cx="24" cy="24" r="23" fill="none" stroke="#c6c6ce" stroke-width="1.6"/>';
  }
  if(icon==="trigorin"){
    /* トリゴーリン（男・作家）: 茶髪、丸眼鏡、薄い無精髭 */
    return '<circle cx="24" cy="24" r="23" fill="#d9e4ec"/>'+
      '<path d="M8 48c1-8 7-12 16-12s15 4 16 12z" fill="#3d4e63"/>'+
      face+
      '<path d="M14.5 28.5c1 6.5 5 10.5 9.5 10.5s8.5-4 9.5-10.5c-1.5 2-4 2.8-6 1.3-1 1.7-2 2.5-3 2.5s-2-.8-3-2.5c-2 1.5-4.5.7-6-1.3z" fill="#8a6a4a" opacity=".5"/>'+
      '<path d="M12 20c-1-10 5-15 12-15s13 5 12 15l-3 1c1-6-3-11-9-11s-10 5-9 11z" fill="#7a5230"/>'+
      '<path d="M24 5.5c-.2 3.5-1.2 6.5-3 8.5" fill="none" stroke="#5d3d22" stroke-width="1.6" stroke-linecap="round"/>'+
      '<path d="M16 18.8h6M26 18.8h6" stroke="#5d3d22" stroke-width="1.8" stroke-linecap="round"/>'+
      '<circle cx="19.5" cy="24" r="1.3" fill="#26231c"/>'+
      '<circle cx="28.5" cy="24" r="1.3" fill="#26231c"/>'+
      '<circle cx="19.5" cy="24" r="4.1" fill="none" stroke="#2f2a24" stroke-width="1.7"/>'+
      '<circle cx="28.5" cy="24" r="4.1" fill="none" stroke="#2f2a24" stroke-width="1.7"/>'+
      '<path d="M23.6 24h.8M15.4 23l-2.2-1M32.6 23l2.2-1" stroke="#2f2a24" stroke-width="1.7" stroke-linecap="round"/>'+
      '<path d="M24 26v3.5" stroke="#c98a5e" stroke-width="1.8" stroke-linecap="round"/>'+
      '<path d="M20.5 34.5c2.3-1.1 4.7-1.1 7 0" fill="none" stroke="#7a4632" stroke-width="1.6" stroke-linecap="round"/>'+
      '<circle cx="24" cy="24" r="23" fill="none" stroke="#b9c6d2" stroke-width="1.6"/>';
  }
  if(icon==="shamraev"){
    /* シャムラーエフ（男・管理人）: 短い黒髪、太い眉と太い口髭 */
    return '<circle cx="24" cy="24" r="23" fill="#dde3d2"/>'+
      '<path d="M8 48c1-8 7-12 16-12s15 4 16 12z" fill="#37503c"/>'+
      face+
      '<path d="M13 19.5c0-8.5 5-13.5 11-13.5s11 5 11 13.5l-2.5.8c.5-5.5-3.5-9.3-8.5-9.3s-9 3.8-8.5 9.3z" fill="#3a2c22"/>'+
      '<path d="M16 20.8h6.5M25.5 20.8H32" stroke="#2e211a" stroke-width="2.6" stroke-linecap="round"/>'+
      '<circle cx="19.5" cy="24.5" r="1.7" fill="#26231c"/>'+
      '<circle cx="28.5" cy="24.5" r="1.7" fill="#26231c"/>'+
      '<path d="M24 25.5v3.5" stroke="#c98a5e" stroke-width="1.8" stroke-linecap="round"/>'+
      '<path d="M24 29.8c-2-1.8-6.5-1.8-9 .2.8 2 3 2.8 5 2 1.5-.5 3-1.2 4-2.2 1 1 2.5 1.7 4 2.2 2 .8 4.2 0 5-2-2.5-2-7-2-9-.2z" fill="#33241a"/>'+
      '<circle cx="24" cy="24" r="23" fill="none" stroke="#bcc7ae" stroke-width="1.6"/>';
  }
  if(icon==="dorn"){
    /* ドールン（男・医師）: 灰色の髪と整えた灰色の髭 */
    return '<circle cx="24" cy="24" r="23" fill="#d9e8e0"/>'+
      '<path d="M8 48c1-8 7-12 16-12s15 4 16 12z" fill="#3f5a54"/>'+
      face+
      '<path d="M13 27c0 9 5 15 11 15s11-6 11-15c-2 3-5 4-7 2-1 2-3 3-4 3s-3-1-4-3c-2 2-5 1-7-2z" fill="#a39a8d"/>'+
      '<path d="M12 20c-1-10 5-16 12-16s13 6 12 16l-3 1c1-6-3-11-9-11s-10 5-9 11z" fill="#b3aa9c"/>'+
      '<path d="M17 21h5M26 21h5" stroke="#8d8478" stroke-width="1.8" stroke-linecap="round"/>'+
      eyes+nose+
      '<path d="M19 32c2-1.6 8-1.6 10 0-2 1.4-8 1.4-10 0z" fill="#77685a"/>'+
      '<circle cx="24" cy="24" r="23" fill="none" stroke="#b7cdc2" stroke-width="1.6"/>';
  }
  /* 名前未定時の従来の顔（ウシャンカ＋髭） */
  return '<circle cx="24" cy="24" r="23" fill="#d9e4ec"/>'+
    '<path d="M8 48c1-8 7-12 16-12s15 4 16 12z" fill="#37503c"/>'+
    face+
    '<path d="M13 27c0 9 5 15 11 15s11-6 11-15c-2 3-5 4-7 2-1 2-3 3-4 3s-3-1-4-3c-2 2-5 1-7-2z" fill="#6b4a2f"/>'+
    '<path d="M12 20c-1-9 4-15 12-15s13 6 12 15l-3 1c1-6-3-10-9-10s-10 4-9 10z" fill="#5d2f33"/>'+
    '<rect x="10" y="16" width="6" height="13" rx="3" fill="#5d2f33"/>'+
    '<rect x="32" y="16" width="6" height="13" rx="3" fill="#5d2f33"/>'+
    '<path d="M14 17c3-3 17-3 20 0l-1 4c-5-2-13-2-18 0z" fill="#8a5a44"/>'+
    eyes+
    '<path d="M17 21h5M26 21h5" stroke="#4a3220" stroke-width="1.8" stroke-linecap="round"/>'+
    nose+
    '<path d="M19 32c2-1.6 8-1.6 10 0-2 1.4-8 1.4-10 0z" fill="#54381f"/>'+
    '<circle cx="24" cy="24" r="23" fill="none" stroke="#b9c6d2" stroke-width="1.6"/>';
}
/* 敵の肖像（ステージの相手）: 外部画像は使わず、インラインSVGの
   データとして描く（読み込み失敗が起きない形）。元の生成画像
   （フラットなポスター調）の特徴＝背景・髪型・髭・衣装・色を
   単純化したフラットな形で6人分描き分ける。対戦画面では今の
   アイコン枠の場所に丸く切り抜いて出し、紹介ポップアップと
   ホームのステージ切り替えでは大きめに出す */
var portraitSeq=0;
function foePortraitArt(icon){
  var id="fpclip"+(++portraitSeq);
  var b="";
  if(icon==="masha"){
    /* Маша: 深緑の背景に裸木の枝、黒髪を低い位置で結い、
       俯いた閉じ目、黒いハイネックの服に金のブローチ */
    b='<rect width="120" height="120" fill="#1d4531"/>'+
      '<path d="M-2 26 L36 12 L62 20 M36 12 L46 -2 M84 6 L122 22 M96 12 L106 -2 M-2 76 L17 67" stroke="#0b2013" stroke-width="4.5" fill="none" stroke-linecap="round"/>'+
      '<path d="M14 122 C20 98 38 90 60 90 C82 90 100 98 106 122 Z" fill="#16120e"/>'+
      '<rect x="53" y="74" width="14" height="18" fill="#eecfa3"/>'+
      '<circle cx="34" cy="42" r="11" fill="#100d0b"/>'+
      '<circle cx="60" cy="48" r="29" fill="#100d0b"/>'+
      '<ellipse cx="62" cy="57" rx="20" ry="25" fill="#f4e2c0"/>'+
      '<path d="M42 54 C40 36 48 27 62 27 C76 27 83 37 82 55 C77 45 71 41 62 41 C53 41 47 45 42 54 Z" fill="#100d0b"/>'+
      '<path d="M62 28 L62 40" stroke="#e8cfa5" stroke-width="1.4"/>'+
      '<path d="M49 58 q5 -2.5 10 -.5 M66 57.5 q5 -2 10 .5" stroke="#4a3826" stroke-width="1.6" fill="none" stroke-linecap="round"/>'+
      '<path d="M49 63.5 q5 3.5 10 0 M66 63.5 q5 3.5 10 0" stroke="#2a2018" stroke-width="2" fill="none" stroke-linecap="round"/>'+
      '<path d="M63 66 q1.5 4 -1 6.5" stroke="#d9b285" stroke-width="1.6" fill="none"/>'+
      '<path d="M55.5 79 q6.5 3 13 0 q-6.5 4.5 -13 0 Z" fill="#7e2f28"/>'+
      '<rect x="51" y="91" width="18" height="11" rx="2" fill="#100d0b"/>'+
      '<circle cx="60" cy="105" r="4.2" fill="#d9a441" stroke="#8a5d06" stroke-width="1.2"/>';
  }else if(icon==="polina"){
    /* Полина Андреевна: クリーム地に白樺と緑の葉、茶色の
       盛り髪、真珠の耳飾り、白いレース襟に濃緑の服 */
    b='<rect width="120" height="120" fill="#f2e5c6"/>'+
      '<rect x="0" y="0" width="14" height="120" fill="#f8f3e4"/>'+
      '<path d="M1 20 h10 M3 45 h9 M1 71 h11 M4 97 h8" stroke="#2b2723" stroke-width="3"/>'+
      '<ellipse cx="107" cy="12" rx="17" ry="10" fill="#2e6b34" transform="rotate(18 107 12)"/>'+
      '<ellipse cx="99" cy="112" rx="19" ry="9" fill="#2e6b34"/>'+
      '<path d="M14 122 C20 98 38 90 60 90 C82 90 100 98 106 122 Z" fill="#274d33"/>'+
      '<rect x="53" y="74" width="14" height="17" fill="#e8bd8a"/>'+
      '<circle cx="60" cy="47" r="29" fill="#7c4a26"/>'+
      '<ellipse cx="60" cy="57" rx="21" ry="25" fill="#f2c79b"/>'+
      '<rect x="35.5" y="46" width="6" height="15" rx="3" fill="#7c4a26"/>'+
      '<rect x="78.5" y="46" width="6" height="15" rx="3" fill="#7c4a26"/>'+
      '<path d="M39 52 C40 33 49 25 60 25 C72 25 81 34 81 52 C75 41 69 37 60 37 C51 37 45 42 39 52 Z" fill="#7c4a26"/>'+
      '<path d="M46 34 C50 29 56 27 61 27 M68 29 C73 31 77 36 79 42" stroke="#a97a48" stroke-width="2.4" fill="none" stroke-linecap="round"/>'+
      '<path d="M47 56 q5 -3 10 -1 M63 55 q5 -2 10 1" stroke="#5d3a1e" stroke-width="1.8" fill="none" stroke-linecap="round"/>'+
      '<path d="M47 60 q5 -3.5 10 0 M63 60 q5 -3.5 10 0" stroke="#33231a" stroke-width="1.5" fill="none"/>'+
      '<circle cx="52" cy="61.5" r="1.8" fill="#33231a"/><circle cx="68" cy="61.5" r="1.8" fill="#33231a"/>'+
      '<path d="M60 62 q1.5 5 -1 7.5" stroke="#cf9a62" stroke-width="1.7" fill="none"/>'+
      '<path d="M50 77 q10 6.5 20 0" stroke="#8a4a34" stroke-width="2.2" fill="none" stroke-linecap="round"/>'+
      '<path d="M39 66 v5 M81 66 v5" stroke="#c9a86a" stroke-width="1.4"/>'+
      '<circle cx="39" cy="74.5" r="2.8" fill="#fff6e0" stroke="#c9a86a" stroke-width=".9"/>'+
      '<circle cx="81" cy="74.5" r="2.8" fill="#fff6e0" stroke="#c9a86a" stroke-width=".9"/>'+
      '<path d="M40 90 C48 101 72 101 80 90 L80 103 C70 109 50 109 40 103 Z" fill="#fdfaf0"/>'+
      '<circle cx="45" cy="94" r="3.2" fill="#fdfaf0"/><circle cx="53" cy="97.5" r="3.2" fill="#fdfaf0"/>'+
      '<circle cx="61" cy="98.5" r="3.2" fill="#fdfaf0"/><circle cx="69" cy="97.5" r="3.2" fill="#fdfaf0"/>'+
      '<circle cx="76" cy="94" r="3.2" fill="#fdfaf0"/>';
  }else if(icon==="shamraev"){
    /* Шамраев: 深緑に大きな金の円、黒い盛り髪と頬髭、
       太い眉と大きな口髭、黒い服に赤い襟 */
    b='<rect width="120" height="120" fill="#123f2c"/>'+
      '<circle cx="95" cy="31" r="30" fill="#e0a41c"/>'+
      '<path d="M14 122 C20 98 38 90 60 90 C82 90 100 98 106 122 Z" fill="#1b1815"/>'+
      '<rect x="53" y="72" width="14" height="17" fill="#e0aa72"/>'+
      '<ellipse cx="60" cy="58" rx="22" ry="26" fill="#eebd8a"/>'+
      '<path d="M37 50 C35 27 46 15 60 15 C75 15 85 28 83 52 L77 52 C79 38 72 29 60 29 C48 29 41 38 42 52 Z" fill="#17120e"/>'+
      '<rect x="36.5" y="47" width="5.5" height="17" fill="#17120e"/>'+
      '<rect x="78" y="47" width="5.5" height="17" fill="#17120e"/>'+
      '<path d="M41 55 L56 59.5 M79 55 L64 59.5" stroke="#17120e" stroke-width="5" stroke-linecap="round"/>'+
      '<path d="M45 65.5 q5 2.5 10 0 M65 65.5 q5 2.5 10 0" stroke="#26221e" stroke-width="2" fill="none" stroke-linecap="round"/>'+
      '<path d="M60 64 q2 6 -1.5 9" stroke="#c98a5e" stroke-width="2" fill="none"/>'+
      '<path d="M60 80.5 C51 72.5 39 74 32 82 C37 89 47 89.5 54 85.5 C57 83.8 59 83.5 60 85 C61 83.5 63 83.8 66 85.5 C73 89.5 83 89 88 82 C81 74 69 72.5 60 80.5 Z" fill="#17120e"/>'+
      '<path d="M48 91 L60 103 L72 91 L74.5 107 L60 115 L45.5 107 Z" fill="#8e2432"/>'+
      '<circle cx="60" cy="114" r="3" fill="#e0aa3e"/>';
  }else if(icon==="dorn"){
    /* Дорн: クリーム地に白樺と緑の葉、後ろへ流した髪
       （灰色まじり）、丸眼鏡、整えた髭、茶の上着に赤いネクタイ */
    b='<rect width="120" height="120" fill="#f2e5c6"/>'+
      '<rect x="0" y="0" width="14" height="120" fill="#f8f3e4"/>'+
      '<path d="M1 20 h10 M3 45 h9 M1 71 h11 M4 97 h8" stroke="#2b2723" stroke-width="3"/>'+
      '<ellipse cx="108" cy="98" rx="17" ry="11" fill="#2e6b34" transform="rotate(-14 108 98)"/>'+
      '<ellipse cx="103" cy="14" rx="15" ry="9" fill="#2e6b34"/>'+
      '<path d="M14 122 C20 98 38 90 60 90 C82 90 100 98 106 122 Z" fill="#6e4a2f"/>'+
      '<rect x="53" y="72" width="14" height="17" fill="#e8bd8a"/>'+
      '<ellipse cx="60" cy="54" rx="21" ry="24" fill="#f0c096"/>'+
      '<path d="M40 62 C42 88 48 100 60 100 C72 100 78 88 80 62 C76 74 70 78 66 74 C64.5 77 62.5 78 60 78 C57.5 78 55.5 77 54 74 C50 78 44 74 40 62 Z" fill="#4a3a30"/>'+
      '<path d="M53 89 C56 93 64 93 67 89 C65.5 95 63 97.5 60 97.5 C57 97.5 54.5 95 53 89 Z" fill="#8d8478" opacity=".85"/>'+
      '<path d="M39 48 C39 29 48 20 60 20 C73 20 81 30 81 48 C75 37 69 32.5 60 32.5 C51 32.5 45 37 39 48 Z" fill="#3a3230"/>'+
      '<path d="M47 27.5 C51 23.5 56 22.5 60 22.5 M66 23 C71 24.5 75 28.5 77 33.5" stroke="#9a938a" stroke-width="2.2" fill="none" stroke-linecap="round"/>'+
      '<rect x="37" y="43" width="5" height="12" fill="#6e675e"/>'+
      '<rect x="78" y="43" width="5" height="12" fill="#6e675e"/>'+
      '<path d="M44 51 q6 -3 11 -1 M65 50 q6 -2 11 1" stroke="#3a3230" stroke-width="2" fill="none" stroke-linecap="round"/>'+
      '<circle cx="49.5" cy="57.5" r="1.6" fill="#26221e"/><circle cx="70.5" cy="57.5" r="1.6" fill="#26221e"/>'+
      '<circle cx="49.5" cy="57" r="9.5" fill="rgba(255,255,255,.10)" stroke="#26221e" stroke-width="2"/>'+
      '<circle cx="70.5" cy="57" r="9.5" fill="rgba(255,255,255,.10)" stroke="#26221e" stroke-width="2"/>'+
      '<path d="M59 55.5 Q60 54.5 61 55.5 M40 55 L34.5 52.5 M80 55 L85.5 52.5" stroke="#26221e" stroke-width="2" fill="none"/>'+
      '<path d="M60 60 q1.5 5 -1 7.5" stroke="#cf9a62" stroke-width="1.8" fill="none"/>'+
      '<path d="M54.5 71.5 q5.5 2.2 11 0" stroke="#54382a" stroke-width="1.8" fill="none" stroke-linecap="round"/>'+
      '<path d="M50 91 L60 103 L70 91 L70 122 L50 122 Z" fill="#f4eedd"/>'+
      '<path d="M57.2 99 L62.8 99 L61.4 107 L63 120 L57 120 L58.6 107 Z" fill="#7c2430"/>';
  }else if(icon==="trigorin"){
    /* Тригорин: 湖の青緑、水面の線と白いかもめ、釣り竿。
       波打つ茶髪、俯きがちの目、クリーム色の上着 */
    b='<rect width="120" height="120" fill="#1e6f63"/>'+
      '<rect x="0" y="86" width="120" height="34" fill="#17564d"/>'+
      '<rect x="0" y="84" width="120" height="2" fill="#e9e2cc" opacity=".8"/>'+
      '<path d="M86 17 q6 -6 12 0 q6 -6 12 0" stroke="#f4f1e4" stroke-width="2.2" fill="none" stroke-linecap="round"/>'+
      '<path d="M4 -2 L24 86" stroke="#20303a" stroke-width="3"/>'+
      '<path d="M14 122 C20 98 38 90 60 90 C82 90 100 98 106 122 Z" fill="#e2d3ac"/>'+
      '<path d="M86 91 L103 122" stroke="#33523f" stroke-width="7"/>'+
      '<rect x="53" y="72" width="14" height="17" fill="#e0aa72"/>'+
      '<circle cx="60" cy="44" r="28" fill="#5d3a22"/>'+
      '<ellipse cx="60" cy="58" rx="21" ry="25" fill="#eebd8a"/>'+
      '<path d="M39 54 C36 31 47 19 61 19 C76 19 85 32 83 55 C81 46 78 41 73 39 C75 45 74 49 71 52 C70 44 64 39 57 40 C48 41 43 46 39 54 Z" fill="#5d3a22"/>'+
      '<path d="M46 30.5 C52 25.5 60 24.5 66 26.5 M68 27.5 C74 30.5 78 35.5 79 41.5" stroke="#462b16" stroke-width="2" fill="none" stroke-linecap="round"/>'+
      '<path d="M45 59 L56 61.5 M64 61.5 L75 59" stroke="#462b16" stroke-width="2.2" stroke-linecap="round"/>'+
      '<path d="M46 66.5 q5 3 10 0 M64 66.5 q5 3 10 0" stroke="#4a3220" stroke-width="2" fill="none" stroke-linecap="round"/>'+
      '<path d="M61 66 q2 6 -1 9" stroke="#c98a5e" stroke-width="2" fill="none"/>'+
      '<path d="M53 81.5 q7 2 14 0" stroke="#8a5a3a" stroke-width="1.8" fill="none" stroke-linecap="round"/>'+
      '<path d="M50 91 L60 105 L70 91 L70 122 L50 122 Z" fill="#f4eedd"/>';
  }else if(icon==="arkadina"){
    /* Аркадина: 深紅の幕と金の扇、赤茶色の盛り髪、
       緑と金の耳飾り、黒い数珠の首飾り、赤いドレス */
    b='<rect width="120" height="120" fill="#7c1a24"/>'+
      '<path d="M9 0 v120 M111 0 v120" stroke="#5f121b" stroke-width="7" opacity=".55"/>'+
      '<path d="M60 102 L12 36 A57 57 0 0 1 108 36 Z" fill="#dfa93f"/>'+
      '<path d="M60 102 L21 45 M60 102 L37 31 M60 102 L53 25 M60 102 L67 25 M60 102 L83 31 M60 102 L99 45" stroke="#b57e10" stroke-width="2"/>'+
      '<circle cx="85" cy="27" r="12" fill="#a83218"/>'+
      '<circle cx="60" cy="44" r="30" fill="#a83218"/>'+
      '<rect x="53" y="72" width="14" height="19" fill="#f0bd8a"/>'+
      '<path d="M16 122 C22 102 40 94 60 94 C80 94 98 102 104 122 Z" fill="#f6c99b"/>'+
      '<path d="M16 122 C30 109 90 109 104 122 Z" fill="#9e2434"/>'+
      '<ellipse cx="27" cy="103" rx="6.5" ry="4" fill="#fdf6e0"/>'+
      '<ellipse cx="93" cy="103" rx="6.5" ry="4" fill="#fdf6e0"/>'+
      '<ellipse cx="60" cy="56" rx="20" ry="24" fill="#f6c99b"/>'+
      '<path d="M44 96 Q60 109 76 96" stroke="#26221e" stroke-width="3" stroke-dasharray="0.1 5.6" stroke-linecap="round" fill="none"/>'+
      '<rect x="38" y="45" width="6" height="17" rx="3" fill="#b23a1c"/>'+
      '<rect x="76" y="45" width="6" height="17" rx="3" fill="#b23a1c"/>'+
      '<path d="M41 50 C42 31 50 24 60 24 C71 24 79 32 79 50 C73 39 68 35.5 60 35.5 C52 35.5 46 40 41 50 Z" fill="#b23a1c"/>'+
      '<path d="M47 31.5 C51 27.5 57 26 62 26.5 M66 27 C71 29 75 33 77 38" stroke="#d1602f" stroke-width="2.4" fill="none" stroke-linecap="round"/>'+
      '<path d="M46 53 q6 -4 11 -1.5 M63 51.5 q6 -2.5 11 1.5" stroke="#6e3418" stroke-width="1.9" fill="none" stroke-linecap="round"/>'+
      '<path d="M46 59 q5.5 -3 11 0 M63 59 q5.5 -3 11 0" stroke="#33231a" stroke-width="1.8" fill="none"/>'+
      '<circle cx="51.5" cy="60" r="1.5" fill="#33231a"/><circle cx="68.5" cy="60" r="1.5" fill="#33231a"/>'+
      '<path d="M60 61 q1.5 5 -1 7" stroke="#d99e57" stroke-width="1.7" fill="none"/>'+
      '<path d="M50 78 q10 5 20 0 q-10 6.5 -20 0 Z" fill="#8e2432"/>'+
      '<path d="M39.5 63 v6" stroke="#8a5d06" stroke-width="1.3"/>'+
      '<ellipse cx="39.5" cy="73.5" rx="2.6" ry="4.2" fill="#2e7d4f"/>'+
      '<path d="M80.5 63 v6" stroke="#8a5d06" stroke-width="1.3"/>'+
      '<ellipse cx="80.5" cy="73.5" rx="2.6" ry="4.2" fill="#e0aa3e"/>';
  }
  return '<defs><clipPath id="'+id+'"><circle cx="60" cy="60" r="60"/></clipPath></defs>'+
    '<g clip-path="url(#'+id+')">'+b+"</g>";
}
function foePortraitHTML(stage,cls){
  return '<svg class="foe-face'+(cls?" "+cls:"")+'" viewBox="0 0 120 120" '+
    'role="img" aria-label="'+esc(stage.ru)+'の肖像">'+
    foePortraitArt(stage.icon)+"</svg>";
}
function foeAvatarHTML(){
  var foeObj=foeNameObj(foeDisplayName());
  var stage=(G&&typeof G.stageIndex==="number")
    ?stageDef(G.stageIndex)
    :(foeObj?STAGES[stageIndexByRu(foeObj.ru)]:null);
  var face=stage?foePortraitHTML(stage)
    :'<svg viewBox="0 0 48 48" aria-hidden="true">'+
      foeAvatarInner(foeObj?foeObj.icon:"")+"</svg>";
  return '<span class="foe-avatar">'+face+
    '<span class="foe-avatar-label" title="相手'+
    (foeDisplayName()==="相手"?"":"："+esc(foeDisplayName()))+'">相手'+
    (foeDisplayName()==="相手"?""
      :' <span lang="ru">'+esc(foeDisplayName())+"</span>")+
    "</span></span>";
}
/* ステージ開始時の紹介ポップアップ。肖像を大きめに出し、
   ステージ番号・相手・初期資金ボーナスを知らせる。閉じると
   配布（カード選び）へ進む */
function stageIntroHTML(){
  var stage=stageDef(G.stageIndex);
  return '<div class="overlay" role="dialog" aria-modal="true" '+
    'aria-label="ステージ紹介">'+
    '<div class="sheet stage-intro-sheet"><div class="sheet-body">'+
    '<div class="stage-intro-num">STAGE '+(G.stageIndex+1)+
    " ／ "+STAGES.length+"</div>"+
    foePortraitHTML(stage,"stage-intro-face")+
    '<div class="stage-intro-name" lang="ru">'+esc(stage.ru)+"</div>"+
    '<p class="stage-intro-bonus">'+
    (stage.bonus>0
      ?"相手の初期資金 +"+stage.bonus+"₽から始まります"
      :"相手の初期資金ボーナスはありません")+"</p>"+
    (function(){var d=foeCardDef(G.stageIndex); if(!d)return "";
      return '<p class="stage-intro-note">専用カード『'+esc(d.name)+
      "』："+esc(effectDescFull({def:d}))+
      (d.round?esc(roundDescFull({def:d})):"")+
      "山札は"+stage.biasLabel+"です。</p>";})()+
    '<p class="stage-intro-note">勝つと次のステージが解禁されます。'+
    "負けても進行は保持され、同じステージに再挑戦できます。</p>"+
    '</div><div class="sheet-foot center">'+
    '<button class="btn primary" data-act="stage-intro-close" '+
    'style="flex:none;font-size:16px;padding:12px 34px">対戦をはじめる</button>'+
    "</div></div></div>";
}
/* 取引停止の出目1↓が付いている間の表示 */
function penaltyChipHTML(actor){
  var penaltyNext=G.displayPenalty?G.displayPenalty[actor.key]
    :actor.dicePenaltyNext;
  if(penaltyNext)
    return '<span class="penalty-chip" role="img" aria-label="'+actor.name+
      'は次のラウンド、サイコロの出目1↓" title="取引停止：次のラウンド、サイコロの出目1↓">出目1↓（次）</span>';
  if(actor.dicePenaltyActive)
    return '<span class="penalty-chip" role="img" aria-label="'+actor.name+
      'はこのラウンド、サイコロの出目1↓" title="取引停止：このラウンド、サイコロの出目1↓">出目1↓</span>';
  return "";
}
/* 相手の予定の短い表示。駒ごとの行き先（行動）だけをチップで並べ、
   駒ごとの金額はチップには書かない。相手の収入見込みは右端の
   合計（儲け＋非課税、課税で引かれる前の金額）にだけまとめ、
   あなたの見込み側には書かない。あなたの課税がかかっていれば、
   その分だけ実際に引かれる。
   実行が終わった手は薄く✓付きになる */
function intentChipText(e){
  var parts=[];
  if(e.type==="itemTrick")
    return "トリック：相手の駒"+e.trickMine+"⇄あなたの駒"+e.trickYours;
  if(e.type==="itemDouble")
    return "二重取り：儲け・非課税"+CFG.doubleRate+"倍";
  if(e.type==="focus")return "コペイカ"+CFG.focusCost+"→残り駒"+e.number;
  if(e.type==="focusShield")
    return "コペイカ"+CFG.focusShieldCost+"→ −"+rub(e.shield);
  if(e.type==="focusWild")
    return "コペイカ"+CFG.focusWildCost+"→強制割当"+e.number;
  if(e.type==="discard")return e.number+"→破棄 コペイカ+1";
  var head=e.wild?e.number+"を強制割当→"+e.cellNum
    :e.number+"→"+e.cellNum;
  if(e.rowDone)parts.push("列完成"+(e.roleTotal>0?"・役":""));
  else if(e.exact)parts.push("完全一致");
  if(e.mini>0)parts.push("ミニ役"+(e.mini>1?"×"+e.mini:""));
  /* 駒ごとの儲け・非課税（+金額）はここには書かない。
     相手の収入は予定エリア右端の合計にだけまとめる */
  if(e.shield>0)parts.push("−"+rub(e.shield));
  if(e.steal>0)parts.push("コペイカを奪う");
  if(e.dice)parts.push("出目1↓");
  if(e.focus>0)parts.push("コペイカ+"+e.focus);
  if(e.effect&&!e.shield&&!e.steal&&!e.dice&&!e.focus&&parts.length===0)
    parts.push("効果");
  return head+(parts.length?" "+parts.join("・"):"");
}
/* 相手の予定の展開状態。狭い画面では予定が1行に収まらず省略（…）に
   なるため、∨ボタンでチップを折り返して全文表示に切り替える。
   予定が差し替わったら（次のラウンド・トリックでの決め直し）閉じた
   状態に戻す */
var intentOpen=false,intentPlanRef=null;
function intentHTML(){
  var plan=G.enemyPlan;
  if(!plan||!plan.actions.length)return "";
  if(["player","enemy","resolve"].indexOf(G.phase)<0)return "";
  if(intentPlanRef!==plan){intentPlanRef=plan;intentOpen=false;}
  var chips=plan.actions.map(function(e,i){
    var done=i<(plan.done||0);
    return '<span class="intent-chip'+(e.rowDone?" row":"")+
      ((e.type==="itemTrick"||e.type==="itemDouble")?" item":"")+
      (done?" done":"")+'">'+(done?"✓ ":"")+esc(intentChipText(e))+"</span>";
  }).join("");
  var total="合計 "+
    (plan.totalScore>0
      ?"+"+rub(plan.totalScore)
      :"0₽");
  if(plan.totalBonus>0)total+="・非課税+"+rub(plan.totalBonus);
  var label="相手の見込み："+plan.actions.map(intentChipText).join("、")+
    "。合計の見込みは儲け"+(plan.totalScore>0?rub(plan.totalScore):"なし")+
    (plan.totalBonus>0?"、非課税"+rub(plan.totalBonus):"")+
    "（課税で引かれる前）"+
    (plan.rowCount?"。列完成"+plan.rowCount+"回"+
      (plan.roleTotal>0?"、役+"+rub(plan.roleTotal):""):"");
  return '<div class="intent-strip'+(intentOpen?" open":"")+'">'+
    '<span class="intent-main" role="img" aria-label="'+esc(label)+
    '" title="'+esc(label)+'"><span class="intent-label">相手の見込み</span>'+
    chips+'<span class="intent-total">'+esc(total)+"</span></span>"+
    '<button class="intent-toggle" data-act="intent-toggle" '+
    'aria-expanded="'+(intentOpen?"true":"false")+'" aria-label="'+
    (intentOpen?"相手の見込みをたたむ":"相手の見込みをすべて表示")+'">'+
    (intentOpen?"∧":"∨")+"</button></div>";
}
/* テクスチャ画像（木目・布）は外部ファイル参照をやめ、data URIで
   埋め込む。CSS変数 --tex-* と同じ画像を、SVGの <image> から
   使うためにJS定数にも持つ（読み込み失敗で質感が消えるのを防ぐ） */
var TEX_WOOD_URI="data:image/webp;base64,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";
var TEX_CLOTH_URI="data:image/webp;base64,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";
/* ===== シェア =====
   基本はスマホの共有シート（Web Share API）で、X・LINE・Instagram
   など好きな送り先を選んでもらう。共有シートが使えない環境では
   フォールバックのシートを出し、Xの投稿リンクとURLコピーを選べる
   ようにする。シェア文とURLはここで一元管理する */
var SHARE_URL="https://kamome-game.vercel.app/";
var shareOpen=false,shareCopied=false,shareTextCurrent="";
function shareHomeText(){
  return "ロシアンロトシミュレーター";
}
/* 結果画面のシェア文: 勝敗・ステージ・金額（あなたと相手の儲け）入り */
function resultShareText(){
  var stage=(typeof G.stageIndex==="number")
    ?"STAGE "+(G.stageIndex+1)+" "+stageDef(G.stageIndex).ru+" ":"";
  var result;
  if(G.winner==="player")
    result=(G.stageAllCleared&&typeof G.stageIndex==="number"&&
      G.stageIndex>=STAGES.length-1)?"全ステージクリア！"
      :G.stageNewClear?"ステージクリア！":"勝利！";
  else result=G.winner==="enemy"?"敗北…":"引き分け";
  return "ロシアンロトシミュレーターで"+stage+result+
    "（あなた "+rub(G.player.score)+"／相手 "+rub(G.enemy.score)+"）";
}
function shareGame(text){
  shareTextCurrent=text;
  if(navigator.share){
    try{
      var p=navigator.share({title:"ロシアンロトシミュレーター",
        text:text,url:SHARE_URL});
      if(p&&p.catch)p.catch(function(){});
    }catch(e){}
    return;
  }
  shareCopied=false;
  shareOpen=true;
  render();
}
function shareSheetHTML(){
  var tweet="https://twitter.com/intent/tweet?text="+
    encodeURIComponent(shareTextCurrent)+
    "&url="+encodeURIComponent(SHARE_URL);
  return '<div class="overlay" data-act="share-close" role="dialog" '+
    'aria-modal="true" aria-label="シェア">'+
    '<div class="sheet share-sheet"><div class="sheet-head"><h2>シェア</h2>'+
    '<button class="btn sheet-close" data-act="share-close">閉じる</button></div>'+
    '<div class="sheet-body"><p class="share-text">'+
    esc(shareTextCurrent)+'</p>'+
    '<p class="share-url">'+SHARE_URL+"</p></div>"+
    '<div class="sheet-foot">'+
    '<button class="btn" data-act="share-copy">'+
    (shareCopied?"コピーしました":"URLをコピー")+"</button>"+
    '<a class="btn primary share-x-link" href="'+tweet+'" '+
    'target="_blank" rel="noopener">Xで投稿する</a>'+
    "</div></div></div>";
}
function copyShareURL(){
  function done(){shareCopied=true;render();}
  function fallback(){
    try{
      var ta=document.createElement("textarea");
      ta.value=SHARE_URL;
      ta.style.position="fixed"; ta.style.opacity="0";
      document.body.appendChild(ta); ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      done();
    }catch(e){}
  }
  if(navigator.clipboard&&navigator.clipboard.writeText)
    navigator.clipboard.writeText(SHARE_URL).then(done,fallback);
  else fallback();
}
/* ===== 自分の見込み（今の選択でいくら入るか） =====
   選択中の駒の行き先とコペイカの使い方を、盤面を変えないよう複製の
   上で選んだ順に試して、このラウンド実際に入る金額を出す。
   儲けは相手がかけている課税（毎ラウンド効果の分＋相手の予定で
   かける分、上限まで）で引かれたあとの金額に、課税で引かれない
   非課税を足したもの。表示は自分の数字（自分の儲け・非課税・
   自分が引かれる課税・自分がかける課税・自分のコペイカ）だけにし、
   相手の合計収入見込みやラウンド終了時の差額はここには書かない
   （相手の収入は相手の予定エリアの合計にだけ出す。差額などの
   内部計算はヒント評価用に forecastPlayerChoice の戻り値に残す）。
   未定の駒は0として数える。
   コペイカは消費・獲得・奪い合いまで入れた増減。相手の予定は
   予定どおりに動く前提で、計算は効果発生の順序
   （課税・非課税・コペイカ→儲け→妨害）に合わせる */
function forecastPlayerChoice(choiceOverride){
  /* 確定直後（選択は適用済みで空になっている間）は出さない。
     choiceOverride はヒント評価用の仮の選択 */
  if(!G||G.phase!=="player"||G.over||G.confirming)return null;
  var choice=choiceOverride||G.choice;
  var clone=cloneActorForPlan(G.player);
  var f={score:0,bonus:0,shield:0,focusGain:0,focusSpend:0,steal:0,
    dice:false,rowCount:0,roleTotal:0,mini:0,assigned:0,remaining:0};
  if(choice.focusShield){
    f.focusSpend+=CFG.focusShieldCost;
    f.shield+=shieldAmount(clone,CFG.focusShieldValue);
  }
  if(choice.focusLeftover)f.focusSpend+=CFG.focusCost;
  if(choice.focusWild!==null&&choice.focusWild!==undefined)
    f.focusSpend+=CFG.focusWildCost;
  choice.order.forEach(function(i){
    var a=choice.pieces[i];
    if(!a)return;
    f.assigned++;
    if(a.type==="discard"){
      f.focusGain+=1; f.bonus+=discardBonusTotal(G.player); return;
    }
    if(a.type!=="fill")return;
    var card=clone.cards[a.ci];
    var cell=card&&card.rows[a.r]?card.rows[a.r][a.c]:null;
    if(!cell||cell.filled)return;
    var number=a.wild?cell.num:G.roundDraws[i];
    var exact=cell.num===number;
    var rowAfter=rowFilledCount(card,a.r)+1;
    var filledAfter=cardFilledCount(card)+1;
    if(exact)f.score+=CFG.exactScore;
    if(!exact&&onesMatch(cell.num,number)&&!clone.onesShieldGained){
      clone.onesShieldGained=true;
      f.shield+=shieldAmount(clone,1);
    }
    if(!exact&&tensMatch(cell.num,number)&&!clone.tensFocusGained){
      clone.tensFocusGained=true;
      f.focusGain+=1;
    }
    var mini=miniCompleteCount(card,a.r,a.c);
    f.mini+=mini;
    f.score+=mini*CFG.miniRoleScore;
    var rowCompletedNow=!card.rowDone[a.r]&&rowAfter===5;
    if(rowCompletedNow){
      card.rowDone[a.r]=true;
      f.rowCount++;
      var rt=rowRoleTotal(card,a.r);
      f.roleTotal+=rt;
      f.score+=CFG.rowScore+rt;
      var rowEntry={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
      rowDoneAnyAmounts(clone,rowEntry);
      f.score+=rowEntry.score; f.bonus+=rowEntry.bonus;
      f.shield+=rowEntry.shield; f.focusGain+=rowEntry.focus;
    }
    var effect=fillTriggerFires(card,exact,number,rowAfter,filledAfter,
      adjacentFilled(card,a.r,a.c),rowCompletedNow);
    if(effect){
      var entry={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
      planEffectAmounts(clone,card,entry);
      f.score+=entry.score; f.bonus+=entry.bonus;
      f.shield+=entry.shield; f.focusGain+=entry.focus;
      f.steal+=entry.steal;
      if(entry.dice)f.dice=true;
    }
    cell.filled=true;
  });
  f.remaining=Math.max(0,ownPickIndices("player").length-f.assigned);
  /* 二重取りを選んでいたら、儲けと非課税の見込みは1.5倍 */
  f.doubleItem=!!choice.doubleItem;
  if(f.doubleItem){
    f.score*=CFG.doubleRate;
    f.bonus*=CFG.doubleRate;
  }
  /* 相手の予定と課税の相殺。課税はかけた側に上限までたまり、
     相手の儲けからその分だけ引かれる（非課税は引かれない） */
  var plan=G.enemyPlan;
  var foeScore=plan?plan.totalScore:0;
  var foeBonus=plan?plan.totalBonus:0;
  var foeShieldNew=plan?plan.totalShield:0;
  var taxOnMe=Math.min(CFG.shieldMax,G.enemy.shield+foeShieldNew);
  f.taxDeducted=Math.min(f.score,taxOnMe);
  f.net=f.score-f.taxDeducted+f.bonus;
  var taxOnFoe=Math.min(CFG.shieldMax,G.player.shield+f.shield);
  f.shieldEffective=taxOnFoe-G.player.shield;
  f.foeTaxDeducted=Math.min(foeScore,taxOnFoe);
  f.foeNet=foeScore-f.foeTaxDeducted+foeBonus;
  f.myTotal=G.player.score+f.net;
  f.foeTotal=G.enemy.score+f.foeNet;
  f.diffAfter=f.myTotal-f.foeTotal;
  /* コペイカの増減: 消費は確定時に先に減り、獲得は上限まで、
     奪い合いは最後（自分の分が先に発生する） */
  var foeSpend=0, foeGain=0, foeSteal=0;
  if(plan)plan.actions.forEach(function(e){
    if(e.type==="focusShield")foeSpend+=CFG.focusShieldCost;
    else if(e.type==="focus")foeSpend+=CFG.focusCost;
    else if(e.type==="focusWild")foeSpend+=CFG.focusWildCost;
    foeGain+=e.focus||0;
    foeSteal+=e.steal||0;
  });
  var myFocus=Math.min(CFG.focusMax,
    Math.max(0,G.player.focus-f.focusSpend)+f.focusGain);
  var foeFocus=Math.min(CFG.focusMax,
    Math.max(0,G.enemy.focus-foeSpend)+foeGain);
  var taken=Math.min(foeFocus,f.steal);
  foeFocus-=taken;
  myFocus=Math.min(CFG.focusMax,myFocus+taken);
  var takenFromMe=Math.min(myFocus,foeSteal);
  myFocus-=takenFromMe;
  f.focusAfter=myFocus;
  f.focusDelta=myFocus-G.player.focus;
  return f;
}
function forecastHTML(){
  var f=forecastPlayerChoice();
  if(!f)return "";
  var chips=[];
  if(f.doubleItem)
    chips.push({text:"二重取り ×"+CFG.doubleRate,cls:" item"});
  if(f.rowCount>0)
    chips.push({text:"列完成"+(f.rowCount>1?"×"+f.rowCount:""),cls:" row"});
  if(f.score>0)chips.push({text:"+"+rub(f.score),cls:""});
  if(f.bonus>0)chips.push({text:"非課税+"+rub(f.bonus),cls:""});
  if(f.taxDeducted>0)
    chips.push({text:"−"+rub(f.taxDeducted),cls:" tax"});
  if(f.shieldEffective>0)
    chips.push({text:"相手−"+rub(f.shieldEffective),cls:" tax"});
  if(f.focusDelta!==0)
    /* 手元では名前を文字で出さず、硬貨アイコン＋増減の数字だけにする */
    chips.push({html:focusMarkHTML("コペイカ"+
      (f.focusDelta>0?"+"+f.focusDelta:f.focusDelta))+
      (f.focusDelta>0?"+"+f.focusDelta:""+f.focusDelta),cls:" focus"});
  if(f.dice)chips.push({text:"相手の出目1↓",cls:""});
  /* 終了時の差額（相手の合計を含む数字）は出さない。
     この帯に出すのは自分の見込みとその内訳だけ */
  var label="見込み：今の選択でこのラウンド入るのは+"+rub(f.net)+
    (f.rowCount>0?"（列完成"+f.rowCount+"回を含む）":"")+
    "（儲け"+rub(f.score)+
    (f.bonus>0?"、非課税"+rub(f.bonus):"")+
    (f.taxDeducted>0?"、相手の課税で"+rub(f.taxDeducted)+"引かれる":"")+
    "）"+
    (f.shieldEffective>0?"。相手に課税 −"+rub(f.shieldEffective)+"をかける":"")+
    (f.focusDelta!==0?"。コペイカは"+(f.focusDelta>0?"+"+f.focusDelta:f.focusDelta):"");
  var lit=(f.assigned>0||f.focusSpend>0||f.doubleItem);
  return '<div class="forecast-strip'+(lit?" lit":"")+'" role="img" aria-label="'+esc(label)+
    '" title="'+esc(label)+'"><span class="forecast-label">見込み</span>'+
    '<span class="forecast-net">+'+rub(f.net)+"</span>"+
    '<span class="forecast-chips">'+chips.map(function(ch){
      return '<span class="forecast-chip'+ch.cls+'">'+
        (ch.html!==undefined?ch.html:esc(ch.text))+"</span>";
    }).join("")+"</span></div>";
}
/* ===== おすすめ・ヒント表示（マーク） =====
   ドラフトで取る駒・補充カードは通常どおり無料で「おすすめ」
   マークを付ける。置くマス（破棄が良いときは破棄ボタン）の
   ヒントだけは通常見せず、コペイカCFG.focusRecommendCost枚を
   払ったそのラウンドの置き場判断の間だけ出す（buyPlacementRecommend）。
   基準は予測値と同じ計算（完全一致・列完成・役・ミニ役・
   カード効果・課税・コペイカを金額に換算して合わせる）で、置く場所は
   仮に置いたときの見込み（ラウンド終了時の差額の変化＋コペイカの
   増減）に、列の進み具合などの将来分を少し足して比べる。
   判断が1つに固定されないよう、一番強い候補から100₽分以内の
   候補は複数マークし（最大3つ）、弱い候補しかないときは付けない。
   メニューで表示を消せる（設定はこの端末に残る）。OFFの間は
   置き場を見るボタンも出ず、コストもかからない */
var RECOMMEND_KEY="loto-card-recommend-v1";
var recommendOn=(function(){
  try{return localStorage.getItem(RECOMMEND_KEY)!=="0";}
  catch(e){return true;}
})();
function setRecommendOn(on){
  recommendOn=!!on;
  try{localStorage.setItem(RECOMMEND_KEY,recommendOn?"1":"0");}
  catch(e){}
}
/* 選択中のコペイカの使い道（確定時に減る分）。置き場のヒントは
   その場で減るので、合わせて足りるかどうかで買えるかを決める */
function pendingFocusCost(){
  if(!G||!G.choice)return 0;
  if(G.choice.focusWild!==null&&G.choice.focusWild!==undefined)
    return CFG.focusWildCost;
  if(G.choice.focusLeftover)return CFG.focusCost;
  if(G.choice.focusShield)return CFG.focusShieldCost;
  return 0;
}
function recommendCost(){
  /* 見切りを持っていても無料になるのはそのラウンドだけのことがある */
  return G&&G.player.recFreeRound&&G.player.cards.some(function(card){
    return card.def.round&&card.def.round.kind==="recFree";
  })?0:CFG.focusRecommendCost;
}
function canBuyPlacementRecommend(){
  return recommendOn&&!!G&&G.phase==="player"&&!G.busy&&!G.confirming&&
    !G.over&&!G.recPaidPlace&&
    G.player.focus-pendingFocusCost()>=recommendCost();
}
/* 置き場のヒントをコペイカで買う。コペイカはその場で減り（確定待ちに
   しない）、そのラウンドの置き場判断の間ずっとマークが出る。
   「1ラウンドに1つまで」のコペイカの使い道とは別枠で、買ったあとでも
   課税・残り駒・強制割当は選べる（残りのコペイカが足りれば） */
function buyPlacementRecommend(){
  /* 実践チュートリアルではヒント購入は R3 の課題なので、
     R1・R2 ではコペイカを温存させる */
  if(G&&G.tut&&G.round<3){
    tutNudge("ヒントはラウンド3で使いましょう。今はコペイカをためておいてくださいな。");
    return;
  }
  if(!canBuyPlacementRecommend())return;
  var cost=recommendCost();
  G.player.focus-=cost;
  G.recPaidPlace=true;
  if(cost>0)G.stats.player.focusSpend++;
  addLog("me",cost>0
    ?"コペイカ"+cost+"枚で置き場のヒントを見た"
    :"置き場のヒントを見た（見切り）");
  tutClearNudge();
  render();
}
/* 強い候補の選び方: 一番手から1点（100₽）以内のものを最大3つ。
   一番手が minValue 未満なら、付けるほどの候補はないとして空 */
function pickRecommended(cands,minValue){
  if(!cands.length)return [];
  var sorted=cands.slice().sort(function(a,b){return b.value-a.value;});
  if(sorted[0].value<minValue)return [];
  return sorted.filter(function(c){
    return c.value>=sorted[0].value-1;
  }).slice(0,3);
}
/* コペイカが使い道の境目（2・3・5枚）を越える分の上乗せ */
function focusThresholdBonus(before,after){
  var bonus=0;
  [CFG.focusShieldCost,CFG.focusCost,CFG.focusWildCost].forEach(function(t){
    if(before<t&&after>=t)bonus+=0.3;
    if(before>=t&&after<t)bonus-=0.3;
  });
  return bonus;
}
/* 置くことの将来分（点換算）: 列が進むほど列完成に近づく分、
   ミニ役のそろいかけ、次の1個で効果が発動する形、完全一致の
   機会を潰す分。残りラウンドが少ないほど小さくし、最終ラウンドは0 */
function placementProgressValue(card,r,c,exact,otherFills){
  var rem=isExtensionRound()?1:CFG.maxRounds-G.round;
  if(rem<=0)return 0;
  var factor=Math.min(1,rem/3);
  var otherInRow=0, otherInCard=0, extraFilled={};
  (otherFills||[]).forEach(function(f){
    if(f.ci!==undefined&&card===G.player.cards[f.ci]){
      otherInCard++;
      if(f.r===r)otherInRow++;
      extraFilled[f.r+"-"+f.c]=true;
    }
  });
  var rowAfter=rowFilledCount(card,r)+otherInRow+1;
  var filledAfter=cardFilledCount(card)+otherInCard+1;
  var v=[0,0.2,0.45,0.95,2.3,0][Math.min(5,rowAfter)]||0;
  /* あと1マスでミニ役になる並びを作る分 */
  var setup=0;
  miniTriples(card).forEach(function(cells){
    var has=false,filled=0,open=0;
    cells.forEach(function(p){
      if(p[0]===r&&p[1]===c)has=true;
      else if(card.rows[p[0]][p[1]].filled||extraFilled[p[0]+"-"+p[1]])
        filled++;
      else open++;
    });
    if(has&&filled===1&&open===1)setup++;
  });
  v+=setup*0.4;
  if(card.def.trigger==="rowProg"&&rowAfter<5&&rowAfter%2===1)v+=0.3;
  if(card.def.trigger==="cardProg"&&filledAfter%3===2)v+=0.3;
  var cellNum=card.rows[r][c].num;
  if(!exact)v+=G.poolCounts[cellNum]>0?-0.45:0.15;
  return v*factor;
}
function cloneChoice(choice){
  return {pieces:choice.pieces.slice(),order:choice.order.slice(),
    focusShield:choice.focusShield,focusLeftover:choice.focusLeftover,
    focusWild:choice.focusWild,doubleItem:!!choice.doubleItem};
}
/* 置くヒント: 選択中の駒について、置けるマス全部と破棄を
   仮の選択として予測値で比べる。他の駒の選択はそのまま */
function placementRecommendations(){
  var empty={cells:{},discard:false};
  /* 置き場のヒントは、コペイカを払ったラウンドだけ見える */
  if(!recommendOn||!G||!G.recPaidPlace||G.phase!=="player"||G.over||G.confirming||
     G.busy||G.selectedPiece===null||G.selectedPiece===undefined)
    return empty;
  var piece=G.selectedPiece;
  if(ownPickIndices("player").indexOf(piece)<0)return empty;
  var wild=G.choice.focusWild===piece;
  var baseChoice=cloneChoice(G.choice);
  baseChoice.pieces[piece]=null;
  baseChoice.order=baseChoice.order.filter(function(i){return i!==piece;});
  var base=forecastPlayerChoice(baseChoice);
  if(!base)return empty;
  var usedByOther={};
  G.choice.pieces.forEach(function(a,i){
    if(i!==piece&&a&&a.type==="fill")
      usedByOther[a.ci+"-"+a.r+"-"+a.c]=true;
  });
  var otherFills=otherChoiceFills({piece:piece});
  var cands=[];
  G.player.cards.forEach(function(card,ci){
    card.rows.forEach(function(row,r){
      row.forEach(function(cell,c){
        if(!cell||cell.filled||usedByOther[ci+"-"+r+"-"+c])return;
        var number=G.roundDraws[piece];
        if(!wild&&!canFill(cell.num,number))return;
        var ch=cloneChoice(baseChoice);
        var a={type:"fill",ci:ci,r:r,c:c};
        if(wild)a.wild=true;
        ch.pieces[piece]=a;
        ch.order.push(piece);
        var f=forecastPlayerChoice(ch);
        if(!f)return;
        var exact=wild||cell.num===number;
        var value=(f.diffAfter-base.diffAfter)+
          (f.focusAfter-base.focusAfter)+
          focusThresholdBonus(base.focusAfter,f.focusAfter)+
          placementProgressValue(card,r,c,exact,otherFills);
        cands.push({kind:"cell",ci:ci,r:r,c:c,value:value});
      });
    });
  });
  /* 破棄も候補に入れる（強制割当選択中は、破棄すると強制割当も戻る） */
  var discardChoice=cloneChoice(baseChoice);
  if(discardChoice.focusWild===piece)discardChoice.focusWild=null;
  discardChoice.pieces[piece]={type:"discard"};
  discardChoice.order.push(piece);
  var df=forecastPlayerChoice(discardChoice);
  if(df)cands.push({kind:"discard",
    value:(df.diffAfter-base.diffAfter)+(df.focusAfter-base.focusAfter)+
      focusThresholdBonus(base.focusAfter,df.focusAfter)});
  var picked=pickRecommended(cands,0.35);
  var out={cells:{},discard:false};
  picked.forEach(function(cand){
    if(cand.kind==="discard")out.discard=true;
    else out.cells[cand.ci+"-"+cand.r+"-"+cand.c]=true;
  });
  return out;
}
/* 駒1個の価値（ドラフト用・点換算）: 自分のカードへの一番良い
   置き方の、完全一致・列完成・役・ミニ役・カード効果・課税・コペイカを
   合わせた分。相手の手札はドラフト中は通常見せない形なので、
   相手の妨害は数えず、自分の盤面だけで判断する */
function draftPieceRecommendValue(number){
  var discardValue=(G.player.focus<CFG.focusMax
    ?1+focusThresholdBonus(G.player.focus,G.player.focus+1):0)+
    discardBonusTotal(G.player);
  var best=discardValue;
  fillableCells(G.player,number).forEach(function(o){
    var card=o.card;
    var entry={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
    var score=0, shield=0, focus=0;
    if(o.exact)score+=CFG.exactScore;
    if(!o.exact&&o.ones&&!G.player.onesShieldGained)
      shield+=shieldAmount(G.player,1);
    if(!o.exact&&o.tens&&!G.player.tensFocusGained)focus+=1;
    var mini=miniCompleteCount(card,o.r,o.c);
    score+=mini*CFG.miniRoleScore;
    if(!card.rowDone[o.r]&&rowFilledCount(card,o.r)===4){
      score+=CFG.rowScore+rowRoleTotal(card,o.r);
      var rowEntry2={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
      rowDoneAnyAmounts(G.player,rowEntry2);
      score+=rowEntry2.score; shield+=rowEntry2.shield;
      focus+=rowEntry2.focus; entry.bonus+=rowEntry2.bonus;
    }
    var effect=fillTriggerFires(card,o.exact,number,
      rowFilledCount(card,o.r)+1,cardFilledCount(card)+1,
      adjacentFilled(card,o.r,o.c),
      !card.rowDone[o.r]&&rowFilledCount(card,o.r)===4);
    if(effect){
      planEffectAmounts(G.player,card,entry);
      score+=entry.score; shield+=entry.shield; focus+=entry.focus;
    }
    var netScore=score-Math.min(score,G.enemy.shield);
    var shieldEffective=
      Math.min(CFG.shieldMax,G.player.shield+shield)-G.player.shield;
    var focusAfter=Math.min(CFG.focusMax,G.player.focus+focus);
    var value=netScore+entry.bonus+shieldEffective+
      (focusAfter-G.player.focus)+
      focusThresholdBonus(G.player.focus,focusAfter)+
      entry.steal*0.7+(entry.dice?0.3:0)+
      placementProgressValue(card,o.r,o.c,o.exact,null);
    if(value>best)best=value;
  });
  return best;
}
function draftRecommendations(){
  var out={};
  if(!recommendOn||!G||G.phase!=="draft"||!G.draft||G.draft.complete||
     currentDraftPicker()!=="player")return out;
  var taken=draftTakenIndices();
  var cands=[];
  G.roundDraws.forEach(function(number,i){
    if(taken.indexOf(i)>=0)return;
    cands.push({index:i,value:draftPieceRecommendValue(number)});
  });
  /* 破棄でコペイカ+1になるだけの駒ばかりなら、付ける意味がない */
  pickRecommended(cands,1.15).forEach(function(cand){
    out[cand.index]=true;
  });
  return out;
}
/* 補充カードの価値（点換算）: カード効果と毎ラウンド効果の
   期待値を残りラウンド分、役の見込み、袋に残っている数字の
   多さ、手札と数字が重なる分を合わせて比べる */
function refillCardRecommendValue(card){
  var usable=Math.max(1,CFG.maxRounds-G.round);
  var life=Math.min(usable,5);
  var d=card.def, v=effectValue(card), v2=effectValue2(card);
  var effectPts=0;
  switch(d.kind){
    case "score": effectPts=v; break;
    case "shieldPct": effectPts=pctEstimate(d.pct); break;
    case "scorePct": effectPts=pctEstimate(d.pct); break;
    case "shield": effectPts=v; break;
    case "bonus": effectPts=v; break;
    case "disFocusShield": effectPts=v+0.7; break;
    case "disDice": effectPts=v+0.3; break;
    case "scoreShield": effectPts=v+v2; break;
    case "scoreBonus": effectPts=v+v2; break;
    case "scoreFocus": effectPts=v+v2; break;
  }
  var rate={exact:0.45,exactOdd:0.23,fill:1.5,adjacent:0.7,discard:0.35,
    rowDoneAny:0.15,rowProg:0.55,cardProg:0.5}[d.trigger]||0.5;
  var value=effectPts*rate*life;
  if(d.round){
    var roundPts=d.round.kind==="focusDrain"?0.8:
      d.round.kind==="diceBonus"?1.2:
      d.round.kind==="recFree"?0.4:
      d.round.kind==="focusInterest"?roundValue(card)+0.4:
      roundValue(card);
    value+=roundPts*life;
  }
  value+=cardRoleMax(card)*0.3;
  var handNums={};
  G.player.cards.forEach(function(hc){
    cardNumbers(hc).forEach(function(n){handNums[n]=true;});
  });
  cardNumbers(card).forEach(function(n){
    if(G.poolCounts[n]>0)value+=0.05;
    if(handNums[n])value-=0.04;
  });
  return value;
}
function refillRecommendations(cards){
  var out={};
  if(!recommendOn||!cards||!cards.length)return out;
  var cands=cards.map(function(card,i){
    return {index:i,value:refillCardRecommendValue(card)};
  });
  pickRecommended(cands,0).forEach(function(cand){
    out[cand.index]=true;
  });
  return out;
}
/* 相手の持ち駒: ドラフトで相手が選んだ駒（コペイカで残り駒を取れば
   3個目も）を、相手の顔の横に常時出す。自分の番でも相手が何を
   持っているか分かるようにするためで、相手カード側に完全一致等の
   強調は付けない。使い終わった駒は薄く✓付きで残す:
   相手のターン中は aiRemaining に残っているものが未使用、
   相手が先攻で自分の番なら全部使用済み、解決以降も全部使用済み */
function foePiecesHTML(){
  if(!G.draft||!G.draft.picks||!Array.isArray(G.draft.picks.enemy)||
     !G.roundDraws.length)return "";
  var picks=G.draft.picks.enemy;
  if(!picks.length)return "";
  var remaining=null, allUsed=false;
  if(G.phase==="enemy")
    remaining=Array.isArray(G.aiRemaining)?G.aiRemaining:[];
  else if(G.draft.complete){
    if(G.phase==="player")
      allUsed=!!(G.enemyPlan&&G.enemyPlan.executed);
    else if(["resolve","turnlog","refill","refillReveal","over"]
        .indexOf(G.phase)>=0)
      allUsed=true;
  }
  /* 実行済みの駒は予定の手数から判定する（残り駒も含む） */
  var donePieces={};
  if(G.enemyPlan)
    G.enemyPlan.actions.slice(0,G.enemyPlan.done||0).forEach(function(e){
      if(e.piece!==null&&e.piece!==undefined)donePieces[e.piece]=true;});
  var states=picks.map(function(i){
    return {number:G.roundDraws[i],
      used:G.enemyPlan?!!donePieces[i]
        :(remaining?remaining.indexOf(i)<0:allUsed)};
  }).filter(function(s){
    return s.number!==undefined&&s.number!==null;});
  /* コペイカで残り駒を取る予定なら、その駒も「予」付きで並べる */
  if(planReservedLeftover()){
    var li=leftoverIndex();
    if(li!==null&&li!==undefined&&picks.indexOf(li)<0)
      states.push({number:G.roundDraws[li],used:false,planned:true});
  }
  if(!states.length)return "";
  var label="相手の持ち駒："+states.map(function(s){
    return s.number+(s.used?"（使用済み）":s.planned?"（取る予定）":"");
  }).join("、");
  return '<span class="foe-pieces" role="img" aria-label="'+esc(label)+
    '" title="'+esc(label)+'">'+
    states.map(function(s){
      return '<span class="foe-piece'+(s.used?" used":"")+
        (s.planned?" planned":"")+
        '" aria-hidden="true">'+kegSVG(s.number)+"</span>";
    }).join("")+"</span>";
}
function enemyHeadRowHTML(){
  var a=G.enemy;
  /* 相手のコペイカ所持数はここ（顔の横）には出さない。
     お金メーターの「相手」の横に出す（centerHTML） */
  return '<div class="enemy-head-row" data-actorarea="enemy">'+foeAvatarHTML()+
    foePiecesHTML()+itemHoldingsHTML(a)+
    penaltyChipHTML(a)+
    '<span class="meta-btns">'+
    '<button class="mini-btn menu-btn" data-act="open-menu" '+
    'title="メニュー（ホーム・ニューゲーム・チュートリアル・ログ・ルール）" '+
    'aria-label="メニューを開く">メニュー</button></span></div>';
}

function cardHTML(card,ci,actor,activeNumber,extraClass){
  var isPlayer=actor.key==="player";
  var d=card.def;
  var glow=G.glowUids.indexOf(card.uid)>=0&&Date.now()-G.glowTs<1400;
  /* 相手の予定で置くマス（実行前だけ）。印は赤い破線、列完成は実線＋金地 */
  var intentCells={};
  if(!isPlayer&&ci>=0&&G.enemyPlan&&
     ["player","enemy"].indexOf(G.phase)>=0)
    G.enemyPlan.actions.slice(G.enemyPlan.done||0).forEach(function(e){
      if(e.type==="fill"&&e.ci===ci)intentCells[e.r+"-"+e.c]=e;});
  var intentAria=Object.keys(intentCells).map(function(k){
    var e=intentCells[k];
    return (e.wild?"駒"+e.number+"を強制割当して":"駒"+e.number+"で")+
      e.cellNum+"を埋める予定"+
      (e.rowDone?"（列完成"+(e.roleTotal>0?"・役+"+rub(e.roleTotal):"")+"）":"")+
      (e.mini>0?"（ミニ役+"+rub(e.mini*CFG.miniRoleScore)+"）":"")+
      (e.score>0?"、+"+rub(e.score):"");
  }).join("、");
  /* あと1個の列だけ示す。自分のカードは選択中の埋め方も数えるので、
     1個目で4/5になった列もその場で分かる（完成させる選択なら消える） */
  var nearExtra=[0,0,0];
  if(isPlayer&&ci>=0&&G.phase==="player")
    (G.choice.pieces||[]).forEach(function(a){
      if(a&&a.type==="fill"&&a.ci===ci)nearExtra[a.r]++;});
  var nearRows=rowNearRows(card,nearExtra);
  var nearAria=nearRows.some(Boolean)
    ?"あと1個で列完成する列があります":"";
  var h='<div class="card cat-'+d.cat+' '+tierClass(d)+(extraClass?" "+extraClass:"")+(glow?" round-glow":"")+(card.pendingDone?" pending-done":"")+'" data-card="'+actor.key+"-"+ci+
    '" data-carduid="'+card.uid+'"'+
    (!isPlayer&&ci>=0&&(nearAria||intentAria)
      ?' aria-label="相手のカード『'+esc(d.name)+'』'+
        (nearAria?"。"+nearAria:"")+(intentAria?"。"+esc(intentAria):"")+'"'
      :"")+'>'+
    (card.pendingDone?'<span class="row-done-banner">列完成 +'+rub(CFG.rowScore)+
      (card.pendingRoleTotal?' 役+'+rub(card.pendingRoleTotal):"")+'</span>':"")+
    /* 場のカードの見出しは名前と数字を主にして、効果文は常時出さない。
       効果は見出しの「効果」ボタンを押したときだけ開く
       （補充候補 ci<0 は選ぶ場面なので効果文をそのまま出す） */
    '<div class="card-head"><span class="card-name">'+esc(d.name)+'</span>'+
    (isPlayer?tierChipHTML(d):"")+
    (isPlayer?enhChipHTML(d):"")+
    rowNearChipHTML(nearRows)+
    (ci<0
      ?""
      :'<button class="effect-btn" data-act="card-info" data-side="'+
        actor.key+'" data-ci="'+ci+'" aria-label="'+
        (isPlayer?"あなたの":"相手の")+'カード『'+esc(d.name)+
        '』の効果を見る。'+esc(effectShort(card))+
        (d.round?"。"+esc(roundShort(card)):"")+
        '">効果</button>')+
    '</div>'+
    /* 候補カード（ci<0）の効果文は見出しの外の専用行に出す。
       見出しの中で折り返すと、効果文の長さで見出しの高さが変わり、
       カード（紙）全体の大きさまで変わってしまうため */
    (ci<0
      ?'<p class="choice-effect">'+escWithFocusIcon(effectShort(card))+
        (d.round?'<span class="effect-round-inline">・'+
          escWithFocusIcon(roundShort(card))+'</span>':"")+'</p>'
      :"")+
    '<div class="grid'+rowNearGridClass(nearRows)+'">';
  /* 相手カードには、自分の駒との完全一致・一の位・十の位の
     強調は付けない。付けるのは相手の予定で置くマスの印と、
     埋まり具合・役の金の線・役チップだけ */
  /* 自分のターン中は手持ち駒の数字を集める（コペイカで残り駒を取れば
     それも含む）。どれでも置けない未埋めマスを暗くするため。
     割り当て済みの駒も確定前は行き先を変えられるので手持ちに含める */
  var handNumbers=(isPlayer&&ci>=0&&G.phase==="player"&&!G.over)
    ?ownPickIndices("player").map(function(i){return G.roundDraws[i];})
       .filter(function(n){return n!==undefined&&n!==null;})
    :null;
  /* 強制割当の駒を持っている間は、どのマスにも置けるので暗くしない */
  var handHasWild=isPlayer&&G.phase==="player"&&
    G.choice.focusWild!==null&&G.choice.focusWild!==undefined;
  var wildActive=handHasWild&&G.choice.focusWild===G.selectedPiece;
  /* 役の金の線は自分のカードだけ（相手は役チップの見込みで足りる） */
  var roleSets=isPlayer
    ?[0,1,2].map(function(r){return roleCellNums(card,r);})
    :[{},{},{}];
  /* ミニ役のそろいかけ（◆の印）と、そろった並び。選択中の埋め方も
     含めて数えるので、選んだ時点でそろう並びにも印が付く。
     相手カードはそろいかけの印だけ（そろった並びの印は付けない） */
  var miniExtra={};
  if(isPlayer&&ci>=0&&G.phase==="player")
    (G.choice.pieces||[]).forEach(function(a){
      if(a&&a.type==="fill"&&a.ci===ci)miniExtra[a.r+"-"+a.c]=true;});
  var miniSets=miniCellSets(card,miniExtra);
  card.rows.forEach(function(row,r){
    row.forEach(function(cell,c){
      if(!cell){h+='<div class="cell blank row-'+r+
        (nearRows[r]?" row-near":"")+'"></div>';return;}
      var isLast=G.lastFill&&G.lastFill.cardUid===card.uid&&G.lastFill.r===r&&G.lastFill.c===c;
      var flash=G.rowFlash&&G.rowFlash.cardUid===card.uid&&G.rowFlash.r===r&&Date.now()-G.rowFlash.ts<1750;
      var isPending=cell.filled&&G.pendingFills.some(function(pf){
        return pf.cardUid===card.uid&&pf.r===r&&pf.c===c;});
      var intentEntry=intentCells[r+"-"+c];
      var pieceAssign=isPlayer&&G.phase==="player"?pieceChoiceAt(ci,r,c):null;
      var cls="cell row-"+r+(cell.filled?" filled":"")+(roleSets[r][cell.num]?" role-cell":"")+
        (nearRows[r]?" row-near":"")+
        (nearRows[r]&&!cell.filled&&!pieceAssign?" row-last":"")+
        (intentEntry&&!cell.filled?" intent"+(intentEntry.rowDone?" intent-row":""):"")+
        (isPending?" pending":"")+(isLast&&!isPending?" last":"")+(flash?" rowflash":"")+
        (isPlayer&&miniSets.done[r+"-"+c]?" mini-done":
         miniSets.near[r+"-"+c]?" mini-near":"")+
        (handNumbers&&handNumbers.length&&!cell.filled&&!handHasWild&&
          !handNumbers.some(function(n){return canFill(cell.num,n);})
          ?" no-fill":"");
      /* 列完成の色は一斉にゆっくり引く。盤面が作り直されても
         フェードが最初から始まらないよう経過分を進めて出す */
      var style=flash?' style="animation-delay:-'+
        (Date.now()-G.rowFlash.ts)+'ms"':"";
      var recommended=isPlayer&&ci>=0&&
        !!currentPlacementRecs.cells[ci+"-"+r+"-"+c];
      var chosen=!!pieceAssign;
      var fillable=isPlayer&&!G.busy&&!G.confirming&&activeNumber!==null&&!cell.filled&&
        (wildActive||canFill(cell.num,activeNumber));
      if(chosen&&!cell.filled){
        var srcWild=!!pieceAssign.choice.wild;
        var srcNum=srcWild?cell.num:G.roundDraws[pieceAssign.index];
        var srcOrder=G.choice.order.indexOf(pieceAssign.index);
        var cbadge=previewBadge(actor,card,ci,r,c,srcNum,
          otherChoiceFills({piece:pieceAssign.index}),srcOrder);
        h+='<button class="'+cls+' fillable chosen'+
           (recommended?" recommend":"")+
           (cbadge.exact?" exact":"")+(cbadge.tensOnly?" tens":"")+
           '" data-act="fill" data-ci="'+ci+'" data-r="'+r+'" data-c="'+c+
           '" data-cell="'+actor.key+"-"+ci+"-"+r+"-"+c+'"'+style+
           ' aria-pressed="true" aria-label="'+
           (srcWild?"駒"+G.roundDraws[pieceAssign.index]+"を強制割当して"
             :"駒"+srcNum+"で")+
           cell.num+'を埋める選択済み'+(recommended?'（ヒント）':'')+(cbadge.roleText?'（'+cbadge.roleText+'）':cbadge.text?'（'+cbadge.text+'）':'')+
           '。もう一度タップすると割り当てが外れる">'+(recommended?'<span class="rec-mark" aria-hidden="true">ヒント</span>':'')+'<span class="cell-num">'+cell.num+'</span>'+
           '<span class="cell-badge chosen" aria-hidden="true"></span></button>';
      }else if(fillable){
        var otherFills=otherChoiceFills({piece:G.selectedPiece});
        var selfOrder=(G.choice.pieces[G.selectedPiece]
            ?G.choice.order.length-1:G.choice.order.length);
        var badge=previewBadge(actor,card,ci,r,c,
          wildActive?cell.num:activeNumber,otherFills,selfOrder);
        h+='<button class="'+cls+' fillable'+(recommended?" recommend":"")+(badge.exact?" exact":"")+(badge.tensOnly?" tens":"")+
           '" data-act="fill" data-ci="'+ci+'" data-r="'+r+'" data-c="'+c+
           '" data-cell="'+actor.key+"-"+ci+"-"+r+"-"+c+'"'+style+
           ' aria-label="'+(recommended?"ヒント：":"")+(wildActive?"強制割当で":"")+cell.num+'を埋める'+
           (badge.miniCount>0?'（ミニ役+'+rub(badge.miniCount*CFG.miniRoleScore)+'）':"")+
           (badge.roleText?'（'+badge.roleText+'）':badge.text?'（'+badge.text+'）':'')+
           '">'+(recommended?'<span class="rec-mark" aria-hidden="true">ヒント</span>':"")+'<span class="cell-num">'+cell.num+'</span>'+
           (badge.text?'<span class="cell-badge '+badge.cls+(badge.dim?" dim":"")+'" aria-hidden="true"></span>':"")+'</button>';
      }else{
        /* 駒を何も選択していないときだけ、他の手持ち駒で置ける
           マスにも一致ガイド（完全一致・一の位・十の位）を付ける。
           駒を選択している間は、その駒のガイドだけにする
           （v0.44.4）。どの駒でも置けないマスは従来どおり
           暗い表示（no-fill） */
        var guideCls="";
        if(isPlayer&&ci>=0&&!cell.filled&&!handHasWild&&
           G.phase==="player"&&!G.busy&&!G.confirming&&
           (G.selectedPiece===null||G.selectedPiece===undefined)){
          var gk=handMatchKind(cell.num,G.selectedPiece);
          if(gk)guideCls=" match-"+gk+
            (gk==="tens"&&(G.player.tensFocusGained||
              G.player.focus>=CFG.focusMax)?" match-dim":"");
        }
        h+='<div class="'+cls+guideCls+'" data-cell="'+actor.key+"-"+ci+"-"+r+"-"+c+'"'+style+'>'+
           (isPending&&isPlayer?'<span class="cell-num">'+cell.num+'</span><span class="cell-badge exact" aria-hidden="true"></span>'
             :cell.num)+'</div>';
      }
    });
  });
  return h+"</div></div>";
}
/* 簡略表示の印用: その数字でこのカードに完全一致／列完成が
   できるかと、該当マスの一覧。一緒に選んでいる他の埋め方
   で列が完成する場合も含める */
function cardOpportunity(card,ci,number,otherFills,wild){
  var out={exact:false,row:false,exactCells:{},rowCells:{},mini:false};
  if(number===null||number===undefined)return out;
  var otherInCard=0, otherInRow=[0,0,0], otherCells={};
  (otherFills||[]).forEach(function(f){
    if(f.ci!==ci)return;
    otherInCard++; otherInRow[f.r]++; otherCells[f.r+"-"+f.c]=true;
  });
  card.rows.forEach(function(row,r){
    row.forEach(function(cell,c){
      if(!cell||cell.filled||otherCells[r+"-"+c])return;
      if(!wild&&!canFill(cell.num,number))return;
      /* 強制割当はどのマスも完全一致になるが、全マスに印を付けると
         読めなくなるので、印は列完成のマスだけに付ける */
      if(wild)out.exact=true;
      else if(cell.num===number){out.exact=true;out.exactCells[r+"-"+c]=true;}
      if(rowFilledCount(card,r)+otherInRow[r]===4){
        out.row=true;out.rowCells[r+"-"+c]=true;
      }
      if(miniCompleteCount(card,r,c,otherCells)>0)out.mini=true;
    });
  });
  return out;
}
function opportunityBadge(opp,prefix,cls){
  if(!opp.exact&&!opp.row&&!opp.mini)return "";
  var icon=opp.exact?"★":opp.row?"列":"";
  if(opp.exact&&opp.row)icon="★列";
  if(opp.mini)icon+="◆";
  return '<span class="mark-badge '+cls+'" aria-hidden="true">'+icon+'</span>';
}
/* 自分の簡略表示: メインカードと同じ穴あきマス目（3行×9列・空白マス含む）
   のまま、大きさだけ小さくする。埋まった数字は打ち消し、抽選数字との
   一致の種類（完全一致・一の位・十の位）はマスの色分けで、
   列完成は見出しの印と該当マスの赤枠で示す。
   タップでメイン表示に切り替わる */
function miniCardHTML(card,ci){
  var d=card.def;
  var glow=G.glowUids.indexOf(card.uid)>=0&&Date.now()-G.glowTs<1400;
  var showDrawn=G.phase==="player"&&G.selectedPiece!==null&&G.drawn!==null;
  var wildActive=showDrawn&&G.choice.focusWild===G.selectedPiece;
  var drawnOpp=showDrawn
    ?cardOpportunity(card,ci,G.drawn,
        otherChoiceFills({piece:G.selectedPiece}),wildActive)
    :cardOpportunity(card,ci,null,null);
  var chosenHere=(G.choice.pieces||[]).some(function(a){
      return a&&a.type==="fill"&&a.ci===ci;});
  var nearExtra=[0,0,0];
  if(G.phase==="player")
    (G.choice.pieces||[]).forEach(function(a){
      if(a&&a.type==="fill"&&a.ci===ci)nearExtra[a.r]++;});
  var nearRows=rowNearRows(card,nearExtra);
  var badges=opportunityBadge(drawnOpp,"","exact");
  var hasOnes=false,hasTens=false;
  if(showDrawn&&!wildActive)card.rows.forEach(function(row){
    row.forEach(function(cell){
      if(!cell||cell.filled)return;
      var k=matchKind(cell.num,G.drawn);
      if(k==="ones")hasOnes=true;
      if(k==="tens")hasTens=true;
    });
  });
  var aria="『"+d.name+"』をメイン表示にする。進捗"+cardFilledCount(card)+"/15。"+
    effectShort(card)+(d.round?"。"+roundShort(card):"")+
    (wildActive?"。強制割当でどのマスにも完全一致で置けます":
     drawnOpp.exact?"。選択中の駒で完全一致できます":"")+
    (nearRows.some(Boolean)?"。あと1個で列完成する列があります":"")+
    (drawnOpp.row?"。選択中の駒で列が完成します":"")+
    (drawnOpp.mini?"。ミニ役がそろいます":"")+
    (hasOnes?"。一の位一致のマスがあります":"")+
    (hasTens?"。十の位一致のマスがあります":"")+
    (chosenHere?"。選択済みのマスがあります":"")+
    (Object.keys(currentPlacementRecs.cells).some(function(k){
      return k.indexOf(ci+"-")===0;})?"。ヒントのマスがあります":"");
  var h='<button class="card mini-player cat-'+d.cat+' '+tierClass(d)+(glow?" round-glow":"")+
    (card.pendingDone?" pending-done":"")+'" data-act="focus-card" data-ci="'+ci+
    '" data-card="player-'+ci+'" data-carduid="'+card.uid+
    '" aria-label="'+esc(aria)+'">'+
    (card.pendingDone?'<span class="row-done-banner">列完成 +'+rub(CFG.rowScore)+
      (card.pendingRoleTotal?' 役+'+rub(card.pendingRoleTotal):"")+'</span>':"")+
    /* 簡略表示も名前と数字だけ。効果はメイン表示の「効果」ボタンで開く */
    '<span class="card-head"><span class="card-name">'+esc(d.name)+'</span>'+tierChipHTML(d)+
    enhChipHTML(d)+
    rowNearChipHTML(nearRows)+badges+
    '</span><span class="grid mini-grid'+rowNearGridClass(nearRows)+'">';
  var miniRoleSets=[0,1,2].map(function(r){return roleCellNums(card,r);});
  var miniExtra={};
  if(G.phase==="player")
    (G.choice.pieces||[]).forEach(function(a){
      if(a&&a.type==="fill"&&a.ci===ci)miniExtra[a.r+"-"+a.c]=true;});
  var miniSets=miniCellSets(card,miniExtra);
  card.rows.forEach(function(row,r){
    row.forEach(function(cell,c){
      if(!cell){h+='<span class="cell blank row-'+r+
        (nearRows[r]?" row-near":"")+'"></span>';return;}
      var isLast=G.lastFill&&G.lastFill.cardUid===card.uid&&G.lastFill.r===r&&G.lastFill.c===c;
      var isPending=cell.filled&&G.pendingFills.some(function(pf){
        return pf.cardUid===card.uid&&pf.r===r&&pf.c===c;});
      var chosenCell=!cell.filled&&drawnChoiceAt(ci,r,c);
      var flash=G.rowFlash&&G.rowFlash.cardUid===card.uid&&G.rowFlash.r===r&&
        Date.now()-G.rowFlash.ts<1750;
      var cls="cell row-"+r+(cell.filled?" filled":"")+(miniRoleSets[r][cell.num]?" role-cell":"")+
        (nearRows[r]?" row-near":"")+
        (nearRows[r]&&!cell.filled&&!chosenCell?" row-last":"")+
        (isPending?" pending":"")+(isLast&&!isPending?" last":"")+(flash?" rowflash":"")+
        (miniSets.done[r+"-"+c]?" mini-done":
         miniSets.near[r+"-"+c]?" mini-near":"")+
        /* 一致印は選択中の駒だけでなく手持ち駒全体で判定する。
           選択していない（簡略表示の）カードでも、どれかの駒で
           置けるマスにはガイドが出る。どの駒でも置けないマスは
           従来どおり match-none で暗くする */
        (G.phase==="player"&&!G.busy&&!G.confirming&&!wildActive&&!cell.filled
          ?handMatchClass(cell.num,-1):"")+
        (drawnOpp.rowCells[r+"-"+c]?" row-mark":"")+
        (drawnOpp.exactCells[r+"-"+c]?" exact-mark":"")+
        (chosenCell?" chosen-mark":"")+
        (currentPlacementRecs.cells[ci+"-"+r+"-"+c]?" recommend":"");
      h+='<span class="'+cls+'"'+(flash?' style="animation-delay:-'+
        (Date.now()-G.rowFlash.ts)+'ms"':"")+'>'+
        (currentPlacementRecs.cells[ci+"-"+r+"-"+c]
          ?'<span class="rec-mark" aria-hidden="true">ヒント</span>':"")+
        cell.num+'</span>';
    });
  });
  return h+'</span></button>';
}
/* 自分のカード: 並び順は変えず、選んだカードが元の位置で大きく表示され、
   他は元の位置のまま簡略表示になる（タップで切り替え）。
   1枚だけならメインのみ、0枚なら空表示で崩れない */
function playerCardsHTML(activeNumber){
  var cards=G.player.cards;
  var focusIdx=ensureFocusCard();
  var h='<div class="cards player focus-layout count-'+cards.length+
    ' focus-'+Math.max(0,focusIdx)+'" data-tut="cards">';
  if(!cards.length)
    return h+'<div class="card empty" aria-label="カードなし">—</div></div>';
  cards.forEach(function(card,i){
    h+=i===focusIdx
      ?cardHTML(card,i,G.player,activeNumber,"main-card")
      :miniCardHTML(card,i);
  });
  /* 手札が上限に届いていない分は空き枠（デスクトップだけ表示。
     ラウンドが進むとここへ補充されて増えることが分かる） */
  for(var j=cards.length;j<CFG.maxCards;j++)
    h+='<div class="card empty hand-slot" aria-hidden="true">—</div>';
  return h+"</div>";
}
function cardsHTML(actor,activeNumber){
  if(actor.key==="player")return playerCardsHTML(activeNumber);
  var h='<div class="cards enemy count-'+actor.cards.length+'">';
  for(var i=0;i<CFG.maxCards;i++){
    var card=actor.cards[i];
    if(card)h+=cardHTML(card,i,actor,activeNumber);
    else h+='<div class="card empty" aria-label="カードなし">—</div>';
  }
  return h+"</div>";
}
/* 手番ピルだけ。フェーズ説明・操作案内の文字はメイン画面に出さない（説明は「ルール」の中のみ） */
function turnInfo(){
  if(G.over)return {pill:G.winner==="player"?"勝利！":G.winner==="enemy"?"敗北…":"引き分け",
    cls:G.winner==="player"?"me":G.winner==="enemy"?"foe":"sys"};
  if(G.resolveSide)return {pill:G.resolveSide==="player"
      ?"あなたの効果":"相手の効果",
    cls:G.resolveSide==="player"?"me":"foe"};
  if(G.phase==="dealing")return {pill:"カード配布",cls:"sys"};
  if(G.phase==="roundStart")return {pill:"ラウンド"+G.round,cls:"sys"};
  if(G.phase==="draw")return {pill:"5個抽選",cls:"sys"};
  if(G.phase==="dice")return {pill:"サイコロ",cls:"sys"};
  if(G.phase==="draft")return {pill:"駒を選ぶ",cls:"sys"};
  if(G.phase==="refill")return {pill:"補充を選ぶ",cls:"sys"};
  if(G.phase==="resolve")return {pill:"効果発動中",cls:"sys"};
  if(G.phase==="turnbanner")return {pill:"ラウンド"+G.round,cls:"sys"};
  if(G.phase==="enemy")return {pill:"相手のターン",cls:"foe"};
  if(G.phase==="player")
    return {pill:"あなたのターン",cls:"me"};
  return {pill:"",cls:"sys"};
}
function centerHTML(){
  var info=turnInfo();
  var pillInner=G.over?esc(info.pill):roundLabel();
  /* リザルト再生中は「あなたの効果／相手の効果」のラベルは出さない
     （どちら側の効果かは反対側のカードを落とす演出だけで示す） */
  var sideChip="";
  /* ROUND の行: 左に「相手」、中央に ROUND 表示、右に「あなた」。
     行の左右の空きに名前を入れるので、名前だけの行は作らない。
     コペイカ所持数（円＋数字）はこの行の名前の横に出す:
     相手分は「相手」の右横、自分分は「あなた」の左横（コペイカが先）。
     自分の分は従来どおりタップで説明が開くボタンにする */
  var foeName=raceActorData(G.enemy,false,null).nameHTML;
  var meName=raceActorData(G.player,true,null).nameHTML;
  var pfx=(G.barFx&&Date.now()-G.barFx.ts<2850)?G.barFx.agg.player:null;
  var pFocusFx=pfx&&pfx.focus>0?"fx-up":pfx&&pfx.focus<0?"fx-down":"";
  var foeFocus=focusPipsHTML(G.enemy,{interactive:false,
    value:displayStat(G.enemy,"focus")});
  var meFocus=focusPipsHTML(G.player,{value:displayStat(G.player,"focus"),
    fxClass:pFocusFx});
  return '<div class="center" id="centerBand">'+
    '<div class="turnline meter-head">'+
    '<span class="meter-side foe">'+foeName+foeFocus+'</span>'+
    '<span class="meter-center"><span class="turn-pill '+info.cls+
    '" role="img" aria-label="'+roundLabel()+
    (roundsLeftLabel()?"・"+roundsLeftLabel():"")+
    "・"+esc(info.pill)+'">'+
    pillInner+'</span>'+
    (G.over?"":G.resolveSide?sideChip:roundLeftHTML())+
    penaltyChipHTML(G.player)+'</span>'+
    '<span class="meter-side me">'+meFocus+meName+'</span></div>'+
    raceHTML()+'</div>';
  /* コペイカの使い道ボタン（ヒント等）は中央のメーターには置かない。
     手元（controlsHTML のコペイカグループ）のままにする。
     メーターに出すのは所持数（円＋数字）だけ */
}
/* 駒トレイ。ドラフトが終わったら手元には自分が選んだ2個だけを残す
   （相手が選んだ駒は相手の顔の横に持ち駒として常時出し、
   残った1個はコペイカボタンの表示で分かる）。
   自分の番以外は確定した選択（displayAssignments）を出す */
function pieceTrayHTML(){
  if(!G.roundDraws.length)return "";
  var myTurn=G.phase==="player"&&!G.busy&&!G.confirming;
  var assignments=G.phase==="player"?G.choice.pieces:G.displayAssignments;
  var order=G.phase==="player"?G.choice.order:(G.displayOrder||[]);
  var myPicks=ownPickIndices("player");
  var foePicks=G.draft?ownPickIndices("enemy"):[];
  var ownOnly=!!(G.draft&&G.draft.complete);
  var indices=G.roundDraws.map(function(_,i){return i;}).filter(function(i){
    return !ownOnly||myPicks.indexOf(i)>=0;
  });
  var h='<div class="piece-tray'+(ownOnly?" own-only":"")+'" role="group" '+
    'aria-label="'+(ownOnly?"あなたの駒"+indices.length+"個"
      :"このラウンドの駒"+G.roundDraws.length+"個")+'">';
  indices.forEach(function(i){
    var number=G.roundDraws[i];
    var mine=myPicks.indexOf(i)>=0, foes=foePicks.indexOf(i)>=0;
    var leftover=G.draft&&G.draft.complete&&!mine&&!foes;
    var a=mine&&assignments?assignments[i]:null;
    var isWildPiece=(G.phase==="player"&&G.choice.focusWild===i)||
      !!(a&&a.wild);
    var dest=a?(a.type==="fill"?(a.wild?"強制割当して埋める":"埋める"):"破棄")
      :foes?"相手":leftover?"残り":mine?"未定":"—";
    var destKind=a?(a.type==="fill"?"done":a.type)
      :foes?"foe":leftover?"leftover":"undecided";
    var destCls=(a?" assigned dest-"+a.type:" undecided")+
      (foes?" foe-pick":"")+(leftover?" leftover-pick":"")+
      (isWildPiece?" wild-piece":"");
    var sel=G.phase==="player"&&G.selectedPiece===i;
    var pos=a?order.indexOf(i):-1;
    h+='<button class="piece-btn'+destCls+(sel?" sel":"")+'" data-act="piece" '+
      'data-i="'+i+'" data-piece="'+i+'" '+((myTurn&&mine)?"":"disabled")+
      ' aria-pressed="'+sel+'" aria-label="駒'+number+
      (foes?"、相手の駒":leftover?"、残り（使われない）":
       a?"、"+(pos+1)+"番目に"+dest+"選択済み":
       isWildPiece?"、強制割当中。好きなマスに完全一致で置けます":
       mine?"、あなたの駒・未選択":"、未選択")+
      (sel?"。選択中":"")+'">'+
      (pos>=0?'<span class="piece-order">'+(pos+1)+"</span>":"")+
      '<span class="piece-keg">'+kegSVG(number)+"</span>"+
      '<span class="piece-dest" aria-hidden="true">'+destIconHTML(destKind)+
      "</span></button>";
  });
  return h+"</div>";
}
/* アイテムボタン（手元の「アイテム」グループ内）。持っている
   アイテムの印を下段に出し、押すと一覧が開く。二重取りを
   選んでいる間は選択済みの見た目にする */
function itemButtonHTML(){
  var items=actorItems(G.player);
  var doubleSel=!!(G.choice&&G.choice.doubleItem);
  var usable=G.phase==="player"&&!G.busy&&!G.confirming&&
    (actorHasItem(G.player,"trick")||actorHasItem(G.player,"double"));
  var label="アイテムを開く。持っているのは"+
    (items.length?itemNames(G.player).join("・"):"なし")+
    (doubleSel?"。二重取りを選択中":"")+
    "。相手は"+(actorItems(G.enemy).length
      ?itemNames(G.enemy).join("・"):"なし");
  return '<button class="btn item-btn'+
    (items.length?" has-items":"")+(usable?" ready":"")+
    (doubleSel?" selected":"")+'" data-act="open-items" '+
    'aria-pressed="'+doubleSel+'" aria-label="'+esc(label)+'">'+
    (doubleSel?"✓ ":"")+'アイテム<small>'+
    (items.length?esc(itemMarks(G.player)):"")+"</small></button>";
}
/* 相手の持ちアイテム（相手の顔の横に印だけの札で出す） */
function itemHoldingsHTML(actor){
  var items=actorItems(actor);
  var label=actor.name+"のアイテム："+
    (items.length?itemNames(actor).join("・"):"なし");
  if(!items.length)return "";
  return '<span class="item-holdings" role="img" aria-label="'+
    esc(label)+'" title="'+esc(label)+'">'+
    items.map(function(id){
      var d=itemDef(id);
      return '<span class="item-chip" aria-hidden="true">'+
        esc(d?d.mark:"？")+"</span>";
    }).join("")+"</span>";
}
/* アイテム一覧。トリックと二重取りはここから使い、リロールは
   ドラフトで自分の番に使う案内だけ出す */
function itemsOverlayHTML(){
  var myTurn=playerCanSelect();
  var counts={};
  actorItems(G.player).forEach(function(id){
    counts[id]=(counts[id]||0)+1;});
  var rows=ITEM_DEFS.map(function(d){
    var count=counts[d.id]||0;
    var state, usable=false, selected=false;
    if(d.id==="reroll"){
      state=count?(G.phase==="draft"?"駒を選ぶ画面で使う":"駒を選ぶ自分の番に使う")
        :"持っていない";
    }else if(d.id==="trick"){
      var canTrick=myTurn&&count>0&&
        G.selectedPiece!==null&&G.selectedPiece!==undefined&&
        trickFoeCandidates("player").length>0;
      usable=canTrick;
      state=!count?"持っていない":canTrick?"使う"
        :myTurn?"駒を選ぶと使える":"自分の番に使う";
    }else{
      selected=!!(G.choice&&G.choice.doubleItem);
      usable=myTurn&&(selected||count>0);
      state=selected?"選択中（押すと戻す）"
        :!count?"持っていない":myTurn?"使う":"自分の番に使う";
    }
    return '<button class="item-row'+(usable?" usable":"")+
      (selected?" selected":"")+'" data-act="item-use" data-id="'+d.id+'" '+
      (usable?"":"disabled")+' aria-pressed="'+selected+'" '+
      'aria-label="'+esc(d.name+"。"+d.desc+"。"+state)+
      (count?"。"+count+"個持っている":"")+'">'+
      '<span class="item-mark'+(d.mark.length>1?" small":"")+
      '" aria-hidden="true">'+esc(d.mark)+"</span>"+
      '<span class="item-text"><span class="item-name">'+esc(d.name)+
      "</span>"+(count?'<span class="item-count">×'+count+"</span>":"")+
      '<span class="item-desc">'+esc(d.desc)+"</span></span>"+
      '<span class="item-state" aria-hidden="true">'+esc(state)+
      "</span></button>";
  }).join("");
  return '<div class="overlay" data-act="close-overlay" role="dialog" '+
    'aria-modal="true" aria-label="アイテム">'+
    '<div class="sheet item-sheet"><div class="sheet-head"><h2>アイテム</h2>'+
    '<button class="btn sheet-close" data-act="close-overlay">閉じる</button></div>'+
    '<div class="sheet-body">'+
    (actorItems(G.enemy).length
      ?'<p class="item-foe-note">相手のアイテム：'+
        esc(itemNames(G.enemy).join("・"))+
        "（相手が使うときは予定表示に出ます）</p>"
      :"")+
    '<div class="item-list">'+rows+"</div>"+
    '<p class="item-note">開始時にランダムで1個、列完成したときにもう1個もらえます（上限'+
    CFG.itemMax+"個）。リロールは駒を選ぶ自分の番に、ドラフト画面で使います。</p>"+
    "</div>"+
    '<div class="sheet-foot"><button class="btn" data-act="close-overlay" '+
    'style="flex:none;padding:8px 26px">閉じる</button></div>'+
    "</div></div>";
}
function controlsHTML(){
  var p=G.player;
  var myTurn=G.phase==="player"&&!G.busy&&!G.confirming;
  var selPiece=(G.phase==="player"&&G.selectedPiece!==null)
    ?G.choice.pieces[G.selectedPiece]:null;
  var discardSel=!!(selPiece&&selPiece.type==="discard");
  var discardDisabled=!myTurn||G.selectedPiece===null;
  var remaining=ownPickIndices("player").length-assignedCount();
  var finishReady=myTurn&&allAssigned();
  /* 効果の詳細はボタンの補足に詰め込まない（結果は盤面の演出で見せる） */
  var finishSub=G.confirming?"確定しました"
    :G.phase==="enemy"?"相手のターン"
    :G.phase==="draw"?"5個抽選"
    :G.phase==="dice"?"サイコロで順番"
    :G.phase==="draft"?"駒を選ぶ"
    :G.phase==="dealing"?"カード配布中"
    :G.resolveSide?(G.resolveSide==="player"?"あなたの効果":"相手の効果")
    :G.phase==="resolve"?"効果発動中"
    :G.phase==="turnbanner"?roundLabel()
    :G.phase==="player"
      ?(allAssigned()?"選択を確定する":"あと"+remaining+"個使う")
      :"待機中";
  var selNumber=G.selectedPiece!==null?G.roundDraws[G.selectedPiece]:null;
  /* 手元の並び:
     (1)コペイカの使い道ボタン=ヒント等のコペイカを使うボタン
       （金の枠でひとまとめ。所持数の表示はここには置かず、
       お金メーターの「あなた」の横に出す）
     (2)あなたの見込み（従来どおり帯1行）
     (3)駒トレイ・アイテムは枠で囲まず従来どおり controls の直下に
       並べ、破棄・決定だけは隣同士の操作ペアとして枠でまとめる
       （見出しの文字ラベルは付けない） */
  var h='<div class="controls" data-actorarea="player" data-tut="controls">'+
    '<div class="hand-group hand-group-focus" role="group" aria-label="コペイカ">'+
    focusBarHTML()+"</div>"+
    forecastHTML()+pieceTrayHTML();
  var discardRec=!!currentPlacementRecs.discard&&!discardDisabled;
  h+=itemButtonHTML()+
     '<div class="hand-group hand-group-play" role="group" aria-label="操作">'+
     '<button class="btn choice-btn'+(discardSel?" selected":"")+
     (discardRec?" recommend":"")+'" data-act="discard" '+
     (discardDisabled?"disabled":"")+' aria-pressed="'+discardSel+'" aria-label="'+
     (discardRec?"ヒント：":"")+'選択中の駒'+
     (selNumber!==null?selNumber:"")+'を破棄する'+
     (p.focus>=CFG.focusMax?"（コペイカは上限）":"（コペイカ+1）")+'">'+
     (discardSel?"✓ ":"")+'破棄'+focusGainHTML()+
     (discardRec?'<span class="rec-chip" aria-hidden="true">ヒント</span>':"")+
     '</button>'+
     '<button class="btn primary finish-btn" data-act="finish" '+
     (finishReady?"":"disabled")+' aria-label="決定（'+esc(finishSub)+'）">決定</button>'+
     "</div>";
  return h+"</div>";
}
/* ポップアップの項目表示: 文章ではなく項目名と値の表 */
function dataRowsHTML(rows){
  return '<table class="data-table"><tbody>'+rows.map(function(r){
    return '<tr><th scope="row">'+esc(r[0])+'</th><td class="val">'+
      esc(r[1])+"</td></tr>";
  }).join("")+"</tbody></table>";
}
function statsHTML(){
  var p=G.stats.player, e=G.stats.enemy;
  var rows=[
    ["完全一致","exact","回"],
    ["一の位一致","ones","回"],["十の位一致","tens","回"],
    ["列完成","rowsDone","回"],
    ["破棄","discard","回"],["ミニ役","miniRoleCount","回"],
    ["コペイカ消費","focusSpend","回"],["アイテム使用","itemUse","回"]
  ];
  return dataRowsHTML([["ラウンド",roundLabel()+(roundsLeftLabel()?"（"+roundsLeftLabel()+"）":"")],
    ["抽選",G.totalDraws+"回"],
    ["儲け","あなた"+rub(G.player.score)+"／"+foeLabel()+
      rub(G.enemy.score)]])+
    '<table class="result-table"><caption>内訳</caption>'+
    '<thead><tr><th scope="col">項目</th><th scope="col">あなた</th>'+
    '<th scope="col">'+esc(foeLabel())+
    "</th></tr></thead><tbody>"+
    rows.map(function(r){
      function val(st){return typeof st[r[1]]==="number"?st[r[1]]+r[2]:"—";}
      return '<tr><th scope="row">'+r[0]+'</th><td class="me">'+val(p)+
        '</td><td class="foe">'+val(e)+"</td></tr>";
    }).join("")+"</tbody></table>";
}
/* 勝利・敗北画面: 文章ではなく項目名と数値の表。
   集計が保存されていない旧保存の項目は「—」にする */
function resultStatsHTML(){
  function val(st,field,unit){
    if(typeof st[field]!=="number")return "—";
    /* 金額の項目は内部の点数を₽で出す */
    return unit==="₽"?rub(st[field]):st[field]+unit;
  }
  var p=G.stats.player, e=G.stats.enemy;
  var result=G.winner==="player"?"勝利":G.winner==="enemy"?"敗北":"引き分け";
  var diff=Math.abs(G.player.score-G.enemy.score);
  var summary=[
    ["結果",result],
    ["ステージ",(typeof G.stageIndex==="number"
      ?"STAGE "+(G.stageIndex+1)+" "+stageDef(G.stageIndex).ru:"—")],
    ["あなたの儲け",rub(G.player.score)],
    [foeLabel()+"の儲け",rub(G.enemy.score)],
    ["相手の初期資金ボーナス",(typeof G.stageIndex==="number"&&stageDef(G.stageIndex).bonus>0
      ?"+"+stageDef(G.stageIndex).bonus+"₽":"なし")],
    ["差額",diff?rub(diff):"同額"],
    ["ラウンド数",G.round>CFG.maxRounds
      ?CFG.maxRounds+"＋延長"+(G.round-CFG.maxRounds)
      :String(G.round)],
    ["抽選回数",String(G.totalDraws)]
  ];
  var rows=[
    ["完全一致","exact","回"],
    ["一の位一致","ones","回"],["十の位一致","tens","回"],
    ["列完成","rowsDone","回"],
    ["役の儲け","rolePoints","₽"],
    ["ミニ役","miniRoleCount","回"],
    ["儲け（課税で引かれる前）","scoreGross","₽"],
    ["課税で引かれた儲け","scoreBlocked","₽"],
    ["課税で引いた儲け","shieldBlocked","₽"],
    ["非課税","bonusPoints","₽"],
    ["破棄","discard","回"],
    ["コペイカの増加","focusGain",""],["コペイカの消費","focusSpend","回"],
    ["アイテム使用","itemUse","回"]
  ];
  return '<table class="result-table"><tbody>'+
    summary.map(function(r){
      return '<tr><th scope="row">'+r[0]+'</th><td class="summary-value" colspan="2">'+
        r[1]+"</td></tr>";
    }).join("")+"</tbody></table>"+
    '<table class="result-table"><caption>内訳</caption>'+
    '<thead><tr><th scope="col">項目</th><th scope="col">あなた</th>'+
    '<th scope="col">'+esc(foeLabel())+
    "</th></tr></thead><tbody>"+
    rows.map(function(r){
      return '<tr><th scope="row">'+r[0]+'</th><td class="me">'+
        val(p,r[1],r[2])+'</td><td class="foe">'+val(e,r[1],r[2])+"</td></tr>";
    }).join("")+"</tbody></table>";
}
/* ログ文の重要な語句に色を付ける。
   色の意味はメイン画面とそろえる: 儲け=赤、列完成=赤地、
   完全一致=金、非課税=緑、課税=青、コペイカ=金茶、十の位一致=緑、
   一の位一致=青、妨害=紫、「起きなかった」系=灰。
   カード名は太字で目立たせる */
function highlightLogText(text){
  var re=/『[^』]+』|役 [^ ]+ \+\d+₽|下の位そろい|十の位そろい|下の位の連番|連番|ぞろ目|列完成|カード終了|完全一致|十の位一致|一の位一致|儲けなし|追加の儲け\d+₽|非課税[+\-]?\d+₽|非課税|臨時収入[+\-]?\d+₽|臨時収入|儲け ?\+?\d+₽→\d+₽|儲け ?\+?\d+₽|儲けは課税で引かれた|課税で全て引かれた|課税で\d+₽引かれた|同点|課税 −\d+₽が消滅|課税 −\d+₽解除|課税 −\d+₽|課税は上限|課税|コペイカは上限|コペイカ[+\-]\d+|コペイカは0|コペイカ|サイコロの出目1↓|出目1↓|相手は次ラウンドのサイコロ-1|サイコロ-1|\d+個を破棄|破棄|空振り|効果は発動しない|リロール|トリック|二重取り|アイテム|延長ラウンド|最終結果|延長戦の結果|毎ラウンド効果|勝利|敗北|引き分け|SSR|SR|補充/g;
  return esc(text).replace(re,function(m){
    var cls;
    if(m.charAt(0)==="『")cls="kw-card";
    else if(m==="儲けなし"||m==="儲けは課税で引かれた"||m==="コペイカは上限"||m==="集中は上限"||
            m==="効果は発動しない"||m==="引き分け"||m==="カード終了")
      cls="kw-dim";
    else if(/^役 |そろい|連番|ぞろ目/.test(m))cls="kw-role";
    else if(/完成/.test(m))cls="kw-done";
    else if(m==="完全一致"||m==="SSR")cls="kw-exact";
    else if(m==="十の位一致")
      cls="kw-tens";
    else if(m==="SR"||
            /破棄|空振り|サイコロ-1|出目1↓/.test(m))
      cls="kw-purple";
    else if(m==="一の位一致")
      cls="kw-ones";
    else if(/毎ラウンド効果/.test(m))
      cls="kw-teal";
    else if(/非課税|臨時収入/.test(m))cls="kw-bonus";
    else if(/儲け/.test(m)||m==="同点")cls="kw-score";
    else if(/課税/.test(m))cls="kw-shield";
    else if(/コペイカ/.test(m))cls="kw-focus";
    else if(/リロール|トリック|二重取り|アイテム/.test(m))cls="kw-exact";
    else if(m==="勝利")cls="kw-win";
    else if(m==="敗北")cls="kw-lose";
    else cls="kw-strong";
    return '<span class="kw '+cls+'">'+
      (cls==="kw-focus"||m==="コペイカは上限"?focusMarkHTML(m):"")+m+'</span>';
  });
}
/* ログ1行の表示。文の頭にある名前だけを色付けし、名前を重ねて出さない。
   行全体にも誰の行動か分かる色帯を付ける（自分=緑／相手=赤／進行=灰） */
function logLineHTML(e,extraCls){
  var whoCls=(e.who==="me"?"log-me":e.who==="foe"?"log-foe":"log-sys")+
    (extraCls?" "+extraCls:"");
  var body;
  if(e.who==="me"||e.who==="foe"){
    var name=e.who==="me"?"あなた":"相手";
    if(e.text.indexOf(name)===0)
      body='<span class="'+e.who+'">'+name+'</span>'+
        highlightLogText(e.text.slice(name.length));
    else
      body='<span class="'+e.who+'">'+name+'</span> '+highlightLogText(e.text);
  }else body=highlightLogText(e.text);
  return '<p class="'+whoCls+'">'+body+'</p>';
}
/* 駒（бочонок）の描画: 選択中のスキンを画像ファイルではなく
   インラインSVGで描く。デザインは生成画像の意匠の再現:
   - 樽系（木の樽・太鼓・かもめ・金貨）は頭（数字の円い面）と
     底（裏の円い面）で描く。太鼓の底には点目＋小さな弧の口の
     落書き顔、かもめは白い円筒に殴り描き風の正面顔（頭の面）
   - アヒルは正面顔（裏は後ろ姿）、マトリョーシカは正面の
     顔と花柄・裏はリボン結び
   - サモワールはコインの地なしで本体だけを描き（裏は後ろ姿）、
     数字はそばのティーカップの紅茶の表面に1つだけ置く。
     氷の結晶は雪の結晶模様の氷の面（裏は結晶模様のみ）で、
     数字はプレートなしで、背後の曇り＋縁取りと影で読ませる
   バトル中の駒は skinBattleFrontArt／skinBattleBackArt で
   全スキン共通の丸い駒フェイスにし、数字を中央に大きく描く
   （サモワール=真上から見たティーカップの紅茶、アヒル=正面
   から見たラバーダック、マトリョーシカ=顔のアップで
   目・口は描かず、その位置に数字）
   数字はSVG内のテキストとして描き、実際の駒の数字がそのまま
   入る（サンプル数字は存在しないので二重表示も起きない）。
   label が null のときは数字なし（ショップの見本用） */
var kegTexSeq=0;
function skinNum(label,x,y,fs1,fs2,fill,style){
  var two=String(label).length>1;
  var fs=two?fs2:fs1;
  return '<text class="keg-num" x="'+x+'" y="'+(y+fs*0.36)+
    '" font-size="'+fs+'" fill="'+fill+'"'+
    (style?' style="'+style+'"':"")+">"+esc(String(label))+"</text>";
}
/* 氷スキンの数字: 下に円いプレートは敷かず、数字の背後の氷だけを
   白く曇らせ（縁のはっきりしない放射グラデーション）、数字自体に
   淡い太縁と影を付けて、氷の見た目のまま読めるようにする */
function iceNum(label,x,y,fs1,fs2){
  var gid="icef"+(++kegTexSeq);
  return '<defs><radialGradient id="'+gid+'">'+
    '<stop offset="0%" stop-color="#ffffff" stop-opacity=".94"/>'+
    '<stop offset="62%" stop-color="#ffffff" stop-opacity=".68"/>'+
    '<stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>'+
    "</radialGradient></defs>"+
    '<ellipse cx="'+x+'" cy="'+y+'" rx="19.5" ry="16" fill="url(#'+gid+')"/>'+
    skinNum(label,x+0.9,y+1.1,fs1,fs2,"rgba(3,40,58,.55)")+
    skinNum(label,x,y,fs1,fs2,"#06344a",
      "stroke:rgba(244,251,255,.98);stroke-width:3.8;paint-order:stroke;stroke-linejoin:round;");
}
/* 雪の結晶: 中心から6方向に腕を伸ばし、各腕に小枝を付けた模様を
   <g> の文字列で返す（氷の結晶スキンの表・裏で共用） */
function snowflakeArt(cx,cy,r,stroke,sw){
  var s="";
  for(var i=0;i<6;i++){
    var a=Math.PI/3*i-Math.PI/2;
    var x2=(cx+r*Math.cos(a)).toFixed(1), y2=(cy+r*Math.sin(a)).toFixed(1);
    s+='<line x1="'+cx+'" y1="'+cy+'" x2="'+x2+'" y2="'+y2+'"/>';
    var bx=cx+r*0.55*Math.cos(a), by=cy+r*0.55*Math.sin(a);
    var bl=r*0.36;
    for(var j=-1;j<=1;j+=2){
      var ba=a+j*0.62;
      s+='<line x1="'+bx.toFixed(1)+'" y1="'+by.toFixed(1)+
        '" x2="'+(bx+bl*Math.cos(ba)).toFixed(1)+
        '" y2="'+(by+bl*Math.sin(ba)).toFixed(1)+'"/>';
    }
    s+='<circle cx="'+x2+'" cy="'+y2+'" r="'+(sw*0.85).toFixed(1)+
      '" fill="'+stroke+'" stroke="none"/>';
  }
  s+='<circle cx="'+cx+'" cy="'+cy+'" r="'+(r*0.14).toFixed(1)+
    '" fill="none"/>';
  return '<g stroke="'+stroke+'" stroke-width="'+sw+
    '" stroke-linecap="round">'+s+"</g>";
}
function skinFrontArt(skinId,label){
  var b="";
  if(skinId==="wood"){
    /* 木の樽の頭: 濃い茶の縁、明るい木目の面、年輪。
       数字はクリーム色のプレートの上に彫ったように濃茶で */
    b='<circle cx="30" cy="30" r="28.5" fill="#8a5426"/>'+
      '<circle cx="30" cy="30" r="23.5" fill="#eebd7f"/>'+
      '<circle cx="30" cy="30" r="20.5" fill="none" stroke="#d99e57" stroke-width="1.1" stroke-dasharray="21.47 21.47" opacity=".85"/>'+
      '<circle cx="30" cy="30" r="20.5" fill="none" stroke="#d99e57" stroke-width="1.1" stroke-dasharray="10.74 10.74" stroke-dashoffset="5.37" opacity=".7"/>'+
      '<path d="M7.5 24 Q14 20 20 22.5 M40 38 Q47 40 52.5 36" stroke="#d99e57" stroke-width="1.1" fill="none" opacity=".8"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#5f3a16" stroke-width="1.6"/>';
    if(label!==null&&label!==undefined)
      b+='<circle class="skin-plate" cx="30" cy="29.5" r="17.5" fill="#f7e8c3" stroke="#8a5a1e"/>'+
        skinNum(label,30,29.5,27,23,"#54330d");
  }else if(skinId==="taiko"){
    /* 太鼓の頭: 赤い縁に縫い目、白い鼓面に赤い数字 */
    b='<circle cx="30" cy="30" r="28.5" fill="#d92b1f"/>'+
      '<circle cx="30" cy="30" r="25.2" fill="none" stroke="#a3160d" stroke-width="2.4" stroke-dasharray="2.2 4.4"/>'+
      '<circle cx="30" cy="30" r="22" fill="#fdf6ea"/>'+
      '<circle cx="30" cy="30" r="22" fill="none" stroke="#e8d9bd" stroke-width="1"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,30,31,26,"#8f0e04");
  }else if(skinId==="seagull"){
    /* かもめの頭: 白い円筒の上面に殴り描きの正面顔
       （ぐちゃぐちゃの髪・点目・三角のくちばし）、数字は下 */
    b='<circle cx="30" cy="30" r="28.5" fill="#fbfaf5"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b3aa99" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="25.5" fill="none" stroke="#ddd6c4" stroke-width="1"/>'+
      '<path d="M20.5 20.5 C19 12 24 6.3 31 5.8 C38 6.3 42.5 12 41.2 19.5" stroke="#2b2723" stroke-width="1.7" fill="none" stroke-linecap="round"/>'+
      '<path d="M21.8 21 C21.2 15.8 23 11 27 8.6 M39.8 20.2 C40.3 15.2 38.3 10.8 34.8 8.4 M19.6 22.5 l-1.8 3.2 M41.6 21.2 l2 2.9" stroke="#2b2723" stroke-width="1.4" fill="none" stroke-linecap="round"/>'+
      '<circle cx="25.6" cy="17.6" r="1.8" fill="#26221e"/>'+
      '<circle cx="35" cy="17.6" r="1.8" fill="#26221e"/>'+
      '<path d="M30.4 19.6 L36.8 25.6 L24.8 26 Z" fill="#f08c1a" stroke="#c96a06" stroke-width="1" stroke-linejoin="round"/>'+
      '<path d="M25.6 24.4 L36.2 24.2" stroke="#c96a06" stroke-width="1"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,42,29,25,"#2e2a26");
  }else if(skinId==="duck"){
    /* アヒルの表: 正面顔。大きな黒目とオレンジのくちばし、
       数字は腹の上に（薄い光の輪郭で地から浮かせる） */
    b='<ellipse cx="30" cy="45" rx="16.5" ry="12" fill="#ffc61a"/>'+
      '<ellipse cx="14.6" cy="44" rx="3.4" ry="7" fill="#f5b915"/>'+
      '<ellipse cx="45.4" cy="44" rx="3.4" ry="7" fill="#f5b915"/>'+
      '<circle cx="30" cy="21" r="13.5" fill="#ffc61a"/>'+
      '<ellipse cx="23.8" cy="13.8" rx="4.6" ry="3" fill="#ffd94d" opacity=".85" transform="rotate(-18 23.8 13.8)"/>'+
      '<ellipse cx="24.3" cy="19.5" rx="2.9" ry="3.6" fill="#26221e"/>'+
      '<ellipse cx="35.7" cy="19.5" rx="2.9" ry="3.6" fill="#26221e"/>'+
      '<circle cx="25.2" cy="17.7" r="1.1" fill="#fff"/><circle cx="36.6" cy="17.7" r="1.1" fill="#fff"/>'+
      '<ellipse cx="30" cy="27.3" rx="7.2" ry="4.4" fill="#f58a1d"/>'+
      '<ellipse cx="30" cy="30.3" rx="5" ry="2.2" fill="#f9a83e"/>'+
      '<path d="M23.2 27.2 Q30 30.2 36.8 27.2" stroke="#d96f06" stroke-width="1.2" fill="none"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,43.5,29,25,"#4d2400",
        "stroke:rgba(255,248,214,.95);stroke-width:3.4;paint-order:stroke;stroke-linejoin:round;");
  }else if(skinId==="matryoshka"){
    /* マトリョーシカの表: 赤いスカーフと花柄、正面の顔。
       数字は腹の上にクリーム色の楕円プレートを敷き、濃赤茶で
       大きく描く（花柄や地の赤に埋もれて読めなかったため） */
    var sil='M30 3.5 C38 3.5 42.5 9.5 42.5 17 C42.5 20.5 43.8 23.5 45.3 28 C48 36.5 47.5 48 43.5 54.5 C42 56.8 39 57.5 30 57.5 C21 57.5 18 56.8 16.5 54.5 C12.5 48 12 36.5 14.7 28 C16.2 23.5 17.5 20.5 17.5 17 C17.5 9.5 22 3.5 30 3.5 Z';
    b='<path d="'+sil+'" fill="#c0271b" stroke="#7c150d" stroke-width="1.4"/>'+
      '<g fill="#fff"><circle cx="21.5" cy="7.6" r="1.6"/><circle cx="38.5" cy="7.6" r="1.6"/><circle cx="30" cy="5" r="1.6"/></g>'+
      '<g fill="#f2b01e"><circle cx="21.5" cy="7.6" r=".8"/><circle cx="38.5" cy="7.6" r=".8"/><circle cx="30" cy="5" r=".8"/></g>'+
      '<circle cx="30" cy="18.5" r="9" fill="#ffe3c2"/>'+
      '<path d="M21.5 16.8 C22 10.8 25.5 8.2 30 8.2 C34.5 8.2 38 10.8 38.5 16.8 C35 13 25 13 21.5 16.8 Z" fill="#7a4a26"/>'+
      '<path d="M24.6 16.4 q1.7 -1.4 3.4 -.4 M32 16 q1.7 -1 3.4 .4" stroke="#5d3a1e" stroke-width=".9" fill="none"/>'+
      '<circle cx="26.3" cy="19.2" r="1.3" fill="#33231a"/><circle cx="33.7" cy="19.2" r="1.3" fill="#33231a"/>'+
      '<circle cx="23.9" cy="22.4" r="2" fill="#f2a08c" opacity=".8"/><circle cx="36.1" cy="22.4" r="2" fill="#f2a08c" opacity=".8"/>'+
      '<path d="M27.8 23.9 Q30 25.5 32.2 23.9" stroke="#b3543f" stroke-width="1.3" fill="none" stroke-linecap="round"/>'+
      '<circle cx="21" cy="33" r="3.4" fill="#e5566b"/><circle cx="21" cy="33" r="1.8" fill="#c22a44"/>'+
      '<circle cx="39" cy="33" r="3.4" fill="#e5566b"/><circle cx="39" cy="33" r="1.8" fill="#c22a44"/>'+
      '<ellipse cx="17" cy="36.5" rx="2.4" ry="1.5" fill="#3d7a37" transform="rotate(-30 17 36.5)"/>'+
      '<ellipse cx="43" cy="36.5" rx="2.4" ry="1.5" fill="#3d7a37" transform="rotate(30 43 36.5)"/>'+
      '<circle cx="30" cy="30.5" r="3" fill="#a31d12" stroke="#7c150d" stroke-width="1"/>'+
      '<g fill="#fff"><circle cx="21" cy="49.5" r="1.7"/><circle cx="39.5" cy="51" r="1.7"/></g>'+
      '<g fill="#f2b01e"><circle cx="21" cy="49.5" r=".85"/><circle cx="39.5" cy="51" r=".85"/></g>'+
      '<path d="M16.8 50.5 Q30 56.5 43.2 50.5" stroke="#f7e3b0" stroke-width="2" fill="none" opacity=".9"/>';
    if(label!==null&&label!==undefined)
      b+='<ellipse class="skin-plate" cx="30" cy="42.5" rx="16" ry="13" fill="#f7e8c3" stroke="#7c150d"/>'+
        skinNum(label,30,42.5,25,22,"#7c150d");
  }else if(skinId==="samovar"){
    /* サモワールの表: コインの地は付けず、サモワールそのものの
       正面姿だけを左に描く（丸い胴体、上に蓋と煙突、左右に
       取っ手、下部中央に蛇口、脚）。数字は右そばに置いた
       ティーカップの紅茶の表面に、遠近で少し潰した白い
       文字で1つだけ描く（プレートは敷かない） */
    b=
      /* 煙突と蓋 */
      '<circle cx="20" cy="4.6" r="1.6" fill="#e3b354" stroke="#8a5a10" stroke-width=".9"/>'+
      '<rect x="18.4" y="5.4" width="3.2" height="4.8" rx="1" fill="#c08c2a" stroke="#8a5a10" stroke-width=".9"/>'+
      '<path d="M13.4 14.6 L26.6 14.6 L24.6 10.9 L15.4 10.9 Z" fill="#e3b354" stroke="#8a5a10" stroke-width="1" stroke-linejoin="round"/>'+
      '<ellipse cx="18" cy="12.3" rx="3.2" ry="1" fill="#f7dc96" opacity=".6"/>'+
      /* 取っ手（左右）: 外側の輪と付け根の丸 */
      '<path d="M11.5 23.5 C7.4 23.9 6.2 27.2 6.9 30 C7.4 32.3 9.3 33.5 11.4 33.2" fill="none" stroke="#8a5a10" stroke-width="2.3" stroke-linecap="round"/>'+
      '<path d="M11.5 23.5 C7.4 23.9 6.2 27.2 6.9 30 C7.4 32.3 9.3 33.5 11.4 33.2" fill="none" stroke="#e3b354" stroke-width="1.15" stroke-linecap="round"/>'+
      '<path d="M28.5 23.5 C32.6 23.9 33.8 27.2 33.1 30 C32.6 32.3 30.7 33.5 28.6 33.2" fill="none" stroke="#8a5a10" stroke-width="2.3" stroke-linecap="round"/>'+
      '<path d="M28.5 23.5 C32.6 23.9 33.8 27.2 33.1 30 C32.6 32.3 30.7 33.5 28.6 33.2" fill="none" stroke="#e3b354" stroke-width="1.15" stroke-linecap="round"/>'+
      /* 胴体 */
      '<path d="M15.4 14.6 C12.4 18.7 10.4 23.2 10.4 28.9 C10.4 36.3 13.3 42 16.8 45 L23.2 45 C26.7 42 29.6 36.3 29.6 28.9 C29.6 23.2 27.6 18.7 24.6 14.6 Z" fill="#d9a441" stroke="#8a5a10" stroke-width="1.2"/>'+
      '<path d="M12.3 21.4 Q20 24 27.7 21.4" stroke="#b57e10" stroke-width="1" fill="none" opacity=".75"/>'+
      '<ellipse cx="15.4" cy="26.2" rx="2.3" ry="6.6" fill="#f7dc96" opacity=".5" transform="rotate(-8 15.4 26.2)"/>'+
      '<circle cx="11.3" cy="23.7" r="1.15" fill="#e3b354" stroke="#8a5a10" stroke-width=".8"/>'+
      '<circle cx="28.7" cy="23.7" r="1.15" fill="#e3b354" stroke="#8a5a10" stroke-width=".8"/>'+
      /* 蛇口（胴体下部中央）: ハンドルの横棒と注ぎ口 */
      '<path d="M17.6 35.6 h4.8" stroke="#8a5a10" stroke-width="1.6" stroke-linecap="round"/>'+
      '<circle cx="17.4" cy="35.6" r=".9" fill="#e3b354" stroke="#8a5a10" stroke-width=".7"/>'+
      '<circle cx="22.6" cy="35.6" r=".9" fill="#e3b354" stroke="#8a5a10" stroke-width=".7"/>'+
      '<path d="M20 35.6 v2" stroke="#8a5a10" stroke-width="1.5"/>'+
      '<circle cx="20" cy="38.6" r="1.8" fill="#c08c2a" stroke="#8a5a10" stroke-width=".9"/>'+
      '<path d="M18.9 40.1 L19.3 43.6 L20.7 43.6 L21.1 40.1 Z" fill="#c08c2a" stroke="#8a5a10" stroke-width=".8" stroke-linejoin="round"/>'+
      /* 脚と受け台 */
      '<path d="M16.6 45 l-.8 3.4 h3 l-.5 -3.4 Z" fill="#c08c2a" stroke="#8a5a10" stroke-width=".9" stroke-linejoin="round"/>'+
      '<path d="M23.4 45 l-.8 3.4 h3 l-.5 -3.4 Z" fill="#c08c2a" stroke="#8a5a10" stroke-width=".9" stroke-linejoin="round"/>'+
      '<path d="M12.5 50.2 h15" stroke="#caa050" stroke-width="1.6" stroke-linecap="round"/>'+
      /* ティーカップ（右そば）: 受け皿・白いカップ・取っ手。
         紅茶の表面は濃い茶の楕円で、数字はその上に描く */
      '<ellipse cx="46" cy="52.6" rx="11.5" ry="2.8" fill="#f3ead2" stroke="#b09a72" stroke-width="1"/>'+
      '<path d="M56.3 42.6 C59 43.1 59 47.2 56.1 48.1" fill="none" stroke="#a08c5a" stroke-width="1.7" stroke-linecap="round"/>'+
      '<path d="M35.5 40.2 L56.5 40.2 C56.5 46.4 52.6 50.6 46 50.6 C39.4 50.6 35.5 46.4 35.5 40.2 Z" fill="#fdfaf2" stroke="#a08c5a" stroke-width="1.1" stroke-linejoin="round"/>'+
      '<ellipse cx="46" cy="40.2" rx="10.5" ry="3.6" fill="#7a3d10" stroke="#5d2c08" stroke-width="1"/>'+
      '<ellipse cx="41.8" cy="39" rx="2.8" ry=".95" fill="#a05e1e" opacity=".6"/>';
    if(label!==null&&label!==undefined)
      b+='<g transform="translate(46 40.2) scale(1 .62) translate(-46 -40.2)">'+
        skinNum(label,46,40.2,19,16,"#ffffff")+"</g>";
  }else if(skinId==="ice"){
    /* 氷の結晶の頭（表）: 淡い水色の氷の円い面に雪の結晶模様。
       数字の下にプレートは敷かず、背後の氷だけを白く曇らせ、
       数字自体に淡い縁取りと影を付けて読めるようにする */
    b='<circle cx="30" cy="30" r="28.5" fill="#d3edf7"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#8fc3d9" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="24.8" fill="none" stroke="#aedcf0" stroke-width="1.2"/>'+
      '<ellipse cx="21" cy="17" rx="10" ry="4.6" fill="#ffffff" opacity=".5" transform="rotate(-28 21 17)"/>'+
      snowflakeArt(30,30,20.5,"#8fc6de",1.7)+
      '<circle cx="11" cy="44" r="1.3" fill="#ffffff"/>'+
      '<circle cx="49" cy="15" r="1.3" fill="#ffffff"/>'+
      '<circle cx="47" cy="47" r="1" fill="#ffffff"/>';
    if(label!==null&&label!==undefined)
      b+=iceNum(label,30,30.5,28,24);
  }else{ /* coin */
    /* 金貨の表: 粒の縁取りと内側の輪、彫ったような数字 */
    b='<circle cx="30" cy="30" r="28.5" fill="#f2b01e"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b57e10" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="24.8" fill="none" stroke="#d99a12" stroke-width="2.6" stroke-dasharray="0.1 5.09" stroke-linecap="round"/>'+
      '<circle cx="30" cy="30" r="20.5" fill="#f6c445" stroke="#c07f0a" stroke-width="1.2"/>'+
      '<ellipse cx="22" cy="19" rx="10" ry="4.6" fill="#ffd95e" opacity=".5" transform="rotate(-28 22 19)"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,30.5,30,26,"#3d2700");
  }
  return b;
}
function skinBackArt(skinId,label){
  var b="";
  if(skinId==="wood"){
    /* 木の樽の底: 横に流れる木目と、中央の輪に葉の彫り */
    var wbgId="wbg"+(++kegTexSeq);
    b='<circle cx="30" cy="30" r="28.5" fill="#d99a55"/>'+
      /* 木目の線は円の端から端まで引く都合で両端が円の外に
         出るため、底面の円で切り取って輪郭の内側に収める
         （めくりアニメーションで裏面が見える間も同じ） */
      '<defs><clipPath id="'+wbgId+'"><circle cx="30" cy="30" r="28.5"/></clipPath></defs>'+
      '<g clip-path="url(#'+wbgId+')">'+
      '<path d="M3 19 Q18 14 32 18.5 T57 17 M2.5 41 Q16 46 30 42 T57.5 43 M6 52 Q20 48 34 51.5 T54 51" stroke="#c07f3e" stroke-width="1.2" fill="none" opacity=".8"/></g>'+
      '<circle cx="30" cy="30" r="24.5" fill="none" stroke="#b57e3e" stroke-width="1.2"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#a96f33" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="11" fill="#e2aa63" stroke="#a96f33" stroke-width="1.4"/>'+
      '<path d="M30 21.5 C35.5 25 35.5 32.5 30 38.5 C24.5 32.5 24.5 25 30 21.5 Z" fill="none" stroke="#a96f33" stroke-width="1.5"/>'+
      '<path d="M30 37.5 C30 31.5 31.5 26.5 34.5 23.5" stroke="#a96f33" stroke-width="1.3" fill="none"/>';
    if(label!==null&&label!==undefined)
      b+='<circle class="skin-plate" cx="30" cy="30" r="15" fill="#f7e8c3" stroke="#8a5a1e"/>'+
        skinNum(label,30,29.5,27,22,"#54330d");
  }else if(skinId==="taiko"){
    /* 太鼓の底: 白い面に赤い輪、点目＋小さな弧の口の落書き顔 */
    b='<circle cx="30" cy="30" r="28.5" fill="#d92b1f"/>'+
      '<circle cx="30" cy="30" r="23.5" fill="#fdf6ea"/>'+
      '<circle cx="24" cy="26.5" r="1.8" fill="#33302c"/>'+
      '<circle cx="36" cy="26.5" r="1.8" fill="#33302c"/>'+
      '<path d="M24.5 33.5 Q30 37.2 35.5 33.5" stroke="#33302c" stroke-width="1.7" fill="none" stroke-linecap="round"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,30,31,26,"#8f0e04");
  }else if(skinId==="seagull"){
    /* かもめの底: 白い面の下半分に殴り描きの波線 */
    b='<circle cx="30" cy="30" r="28.5" fill="#fbfaf5"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b3aa99" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="25.5" fill="none" stroke="#ddd6c4" stroke-width="1"/>'+
      '<path d="M9.5 39.5 C19 34.5 29 42.5 50 35.5 M13.5 46.5 C23 42.5 33 48.5 48 43.5" stroke="#8f8a7c" stroke-width="1.6" fill="none" stroke-linecap="round"/>'+
      '<path d="M21.5 52.5 l7.5 -4 l-5.5 4.2 l9.5 -3" stroke="#8f8a7c" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,26,29,25,"#1f1c18");
  }else if(skinId==="duck"){
    /* アヒルの裏: 後ろ頭と体、尾の膨らみと翼の線 */
    b='<ellipse cx="30" cy="45" rx="16.5" ry="12" fill="#ffc61a"/>'+
      '<circle cx="30" cy="21" r="13.5" fill="#ffc61a"/>'+
      '<ellipse cx="23.8" cy="13.8" rx="4.6" ry="3" fill="#ffd94d" opacity=".85" transform="rotate(-18 23.8 13.8)"/>'+
      '<path d="M15.8 40.5 Q20 46 17.2 52.5 M44.2 40.5 Q40 46 42.8 52.5" stroke="#e0a40c" stroke-width="1.6" fill="none" stroke-linecap="round"/>'+
      '<path d="M23.5 55.5 Q30 49.5 36.5 55.5 Q30 58.5 23.5 55.5 Z" fill="#f5b915"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,43.5,29,25,"#4d2400",
        "stroke:rgba(255,248,214,.95);stroke-width:3.4;paint-order:stroke;stroke-linejoin:round;");
  }else if(skinId==="matryoshka"){
    /* マトリョーシカの裏: 大きなリボン結びと白い野花、
       下端にクリーム色の波帯 */
    var sil2='M30 3.5 C38 3.5 42.5 9.5 42.5 17 C42.5 20.5 43.8 23.5 45.3 28 C48 36.5 47.5 48 43.5 54.5 C42 56.8 39 57.5 30 57.5 C21 57.5 18 56.8 16.5 54.5 C12.5 48 12 36.5 14.7 28 C16.2 23.5 17.5 20.5 17.5 17 C17.5 9.5 22 3.5 30 3.5 Z';
    var daisy=function(cx,cy,r){
      var p="";
      for(var i=0;i<5;i++){
        var a=-Math.PI/2+i*2*Math.PI/5;
        p+='<circle cx="'+(cx+r*Math.cos(a)).toFixed(1)+'" cy="'+(cy+r*Math.sin(a)).toFixed(1)+'" r="'+(r*0.62).toFixed(1)+'" fill="#fff"/>';
      }
      return p+'<circle cx="'+cx+'" cy="'+cy+'" r="'+(r*0.45).toFixed(1)+'" fill="#f2b01e"/>';
    };
    b='<path d="'+sil2+'" fill="#c0271b" stroke="#7c150d" stroke-width="1.4"/>'+
      '<path d="M29 12.5 C21.5 4 12.5 5.8 13.2 11.8 C13.8 17.3 22 18.2 29 14.5 Z" fill="#d8341f" stroke="#7c150d" stroke-width="1.2"/>'+
      '<path d="M31 12.5 C38.5 4 47.5 5.8 46.8 11.8 C46.2 17.3 38 18.2 31 14.5 Z" fill="#d8341f" stroke="#7c150d" stroke-width="1.2"/>'+
      '<path d="M27.5 15.5 L24.8 24.5 L29.5 20.8 L31.8 25.2 L31 15.5 Z" fill="#d8341f" stroke="#7c150d" stroke-width="1"/>'+
      '<circle cx="30" cy="13.8" r="3.6" fill="#e0452a" stroke="#7c150d" stroke-width="1.2"/>'+
      daisy(30,35,4.6)+daisy(19.5,43,3.4)+daisy(40.5,43,3.4)+daisy(30,46.5,2.8)+
      '<ellipse cx="24" cy="39.5" rx="2.6" ry="1.5" fill="#3d7a37" transform="rotate(-28 24 39.5)"/>'+
      '<ellipse cx="36" cy="39.5" rx="2.6" ry="1.5" fill="#3d7a37" transform="rotate(28 36 39.5)"/>'+
      '<path d="M15.5 48.5 Q19.5 52.8 23.5 48.8 Q27.5 52.8 31.5 48.8 Q35.5 52.8 39.5 48.8 Q43 52.3 44.8 49.8 L44.3 53.8 C38 57 22 57 15.7 53.8 Z" fill="#f7e3b0"/>';
    if(label!==null&&label!==undefined)
      b+='<ellipse class="skin-plate" cx="30" cy="36" rx="16" ry="13" fill="#f7e8c3" stroke="#7c150d"/>'+
        skinNum(label,30,36,25,22,"#7c150d");
  }else if(skinId==="samovar"){
    /* サモワールの裏: 後ろ姿。コインの地は付けず、本体だけを
       左に描く（煙突の左右から立ちのぼる湯気の渦、蛇口のない
       胴体に彫りの帯2本、取っ手と脚）。数字は表と同じく右そばの
       ティーカップの紅茶の表面に1つだけ描く */
    b=
      /* 湯気の渦（左右） */
      '<path d="M11.3 13.8 C8.6 13.4 7.7 11.3 8.6 9.5 C9.4 7.9 11.7 7.6 12.8 9 C13.7 10.2 12.9 11.8 11.4 11.7" fill="none" stroke="#caa050" stroke-width="1.4" stroke-linecap="round" opacity=".85"/>'+
      '<path d="M28.7 13.8 C31.4 13.4 32.3 11.3 31.4 9.5 C30.6 7.9 28.3 7.6 27.2 9 C26.3 10.2 27.1 11.8 28.6 11.7" fill="none" stroke="#caa050" stroke-width="1.4" stroke-linecap="round" opacity=".85"/>'+
      /* 煙突と蓋 */
      '<circle cx="20" cy="4.6" r="1.6" fill="#c9973a" stroke="#7c5200" stroke-width=".9"/>'+
      '<rect x="18.4" y="5.4" width="3.2" height="4.8" rx="1" fill="#b57e10" stroke="#7c5200" stroke-width=".9"/>'+
      '<path d="M13.4 14.6 L26.6 14.6 L24.6 10.9 L15.4 10.9 Z" fill="#c9973a" stroke="#7c5200" stroke-width="1" stroke-linejoin="round"/>'+
      /* 取っ手（後ろから見た輪） */
      '<path d="M11.5 23.5 C7.4 23.9 6.2 27.2 6.9 30 C7.4 32.3 9.3 33.5 11.4 33.2" fill="none" stroke="#7c5200" stroke-width="2.1" stroke-linecap="round"/>'+
      '<path d="M28.5 23.5 C32.6 23.9 33.8 27.2 33.1 30 C32.6 32.3 30.7 33.5 28.6 33.2" fill="none" stroke="#7c5200" stroke-width="2.1" stroke-linecap="round"/>'+
      /* 胴体（蛇口なし、彫りの帯2本） */
      '<path d="M15.4 14.6 C12.4 18.7 10.4 23.2 10.4 28.9 C10.4 36.3 13.3 42 16.8 45 L23.2 45 C26.7 42 29.6 36.3 29.6 28.9 C29.6 23.2 27.6 18.7 24.6 14.6 Z" fill="#c08c2a" stroke="#7c5200" stroke-width="1.2"/>'+
      '<path d="M12.3 21.4 Q20 24 27.7 21.4" stroke="#96690c" stroke-width="1.1" fill="none"/>'+
      '<path d="M12.1 36.8 Q20 39.4 27.9 36.8" stroke="#96690c" stroke-width="1.1" fill="none"/>'+
      '<ellipse cx="15.4" cy="26.7" rx="2.2" ry="6.2" fill="#e8bc62" opacity=".45" transform="rotate(-8 15.4 26.7)"/>'+
      /* 脚と受け台 */
      '<path d="M16.6 45 l-.8 3.4 h3 l-.5 -3.4 Z" fill="#b57e10" stroke="#7c5200" stroke-width=".9" stroke-linejoin="round"/>'+
      '<path d="M23.4 45 l-.8 3.4 h3 l-.5 -3.4 Z" fill="#b57e10" stroke="#7c5200" stroke-width=".9" stroke-linejoin="round"/>'+
      '<path d="M12.5 50.2 h15" stroke="#caa050" stroke-width="1.6" stroke-linecap="round"/>'+
      /* ティーカップ（右そば）: 表と同じカップと紅茶 */
      '<ellipse cx="46" cy="52.6" rx="11.5" ry="2.8" fill="#e9dfc6" stroke="#a08c5a" stroke-width="1"/>'+
      '<path d="M56.3 42.6 C59 43.1 59 47.2 56.1 48.1" fill="none" stroke="#8a7440" stroke-width="1.7" stroke-linecap="round"/>'+
      '<path d="M35.5 40.2 L56.5 40.2 C56.5 46.4 52.6 50.6 46 50.6 C39.4 50.6 35.5 46.4 35.5 40.2 Z" fill="#f3eee0" stroke="#8a7440" stroke-width="1.1" stroke-linejoin="round"/>'+
      '<ellipse cx="46" cy="40.2" rx="10.5" ry="3.6" fill="#6e350d" stroke="#522706" stroke-width="1"/>';
    if(label!==null&&label!==undefined)
      b+='<g transform="translate(46 40.2) scale(1 .62) translate(-46 -40.2)">'+
        skinNum(label,46,40.2,19,16,"#ffffff")+"</g>";
  }else if(skinId==="ice"){
    /* 氷の結晶の底（裏）: 結晶模様のみの円い面。
       大きい結晶1つと、隅に小さい結晶を2つ */
    b='<circle cx="30" cy="30" r="28.5" fill="#c2e5f2"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#7fb3cc" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="24.8" fill="none" stroke="#9fd0e6" stroke-width="1.2"/>'+
      snowflakeArt(30,30,19,"#ffffff",1.9)+
      snowflakeArt(12.5,13.5,5.5,"#eaf7fc",1.1)+
      snowflakeArt(47.5,46.5,5.5,"#eaf7fc",1.1);
    if(label!==null&&label!==undefined)
      b+=iceNum(label,30,30.5,28,24);
  }else{ /* coin */
    /* 金貨の底: 二重の輪と中央の星 */
    b='<circle cx="30" cy="30" r="28.5" fill="#f2b01e"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b57e10" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="23.5" fill="none" stroke="#d99a12" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="18.5" fill="#f6c445" stroke="#d99a12" stroke-width="1.2"/>'+
      '<polygon points="30,22.2 32,27.7 37.9,27.9 33.2,31.5 34.9,37.2 30,33.9 25.1,37.2 26.8,31.5 22.1,27.9 28,27.7" fill="#e8a812" stroke="#b57e10" stroke-width="1" stroke-linejoin="round"/>';
    if(label!==null&&label!==undefined)
      b+='<circle class="skin-plate" cx="30" cy="30" r="15" fill="#f6c445" stroke="#b57e10"/>'+
        skinNum(label,30,30.5,27,22,"#3d2700");
  }
  return b;
}
/* バトル中の駒フェイス（表）: 対戦・抽選・ドラフトなど実際の駒を
   小さく出す場面では、スキンの形そのままだと数字が小さく読めない
   ため、全スキンを丸い駒フェイスに統一し、スキンの色とモチーフを
   その上に載せて、数字を中央に大きく描く。ショップ見本やホームの
   飾りなど、バトル以外は通常の形（skinFrontArt）のまま */
function skinBattleFrontArt(skinId,label){
  var b="";
  if(skinId==="wood"){
    b='<circle cx="30" cy="30" r="28.5" fill="#8a5426"/>'+
      '<circle cx="30" cy="30" r="23.5" fill="#eebd7f"/>'+
      '<circle cx="30" cy="30" r="20.5" fill="none" stroke="#d99e57" stroke-width="1.1" stroke-dasharray="21.47 21.47" opacity=".85"/>'+
      '<circle cx="30" cy="30" r="20.5" fill="none" stroke="#d99e57" stroke-width="1.1" stroke-dasharray="10.74 10.74" stroke-dashoffset="5.37" opacity=".7"/>'+
      '<path d="M7.5 24 Q14 20 20 22.5 M40 38 Q47 40 52.5 36" stroke="#d99e57" stroke-width="1.1" fill="none" opacity=".8"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#5f3a16" stroke-width="1.6"/>';
    if(label!==null&&label!==undefined)
      b+='<circle class="skin-plate" cx="30" cy="29.5" r="17.5" fill="#f7e8c3" stroke="#8a5a1e"/>'+
        skinNum(label,30,29.5,29,24,"#54330d");
  }else if(skinId==="taiko"){
    b='<circle cx="30" cy="30" r="28.5" fill="#d92b1f"/>'+
      '<circle cx="30" cy="30" r="25.2" fill="none" stroke="#a3160d" stroke-width="2.4" stroke-dasharray="2.2 4.4"/>'+
      '<circle cx="30" cy="30" r="22" fill="#fdf6ea"/>'+
      '<circle cx="30" cy="30" r="22" fill="none" stroke="#e8d9bd" stroke-width="1"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,30,34,29,"#8f0e04");
  }else if(skinId==="seagull"){
    b='<circle cx="30" cy="30" r="28.5" fill="#fbfaf5"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b3aa99" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="25.5" fill="none" stroke="#ddd6c4" stroke-width="1"/>'+
      '<path d="M20.5 20.5 C19 12 24 6.3 31 5.8 C38 6.3 42.5 12 41.2 19.5" stroke="#2b2723" stroke-width="1.7" fill="none" stroke-linecap="round"/>'+
      '<path d="M21.8 21 C21.2 15.8 23 11 27 8.6 M39.8 20.2 C40.3 15.2 38.3 10.8 34.8 8.4 M19.6 22.5 l-1.8 3.2 M41.6 21.2 l2 2.9" stroke="#2b2723" stroke-width="1.4" fill="none" stroke-linecap="round"/>'+
      '<circle cx="25.6" cy="17.6" r="1.8" fill="#26221e"/>'+
      '<circle cx="35" cy="17.6" r="1.8" fill="#26221e"/>'+
      '<path d="M30.4 19.6 L36.8 25.6 L24.8 26 Z" fill="#f08c1a" stroke="#c96a06" stroke-width="1" stroke-linejoin="round"/>'+
      '<path d="M25.6 24.4 L36.2 24.2" stroke="#c96a06" stroke-width="1"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,42,31,26,"#2e2a26");
  }else if(skinId==="duck"){
    /* 正面から見たラバーダック: 水色の丸い面に正面の頭と体。
       数字は腹の上に大きく */
    b='<circle cx="30" cy="30" r="28.5" fill="#bfe6f2"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#7fb8cc" stroke-width="1.6"/>'+
      '<path d="M8 49.5 Q15 46.5 22 49.5 M38 49.5 Q45 46.5 52 49.5" stroke="#ffffff" stroke-width="1.6" fill="none" opacity=".75" stroke-linecap="round"/>'+
      '<ellipse cx="30" cy="41" rx="17" ry="12.5" fill="#ffc61a"/>'+
      '<ellipse cx="13.2" cy="40" rx="3.2" ry="6.5" fill="#f5b915" transform="rotate(10 13.2 40)"/>'+
      '<ellipse cx="46.8" cy="40" rx="3.2" ry="6.5" fill="#f5b915" transform="rotate(-10 46.8 40)"/>'+
      '<ellipse cx="30" cy="43" rx="12.5" ry="8.5" fill="#ffd94d" opacity=".65"/>'+
      '<circle cx="30" cy="20.5" r="12" fill="#ffc61a"/>'+
      '<ellipse cx="24" cy="13" rx="4.6" ry="3" fill="#ffd94d" opacity=".85" transform="rotate(-18 24 13)"/>'+
      '<ellipse cx="24.3" cy="18.7" rx="2.9" ry="3.6" fill="#26221e"/>'+
      '<ellipse cx="35.7" cy="18.7" rx="2.9" ry="3.6" fill="#26221e"/>'+
      '<circle cx="25.2" cy="16.9" r="1.1" fill="#fff"/><circle cx="36.6" cy="16.9" r="1.1" fill="#fff"/>'+
      '<ellipse cx="30" cy="26.5" rx="7.2" ry="4.4" fill="#f58a1d"/>'+
      '<ellipse cx="30" cy="29.5" rx="5" ry="2.2" fill="#f9a83e"/>'+
      '<path d="M23.2 26.4 Q30 29.4 36.8 26.4" stroke="#d96f06" stroke-width="1.2" fill="none"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,43,33,27,"#4d2400",
        "stroke:rgba(255,248,214,.95);stroke-width:3.8;paint-order:stroke;stroke-linejoin:round;");
  }else if(skinId==="matryoshka"){
    /* 顔のアップ: 赤いスカーフ（小花模様）を縁に、顔いっぱいの
       肌色の円。前髪とほっぺは描くが目・口は描かず、その位置
       （顔の中央）に数字を大きく置く */
    b='<circle cx="30" cy="30" r="28.5" fill="#c0271b"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#7c150d" stroke-width="1.6"/>'+
      '<g fill="#fff"><circle cx="30" cy="5.2" r="1.7"/><circle cx="51.5" cy="17.6" r="1.7"/><circle cx="51.5" cy="42.4" r="1.7"/><circle cx="30" cy="54.8" r="1.7"/><circle cx="8.5" cy="42.4" r="1.7"/><circle cx="8.5" cy="17.6" r="1.7"/></g>'+
      '<g fill="#f2b01e"><circle cx="30" cy="5.2" r=".85"/><circle cx="51.5" cy="17.6" r=".85"/><circle cx="51.5" cy="42.4" r=".85"/><circle cx="30" cy="54.8" r=".85"/><circle cx="8.5" cy="42.4" r=".85"/><circle cx="8.5" cy="17.6" r=".85"/></g>'+
      '<circle cx="30" cy="31" r="21.5" fill="#ffe9d2"/>'+
      '<circle cx="30" cy="31" r="21.5" fill="none" stroke="#e3b98c" stroke-width="1.2"/>'+
      '<path d="M10.5 26 Q12 12.5 30 11 Q48 12.5 49.5 26 Q41 19.5 30 20.5 Q19 19.5 10.5 26 Z" fill="#8a5426"/>'+
      '<circle cx="16.5" cy="43" r="3.2" fill="#f2a18f" opacity=".55"/>'+
      '<circle cx="43.5" cy="43" r="3.2" fill="#f2a18f" opacity=".55"/>'+
      '<path d="M30 52.5 L25.5 49.8 L25.8 55.2 Z M30 52.5 L34.5 49.8 L34.2 55.2 Z" fill="#e0452a" stroke="#7c150d" stroke-width=".8" stroke-linejoin="round"/>'+
      '<circle cx="30" cy="52.5" r="1.8" fill="#e0452a" stroke="#7c150d" stroke-width=".8"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,32,34,29,"#7c150d");
  }else if(skinId==="samovar"){
    /* 真上から見たティーカップ: 受け皿の上にカップの縁と取っ手、
       紅茶の表面そのものが丸い駒になり、数字は紅茶の中に大きく */
    b='<circle cx="30" cy="30" r="28.5" fill="#f7f1e1"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b09a72" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="25" fill="none" stroke="#d9c9a3" stroke-width="1.2"/>'+
      '<path d="M51.3 24.6 C54.9 27.2 54.9 32.8 51.3 35.4" fill="none" stroke="#b09a72" stroke-width="2.2" stroke-linecap="round"/>'+
      '<circle cx="30" cy="30" r="21.5" fill="#fdfaf2" stroke="#a08c5a" stroke-width="1.4"/>'+
      '<circle cx="30" cy="30" r="18" fill="#7a3d10"/>'+
      '<ellipse cx="24" cy="23.5" rx="6.5" ry="3.4" fill="#a05e1e" opacity=".55" transform="rotate(-24 24 23.5)"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,30,30,25,"#ffffff");
  }else if(skinId==="ice"){
    /* 氷もバトルでは丸い氷の面にし、数字はプレートなし
       （背後の曇り＋縁取りと影）で大きく描く */
    b='<circle cx="30" cy="30" r="28.5" fill="#d3edf7"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#8fc3d9" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="24.8" fill="none" stroke="#aedcf0" stroke-width="1.2"/>'+
      '<ellipse cx="21" cy="17" rx="10" ry="4.6" fill="#ffffff" opacity=".5" transform="rotate(-28 21 17)"/>'+
      snowflakeArt(30,30,20.5,"#8fc6de",1.7)+
      '<circle cx="11" cy="44" r="1.3" fill="#ffffff"/>'+
      '<circle cx="49" cy="15" r="1.3" fill="#ffffff"/>'+
      '<circle cx="47" cy="47" r="1" fill="#ffffff"/>';
    if(label!==null&&label!==undefined)
      b+=iceNum(label,30,30.5,30,25);
  }else{ /* coin */
    b='<circle cx="30" cy="30" r="28.5" fill="#f2b01e"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b57e10" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="24.8" fill="none" stroke="#d99a12" stroke-width="2.6" stroke-dasharray="0.1 5.09" stroke-linecap="round"/>'+
      '<circle cx="30" cy="30" r="20.5" fill="#f6c445" stroke="#c07f0a" stroke-width="1.2"/>'+
      '<ellipse cx="22" cy="19" rx="10" ry="4.6" fill="#ffd95e" opacity=".5" transform="rotate(-28 22 19)"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,30.5,30,26,"#3d2700");
  }
  return b;
}
/* バトル中の駒フェイス（裏）: 未抽選の「？」やめくり裏面用。
   表と同じ丸いフェイスで、モチーフは裏側のものにし、
   記号・数字は中央に大きく描く */
function skinBattleBackArt(skinId,label){
  var b="";
  if(skinId==="wood"){
    var wbgId="wbb"+(++kegTexSeq);
    b='<circle cx="30" cy="30" r="28.5" fill="#d99a55"/>'+
      '<defs><clipPath id="'+wbgId+'"><circle cx="30" cy="30" r="28.5"/></clipPath></defs>'+
      '<g clip-path="url(#'+wbgId+')">'+
      '<path d="M3 19 Q18 14 32 18.5 T57 17 M2.5 41 Q16 46 30 42 T57.5 43 M6 52 Q20 48 34 51.5 T54 51" stroke="#c07f3e" stroke-width="1.2" fill="none" opacity=".8"/></g>'+
      '<circle cx="30" cy="30" r="24.5" fill="none" stroke="#b57e3e" stroke-width="1.2"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#a96f33" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="11" fill="#e2aa63" stroke="#a96f33" stroke-width="1.4"/>'+
      '<path d="M30 21.5 C35.5 25 35.5 32.5 30 38.5 C24.5 32.5 24.5 25 30 21.5 Z" fill="none" stroke="#a96f33" stroke-width="1.5"/>'+
      '<path d="M30 37.5 C30 31.5 31.5 26.5 34.5 23.5" stroke="#a96f33" stroke-width="1.3" fill="none"/>';
    if(label!==null&&label!==undefined)
      b+='<circle class="skin-plate" cx="30" cy="30" r="15" fill="#f7e8c3" stroke="#8a5a1e"/>'+
        skinNum(label,30,29.5,27,22,"#54330d");
  }else if(skinId==="taiko"){
    b='<circle cx="30" cy="30" r="28.5" fill="#d92b1f"/>'+
      '<circle cx="30" cy="30" r="23.5" fill="#fdf6ea"/>'+
      '<circle cx="24" cy="26.5" r="1.8" fill="#33302c"/>'+
      '<circle cx="36" cy="26.5" r="1.8" fill="#33302c"/>'+
      '<path d="M24.5 33.5 Q30 37.2 35.5 33.5" stroke="#33302c" stroke-width="1.7" fill="none" stroke-linecap="round"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,30,34,29,"#8f0e04");
  }else if(skinId==="seagull"){
    b='<circle cx="30" cy="30" r="28.5" fill="#fbfaf5"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b3aa99" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="25.5" fill="none" stroke="#ddd6c4" stroke-width="1"/>'+
      '<path d="M9.5 39.5 C19 34.5 29 42.5 50 35.5 M13.5 46.5 C23 42.5 33 48.5 48 43.5" stroke="#8f8a7c" stroke-width="1.6" fill="none" stroke-linecap="round"/>'+
      '<path d="M21.5 52.5 l7.5 -4 l-5.5 4.2 l9.5 -3" stroke="#8f8a7c" stroke-width="1.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,26,31,26,"#1f1c18");
  }else if(skinId==="duck"){
    /* 裏は後ろ姿: 後ろ頭と体（目・くちばしなし）で表と区別する。
       「？」は体の上に大きく */
    b='<circle cx="30" cy="30" r="28.5" fill="#bfe6f2"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#7fb8cc" stroke-width="1.6"/>'+
      '<path d="M8 49.5 Q15 46.5 22 49.5 M38 49.5 Q45 46.5 52 49.5" stroke="#ffffff" stroke-width="1.6" fill="none" opacity=".75" stroke-linecap="round"/>'+
      '<ellipse cx="30" cy="41" rx="17" ry="12.5" fill="#ffc61a"/>'+
      '<ellipse cx="13.2" cy="40" rx="3.2" ry="6.5" fill="#f5b915" transform="rotate(10 13.2 40)"/>'+
      '<ellipse cx="46.8" cy="40" rx="3.2" ry="6.5" fill="#f5b915" transform="rotate(-10 46.8 40)"/>'+
      '<ellipse cx="30" cy="43" rx="12.5" ry="8.5" fill="#ffd94d" opacity=".65"/>'+
      '<circle cx="30" cy="20.5" r="12" fill="#ffc61a"/>'+
      '<path d="M22.5 16 Q30 11 37.5 16" stroke="#e0a40c" stroke-width="1.5" fill="none" stroke-linecap="round"/>'+
      '<ellipse cx="24" cy="13" rx="4.6" ry="3" fill="#ffd94d" opacity=".85" transform="rotate(-18 24 13)"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,43,33,27,"#4d2400",
        "stroke:rgba(255,248,214,.95);stroke-width:3.8;paint-order:stroke;stroke-linejoin:round;");
  }else if(skinId==="matryoshka"){
    /* 裏: スカーフの後ろ姿。全面が赤いスカーフ（小花模様）で、
       下端に結び目。「？」はスカーフの上にクリーム色で大きく */
    b='<circle cx="30" cy="30" r="28.5" fill="#c0271b"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#7c150d" stroke-width="1.6"/>'+
      '<g fill="#fff"><circle cx="30" cy="5.2" r="1.7"/><circle cx="51.5" cy="17.6" r="1.7"/><circle cx="51.5" cy="42.4" r="1.7"/><circle cx="8.5" cy="42.4" r="1.7"/><circle cx="8.5" cy="17.6" r="1.7"/></g>'+
      '<g fill="#f2b01e"><circle cx="30" cy="5.2" r=".85"/><circle cx="51.5" cy="17.6" r=".85"/><circle cx="51.5" cy="42.4" r=".85"/><circle cx="8.5" cy="42.4" r=".85"/><circle cx="8.5" cy="17.6" r=".85"/></g>'+
      '<path d="M11 21 Q30 31 49 21 M11 41 Q30 31 49 41" stroke="#a01d12" stroke-width="1.4" fill="none" opacity=".7"/>'+
      '<path d="M30 53 L25.5 50.3 L25.8 55.7 Z M30 53 L34.5 50.3 L34.2 55.7 Z" fill="#e0452a" stroke="#7c150d" stroke-width=".8" stroke-linejoin="round"/>'+
      '<circle cx="30" cy="53" r="1.8" fill="#e0452a" stroke="#7c150d" stroke-width=".8"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,29,34,29,"#ffe9d2");
  }else if(skinId==="samovar"){
    /* 裏も真上から見たティーカップ（紅茶は少し濃い色） */
    b='<circle cx="30" cy="30" r="28.5" fill="#efe8d5"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#a08c5a" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="25" fill="none" stroke="#cfc09c" stroke-width="1.2"/>'+
      '<path d="M51.3 24.6 C54.9 27.2 54.9 32.8 51.3 35.4" fill="none" stroke="#a08c5a" stroke-width="2.2" stroke-linecap="round"/>'+
      '<circle cx="30" cy="30" r="21.5" fill="#f3eee0" stroke="#8a7440" stroke-width="1.4"/>'+
      '<circle cx="30" cy="30" r="18" fill="#6e350d"/>';
    if(label!==null&&label!==undefined)
      b+=skinNum(label,30,30,30,25,"#ffffff");
  }else if(skinId==="ice"){
    b='<circle cx="30" cy="30" r="28.5" fill="#c2e5f2"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#7fb3cc" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="24.8" fill="none" stroke="#9fd0e6" stroke-width="1.2"/>'+
      snowflakeArt(30,30,19,"#ffffff",1.9)+
      snowflakeArt(12.5,13.5,5.5,"#eaf7fc",1.1)+
      snowflakeArt(47.5,46.5,5.5,"#eaf7fc",1.1);
    if(label!==null&&label!==undefined)
      b+=iceNum(label,30,30.5,30,25);
  }else{ /* coin */
    b='<circle cx="30" cy="30" r="28.5" fill="#f2b01e"/>'+
      '<circle cx="30" cy="30" r="28.5" fill="none" stroke="#b57e10" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="23.5" fill="none" stroke="#d99a12" stroke-width="1.6"/>'+
      '<circle cx="30" cy="30" r="18.5" fill="#f6c445" stroke="#d99a12" stroke-width="1.2"/>'+
      '<polygon points="30,22.2 32,27.7 37.9,27.9 33.2,31.5 34.9,37.2 30,33.9 25.1,37.2 26.8,31.5 22.1,27.9 28,27.7" fill="#e8a812" stroke="#b57e10" stroke-width="1" stroke-linejoin="round"/>';
    if(label!==null&&label!==undefined)
      b+='<circle class="skin-plate" cx="30" cy="30" r="15" fill="#f6c445" stroke="#b57e10"/>'+
        skinNum(label,30,30.5,27,22,"#3d2700");
  }
  return b;
}
function kegSVG(text,cls){
  var skinId=currentSkinId();
  var wait=cls==="wait";
  /* 未抽選の駒は裏（底）の絵に「？」を重ねる。数字・記号は
     どちらもSVG内のテキストとして1つだけ描く */
  var inner=wait?skinBattleBackArt(skinId,"?")
    :skinBattleFrontArt(skinId,String(text));
  return '<svg class="keg skin-keg skin-'+skinId+
    '" viewBox="0 0 60 60" aria-hidden="true" focusable="false">'+
    inner+"</svg>";
}
/* 駒の裏面（数字のない面）: 抽選で裏向きに並ぶときと、
   めくれる途中の裏側に使う。スキンの裏（底）の絵そのまま */
function kegBackSVG(){
  var skinId=currentSkinId();
  return '<svg class="keg skin-keg skin-'+skinId+
    '" viewBox="0 0 60 60" aria-hidden="true" focusable="false">'+
    skinBattleBackArt(skinId,null)+"</svg>";
}
/* 見本用の駒: バトル以外（ホームの飾りなど）は通常の形のまま */
function kegSampleSVG(n){
  var skinId=currentSkinId();
  return '<svg class="keg skin-keg skin-'+skinId+
    '" viewBox="0 0 60 60" aria-hidden="true" focusable="false">'+
    skinFrontArt(skinId,String(n))+"</svg>";
}
/* 駒の側面: 真ん中が少し膨らんだ短い円筒に、横方向の溝が3本。
   上の楕円が端面。数字は側面には描かれない */
function kegSidePaths(){
  /* 側面は同じ木目を90度回して（木目が軸方向に流れる）貼る */
  var id="kegclip"+(++kegTexSeq);
  var bodyD="M17 6 Q30 2.5 43 6 Q53 34 43 62 Q30 65.5 17 62 Q7 34 17 6 Z";
  return '<defs><clipPath id="'+id+'"><path d="'+bodyD+'"/></clipPath></defs>'+
    '<path class="keg-side-body" d="'+bodyD+'"/>'+
    /* 木目テクスチャだけでなく、陰と横溝もすべて胴体の輪郭で
       切り取る。溝の両端は胴体の膨らみより外まで引かれている
       ため、そのまま描くと線だけが輪郭からはみ出して見えた */
    '<g clip-path="url(#'+id+')">'+
    '<image href="'+TEX_WOOD_URI+'" x="-14" y="-10"'+
    ' width="88" height="88" preserveAspectRatio="xMidYMid slice"'+
    ' transform="rotate(90 30 34)"/>'+
    '<path d="'+bodyD+'" fill="rgba(247,216,148,.34)"/>'+
    '<path class="keg-side-shade" d="M43 6 Q53 34 43 62 Q37 64 32 64.5 Q43 34 35 4 Q40 4.5 43 6 Z"/>'+
    '<path class="keg-groove" d="M11.5 21 Q30 26.5 48.5 21"/>'+
    '<path class="keg-groove-hi" d="M11.5 24.5 Q30 30 48.5 24.5"/>'+
    '<path class="keg-groove" d="M9.5 34 Q30 39.5 50.5 34"/>'+
    '<path class="keg-groove-hi" d="M9.5 37.5 Q30 43 50.5 37.5"/>'+
    '<path class="keg-groove" d="M11.5 47 Q30 52.5 48.5 47"/>'+
    '<path class="keg-groove-hi" d="M11.5 50.5 Q30 56 48.5 50.5"/></g>'+
    '<ellipse class="keg-side-top" cx="30" cy="6" rx="12.5" ry="3.6"/>'+
    '<ellipse class="keg-side-top-ring" cx="30" cy="6" rx="8" ry="2.2"/>';
}
/* 布の袋（мешок）: 濃い色の巾着。駒は不透明な袋の中にあり、
   揺らすと布越しの膨らみが動く。袋の横・口元に置く装飾の駒は
   v0.44.0 で全画面から取り除いた（袋だけを描く） */
function bagSVG(){
  var bumps=[[94,148,21],[152,176,25],[170,126,16],[106,196,15],[132,138,13]];
  var h='<svg viewBox="0 0 260 238" aria-hidden="true" focusable="false">';
  /* 布は埋め込み画像（TEX_CLOTH_URI）をパターンで貼る。
     胴は大きく、口のひだは小さく回して使い分ける */
  h+='<defs>'+
    '<pattern id="bag-cloth" width="118" height="118"'+
    ' patternUnits="userSpaceOnUse" patternTransform="rotate(-4)">'+
    '<image href="'+TEX_CLOTH_URI+'" width="118" height="118"'+
    ' preserveAspectRatio="xMidYMid slice"/></pattern>'+
    '<pattern id="bag-cloth-sm" width="84" height="84"'+
    ' patternUnits="userSpaceOnUse" patternTransform="rotate(3) scale(-1 1)">'+
    '<image href="'+TEX_CLOTH_URI+'" width="84" height="84"'+
    ' preserveAspectRatio="xMidYMid slice"/></pattern></defs>';
  h+='<ellipse class="bag-shadow" cx="130" cy="224" rx="92" ry="9"/>';
  h+='<g class="bag-g">';
  /* 締めた口のひだ（下の塗りは画像が読めないときの地色） */
  var ruffleD="M94 78 C84 60 90 44 101 40 C98 29 111 22 119 31 "+
     "C123 21 137 21 141 31 C149 22 162 29 159 40 C170 44 176 60 166 78 Z";
  h+='<path class="bag-ruffle" d="'+ruffleD+'"/>';
  h+='<path d="'+ruffleD+'" style="fill:url(#bag-cloth-sm)"/>';
  h+='<path d="'+ruffleD+'" fill="rgba(38,12,16,.24)"/>';
  h+='<path class="bag-fold" d="M106 76 Q102 56 106 42"/>'+
     '<path class="bag-fold" d="M130 78 Q130 54 130 36"/>'+
     '<path class="bag-fold" d="M154 76 Q158 56 154 42"/>';
  /* 袋の胴（下の塗りは画像が読めないときの地色） */
  var bodyD="M96 74 C78 96 56 122 52 156 C49 190 66 214 92 220 "+
     "L168 220 C194 214 211 190 208 156 C204 122 182 96 164 74 Z";
  h+='<path class="bag-body" d="'+bodyD+'"/>';
  h+='<path d="'+bodyD+'" style="fill:url(#bag-cloth)"/>';
  h+='<path d="'+bodyD+'" fill="rgba(38,12,16,.30)"/>';
  h+='<path class="bag-shade" d="M164 74 C182 96 204 122 208 156 C211 190 194 214 168 220 '+
     'L146 220 C176 200 188 140 164 74 Z"/>';
  h+='<ellipse class="bag-light" cx="92" cy="140" rx="24" ry="42" transform="rotate(14 92 140)"/>';
  /* 布越しの膨らみ（中の駒） */
  bumps.forEach(function(b,i){
    h+='<circle class="bag-bump" cx="'+b[0]+'" cy="'+b[1]+'" r="'+b[2]+
       '" style="animation-delay:-'+(i*0.07).toFixed(2)+'s"/>';
  });
  /* 縫い目と織り帯 */
  h+='<path class="bag-seam" d="M66 196 Q130 214 194 196"/>';
  h+='<path class="bag-stripe" d="M62 206 Q130 224 198 206"/>';
  /* 袋の胴のキリル文字は装飾のみ（判断情報ではない） */
  h+='<text class="bag-word" x="133" y="168">ЛОТО</text>';
  /* 口を締める紐と結び目、垂れた端 */
  h+='<path class="bag-cord" d="M90 72 Q130 85 170 72 L170 86 Q130 99 90 86 Z"/>';
  h+='<g class="cord-sway">'+
     '<path class="cord-end" d="M124 90 Q112 108 108 126"/>'+
     '<path class="cord-end" d="M136 90 Q150 106 154 122"/>'+
     '<path class="cord-tassel" d="M108 124 L100 142 L116 142 Z"/>'+
     '<path class="cord-tassel" d="M154 120 L146 138 L162 138 Z"/></g>';
  h+='<circle class="bag-knot" cx="130" cy="88" r="7.5"/>';
  h+="</g></svg>";
  return h;
}
function drawOverlayHTML(){
  var revealedAll=G.roundDraws.length>0&&G.drawAnim==="revealed";
  var revealing=G.roundDraws.length>0&&G.drawAnim==="revealing";
  var spinning=G.roundDraws.length>0&&!revealedAll&&!revealing;
  var head='<div class="draw-head"><span class="draw-title">5個抽選</span>'+
    '<span class="draw-count">'+roundLabel()+
    (roundsLeftLabel()?"・"+roundsLeftLabel():"")+
    "</span></div>";
  if(revealing||revealedAll){
    /* 引いた5個は裏向きで並び、左から1個ずつめくれて開示される。
       開示中はタップで次の1個をすぐ開け、全部開いてからサイコロへ
       進む。まだ開いていない数字は読み上げにも出さない */
    var shown=revealedAll?G.roundDraws.length:
      Math.min(G.roundDraws.length,G.drawRevealCount||0);
    var kegs=G.roundDraws.map(function(n,i){
      var inner='<span class="keg-flip-inner">'+
        '<span class="keg-flip-face keg-flip-back">'+kegBackSVG()+"</span>"+
        '<span class="keg-flip-face keg-flip-front">'+kegSVG(n)+"</span>"+
        "</span>";
      return '<div class="draw-big-keg keg-flip'+(i<shown?" is-flipped":"")+
        '" aria-hidden="true">'+inner+"</div>";
    }).join("");
    var label=revealedAll?"抽選結果 "+G.roundDraws.join("・")
      :"抽選結果を開示中"+
        (shown?" "+G.roundDraws.slice(0,shown).join("・"):"");
    var live=shown?shown+"個目まで開示："+
        G.roundDraws.slice(0,shown).join("・")
      :"駒を開示中";
    /* 開示中・開示後とも「手札を見る」で自分のカードを確認できる
       （ドラフト中と同じ形。開いている間は開示・自動進行のタイマーを
       止め、閉じたら続きから再開する）。開示が終われば自動で次の
       画面へ進む。駒は自動で開くので、タップで進める旨の案内文は
       出さない */
    var handsBtn='<button class="btn hands-btn" data-act="draft-hands-open" '+
      'aria-label="自分の手札を見る（抽選はそのまま）">手札を見る</button>';
    var foot=handsBtn;
    return '<div class="overlay draw-overlay" role="dialog" aria-modal="true" '+
      'aria-label="'+esc(label)+'" data-act="draw-skip">'+
      '<div class="draw-sheet big">'+head+
      '<div class="draw-big">'+
      '<div class="draw-big-kegs'+
        (revealing&&shown===0?" is-entering":"")+'">'+kegs+"</div>"+
      '<span class="draw-live" aria-live="polite">'+live+"</span>"+
      "</div>"+foot+tutStripHTML()+
      "</div></div>";
  }
  var action=!G.roundDraws.length
    ?'<button class="btn primary draw-btn" data-act="draw-start" aria-label="'+
      CFG.drawsPerRound+'個抽選する（袋の残り'+G.pool.length+'個）">'+
      CFG.drawsPerRound+'個抽選する'+
      '<small>残り'+G.pool.length+'</small></button>'
    :"";
  return '<div class="overlay draw-overlay" role="dialog" aria-modal="true" aria-label="5個抽選"'+
    (G.roundDraws.length?' data-act="draw-skip"':"")+'>'+
    '<div class="draw-sheet">'+head+
    '<div class="draw-stage '+(spinning?"spinning":"pre")+'">'+
    bagSVG()+
    '<div class="draw-ball wait">'+kegSVG("?","wait")+"</div></div>"+
    action+tutStripHTML()+
    "</div></div>";
}
/* 大きなカード表示: 名前・段階の枠色・カテゴリ・効果の全文・数字まで読める。
   開始時の配布画面で使う */
function bigCardHTML(card,extraCls,delaySec){
  var d=card.def;
  var nums=card.rows.map(function(row,r){
    var roleSet=roleCellNums(card,r);
    return '<div class="big-num-row band-'+r+'">'+row
      .map(function(cell){
        return cell
          ?'<span class="big-num-chip'+(cell.filled?" filled":"")+
            (roleSet[cell.num]?" role-cell":"")+'">'+cell.num+"</span>"
          :'<span class="big-num-chip blank" aria-hidden="true"></span>';
      }).join("")+"</div>";
  }).join("");
  return '<div class="deal-big-card cat-'+d.cat+' '+tierClass(d)+
    (extraCls?" "+extraCls:"")+'"'+
    (delaySec!==null&&delaySec!==undefined
      ?' style="--deal-delay:'+delaySec+'s"':"")+'>'+
    '<div class="big-card-head"><span class="big-card-name">'+esc(d.name)+
    '</span>'+tierChipHTML(d)+enhChipHTML(d)+roleChipHTML(card)+"</div>"+
    '<p class="big-card-effect">'+escWithFocusIcon(effectDescFull(card))+
    (d.round?escWithFocusIcon(roundDescFull(card)):"")+"</p>"+
    '<div class="big-card-nums">'+nums+"</div></div>";
}
/* 裏面からめくれる候補カード（配布・補充で選ぶ場面）。裏面の文字は
   ロシア語の「ЛОТО」だけで、表も裏も細長い横置き。裏面を少し見せて
   からゆっくり1回だけひっくり返り、3枚は少しずつずれてめくれる。
   めくり終わるまではタップを受け付けない。高速点滅・震えはしない */
function flipChoiceHTML(act,idx,ariaLabel,frontHTML,extraCls,badgeHTML){
  /* button の中では preserve-3d が潰れて、めくりが見えない環境がある。
     div＋role="button" にして、裏面→表面の回転を確実に見せる。
     キーボード操作は keydown 側で Enter／Space を拾う */
  return '<div class="flip-choice'+(extraCls?" "+extraCls:"")+
    '" role="button" tabindex="0" data-act="'+act+'" data-i="'+idx+
    '" aria-label="'+esc(ariaLabel)+'">'+
    (badgeHTML||"")+
    '<span class="flip-inner">'+
    '<span class="flip-face flip-back card-back" aria-hidden="true">'+
    '<span class="back-mark">ЛОТО</span></span>'+
    '<span class="flip-face flip-front">'+frontHTML+"</span>"+
    "</span></div>";
}
/* 配布画面: 候補3枚が同時にめくれて表示され、1枚選んで始める。
   相手も同じ条件で候補3枚から1枚選んでいる（候補自体は出さない） */
function dealOverlayHTML(){
  var cands=G.dealCards||[];
  var meHTML=cands.map(function(card,i){
    return flipChoiceHTML("deal-choose",i,
      "配布候補『"+card.def.name+"』を選んで始める",
      bigCardHTML(card,"",null),"deal-choice");
  }).join("");
  return '<div class="overlay deal-overlay" role="dialog" aria-modal="true" '+
    'aria-label="カード配布">'+
    '<div class="deal-sheet">'+
    '<div class="deal-head"><div class="deal-title">カード配布</div>'+
    '<div class="deal-sub">1枚選ぶ</div>'+
    '<div class="deal-sub">アイテム あなた『'+
    esc(itemNames(G.player).join("・")||"なし")+'』／相手『'+
    esc(itemNames(G.enemy).join("・")||"なし")+"』</div></div>"+
    '<div class="deal-body">'+
    '<div class="deal-cards'+(G.dealFlipStarted?" flip-started":"")+'">'+
    meHTML+"</div>"+
    "</div></div></div>";
}
/* サイコロの目（1は赤、他は黒）。大きく表示する。
   結果が出るまでは目を出さず、空のサイコロだけ見せる */
function dieFaceHTML(value,rolling){
  if(value===null||value===undefined)return "";
  /* 転がっている間は確定した目を出さず、仮の目から始めて
     startDiceFaceCycle がゆっくり切り替える */
  if(rolling)value=5;
  var map={1:[5],2:[1,9],3:[1,5,9],4:[1,3,7,9],5:[1,3,5,7,9],
    6:[1,3,4,6,7,9]};
  var on=map[value]||[], h="";
  for(var i=1;i<=9;i++)
    h+='<span class="pip-dot'+(on.indexOf(i)>=0?" on"+(value===1?" red":""):"")+'"></span>';
  return h;
}
function diceOverlayHTML(){
  var d=G.draft||{stage:"ready"};
  var rolling=d.stage==="rolling";
  var kegs=G.roundDraws.map(function(n){
    return '<span class="mini-keg">'+kegSVG(n)+"</span>";
  }).join("");
  var result="", orderLine="", action="";
  if(d.stage==="ready"){
    action='<button class="btn primary draw-btn" data-act="dice-roll" '+
      'aria-label="サイコロを振る（大きい目が先に選ぶ）">サイコロを振る</button>';
  }else if(rolling){
    result="振っています…";
    action=waitDotsHTML("");
  }else if(d.stage==="tie"){
    result="同点";
    action='<button class="btn primary draw-btn" data-act="dice-roll" '+
      'aria-label="同点なのでもう一度振る">もう一度振る</button>';
  }else{
    var meFirst=d.winner==="player";
    result=(meFirst?"あなた":"相手")+"が先に選ぶ";
    action='<button class="btn primary draw-btn" data-act="dice-next">駒を選ぶ</button>';
  }
  var resultCls=d.stage==="result"?(d.winner==="player"?" me":" foe"):"";
  var bonusPlayer=comebackDiceBonus(G.player), bonusEnemy=comebackDiceBonus(G.enemy);
  var penPlayer=dicePenalty(G.player), penEnemy=dicePenalty(G.enemy);
  var cardBonusPlayer=cardDiceBonus(G.player), cardBonusEnemy=cardDiceBonus(G.enemy);
  function bonusChip(b,pen,cardBonus){
    return (b?'<span class="dice-bonus" title="逆転補正：サイコロの出目'+b+'↑">出目'+b+"↑</span>":"")+
      (cardBonus?'<span class="dice-bonus" title="サイコロ細工：サイコロの出目1↑">出目1↑</span>':"")+
      (pen?'<span class="dice-bonus penalty" title="取引停止：サイコロの出目1↓">出目1↓</span>':"");
  }
  function modText(b,pen,cardBonus){
    return (b?"、逆転補正で出目"+b+"↑":"")+(cardBonus?"、サイコロ細工で出目1↑":"")+
      (pen?"、サイコロの出目1↓（取引停止）":"");
  }
  return '<div class="overlay draw-overlay" role="dialog" aria-modal="true" '+
    'aria-label="サイコロで選ぶ順番を決める">'+
    '<div class="draw-sheet dice-sheet">'+
    '<div class="draw-head"><span class="draw-title">サイコロ</span></div>'+
    '<div class="draft-kegs-row" aria-hidden="true">'+kegs+"</div>"+
    '<div class="dice-pair">'+
    '<div class="dice-box'+(rolling?" rolling":"")+'"><span class="dice-label me">あなた'+bonusChip(bonusPlayer,penPlayer,cardBonusPlayer)+'</span>'+
    '<div class="die'+(rolling?" rolling":"")+
    (d.stage==="result"&&d.winner==="player"?" winner":"")+'" role="img" '+
    'aria-label="あなたの目 '+(rolling||d.dicePlayer===null?"未定":
      d.dicePlayer+modText(bonusPlayer,penPlayer,cardBonusPlayer))+'">'+
    dieFaceHTML(d.dicePlayer,rolling)+'</div><span class="die-shadow" aria-hidden="true"></span></div>'+
    '<div class="dice-box foe-die'+(rolling?" rolling":"")+'"><span class="dice-label foe">相手'+bonusChip(bonusEnemy,penEnemy,cardBonusEnemy)+'</span>'+
    '<div class="die'+(rolling?" rolling":"")+
    (d.stage==="result"&&d.winner==="enemy"?" winner":"")+'" role="img" '+
    'aria-label="相手の目 '+(rolling||d.diceEnemy===null?"未定":
      d.diceEnemy+modText(bonusEnemy,penEnemy,cardBonusEnemy))+'">'+
    dieFaceHTML(d.diceEnemy,rolling)+'</div><span class="die-shadow" aria-hidden="true"></span></div></div>'+
    '<div class="dice-result'+resultCls+'" aria-live="polite">'+result+"</div>"+
    orderLine+action+tutStripHTML()+"</div></div>";
}
function draftOpp(actor,number){
  var exact=false,row=false;
  actor.cards.forEach(function(card,ci){
    var o=cardOpportunity(card,ci,number,null);
    if(o.exact)exact=true;
    if(o.row)row=true;
  });
  return {exact:exact,row:row};
}
function draftKinds(o){
  var kinds=[];
  if(o.exact)kinds.push("完全一致");
  if(o.row)kinds.push("列完成");
  return kinds;
}
/* 駒の下の印は自分の分だけ。相手の手札はコマ選択中は通常は見せないので、
   相手が完全一致／列完成できるかどうかも出さない */
function draftHintText(number){
  var kinds=draftKinds(draftOpp(G.player,number));
  return kinds.length?"自分が"+kinds.join("・")+"できます":"";
}
function draftHintsHTML(number){
  var o=draftOpp(G.player,number), kinds=draftKinds(o);
  if(!kinds.length)return "";
  return '<span class="draft-hint me'+(o.exact?"-exact":"-row")+
    '" aria-hidden="true">'+
    kinds.map(function(k){
      return '<span class="hint-kind">'+k+"</span>";}).join("")+"</span>";
}
function draftOverlayHTML(){
  var d=G.draft, picker=currentDraftPicker();
  var turnText, turnCls="", turnLabel="";
  if(d.complete){
    turnText="選び終わり"; turnLabel="選び終わり"+(d.leftover!==null
      ?"（残り"+G.roundDraws[d.leftover]+"は使わない）":"");
  }else if(picker==="player"){
    turnText="あなた"; turnCls=" me"; turnLabel="あなたの番：駒を1個選ぶ";
  }else{
    turnText="相手"; turnCls=" foe"; turnLabel="相手が選んでいます";
  }
  var draftRecs=draftRecommendations();
  /* リロールは自分の番に使う。モード中は、まだ選ばれていない駒が
     引き直しのボタンになる（使っても自分の番は続く） */
  var rerollMode=draftRerollMode&&picker==="player"&&playerCanReroll();
  var grid=G.roundDraws.map(function(number,i){
    var mine=d.picks.player.indexOf(i)>=0;
    var foes=d.picks.enemy.indexOf(i)>=0;
    var leftover=d.complete&&!mine&&!foes;
    var pickable=picker==="player"&&!mine&&!foes&&!d.complete;
    var rerollable=rerollMode&&pickable;
    var last=d.lastPick&&d.lastPick.index===i;
    var recommended=pickable&&!rerollable&&!!draftRecs[i];
    var cls="draft-piece"+(pickable?" pickable":"")+
      (rerollable?" rerollable":"")+
      (recommended?" recommend":"")+
      (mine?" taken-me":foes?" taken-foe":leftover?" leftover":"")+
      (last?" last-pick":"");
    var owner=leftover
      ?'<span class="draft-owner-dot left" aria-hidden="true">残</span>':"";
    return '<button class="'+cls+'" data-act="'+
      (rerollable?"reroll-piece":"draft-pick")+'" data-i="'+i+'" '+
      (pickable?"":"disabled")+' aria-label="'+
      (rerollable?"駒"+number+"をリロールする（袋から引き直す）"
       :(recommended?"おすすめ：":"")+'駒'+number+
        (mine?"、あなたの駒":foes?"、相手の駒":leftover?"、残り（使われない）":
         pickable?"を選ぶ":"、未選択")+
        (function(){var t=draftHintText(number);return t?"。"+t:"";})())+'">'+
      '<span class="draft-keg">'+kegSVG(number)+"</span>"+
      (rerollable?'<span class="reroll-mark" aria-hidden="true">↻</span>':"")+
      owner+'<span class="draft-hints">'+
      (recommended?'<span class="draft-hint recommend-hint" aria-hidden="true">おすすめ</span>':"")+
      draftHintsHTML(number)+"</span></button>";
  }).join("");
  var action=d.complete
    ?'<button class="btn primary draw-btn" data-act="draft-next" '+
      'aria-label="ターンへ（相手の見込みを見て、自分の2個を置くか破棄する）">ターンへ</button>'
    :(picker==="player"?""
      :waitDotsHTML("相手の選択を待っています"));
  var notice=G.draftNotice
    ?'<div class="draw-item-note'+(G.draftNotice.indexOf("相手が")===0?" foe":"")+
      '" role="status">'+esc(G.draftNotice)+"</div>"
    :"";
  var rerollUI="";
  if(picker==="player"&&playerCanReroll()){
    rerollUI=rerollMode
      ?'<div class="draw-item-note">↻ リロール：引き直したい駒をタップ</div>'+
       '<button class="btn hands-btn" data-act="draft-reroll-mode" '+
       'aria-label="リロールをやめる">やめる</button>'
      :'<button class="btn hands-btn" data-act="draft-reroll-mode" '+
       'aria-label="リロールを使う（まだ選ばれていない駒を1個引き直す）">'+
       "↻ リロール</button>";
  }
  return '<div class="overlay draw-overlay" role="dialog" aria-modal="true" '+
    'aria-label="駒を選ぶ">'+
    '<div class="draw-sheet draft-sheet">'+
    '<div class="draw-head"><span class="draw-title">駒を選ぶ</span></div>'+
    '<div class="draft-turn'+turnCls+'" aria-live="polite" aria-label="'+
    esc(turnLabel)+'">'+esc(turnText)+"</div>"+
    notice+
    '<div class="draft-grid">'+grid+"</div>"+
    rerollUI+
    '<button class="btn hands-btn" data-act="draft-hands-open" '+
    'aria-label="自分の手札を見る（ドラフトはそのまま）">手札を見る</button>'+
    action+tutStripHTML()+"</div></div>";
}
/* ===== 手札確認（ドラフト中・抽選の開示中） =====
   開いている間は相手の選択タイマー／抽選の開示・自動進行タイマーを
   止め、対戦の状態を変えない。閉じたらタイマーを再開して、
   ドラフトはそのまま選べ、抽選は止めた続きから再開する。
   抽選で開くときのハイライトの対象は開示済みの駒だけ
   （未開示の数字は出さない） */
function openDraftHands(){
  if(G.phase!=="draft"&&G.phase!=="draw")return;
  draftHandsOpen=true;
  draftHandsFoeOpen=false;
  clearDraftTimer();
  if(G.phase==="draw")clearDrawTimer();
  render();
}
function closeDraftHands(){
  var wasDraw=G&&G.phase==="draw";
  draftHandsOpen=false;
  draftHandsFoeOpen=false;
  render();
  if(wasDraw){resumeDrawAfterHands();return;}
  scheduleCpuDraftPick();
}
/* 抽選中に手札確認を閉じたときの再開。止めた続きから開示・
   自動進行を再開する */
function resumeDrawAfterHands(){
  if(!G||G.phase!=="draw"||!G.roundDraws.length)return;
  if(G.drawAnim==="spin"){
    scheduleDraw(beginDrawReveal,reducedMotion()?300:500); return;
  }
  if(G.drawAnim==="revealing"){
    if((G.drawRevealCount||0)>=G.roundDraws.length)
      scheduleDraw(markDrawRevealed,reducedMotion()?350:500);
    else
      scheduleDraw(flipNextDraw,reducedMotion()?300:500);
    return;
  }
  if(G.drawAnim==="revealed"){
    scheduleDraw(finishDraw,reducedMotion()?400:600);
  }
}
function draftHandsCardHTML(card,openNumbers){
  var d=card.def;
  var roleSets=[0,1,2].map(function(r){return roleCellNums(card,r);});
  var nearRows=rowNearRows(card);
  var cells="";
  card.rows.forEach(function(row,r){
    var rowNear=rowFilledCount(card,r)===4;
    row.forEach(function(cell){
      if(!cell){cells+='<span class="cell blank row-'+r+'"></span>';return;}
      var exactOpen=!cell.filled&&openNumbers.indexOf(cell.num)>=0;
      var rowOpen=!cell.filled&&rowNear&&openNumbers.some(function(n){
        return canFill(cell.num,n);});
      var cls="cell row-"+r+(cell.filled?" filled":"")+
        (cell.num%2===1?" odd":"")+
        (roleSets[r][cell.num]?" role-cell":"")+
        (nearRows[r]?" row-near":"")+
        (nearRows[r]&&!cell.filled?" row-last":"")+
        (exactOpen?" exact-open":"")+(rowOpen?" row-open":"");
      cells+='<span class="'+cls+'">'+cell.num+"</span>";
    });
  });
  var rows=[0,1,2].map(function(r){
    if(card.rowDone[r])return '<span>列'+(r+1)+" 完成</span>";
    var filled=rowFilledCount(card,r), role=rowRoleTotal(card,r);
    return '<span'+(filled===4?' class="row-near"':"")+">列"+(r+1)+" "+
      filled+"/5</span>"+
      (role>0?'<span class="row-role">役+'+rub(role)+"</span>":"");
  }).join("");
  var aria="『"+d.name+"』、進捗"+cardFilledCount(card)+"/15。"+
    effectShort(card)+(d.round?"。"+roundShort(card):"")+
    (nearRows.some(Boolean)?"。あと1個で列完成する列があります":"");
  return '<div class="card hand-card cat-'+d.cat+" "+tierClass(d)+
    '" role="img" aria-label="'+esc(aria)+'">'+
    '<div class="hand-head"><span class="card-name">'+esc(d.name)+"</span>"+
    tierChipHTML(d)+
    roleChipHTML(card)+
    '<span class="hand-progress">'+cardFilledCount(card)+"/15</span></div>"+
    '<div class="hand-effect">'+escWithFocusIcon(effectShort(card))+
    (d.round?"・"+escWithFocusIcon(roundShort(card)):"")+"</div>"+
    '<div class="hand-grid'+rowNearGridClass(nearRows)+
    '" aria-hidden="true">'+cells+"</div>"+
    '<div class="hand-rows" aria-hidden="true">'+rows+"</div></div>";
}
function draftHandsColHTML(actor,label,cls,openNumbers){
  var cards=actor.cards.length
    ?actor.cards.map(function(card){
        return draftHandsCardHTML(card,openNumbers);}).join("")
    :"";
  return '<div class="hands-col"><div class="hands-col-head '+cls+'">'+
    label+"</div>"+cards+"</div>";
}
function draftHandsOverlayHTML(){
  var inDraw=G.phase==="draw";
  var d=G.draft;
  var taken=inDraw?[]:draftTakenIndices();
  /* 抽選中はドラフトがまだ無いので、開示済みの駒がそのまま対象。
     未開示の駒は数字を出さず、ハイライトにも使わない */
  var shownCount=!inDraw?G.roundDraws.length
    :G.drawAnim==="revealed"?G.roundDraws.length
    :G.drawAnim==="revealing"?(G.drawRevealCount||0):0;
  var openNumbers=inDraw
    ?G.roundDraws.slice(0,shownCount)
    :(d.complete?[]:G.roundDraws.filter(function(_,i){
      return taken.indexOf(i)<0;}));
  var pieces=G.roundDraws.map(function(number,i){
    if(inDraw){
      if(i>=shownCount)
        return '<span class="hands-piece left"><b>?</b>未開示</span>';
      return '<span class="hands-piece"><b>'+number+"</b></span>";
    }
    var mine=d.picks.player.indexOf(i)>=0;
    var foes=d.picks.enemy.indexOf(i)>=0;
    var leftover=d.complete&&!mine&&!foes;
    var cls=mine?" me":foes?" foe":leftover?" left":"";
    var who=mine?"自分":foes?"相手":leftover?"残り":"未選択";
    return '<span class="hands-piece'+cls+'"><b>'+number+"</b>"+who+"</span>";
  }).join("");
  var legend=openNumbers.length
    ?(inDraw
      ?"金枠＝引いた駒と完全一致／赤枠＝引いた駒で列完成できるマス／金の線＝役のマス"
      :"金枠＝残りの駒と完全一致／赤枠＝残りの駒で列完成できるマス／金の線＝役のマス")
    :"金の線＝役のマス";
  /* 相手の手札は通常は出さず、「相手の手札を見る」をタップした
     ときだけ下に開く（見ようと思えば見られる一手間） */
  var foeSection=draftHandsFoeOpen
    ?'<div class="hands-cols hands-foe">'+
     draftHandsColHTML(G.enemy,esc(foeLabel()),"foe",openNumbers)+"</div>"+
     '<button class="btn hands-foe-toggle" data-act="draft-hands-foe-toggle" '+
     'aria-expanded="true">相手の手札を隠す</button>'
    :'<button class="btn hands-foe-toggle" data-act="draft-hands-foe-toggle" '+
     'aria-expanded="false">相手の手札を見る</button>';
  return '<div class="overlay hands-overlay" data-act="draft-hands-close" '+
    'role="dialog" aria-modal="true" aria-label="手札">'+
    '<div class="sheet hands-sheet">'+
    '<div class="sheet-head"><h2>手札</h2>'+
    '<button class="btn sheet-close" data-act="draft-hands-close">閉じる</button></div>'+
    '<div class="sheet-body">'+
    '<div class="hands-pieces" aria-label="'+(inDraw?"抽選の駒":"ドラフトの駒")+'">'+pieces+"</div>"+
    '<div class="hands-cols">'+
    draftHandsColHTML(G.player,"自分","me",openNumbers)+
    "</div>"+
    '<div class="hands-legend">'+legend+"</div>"+
    foeSection+
    "</div>"+
    '<div class="sheet-foot center">'+
    '<button class="btn primary" data-act="draft-hands-close" '+
    'style="flex:none;padding:8px 30px">'+(inDraw?"抽選に戻る":"ドラフトに戻る")+'</button>'+
    "</div></div></div>";
}

