#!/usr/bin/env python3
"""한국어 원본(api/_private/rides-ko.html)에서 영문판(rides-en.html)을 만든다.  실행: python3 tools/build-en.py && node tools/build_rides.mjs
원본 문구를 고치면 아래 짝도 고친다. 짝이 원본에 없거나 한글이 남으면 실패한다."""
import re, sys, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
h = (ROOT / 'api/_private/rides-ko.html').read_text()

# 1. 주석 제거(한글 주석만). 문자열 안의 /* */는 원본에 없다
h = re.sub(r'<!--[^>]*?[가-힣].*?-->', '', h, flags=re.S)
h = re.sub(r'[ \t]*(?<!image)/\*(?:(?!\*/).)*?[가-힣](?:(?!\*/).)*?\*/', '', h, flags=re.S)

# 2. 단위: 미국식(mph, ft)과 미터법을 화면에서 바꾼다
UNIT = '''/*UNIT*/let KS,KD,GS,IM=(()=>{try{const v=localStorage.getItem("sp.unit");if(v)return v==="us"}catch(e){}return/^en-US$/i.test(navigator.language)})();
const setU=()=>{KS=IM?.621371:1;KD=IM?3.28084:1;GS=IM?5/KS:10};setU();
const uS=(k,d=1)=>(k*KS).toFixed(d)+(IM?" mph":" km/h"),uD=m=>Math.round(m*KD)+(IM?" ft":" m"),km=m=>IM?(m*KD>=5280?(m*KD/5280).toFixed(1)+" mi":uD(m)):m>=1000?(m/1000).toFixed(1)+" km":uD(m),uW=m=>(m*KD).toFixed(1)+(IM?" ft":" m"),uV=v=>(v*3.6*KS).toFixed(0)+(IM?" mph ":" km/h "),
  zone=i=>{const e=IM?["7.5","11","15"]:["12","18","24"];return i===0?"Under "+e[0]:i===3?"Over "+e[2]:e[i-1]+" to "+e[i]},uH=()=>IM?"mph":"km/h",u18=()=>IM?"11 mph":"18 km/h",pl=(n,w)=>n+" "+w+(n===1?"":"s");/*UNIT*/'''
h, n = re.subn(r'/\*UNIT\*/.*?/\*UNIT\*/', lambda m: UNIT, h, flags=re.S); assert n == 1

# 3. 문구 짝. 'ko ||| en' 한 줄에 하나. 위에서부터 차례로, 나온 곳을 모두 바꾼다
PAIRS = (ROOT / 'tools/en.txt').read_text().split('\n')
miss = []
for line in PAIRS:
    if not line.strip() or line.startswith('#'): continue
    ko, en = line.split(' ||| ')
    if ko not in h: miss.append(ko); continue
    h = h.replace(ko, en)

# 4. 해변 이름과 점수 말은 다른 파일(한국어)에서 오므로 받을 때 바꾼다
KEYS = '''/*KO-KEYS*/const ENS={"아야진":"Ayajin","봉포":"Bongpo","속초해변":"Sokcho","외옹치":"Oeongchi","설악(물치)":"Seorak","낙산":"Naksan","하조대":"Hajodae","기사문":"Gisamun","죽도":"Jukdo","인구":"Ingu","동산항":"Dongsan","남애":"Namae","사천":"Sacheon","경포":"Gyeongpo","안목":"Anmok","남항진":"Namhangjin","정동진":"Jeongdongjin","금진":"Geumjin","망상":"Mangsang","맹방":"Maengbang","장사":"Jangsa","월포":"Wolpo","용한리":"Yonghan-ri","신항만":"Sinhangman","송정":"Songjeong","해운대":"Haeundae","광안리":"Gwangalli","다대포":"Dadaepo","을왕리":"Eurwangni","학암포":"Hagampo","만리포":"Mallipo","몽산포":"Mongsanpo","대천":"Daecheon","이호테우":"Iho Tewoo","삼양":"Samyang","함덕":"Hamdeok","월정리":"Woljeong-ri","중문색달":"Jungmun Saekdal","사계":"Sagye","표선":"Pyoseon","오프쇼어":"offshore","사이드":"side-shore","온쇼어":"onshore","아주 좋음":"very good","좋음":"good","탈 만함":"rideable","아쉬움":"poor","플랫에 가까움":"nearly flat","자료 없음":"no data","무풍":"no wind","약풍":"light wind"},toEn=s=>ENS[s]||(/[가-힣]/.test(s)?"":s);/*KO-KEYS*/
'''
def one(a, b):
    global h
    assert h.count(a) >= 1, a
    h = h.replace(a, b)
one('/*UNIT*/let KS', KEYS + '/*UNIT*/let KS')
one('b={...s,d}}', 'b={...s,d,name:toEn(s.name),region:"Korea"}}')
one('sc.rel.label', 'toEn(sc.rel.label)')
one('WAVESCORE.verdict(sc.s)', 'toEn(WAVESCORE.verdict(sc.s))')

rest = re.sub(r'/\*KO-KEYS\*/.*?/\*KO-KEYS\*/', '', h, flags=re.S).replace('>한국어<', '><')
left = [(i + 1, m.group(0)) for i, l in enumerate(rest.split('\n')) for m in re.finditer(r'.{0,30}[가-힣][^"`<]{0,40}', l)]
for k in miss: print('원본에 없는 짝:', k[:90])
for i, t in left[:60]: print('남은 한글', i, t)
if miss or left: sys.exit(f'실패: 없는 짝 {len(miss)}, 남은 한글 {len(left)}')
(ROOT / 'api/_private/rides-en.html').write_text(h)
print('api/_private/rides-en.html', len(h))
