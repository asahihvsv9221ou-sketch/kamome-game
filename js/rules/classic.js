"use strict";
/* ===== ルール（一般公開用） =====
   メニューの「ルール」は誰でも見られる遊び方だけを書く */
function publicRulesOverlayHTML(){
  return '<div class="overlay" data-act="close-overlay" role="dialog" aria-modal="true" aria-label="ルール"><div class="sheet"><div class="sheet-head"><h2>ルール</h2>'+
      '<button class="btn sheet-close" data-act="close-overlay">閉じる</button></div>'+
      '<div class="sheet-body"><div class="rules">'+
      '<h3>勝敗</h3>'+
      '<p>魔改造版は<b>全'+CFG.maxRounds+'ラウンド</b>で、終了時点で多く稼いだ方の勝ちです。同額なら決着がつくまで延長ラウンドを続けます。真ん中のお金メーターが今の金額で、左が相手、右があなたです。完全一致で'+rub(CFG.exactScore)+'、<b>列完成で'+rub(CFG.rowScore)+'</b>が基礎の儲けで、列完成時には役の上乗せも入り、カード効果でも儲けが増えます。列をそろえられるかが勝負の中心です。</p>'+
      '<p>開始時は候補3枚から1枚選んで対戦開始（相手も同じ）。手札は1枚から始まり、上限はラウンド2で2枚、ラウンド3以降'+CFG.maxCards+'枚に増えます。進行は自動で保存されます。</p>'+
      '<h3>ステージ</h3>'+
      '<p>魔改造版は<b>全'+STAGES.length+'ステージ</b>制で、ステージごとに相手が固定です。相手はステージごとに初期資金ボーナスを持ちます（'+STAGES.map(function(s,i){return "STAGE "+(i+1)+" "+s.ru+" +"+s.bonus+"₽";}).join("／")+'）。<b>勝つと次のステージが解禁</b>され、負けても進行（ステージ解禁・解禁済みカード）は保持されたまま、同じステージに再挑戦できます。クリア済みステージは、ホームの「魔改造ロト」ボタンで開く画面のステージ表示の ‹ › で切り替えて遊び直せます（未解禁のステージには切り替えられません）。</p>'+
      '<h3>相手の専用カードと山札の傾向</h3>'+
      '<p>相手の山札はあなたの山札とは別に組まれていて、相手ごとに<b>専用カードが1種</b>だけ入り、通常カードの構成にも傾向があります。専用カードは相手の山札にだけ入り、<b>あなたの山札・配布・補充候補には入りません</b>。相手が専用カードを持っているときは、盤面の相手カードの効果表示（見出しの「効果」）でそのまま確認できます。</p>'+
      '<ul>'+
      STAGES.map(function(s,i){
        var d=foeCardDef(i);
        return '<li class="fx-li"><b>STAGE '+(i+1)+' <span lang="ru">'+esc(s.ru)+'</span></b>：専用カード<b style="color:var(--cat-'+d.cat+')">『'+esc(d.name)+'』</b>（'+d.catLabel+'・'+tierLabel(d)+'／相手の山札に'+d.copies+'枚）：'+escWithFocusIcon(effectDescFull({def:d}))+(d.round?escWithFocusIcon(roundDescFull({def:d})):"")+'山札は<b>'+s.biasLabel+'</b>です。</li>';}).join("")+
      '</ul>'+
      '<h3>ラウンドの流れ</h3>'+
      '<p>毎ラウンド効果 → 駒'+CFG.drawsPerRound+'個を抽選 → サイコロ（大きい目が先に選ぶ）→ 交互に駒を'+CFG.draftPicksEach+'個ずつ選ぶ（残り1個は通常使わない）→ <b>相手の見込みが表示される</b> → あなたが選んだ2個の行き先を決めて「決定」を押す → 相手が予定どおりに動く → 効果発生。</p>'+
      '<p>袋には1〜'+CFG.poolMax+'の駒が各'+CFG.poolCopies+'個入っていて、引いた駒は袋に戻しません。サイコロが決めるのは駒を選ぶ順番だけで、置く順番は毎ラウンドこの形です。相手の見込みには、どの駒をどこに置くかと、合計の金額の見込みが出るので、それを見て置き場所・課税・コペイカの使い方を決めてください。あなたの番では「見込み」に、今の選択で実際に入る金額とその内訳（自分の数字だけ）が出ます。</p>'+
      '<h3>置き方</h3>'+
      '<p>カードは横の列3つ（各列は数字5個と空白4マス）で、数字は1枚に15個あります。駒の行き先は、カードに<b>置く（埋める）</b>か<b>破棄</b>の2つだけ。置けるのは次の3つだけで、それ以外は破棄します。</p>'+
      '<div class="match-legend"><span class="lg">駒が42の例：</span>'+
      '<span class="lg"><span class="legend-chip match-exact">42</span>完全一致＝+'+rub(CFG.exactScore)+'＋カード効果</span>'+
      '<span class="lg"><span class="legend-chip match-ones">32</span>一の位一致＝−'+rub(1)+'</span>'+
      '<span class="lg"><span class="legend-chip match-tens">47</span>十の位一致＝コペイカ'+focusPizzaHTML(CFG.focusMax,{mini:true,after:true})+'+1</span>'+
      '<span class="lg"><span class="legend-chip match-none">35</span>埋められない</span></div>'+
      '<p>割り当てた駒やマスをもう一度押すと割り当てが外れ、「決定」を押すまでは何度でも選び直せます。一の位・十の位のボーナスは各1ラウンド1回までで、完全一致のときは付きません。完全一致でない置き方でも、カード効果の条件（「数字を閉じる度」「同じ列で数字を2個閉じる度」「数字を3個閉じる度」）を満たせば効果は発動します。マスの下の帯は色だけで結果の種類を示し（金＝完全一致／赤＝列完成／青＝一の位（課税）／緑＝十の位（コペイカ））、列完成ができるマスには赤枠が付きます。</p>'+
      '<h3>列完成・役・ミニ役</h3>'+
      '<p><b>横5個の数字が全部閉じたら列完成</b>で'+rub(CFG.rowScore)+'稼ぎ、そのカードは終了して手札から外れます（縦・斜めは列完成にはなりません）。ラウンド終了時に手札が次のラウンドの上限未満なら、候補3枚から1枚選んで補充します。</p>'+
      '<p><b>役</b>は列が完成したとき、その列の5つの数字の並びで判定して列完成に上乗せされます。違う役は重なります。役の最大は、カードの見出しの「役 最大」の札に出ます（そのカードで一番高い列の見込みです）。役に関わるマスには下辺に金の線が付きます。</p>'+
      '<div class="match-legend">'+
      '<span class="lg"><b>下の位そろい</b>：同じ下の位が2つで+'+rub(1)+'、3つで+'+rub(3)+'、4つ以上で+'+rub(5)+'</span>'+
      '<span class="lg"><b>十の位そろい</b>：同じ十の位が3つで+'+rub(1)+'、4つで+'+rub(2)+'、5つで+'+rub(5)+'</span>'+
      '<span class="lg"><b>連番</b>：23・24・25のように2つ続くと+'+rub(1)+'、3つで+'+rub(3)+'、4つ以上で+'+rub(5)+'</span>'+
      '<span class="lg"><b>下の位の連番</b>：3・14・25のように下の位が3つ続き十の位が全部違うと+'+rub(1)+'、4つで+'+rub(2)+'、5つで+'+rub(3)+'</span>'+
      '<span class="lg"><b>ぞろ目</b>：11・22のような数字が2つで+'+rub(3)+'、3つ以上で+'+rub(5)+'</span></div>'+
      '<p><b>ミニ役</b>は、横・縦・斜めに隣り合う3マス（数字のあるマス）が全部埋まった時点で、1つにつき+'+rub(CFG.miniRoleScore)+'がその場で入ります。あと1マスでそろうマスには◆の印が付きます。</p>'+
      '<h3>課税</h3>'+
      '<p>課税は、かけられた側がそのラウンドに稼ぐ儲けからその分だけ引かれます。引かれた分だけ課税も減り、残りはラウンド終了で消えます。上限は'+rub(CFG.shieldMax)+'で、超えた分はその場で消えます。緑の<b>非課税</b>だけは課税で引かれません。カードには%で決まるものもあります（比例課税は相手のそのラウンドの儲けの50%、出来高払いは自分のそのラウンドの儲けの40%が追加）。</p>'+
      '<h3>コペイカ</h3>'+
      '<p>破棄1個ごとにコペイカ'+focusPizzaHTML(CFG.focusMax,{mini:true,after:true})+'+1、十の位一致でコペイカ'+focusPizzaHTML(CFG.focusMax,{mini:true,after:true})+'+1（1ラウンド1回まで）、カード効果でも増えます（上限'+CFG.focusMax+'枚）。円と数字が今の枚数です。使い道は1ラウンドに1つまでで、'+CFG.focusShieldCost+'枚で課税 −'+rub(CFG.focusShieldValue)+'、'+CFG.focusCost+'枚でドラフトの残り駒を取って3個目として使え、'+CFG.focusWildCost+'枚で選択中の駒を好きなマスへ強制割当して、完全一致で置けます。</p>'+
      '<p>残り駒を相手も使う予定のときは、金額差で優先が決まります。<b>あなたが'+rub(CFG.comebackGap)+'以上勝っているときは相手の予定が優先</b>し、その駒は取れません。それ以外（差が'+rub(CFG.comebackGap)+'未満の拮抗、またはあなたが負けているとき）は、置く順で先手のあなたが相手の予定より先にコペイカ'+CFG.focusCost+'枚で取れます。あなたが取った場合、相手のその予定は取り消しになり、<b>相手はコペイカを消費しません</b>。取りを取り消せば相手の予定は戻ります。</p>'+
      '<p>これとは別枠で、コペイカ'+CFG.focusRecommendCost+'枚をその場で払うと、そのラウンドの置き場のヒントが見られます。ドラフトで取る駒と補充カードのおすすめは無料で、強い候補に青緑の「おすすめ」マークが付き、置き場のヒントは同じ青緑の「ヒント」マークで出ます。表示はメニューの「おすすめ・ヒント表示」で消せます。</p>'+
      '<h3>アイテム</h3>'+
      '<p>アイテムは3種で、開始時にあなたと相手がランダムで1個ずつ持ち、<b>列完成したときにもう1個</b>もらえます（上限'+CFG.itemMax+'個。同じものを重ねて持てます）。手元の「アイテム」グループのボタンに持っている印（↻／⇄／×'+CFG.doubleRate+'）が出て、押すと一覧が開きます。相手の持ち物は相手の顔の横の札で分かり、相手が使うときは「相手の見込み」に出ます。</p>'+
      '<ul>'+
      '<li><b>リロール</b>：駒を選ぶ自分の番に、まだ選ばれていない駒1個を袋から引き直します（元の駒は袋に戻ります）。使っても自分の番は続き、そのまま駒を選べます。相手も自分の番に使い、使ったときはドラフト画面で知らせが出ます。</li>'+
      '<li><b>トリック</b>：選択している自分の駒1個を、相手の駒1個とランダムに交換します。交換したら相手の予定は新しい駒で決め直され、その場で表示が変わります。</li>'+
      '<li><b>二重取り</b>：このターンの儲けと非課税が'+CFG.doubleRate+'倍になります。課税で引かれるのは儲け側だけで、「決定」を押すまでは選び直せます。</li>'+
      '</ul>'+
      '<h3>カードの段階</h3>'+
      '<p>段階は<b>N＜R＜SR＜SSR</b>の1つだけで、強さと出にくさの両方を表します。枠の色とカード名の横のチップが段階で、N=灰／R=青／SR=紫／SSR=金です。SRは効果の金額に+'+rub(1)+'、SSRは+'+rub(2)+'が乗っています。強いカードは最初から山札に入っておらず、最初の対戦はN・Rだけです。<b>1戦終えるとSR</b>、<b>2戦終えるとSSR</b>が次の対戦から追加されます（勝敗どちらでも数えます）。</p>'+
      '<p>背景と上辺の色は系統です（儲け=赤／課税=青／非課税=緑／妨害=紫／複合=橙）。</p>'+
      '<h3>逆転補正</h3>'+
      '<p>'+rub(CFG.comebackGap)+'以上差が開くと、負けている側に補正が付きます。サイコロの出目1↑（'+rub(CFG.comebackGap*2)+'以上差では2↑）、かける課税が増える、補充候補で強い段階（SR・SSR）が出やすくなる、の3つです。</p>'+
      '<h3>駒スキン</h3>'+
      '<p>魔改造ロトの対戦を<b>1戦終えるごとに</b>、勝敗に関係なく、駒の見た目（スキン）が1つ手に入ります。順番は決まっていて、氷の結晶→金貨→太鼓→かもめ→サモワール→アヒル→マトリョーシカの順に、未入手のものが解放されます。ホーム（または対戦中のメニュー）の<b>駒ショップ</b>で、所持しているスキンを切り替えられます（未入手のものも姿は見られます）。スキンは通常ロト・魔改造ロト・おみくじの駒すべてに適用されます。</p>'+
      '<h3>カード強化</h3>'+
      '<p>ステージに<b>勝つと</b>、結果画面で強化候補が3つ提示され、1つ選んで適用できます（見送りも可）。強化したカード種は、次以降の対戦であなたの手札・候補に出たときに性質が変わります（同じカード種の強化は1段階まで。相手のカードは変わりません）。強化は必ず代償とセットの性質変化で、金額が上がる代わりに発動条件が厳しくなる、非課税でなくなる代わりに金額が上がる、といった形だけです。強化後の効果が、他のどのカードとも「発動条件×種類×金額」で同一になることはありません。</p>'+
      '<h3>カード一覧</h3><ul>'+
      CARD_DEFS.map(function(d){
        var effDef=ownedEnhancements[d.id]?enhancedDefFor(d):d;
        var c={def:effDef};
        return '<li class="fx-li"><b style="color:var(--cat-'+d.cat+')">'+esc(d.name)+'</b>（'+d.catLabel+'・'+tierLabel(d)+(effDef.enhanced?'・強化済み':'')+'）：'+escWithFocusIcon(effectDescFull(c))+
          (effDef.round?escWithFocusIcon(roundDescFull(c)):"")+'</li>';}).join("")+
      '</ul>'+
      '<h3>ロシアンロト</h3>'+
      '<p>ホームの「ロシアンロト」は、ロシアの伝統的な遊びで、魔改造前のもとのロシア式ロトです。1〜90の木の小樽駒を布袋から1個ずつ引き、カード（3列×9マス・各列5個・計15個）の同じ数字をタップで閉じます。1列全部閉じたら小さな勝ち、15個全部閉じたら勝ちで、お金・カード効果・コペイカ・課税はありません。番号の通称（11＝ドラムスティック、90＝おじいさんなど）はロシアンロトとおみくじに出ます（魔改造版には出ません）。</p>'+
      '<p>相手の名前は「相手」の横にロシア語で出ます（お金メーターは「相手」のままです）。対戦ごとに変わります。</p>'+
      '<h3>おみくじ</h3>'+
      '<p>ホームの「おみくじ」はおまけで、ロシアのロト占い（гадание на лото）を元にしています。袋から駒を1個引き、数字の各位を足して一桁にして占います。1・7・8・11・19・21・44・50・60・69・77・80・88・90は足さずに、特別な数字としてそのまま占います。引いた駒の番号と通称、短い占いの言葉が出ます。1日1回だけ引けて、引いた結果は端末に保存されてその日ずっと表示されます。日付が変わるとまた引けます。対戦には影響しません。</p>'+
      '</div></div>'+
      '<div class="sheet-foot"><button class="btn" data-act="close-overlay" style="flex:none;padding:8px 26px">閉じる</button></div></div></div>';
}
/* ===== 普通のロト（魔改造前のもとのロシア式ロト） =====
   1〜90の木の小樽駒を布袋から1個ずつ引いて読み上げ、カード
   （3列×9マス・各列5個・計15個）の同じ数字を閉じる。相手も
   カード1枚を持ち、1列全部閉じたら小さな勝ち（そのまま続ける）、
   15個全部閉じたら勝ち。お金・カード効果・コペイカ・課税はない。
   自分の数字はタップで閉じ、相手は自動で閉じる。自動で引く
   切替では自分の数字も自動で閉じる（見ているだけでも進む）。
   番号の通称は普通のロトだけに付け、魔改造版には付けない */
