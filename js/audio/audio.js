"use strict";
/* ===== 効果音（SE）: 音声ファイルは使わず、Web Audio で合成する。
   木駒のコツン、袋のガサッ、サイコロのカラカラなど、場面に合う音だけの
   最小構成。AudioContext は最初のタップ（pointerdown）で用意し、
   タイマー駆動の場面でも鳴らせるようにする。ミュートは端末に残る ===== */
var SE_KEY="loto-se-muted-v1";
var seMuted=(function(){
  try{return localStorage.getItem(SE_KEY)==="1";}
  catch(e){return false;}
})();
function setSeMuted(muted){
  seMuted=!!muted;
  try{localStorage.setItem(SE_KEY,seMuted?"1":"0");}
  catch(e){}
}
/* ===== サウンド設定: 効果音とBGMは別々にオン・オフと音量を持つ。
   設定は端末に保存して次回も維持する。パネルはホームの🔈ボタンと
   対戦中のメニュー（サウンド設定）から開く ===== */
var BGM_KEY="loto-bgm-muted-v1";
var SE_VOL_KEY="loto-se-vol-v1";
var BGM_VOL_KEY="loto-bgm-vol-v1";
var bgmMuted=(function(){
  try{return localStorage.getItem(BGM_KEY)==="1";}
  catch(e){return false;}
})();
function loadSoundVol(key){
  try{
    var v=parseFloat(localStorage.getItem(key));
    if(isFinite(v))return Math.min(1,Math.max(0,v));
  }catch(e){}
  return 1;
}
var seVolume=loadSoundVol(SE_VOL_KEY);
var bgmVolume=loadSoundVol(BGM_VOL_KEY);
/* 音量100%のときの基準値。効果音は従来どおりマスター0.45。
   BGMは効果音と音量を切り分けるためマスターを通さず、
   従来の聞こえ方（0.45×0.6）と同じ 0.27 を基準に直接つなぐ */
var SE_MASTER_BASE=0.45, BGM_GAIN_BASE=0.27;
function setBgmMuted(muted){
  bgmMuted=!!muted;
  try{localStorage.setItem(BGM_KEY,bgmMuted?"1":"0");}
  catch(e){}
  if(typeof bgmSync==="function")bgmSync();
}
function setSeVolume(v){
  seVolume=Math.min(1,Math.max(0,+v||0));
  try{localStorage.setItem(SE_VOL_KEY,String(seVolume));}
  catch(e){}
  if(seMaster)seMaster.gain.value=SE_MASTER_BASE*seVolume;
}
function setBgmVolume(v){
  bgmVolume=Math.min(1,Math.max(0,+v||0));
  try{localStorage.setItem(BGM_VOL_KEY,String(bgmVolume));}
  catch(e){}
  if(typeof bgmGain!=="undefined"&&bgmGain)
    bgmGain.gain.value=BGM_GAIN_BASE*bgmVolume;
}
var soundOpen=false;
var seCtx=null,seMaster=null,seNoiseBuf=null;
/* AudioContext と効果音マスターを用意する。効果音・BGMどちらの
   再生にも使う土台なので、ミュート状態には依存しない */
function audioCtxEnsure(){
  if(seCtx)return seCtx;
  var AC=window.AudioContext||window.webkitAudioContext;
  if(!AC)return null;
  try{seCtx=new AC();}catch(e){return null;}
  seMaster=seCtx.createGain();
  seMaster.gain.value=SE_MASTER_BASE*seVolume;
  seMaster.connect(seCtx.destination);
  /* 保留が解けてコンテキストが動き出したら、その瞬間にBGM側へ
     知らせる（最初のタップで resume が間に合わなくても、
     解けた時点でスケジューラが追いつく） */
  seCtx.onstatechange=function(){
    if(seCtx&&seCtx.state==="running"&&typeof bgmSync==="function")
      bgmSync();
  };
  /* ノイズバッファ（木の擦れ・袋の音のもと）を1回だけ作る */
  var len=Math.floor(seCtx.sampleRate*0.5);
  seNoiseBuf=seCtx.createBuffer(1,len,seCtx.sampleRate);
  var d=seNoiseBuf.getChannelData(0);
  for(var i=0;i<len;i++)d[i]=Math.random()*2-1;
  return seCtx;
}
function seAudio(){
  if(seMuted||IS_SIM)return null;
  if(!audioCtxEnsure())return null;
  if(seCtx.state==="suspended")seCtx.resume();
  return seCtx;
}
/* タップのタイミングで AudioContext だけ用意・再開しておく。
   効果音かBGMのどちらかがオンなら用意する */
