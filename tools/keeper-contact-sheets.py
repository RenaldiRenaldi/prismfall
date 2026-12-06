"""Make pose strips from real-input keeper.cjs captures; never render new poses."""
from PIL import Image, ImageDraw
from pathlib import Path
import json, math
root = Path('artifacts/keeper-1b')
data = json.loads((root/'motion.json').read_text())
for width, height in [(1024,640),(512,640),(390,844)]:
    take = data[str(width)]
    half_h = max(6.8,min(10.5,14*height/width))
    scale = height/(2*half_h)
    sheet = Image.new('RGB',(1200,780),'#101626')
    draw = ImageDraw.Draw(sheet)
    for row, (kind, count) in enumerate([('idle',4),('walk',6),('jump',12)]):
        for i in range(count):
            s = take[kind][i]
            name = f'{width}-{kind}-{i:02d}' if kind=='jump' else f'{width}-{kind}-{i}'
            im = Image.open(root/(name+'.png'))
            x = width/2+(s['player']['x']-s['camera']['x'])*scale
            y = height/2-(s['player']['y']-s['camera']['y'])*24/math.hypot(24,5.5)*scale
            # Two rows for all jump samples. Keep every foot and the lamp in crop.
            col = i % 6
            top = (row + (i//6 if kind=='jump' else 0))*195
            crop = im.crop((round(x-32),round(y-95),round(x+68),round(y+10)))
            crop = crop.resize((170,178),Image.Resampling.NEAREST)
            sheet.paste(crop,(col*200,top+17))
            draw.text((col*200+3,top+2),f'{width} {kind} {i}',fill='white')
    sheet.save(root/f'poses-{width}.jpg',quality=95)