/* ロシア式ロトで実際に使われる番号の通称（民間の呼び名）。
   形（11=ドラムスティック、77=小さな斧、88=マトリョーシカ）、
   ことわざ・歌・年号（61=ガガーリン）などから来る。地域や家庭で
   呼び名は少し違うので、広く知られたものを1つだけ選んだ。
   通称が定まっていない番号（34・35・37・52・54・58・62・65・
   67・68・72・73・74・76・78・83・84など）は無理に作らず、
   数字だけを出す。最近の災害・疫病にちなむ呼び名も入れていない */
var CLASSIC_CALLS={
  1:["кол","杭"],2:["лебедь","白鳥"],3:["на троих","三人で"],
  4:["стульчик","小さな椅子"],5:["отличник","優等生"],
  6:["Чехов","チェーホフ"],7:["топор","斧"],
  8:["матрёшка","マトリョーシカ"],9:["День Победы","戦勝記念日"],
  10:["бычий глаз","牛の目"],
  11:["барабанные палочки","ドラムスティック"],
  12:["дюжина","1ダース"],13:["чёртова дюжина","悪魔のダース"],
  14:["День святого Валентина","バレンタイン"],
  15:["пятнадцатилетний капитан","十五歳の船長"],
  16:["кругом шестнадцать","ぐるり十六"],
  17:["где мои семнадцать лет","私の十七歳"],
  18:["в первый раз","はじめて"],
  20:["лебединое озеро","白鳥の湖"],21:["очко","オチコ"],
  22:["утята","子ガモ"],23:["два притопа, три прихлопа","足2・手3"],
  24:["лебедь на стуле","椅子の白鳥"],
  25:["опять двадцать пять","また二十五"],
  26:["комиссары","委員たち"],27:["лебедь с топором","斧と白鳥"],
  28:["сено косим","干し草を刈る"],29:["високосный год","うるう年"],
  30:["тридцать лет, а ума нет","三十、知恵なし"],
  31:["с Новым годом","新年おめでとう"],
  32:["три притопа, два прихлопа","足3・手2"],
  33:["кудри","巻き毛"],36:["температура","平熱"],
  38:["38 попугаев","オウム38羽"],39:["Ветхий Завет","旧約聖書"],
  40:["Али-Баба","アリババ"],41:["ем один","一人で食べる"],
  42:["сороковые роковые","運命の四十年代"],
  43:["Сталинград","スターリングラード"],
  44:["стульчики","小さな椅子たち"],
  45:["баба ягодка опять","またベリー"],
  46:["хромосомы","染色体"],47:["серебро","銀"],
  48:["половинку просим","半分ください"],
  49:["сорок девок","娘四十人"],50:["полста","半分の百"],
  51:["великолепная пятёрка и вратарь","5人とキーパー"],
  53:["холодное лето 53-го","53年の冷たい夏"],
  55:["перчатки","手袋"],56:["оттепель","雪解け"],
  57:["спутник","スプートニク"],59:["пятьдесят девок","娘五十人"],
  60:["пенсионер","年金生活者"],61:["Гагарин","ガガーリン"],
  63:["Терешкова","テレシコワ"],64:["шахматы","チェス"],
  66:["валенки","フェルト長靴"],69:["туда-сюда","あっちこっち"],
  70:["топор в озере","湖の斧"],
  71:["семеро одного не ждут","7人は待たない"],
  75:["семь пятниц","金曜日が7つ"],77:["топорики","小さな斧"],
  79:["золото","金"],80:["бабушка","おばあさん"],
  81:["бабка с клюшкой","杖のおばあさん"],
  82:["бабушка надвое сказала","どちらとも"],
  85:["Перестройка","ペレストロイカ"],
  87:["смерть с косой","鎌の死神"],
  88:["матрёшки","マトリョーシカたち"],
  89:["дедушкин сосед","おじいさんの隣人"],
  90:["дедушка","おじいさん"]
};
function classicCallName(num){
  var c=CLASSIC_CALLS[num];
  return c?c[1]:"";
}
function classicCallHTML(num){
  var c=CLASSIC_CALLS[num];
  if(!c)return "";
  return '<div class="classic-call-name"><span class="ru" lang="ru">'+
    esc(c[0])+"</span>（"+esc(c[1])+"）</div>";
}
function classicFoeName(){
  return (classic&&classic.foeName)?classic.foeName:"相手";
}
function classicFoeLabel(){
  var name=classicFoeName();
  return name==="相手"?"相手":"相手 "+name;
}
function classicMakeCard(){
  /* 本来のカードは、縦の列ごとに十の位が決まっている
     （1列目=1〜9、2列目=10〜19、…、9列目=80〜90）。
     どの縦の列にも数字が1個以上あり、横の列は各5個 */
  for(var attempt=0;attempt<2000;attempt++){
    var counts=[1,1,1,1,1,1,1,1,1],extra=6;
    while(extra>0){
      var c=Math.floor(Math.random()*9);
      if(counts[c]<3){counts[c]++;extra--;}
    }
    var labels=shuffle([0,0,0,0,0,1,1,1,1,1,2,2,2,2,2]);
    var colRows=[],pos=0,ok=true;
    for(var col=0;col<9;col++){
      var rs=labels.slice(pos,pos+counts[col]);pos+=counts[col];
      if(new Set(rs).size!==rs.length){ok=false;break;}
      colRows.push(rs.sort(function(a,b){return a-b;}));
    }
    if(!ok)continue;
    var rows=[Array(9).fill(null),Array(9).fill(null),Array(9).fill(null)];
    for(var k=0;k<9;k++){
      var lo=k===0?1:k*10,hi=k===8?90:k*10+9,pool=[];
      for(var n=lo;n<=hi;n++)pool.push(n);
      var nums=shuffle(pool).slice(0,counts[k])
        .sort(function(a,b){return a-b;});
      colRows[k].forEach(function(r,i){
        rows[r][k]={num:nums[i],filled:false};
      });
    }
    return rows;
  }
  return null;
}
function classicFilledCount(rows){
  var n=0;
  rows.forEach(function(row){row.forEach(function(cell){
    if(cell&&cell.filled)n++;});});
  return n;
}
function classicRowDoneList(rows){
  return rows.map(function(row){
    return row.every(function(cell){return !cell||cell.filled;});
  });
}
function classicFind(rows,num){
  for(var r=0;r<3;r++)for(var c=0;c<9;c++){
    var cell=rows[r][c];
    if(cell&&cell.num===num)return [r,c];
  }
  return null;
}
function classicStopAuto(){
  if(classicTimer){clearInterval(classicTimer);classicTimer=null;}
  if(classic)classic.auto=false;
}
/* ===== 普通のロトの自動保存 =====
   魔改造版（SAVE_KEY／saveGame・loadGame）と同じ方式で、別のキーに
   状態を localStorage へ保存し、再読み込みしても続きから再開できる
   ようにする。決着した対戦は保存せず（続きは出さない）、自動で引く
   タイマー自体も保存しない（復元時は止まった状態で再開し、
   見ていない間に進むことはない） */
