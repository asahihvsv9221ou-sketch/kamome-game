"use strict";
/* ===== スタート画面（ホーム） =====
   入口は、2つの遊び方を左右に並べたボタンだけ（左=魔改造ロト、
   右=ふつうのロト）。その下にポイント表示と駒ショップ、
   チュートリアル・効果音、おみくじを置く。魔改造ロトのボタンは対戦を始めず、
   サブ画面（続きから／はじめから／ステージ選択）を開く。
   見たら分かる説明文は置かない。保存は「続きから」を
   選ぶまで読み込まないので、ホームで待っている間に対戦が進む
   ことはない。対戦中はメニューから戻れ、その間は進行を止める */
function peekSave(){
  if(G)return G.over?null:{round:G.round,player:G.player.score,
    enemy:G.enemy.score,foeName:G.foeName||"相手",active:true,
    stageIndex:(typeof G.stageIndex==="number"?G.stageIndex:0)};
  try{
    var raw=localStorage.getItem(SAVE_KEY);
    if(!raw)return null;
    var d=JSON.parse(raw);
    if(!d||[SAVE_VERSION,8,7,6,5].indexOf(d.version)<0||d.over)return null;
    return {round:d.round||1,
      player:(d.player&&d.player.score)||0,
      enemy:(d.enemy&&d.enemy.score)||0,
      foeName:foeNameObj(d.foeName)?d.foeName:"相手",active:false,
      stageIndex:(typeof d.stageIndex==="number"&&
          d.stageIndex>=0&&d.stageIndex<STAGES.length)
        ?d.stageIndex
        :(stageIndexByRu(d.foeName)>=0?stageIndexByRu(d.foeName):0)};
  }catch(e){return null;}
}
/* ホームのステージ切り替え: 独立した選択画面はなく、ホームの
   ステージ表示のところで ‹ › を押して前後に切り替えるだけ。
   動ける範囲はクリア済み＋現在のステージ（先端）までで、
   未解禁ステージには切り替えられない（端ではボタンを無効化）。
   「魔改造ロト」を押すと、ここで表示中のステージで始まる */
var homeStageSel=null;
function homeSelectedStage(){
  var max=currentStageIndex();
  if(homeStageSel===null||homeStageSel===undefined)return max;
  return Math.max(0,Math.min(max,homeStageSel));
}
function stageSwitchHTML(){
  var sel=homeSelectedStage();
  var s=stageDef(sel);
  var max=currentStageIndex();
  var cleared=sel<clearedStageCount;
  var state=cleared?"クリア済み":"挑戦中";
  return '<div class="stage-switch"><div class="stage-switch-head">'+
    'ステージ<span class="stage-switch-state'+(cleared?" cleared":"")+'">'+
    state+"</span></div>"+
    '<div class="stage-switch-row">'+
    '<button class="stage-arrow" data-act="stage-prev" aria-label="前のステージ"'+
    (sel<=0?" disabled":"")+">‹</button>"+
    '<div class="stage-switch-main">'+foePortraitHTML(s,"stage-switch-face")+
    '<span class="stage-switch-info">'+
    '<span class="stage-switch-num">STAGE '+(sel+1)+" ／ "+STAGES.length+"</span>"+
    '<span class="stage-switch-name" lang="ru">'+esc(s.ru)+"</span>"+
    '<span class="stage-switch-sub">相手の初期資金 +'+s.bonus+"₽</span>"+
    "</span></div>"+
    '<button class="stage-arrow" data-act="stage-next" aria-label="次のステージ"'+
    (sel>=max?" disabled":"")+">›</button>"+
    "</div></div>";
}
var homeHTMLCache=null,homeHTMLKey=null;
/* 駒ショップ: 所持スキンを切り替える。全スキンの姿が見られ、
   ホームと対戦中メニューの両方から開ける（状態は共通） */
function shopOverlayHTML(){
  var remain=0;
  var items=SKINS.map(function(s){
    var owned=skinOwned(s.id), cur=skinState.current===s.id;
    if(!owned)remain++;
    var btn=cur?'<span class="shop-state using">使用中</span>'
      :owned?'<button class="btn" data-act="shop-select" data-id="'+s.id+
        '">使う</button>'
      :'<span class="shop-state locked">未入手</span>';
    return '<div class="shop-item'+(cur?" current":"")+(owned?"":" locked")+'">'+
      '<span class="shop-thumbs">'+
      '<svg class="skin-thumb" viewBox="0 0 60 60" aria-hidden="true">'+
        skinFrontArt(s.id,null)+"</svg>"+
      '<svg class="skin-thumb back" viewBox="0 0 60 60" aria-hidden="true">'+
        skinBackArt(s.id,null)+"</svg>"+
      '<svg class="skin-thumb battle" viewBox="0 0 60 60" aria-hidden="true">'+
        skinBattleFrontArt(s.id,"42")+"</svg></span>"+
      '<span class="shop-info"><span class="shop-name">'+esc(s.name)+
      "</span><small>"+(owned?"所持済み":"あと"+remain+"戦で入手")+"</small></span>"+
      btn+"</div>";
  }).join("");
  return '<div class="overlay" role="dialog" aria-modal="true" '+
    'aria-label="駒ショップ">'+
    '<div class="sheet menu-sheet"><div class="sheet-head"><h2>駒ショップ</h2>'+
    '<button class="btn sheet-close" data-act="shop-close">閉じる</button></div>'+
    '<div class="sheet-body"><p class="shop-balance">所持スキン <b>'+
    skinState.owned.length+"/"+SKINS.length+'種</b></p>'+
    '<div class="shop-list">'+items+"</div>"+
    '<p class="shop-note">魔改造ロトの対戦を1戦終えるごとに、勝敗に'+
    "関係なく、新しい駒スキンがこの並びの順に1つずつ手に入ります"+
    "（氷の結晶→金貨→太鼓→かもめ→サモワール→アヒル→マトリョーシカ）。"+
    "スキンは通常ロト・魔改造ロト・おみくじの駒すべてに適用されます。"+
    "見本は左から表・裏・対戦中の姿です。</p></div>"+
    '<div class="sheet-foot"><button class="btn" data-act="shop-close" '+
    'style="flex:none;padding:8px 26px">閉じる</button></div></div></div>';
}
/* 魔改造ロトのサブ画面: ホームの「魔改造ロト」ボタンで開く。
   ここで「続きから」「はじめから」とステージ選択
   （従来の ‹ › 切替、クリア済み＋現在のステージまで）を選ぶ。
   ポイント表示と駒ショップはホーム側に残してある */
