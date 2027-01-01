"use strict";
/* 効果文（定義から生成。本文と毎ラウンド効果を並べる） */
function defEffectText(def){
  var c={def:def};
  return effectDescFull(c)+(def.round?roundDescFull(c):"");
}
/* 勝利時のカード強化: 候補3つから1つ選ぶ（見送り可）。
   強化はトレードオフ型の性質変化で、強さの総量はほぼ変えない */
function enhanceOfferHTML(){
  if(!G||!G.enhOffer||!G.enhOffer.length)return "";
  if(G.enhDone){
    return G.enhAppliedName
      ?'<div class="enh-note" role="status">『'+esc(G.enhAppliedName)+
        "』を強化しました<small>次の対戦から適用されます</small></div>"
      :"";
  }
  var cands=G.enhOffer.map(function(id){
    var base=baseDefById(id);
    if(!base)return "";
    var enh=enhancedDefFor(base);
    return '<div class="enh-cand"><div class="enh-cand-head">'+
      '<span class="card-name">'+esc(base.name)+"</span>"+
      tierChipHTML(base)+"</div>"+
      '<p class="enh-change"><span class="enh-before">'+
      esc(defEffectText(base))+'</span><span class="enh-arrow">→</span>'+
      '<span class="enh-after">'+esc(defEffectText(enh))+"</span></p>"+
      '<button class="btn enh-apply-btn" data-act="enh-apply" data-id="'+
      id+'">『'+esc(base.name)+"』を強化する</button></div>";
  }).join("");
  return '<div class="enh-offer"><h3 class="enh-title">カード強化'+
    "<small>勝ったご褒美に、1つだけカードの性質を変えられます"+
    "（金額が上がる代わりに条件が厳しくなる等、必ず代償とセットです）"+
    "</small></h3>"+cands+
    '<button class="btn enh-skip-btn" data-act="enh-skip">見送る</button></div>';
}
function applyEnhancementChoice(id){
  if(!G||G.enhDone||!G.enhOffer||G.enhOffer.indexOf(id)<0)return;
  if(ownedEnhancements[id])return;
  ownedEnhancements[id]=true;
  saveEnhancements();
  var base=baseDefById(id);
  G.enhAppliedName=base?base.name:null;
  G.enhDone=true;
  /* 今の対戦は終わっているが、画面に残っている自分のカードにも
     その場で反映する（次の対戦からは候補・手札すべてに適用） */
  if(G.player)G.player.cards.forEach(applyEnhancementToCard);
  addLog("sys","カード強化『"+(base?base.name:id)+"』");
  render();
}
function skipEnhancementChoice(){
  if(!G||G.enhDone)return;
  G.enhDone=true;
  render();
}
/* 段階: 強さと出にくさを1つで表す。山札の枚数で出にくさが決まり、
   SR・SSRは効果の金額（1つ目の数値）に上乗せが最初から乗っている。
   2つ目の数値と毎ラウンド効果には乗らない */
function tierBonus(def){
  /* %系の効果は割合そのものが強さなので、段階の金額上乗せは付けない */
  if(def.kind==="shieldPct"||def.kind==="scorePct")return 0;
  return def.tier==="SSR"?2:def.tier==="SR"?1:0;
}
function tierLabel(def){return def.tier;}
function tierClass(def){return "tier-"+def.tier.toLowerCase();}
function tierChipHTML(def){
  var b=tierBonus(def);
  return '<span class="tier-chip '+tierClass(def)+'" title="段階：'+tierLabel(def)+
    '（山札に'+def.copies+'枚'+(b?'、効果+'+rub(b):"")+'）">'+tierLabel(def)+
    (b?' +'+rub(b):"")+"</span>";
}
/* 同じ列で数字を2個閉じる度（その列の2個目と4個目。列完成の
   5個目では発動しない） */
function isRowMilestone(n){return n>0&&n%2===0;}
function isCardMilestone(n){return n>0&&n%3===0;}
/* この埋め方で進捗マイルストーン効果が発動するか（埋めた後の個数で判定） */
function milestoneEffect(card,rowCountAfter,filledAfter){
  return (card.def.trigger==="rowProg"&&isRowMilestone(rowCountAfter))||
         (card.def.trigger==="cardProg"&&isCardMilestone(filledAfter));
}
/* 全カードの発動条件を含む、埋めたときの効果発動判定（実処理・
   予測・相手の予定・おすすめ・ヒント・バッジで共通）。adj は埋める前に
   上下左右のどれかが埋まっていたか、rowCompleted はこの埋めで
   列が完成したか */
