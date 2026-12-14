// Etapa 5: histórico oficial de equipe (quem esteve em qual equipe e quando).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const equipesSource = ler('js/equipes.js');
const dashSource = ler('js/dashboard.js');
const vendasSource = ler('js/vendas.js');
const utilsSource = ler('js/utils.js');
const authSource = ler('js/auth.js');
const migracao = ler('supabase/migrations/20261215090000_equipes_historico.sql');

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

const USUARIOS = [
  { id: 102, nome: 'FERNANDO MAKOHIN', perfil: 'Gerente', status: 'Ativo', equipe: 'INVICTOS', equipeId: 8 },
  { id: 33, nome: 'RUBENS JACINTO', perfil: 'Corretor', status: 'Ativo', equipe: 'ZELONY', equipeId: 19 }
];
const EQUIPES = [
  { id: 8, nome: 'INVICTOS', unidade: 'Centro', gerente_id: 102, ativa: true },
  { id: 14, nome: 'SFT', unidade: 'Centro', gerente_id: null, ativa: false },
  { id: 3, nome: 'CLOSERS', unidade: 'Centro', gerente_id: null, ativa: false },
  { id: 19, nome: 'ZELONY', unidade: 'Cristo Rei', gerente_id: null, ativa: true }
];
const HISTORICO = [
  { id: 1, usuario_id: 102, equipe_id: 14, desde: '2026-06-10', ate: '2026-08-03', origem: 'historico' },
  { id: 2, usuario_id: 102, equipe_id: 8, desde: '2026-08-03', ate: null, origem: 'historico' },
  { id: 3, usuario_id: 33, equipe_id: 3, desde: '2026-03-11', ate: '2026-08-22', origem: 'historico' },
  { id: 4, usuario_id: 33, equipe_id: 19, desde: '2026-09-25', ate: null, origem: 'automatico', alterado_por: 'CÉSAR' }
];

function contexto() {
  const ctx = vm.createContext({ dashDataDe: '', USUARIOS: JSON.parse(JSON.stringify(USUARIOS)), zUiHtml: t => String(t == null ? '' : t), console });
  vm.runInContext(sourceFunction(utilsSource, 'zNormalizarAliasSistema'), ctx);
  vm.runInContext(sourceFunction(utilsSource, 'zUiText'), ctx);
  vm.runInContext(sourceFunction(authSource, 'getPerfil'), ctx);
  vm.runInContext(sourceFunction(authSource, 'usuarioStatusNormalizado'), ctx);
  vm.runInContext(sourceFunction(authSource, 'usuarioEstaAtivo'), ctx);
  for (const nome of ['normalizarTextoBusca', 'chavesNomePessoa', 'campoVendaBatePessoa', 'obterMetaCorretorVenda', 'getUsuarioCorretorVenda',
    'vendaVinculoId', 'usuarioPorIdCadastro', 'getUsuarioCorretorDaVenda', 'getUsuarioVendaPorCampo']) {
    vm.runInContext(sourceFunction(vendasSource, nome), ctx);
  }
  vm.runInContext(equipesSource, ctx);
  vm.runInContext(`EQUIPES.splice(0, EQUIPES.length, ...${JSON.stringify(EQUIPES)}.map(mapEquipeIn)); equipesTabelaDisponivel = true;
    EQUIPES_HISTORICO.splice(0, EQUIPES_HISTORICO.length, ...${JSON.stringify(HISTORICO)}.map(mapEquipeHistoricoIn)); equipesHistoricoDisponivel = true;`, ctx);
  for (const nome of ['dashTexto', 'dashNorm', 'dashCampoBateUsuario', 'dashUsuarioPorCampo', 'dashParseISO', 'dashDataSomenteDia', 'dashDataVenda',
    'dashEquipeDoGerenteNaData', 'dashEquipeVenda']) {
    vm.runInContext(sourceFunction(dashSource, nome), ctx);
  }
  return ctx;
}

test('equipe da pessoa num dia: o dia da troca ja conta na equipe nova', () => {
  const ctx = contexto();
  assert.equal(ctx.equipeDoUsuarioEm(102, '2026-07-15').nome, 'SFT');
  assert.equal(ctx.equipeDoUsuarioEm(102, '2026-08-03').nome, 'INVICTOS');
  assert.equal(ctx.equipeDoUsuarioEm(102, '2026-05-01'), null);
  // Entre 22/08 e 25/09 o Rubens ficou sem equipe.
  assert.equal(ctx.equipeDoUsuarioEm(33, '2026-09-01'), null);
  assert.equal(ctx.equipeDoUsuarioEm(33, '2026-12-01').nome, 'ZELONY');
});

test('movimentos da equipe: entradas e saidas com data, mais recentes primeiro', () => {
  const ctx = contexto();
  const sft = JSON.parse(JSON.stringify(ctx.equipeMovimentos(14))).map(m => [m.tipo, m.data, m.usuarioId]);
  assert.deepEqual(sft, [['saiu', '2026-08-03', 102], ['entrou', '2026-06-10', 102]]);
  const html = ctx.eqHtmlHistoricoEquipe(ctx.equipePorId(19));
  assert.match(html, /RUBENS JACINTO/);
  assert.match(html, /Entrou em 25\/09\/2026 · CÉSAR/);
});

test('dashboard: venda sem equipe gravada usa a equipe do gerente no dia da venda', () => {
  const ctx = contexto();
  assert.equal(ctx.dashEquipeVenda({ gerente: 'FERNANDO MAKOHIN', gerenteId: 102, data: '15/07/2026' }), 'SFT');
  assert.equal(ctx.dashEquipeVenda({ gerente: 'FERNANDO MAKOHIN', gerenteId: 102, data: '10/09/2026' }), 'INVICTOS');
  // Equipe gravada na venda continua mandando.
  assert.equal(ctx.dashEquipeVenda({ gerente: 'FERNANDO MAKOHIN', gerenteId: 102, data: '15/07/2026', equipeId: 19 }), 'ZELONY');
});

test('modal do colaborador lista as equipes por onde passou', () => {
  const ctx = contexto();
  const html = ctx.eqHtmlHistoricoUsuario({ id: 102 });
  assert.match(html, /INVICTOS<\/b><span>desde 03\/08\/2026/);
  assert.match(html, /SFT<\/b><span>10\/06\/2026 a 03\/08\/2026/);
});

test('migracao: um periodo aberto por pessoa, gatilho sem coluna fixa e carga do passado so uma vez', () => {
  assert.match(migracao, /create unique index if not exists equipes_historico_um_aberto\s+on public\.equipes_historico \(usuario_id\) where ate is null/);
  assert.match(migracao, /after insert or update on public\.usuarios/);
  assert.match(migracao, /if exists \(select 1 from public\.equipes_historico\) then/);
  assert.match(migracao, /security definer/);
  assert.doesNotMatch(migracao, /for (insert|update|delete) to authenticated/);
});
