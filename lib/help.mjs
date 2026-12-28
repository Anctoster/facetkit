// `facet <command> --help`: the usage, never the command (field report, December: `facet check --help` started a
// 35-minute run of every check, three times). The text comes from the kit's own sources — the command list at the
// top of bin/facet.mjs and the comment written above each command — so it cannot drift into a second copy.
import fs from 'node:fs';
import path from 'node:path';

const SOURCES = ['bin/facet.mjs', 'bin/ops.mjs', 'bin/setup.mjs'];
const read = (kit, f) => {
    try {
        return fs.readFileSync(path.join(kit, f), 'utf-8');
    } catch {
        return '';
    }
};
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The command list at the top of bin/facet.mjs, one line each. */
function listLines(kit) {
    const out = [];
    for (const l of read(kit, 'bin/facet.mjs').split('\n')) {
        if (l.startsWith('#!')) continue;
        if (!l.startsWith('//')) break;
        if (/^\/\/\s+facet\s/.test(l)) out.push(l.replace(/^\/\/\s{0,3}/, ''));
    }
    return out;
}

/** The comment written right above a command's function in the kit's sources, as plain lines. */
function commentOf(kit, name) {
    // a comment starts its line: "/**" inside a string (a glob) is none
    const re = new RegExp(`(?<=^[ \\t]*)/\\*\\*((?:(?!\\*/)[\\s\\S])*)\\*/\\s*(?:async\\s+)?${escape(name)}\\s*\\(`, 'gm');
    for (const f of SOURCES) {
        const m = re.exec(read(kit, f));
        if (m) return m[1].split('\n').map((l) => l.replace(/^\s*\*\s?/, '').trim()).filter((l, i, a) => l || (i > 0 && i < a.length - 1));
    }
    return [];
}

/**
 * The usage of `facet [command [sub]]`: the lines of the command list that name it, the comment above its function and
 * above its sub-command's, and the sub-commands it has. { known, text }: known is false for a command the kit lacks.
 */
export function usage(kit, { command, sub, commands = [], subs = {} } = {}) {
    const all = listLines(kit);
    if (!command) return { known: true, text: ['facet — commands (facet <command> --help for one):', ...all.map((l) => `  ${l}`)].join('\n') };
    if (commands.length && !commands.includes(command)) return { known: false, text: `facet: unknown command "${command}". Commands: ${commands.join(', ')}` };
    // "facet check …", and the grouped lines: "facet scan · check · assure"
    const named = all.filter((l) => new RegExp(`(facet |· )${escape(command)}(\\s|$)`).test(l));
    const lines = [...new Set(named)].map((l) => `  ${l}`);
    const own = commentOf(kit, command);
    if (own.length) lines.push('', ...own.map((l) => `  ${l}`));
    const children = subs[command] ?? [];
    if (sub && children.includes(sub)) {
        const mine = commentOf(kit, sub);
        lines.push('', `facet ${command} ${sub}:`, ...(mine.length ? mine.map((l) => `  ${l}`) : ['  (no description written; the line above names its options)']));
    } else if (children.length) lines.push('', `sub-commands: ${children.join(', ')} — facet ${command} <sub-command> --help`);
    if (!lines.length) lines.push(`  (no description written for ${command})`);
    return { known: true, text: [`facet ${command}${sub && children.includes(sub) ? ` ${sub}` : ''} — usage only, nothing was run:`, ...lines].join('\n') };
}
