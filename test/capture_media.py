#!/usr/bin/env python3
"""Capture hero screenshots (1440x900) from the built game for README / OG / X."""
import http.server, threading, functools, os, time, sys
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.abspath(os.path.join(HERE, '..'))
OUT = os.path.abspath(os.path.join(HERE, '..', 'screenshots'))
os.makedirs(OUT, exist_ok=True)

class Q(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    def log_message(self, *a): pass

srv = Q(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=DIST))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

def frames(pg, n=3):
    """wait for n animation frames (headless renders slowly, so also cap wall time)."""
    for _ in range(n):
        pg.evaluate("new Promise(r => requestAnimationFrame(() => r()))")

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'])
    pg = b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=1).new_page()
    errs = []
    pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' else None)
    pg.on('pageerror', lambda e: errs.append(str(e)[:300]))
    pg.goto(f'http://127.0.0.1:{port}/index.html?debug=1', wait_until='load')
    pg.wait_for_function('window.__SUMBI && window.__SUMBI.ready === true', timeout=60000)
    frames(pg, 2)

    pg.screenshot(path=os.path.join(OUT, 'title.png'))                     # title screen over live orbit

    pg.click('#btn-dive'); time.sleep(0.5); frames(pg, 2)
    # stand 8 m from school #0 and look straight at it
    pg.evaluate('''() => { const c = window.__SUMBI.school(0); window.__SUMBI.teleport(c[0] + 2.5, c[1] + 0.6, c[2] + 8, 0, 0); window.__SUMBI.lookAt(c[0], c[1], c[2]); }''')
    frames(pg, 2); time.sleep(0.3)
    pg.screenshot(path=os.path.join(OUT, 'underwater.png'))
    # deeper reef view with kelp + god rays
    pg.evaluate('''() => { const c = window.__SUMBI.school(1); window.__SUMBI.teleport(c[0] - 3.5, c[1] + 1.2, c[2] + 9, 0, 0); window.__SUMBI.lookAt(c[0], c[1], c[2]); }''')
    frames(pg, 2); time.sleep(0.3)
    pg.screenshot(path=os.path.join(OUT, 'reef.png'))

    pg.evaluate('window.__SUMBI.teleport(0, -4, -12, 0, 1.5)')              # straight up: Snell's window
    frames(pg, 2); time.sleep(0.3)
    pg.screenshot(path=os.path.join(OUT, 'snell.png'))

    pg.evaluate("window.__SUMBI.setBreath(58)")
    pg.evaluate("window.__SUMBI.teleportToItem('abalone')")
    frames(pg, 2); time.sleep(0.3)
    pg.screenshot(path=os.path.join(OUT, 'aim.png'))

    pg.evaluate('window.__SUMBI.teleport(0, 2.4, 17, 3.14159, 0.01)')       # shore: basalt columns + bulteok fire
    frames(pg, 2); time.sleep(0.3)
    pg.screenshot(path=os.path.join(OUT, 'shore.png'))

    pg.evaluate("window.__SUMBI.setBreath(30)")
    pg.evaluate("window.__SUMBI.teleport(9, -3.5, 5, 0, 0.1)")
    pg.evaluate("window.__SUMBI.forceSurface()")
    frames(pg, 2); time.sleep(0.2)
    pg.screenshot(path=os.path.join(OUT, 'sumbi.png'))

    pg.evaluate("() => { const s = window.__SUMBI.state(); window.__SUMBI.teleport(1.5, s.seaLevel + 0.34, 7.2); }")
    time.sleep(0.4); frames(pg, 2)
    pg.evaluate("window.__SUMBI.setBreath(34)")
    pg.evaluate("window.__SUMBI.teleport(9, -3.5, 5, 0, 0.1)")
    pg.evaluate("window.__SUMBI.forceSurface()")
    frames(pg, 1)
    pg.evaluate("() => { const s = window.__SUMBI.state(); window.__SUMBI.teleport(1.5, s.seaLevel + 0.34, 7.2); }")
    time.sleep(0.4); frames(pg, 3)
    pg.evaluate("window.__SUMBI.skipToSummary()")
    time.sleep(0.5); frames(pg, 2)
    pg.screenshot(path=os.path.join(OUT, 'summary.png'))

    print('errors:', errs[:5])
    b.close()
srv.shutdown()
print('saved to', OUT)
