#!/usr/bin/env node
/**
 * Generates docs/sample-report.html from the CLI output on examples/idea-1.txt
 * and docs/clean-report.html from examples/idea-3.txt.
 *   node scripts/build-docs.js
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const cli = path.join(repo, 'skills', 'vibe-intake', 'scripts', 'intake.mjs');
const examples = path.join(repo, 'examples');

function escapeHtml(text) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function runIdea(name) {
  const res = spawnSync(process.execPath, [cli, path.join(examples, name), '--fail-on', 'none'], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  if (res.status !== 0 && res.status !== 1) throw new Error(res.stderr || `exit ${res.status}`);
  return res.stdout.split(repo + path.sep).join('').trimEnd();
}

function page(title, intro, body) {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · vibe-intake</title>
<style>
  :root { --ink:#1a1a1a; --muted:#6a6a6a; --rule:#dcd7ce; --paper:#fbf9f4; --accent:#0d6e6e; }
  body { margin:0; background:var(--paper); color:var(--ink); line-height:1.65;
    font-family: ui-sans-serif, -apple-system, "Segoe UI", "PingFang SC", "Noto Sans CJK SC", sans-serif; }
  main { max-width:48rem; margin:0 auto; padding:4rem 1.5rem 5rem; }
  h1 { font-family: ui-serif, "Songti SC", Georgia, serif; font-size:1.9rem; font-weight:600; margin:0 0 .6rem; }
  p { font-size:.96rem; margin:0 0 1.2rem; }
  a { color:var(--accent); text-decoration:none; border-bottom:1px solid rgba(13,110,110,.35); }
  pre { background:#f3efe6; border-left:2px solid var(--rule); padding:1.1rem 1.2rem; overflow-x:auto; font-size:.82rem; line-height:1.55; }
  code { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
  .muted { color:var(--muted); font-size:.92rem; }
  .note { border-left:2px solid var(--accent); padding:.4rem 1rem; color:var(--muted); font-size:.92rem; margin:1.2rem 0; }
</style>
</head>
<body>
<main>
<a class="muted" href="./">← vibe-intake</a>
<h1>${title}</h1>
${intro}
<pre><code>${escapeHtml(body)}</code></pre>
</main>
</body>
</html>
`;
}

function sampleInput(name) {
  const text = fs.readFileSync(path.join(examples, name), 'utf8').trim();
  return `<p class="muted">输入（<code>examples/${name}</code>）：</p>\n<pre><code>${escapeHtml(text)}</code></pre>`;
}

fs.writeFileSync(
  path.join(repo, 'docs', 'sample-report.html'),
  page(
    '样例：一段杂乱的想法',
    `${sampleInput('idea-1.txt')}\n<p>同一段话，规则检查先指出缺什么、哪里太大，再把要问的问题和一份带 <code>【待确认】</code> 的简报初稿摆出来。它不是结论——只是让接下来的对话有地方落脚。</p>`,
    runIdea('idea-1.txt'),
  ),
);

fs.writeFileSync(
  path.join(repo, 'docs', 'clean-report.html'),
  page(
    '样例：一个已经足够清楚的想法',
    `${sampleInput('idea-3.txt')}\n<p>关键要素都写到了：给谁用、打开做什么、第一版只做和不做什么、怎么算成功、内容从哪来。检查结果 0 错误 0 警告，只剩一个确认问题：哪一条最可能被 AI 猜错。</p>`,
    runIdea('idea-3.txt'),
  ),
);

console.log('wrote docs/sample-report.html and docs/clean-report.html');
