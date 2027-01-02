/**
 * Rule-based intake check for a fuzzy idea.
 *
 * No network, no model, no dependencies. The point is not to judge whether
 * the idea is good, but to point out what is missing before an AI starts
 * building: who it is for, what the first action is, how big the first
 * version is, how success is measured, where the content comes from, which
 * outside services and sensitive domains are involved, and which words are
 * too vague to build from.
 */

export const TOOL = 'vibe-intake';
export const VERSION = '0.1.2';

export const SEVERITY_ORDER = { info: 1, warning: 2, error: 3 };

function snippet(text, index, length, radius = 10) {
  const start = Math.max(0, index - radius);
  const end = Math.min(text.length, index + length + radius);
  return text.slice(start, end).replace(/\s+/g, ' ').trim();
}

function firstMatch(text, patterns) {
  for (const re of patterns) {
    const m = re.exec(text);
    if (m) return { value: m[0], index: m.index, snippet: snippet(text, m.index, m[0].length) };
  }
  return null;
}

function allMatches(text, re) {
  const flags = re.flags.includes('g') ? re.flags : `${re.flags}g`;
  const global = new RegExp(re.source, flags);
  const out = [];
  let m;
  while ((m = global.exec(text)) !== null) {
    out.push({ value: m[0], index: m.index, snippet: snippet(text, m.index, m[0].length) });
    if (m[0] === '') global.lastIndex += 1;
  }
  return out;
}

function uniqueByValue(matches) {
  const seen = new Set();
  const out = [];
  for (const m of matches) {
    if (seen.has(m.value)) continue;
    seen.add(m.value);
    out.push(m);
  }
  return out;
}

const NEGATION_RE = /(先不|先别|暂时不|暂不|不做|不要|不接|不需要|不用|别做|别加|不弄|不涉及|不收集|不保存|去掉)/;

function splitClauses(text) {
  const out = [];
  const re = /[^，。；;,.!?！？\n]+/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    out.push({ text: m[0], start: m.index, negated: NEGATION_RE.test(m[0]) });
  }
  return out;
}

function matchActive(text, clauses, re) {
  for (const c of clauses) {
    if (c.negated) continue;
    const m = re.exec(c.text);
    if (m) return { value: m[0], index: c.start + m.index, snippet: snippet(text, c.start + m.index, m[0].length) };
  }
  return null;
}

function allMatchesActive(text, clauses, re) {
  const out = [];
  for (const c of clauses) {
    if (c.negated) continue;
    out.push(...allMatches(c.text, re).map((m) => ({ value: m.value, index: c.start + m.index, snippet: snippet(text, c.start + m.index, m.value.length) })));
  }
  return out;
}

function scopeDetails(text) {
  const positive = [];
  const negative = [];
  const re = /[^，。；;,.!?！？\n]+/g;
  let m;
  while ((m = re.exec(text)) !== null) {
    const clause = m[0].trim();
    const pos = /(?:第一版|v1|V1|MVP)?\s*(?:只做|只要|仅做|先把)([^，。；;]{1,40})/.exec(clause);
    if (pos) positive.push(`${pos[0].trim()}`);
    const neg = /(?:第一版|v1|V1)?\s*(?:先不做|暂时不做|暂不做|不做|先不|暂时不|不要|别做|不接|不包含)([^，。；;]{1,40})/.exec(clause);
    if (neg) negative.push(`${neg[0].trim()}`);
  }
  const clean = (arr) => [...new Set(arr.map((x) => x.replace(/[，。；;,.\s]+$/g, '').trim()).filter(Boolean))];
  return { positive: clean(positive), negative: clean(negative) };
}

// --- elements -------------------------------------------------------------

