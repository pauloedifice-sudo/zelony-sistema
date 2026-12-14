const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const bootSource = ler('js/supabase-boot.js');
const atoSource = ler('js/reembolsos-ato.js');
const catoSource = ler('js/conta-ato.js');
const authSource = ler('js/auth.js');

function sourceFunction(source, name) {
  const declarations = [...source.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))];
  assert.ok(declarations.length, `Funcao nao encontrada: ${name}`);
  const start = declarations.at(-1).index;
  let depth = 0;
  let iniciou = false;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '{') { depth++; iniciou = true; }
    if (source[i] === '}') depth--;
    if (iniciou && depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Fim da funcao nao encontrado: ${name}`);
}

// Banco falso: `total` linhas, cada consulta demora `latencia` ms.
function bancoFalso(total, latencia = 5) {
  const linhas = Array.from({ length: total }, (_, i) => ({ id: i + 1 }));
  const chamadas = [];
  let emParalelo = 0;
  let picoParalelo = 0;
  const consulta = (de, ate) => {
    chamadas.push([de, ate]);
    emParalelo++;
    picoParalelo = Math.max(picoParalelo, emParalelo);
    return new Promise(resolve => setTimeout(() => {
      emParalelo--;
      resolve({ data: linhas.slice(de, Math.min(ate + 1, 1000 + de)), error: null });
    }, latencia));
  };
  return { consulta, chamadas, pico: () => picoParalelo };
}

function contextoPaginacao() {
  const ctx = vm.createContext({ Promise, parseInt, Math, Array });
  vm.runInContext(sourceFunction(bootSource, 'sbBuscarTodasPaginas'), ctx);
  return ctx;
}

test('busca paginada traz todas as linhas, inclusive acima de 1000, sem repetir', async () => {
  const ctx = contextoPaginacao();
  for (const total of [0, 1, 199, 200, 201, 800, 1000, 2537]) {
    const banco = bancoFalso(total, 1);
    const linhas = await ctx.sbBuscarTodasPaginas(banco.consulta, { lote: 200, rodada: 4 });
    assert.equal(linhas.length, total, `total ${total}`);
    assert.deepEqual(Array.from(linhas, l => l.id), Array.from({ length: total }, (_, i) => i + 1));
  }
});

test('busca paginada pede varias paginas ao mesmo tempo (vendas: muito menos idas em fila)', async () => {
  const ctx = contextoPaginacao();
  const banco = bancoFalso(600, 1);
  await ctx.sbBuscarTodasPaginas(banco.consulta, { lote: 200, rodada: 4 });
  assert.equal(banco.pico(), 4);
  assert.equal(banco.chamadas.length, 4); // antes: 31 consultas de 20 em 20, uma esperando a outra
});

test('busca paginada repassa erro do banco', async () => {
  const ctx = contextoPaginacao();
  await assert.rejects(
    ctx.sbBuscarTodasPaginas(async () => ({ data: null, error: new Error('falhou') }), { lote: 10, rodada: 2 }),
    /falhou/
  );
});

test('vendas e lancamentos do Financeiro usam a busca paginada em paralelo', () => {
  const vendas = sourceFunction(bootSource, 'carregarVendasSupabase');
  assert.match(vendas, /sbBuscarTodasPaginas\(/);
  assert.doesNotMatch(vendas, /LOTE=20/);
  assert.match(bootSource, /const VENDAS_LOTE_CARGA=200;/);
  assert.match(bootSource, /SB_TABELAS_PAGINADAS=\['financeiro_lancamentos','financeiro_saldos_bancarios'\]/);
});

test('apos o login Reembolsos e Conta de ATO sao pre-carregados junto com a Folha', () => {
  const base = sourceFunction(bootSource, 'renderizarModulosBaseApp');
  assert.match(base, /folhaPreCarregar\(\)/);
  assert.match(base, /atoPreCarregar\(\)/);
  assert.match(base, /catoPreCarregar\(\)/);
  assert.match(base, /zManterServidorProtegidoAcordado\(\)/);
  assert.match(authSource, /atoAoAbrirModulo\(\)/);
});

function contextoAto({ role = 'dono', falhar = false } = {}) {
  const lista = [];
  const renders = [];
  let buscas = 0;
  const visivel = { classList: { contains: () => false } };
  const ctx = vm.createContext({
    console: { error() {}, warn() {}, log() {} }, Date, setTimeout, clearTimeout, JSON, String, Number, Array, Promise,
    role, REEMBOLSOS_ATO: lista,
    zSetState() {}, zRegisterModule() {}, appPodePersistirNoSupabase: () => true,
    recarregarReembolsosAtoProtegidos: async () => {
      buscas++;
      if (falhar) throw new Error('fora do ar');
      lista.splice(0, lista.length, { id: buscas, cliente: 'ANA', valor: 100 });
      return lista;
    },
    document: { getElementById: id => (id === 'mod-reembolsos-ato' ? visivel : null) }
  });
  vm.runInContext(atoSource, ctx, { filename: 'js/reembolsos-ato.js' });
  ctx.renderReembolsosAto = () => renders.push(vm.runInContext('atoCarregando', ctx));
  return { ctx, renders, buscas: () => buscas };
}

const esperar = ms => new Promise(r => setTimeout(r, ms));

test('pre-carga dos reembolsos busca em segundo plano sem tela de carregamento', async () => {
  const { ctx, renders, buscas } = contextoAto();
  ctx.atoPreCarregar();
  ctx.atoPreCarregar(); // nao agenda duas vezes
  await esperar(2100);
  assert.equal(buscas(), 1);
  assert.equal(vm.runInContext('atoCarregada', ctx), true);
  assert.equal(renders.filter(Boolean).length, 0, 'nao mostra "Carregando" na pre-carga');
});

test('reabrir Reembolsos com dados recentes nao busca de novo; com dados velhos atualiza em segundo plano', async () => {
  const { ctx, renders, buscas } = contextoAto();
  await ctx.atoGarantirDadosProtegidos(false, { silencioso: true });
  assert.equal(buscas(), 1);
  ctx.atoAoAbrirModulo();
  await esperar(5);
  assert.equal(buscas(), 1);
  vm.runInContext('atoCarregadaEm = Date.now() - 61000', ctx);
  renders.length = 0;
  ctx.atoAoAbrirModulo();
  await esperar(5);
  assert.equal(buscas(), 2);
  assert.equal(renders.filter(Boolean).length, 0, 'tabela continua na tela enquanto atualiza');
});

test('pre-carga que falha nao deixa erro na tela: ao abrir tenta de novo normalmente', async () => {
  const { ctx } = contextoAto({ falhar: true });
  await ctx.atoGarantirDadosProtegidos(false, { silencioso: true });
  assert.equal(vm.runInContext('atoCarregada', ctx), false);
  assert.equal(vm.runInContext('atoErro', ctx), 'fora do ar');
});

test('corretor nao pre-carrega reembolsos nem Conta de ATO', async () => {
  const { ctx, buscas } = contextoAto({ role: 'cor' });
  ctx.atoPreCarregar();
  await esperar(2100);
  assert.equal(buscas(), 0);
  assert.match(sourceFunction(catoSource, 'catoPreCarregar'), /!catoPodeAcessar\(\)\) return;/);
});

test('servidor protegido so recebe toque para Dono/Financeiro/Diretor, com aba visivel e sem uso recente', () => {
  const invocacoes = [];
  const ctx = vm.createContext({
    Date, Promise, role: 'dono', usuarioLogado: { id: 1 },
    document: { hidden: false },
    appModoSomenteLeituraAtivo: () => false
  });
  vm.runInContext([
    'const USER_SELF_SERVICE_MANTER_ACORDADO_MS=4*60*1000;',
    "const USER_SELF_SERVICE_PERFIS_PROTEGIDOS=['dono','fin','dir'];",
    'let usuarioSelfServiceUltimaChamadaEm=0;',
    'let usuarioSelfServiceToqueEmAndamento=false;',
    sourceFunction(bootSource, 'zServidorProtegidoPrecisaFicarAcordado'),
    sourceFunction(bootSource, 'zTocarServidorProtegido')
  ].join('\n'), ctx);
  ctx.usuarioSelfServiceInvocar = async (acao) => { invocacoes.push(acao); return {}; };
  ctx.zTocarServidorProtegido();
  assert.deepEqual(invocacoes, ['check_login_email']);
  vm.runInContext('usuarioSelfServiceToqueEmAndamento=false', ctx);
  ctx.zTocarServidorProtegido(); // acabou de chamar: nao repete
  assert.equal(invocacoes.length, 1);
  vm.runInContext('usuarioSelfServiceUltimaChamadaEm=0; role="cor"', ctx);
  ctx.zTocarServidorProtegido();
  assert.equal(invocacoes.length, 1);
  vm.runInContext('role="fin"; document.hidden=true', ctx);
  ctx.zTocarServidorProtegido();
  assert.equal(invocacoes.length, 1);
});