function makaiOverlayHTML(){
  var save=peekSave();
  var cont="";
  if(save){
    var roundText=save.round>CFG.maxRounds
      ?"延長 ROUND "+save.round:"ROUND "+save.round+"/"+CFG.maxRounds;
    cont='<button class="btn home-btn bonus" data-act="home-continue">'+
      '<span class="home-label">続きから'+
      '<small>'+"STAGE "+((save.stageIndex||0)+1)+"・"+roundText+"・あなた "+rub(save.player)+
      "／相手"+(save.foeName&&save.foeName!=="相手"?" "+esc(save.foeName):"")+
      " "+rub(save.enemy)+
      "</small></span></button>";
  }
  return '<div class="overlay" role="dialog" aria-modal="true" '+
    'aria-label="魔改造ロト">'+
    '<div class="sheet menu-sheet makai-sheet"><div class="sheet-head">'+
    '<h2>魔改造ロトβ版</h2>'+
    '<button class="btn sheet-close" data-act="makai-back">戻る</button></div>'+
    '<div class="sheet-body">'+
    '<p class="home-bonus-story">不運のヤーコフは、ふつうのロトに負け続けた。'+
    '「魔改造しまさぁ」と作ったのが、このロト。</p>'+
    '<div class="makai-actions">'+cont+
    '<button class="btn home-btn bonus" data-act="home-start">'+
    '<span class="home-label">はじめから</span></button></div>'+
    stageSwitchHTML()+
    "</div>"+
    '<div class="sheet-foot"><button class="btn" data-act="makai-back" '+
    'style="flex:none;padding:8px 26px">戻る</button></div></div></div>';
}
/* サウンド設定パネル: ホームの🔈ボタンと対戦中のメニューから開く。
   効果音とBGMを別々にオン・オフでき、音量もそれぞれスライダーで
   調整する。設定の保存は setSeMuted／setBgmMuted／各音量セッター側 */
