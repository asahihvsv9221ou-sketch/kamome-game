"use strict";
/* 相手の名前: 『かもめ』最終場（第四幕の終わり、ロトのあとの
   場面）にいる人物から、対戦ごとにランダムで選ぶ。最終場にいるのは
   アルカージナ・ポリーナ・アンドレーエヴナ・ヤーコフ（瓶を持って
   入る）・マーシャ・シャムラーエフ・トリゴーリンと、先に入って
   いるドールンの7人。主人公は不運のヤーコフなので、相手の候補は
   ヤーコフを除く6人。トレープレフは退場後、ニーナと
   メドヴェージェンコは先に帰り、ソーリンは車椅子で運ばれて
   いない。表示はロシア語で、相手の顔／カードの横に出す。
   ログや内部の呼び方は「相手」のまま（名前は表示だけ） */
/* icon は魔改造版の相手アイコンの種類（名前ごとに1種類）。
   女3人・男3人で、性別と人物が小さな顔でも分かるよう、髪型・
   髭・眼鏡などの違いだけで分ける。アイコンはおまけ表示なので、
   大きさと置き場所は従来のまま変えない */
var FOE_NAMES=[
  {ru:"Аркадина",gender:"f",icon:"arkadina"},
  {ru:"Тригорин",gender:"m",icon:"trigorin"},
  {ru:"Шамраев",gender:"m",icon:"shamraev"},
  {ru:"Полина Андреевна",gender:"f",icon:"polina"},
  {ru:"Маша",gender:"f",icon:"masha"},
  {ru:"Дорн",gender:"m",icon:"dorn"}
];
var lastFoeNameRu=null;
function pickFoeName(){
  var pool=FOE_NAMES.filter(function(n){return n.ru!==lastFoeNameRu;});
  var pick=pool[Math.floor(Math.random()*pool.length)];
  lastFoeNameRu=pick.ru;
  return pick;
}
function foeNameObj(ru){
  for(var i=0;i<FOE_NAMES.length;i++)
    if(FOE_NAMES[i].ru===ru)return FOE_NAMES[i];
  return null;
}
function foeDisplayName(){
  return (G&&G.foeName)?G.foeName:"相手";
}
/* 相手の見出し表示: 「相手」の横にロシア語の名前を添える。
   お金メーターだけは名前を出さず「相手」のままにする */
function foeLabel(){
  var name=foeDisplayName();
  return name==="相手"?"相手":"相手 "+name;
}

/* ===== ステージ制（魔改造ロトのみ。全6ステージ） =====
   ステージごとに相手が固定で、相手は初期資金ボーナスを持つ。
   勝つと次のステージが解禁され、負けたら同じステージに
   再挑戦する（ステージ解禁・解禁済みカード・対戦数などの
   進行は負けても保持される）。クリア済みステージはホームの
   ステージ表示の ‹ › で切り替えて遊び直せる。未解禁の
   ステージには切り替えられない。
   bonus は₽表示の額で、内部の点数では bonus/100 点を相手の
   初期スコアに足す。
   クリア可能性の検証（AI同士・各600戦、対戦数ベースの解禁が
   進んだ状態＝全段階解禁で計測）: プレイヤー勝率はステージ1
   （+0₽）48.2%で、変更前の現行バランス（49.5%、200戦）と
   同程度。ステージ2（+200₽）46.3%／ステージ3（+400₽）
   41.8%／ステージ4（+600₽）37.2%／ステージ5（+800₽）
   38.0%／ステージ6（+1000₽）40.5%と、最終ステージでも
   目安の15%を大きく上回ったため、ボーナス額は当初案を
   そのまま採用した（調整なし）。後半で勝率が下がりきらない
   のは、差が開くと逆転補正（サイコロ+1〜2・課税+100₽・
   補充で強い段階が出やすい）が働くため */
/* bias は相手の山札の傾向（カテゴリごとの枚数の倍率）。
   相手の山札は v0.28.0 からあなたの山札と別に組み、通常カードの
   枚数をカテゴリごとに寄せたうえで、その相手専用のカード
   （FOE_CARD_DEFS）を加える。あなたの山札は従来どおり。
   biasLabel はルール表示用の傾向の言い方 */
