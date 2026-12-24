const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ler = arquivo => fs.readFileSync(path.join(__dirname, '..', arquivo), 'utf8');

function montar(usuarios) {
  const cont = { innerHTML: '', classList: { contains: () => false } };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, Intl, role: 'dir', USUARIOS: usuarios, VENDAS: [],
    document: { getElementById: id => (id === 'rh-dashboard-content' ? cont : null), activeElement: null },
    zSetState() {}, zRegisterModule() {},
    zUiText: valor => valor,
    zUiHtml: valor => String(valor).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
    ini: nome => nome.slice(0, 2).toUpperCase(),
    fmtK: valor => `R$ ${valor}`,
    formatarDataLocal: data => data.toISOString().slice(0, 10),
    getPerfil: perfil => ({ Corretor: 'cor', Diretor: 'dir' })[perfil],
    usuarioStatusPadrao: status => status || 'Ativo'
  });
  vm.runInContext(ler('js/rh.js'), ctx);
  vm.runInContext(ler('js/rh-visual.js'), ctx);
  return { ctx, cont };
}

const completo = { unidade: 'Matriz', equipe: 'MASTER', status: 'Ativo', perfil: 'Corretor', tel: '1', banco: 'B', conta: '1', pixTipo: 'cpf', pix: '1' };

test('Dash RH lista só quem está ativo e com cadastro incompleto', () => {
  const { ctx, cont } = montar([
    { ...completo, id: 1, nome: 'Pessoa Completa' },
    { ...completo, id: 2, nome: 'Falta Pix', pix: '' },
    { ...completo, id: 3, nome: 'Saiu Sem Pix', pix: '', status: 'Inativo' }
  ]);
  ctx.renderRhDashboard();
  assert.match(cont.innerHTML, /rhxAbrirPessoa\(2\)/);
  assert.doesNotMatch(cont.innerHTML, /rhxAbrirPessoa\((1|3)\)/);
  ctx.rhxSetFoco('banco');
  assert.doesNotMatch(cont.innerHTML, /rhxAbrirPessoa\(2\)/);
});

test('Dash RH monta as três abas e escapa nomes digitados', () => {
  const { ctx, cont } = montar([{ ...completo, id: 1, nome: '<img src=x>', equipe: '<b>X</b>' }]);
  ['visao_geral', 'producao', 'historico_status'].forEach(aba => {
    ctx.rhSetFiltro('aba', aba);
    assert.ok(cont.innerHTML.includes('rhx-hero'));
    assert.ok(!cont.innerHTML.includes('<img src=x>') && !cont.innerHTML.includes('<b>X</b>'), aba);
  });
});
