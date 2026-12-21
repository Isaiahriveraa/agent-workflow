import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

function isTemplate(file, target) {
  if (file === 'skills/grill-with-docs/CONTEXT-FORMAT.md') {
    return /^\.\/src\/(ordering|billing|fulfillment)\/CONTEXT\.md$/.test(target);
  }
  return file.startsWith('skills/icm-architect/assets/templates/') &&
    (/\{(slug|file|name)\}/.test(target) || (file.endsWith('/entry.md') && target === 'setup/questionnaire.md'));
}

function* proseLines(body) {
  let fence;
  for (const [index, line] of body.split(/\r?\n/).entries()) {
    const marker = line.match(/^ {0,3}(`{3,}|~{3,})/)?.[1];
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = undefined;
    } else if (marker) {
      fence = marker;
    } else {
      yield [index + 1, line];
    }
  }
}

function hasHeading(body, anchor) {
  for (const [, line] of proseLines(body)) {
    const title = line.match(/^#{1,6} (.+)$/)?.[1];
    if (title?.toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-') === anchor) return true;
  }
  return false;
}

function resolves(root, file, link, skill) {
  if (skill) {
    return statSync(path.join(root, 'skills', skill, 'SKILL.md'), { throwIfNoEntry: false })?.isFile();
  }
  if (/^(?:[a-z]+:|\/\/)/i.test(link) || isTemplate(file, link)) return true;
  const [relative, anchor] = link.split('#');
  const dest = path.resolve(root, relative ? path.join(path.dirname(file), relative) : file);
  if (!statSync(dest, { throwIfNoEntry: false })) return false;
  return !anchor || !dest.endsWith('.md') || hasHeading(readFileSync(dest, 'utf8'), anchor);
}

export function brokenReferences(root, file, body) {
  const errors = [];
  for (const [number, line] of proseLines(body)) {
    for (const [, link, skill] of line.matchAll(/\]\(([^)\s]+)\)|\/skill:([\w-]+)/g)) {
      if (!resolves(root, file, link, skill)) {
        errors.push(`${file}:${number}: ${link ?? `/skill:${skill}`}`);
      }
    }
  }
  return errors;
}