var CLASSIC_SAVE_KEY="loto-classic-save", CLASSIC_SAVE_VERSION=1;
function serializeClassicRows(rows){
  return rows.map(function(r){return r.map(function(c){
    return c?{num:c.num,filled:!!c.filled}:null;});});
}
function deserializeClassicRows(data){
  if(!Array.isArray(data)||data.length!==3)return null;
  var rows=[];
  for(var r=0;r<3;r++){
    if(!Array.isArray(data[r])||data[r].length!==9)return null;
    var row=[];
    for(var c=0;c<9;c++){
      var cell=data[r][c];
      if(cell===null){row.push(null);continue;}
      if(!cell||typeof cell.num!=="number"||cell.num<1||cell.num>90||
         Math.floor(cell.num)!==cell.num)return null;
      row.push({num:cell.num,filled:!!cell.filled});
    }
    rows.push(row);
  }
  return rows;
}
function validClassicNums(list){
  if(!Array.isArray(list))return false;
  var seen={};
  for(var i=0;i<list.length;i++){
    var n=list[i];
    if(typeof n!=="number"||n<1||n>90||Math.floor(n)!==n||seen[n])
      return false;
    seen[n]=true;
  }
  return true;
}
function saveClassic(){
  if(IS_SIM)return;
  try{
    if(!classic||classic.over){clearClassicSave();return;}
    var data={version:CLASSIC_SAVE_VERSION,savedAt:Date.now(),
      foeName:classic.foeName||null,
      bag:classic.bag.slice(),drawn:classic.drawn.slice(),
      current:classic.current,pending:!!classic.pending,
      pendingPos:classic.pendingPos?classic.pendingPos.slice():null,
      showAllHistory:!!classic.showAllHistory,
      player:serializeClassicRows(classic.player),
      enemy:serializeClassicRows(classic.enemy),
      rowDone:{player:classic.rowDone.player.slice(),
        enemy:classic.rowDone.enemy.slice()},
      lastPlayer:classic.lastPlayer?classic.lastPlayer.slice():null,
      lastEnemy:classic.lastEnemy?classic.lastEnemy.slice():null,
      message:classic.message||""};
    localStorage.setItem(CLASSIC_SAVE_KEY,JSON.stringify(data));
  }catch(e){}
}
function clearClassicSave(){
  try{localStorage.removeItem(CLASSIC_SAVE_KEY);}catch(e){}
}
/* 保存を読むだけ（読み込まない）。ホームの「続きから」表示用 */
function peekClassicSave(){
  if(IS_SIM)return null;
  try{
    var raw=localStorage.getItem(CLASSIC_SAVE_KEY);
    if(!raw)return null;
    var d=JSON.parse(raw);
    if(!d||d.version!==CLASSIC_SAVE_VERSION||d.over)return null;
    if(!validClassicNums(d.bag)||!validClassicNums(d.drawn))return null;
    return {drawnCount:d.drawn.length};
  }catch(e){return null;}
}
function loadClassicSave(){
  if(IS_SIM)return false;
  var raw=null;
  try{raw=localStorage.getItem(CLASSIC_SAVE_KEY);}catch(e){return false;}
  if(!raw)return false;
  try{
    var d=JSON.parse(raw);
    if(!d||d.version!==CLASSIC_SAVE_VERSION||d.over)
      throw new Error("old save");
    if(!validClassicNums(d.bag)||!validClassicNums(d.drawn))
      throw new Error("bad bag");
    /* 袋と引いた駒は重ならない（重なる保存は壊れている） */
    var seen={},i;
    for(i=0;i<d.bag.length;i++)seen[d.bag[i]]=true;
    for(i=0;i<d.drawn.length;i++){
      if(seen[d.drawn[i]])throw new Error("dup");
      seen[d.drawn[i]]=true;
    }
    var player=deserializeClassicRows(d.player);
    var enemy=deserializeClassicRows(d.enemy);
    if(!player||!enemy)throw new Error("bad card");
    function validPos(p){
      return p===null||p===undefined||
        (Array.isArray(p)&&p.length===2&&
         p[0]>=0&&p[0]<3&&p[1]>=0&&p[1]<9);
    }
    if(!validPos(d.pendingPos)||!validPos(d.lastPlayer)||
       !validPos(d.lastEnemy))throw new Error("bad pos");
    function validRowDone(x){return Array.isArray(x)&&x.length===3;}
    if(!d.rowDone||!validRowDone(d.rowDone.player)||
       !validRowDone(d.rowDone.enemy))throw new Error("bad rowDone");
    if(d.current!==null&&d.current!==undefined&&
       (typeof d.current!=="number"||d.current<1||d.current>90||
        Math.floor(d.current)!==d.current))
      throw new Error("bad current");
    classic={
      foeName:(typeof d.foeName==="string"&&d.foeName)?d.foeName:null,
      bag:d.bag.slice(),drawn:d.drawn.slice(),
      current:(d.current===undefined?null:d.current),
      pending:!!d.pending,
      pendingPos:d.pendingPos?d.pendingPos.slice():null,
      showAllHistory:!!d.showAllHistory,
      player:player,enemy:enemy,
      rowDone:{player:d.rowDone.player.map(Boolean),
        enemy:d.rowDone.enemy.map(Boolean)},
      lastPlayer:d.lastPlayer?d.lastPlayer.slice():null,
      lastEnemy:d.lastEnemy?d.lastEnemy.slice():null,
      auto:false,over:false,winner:null,
      message:(typeof d.message==="string"&&d.message)?d.message:
        "袋から木の駒を1個引いてください。同じ数字があればタップして閉じます。"
    };
    /* 閉じる待ちの保存は、待ち位置が本当に現在の駒と合うときだけ待つ */
    if(classic.pending){
      var pp=classic.pendingPos;
      var cell=pp?classic.player[pp[0]][pp[1]]:null;
      if(!cell||cell.num!==classic.current||cell.filled){
        classic.pending=false;classic.pendingPos=null;
      }
    }
    return true;
  }catch(e){
    clearClassicSave();
    return false;
  }
}
function newClassicGame(){
  classicStopAuto();
  var player=classicMakeCard(),enemy=classicMakeCard();
  /* 同じ数字の組み合わせ同士にはしない */
  var guard=0;
  while(guard++<50&&
    JSON.stringify(player.map(function(r){return r.map(function(x){return x?x.num:0;});}))===
    JSON.stringify(enemy.map(function(r){return r.map(function(x){return x?x.num:0;});})))
    enemy=classicMakeCard();
  classic={
    foeName:pickFoeName().ru,
    bag:shuffle(Array.from({length:90},function(_,i){return i+1;})),
    drawn:[],current:null,pending:false,pendingPos:null,showAllHistory:false,
    player:player,enemy:enemy,
    rowDone:{player:[false,false,false],enemy:[false,false,false]},
    lastPlayer:null,lastEnemy:null,
    auto:false,over:false,winner:null,
    message:"袋から木の駒を1個引いてください。同じ数字があればタップして閉じます。"
  };
}
function startClassic(){
  classicOpen=true;homeOpen=false;homeConfirm=false;
  /* 説明ポップアップは、その端末で最初に開いたときだけ出す。
     表示済みフラグは、閉じるボタンを押した時点で保存する */
  classicShowIntro=!classicIntroSeen();
  /* 再読み込み後はメモリに状態がないので、まず自動保存から復元する */
  if(!classic)loadClassicSave();
  if(!classic||classic.over)newClassicGame();
  render();
  var btn=classicShowIntro
    ?document.querySelector('[data-act="classic-intro-close"]')
    :document.querySelector('[data-act="classic-draw"],[data-act="classic-restart"]');
  if(btn&&btn.focus)btn.focus({preventScroll:true});
}
/* 初回説明ポップアップ: 文面は確定済みの短い版そのまま。
   閉じると表示済みフラグを端末に保存し、通常どおりゲームが始まる */
