#!/usr/bin/env python3
"""Bundles the React app (web/app.jsx) with esbuild, injects data/seed.json and writes the outputs.

  dist/artifact.html                           fragment for hosted preview
  web/index.html                               full page for any web host
  android/app/src/main/assets/www/index.html   page bundled in the APK
  backend/data/seed.json                       starting reports for the database

Run `npm ci` once first, so node_modules holds React and esbuild.
"""
import json
import pathlib
import shutil
import subprocess
import tempfile

ROOT = pathlib.Path(__file__).parent
seed = json.loads((ROOT / "data/seed.json").read_text(encoding="utf-8"))
# "<" is escaped so report text can never close the script tag.
payload = json.dumps(seed, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")

if not (ROOT / "node_modules/esbuild").exists():
    raise SystemExit("esbuild is missing. Run `npm ci` in this folder first.")
# esbuild's JavaScript API works the same on Windows and Linux. (On Linux, npm replaces
# node_modules/esbuild/bin/esbuild with a native program, so it can't be run with node.)
BUNDLE_JS = """
const [entry, out] = process.argv.slice(1);
require("esbuild").buildSync({
  entryPoints: [entry], outfile: out, bundle: true, minify: true, format: "iife",
  target: "es2017", jsx: "automatic", define: {"process.env.NODE_ENV": '"production"'}, logLevel: "warning",
});
"""
with tempfile.TemporaryDirectory() as temp_dir:
    bundle_path = pathlib.Path(temp_dir) / "app.js"
    subprocess.run(["node", "-e", BUNDLE_JS, str(ROOT / "web/app.jsx"), str(bundle_path)], cwd=ROOT, check=True)
    # "</script" inside the bundle would end the inline script early.
    bundle = bundle_path.read_text(encoding="utf-8").replace("</script", "<\\/script")

page = (ROOT / "web/app.html").read_text(encoding="utf-8")
# str.replace, not re.sub, so backslashes in the bundle stay as they are.
page = page.replace("/*SEED*/", payload).replace("/*REACT_APP*/", bundle)
assert "/*SEED*/" not in page and "/*REACT_APP*/" not in page

full = (
    '<!doctype html>\n<html lang="en"><head><meta charset="utf-8">'
    '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">'
    '<meta name="theme-color" content="#06374a">\n'
    + page.replace("<style>", "</head><body>\n<style>", 1)
    + "\n</body></html>\n"
)
# Keep the <title>, meta, links and first stylesheet valid inside the document.
full = full.replace("</head><body>\n<style>", "<style>", 1).replace("</style>\n", "</style>\n</head><body>\n", 1)

(ROOT / "dist").mkdir(exist_ok=True)
(ROOT / "dist/artifact.html").write_text(page, encoding="utf-8")
(ROOT / "web/index.html").write_text(full, encoding="utf-8")
assets = ROOT / "android/app/src/main/assets/www"
assets.mkdir(parents=True, exist_ok=True)
(assets / "index.html").write_text(full, encoding="utf-8")
(ROOT / "backend/data").mkdir(parents=True, exist_ok=True)
shutil.copy(ROOT / "data/seed.json", ROOT / "backend/data/seed.json")
print("built", len(seed["items"]), "reports,", len(seed["tips"]), "guides,", len(bundle) // 1024, "KB of app code")
