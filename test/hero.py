#!/usr/bin/env python3
"""Clean HUD-free hero shot (1440x900) for the Open Graph card."""
import http.server, threading, functools, os, time
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.abspath(os.path.join(HERE, '..'))
SHOT = os.path.abspath(os.path.join(HERE, '..', 'screenshots'))

class Q(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    def log_message(self, *a): pass
srv = Q(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=DIST))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'])
    pg = b.new_context(viewport={'width': 1440, 'height': 900}).new_page()
    pg.goto(f'http://127.0.0.1:{port}/index.html?debug=1', wait_until='load')
    pg.wait_for_function('window.__SUMBI && window.__SUMBI.ready === true', timeout=60000)
    time.sleep(1.0)
    pg.click('#btn-dive'); time.sleep(0.5)
    for _ in range(2):
        pg.evaluate('new Promise(r => requestAnimationFrame(() => r()))')
    pg.evaluate("document.getElementById('hud').style.display = 'none'")
    # school #1 view (fish + kelp + caustics)
    pg.evaluate("() => { const c = window.__SUMBI.school(1); window.__SUMBI.teleport(c[0] - 3.5, c[1] + 1.2, c[2] + 9, 0, 0); window.__SUMBI.lookAt(c[0], c[1], c[2]); }")
    for _ in range(2):
        pg.evaluate('new Promise(r => requestAnimationFrame(() => r()))')
    time.sleep(0.4)
    pg.screenshot(path=os.path.join(SHOT, 'hero_clean.png'))
    # a clean Snell's window too (for the card alt)
    pg.evaluate("window.__SUMBI.teleport(0, -4, -12, 0, 1.5)")
    for _ in range(2):
        pg.evaluate('new Promise(r => requestAnimationFrame(() => r()))')
    time.sleep(0.4)
    pg.screenshot(path=os.path.join(SHOT, 'snell_clean.png'))
    b.close()
srv.shutdown()
print('hero_clean.png saved')