function soundPanelHTML(){
  function row(kind,name,muted,vol){
    var pct=Math.round(vol*100);
    return '<div class="sound-row">'+
      '<div class="sound-row-head"><span class="sound-name">'+name+'</span>'+
      '<button class="btn sound-toggle'+(muted?"":" on")+
      '" data-act="sound-toggle-'+kind+'" aria-pressed="'+(!muted)+'">'+
      (muted?"OFF":"ON")+"</button></div>"+
      '<div class="sound-vol"><label for="vol-'+kind+'">音量</label>'+
      '<input type="range" class="sound-slider" id="vol-'+kind+
      '" data-vol="'+kind+'" min="0" max="100" step="1" value="'+pct+
      '" aria-label="'+name+'の音量"'+(muted?" disabled":"")+'>'+
      '<span class="sound-pct">'+pct+"%</span></div></div>";
  }
  return '<div class="overlay" data-act="sound-close" role="dialog" '+
    'aria-modal="true" aria-label="サウンド設定">'+
    '<div class="sheet menu-sheet sound-sheet"><div class="sheet-head">'+
    "<h2>サウンド設定</h2>"+
    '<button class="btn sheet-close" data-act="sound-close">閉じる</button></div>'+
    '<div class="sheet-body">'+
    row("se","効果音",seMuted,seVolume)+
    row("bgm","BGM（ホーム）",bgmMuted,bgmVolume)+
    '<p class="sound-note">設定はこの端末に保存され、次回も維持されます。</p>'+
    "</div>"+
    '<div class="sheet-foot"><button class="btn" data-act="sound-close" '+
    'style="flex:none;padding:8px 26px">閉じる</button></div></div></div>';
}
function homeHTML(){
  var save=peekSave();
  /* 普通のロトの続き表示: メモリに状態がなければ自動保存から数える */
  var classicSave=(!classic||classic.over)?peekClassicSave():null;
  var classicDrawn=(classic&&!classic.over)?classic.drawn.length
    :(classicSave?classicSave.drawnCount:null);
  /* ホーム画面から開いている（全画面）ときは追加の案内を出さない */
  var standalone=!!(window.navigator&&window.navigator.standalone)||
    (window.matchMedia&&
     window.matchMedia("(display-mode: standalone)").matches);
  var key=(save?[save.round,save.player,save.enemy,save.foeName,
      save.active,save.stageIndex].join("/"):"none")+
    (seMuted?"/semute":"/seon")+"/fin"+finishedMatches+
    "/stage"+clearedStageCount+"/hsel"+homeSelectedStage()+
    "/skins"+skinState.owned.length+"/skin"+skinState.current+
    "/enh"+Object.keys(ownedEnhancements).length+
    (standalone?"/standalone":"")+
    (classicDrawn!==null?"/classic"+classicDrawn:"");
  if(homeHTMLCache&&homeHTMLKey===key)return homeHTMLCache;
  homeHTMLCache='<div class="home-screen"><main class="home-panel" '+
    'aria-label="スタート画面">'+
    '<div class="home-cloth" aria-hidden="true">'+
    '<div class="home-kegs">'+kegSampleSVG(42)+
    kegSampleSVG(7)+kegSampleSVG(88)+"</div></div>"+
    '<h1 class="home-title">'+
    '<span class="home-seagull" aria-hidden="true">'+
    '<svg viewBox="0 0 120 48" fill="none" aria-hidden="true">'+
    '<path class="gull-body" d="M63 16C57 7.5 50 3 41 1.5 47 9 51 14.5 53.5 19 56.5 18 60 17 63 16Z"/>'+
    '<path class="gull-body" d="M101 19.5 90 15.8C86 12.8 80 11.8 74 13 66 14.5 60 15.5 55 17.5 42 11 24 6.5 7 7.5 5.5 7.6 5 8.6 6 9.8 18 16 32 20.5 44 22.5 40 25 34 26.5 27 27 11 21 21 27 13.5 32.5 24 31 36 30.5 46 29.5 58 30.5 68 29.5 75 27.5 82 25.5 87 23 89.5 21.8Z"/>'+
    "</svg></span>"+
    '<span class="home-title-main" lang="ru">ЛОТО</span>'+
    '<span class="home-title-rule" aria-hidden="true"><i></i></span>'+
    '<span class="home-title-sub">ロシアンロトシミュレーター</span>'+
    "</h1>"+
    '<nav class="home-menu" aria-label="スタートメニュー">'+
    /* 最上段は2つの遊び方を左右に並べる（左=魔改造ロト、
       右=ふつうのロト）。魔改造ロトはサブ画面を開くだけで、
       対戦開始はサブ画面の「はじめから／続きから」。
       ポイントと駒ショップ、チュートリアル・効果音、おみくじは
       ホームに残す。ボタンの下の説明文はホームには出さない
       （「山札は…」等）。再開の状態表示（引いた駒数）は出す */
    '<div class="home-modes">'+
    '<button class="btn home-btn bonus mode" data-act="home-makai">'+
    '<span class="home-rec-badge">オススメ</span>'+
    '<span class="home-label">魔改造ロト<small>β版</small></span></button>'+
    '<button class="btn home-btn primary mode" data-act="home-classic">'+
    '<span class="home-label">ふつうのロト<small>'+
    (classicDrawn!==null
      ?"続きから・引いた駒"+classicDrawn+"個"
      :"ロシアの伝統的なゲーム")+
    "</small></span></button>"+
    "</div>"+
    '<button class="btn home-btn omikuji" data-act="home-omikuji">'+
    '<span class="home-label">おみくじ<small>ロシアのロト占い</small></span></button>'+
    '<div class="home-points"><span class="home-points-label">駒スキン</span>'+
    '<span class="home-points-value">'+skinState.owned.length+"/"+SKINS.length+'種</span>'+
    '<button class="btn home-shop-btn" data-act="home-shop">駒ショップ</button></div>'+
    '<div class="home-minor-row">'+
    '<button class="btn home-btn minor" data-act="home-tutorial">'+
    '<span class="home-label">チュートリアル</span></button>'+
    '<button class="btn home-btn minor" data-act="open-sound" '+
    'aria-haspopup="dialog">'+
    '<span class="home-label">🔈 サウンド</span></button>'+
    '<button class="btn home-btn minor" data-act="share-home">'+
    '<span class="home-label">シェア</span></button>'+
    "</div>"+
    "</nav>"+
    (standalone?"":'<p class="home-add-note">ホーム画面に追加できます'+
      '（Safariの共有ボタン →「ホーム画面に追加」）</p>')+
    '<div class="home-version">v0.44.6</div>'+
    '<div class="home-footer">'+
    '<a class="home-contact" href="https://forms.gle/dXEMHCRG3FUAVSfN7" '+
    'target="_blank" rel="noopener">バグ報告・お問い合わせ</a>'+
    '<div class="home-copy">© 2026 たこやき</div></div>'+
    "</main></div>";
  homeHTMLKey=key;
  return homeHTMLCache;
}
function homeConfirmHTML(){
  var rows=[["現在の対戦","終了"],["保存データ","上書き"]];
  if(homeStagePending!==null&&homeStagePending!==undefined){
    var st=stageDef(homeStagePending);
    rows.push(["ステージ","STAGE "+(homeStagePending+1)+" "+st.ru+
      "（相手 +"+st.bonus+"₽）"]);
    if(homeStagePending===0)
      rows.push(["はじめ方","実践チュートリアルから（スキップ可）"]);
  }
  return '<div class="overlay" role="dialog" aria-modal="true" '+
    'aria-label="はじめる確認">'+
    '<div class="sheet menu-sheet"><div class="sheet-head"><h2>はじめる</h2>'+
    '<button class="btn sheet-close" data-act="home-confirm-back">戻る</button></div>'+
    '<div class="sheet-body">'+
    dataRowsHTML(rows)+"</div>"+
    '<div class="sheet-foot confirm-foot">'+
    '<button class="btn" data-act="home-confirm-back">戻る</button>'+
    '<button class="btn primary" data-act="home-start-confirm">始める</button>'+
    "</div></div></div>";
}
function startNewFromHome(){
  homeStagePending=null;
  homeStageSel=0;
  homeOpen=false; homeConfirm=false; homeMakai=false;
  tutorialAfterDeal=false;
  /* 「はじめから」はステージ進行をリセットしてステージ1から。
     以前はステージ切替で選んでいる相手から始まってしまった。
     まず実践チュートリアル（固定シナリオ）が始まり、終わるか
     スキップするとステージ1の通常対戦へ進む */
  clearedStageCount=0;
  saveStageProgress();
  startPracticalTutorial();
}
/* 指定ステージで新しい対戦を始める（タイマーと保存を止めてから） */
function startStageGame(idx){
  if(G&&G.bannerTimer)clearTimeout(G.bannerTimer);
  if(G&&G.logTimer)clearTimeout(G.logTimer);
  if(G&&G.dealTimer)clearTimeout(G.dealTimer);
  clearDrawTimer(); clearDraftTimer();
  classicStopAuto(); classicOpen=false;
  homeOpen=false; homeConfirm=false; homeOmikuji=false; homeShop=false; homeMakai=false;
  clearSave();
  newGame(idx);
}
function overlayHTML(){
  if(tutorial)return tutorialHTML();
  if(tutStory)return tutStoryHTML();
  var h="";
  if(G.stageIntroPending)return stageIntroHTML();
  if(G.phase==="dealing")h+=dealOverlayHTML();
  if(G.phase==="draw")h+=drawOverlayHTML();
  if(G.phase==="dice")h+=diceOverlayHTML();
  if(G.phase==="draft")h+=draftOverlayHTML();
  if((G.phase==="draft"||G.phase==="draw")&&draftHandsOpen)
    h+=draftHandsOverlayHTML();
  if(G.phase==="turnbanner"){
    /* ターン表示だけのポップアップ。自動で消え、タップでも進める */
    h+='<div class="overlay turn-banner-overlay" role="dialog" aria-modal="true" '+
      'aria-label="'+roundLabel()+"開始"+
      (roundsLeftLabel()?"（"+roundsLeftLabel()+"）":"")+
      '" data-act="turn-banner-skip">'+
      '<div class="turn-banner"><div class="turn-banner-round">'+
      roundLabel()+"</div>"+
      (roundsLeftLabel()?'<div class="turn-banner-sub">'+roundsLeftLabel()+"</div>":"")+
      "</div></div>";
  }
  if(G.phase==="refill"&&G.refillCards.length){
    /* 候補3枚は同時に自動でめくれて表示され、そのまま1枚選ぶ */
    h+='<div class="overlay" role="dialog" aria-modal="true" aria-label="補充カード">'+
      '<div class="sheet"><div class="sheet-head"><h2>補充</h2></div>'+
      '<div class="sheet-body">'+
      '<div class="choices refill-choices'+(G.refillFlipReady?" flip-done":G.refillFlipStarted?" flip-started":"")+'">'+(function(){
        var refillRecs=refillRecommendations(G.refillCards);
        return G.refillCards.map(function(card,i){
          var recommended=!!refillRecs[i];
          return flipChoiceHTML("refill",i,
            (recommended?"おすすめ：":"")+"補充カード『"+card.def.name+"』を選ぶ",
            cardHTML(card,-1,G.player,null),
            "choice refill-choice"+(recommended?" recommend":""),
            recommended?'<span class="recommend-badge" aria-hidden="true">おすすめ</span>':"");
        }).join("");
      })()+'</div>'+
      '<p class="refill-progress" aria-live="polite">'+
      (comebackActive(G.player)?"逆転補正：SR・SSRが出やすい・":"")+
      '1枚タップで選ぶ</p>'+
      tutStripHTML()+
      '</div></div></div>';
  }
  if(G.overlay==="menu"){
    h+='<div class="overlay" data-act="close-overlay" role="dialog" aria-modal="true" aria-label="メニュー">'+
      '<div class="sheet menu-sheet"><div class="sheet-head"><h2>メニュー</h2>'+
      '<button class="btn sheet-close" data-act="close-overlay">閉じる</button></div>'+
      '<div class="sheet-body"><div class="menu-list">'+
      '<button class="menu-item" data-act="open-home"><span class="menu-label">ホームに戻る</span></button>'+
      '<button class="menu-item" data-act="menu-newgame"><span class="menu-label">ニューゲーム</span></button>'+
      '<button class="menu-item" data-act="open-tutorial"><span class="menu-label">チュートリアル</span></button>'+
      '<button class="menu-item" data-act="open-log"><span class="menu-label">ログ</span></button>'+
      '<button class="menu-item" data-act="open-shop"><span class="menu-label">駒ショップ<small>駒の見た目を切り替える（対戦を終えるごとに新しい駒が手に入る）</small></span></button>'+
      '<button class="menu-item" data-act="open-public-rules"><span class="menu-label">ルール<small>勝敗・ラウンドの流れ・置き方・コペイカ・課税・カード一覧</small></span></button>'+
      '<button class="menu-item" data-act="toggle-recommend" aria-pressed="'+recommendOn+'"><span class="menu-label">おすすめ・ヒント表示<small>取る駒・補充カードのおすすめは無料、置くマスのヒントはコペイカ'+CFG.focusRecommendCost+'枚で見る。OFFではボタンも出ずコストなし</small></span><span>'+(recommendOn?"ON":"OFF")+'</span></button>'+
      '<button class="menu-item" data-act="open-sound"><span class="menu-label">サウンド設定<small>効果音とBGMのオン・オフと音量を別々に設定する</small></span><span>›</span></button>'+
      '</div></div>'+
      '<div class="sheet-foot"><button class="btn" data-act="close-overlay" style="flex:none;padding:8px 26px">閉じる</button></div></div></div>';
  }
  if(G.overlay==="newgame-confirm"){
    /* 背景タップでは閉じない。「戻る」か「新しい対戦を始める」で選ぶ */
    h+='<div class="overlay" role="dialog" aria-modal="true" aria-label="ニューゲームの確認">'+
      '<div class="sheet menu-sheet"><div class="sheet-head"><h2>ニューゲーム</h2>'+
      '<button class="btn sheet-close" data-act="menu-back">戻る</button></div>'+
      '<div class="sheet-body">'+dataRowsHTML([["現在の対戦","終了"],["保存データ","上書き"]])+'</div>'+
      '<div class="sheet-foot confirm-foot">'+
      '<button class="btn" data-act="menu-back">戻る</button>'+
      '<button class="btn primary" data-act="newgame-confirm">始める</button>'+
      '</div></div></div>';
  }
  if(G.overlay==="info"){
    h+='<div class="overlay" data-act="close-overlay"><div class="sheet"><div class="sheet-head"><h2>'+esc(G.infoTitle)+'</h2>'+
      '<button class="btn sheet-close" data-act="close-overlay">閉じる</button></div>'+
      '<div class="sheet-body">'+(G.infoRows?dataRowsHTML(G.infoRows)
        :'<div class="rules"><p class="fx-text">'+esc(G.infoText)+'</p></div>')+'</div>'+
      '<div class="sheet-foot"><button class="btn" data-act="close-overlay" style="flex:none;padding:8px 26px">閉じる</button></div></div></div>';
  }
  if(G.overlay==="log"){
    h+='<div class="overlay" data-act="close-overlay"><div class="sheet"><div class="sheet-head"><h2>対戦ログ</h2>'+
      '<button class="btn sheet-close" data-act="close-overlay">閉じる</button></div>'+
      '<div class="sheet-body">'+statsHTML()+
      '<div class="loglist">'+G.log.map(logLineHTML).join("")+'</div></div>'+
      '<div class="sheet-foot"><button class="btn" data-act="restart" style="flex:none;padding:8px 20px">最初から</button>'+
      '<button class="btn" data-act="close-overlay" style="flex:none;padding:8px 26px">閉じる</button></div></div></div>';
  }
  if(G.overlay==="items")h+=itemsOverlayHTML();
  if(G.overlay==="shop")h+=shopOverlayHTML();
  if(G.overlay==="public-rules")h+=publicRulesOverlayHTML();
  if(G.over&&G.showResult){
    h+='<div class="overlay"><div class="sheet result-sheet"><div class="result" style="flex:none">'+
      (G.winner==="player"?"勝利！":G.winner==="enemy"?"敗北…":"引き分け")+'</div>'+
      stageResultNoteHTML()+
      unlockNoteHTML()+
      /* ポイント内訳と強化候補は背が高いので、スクロールする
         .sheet-body の中に入れて、結果画面のボタンが画面外へ
         押し出されないようにする */
      '<div class="sheet-body">'+skinResultHTML()+
      enhanceOfferHTML()+resultStatsHTML()+'</div>'+
      /* 勝利時だけ、結果をシェアする大きめの促しボタンを出す。
         負け・引き分けはフットの控えめなシェボタンだけ */
      (G.winner==="player"
        ?'<div class="result-share-cta"><button class="btn primary" '+
          'data-act="share-result">結果をシェアする</button></div>'
        :"")+
      '<div class="sheet-foot center"><button class="btn" data-act="open-home" style="flex:none;font-size:16px;padding:12px 24px">ホーム</button>'+
      (G.winner==="player"?""
        :'<button class="btn" data-act="share-result" style="flex:none;font-size:16px;padding:12px 20px">シェア</button>')+
      stageResultButtonsHTML()+'</div></div></div>';
  }
  if(shareOpen)h+=shareSheetHTML();
  return h;
}
/* 盤面と重ね画面を別々の層に置き、内容が変わった層だけを作り直す。
   以前は描画のたびに画面全体を作り直していたため、変わっていない部分の
   アニメーションまで再始動して、抽選前などで画面がピカピカしていた */
