#!/usr/bin/env node
// Fill in missing translations (English, Japanese, Spanish) for everything in
// content/, from the Chinese source. Runs automatically in GitHub Actions
// whenever content changes (.github/workflows/translate.yml), or by hand:
//
//   npm run translate              only empty fields
//   npm run translate -- --force   redo every unreviewed translation
//   npm run translate -- --dry     just list what's missing
//   npm run translate -- --adopt   take the existing translations as up to
//                                  date (record their source, translate
//                                  nothing): for translations written by hand
//
// A language marked "已校對" (reviewed: true) in the CMS is never touched.
//
// Changing the Chinese re-translates: content/.translation-sources.json
// remembers which version of the Chinese each machine translation was made
// from (a short hash per entry, language and field). When the Chinese no
// longer matches, the unreviewed translation is redone. A field with no
// record yet is treated as stale too. Reviewed languages are left alone but
// listed in the log when their Chinese has changed, so you know to re-check.
//
// It also remembers a hash of the text it wrote ("…:out"). If an unreviewed
// translation no longer matches that, something replaced it, usually a save
// from a Keystatic tab opened before the last machine translation, which
// writes the old text back. That field is translated again. Edit a
// translation by hand? Tick 已校對 so it is kept.
// The site only ever reads the saved text, so layout is unaffected.
//
// Engine: M2M100 (418M, MIT licence), an open model that runs locally through
// transformers.js. No API key, no cost. The first run downloads the model
// (a few hundred MB) into node_modules/.cache. To try another engine, replace
// translateText() below; TRANSLATE_MODEL overrides the model id.

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as yaml from "js-yaml";

const LANGS = ["en", "ja", "es"];
const MODEL = process.env.TRANSLATE_MODEL || "Xenova/m2m100_418M";
const args = new Set(process.argv.slice(2));
const DRY = args.has("--dry");
const FORCE = args.has("--force");
const ADOPT = args.has("--adopt");
const root = path.resolve(import.meta.dirname, "..", "content");

// which Chinese each translation was made from
const sourcesPath = path.join(root, ".translation-sources.json");
const sources = fs.existsSync(sourcesPath) ? JSON.parse(fs.readFileSync(sourcesPath, "utf8")) : {};
const seen = new Set();
const hash = (s) => crypto.createHash("sha1").update(String(s).trim()).digest("hex").slice(0, 12);

let pipe;
async function model() {
  if (!pipe) {
    console.log(`Loading ${MODEL}…`);
    const { pipeline } = await import("@huggingface/transformers");
    pipe = await pipeline("translation", MODEL, { dtype: "q8" });
  }
  return pipe;
}

const CJK = /[㐀-鿿]/;
const LETTER = /\p{L}/u;

// A model like this one, given a long run of text, tends to get stuck and
// repeat a phrase until it runs out of room ("line line line…"). So text is
// cut into sentences, each sentence gets a token budget in proportion to its
// length, repetition is penalised, and an output that still loops is retried
// more strictly and finally has the loop collapsed.
const LOOP = /(\S.{0,40}?)(?:[\s,、，.。]*\1){2,}/su;
const looks_stuck = (src, out) => LOOP.test(out) || out.length > src.length * 8 + 40;

async function translateSentence(text, from, lang) {
  const p = await model();
  const budget = Math.min(400, Math.ceil(text.length * (from === "zh" ? 3 : 1.6)) + 16);
  for (const opts of [
    { repetition_penalty: 1.2, no_repeat_ngram_size: 4 },
    { repetition_penalty: 1.5, no_repeat_ngram_size: 3, num_beams: 2 },
  ]) {
    const [r] = await p(text, { src_lang: from, tgt_lang: lang, max_new_tokens: budget, ...opts });
    const out = r.translation_text.trim();
    if (!looks_stuck(text, out)) return out;
  }
  const [r] = await p(text, { src_lang: from, tgt_lang: lang, max_new_tokens: budget, repetition_penalty: 1.5, no_repeat_ngram_size: 3 });
  let out = r.translation_text.trim();
  while (LOOP.test(out)) out = out.replace(LOOP, "$1");
  return out;
}

// Sentences (and bullet lines) of one paragraph.
const sentences = (para) =>
  para
    .split(/(?<=[。！？!?；;])\s*|(?<=[.](?=\s))\s+|\s{2,}|\s*\n\s*|\s+(?=[\u{1F300}-\u{1FAFF}☀-➿])/u)
    .map((x) => x.trim())
    .filter(Boolean);

/**
 * Translate one piece of text (Chinese, possibly mixed with English) into
 * `lang`. Chinese sentences go from Chinese; English-only sentences go from
 * English, and stay as they are for English. When the text is written in
 * both languages (English-only sentences making up 40% or more of it, a
 * Chinese character counting as 2.5 letters: the author's own English
 * version), English gets just that English,
 * and the other languages are translated from just the Chinese, so nothing
 * appears twice.
 */
