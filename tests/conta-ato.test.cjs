const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const contaSource = fs.readFileSync(path.join(root, 'js/conta-ato.js'), 'utf8');
const SUPABASE_PARTES = ['js/supabase-boot.js', 'js/supabase-mappers.js', 'js/supabase-mappers2.js', 'js/supabase-crud.js'];
const supabaseSource = SUPABASE_PARTES.map(p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n')).join('\n');
const edgeSource = fs.readFileSync(path.join(root, 'supabase/functions/usuario-self-service/index.ts'), 'utf8');
const migration = fs.readFileSync(path.join(root, 'supabase/migrations/20261210120000_conta_ato.sql'), 'utf8');
const indexSource = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const authSource = fs.readFileSync(path.join(root, 'js/auth.js'), 'utf8');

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

function makeContext(lista = [], perfil = 'fin') {
  const ctx = vm.createContext({
    console, Intl, Date, setTimeout: () => 0, clearTimeout,
    role: perfil, usuarioLogado: { id: 1, nome: 'TESTE', email: 'teste@local' },
    CONTA_ATO_MOVIMENTOS: lista,
    zSetState() {}, zRegisterModule() {},
    zNormalizarCampoTexto: valor => String(valor || '').replace(/\s+/g, ' ').trim(),
    showToast() {}, appPodePersistirNoSupabase: () => true,
    recarregarContaAtoProtegida: async () => lista,
    window: { confirm: () => true, open: () => null },
    document: { getElementById: () => null }
  });
  vm.runInContext(contaSource, ctx, { filename: 'js/conta-ato.js' });
  return ctx;
}

const BASE = [
  { id: 1, tipo: 'saldo_inicial', dataMovimento: '2026-12-10', valor: 22471.77, comprovantes: [] },
  { id: 2, tipo: 'entrada', dataMovimento: '2026-12-11', valor: 5000, cliente: 'MARIA SILVA', empreendimento: 'RESIDENCIAL SOL', construtora: 'ALFA', situacao: 'repassado', dataBaixa: '2026-12-15', comprovantes: [{ id: 1 }] },
  { id: 3, tipo: 'repasse', dataMovimento: '2026-12-15', valor: 5000, cliente: 'MARIA SILVA', empreendimento: 'RESIDENCIAL SOL', construtora: 'ALFA', entradaId: 2, comprovantes: [{ id: 2 }] },
  { id: 4, tipo: 'entrada', dataMovimento: '2027-01-05', valor: 3000.5, cliente: 'JOÃO SOUZA', empreendimento: 'PARQUE VERDE', situacao: 'na_conta', comprovantes: [{ id: 3 }] },
  { id: 5, tipo: 'entrada', dataMovimento: '2027-01-06', valor: 2000, cliente: 'ANA LIMA', empreendimento: 'PARQUE VERDE', situacao: 'desistencia', dataBaixa: '2027-01-20', comprovantes: [{ id: 4 }] },
  { id: 6, tipo: 'desistencia', dataMovimento: '2027-01-20', valor: 2000, cliente: 'ANA LIMA', empreendimento: 'PARQUE VERDE', entradaId: 5, comprovantes: [{ id: 5 }] },
  { id: 7, tipo: 'tarifa', dataMovimento: '2027-01-31', valor: 12.9, comprovantes: [{ id: 6 }] }
];

test('saldo em conta = saldo inicial + entradas - saidas', () => {
  const ctx = makeContext();
  assert.equal(ctx.catoSaldoEmConta(BASE), 22471.77 + 5000 + 3000.5 + 2000 - 5000 - 2000 - 12.9);
  assert.equal(ctx.catoSaldoEmConta([]), 0);
  const resumo = ctx.catoResumo(BASE);
  assert.equal(resumo.saldoInicial, 22471.77);
  assert.equal(resumo.entradas, 10000.5);
  assert.equal(resumo.saidas, 7012.9);
  assert.equal(resumo.resultado, ctx.catoSaldoEmConta(BASE));
});

test('aguardando repasse soma apenas entradas ainda na conta', () => {
  const ctx = makeContext();
  const aguardando = ctx.catoAguardandoRepasse(BASE);
  assert.equal(aguardando.quantidade, 1);
  assert.equal(aguardando.valor, 3000.5);
});

test('filtros por mes, tipo, situacao e cliente', () => {
  const ctx = makeContext();
  const ids = lista => lista.map(item => item.id).sort((a, b) => a - b);
  assert.deepEqual(ids(ctx.catoFiltrar(BASE, { mes: '2027-01' })), [4, 5, 6, 7]);
  assert.deepEqual(ids(ctx.catoFiltrar(BASE, { tipo: 'entradas' })), [1, 2, 4, 5]);
  assert.deepEqual(ids(ctx.catoFiltrar(BASE, { tipo: 'saidas' })), [3, 6, 7]);
  assert.deepEqual(ids(ctx.catoFiltrar(BASE, { tipo: 'tarifa' })), [7]);
  // a desistencia aparece na entrada (sinalizada) e na saida que retirou o valor
  assert.deepEqual(ids(ctx.catoFiltrar(BASE, { situacao: 'desistencia' })), [5, 6]);
  assert.deepEqual(ids(ctx.catoFiltrar(BASE, { situacao: 'na_conta' })), [4]);
  // busca ignora acentos e maiusculas
  assert.deepEqual(ids(ctx.catoFiltrar(BASE, { busca: 'joao' })), [4]);
  assert.deepEqual(ids(ctx.catoFiltrar(BASE, { busca: 'parque verde', mes: '2027-01', tipo: 'saidas' })), [6]);
  // mais recente primeiro
  assert.deepEqual(ctx.catoFiltrar(BASE, {}).map(item => item.id).slice(0, 2), [7, 6]);
});

test('lancamento novo exige cliente, empreendimento e comprovante', () => {
  const ctx = makeContext();
  const pdf = { name: 'comprovante.pdf', type: 'application/pdf', size: 1000 };
  const base = { tipo: 'entrada', dataMovimento: '2026-12-10', valor: 1000, cliente: 'MARIA', empreendimento: 'SOL' };
  assert.equal(ctx.catoValidarMovimento(base, { arquivos: [pdf], exigirComprovante: true }).erro, undefined);
  assert.match(ctx.catoValidarMovimento(base, { arquivos: [], exigirComprovante: true }).erro, /comprovante/);
  assert.match(ctx.catoValidarMovimento({ ...base, cliente: '' }, { arquivos: [pdf], exigirComprovante: true }).erro, /cliente/);
  assert.match(ctx.catoValidarMovimento({ ...base, empreendimento: '' }, { arquivos: [pdf], exigirComprovante: true }).erro, /empreendimento/);
  assert.match(ctx.catoValidarMovimento({ ...base, valor: 0 }, { arquivos: [pdf], exigirComprovante: true }).erro, /valor/);
  // tarifa nao tem cliente
  assert.equal(ctx.catoValidarMovimento({ tipo: 'tarifa', dataMovimento: '2026-12-10', valor: 9.9 }, { arquivos: [pdf], exigirComprovante: true }).erro, undefined);
  // varios comprovantes, imagem ou pdf, ate 10MB
  const png = { name: 'foto.png', type: 'image/png', size: 2000 };
  assert.equal(ctx.catoValidarMovimento(base, { arquivos: [pdf, png], exigirComprovante: true }).erro, undefined);
  assert.match(ctx.catoValidarMovimento(base, { arquivos: [{ name: 'a.docx', type: 'application/msword', size: 10 }], exigirComprovante: true }).erro, /PDF, JPG, PNG ou WEBP/);
  assert.match(ctx.catoValidarMovimento(base, { arquivos: [{ name: 'g.pdf', type: 'application/pdf', size: 11 * 1024 * 1024 }], exigirComprovante: true }).erro, /10MB/);
});

test('acesso restrito a Dono, Financeiro e Diretor', () => {
  for (const perfil of ['dono', 'fin', 'dir']) {
    const target = { innerHTML: '' };
    const ctx = makeContext(BASE.slice(), perfil);
    ctx.document = { getElementById: id => id === 'conta-ato-content' ? target : null };
    ctx.renderContaAto();
    assert.match(target.innerHTML, /SALDO EM CONTA/, perfil);
  }
  for (const perfil of ['cor', 'ger', 'cap', 'rh']) {
    const target = { innerHTML: '' };
    const ctx = makeContext(BASE.slice(), perfil);
    ctx.document = { getElementById: id => id === 'conta-ato-content' ? target : null };
    ctx.renderContaAto();
    assert.match(target.innerHTML, /Acesso restrito/, perfil);
  }
  assert.match(authSource, /const CONTA_ATO_PERFIS_PERMITIDOS = \['dono','fin','dir'\]/);
  assert.match(sourceFunction(edgeSource, 'canManageAtoAccount'), /\["dono",\s*"financeiro",\s*"diretor"\]/);
});

test('render mostra extrato, desistencia sinalizada e escapa texto', () => {
  const lista = BASE.slice();
  lista.push({ id: 8, tipo: 'entrada', dataMovimento: '2027-02-01', valor: 10, cliente: '<img src=x onerror=alert(1)>', empreendimento: 'X', situacao: 'na_conta', comprovantes: [] });
  const target = { innerHTML: '' };
  const ctx = makeContext(lista, 'dono');
  ctx.document = { getElementById: id => id === 'conta-ato-content' ? target : null };
  ctx.renderContaAto();
  assert.match(target.innerHTML, /DESISTIU/);
  assert.match(target.innerHTML, /REPASSE C/);
  assert.match(target.innerHTML, /Sem comprovante/);
  assert.doesNotMatch(target.innerHTML, /<img src=x/);
  assert.match(target.innerHTML, /&lt;img src=x/);
});

test('migracao fecha tabelas e bucket e cria o saldo inicial', () => {
  assert.match(migration, /create table if not exists public\.conta_ato_movimentos/i);
  assert.match(migration, /create table if not exists public\.conta_ato_comprovantes/i);
  assert.match(migration, /revoke all on table public\.conta_ato_movimentos from anon, authenticated/i);
  assert.match(migration, /revoke all on table public\.conta_ato_comprovantes from anon, authenticated/i);
  assert.doesNotMatch(migration, /create policy/i);
  assert.match(migration, /'conta-ato',\s*'conta-ato',\s*false,\s*10485760/);
  assert.match(migration, /'saldo_inicial', date '2026-12-10', 22471\.77/);
  assert.match(migration, /where tipo = 'saldo_inicial'/);
  assert.match(migration, /add column if not exists conta_ato_movimento_id/i);
  for (const fn of ['conta_ato_baixar_entrada', 'conta_ato_excluir_movimento']) {
    assert.match(migration, new RegExp(`create or replace function public\\.${fn}`));
    assert.match(migration, new RegExp(`revoke all on function public\\.${fn}\\([^)]*\\)\\s*from public, anon, authenticated`));
  }
  assert.match(migration, /security definer/i);
  // nada da Conta de ATO vai para o Financeiro
  assert.doesNotMatch(migration, /insert into public\.financeiro_lancamentos/i);
});

test('servidor exige comprovante e baixa de forma atomica', () => {
  const saveSource = sourceFunction(edgeSource, 'saveAtoAccountEntry');
  const closeSource = sourceFunction(edgeSource, 'closeAtoAccountEntry');
  const validarSource = edgeSource.slice(edgeSource.indexOf('async function contaAtoValidarComprovantes'), edgeSource.indexOf('async function contaAtoGravarComprovantes'));
  assert.match(saveSource, /Anexe pelo menos um comprovante/);
  assert.match(saveSource, /CONTA_ATO_TIPOS_MANUAIS\.includes\(tipo\)/);
  assert.doesNotMatch(saveSource, /financeiro_lancamentos/);
  assert.match(closeSource, /rpc\("conta_ato_baixar_entrada"/);
  assert.match(closeSource, /Anexe pelo menos um comprovante da saída/);
  assert.match(validarSource, /\.list\(pasta/);
  assert.match(validarSource, /bucket !== CONTA_ATO_BUCKET/);
  for (const action of ['list_ato_account', 'save_ato_account_entry', 'close_ato_account_entry', 'delete_ato_account_entry', 'create_ato_account_receipt_upload', 'add_ato_account_receipts', 'delete_ato_account_receipt', 'get_ato_account_receipt_url']) {
    assert.match(edgeSource, new RegExp(`action === "${action}"`), action);
  }
});

test('front grava apenas pelas acoes protegidas, enviando os arquivos antes', async () => {
  const chamadas = [];
  const uploads = [];
  const lista = [];
  const ctx = vm.createContext({
    CONTA_ATO_MOVIMENTOS: lista,
    appExigirModoOnline() {}, zSetState() {},
    sb: { storage: { from: bucket => ({ async uploadToSignedUrl(p, token) { uploads.push({ bucket, p, token }); return { error: null }; } }) } },
    async folhaPagamentoInvocarProtegido(action, payload) {
      chamadas.push({ action, payload });
      if (action === 'create_ato_account_receipt_upload') return { upload: { bucket: 'conta-ato', path: `mov/2026-12/${chamadas.length}.pdf`, token: 't' } };
      if (action === 'save_ato_account_entry') return { movimento: { id: 9, tipo: 'entrada', data_movimento: payload.movimento.data_movimento, valor: payload.movimento.valor, cliente: payload.movimento.cliente, situacao: 'na_conta', comprovantes: payload.comprovantes.map((c, i) => ({ id: i + 1, nome: c.nome, storage_bucket: c.bucket, storage_path: c.path })) } };
      if (action === 'close_ato_account_entry') return { entrada: { id: 9, tipo: 'entrada', valor: 100, situacao: 'repassado', data_baixa: payload.data }, saida: { id: 10, tipo: 'repasse', valor: 100, entrada_id: 9 } };
      if (action === 'delete_ato_account_entry') return { ok: true, entrada: { id: 9, tipo: 'entrada', valor: 100, situacao: 'na_conta' } };
      return { ok: true };
    }
  });
  for (const name of ['tipoComprovanteReembolsoAto', 'mapContaAtoComprovanteIn', 'mapContaAtoReembolsoProgramadoIn', 'mapContaAtoIn', 'mapContaAtoOut', 'dbContaAtoEnviarArquivos', 'contaAtoAplicarMovimento', 'dbSalvarContaAtoMovimento', 'dbBaixarContaAtoEntrada', 'dbExcluirContaAtoMovimento']) {
    vm.runInContext(sourceFunction(supabaseSource, name), ctx);
  }
  const arquivos = [{ name: 'a.pdf', type: 'application/pdf', size: 100 }, { name: 'b.jpg', type: 'image/jpeg', size: 200 }];
  const salvo = await ctx.dbSalvarContaAtoMovimento({ tipo: 'entrada', dataMovimento: '2026-12-10', valor: 100, cliente: 'MARIA', empreendimento: 'SOL' }, null, arquivos);
  assert.equal(salvo.comprovantes.length, 2);
  assert.equal(uploads.length, 2);
  assert.equal(lista.length, 1);
  await ctx.dbBaixarContaAtoEntrada(9, 'repasse', '2026-12-20', '', [arquivos[0]]);
  assert.equal(lista.find(item => item.id === 9).situacao, 'repassado');
  assert.equal(lista.length, 2);
  await ctx.dbExcluirContaAtoMovimento(10);
  assert.equal(lista.length, 1);
  assert.equal(lista[0].situacao, 'na_conta');
  assert.deepEqual(chamadas.map(item => item.action), [
    'create_ato_account_receipt_upload', 'create_ato_account_receipt_upload', 'save_ato_account_entry',
    'create_ato_account_receipt_upload', 'close_ato_account_entry',
    'delete_ato_account_entry'
  ]);
});

test('modulo ligado no index, no menu e na navegacao', () => {
  assert.match(indexSource, /id="sb-conta-ato" onclick="setMod\('conta-ato',this\)"/);
  assert.match(indexSource, /id="mod-conta-ato"><div class="folha-wrap" id="conta-ato-content">/);
  const posReembolso = indexSource.indexOf('js/reembolsos-ato.js');
  const posConta = indexSource.indexOf('js/conta-ato.js');
  const posApp = indexSource.indexOf('js/app.js');
  assert.ok(posReembolso > 0 && posConta > posReembolso && posApp > posConta);
  assert.match(authSource, /'conta-ato':'Conta de ATO'/);
  assert.match(sourceFunction(authSource, 'setMod'), /m === 'conta-ato' && !CONTA_ATO_PERFIS_PERMITIDOS\.includes\(role\)/);
  assert.match(sourceFunction(authSource, 'setMod'), /renderContaAto\(\)/);
});

test('reembolso baixado fecha a entrada do cliente: um ATO so tem uma saida', () => {
  const vinculo = fs.readFileSync(path.join(root, 'supabase/migrations/20261210200000_conta_ato_reembolso_vinculo.sql'), 'utf8');
  assert.match(vinculo, /function public\.conta_ato_registrar_devolucao_reembolso/);
  assert.match(vinculo, /e\.situacao = 'na_conta'/);
  assert.match(vinculo, /set situacao = 'devolvido'/);
  assert.match(vinculo, /function public\.conta_ato_vincular_devolucao/);
  assert.match(vinculo, /Esta devolucao ja esta vinculada a um ATO/);
  // excluir o reembolso devolve a entrada para "na conta"
  assert.match(vinculo, /function public\.excluir_reembolso_ato_completo[\s\S]*set situacao = 'na_conta'/);
  assert.match(vinculo, /grant execute on function public\.conta_ato_vincular_devolucao\(bigint, bigint\)\s+to service_role/);
  const linkSource = sourceFunction(edgeSource, 'linkAtoAccountRefund');
  assert.match(linkSource, /authorizeAtoAccount/);
  assert.match(linkSource, /rpc\("conta_ato_vincular_devolucao"/);
  assert.match(edgeSource, /action === "link_ato_account_refund"/);
});

test('devolucao de reembolso sem vinculo oferece Vincular ao ATO', () => {
  const lista = [
    { id: 1, tipo: 'entrada', dataMovimento: '2026-12-11', valor: 500, cliente: 'JOSÉ  PRADO', empreendimento: 'SOL', situacao: 'na_conta', comprovantes: [{ id: 1 }] },
    { id: 2, tipo: 'entrada', dataMovimento: '2026-12-11', valor: 900, cliente: 'OUTRO', empreendimento: 'SOL', situacao: 'na_conta', comprovantes: [{ id: 2 }] },
    { id: 3, tipo: 'devolucao', dataMovimento: '2026-12-12', valor: 500, cliente: 'JOSE PRADO', reembolsoAtoId: 7, comprovantes: [] }
  ];
  const target = { innerHTML: '' };
  const ctx = makeContext(lista, 'fin');
  ctx.document = { getElementById: id => id === 'conta-ato-content' ? target : null };
  ctx.renderContaAto();
  assert.match(target.innerHTML, /catoAbrirVinculo\('3'\)/);
  const opcoes = ctx.catoEntradasParaVinculo(lista[2]);
  assert.equal(opcoes[0].item.id, 1);
  assert.equal(opcoes[0].mesmoNome, true);
  ctx.catoAbrirVinculo(3);
  assert.match(target.innerHTML, /cato-vinculo-entrada/);
  // ja vinculada: sem botao
  lista[2].entradaId = 1;
  lista[0].situacao = 'devolvido';
  ctx.catoFecharModais();
  assert.doesNotMatch(target.innerHTML, /catoAbrirVinculo/);
});

test('cliente aplica a entrada fechada pelo reembolso e desfaz ao excluir', async () => {
  const lista = [{ id: 1, tipo: 'entrada', valor: 500, cliente: 'JOSE', situacao: 'na_conta' }];
  let marcada = 0;
  const ctx = vm.createContext({
    CONTA_ATO_MOVIMENTOS: lista, FINANCEIRO_LANCAMENTOS: [], REEMBOLSOS_ATO: [],
    appExigirModoOnline() {}, zSetState() {}, catoMarcarDesatualizada() { marcada++; },
    mapReembolsoAtoIn: item => item, mapLancamentoFinanceiroIn: item => item,
    async folhaPagamentoInvocarProtegido(action) {
      if (action === 'mark_ato_refunded') return { reembolso: { id: 7, status: 'reembolsado' }, movimentoContaAto: { id: 2, tipo: 'devolucao', valor: 500, entrada_id: 1, reembolso_ato_id: 7 }, entradaContaAto: { id: 1, tipo: 'entrada', valor: 500, situacao: 'devolvido', data_baixa: '2026-12-12' } };
      if (action === 'delete_ato_refund') return { ok: true };
      return { ok: true };
    }
  });
  for (const name of ['mapContaAtoComprovanteIn', 'mapContaAtoReembolsoProgramadoIn', 'mapContaAtoIn', 'contaAtoAplicarMovimento', 'dbMarcarReembolsoAtoPago', 'dbExcluirReembolsoAto']) {
    vm.runInContext(sourceFunction(supabaseSource, name), ctx);
  }
  await ctx.dbMarcarReembolsoAtoPago(7, '2026-12-12');
  assert.equal(lista.find(item => item.id === 1).situacao, 'devolvido');
  assert.equal(lista.length, 2);
  await ctx.dbExcluirReembolsoAto(7);
  assert.equal(lista.length, 1);
  assert.equal(lista[0].situacao, 'na_conta');
  assert.equal(marcada, 1);
});

test('telas de modulo protegido rolam e nao estouram a largura', () => {
  const css = fs.readFileSync(path.join(root, 'css/styles.css'), 'utf8');
  const bloco = css.match(/\.folha-wrap\{[^}]*\}/);
  assert.ok(bloco);
  assert.match(bloco[0], /overflow-y:auto/);
  assert.match(bloco[0], /min-width:0/);
  assert.match(bloco[0], /flex:1/);
});

test('extrato e buscado em paginas (limite de 1000 linhas do Supabase)', () => {
  const listSource = sourceFunction(edgeSource, 'listAtoAccount');
  assert.match(listSource, /\.range\(inicio, inicio \+ CONTA_ATO_PAGINA - 1\)/);
  assert.match(listSource, /\.order\("id", \{ ascending: true \}\)/);
  assert.match(listSource, /if \(!pagina\.length\) break;/);
  assert.match(listSource, /inicio \+= pagina\.length/);
});

const migrationProgramar = fs.readFileSync(path.join(root, 'supabase/migrations/20261211090000_conta_ato_programar_reembolso.sql'), 'utf8');

test('programar reembolso: banco cria o reembolso ligado ao ATO, com valor cheio', () => {
  assert.match(migrationProgramar, /'reembolso_programado'/);
  assert.match(migrationProgramar, /add column if not exists conta_ato_entrada_id bigint/);
  assert.match(migrationProgramar, /references public\.conta_ato_movimentos\(id\) on delete restrict/);
  assert.match(migrationProgramar, /create unique index if not exists idx_reembolsos_ato_conta_ato_entrada/);
  const fn = migrationProgramar.match(/function public\.conta_ato_programar_reembolso[\s\S]*?\$\$;/)[0];
  assert.match(fn, /for update/);
  assert.match(fn, /Este ATO ja tem reembolso programado/);
  assert.match(fn, /v_entrada\.valor/);
  assert.match(fn, /set situacao = 'reembolso_programado'/);
  assert.match(migrationProgramar, /grant execute on function public\.conta_ato_programar_reembolso\([^)]*\)\s+to service_role/);
  assert.doesNotMatch(migrationProgramar, /grant[^;]*to (anon|authenticated|public)\b/);
  // a baixa usa o vinculo direto antes de procurar pelo nome
  assert.match(migrationProgramar, /conta_ato_entrada_id is not null/);
  // excluir o reembolso devolve o ATO para "na conta"
  assert.match(migrationProgramar, /function public\.excluir_reembolso_ato_completo[\s\S]*set situacao = 'na_conta'[\s\S]*e\.id = v_reembolso\.conta_ato_entrada_id/);
});

test('programar reembolso: acao protegida para Dono, Financeiro e Diretor', () => {
  const fn = sourceFunction(edgeSource, 'scheduleAtoAccountRefund');
  assert.match(fn, /authorizeAtoAccount/);
  assert.match(fn, /rpc\("conta_ato_programar_reembolso"/);
  assert.match(fn, /telefone\.replace\(\/\\D\/g, ""\)\.length < 8/);
  assert.match(edgeSource, /action === "schedule_ato_account_refund"/);
  assert.match(edgeSource, /reembolsos_programados:reembolsos_ato!reembolsos_ato_conta_ato_entrada_fk\(id,data_prevista,status\)/);
  // reembolso vindo da Conta de ATO nao troca cliente nem valor
  assert.match(sourceFunction(edgeSource, 'saveAtoRefund'), /conta_ato_entrada_id/);
});

test('programar reembolso: botao, janela com calendario e situacao na tela', () => {
  const lista = [
    { id: 1, tipo: 'entrada', dataMovimento: '2026-12-11', valor: 3500, cliente: 'JOSE PRADO', empreendimento: 'SOL', situacao: 'na_conta', comprovantes: [{ id: 1 }] },
    { id: 2, tipo: 'entrada', dataMovimento: '2026-12-11', valor: 900, cliente: 'ANA', empreendimento: 'SOL', situacao: 'reembolso_programado', reembolsoProgramado: { id: 7, dataPrevista: '2027-01-10', status: 'pendente' }, comprovantes: [{ id: 2 }] }
  ];
  const target = { innerHTML: '' };
  const ctx = makeContext(lista, 'dir');
  ctx.document = { getElementById: id => id === 'conta-ato-content' ? target : null };
  ctx.renderContaAto();
  assert.match(target.innerHTML, /catoAbrirProgramar\('1'\)/);
  assert.doesNotMatch(target.innerHTML, /catoAbrirProgramar\('2'\)/);
  assert.match(target.innerHTML, /Reembolso programado/);
  assert.match(target.innerHTML, /para 10\/01\/2027/);
  assert.match(target.innerHTML, /1 com reembolso programado/);
  // ATO programado nao pode ser excluido nem receber outra saida
  assert.doesNotMatch(target.innerHTML, /catoAbrirBaixa\('2'/);
  ctx.catoAbrirProgramar(1);
  assert.match(target.innerHTML, /id="cato-prog-data" type="date"/);
  assert.match(target.innerHTML, /R\$\s*3\.500,00/);
  ctx.catoFecharModais();
  assert.doesNotMatch(target.innerHTML, /cato-prog-data/);
  // devolucao sai do menu de baixa manual: vira "Programar reembolso"
  ctx.catoAbrirBaixa(1, 'devolucao');
  // so a opcao do filtro do extrato continua com "devolucao"
  assert.equal((target.innerHTML.match(/<option value="devolucao"/g) || []).length, 1);
  assert.match(target.innerHTML, /<option value="desistencia" >|<option value="desistencia"/);
  assert.equal(ctx.catoValidarProgramacao({ dataPrevista: '', telefone: '11999998888', banco: 'X', chavePix: 'y' }).campo, 'cato-prog-data');
  assert.equal(ctx.catoValidarProgramacao({ dataPrevista: '2027-01-10', telefone: '119', banco: 'X', chavePix: 'y' }).campo, 'cato-prog-telefone');
  assert.equal(ctx.catoValidarProgramacao({ dataPrevista: '2027-01-10', telefone: '11999998888', banco: 'X', chavePix: 'y' }), null);
});

test('programar reembolso: cliente aplica o ATO e cria o reembolso pendente', async () => {
  const lista = [{ id: 1, tipo: 'entrada', valor: 3500, cliente: 'JOSE', situacao: 'na_conta' }];
  const reembolsos = [];
  const chamadas = [];
  const ctx = vm.createContext({
    CONTA_ATO_MOVIMENTOS: lista, REEMBOLSOS_ATO: reembolsos,
    appExigirModoOnline() {}, zSetState() {}, normalizarCampoSistema: v => String(v || '').trim(),
    async folhaPagamentoInvocarProtegido(action, payload) {
      chamadas.push({ action, payload });
      return {
        entrada: { id: 1, tipo: 'entrada', valor: 3500, cliente: 'JOSE', situacao: 'reembolso_programado', reembolsos_programados: { id: 7, data_prevista: '2027-01-10', status: 'pendente' } },
        reembolso: { id: 7, cliente: 'JOSE', valor: 3500, data_prevista: '2027-01-10', status: 'pendente', conta_ato_entrada_id: 1 }
      };
    }
  });
  for (const name of ['mapContaAtoComprovanteIn', 'mapContaAtoReembolsoProgramadoIn', 'mapContaAtoIn', 'contaAtoAplicarMovimento', 'mapReembolsoAtoIn', 'dbProgramarReembolsoContaAto']) {
    vm.runInContext(sourceFunction(supabaseSource, name), ctx);
  }
  await ctx.dbProgramarReembolsoContaAto(1, { dataPrevista: '2027-01-10', telefone: '(11) 99999-8888', banco: 'NUBANK', chavePix: 'x@y' });
  assert.equal(chamadas[0].action, 'schedule_ato_account_refund');
  assert.equal(chamadas[0].payload.data_prevista, '2027-01-10');
  assert.equal(lista[0].situacao, 'reembolso_programado');
  assert.equal(lista[0].reembolsoProgramado.dataPrevista, '2027-01-10');
  assert.equal(reembolsos.length, 1);
  assert.equal(reembolsos[0].contaAtoEntradaId, 1);
});
