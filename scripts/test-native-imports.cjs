// Regression for Expo Go's startup crash from re-exporting all react-native APIs.
// Uses the installed native Metro transform and Fast Refresh registration code.
// This does not replace testing on a physical Android/iOS device.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const babel = require('@babel/core');
const parser = require('@babel/parser');
const traverse = require('@babel/traverse').default;
const { importExportLiveBindingsPlugin } = require('@expo/metro-config/build/transform-plugins/importExportLiveBindings');

const root = path.resolve(__dirname, '..');
const sourcePath = path.join(root, 'src/primitives.jsx');
const source = fs.readFileSync(sourcePath, 'utf8');
const parse = code => parser.parse(code, { sourceType: 'unambiguous', plugins: ['jsx'] });
const runtimeSource = fs.readFileSync(require.resolve('@expo/cli/build/metro-require/require.js'), 'utf8');
const runtimeFunctions = new Map();
traverse(parse(runtimeSource), {
  VariableDeclarator(p) {
    if (['isSpecifierSafeToCheck', 'registerExportsForReactRefresh'].includes(p.node.id.name)) {
      runtimeFunctions.set(p.node.id.name, runtimeSource.slice(p.node.init.start, p.node.init.end));
    }
  },
});
assert.equal(runtimeFunctions.size, 2, 'Installed Expo runtime must expose the tested Fast Refresh functions');
const registerForRefresh = vm.runInNewContext(`
  const isSpecifierSafeToCheck = ${runtimeFunctions.get('isSpecifierSafeToCheck')};
  (${runtimeFunctions.get('registerExportsForReactRefresh')})
`);

function nativeTransform(code, platform) {
  // Expo first keeps ESM intact, then Metro applies its live-bindings transform.
  // Plain Babel CommonJS alone would miss the development-runtime failure.
  const first = babel.transformSync(code, {
    filename: sourcePath, configFile: false, babelrc: false, ast: true,
    presets: [['babel-preset-expo', { platform }]],
    caller: { name: 'metro', platform, supportsStaticESM: true, dev: true },
  });
  return babel.transformFromAstSync(first.ast, first.code, {
    filename: sourcePath, configFile: false, babelrc: false,
    plugins: [[importExportLiveBindingsPlugin, { performConstantFolding: false }]],
  }).code;
}

const apiNames = new Set();
traverse(parse(source), {
  ImportDeclaration(p) {
    if (p.node.source.value === 'react-native') {
      for (const s of p.node.specifiers) if (s.imported) apiNames.add(s.imported.name);
    }
  },
  ExportNamedDeclaration(p) {
    if (p.node.source?.value === 'react-native') {
      for (const s of p.node.specifiers) apiNames.add(s.local.name);
    }
  },
});

function evaluate(code) {
  const touchedUnsupported = [];
  const native = {};
  for (const name of apiNames) {
    let value = function NativeComponent() {};
    if (name === 'Dimensions') value = { get: () => ({ width: 390, height: 844 }), addEventListener: () => ({ remove() {} }) };
    if (name === 'StyleSheet') value = { flatten: x => x, create: x => x, absoluteFill: {} };
    if (name === 'useWindowDimensions') value = () => ({ width: 390, height: 844 });
    if (name === 'Platform') value = { OS: 'android', select: x => x.android ?? x.default };
    Object.defineProperty(native, name, { enumerable: true, get: () => value });
  }
  Object.defineProperty(native, 'Clipboard', { enumerable: true, get() { touchedUnsupported.push('Clipboard'); return {}; } });
  Object.defineProperty(native, 'PushNotificationIOS', { enumerable: true, get() { touchedUnsupported.push('PushNotificationIOS'); throw new Error('UNSUPPORTED_NATIVE_MODULE_SENTINEL'); } });
  const exported = {};
  const sandbox = {
    exports: exported,
    require(id) {
      if (id === 'react-native') return native;
      if (id === 'expo-linear-gradient') return { LinearGradient: function LinearGradient() {} };
      if (id === './theme') return { useTheme: () => ({ dark: false }), themeStyle: x => x, themeColor: x => x };
      return require(id);
    },
  };
  vm.runInNewContext(code, sandbox, { filename: 'native-primitives-test.js' });
  return {
    exported, touchedUnsupported,
    register() { registerForRefresh({ register() {} }, exported, 'src/primitives.jsx'); },
  };
}

const files = [path.join(root, 'App.jsx')];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.jsx?$/.test(full)) files.push(full);
  }
}
walk(path.join(root, 'src'));
const consumers = new Set();
for (const file of files) {
  traverse(parse(fs.readFileSync(file, 'utf8')), {
    ImportDeclaration(p) {
      if (p.node.source.value === 'react-native') {
        assert.ok(!p.node.specifiers.some(s => s.type === 'ImportNamespaceSpecifier'), `Avoid React Native wildcard imports: ${file}`);
      }
      if (/\/primitives$/.test(p.node.source.value)) {
        for (const s of p.node.specifiers) if (s.imported) consumers.add(s.imported.name);
      }
    },
    ExportAllDeclaration(p) {
      assert.notEqual(p.node.source.value, 'react-native', `Avoid React Native wildcard exports: ${file}`);
    },
  });
}

// Optional argument permits checking the actual pre-fix file during diagnosis.
const legacyIndex = process.argv.indexOf('--legacy');
const negativeControl = legacyIndex >= 0
  ? fs.readFileSync(path.resolve(process.argv[legacyIndex + 1]), 'utf8')
  : "import * as Native from 'react-native'; export * from 'react-native'; export const WrappedView = Native.View;";
for (const platform of ['android', 'ios']) {
  const before = evaluate(nativeTransform(negativeControl, platform));
  assert.throws(() => before.register(), /UNSUPPORTED_NATIVE_MODULE_SENTINEL/, `${platform}: wildcard exports must reproduce the startup failure`);
  assert.deepEqual(before.touchedUnsupported, ['Clipboard', 'PushNotificationIOS']);
  const after = evaluate(nativeTransform(source, platform));
  assert.doesNotThrow(() => after.register(), `${platform}: fixed module must register without unused native APIs`);
  assert.deepEqual(after.touchedUnsupported, []);
  for (const name of consumers) assert.notEqual(after.exported[name], undefined, `${platform}: missing primitives export ${name}`);
  assert.equal(after.exported.Dimensions.get('window').width, 390);
}
console.log(`NATIVE_IMPORT_TEST_SUCCESS: Android/iOS native Metro + Fast Refresh reproduced the wildcard crash; explicit APIs pass; ${consumers.size} used exports remain available.`);