const AUDIENCE_PATTERNS = [
  /(?:给|面向|专门为|主要为|专为)([^\n，。；,.;：:]{1,16}?)(?:用|使用|做|服务|的)/,
  /(目标用户|目标人群|受众|用户画像|使用者是|用户是)[^\n，。；,.;]{0,12}/,
  /(宝妈|宝爸|家长|学生|老师|教师|店主|老板|商家|卖家|买家|房东|租客|租户|司机|骑手|设计师|程序员|医生|护士|老人|长辈|小孩|儿童|宠物主|铲屎官|上班族|白领|自由职业者?|小团队|创业者|个体户|业主|客户|顾客|粉丝|会员|志愿者|爱好者|新手|小白|会计|律师|中介|导游|博主|主播|UP主|up主)/,
  /\b(for (?:busy |small |solo )?(?:users|people|teams|students|parents|founders|freelancers|teachers|doctors|nurses|merchants|shops|kids|children|seniors|beginners|creators|marketers|developers|designers|managers|sellers|buyers|renters|drivers))\b/i,
  /(我自己|自己用|自用|for myself)/i,
];

const PROBLEM_PATTERNS = [
  /(问题|痛点|麻烦|头疼|头大|不方便|很乱|太乱|有点乱|比较乱|挺乱|混乱|乱成一团|浪费|懒得|总是|老是|每次都得|每次都要|受不了|找不到|记不住|容易忘|太慢|太贵|重复劳动|效率低|容易出错|对不上|扯皮|拖欠|排队|等太久|没人管|很烦|烦死)/,
];

const ACTION_RE = /(上传|导入|填写|输入|录入|点击|选择|挑选|拍摄|拍照|扫描|识别|生成|导出|下载|发送|分享|发布|搜索|查找|筛选|预约|下单|购买|支付|付款|记录|记账|打卡|签到|报名|匹配|推荐|翻译|总结|汇总|统计|排版|剪辑|分类|整理|交换|提醒|通知|聊天|评论|点赞|收藏|关注|跟踪|查询|对比|计算|报价|开票|接单|派单|提交|审核|展示|收藏夹)/g;

const EXCLUSION_RE = /(第一版|v1|V1|MVP|最小可行|先不|暂时不|暂不|先别|不做|只做|只要|仅做|先把[^\n，。；]{0,12}(做完|做好|跑通)|够用就行|先跑起来|先能用)/;

const SUCCESS_PATTERNS = [
  /(算成功|做成什么样|成功标准|验收标准|算是成|目标|够用|能用就行|我自己[^\n，。；]{0,8}用|每周[^\n，。；]{0,6}用|朋友[^\n，。；]{0,8}用|有人[^\n，。；]{0,6}用|愿意用|愿意付|付费|收到[^\n，。；]{0,6}钱|第一笔|省下|节省|赚到|收入|转化|留存|日活|用户数|订单量|回头客|好评|第一个客户)/,
];

const DATA_PATTERNS = [
  /(手动|手填|手工|提前写好|自己写|自己整理|录入|表格|Excel|excel|飞书|腾讯文档|Notion|数据库|接口|API|api|爬|抓取|采集|导入|知识库|文档|素材库|模板|用户自己(填|写|传|输入|上传)|让\s*AI\s*(生成|写)|自动生成)/,
];

const UNIVERSAL_RE = /(所有|全部|任何|每个人|所有人|大家|全网|各行各业|各种|一切)/g;
const HYPE_RE = /(全自动|自动匹配|自动生成|自动推荐|智能推荐|智能匹配|智能排序|一键|一站式|万能|全能|平台|生态|商城|社交|直播|短视频)/g;
const CLONE_RE = /(?:像|类似|对标|做成)\s*[「『“"']?([^\s，。；,.;「」『』“”"']{1,12}?)[」』”"']?\s*(?:一样|那样|那种|似的|那种的|一样的东西|一样的)/;

