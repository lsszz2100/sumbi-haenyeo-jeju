#!/usr/bin/env python3
"""Turn the raw 1440x900 captures into repo JPEGs + a 1200x630 Open Graph card."""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
SHOT = os.path.abspath(os.path.join(HERE, '..', 'screenshots'))
FONTS = '/workspace/.fonts'

def save_jpg(src, dst, w=None, q=86):
    im = Image.open(os.path.join(SHOT, src)).convert('RGB')
    if w and im.width != w:
        im = im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)
    im.save(os.path.join(SHOT, dst), 'JPEG', quality=q, optimize=True, progressive=True)
    print(dst, im.size, os.path.getsize(os.path.join(SHOT, dst)))

# README / X stills
save_jpg('title.png', 'title.jpg', 1280)
save_jpg('reef.png', 'underwater.jpg', 1280)      # fish school, kelp, caustics
save_jpg('snell.png', 'snell.jpg', 1280)          # Snell's window
save_jpg('aim.png', 'aim.jpg', 1280)              # aiming at an abalone
save_jpg('sumbi.png', 'sumbi.jpg', 1280)          # golden sumbi badge
save_jpg('shore.png', 'shore.jpg', 1280)          # basalt shore + bulteok fire
save_jpg('summary.png', 'summary.jpg', 1280)      # day summary
save_jpg('underwater.png', 'reef2.jpg', 1280)     # boulder + kelp view

# ---------- 1200x630 Open Graph card ----------
bg = Image.open(os.path.join(SHOT, 'hero_clean.png')).convert('RGB')
# (hero_clean.png has no HUD) fit 1200x630
bg = bg.crop((0, 40, bg.width, bg.height - 40))
tw, th = 1200, 630
bg = bg.resize((tw, round(bg.height * tw / bg.width)), Image.LANCZOS)
top = max(0, (bg.height - th) // 2)
card = bg.crop((0, top, tw, top + th)).convert('RGBA')

# dark gradient at the bottom for legible type
grad = Image.new('L', (1, th), 0)
for y in range(th):
    a = 0 if y < th * 0.30 else int(min(1.0, (y - th * 0.30) / (th * 0.55)) ** 1.3 * 225)
    grad.putpixel((0, y), a)
grad = grad.resize((tw, th))
shade = Image.new('RGBA', (tw, th), (2, 22, 32, 255))
shade.putalpha(grad)
card = Image.alpha_composite(card, shade)

d = ImageDraw.Draw(card)
f_logo = ImageFont.truetype(os.path.join(FONTS, 'NanumMyeongjo-Bold.ttf'), 118)
f_sub = ImageFont.truetype(os.path.join(FONTS, 'NanumMyeongjo-Regular.ttf'), 30)
f_body = ImageFont.truetype(os.path.join(FONTS, 'Pretendard-Bold.otf'), 27)
f_small = ImageFont.truetype(os.path.join(FONTS, 'Pretendard-Regular.otf'), 21)

# spaced logotype
def spaced(draw, xy, text, font, fill, gap):
    x, y = xy
    for ch in text:
        draw.text((x, y), ch, font=font, fill=fill)
        x += draw.textlength(ch, font=font) + gap

spaced(d, (66, 300), 'SUMBI', f_logo, (255, 246, 226, 255), 14)
d.text((72, 440), 'The Breath of Jeju · 제주 해녀의 숨', font=f_sub, fill=(255, 226, 168, 255))
d.text((72, 500), 'One breath per dive. Surface in the Golden Sumbi zone for ×1.5.', font=f_body, fill=(240, 250, 250, 255))
d.text((72, 542), 'A single-file 3D WebGL game · free in the browser · three.js', font=f_small, fill=(190, 220, 226, 255))

card.convert('RGB').save(os.path.join(SHOT, 'og.jpg'), 'JPEG', quality=88, optimize=True, progressive=True)
print('og.jpg', card.size, os.path.getsize(os.path.join(SHOT, 'og.jpg')))
