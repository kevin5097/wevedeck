/* SWELLPRESS 풍랑특보 매칭 — 기상청 특보현황(t6) 문장을 해변별 특보로 바꾼다.
   브라우저(<script src>)와 API(import '../warn.js') 양쪽에서 쓴다. */
(function(){
  // 해변 지역 → 기상청 앞바다 세부 구역. [세부 구역, 상위 앞바다, 해역(전해상 단위), 바다]
  // 세부 구역 경계는 기상청 특보구역 기준의 근사치다(지역 단위로 묶음).
  var ZONE = {
    "고성":     ["강원북부앞바다","동해중부앞바다","동해중부","동해"],
    "속초":     ["강원북부앞바다","동해중부앞바다","동해중부","동해"],
    "양양":     ["강원중부앞바다","동해중부앞바다","동해중부","동해"],
    "강릉":     ["강원중부앞바다","동해중부앞바다","동해중부","동해"],
    "동해·삼척": ["강원남부앞바다","동해중부앞바다","동해중부","동해"],
    "영덕":     ["경북북부앞바다","동해남부앞바다","동해남부","동해"],
    "포항":     ["경북남부앞바다","동해남부앞바다","동해남부","동해"],
    "부산":     ["부산앞바다","남해동부앞바다","남해동부","남해"],
    "인천":     ["인천.경기남부앞바다","서해중부앞바다","서해중부","서해"],
    "태안":     ["충남북부앞바다","서해중부앞바다","서해중부","서해"],
    "보령":     ["충남남부앞바다","서해중부앞바다","서해중부","서해"]
  };
  // 제주는 해변별로 앞바다가 다르다
  var JEJU = { "이호테우":"제주도북부앞바다", "삼양":"제주도북부앞바다", "함덕":"제주도북부앞바다", "월정리":"제주도동부앞바다",
               "표선":"제주도동부앞바다", "중문색달":"제주도남부앞바다", "사계":"제주도남부앞바다" };

  function zoneOf(spot){
    if(!spot) return null;
    if(spot.coast==="제주"){ var z=JEJU[spot.name]||"제주도남부앞바다"; return [z,"제주도앞바다","제주도","제주도"]; }
    return ZONE[spot.region]||null;
  }
  var norm=function(s){ return String(s||"").replace(/[\s·ㆍ]/g,""); };

  // 괄호 안 쉼표는 나누지 않는다: "남해동부앞바다(부산앞바다, 거제시동부앞바다), 동해중부전해상"
  function splitTop(s){
    var out=[],buf="",d=0;
    for(var i=0;i<s.length;i++){ var c=s[i];
      if(c==="("){d++;} else if(c===")"){d--;}
      if(c===","&&d===0){ if(buf.trim()) out.push(buf.trim()); buf=""; } else buf+=c; }
    if(buf.trim()) out.push(buf.trim());
    return out;
  }
  // t6 → [{level:"경보"|"주의보", items:[...]}]
  function parse(t6){
    var s=String(t6||"").replace(/\r?\n/g," ").replace(/\s+/g," ");
    var re=/o\s*풍랑(경보|주의보)\s*:\s*(.*?)(?=\s+o\s|\s*\(\d\)|$)/g, m, out=[];
    while((m=re.exec(s))){ out.push({ level:m[1], items:splitTop(m[2]) }); }
    return out;
  }
  function itemHits(item, z){
    var it=norm(item), sub=norm(z[0]), parent=norm(z[1]), area=norm(z[2]), sea=norm(z[3]);
    var p=it.indexOf("(");
    if(p>=0){ var head=it.slice(0,p), close=it.lastIndexOf(")"), inner=it.slice(p+1, close>p?close:it.length);
      if(head===parent||head===area+"앞바다") return inner.split(",").some(function(x){return norm(x)===sub;});
      return head===sub; }
    return it===sub || it===parent || it===area+"전해상" || it===sea+"전해상" || it===area+"앞바다";
  }
  // 해변 하나의 현재 풍랑특보: null | {level, zone}
  function forSpot(spot, parsed){
    var z=zoneOf(spot); if(!z||!parsed) return null;
    var hit=null;
    parsed.forEach(function(w){
      if(w.items.some(function(it){return itemHits(it,z);})){
        if(!hit||w.level==="경보") hit={level:w.level, zone:z[0]};
      }
    });
    return hit;
  }
  // 예비특보(t7) → [{when:"12월 09일 밤(18시~24시)", items:[...]}] — 풍랑 예비특보만
  function parsePre(t7){
    var s=String(t7||"").replace(/\r?\n/g," ").replace(/\s+/g," ");
    var secs=s.split(/\(\d+\)\s*/), out=[];
    secs.forEach(function(sec){
      if(!/풍랑/.test(sec.slice(0,20))) return;
      sec.split(/\s*o\s+/).slice(1).forEach(function(ent){
        var i=ent.indexOf(" : "); if(i<0) i=ent.indexOf(":");
        if(i<0) return;
        out.push({ when:ent.slice(0,i).trim(), items:splitTop(ent.slice(i+1).replace(/^:\s*/,"").trim()) });
      });
    });
    return out;
  }
  function forSpotPre(spot, pre){
    var z=zoneOf(spot); if(!z||!pre) return null;
    for(var i=0;i<pre.length;i++){ if(pre[i].items.some(function(it){return itemHits(it,z);})) return {when:pre[i].when, zone:z[0]}; }
    return null;
  }
  var api={zoneOf:zoneOf, parse:parse, forSpot:forSpot, parsePre:parsePre, forSpotPre:forSpotPre};
  if(typeof globalThis!=="undefined") globalThis.WAVEWARN=api;
})();