var lastBoardHTML=null,lastOverlayHTML=null;
/* 今の描画で使う置くヒント（renderで1回だけ計算する） */
var currentPlacementRecs={cells:{},discard:false};
function render(){
  if(IS_SIM)return;
  bgmSync(); /* ホームを離れたらBGMを止め、ホームなら（タップ後）鳴らす */
  if(classicOpen&&classic){
    var classicApp=document.getElementById("app");
    if(!document.getElementById("boardLayer"))
      classicApp.innerHTML='<div id="boardLayer"></div><div id="overlayLayer"></div>';
    var classicBoard=classicHTML();
    if(classicBoard!==lastBoardHTML){
      document.getElementById("boardLayer").innerHTML=classicBoard;
      lastBoardHTML=classicBoard;
    }
    fitClassicStage();
    /* 初回だけ、盤面の上に説明ポップアップを重ねる */
    var classicOver=classicShowIntro?classicIntroHTML():"";
    if(classicOver!==lastOverlayHTML){
      document.getElementById("overlayLayer").innerHTML=classicOver;
      lastOverlayHTML=classicOver;
    }
    /* 魔改造版の render 末尾の saveGame と同じく、描画のたびに自動保存する */
    saveClassic();
    positionTutSpot();
    return;
  }
  if(homeOpen){
    var homeBoard=homeHTML();
    var homeOver=shareOpen?shareSheetHTML()
      :(soundOpen?soundPanelHTML()
      :(homeConfirm?homeConfirmHTML()
      :(homeShop?shopOverlayHTML()
      :(homeOmikuji?omikujiOverlayHTML()
      :(homeMakai?makaiOverlayHTML():"")))));
    var homeApp=document.getElementById("app");
    if(!document.getElementById("boardLayer"))
      homeApp.innerHTML='<div id="boardLayer"></div><div id="overlayLayer"></div>';
    if(homeBoard!==lastBoardHTML){
      document.getElementById("boardLayer").innerHTML=homeBoard;
      lastBoardHTML=homeBoard;
    }
    if(homeOver!==lastOverlayHTML){
      document.getElementById("overlayLayer").innerHTML=homeOver;
      lastOverlayHTML=homeOver;
    }
    if(homeFocusPending&&!homeConfirm&&!homeOmikuji&&!homeShop&&!homeMakai){
      homeFocusPending=false;
      var homeBtn=document.querySelector(
        '[data-act="home-classic"]');
      if(homeBtn&&homeBtn.focus)homeBtn.focus({preventScroll:true});
    }
    if(homeOmikuji&&omikujiFocusPending){
      omikujiFocusPending=false;
      var omiBtn=document.querySelector(omikuji.phase!=="ready"
        ?'.omikuji-sheet [data-act="omikuji-close"]'
        :'[data-act="omikuji-draw"]');
      if(omiBtn&&omiBtn.focus)omiBtn.focus({preventScroll:true});
    }
    positionTutSpot();
    return;
  }
  var activeNumber=null;
  if(G.phase==="player"&&G.selectedPiece!==null)
    activeNumber=G.roundDraws[G.selectedPiece];
  currentPlacementRecs=placementRecommendations();
  var board='<div class="screen p'+G.player.cards.length+
    (G.tut?" tut":"")+
    /* 読むターンと操作するターンの分離は、押さないと進まない
       場面（gate）だけ（v0.39.0）。操作で進む場面では、案内文を
       出したまま盤面を操作でき、その操作で次へ進む */
    (G.tut&&!tutBarSlim()&&tutStepKind()==="gate"?" tut-reading":"")+
    (G.resolveSide==="player"?" resolve-me":
     G.resolveSide==="enemy"?" resolve-foe":"")+'">'+
    '<div data-tut="enemy">'+enemyHeadRowHTML()+cardsHTML(G.enemy,null)+intentHTML()+'</div>'+
    centerHTML()+
    cardsHTML(G.player,activeNumber)+
    controlsHTML()+
    /* 案内バーはグリッドの行に入れず、画面下部に重ねて出す
       （コメントが出てもカードが細くならないように） */
    tutBarHTML()+
    '</div>';
  var over=(G.toast&&G.toast.deny
      ?'<div class="toast deny" role="status" aria-label="'+esc(G.toast.text)+'">✕</div>'
      :G.toast&&G.toast.text
      ?'<div class="toast" role="status">'+esc(G.toast.text)+"</div>"
      :"")+
    overlayHTML()+(soundOpen?soundPanelHTML():"");
  var app=document.getElementById("app");
  if(!document.getElementById("boardLayer"))
    app.innerHTML='<div id="boardLayer"></div><div id="overlayLayer"></div>';
  if(board!==lastBoardHTML){
    document.getElementById("boardLayer").innerHTML=board;
    lastBoardHTML=board;
  }
  if(over!==lastOverlayHTML){
    document.getElementById("overlayLayer").innerHTML=over;
    lastOverlayHTML=over;
  }
  if(tutorial){
    positionTutorial();
    if(tutorial.focusStep!==tutorial.step){
      tutorial.focusStep=tutorial.step;
      var nextBtn=document.querySelector('[data-act="tut-next"]');
      if(nextBtn&&nextBtn.focus)nextBtn.focus({preventScroll:true});
    }
  }
  positionTutSpot();
  tutTypeSync();
  tutStoryTypeSync();
  saveGame();
}

