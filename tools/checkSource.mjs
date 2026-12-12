import { globSync, readFileSync } from 'node:fs';
import { parseSync } from 'oxc-parser';

const sources = globSync(['src/**/*.ts', 'tools/**/*.ts', 'tools/**/*.mjs', '*.config.ts']);
const errors = [];
for (const path of sources) {
  const source = readFileSync(path, 'utf8');
  const parsed = parseSync(path, source);
  if (parsed.errors.length) throw new Error(path + ' ' + parsed.errors[0].message);
  const comment = parsed.comments[0];
  if (comment) {
    const line = source.slice(0, comment.start).split('\n').length;
    errors.push(path + ':' + line);
  }
  if (path.endsWith('.frag.ts') && /\/\*|\/\//.test(source)) errors.push(path);
}
for (const path of ['index.html', 'social/card.html']) {
  if (/<!--|\/\*/.test(readFileSync(path, 'utf8'))) errors.push(path);
}
if (/^\s*#/m.test(readFileSync('tools/prepare_social.py', 'utf8'))) errors.push('tools/prepare_social.py');
if (errors.length) throw new Error('Remove source comments in ' + errors.join(', '));
