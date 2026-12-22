const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const { validate } = require('./github-draft.cjs');
const guidance = 'Read ~/.agents/skills/issues/SKILL.md and ~/.agents/skills/writing/SKILL.md.';
const usage = 'Usage: node ~/.agents/scripts/publish-issue.cjs [--publish] <owner/repo> <new|issue-number> <title> <body-file|->';

function main(args) {
  const publish = args[0] === '--publish';
  const [repo, target, title, file] = publish ? args.slice(1) : args;
  if (args.length !== (publish ? 5 : 4) || !/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^(?:new|[1-9]\d*)$/.test(target)) {
    process.stderr.write(`${usage}\n`);
    return 1;
  }
  const body = fs.readFileSync(file === '-' ? 0 : file, 'utf8');
  const problem = validate('issue', title, body);
  if (problem) {
    process.stderr.write(`Nothing published. ${problem} ${guidance}\n`);
    return 1;
  }
  if (!publish) {
    process.stdout.write(`Draft for ${repo} (${target})\n\n${title}\n\n${body}\n`);
    return 0;
  }
  const action = target === 'new' ? ['create'] : ['edit', target];
  const result = spawnSync('gh', ['issue', ...action, '--repo', repo, `--title=${title}`, '--body-file=-'], {
    input: body, stdio: ['pipe', 'inherit', 'inherit'],
  });
  if (result.error) process.stderr.write(`Could not run gh: ${result.error.message}\n`);
  return result.status ?? 1;
}

if (require.main === module) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`Nothing published. ${error.message}\n`);
    process.exitCode = 1;
  }
}
