import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from '../skills/vibe-intake/scripts/intake.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const cli = path.join(repo, 'skills', 'vibe-intake', 'scripts', 'intake.mjs');
const example = (name) => path.join(repo, 'examples', name);

function run(args, options = {}) {
  return spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
    ...options,
  });
}

test('file input: a clear idea exits 0 and prints the brief', () => {
  const res = run([example('idea-3.txt')]);
  assert.equal(res.status, 0);
  assert.match(res.stdout, /vibe-intake 0\.1\.2/);
  assert.match(res.stdout, /开工简报（初稿）/);
  assert.match(res.stdout, /第一版只做：第一版只做这一个动作/);
  assert.match(res.stdout, /✓ 0 errors/);
  assert.match(res.stdout, /idea  examples\/idea-3\.txt/);
});

test('file input: a messy idea exits 1 by default and 0 with --fail-on none', () => {
  const strict = run([example('idea-1.txt')]);
  assert.equal(strict.status, 1);
  assert.match(strict.stdout, /VI03/);
  assert.match(strict.stdout, /要问的问题（5 个，一次问完）/);

  const relaxed = run([example('idea-1.txt'), '--fail-on', 'none']);
  assert.equal(relaxed.status, 0);

  const warningsToo = run([example('idea-1.txt'), '--fail-on', 'warning']);
  assert.equal(warningsToo.status, 1);
});

test('--format json prints the full structured result', () => {
  const res = run([example('idea-1.txt'), '--format', 'json']);
  assert.equal(res.status, 1);
  const data = JSON.parse(res.stdout);
  assert.equal(data.tool, 'vibe-intake');
  assert.equal(data.version, '0.1.2');
  assert.equal(data.counts.errors, 1);
  assert.equal(data.elements.length, 6);
  assert.ok(Array.isArray(data.findings));
  assert.equal(data.questions.length, 5);
  assert.ok(Array.isArray(data.brief.fields));
  assert.equal(data.risk.clone, '闲鱼');
});

test('--format markdown prints tables and headings', () => {
  const res = run([example('idea-3.txt'), '-f', 'markdown']);
  assert.equal(res.status, 0);
  assert.match(res.stdout, /^# vibe-intake 0\.1\.2/);
  assert.match(res.stdout, /\| 要素 \| 状态 \| 文中依据 \|/);
  assert.match(res.stdout, /\| 给谁用 \| 有 \|/);
  assert.match(res.stdout, /## 开工简报（初稿）/);
});

test('raw text as an argument works', () => {
  const res = run(['想做一个给宝妈用的记账小程序，上传小票自动记账，第一版只做上传。']);
  assert.equal(res.status, 0);
  assert.match(res.stdout, /给谁用/);
  assert.doesNotMatch(res.stdout, /idea  /);
});

test('stdin input works with -', () => {
  const res = run(['-'], { input: '我想做一个给店主用的 AI 工具，帮大家提高效率。' });
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /idea  stdin/);
  assert.match(res.stdout, /VI06/);
});

test('--max-questions limits the questions', () => {
  const res = run([example('idea-1.txt'), '--json', '--max-questions', '2', '--fail-on', 'none']);
  assert.equal(res.status, 0);
  const data = JSON.parse(res.stdout);
  assert.equal(data.questions.length, 2);
  assert.deepEqual(data.questions.map((q) => q.id), ['scope', 'success']);
});

test('-o writes the report to a file and keeps stdout clean', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibe-intake-'));
  try {
    const out = path.join(dir, 'report.md');
    const res = run([example('idea-3.txt'), '-f', 'markdown', '-o', out]);
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
    assert.match(res.stderr, /已写入/);
    assert.match(fs.readFileSync(out, 'utf8'), /# vibe-intake/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('usage errors exit 2', () => {
  assert.equal(run(['--nope']).status, 2);
  assert.equal(run(['--format', 'xml', example('idea-2.txt')]).status, 2);
  assert.equal(run(['--fail-on', 'fatal', example('idea-2.txt')]).status, 2);
  assert.equal(run(['--max-questions', '99', example('idea-2.txt')]).status, 2);
  assert.equal(run(['does-not-exist.txt']).status, 2);
  assert.equal(run(['nope/idea.txt']).status, 2);
  assert.equal(run([]).status, 2, 'no input and no stdin pipe should fail');
});

test('-h and -V exit 0', () => {
  const help = run(['-h']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /用法/);
  assert.match(help.stdout, /--fail-on/);

  const version = run(['-V']);
  assert.equal(version.status, 0);
  assert.equal(version.stdout.trim(), '0.1.2');
});

test('parseArgs keeps the first error and reports missing --max-questions value', () => {
  const a = parseArgs(['node', 'vibe-intake', '--bogus', '--fail-on', 'none']);
  assert.match(a.error, /未知选项/);
  const b = parseArgs(['node', 'vibe-intake', '--max-questions']);
  assert.match(b.error, /缺少值/);
});
