// gitpaths: file names from git exactly as they are on disk. Without -z git quotes a name that holds a
// byte outside ASCII ("plik \305\274.md" for plik ż.md), a quote, a backslash or a control character —
// and a quoted name matches no handoff line, no territory and no check file. Every list of paths the
// kit takes from git goes through here.
import { spawnSync } from 'node:child_process';

/**
 * `git <sub> -z <rest…>` in `root`, split on NUL. The -z goes right after the subcommand, where every
 * subcommand reads it as an option (after a tree-ish, ls-tree would take it for a path).
 */
export function gitPaths(root, [sub, ...rest], { input } = {}) {
    const r = spawnSync('git', ['-c', 'core.autocrlf=false', '-c', 'core.quotePath=false', sub, '-z', ...rest], { cwd: root, encoding: 'utf-8', input, maxBuffer: 64 * 1024 * 1024 });
    return (r.stdout ?? '').split('\0').filter(Boolean);
}

/** Changed since `ref` (tracked, renames as a deletion and an addition) plus untracked files — the usual "what changed". */
export const changedAndNew = (root, ref, { deleted = true } = {}) => [...new Set([
    ...gitPaths(root, ['diff', '--name-only', '--no-renames', ...(deleted ? [] : ['--diff-filter=d']), ref]),
    ...gitPaths(root, ['ls-files', '--others', '--exclude-standard']),
])];
