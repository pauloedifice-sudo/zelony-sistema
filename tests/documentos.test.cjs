const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = arquivo => fs.readFileSync(path.join(root, arquivo), 'utf8');

function montar(role, documentos) {
  const wrap = { innerHTML: '' };
  const ctx = vm.createContext({
    console, Date, URL, Set, Blob, window: {}, setTimeout, clearTimeout,
    localStorage: { getItem: () => null, setItem: () => {} },
    document: { addEventListener: () => {}, activeElement: null, getElementById: id => id === 'documentos-content' ? wrap : null },
    role, RD: { cor: { role: 'Corretor' }, cap: { role: 'Capitao' }, dir: { role: 'Diretor' } },
    DOCUMENTOS: documentos, zSetState() {}, zRegisterModule() {}, showToast() {}, salvarLS() {}
  });
  ['js/utils.js', 'js/documentos-visual.js', 'js/documentos.js'].forEach(arquivo => vm.runInContext(ler(arquivo), ctx, { filename: arquivo }));
  ctx.renderDocumentos();
  return { ctx, wrap };
}

const hoje = new Date().toISOString();
const lista = () => [
  { id: 1, titulo: 'Contrato <b>x</b>', categoria: 'Contratos', size: 2516582, atualizadoEm: hoje, perfisPermitidos: [] },
  { id: 2, titulo: 'Comissões', categoria: 'Diretoria', size: 1000, atualizadoEm: hoje, perfisPermitidos: ['dir', 'cap'] }
];
const cartoes = wrap => (wrap.innerHTML.match(/<article class="dcx-card"/g) || []).length;

test('corretor nao ve documento restrito, nem a categoria dele, nem botoes de gestao', () => {
  const { wrap } = montar('cor', lista());
  assert.equal(cartoes(wrap), 1);
  assert.doesNotMatch(wrap.innerHTML, /Comissões|Diretoria/);
  assert.doesNotMatch(wrap.innerHTML, /abrirModalDocumento|excluirDocumento/);
});

test('gestor ve tudo, com os perfis do documento restrito e as acoes', () => {
  const { wrap } = montar('dir', lista());
  assert.equal(cartoes(wrap), 2);
  assert.match(wrap.innerHTML, /Visível para Diretor, Capitão/);
  assert.match(wrap.innerHTML, /excluirDocumento\('id:2'\)/);
  assert.match(wrap.innerHTML, /2,4 MB/);
});

test('titulo do documento e escapado', () => {
  const { wrap } = montar('dir', lista());
  assert.doesNotMatch(wrap.innerHTML, /<b>x<\/b>/);
  assert.match(wrap.innerHTML, /Contrato &lt;b&gt;x&lt;\/b&gt;/);
});

test('busca ignora acento e filtro de categoria que sumiu volta para todos', () => {
  const { ctx, wrap } = montar('dir', lista());
  ctx.setDBusca('comissoes');
  assert.equal(cartoes(wrap), 1);
  ctx.setDBusca('');
  ctx.setDCategoria('Diretoria');
  assert.equal(cartoes(wrap), 1);
  ctx.DOCUMENTOS.pop();
  ctx.renderDocumentos();
  assert.equal(cartoes(wrap), 1);
  assert.match(wrap.innerHTML, /Contratos/);
});

test('apostrofo no titulo ou na categoria nao quebra os botoes', () => {
  const doc = { titulo: "Caixa d'água", categoria: "D'Ávila", arquivoNome: 'a.pdf', size: 10, atualizadoEm: hoje };
  const { ctx, wrap } = montar('dir', [doc]);
  const acoes = [...wrap.innerHTML.matchAll(/onclick="([^"]+)"/g)].map(m => m[1]);
  acoes.forEach(acao => assert.doesNotThrow(() => new vm.Script(acao), acao));
  assert.equal(ctx.getDocumentoPorToken(ctx.documentoToken(doc)), doc);
});
