// Brings the issues a pull request references, and their project cards, up to date.
const { execFileSync } = require('node:child_process');

const USAGE = 'Usage: node ~/.agents/scripts/sync-tracking.cjs <pr> [--verified] [--apply] | --sweep';
const PR_FIELDS = 'number,url,state,isDraft,body,closingIssuesReferences';
const SWEEP_LIMIT = 30;
const RANK = { todo: 0, backlog: 0, ready: 0, 'in progress': 1, 'in review': 2, done: 3 };
const VERIFIED = 'Done when verified against the merge.';
const ITEMS = `query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){issue(number:$number){projectItems(first:20){nodes{id
project{id title field(name:"Status"){... on ProjectV2SingleSelectField{id options{id name}}}}
fieldValueByName(name:"Status"){... on ProjectV2ItemFieldSingleSelectValue{name}}}}}}}`;

const gh = args => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1e7 });
const json = args => JSON.parse(gh(args));
const reason = error => String(error.stderr || error.message).trim();

function references(pr) {
  const repo = new URL(pr.url).pathname.split('/').slice(1, 3).join('/');
  const found = new Set((pr.closingIssuesReferences ?? []).map(issue => `${issue.repository.owner.login}/${issue.repository.name}#${issue.number}`));
  const pattern = /\b(?:refs?|close[sd]?|fix(?:es|ed)?|resolve[sd]?):?\s+((?:(?:https:\/\/github\.com\/[\w./-]+\/issues\/|(?:[\w.-]+\/[\w.-]+)?#)\d+(?:\s*(?:,|and\b)\s*)?)+)/gi;
  const item = /(?:https:\/\/github\.com\/([\w.-]+\/[\w.-]+)\/issues\/|([\w.-]+\/[\w.-]+)?#)(\d+)/g;
  for (const [, list] of (pr.body ?? '').matchAll(pattern)) {
    for (const [, url, prefix, number] of list.matchAll(item)) found.add(`${url ?? prefix ?? repo}#${number}`);
  }
  const same = [];
  const other = [];
  for (const reference of found) {
    const [name, number] = reference.split('#');
    if (name.toLowerCase() === repo.toLowerCase()) same.push(Number(number));
    else other.push(reference);
  }
  return { repo, same: [...new Set(same)], other };
}

// Reference numbers are shared with pull requests, which have no issue card.
function issue(repo, number) {
  const found = json(['api', `repos/${repo}/issues/${number}`]);
  if (!found.pull_request) return found;
  console.log(`#${number} is a pull request; not updated.`);
  return null;
}

function unread(number, error) {
  process.exitCode = 1;
  console.error(`#${number} could not be read; skipped. ${reason(error)}`);
}

function cards(repo, number) {
  const [owner, name] = repo.split('/');
  return json(['api', 'graphql', '-f', `query=${ITEMS}`, '-f', `owner=${owner}`, '-f', `name=${name}`, '-F', `number=${number}`])
    .data.repository.issue.projectItems.nodes;
}

function move(card, target, apply) {
  const title = card.project.title;
  const field = card.project.field;
  const current = card.fieldValueByName?.name;
  const rank = current ? RANK[current.toLowerCase()] : -1;
  if (rank === undefined) return `${title}: unrecognized status ${current}; card left alone.`;
  const find = status => field?.options.find(option => option.name.toLowerCase() === status);
  const option = find(target) ?? (target === 'in review' ? find('in progress') : undefined);
  if (!option) return `${title}: no ${target} status; card left alone.`;
  if (RANK[option.name.toLowerCase()] <= rank) return `${title}: card stays ${current}.`;
  if (apply) {
    gh(['project', 'item-edit', '--id', card.id, '--project-id', card.project.id, '--field-id', field.id, '--single-select-option-id', option.id]);
  }
  return `${title}: ${current ?? 'no status'} → ${option.name}.`;
}

function comment(repo, number, pr, verified, apply) {
  const marker = `<!-- sync-tracking:pr-${pr.number} -->`;
  const merged = pr.state === 'MERGED';
  const { login } = json(['api', 'user']);
  const existing = json(['api', '--paginate', '--slurp', `repos/${repo}/issues/${number}/comments`]).flat()
    .find(entry => entry.user.login === login && entry.body.startsWith(marker));
  const done = merged && (verified || existing?.body.includes(VERIFIED));
  let state = pr.isDraft ? 'is in progress as a draft.' : 'is ready for review.';
  if (merged) state = `is merged. ${done ? VERIFIED : 'Done when is not yet verified.'}`;
  const body = `${marker}\n${pr.url} ${state}`;
  if (existing?.body === body) return `#${number}: progress comment is current.`;
  if (apply) {
    const target = existing ? ['-X', 'PATCH', `repos/${repo}/issues/comments/${existing.id}`] : [`repos/${repo}/issues/${number}/comments`];
    gh(['api', ...target, '-f', `body=${body}`]);
  }
  return `#${number}: ${existing ? 'update' : 'add'} comment "${pr.url} ${state}"`;
}

function sync(id, { verified, apply }) {
  const pr = json(['pr', 'view', id, '--json', PR_FIELDS]);
  const { repo, same, other } = references(pr);
  for (const reference of other) console.log(`${reference} is in another repository; not updated.`);
  if (pr.state === 'CLOSED') return console.log('PR closed without merging; nothing to sync.');
  if (!same.length) return console.log('No issue in this repository is referenced; nothing to sync.');
  let target = pr.isDraft ? 'in progress' : 'in review';
  if (pr.state === 'MERGED') target = verified ? 'done' : undefined;
  for (const number of same) {
    let found;
    try {
      found = issue(repo, number);
    } catch (error) {
      unread(number, error);
    }
    if (!found) continue;
    console.log(comment(repo, number, pr, verified, apply));
    if (!target) {
      const items = found.body?.match(/^\s*[-*] \[[ x]\].*$/gim) ?? [];
      console.log([`#${number}: check these against the merge, then rerun with --verified. Card not moved.`, ...items].join('\n'));
    }
    try {
      const onBoards = cards(repo, number);
      if (!onBoards.length) console.log(`#${number}: not on a project board.`);
      else if (target) for (const card of onBoards) console.log(move(card, target, apply));
      else for (const card of onBoards) console.log(`${card.project.title}: card is ${card.fieldValueByName?.name ?? 'unset'}.`);
    } catch (error) {
      process.exitCode = 1;
      console.error(`#${number}: the board was not checked. ${reason(error)}`);
    }
  }
  if (!apply) console.log('Preview only. Rerun with --apply to write.');
}

function sweep() {
  const merged = json(['pr', 'list', '--state', 'merged', '--search', 'sort:updated-desc', '--limit', String(SWEEP_LIMIT), '--json', PR_FIELDS]);
  console.log(`Checking the ${SWEEP_LIMIT} most recently updated merged pull requests.`);
  for (const pr of merged) {
    const { repo, same } = references(pr);
    for (const number of same) {
      try {
        if (!issue(repo, number)) continue;
        for (const card of cards(repo, number)) {
          const status = card.fieldValueByName?.name ?? 'unset';
          if (status.toLowerCase() !== 'done') console.log(`${pr.url} → #${number} is ${status} on ${card.project.title}.`);
        }
      } catch (error) {
        unread(number, error);
      }
    }
  }
}

function main(args) {
  const flags = new Set(args.filter(arg => arg.startsWith('--')));
  const ids = args.filter(arg => !arg.startsWith('--'));
  const known = [...flags].every(flag => ['--apply', '--verified', '--sweep'].includes(flag));
  if (!known || (flags.has('--sweep') ? args.length !== 1 : ids.length !== 1)) {
    console.error(USAGE);
    process.exitCode = 1;
  } else if (flags.has('--sweep')) sweep();
  else sync(ids[0], { verified: flags.has('--verified'), apply: flags.has('--apply') });
}

try {
  main(process.argv.slice(2));
} catch (error) {
  process.exitCode = 1;
  console.error(`Sync stopped. ${reason(error)} Rerunning is safe.`);
}
