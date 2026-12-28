// DOM overlay: title, HUD, prompts, toasts, pause, how-to, summary.
import { t, applyI18n, getLang } from './i18n.js';
import { fmt, clamp } from './util.js';

const $ = (id) => document.getElementById(id);

export function createUI() {
  const el = {
    hud: $('hud'), tint: $('tint'), vignette: $('vignette'), flash: $('flash'),
    dive: $('hud-dive'), haul: $('hud-haul'), score: $('hud-score'), badge: $('badge'),
    hints: $('hud-hints'), toast: $('toast'), reticle: $('reticle'), prompt: $('prompt'),
    pry: $('pry'), pryBar: $('pry-bar'),
    breath: $('hud-breath'), depth: $('hud-depth'), arc: $('breath-arc'),
    best: $('best'),
    screens: { title: $('screen-title'), howto: $('screen-howto'), pause: $('screen-pause'), summary: $('screen-summary') },
    btnQuality: $('btn-quality'), btnLang: $('btn-lang'), btnSound: $('btn-sound'),
    summaryBody: $('summary-table').querySelector('tbody'),
    summaryTotal: $('summary-total'), summaryRank: $('summary-rank'), summaryBest: $('summary-best'),
    touch: $('touch'),
  };

  let toastTimer = 0;
  let flashTimer = 0;
  const settings = el.btnQuality.parentElement;
  const titlePanel = settings.parentElement;

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function setMode(mode) {
    document.body.dataset.mode = mode;
    if (mode === 'title' || mode === 'summary') {
      el.tint.style.opacity = el.vignette.style.opacity = '0';
    }
    el.hud.hidden = !(mode === 'diving' || mode === 'surfaced' || mode === 'blackout' || mode === 'paused');
    document.body.classList.toggle('blackout', mode === 'blackout');
  }

  function showScreen(name) {
    for (const k in el.screens) el.screens[k].hidden = k !== name;
    if (name === 'pause') el.screens.pause.firstElementChild.append(settings);
    if (name === 'title') titlePanel.insertBefore(settings, el.best);
    if (name) {
      const screen = el.screens[name];
      screen.scrollTop = 0;
      screen.querySelector('button').focus({ preventScroll: true });
    }
  }

  function refreshI18n() {
    applyI18n(document);
    const ko = getLang() === 'ko';
    $('t-up').setAttribute('aria-label', ko ? '상승' : 'Ascend');
    $('t-down').setAttribute('aria-label', ko ? '하강' : 'Descend');
    document.querySelector('[data-pause]').setAttribute('aria-label', ko ? '일시정지' : 'Pause');
    el.toast.classList.remove('show');
    el.hints.textContent = t('hud.hints');
    el.touch.querySelector('#t-sprint').textContent = t('touch.sprint');
    el.touch.querySelector('#t-whistle').textContent = t('touch.whistle');
    el.touch.querySelector('#t-pry').textContent = t('touch.pry');
    el.touch.querySelector('#t-up').textContent = t('touch.up');
    el.touch.querySelector('#t-down').textContent = t('touch.down');
  }

  function toast(text, dur = 2.4) {
    el.toast.textContent = text;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.toast.classList.remove('show'), dur * 1000);
  }

  const RATING_KEY = { golden: 'badge.golden', edge: 'badge.edge', leisurely: 'badge.leisurely' };

  function updateHUD(s) {
    const lang = getLang();
    const tideName = lang === 'ko' ? s.tide.ko : s.tide.en;
    setText(el.dive, t('hud.dive', { n: s.dive + 1, tide: tideName }));
    setText(el.haul, t('hud.haul', { n: s.pending.count, p: s.pending.points }));
    setText(el.score, t('hud.score', { n: fmt(s.total) }));
    const b = clamp(s.breath, 0, 100);
    setText(el.breath, t('hud.breath', { n: Math.round(b) }));
    setText(el.depth, t('hud.depth', { d: s.depth.toFixed(1) }));
    el.arc.setAttribute('stroke-dashoffset', String(100 - b));
    el.arc.style.stroke = b >= 40 ? '#8ce8c8' : b >= 20 ? '#ffce61' : '#ff6a5a';
    // breath vignette closes in under 30 %
    const v = s.underwater ? clamp((32 - b) / 32, 0, 1) : clamp((22 - b) / 22, 0, 1) * 0.6;
    el.vignette.style.opacity = String(v * 0.9);
    el.tint.style.opacity = s.underwater ? '1' : '0';
    setBadge(s.rating);
    // reticle & prompt
    el.reticle.classList.toggle('aim', !!s.prompt);
    el.reticle.classList.toggle('juv', !!(s.prompt && s.prompt.warn));
    if (s.prompt) {
      setText(el.prompt, s.prompt.text);
      el.prompt.classList.add('show');
      el.prompt.classList.toggle('warn', !!s.prompt.warn);
    } else {
      el.prompt.classList.remove('show');
    }
    if (s.pry > 0.001) {
      el.pry.classList.add('show');
      el.pryBar.style.width = (s.pry * 100).toFixed(1) + '%';
    } else {
      el.pry.classList.remove('show');
    }
  }

  function hideHints() { el.hints.classList.add('dim'); }

  function setBadge(r) {
    if (r && RATING_KEY[r.key]) {
      setText(el.badge, t(RATING_KEY[r.key]));
      el.badge.hidden = false;
    } else {
      el.badge.hidden = true;
    }
  }

  function setBest(n, isNew = false) {
    el.best.textContent = n > 0 ? t('title.best', { n: fmt(n) }) : '';
    if (isNew) el.best.textContent += ' ✦';
  }

  function setSettings({ quality, lang, sound }) {
    el.btnQuality.textContent = t('title.quality', { v: t('q.' + quality) });
    el.btnLang.textContent = t('title.lang');
    el.btnSound.textContent = t('title.sound', { v: sound ? t('title.on') : t('title.off') });
    el.btnLang.setAttribute('lang', lang === 'en' ? 'ko' : 'en');
  }

  function setSummary(data) {
    const lang = getLang();
    el.summaryBody.replaceChildren();
    data.rows.forEach((row) => {
      const tr = document.createElement('tr');
      const cells = [
        String(row.dive + 1),
        lang === 'ko' ? `${row.tide.ko}` : row.tide.en,
        row.ratingKey === 'blackout' ? t('summary.blackout') : `${lang === 'ko' ? row.ratingKo : row.ratingEn} ×${row.mult}`,
        String(row.items),
        fmt(row.points),
      ];
      cells.forEach((c, i) => {
        const td = document.createElement('td');
        td.textContent = c;
        if (i >= 3) td.className = 'num';
        tr.appendChild(td);
      });
      el.summaryBody.appendChild(tr);
    });
    el.summaryTotal.textContent = fmt(data.total);
    el.summaryRank.textContent = `${data.rank.en} · ${data.rank.ko}`;
    el.summaryBest.textContent = data.newBest ? t('summary.best') : t('summary.prevbest', { n: fmt(data.best) });
  }

  function flash() {
    el.flash.style.opacity = '0.75';
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { el.flash.style.opacity = '0'; }, 60);
  }

  function setTouchVisible(on) { document.body.classList.toggle('touch', on); }

  refreshI18n();
  return {
    el, setMode, showScreen, refreshI18n, toast, updateHUD, hideHints, setBadge, setBest,
    setSettings, setSummary, flash, setTouchVisible,
  };
}
