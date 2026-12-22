"""Package the static casebook and its font license as a portable HTML file."""
from base64 import b64encode
from pathlib import Path
import re
import sys

dist = Path(__file__).resolve().parent / 'dist'
page = (dist / 'index.html').read_text()
css = (dist / 'reader.css').read_text() + (dist / 'legacy.css').read_text()
casebook = (dist / 'casebook.js').read_text()
script = (dist / 'api/_questions.js').read_text() + (dist / 'api/_inquiry.js').read_text()
script += "\nfunction offlineRegistry(record) { return examineCase(caseFile, record); }\n"
script += (dist / 'investigation.js').read_text() + (dist / 'reader.js').read_text()
script += "\nfunction loadOfflineCasebook() {\n" + casebook + "}\n"
license = (dist / 'assets/garamond-OFL.txt').read_text()
types = {'.webp': 'image/webp', '.woff': 'font/woff', '.svg': 'image/svg+xml', '.png': 'image/png'}

def embed(match):
    path = dist / match[1]
    data = b64encode(path.read_bytes()).decode('ascii')
    return 'data:' + types[path.suffix] + ';base64,' + data

page = re.sub(r'  <link rel="preload".*?\n', '', page)
page = page.replace('<link rel="stylesheet" href="reader.css">', '<style>\n' + css + '\n</style>')
page = page.replace('  <link rel="stylesheet" href="legacy.css">\n', '')
page = page.replace('  <script src="investigation.js" defer></script>\n', '')
page = page.replace('  <script src="reader.js" defer></script>\n', '')
page = page.replace('</body>', '<script>\n' + script + '\n</script>\n</body>')
page = re.sub(r'(assets/[a-zA-Z.-]+)', embed, page)
page = page.replace('</head>', '<!--\n' + license.replace('--','- -') + '\n-->\n</head>')
Path(sys.argv[1]).write_text(page)
