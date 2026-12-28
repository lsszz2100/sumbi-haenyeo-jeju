// Bilingual copy (English / 한국어). Language is auto-detected from the browser
// and can be toggled from the title screen. Every string is plain text —
// the UI writes it with textContent, never innerHTML.

const S = {
  'title.tag':        ['The Breath of Jeju', '제주 해녀의 숨'],
  'title.pitch':      ['One breath per dive. Pry abalone from the basalt reef — and break the surface inside the Golden Sumbi zone for ×1.5.',
                       '숨 한 모금으로 바다에 내려가 전복을 캐고, 숨이 20~40 % 남았을 때 올라와 ‘황금 숨비 ×1.5’를 노리는 3D 게임.'],
  'title.dive':       ['Dive · 물질 시작', '물질 시작'],
  'title.howto':      ['How to Play', '놀이 방법'],
  'title.quality':    ['Quality: {v}', '화질: {v}'],
  'title.lang':       ['한국어', 'English'],
  'title.sound':      ['Sound: {v}', '소리: {v}'],
  'title.on':         ['On', '켜짐'],
  'title.off':        ['Off', '꺼짐'],
  'title.best':       ['Best · 최고 기록: {n}', '최고 기록: {n}'],
  'q.auto':           ['Auto', '자동'],
  'q.low':            ['Low', '낮음'],
  'q.high':           ['High', '높음'],

  'hud.dive':         ['Dive {n} / 5 · {tide}', '{n} / 5 물질 · {tide}'],
  'hud.score':        ['Today {n}', '오늘 {n}점'],
  'hud.haul':         ['Haul · 망사리: {n} · {p} pts', '망사리: {n}개 · {p}점'],
  'hud.breath':       ['Breath {n} %', '숨 {n} %'],
  'hud.depth':        ['Depth {d} m · 깊이', '깊이 {d} m'],
  'hud.hints':        ['WASD swim · Space/C up-down · Shift sprint · E pry · F whistle', 'WASD 이동 · Space/C 상하 · Shift 질주 · E 채취 · F 휘슬'],

  'prompt.pry':       ['[E] Pry {item} +{v}', '[E] {ko} 캐기 +{v}'],
  'prompt.juvenile':  ['[E] Juvenile {item} — leave it for the next tide (−5)', '[E] 어린 {ko} — 남겨 주세요 (−5)'],
  'prompt.bank':      ['Swim to your tewak to bank the haul', '테왁으로 돌아가 수확을 저장하세요'],
  'prompt.rest':      ['Breathing… press Space to dive again', '숨 고르는 중… Space로 다시 잠수'],
  'prompt.tooFar':    ['Out past the cove — turn back', '외항으로 나가면 위험합니다 — 돌아오세요'],

  'toast.golden':     ['Golden Sumbi! ×1.5 · 황금 숨비', '황금 숨비! ×1.5'],
  'toast.edge':       ["Razor's Edge ×1.25 · 아슬아슬", '아슬아슬 ×1.25'],
  'toast.leisurely':  ['Leisurely ×1.0 · 여유', '여유 ×1.0'],
  'toast.bank':       ['+{p} banked (×{m} {r})', '+{p}점 저장 (×{m} {r})'],
  'toast.juvenile':   ['The sea says thank you… −5 · 어린 것은 남겨야 합니다', '바다가 고맙다고 인사합니다… −5'],
  'toast.blackout':   ['Blackout — your fellow haenyeo pulled you up. The sea keeps today’s haul.', '흑잠 — 동료 해녀가 끌어올렸습니다. 오늘 몫은 바다가 가져갑니다.'],
  'toast.tide':       ['{tide} — {ko}', '{tide} · {ko}'],
  'toast.rest':       ['Breathe… next: {tide}', '숨 고르기… 다음 물때: {tide}'],
  'toast.whistle':    ['Sumbi! · 숨비', '숨비!'],

  'badge.golden':     ['Golden Sumbi ×1.5', '황금 숨비 ×1.5'],
  'badge.edge':       ["Razor's Edge ×1.25", '아슬아슬 ×1.25'],
  'badge.leisurely':  ['Leisurely ×1.0', '여유 ×1.0'],

  'summary.title':    ['Today’s Muljil', '오늘의 물질'],
  'summary.dive':     ['Dive', '회차'],
  'summary.tide':     ['Tide', '물때'],
  'summary.rating':   ['Sumbi', '숨비'],
  'summary.haul':     ['Haul', '수확'],
  'summary.points':   ['Banked', '저장'],
  'summary.total':    ['Today’s total', '오늘 합계'],
  'summary.rank':     ['Rank', '칭호'],
  'summary.best':     ['New personal best! · 최고 기록 갱신', '최고 기록 갱신!'],
  'summary.prevbest': ['Personal best {n}', '최고 기록 {n}'],
  'summary.again':    ['Dive Again · 다시 잠수', '다시 잠수'],
  'summary.home':     ['Title · 처음으로', '처음으로'],
  'summary.blackout': ['Blackout', '흑잠'],

  'pause.title':      ['Paused', '일시정지'],
  'pause.resume':     ['Resume', '계속하기'],
  'pause.restart':    ['Restart day', '하루 다시 시작'],
  'pause.howto':      ['How to Play', '놀이 방법'],
  'pause.home':       ['Title', '처음으로'],

  'howto.title':      ['How to Play', '놀이 방법'],
  'howto.l1':         ['Dive from the surface beside your orange tewak. One breath per dive — no tanks.',
                       '수면의 주황색 테왁 곁에서 잠수합니다. 숨은 한 모금뿐 — 산소통은 없습니다.'],
  'howto.l2':         ['Swim to the reef and aim at an adult shell: hold E to pry it loose.',
                       '암초로 내려가 다 자란 조개를 조준하고 E를 눌러 캡니다.'],
  'howto.l3':         ['Abalone +10 (0.8 s) · Conch +7 (0.9 s) · Sea urchin +14 (1.4 s, deep only).',
                       '전복 +10(0.8초) · 소라 +7(0.9초) · 성게 +14(1.4초, 깊은 곳에만).'],
  'howto.l4':         ['Sumbi zone: break the surface with at least 20 % but below 40 % breath for Golden Sumbi ×1.5. Under 20 % is Razor’s Edge ×1.25; 40 % or more is Leisurely ×1.0.',
                       '숨비 구간: 숨이 20 % 이상 40 % 미만일 때 수면으로 나오면 ‘황금 숨비 ×1.5’. 20 % 미만은 ×1.25, 40 % 이상는 ×1.0.'],
  'howto.l5':         ['Reach 0 % and you black out — the sea keeps that dive’s haul.',
                       '숨이 0 %가 되면 흑잠 — 그 회차 수확은 바다가 가져갑니다.'],
  'howto.l6':         ['Surface at your tewak to bank the haul. Breath refills; the tide turns.',
                       '테왁 옆에서 수면에 오르면 수확이 저장됩니다. 숨이 차오르고 물때가 바뀝니다.'],
  'howto.l7':         ['Juveniles (small, pale, flagged when aimed) cost −5 — leave them for the next tide.',
                       '어린 것(작고 연하며 조준 시 표시됨)은 −5점 — 다음 물때를 위해 남겨 두세요.'],
  'howto.l8':         ['Controls: WASD swim · mouse or arrows look · Space up · C down · Shift sprint · E pry · F sumbi whistle · Esc pause.',
                       '조작: WASD 이동 · 마우스/방향키 시점 · Space 상승 · C 하강 · Shift 질주 · E 채취 · F 숨비 휘슬 · Esc 일시정지.'],
  'howto.close':      ['Got it', '알겠습니다'],

  'name.abalone':     ['Abalone', '전복'],
  'name.conch':       ['Conch', '소라'],
  'name.urchin':      ['Sea urchin', '성게'],
  'name.juvenile':    ['Juvenile ', '어린 '],

  'touch.up':         ['▲', '▲'],
  'touch.down':       ['▼', '▼'],
  'touch.pry':        ['PRY', '캐기'],
  'touch.sprint':     ['SPRINT', '질주'],
  'touch.whistle':    ['WHISTLE', '휘슬'],
};

const state = { lang: (typeof navigator !== 'undefined' && /^ko/i.test(navigator.language || '')) ? 'ko' : 'en' };

export function getLang() { return state.lang; }
export function setLang(l) { state.lang = l === 'ko' ? 'ko' : 'en'; }
export function toggleLang() { setLang(state.lang === 'en' ? 'ko' : 'en'); return state.lang; }

// t('hud.dive', { n: 2, tide: '조금' })
export function t(key, vars) {
  const row = S[key];
  let out = row ? row[state.lang === 'ko' ? 1 : 0] : key;
  if (vars) for (const k in vars) out = out.replaceAll('{' + k + '}', String(vars[k]));
  return out;
}

// Both languages on one line: used for very short labels.
export function tBoth(key) {
  const row = S[key];
  return row ? row[0] : key;
}

// Apply translations to static elements with data-i18n / data-i18n-aria attributes.
export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
  document.documentElement.lang = state.lang;
}
