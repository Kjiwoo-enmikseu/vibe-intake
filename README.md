# vibe-intake

You have an idea, you can't quite say it, and you don't write code — start here.

People get stuck with AI coding tools not because they can't write code, but because all they have is a vague "I want to make something": three audiences, five features and one "like X but…" mixed together. If the AI starts building right away, it treats every passing mention as a requirement. `vibe-intake` is an Agent Skill plus a zero-dependency read-only checker: **listen, repeat back, ask 3–5 questions with plain-language options, and cut a one-page build brief**.

```sh
npx skills add Kjiwoo-enmikseu/vibe-intake
```

Or use the checker without installing the skill (a file, one sentence, or stdin):

```sh
npx @kjiwoo-enmikseu/vibe-intake@latest I want an app for parents in my building to swap toys, like Xianyu
cat my-idea.txt | npx @kjiwoo-enmikseu/vibe-intake@latest -
```

## An example

`examples/idea-1.txt` is a typical spoken-style idea (in Chinese; the tool works on any text, though its questions and messages are in Chinese):

> I want to make something for the moms in my housing compound — group buying and swapping unused toys. The WeChat group is a mess, you have to scroll forever to find anything. I'm thinking an App, ideally auto-matching, with payment, and live streaming later, like Xianyu. Should make some money.

Excerpt of the output:

```
vibe-intake 0.1.1
idea  examples/idea-1.txt  ·  93 字

要素
  ✓ 给谁用        给小区宝妈用
  ✓ 解决什么麻烦  太乱
  ✓ 打开后做什么  交换、聊天、记录、匹配、支付
  ✗ 第一版的边界  没写
  ✗ 怎么算成功    没写
  ✗ 内容从哪来    没写

发现
  ✖ error   VI03 范围太大
    同时出现了这些信号：像「闲鱼」一样、「大家」、「自动匹配」、「直播」。第一版把它们都做完，
    通常是做不完，或者做出来没人用。
    修法：只留一条主线：一个动作从头走到尾；其余全部写进「第一版先不做」。
  ▲ warning VI04 没写第一版不做什么
    ...
  ▲ warning VI07 要接的外部服务不少
    提到 4 项：支付/收款、AI/大模型、直播/音视频、小程序/App 上架。这些通常要注册账号、
    花钱或等审核，第一版不一定都要。

要问的问题（5 个，一次问完）
  1. 你提到想做得像「闲鱼」。第一版先只借它最核心的哪一个动作？
     A. 只借「闲鱼」最核心的一个动作（发布/搜索/下单这类，选一个）
     B. 先不学它，只做一个更简单的表单或页面
     C. 还没想好，帮我选一个最简单、一天能跑通的
     为什么问：范围不定下来，AI 会把提到的东西都往里加，最后哪一件都不完整。
  ...

开工简报（初稿）
  一句话：给小区宝妈用的一个小工具，解决「太乱」这类麻烦。
  给谁用：给小区宝妈用
  打开后第一件事：交换 / 聊天 / 记录 / 匹配 / 支付（改写成一句「做什么 → 得到什么」）
  第一版只做：【待确认：挑一条主线，一个动作从头走到尾】
  第一版先不做：提到的外部服务：支付/收款、AI/大模型、直播/音视频、小程序/App 上架（除非必须，先不接）
  怎么算成功：【待确认：一件能观察到的事】
  需要你准备：收款渠道或商户号（可能需营业执照）；大模型调用账号（按量付费）；……
  还没定的：第一版做到哪一步、怎么算成功、内容从哪来、第一版先不做什么、外部服务能不能先省掉
```

