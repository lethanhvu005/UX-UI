const fs = require('node:fs');
const path = require('node:path');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]
  );
}
const files = ['App.jsx', 'index.js', ...walk('src')].filter(f => /\.(jsx?|tsx?)$/.test(f));
let errors = 0;
for (const file of files) {
  try {
    const ast = parser.parse(fs.readFileSync(file, 'utf8'), {
      sourceType: 'module',
      plugins: /\.tsx?$/.test(file) ? ['jsx', 'typescript'] : ['jsx'],
    });
    // A valid JSX parse is not enough: an unbound capitalized component
    // crashes only when its render branch runs (for example BinChoice).
    traverse(ast, {
      JSXOpeningElement(p) {
        let name = p.node.name;
        const member = name.type === 'JSXMemberExpression';
        while (name.type === 'JSXMemberExpression') name = name.object;
        if (name.type !== 'JSXIdentifier' || name.name === 'this') return;
        if (!member && !/^[A-Z]/.test(name.name)) return;
        if (p.scope.getBinding(name.name)) return;
        errors++;
        console.error(file + ':' + (name.loc?.start.line ?? '?') +
          ': undefined JSX component ' + name.name + ' (missing import or declaration)');
      },
    });
  } catch (e) {
    errors++;
    console.error(file + ': ' + e.message);
  }
}
if (errors) process.exit(1);
console.log(`SOURCE_CHECK_SUCCESS: ${files.length} source files parsed and JSX component bindings checked`);