function classicIntroHTML(){
  return '<div class="overlay" role="dialog" aria-modal="true" '+
    'aria-label="ふつうのロトの説明">'+
    '<div class="sheet classic-intro-sheet"><div class="sheet-body">'+
    "<h2>ふつうのロト</h2>"+
    '<p class="classic-intro-text">ビンゴに似た、ロシアの伝統的なゲーム。<br>'+
    "袋から出た駒（бочонок／バチョーナク）の数字が自分のカード（карточка／カルトーチカ）にあったら、タップして閉じます。</p>"+
    '<p class="classic-intro-points">横一列（5個）そろえば「小さな勝ち」、15個全部を先に閉じた人の勝ちです。</p>'+
    '</div><div class="sheet-foot center">'+
    '<button class="btn primary classic-intro-close" '+
    'data-act="classic-intro-close">閉じる</button>'+
    "</div></div></div>";
}
function closeClassicIntro(){
  markClassicIntroSeen();
  classicShowIntro=false;
  render();
  var btn=document.querySelector('[data-act="classic-draw"],[data-act="classic-restart"]');
  if(btn&&btn.focus)btn.focus({preventScroll:true});
}
/* 「ルール説明」ボタン: 初回ポップアップと同じ説明をいつでも開く。
   初回だけ自動で出す仕組み（classicShowIntro の初期値と表示済み
   フラグ）はそのまま。手動で開いた場合も、閉じれば表示済みに
   なるのは初回と同じ closeClassicIntro の動きで共通 */
