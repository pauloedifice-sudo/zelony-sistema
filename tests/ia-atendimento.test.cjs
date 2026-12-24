const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ler = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const AGORA = new Date('2026-12-22T15:00:00-03:00').getTime();

function contexto() {
  const ctx = { console, Date, Math, JSON, Set, Map, Intl, setTimeout, clearInterval, document: { getElementById: () => null }, localStorage: { getItem: () => null, setItem() {} } };
  vm.createContext(ctx);
  vm.runInContext(ler('js/crm.js') + '\n' + ler('js/ia.js') + '\nthis.setZia = v => { zia = Object.assign(ziaVazio(), v); }; this.liberar = c => { crmPermitido = true; crmPodeConfigurar = c; };', ctx);
  return ctx;
}

// Trecho puro da Edge Function (sem os imports do Deno e sem subir o servidor).
function funcao() {
  const { stripTypeScriptTypes } = require('node:module');
  const fonte = ler('supabase/functions/crm-ia-atendimento/index.ts');
  const js = stripTypeScriptTypes(fonte).replace(/^import .*$/gm, '').replace(/^export /gm, '').replace(/Deno\.serve\([\s\S]*$/, '');
  const ctx = { Deno: { env: { get: () => '' } }, crypto, TextEncoder, setTimeout, fetch() {}, console };
  vm.createContext(ctx);
  vm.runInContext(js, ctx);
  return ctx;
}
const semTipos = typeof require('node:module').stripTypeScriptTypes !== 'function' ? 'Node sem stripTypeScriptTypes' : false;
const at = o => Object.assign({ id: 1, nome: 'Bruna', telefone: '41900000001', origem: 'formulario', etapa: 'aguardando', nota: null, renda: null, regiao: null, nome_situacao: null, tentativas: 0, pausada: false }, o);

test('IA começa fechada, com menu escondido, e só abre para quem configura o CRM', () => {
  const ctx = contexto();
  assert.equal(ctx.ziaPodeAcessar(), false);
  ctx.liberar(false);
  assert.equal(ctx.ziaPodeAcessar(), false);
  ctx.liberar(true);
  assert.equal(ctx.ziaPodeAcessar(), true);
  assert.match(ler('index.html'), /id="sb-ia"[^>]*style="display:none;"/);
  assert.match(ler('js/auth.js'), /m === 'ia' && !\(typeof ziaPodeAcessar === 'function' && ziaPodeAcessar\(\)\)/);
});

test('toda ação da IA e da roleta confere a permissão antes de qualquer coisa', () => {
  const fonte = ler('supabase/functions/usuario-self-service/index.ts');
  const acoes = [...fonte.matchAll(/action === "(crm_(?:ia|roleta)_\w+)"\) \{\s*return await (\w+)\(/g)];
  assert.equal(acoes.length, 12);
  for (const [, acao, fn] of acoes) {
    assert.match(fonte, new RegExp(`async function ${fn}\\([^)]*\\) \\{\\n  const ctx = await crmEntradasAuth\\(req\\);\\n  if \\("response" in ctx\\) return ctx\\.response;`), acao);
  }
  assert.doesNotMatch(fonte.match(/const CRM_IA_CONFIG = .*/)[0], /tique_chave/);
});

test('a migração fecha tabelas e funções para quem usa a chave pública', () => {
  const sql = ler('supabase/migrations/20261222120000_ia_atendimento.sql');
  for (const t of ['crm_ia_config', 'crm_roletas', 'crm_roleta_participantes', 'crm_ia_atendimentos', 'crm_ia_mensagens', 'crm_ia_eventos', 'crm_roleta_entregas']) assert.ok(sql.includes(`'${t}'`), t);
  assert.match(sql, /enable row level security/);
  assert.doesNotMatch(sql, /create policy/i);
});

test('evolução conta cada etapa e a porcentagem sobre a anterior', () => {
  const ctx = contexto();
  const tres = { renda: 4000, regiao: 'curitiba', nome_situacao: 'limpo' };
  const ev = ctx.ziaEvolucao([at({}), at({ chamado_em: 'x' }), at({ chamado_em: 'x', respondeu_em: 'x' }), at({ chamado_em: 'x', respondeu_em: 'x', etapa: 'roleta', ...tres })]);
  assert.equal(ev.map(e => e.total).join(), '4,3,2,1,1');
  assert.equal(ev[1].frase, '75% dos que entraram');
  assert.equal(ctx.ziaEvolucao([])[0].largura, 0);
});

test('filtros por nome sem acento, telefone, campanha, nota e pausada', () => {
  const ctx = contexto();
  const lista = [at({ id: 1, nome: 'Otávio', campanha: 'A', nota: 3 }), at({ id: 2, telefone: '41911112222', pausada: true })];
  const f = o => ctx.ziaFiltrar(lista, Object.assign({ busca: '', origem: '', campanha: '', nota: '', pausada: false }, o)).map(a => a.id).join();
  assert.equal(f({ busca: 'otavio' }), '1');
  assert.equal(f({ busca: '1111-2222' }), '2');
  assert.equal(f({ campanha: 'Sem campanha' }), '2');
  assert.equal(f({ nota: '3' }), '1');
  assert.equal(f({ nota: 'sem' }), '2');
  assert.equal(f({ pausada: true }), '2');
});

test('nome e mensagem do lead não viram HTML na tela', () => {
  const ctx = contexto();
  const mau = '<img src=x onerror=alert(1)>';
  ctx.setZia({ dados: { config: { ativa: true, falta: [], wa_status: 'conectado' }, corretores: [], atendimentos: [] } });
  const a = at({ nome: mau, campanha: mau, resumo: mau, criado_em: new Date(AGORA).toISOString(), etapa_desde: new Date(AGORA).toISOString() });
  const html = ctx.ziaCartaoHtml(a, AGORA) + ctx.ziaLadoHtml(a, AGORA) + ctx.ziaMsgsHtml({ atendimento: a, mensagens: [{ id: 1, autor: 'lead', texto: mau, enviado_em: a.criado_em }], eventos: [{ texto: mau, criado_em: a.criado_em }] }, AGORA);
  assert.doesNotMatch(html, /<img src=x/);
});

test('roleta incompleta não é salva, e quem sai da roleta sai da escala', () => {
  const ctx = contexto();
  const r = { nome: 'A', tipo: 'periodo', dias: [1], periodos: [], horarios: [], escala: [] };
  assert.match(ctx.ziaRolProblema(r), /período/);
  assert.equal(ctx.ziaRolProblema({ ...r, periodos: [{ ini: '09:00', fim: '19:00' }] }), '');
  assert.match(ctx.ziaRolProblema({ ...r, tipo: 'continuo', dias: [] }), /dia/);
  const rol = { participantes: [{ id: 1 }, { id: 2 }], escala: [{ dia: 1, participantes: [1, 2] }], edPes: [1] };
  ctx.setZia({ rol });
  ctx.ziaRolRemover([1]);
  assert.equal(rol.escala[0].participantes.join(), '2');
  assert.equal(rol.edPes.length, 0);
});

test('mensagens prontas trocam nome e corretor, e ficam corretas sem o nome', { skip: semTipos }, () => {
  const { preencher } = funcao();
  assert.equal(preencher('Oi, {nome}! {corretor} vai te chamar.', 'JULIANO prado', 'ANA LIMA'), 'Oi, Juliano! Ana vai te chamar.');
  assert.equal(preencher('Oi, {nome}! {corretor} vai te chamar.', '', null), 'Oi! Um corretor da nossa equipe vai te chamar.');
  assert.equal(preencher('Oi, {nome}!', '🔥🔥', ''), 'Oi!');
});

test('resposta da IA fora do formato ou com valor estranho não é gravada', { skip: semTipos }, () => {
  const { lerResposta } = funcao();
  const base = { mensagem: 'oi', nome: null, renda: 4100, regiao: 'curitiba', nome_situacao: 'limpo', passar_para: null, entregar: false, resumo: '' };
  assert.equal(lerResposta(JSON.stringify(base)).dados.renda, 4100);
  const ruim = lerResposta(JSON.stringify({ ...base, renda: -5, regiao: 'marte', nome_situacao: 'x', passar_para: 'xx', entregar: 'sim' }));
  assert.equal([ruim.dados.renda, ruim.dados.regiao, ruim.dados.nome_situacao, ruim.passar, ruim.entregar].join(), ',,,,false');
  const visita = lerResposta(JSON.stringify({ ...base, passar_para: 'visita', entregar: true }));
  assert.equal([visita.passar, visita.entregar].join(), 'visita,false');
  assert.throws(() => lerResposta('{"mensagem":1}'));
  assert.throws(() => lerResposta('texto solto'));
});

test('histórico para a IA começa pelo lead e pula o que não foi enviado', { skip: semTipos }, () => {
  const { historico } = funcao();
  const h = historico({ origem: 'formulario' }, [{ autor: 'ia', texto: 'Oi' }, { autor: 'ia', texto: 'falhou', status: 'erro' }, { autor: 'lead', tipo: 'audio', texto: null }, { autor: 'equipe', texto: 'Sou o Yuri' }]);
  assert.equal(h.map(m => m.role).join(), 'user,assistant,user,assistant');
  assert.equal(h[2].content, '[áudio]');
  assert.match(h[3].content, /pessoa da equipe/);
});

const CFG = { personalidade: 'Fala com calma.', objetivo: '', pergunta_renda: 'R?', pergunta_regiao: 'G?', pergunta_nome: 'N?', conhecimento: 'Só na planta.', duvidas: [{ p: 'Tem FGTS?', r: 'Sim.' }, { p: 'x', r: '' }], pode_prometer: 'Visita', nao_pode: '' };

test('textos da tela entram nas instruções, sem tirar as regras fixas', { skip: semTipos }, () => {
  const { instrucoes } = funcao();
  const t = instrucoes(CFG, ['Pinhais']);
  for (const parte of ['Fala com calma.', 'Só na planta.', '- Tem FGTS?\n  Sim.', 'Visita', 'Pinhais', 'nem diga que é uma pessoa', 'não negue', 'Não invente valores', 'Não conte ao lead a regra']) assert.ok(t.includes(parte), parte);
  assert.ok(t.indexOf('G?') < t.indexOf('R?') && t.indexOf('R?') < t.indexOf('N?'));
  assert.doesNotMatch(t, /Objetivo da conversa:|não pode fazer:|undefined|- x/);
  assert.ok(t.indexOf('Regras do atendimento') > t.indexOf('Visita'));
});

test('fim das perguntas responde a dúvida do lead, e desqualificado não recebe promessa de corretor', { skip: semTipos }, () => {
  const { mensagemFinal, semPromessa, situacao, instrucoes } = funcao();
  const cfg = { mensagem_qualificado: 'Obrigada, {nome}! {corretor} vai te chamar.', mensagem_desqualificado: 'Obrigada, {nome}!' };
  assert.equal(mensagemFinal(cfg, 1, 'jonas', 'Dá para seguir.', 'Yuri Lima'), 'Dá para seguir.\n\nObrigada, Jonas! Yuri vai te chamar.');
  assert.equal(mensagemFinal(cfg, 3, 'Ana', ''), 'Obrigada, Ana! Um corretor da nossa equipe vai te chamar.');
  assert.equal(mensagemFinal(cfg, 0, 'Ana', 'Dá para seguir.'), 'Obrigada, Ana!');
  assert.equal(mensagemFinal({ ...cfg, mensagem_fora_regiao: 'Não atendemos aí, {nome}.' }, 0, 'Ana', '', null, new Date(), 'fora'), 'Não atendemos aí, Ana.');
  assert.equal(mensagemFinal({ ...cfg, mensagem_fora_regiao: 'Não atendemos aí.' }, 0, 'Ana', '', null, new Date(), 'rm'), 'Obrigada, Ana!');
  assert.match(instrucoes(CFG, []), /sem perguntar se aceitaria Curitiba/);
  assert.match(instrucoes(CFG, []), /Nunca pergunte se a pessoa prefere casa ou apartamento/);
  assert.match(instrucoes(CFG, []), /peça o nome já na primeira mensagem/);
  assert.match(instrucoes(CFG, []), /Nunca pergunte da restrição antes de saber a renda/);
  assert.match(situacao({ etapa: 'desqualificado' }, null), /nenhum corretor vai chamar/);
  assert.doesNotMatch(semPromessa('desqualificado', 'Já anotei. Um corretor da Zelony vai te chamar.'), /corretor/);
  assert.equal(semPromessa('desqualificado', 'Obrigada, Ana!'), 'Obrigada, Ana!');
  assert.equal(semPromessa('qualificacao', 'O corretor confirma.'), 'O corretor confirma.');
  assert.match(instrucoes(CFG, []), /Enquanto faltar alguma resposta, não diga que um corretor vai chamar/);
});

test('resposta de pergunta antiga não volta no fim da conversa', { skip: semTipos }, () => {
  const { duvidaAtual } = funcao();
  assert.equal(duvidaAtual([{ texto: 'qual a parcela?' }, { texto: 'não devo nada, nome limpo' }], 'O corretor simula.'), '');
  assert.equal(duvidaAtual([{ texto: 'limpo. aceita FGTS' }], 'Dá para usar.'), 'Dá para usar.');
  assert.equal(duvidaAtual([], 'x'), '');
});

test('resposta clara vale na hora, sem a IA perguntar de novo', { skip: semTipos }, () => {
  const { respostaClara } = funcao();
  const rm = ['Colombo', 'São José dos Pinhais', 'Pinhais'];
  const ver = (ia, ...lead) => { const r = respostaClara([{ autor: 'ia', texto: ia }, ...lead.map(texto => ({ autor: 'lead', texto }))], rm); return r.nome_situacao || r.regiao || '-'; };
  const nome = 'Hoje tem alguma restrição no nome? Se tiver, sem problema, muitas vezes tem solução 😊';
  assert.equal(['Não tenho', 'nao', 'Não, nenhuma!', 'Limpo', 'Tenho sim', 'sim', 'acho que não tenho', 'não sei', 'não lembro', 'tenho uma dúvida', 'Não tenho. Aceita FGTS?'].map(x => ver(nome, x)).join(' '),
    'limpo limpo limpo limpo sujo sujo - - - - -');
  assert.equal(ver('Não tem restrição no nome? Lembra de alguma dívida em atraso?', 'Não tenho'), 'limpo');
  assert.equal(ver('Não tem restrição no nome?', 'sim'), '-');
  assert.equal(ver('Como você se chama? E hoje tem alguma restrição no nome?', 'não tenho'), '-');
  assert.equal(ver('Qual é a renda da família?', 'não tenho'), '-');
  const onde = 'Com quem eu falo? E você quer comprar em Curitiba ou na região metropolitana?';
  assert.equal(['Sou a Lia, em Colombo', 'Ana. São José dos Pinhais', 'Curitiba', 'região metropolitana', 'Curitiba ou Pinhais', 'moro em Colombo', 'Paranaguá', 'não quero Curitiba'].map(x => ver(onde, x)).join(' '),
    'rm rm curitiba rm - - - -');
  assert.equal(ver(onde, 'Lia', 'Colombo'), 'rm');
  assert.equal(Object.keys(respostaClara([{ autor: 'ia', texto: nome }, { autor: 'lead', texto: 'não', tipo: 'audio' }], rm)).length, 0);
});

test('fora do horário e no domingo a mensagem final avisa que o corretor chama depois', { skip: semTipos }, () => {
  const { mensagemFinal, partes } = funcao();
  const cfg = { mensagem_qualificado: 'Já já.', mensagem_fora_horario: 'Depois.', hora_ini: '08:00:00', hora_fim: '20:00:00' };
  const em = t => mensagemFinal(cfg, 2, 'Ana', '', null, new Date(t));
  assert.equal(['2026-12-23T07:59-03:00', '2026-12-23T08:00-03:00', '2026-12-23T19:59-03:00', '2026-12-23T20:00-03:00', '2026-12-27T10:00-03:00'].map(em).join(' '), 'Depois. Já já. Já já. Depois. Depois.');
  assert.equal([...partes({ varias_mensagens: true }, 'a\n\nb\n\nc\n\nd')].join('|'), 'a|b|c\n\nd');
  assert.equal([...partes({}, 'a\n\nb')].join('|'), 'a\n\nb');
  assert.equal(partes({ varias_mensagens: true }, '').length, 0);
});

test('sem nome de gente o lead não vai para a roleta, e a IA pede o nome', { skip: semTipos }, () => {
  const { semNome, pedirNome } = funcao();
  const ia = (nome, faltaNome) => ({ dados: { nome }, faltaNome });
  assert.equal(semNome(ia('Lia', true), null), false);
  assert.equal(semNome(ia(null, false), 'Maria Santos'), false);
  assert.equal(semNome(ia(null, true), 'Deus é fiel'), true);
  assert.equal(semNome(ia(null, false), '🔥'), true);
  assert.equal(semNome(ia(null, false), null), true);
  assert.equal(pedirNome('Ótimo! E como você se chama?'), 'Ótimo! E como você se chama?');
  assert.match(pedirNome('Prontinho! Já passei para o corretor.'), /Como você se chama\?/);
  const sql = ler('supabase/migrations/20261224002000_ia_nome_obrigatorio.sql');
  assert.ok(sql.indexOf("'falta_nome', true") < sql.indexOf('crm_receber_lead('));
});

test('retomada usa a primeira pergunta que falta', { skip: semTipos }, () => {
  const { perguntaPendente } = funcao();
  assert.equal([{}, { renda: 0 }, { renda: 1, regiao: 'rm' }, { renda: 1, regiao: 'rm', nome_situacao: 'sujo' }].map(perguntaPendente).join(), 'regiao,regiao,nome,');
  assert.equal(perguntaPendente({ renda: 1, regiao: 'rm', nome_situacao: 'sujo', sem_nome: true }), 'chamar');
  assert.equal([{ regiao: 'rm' }, { regiao: 'rm', tipo_imovel: 'casa' }, { regiao: 'rm', renda: 1 }].map(perguntaPendente).join(), 'renda,renda,nome');
});

test('tela e servidor editam os mesmos ajustes, e o banco tem todos eles', () => {
  const tela = [...ler('js/ia.js').match(/const ZIA_CFG = \[([\s\S]*?)\];/)[1].matchAll(/'(\w+)'/g)].map(m => m[1]);
  const servidor = ler('supabase/functions/usuario-self-service/index.ts'), lidos = servidor.match(/const CRM_IA_CONFIG = "(.*)"/)[1].split(',');
  const valida = servidor.slice(servidor.indexOf('const CRM_IA_TEXTOS'), servidor.indexOf('async function crmIaConfigSalvar'));
  const tabela = ler('supabase/migrations/20261222120000_ia_atendimento.sql').split('create table if not exists public.crm_roletas')[0]
    + ler('supabase/migrations/20261223200000_ia_conversa_calibrada.sql').replace(/add column if not exists /g, '')
    + ler('supabase/migrations/20261223233000_ia_roteiro_e_regras.sql').replace(/add column if not exists /g, '')
    + ler('supabase/migrations/20261223235900_ia_fora_da_regiao.sql').replace(/add column if not exists /g, '');
  for (const k of tela) {
    assert.ok(lidos.includes(k), 'lido: ' + k);
    assert.ok(valida.includes(`"${k}"`), 'validado: ' + k);
    assert.match(tabela, new RegExp(`\\n  ${k} `), 'coluna: ' + k);
  }
});

test('ajustes: versão anterior volta para a tela sem salvar, e o texto não vira HTML', () => {
  const ctx = contexto();
  ctx.liberar(true);
  const g = { ...CFG, personalidade: '</textarea><img src=x>', hora_ini: '08:00:00', hora_fim: '20:00:00', falta: [], wa_status: 'conectado', anterior: { personalidade: 'Antiga', duvidas: [{ p: '<b>a</b>', r: 'b' }] } };
  ctx.setZia({ dados: { config: g }, aba: 'ajustes' });
  assert.doesNotMatch(ctx.ziaAjustesHtml(AGORA), /<img src=x/);
  ctx.ziaCfgAnterior();
  const envio = ctx.ziaCfgEnvio();
  assert.equal([envio.personalidade, envio.hora_ini, 'alterado' in envio].join(), 'Antiga,08:00,false');
  assert.equal(g.personalidade, '</textarea><img src=x>');
  ctx.ziaCfgAba('sabe');
  assert.doesNotMatch(ctx.ziaAjustesHtml(AGORA), /<b>a<\/b>/);
});