function seWarm(){
  if(IS_SIM)return;
  if(seMuted&&bgmMuted)return;
  if(!audioCtxEnsure())return;
  if(seCtx.state==="suspended")seCtx.resume();
}
/* 木駒の「コツン」: 短いノイズの打撃＋低い胴鳴り */
function seKnock(when,freq,vol,dur){
  var ctx=seCtx,t=ctx.currentTime+when;
  var src=ctx.createBufferSource(); src.buffer=seNoiseBuf;
  src.playbackRate.value=0.9+Math.random()*0.2;
  var bp=ctx.createBiquadFilter(); bp.type="bandpass";
  bp.frequency.value=freq; bp.Q.value=1.1;
  var g=ctx.createGain();
  g.gain.setValueAtTime(vol,t);
  g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  src.connect(bp); bp.connect(g); g.connect(seMaster);
  src.start(t); src.stop(t+dur+0.02);
  var osc=ctx.createOscillator(); osc.type="sine";
  osc.frequency.setValueAtTime(freq*0.32,t);
  osc.frequency.exponentialRampToValueAtTime(freq*0.2,t+dur);
  var og=ctx.createGain();
  og.gain.setValueAtTime(vol*0.7,t);
  og.gain.exponentialRampToValueAtTime(0.001,t+dur*0.9);
  osc.connect(og); og.connect(seMaster);
  osc.start(t); osc.stop(t+dur+0.02);
}
/* 袋の「ガサッ」: ノイズをローパスでゆっくり開閉させる */
function seRustle(when,dur,vol){
  var ctx=seCtx,t=ctx.currentTime+when;
  var src=ctx.createBufferSource(); src.buffer=seNoiseBuf; src.loop=true;
  src.playbackRate.value=0.7;
  var lp=ctx.createBiquadFilter(); lp.type="lowpass"; lp.Q.value=0.6;
  lp.frequency.setValueAtTime(500,t);
  lp.frequency.linearRampToValueAtTime(1600,t+dur*0.4);
  lp.frequency.linearRampToValueAtTime(600,t+dur);
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(vol,t+dur*0.25);
  g.gain.setValueAtTime(vol,t+dur*0.6);
  g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  src.connect(lp); lp.connect(g); g.connect(seMaster);
  src.start(t); src.stop(t+dur+0.05);
}
/* 小さなベルの余韻（列完成や勝敗の飾り） */
function seTone(when,freq,vol,dur){
  var ctx=seCtx,t=ctx.currentTime+when;
  var osc=ctx.createOscillator(); osc.type="triangle";
  osc.frequency.value=freq;
  var g=ctx.createGain();
  g.gain.setValueAtTime(vol,t);
  g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  osc.connect(g); g.connect(seMaster);
  osc.start(t); osc.stop(t+dur+0.02);
  var osc2=ctx.createOscillator(); osc2.type="sine";
  osc2.frequency.value=freq*2;
  var g2=ctx.createGain();
  g2.gain.setValueAtTime(vol*0.35,t);
  g2.gain.exponentialRampToValueAtTime(0.001,t+dur*0.5);
  osc2.connect(g2); g2.connect(seMaster);
  osc2.start(t); osc2.stop(t+dur+0.02);
}
/* 袋から駒を引く: ガサッと探って駒が1個出る */
function seDraw(){
  if(!seAudio())return;
  seRustle(0,0.38,0.5);
  seKnock(0.3,900,0.35,0.09);
}
/* 駒をめくる・取る */
function seFlip(){
  if(!seAudio())return;
  seKnock(0,1100,0.4,0.07);
}
/* 駒を置く（割り当て・閉じる）: 木のコツン。完全一致は少し明るく */
function sePlace(exact){
  if(!seAudio())return;
  seKnock(0,750,0.55,0.1);
  if(exact){ seKnock(0.07,1250,0.35,0.08); seTone(0.07,1560,0.12,0.25); }
}
/* 割り当てを外す: 軽く持ち上げる音 */
function seLift(){
  if(!seAudio())return;
  seKnock(0,1300,0.22,0.05);
}
/* 駒を破棄する: 鈍く低い音で脇へ */
function seDiscard(){
  if(!seAudio())return;
  seKnock(0,380,0.5,0.13);
  seRustle(0.02,0.16,0.18);
}
/* 決定の確定: 少し強めの二度打ち */
function seConfirm(){
  if(!seAudio())return;
  seKnock(0,700,0.5,0.09);
  seKnock(0.08,950,0.4,0.09);
}
/* サイコロを振る: カラカラと転がる小さい打撃の列 */
function seDice(long){
  if(!seAudio())return;
  var n=long?11:4, t=0;
  for(var i=0;i<n;i++){
    seKnock(t,1400+Math.random()*700,0.20+Math.random()*0.12,0.045);
    t+=0.07+Math.random()*0.09+(long?i*0.012:0);
  }
}
/* サイコロが止まる */
function seDiceStop(){
  if(!seAudio())return;
  seKnock(0,850,0.5,0.09);
  seKnock(0.09,700,0.35,0.1);
}
/* 列完成: 駒の音が3つ昇って、小さなベルの飾り */
function seRowDone(){
  if(!seAudio())return;
  seKnock(0,750,0.5,0.09);
  seKnock(0.11,950,0.5,0.09);
  seKnock(0.22,1200,0.55,0.11);
  seTone(0.22,1318,0.16,0.5);
  seTone(0.34,1760,0.13,0.6);
}
/* おみくじの開示 */
function seReveal(){
  if(!seAudio())return;
  seKnock(0,900,0.5,0.09);
  seTone(0.08,1174,0.12,0.4);
}
/* 選択系ボタンのクリック: 短く軽いチッ（専用の音がある操作には重ねない） */
function seClick(){
  if(!seAudio())return;
  seKnock(0,1700,0.13,0.035);
}
/* お金が増える: 明るく昇る2音。減る: 低く下がる2音。
   効果の再生で金額が動くたびに、そのステップの増減に合わせて鳴らす */
