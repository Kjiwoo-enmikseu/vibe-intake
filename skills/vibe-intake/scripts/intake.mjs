#!/usr/bin/env node
/**
 * vibe-intake — read a fuzzy idea, show what is missing, ask the few
 * questions that matter, and print a first-draft brief.
 *
 *   node scripts/intake.mjs idea.txt
 *   cat idea.txt | node scripts/intake.mjs -
 *   node scripts/intake.mjs "我想做一个……"
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeIdea, SEVERITY_ORDER, VERSION } from './analyze.mjs';

const USAGE = `vibe-intake ${VERSION} — 把一段说不清楚的想法，整理成能开工的简报

用法
  vibe-intake <想法文件 | 想法原文 | -> [选项]

  把想法写进一个 .txt 文件，或者直接作为一句话传进来；
  传 - 或没有参数且标准输入有内容时，从标准输入读取。

选项
  -f, --format <fmt>     terminal（默认）| markdown | json
  --json                 等同于 --format json
  -o, --output <file>    把结果写到文件
  --max-questions <n>    最多问几个问题（默认 5）
  --fail-on <lvl>        发现达到该级别时退出码 1：error（默认）| warning | info | none
  --no-color             关闭颜色
  -h, --help             显示帮助
  -V, --version          显示版本

退出码
  0  完成；或没有达到 --fail-on 的问题
  1  发现问题达到 --fail-on 级别
  2  用法或输入错误

这个工具只读输入文本，不联网、不调用模型、不修改任何文件。
`;

const COLORS = { reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m', red: '\x1b[31m', yellow: '\x1b[33m', green: '\x1b[32m', cyan: '\x1b[36m' };

function paint(enabled, color, text) {
  return enabled ? `${COLORS[color]}${text}${COLORS.reset}` : text;
}

export function parseArgs(argv) {
  const out = { input: null, format: 'terminal', output: null, maxQuestions: 5, failOn: 'error', color: true, help: false, version: false };
  for (let i = 2; i < argv.length; i += 1) {
    const a = argv[i];
    if (a === '-h' || a === '--help') out.help = true;
    else if (a === '-V' || a === '--version') out.version = true;
    else if (a === '--no-color') out.color = false;
    else if (a === '--json') out.format = 'json';
    else if (a === '-f' || a === '--format') out.format = argv[++i];
    else if (a.startsWith('--format=')) out.format = a.slice(9);
    else if (a === '-o' || a === '--output') out.output = argv[++i];
    else if (a === '--fail-on') out.failOn = argv[++i];
    else if (a === '--max-questions') {
      const v = argv[++i];
      if (v === undefined) out.error = '--max-questions 缺少值';
      else out.maxQuestions = Number(v);
    }
    else if (a.startsWith('-') && a !== '-') out.error = `未知选项: ${a}`;
    else if (out.input === null) out.input = a;
    else out.error = `多余的参数: ${a}`;
  }
  if (!out.error && !['terminal', 'markdown', 'json'].includes(out.format)) out.error = `未知格式: ${out.format}`;
  if (!out.error && !['error', 'warning', 'info', 'none'].includes(out.failOn)) out.error = `未知 --fail-on 级别: ${out.failOn}`;
  if (!out.error && (!Number.isInteger(out.maxQuestions) || out.maxQuestions < 0 || out.maxQuestions > 20)) out.error = `--max-questions 需要 0 到 20 的整数`;
  return out;
}

function icon(severity) {
  if (severity === 'error') return '✖';
  if (severity === 'warning') return '▲';
  return 'ℹ';
}

function sevColor(severity) {
  if (severity === 'error') return 'red';
  if (severity === 'warning') return 'yellow';
  return 'cyan';
}

function visualWidth(text) {
  let width = 0;
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    width += (code >= 0x1100 && (code <= 0x115f || (code >= 0x2e80 && code <= 0xa4cf) || (code >= 0xac00 && code <= 0xd7a3) || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe6f) || (code >= 0xff00 && code <= 0xff60) || (code >= 0xffe0 && code <= 0xffe6))) ? 2 : 1;
  }
  return width;
}

function elementLabel(el) {
  return `${el.present ? '✓' : '✗'} ${el.label}`;
}

export function renderTerminal(result, { color = true, source = '' } = {}) {
  const lines = [];
  lines.push(paint(color, 'bold', `${result.tool} ${result.version}`));
  const meta = [`${result.input.chars} 字`];
  if (source) meta.unshift(`idea  ${source}`);
  lines.push(paint(color, 'dim', meta.join('  ·  ')));

  lines.push('');
  lines.push('要素');
  const width = Math.max(...result.elements.map((e) => visualWidth(elementLabel(e)))) + 2;
  for (const el of result.elements) {
    const label = elementLabel(el);
    const pad = ' '.repeat(Math.max(1, width - visualWidth(label)));
    const mark = paint(color, el.present ? 'green' : 'yellow', el.present ? '✓' : '✗');
    const text = `${mark} ${el.label}${pad}`;
    lines.push(`  ${text}${el.present ? el.evidence : '没写'}`);
  }

  if (result.findings.length > 0) {
    lines.push('');
    lines.push('发现');
    for (const f of result.findings) {
      lines.push(`  ${paint(color, sevColor(f.severity), `${icon(f.severity)} ${f.severity.padEnd(7)} ${f.code} ${f.title}`)}`);
      lines.push(`    ${f.message}`);
      lines.push(`    ${paint(color, 'dim', '修法：')}${f.fix}`);
    }
  }

  lines.push('');
  lines.push(`要问的问题（${result.questions.length} 个，一次问完）`);
  if (result.questions.length === 0) {
    lines.push('  （没有需要追问的，直接确认下方简报即可）');
  }
  result.questions.forEach((q, qi) => {
    lines.push(`  ${qi + 1}. ${q.text}`);
    q.options.forEach((opt, oi) => {
      lines.push(`     ${String.fromCharCode(65 + oi)}. ${opt}`);
    });
    lines.push(`     ${paint(color, 'dim', '为什么问：')}${q.why}`);
  });

  lines.push('');
  lines.push(result.brief.title);
  for (const field of result.brief.fields) {
    lines.push(`  ${field.label}：${field.value}`);
  }

  const { errors, warnings, infos } = result.counts;
  lines.push('');
  lines.push([
    paint(color, errors ? 'red' : 'green', `${errors ? '✖' : '✓'} ${errors} error${errors === 1 ? '' : 's'}`),
    paint(color, warnings ? 'yellow' : 'dim', `▲ ${warnings} warning${warnings === 1 ? '' : 's'}`),
    paint(color, infos ? 'cyan' : 'dim', `ℹ ${infos} info`),
  ].join('  '));
  return `${lines.join('\n').trimEnd()}\n`;
}

function mdEscape(text) {
  return String(text).replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function renderMarkdown(result, { source = '' } = {}) {
  const lines = [];
  lines.push(`# ${result.tool} ${result.version}`);
  lines.push('');
  if (source) lines.push(`**想法来源**：${source}  `);
  lines.push(`**长度**：${result.input.chars} 字`);
  lines.push('');
  lines.push('## 要素');
  lines.push('');
  lines.push('| 要素 | 状态 | 文中依据 |');
  lines.push('| --- | --- | --- |');
  for (const el of result.elements) {
    lines.push(`| ${mdEscape(el.label)} | ${el.present ? '有' : '缺'} | ${el.present ? mdEscape(el.evidence) : '—'} |`);
  }
  lines.push('');
  lines.push('## 发现');
  lines.push('');
  if (result.findings.length === 0) {
    lines.push('没有发现明显问题。');
  } else {
    for (const f of result.findings) {
      lines.push(`### ${icon(f.severity)} ${f.code} ${f.title}（${f.severity}）`);
      lines.push('');
      lines.push(f.message);
      lines.push('');
      lines.push(`**修法**：${f.fix}`);
      lines.push('');
    }
  }
  lines.push('## 要问的问题');
  lines.push('');
  if (result.questions.length === 0) {
    lines.push('没有需要追问的。');
  } else {
    result.questions.forEach((q, qi) => {
      lines.push(`${qi + 1}. **${q.text}**`);
      lines.push(`   - 为什么问：${q.why}`);
      for (const [oi, opt] of q.options.entries()) {
        lines.push(`   - ${String.fromCharCode(65 + oi)}. ${opt}`);
      }
    });
  }
  lines.push('');
  lines.push(`## ${result.brief.title}`);
  lines.push('');
  for (const field of result.brief.fields) {
    lines.push(`- **${field.label}**：${field.value}`);
  }
  lines.push('');
  lines.push(`**汇总**：${result.counts.errors} error · ${result.counts.warnings} warning · ${result.counts.infos} info`);
  return `${lines.join('\n').trimEnd()}\n`;
}

export function renderJson(result) {
  return `${JSON.stringify(result, null, 2)}\n`;
}

function failLevelReached(counts, failOn) {
  if (failOn === 'none') return false;
  const threshold = SEVERITY_ORDER[failOn];
  if (counts.errors > 0 && SEVERITY_ORDER.error >= threshold) return true;
  if (counts.warnings > 0 && SEVERITY_ORDER.warning >= threshold) return true;
  if (counts.infos > 0 && SEVERITY_ORDER.info >= threshold) return true;
  return false;
}

function readStdin() {
  try {
    return fs.readFileSync(0, 'utf8');
  } catch {
    return '';
  }
}

function readIdea(input) {
  if (input === null || input === '-') {
    if (input === null && process.stdin.isTTY) {
      return { error: '没有提供想法：传一个文件、传一句话，或用管道从标准输入读入' };
    }
    const text = readStdin();
    if (!text.trim()) return { error: '标准输入是空的' };
    return { text, source: 'stdin' };
  }
  let stat = null;
  try {
    stat = fs.statSync(input);
  } catch {
    stat = null;
  }
  if (stat && stat.isFile()) {
    const text = fs.readFileSync(input, 'utf8');
    if (!text.trim()) return { error: `文件是空的: ${input}` };
    return { text, source: displayPath(input) };
  }
  if (stat && stat.isDirectory()) return { error: `这是一个目录，需要文件或想法原文: ${input}` };
  if (!/\s/.test(input) && /[\\/]|\.(txt|md|markdown)$/i.test(input)) {
    return { error: `找不到文件: ${input}` };
  }
  if (!input.trim()) return { error: '想法内容是空的' };
  return { text: input, source: '' };
}

function displayPath(file) {
  const abs = path.resolve(file);
  const rel = path.relative(process.cwd(), abs);
  return (rel && !rel.startsWith('..') ? rel : abs).split(path.sep).join('/');
}

export function main(argv = process.argv) {
  const args = parseArgs(argv);
  if (args.help) return (process.stdout.write(USAGE), 0);
  if (args.version) return (process.stdout.write(`${VERSION}\n`), 0);
  if (args.error) {
    process.stderr.write(`${args.error}\n`);
    return 2;
  }

  const idea = readIdea(args.input);
  if (idea.error) {
    process.stderr.write(`${idea.error}\n`);
    return 2;
  }

  const result = analyzeIdea(idea.text);
  result.questions = result.questions.slice(0, args.maxQuestions);

  const color = args.color && Boolean(process.stdout.isTTY) && !process.env.NO_COLOR;
  let output;
  if (args.format === 'json') output = renderJson(result);
  else if (args.format === 'markdown') output = renderMarkdown(result, { source: idea.source });
  else output = renderTerminal(result, { color, source: idea.source });

  if (args.output) {
    fs.writeFileSync(args.output, output, 'utf8');
    process.stderr.write(`已写入 ${args.output}\n`);
  } else {
    process.stdout.write(output);
  }

  return failLevelReached(result.counts, args.failOn) ? 1 : 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exitCode = main(process.argv);