function adjacentFilled(card,r,c){
  var dirs=[[-1,0],[1,0],[0,-1],[0,1]];
  for(var i=0;i<dirs.length;i++){
    var row=card.rows[r+dirs[i][0]];
    var cell=row?row[c+dirs[i][1]]:null;
    if(cell&&cell.filled)return true;
  }
  return false;
}
function fillTriggerFires(card,exact,number,rowAfter,filledAfter,adj,rowCompleted){
  var t=card.def.trigger;
  return (t==="exact"&&exact)||
    (t==="exactOdd"&&exact&&number%2===1)||
    t==="fill"||
    (t==="adjacent"&&adj)||
    (t==="rowDone"&&rowCompleted)||
    milestoneEffect(card,rowAfter,filledAfter);
}
/* 列完成で発動するカード（列の祝い）の見込みを entry に足す */
function rowDoneAnyAmounts(actor,entry){
  actor.cards.forEach(function(card){
    if(card.def.trigger==="rowDoneAny")planEffectAmounts(actor,card,entry);
  });
}
/* 破棄で発動するカード（捨て値）の非課税の合計 */
function discardBonusTotal(actor){
  var total=0;
  actor.cards.forEach(function(card){
    if(card.def.trigger==="discard")total+=effectValue(card);
  });
  return total;
}
/* 逆転補正: CFG.comebackGap（10点=1000₽）以上負けている側に付く。
   サイコロの目+1（20点以上負けていれば+2）、かける課税が1点分増える、
   補充候補で強い段階（SR・SSR）が出やすくなる。列完成15点そのものも
   逆転手段になる */
function comebackActive(actor){
  return !!G&&foe(actor).score-actor.score>=CFG.comebackGap;
}
function comebackDiceBonus(actor){
  if(!G)return 0;
  var gap=foe(actor).score-actor.score;
  return gap>=CFG.comebackGap*2?2:gap>=CFG.comebackGap?1:0;
}
/* 取引停止: 次のラウンドのサイコロ-1（重なっても-1まで）。
   効果が発生したラウンドの次のラウンド開始時に有効になる */
function dicePenalty(actor){return actor&&actor.dicePenaltyActive?1:0;}
function cardDiceBonus(actor){
  return actor&&actor.cards.some(function(card){
    return card.def.round&&card.def.round.kind==="diceBonus";
  })?1:0;
}
function diceModifier(actor){
  return comebackDiceBonus(actor)-dicePenalty(actor)+cardDiceBonus(actor);
}
/* 課税の実効量（逆転補正中は+1点=100₽） */
function shieldAmount(actor,amount){
  return amount>0&&comebackActive(actor)?amount+1:amount;
}
/* %系効果の見込み（点）: 1ラウンドの平均の儲けは約6.5点（650₽。
   AI同士400戦の実測）なので、その割合で見積もる。相手の予定表示や
   AIの評価・補充候補の比較はこの見積もりを使う */
function pctEstimate(pct){return Math.round(6.5*(pct||0)/100);}
/* 効果の金額: 段階の上乗せ（SR+1点=100₽／SSR+2点=200₽）は1つ目の
   数値だけに乗る。2つ目の数値と毎ラウンド効果は定義どおり */
function effectValue(card){return card.def.value+tierBonus(card.def);}
function effectValue2(card){return card.def.value2||0;}
function roundValue(card){return card.def.round.value;}
/* カード効果文: 発動条件・対象・数値が分かる文章で書き、カード本体・補充・
   敵カードの詳細・ルール一覧・ログのすべてで同じ文章を使う。
   段階の上乗せは文章内の数値に反映される。 */
/* 発動条件の言い方（短い表示・全文・ルールで共通）。
   どれも「〜閉じる度」の形でそろえる: 完全一致で閉じる度／
   同じ列で数字を2個閉じる度／数字を3個閉じる度／数字を閉じる度 */