Full output: [sample report](https://kjiwoo-enmikseu.github.io/vibe-intake/sample-report.html). An idea that is already clear enough (`examples/idea-3.txt`) comes back with 0 errors and 0 warnings and a single confirmation question: [clean report](https://kjiwoo-enmikseu.github.io/vibe-intake/clean-report.html).

## Why this step

- Most workflow tools (Spec Kit and friends) and prompt templates start from "you can already write requirements". Beginner guides tell you what to learn. The gap in between is **asking for what the spoken idea left out, in a way a non-technical person can answer**.
- So every question comes with 2–4 plain-language options (one is always "haven't thought about it"), and the wording avoids product jargon.
- When repeating the idea back, anything the AI filled in goes into a separate "my guesses (please correct)" block, at most 3 items, so the user can spot misunderstandings at a glance.
- The first version keeps one main line (input → process → result), lists at least 3 things it will not do, and names the cost of each outside service.
- Anything unconfirmed stays marked `【待确认】`; nothing gets silently invented.

## What it checks

Six elements: audience, problem, first action, first-version boundary, success criterion, content source.

| ID | Level | What it looks for |
| --- | --- | --- |
| VI01 | error | no audience |
| VI02 | warning | no "first action" (no action verbs at all) |
| VI03 | error | scope too big: "like X" plus scope/hype words or 3+ outside services, or 2+ scope/hype words |
| VI04 | warning | no "not in the first version" boundary |
| VI05 | warning | no success criterion |
| VI06 | warning | AI/automation mentioned but no content source |
| VI07 | warning | outside services: payment, login, SMS, AI, notifications, live video, storage, maps, scraping, app store |
| VI08 | error | sensitive domains: health, finance, minors, identity/face, copyrighted content |
| VI09 | info | vague words: pretty, smart, automatic, lots of, platform, all-in-one… |
| VI10 | warning | wants to clone a mature product ("like X") |

Negated clauses do not count: "skip login, payment and push notifications in v1" is not treated as needing them. See the [rules page](https://kjiwoo-enmikseu.github.io/vibe-intake/rules.html).

## CLI

```text
vibe-intake <idea file | raw idea text | -> [options]

  -f, --format <fmt>     terminal (default) | markdown | json
  --json                 same as --format json
  -o, --output <file>    write the result to a file
  --max-questions <n>    cap the questions (default 5)
  --fail-on <lvl>        exit 1 when findings reach: error (default) | warning | info | none
  --no-color
  -h, --help / -V, --version
```

Reads text only: no network, no model, no execution. Exit codes: 0 ok, 1 findings reached `--fail-on`, 2 usage or input error.

## How the agent uses it

`skills/vibe-intake/SKILL.md` defines four steps:

1. **Listen first**: write down "what I heard" and at most 3 items under "my guesses (please correct)".
2. **Run the read-only checker** (optional, when node is available): use it as a checklist, not as the verdict.
3. **Ask only 3–5 questions**, each with plain options, all at once; if the user says "you decide", pick the conservative default and record it under "assumptions".
4. **Deliver a one-page brief** and ask "is any of these lines not what you meant?"; only start building after confirmation.

The question bank, cutting rules, brief template and a worked example live in `skills/vibe-intake/references/`:

- `question-bank.md`: wording, options and follow-ups for 8 questions, plus what to do when the user says "you decide / whatever / I can't think"
- `scope-and-brief.md`: how to cut to one main line, substitution table for outside services, wording for sensitive domains, vague-word rewrites, and a full example from messy idea to brief

It only handles "fuzzy idea → one-page brief". After that: turn the brief into acceptance criteria and tasks with `unwish`; run `agent-guard` before shipping; use `skill-cost` before installing new skills.

## Boundaries

- It does not decide for the user: pricing, whether to charge, whether to build, compliance, platform choice — it gives options and consequences and lets the user choose.
- It does not promise technical feasibility, exact cost or a delivery date; estimates come with assumptions.
- No code is written, no repo created, no dependency installed until the user confirms the brief.
- For health, finance, minors, ID/face or copyrighted content it only says "check the rules before starting"; never "it's fine" or "definitely compliant". Not legal advice.
- The checker is rule matching; it misses sarcasm, metaphors and omissions. It is a checklist, not a score, and it does not judge whether the idea is good.

## Layout

```
skills/vibe-intake/            the skill package installed by `skills add`
  SKILL.md                     the entry point: four steps, cutting rules, boundaries
  scripts/analyze.mjs          rule engine (six elements, ten rules, questions, brief)
  scripts/intake.mjs           CLI entry
  references/question-bank.md  questions, options, follow-up scripts
  references/scope-and-brief.md cutting rules, substitution tables, brief template
bin/vibe-intake.js             npm entry point, same implementation
examples/                      three example ideas
scripts/demo.js                runs the three examples
scripts/build-docs.js          regenerates the sample pages
test/                          node:test
docs/                          static pages (GitHub Pages)
```

## Development

```sh
npm test        # 21 tests
npm run demo    # output for the three examples
npm run docs    # regenerate sample pages
```

Zero dependencies, Node ≥ 18.17. MIT licensed.
