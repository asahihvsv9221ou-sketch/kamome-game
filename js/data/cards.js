"use strict";
/* ===== カード定義（20種。round = 毎ラウンド開始時効果）
   段階はN／R／SR／SSRの4段階で、tierが段階、
   copies = 山札に入る枚数（もとの12種はN8／R5／SR2／SSR1、
   あとから加わった8種はN4／R2／SR2。計66枚で、段階ごとの
   合計はN28／R25／SR10／SSR3、割合はN約42%／R約38%／
   SR約15%／SSR約5%）。
   割り当てはAI同士のシミュレーションで測った1ラウンドあたりの
   実効量（儲け・非課税・課税・コペイカなどの換算値）の順で、
   SSRほど1枚あたり強い代わりに出にくい。自分の配布・補充候補で
   SSRを目にするのは1試合で出るか出ないか程度（約54%）。
   系統の色は旧仕様のまま（儲け=赤／課税=青／非課税=緑／妨害=紫／
   複合=橙）。kind: score=儲け（相手の課税で引かれる）/
   bonus=非課税（課税で引かれない）/ shield=相手にかける課税/
   shieldPct=相手のそのラウンドの儲けの pct% を引く課税/
   scorePct=自分のそのラウンドの儲けの pct% が追加で入る儲け。
   %系は割合そのものが強さなので段階の金額上乗せは付けない
   （tierBonus が 0 を返す）。強さの検証は設定冒頭の v0.23.0 参照。
   非課税は課税で引かれない代わりに、同条件の儲けより額面を
   小さくしてある（完全上位互換にしないため）。
   trigger: exact=完全一致で閉じる度 / fill=数字を閉じる度 /
   rowProg=同じ列で数字を2個閉じる度 / cardProg=数字を3個閉じる度。
   重複の基準: 発動条件×種類（kind）×実効額がすべて同じカードは
   作らない。たとえば大口取引（cardProg・儲け500₽）と棚ぼた
   （cardProg・非課税400₽）は条件は同じでも種類と金額が違う。
   今後のカード強化でも、強化後の効果が既存カードと同一になる
   組み合わせは絶対に避けること ===== */
var CARD_DEFS = [
  {id:"atk1", name:"出来高払い", cat:"atk",  catLabel:"儲け",     trigger:"exact",   kind:"scorePct",      pct:40, value:0, tier:"SR",  copies:2},
  {id:"atk2", name:"列の商売",   cat:"atk",  catLabel:"儲け",     trigger:"rowProg", kind:"score",         value:3, tier:"N",   copies:8},
  {id:"atk3", name:"大口取引",   cat:"atk",  catLabel:"儲け",     trigger:"cardProg",kind:"score",         value:5, tier:"R",   copies:5},
  {id:"def1", name:"小口課税",   cat:"def",  catLabel:"課税",     trigger:"fill",    kind:"shield",        value:1, tier:"SSR", copies:1,
   round:{kind:"shield", value:1}},
  {id:"def2", name:"列の課税",   cat:"def",  catLabel:"課税",     trigger:"rowProg", kind:"shield",        value:3, tier:"N",   copies:8},
  {id:"def3", name:"比例課税",   cat:"def",  catLabel:"課税",     trigger:"exact",   kind:"shieldPct",     pct:50, value:0, tier:"SR",  copies:2},
  {id:"heal1",name:"副収入",     cat:"heal", catLabel:"非課税", trigger:"rowProg", kind:"bonus",         value:2, tier:"SSR", copies:1,
   round:{kind:"bonus", value:1}},
  {id:"heal2",name:"棚ぼた",     cat:"heal", catLabel:"非課税",   trigger:"cardProg",kind:"bonus",         value:3, tier:"SR",  copies:2},
  {id:"dis1", name:"数字泥棒",   cat:"dis",  catLabel:"妨害",     trigger:"exact",   kind:"disFocusShield",value:2, value2:1, tier:"R",   copies:5},
  {id:"dis2", name:"取引停止",   cat:"dis",  catLabel:"妨害",     trigger:"rowProg", kind:"disDice",       value:1, tier:"R",   copies:5,
   round:{kind:"focusDrain", value:1}},
  {id:"comp1",name:"商売上手",   cat:"comp", catLabel:"複合",     trigger:"exact",   kind:"scoreShield",   value:1, value2:1, tier:"SSR", copies:1,
   round:{kind:"focusGain", value:1}},
  {id:"comp2",name:"二重収入",   cat:"comp", catLabel:"複合",     trigger:"rowProg", kind:"scoreBonus",    value:1, value2:1, tier:"N",   copies:8},
  /* あとから加わった8種（v0.23.xまで試作扱いだったもの。
     v0.24.0で正式採用）。発動条件:
     adjacent=埋まったマスの隣を閉じる度 / exactOdd=奇数で完全一致 /
     discard=駒を破棄する度 / rowDoneAny=列が完成する度。
     毎ラウンド効果の種類: focusInterest=コペイカ3枚以上で非課税が
     増える / diceBonus=サイコロ+1 / recFree=ヒントが無料になることがある。
     枚数は既存カードが薄まりすぎないよう少なめ（R2枚） */
  {id:"proto1",name:"隣の商売",  cat:"atk",  catLabel:"儲け",     trigger:"adjacent",kind:"score",         value:3, tier:"R",   copies:2},
  {id:"proto2",name:"奇数商売",  cat:"heal", catLabel:"非課税", trigger:"exactOdd",kind:"bonus",         value:4, tier:"SR",  copies:2},
  {id:"proto3",name:"捨て値",    cat:"heal", catLabel:"非課税", trigger:"discard", kind:"bonus",         value:4, tier:"R",   copies:2},
  {id:"proto4",name:"列の祝い",  cat:"comp", catLabel:"複合",     trigger:"rowDoneAny",kind:"scoreBonus",  value:3, value2:2, tier:"SR",  copies:2},
  {id:"proto5",name:"コペイカの利子",cat:"heal", catLabel:"非課税", trigger:"cardProg",kind:"bonus",         value:3, tier:"R",   copies:2,
   round:{kind:"focusInterest", value:1}},
  {id:"proto6",name:"サイコロ細工",cat:"def",catLabel:"課税",     trigger:"rowProg", kind:"shield",        value:2, tier:"R",   copies:2,
   round:{kind:"diceBonus", value:1}},
  {id:"proto7",name:"見切り",    cat:"comp", catLabel:"複合",     trigger:"exact",   kind:"score",         value:1, tier:"R",   copies:2,
   round:{kind:"recFree", value:1}},
  {id:"proto8",name:"コペイカ商売",  cat:"comp", catLabel:"複合",     trigger:"exact",   kind:"scoreFocus",    value:2, value2:1, tier:"N",   copies:4}
];
/* ===== 第2弾: 駒スキン／勝利時のカード強化 =====
   駒スキンは魔改造ロトの対戦を1戦終えるごとに、勝敗に
   関係なく、リストの順（氷の結晶→金貨→太鼓→かもめ→
   サモワール→アヒル→マトリョーシカ）に未入手のものが
   1つずつ手に入る。選んだ1種が通常ロト・魔改造ロト・
   おみくじの駒すべてに適用される。強化は勝利時に候補3つから
   1つ選んで適用でき、カード種ごとに1段階まで（重ね掛けなし）。
   強化はすべてトレードオフ型（条件を厳しくする代わりに金額を
   上げる／カテゴリを変える代わりに金額を下げる等）で、強化後の
   発動条件×種類×実効額が既存カード（未強化・強化済み含む）の
   どれとも同一にならないよう定義してある（機械照合済み） */
