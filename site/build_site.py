#!/usr/bin/env python3
"""Writes the BOHOL news website (site/boholnews/) from web/legal.json, the same text the app shows.

Upload the boholnews folder to the web host so the pages live at https://hanes.beer/boholnews/.
"""
import html
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
LEGAL = json.loads((ROOT / "web/legal.json").read_text(encoding="utf-8"))
C = LEGAL["contact"]
OUT = ROOT / "site/boholnews"
OUT.mkdir(parents=True, exist_ok=True)
e = html.escape

LOGO = ('<svg class="logo" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="9" fill="#0b7c80"/>'
        '<path d="M21.98 17.12Q21.98 19 20.67 20.1Q19.35 21.2 17 21.2H10.02V6.2H16.77Q19.06 6.2 20.35 7.25Q21.64 8.29 21.64 10.09'
        'Q21.64 11.41 20.95 12.29Q20.25 13.17 19.1 13.51Q20.4 13.79 21.19 14.8Q21.98 15.82 21.98 17.12ZM13.67 12.27H16.06Q16.96 12.27 '
        '17.44 11.87Q17.92 11.48 17.92 10.71Q17.92 9.94 17.44 9.53Q16.96 9.13 16.06 9.13H13.67ZM18.29 16.63Q18.29 15.84 17.76 15.39Q17.24 '
        '14.94 16.32 14.94H13.67V18.25H16.36Q17.28 18.25 17.78 17.83Q18.29 17.42 18.29 16.63Z" fill="#fff"/>'
        '<path d="M7 26.2c2-3.4 4-3.4 6 0c2-4.4 4-4.4 6 0c2-3.4 4-3.4 6 0" fill="none" stroke="#ff8a75" stroke-width="2" stroke-linecap="round"/></svg>')

CSS = """
*{box-sizing:border-box}html{-webkit-text-size-adjust:100%}
body{margin:0;font:17px/1.6 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0e2a36;background:#eef3f2}
a{color:#0b7c80}
header{background:#06374a;color:#fff}
.bar{max-width:760px;margin:0 auto;padding:14px 20px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
.brand{display:flex;align-items:center;gap:10px;color:#fff;text-decoration:none;font-weight:800;font-size:20px;margin-right:auto}
.logo{width:36px;height:36px}
nav a{color:#d4e5ea;text-decoration:none;margin-left:14px;font-size:15px}
nav a[aria-current]{color:#fff;font-weight:700}
main{max-width:760px;margin:0 auto;padding:24px 20px 40px}
h1{font-size:34px;line-height:1.15;margin:8px 0 6px;letter-spacing:-.02em}
h2{font-size:21px;margin:28px 0 4px}
.muted{color:#566b74;font-size:15px}
.card{background:#fff;border-radius:18px;padding:6px 20px;margin-top:14px}
.row{display:flex;gap:14px;align-items:center;padding:14px 0;border-bottom:1px solid #dbe4e3;text-decoration:none;color:inherit}
.row:last-child{border-bottom:0}
.row small{display:block;color:#566b74;font-size:14px}
.row b{font-size:18px;overflow-wrap:anywhere}
.row svg{flex:none;width:26px;height:26px;color:#0b7c80}
.hero{background:#06374a;color:#fff;border-radius:22px;padding:28px 24px;margin-top:4px}
.hero h1{color:#fff}.hero p{color:#d4e5ea;margin:8px 0 0}
footer{max-width:760px;margin:0 auto;padding:0 20px 40px;color:#566b74;font-size:15px}
footer .links a{margin-right:14px}
footer a[href^="tel"]{white-space:nowrap}
"""

ICON = {
    "mail": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3.5 6.5 12 13l8.5-6.5"/></svg>',
    "phone": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h3.5l1.6 4.2-2.2 1.4a11 11 0 0 0 6.5 6.5l1.4-2.2L20 15.5V19a1.5 1.5 0 0 1-1.6 1.5A16.5 16.5 0 0 1 3.5 5.6 1.5 1.5 0 0 1 5 4z"/></svg>',
    "fb": '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path fill="#fff" d="M13.4 19.5v-6.1h2.1l.3-2.4h-2.4V9.5c0-.7.2-1.2 1.2-1.2h1.3V6.2a17 17 0 0 0-1.9-.1c-1.9 0-3.1 1.1-3.1 3.2V11H8.8v2.4h2.1v6.1z"/></svg>',
}


