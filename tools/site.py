"""Assemble only the public workbench, without scanning user projects."""
import sys, shutil, json
from pathlib import Path
root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "skills/paper2web/scripts"))
from paper2web import shell, prepare, dump, write
site = root / "site"
dest = root / "dist"
vendor = root / "node_modules/pdfjs-dist"
demo = prepare(root / "examples/rain.json")
def source(name):
    return (site/name).read_text(encoding="utf8")
markup = '<style data-studio>'+source("studio.css")+'</style>'+source("studio.html")
js = '<script data-studio>'+source("importer.js").replace("DEMO_JSON",dump(demo))+'</script>'
write(dest/"index.html",shell(None,markup,js))
write(dest/".nojekyll","")
for folder in ("cmaps","standard_fonts","wasm"):
    shutil.copytree(vendor/folder,dest/"pdf"/folder,dirs_exist_ok=True)
for path in ("LICENSE","build/pdf.min.mjs","build/pdf.worker.min.mjs","build/pdf.renderer.min.mjs"):
    shutil.copy2(vendor/path,dest/"pdf"/Path(path).name)
print("Built dist/index.html")