if(!IS_SIM){
  document.getElementById("app").addEventListener("pointerdown",function(e){
    seWarm(); /* 効果音の AudioContext をタップのうちに用意・再開する */
    /* 自動再生制限対策: 最初のタップを合図にホームBGMの再生を許可する */
    bgmUnlocked=true; bgmSync();
    /* ログ・メニュー等のボタンを押したときは早送りにしない */
    if(e.target&&e.target.closest&&e.target.closest("button,[data-act]"))return;
    /* チュートリアル中のタップは説明の操作だけ。演出スキップ扱いにしない */
    if(tutorial||homeOpen)return;
    /* 抽選フェーズのタップはスキップ操作そのものなので、演出スキップ扱いにしない */
    if(G&&G.busy&&G.phase!=="turnbanner"&&G.phase!=="draw"&&G.phase!=="dice"&&G.phase!=="draft"){G.fxSkip=true;G.skipTapAt=Date.now();}
  });
  /* 最初の操作で保留中の AudioContext を確実に目覚めさせる。
     pointerdown だけでは再開が認められない端末（iOS Safari 等）が
     あるため、touchend / click / キー操作でも同じアンロックを行い、
     resume が完了した時点でもう一度 bgmSync を呼ぶ。これにより
     「設定を一度OFF→ONしないと鳴らない」状態を避ける */
  ["pointerdown","touchend","click","keydown"].forEach(function(ev){
    document.addEventListener(ev,function(){
      bgmUnlocked=true;
      if(seCtx&&seCtx.state!=="running"){
        var p=null;
        try{p=seCtx.resume();}catch(e){}
        if(p&&p.then)p.then(function(){bgmSync();});
      }
      bgmSync();
    },true);
  });
  document.getElementById("app").addEventListener("click",function(e){
    var el=e.target.closest("[data-act]");
    if(!el||el.disabled)return;
    var act=el.getAttribute("data-act");
    /* 専用の音がある操作はクリック音より優先する:
       戻るボタンは戻る音、始める系はスタート音 */
    if(BACK_SE_ACTS.indexOf(act)>=0)seBack();
    else if(START_SE_ACTS.indexOf(act)>=0)seStart();
    else if(act==="home-start"){
      /* 保存があるときは確認を開くだけなのでクリック音、
         ないときはそのまま対戦開始なのでスタート音 */
      if(peekSave())seClick(); else seStart();
    }
    else if(CLICK_SE_ACTS.indexOf(act)>=0)seClick();
    /* 実践チュートリアルの結果画面から再戦・ホーム・次ステージで
       離れるときは、先にチュートリアル完了の後片付け
       （ステージ1クリア扱い）を済ませ、行き先は各ボタンの
       通常の動きに任せる（v0.42.0） */
    if(G&&G.tut&&G.tut.resultPhase&&
       (act==="restart"||act==="open-home"||act==="stage-next"))
      tutFinalizeResult();
    if(act==="home-makai"){homeMakai=true;render();return;}
    if(act==="makai-back"){homeMakai=false;render();return;}
    if(act==="intent-toggle"){intentOpen=!intentOpen;render();return;}
    if(act==="share-home"){shareGame(shareHomeText());return;}
    if(act==="share-result"){shareGame(resultShareText());return;}
    if(act==="share-close"){
      if(el.classList.contains("overlay")&&e.target!==el)return;
      shareOpen=false;shareCopied=false;render();return;
    }
    if(act==="share-copy"){copyShareURL();return;}
    if(act==="home-continue"){
      homeOpen=false; homeConfirm=false; homeMakai=false;
      if(G&&!G.over)render();
      else if(!loadGame())newGame();
      return;
    }
    if(act==="home-start"){
      /* 「はじめから」は常にステージ1から（ステージ切替で選んでいる
         相手から始まるのではない）。開始先は startNewFromHome 側で
         進行リセット＋実践チュートリアル経由にそろえる */
      homeStagePending=0;
      if(peekSave()){homeConfirm=true;render();}
      else startNewFromHome();
      return;
    }
    if(act==="stage-prev"&&homeOpen){
      homeStageSel=Math.max(0,homeSelectedStage()-1);
      render();
      return;
    }
    /* ホームのステージ切替の › と、結果画面の「次のステージへ」は
       同じ data-act="stage-next" を使う。ホーム表示中だけ切替として
       扱い、それ以外（結果画面）は下のステージ進行側へ渡す。
       以前はここで常に横取りして再描画だけしていたため、結果画面の
       「次のステージへ」が押せても進めなかった */
    if(act==="stage-next"&&homeOpen){
      homeStageSel=Math.min(currentStageIndex(),homeSelectedStage()+1);
      render();
      return;
    }
    if(act==="stage-intro-close"){
      if(G)G.stageIntroPending=false;
      render();
      return;
    }
    if(act==="stage-next"){
      if(G&&typeof G.stageIndex==="number"&&
         G.stageIndex+1<STAGES.length&&
         stageUnlocked(G.stageIndex+1)){
        classicStopAuto(); classicOpen=false;
        homeOpen=false; homeConfirm=false;
        startStageGame(G.stageIndex+1);
      }
      return;
    }
    if(act==="home-start-confirm"){startNewFromHome();return;}
    if(act==="home-confirm-back"){homeConfirm=false;homeStagePending=null;render();return;}
    if(act==="home-classic"){startClassic();return;}
    if(act==="home-omikuji"){openOmikuji();return;}
    if(act==="omikuji-draw"){drawOmikuji();return;}
    if(act==="omikuji-help"){omikujiHelp=!omikujiHelp;render();return;}
    if(act==="omikuji-close"){
      if(el.classList.contains("overlay")&&e.target!==el)return;
      closeOmikuji();return;
    }
    if(act==="classic-intro-close"){closeClassicIntro();return;}
    if(act==="classic-rules"){openClassicRules();return;}
    if(act==="classic-draw"){classicDraw();return;}
    if(act==="classic-cell"){
      classicCloseCell(+el.getAttribute("data-r"),+el.getAttribute("data-c"));
      return;
    }
    if(act==="classic-auto"){setClassicAuto(!classic.auto);return;}
    if(act==="classic-history"){classic.showAllHistory=!classic.showAllHistory;render();return;}
    if(act==="classic-restart"){newClassicGame();render();return;}
    if(act==="classic-home"){classicGoHome();return;}
    if(act==="home-tutorial"){
      homeOpen=false; homeConfirm=false;
      if(G&&!G.over)startTutorial(false);
      else if(peekSave()&&loadGame())startTutorial(false);
      else{tutorialAfterDeal=true;restartGame();}
      return;
    }
    if(act==="open-home"){
      if(G)G.overlay=null;
      classicStopAuto(); classicOpen=false;
      homeOpen=true; homeConfirm=false; homeOmikuji=false; homeShop=false; homeMakai=false;
      homeFocusPending=true;
      saveGame(); render(); return;
    }
    if(act==="home-shop"){homeShop=true;render();return;}
    if(act==="open-sound"){soundOpen=true;render();return;}
    if(act==="sound-close"){
      if(el.classList.contains("overlay")&&e.target!==el)return;
      soundOpen=false;render();return;
    }
    if(act==="sound-toggle-se"){
      setSeMuted(!seMuted);render();
      if(!seMuted)sePlace(false); /* ONに戻したら確認で1回鳴らす */
      return;
    }
    if(act==="sound-toggle-bgm"){setBgmMuted(!bgmMuted);render();return;}
    if(act==="shop-close"){
      if(homeShop){homeShop=false;render();return;}
      if(G){G.overlay="menu";render();}
      return;
    }
    if(act==="shop-select"){selectSkin(el.getAttribute("data-id"));render();return;}
    if(act==="tut-next"){tutorialNext();return;}
    if(act==="tut-back"){tutorialBack();return;}
    if(act==="tut-skip"){endTutorial();return;}
    if(act==="tutp-skip"){exitPracticalTutorial(false);return;}
    if(act==="tutp-next"){tutNext();return;}
    if(act==="tutp-result-next"){finishPracticalTutorial();return;}
    if(act==="tutstory-next"){tutStoryNext();return;}
    if(act==="tutstory-skip"){tutStorySkip();return;}
    if(act==="turn-banner-skip"){skipTurnBanner();return;}
    if(act==="deal-choose"){chooseDealCard(+el.getAttribute("data-i"));return;}
    if(act==="draw-start"){startDraw();return;}
    if(act==="dice-roll"){rollDice();return;}
    if(act==="dice-next"){enterDraftPhase();return;}
    if(act==="draft-pick"){playerDraftPick(+el.getAttribute("data-i"));return;}
    if(act==="draft-next"){finishDraft();return;}
    if(act==="draft-hands-open"){openDraftHands();return;}
    if(act==="draft-reroll-mode"){
      draftRerollMode=!draftRerollMode&&playerCanReroll();
      render(); return;
    }
    if(act==="draft-hands-foe-toggle"){
      draftHandsFoeOpen=!draftHandsFoeOpen;render();return;
    }
    if(act==="draft-hands-close"){
      if(el.classList.contains("overlay")&&e.target!==el)return;
      closeDraftHands();return;
    }
    if(act==="reroll-piece"){useRerollPiece(+el.getAttribute("data-i"));return;}
    if(act==="draw-next"){finishDraw();return;}
    if(act==="draw-skip"){skipDraw();return;}
    if(act==="open-items"){G.overlay="items";render();return;}
    if(act==="item-use"){
      var itemId=el.getAttribute("data-id");
      if(itemId==="trick")playerUseTrick();
      else if(itemId==="double")playerToggleDouble();
      return;
    }
    if(G&&Date.now()-(G.skipTapAt||0)<400)return;
    if(act==="focus-card")selectFocusCard(+el.getAttribute("data-ci"));
    else if(act==="fill")playerFill(+el.getAttribute("data-ci"),+el.getAttribute("data-r"),+el.getAttribute("data-c"));
    else if(act==="piece")selectPiece(+el.getAttribute("data-i"));
    else if(act==="discard")playerDiscard();
    else if(act==="finish"){
      /* ターン結果の文は出さず、そのまま確定して効果発生へ進む */
      if(playerCanSelect()&&allAssigned())finishTurn();
    }
    else if(act==="buy-recommend")buyPlacementRecommend();
    else if(act==="focus")playerFocus();
    else if(act==="focus-shield")playerFocusShield();
    else if(act==="focus-wild")playerFocusWild();
    else if(act==="refill")chooseRefill(+el.getAttribute("data-i"));
    else if(act==="restart"){
      classicStopAuto(); classicOpen=false;
      homeOpen=false; homeConfirm=false;
      restartGame();
    }
    else if(act==="open-menu"){G.overlay="menu";render();}
    else if(act==="menu-newgame"){G.overlay="newgame-confirm";render();}
    else if(act==="menu-back"){G.overlay="menu";render();}
    else if(act==="newgame-confirm"){restartGame();}
    else if(act==="open-log"){G.overlay="log";render();}
    else if(act==="open-shop"){G.overlay="shop";render();}
    else if(act==="enh-apply"){applyEnhancementChoice(el.getAttribute("data-id"));}
    else if(act==="enh-skip"){skipEnhancementChoice();}
    else if(act==="open-public-rules"){G.overlay="public-rules";render();}
    else if(act==="open-tutorial"){startTutorial(false);}
    else if(act==="toggle-recommend"){setRecommendOn(!recommendOn);render();}
    else if(act==="card-info"){
      var infoActor=el.getAttribute("data-side")==="player"
        ?G.player:G.enemy;
      var ecard=infoActor.cards[+el.getAttribute("data-ci")];
      if(ecard){
        G.infoTitle=(infoActor.key==="player"?"あなたの":"相手の")+
          "カード『"+ecard.def.name+"』（"+tierLabel(ecard.def)+
          "／"+ecard.def.catLabel+"）";
        G.infoText=effectDescFull(ecard)+
          (ecard.def.round?roundDescFull(ecard)+
            "列が完成するとこのカードは終了し、毎ラウンド効果も失われます。":"");
        G.infoRows=null; G.overlay="info";render();
      }
    }
    else if(act==="focus-info"){
      G.infoTitle="コペイカ";
      G.infoRows=[
        ["あなたのコペイカ",G.player.focus+"枚／"+CFG.focusMax+"枚"],
        ["相手のコペイカ",G.enemy.focus+"枚／"+CFG.focusMax+"枚"],
        ["表示","コペイカ（小銭）の円と数字。欠片の数と数字が枚数"],
        ["獲得","破棄／十の位一致（1ラウンドに1回）／毎ラウンド効果"],
        [CFG.focusRecommendCost+"枚を消費","置き場のヒントを見る（そのラウンドの置き場判断の間。即時消費で、他の使い道とは別枠）"],
        [CFG.focusShieldCost+"枚を消費","課税 −"+rub(shieldAmount(G.player,CFG.focusShieldValue))+"（相手の儲けから引く）"],
        [CFG.focusCost+"枚を消費","残り駒を取る（相手の予定の駒も、"+rub(CFG.comebackGap)+"以上勝っているとき以外は先に取れる。取ると相手の予定は取り消しで、相手は消費しない）"],
        [CFG.focusWildCost+"枚を消費","選択中の駒を好きなマスへ強制割当する（完全一致で置ける）"]];
      G.overlay="info";render();
    }
    else if(act==="close-overlay"){
      if(el.classList.contains("overlay")&&e.target!==el)return;
      G.overlay=null;render();
    }
  });
  /* サウンド設定の音量スライダー: ドラッグ中は再描画せず、音量と
     ％表示だけをその場で更新する（再描画するとツマミを掴み直す
     ことになるため）。離したときは「change」で確定する */
  document.getElementById("app").addEventListener("input",function(e){
    var t=e.target;
    if(!t||!t.classList||!t.classList.contains("sound-slider"))return;
    var v=(+t.value)/100;
    if(t.getAttribute("data-vol")==="se")setSeVolume(v);
    else setBgmVolume(v);
    var pct=t.parentNode?t.parentNode.querySelector(".sound-pct"):null;
    if(pct)pct.textContent=Math.round(v*100)+"%";
  });
  /* 効果音のスライダーを離したら、確認で1回鳴らす */
  document.getElementById("app").addEventListener("change",function(e){
    var t=e.target;
    if(!t||!t.classList||!t.classList.contains("sound-slider"))return;
    if(t.getAttribute("data-vol")==="se"&&!seMuted)sePlace(false);
  });
  document.addEventListener("visibilitychange",function(){
    bgmSync(); /* 隠れたらBGMを止め、戻ったらホームでのみ再開する */
    if(document.visibilityState==="hidden"){
      /* 普通のロトの自動抽選は、見ていない間は止める */
      if(classic&&classic.auto){classicStopAuto();if(classicOpen)render();}
      saveGame();
      saveClassic();
    }
  });
  window.addEventListener("pagehide",function(){saveGame();saveClassic();});
  window.addEventListener("resize",function(){positionTutorial();positionTutSpot();});
  /* シート内のスクロールやフォント読み込み完了でも、スポット
     ライトの位置を取り直す（v0.38.0）。表示領域の大きさの
     変化（モバイルのツールバー伸縮など）でも取り直す。
     スポットライト表示中は毎フレームの追従（tutSpotTrack）が
     本体で、こちらは表示外からの呼び直し用（v0.39.0） */
  window.addEventListener("scroll",function(){positionTutSpot();},true);
  if(window.visualViewport)
    window.visualViewport.addEventListener("resize",function(){positionTutSpot();});
  if(document.fonts&&document.fonts.ready)
    document.fonts.ready.then(function(){positionTutSpot();});
  document.addEventListener("keydown",function(e){
    /* めくり候補（div role="button"）のキーボード操作 */
    if((e.key==="Enter"||e.key===" ")&&e.target&&e.target.closest){
      var flipEl=e.target.closest(".flip-choice");
      if(flipEl){e.preventDefault();
        if(getComputedStyle(flipEl).pointerEvents!=="none")flipEl.click();
        return;}
    }
    if(homeOmikuji&&e.key==="Escape"){closeOmikuji();return;}
    if(tutStory){
      if(e.key==="Enter"||e.key===" "||e.key==="ArrowRight")tutStoryNext();
      else if(e.key==="Escape")tutStorySkip();
      return;
    }
    if(!tutorial)return;
    if(e.key==="Escape")endTutorial();
    else if(e.key==="ArrowRight")tutorialNext();
    else if(e.key==="ArrowLeft")tutorialBack();
  });
  /* まずスタート画面を出す。保存は「続きから」で読み込み、
     初回のチュートリアルは配布で1枚選んで自分のカードが
     盤面に出てから出す（chooseDealCard） */
  render();
  /* 開いたら再生: 読み込み時点でもBGMの開始を試みる。自動再生が
     許可される環境ではそのまま鳴り始め、制限される環境では
     コンテキストが保留のまま待機し、最初の操作（上のジェスチャ
     監視）で確実に鳴り始める */
  bgmUnlocked=true;
  seWarm();
  bgmSync();
}
