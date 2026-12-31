#!/usr/bin/env node
/**
 * Runs vibe-intake on the three example ideas and prints a short digest:
 * the first idea in full, the other two by their counts and questions.
 */
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, '..');
const cli = path.join(repo, 'skills', 'vibe-intake', 'scripts', 'intake.mjs');
const examples = path.join(repo, 'examples');

function run(args) {
  const res = spawnSync(process.execPath, [cli, ...args], {
    encoding: 'utf8',
    env: { ...process.env, NO_COLOR: '1' },
  });
  return res;
}

const first = run([path.join(examples, 'idea-1.txt'), '--fail-on', 'none']);
process.stdout.write(first.stdout);

for (const name of ['idea-2.txt', 'idea-3.txt']) {
  const res = run([path.join(examples, name), '--json', '--fail-on', 'none']);
  const data = JSON.parse(res.stdout);
  const ids = data.questions.map((q) => q.id).join(', ');
  console.log(`${name}: ${data.counts.errors} error(s), ${data.counts.warnings} warning(s), ${data.counts.infos} info · questions: ${ids}`);
}
