// Desenvolvimento: Cieslak Sistemas
// Testes sem telemóvel (doc 342): node scripts/test-app.cjs [frases.json]. Cobre o tradutor, o dicionário embutido e a picagem seguida.
// `frases.json` (opcional) = {frase: {en, fr, es}} (tradução ou null) calculado por app/pwa_language.py, para garantir que as duas versões dão o mesmo.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const root = path.join(__dirname, '..', 'src');
function load(file) {
  const js = ts.transpileModule(fs.readFileSync(path.join(root, file), 'utf8'), { compilerOptions: { module: 'commonjs', target: 'es2020' } }).outputText;
  const module = { exports: {} };
  new Function('module', 'exports', 'require', js)(module, module.exports, require);
  return module.exports;
}

const { createTranslator, isDictionary } = load('i18n/translator.ts');
const english = JSON.parse(fs.readFileSync(path.join(root, 'i18n/en.json'), 'utf8'));
const translate = createTranslator(english);

assert.ok(isDictionary(english));
for (const bad of [null, [], {}, { datas: {}, ligacoes: {}, textos: {} }, { datas: {}, ligacoes: {}, textos: { a: 1 } }]) assert.equal(isDictionary(bad), false);
assert.equal(translate('Hoje'), 'Today');
assert.equal(translate('Maria Abril dos Santos'), null, 'nomes ficam como estão');
assert.equal(translate('Registar saída'), 'Clock out', 'o botão de picar nunca pode dizer «Log out»');
assert.equal(translate('Mensagem livre escrita pelo RH.'), null);
const slots = (text) => (text.match(/\{[an]\d?\}/g) ?? []).sort().join();
const translators = { en: translate };
for (const code of ['en', 'fr', 'es']) {
  const data = JSON.parse(fs.readFileSync(path.join(root, `i18n/${code}.json`), 'utf8'));
  assert.ok(isDictionary(data));
  assert.deepEqual(Object.keys(data.textos), Object.keys(english.textos), `frases diferentes: ${code}`);
  for (const [source, target] of Object.entries(data.textos)) assert.equal(slots(target), slots(source), `${code}: ${source}`);
  translators[code] = createTranslator(data);
  assert.notEqual(translators[code]('Registar saída'), translators[code]('Sair'), code);
}

const { repeatFromError, repeatFromMemory, repeatTexts, REPEAT_LIMIT_MS } = load('repeatPunch.ts');
const ask = { tipo: 'saida', ultimo_tipo: 'entrada', segundos: 40, hora: '08:00' };
assert.deepEqual(repeatFromError(409, { confirmar: ask }), ask);
assert.equal(repeatFromError(409, { erro: 'outra pessoa' }), null);
assert.equal(repeatFromError(400, { confirmar: ask }), null);
const last = { tipo: 'entrada', hora: '08:00', at: 1000000 };
assert.deepEqual(repeatFromMemory(last, 'saida', last.at + 40000), ask);
assert.equal(repeatFromMemory(last, 'saida', last.at + REPEAT_LIMIT_MS), null);
assert.equal(repeatFromMemory(last, 'saida', last.at - 1), null, 'relógio atrasado não pergunta');
assert.equal(repeatFromMemory(last, 'entrada', last.at + 10), null);
assert.equal(repeatFromMemory(null, 'saida', last.at), null);
for (const pair of [['entrada', 'saida'], ['saida', 'entrada']]) for (const segundos of [0, 1, 40, 75]) {
  for (const text of Object.values(repeatTexts({ ultimo_tipo: pair[0], tipo: pair[1], segundos, hora: '08:00' }))) for (const code of Object.keys(translators)) assert.ok(translators[code](text), `sem tradução em ${code}: ${text}`);
}

const { placeLine } = load('employee/placeText.ts');
const meters = (value) => `${value} m`;
const noSite = 'Sem local fixo: a sua posição fica registada em cada picagem.';
const lines = [
  [null, false, 'A confirmar a sua posição…', false],
  [null, true, 'Sem ligação para confirmar o local', true],
  [{ dentro: null, bloqueio: false, mensagem: noSite }, false, noSite, false], // ficava preso em «A confirmar a sua posição»
  [{ dentro: null, bloqueio: false, mensagem: noSite }, true, noSite, false],
  [{ dentro: true, bloqueio: false, distancia: 12 }, false, 'No raio do posto · 12 m', false],
  [{ dentro: false, bloqueio: false, distancia: 300 }, false, 'Está a 300 m do local', true],
];
for (const [place, unreachable, text, warn] of lines) {
  assert.deepEqual(placeLine(place, unreachable, meters), { text, warn });
  for (const code of Object.keys(translators)) assert.ok(translators[code](text), `sem tradução em ${code}: ${text}`);
}

// A Apple recusa apps que falem de outros sistemas: «Android» só em comentários, no nome técnico ou dentro de Platform.OS === 'android'.
for (const file of ['employee/location.ts', 'employee/screens/LocationIntroScreen.tsx', 'employee/screens/ProfileScreen.tsx', 'employee/screens/RequestsScreen.tsx']) {
  const code = fs.readFileSync(path.join(root, file), 'utf8').replace(/^\s*(\/\/|\*|\/\*).*$/gm, '').replace(/\s\/\/ .*$/gm, '');
  assert.ok(!/\bAndroid\b/.test(code), `«Android» num texto de ${file}`);
}

let compared = 0;
if (process.argv[2]) for (const [text, expected] of Object.entries(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')))) {
  for (const [code, value] of Object.entries(expected)) {
    assert.equal(translators[code](text), value, `${code}: ${text}`);
    compared += 1;
  }
}
console.log(`OK: ${Object.keys(english.textos).length} textos em 3 línguas, ${compared} frases comparadas com o servidor`);