function seMoneyGain(){
  if(!seAudio())return;
  seTone(0,1175,0.08,0.16);
  seTone(0.055,1568,0.09,0.24);
}
function seMoneyLoss(){
  if(!seAudio())return;
  seTone(0,494,0.08,0.16);
  seTone(0.06,370,0.09,0.26);
}
/* アイテム使用: 小さく弾ける合図 */
function seItemUse(){
  if(!seAudio())return;
  seKnock(0,1050,0.3,0.06);
  seTone(0.04,1760,0.07,0.25);
}
/* 紙の「ペラッ」: ノイズの帯域を一気に上げて落とす、紙をめくる擦れ。
   木駒のコツン（seFlip）とは別に、カード（紙）を選ぶとき専用 */
function sePaperSwish(when,dur,vol){
  var ctx=seCtx,t=ctx.currentTime+when;
  var src=ctx.createBufferSource(); src.buffer=seNoiseBuf;
  src.playbackRate.value=1.3+Math.random()*0.3;
  var bp=ctx.createBiquadFilter(); bp.type="bandpass"; bp.Q.value=0.9;
  bp.frequency.setValueAtTime(850,t);
  bp.frequency.exponentialRampToValueAtTime(3400,t+dur*0.45);
  bp.frequency.exponentialRampToValueAtTime(1100,t+dur);
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(vol,t+0.018);
  g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  src.connect(bp); bp.connect(g); g.connect(seMaster);
  src.start(t); src.stop(t+dur+0.02);
}
function sePaperFlip(){
  if(!seAudio())return;
  sePaperSwish(0,0.17,0.5);
  sePaperSwish(0.08,0.1,0.2);
}
/* 戻るボタン: 柔らかく2音下がる（クリックより低く、短く） */
function seBack(){
  if(!seAudio())return;
  seKnock(0,900,0.16,0.05);
  seTone(0,587,0.09,0.13);
  seTone(0.07,440,0.09,0.2);
}
/* スタート（始める／再戦）: 明るく昇る短い合図 */
function seStart(){
  if(!seAudio())return;
  seKnock(0,700,0.35,0.08);
  seTone(0,523,0.11,0.2);
  seTone(0.08,659,0.11,0.2);
  seTone(0.16,784,0.12,0.3);
  seTone(0.24,1046,0.09,0.38);
}
/* マイナス効果（課税・妨害・課税で引かれた）が発動: 低く下がる
   3音に、鈍い唸りを薄く重ねる。お金が減る音（seMoneyLoss）より
   重く、効果そのものの発動に合わせて鳴らす */
