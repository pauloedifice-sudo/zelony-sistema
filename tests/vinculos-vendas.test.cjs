// Etapa 4 das equipes: telas e avisos usam o número do cadastro gravado na
// venda e só caem no nome quando a venda ainda não tem o número.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const vendasSource = ler('js/vendas.js');
const carteiraSource = ler('js/carteira-resumo.js');
const dashSource = ler('js/dashboard.js');
const equipesSource = ler('js/equipes.js');
const utilsSource = ler('js/utils.js');
const authSource = ler('js/auth.js');
const etapaSource = ler('supabase/functions/zapi-venda-etapa/index.ts');
const alertaSource = ler('supabase/functions/contrato-pendencias-alerta/index.ts');

function sourceFunction(source, name) {
  const declarations = [...source.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))];
  assert.ok(declarations.length, `Funcao nao encontrada: ${name}`);
  const start = declarations.at(-1).index;
  // Pula os parâmetros (ex.: opcoes={}) e começa a contar no corpo.
  const resto = source.slice(start);
  const corpo = start + resto.search(/\)\s*\{/) + 1;
  let depth = 0, started = false;
  for (let i = corpo; i < source.length; i++) {
    if (source[i] === '{') { depth++; started = true; }
    if (source[i] === '}') depth--;
    if (started && depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Fim da funcao nao encontrado: ${name}`);
}

const USUARIOS = [
  { id: 102, nome: 'FERNANDO MAKOHIN', perfil: 'Gerente', status: 'Ativo', equipe: 'INVICTOS', equipeId: 8 },
  { id: 900, nome: 'FERNANDO MAKOHIN', perfil: 'Corretor', status: 'Inativo', equipe: 'KALI', equipeId: 9 },
  { id: 130, nome: 'LUIZ CARLOS DA SILVA', perfil: 'Corretor', status: 'Ativo', equipe: 'KALI', equipeId: 9 },
  { id: 1, nome: 'CÉSAR JR.', perfil: 'Diretor', status: 'Ativo', equipe: '' }
];
const EQUIPES = [
  { id: 8, nome: 'INVICTOS', unidade: 'Centro', gerente_id: 102, ativa: true },
  { id: 9, nome: 'KALI', unidade: 'Centro', gerente_id: null, ativa: true }
];

function contexto(usuarioLogado = null) {
  const ctx = vm.createContext({
    USUARIOS: JSON.parse(JSON.stringify(USUARIOS)),
    usuarioLogado,
    dashDataDe: '',
    zUiHtml: t => String(t == null ? '' : t),
    console
  });
  vm.runInContext(sourceFunction(utilsSource, 'zNormalizarAliasSistema'), ctx);
  vm.runInContext(sourceFunction(utilsSource, 'zUiText'), ctx);
  vm.runInContext(sourceFunction(authSource, 'getPerfil'), ctx);
  vm.runInContext(sourceFunction(authSource, 'usuarioStatusNormalizado'), ctx);
  vm.runInContext(sourceFunction(authSource, 'usuarioEstaAtivo'), ctx);
  for (const nome of ['normalizarTextoBusca', 'chavesNomePessoa', 'campoVendaBatePessoa', 'obterMetaCorretorVenda',
    'corretorVendaEhExterno', 'getUsuarioCorretorVenda', 'vendaVinculoId', 'usuarioPorIdCadastro', 'vendaPapelEhDoUsuario',
    'getUsuarioCorretorDaVenda', 'corretorVendaPertenceAoUsuario', 'getUsuarioVendaPorCampo']) {
    vm.runInContext(sourceFunction(vendasSource, nome), ctx);
  }
  for (const nome of ['carteiraMatchUsuarioCampo', 'carteiraUsuarioNaVenda', 'carteiraUsuarioEhCorretorVenda']) {
    vm.runInContext(sourceFunction(carteiraSource, nome), ctx);
  }
  vm.runInContext(equipesSource, ctx);
  vm.runInContext(`EQUIPES.splice(0, EQUIPES.length, ...${JSON.stringify(EQUIPES)}.map(mapEquipeIn)); equipesTabelaDisponivel = true;`, ctx);
  for (const nome of ['dashTexto', 'dashNorm', 'dashCampoBateUsuario', 'dashUsuarioPorCampo', 'dashCorretorUsuarioVenda',
    'dashCorretorNomeVenda', 'dashCorretorChaveVenda', 'dashEquipeDoGerenteNaData', 'dashEquipeChaveVenda', 'dashEquipeVenda',
    'dashNovoGrupo', 'dashAgrupar', 'dashParseISO', 'dashDataSomenteDia', 'dashDataVenda']) {
    vm.runInContext(sourceFunction(dashSource, nome), ctx);
  }
  return ctx;
}

const fernandoGerente = USUARIOS[0];
const fernandoHomonimo = USUARIOS[1];

test('papel na venda: o numero do cadastro manda, mesmo com homonimo', () => {
  const ctx = contexto();
  const venda = { gerente: 'FERNANDO MAKOHIN', gerenteId: 102, corretor: 'LUIZ', corretorId: 130 };
  assert.equal(ctx.vendaPapelEhDoUsuario(venda, 'gerente', fernandoGerente), true);
  assert.equal(ctx.vendaPapelEhDoUsuario(venda, 'gerente', fernandoHomonimo), false);
  assert.equal(ctx.getUsuarioVendaPorCampo(venda, 'gerente').id, 102);
  // Corretor gravado só pelo primeiro nome: o número resolve.
  assert.equal(ctx.getUsuarioCorretorDaVenda(venda).id, 130);
  assert.equal(ctx.corretorVendaPertenceAoUsuario(venda, USUARIOS[2]), true);
});

test('venda sem numero continua achando a pessoa pelo nome', () => {
  const ctx = contexto();
  const venda = { gerente: 'Fernando Makohin', corretor: 'LUIZ CARLOS DA SILVA' };
  assert.equal(ctx.vendaPapelEhDoUsuario(venda, 'gerente', fernandoGerente), true);
  assert.equal(ctx.getUsuarioCorretorDaVenda(venda).id, 130);
});

test('corretor externo continua sem cadastro mesmo com nome igual', () => {
  const ctx = contexto();
  const venda = { corretor: 'LUIZ CARLOS DA SILVA', hist: [{ corretorOrigem: 'externo', corretorRefId: null }] };
  assert.equal(ctx.getUsuarioCorretorDaVenda(venda), null);
  assert.equal(ctx.corretorVendaPertenceAoUsuario(venda, USUARIOS[2]), false);
});

test('carteira soma a comissao pelo numero do cadastro', () => {
  const ctx = contexto(fernandoHomonimo);
  const venda = { gerente: 'FERNANDO MAKOHIN', gerenteId: 102, diretor: 'CÉSAR JR.' };
  assert.equal(ctx.carteiraUsuarioNaVenda(venda, 'gerente'), false);
  const ctx2 = contexto(fernandoGerente);
  assert.equal(ctx2.carteiraUsuarioNaVenda(venda, 'gerente'), true);
  // Sem número: nome completo ou primeiro nome, como antes.
  assert.equal(ctx2.carteiraUsuarioNaVenda({ gerente: 'fernando' }, 'gerente'), true);
});

test('dashboard: equipe gravada na venda e ranking pelo numero do corretor', () => {
  const ctx = contexto();
  // Gerente hoje é da INVICTOS, mas a venda foi lançada na KALI: fica na KALI.
  assert.equal(ctx.dashEquipeVenda({ gerente: 'FERNANDO MAKOHIN', gerenteId: 102, equipeId: 9 }), 'KALI');
  // Venda antiga sem equipe gravada: segue pelo gerente.
  assert.equal(ctx.dashEquipeVenda({ gerente: 'FERNANDO MAKOHIN' }), 'INVICTOS');
  const ranking = ctx.dashAgrupar([
    { corretor: 'LUIZ', corretorId: 130, valor: 100 },
    { corretor: 'Luiz Carlos', corretorId: 130, valor: 50 },
    { corretor: 'EXTERNO FULANO', valor: 30 }
  ], ctx.dashCorretorNomeVenda, ctx.dashCorretorChaveVenda);
  const plano = JSON.parse(JSON.stringify(ranking)).map(r => [r.nome, r.qtd, r.vgv]);
  assert.deepEqual(plano, [['LUIZ CARLOS DA SILVA', 2, 150], ['EXTERNO FULANO', 1, 30]]);
});

test('zapi-venda-etapa le os numeros do cadastro e cai no nome so sem eles', () => {
  assert.match(etapaSource, /const VENDA_SELECT_VINCULOS = "corretor_id,capitao_id,gerente_id,diretor_id,diretor2_id"/);
  const fn = sourceFunction(etapaSource, 'findUserForRole');
  assert.ok(fn.indexOf('findUserById(users, registro[`${papel}_id`])') < fn.indexOf('findUserByName(users, registro[papel])'));
  assert.match(sourceFunction(etapaSource, 'fetchVendaRecord'), /errorHasMissingColumn\(comVinculos\.error, coluna\)/);
});

function carregarAlerta() {
  const ctx = vm.createContext({});
  for (const nome of ['normalizePhoneToZapi', 'cpaNormalizar', 'cpaPapelLider', 'cpaLideresDaEquipe', 'cpaDestinatarios']) {
    vm.runInContext(sourceFunction(alertaSource, nome), ctx);
  }
  return ctx;
}

test('alerta de contrato: gerente oficial da equipe e capitaes ligados pelo numero', () => {
  const ctx = carregarAlerta();
  const usuarios = [
    { id: 1, nome: 'GERENTE OFICIAL', perfil: 'Gerente', equipe: 'INVICTOS', equipe_id: 8, status: 'Ativo', tel: '41999990001' },
    { id: 2, nome: 'OUTRO GERENTE', perfil: 'Gerente', equipe: 'INVICTOS', equipe_id: 8, status: 'Ativo', tel: '41999990002' },
    { id: 3, nome: 'CAPITA', perfil: 'Capitão', equipe: 'invictos ', equipe_id: 8, status: 'Ativo', tel: '41999990003' },
    { id: 4, nome: 'CAP KALI', perfil: 'Capitão', equipe: 'KALI', equipe_id: 9, status: 'Ativo', tel: '41999990004' }
  ];
  const equipes = [{ id: 8, nome: 'INVICTOS', gerente_id: 1, ativa: true }, { id: 9, nome: 'KALI', gerente_id: null, ativa: true }];
  const ids = l => JSON.parse(JSON.stringify(l)).map(d => d.usuarioId);
  assert.deepEqual(ids(ctx.cpaDestinatarios(usuarios, { equipe: 'Invictos', unidade: 'Centro' }, equipes)), [1, 3]);
  assert.deepEqual(ids(ctx.cpaDestinatarios(usuarios, { equipe: 'texto velho', equipe_id: 9 }, equipes)), [4]);
  // Sem tabela de equipes: compara o nome como antes.
  assert.deepEqual(ids(ctx.cpaDestinatarios(usuarios, { equipe: 'INVICTOS' })), [1, 2, 3]);
});
