// Etapa 6: o banco entrega a cada pessoa só as vendas dela, o Dashboard usa
// o placar geral e a folha de pagamento aponta para o cadastro.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const dashSource = ler('js/dashboard.js');
const folhaSource = ler('js/folha-pagamento.js');
const mappersSource = ler('js/supabase-mappers.js');
const utilsSource = ler('js/utils.js');
const authSource = ler('js/auth.js');
const funcaoFolha = ler('supabase/functions/usuario-self-service/index.ts');
const migracao = ler('supabase/migrations/20261215120000_vendas_acesso_por_usuario_e_folha.sql');

function sourceFunction(source, name) {
  const declarations = [...source.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))];
  assert.ok(declarations.length, `Funcao nao encontrada: ${name}`);
  const start = declarations.at(-1).index;
  const corpo = start + source.slice(start).search(/\)\s*\{/) + 1;
  let depth = 0, started = false;
  for (let i = corpo; i < source.length; i++) {
    if (source[i] === '{') { depth++; started = true; }
    if (source[i] === '}') depth--;
    if (started && depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Fim da funcao nao encontrado: ${name}`);
}

test('migração troca o acesso aberto das vendas por regras por usuário', () => {
  assert.match(migracao, /drop policy if exists vendas_authenticated_all on public\.vendas;/);
  assert.doesNotMatch(migracao.replace(/^--.*$/gm, ''), /using \(true\)/);
  for (const policy of ['vendas_select_por_usuario', 'vendas_insert_gestao', 'vendas_update_por_usuario', 'vendas_delete_gestao']) {
    assert.match(migracao, new RegExp(`create policy ${policy} on public\\.vendas`));
  }
  assert.match(migracao, /v_papel in \('dono', 'dir', 'fin', 'rh'\)/);
  assert.match(migracao, /in \('dono', 'dir', 'fin'\)\);\n\n-- Alterar/);
  // Nome só vale quando a venda não tem o número naquele papel.
  assert.match(migracao, /p_corretor_id is null and v_nome <> ''/);
  // Inativo não vê nada.
  assert.match(migracao, /<> 'inativo'/);
});

test('placar do Dashboard não entrega cliente, comissão nem observações', () => {
  const corpo = migracao.slice(migracao.indexOf('create or replace function public.dashboard_vendas_placar'), migracao.indexOf('revoke all on function public.dashboard_vendas_placar'));
  assert.ok(corpo.length > 100);
  for (const proibido of ['cliente', 'comissao', 'anexos', 'telefone', "'obs'"]) {
    assert.ok(!corpo.includes(proibido), `placar não deve ter ${proibido}`);
  }
  assert.match(corpo, /security definer/);
  assert.match(migracao, /grant execute on function public\.dashboard_vendas_placar\(\) to authenticated;/);
});

test('folha ganha usuario_id com ligação inicial por CPF único', () => {
  assert.match(migracao, /add column if not exists usuario_id integer references public\.usuarios\(id\) on delete set null/);
  assert.match(migracao, /folha_pagamento_colaboradores_usuario_unico/);
  assert.match(migracao, /\) = 1;\s*$/);
});

function contextoDash(perfil) {
  const ctx = vm.createContext({ usuarioLogado: perfil == null ? null : { perfil }, VENDAS: [{ id: 1 }], console });
  vm.runInContext(sourceFunction(utilsSource, 'zNormalizarAliasSistema'), ctx);
  vm.runInContext(sourceFunction(utilsSource, 'zUiText'), ctx);
  vm.runInContext(sourceFunction(authSource, 'getPerfil'), ctx);
  vm.runInContext(`const DASH_PAPEIS_VEEM_TUDO = ['dono', 'dir', 'fin', 'rh'];
    var DASH_PLACAR = [{ id: 1 }, { id: 2 }, { id: 3 }]; var dashPlacarCarregado = true; var dashPlacarIndisponivel = false;
    function dashVendaVisivelPerfil(v){ return !!v; } function dashVendaNoPeriodo(){ return true; }`, ctx);
  for (const nome of ['dashPerfilReal', 'dashUsaPlacar', 'dashErroFuncaoAusente', 'dashVendasBase']) {
    vm.runInContext(sourceFunction(dashSource, nome), ctx);
  }
  return ctx;
}

test('Dashboard: gestão usa as vendas carregadas, equipe usa o placar geral', () => {
  for (const perfil of ['Dono', 'Diretor', 'Financeiro', 'RH']) {
    const ctx = contextoDash(perfil);
    assert.equal(vm.runInContext('dashUsaPlacar()', ctx), false, perfil);
    assert.equal(vm.runInContext('dashVendasBase().length', ctx), 1, perfil);
  }
  for (const perfil of ['Gerente', 'Capitão', 'Corretor']) {
    const ctx = contextoDash(perfil);
    assert.equal(vm.runInContext('dashUsaPlacar()', ctx), true, perfil);
    assert.equal(vm.runInContext('dashVendasBase().length', ctx), 3, perfil);
  }
  // Banco ainda sem a função: volta a usar as vendas carregadas.
  const ctx = contextoDash('Corretor');
  vm.runInContext('dashPlacarIndisponivel = true', ctx);
  assert.equal(vm.runInContext('dashVendasBase().length', ctx), 1);
  assert.equal(vm.runInContext(`dashErroFuncaoAusente({ code: 'PGRST202' })`, ctx), true);
  assert.equal(vm.runInContext(`dashErroFuncaoAusente({ message: 'timeout' })`, ctx), false);
});

function contextoFolha() {
  const ctx = vm.createContext({
    USUARIOS: [
      { id: 3, nome: 'ANA SOUZA', status: 'Ativo', cpf: '529.982.247-25', pix: 'ana@x.com', banco: 'Nubank' },
      { id: 4, nome: 'BRUNO', status: 'Ativo', cpf: '', pix: '', banco: '' },
      { id: 5, nome: 'EX', status: 'Inativo', cpf: '1', pix: '', banco: '' },
      { id: 6, nome: 'CARLA', status: 'Ativo', cpf: '', pix: '', banco: '' }
    ],
    FOLHA_PAGAMENTO_COLABORADORES: [],
    normalizarCampoSistema: v => String(v || '').trim().toUpperCase(),
    console
  });
  vm.runInContext(sourceFunction(mappersSource, 'idCadastroOuNulo'), ctx);
  vm.runInContext(sourceFunction(mappersSource, 'mapFolhaPagamentoIn'), ctx);
  vm.runInContext(sourceFunction(mappersSource, 'mapFolhaPagamentoOut'), ctx);
  for (const nome of ['folhaEscape', 'folhaSomenteDigitos', 'folhaNormalizarTexto', 'folhaFormatarCpf', 'folhaVinculoDisponivel', 'folhaUsuarioPorId',
    'folhaUsuariosParaVincular', 'folhaDivergenciasCadastro', 'folhaSeloCadastroHtml']) {
    vm.runInContext(sourceFunction(folhaSource, nome), ctx);
  }
  return ctx;
}

test('folha: mapeia usuario_id só quando o banco já tem a coluna', () => {
  const ctx = contextoFolha();
  assert.equal(vm.runInContext(`'usuarioId' in mapFolhaPagamentoIn({ id: 1, nome: 'a' })`, ctx), false);
  assert.equal(vm.runInContext(`mapFolhaPagamentoIn({ id: 1, usuario_id: '3' }).usuarioId`, ctx), 3);
  assert.equal(vm.runInContext(`mapFolhaPagamentoIn({ id: 1, usuario_id: null }).usuarioId`, ctx), null);
  assert.equal(vm.runInContext(`'usuario_id' in mapFolhaPagamentoOut({ nome: 'a' })`, ctx), false);
  assert.equal(vm.runInContext(`mapFolhaPagamentoOut({ nome: 'a', usuarioId: null }).usuario_id`, ctx), null);
  assert.equal(vm.runInContext(`mapFolhaPagamentoOut({ nome: 'a', usuarioId: 4 }).usuario_id`, ctx), 4);
});

test('folha: lista para ligar esconde quem já está ligado e inativos', () => {
  const ctx = contextoFolha();
  vm.runInContext(`FOLHA_PAGAMENTO_COLABORADORES.push({ id: 1, usuarioId: 3 }, { id: 2, usuarioId: null })`, ctx);
  assert.equal(vm.runInContext('folhaVinculoDisponivel()', ctx), true);
  const ids = vm.runInContext('folhaUsuariosParaVincular(FOLHA_PAGAMENTO_COLABORADORES[1]).map(u => u.id).join()', ctx);
  assert.equal(ids, '4,6');
  // Editando quem já está ligado, o próprio cadastro aparece.
  const idsProprio = vm.runInContext('folhaUsuariosParaVincular(FOLHA_PAGAMENTO_COLABORADORES[0]).map(u => u.id).join()', ctx);
  assert.equal(idsProprio, '3,4,6');
  // Sem a coluna no banco, o campo some.
  vm.runInContext(`FOLHA_PAGAMENTO_COLABORADORES.splice(0, 2, { id: 9 })`, ctx);
  assert.equal(vm.runInContext('folhaVinculoDisponivel()', ctx), false);
});

test('folha: avisa quando CPF, PIX ou banco divergem do cadastro', () => {
  const ctx = contextoFolha();
  const igual = vm.runInContext(`folhaDivergenciasCadastro({ usuarioId: 3, cpf: '52998224725', chavePix: 'ANA@x.com', banco: 'NUBANK' }).join()`, ctx);
  assert.equal(igual, '');
  const diferente = vm.runInContext(`folhaDivergenciasCadastro({ usuarioId: 3, cpf: '11111111111', chavePix: 'outra', banco: 'ITAU' }).join()`, ctx);
  assert.equal(diferente, 'CPF,PIX,banco');
  // Cadastro sem dados bancários não gera aviso.
  assert.equal(vm.runInContext(`folhaDivergenciasCadastro({ usuarioId: 4, cpf: '1', chavePix: 'x', banco: 'y' }).length`, ctx), 0);
  const selo = vm.runInContext(`folhaSeloCadastroHtml({ usuarioId: 3, cpf: '1', chavePix: 'ana@x.com', banco: 'NUBANK' })`, ctx);
  assert.match(selo, /Cadastro: ANA SOUZA/);
  assert.match(selo, /CPF diferente do cadastro/);
  assert.equal(vm.runInContext(`folhaSeloCadastroHtml({ id: 1 })`, ctx), '');
  assert.match(vm.runInContext(`folhaSeloCadastroHtml({ usuarioId: null })`, ctx), /Sem cadastro no sistema/);
});

test('serviço da folha lê e grava usuario_id com reserva para banco antigo', () => {
  assert.match(funcaoFolha, /usuario_id\?: number \| string \| null;/);
  assert.match(funcaoFolha, /function payrollMissingUserColumn/);
  assert.match(funcaoFolha, /select\(`\$\{PAYROLL_SELECT\},usuario_id`\)/);
  assert.match(funcaoFolha, /if \(informouUsuario\) payload\.usuario_id = usuarioId;/);
  assert.match(funcaoFolha, /já está ligado a outra pessoa da folha/);
});
