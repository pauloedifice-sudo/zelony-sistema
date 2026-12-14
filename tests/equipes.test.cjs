const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const equipesSource = ler('js/equipes.js');
const mappersSource = ler('js/supabase-mappers.js');
const authSource = ler('js/auth.js');
const utilsSource = ler('js/utils.js');
const migracao = ler('supabase/migrations/20261214200000_equipes_e_vinculos_por_id.sql');

function sourceFunction(source, name) {
  const declarations = [...source.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))];
  assert.ok(declarations.length, `Funcao nao encontrada: ${name}`);
  const start = declarations.at(-1).index;
  let depth = 0, started = false;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '{') { depth++; started = true; }
    if (source[i] === '}') depth--;
    if (started && depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Fim da funcao nao encontrado: ${name}`);
}

const USUARIOS_BASE = [
  { id: 13, nome: 'ZELONY', perfil: 'Dono', status: 'Ativo', equipe: '' },
  { id: 1, nome: 'CÉSAR JR.', perfil: 'Diretor', status: 'Ativo', equipe: '' },
  { id: 10, nome: 'RAFAEL OLIVEIRA DA SILVA', perfil: 'Diretor', status: 'Inativo', equipe: 'ALPHA' },
  { id: 102, nome: 'FERNANDO MAKOHIN', perfil: 'Gerente', status: 'Ativo', equipe: 'INVICTOS', equipeId: 3 },
  { id: 130, nome: 'LUIZ CARLOS DA SILVA', perfil: 'Corretor', status: 'Ativo', equipe: 'INVICTOS', equipeId: 3 },
  { id: 359, nome: 'ÁLAN VICTOR KALINOWSKI', perfil: 'Gerente', status: 'Ativo', equipe: 'KALI', equipeId: 4 },
  { id: 310, nome: 'MARILSE FRATTTI', perfil: 'CapitÃ£o', status: 'Ativo', equipe: 'ZELONY', equipeId: 7 },
  { id: 33, nome: 'RUBENS JACINTO', perfil: 'Corretor', status: 'Ativo', equipe: 'ZELONY', equipeId: 7 },
  { id: 118, nome: 'MARLON RODRIGUES BOA', perfil: 'Gerente', status: 'Inativo', equipe: 'MASTER', equipeId: 5 },
  { id: 400, nome: 'NOVA GERENTE', perfil: 'Gerente', status: 'Ativo', equipe: '', equipeId: null }
];
const EQUIPES_BASE = [
  { id: 3, nome: 'INVICTOS', unidade: 'Centro', gerente_id: 102, ativa: true },
  { id: 4, nome: 'KALI', unidade: 'Centro', gerente_id: 359, ativa: true },
  { id: 5, nome: 'MASTER', unidade: 'Cristo Rei', gerente_id: 118, ativa: false },
  { id: 7, nome: 'ZELONY', unidade: 'Cristo Rei', gerente_id: 13, ativa: true }
];

function contexto() {
  const ctx = vm.createContext({
    USUARIOS: JSON.parse(JSON.stringify(USUARIOS_BASE)),
    zUiHtml: t => String(t == null ? '' : t),
    console
  });
  vm.runInContext(sourceFunction(utilsSource, 'zNormalizarAliasSistema'), ctx);
  vm.runInContext(sourceFunction(utilsSource, 'zUiText'), ctx); // o mesmo conserto de texto do app
  vm.runInContext(sourceFunction(authSource, 'getPerfil'), ctx);
  vm.runInContext(sourceFunction(authSource, 'usuarioStatusNormalizado'), ctx);
  vm.runInContext(sourceFunction(authSource, 'usuarioEstaAtivo'), ctx);
  vm.runInContext(equipesSource, ctx);
  vm.runInContext(`EQUIPES.splice(0, EQUIPES.length, ...${JSON.stringify(EQUIPES_BASE)}.map(mapEquipeIn)); equipesTabelaDisponivel = true;`, ctx);
  return ctx;
}

test('diretor e dono ficam acima das equipes', () => {
  const c = contexto();
  assert.equal(c.usuarioAcimaDasEquipes('Diretor'), true);
  assert.equal(c.usuarioAcimaDasEquipes('Dono'), true);
  assert.equal(c.usuarioAcimaDasEquipes('Gerente'), false);
  // Rafael (diretor inativo) ainda tem "ALPHA" escrito, mas não conta como membro de equipe
  const alpha = c.mapEquipeIn({ id: 1, nome: 'ALPHA', ativa: false });
  assert.equal(c.equipeMembros(alpha, { todos: true }).length, 0);
});

test('capitã com perfil corrompido continua sendo reconhecida como capitã da equipe', () => {
  const c = contexto();
  const zelony = c.equipePorId(7);
  assert.deepEqual(c.equipeCapitaes(zelony).map(u => u.nome), ['MARILSE FRATTTI']);
  assert.equal(c.equipeGerente(zelony).nome, 'ZELONY');
});

test('equipe da venda: a que o gerente lidera, senão a do gerente, senão a do corretor', () => {
  const c = contexto();
  const u = id => c.USUARIOS.find(x => x.id === id);
  assert.equal(c.equipeIdDaVenda(u(102), u(130)), 3);       // gerente da INVICTOS
  assert.equal(c.equipeIdDaVenda(u(13), u(33)), 7);         // conta ZELONY (dono) lidera a ZELONY
  assert.equal(c.equipeIdDaVenda(u(400), u(130)), 3);       // gerente sem equipe: cai na do corretor
  assert.equal(c.equipeIdDaVenda(u(1), null), null);        // diretor sozinho: sem equipe
});

test('uma equipe tem um gerente só', () => {
  const c = contexto();
  assert.match(c.usuarioConflitoGerenteEquipe(400, 'Gerente', 3), /já tem gerente \(FERNANDO MAKOHIN\)/);
  assert.equal(c.usuarioConflitoGerenteEquipe(102, 'Gerente', 3), '');   // o próprio gerente
  assert.equal(c.usuarioConflitoGerenteEquipe(400, 'Corretor', 3), '');  // corretor pode entrar
  assert.equal(c.usuarioConflitoGerenteEquipe(400, 'Gerente', 5), '');   // gerente antigo inativo não trava
  assert.match(c.eqValidarEquipe({ nome: 'NOVA', gerenteId: 102, ativa: true }, null), /já é gerente da equipe INVICTOS/);
});

test('validação da equipe: nome obrigatório, sem repetição, não encerra com gente ativa', () => {
  const c = contexto();
  assert.match(c.eqValidarEquipe({ nome: '  ', ativa: true }, null), /Informe o nome/);
  assert.match(c.eqValidarEquipe({ nome: 'kali', ativa: true }, null), /Já existe a equipe KALI/);
  assert.match(c.eqValidarEquipe({ nome: 'master', ativa: true }, null), /encerrada/);
  assert.match(c.eqValidarEquipe({ nome: 'INVICTOS', gerenteId: 102, ativa: false }, 3), /ainda tem 2 colaboradores ativos/);
  assert.equal(c.eqValidarEquipe({ nome: 'INVICTOS NOVA', gerenteId: 102, ativa: true }, 3), '');
});

test('lista de equipes usa o número quando o cadastro existe e o nome antes da migração', () => {
  const c = contexto();
  const html = c.eqOpcoesSelectHtml(5);
  assert.match(html, /value="3"/);
  assert.match(html, /MASTER \(encerrada\)/); // equipe atual encerrada continua aparecendo
  vm.runInContext('equipesTabelaDisponivel = false;', c);
  const antes = c.eqOpcoesSelectHtml('INVICTOS');
  assert.match(antes, /value="INVICTOS" selected/);
});

test('vínculos da venda: grava números preenchidos e só limpa quando pedido', () => {
  const ctx = vm.createContext({});
  vm.runInContext(mappersSource.match(/const VENDA_COLUNAS_VINCULO=.*\n/)[0].replace('const ', 'var '), ctx);
  vm.runInContext(mappersSource.match(/const VENDA_CAMPOS_VINCULO=.*\n/)[0].replace('const ', 'var '), ctx);
  ['idCadastroOuNulo', 'vendaVinculosIn', 'vendaVinculosOut'].forEach(n => vm.runInContext(sourceFunction(mappersSource, n), ctx));
  ctx.colunaAusenteSupabaseRegistrada = () => false;
  assert.deepEqual({ ...ctx.vendaVinculosOut({ corretorId: 130, gerenteId: '102', capitaoId: null, equipeId: 3 }) },
    { corretor_id: 130, gerente_id: 102, equipe_id: 3 });
  assert.deepEqual({ ...ctx.vendaVinculosOut({ corretorId: null, _limparVinculos: ['corretorId'] }) }, { corretor_id: null });
  assert.deepEqual({ ...ctx.vendaVinculosIn({ corretor_id: 5, equipe_id: null }) }, { corretorId: 5, equipeId: null });
  assert.deepEqual({ ...ctx.vendaVinculosIn({ corretor: 'X' }) }, {});
  ctx.colunaAusenteSupabaseRegistrada = () => true; // antes da migração não envia nada
  assert.deepEqual({ ...ctx.vendaVinculosOut({ corretorId: 130 }) }, {});
});

test('migração: equipes com gerente único, diretor fora e texto sincronizado', () => {
  assert.match(migracao, /create table if not exists public\.equipes/);
  assert.match(migracao, /equipes_gerente_unico_ativa/);
  assert.match(migracao, /not in \('diretor', 'dono'\)/);
  assert.match(migracao, /set perfil = 'Capitão'/);
  assert.match(migracao, /upper\(btrim\(e\.nome\)\) = 'ZELONY'/);
  ['corretor_id', 'capitao_id', 'gerente_id', 'diretor_id', 'diretor2_id', 'equipe_id']
    .forEach(c => assert.match(migracao, new RegExp(`add column if not exists ${c}`)));
  assert.doesNotMatch(migracao, /update public\.vendas/); // vendas antigas ficam para a etapa 3
});

test('formulários: perfil Capitão sem texto corrompido e equipe escolhida numa lista', () => {
  const html = ler('index.html');
  assert.doesNotMatch(html, /value="CapitÃ£o"/);
  assert.match(html, /<select id="mu-equipe">/);
  assert.match(html, /<select id="inv-equipe">/);
  assert.match(html, /id="m-equipe"/);
  assert.match(html, /js\/equipes\.js\?v=/);
});
