"use strict";
/* ===== おみくじ（おまけ） =====
   1日1回だけ引ける。引いた日付と番号は端末に保存し、その日は
   結果を表示し続けて引き直しできない。日付が変わればまた引ける。
   ロシアのロト占い（гадание на лото）を元にした形。袋から駒を
   1個引き、数字の各位を足して一桁にして占う。ただし
   1・7・8・11・19・21・44・50・60・69・77・80・88・90は
   足さずに、特別な数字としてそのまま占う。占いの言葉は短く自作。
   引いた駒の番号と通称（普通のロトと同じ通称。定まっていない
   番号はその旨）も出す。対戦・保存には影響しない */
var OMIKUJI_SPECIAL={
  1:["最初の一本","刺した場所が、今日の中心になる。"],
  7:["斧の一振り","切る場所を決めれば、道は開く。"],
  8:["入れ子","開けた中にも、まだ何か入っている。"],
  11:["リズム","拍子を刻むと、足取りがそろう。"],
  19:["あと一歩","二十まであと一歩。数え直してから進む。"],
  21:["ちょうどいい","欲張らず、ちょうどいい所で止める。"],
  44:["もう一つの席","座る場所は、探せばもう一つある。"],
  50:["半分","半分まで来た。残りは思うより短い。"],
  60:["休む日","休むのも仕事のうち。堂々と休む。"],
  69:["行ったり来たり","行ったり来たりの中に、答えが転がっている。"],
  77:["小さく切る","小さく切って、小さく進めばいい。"],
  80:["先人の一言","経験者の一言を、今日は素直に聞く。"],
  88:["並ぶもの","似たものが並ぶ日。違いを見つける。"],
  90:["長く続ける","ゆっくりでいい。長く続けた者が残る。"]
};
var OMIKUJI_ROOT={
  1:["はじまり","小さく始めたことが、思ったより遠くまで届く。"],
  2:["あいだ","二つの間で迷ったら、急がず両方を聞く。"],
  3:["ひろがり","人に話すと、話が少し大きくなる。"],
  4:["足場","地味な片付けが、あとの楽を作る。"],
  5:["うごき","予定外の寄り道に、拾いものがある。"],
  6:["めぐり","貸した親切が、別の形で戻ってくる。"],
  7:["ひとり時間","一人で考える時間が、答えを連れてくる。"],
  8:["みのり","積んだ分だけ、ちゃんと返ってくる。"],
  9:["しめくくり","終わらせる勇気が、次を開ける。"]
};
function omikujiRoot(num){
  var n=num;
  while(n>9){
    var sum=0,m=n;
    while(m>0){sum+=m%10;m=Math.floor(m/10);}
    n=sum;
  }
  return n;
}
function omikujiCalcText(num){
  if(OMIKUJI_SPECIAL[num])return "特別な数字・足さずにそのまま占う";
  if(num<10)return "一桁・そのまま占う";
  var steps=[],n=num;
  while(n>9){
    var digits=String(n).split(""),sum=0;
    digits.forEach(function(d){sum+=+d;});
    steps.push(digits.join("＋")+"＝"+sum);
    n=sum;
  }
  return steps.join(" → ")+" で占う";
}
/* 1日1回の保存: 引いた日付（端末のローカル日付）と番号を端末に残す */
var OMIKUJI_DAILY_KEY="loto-omikuji-daily-v1";
function omikujiToday(){
  var d=new Date();
  var m=d.getMonth()+1,day=d.getDate();
  return d.getFullYear()+"-"+(m<10?"0":"")+m+"-"+(day<10?"0":"")+day;
}
function loadOmikujiDaily(){
  try{
    var raw=localStorage.getItem(OMIKUJI_DAILY_KEY);
    if(!raw)return null;
    var d=JSON.parse(raw);
    if(!d||typeof d.date!=="string"||
       typeof d.num!=="number"||d.num<1||d.num>90)return null;
    return d;
  }catch(e){return null;}
}
function saveOmikujiDaily(num){
  try{
    localStorage.setItem(OMIKUJI_DAILY_KEY,
      JSON.stringify({date:omikujiToday(),num:num}));
  }catch(e){}
}
/* 保存と現在の状態をそろえる: 今日引いた分があれば結果表示にし、
   日付が変わっていたら引ける状態に戻す。揺らしている最中は触らない */
