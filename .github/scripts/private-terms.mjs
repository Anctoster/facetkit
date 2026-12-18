// Private terms: this repository is public, and the projects FacetKit is used on are not. A list of words that
// must not appear here — client and site names, people, addresses — lives outside the repository (the secret
// PRIVATE_TERMS in CI, or a file named by FACET_PRIVATE_TERMS_FILE on your machine), one term per line.
// The check reads the lines a change adds, the names of the files it touches, the pull request's title and body
// and the commit messages, and fails on any term. It never prints a term — the log of a public repository is
// public too — only where it is and the term's number in the list.
//
//   node .github/scripts/private-terms.mjs <base-ref>        (a pull request: what it adds since base)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

export function termsFrom(text) {
    return String(text ?? '').split(/\r?\n/).map((t) => t.trim()).filter((t) => t && !t.startsWith('#'));
}

/** Where a term appears: [{ where, term: <its number, 1-based> }]. Case and Unicode form do not matter. */
export function findTerms(sources, terms) {
    const fold = (s) => String(s).normalize('NFC').toLocaleLowerCase('pl');
    const wanted = terms.map((t, i) => ({ n: i + 1, t: fold(t) }));
    const out = [];
    for (const { where, text } of sources) {
        const lines = String(text ?? '').split('\n');
        lines.forEach((line, i) => {
            const l = fold(line);
            for (const w of wanted) if (l.includes(w.t)) out.push({ where: lines.length > 1 ? `${where}:${i + 1}` : where, term: w.n });
        });
    }
    return out;
}

/** What a change adds since `base`: its added lines by file, the names of its files, its commit messages. */
export function changeSources(base, cwd = process.cwd()) {
    const git = (...a) => spawnSync('git', ['-c', 'core.quotePath=false', ...a], { cwd, encoding: 'utf-8', maxBuffer: 256 * 1024 * 1024 }).stdout ?? '';
    const sources = [];
    let file = null;
    let n = 0;
    for (const line of git('diff', '--no-renames', '-U0', `${base}...HEAD`).split('\n')) {
        if (line.startsWith('+++ ')) { file = line.slice(4).replace(/^b\//, ''); continue; }
        const hunk = /^@@ -\d+(?:,\d+)? \+(\d+)/.exec(line);
        if (hunk) { n = Number(hunk[1]); continue; }
        if (file && line.startsWith('+')) sources.push({ where: `${file}:${n++}`, text: line.slice(1) });
    }
    for (const f of git('diff', '-z', '--name-only', '--no-renames', `${base}...HEAD`).split('\0').filter(Boolean)) sources.push({ where: `file name ${f}`, text: f });
    git('log', '--format=%h%x00%B%x01', `${base}..HEAD`).split('\x01').map((c) => c.trim()).filter(Boolean).forEach((c) => {
        const [sha, msg] = c.split('\0');
        sources.push({ where: `commit ${sha}`, text: msg });
    });
    return sources;
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
    const file = process.env.FACET_PRIVATE_TERMS_FILE;
    const terms = termsFrom(process.env.PRIVATE_TERMS ?? (file && fs.existsSync(file) ? fs.readFileSync(file, 'utf-8') : ''));
    if (!terms.length) {
        console.log('private terms: no list (secret PRIVATE_TERMS not set, or not available to this pull request) — nothing checked');
        process.exit(0);
    }
    const base = process.argv[2] ?? 'origin/main';
    const sources = [...changeSources(base), { where: 'pull request title', text: process.env.PR_TITLE ?? '' }, { where: 'pull request body', text: process.env.PR_BODY ?? '' }];
    const found = findTerms(sources, terms);
    if (!found.length) {
        console.log(`private terms: none of ${terms.length} found in ${sources.length} line(s), names and messages`);
        process.exit(0);
    }
    for (const f of found) console.log(`::error::${f.where} holds private term #${f.term} — this repository is public: write "a real project" or a made-up name instead`);
    process.exit(1);
}