function triggerPhrase(t){
  return t==="exact"?"完全一致で閉じる度、":
         t==="exactOdd"?"奇数で完全一致する度、":
         t==="adjacent"?"埋まったマスの隣を閉じる度、":
         t==="discard"?"駒を破棄する度、":
         t==="rowDoneAny"?"自分の列が完成する度、":
         t==="rowProg"?"同じ列で数字を2個閉じる度、":
         t==="cardProg"?"数字を3個閉じる度、":"数字を閉じる度、";
}
function triggerLabel(t){return triggerPhrase(t).replace(/、$/,"");}
/* カードの短い効果表示（メイン・簡略・相手カード共通）。
   条件＋誰に何が起きるかを1文で書く */
function effectShort(card){
  var d=card.def,v=effectValue(card),v2=effectValue2(card),t=triggerLabel(d.trigger);
  switch(d.kind){
    case "score": return t+"、+"+rub(v);
    case "shield": return t+"、相手−"+rub(v);
    case "bonus": return t+"、非課税+"+rub(v);
    case "disFocusShield": return t+"、相手のコペイカを"+v2+"枚奪い、相手−"+rub(v);
    case "disDice": return t+"、相手は次のラウンド、サイコロの出目1↓、自分のコペイカ+"+v;
    case "scoreShield": return t+"、+"+rub(v)+"、相手−"+rub(v2);
    case "scoreBonus": return t+"、+"+rub(v)+"、非課税+"+rub(v2);
    case "scoreFocus": return t+"、+"+rub(v)+"、コペイカ+"+v2;
    case "shieldPct": return t+"、相手−"+(d.pct||0)+"%";
    case "scorePct": return t+"、+"+(d.pct||0)+"%";
  }
  return "";
}
function roundShort(card){
  var re=card.def.round,v=roundValue(card);
  if(re.kind==="shield")return "毎ラウンド開始時、相手−"+rub(v);
  if(re.kind==="bonus")return "毎ラウンド開始時、非課税+"+rub(v);
  if(re.kind==="focusGain")return "毎ラウンド開始時、自分のコペイカ+"+v;
  if(re.kind==="focusInterest")
    return "毎ラウンド開始時、非課税+"+rub(v)+
      "（コペイカ3枚以上なら非課税+"+rub(v+1)+"）";
  if(re.kind==="diceBonus")return "サイコロの出目1↑";
  if(re.kind==="recFree")return "ヒントが無料になることがある";
  return "毎ラウンド開始時、相手のコペイカ-"+v;
}
/* ポップアップ画面とログ用。余裕がある画面では略さず、文章として読める形にする
   （メイン画面のカード表示は上の短い文章のまま） */
function effectDescFull(card){
  var d=card.def,v=effectValue(card),v2=effectValue2(card);
  var t=triggerPhrase(d.trigger);
  switch(d.kind){
    case "score": return t+"+"+rub(v)+"入ります。";
    case "shield": return t+"相手に−"+rub(v)+"の課税をかけます。";
    case "bonus": return t+"非課税+"+rub(v)+"入ります。";
    case "disFocusShield": return t+"相手のコペイカを"+v2+
      "枚奪い、相手に−"+rub(v)+"の課税をかけます。";
    case "disDice": return t+"相手は次のラウンド、サイコロの出目1↓（重なっても1まで）。"+
      "自分のコペイカが"+v+"増えます。";
    case "scoreShield": return t+"+"+rub(v)+"入り、相手に−"+rub(v2)+"の課税をかけます。";
    case "scoreBonus": return t+"+"+rub(v)+"と、非課税+"+rub(v2)+
      "が入ります。";
    case "scoreFocus": return t+"+"+rub(v)+"入り、コペイカが"+v2+"増えます。";
    case "shieldPct": return t+"相手のそのラウンドの儲けの"+(d.pct||0)+
      "%を引く課税をかけます。";
    case "scorePct": return t+"自分のそのラウンドの儲けの"+(d.pct||0)+
      "%が追加で入ります。";
  }
  return "";
}
function roundDescFull(card){
  var re=card.def.round,v=roundValue(card);
  if(re.kind==="shield")return "毎ラウンドの開始時に、相手に−"+rub(v)+
    "の課税をかけます。";
  if(re.kind==="bonus")return "毎ラウンドの開始時に、非課税+"+rub(v)+
    "入ります。";
  if(re.kind==="focusGain")return "毎ラウンドの開始時に、自分のコペイカが"+v+"増えます。";
  if(re.kind==="focusInterest")
    return "毎ラウンドの開始時に、非課税+"+rub(v)+
      "入ります（コペイカが3枚以上なら非課税+"+rub(v+1)+"）。";
  if(re.kind==="diceBonus")return "サイコロの出目1↑。";
  if(re.kind==="recFree")
    return "ラウンドによっては、置き場のヒントをコペイカなしで見られます。";
  return "毎ラウンドの開始時に、相手のコペイカが"+v+"減ります。";
}
function shuffle(a){for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t;}return a;}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c];});}
function tensMatch(a,b){var ta=Math.floor(a/10),tb=Math.floor(b/10);return ta>0&&ta===tb;}
function onesMatch(a,b){return (a%10)===(b%10);}
/* 埋められる条件: 完全一致・一の位一致・十の位一致のいずれか。
   それ以外は破棄しかできない */