function seMinusEffect(){
  if(!seAudio())return;
  seKnock(0,320,0.32,0.13);
  seTone(0,392,0.09,0.2);
  seTone(0.09,311,0.1,0.22);
  seTone(0.18,233,0.11,0.34);
  var ctx=seCtx,t=ctx.currentTime;
  var osc=ctx.createOscillator(); osc.type="sawtooth";
  osc.frequency.setValueAtTime(196,t);
  osc.frequency.exponentialRampToValueAtTime(98,t+0.32);
  var lp=ctx.createBiquadFilter(); lp.type="lowpass";
  lp.frequency.value=650;
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.05,t);
  g.gain.exponentialRampToValueAtTime(0.001,t+0.34);
  osc.connect(lp); lp.connect(g); g.connect(seMaster);
  osc.start(t); osc.stop(t+0.36);
}
/* 戻るボタン専用の音を鳴らす操作（「戻る」と書かれたボタン類） */
var BACK_SE_ACTS=["home-confirm-back","menu-back","makai-back",
  "tut-back","draft-hands-close"];
/* スタート専用の音を鳴らす操作（始める／再戦／はじめる） */
var START_SE_ACTS=["home-start-confirm","newgame-confirm","restart",
  "home-classic","classic-restart","stage-next","stage-intro-close"];
/* クリック音を鳴らす選択系の操作（専用の効果音がある操作は除く） */
var CLICK_SE_ACTS=["home-continue","home-omikuji","home-tutorial","home-makai",
  "stage-prev","stage-next",
  "open-home","omikuji-close","omikuji-help","classic-auto","classic-history",
  "classic-home","classic-intro-close","classic-rules","open-menu",
  "menu-newgame","open-log",
  "open-public-rules",
  "open-tutorial","toggle-recommend","intent-toggle",
  "share-home","share-result","share-copy","share-close",
  "close-overlay","open-items","card-info","focus-info",
  "draft-hands-open","draft-hands-foe-toggle",
  "draft-reroll-mode",
  "dice-next","draft-next","draw-next","tut-next",
  "tut-skip","tutp-skip","tutp-next","tutstory-next","tutstory-skip",
  "turn-banner-skip","buy-recommend"];
/* 勝敗: 短いフレーズ（勝ちは昇り、負けは下がり、引き分けは同じ音2つ） */
function seGameEnd(kind){
  if(!seAudio())return;
  if(kind==="win"){
    seTone(0,659,0.18,0.35); seTone(0.13,880,0.18,0.35);
    seTone(0.26,1318,0.2,0.6); seKnock(0.26,1000,0.3,0.09);
  }else if(kind==="lose"){
    seTone(0,587,0.16,0.35); seTone(0.15,440,0.16,0.35);
    seTone(0.3,330,0.17,0.6);
  }else{
    seTone(0,784,0.16,0.4); seTone(0.16,784,0.16,0.55);
  }
}
/* ===== ホームBGM: ユーザーの自作曲「My Song 44」の GarageBand
   プロジェクト（.band）を解析して得た正確なデータをもとに、
   音源ファイルを使わず Web Audio で合成してループ再生する。
   110 BPM・Aマイナー・4/4拍子・8分音符32ステップ＝4小節。
   コード進行は Am → Dm → E7 → Am。
   楽器構成は Cheap Organ（和音）・Pipa＝琵琶（撥弦メロディ）・
   Upright（コントラバスの低音）・Coffee Shop（軽いパーカッション）。
   再生はホーム画面だけ。効果音と同じ AudioContext を共有するが、
   オン・オフと音量は効果音とは別々に設定でき（サウンド設定）、
   BGMがOFF（bgmMuted）なら鳴らさない。開始は読み込み時点で試み、
   ブラウザの自動再生制限で保留された場合は最初の操作
   （タップ／クリック／キー）でコンテキストを再開して鳴らす ===== */
/* 低音（Upright）: ユーザーが送ったピアノロールどおり、全小節とも
   拍1＝A2(45)、拍2＝E2(40)、拍3＝A2(45)、拍4＝E2(40) の4分音符
   （1音＝8分音符2ステップで表す）。ターンアラウンドは無い */
var BGM_BASS=[45,45,40,40,45,45,40,40,45,45,40,40,45,45,40,40,
  45,45,40,40,45,45,40,40,45,45,40,40,45,45,40,40];
/* 和音（Cheap Organ）: ユーザーが送ったピアノロールどおり、拍の頭
   ではなく裏拍（8分音符の奇数ステップ）で短く刻む。ボイシングは
   小節1＝Am(C2,E2,A2)、小節2＝Dm(F2,A2,D3)、
   小節3＝E7(G#2,B2,D3,E3)、小節4＝Am(C2,E2,A2) */
var BGM_CHORDS={
  1:[36,40,45],3:[36,40,45],5:[36,40,45],7:[36,40,45],
  9:[41,45,50],11:[41,45,50],13:[41,45,50],15:[41,45,50],
  17:[44,47,50,52],19:[44,47,50,52],21:[44,47,50,52],23:[44,47,50,52],
  25:[36,40,45],27:[36,40,45],29:[36,40,45],31:[36,40,45]};
