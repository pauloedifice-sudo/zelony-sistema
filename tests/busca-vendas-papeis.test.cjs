// Busca de Vendas / Comissão acha a pessoa em qualquer papel da venda.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const vendasSource = fs.readFileSync(path.join(root, 'js/vendas.js'), 'utf8').replace(/\r\n/g, '\n');

function sourceFunction(source, name) {
  const start = source.search(new RegExp('^function ' + name + '\\(', 'm'));
  assert.ok(start >= 0, `Funcao nao encontrada: ${name}`);
  const corpo = start + source.slice(start).search(/\)\s*\{/) + 1;
  let depth = 0, started = false;
  for (let i = corpo; i < source.length; i++) {
    if (source[i] === '{') { depth++; started = true; }
    if (source[i] === '}') depth--;
    if (started && depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Fim nao encontrado: ${name}`);
}

function contexto() {
  const ctx = vm.createContext({
    USUARIOS: [
      { id: 10, nome: 'HEITOR SOUZA', status: 'Ativo' },
      { id: 20, nome: 'RAFAEL LIMA', status: 'Inativo' },
      { id: 30, nome: 'ANA PAULA NOVO NOME', status: 'Ativo' }
    ]
  });
  vm.runInContext('const VENDA_PAPEIS_BUSCA=' + vendasSource.match(/const VENDA_PAPEIS_BUSCA=(\[[^\]]*\]);/)[1] + ';', ctx);
  for (const nome of ['normalizarTextoBusca', 'chavesNomePessoa', 'campoVendaBatePessoa', 'obterMetaCorretorVenda',
    'getUsuarioCorretorVenda', 'vendaVinculoId', 'usuarioPorIdCadastro', 'getUsuarioCorretorDaVenda',
    'vendaTextosBusca', 'vendaBateBusca']) {
    vm.runInContext(sourceFunction(vendasSource, nome), ctx);
  }
  return ctx;
}

const vendas = [
  { id: 1, cliente: 'JOÃO', produto: 'VENEZA', construtora: 'MRV', corretor: 'HEITOR SOUZA', corretorId: 10, gerente: 'OUTRO', diretor: 'RAFAEL LIMA', diretorId: 20 },
  { id: 2, cliente: 'MARIA', produto: 'X', construtora: 'Y', corretor: 'CARLOS', gerente: 'HEITOR SOUZA', gerenteId: 10, diretor: 'FULANO' },
  { id: 3, cliente: 'PEDRO', produto: 'X', construtora: 'Y', corretor: 'CARLOS', capitao: 'RAFAEL LIMA', diretor2: 'Z' },
  { id: 4, cliente: 'LUCAS', produto: 'X', construtora: 'Y', corretor: 'CARLOS', gerente: 'ANA PAULA', gerenteId: 30 },
  { id: 5, cliente: 'JOSÉ', produto: 'X', construtora: 'Y', corretor: 'CARLOS', diretor2: 'RAFAEL LIMA' }
];

test('acha a pessoa como corretor, gerente, capitão, diretor e diretor 2', () => {
  const ctx = contexto();
  const busca = q => vendas.filter(v => ctx.vendaBateBusca(v, q)).map(v => v.id);
  assert.deepEqual(busca('heitor'), [1, 2]);
  assert.deepEqual(busca('Rafael'), [1, 3, 5]);
  assert.deepEqual(busca('carlos'), [2, 3, 4, 5]);
});

test('usa o nome atual do cadastro pelo número e ignora acento', () => {
  const ctx = contexto();
  const busca = q => vendas.filter(v => ctx.vendaBateBusca(v, q)).map(v => v.id);
  assert.deepEqual(busca('novo nome'), [4]);
  assert.deepEqual(busca('joao'), [1]);
  assert.deepEqual(busca('veneza'), [1]);
  assert.deepEqual(busca('   '), [1, 2, 3, 4, 5]);
});
