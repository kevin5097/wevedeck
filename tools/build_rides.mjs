// 분석 화면 원본(api/_private/rides-ko.html, rides-en.html)을 함수가 바로 쓰는 모듈로 묶는다.
// 원본을 고친 뒤: node tools/build_rides.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const ko = readFileSync('api/_private/rides-ko.html', 'utf8'), en = readFileSync('api/_private/rides-en.html', 'utf8');
writeFileSync('api/_rides_pages.js', `// 자동 생성 파일 — 직접 고치지 말고 api/_private/*.html을 고친 뒤 node tools/build_rides.mjs\nexport default ${JSON.stringify({ ko, en })};\n`);
console.log('api/_rides_pages.js', ko.length + en.length);
