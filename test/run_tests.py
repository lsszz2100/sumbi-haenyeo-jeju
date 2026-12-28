#!/usr/bin/env python3
"""SUMBI end-to-end headless test (Playwright + Chromium SwiftShader WebGL2).

Drives the full game loop through the ?debug=1 API and the real DOM/keyboard:
  title -> dive -> aim -> hold E pry -> juvenile penalty -> golden sumbi -> bank
  -> auto next tide -> blackout -> urchin deep dive -> summary -> restart
Also audits SEO/meta, network requests, console errors and takes screenshots.

Headless SwiftShader renders slowly (~1-2 fps at 720p), so the simulation runs with
timeScale 6: one clamped 0.05 s frame becomes 0.3 s of game time.
"""
import http.server, threading, functools, os, json, time, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
GAME_ROOT = os.path.abspath(os.path.join(HERE, '..'))
DIST = GAME_ROOT
OUT = os.environ.get('SUMBI_OUT', os.path.abspath(os.path.join(HERE, '..', '..', 'evidence', 'test')))
os.makedirs(OUT, exist_ok=True)

class Quiet(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    def log_message(self, *a): pass

srv = Quiet(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=DIST))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

results = []
def check(name, cond, detail=''):
    results.append((name, bool(cond), detail))
    print(('PASS' if cond else 'FAIL'), '-', name, ('· ' + str(detail)) if detail else '', flush=True)

def wait_state(pg, expr, timeout=15.0):
    t0 = time.time()
    while time.time() - t0 < timeout:
        try:
            if pg.evaluate(expr):
                return True
        except Exception:
            pass
        time.sleep(0.15)
    return False

def hold_until(pg, key, expr, timeout=15.0):
    pg.keyboard.down(key)
    try:
        return wait_state(pg, expr, timeout)
    finally:
        pg.keyboard.up(key)