/* 駒スキン定義（解放順）。木の樽は初期所持。対戦を1戦
   終えるごとに、この並びの順で未入手のものが1つずつ
   手に入る（氷の結晶→金貨→太鼓→かもめ→サモワール→
   アヒル→マトリョーシカ） */
var SKINS=[
  {id:"wood",       name:"木の樽"},
  {id:"ice",        name:"氷の結晶"},
  {id:"coin",       name:"金貨"},
  {id:"taiko",      name:"太鼓"},
  {id:"seagull",    name:"かもめ"},
  {id:"samovar",    name:"サモワール"},
  {id:"duck",       name:"アヒル"},
  {id:"matryoshka", name:"マトリョーシカ"}
];
function skinById(id){
  for(var i=0;i<SKINS.length;i++)if(SKINS[i].id===id)return SKINS[i];
  return null;
}
var SKIN_KEY="loto-skins-v2";
var skinState=(function(){
  var d={owned:["wood"],current:"wood"};
  if(IS_SIM)return d;
  try{
    var raw=localStorage.getItem(SKIN_KEY);
    if(raw){
      var p=JSON.parse(raw);
      if(p&&Array.isArray(p.owned)){
        p.owned.forEach(function(id){
          if(skinById(id)&&d.owned.indexOf(id)<0)d.owned.push(id);
        });
      }
      if(p&&skinById(p.current)&&d.owned.indexOf(p.current)>=0)
        d.current=p.current;
    }
  }catch(e){}
  return d;
})();
function saveSkins(){
  try{localStorage.setItem(SKIN_KEY,JSON.stringify(skinState));}
  catch(e){}
}
function currentSkinId(){return skinState.current;}
function skinOwned(id){return skinState.owned.indexOf(id)>=0;}
/* 次に手に入るスキン（リストの順で最初の未入手）。なければ null */
function nextLockedSkin(){
  for(var i=0;i<SKINS.length;i++)
    if(!skinOwned(SKINS[i].id))return SKINS[i];
  return null;
}
/* 対戦を1戦終えたときの解放: 次のスキンを1つ手に入れる */
function unlockNextSkin(){
  var s=nextLockedSkin();
  if(!s)return null;
  skinState.owned.push(s.id);
  saveSkins();
  return s;
}
function selectSkin(id){
  if(!skinOwned(id))return false;
  skinState.current=id;
  saveSkins();
  return true;
}
/* カード強化の定義: カード種ごとの上書き項目だけを持つ。
   変更しない項目は元の定義のまま。round:null は毎ラウンド効果の
   削除（代償）。強化後の効果文は effectDescFull 等が定義から
   そのまま生成するので、表示と実処理は常に一致する */
