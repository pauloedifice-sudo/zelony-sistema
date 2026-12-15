const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = rel => fs.readFileSync(path.join(root, rel), 'utf8').replace(/\r\n/g, '\n');
const utilsSource = ler('js/utils.js');
const vendasSource = ler('js/vendas.js');
const agendaSource = ler('js/agendamentos-base.js');
const finRenderSource = ler('js/financeiro-render.js');
const alertaSource = ler('supabase/functions/contrato-pendencias-alerta/index.ts');
const indexSource = ler('index.html');

function sourceFunction(source, name) {
  const declarations = [...source.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))];
  assert.ok(declarations.length, `Funcao nao encontrada: ${name}`);
  const start = declarations.at(-1).index;
  let depth = 0;
  let started = false;
  for (let index = start; index < source.length; index++) {
    if (source[index] === '{') { depth++; started = true; }
    if (source[index] === '}') depth--;
    if (started && depth === 0) return source.slice(start, index + 1);
  }
  throw new Error(`Fim da funcao nao encontrado: ${name}`);
}

function contextoUnidades(extra = {}) {
  const ctx = vm.createContext({ ...extra });
  vm.runInContext(utilsSource.match(/^const Z_UNIDADE_PADRAO[\s\S]*?^const Z_UNIDADES = .*$/m)[0], ctx);
  for (const nome of ['zUnidadeAbrangeTodas', 'zUnidadeVisivelPara']) vm.runInContext(sourceFunction(utilsSource, nome), ctx);
  return ctx;
}

test('Matriz e a unidade padrao e Centro/Cristo Rei ficam como encerradas', () => {
  const ctx = contextoUnidades();
  assert.equal(vm.runInContext('Z_UNIDADE_PADRAO', ctx), 'Matriz');
  assert.deepEqual([...vm.runInContext('Z_UNIDADES_ENCERRADAS', ctx)], ['Centro', 'Cristo Rei']);
});

test('venda da Matriz aparece para quem ainda esta cadastrado em Centro ou Cristo Rei', () => {
  const ctx = contextoUnidades();
  const ve = (item, usuario) => vm.runInContext(`zUnidadeVisivelPara(${JSON.stringify(item)}, ${JSON.stringify(usuario)})`, ctx);
  assert.equal(ve('Matriz', 'Centro'), true);
  assert.equal(ve('Matriz', 'Cristo Rei'), true);
  assert.equal(ve('Centro', 'Centro'), true);
  assert.equal(ve('Cristo Rei', 'Centro'), false);
  // Usuario da Matriz (ou Ambas/sem unidade) enxerga o historico das duas unidades antigas.
  assert.equal(ve('Centro', 'Matriz'), true);
  assert.equal(ve('Cristo Rei', 'Matriz'), true);
  assert.equal(ve('Cristo Rei', 'Ambas'), true);
  assert.equal(ve('', 'Centro'), true);
});

test('vendasU filtra pela regra nova de unidade', () => {
  const ctx = contextoUnidades({
    role: 'dono', filtroUnidade: 'all', usuarioLogado: { unidade: 'Centro' },
    normalizarVendaNumeros: v => v
  });
  for (const nome of ['getUnidadeUsuario', 'vendasU']) vm.runInContext(sourceFunction(vendasSource, nome), ctx);
  const vendas = [{ id: 1, unidade: 'Centro' }, { id: 2, unidade: 'Cristo Rei' }, { id: 3, unidade: 'Matriz' }];
  ctx.vendas = vendas;
  assert.deepEqual([...vm.runInContext('vendasU(vendas)', ctx)].map(v => v.id), [1, 3]);
  vm.runInContext("usuarioLogado = { unidade: 'Matriz' }", ctx);
  assert.deepEqual([...vm.runInContext('vendasU(vendas)', ctx)].map(v => v.id), [1, 2, 3]);
  vm.runInContext("filtroUnidade = 'Matriz'", ctx);
  assert.deepEqual([...vm.runInContext('vendasU(vendas)', ctx)].map(v => v.id), [3]);
});

test('nova venda, novo lancamento e novo agendamento ja vem com Matriz', () => {
  assert.match(indexSource, /<select id="mv-unidade">\s*<option value="Matriz" selected>Matriz<\/option>\s*<\/select>/);
  assert.match(vendasSource, /zPreencherSelectUnidade\(document\.getElementById\('mv-unidade'\), Z_UNIDADE_PADRAO, \{ somenteAtivas: true \}\)/);
  assert.match(finRenderSource, /itemEditando \? itemEditando\.unidade === item : item === Z_UNIDADE_PADRAO/);
  const ctx = contextoUnidades({ role: 'cor', usuarioLogado: { unidade: 'Centro' }, agTexto: v => String(v || '').trim() });
  vm.runInContext(sourceFunction(agendaSource, 'agUnidadesPermitidasCriacao'), ctx);
  assert.deepEqual([...vm.runInContext('agUnidadesPermitidasCriacao()', ctx)], ['Matriz']);
});

test('alerta de contrato encontra lider de Centro para corretor da Matriz', () => {
  const ctx = vm.createContext({});
  for (const nome of ['cpaNormalizar', 'cpaPapelLider', 'cpaLideresDaEquipe']) vm.runInContext(sourceFunction(alertaSource, nome), ctx);
  ctx.usuarios = [
    { id: 1, nome: 'Gerente', perfil: 'Gerente', status: 'Ativo', unidade: 'Centro', equipe_id: 8 },
    { id: 2, nome: 'Capitao', perfil: 'Capitão', status: 'Ativo', unidade: 'Cristo Rei', equipe_id: 8 }
  ];
  ctx.equipes = [{ id: 8, nome: 'INVICTOS', gerente_id: 1 }];
  const nomes = vm.runInContext("cpaLideresDaEquipe(usuarios, 'INVICTOS', 'Matriz', equipes, 8).map(u => u.nome)", ctx);
  assert.deepEqual([...nomes], ['Gerente', 'Capitao']);
});