with sync_playwright() as p:
    browser = p.chromium.launch(headless=True, args=[
        '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist', '--enable-webgl', '--autoplay-policy=no-user-gesture-required',
    ])
    ctx = browser.new_context(viewport={'width': 1280, 'height': 720}, device_scale_factor=1)
    pg = ctx.new_page()
    console_errors, page_errors, requests = [], [], []
    pg.on('console', lambda m: console_errors.append(m.text[:300]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: page_errors.append(str(e)[:400]))
    pg.on('request', lambda r: requests.append(r.url))
    pg.goto(f'http://127.0.0.1:{port}/index.html?debug=1', wait_until='load')
    ok = True
    try:
        pg.wait_for_function('window.__SUMBI && window.__SUMBI.ready === true', timeout=60000)
    except Exception as e:
        ok = False
        print('READY TIMEOUT', e)
    check('boot: __SUMBI.ready', ok)
    time.sleep(0.8)
    st = pg.evaluate('window.__SUMBI.state()')
    check('boot: title mode', pg.evaluate('document.body.dataset.mode') == 'title' and st['mode'] == 'title', st['mode'])

    # ---------- SEO / meta ----------
    meta = pg.evaluate("""() => ({
      title: document.title,
      desc: document.querySelector('meta[name=description]')?.content || '',
      robots: document.querySelector('meta[name=robots]')?.content || '',
      ogTitle: document.querySelector('meta[property="og:title"]')?.content || '',
      ogImage: document.querySelector('meta[property="og:image"]')?.content || '',
      tw: document.querySelector('meta[name="twitter:card"]')?.content || '',
      canonical: document.querySelector('link[rel=canonical]')?.href || '',
      ld: (() => { try { return JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent); } catch { return null; } })(),
      csp: document.querySelector('meta[http-equiv="Content-Security-Policy"]')?.content || '',
      h1: document.querySelector('h1')?.textContent || '',
      noscript: !!document.querySelector('noscript'),
      aria: document.querySelector('canvas')?.getAttribute('aria-label') || '',
    })""")
    check('seo: title', 'SUMBI' in meta['title'] and 'Jeju' in meta['title'], meta['title'])
    check('seo: description 80-260 chars', 80 <= len(meta['desc']) <= 260, len(meta['desc']))
    check('seo: og + twitter card', bool(meta['ogTitle']) and 'summary_large_image' == meta['tw'] and meta['ogImage'].startswith('https://'), meta['ogImage'])
    check('seo: canonical', meta['canonical'].endswith('/sumbi-haenyeo-jeju/'), meta['canonical'])
    check('seo: JSON-LD VideoGame', bool(meta['ld']) and meta['ld'].get('@type') == 'VideoGame' and meta['ld'].get('offers', {}).get('price') == '0')
    check('seo: h1 + canvas aria + noscript', meta['h1'] == 'SUMBI' and len(meta['aria']) > 10 and meta['noscript'])
    check('security: CSP default-src none', "default-src 'none'" in meta['csp'] and "connect-src 'none'" in meta['csp'])

    pg.screenshot(path=os.path.join(OUT, '01_title.png'))
    pg.click('#btn-howto')
    time.sleep(0.3)
    check('ui: how-to opens', pg.evaluate("!document.getElementById('screen-howto').hidden"))
    pg.click('#btn-howto-close')
    time.sleep(0.2)
    pg.click('#btn-lang'); time.sleep(0.2)
    check('ui: language toggles to 한국어', pg.evaluate('document.documentElement.lang') == 'ko' and '물질' in pg.inner_text('#btn-dive'), pg.inner_text('#btn-dive'))
    pg.click('#btn-lang'); time.sleep(0.2)
    q0 = pg.inner_text('#btn-quality'); pg.click('#btn-quality'); time.sleep(0.2)
    q1 = pg.inner_text('#btn-quality')
    check('ui: quality cycles', q0 != q1, f'{q0} -> {q1}')
    for _ in range(2): pg.click('#btn-quality')

    # ---------- start day ----------
    pg.click('#btn-dive')
    check('flow: dive starts', wait_state(pg, "window.__SUMBI.state().mode === 'diving'", 6), pg.evaluate("window.__SUMBI.state().mode"))
    pg.evaluate('window.__SUMBI.setTimeScale(6)')
    st = pg.evaluate('window.__SUMBI.state()')
    check('flow: 28 items spawned (12 abalone/8 conch/8 urchin, ~30% juvenile)',
          st['itemsAlive'] == 28 and st['counts']['abalone'] == 12 and st['counts']['conch'] == 8 and st['counts']['urchin'] == 8 and 4 <= st['counts']['juvenile'] <= 14,
          st['counts'])
    check('flow: starts at tewak on surface, breath 100', st['breath'] == 100 and abs(st['playerPos'][2] - 11.4) < 1.0, st['playerPos'])
    time.sleep(0.3)
    pg.screenshot(path=os.path.join(OUT, '02_dive_start.png'))

    # ---------- aim + pry an adult abalone with real key hold ----------
    item = pg.evaluate("""() => {
      const list = window.__SUMBI.items().filter(i => i.alive && i.kind === 'abalone' && !i.juvenile);
      const it = list.sort((a,b) => b.pos[1]-a.pos[1])[0];
      return { it, pose: window.__SUMBI.aimAtItem(it.id) };
    }""")
    check('items: adult abalone exists', bool(item['it']), item['it']['id'] if item['it'] else None)
    time.sleep(0.5)
    pr = pg.evaluate("({text: document.getElementById('prompt').textContent, show: document.getElementById('prompt').classList.contains('show'), aim: document.getElementById('reticle').classList.contains('aim')})")
    check('hud: aim prompt shows pry text', pr['show'] and pr['aim'] and 'Pry' in pr['text'] and '10' in pr['text'], pr['text'])
    pg.screenshot(path=os.path.join(OUT, '03_aim_abalone.png'))
    ok = hold_until(pg, 'e', "window.__SUMBI.state().pending.count === 1", 20)
    st = pg.evaluate('window.__SUMBI.state()')
    check('harvest: hold E pries adult abalone (+10)', ok and st['pending']['count'] == 1 and st['pending']['points'] == 10, st['pending'])
    check('harvest: item removed from world', pg.evaluate(f"window.__SUMBI.items().find(i => i.id === {item['it']['id']}).alive") == False)

    # ---------- juvenile penalty ----------
    juv = pg.evaluate("""() => {
      const it = window.__SUMBI.items().find(i => i.alive && i.juvenile);
      window.__SUMBI.aimAtItem(it.id);
      return it;
    }""")
    wait_state(pg, "document.getElementById('prompt').classList.contains('warn')", 8)
    pr = pg.evaluate("({text: document.getElementById('prompt').textContent, warn: document.getElementById('prompt').classList.contains('warn')})")
    check('fairness: juvenile is flagged in amber prompt', pr['warn'] and ('Juvenile' in pr['text'] or '−5' in pr['text']), pr['text'])
    pg.screenshot(path=os.path.join(OUT, '04_juvenile_warning.png'))
    ok = hold_until(pg, 'e', "window.__SUMBI.state().pending.points === 5", 20)
    st = pg.evaluate('window.__SUMBI.state()')
    check('fairness: prying juvenile costs 5 points', ok and st['pending']['points'] == 5 and st['pending']['count'] == 1, st['pending'])

    # ---------- golden sumbi at the surface (swim up for real) ----------
    pg.evaluate('window.__SUMBI.setBreath(34)')
    pg.evaluate('window.__SUMBI.teleport(12, -3, -4, 0, 0.3)')
    time.sleep(0.3)
    ok = hold_until(pg, 'Space', "window.__SUMBI.state().surfaced === true", 25)
    st = pg.evaluate('window.__SUMBI.state()')
    check('sumbi: surfacing with ~20-40% breath gives Golden ×1.5', ok and st['rating'] == 'golden' and st['ratingMult'] == 1.5, f"{st['rating']} breath={st['breath']}")
    check('hud: sumbi badge visible', pg.evaluate("!document.getElementById('badge').hidden && document.getElementById('badge').textContent.includes('Golden')"), pg.inner_text('#badge'))
    pg.screenshot(path=os.path.join(OUT, '05_golden_sumbi.png'))

    # ---------- bank at the tewak (auto when within 4.8 m) ----------
    pg.evaluate("() => { const s = window.__SUMBI.state(); window.__SUMBI.teleport(1.5, s.seaLevel + 0.34, 7.2); }")
    banked = wait_state(pg, "window.__SUMBI.state().banked === true", 8)
    st = pg.evaluate('window.__SUMBI.state()')
    check('bank: +8 banked (5 × 1.5 rounds to 8) added to today total', banked and st['total'] == 8 and st['pending']['count'] == 0, st['total'])
    nxt = wait_state(pg, "window.__SUMBI.state().dive === 1 && window.__SUMBI.state().mode === 'diving'", 25)
    st = pg.evaluate('window.__SUMBI.state()')
    check('tide: next dive auto-starts at Rising Tide with fresh items', nxt and st['tide']['en'] == 'Rising Tide' and st['itemsAlive'] == 28 and st['breath'] > 95, f"{st['tide']['en']} breath={st['breath']}")

    # ---------- blackout ----------
    pg.evaluate('window.__SUMBI.teleport(0, -8, -4, 0, 0)')
    pg.evaluate('window.__SUMBI.setBreath(1.5)')
    blk = wait_state(pg, "window.__SUMBI.state().mode === 'blackout'", 10)
    check('blackout: mode blackout when breath hits 0', blk, pg.evaluate("window.__SUMBI.state().mode"))
    pg.screenshot(path=os.path.join(OUT, '06_blackout.png'))
    adv = wait_state(pg, "window.__SUMBI.state().dive === 2 && window.__SUMBI.state().mode === 'diving'", 20)
    st = pg.evaluate('window.__SUMBI.state()')
    check('blackout: advances to High Tide, haul lost, breath reset', adv and st['tide']['en'] == 'High Tide' and st['pending']['points'] == 0 and st['breath'] > 95, f"{st['tide']['en']} breath={st['breath']}")

    # ---------- deep urchin (longer pry 1.4 s) ----------
    ur = pg.evaluate("""() => { const it = window.__SUMBI.items().filter(i => i.alive && i.kind === 'urchin' && !i.juvenile).sort((a,b)=>a.depth-b.depth)[0]; window.__SUMBI.aimAtItem(it.id); return it; }""")
    check('items: deep urchin exists at >= 12 m', ur['depth'] >= 12, round(ur['depth'], 1))
    time.sleep(0.5)
    ok = hold_until(pg, 'e', "window.__SUMBI.state().pending.count === 1", 25)
    st = pg.evaluate('window.__SUMBI.state()')
    check('harvest: urchin +14 after 1.4 s hold', ok and st['pending']['points'] == 14 and st['pending']['count'] == 1, st['pending'])
    pg.screenshot(path=os.path.join(OUT, '06b_urchin_depth.png'))
    pg.evaluate('window.__SUMBI.setBreath(22)')
    pg.evaluate('window.__SUMBI.forceSurface()')
    st = pg.evaluate('window.__SUMBI.state()')
    check('sumbi: 22% → golden ×1.5; forceSurface works', st['rating'] == 'golden', st['rating'])
    pg.evaluate("() => { const s = window.__SUMBI.state(); window.__SUMBI.teleport(1.5, s.seaLevel + 0.34, 7.2); }")
    wait_state(pg, "window.__SUMBI.state().banked === true", 8)
    st = pg.evaluate('window.__SUMBI.state()')
    check('bank: urchin 21 banked → total 29', st['total'] == 29, st['total'])
    wait_state(pg, "window.__SUMBI.state().dive === 3", 25)
    st = pg.evaluate('window.__SUMBI.state()')
    check('tide: dive 4 is Ebb', st['dive'] == 3 and st['tide']['en'] == 'Ebb', st['tide']['en'])

    # ---------- pause / resume ----------
    pg.keyboard.press('Escape')
    time.sleep(0.4)
    paused = pg.evaluate("document.body.dataset.mode === 'paused' && !document.getElementById('screen-pause').hidden")
    check('pause: Esc opens pause overlay', paused)
    if paused:
        pg.click('#btn-resume'); time.sleep(0.4)
    check('pause: resume returns to dive', pg.evaluate("document.body.dataset.mode") in ('diving', 'surfaced'), pg.evaluate("document.body.dataset.mode"))

    # ---------- summary ----------
    pg.evaluate('window.__SUMBI.skipToSummary()')
    time.sleep(0.5)
    summ = pg.evaluate("""() => ({
      mode: document.body.dataset.mode,
      rows: document.querySelectorAll('#summary-table tbody tr').length,
      total: document.getElementById('summary-total').textContent,
      rank: document.getElementById('summary-rank').textContent,
      best: document.getElementById('summary-best').textContent,
      shown: !document.getElementById('screen-summary').hidden,
    })""")
    check('summary: overlay with 5 rows, total 29, rank title', summ['shown'] and summ['mode'] == 'summary' and summ['rows'] == 5 and summ['total'] == '29' and len(summ['rank']) > 3, summ)
    pg.screenshot(path=os.path.join(OUT, '07_summary.png'))
    pg.click('#btn-again')
    check('summary: Dive Again restarts day 1', wait_state(pg, "window.__SUMBI.state().dive === 0 && window.__SUMBI.state().mode === 'diving' && window.__SUMBI.state().total === 0", 8))

    # ---------- final audits ----------
    ext = [u for u in requests if not (u.startswith(f'http://127.0.0.1:{port}/') or u.startswith('data:') or u.startswith('blob:'))]
    check('network: no external requests at runtime', len(ext) == 0, ext[:5])
    check('console: no errors', len(console_errors) == 0, console_errors[:5])
    check('page: no uncaught exceptions', len(page_errors) == 0, page_errors[:5])
    browser.close()

srv.shutdown()
failed = [r for r in results if not r[1]]
summary = {'passed': len(results) - len(failed), 'failed': len(failed), 'checks': [{'name': n, 'ok': o, 'detail': str(d)} for n, o, d in results]}
with open(os.path.join(OUT, 'test_report.json'), 'w') as f:
    json.dump(summary, f, ensure_ascii=False, indent=1)
print(f"\n{summary['passed']} passed, {summary['failed']} failed")
sys.exit(1 if failed else 0)