var ENHANCEMENTS={
  /* 出来高払い: 完全一致の度→3個閉じる度（厳しく）で 40%→60% */
  atk1:{trigger:"cardProg",pct:60},
  /* 列の商売: 非課税化する代わりに 300₽→200₽ */
  atk2:{kind:"bonus",value:2},
  /* 大口取引: 500₽→400₽になる代わりに課税100₽も付く */
  atk3:{kind:"scoreShield",value:4,value2:1},
  /* 小口課税: 毎ラウンドの課税を失う代わりに 300₽→400₽ */
  def1:{value:2,round:null},
  /* 列の課税: 2個閉じる度→3個閉じる度（厳しく）で 300₽→500₽ */
  def2:{trigger:"cardProg",value:5},
  /* 比例課税: 閉じる度に発動する代わりに 50%→30% */
  def3:{trigger:"fill",pct:30},
  /* 副収入: 2個閉じる度→3個閉じる度（厳しく）で 400₽→500₽ */
  heal1:{trigger:"cardProg",value:3},
  /* 棚ぼた: 非課税でなくなる（課税対象の儲け化）代わりに 400₽→600₽ */
  heal2:{kind:"score",value:5},
  /* 数字泥棒: コペイカ奪いを失う代わりに課税 200₽→300₽ */
  dis1:{kind:"shield",value:3,value2:0},
  /* 取引停止: 2個閉じる度→完全一致の度（厳しく）で コペイカ+1→+2 */
  dis2:{trigger:"exact",value:2},
  /* 商売上手: 自分の儲け 300₽→200₽、代わりに課税 100₽→200₽ */
  comp1:{value:0,value2:2},
  /* 二重収入: 2個閉じる度→3個閉じる度（厳しく）で 儲け100₽→200₽ */
  comp2:{trigger:"cardProg",value:2},
  /* 隣の商売: 隣を閉じる度→完全一致の度（厳しく）で 300₽→400₽ */
  proto1:{trigger:"exact",value:4},
  /* 奇数商売: 偶数でも発動する代わりに 500₽→400₽ */
  proto2:{trigger:"exact",value:3},
  /* 捨て値: 非課税でなくなる代わりに 400₽→500₽ */
  proto3:{kind:"score",value:5},
  /* 列の祝い: 儲け400₽→300₽、代わりに非課税 200₽→300₽ */
  proto4:{value:2,value2:3},
  /* コペイカの利子: 非課税でなくなる＆毎ラウンドの利子を失う
     代わりに 300₽→400₽ */
  proto5:{kind:"score",value:4,round:null},
  /* サイコロ細工: 2個閉じる度→3個閉じる度（厳しく）で 200₽→400₽ */
  proto6:{trigger:"cardProg",value:4},
  /* 見切り: ヒント無料を失う代わりに 100₽→200₽ */
  proto7:{value:2,round:null},
  /* コペイカ商売: 儲け200₽→100₽、代わりにコペイカ +1→+2 */
  proto8:{value:1,value2:2}
};
var ENH_KEY="loto-enh-v1";
var ownedEnhancements=(function(){
  var o={};
  if(IS_SIM)return o;
  try{
    var raw=localStorage.getItem(ENH_KEY);
    var p=raw?JSON.parse(raw):null;
    if(p&&typeof p==="object")
      CARD_DEFS.forEach(function(d){if(p[d.id])o[d.id]=true;});
  }catch(e){}
  return o;
})();
function saveEnhancements(){
  try{localStorage.setItem(ENH_KEY,JSON.stringify(ownedEnhancements));}
  catch(e){}
}
/* 強化済み定義を作る（元の定義は書き換えず、複製に上書きする） */
function enhancedDefFor(base){
  var e=ENHANCEMENTS[base.id];
  if(!e)return base;
  var d={};
  for(var k in base)d[k]=base[k];
  ["trigger","kind","value","value2","pct"].forEach(function(key){
    if(key in e)d[key]=e[key];
  });
  if("round" in e){
    if(e.round)d.round={kind:e.round.kind,value:e.round.value};
    else delete d.round;
  }
  d.enhanced=true;
  return d;
}
function baseDefById(id){
  for(var i=0;i<CARD_DEFS.length;i++)if(CARD_DEFS[i].id===id)return CARD_DEFS[i];
  return null;
}
/* あなたの手札・候補に入ったカードへ強化を適用する。
   相手のカードには適用しない（山札は共通でも、強化はあなたの
   カード種だけの性質変化）。捨て札から山札へ戻るときは makeCard が
   元の定義で作り直すので、強化が相手へ漏れることはない */
function applyEnhancementToCard(card){
  if(!card||!card.def)return;
  if(ownedEnhancements[card.def.id]&&ENHANCEMENTS[card.def.id])
    card.def=enhancedDefFor(card.def);
}
function enhChipHTML(d){
  return d&&d.enhanced?'<span class="enh-chip">強化</span>':"";
}
