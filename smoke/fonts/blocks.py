"""Makes blocks.ttf, a font for the tests in which every letter is the same solid block, so that where words are can be read
off a picture. It is our own, so no licence comes with it. `pip install fonttools && python3 smoke/fonts/blocks.py`"""
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

LETTERS = [chr(code) for code in range(0x21, 0x7F)]
names = {letter: f"u{ord(letter):04X}" for letter in LETTERS}


def block(wide=0):
    pen = TTGlyphPen(None)
    if wide:
        pen.moveTo((50, 0)), pen.lineTo((50, 700)), pen.lineTo((wide - 50, 700)), pen.lineTo((wide - 50, 0))
        pen.closePath()
    return pen.glyph()


order = [".notdef", "space", *names.values()]
font = FontBuilder(1000, isTTF=True)
font.setupGlyphOrder(order)
font.setupCharacterMap({0x20: "space", **{ord(letter): name for letter, name in names.items()}})
font.setupGlyf({name: block(0 if name == "space" else 600) for name in order})
font.setupHorizontalMetrics({name: (600, 0 if name == "space" else 50) for name in order})
font.setupHorizontalHeader(ascent=800, descent=-200)
font.setupNameTable({"familyName": "Blocks", "styleName": "Regular"})
font.setupOS2(sTypoAscender=800, sTypoDescender=-200, usWinAscent=800, usWinDescent=200)
font.setupPost()
font.setupHead(unitsPerEm=1000, created=0, modified=0)
font.save(__file__.replace(".py", ".ttf"))
