"""Cuts the letters of src/museum/i18n/fonts out of the families in github.com/google/fonts (folder ofl), one script each, with all joining rules kept.
   python -I -X utf8 scripts/fonts/cut.py <folder with the families, one folder each> src/museum/i18n/fonts [name of one file]
Needs fonttools and brotli. The older files for Devanagari and Bengali were cut the same way."""
import io, os, sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

JOIN = '200C-200D,25CC,20B9'
RANGE = {
    'deva': '0900-097F,1CD0-1CF9,A8E0-A8FF', 'gujr': '0964-0965,0A80-0AFF', 'guru': '0964-0965,0A00-0A7F,262C', 'knda': '0964-0965,0C80-0CFF', 'mlym': '0964-0965,0D00-0D7F',
    'orya': '0964-0965,0B00-0B7F', 'taml': '0964-0965,0B80-0BFF', 'telu': '0964-0965,0C00-0C7F', 'mtei': 'AAE0-AAFF,ABC0-ABFF', 'olck': '1C50-1C7F', 'arab': '0600-06FF,200E-200F',
}
# file, family's folder and file, script, axes (a pair stays variable)
CUTS = [
    ('tiro-devanagari-marathi-400', 'tirodevanagarimarathi/TiroDevanagariMarathi-Regular.ttf', 'deva', None),
    ('tiro-devanagari-sanskrit-400', 'tirodevanagarisanskrit/TiroDevanagariSanskrit-Regular.ttf', 'deva', None),
    ('noto-serif-gujarati-400', 'notoserifgujarati/NotoSerifGujarati[wght].ttf', 'gujr', {'wght': 400}),
    ('anek-gujarati', 'anekgujarati/AnekGujarati[wdth,wght].ttf', 'gujr', {'wdth': 100, 'wght': (400, 600)}),
    ('tiro-gurmukhi-400', 'tirogurmukhi/TiroGurmukhi-Regular.ttf', 'guru', None),
    ('mukta-mahee-400', 'muktamahee/MuktaMahee-Regular.ttf', 'guru', None),
    ('mukta-mahee-500', 'muktamahee/MuktaMahee-Medium.ttf', 'guru', None),
    ('tiro-kannada-400', 'tirokannada/TiroKannada-Regular.ttf', 'knda', None),
    ('anek-kannada', 'anekkannada/AnekKannada[wdth,wght].ttf', 'knda', {'wdth': 100, 'wght': (400, 600)}),
    ('noto-serif-malayalam-400', 'notoserifmalayalam/NotoSerifMalayalam[wght].ttf', 'mlym', {'wght': 400}),
    ('anek-malayalam', 'anekmalayalam/AnekMalayalam[wdth,wght].ttf', 'mlym', {'wdth': 100, 'wght': (400, 600)}),
    ('noto-serif-oriya-400', 'notoseriforiya/NotoSerifOriya[wght].ttf', 'orya', {'wght': 400}),
    ('anek-odia', 'anekodia/AnekOdia[wdth,wght].ttf', 'orya', {'wdth': 100, 'wght': (400, 600)}),
    ('tiro-tamil-400', 'tirotamil/TiroTamil-Regular.ttf', 'taml', None),
    ('mukta-malar-400', 'muktamalar/MuktaMalar-Regular.ttf', 'taml', None),
    ('mukta-malar-500', 'muktamalar/MuktaMalar-Medium.ttf', 'taml', None),
    ('tiro-telugu-400', 'tirotelugu/TiroTelugu-Regular.ttf', 'telu', None),
    ('anek-telugu', 'anektelugu/AnekTelugu[wdth,wght].ttf', 'telu', {'wdth': 100, 'wght': (400, 600)}),
    ('noto-sans-meetei-mayek', 'notosansmeeteimayek/NotoSansMeeteiMayek[wght].ttf', 'mtei', {'wght': (400, 600)}),
    ('noto-sans-ol-chiki', 'notosansolchiki/NotoSansOlChiki[wght].ttf', 'olck', {'wght': (400, 600)}),
    ('noto-nastaliq-urdu-400', 'notonastaliqurdu/NotoNastaliqUrdu[wght].ttf', 'arab', {'wght': 400}),
    ('noto-naskh-arabic', 'notonaskharabic/NotoNaskhArabic[wght].ttf', 'arab', {'wght': (400, 600)}),
    ('sindhi-heads-400', 'lateef/Lateef-Regular.ttf', 'arab', None),
]
# 'Lateef' is a reserved name: whatever is cut from it has to be called something else
RENAMED = {'sindhi-heads-400': 'Stone Sindhi Heads'}

def cut(source, ranges, axes, to, called=None):
    font = TTFont(source)
    if axes:
        instancer.instantiateVariableFont(font, axes, inplace=True)
        kept = io.BytesIO()
        font.save(kept)
        font = TTFont(kept)
    o = subset.Options()
    o.layout_features, o.layout_scripts, o.flavor, o.hinting, o.notdef_outline, o.name_IDs = ['*'], ['*'], 'woff2', False, True, ['*']
    s = subset.Subsetter(o)
    s.populate(unicodes=subset.parse_unicodes(ranges))
    s.subset(font)
    if called:
        for r in font['name'].names:
            if r.nameID in (1, 3, 4, 6, 16):
                r.string = called.replace(' ', '') if r.nameID == 6 else called
    subset.save_font(font, to, o)

if __name__ == '__main__':
    families, out = sys.argv[1:3]
    for name, source, script, axes in CUTS:
        if len(sys.argv) > 3 and name != sys.argv[3]:
            continue
        to = os.path.join(out, name + '.woff2')
        cut(os.path.join(families, source), RANGE[script] + ',' + JOIN, axes, to, RENAMED.get(name))
        print(f'{os.path.getsize(to) / 1000:6.1f} kB  {name}')