def contact_card():
    return (f'<div class="card">'
            f'<a class="row" href="mailto:{e(C["email"])}">{ICON["mail"]}<span><small>Email</small><b>{e(C["email"])}</b></span></a>'
            f'<a class="row" href="tel:{e(C["phoneIntl"])}">{ICON["phone"]}<span><small>Call or text</small><b>{e(C["phone"])}</b></span></a>'
            f'<a class="row" href="{e(C["facebook"])}" rel="noopener">{ICON["fb"]}<span><small>Facebook Page</small><b>{e(C["publisher"])}</b></span></a>'
            f'</div>')


def page(name, title, body, desc):
    nav = "".join(f'<a href="{href}"{" aria-current=\"page\"" if href == name else ""}>{label}</a>'
                  for href, label in [("index.html", "Home"), ("contact.html", "Contact us"),
                                      ("privacy.html", "Privacy"), ("terms.html", "Terms")])
    doc = f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{e(title)}</title><meta name="description" content="{e(desc)}"><meta name="theme-color" content="#06374a">
<style>{CSS}</style></head><body>
<header><div class="bar"><a class="brand" href="index.html">{LOGO}BOHOL news</a><nav>{nav}</nav></div></header>
<main>{body}</main>
<footer><p>{e(C["publisher"])} is run by {e(C["owner"])}, {e(C["place"])}.
Email <a href="mailto:{e(C["email"])}">{e(C["email"])}</a>, call or text <a href="tel:{e(C["phoneIntl"])}">{e(C["phone"])}</a>.</p>
<p class="links"><a href="contact.html">Contact us</a><a href="privacy.html">Privacy Policy</a><a href="terms.html">Terms of Use</a></p></footer>
</body></html>
"""
    (OUT / name).write_text(doc, encoding="utf-8")


def legal(sections):
    return "".join(f"<h2>{e(s['h'])}</h2>" + "".join(f"<p>{e(t)}</p>" for t in s["p"]) for s in sections)


page("index.html", "BOHOL news: local news from across Bohol",
     '<div class="hero"><h1>BOHOL news</h1><p>A free Android app with local news from across Bohol, Philippines: '
     'posts from the BOHOL news Facebook Page and headlines from Bohol news sites, sorted by topic and town. '
     'Every story names and links to its original source.</p></div>'
     '<h2>What the app does</h2><p>Read the latest Bohol news in one place, filter it by topic (health, crime, agriculture, '
     'politics, education, weather and more), choose your town, and get notifications for the topics you pick. '
     'No account is needed and the app collects no personal data. Stories older than three months are removed.</p>'
     '<p>BOHOL news is not run by the Provincial Government of Bohol or any government office.</p>'
     '<h2>Contact us</h2><p>Questions, corrections or story removal requests:</p>' + contact_card(),
     "BOHOL news app: local news from across Bohol, Philippines.")
page("contact.html", "Contact us | BOHOL news",
     f'<h1>Contact us</h1><p>{e(C["publisher"])} is run by {e(C["owner"])}, {e(C["place"])}. '
     'Get in touch for questions about the app, corrections, or story removal requests.</p>' + contact_card() +
     '<h2>Corrections and removal requests</h2><p>If a story is wrong, or you are a publisher and want a story removed, '
     "email or text us with the story's title. We reply within 7 days.</p>",
     "Contact BOHOL news by email or phone.")
page("privacy.html", "Privacy Policy | BOHOL news",
     f'<h1>Privacy Policy</h1><p class="muted">Last updated {e(LEGAL["updated"])}</p>' + legal(LEGAL["privacy"]),
     "BOHOL news privacy policy: the app collects no personal data.")
page("terms.html", "Terms of Use | BOHOL news",
     f'<h1>Terms of Use</h1><p class="muted">Last updated {e(LEGAL["updated"])}</p>' + legal(LEGAL["terms"]),
     "Terms of Use for the BOHOL news app.")
print("wrote", ", ".join(sorted(p.name for p in OUT.glob("*.html"))))
