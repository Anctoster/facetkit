// Plan 3.2: external scanners' SARIF reports as evidence of a kind; a kind the policy requires needs a fresh report.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { kindOf, readSarif, requiredScanRules } from '../lib/sarif.mjs';
import { gitInit, tmp, write } from './helpers.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'facet.mjs');
const sarif = (tool, results, rules = []) => JSON.stringify({ version: '2.1.0', runs: [{ tool: { driver: { name: tool, rules } }, results }] });
const leak = { ruleId: 'aws-access-token', level: 'error', message: { text: 'AWS key' }, locations: [{ physicalLocation: { artifactLocation: { uri: 'src/a.mjs' }, region: { startLine: 3 } } }] };

test('a SARIF 2.1 log reads into findings; a level comes from the rule when the result has none; anything else is refused', () => {
    const r = readSarif(sarif('gitleaks', [leak, { ruleId: 'generic', message: { text: 'x' } }], [{ id: 'generic', defaultConfiguration: { level: 'note' } }]));
    assert.deepEqual(r.tools, ['gitleaks']);
    assert.deepEqual(r.findings.map((f) => [f.rule, f.level, f.where]), [['aws-access-token', 'error', 'src/a.mjs:3'], ['generic', 'note', '']]);
    assert.throws(() => readSarif('{"version":"2.0.0","runs":[]}'), /not a SARIF 2\.1 log/);
    assert.throws(() => readSarif('nope'), /not JSON/);
});

test('the kind is named, or told by the tool; required kinds become rules', () => {
    assert.equal(kindOf(['gitleaks']), 'secrets');
    assert.equal(kindOf(['osv-scanner']), 'dependencies');
    assert.equal(kindOf(['acme-scan']), null);
    assert.equal(kindOf(['acme-scan'], { map: { 'acme-scan': 'code' } }), 'code');
    assert.deepEqual(requiredScanRules(['secrets']).map((r) => [r.id, r.evidence[0]]), [['scan-secrets', 'scan:secrets']]);
});

test('cli: a required kind without a report is not met; a blocking finding fails it; a clean report passes it', () => {
    const root = tmp();
    write(root, 'facet.json', JSON.stringify({ journal: '.facet/journal', govern: { scan: { required: ['secrets'] } } }));
    write(root, 'facet.items.json', '{}');
    write(root, 'src/a.mjs', 'export const a = 1;\n');
    write(root, '.gitignore', '.facet/\n.work/\nreports/\n');
    gitInit(root);
    const f = (...a) => spawnSync(process.execPath, [CLI, ...a], { cwd: root, encoding: 'utf-8', env: { ...process.env, FACET_WRITER: 'ann' } });
    f('flow', 'open', 'A', '--route', '', '--force');
    const rule = () => f('assure', '--item', 'A').stdout.split('\n').find((l) => l.includes('scan-secrets'));
    assert.match(rule(), /✗ L1 scan-secrets +no evidence/);
    write(root, 'reports/leak.sarif', sarif('gitleaks', [leak]));
    const bad = f('scan', '--import', 'reports/leak.sarif');
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /✗ scan:secrets — gitleaks: 1 finding\(s\), 1 blocking\n {2}error +aws-access-token +src\/a\.mjs:3/);
    assert.match(rule(), /✗ L1 scan-secrets/);
    write(root, 'reports/clean.sarif', sarif('gitleaks', []));
    assert.equal(f('scan', '--import', 'reports/clean.sarif').status, 0);
    assert.match(rule(), /✓ L1 scan-secrets/);
    write(root, 'reports/odd.sarif', sarif('acme-scan', []));
    assert.match(f('scan', '--import', 'reports/odd.sarif').stderr, /say which kind this report stands for/);
    write(root, 'reports/odd.json', '{"findings": []}');
    assert.match(f('scan', '--import', 'reports/odd.json', '--kind', 'secrets').stderr, /not a SARIF 2\.1 log/);
});
