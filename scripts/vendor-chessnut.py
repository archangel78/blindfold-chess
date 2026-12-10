#!/usr/bin/env python3
"""Normalize the pinned Chessnut vectors into the self-contained UI script."""
from argparse import ArgumentParser
import json
from pathlib import Path
import re
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parent.parent
VENDOR = ROOT / 'vendor/chessnut'
VIEW = ROOT / 'public/view.js'
START = '  /* CHESSNUT SOURCE START */'
END = '  /* CHESSNUT SOURCE END */'
TAGS = {'g', 'path', 'circle', 'line', 'ellipse'}
ATTRS = {'d', 'cx', 'cy', 'r', 'rx', 'ry', 'x1', 'x2', 'y1', 'y2',
         'fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
         'stroke-miterlimit', 'display'}
COLORS = {'#FFFFFF': '#fff8eb', '#000000': '#2d2137', '#F2F2F2': '#eadce9'}


def shape(node):
    tag = node.tag.split('}')[-1]
    assert tag in TAGS, tag
    attrs = {key: val for key, val in node.attrib.items() if key not in {'id', 'style'}}
    for declaration in node.get('style', '').split(';'):
        if declaration:
            key, val = declaration.split(':', 1)
            attrs[key.strip()] = val.strip()
    if attrs.get('display') == 'none':
        return ''
    for name, value in attrs.items():
        assert name in ATTRS and not re.search(r'["<&]|url\s*\(', value, re.I), (name, value)
        attrs[name] = COLORS.get(value.upper(), re.sub(r'\s+', ' ', value).strip())
    body = ''.join(shape(child) for child in node)
    pairs = ''.join(f' {name}="{value}"' for name, value in attrs.items())
    return f'<{tag}{pairs}>{body}</{tag}>'


def rendered():
    tuples = []
    for side in 'wb':
        for kind in 'kqrbnp':
            svg = ET.fromstring((VENDOR / f'{side}{kind.upper()}.svg').read_bytes())
            assert svg.get('viewBox') == '0 0 800 800'
            contents = ''.join(shape(node) for node in svg)
            html = f'<symbol id="bim-chessnut-{side}{kind}" viewBox="52 52 696 696"><g fill="#2d2137" stroke="none" stroke-width="1" stroke-linecap="butt" stroke-linejoin="miter">{contents}</g></symbol>'
            tuples.append(json.dumps(html, ensure_ascii=False))
    copyright_line = (VENDOR / 'COPYRIGHT.txt').read_text().strip()
    license_text = (VENDOR / 'LICENSE.txt').read_text().strip('\n')
    assert '*/' not in license_text
    return '\n'.join([
        START,
        '  /* ' + copyright_line + '. Chessnut artwork, modified by Board in Mind.',
        '  https://github.com/LexLuengas/chessnut-pieces/tree/2b8eaf14a31edad7e9deb53b1473e1d4857868a9',
        license_text,
        '  */',
        '  const pieceSymbols=[',
        ',\n'.join('    '+item for item in tuples),
        "  ].join('');",
        END,
    ])


def main():
    p = ArgumentParser()
    p.add_argument('--check', action='store_true')
    a = p.parse_args()
    content = VIEW.read_text()
    start, end = content.index(START), content.index(END) + len(END)
    proposed = content[:start] + rendered() + content[end:]
    if a.check:
        if proposed != content:
            raise SystemExit('Chessnut artwork must be regenerated')
    else:
        VIEW.write_text(proposed)


if __name__ == '__main__':
    main()
