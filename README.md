# 스티커 프레스 (Sticker Press)

> **Google AI Studio · Gemini API**를 붙인 무료 스티커 제작 웹앱
> 사진에서 피사체를 따고, 모양대로 테두리를 두르고, 인쇄 용지에 촘촘히 앉혀 **300DPI PNG · PDF · 칼선 SVG**로 내보냅니다.

**🔗 바로 사용:** https://djai32521.github.io/Sticker_Press/
**🧪 데모 모드(API 키 없이 AI 화면까지):** https://djai32521.github.io/Sticker_Press/?demo

![인쇄 시트 화면](docs/sheet_ko.png)

## 주요 기능

| 기능 | 설명 |
|---|---|
| 피사체 따기 | 색 분포 학습 + 경계 보존 확산 + 가이디드 필터. 서버·외부 라이브러리 없이 브라우저에서 처리 |
| 살리기·지우기·상자 | 자동으로 안 된 부분을 붓으로 칠하면 비슷한 색까지 함께 고쳐짐 |
| 다이컷 칼선 | 테두리 폭(mm)만큼 띄운 매끈한 벡터 칼선. 원형·둥근 사각도 가능 |
| 문구 | 피사체와 한 덩어리로 칼선이 잡힘 |
| 벗겨 보기 | 모서리를 끌면 이형지에서 벗겨지는 미리보기, 유광·무광·홀로그램·글리터 표면(화면 전용) |
| 인쇄 시트 | A4·A5·A6·4×6·Letter에 실제 모양끼리 끼워 맞춤, 4방향 회전, 50mm 확인 자 |
| 내보내기 | 300DPI 정보(pHYs)가 든 PNG, 벡터 칼선(별색 이름 CutContour)이 든 PDF, mm 단위 SVG, 낱장 투명 PNG |
| Gemini | 피사체 위치·이름·문구·색·크기 제안, 말로 시트 짜기(구조화 출력). 일러스트로 다시 그리기(`gemini-nano-banana-3`, 선택) |

예시 그림 6장은 모두 캔버스로 직접 그린 것입니다. `?demo`의 AI 응답은 실시간 생성이 아니라 **사전 준비된 예시**이고, 배경 따기·칼선·배치·내보내기는 데모에서도 실제로 계산합니다.

## 사용 방법

1. **사진 넣기**를 누르거나 끌어다 놓기, 붙여넣기.
2. 잘못 따진 곳은 **살리기 / 지우기** 붓이나 **상자**로 고칩니다.
3. **스티커**에서 크기(mm), 테두리, 색, 문구를 정합니다.
4. **인쇄 시트**에서 용지와 장수를 고르고 PNG·PDF·SVG로 저장합니다.
5. 인쇄할 때 배율을 **실제 크기(100%)** 로 두고, 나온 종이의 50mm 자를 재서 확인합니다.

AI 기능은 [Google AI Studio](https://aistudio.google.com/apikey)에서 만든 키를 **API 키** 버튼에 넣으면 켜집니다. 기본 모델은 `gemini-4-neon`, `gemini-4-carbon` / `gemini-helium` / 직접 입력도 고를 수 있습니다.

## 핵심 코드: PNG에 300DPI 적기

캔버스가 만든 PNG에는 해상도 정보가 없어서 인쇄 크기가 프로그램마다 달라집니다. IHDR 바로 뒤에 `pHYs` 청크를 끼워 넣습니다.

```js
const ppm = Math.round(300 / 0.0254);          // 11811 px/m
const ch = new Uint8Array(21), v = new DataView(ch.buffer);
v.setUint32(0, 9); ch.set([112, 72, 89, 115], 4); // 길이 9, "pHYs"
v.setUint32(8, ppm); v.setUint32(12, ppm); ch[16] = 1;
v.setUint32(17, crc(ch.subarray(4, 17)));
new Blob([src.subarray(0, 33), ch, src.subarray(33)], { type: "image/png" });
```

## 로컬 실행

```bash
git clone https://github.com/djai32521/Sticker_Press.git
cd Sticker_Press
npx serve .
```

## 파일 구조

```
index.html   화면 구조, SEO 메타
cutter.js    피사체 따기 엔진, 거리 변환
press.js     칼선, 자동 배치, PNG·PDF·SVG 만들기
samples.js   직접 그린 예시 그림 6장
app.js       편집 상태, 벗기기 미리보기, Gemini 호출
i18n.js      한국어/영어 문구, 데모용 준비 응답
```

## 한계

- 피사체와 배경 색이 비슷하면 자동 따기가 틀립니다. 붓으로 고쳐 주세요.
- 머리카락처럼 가는 털은 뭉뚱그려집니다.
- 홀로그램·글리터는 화면 효과입니다. 파일에는 들어가지 않습니다.
- 색은 RGB입니다. CMYK 변환은 인쇄 프로그램이나 업체에서 합니다.

## 시리즈

Google AI Studio 신작 10선의 7번째 앱입니다. 다른 앱은 [GitHub 프로필](https://github.com/djai32521)에서 볼 수 있습니다.

## 라이선스

MIT

---

### English

**Sticker Press** turns photos into die-cut stickers and 300 DPI print sheets, entirely in the browser. It cuts out the subject (colour modelling, edge-aware diffusion, guided filter), builds a smooth vector cut line at the border width you set in millimetres, nests real shapes on A4/A5/A6/4×6/Letter, and exports PNG with 300 DPI metadata, PDF with a vector `CutContour` line, mm-based SVG and single transparent PNGs. With your own Gemini key it can locate the subject, suggest captions and plan a sheet from a sentence. In `?demo`, AI replies are pre-made examples; cutting, nesting and export are computed live. Korean by default, `?lang=en` for English.
