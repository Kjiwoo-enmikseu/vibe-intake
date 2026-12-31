import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeIdea } from '../skills/vibe-intake/scripts/analyze.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const example = (name) => fs.readFileSync(path.resolve(here, '..', 'examples', name), 'utf8');

const codes = (result) => result.findings.map((f) => f.code);
const finding = (result, code) => result.findings.find((f) => f.code === code);
const fieldValue = (result, key) => result.brief.fields.find((f) => f.key === key)?.value;
const element = (result, key) => result.elements.find((e) => e.key === key);

test('idea-1: a big messy App idea hits scope, dependencies, clone and missing pieces', () => {
  const r = analyzeIdea(example('idea-1.txt'));
  assert.equal(element(r, 'audience').present, true);
  assert.equal(element(r, 'problem').present, true);
  assert.equal(element(r, 'action').present, true);
  assert.equal(element(r, 'scope').present, false);
  assert.equal(element(r, 'success').present, false);
  assert.equal(element(r, 'data').present, false);

  assert.equal(finding(r, 'VI03').severity, 'error');
  assert.equal(finding(r, 'VI10').severity, 'warning');
  assert.match(finding(r, 'VI03').message, /闲鱼/);
  assert.match(finding(r, 'VI03').message, /直播/);
  for (const code of ['VI04', 'VI05', 'VI06', 'VI07', 'VI09', 'VI10']) {
    assert.ok(finding(r, code), `${code} should fire`);
  }
  assert.equal(finding(r, 'VI01'), undefined);
  assert.equal(finding(r, 'VI02'), undefined);
  assert.equal(finding(r, 'VI08'), undefined);

  assert.deepEqual(r.risk.deps.map((d) => d.key), ['payment', 'ai', 'media', 'platform']);
  assert.equal(r.risk.clone, '闲鱼');
  assert.deepEqual(r.counts, { errors: 1, warnings: 5, infos: 1 });

  // errors are listed before warnings and info
  assert.equal(r.findings[0].severity, 'error');
  assert.equal(r.findings[r.findings.length - 1].severity, 'info');
});

test('idea-1: questions are capped, plain-language and ordered by importance', () => {
  const r = analyzeIdea(example('idea-1.txt'));
  assert.ok(r.questions.length > 0 && r.questions.length <= 5);
  assert.deepEqual(r.questions.map((q) => q.id), ['scope', 'success', 'data', 'exclusion', 'deps']);
  for (const q of r.questions) {
    assert.ok(q.text.length > 4);
    assert.ok(q.why.length > 4);
    assert.ok(Array.isArray(q.options) && q.options.length >= 3);
  }
  assert.match(r.questions[0].text, /闲鱼/);
});

test('idea-1: brief fills what was found and marks the rest as 待确认', () => {
  const r = analyzeIdea(example('idea-1.txt'));
  assert.match(fieldValue(r, 'oneLine'), /小区宝妈/);
  assert.equal(fieldValue(r, 'audience'), '给小区宝妈用');
  assert.match(fieldValue(r, 'action'), /支付/);
  assert.match(fieldValue(r, 'firstVersion'), /【待确认/);
  assert.match(fieldValue(r, 'notNow'), /支付\/收款/);
  assert.match(fieldValue(r, 'notNow'), /直播/);
  assert.match(fieldValue(r, 'success'), /【待确认/);
  assert.match(fieldValue(r, 'prepare'), /商户号/);
  assert.match(fieldValue(r, 'prepare'), /开发者账号/);
});

test('idea-2: a one-line vague idea gets the audience question first', () => {
  const r = analyzeIdea(example('idea-2.txt'));
  assert.equal(finding(r, 'VI01').severity, 'error');
  assert.ok(finding(r, 'VI02'));
  assert.ok(finding(r, 'VI04'));
  assert.ok(finding(r, 'VI06'));
  assert.equal(finding(r, 'VI03'), undefined);
  assert.equal(r.questions[0].id, 'audience');
  assert.match(r.questions[0].text, /给谁用/);
});