function openClassicRules(){
  classicShowIntro=true;
  render();
  var btn=document.querySelector('[data-act="classic-intro-close"]');
  if(btn&&btn.focus)btn.focus({preventScroll:true});
}
function classicGoHome(){
  classicStopAuto();
  saveClassic();
  classicShowIntro=false;
  classicOpen=false;
  homeOpen=true;homeConfirm=false;homeOmikuji=false;homeMakai=false;
  homeFocusPending=true;
  render();
}
/* 新しくそろった列があれば記録し、その知らせ文を返す */
function classicRowNote(side){
  var rows=side==="player"?classic.player:classic.enemy;
  var done=classicRowDoneList(rows),notes=[];
  done.forEach(function(d,r){
    if(d&&!classic.rowDone[side][r]){
      classic.rowDone[side][r]=true;
      var total=classic.rowDone[side].filter(Boolean).length;
      if(total<3)notes.push(side==="player"
        ?(total===1?"1列そろいました。小さな勝ちです。そのまま続けます。"
                   :"2列そろいました。あと1列です。")
        :(total===1?classicFoeName()+"が1列そろえました（小さな勝ち）。"
                   :classicFoeName()+"が2列そろえました。あと1列です。"));
    }
  });
  return notes;
}
/* 15個全部そろったかを見て、決着していれば知らせ文を返す */
function classicOutcome(){
  var p=classicFilledCount(classic.player)===15;
  var e=classicFilledCount(classic.enemy)===15;
  if(!p&&!e)return null;
  classic.over=true;classicStopAuto();
  var nth=classic.drawn.length+"個目";
  if(p&&e){classic.winner="draw";
    return "同じ駒で両方とも15個全部そろいました（"+nth+"）。引き分けです。";}
  if(p){classic.winner="player";
    return "あなたの勝ちです。カードの15個全部そろいました（"+nth+"）。";}
  classic.winner="enemy";
  return classicFoeName()+"の勝ちです。"+classicFoeName()+
    "のカードが15個全部そろいました（"+nth+"）。";
}
function classicDraw(){
  if(!classic||classic.over||classic.pending||!classic.bag.length)return;
  /* ポップアップ表示中は盤面を操作できないが、念のためここでも落とす */
  classicShowIntro=false;
  var rowsBefore=classic.rowDone.player.filter(Boolean).length+
    classic.rowDone.enemy.filter(Boolean).length;
  seDraw();
  var num=classic.bag.pop();
  classic.current=num;classic.drawn.push(num);
  classic.lastPlayer=null;classic.lastEnemy=null;
  var notes=[];
  var foePos=classicFind(classic.enemy,num);
  if(foePos){
    classic.enemy[foePos[0]][foePos[1]].filled=true;
    classic.lastEnemy=foePos;
    notes=notes.concat(classicRowNote("enemy"));
  }
  var myPos=classicFind(classic.player,num);
  if(myPos&&!classic.player[myPos[0]][myPos[1]].filled&&!classic.auto){
    /* 自分の数字はタップで閉じるまで待つ。相手が先に全部
       そろっていても、同じ駒で自分もそろう可能性がある */
    classic.pending=true;classic.pendingPos=myPos;
    classic.message=num+"番。あなたのカードにあります。タップして閉じてください。"+
      (notes.length?" "+notes.join(" "):"");
  }else{
    /* 自動で引く間は、自分の数字もその場で閉じる */
    var mine=false;
    if(myPos&&!classic.player[myPos[0]][myPos[1]].filled){
      classic.player[myPos[0]][myPos[1]].filled=true;
      classic.lastPlayer=myPos;mine=true;
      notes=notes.concat(classicRowNote("player"));
    }
    var outcome=classicOutcome();
    classic.message=outcome||(num+"番。"+
      (mine&&foePos?"両方のカードにありました。閉じました。"
       :mine?"あなたのカードにありました。閉じました。"
       :foePos?classicFoeName()+"のカードにありました。"
       :"どちらのカードにもありません。")+
      (notes.length?" "+notes.join(" "):""));
  }
  if(classic.over)
    seGameEnd(classic.winner==="player"?"win":classic.winner==="enemy"?"lose":"draw");
  else if(classic.rowDone.player.filter(Boolean).length+
    classic.rowDone.enemy.filter(Boolean).length>rowsBefore)seRowDone();
  else if(classic.lastPlayer||classic.lastEnemy)sePlace(false);
  render();
}
function classicCloseCell(r,c){
  if(!classic||classic.over||!classic.pending)return;
  var cell=classic.player[r]&&classic.player[r][c];
  if(!cell||cell.num!==classic.current||cell.filled)return;
  cell.filled=true;
  classic.pending=false;classic.pendingPos=null;
  classic.lastPlayer=[r,c];
  var notes=classicRowNote("player");
  var outcome=classicOutcome();
  if(classic.over)
    seGameEnd(classic.winner==="player"?"win":classic.winner==="enemy"?"lose":"draw");
  else if(notes.length)seRowDone();
  else sePlace(false);
  classic.message=outcome||(classic.current+"を閉じました。"+
    (notes.length?" "+notes.join(" "):""));
  render();
}
function setClassicAuto(on){
  if(!classic)return;
  classicStopAuto();
  if(on&&!classic.over){
    classic.auto=true;
    classicTimer=setInterval(function(){
      if(!classicOpen||!classic||classic.over){classicStopAuto();return;}
      if(classic.pending&&classic.pendingPos)
        classicCloseCell(classic.pendingPos[0],classic.pendingPos[1]);
      else classicDraw();
    },700);
  }
  render();
}
function classicCardHTML(side,title,rows){
  var isPlayer=side==="player";
  var done=classicRowDoneList(rows);
  var doneCount=done.filter(Boolean).length;
  var cells="";
  rows.forEach(function(row,r){
    row.forEach(function(cell,c){
      if(!cell){cells+='<span class="cl-cell blank" aria-hidden="true"></span>';return;}
      var last=isPlayer?classic.lastPlayer:classic.lastEnemy;
      var cls="cl-cell"+(cell.filled?" closed":"")+
        (done[r]?" rowdone":"")+
        (last&&last[0]===r&&last[1]===c?" last":"");
      if(isPlayer){
        var pending=classic.pending&&cell.num===classic.current&&!cell.filled;
        cells+='<button type="button" class="'+cls+(pending?" pending":"")+
          '" data-act="classic-cell" data-r="'+r+'" data-c="'+c+'"'+
          (pending?' aria-label="'+cell.num+'を閉じる"'
                  :' disabled aria-label="'+cell.num+(cell.filled?"（閉じた）":"")+'"')+
          '>'+cell.num+"</button>";
      }else{
        cells+='<span class="'+cls+'" aria-label="'+cell.num+
          (cell.filled?"（閉じた）":"")+'">'+cell.num+"</span>";
      }
    });
  });
  return '<section class="classic-card '+(isPlayer?"me":"foe")+
    '" aria-label="'+title+'のカード">'+
    '<div class="classic-card-head"><span class="classic-card-name '+
    (isPlayer?"me":"foe")+'">'+title+"</span>"+
    (doneCount>0&&doneCount<3
      ?'<span class="classic-smallwin">小さな勝ち</span>':"")+
    '<span class="classic-progress" aria-label="閉じた数字 '+
    classicFilledCount(rows)+'／15・列 '+doneCount+'／3">'+
    classicFilledCount(rows)+"/15・"+doneCount+"/3</span></div>"+
    '<div class="classic-grid">'+cells+"</div></section>";
}
function classicHTML(){
  var history=classic.drawn.slice(-5);
  var chips=history.length?history.map(function(n,i){
      var call=classicCallName(n);
      return '<span class="cl-chip'+
        (i===history.length-1?" latest":"")+'"'+
        (call?' title="'+n+" "+esc(call)+'"':"")+">"+n+
        (call?"<small>"+esc(call)+"</small>":"")+"</span>";
    }).join("")
    :"";
  /* 直近5個より前の駒は、ボタンタップで開いたときだけ並べる */
  var older=classic.drawn.slice(0,Math.max(0,classic.drawn.length-5));
  var olderChips=older.map(function(n){
      var call=classicCallName(n);
      return '<span class="cl-chip old"'+
        (call?' title="'+n+" "+esc(call)+'"':"")+">"+n+
        (call?"<small>"+esc(call)+"</small>":"")+"</span>";
    }).join("");
  var historyToggle=older.length?
    '<button type="button" class="classic-history-toggle" data-act="classic-history"'+
    ' aria-expanded="'+!!classic.showAllHistory+'">'+
    (classic.showAllHistory?"過去の駒を閉じる"
      :"過去の駒を見る（"+older.length+"個）")+"</button>":"";
  var olderBlock=(older.length&&classic.showAllHistory)?
    '<div class="classic-history-old" aria-label="過去に引いた駒（古い順）">'+
    olderChips+"</div>":"";
  var controls;
  if(classic.over){
    controls='<button class="btn primary classic-draw" data-act="classic-restart">もう一度</button>'+
      '<button class="btn classic-auto" data-act="classic-home">ホーム</button>';
  }else{
    controls='<button class="btn primary classic-draw" data-act="classic-draw"'+
      (classic.pending?" disabled":"")+">"+
      (classic.pending?"数字をタップして閉じる":"袋から引く")+
      "<small>"+classic.bag.length+"</small></button>"+
      '<button class="btn classic-auto" data-act="classic-auto" aria-pressed="'+
      classic.auto+'">自動で引く<small>'+(classic.auto?"ON":"OFF")+"</small></button>";
  }
  return '<div class="classic-screen">'+
    '<div class="classic-head">'+
    '<button class="btn classic-nav-btn" data-act="classic-home">ホーム</button>'+
    '<h1 class="classic-title">ロシアンロト<small>ЛОТО</small></h1>'+
    '<button class="btn classic-nav-btn" data-act="classic-rules">ルール説明</button>'+
    '<button class="btn classic-nav-btn" data-act="classic-restart">最初から</button>'+
    "</div>"+
    '<div class="classic-scroll">'+
    /* 説明は初回だけポップアップで出す（render 側の overlayLayer） */
    classicCardHTML("enemy",classicFoeLabel(),classic.enemy)+
    '<div class="classic-stage">'+
    '<div class="classic-bag" aria-hidden="true">'+bagSVG()+"</div>"+
    '<div class="classic-keg" aria-hidden="true">'+
    (classic.current===null?kegBackSVG():kegSVG(classic.current))+"</div>"+
    '<div class="classic-call">'+
    '<div class="classic-call-num">'+
    (classic.current===null?"":classic.current+"番")+"</div>"+
    (classic.current===null?"":classicCallHTML(classic.current))+
    '<p class="classic-message" aria-live="polite">'+esc(classic.message)+"</p>"+
    '<div class="classic-counts">'+classic.drawn.length+
    "/"+(classic.drawn.length+classic.bag.length)+"</div>"+
    "</div></div>"+
    classicCardHTML("player","あなた",classic.player)+
    '<div class="classic-history" aria-label="引いた駒'+
    (classic.drawn.length?"（直近5個）"+classic.drawn.slice(-5).map(
      function(n){var c=classicCallName(n);
        return n+(c?"（"+c+"）":"");}).join("・"):"")+'">'+
    chips+historyToggle+"</div>"+
    olderBlock+
    "</div>"+
    '<div class="classic-controls">'+controls+"</div>"+
    "</div>";
}

/* 駒の説明文（通称・メッセージ）の行が増えて中身が枠の高さに
   収まらないとき、説明文の文字を段階的に小さくして収める。
   下の操作ボタンは .classic-scroll の外に固定されているので、
   ここで縮めきれない分があってもボタンは画面外へ行かない */
function fitClassicStage(){
  var scr=document.querySelector(".classic-screen");
  var mid=document.querySelector(".classic-scroll");
  if(!scr||!mid)return;
  for(var step=0;step<=3;step++){
    scr.classList.remove("fit-1","fit-2","fit-3");
    if(step)scr.classList.add("fit-"+step);
    if(mid.scrollHeight<=mid.clientHeight+1)break;
  }
}
window.addEventListener("resize",function(){
  if(classicOpen)fitClassicStage();
});