const DEPS = [
  { key: 'payment', label: '支付/收款', need: '商户号或收款渠道，通常还有手续费', re: /(支付|付款|收款|微信支付|支付宝|Stripe|stripe|收费|付费|订阅|会员费|交易)/ },
  { key: 'login', label: '登录/账号', need: '一套账号体系，或接第三方登录', re: /(登录|注册|账号体系|微信登录|手机号登录|一键登录|第三方登录|OAuth|oauth)/ },
  { key: 'sms', label: '短信/验证码', need: '短信签名和模板审核', re: /(短信|验证码|SMS|sms)/ },
  { key: 'ai', label: 'AI/大模型', need: '按调用量付费的模型账号', re: /(AI|人工智能|大模型|GPT|ChatGPT|Claude|通义|文心|豆包|DeepSeek|deepseek|自动匹配|智能匹配|智能推荐|自动生成|自动总结|智能客服|智能问答)/ },
  { key: 'notify', label: '推送/通知', need: '推送或邮件通道', re: /(推送|通知|提醒|公众号模板消息|邮件通知|发邮件)/ },
  { key: 'media', label: '直播/音视频', need: '音视频云服务，按流量计费', re: /(直播|音视频|视频通话|语音通话|实时语音|连麦)/ },
  { key: 'storage', label: '图片/文件存储', need: '存储服务，按容量和流量计费', re: /(云存储|对象存储|OSS|S3|图床|CDN|上传视频|上传图片|存图片|存文件)/ },
  { key: 'location', label: '地图/定位', need: '地图开放平台的 key', re: /(地图|定位|附近的人|导航|LBS)/ },
  { key: 'crawl', label: '抓取外部数据', need: '确认目标网站是否允许抓取', re: /(爬虫|爬取|抓取|采集|批量下载|搬运)/ },
  { key: 'platform', label: '小程序/App 上架', need: '开发者账号，可能还要备案和审核', re: /(小程序|应用商店|上架|安卓|iOS|ios|\bApp\b|\bAPP\b|\bapp\b)/ },
];

const SENSITIVE = [
  { key: 'health', label: '医疗健康', re: /(病历|处方|诊断|患者|病人|用药|吃药|医疗|医院|诊所|体检报告|病情|挂号)/ },
  { key: 'finance', label: '金融理财', re: /(理财|贷款|借贷|放贷|股票|基金|投资|保险|征信|虚拟币|加密货币|炒币|区块链)/ },
  { key: 'minors', label: '未成年人', re: /(未成年|儿童|小孩|校园|幼儿园|中小学生|小学生|中学生|青少年)/ },
  { key: 'identity', label: '身份与人脸', re: /(身份证|实名|人脸|刷脸|指纹|声纹|通讯录|行踪|开房记录|私密照片)/ },
  { key: 'copyright', label: '版权与内容', re: /(版权|盗版|破解|去水印|搬运|影视下载|音乐下载|小说下载|爬取视频|爬取文章)/ },
];

const VAGUE_WORDS = [
  '好看', '美观', '智能', '自动', '很多', '大量', '好用', '流畅', '很快', '简单', '方便', '强大',
  '一站式', '综合', '生态', '平台', '高级', '个性化', '精准', '实时', '全网', '万能', '彻底',
  '完美', '体验好', '高大上',
];

