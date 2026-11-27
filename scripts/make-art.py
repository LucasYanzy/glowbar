"""Draws assets/icon.png, plugin/.claude-plugin/icon.png and assets/og.png (macOS fonts)."""
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ACCENT, ACCENT_2, TRACK = (217, 119, 87), (232, 161, 127), (61, 57, 53)


def font(size, weight=700):
    f = ImageFont.truetype('/System/Library/Fonts/SFNS.ttf', size)
    f.set_variation_by_axes([100, min(96, max(17, size)), 400, weight])
    return f


def glow_bar(img, box, color, blur, alpha):
    layer = Image.new('RGBA', img.size, color + (0,))
    x0, y0, x1, y1 = box
    ImageDraw.Draw(layer).rounded_rectangle(box, radius=(y1 - y0), fill=color + (alpha,))
    return Image.alpha_composite(img, layer.filter(ImageFilter.GaussianBlur(blur)))


def icon():
    S, R = 1024, 230
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=R, fill=(28, 27, 26, 255))
    d.rounded_rectangle([170, 580, 854, 830], radius=110, outline=(64, 59, 55, 255), width=16)
    x0, x1 = 200, 824
    bars = [(486, 40, 0.64, ACCENT), (410, 28, 0.36, (236, 170, 138))]
    for y, h, _, _ in bars:
        d.rounded_rectangle([x0, y, x1, y + h], radius=h / 2, fill=(58, 54, 50, 255))
    for y, h, p, c in bars:
        for blur, alpha in ((36, 150), (12, 170)):
            img = glow_bar(img, (x0, y - 4, x0 + (x1 - x0) * p, y + h + 4), c, blur, alpha)
    d = ImageDraw.Draw(img)
    for y, h, p, c in bars:
        d.rounded_rectangle([x0, y, x0 + (x1 - x0) * p, y + h], radius=h / 2, fill=c + (255,))
    mask = Image.new('L', (S, S), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, S - 1, S - 1], radius=R, fill=255)
    out = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    out.paste(img, (0, 0), mask)
    out.save('assets/icon.png')
    out.resize((512, 512), Image.LANCZOS).save('plugin/.claude-plugin/icon.png')
    return out


def og(icon_img):
    W, H = 1200, 630
    img = Image.new('RGBA', (W, H), (20, 19, 18, 255))
    halo = Image.new('RGBA', (W, H), ACCENT + (0,))
    ImageDraw.Draw(halo).ellipse([250, -220, 950, 260], fill=ACCENT + (70,))
    img = Image.alpha_composite(img, halo.filter(ImageFilter.GaussianBlur(90)))
    d = ImageDraw.Draw(img)
    title, sub, small = font(72, 740), font(25, 420), font(19, 480)
    d.text((W / 2, 118), 'Your Claude limits,', font=title, fill=(243, 238, 232), anchor='mm')
    line = 'glowing above the prompt.'
    tw = d.textlength(line, font=title)
    x0 = (W - tw) / 2
    mask = Image.new('L', (W, H), 0)
    ImageDraw.Draw(mask).text((x0, 198), line, font=title, fill=255, anchor='lm')
    grad = Image.new('RGBA', (W, H))
    gd = ImageDraw.Draw(grad)
    for x in range(W):
        t = min(1, max(0, (x - x0) / tw))
        gd.line([(x, 0), (x, H)], fill=(int(217 + 23 * t), int(119 + 61 * t), int(87 + 56 * t), 255))
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)
    d.text((W / 2, 266), '5-hour and weekly usage as two thin bars above the Claude Code composer.',
           font=sub, fill=(185, 176, 166), anchor='mm')
    cx0, cx1, cy = 170, 1030, 430
    d.rounded_rectangle([cx0, cy, cx1, cy + 120], radius=34, fill=(31, 30, 29), outline=(53, 50, 46), width=2)
    d.text((cx0 + 32, cy + 38), 'Reply to Claude…', font=small, fill=(133, 124, 115), anchor='lm')
    bx0, bx1 = cx0 + 40, cx1 - 40
    for y, h, p, c in ((cy - 18, 7, 0.62, ACCENT), (cy - 33, 5, 0.30, ACCENT_2)):
        d.rounded_rectangle([bx0, y, bx1, y + h], radius=h / 2, fill=TRACK)
        img = glow_bar(img, (bx0, y - 3, bx0 + (bx1 - bx0) * p, y + h + 3), c, 10, 200)
        d = ImageDraw.Draw(img)
        d.rounded_rectangle([bx0, y, bx0 + (bx1 - bx0) * p, y + h], radius=h / 2, fill=c + (255,))
    kx0, ky0, kw = 580, 312, 450
    d.rounded_rectangle([kx0, ky0, kx0 + kw, ky0 + 78], radius=14, fill=(38, 36, 34), outline=TRACK, width=2)
    mono = ImageFont.truetype('/System/Library/Fonts/SFNSMono.ttf', 17)
    for i, (lab, p, used, reset) in enumerate((('5h', 0.62, '62% used', 'resets in 1h 40m'),
                                                ('1w', 0.30, '30% used', 'resets Thu 12/3'))):
        yy = ky0 + 25 + i * 29
        d.text((kx0 + 18, yy), lab, font=mono, fill=(243, 238, 232), anchor='lm')
        d.rounded_rectangle([kx0 + 52, yy - 3, kx0 + 118, yy + 3], radius=3, fill=TRACK)
        d.rounded_rectangle([kx0 + 52, yy - 3, kx0 + 52 + 66 * p, yy + 3], radius=3, fill=ACCENT)
        d.text((kx0 + 132, yy), used, font=mono, fill=ACCENT, anchor='lm')
        d.text((kx0 + 236, yy), reset, font=mono, fill=(185, 176, 166), anchor='lm')
    img.alpha_composite(icon_img.resize((44, 44), Image.LANCZOS), (56, H - 80))
    d = ImageDraw.Draw(img)
    d.text((112, H - 58), 'Glowbar', font=font(26, 680), fill=(243, 238, 232), anchor='lm')
    d.text((W - 56, H - 58), 'Free · Open source · No network', font=small, fill=(133, 124, 115), anchor='rm')
    img.convert('RGB').save('assets/og.png')


if __name__ == '__main__':
    og(icon())
