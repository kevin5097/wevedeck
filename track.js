/* SWELLPRESS 방문 기록 — 개인정보 없이 익명 기기 ID·경로·유입만 남긴다.
   IP·위치·이름은 저장하지 않는다. 관리자 페이지(/admin.html)가 이 기록을 집계한다. */
(function(){
  var URL_="https://lgrgsvoxdzzbbrxbnalx.supabase.co/rest/v1/page_views";
  var KEY="sb_publishable_2-T72SgnioMi0y3UJ2gaEQ_urpoAq-Q";
  function ls(k,v){try{if(v===undefined)return localStorage.getItem(k);localStorage.setItem(k,v)}catch(e){return null}}
  function ss(k,v){try{if(v===undefined)return sessionStorage.getItem(k);sessionStorage.setItem(k,v)}catch(e){return null}}
  function skip(){
    if(navigator.webdriver) return true;
    if(/bot|crawl|spider|slurp|preview|headless/i.test(navigator.userAgent)) return true;
    if(ls("surf.admin")==="true") return true;            // 운영자 본인 방문은 세지 않는다
    if(/[?&]notrack=1/.test(location.search)) return true;
    return false;
  }
  function cid(){
    var id=null; try{id=JSON.parse(ls("surf.cid"))}catch(e){}
    if(!id){id="c"+Math.random().toString(36).slice(2,10); ls("surf.cid",JSON.stringify(id))}
    return id;
  }
  function source(){
    var q=new URLSearchParams(location.search);
    var tag=q.get("ref")||q.get("utm_source");
    if(tag) return tag.slice(0,40).toLowerCase();
    var ua=navigator.userAgent;
    if(/Instagram/i.test(ua)) return "instagram";
    if(/KAKAOTALK/i.test(ua)) return "kakaotalk";
    if(/FBAN|FBAV/i.test(ua)) return "facebook";
    var r=document.referrer;
    if(!r) return "direct";
    try{var h=new URL(r).hostname.replace(/^www\./,""); if(h===location.hostname) return "internal"; return h.slice(0,60)}catch(e){return "direct"}
  }
  function send(spot){
    if(skip()) return;
    var key="surf.pv:"+location.pathname+":"+(spot||"");
    if(ss(key)) return; ss(key,"1");                       // 같은 세션 같은 화면은 한 번만
    var first=!ls("surf.seen"); if(first) ls("surf.seen","1");
    var body=JSON.stringify({
      path:location.pathname.slice(0,40), spot:spot?String(spot).slice(0,40):null,
      source:source(), client_id:cid(), is_new:first,
      mobile:/Mobi|Android|iPhone/i.test(navigator.userAgent)
    });
    try{
      fetch(URL_,{method:"POST",keepalive:true,
        headers:{apikey:KEY,"Content-Type":"application/json",Prefer:"return=minimal"},body:body}).catch(function(){});
    }catch(e){}
  }
  // 화면 안의 동작(예: 라이딩 분석 실행)을 경로처럼 남긴다. 위치·파일 내용은 보내지 않는다.
  function ev(path, detail){
    if(skip()) return;
    try{
      fetch(URL_,{method:"POST",keepalive:true,headers:{apikey:KEY,"Content-Type":"application/json",Prefer:"return=minimal"},
        body:JSON.stringify({path:String(path).slice(0,40),spot:detail?String(detail).slice(0,40):null,source:source(),client_id:cid(),is_new:false,mobile:/Mobi|Android|iPhone/i.test(navigator.userAgent)})}).catch(function(){});
    }catch(e){}
  }
  window.WAVETRACK={view:send,event:ev};
  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",function(){send(null)}); else send(null);
})();