export function analyzeIdea(rawText) {
  const text = String(rawText ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();

  const clauses = splitClauses(text);
  const audience = firstMatch(text, AUDIENCE_PATTERNS);
  const problem = firstMatch(text, PROBLEM_PATTERNS);
  const actions = uniqueByValue(allMatchesActive(text, clauses, ACTION_RE));
  const exclusion = firstMatch(text, [EXCLUSION_RE]);
  const scope = scopeDetails(text);
  const success = firstMatch(text, SUCCESS_PATTERNS);
  const data = firstMatch(text, DATA_PATTERNS);

  const universal = uniqueByValue(allMatchesActive(text, clauses, UNIVERSAL_RE));
  const hype = uniqueByValue(allMatchesActive(text, clauses, HYPE_RE));
  let clone = null;
  for (const c of clauses) {
    if (c.negated) continue;
    const m = CLONE_RE.exec(c.text);
    if (m) {
      clone = { target: m[1], value: m[0], snippet: snippet(text, c.start + m.index, m[0].length) };
      break;
    }
  }

  const deps = [];
  for (const dep of DEPS) {
    const m = matchActive(text, clauses, dep.re);
    if (m) deps.push({ key: dep.key, label: dep.label, need: dep.need, evidence: m.value, snippet: m.snippet });
  }

  const sensitive = [];
  for (const item of SENSITIVE) {
    const m = matchActive(text, clauses, item.re);
    if (m) sensitive.push({ key: item.key, label: item.label, evidence: m.value, snippet: m.snippet });
  }

  const vague = [];
  for (const word of VAGUE_WORDS) {
    for (const c of clauses) {
      if (c.negated) continue;
      const idx = c.text.indexOf(word);
      if (idx >= 0) {
        vague.push({ word, snippet: snippet(text, c.start + idx, word.length) });
        break;
      }
    }
  }

  const elements = [
    { key: 'audience', label: '给谁用', present: Boolean(audience), evidence: audience ? audience.value : null },
    { key: 'problem', label: '解决什么麻烦', present: Boolean(problem), evidence: problem ? problem.value : null },
    { key: 'action', label: '打开后做什么', present: actions.length > 0, evidence: actions.length > 0 ? actions.map((a) => a.value).join('、') : null },
    { key: 'scope', label: '第一版的边界', present: Boolean(exclusion), evidence: exclusion ? (scope.positive[0] || scope.negative[0] || '写了边界') : null },
    { key: 'success', label: '怎么算成功', present: Boolean(success), evidence: success ? success.value : null },
    { key: 'data', label: '内容从哪来', present: Boolean(data), evidence: data ? data.value : null },
  ];

  const findings = [];
  const addFinding = (finding) => findings.push(finding);

  // VI01 audience
  if (!audience) {
    addFinding({
      code: 'VI01',
      severity: 'error',
      title: '没说给谁用',
      message: '整段话里没有出现具体的使用者。AI 只能自己猜一个人群来设计，做完往往不是你想要的。',
      fix: '补一句最常使用它的人是谁（身份 + 场景），例如「给小区里自己带娃的宝妈」；只给自己用就写「我自己用」。',
    });
  }

  // VI02 action
  if (actions.length === 0) {
    addFinding({
      code: 'VI02',
      severity: 'warning',
      title: '没说打开后做什么',
      message: '看不出用户打开它以后的第一件事是什么、点一下会得到什么。',
      fix: '用「打开 → 做什么 → 得到什么」写一句话，例如「上传户型图 → 填报价 → 得到一张能转发的报价单」。',
    });
  }

  // VI10 clone
  if (clone) {
    addFinding({
      code: 'VI10',
      severity: 'warning',
      title: '想对标成熟产品',
      message: `提到「${clone.value}」。照着成熟产品做，功能很容易越加越多，还可能有界面、商标或数据方面的麻烦。`,
      fix: '只借它最核心的一个动作，第一版用最简单的方式做；不要抄名称、图标、界面和内容。',
    });
  }

  // VI03 scope too big
  const scopeSignals = [];
  if (clone) scopeSignals.push(`像「${clone.target}」一样`);
  if (universal.length) scopeSignals.push(...universal.map((u) => `「${u.value}」`));
  if (hype.length) scopeSignals.push(...hype.map((h) => `「${h.value}」`));
  const universalCount = universal.length;
  const hypeCount = hype.length;
  const depCount = deps.length;
  const tooBig = (universalCount >= 2 || hypeCount >= 2 || (clone && (universalCount >= 1 || hypeCount >= 1 || depCount >= 3)));
  if (tooBig) {
    const shown = [...new Set(scopeSignals)].slice(0, 6).join('、');
    addFinding({
      code: 'VI03',
      severity: 'error',
      title: '范围太大',
      message: `同时出现了这些信号：${shown}${scopeSignals.length > 6 ? ' 等' : ''}。第一版把它们都做完，通常是做不完，或者做出来没人用。`,
      fix: '只留一条主线：一个动作从头走到尾；其余全部写进「第一版先不做」。',
    });
  }

  // VI04 exclusion
  if (!exclusion) {
    addFinding({
      code: 'VI04',
      severity: 'warning',
      title: '没写第一版不做什么',
      message: '没有看到「只做 / 先不做 / 第一版」之类的边界。没有边界时，AI 会默认把提到的东西都做进去。',
      fix: '写 3 条「第一版先不做」，例如：不做登录、不做支付、不做 App（先做网页）。',
    });
  }

  // VI05 success
  if (!success) {
    addFinding({
      code: 'VI05',
      severity: 'warning',
      title: '没写怎么算成功',
      message: '没有说做成什么样算成。没有标准时，做完了也不知道该不该继续改。',
      fix: '用一件能观察到的事写成功，例如「我自己每周至少用 1 次」「10 个朋友愿意用」；不要写「好用」「很多人用」。',
    });
  }

  // VI06 data source
  const wantsAiOrAuto = deps.some((d) => d.key === 'ai');
  if (wantsAiOrAuto && !data) {
    addFinding({
      code: 'VI06',
      severity: 'warning',
      title: '没写内容从哪来',
      message: '提到了 AI 或自动处理，但没说内容、数据或结果从哪里来。这一块通常决定成本和效果。',
      fix: '写清来源：你自己提前准备（表格/文档）、用户自己输入、从别的网站抓，还是让 AI 现场生成。',
    });
  }

  // VI07 dependencies
  if (deps.length > 0) {
    const labels = deps.map((d) => d.label).join('、');
    addFinding({
      code: 'VI07',
      severity: 'warning',
      title: '要接的外部服务不少',
      message: `提到 ${deps.length} 项：${labels}。这些通常要注册账号、花钱或等审核，第一版不一定都要。`,
      fix: '逐项问自己「第一版能不能先用手工或免费办法代替」，能替代的先不接，把必须的留到简报的「需要你准备」里。',
      deps: deps.map((d) => ({ key: d.key, label: d.label, need: d.need })),
    });
  }

  // VI08 sensitive
  if (sensitive.length > 0) {
    const domains = sensitive.map((s) => s.label).join('、');
    addFinding({
      code: 'VI08',
      severity: 'error',
      title: '碰到敏感领域',
      message: `出现「${domains}」相关内容（${sensitive.map((s) => s.evidence).join('、')}）。一旦涉及真实用户，可能有资质、告知同意和存储要求。`,
      fix: '先查清规定再开工；第一版尽量不收集、不保存这类信息。（这里只做提醒，不是法律意见。）',
    });
  }

  // VI09 vague words
  if (vague.length > 0) {
    const words = vague.map((v) => v.word);
    addFinding({
      code: 'VI09',
      severity: 'info',
      title: '有些词太模糊',
      message: `这些词每个人理解都不一样：${words.join('、')}。AI 会按最常见的理解去做，结果容易不对。`,
      fix: '换成一个能看见的标准，例如把「好看」换成「首屏只有标题和一个按钮」，把「自动」换成「点一下之后自动填好日期和金额」。',
      words,
    });
  }

  const severityRank = { error: 0, warning: 1, info: 2 };
  findings.sort((a, b) => severityRank[a.severity] - severityRank[b.severity] || a.code.localeCompare(b.code));

  const questions = buildQuestions({ findings, clone, deps, sensitive, text });
  const brief = buildBrief({ audience, problem, actions, success, deps, sensitive, questions, scope });

  const counts = { errors: 0, warnings: 0, infos: 0 };
  for (const f of findings) {
    if (f.severity === 'error') counts.errors += 1;
    else if (f.severity === 'warning') counts.warnings += 1;
    else counts.infos += 1;
  }

  return {
    tool: TOOL,
    version: VERSION,
    input: { chars: Array.from(text).length, lines: text ? text.split('\n').length : 0 },
    elements,
    findings,
    questions,
    brief,
    counts,
    risk: { deps, sensitive, vague: vague.map((v) => v.word), clone: clone ? clone.target : null },
  };
}

// --- questions ------------------------------------------------------------

function buildQuestions({ findings, clone, deps, sensitive, text }) {
  const has = (code) => findings.some((f) => f.code === code);
  const list = [];

  if (has('VI01')) {
    list.push({
      id: 'audience',
      topic: '给谁用',
      text: '这个东西主要是给谁用的？',
      why: '没写清给谁用，AI 会按自己想象的人群去设计。',
      options: [
        '就我自己（或身边几个人）用',
        '某一类具体的人：学生 / 家长 / 店主 / 上班族 / 自由职业者 / 业主（选最接近的，可以改成你的说法）',
        '很多人、所有人都能用',
        '还没想好',
      ],
    });
  }

  if (clone || has('VI03')) {
    const opts = clone
      ? [
          `只借「${clone.target}」最核心的一个动作（发布/搜索/下单这类，选一个）`,
          '先不学它，只做一个更简单的表单或页面',
          '还没想好，帮我选一个最简单、一天能跑通的',
        ]
      : [
          '只做最核心的一个动作，从头到尾能走通',
          '核心动作 + 保存记录',
          '核心动作 + 登录 + 支付',
          '第一版就想把提到的都做完',
        ];
    list.push({
      id: 'scope',
      topic: '第一版做到哪一步',
      text: clone
        ? `你提到想做得像「${clone.target}」。第一版先只借它最核心的哪一个动作？`
        : '第一版先做到哪一步？',
      why: '范围不定下来，AI 会把提到的东西都往里加，最后哪一件都不完整。',
      options: opts,
    });
  }

  if (has('VI02')) {
    list.push({
      id: 'action',
      topic: '打开后第一件事',
      text: '用户打开它以后，做的第一件事是什么？',
      why: '看不到第一步，就写不出能验收的「做完」。',
      options: [
        '填一段内容或传一个文件，马上拿到结果',
        '先浏览、搜索，再点开某一条',
        '点一下按钮，它自己跑完',
        '还没想过具体的操作',
      ],
    });
  }

  if (has('VI05')) {
    list.push({
      id: 'success',
      topic: '怎么算成功',
      text: '做到什么程度，你会觉得这东西成了？',
      why: '没有成功标准，做完也不知道该继续改还是停。',
      options: [
        '我自己每周都会用它',
        '有 10 个朋友或同行愿意用',
        '有人愿意为它付钱',
        '还没想过',
      ],
    });
  }

  if (has('VI06')) {
    list.push({
      id: 'data',
      topic: '内容从哪来',
      text: '里面的内容、数据或结果，从哪里来？',
      why: '这一块决定成本、效果，以及第一版能不能两天做完。',
      options: [
        '我自己提前准备好（表格、文档、素材）',
        '用的人自己输入或上传',
        '从别的网站抓',
        '让 AI 现场生成',
      ],
    });
  }

  if (has('VI04')) {
    list.push({
      id: 'exclusion',
      topic: '第一版先不做什么',
      text: '第一版明确先不做哪 3 件事？',
      why: '把「不做什么」写下来，AI 才不会顺手把登录、支付、后台都加上。',
      options: [
        '不做登录和账号',
        '不做支付和收费',
        '不做后台管理',
        '不做推荐、自动匹配或 AI',
        '先不做手机 App，只做网页',
        '让 AI 帮我选 3 条最该推迟的',
      ],
    });
  }

  if (has('VI07')) {
    const labels = deps.map((d) => d.label).join('、');
    list.push({
      id: 'deps',
      topic: '外部服务能不能先省掉',
      text: `你提到需要 ${labels}。第一版能不能先用人工或免费办法代替？`,
      why: '每多接一个外部服务，就多一次注册、审核或花钱，第一版容易被卡在这里。',
      options: [
        '都能先用人工或免费办法代替',
        '有一两个必须有，我来说明是哪个',
        '都必须有，先按这个算成本',
      ],
    });
  }

  if (sensitive.length > 0) {
    const domains = sensitive.map((s) => s.label).join('、');
    list.push({
      id: 'sensitive',
      topic: '敏感信息真的需要收吗',
      text: `你提到会碰到「${domains}」相关的东西。第一版真的需要收集和保存这些信息吗？`,
      why: '涉及真实用户时，这类信息可能有资质、告知和存储要求。',
      options: [
        '不需要，第一版不收集也不保存',
        '需要，我会先查清规定再开始',
        '不确定，先按「不收集」来设计',
      ],
    });
  }

  const priority = ['audience', 'scope', 'action', 'success', 'data', 'exclusion', 'deps', 'sensitive'];
  list.sort((a, b) => priority.indexOf(a.id) - priority.indexOf(b.id));

  // If nothing is missing, still give one useful closing question.
  if (list.length === 0) {
    list.push({
      id: 'confirm',
      topic: '确认假设',
      text: '关键要素都写到了。开工前最后确认一句：下面这些理解里，哪一条最可能被 AI 猜错？',
      why: '把最容易被猜错的地方先写在前面，能少返工一轮。',
      options: [
        '给谁用（我指的是这一类人）',
        '打开后第一件事（我只要那一个动作）',
        '第一版不做什么（这几件先别做）',
        '都差不多，可以按这个开工',
      ],
    });
  }

  return list;
}

// --- brief ----------------------------------------------------------------

const DEP_PREP = {
  payment: '收款渠道或商户号（可能需营业执照）',
  login: '账号或登录方式',
  sms: '短信签名与模板审核',
  ai: '大模型调用账号（按量付费）',
  notify: '推送或邮件通道',
  media: '音视频云服务（按流量计费）',
  storage: '文件存储服务',
  location: '地图开放平台 key',
  crawl: '确认要抓的网站是否允许',
  platform: '小程序/App 开发者账号（可能需备案与审核）',
};

export function buildBrief({ audience, problem, actions, success, deps, sensitive, questions, scope = { positive: [], negative: [] } }) {
  const todo = (label) => `【待确认：${label}】`;

  const fields = [];
  const who = audience ? coreAudience(audience.value) : null;
  fields.push({
    key: 'oneLine',
    label: '一句话',
    value: `给${who || todo('谁')}用的一个小工具，解决${problem ? `「${problem.value}」这类麻烦` : todo('什么麻烦')}。`,
  });
  fields.push({ key: 'audience', label: '给谁用', value: audience ? audience.value : todo('最常用它的那个人是谁') });
  fields.push({
    key: 'action',
    label: '打开后第一件事',
    value: actions.length > 0 ? `${actions.map((a) => a.value).join(' / ')}（改写成一句「做什么 → 得到什么」）` : todo('打开 → 做什么 → 得到什么'),
  });
  fields.push({
    key: 'firstVersion',
    label: '第一版只做',
    value: scope.positive.length > 0 ? scope.positive.join('；') : todo('挑一条主线，一个动作从头走到尾'),
  });
  const notNowParts = [];
  if (scope.negative.length > 0) notNowParts.push(scope.negative.join('；'));
  if (deps.length > 0) notNowParts.push(`提到的外部服务：${deps.map((d) => d.label).join('、')}（除非必须，先不接）`);
  fields.push({
    key: 'notNow',
    label: '第一版先不做',
    value: notNowParts.length > 0 ? notNowParts.join('；') : todo('至少写 3 件，例如登录、支付、后台'),
  });
  fields.push({ key: 'success', label: '怎么算成功', value: success ? success.value : todo('一件能观察到的事') });
  fields.push({
    key: 'prepare',
    label: '需要你准备',
    value: deps.length > 0
      ? deps.map((d) => DEP_PREP[d.key] || d.label).join('；')
      : '暂时看不出需要额外账号、资质或费用',
  });
  if (sensitive.length > 0) {
    fields.push({
      key: 'caution',
      label: '先查清的事',
      value: `${sensitive.map((s) => s.label).join('、')}相关：先确认是否需要资质、告知同意，以及能不能不存这些信息`,
    });
  }
  const openTopics = questions.map((q) => q.topic).filter(Boolean);
  fields.push({ key: 'open', label: '还没定的', value: openTopics.length > 0 ? openTopics.join('、') : '没有明显的空白，开工前请对方确认一遍' });

  return { title: '开工简报（初稿）', fields };
}

function coreAudience(value) {
  const core = String(value)
    .replace(/^(给|面向|专门为|主要为|专为|服务于)/, '')
    .replace(/(使用|用|做|服务|的)$/, '')
    .trim();
  return core || value;
}
