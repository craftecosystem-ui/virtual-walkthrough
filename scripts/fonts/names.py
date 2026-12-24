"""Makes src/museum/i18n/fonts/names-500.woff2: the names of all languages in themselves (src/museum/i18n/languages.ts) and no other letter, one small file for the menu, out of the reading faces.
   python -I -X utf8 scripts/fonts/names.py <folder with the families, one folder each> src/museum/i18n
To be run again when a name changes or a language comes."""
import os, re, sys, tempfile
from fontTools import merge, subset
from fontTools.ttLib import TTFont
from fontTools.ttLib.scaleUpem import scale_upem
from fontTools.varLib import instancer

FACE = {
    'Deva': 'mukta/Mukta-Medium.ttf', 'Beng': 'hindsiliguri/HindSiliguri-Medium.ttf', 'Gujr': 'anekgujarati/AnekGujarati[wdth,wght].ttf', 'Guru': 'muktamahee/MuktaMahee-Medium.ttf', 'Knda': 'anekkannada/AnekKannada[wdth,wght].ttf',
    'Mlym': 'anekmalayalam/AnekMalayalam[wdth,wght].ttf', 'Orya': 'anekodia/AnekOdia[wdth,wght].ttf', 'Taml': 'muktamalar/MuktaMalar-Medium.ttf', 'Telu': 'anektelugu/AnekTelugu[wdth,wght].ttf',
    'Mtei': 'notosansmeeteimayek/NotoSansMeeteiMayek[wght].ttf', 'Olck': 'notosansolchiki/NotoSansOlChiki[wght].ttf', 'Arab': 'notonaskharabic/NotoNaskhArabic[wght].ttf',
}
families, i18n = sys.argv[1:3]
names = {}
for line in open(os.path.join(i18n, 'languages.ts'), encoding='utf8'):
    m = re.search(r"native: '([^']+)'.*script: '(\w+)'", line)
    if m and m[2] in FACE:
        names[m[2]] = names.get(m[2], '') + m[1].replace('’', '')
with tempfile.TemporaryDirectory() as d:
    parts = []
    for script, text in names.items():
        font = TTFont(os.path.join(families, FACE[script]))
        if 'fvar' in font:
            instancer.instantiateVariableFont(font, {a.axisTag: 500 if a.axisTag == 'wght' else 100 for a in font['fvar'].axes}, inplace=True)
        o = subset.Options()
        o.hinting, o.notdef_outline, o.drop_tables = False, True, o.drop_tables + ['STAT', 'gasp', 'DSIG', 'MVAR', 'HVAR', 'avar', 'meta', 'vhea', 'vmtx', 'prep', 'BASE']
        s = subset.Subsetter(o)
        s.populate(text=text)
        parts.append(os.path.join(d, script + '.ttf'))
        font.save(parts[-1])
        font = TTFont(parts[-1])
        s.subset(font)
        scale_upem(font, 1000)
        font.save(parts[-1])
    whole = merge.Merger().merge(parts)
    for r in whole['name'].names:
        if r.nameID in (1, 3, 4, 6, 16):
            r.string = 'StoneNames' if r.nameID == 6 else 'Stone Names'
    whole.flavor = 'woff2'
    to = os.path.join(i18n, 'fonts', 'names-500.woff2')
    whole.save(to)
print(f'{os.path.getsize(to) / 1000:.1f} kB, {len(names)} scripts')