/* 撥弦（Pipa風メロディ）: ユーザーが送った GarageBand の Pipa
   トラックのピアノロールから読み取った正確な旋律（19音）。
   8分音符32ステップ中、指定ステップにだけ1音ずつ置く。
   ステップ8の F5 は少し長めに鳴らす */
var BGM_MELODY={0:69,1:71,2:72,3:74,4:76,6:76,7:76,8:77,10:76,12:74,
  16:76,18:74,19:72,20:74,22:72,23:71,24:72,26:71,28:69};
/* メロディの長さ倍率（通常1）。ステップ8だけ少し長く */
var BGM_MELODY_DUR={8:1.8};
var BGM_STEP_DUR=60/110/2; /* 8分音符1ステップの長さ（秒） */
var bgmTimer=null,bgmStarted=false,bgmUnlocked=false;
var bgmStep=0,bgmNextTime=0,bgmGain=null;
function bgmFreq(midi){return 440*Math.pow(2,(midi-69)/12);}
/* BGM専用の音量段。効果音とは音量を別々に調整できるよう、
   効果音マスターを通さず出力へ直接つなぐ */
function bgmEnsureGain(){
  if(!seCtx)return false;
  if(!bgmGain){
    bgmGain=seCtx.createGain();
    bgmGain.gain.value=BGM_GAIN_BASE*bgmVolume;
    bgmGain.connect(seCtx.destination);
  }
  return true;
}
/* 低音: 三角波＋サインの胴鳴りをローパスで丸めた、柔らかい音 */
function bgmBassNote(midi,t){
  var ctx=seCtx,freq=bgmFreq(midi),dur=BGM_STEP_DUR*0.96;
  var lp=ctx.createBiquadFilter(); lp.type="lowpass";
  lp.frequency.value=520; lp.Q.value=0.4;
  lp.connect(bgmGain);
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.42,t+0.02);
  g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  g.connect(lp);
  var osc=ctx.createOscillator(); osc.type="triangle";
  osc.frequency.value=freq;
  osc.connect(g); osc.start(t); osc.stop(t+dur+0.02);
  var sub=ctx.createOscillator(); sub.type="sine";
  sub.frequency.value=freq;
  var sg=ctx.createGain();
  sg.gain.setValueAtTime(0.0001,t);
  sg.gain.exponentialRampToValueAtTime(0.2,t+0.02);
  sg.gain.exponentialRampToValueAtTime(0.001,t+dur);
  sub.connect(sg); sg.connect(lp);
  sub.start(t); sub.stop(t+dur+0.02);
}
/* 和音: 短く減衰する撥弦風の音。和音の各音はわずかにずらして弾く */
function bgmPluck(midi,t,durScale){
  var ctx=seCtx,freq=bgmFreq(midi),dur=0.27*(durScale||1);
  var lp=ctx.createBiquadFilter(); lp.type="lowpass";
  lp.frequency.value=2300; lp.Q.value=0.4;
  lp.connect(bgmGain);
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.2,t+0.012);
  g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  g.connect(lp);
  var osc=ctx.createOscillator(); osc.type="triangle";
  osc.frequency.value=freq;
  osc.connect(g); osc.start(t); osc.stop(t+dur+0.02);
  var osc2=ctx.createOscillator(); osc2.type="sine";
  osc2.frequency.value=freq*2;
  var g2=ctx.createGain();
  g2.gain.setValueAtTime(0.0001,t);
  g2.gain.exponentialRampToValueAtTime(0.05,t+0.01);
  g2.gain.exponentialRampToValueAtTime(0.001,t+dur*0.5);
  osc2.connect(g2); g2.connect(lp);
  osc2.start(t); osc2.stop(t+dur+0.02);
}
/* 和音（Organ）: オルガン風の柔らかい音。裏拍で短く刻むので、
   長さは8分音符1つぶんに抑える */