function canFill(num,drawn){
  return num===drawn||onesMatch(num,drawn)||tensMatch(num,drawn);
}
/* 自分の簡略カードの一致印用（相手カードには付けない）。
   色はメインカードのバッジと同じ（完全一致=金／一の位=青／十の位=緑）。
   十の位ボーナス使用済み・コペイカ上限のときは薄くする */
function matchKind(num,drawn){
  if(drawn===null||drawn===undefined)return null;
  if(num===drawn)return "exact";
  if(tensMatch(num,drawn))return "tens";
  if(onesMatch(num,drawn))return "ones";
  return null;
}
function matchMarkClass(actor,num,drawn){
  var k=matchKind(num,drawn);
  if(!k)return " match-none";
  var dim=(k==="tens"&&(actor.tensFocusGained||actor.focus>=CFG.focusMax))
    ?" match-dim":"";
  return " match-"+k+dim;
}
/* 手持ち駒全体（未割り当てのもの）での一致の種類。選択中の駒だけで
   なく、まだ選んでいない駒で置けるマスにもガイドを出すために使う。
   優先順位は matchKind と同じ（完全一致＞十の位＞一の位）。
   excludeIdx の駒は除く（メイン盤面では選択中の駒ぶんは
   置けるマスのボタン側で示すため） */
function handMatchKind(num,excludeIdx){
  if(!G||G.phase!=="player"||!G.choice||!G.choice.pieces)return null;
  var best=null,bestRank=0;
  ownPickIndices("player").forEach(function(i){
    if(i===excludeIdx)return;
    if(G.choice.pieces[i])return;
    var k=matchKind(num,G.roundDraws[i]);
    if(!k)return;
    var rank=k==="exact"?3:k==="tens"?2:1;
    if(rank>bestRank){bestRank=rank;best=k;}
  });
  return best;
}
function handMatchClass(num,excludeIdx){
  var k=handMatchKind(num,excludeIdx);
  if(!k)return " match-none";
  var dim=(k==="tens"&&(G.player.tensFocusGained||G.player.focus>=CFG.focusMax))
    ?" match-dim":"";
  return " match-"+k+dim;
}

var cardUidSeq=0;
function makeCard(def){
  /* 強化済み定義（複製）が渡されても、山札のカードは必ず元の定義で
     作り直す。強化はあなたの手札・候補に入った時点で別途適用する */
  if(def&&def.enhanced){var bd=baseDefById(def.id); if(bd)def=bd;}
  var nums = shuffle(Array.from({length:CFG.poolMax},function(_,i){return i+1;})).slice(0,15).sort(function(a,b){return a-b;});
  var rows=[];
  for(var r=0;r<3;r++){
    var cols = shuffle([0,1,2,3,4,5,6,7,8]).slice(0,5).sort(function(a,b){return a-b;});
    var row = Array(9).fill(null);
    cols.forEach(function(c,i){ row[c] = {num:nums[r*5+i], filled:false}; });
    rows.push(row);
  }
  return {uid:++cardUidSeq, def:def, rows:rows, rowDone:[false,false,false]};
}
function cardFilledCount(card){var n=0;card.rows.forEach(function(r){r.forEach(function(c){if(c&&c.filled)n++;});});return n;}
function rowFilledCount(card,r){var n=0;card.rows[r].forEach(function(c){if(c&&c.filled)n++;});return n;}
/* あと1個で列完成する列（4/5）だけを返す。extraByRow は選択中の
   埋め方で増える分（自分のカード用）。残り個数を常時出すのではなく、
   この列だけ帯・見出しの「あと1」・最後のマスの赤枠で示す */
