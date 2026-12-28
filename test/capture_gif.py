#!/usr/bin/env python3
"""Capture a short scripted gameplay loop as PNG frames and encode an X-ready GIF."""
import http.server, threading, functools, os, time, subprocess, shutil, math
from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.abspath(os.path.join(HERE, '..'))
SHOT = os.path.abspath(os.path.join(HERE, '..', 'screenshots'))
FRAMES = '/tmp/sumbi_gif_frames'
if os.path.exists(FRAMES):
    shutil.rmtree(FRAMES)
os.makedirs(FRAMES)

class Q(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    def log_message(self, *a): pass
srv = Q(('127.0.0.1', 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=DIST))
port = srv.server_address[1]
threading.Thread(target=srv.serve_forever, daemon=True).start()

n = [0]
def shoot(pg, repeat=1):
    print('shoot', n[0]+1, flush=True)
    pg.evaluate('new Promise(r => requestAnimationFrame(() => r()))')
    for _ in range(repeat):
        n[0] += 1
        pg.screenshot(path=os.path.join(FRAMES, f'f_{n[0]:03d}.png'))

def lerp(a, b, t):
    return [a[i] + (b[i] - a[i]) * t for i in range(len(a))]

with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'])
    pg = b.new_context(viewport={'width': 1024, 'height': 576}).new_page()
    pg.goto(f'http://127.0.0.1:{port}/index.html?debug=1', wait_until='load')
    pg.wait_for_function('window.__SUMBI && window.__SUMBI.ready === true', timeout=60000)
    time.sleep(0.8)
    pg.click('#btn-dive'); time.sleep(0.4)
    print('clicked dive', flush=True)
    shoot(pg, 2)                                      # 1. surface beside the tewak

    info = pg.evaluate("""() => {
      const it = window.__SUMBI.items().filter(i => i.alive && i.kind === 'abalone' && !i.juvenile).sort((a,b)=>b.pos[1]-a.pos[1])[0];
      const pose = window.__SUMBI.aimAtItem(it.id);
      return { id: it.id, pos: it.pos, pose: pose.pos };
    }""")
    st = pg.evaluate('window.__SUMBI.state()')
    start = [0, st['playerPos'][1], 11.4]
    # 2. dive down toward the abalone (6 interpolated frames)
    for k in range(1, 5):
        t = k / 4
        pos = lerp(start, info['pose'], t)
        pg.evaluate(f"(() => {{ window.__SUMBI.teleport({pos[0]}, {pos[1]}, {pos[2]}, 0, 0); window.__SUMBI.lookAt({info['pos'][0]}, {info['pos'][1]}, {info['pos'][2]}); }})()")
        shoot(pg)
    pg.evaluate("window.__SUMBI.setBreath(46)")
    shoot(pg, 1)                                      # 3. aimed at the abalone: prompt + reticle

    # 4. hold E and pry (timeScale 4 → 0.2 s of game time per rendered frame)
    pg.evaluate('window.__SUMBI.setTimeScale(4)')
    pg.keyboard.down('e')
    for _ in range(4):
        shoot(pg)
        if pg.evaluate('window.__SUMBI.state().pending.count > 0'):
            break
    pg.keyboard.up('e')
    pg.evaluate('window.__SUMBI.setTimeScale(1)')
    shoot(pg, 1)                                      # +10 toast / haul updated

    # 5. look up into Snell's window on the way back
    pg.evaluate("window.__SUMBI.teleport(0, -5, -9, 0, 1.42)")
    shoot(pg, 1)
    pg.evaluate("window.__SUMBI.teleport(3, -1.4, 6, 0, 0.5)")
    shoot(pg)

    # 6. surface with ~20-40 % breath → Golden Sumbi ×1.5
    pg.evaluate("window.__SUMBI.setBreath(30)")
    pg.evaluate("window.__SUMBI.teleport(9, -3.2, 5, 0, 0.12)")
    pg.evaluate("window.__SUMBI.forceSurface()")
    shoot(pg, 2)

    # 7. bank at the tewak → next tide
    pg.evaluate("() => { const s = window.__SUMBI.state(); window.__SUMBI.teleport(1.5, s.seaLevel + 0.34, 7.2); }")
    shoot(pg, 2)
    b.close()
srv.shutdown()

print('frames:', n[0])
out = os.path.join(SHOT, 'sumbi_gameplay.gif')
vf = ('fps=8,scale=760:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=160:stats_mode=diff[p];'
      '[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle')
subprocess.run(['/usr/local/bin/ffmpeg', '-y', '-loglevel', 'error', '-framerate', '12', '-i', os.path.join(FRAMES, 'f_%03d.png'),
                '-vf', vf, '-loop', '0', out], check=True)
print('gif:', out, os.path.getsize(out))
# also an mp4 for X (better quality, autoplays muted)
mp4 = os.path.join(SHOT, 'sumbi_gameplay.mp4')
subprocess.run(['/usr/local/bin/ffmpeg', '-y', '-loglevel', 'error', '-framerate', '10', '-i', os.path.join(FRAMES, 'f_%03d.png'),
                '-vf', 'fps=10,scale=1024:-2:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '20', '-movflags', '+faststart', mp4], check=True)
print('mp4:', mp4, os.path.getsize(mp4))