function bgmOrgan(midi,t){
  var ctx=seCtx,freq=bgmFreq(midi),dur=BGM_STEP_DUR*0.92;
  var lp=ctx.createBiquadFilter(); lp.type="lowpass";
  lp.frequency.value=1400; lp.Q.value=0.3;
  lp.connect(bgmGain);
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.085,t+0.035);
  g.gain.setValueAtTime(0.085,t+dur*0.55);
  g.gain.exponentialRampToValueAtTime(0.001,t+dur);
  g.connect(lp);
  var osc=ctx.createOscillator(); osc.type="triangle";
  osc.frequency.value=freq;
  osc.connect(g); osc.start(t); osc.stop(t+dur+0.02);
  var osc2=ctx.createOscillator(); osc2.type="sine";
  osc2.frequency.value=freq;
  var g2=ctx.createGain();
  g2.gain.setValueAtTime(0.0001,t);
  g2.gain.exponentialRampToValueAtTime(0.05,t+0.035);
  g2.gain.setValueAtTime(0.05,t+dur*0.55);
  g2.gain.exponentialRampToValueAtTime(0.001,t+dur);
  osc2.connect(g2); g2.connect(lp);
  osc2.start(t); osc2.stop(t+dur+0.02);
}
/* パーカッション: 8分音符の裏拍にごく小さなシェイカー風のノイズ。
   目立たせないよう音量はごく低く、長さも短くする */
var bgmNoiseBuf=null;
function bgmPerc(t){
  var ctx=seCtx;
  if(!bgmNoiseBuf){
    bgmNoiseBuf=ctx.createBuffer(1,ctx.sampleRate*0.1,ctx.sampleRate);
    var d=bgmNoiseBuf.getChannelData(0);
    for(var i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  }
  var src=ctx.createBufferSource(); src.buffer=bgmNoiseBuf;
  var bp=ctx.createBiquadFilter(); bp.type="bandpass";
  bp.frequency.value=6500; bp.Q.value=0.7;
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.028,t+0.008);
  g.gain.exponentialRampToValueAtTime(0.001,t+0.07);
  src.connect(bp); bp.connect(g); g.connect(bgmGain);
  src.start(t); src.stop(t+0.09);
}
function bgmScheduleStep(step,t){
  bgmBassNote(BGM_BASS[step],t);
  var chord=BGM_CHORDS[step];
  if(chord)for(var i=0;i<chord.length;i++)
    bgmOrgan(chord[i],t);
  var mel=BGM_MELODY[step];
  if(mel)bgmPluck(mel,t,BGM_MELODY_DUR[step]);
  if(step%2===1)bgmPerc(t);
}
/* AudioContext の再開を試みる（失敗しても投げない） */
function bgmResume(){
  if(!seCtx||seCtx.state==="running")return;
  try{
    var p=seCtx.resume();
    if(p&&p.catch)p.catch(function(){});
  }catch(e){}
}
/* 先読みスケジューラ: 少し先まで予約し、32ステップでループする。
   コンテキストがまだ動いていない（自動再生制限で保留中など）間は、
   止まったままの currentTime へ予約を積まず、再開を試みながら
   開始点を「今＋少し先」に合わせ直して待つ。動き出した直後の
   ティックから通常の先読み予約に入るので、最初のタップで
   resume が間に合わなかった場合でも自動で鳴り始める */
function bgmTick(){
  if(!bgmStarted||!seCtx)return;
  if(seCtx.state!=="running"){
    bgmResume();
    bgmNextTime=seCtx.currentTime+0.06;
    return;
  }
  while(bgmNextTime<seCtx.currentTime+0.3){
    bgmScheduleStep(bgmStep,bgmNextTime);
    bgmNextTime+=BGM_STEP_DUR;
    bgmStep=(bgmStep+1)%32;
  }
}
function bgmStart(){
  if(bgmMuted||IS_SIM)return;
  if(!audioCtxEnsure())return;
  if(!bgmEnsureGain())return;
  /* 開始済みでも、止まっているコンテキストの再開だけは毎回試す */
  bgmResume();
  if(bgmStarted)return;
  bgmStarted=true;
  bgmStep=0;
  bgmNextTime=seCtx.currentTime+0.06;
  bgmTimer=setInterval(bgmTick,90);
  bgmTick();
}
function bgmStop(){
  if(bgmTimer){clearInterval(bgmTimer);bgmTimer=null;}
  bgmStarted=false;
  bgmStep=0;
  /* 鳴らす音はどれも0.3秒以内に減衰するので、止めれば自然に消える */
}
/* ホーム表示中・BGM ON・タップ済み・画面が見えている、の全部が
   そろったときだけ鳴らす。画面遷移のたびに render から呼ばれる。
   魔改造ロトの対戦画面では対戦BGM（下の「My Song 45」）に切り替え、
   ホームに戻るとホームBGMに戻す。通常ロトの画面ではどちらも鳴らさない */