function syncOmikujiDaily(){
  if(omikuji.phase==="shaking")return;
  var saved=loadOmikujiDaily();
  if(saved&&saved.date===omikujiToday()){
    omikuji.num=saved.num;
    omikuji.phase="revealed";
    omikuji.history=[saved.num];
  }else if(omikuji.phase==="revealed"){
    omikuji.phase="ready";
    omikuji.num=null;
    omikuji.history=[];
  }else if(saved){
    omikuji.num=null;
    omikuji.history=[];
  }
}
function openOmikuji(){
  syncOmikujiDaily();
  omikujiHelp=false;
  homeOmikuji=true;
  omikujiFocusPending=true;
  render();
}
function closeOmikuji(){
  if(omikujiTimer){clearTimeout(omikujiTimer);omikujiTimer=null;}
  if(omikuji.phase==="shaking"){omikuji.phase="ready";omikuji.num=null;}
  homeOmikuji=false;
  render();
  var btn=document.querySelector('[data-act="home-omikuji"]');
  if(btn&&btn.focus)btn.focus({preventScroll:true});
}
function drawOmikuji(){
  syncOmikujiDaily();
  if(omikuji.phase!=="ready")return;
  omikuji.num=1+Math.floor(Math.random()*90);
  omikuji.phase="shaking";
  seDraw();
  render();
  var reduced=window.matchMedia&&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  omikujiTimer=setTimeout(function(){
    omikujiTimer=null;
    omikuji.phase="revealed";
    seReveal();
    saveOmikujiDaily(omikuji.num);
    omikuji.history=[omikuji.num];
    omikujiFocusPending=true;
    render();
  },reduced?60:950);
}
function omikujiOverlayHTML(){
  syncOmikujiDaily();
  var phase=omikuji.phase,num=omikuji.num;
  var stageCls=phase==="shaking"?"spinning":
    phase==="revealed"?"revealed":"pre";
  var result;
  if(phase==="revealed"&&num!==null){
    var call=CLASSIC_CALLS[num];
    var special=OMIKUJI_SPECIAL[num];
    var fortune=special||OMIKUJI_ROOT[omikujiRoot(num)];
    result='<div class="omikuji-num">'+num+"番</div>"+
      (call
        ?'<div class="omikuji-call">通称：<span class="ru" lang="ru">'+
          esc(call[0])+"</span>（"+esc(call[1])+"）</div>"
        :'<div class="omikuji-call none">通称は定まっていない番号</div>')+
      '<div class="omikuji-fortune"><div class="omikuji-fortune-title">'+
      esc(fortune[0])+
      (special?'<span class="omikuji-special-chip">特別な数字</span>':"")+
      '</div><p class="omikuji-phrase">'+esc(fortune[1])+"</p></div>"+
      '<div class="omikuji-calc">'+esc(omikujiCalcText(num))+"</div>"+
      '<div class="omikuji-daily-note">今日のおみくじです。日付が変わるとまた引けます。</div>';
  }else if(phase==="shaking"){
    result='<p class="omikuji-wait">袋を揺らしている…</p>';
  }else{
    result='<p class="omikuji-wait">袋の中の駒が、今日の言葉を持っている。<br>'+
      "ボタンを押して1個引いてください。</p>";
  }
  var history="";
  if(omikuji.history.length){
    var recent=omikuji.history.slice(-10);
    history='<div class="omikuji-history" aria-label="これまで引いた駒">'+
      '<span class="classic-history-label">これまで</span>'+
      recent.map(function(n,i){
        var c=classicCallName(n);
        return '<span class="cl-chip'+
          (i===recent.length-1?" latest":"")+'"'+
          (c?' title="'+n+" "+esc(c)+'"':"")+">"+n+
          (c?"<small>"+esc(c)+"</small>":"")+"</span>";
      }).join("")+"</div>";
  }
  return '<div class="overlay" data-act="omikuji-close" role="dialog" '+
    'aria-modal="true" aria-label="おみくじ">'+
    '<div class="sheet omikuji-sheet"><div class="sheet-head"><h2>おみくじ</h2>'+
    '<div class="sheet-head-btns">'+
    '<button class="btn sheet-close omikuji-help-btn" data-act="omikuji-help" '+
    'aria-expanded="'+!!omikujiHelp+'" aria-label="おみくじの説明">？</button>'+
    '<button class="btn sheet-close" data-act="omikuji-close">閉じる</button>'+
    "</div></div>"+
    '<div class="sheet-body">'+
    (omikujiHelp
      ?'<div class="omikuji-help"><p>袋から駒を1個引き、各位を足して一桁にする。'+
        "特別な数字は足さずそのまま。1日一回だけの運試し。</p></div>"
      :"")+
    '<div class="draw-stage omikuji-stage '+stageCls+'" aria-hidden="true">'+
    bagSVG()+'<div class="draw-ball">'+
    (phase==="revealed"&&num!==null?kegSVG(num):kegSVG("?","wait"))+
    "</div></div>"+
    '<div class="omikuji-result" aria-live="polite">'+result+"</div>"+
    history+
    "</div>"+
    '<div class="sheet-foot"><button class="btn primary omikuji-draw-btn" '+
    'data-act="omikuji-draw"'+(phase!=="ready"?" disabled":"")+">"+
    (phase==="shaking"?"袋を揺らしている…":
     phase==="revealed"?"今日はもう引けません":"駒を引く")+
    "</button></div></div></div>";
}