async function translateText(text, lang) {
  // blank lines, and runs of spaces in pasted text, are paragraph breaks
  const paras = text
    .split(/\n\s*\n|[ \t\u3000]{2,}/)
    .map((p) => sentences(p))
    .filter((p) => p.length);
  const all = paras.flat();
  // how much text, with a Chinese character worth about 2.5 Latin letters
  const weight = (xs) => xs.reduce((n, x) => n + x.replace(/\s/g, "").replace(/[\u3400-\u9fff]/g, "xx.").length, 0);
  const latinOnly = all.filter((x) => LETTER.test(x) && !CJK.test(x));
  const withCjk = all.filter((x) => CJK.test(x));
  // a real second version: English-only sentences carrying a good share of the text
  const bilingual = withCjk.length > 0 && latinOnly.length > 0 && weight(latinOnly) >= 0.4 * weight(all);

  const out = [];
  for (const para of paras) {
    const done = [];
    for (const s of para) {
      const cjk = CJK.test(s);
      if (bilingual) {
        if (lang === "en" ? cjk : !cjk) continue; // the other language's copy
        if (!LETTER.test(s)) continue; // separators such as "-"
      }
      if (cjk) done.push(await translateSentence(s, "zh", lang));
      else if (LETTER.test(s) && lang !== "en") done.push(await translateSentence(s, "en", lang));
      else done.push(s);
    }
    if (done.length) out.push(done.join(lang === "ja" ? "" : " "));
  }
  return out.join("\n\n");
}

/** Latin-only text (names like "Click Rush") is kept as is. */
const needsTranslation = (s) => /[\u3400-\u9fff]/.test(s);

// Markdoc → plain paragraphs (translated bodies are stored as plain text).
const plain = (md) =>
  md
    .replace(/\{%[^%]*%\}/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/\\$/gm, "")
    .replace(/[*_`#>]/g, "")
    .trim();

/** Translate `fields` of one entry in place. Returns how many languages changed. */
async function fillEntry(name, data, source) {
  data.i18n ??= {};
  const todo = {};
  for (const lang of LANGS) {
    const t = (data.i18n[lang] ??= {});
    for (const k of Object.keys(source)) if (source[k]) seen.add(`${name}:${lang}:${k}`).add(`${name}:${lang}:${k}:out`);
    const out = (k) => sources[`${name}:${lang}:${k}:out`];
    const stale = (k) =>
      sources[`${name}:${lang}:${k}`] !== hash(source[k]) || (t[k] != null && out(k) != null && out(k) !== hash(t[k]));
    if (t.reviewed) {
      const changedSrc = Object.keys(source).filter((k) => source[k] && t[k] && sources[`${name}:${lang}:${k}`] && stale(k));
      if (changedSrc.length) console.log(`${name}: ${lang} is marked reviewed, but its Chinese changed (${changedSrc.join(", ")}). Re-check it in /keystatic.`);
      continue;
    }
    if (ADOPT) {
      for (const k of Object.keys(source)) {
        if (!source[k] || !t[k]) continue;
        sources[`${name}:${lang}:${k}`] ??= hash(source[k]);
        sources[`${name}:${lang}:${k}:out`] = hash(t[k]);
      }
      continue;
    }
    const missing = Object.keys(source).filter((k) => source[k] && (FORCE || !t[k] || stale(k)));
    if (missing.length) todo[lang] = missing;
  }
  const langs = Object.keys(todo);
  if (!langs.length) return 0;
  console.log(`${name}: ${langs.map((l) => `${l} (${todo[l].join(", ")})`).join("; ")}`);
  if (DRY) return 0;
  for (const lang of langs) {
    for (const k of todo[lang]) {
      const src = String(source[k]);
      data.i18n[lang][k] = needsTranslation(src) ? await translateText(src, lang) : src;
      sources[`${name}:${lang}:${k}`] = hash(src);
      sources[`${name}:${lang}:${k}:out`] = hash(data.i18n[lang][k]);
    }
    data.i18n[lang].reviewed = false;
  }
  return langs.length;
}

const dump = (data) => yaml.dump(data, { lineWidth: -1, noRefs: true });
let changed = 0;

// profile
const profilePath = path.join(root, "profile.yaml");
if (fs.existsSync(profilePath)) {
  const data = yaml.load(fs.readFileSync(profilePath, "utf8")) ?? {};
  const n = await fillEntry("profile", data, { title: data.title, tagline: data.tagline });
  if (n) fs.writeFileSync(profilePath, dump(data));
  changed += n;
}

// works
const worksDir = path.join(root, "works");
for (const file of fs.readdirSync(worksDir).filter((f) => f.endsWith(".mdoc")).sort()) {
  const full = path.join(worksDir, file);
  const m = fs.readFileSync(full, "utf8").match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!m) continue;
  const data = yaml.load(m[1]) ?? {};
  const n = await fillEntry(file, data, {
    title: data.title,
    summary: data.summary,
    role: data.role,
    body: plain(m[2]),
  });
  if (n) fs.writeFileSync(full, `---\n${dump(data)}---\n${m[2]}`);
  changed += n;
}

// remember the sources; forget entries that no longer exist
if (!DRY) {
  if (ADOPT) console.log("Adopted the existing translations as up to date.");
  const kept = Object.fromEntries(Object.entries(sources).filter(([k]) => seen.has(k)).sort(([a], [b]) => a.localeCompare(b)));
  const next = JSON.stringify(kept, null, 2) + "\n";
  if (!fs.existsSync(sourcesPath) || fs.readFileSync(sourcesPath, "utf8") !== next) fs.writeFileSync(sourcesPath, next);
}

console.log(DRY ? "Dry run: nothing written." : changed ? `Done: ${changed} translation(s) written. Review them in /keystatic.` : "Everything is already translated.");