test('idea-3: a clear, small idea comes back clean and keeps the stated boundaries', () => {
  const r = analyzeIdea(example('idea-3.txt'));
  assert.deepEqual(r.counts, { errors: 0, warnings: 0, infos: 0 });
  assert.equal(element(r, 'scope').present, true);
  assert.match(element(r, 'scope').evidence, /只做这一个动作/);
  assert.equal(element(r, 'success').present, true);
  assert.equal(element(r, 'data').present, true);
  assert.equal(element(r, 'problem').present, true);

  assert.match(fieldValue(r, 'firstVersion'), /只做这一个动作/);
  assert.match(fieldValue(r, 'notNow'), /不做登录、支付和后台/);
  assert.match(fieldValue(r, 'prepare'), /暂时看不出/);
  assert.equal(r.questions.length, 1);
  assert.equal(r.questions[0].id, 'confirm');
});

test('negated clauses do not count as actions, dependencies or scope signals', () => {
  const r = analyzeIdea('想做一个给宝妈用的记账小程序，上传小票自动记账，第一版只做这一个动作，先不做登录、支付和推送，我自己每周用就算成功。');
  const depKeys = r.risk.deps.map((d) => d.key);
  assert.ok(!depKeys.includes('payment'), 'payment is only mentioned as not needed');
  assert.ok(!depKeys.includes('login'));
  assert.ok(!depKeys.includes('notify'));
  assert.ok(depKeys.includes('platform'));
  assert.equal(element(r, 'action').present, true);
  assert.match(element(r, 'action').evidence, /上传/);
  assert.doesNotMatch(element(r, 'action').evidence, /支付/);
  assert.equal(element(r, 'scope').present, true);
});

test('sensitive domains produce a blocking reminder with the right labels', () => {
  const r = analyzeIdea('我想给医院做一个病历录入的小工具，需要患者上传病历和身份证实名，还能人脸识别。第一版先只做录入，不做别的。');
  const f = finding(r, 'VI08');
  assert.ok(f);
  assert.equal(f.severity, 'error');
  assert.match(f.message, /医疗健康/);
  assert.match(f.message, /身份与人脸/);
  assert.match(fieldValue(r, 'prepare'), /暂时看不出|账号|资质/);
  assert.ok(fieldValue(r, 'caution'));
  assert.match(fieldValue(r, 'caution'), /医疗健康/);
});

test('vague words are only an info-level note', () => {
  const r = analyzeIdea('我想做一个好看好用的平台，给店主用，上传图片，第一版只做上传，我自己每周用就算成功，图片我自己整理表格。');
  const f = finding(r, 'VI09');
  assert.ok(f);
  assert.equal(f.severity, 'info');
  assert.ok(f.words.includes('好看'));
  assert.ok(f.words.includes('好用'));
  assert.equal(r.counts.errors, 0);
});

test('a clone target alone is not a scope error, but clone plus scope signals is', () => {
  const small = analyzeIdea('想做一个给店主用的工具，像闲鱼那样，第一版只做发布一条信息，我自己每周用就算成功，资料我手动填。');
  assert.equal(finding(small, 'VI10').severity, 'warning');
  assert.equal(finding(small, 'VI03'), undefined);

  const big = analyzeIdea('想做一个像淘宝一样的平台，所有东西都能买，还能直播，第一版先不做登录。');
  assert.equal(finding(big, 'VI03').severity, 'error');
});

test('empty input is handled without throwing', () => {
  const r = analyzeIdea('');
  assert.equal(r.input.chars, 0);
  assert.ok(finding(r, 'VI01'));
  assert.ok(r.questions.length > 0);
});

test('windows line endings and a BOM do not change the result', () => {
  const base = '想做一个给店主用的记账工具，上传小票自动记账，第一版只做上传，我自己每周用就算成功，表格我自己维护。';
  const a = analyzeIdea(base);
  const b = analyzeIdea(`\uFEFF${base.replace(/，/g, '，\r\n')}`);
  assert.equal(a.counts.errors, b.counts.errors);
  assert.equal(a.counts.warnings, b.counts.warnings);
  assert.ok(element(b, 'audience').present);
});