var STAGES=[
  {icon:"masha",    ru:"Маша",             bonus:0,
   bias:{atk:0.75,def:0.75,heal:1.5,dis:0.5,comp:1.25},
   biasLabel:"非課税寄り"},
  {icon:"polina",   ru:"Полина Андреевна", bonus:200,
   bias:{atk:0.85,def:0.85,heal:1.25,dis:0.75,comp:1.5},
   biasLabel:"複合（コペイカ）寄り"},
  {icon:"shamraev", ru:"Шамраев",          bonus:400,
   bias:{atk:0.8,def:1.6,heal:0.7,dis:1.25,comp:0.9},
   biasLabel:"課税寄り"},
  {icon:"dorn",     ru:"Дорн",             bonus:600,
   bias:{atk:0.9,def:1.0,heal:1.5,dis:0.6,comp:1.3},
   biasLabel:"非課税・複合寄り"},
  {icon:"trigorin", ru:"Тригорин",         bonus:800,
   bias:{atk:1.6,def:0.85,heal:0.8,dis:0.8,comp:1.2},
   biasLabel:"儲け寄り"},
  {icon:"arkadina", ru:"Аркадина",         bonus:1000,
   bias:{atk:1.4,def:1.4,heal:0.75,dis:1.1,comp:1.3},
   biasLabel:"儲け・課税・複合の全部入り"}
];
/* ===== 相手AIの強さ（ステージ別。v0.32.0） =====
   相手の強さは、初期資金ボーナス・専用カード・山札の傾向とは
   別に、判断の質でも段階差を付けた。err は判断1回ごとのミスの
   確率: ミスをすると最善手ではなく代替手になる（ドラフトは
   無作為な駒、配置は無作為なマスや不要な破棄、カード選びは
   無作為な候補、コペイカとアイテムは見送り）。pro は最終
   ステージ用の判断の格上げで、配置は残り駒全部の置き方の
   組み合わせを試し置きの実額（儲け・非課税・課税・コペイカを
   金額換算したもの）で総当たり評価して選び、ドラフトは続きの
   相手手も実額評価で読んで駒の組の実額で比べ、カード選びは
   効果収入の期待値まで見る。強制割当も実額の差で判断する。
   段階は両端から決めた: 最終ステージはプレイヤー勝率20%台、
   ステージ1はおすすめ追従プレイヤーが90%以上勝てる弱さで、
   間はほぼ等間隔。実測値は設定冒頭の v0.32.0 の記録を参照。
   あなたの判断（おすすめ表示・見込み・シミュレーションの
   あなた側AI）は従来どおりで変えていない */
var FOE_SKILL=[
  {err:0.56,pro:false}, /* ステージ1 Маша: ほぼ勝てる弱さ */
  {err:0.35,pro:false}, /* ステージ2 Полина Андреевна */
  {err:0.22,pro:false}, /* ステージ3 Шамраев */
  {err:0.16,pro:false}, /* ステージ4 Дорн */
  {err:0.02,pro:false}, /* ステージ5 Тригорин */
  {err:0,pro:true}      /* ステージ6 Аркадина: 判断の格上げ */
];
function foeSkill(){
  if(!G||typeof G.stageIndex!=="number")return {err:0,pro:false};
  return FOE_SKILL[Math.max(0,Math.min(FOE_SKILL.length-1,G.stageIndex))];
}
/* 相手がこの判断でミスをするか */
function foeMisses(){ return Math.random()<foeSkill().err; }
/* 相手のカード選び（配布・補充）: 通常は最善の候補、ミスのときは
   無作為な候補、pro のときは効果の実額まで見た評価で選ぶ */
function foeCardIndex(cards){
  if(!cards||!cards.length)return 0;
  if(foeMisses())return Math.floor(Math.random()*cards.length);
  if(foeSkill().pro){
    var best=0,bestScore=-Infinity;
    cards.forEach(function(card,i){
      var sc=cardChoiceScorePro(card);
      if(sc>bestScore){bestScore=sc;best=i;}
    });
    return best;
  }
  return bestCardIndex(cards,G.enemy);
}
/* カード選びの格上げ評価: 従来の評価に、袋に残っている数字の
   マスについて「完全一致の実額（完全一致＋発動するカード効果）
   ×残り枚数」を足す */