function rowNearRows(card,extraByRow){
  return [0,1,2].map(function(r){
    return !card.rowDone[r]&&
      rowFilledCount(card,r)+((extraByRow&&extraByRow[r])||0)===4;
  });
}
function rowNearGridClass(nearRows){
  return nearRows.map(function(near,r){return near?" near-"+r:"";}).join("");
}
function rowNearChipHTML(nearRows){
  var n=nearRows.filter(Boolean).length;
  if(!n)return "";
  var label="あと1個で列完成"+(n>1?"する列が"+n+"つ":"")+
    "（+"+rub(CFG.rowScore)+"）";
  return '<span class="row-near-chip" role="img" aria-label="'+label+
    '" title="'+label+'">あと1'+(n>1?"×"+n:"")+"</span>";
}
function cardNumbers(card){var out=[];card.rows.forEach(function(r){r.forEach(function(c){if(c)out.push(c.num);});});return out;}
/* ===== 役（列完成時にだけ、列の5つの数字で判定して一気に入る） =====
   現行の儲け（完全一致300₽・列完成1500₽・カード効果）はそのまま残し、
   役は列完成への上乗せ。よく出る形は100₽、希少な形は300₽以上で、
   違う役同士は重なる（同じ役は1列に1回だけ、一番強い形で数える）。
   カードの数字は重複しないため「同じ数字」は、11・22のような
   ぞろ目が2つある形で扱う。金額は内部の点数（1点=100₽） */
function rowNumbers(card,r){
  var out=[];card.rows[r].forEach(function(c){if(c)out.push(c.num);});
  return out.sort(function(a,b){return a-b;});
}
function digitGroup(nums,fn){
  var groups={};
  nums.forEach(function(n){var d=fn(n);(groups[d]=groups[d]||[]).push(n);});
  var best=null;
  Object.keys(groups).forEach(function(d){
    if(!best||groups[d].length>best.length)best=groups[d];
  });
  return best||[];
}
function rowRoles(nums){
  var roles=[];
  function add(name,group,amount){
    if(amount>0&&group.length)roles.push({name:name,count:group.length,
      amount:amount,nums:group.slice()});
  }
  var ones=digitGroup(nums,function(n){return n%10;});
  add("下の位そろい",ones,ones.length>=4?5:ones.length===3?3:ones.length===2?1:0);
  var tens=digitGroup(nums,function(n){return Math.floor(n/10);});
  add("十の位そろい",tens,tens.length>=5?5:tens.length===4?2:tens.length===3?1:0);
  /* 連番: 数字そのものが続く並び（23・24・25） */
  var run=[nums[0]],bestRun=[nums[0]];
  for(var i=1;i<nums.length;i++){
    if(nums[i]===nums[i-1]+1)run.push(nums[i]);else run=[nums[i]];
    if(run.length>bestRun.length)bestRun=run.slice();
  }
  add("連番",bestRun,bestRun.length>=4?5:bestRun.length===3?3:bestRun.length===2?1:0);
  /* 下の位の連番: 下の位が続き、十の位は全部違う斜めの並び（3・14・25） */
  var bestDiag=[];
  [5,4,3].forEach(function(k){
    if(bestDiag.length)return;
    var idx=[0,1,2,3,4];
    function comb(start,picked){
      if(bestDiag.length)return;
      if(picked.length===k){
        var o=picked.map(function(n){return n%10;}).sort(function(a,b){return a-b;});
        var t=picked.map(function(n){return Math.floor(n/10);});
        var ok=o.every(function(v,j){return v===o[0]+j;})&&
          new Set(t).size===k;
        if(ok)bestDiag=picked.slice();
        return;
      }
      for(var j=start;j<idx.length;j++){
        picked.push(nums[idx[j]]);comb(j+1,picked);picked.pop();
        if(bestDiag.length)return;
      }
    }
    comb(0,[]);
  });
  add("下の位の連番",bestDiag,bestDiag.length>=5?3:bestDiag.length===4?2:bestDiag.length===3?1:0);
  var rep=nums.filter(function(n){return n>=11&&n%11===0;});
  add("ぞろ目",rep,rep.length>=3?5:rep.length===2?3:0);
  return roles.sort(function(a,b){return b.amount-a.amount;});
}
function rowRoleTotal(card,r){
  return rowRoles(rowNumbers(card,r)).reduce(function(a,x){return a+x.amount;},0);
}
function cardRoleMax(card){
  var m=0;
  for(var r=0;r<3;r++)if(!card.rowDone[r])m=Math.max(m,rowRoleTotal(card,r));
  return m;
}
function roleLabel(role){return role.name+"×"+role.count+" +"+rub(role.amount);}
function roleChipHTML(card){
  var m=cardRoleMax(card);
  if(m<=0)return "";
  return '<span class="role-chip" title="列が完成したとき、その列の役の分が上乗せされます（このカードで一番高い列は+'+
    rub(m)+'）">役 最大+'+rub(m)+'</span>';
}
function roleCellNums(card,r){
  /* 金の線は、強い役（200₽以上）と、3マス以上埋まって完成が
     近づいた列の役だけに出す。100₽の役まで常時出すと盤面が
     線だらけになって、どの役が近いのか読めなくなるため */
  var set={}, near=rowFilledCount(card,r)>=3;
  rowRoles(rowNumbers(card,r)).forEach(function(role){
    if(!near&&role.amount<2)return;
    role.nums.forEach(function(n){set[n]=true;});
  });
  return set;
}
/* ===== ミニ役（横・縦・斜めに隣り合う3マス） =====
   数字のある3マスが全部埋まった時点で、1つにつき+100₽がその場で入る
   （課税で引かれる儲け。1回の埋めで2つ以上そろったら、その数だけ入る）。
   列完成時の役とは別で、カードが終了する前に小さく入る形。
   数字のない空白マスを含む並びは対象にならない */
