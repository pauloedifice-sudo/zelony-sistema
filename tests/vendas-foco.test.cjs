const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = arquivo => fs.readFileSync(path.join(root, arquivo), 'utf8');

function montar() {
  const classes = new Set();
  const ouvintes = {};
  const pagina = {
    scrollTop: 0, querySelector: () => null,
    classList: { contains: c => classes.has(c), toggle: (c, v) => v ? classes.add(c) : classes.delete(c) }
  };
  let modalAberto = false;
  const ctx = vm.createContext({
    console, curVId: null, zUiText: t => t,
    showVDetail(id) { ctx.curVId = id; },
    document: {
      addEventListener: (tipo, fn) => { ouvintes[tipo] = fn; },
      getElementById: id => id === 'mod-vendas' ? pagina : null,
      querySelector: () => modalAberto ? {} : null
    }
  });
  vm.runInContext(ler('js/vendas-visual.js'), ctx, { filename: 'js/vendas-visual.js' });
  const tecla = (key, tagName = 'BODY') => ouvintes.keydown({ key, target: { tagName } });
  return { ctx, tecla, foco: () => classes.has('vx-foco'), modal: v => { modalAberto = v; } };
}

test('clicar numa venda abre o card em foco e Esc volta para a visao geral', () => {
  const { ctx, tecla, foco } = montar();
  assert.equal(foco(), false);
  ctx.vxAbrirVenda(7);
  assert.equal(ctx.curVId, 7);
  assert.equal(foco(), true);
  assert.match(ctx.vxBotaoFocoHTML(), /Reduzir venda/);
  tecla('Escape');
  assert.equal(foco(), false);
  assert.match(ctx.vxBotaoFocoHTML(), /Ampliar venda/);
});

test('Esc nao sai do foco com modal aberto nem enquanto a pessoa digita', () => {
  const { ctx, tecla, foco, modal } = montar();
  ctx.vxAbrirVenda(7);
  tecla('Escape', 'TEXTAREA');
  assert.equal(foco(), true);
  modal(true);
  tecla('Escape');
  assert.equal(foco(), true);
});

test('a linha da lista abre em foco', () => {
  assert.match(ler('js/vendas.js'), /onclick="vxAbrirVenda\(\$\{v\.id\}\)"/);
});
