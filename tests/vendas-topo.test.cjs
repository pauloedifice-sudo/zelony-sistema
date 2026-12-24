const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = arquivo => fs.readFileSync(path.join(root, arquivo), 'utf8');

test('trocar de venda volta o card para o começo; clicar na mesma mantém a rolagem', () => {
  const corpo = { scrollTop: 300 };
  const ctx = vm.createContext({
    console, curVId: 1,
    showVDetail(id) { ctx.curVId = id; },
    document: { getElementById: id => id === 'vd-body' ? corpo : null }
  });
  vm.runInContext(ler('js/vendas-visual.js'), ctx, { filename: 'js/vendas-visual.js' });
  ctx.vxAbrirVenda(1);
  assert.equal(corpo.scrollTop, 300);
  ctx.vxAbrirVenda(2);
  assert.equal(ctx.curVId, 2);
  assert.equal(corpo.scrollTop, 0);
});

test('abrir uma venda nunca esconde etapas nem filtros', () => {
  for (const arquivo of ['css/styles.css', 'js/vendas-visual.js', 'js/vendas.js', 'js/app.js', 'index.html']) {
    assert.doesNotMatch(ler(arquivo), /vx-foco|vxDefinirFoco|vxBotaoFoco/, arquivo);
  }
  assert.match(ler('js/vendas.js'), /onclick="vxAbrirVenda\(\$\{v\.id\}\)"/);
});