function bgmSync(){
  var want=(typeof homeOpen!=="undefined")&&homeOpen&&!bgmMuted&&
    bgmUnlocked&&document.visibilityState!=="hidden";
  if(want)bgmStart(); else bgmStop();
  var inBattle=(typeof homeOpen!=="undefined")&&!homeOpen&&
    !(typeof classicOpen!=="undefined"&&classicOpen)&&
    !bgmMuted&&bgmUnlocked&&document.visibilityState!=="hidden";
  if(!inBattle){
    bbgmArmAt=0;
    if(bbgmWakeTimer){clearTimeout(bbgmWakeTimer);bbgmWakeTimer=null;}
    bbgmStop();
    return;
  }
  /* 対戦BGMは入ってすぐには鳴らさない。対戦画面に入ってから
     BBGM_DELAY_MS が経ち、かつステージ紹介ポップアップが
     閉じられてから鳴り始める（スタート音や導入の演出に
     被さらないようにする）。途中でホーム等へ戻ったら数え直し */
  if(bbgmStarted)return;
  var introUp=(typeof G!=="undefined"&&G&&G.stageIntroPending);
  /* 紹介ポップアップが出ている間は数え直し続ける。つまり
     遅延は「ポップアップが閉じてから」数え、閉じるタップで
     鳴るスタート音（stage-intro-close の seStart）と
     BGM が同じ瞬間に重ならないようにする */
  if(introUp||!bbgmArmAt)bbgmArmAt=Date.now();
  var waited=Date.now()-bbgmArmAt;
  if(!introUp&&waited>=BBGM_DELAY_MS){bbgmStart();return;}
  if(!bbgmWakeTimer){
    var rest=introUp?400:Math.max(0,BBGM_DELAY_MS-waited);
    bbgmWakeTimer=setTimeout(function(){
      bbgmWakeTimer=null;bgmSync();
    },rest+30);
  }
}
/* ===== 対戦BGM: ユーザーの自作曲「My Song 45」のパーカッションを、
   ユーザーが送った Coffee Shop トラックのピアノロールを精密に
   読み取ったパターンをもとに Web Audio で合成してループ
   再生する（グロッケンシュピールは外し、パーカッションのみ）。
   80 BPM・4/4・8小節ループ。16分音符グリッドで全128ステップ
   （1ステップ=0.1875秒、1周24秒）。鳴らすのは魔改造ロトの
   対戦画面だけ。オン・オフと音量はホームBGMと同じサウンド設定
   （bgmMuted／bgmVolume／bgmGain）をそのまま使う。
   鳴り始めは対戦画面に入ってすぐではなく、対戦の導入
   （ステージ紹介ポップアップを閉じたあと＋少しの間）が済んで
   からにする。スタートボタンの効果音がBGMに被さらないように
   するためでもある ===== */