function cardChoiceScorePro(card){
  var sc=cardChoiceScore(card)+refillCardRecommendValue(card)*22;
  cardNumbers(card).forEach(function(n){
    var left=G.poolCounts[n]||0;
    if(left<=0)return;
    var e={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
    if(fillTriggerFires(card,true,n,1,1,false,false))
      planEffectAmounts(G.enemy,card,e);
    sc+=(CFG.exactScore+e.score+e.bonus+e.shield)*left*14;
  });
  return sc;
}
/* ドラフト評価の格上げ: 従来の評価に、自分の最善の埋め方で
   発動するカード効果の実額と、相手の完全一致を止める実額を足す */
function draftScorePro(actor,opp,number){
  var sc=draftScore(actor,opp,number);
  function effectPay(a,opt){
    if(!opt||!opt.exact)return 0;
    var e={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
    if(fillTriggerFires(opt.card,true,number,
        rowFilledCount(opt.card,opt.r)+1,cardFilledCount(opt.card)+1,
        adjacentFilled(opt.card,opt.r,opt.c),
        rowFilledCount(opt.card,opt.r)===4))
      planEffectAmounts(a,opt.card,e);
    return e.score+e.bonus+e.shield;
  }
  sc+=effectPay(actor,bestFill(actor,number))*55;
  sc+=effectPay(opp,bestFill(opp,number))*40;
  return sc;
}
/* 相手のドラフトの評価（pro のステージだけ格上げを使う） */
function foeDraftScore(actor,opp,number){
  return foeSkill().pro?draftScorePro(actor,opp,number)
    :draftScore(actor,opp,number);
}
/* 駒の組の価値（格上げ評価）: 各駒の最善の埋め方の実際の
   見込み額の合計。一の位・十の位の特典は組の中で1回だけ数える */
function pieceSetGain(actor,idxs){
  var total=0;
  var onesUsed=actor.onesShieldGained, tensUsed=actor.tensFocusGained;
  idxs.forEach(function(i){
    var n=G.roundDraws[i], opt=bestFill(actor,n);
    if(!opt){ total+=actor.focus<CFG.focusMax?0.9:0.2; return; }
    var e={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
    if(opt.exact)e.score+=CFG.exactScore;
    if(rowFilledCount(opt.card,opt.r)===4)
      e.score+=CFG.rowScore+rowRoleTotal(opt.card,opt.r);
    e.score+=miniCompleteCount(opt.card,opt.r,opt.c)*CFG.miniRoleScore;
    if(fillTriggerFires(opt.card,opt.exact,n,
        rowFilledCount(opt.card,opt.r)+1,cardFilledCount(opt.card)+1,
        adjacentFilled(opt.card,opt.r,opt.c),
        rowFilledCount(opt.card,opt.r)===4))
      planEffectAmounts(actor,opt.card,e);
    if(!opt.exact&&opt.ones&&!onesUsed){
      onesUsed=true; e.shield+=shieldAmount(actor,1); }
    if(!opt.exact&&opt.tens&&!tensUsed){ tensUsed=true; e.focus+=1; }
    total+=e.score+e.bonus+e.shield*0.85+e.focus*1.25+
      scoreCell(actor,opt,n)*0.004;
  });
  return total;
}
/* ドラフトの格上げ判断: 候補を取ったあとのドラフトの続きを
   両者とも従来の評価で進めてみて、そろう駒の組の実額で比べる */
function proDraftIndex(){
  if(!G.draft||!G.draft.order||!G.draft.order.length)return null;
  var taken=draftTakenIndices();
  var open=G.roundDraws.map(function(_,i){return i;})
    .filter(function(i){return taken.indexOf(i)<0;});
  if(!open.length)return null;
  if(open.length===1)return open[0];
  var bestIdx=null,bestVal=-Infinity;
  open.forEach(function(cand){
    var mine=(G.draft.picks.enemy||[]).concat([cand]);
    var theirs=(G.draft.picks.player||[]).slice();
    var rest=open.filter(function(i){return i!==cand;});
    var turn=G.draft.turn+1;
    while(turn<draftTargetPicks()&&rest.length){
      var picker=G.draft.order[turn%2];
      var actor=picker==="enemy"?G.enemy:G.player;
      var opp=picker==="enemy"?G.player:G.enemy;
      var bi=null,bs=-Infinity;
      rest.forEach(function(i){
        var sc=(picker==="enemy"&&foeSkill().pro)
          ?draftScorePro(actor,opp,G.roundDraws[i])
          :draftScore(actor,opp,G.roundDraws[i]);
        if(sc>bs){bs=sc;bi=i;}
      });
      if(bi===null)break;
      if(picker==="enemy")mine.push(bi); else theirs.push(bi);
      rest=rest.filter(function(i){return i!==bi;});
      turn++;
    }
    var val=pieceSetGain(G.enemy,mine)-
      pieceSetGain(G.player,theirs)*1.0;
    if(val>bestVal){bestVal=val;bestIdx=cand;}
  });
  return bestIdx;
}
/* あなたのこのラウンドの儲けの見込み（格上げ判断用）:
   ドラフトで取った駒とカードから、実際の見込み額で見積もる。
   駒もカードも公開情報なので、相手が見てもおかしくない範囲 */
function foeExpectedGain(){
  var total=0;
  ownPickIndices("player").forEach(function(i){
    var n=G.roundDraws[i], opt=bestFill(G.player,n);
    if(!opt)return;
    var e={score:0,bonus:0,shield:0,focus:0,steal:0,dice:false};
    if(opt.exact)e.score+=CFG.exactScore;
    if(rowFilledCount(opt.card,opt.r)===4)
      e.score+=CFG.rowScore+rowRoleTotal(opt.card,opt.r);
    e.score+=miniCompleteCount(opt.card,opt.r,opt.c)*CFG.miniRoleScore;
    if(fillTriggerFires(opt.card,opt.exact,n,
        rowFilledCount(opt.card,opt.r)+1,cardFilledCount(opt.card)+1,
        adjacentFilled(opt.card,opt.r,opt.c),
        rowFilledCount(opt.card,opt.r)===4))
      planEffectAmounts(G.player,opt.card,e);
    total+=e.score;
  });
  return total;
}
