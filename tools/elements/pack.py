# Packs the rendered elements into public/elements: WebP pictures and an index the app
# reads on start. Usage: python3 pack.py <rendered elements dir> <fastener parts dir> <repo root>
import json, os, sys
from PIL import Image

src, fxsrc, root = sys.argv[1], sys.argv[2], sys.argv[3]
out = os.path.join(root, 'public', 'elements')
for d in ('', 'fx', 'sc'):
    os.makedirs(os.path.join(out, d), exist_ok=True)
VERSION = 1

def webp(im, path, q=88):
    im.save(path, 'WEBP', quality=q, method=6)

meta = json.load(open(os.path.join(src, '_meta.json')))
items = []
for m in meta:
    im = Image.open(os.path.join(src, m['id'] + '.png')).convert('RGBA')
    webp(im, os.path.join(out, m['id'] + '.webp'))
    items.append({'assetId': 'el-' + m['id'], 'file': m['id'] + '.webp', 'name': m['name'], 'folder': m['folder'], 'tags': m['tags'] + ['gerçekçi'], 'w': im.width, 'h': im.height})

# the showcase's old drawings, redrawn: same id and the same proportions, so every page that
# used them gets the new picture in the same place
REPLACE = {
    'heart': ('heart-puffy', 200, 180, 'Heart sticker'), 'shell': ('shell-scallop', 200, 180, 'Shell'),
    'starfish': ('starfish', 200, 200, 'Starfish'), 'tag': ('tag-kraft-h', 300, 170, 'Gift tag'),
    'fpink': ('flower-pink', 260, 260, 'Pink flower'), 'fpeach': ('flower-peach', 230, 230, 'Peach flower'),
    'flilac': ('flower-lilac', 210, 210, 'Lilac flower'), 'fwhite': ('flower-white', 180, 180, 'White flower'),
    'rose': ('rose-pink', 320, 320, 'Garden rose'), 'roseCream': ('rose-cream', 320, 320, 'Cream rose'),
    'peony': ('peony', 320, 320, 'Peony'), 'daisy': ('pressed-daisy', 260, 260, 'Daisy'),
    'lavender': ('pressed-lavender', 120, 440, 'Lavender'),
    'wrap': ('bouquet-wrap', 520, 560, 'Kraft bouquet wrap'), 'leaves': ('paper-leaves', 700, 640, 'Bouquet leaves'),
    'pressedPink': ('pressed-pink', 220, 300, 'Pressed flower'), 'pressedBlue': ('pressed-blue', 220, 300, 'Pressed flower (blue)'),
}
replace = []
for key, (el, w, h, name) in REPLACE.items():
    im = Image.open(os.path.join(src, el + '.png')).convert('RGBA')
    a = w / h
    W, H = (im.width, round(im.width / a)) if im.width / im.height >= a else (round(im.height * a), im.height)
    can = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    can.paste(im, ((W - im.width) // 2, (H - im.height) // 2), im)
    webp(can, os.path.join(out, 'sc', key + '.webp'))
    replace.append({'assetId': 'sc-' + key, 'file': 'sc/' + key + '.webp', 'name': name, 'folder': 'Stickers', 'tags': ['showcase'], 'w': w, 'h': h})

# fasteners: the parts the page draws, and one picture of each for the inventory
FX = {'staple': (220, 44, 'Zımba teli'), 'clip': (110, 300, 'Ataş'), 'clipGold': (110, 300, 'Altın ataş'), 'brad': (90, 90, 'Raptiye düğme'),
      'pin': (100, 120, 'Toplu iğne'), 'binder': (200, 190, 'Kıskaç'), 'safety': (300, 80, 'Çengelli iğne')}
fasteners, fx = [], []
for key, (w, h, name) in FX.items():
    front = Image.open(os.path.join(fxsrc, key + '-front.png')).convert('RGBA')
    webp(front, os.path.join(out, 'fx', key + '-front.webp'))
    both = front.copy()
    back_p = os.path.join(fxsrc, key + '-back.png')
    has_back = os.path.exists(back_p)
    if has_back:
        back = Image.open(back_p).convert('RGBA')
        webp(back, os.path.join(out, 'fx', key + '-back.webp'))
        both = Image.alpha_composite(back, front)
    webp(both, os.path.join(out, 'fx', key + '.webp'))
    fasteners.append({'key': key, 'back': has_back})
    fx.append({'assetId': 'fx-' + key, 'file': 'fx/' + key + '.webp', 'name': name, 'folder': 'Stickers', 'tags': ['fastener'], 'w': w, 'h': h})

json.dump({'version': VERSION, 'items': items, 'replace': replace, 'fx': fx, 'fasteners': fasteners},
          open(os.path.join(out, 'index.json'), 'w'), ensure_ascii=False, indent=1)
total = sum(os.path.getsize(os.path.join(dp, f)) for dp, _, fs in os.walk(out) for f in fs)
print(len(items), 'elements', len(replace), 'replacements', len(fx), 'fasteners', round(total / 1e6, 2), 'MB')