var MINI_DIRS=[[0,1],[1,0],[1,1],[1,-1]];
function miniTriples(card){
  /* 並びはカードの数字の配置だけで決まるので、カードに覚えておく */
  if(card._miniTriples)return card._miniTriples;
  var out=[];
  MINI_DIRS.forEach(function(d){
    for(var r=0;r<3;r++)for(var c=0;c<9;c++){
      var cells=[],ok=true;
      for(var k=0;k<3;k++){
        var rr=r+d[0]*k, cc=c+d[1]*k;
        if(rr<0||rr>2||cc<0||cc>8||!card.rows[rr][cc]){ok=false;break;}
        cells.push([rr,cc]);
      }
      if(ok)out.push(cells);
    }
  });
  card._miniTriples=out;
  return out;
}
/* このマスを埋めるとそろうミニ役の数。extraFilled は一緒に選んでいる
   他の埋め方（"r-c" の集合）で、合わせてそろう場合も数える。
   すでに埋まっているマスは「埋めるとそろう」対象ではないので0。
   閉じたマスを数え直して、そろった並びを二重に扱わないため */
function miniCompleteCount(card,r,c,extraFilled){
  var target=card.rows[r]&&card.rows[r][c];
  if(!target||target.filled)return 0;
  var n=0;
  miniTriples(card).forEach(function(cells){
    var has=false,others=0;
    cells.forEach(function(p){
      if(p[0]===r&&p[1]===c)has=true;
      else if(card.rows[p[0]][p[1]].filled||
              (extraFilled&&extraFilled[p[0]+"-"+p[1]]))others++;
    });
    if(has&&others===2)n++;
  });
  return n;
}
/* このマスを埋めると「あと1マスでミニ役」になる並びの数（AIの評価用） */
function miniSetupCount(card,r,c){
  var n=0;
  miniTriples(card).forEach(function(cells){
    var has=false,filled=0,open=0;
    cells.forEach(function(p){
      if(p[0]===r&&p[1]===c)has=true;
      else if(card.rows[p[0]][p[1]].filled)filled++;
      else open++;
    });
    if(has&&filled===1&&open===1)n++;
  });
  return n;
}
/* 盤面表示用: あと1マスでミニ役がそろうマス（near）と、
   そろったミニ役に含まれるマス（done）の集合 */
function miniCellSets(card,extraFilled){
  var near={},done={};
  function isFilled(p){
    return card.rows[p[0]][p[1]].filled||
      (extraFilled&&extraFilled[p[0]+"-"+p[1]]);
  }
  miniTriples(card).forEach(function(cells){
    var filled=cells.filter(isFilled);
    if(filled.length===3)
      cells.forEach(function(p){done[p[0]+"-"+p[1]]=true;});
    else if(filled.length===2)
      cells.forEach(function(p){
        if(!isFilled(p))near[p[0]+"-"+p[1]]=true;});
  });
  return {near:near,done:done};
}

