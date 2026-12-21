"""Website checks: every script parses, every file a page asks for exists, the offline cache lists real files,
and every on-screen string is translated in all 17 languages with its {placeholders} intact.

    python -m unittest discover -s tests -v

The JavaScript checks need Node.js (any version from 18); they are skipped when it is not installed.
"""
import json
import os
import re
import shutil
import subprocess
import unittest

from tests._env import FRONTEND

NODE = shutil.which("node")
PAGES = [f for f in os.listdir(FRONTEND) if f.endswith(".html")]
SCRIPTS = [f for f in os.listdir(FRONTEND) if f.endswith(".js")] + \
    [os.path.join("i18n", f) for f in sorted(os.listdir(os.path.join(FRONTEND, "i18n"))) if f.endswith(".js")]
# product and event names that stay the same in every language
SAME_EVERYWHERE = {"hero.tag", "foot.a", "v.name", "meter.ss", "tour.ss"}

LOAD_I18N = r"""
const fs = require('fs'), vm = require('vm'), path = require('path');
const dir = process.argv[1];
const noop = () => {};
const ctx = { console, setTimeout, addEventListener: noop, dispatchEvent: noop, CustomEvent: function () {},
  location: { search: '' }, navigator: { language: 'en' },
  localStorage: { getItem: () => null, setItem: noop },
  document: { documentElement: { setAttribute: noop, style: {} }, querySelectorAll: () => [], addEventListener: noop,
              readyState: 'complete', body: { classList: { toggle: noop, add: noop, remove: noop } } } };
ctx.window = ctx; vm.createContext(ctx);
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
const files = [...html.matchAll(/src="(i18n[^"?]*\.js)/g)].map((m) => m[1]);
for (const f of files) vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f });
// language packs that i18n-v20.js fetches when a language is chosen
ctx.I18N.set('ja');   // a visitor picks a language, then its pack arrives
const packs = fs.existsSync(path.join(dir, 'i18n')) ? fs.readdirSync(path.join(dir, 'i18n')).filter((f) => f.endsWith('.js')) : [];
for (const f of packs) vm.runInContext(fs.readFileSync(path.join(dir, 'i18n', f), 'utf8'), ctx, { filename: f });
process.stdout.write(JSON.stringify({ files, langs: ctx.I18N.LANGS, D: ctx.I18N.D, after: ctx.I18N.lang }));
"""


def read(name):
    with open(os.path.join(FRONTEND, name), encoding="utf-8") as f:
        return f.read()


def local_refs(html):
    for m in re.finditer(r'(?:src|href)="([^"#]+)"', html):
        ref = m.group(1).split("?")[0]
        if ref and not re.match(r"^(https?:|mailto:|data:|//|javascript:)", ref):
            yield ref


class Files(unittest.TestCase):
    def test_pages_only_ask_for_files_that_exist(self):
        missing = []
        for page in PAGES:
            for ref in local_refs(read(page)):
                if not os.path.exists(os.path.join(FRONTEND, ref.lstrip("/"))):   # "/x" = the site root (404.html uses it)
                    missing.append(f"{page} → {ref}")
        self.assertEqual(missing, [])

    def test_offline_cache_lists_real_files(self):
        sw = read("sw.js")
        shell = re.search(r"SHELL\s*=\s*\[(.*?)\];", sw, re.S)
        self.assertIsNotNone(shell, "sw.js has no SHELL list")
        names = [n.split("?")[0] for n in re.findall(r'"([^"]+)"', shell.group(1))]
        missing = [n for n in names if n not in ("./",) and not os.path.exists(os.path.join(FRONTEND, n))]
        self.assertEqual(missing, [])

    def test_cache_versions_match_the_pages(self):
        """A page and the offline cache must ask for the same ?v= of a file, or visitors get a stale copy."""
        sw = read("sw.js")
        cached = dict(re.findall(r'"([\w.-]+\.(?:js|css))\?v=(\d+)"', sw))
        wrong = []
        for page in ("index.html", "console.html", "signin.html"):
            for name, v in re.findall(r'(?:src|href)="([\w.-]+\.(?:js|css))\?v=(\d+)"', read(page)):
                if name in cached and cached[name] != v:
                    wrong.append(f"{page} asks for {name}?v={v}, sw.js caches v={cached[name]}")
        self.assertEqual(wrong, [])

    def test_every_language_pack_exists(self):
        """i18n-v20.js names a pack for each language it fetches on demand; each one must be in frontend/i18n/."""
        loader = read("i18n-v20.js")
        packs = json.loads(re.search(r"PACKS = (\[[^\]]*\])", loader).group(1))
        missing = [l for l in packs if not os.path.exists(os.path.join(FRONTEND, "i18n", f"v20-{l}.js"))]
        self.assertEqual(missing, [])

    def test_photo_credits_page_is_linked(self):
        self.assertTrue(os.path.exists(os.path.join(FRONTEND, "credits.html")))
        self.assertIn('href="credits.html"', read("index.html"))


@unittest.skipUnless(NODE, "Node.js is not installed")
class Scripts(unittest.TestCase):
    def test_every_script_parses(self):
        bad = []
        for js in SCRIPTS:
            r = subprocess.run([NODE, "--check", os.path.join(FRONTEND, js)], capture_output=True, text=True)
            if r.returncode:
                bad.append(f"{js}: {r.stderr.strip().splitlines()[-1] if r.stderr.strip() else 'error'}")
        self.assertEqual(bad, [])


@unittest.skipUnless(NODE, "Node.js is not installed")
class Translations(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        r = subprocess.run([NODE, "-e", LOAD_I18N, FRONTEND], capture_output=True, text=True)
        if r.returncode:
            raise AssertionError("could not load the translation files:\n" + r.stderr[-2000:])
        data = json.loads(r.stdout)
        cls.langs, cls.D = data["langs"], data["D"]
        cls.en = cls.D["en"]
        cls.after_switch = data["after"]

    def test_a_late_pack_keeps_the_chosen_language(self):
        # a pack that loads after the visitor switched must not flip the page back to the boot language
        self.assertEqual(self.after_switch, "ja")

    def test_seventeen_languages(self):
        self.assertEqual(len(self.langs), 17, sorted(self.langs))

    def test_every_string_in_every_language(self):
        gaps = {}
        for lang in self.langs:
            miss = [k for k in self.en if k not in SAME_EVERYWHERE and k not in self.D.get(lang, {})]
            if miss:
                gaps[lang] = f"{len(miss)} missing, e.g. {miss[:5]}"
        self.assertEqual(gaps, {})

    def test_placeholders_survive_translation(self):
        bad = []
        for lang in self.langs:
            for k, v in self.D.get(lang, {}).items():
                if k in self.en:
                    want = sorted(set(re.findall(r"\{\w+\}", self.en[k])))
                    have = sorted(set(re.findall(r"\{\w+\}", v)))
                    if want != have:
                        bad.append(f"{lang} {k}: {have} ≠ {want}")
        self.assertEqual(bad, [])

    def test_no_empty_strings(self):
        empty = [f"{lang} {k}" for lang in self.langs for k, v in self.D.get(lang, {}).items() if not str(v).strip()]
        self.assertEqual(empty, [])

    def test_pages_use_known_keys(self):
        unknown = []
        for page in PAGES:
            for k in re.findall(r'data-i18n(?:-ph|-aria|-html)?="([^"]+)"', read(page)):
                if k not in self.en:
                    unknown.append(f"{page}: {k}")
        self.assertEqual(unknown, [])


if __name__ == "__main__":
    unittest.main()
