const fs = require('node:fs');

const formats = {
  issue: [
    ['Why', 'Explain the current situation and why it matters.', true],
    ['What changes', 'Describe the intended change in product terms.', true],
    ['Done when', '- [ ] Name an observable outcome.', true],
    ['Out of scope', 'Clarify a likely misunderstanding about scope.'],
    ['Open questions', 'Name decisions still needed.'],
  ],
  pr: [
    ['Summary', 'Explain what changes and why it matters.', true],
    ['Changes', 'Describe the effects a reviewer should notice.', true],
    ['Visuals', 'Add captioned, shareable evidence when it helps.'],
    ['Verification', 'Report checks and observed results. Say why if nothing ran.', true],
    ['Review notes', 'Call out a risk, tradeoff, or review focus.'],
    ['Rollout', 'Describe any required migration or deployment order.'],
  ],
};

function template(kind) {
  return formats[kind].map(([heading, prompt, required]) =>
    `## ${heading}\n\n<!-- ${required ? 'Required' : 'Optional; omit if unused'}: ${prompt} -->`).join('\n\n');
}

function validate(kind, title, body) {
  if (!title.trim() || /[\r\n]/.test(title)) return 'Use a nonempty, single-line GitHub title.';
  if (/<!--|^\s*(?:[-*]\s*)?<[^>]+>\s*$/m.test(body)) return 'Remove leftover template prompts from the body.';
  const sections = new Map();
  let current;
  let fence;
  const order = formats[kind].map(([heading]) => heading);
  for (const line of body.split(/\r?\n/)) {
    const marker = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (marker && !fence) fence = marker[1];
    else if (marker && marker[1][0] === fence?.[0] && marker[1].length >= fence.length && !marker[2].trim()) fence = undefined;
    else if (!fence && /^#\s/.test(line)) return 'Use the GitHub title instead of an H1 in the body.';
    else if (!fence && line.startsWith('## ')) {
      current = line.slice(3).trim();
      if (!order.includes(current)) return `Unexpected ## ${current}. Use ### for subsections.`;
      if (sections.has(current)) return `Keep only one ## ${current} section.`;
      sections.set(current, []);
    } else if (current && !/^\s*#/.test(line)) sections.get(current).push(line);
  }
  for (const [heading, prompt, required] of formats[kind]) {
    if (required && !sections.has(heading)) return `Missing ## ${heading}. ${prompt}`;
    if (sections.has(heading) && !sections.get(heading).join('').trim()) return `Fill in ## ${heading}. ${prompt}`;
  }
  if ([...sections.keys()].some((heading, index, keys) => index && order.indexOf(heading) < order.indexOf(keys[index - 1]))) {
    return `Put sections in this order: ${order.join(' → ')}. Omit unused optional sections.`;
  }
  return null;
}

module.exports = { validate };

if (require.main === module) {
  const [action, kind, title, file] = process.argv.slice(2);
  if (!Object.hasOwn(formats, kind) || !(action === 'template' || (action === 'check' && title !== undefined && file))) {
    process.stderr.write('Usage: github-draft.cjs template <issue|pr> or check <issue|pr> <title> <body-file|->\n');
    process.exitCode = 1;
  } else if (action === 'template') {
    process.stdout.write(`${template(kind)}\n`);
  } else {
    try {
      const problem = validate(kind, title, fs.readFileSync(file === '-' ? 0 : file, 'utf8'));
      if (problem) throw new Error(problem);
    } catch (error) {
      process.stderr.write(`${error.message} Read ~/.agents/skills/writing/SKILL.md before revising.\n`);
      process.exitCode = 1;
    }
  }
}
