/* SWELLPRESS 입수 장비 — 수온(+기온·바람 보정)으로 슈트·부츠·장갑·후드 권장 단계를 정한다. 앱·카드 공용.
   기준은 통상적인 서핑 웻슈트 가이드. 추위를 타는 정도는 사람마다 달라 '권장'으로만 표기한다. */
(function(root){
  // need: 0 불필요 · 1 선택 · 2 권장 · 3 필수
  const LEVELS=[
    {min:22, suit:"래시가드·스프링", boots:0, gloves:0, hood:0},
    {min:18, suit:"3/2mm",           boots:0, gloves:0, hood:0},
    {min:15, suit:"3/2~4/3mm",       boots:1, gloves:0, hood:0},
    {min:12, suit:"4/3mm",           boots:2, gloves:1, hood:0},
    {min:10, suit:"5/4mm",           boots:3, gloves:2, hood:1},
    {min:-9, suit:"5/4mm 후드",      boots:3, gloves:3, hood:3},
  ];
  const NEED=["불필요","선택","권장","필수"];
  const MARK=["–","○","◐","●"];
  function gear(water, air, wind){
    if(water==null||isNaN(water)) return null;
    let i=LEVELS.findIndex(l=>water>=l.min); if(i<0) i=LEVELS.length-1;
    const bump=(air!=null&&air<=0)||(wind!=null&&wind>=8);
    if(bump&&i<LEVELS.length-1) i++;
    const l=LEVELS[i];
    return {level:i, bump, suit:l.suit,
      items:[["부츠",l.boots],["장갑",l.gloves],["후드",l.hood]].map(([k,n])=>({name:k,need:n,label:NEED[n],mark:MARK[n]}))};
  }
  root.WAVEGEAR={gear, LEVELS, NEED, MARK};
})(globalThis);