var BBGM_STEP_DUR=60/80/4; /* 16分音符1ステップの長さ（秒） */
var BBGM_DELAY_MS=2600; /* 対戦画面に入ってから鳴り始めるまでの間 */
var bbgmTimer=null,bbgmStarted=false,bbgmStep=0,bbgmNextTime=0;
var bbgmArmAt=0,bbgmWakeTimer=null;
/* パーカッション用のノイズ（ホームBGMと別に用意する） */
var bbgmNoiseBuf=null;
function bbgmNoise(){
  var ctx=seCtx;
  if(!bbgmNoiseBuf){
    bbgmNoiseBuf=ctx.createBuffer(1,ctx.sampleRate*0.1,ctx.sampleRate);
    var d=bbgmNoiseBuf.getChannelData(0);
    for(var i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  }
  var src=ctx.createBufferSource(); src.buffer=bbgmNoiseBuf;
  return src;
}
/* シェイカー的な刻み: 高域のノイズを短く切った粒。
   ピアノロールいちばん下の行 */
function bbgmShaker(t){
  var ctx=seCtx,src=bbgmNoise();
  var bp=ctx.createBiquadFilter(); bp.type="bandpass";
  bp.frequency.value=7200; bp.Q.value=0.6;
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.05,t+0.006);
  g.gain.exponentialRampToValueAtTime(0.001,t+0.055);
  src.connect(bp); bp.connect(g); g.connect(bgmGain);
  src.start(t); src.stop(t+0.07);
}
/* ヒット: スナップ風の短いノイズの粒。ピアノロール上から2番目の行 */
function bbgmSnap(t){
  var ctx=seCtx,src=bbgmNoise();
  var bp=ctx.createBiquadFilter(); bp.type="bandpass";
  bp.frequency.value=1900; bp.Q.value=1.1;
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.11,t+0.004);
  g.gain.exponentialRampToValueAtTime(0.001,t+0.05);
  src.connect(bp); bp.connect(g); g.connect(bgmGain);
  src.start(t); src.stop(t+0.07);
}
/* 中段の行: 低いサイン波の短い粒（木の打点のような音） */
function bbgmLowTick(t){
  var ctx=seCtx;
  var osc=ctx.createOscillator(); osc.type="sine";
  osc.frequency.setValueAtTime(190,t);
  osc.frequency.exponentialRampToValueAtTime(120,t+0.07);
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.07,t+0.006);
  g.gain.exponentialRampToValueAtTime(0.001,t+0.09);
  osc.connect(g); g.connect(bgmGain);
  osc.start(t); osc.stop(t+0.11);
}
/* 小節4・8だけの打点（+12の行）: 低く沈むサンプ風の粒 */
function bbgmThump(t){
  var ctx=seCtx;
  var osc=ctx.createOscillator(); osc.type="sine";
  osc.frequency.setValueAtTime(150,t);
  osc.frequency.exponentialRampToValueAtTime(68,t+0.1);
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.1,t+0.005);
  g.gain.exponentialRampToValueAtTime(0.001,t+0.13);
  osc.connect(g); g.connect(bgmGain);
  osc.start(t); osc.stop(t+0.15);
}
/* いちばん上の行: 高い金属的なピンの粒。小節4・8の +13 だけ */
function bbgmPing(t){
  var ctx=seCtx;
  var g=ctx.createGain();
  g.gain.setValueAtTime(0.0001,t);
  g.gain.exponentialRampToValueAtTime(0.055,t+0.003);
  g.gain.exponentialRampToValueAtTime(0.001,t+0.09);
  g.connect(bgmGain);
  var osc=ctx.createOscillator(); osc.type="triangle";
  osc.frequency.value=1318;
  osc.connect(g); osc.start(t); osc.stop(t+0.11);
  var osc2=ctx.createOscillator(); osc2.type="sine";
  osc2.frequency.value=2637;
  var g2=ctx.createGain();
  g2.gain.setValueAtTime(0.0001,t);
  g2.gain.exponentialRampToValueAtTime(0.02,t+0.003);
  g2.gain.exponentialRampToValueAtTime(0.001,t+0.05);
  osc2.connect(g2); g2.connect(bgmGain);
  osc2.start(t); osc2.stop(t+0.07);
}
/* 1ステップぶんの予約。step は 0〜127（16分音符グリッド。
   小節=step/16 の 0〜7、小節内の位置=step%16）。
   パターンはピアノロール（Coffee Shop）の読み取りどおり:
   ・いちばん下の行（シェイカー的な刻み）: 全小節、位置 0・3・8・11
   ・上から2番目の行: 小節1・3・5・7 の位置 0 と 4
   ・中段の行: 2小節周期で、周期1小節目は位置 4、
     周期2小節目は位置 4 と 12
   ・別の行: 小節4と小節8 の位置 12
   ・いちばん上の行: 小節4と小節8 の位置 13 */
function bbgmScheduleStep(step,t){
  var bar=Math.floor(step/16),off=step%16;
  if(off===0||off===3||off===8||off===11)bbgmShaker(t);
  if(bar%2===0&&(off===0||off===4))bbgmSnap(t);
  if(bar%2===0){
    if(off===4)bbgmLowTick(t);
  }else{
    if(off===4||off===12)bbgmLowTick(t);
  }
  if((bar===3||bar===7)&&off===12)bbgmThump(t);
  if((bar===3||bar===7)&&off===13)bbgmPing(t);
}
function bbgmTick(){
  if(!bbgmStarted||!seCtx)return;
  if(seCtx.state!=="running"){
    bgmResume();
    bbgmNextTime=seCtx.currentTime+0.06;
    return;
  }
  while(bbgmNextTime<seCtx.currentTime+0.3){
    bbgmScheduleStep(bbgmStep,bbgmNextTime);
    bbgmNextTime+=BBGM_STEP_DUR;
    bbgmStep=(bbgmStep+1)%128;
  }
}
function bbgmStart(){
  if(bgmMuted||IS_SIM)return;
  if(!audioCtxEnsure())return;
  if(!bgmEnsureGain())return;
  bgmResume();
  if(bbgmStarted)return;
  bbgmStarted=true;
  bbgmStep=0;
  bbgmNextTime=seCtx.currentTime+0.06;
  bbgmTimer=setInterval(bbgmTick,90);
  bbgmTick();
}
function bbgmStop(){
  if(bbgmTimer){clearInterval(bbgmTimer);bbgmTimer=null;}
  bbgmStarted=false;
  bbgmStep=0;
}
