// IA: a assistente que faz o pré-atendimento dos leads no WhatsApp. Funil dela,
// conversas, roleta de corretores e ajustes.
//
// MÓDULO PRIVADO, com a mesma trava do CRM e do Marketing: quem libera é a
// lista crm_acessos no servidor, e só Dono/Diretor dela (crmPodeConfigurar).
// Usa as classes crm-* e os ajudantes de js/crm.js, que carrega antes. Quem
// conversa com o lead é a Edge Function crm-ia-atendimento; aqui só se mostra
// e se ajusta.

const ZIA_ETAPAS = [
  { id: 'aguardando', nome: 'Aguardando contato', frase: 'A IA ainda não chamou', cor: '#9A958A' },
  { id: 'sem_resposta', nome: 'Sem resposta', frase: 'A IA chamou e o lead não respondeu', cor: '#5B8DEF' },
  { id: 'qualificacao', nome: 'Em qualificação', frase: 'Conversa em andamento', cor: '#E5B04A' },
  { id: 'roleta', nome: 'Roleta', frase: 'Qualificado, vai para o corretor', cor: '#4CC38A' },
  { id: 'desqualificado', nome: 'Desqualificado', frase: 'Vai para Descartados no CRM', cor: '#E0705A' }
];
const ZIA_ORIGENS = { formulario: 'Formulário', whatsapp: 'WhatsApp' };
const ZIA_DIAS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const ZIA_TIPOS = [
  ['continuo', 'Contínuo (24h)', 'O lead sai na hora, a qualquer hora, para quem está ativo naquele momento.'],
  ['horarios', 'Horários pré-definidos', 'Os leads esperam na fila e saem nos horários que você programar.'],
  ['periodo', 'Período de horário', 'O lead sai na hora, dentro do intervalo que você escolher.'],
  ['escala', 'Escala por dia e período', 'Para cada dia da semana, os períodos e quem recebe em cada um.']
];
const ZIA_MODELOS = [
  ['claude-opus-5-6', 'Opus 5.6 (mais capaz)'],
  ['claude-sonnet-5-6', 'Sonnet 5.6 (intermediário)'],
  ['claude-haiku-5-5', 'Haiku 5.5 (mais barato)']
];
const ZIA_ESFORCOS = [['low', 'Esforço baixo'], ['medium', 'Esforço médio'], ['high', 'Esforço alto']];
const ZIA_MENU = [['quem', 'user', 'Quem é a IA'], ['atende', 'inbox', 'Quando atender'], ['sabe', 'book', 'O que ela sabe'], ['perguntas', 'chat', 'Perguntas e retomada'], ['mensagens', 'note', 'Mensagens prontas'], ['horario', 'clock', 'Horário e número']];
// Tudo o que se edita em Ajustes (e que "Voltar à versão anterior" traz de volta).
const ZIA_CFG = ['modelo', 'esforco', 'personalidade', 'objetivo', 'pode_prometer', 'nao_pode', 'conhecimento', 'duvidas', 'pergunta_renda', 'pergunta_regiao', 'pergunta_nome',
  'retomar', 'retomar_min', 'retomar_adaptar', 'retomada_renda', 'retomada_regiao', 'retomada_nome', 'primeira_mensagem', 'mensagem_retorno', 'mensagem_qualificado', 'mensagem_desqualificado',
  'hora_ini', 'hora_fim', 'tentativas', 'por_hora', 'pausar_pedido',
  'atende_anuncio', 'atende_formulario', 'atende_organico', 'frases_anuncio', 'pula_cliente', 'pula_corretor', 'pula_equipe', 'pula_assunto', 'mensagem_assunto'];
const ZIA_MIDIA = { imagem: 'Foto', documento: 'Documento', audio: 'Áudio', video: 'Vídeo', figurinha: 'Figurinha', outro: 'Mensagem que não abre aqui' };
const ZIA_POR_COLUNA = 30;

let zia = ziaVazio();
let ziaTimer = null;

function ziaVazio() {
  return {
    dados: null, carregando: false, carregadoEm: 0, erro: '', salvando: false, aba: 'funil', dias: 7,
    f: { busca: '', origem: '', campanha: '', nota: '', etapa: '', pausada: false, grupo: 'todas' }, colAtiva: 'aguardando', mais: {},
    conv: null, grande: false, verDados: false, grandeAba: 'conversa', rascunho: '', enviando: false, rolar: false,
    cfg: null, cfgAba: 'quem', duvida: -1, teste: ziaTesteVazio(), rol: null, novo: null, wa: null, confirma: ''
  };
}

function ziaTesteVazio() { return { msgs: [], dados: {}, etapa: 'qualificacao', nota: null, texto: '', enviando: false, erro: '', aberto: false, n: 0 }; }

function ziaLimpar() {
  zia = ziaVazio();
  if (ziaTimer) { clearInterval(ziaTimer); ziaTimer = null; }
  const el = crmEl('ia-content');
  if (el) el.innerHTML = '';
}

function ziaPodeAcessar() {
  return typeof crmPodeAcessar === 'function' && crmPodeAcessar() && !!crmPodeConfigurar;
}

function ziaAviso(icone, texto) { if (typeof showToast === 'function') showToast(icone, texto); }
function ziaErroTexto(erro) { return String(erro && erro.message || erro || 'Tente de novo em instantes.'); }

// ---------- dados ----------
async function ziaCarregar(silencioso) {
  if (!ziaPodeAcessar() || zia.carregando) return;
  zia.carregando = true;
  if (!silencioso) { zia.erro = ''; renderIa(); }
  const dias = zia.dias;
  try {
    const dados = await crmInvocar('crm_ia_carregar', { dias });
    if (dias === zia.dias) { zia.dados = dados; zia.carregadoEm = Date.now(); }
    zia.erro = '';
  } catch (erro) {
    if (!zia.dados) zia.erro = ziaErroTexto(erro);
    else if (!silencioso) ziaAviso('⚠', ziaErroTexto(erro));
  }
  zia.carregando = false;
  // Trocou o período enquanto carregava: busca o novo.
  if (dias !== zia.dias) return ziaCarregar(silencioso);
  // Com formulário aberto, o que chegou aparece quando ele fechar.
  if (!(silencioso && ziaEditando())) renderIa();
}

function ziaEditando() { return !!(zia.rol || zia.novo || zia.wa || (zia.aba === 'ajustes' && zia.cfg)); }

function ziaAoAbrirModulo() {
  zia.rol = null; zia.novo = null; zia.wa = null; zia.grande = false; zia.confirma = '';
  renderIa();
  ziaCarregar(true);
  if (!ziaTimer && typeof setInterval === 'function') ziaTimer = setInterval(ziaTique, 5000);
}

// Conversa aberta a cada 5s, funil e lista a cada 20s, QR Code a cada 5s.
async function ziaTique() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  if (!crmModuloVisivel('mod-ia') || zia.salvando || zia.enviando) return;
  if (zia.wa) return ziaWaConsultar();
  if (zia.conv && (zia.grande || zia.aba === 'conversas')) await ziaBuscarConversa(zia.conv.id, true);
  if (Date.now() - zia.carregadoEm > 20000) ziaCarregar(true);
}

async function ziaExecutar(action, payload, ok) {
  if (zia.salvando) return null;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ mensagem: 'Sem conexão com o Supabase. A IA está em modo consulta.' })) return null;
  zia.salvando = true;
  renderIa();
  let res = null;
  try {
    res = await crmInvocar(action, payload) || {};
    if (ok) ziaAviso('✓', ok);
  } catch (erro) { ziaAviso('⚠', ziaErroTexto(erro)); }
  zia.salvando = false;
  renderIa();
  return res;
}

// ---------- contas (sem tela) ----------
function ziaRespostas(a) {
  return (a.renda !== null && a.renda !== undefined ? 1 : 0) + (a.regiao ? 1 : 0) + (a.nome_situacao ? 1 : 0);
}

function ziaCampanha(a) { return a.campanha || a.anuncio || 'Sem campanha'; }

function ziaFiltrar(lista, f) {
  const busca = crmSemAcento(f.busca).trim(), dig = String(f.busca || '').replace(/\D+/g, '');
  return (lista || []).filter(a =>
    (!f.origem || a.origem === f.origem) && (!f.campanha || ziaCampanha(a) === f.campanha)
    && (!f.nota || crmChaveNota(a.nota) === f.nota) && (!f.pausada || a.pausada)
    && (!busca || crmSemAcento(a.nome).includes(busca) || (dig.length > 2 && String(a.telefone || '').includes(dig))));
}

function ziaEvolucao(lista) {
  const n = fn => lista.filter(fn).length;
  const v = [lista.length, n(a => a.chamado_em), n(a => a.respondeu_em), n(a => ziaRespostas(a) === 3), n(a => a.etapa === 'roleta')];
  const base = ['', 'dos que entraram', 'dos chamados', 'dos que responderam', 'com as 3 respostas'];
  return ['Entraram', 'A IA chamou ou atendeu', 'Responderam', 'Deram as 3 respostas', 'Foram para a roleta'].map((nome, i) => ({
    nome, total: v[i], largura: v[0] ? Math.min(100, Math.round(v[i] / v[0] * 100)) : 0,
    // Quem é desqualificado antes da terceira resposta pode deixar uma etapa maior que a anterior.
    frase: i && v[i - 1] && v[i] <= v[i - 1] ? `${Math.round(v[i] / v[i - 1] * 100)}% ${base[i]}` : ''
  }));
}

// "5 min", "4 h", "2 dias"
function ziaTempo(iso, agora) {
  const min = Math.max(0, Math.floor((agora - crmMs(iso)) / 60000));
  if (min < 60) return Math.max(1, min) + ' min';
  if (min < 1440) return Math.floor(min / 60) + ' h';
  const d = Math.floor(min / 1440);
  return d + (d === 1 ? ' dia' : ' dias');
}

function ziaCorretor(id) {
  const u = ((zia.dados && zia.dados.corretores) || []).find(c => Number(c.id) === Number(id));
  return u ? u.nome : '';
}

// Linha do cartão: o que está acontecendo ou o que vem agora.
function ziaSituacao(a, agora) {
  if (a.etapa === 'aguardando') {
    const t = crmMs(a.contato_em);
    if (a.pausada || !t) return ['clock', 'Parado'];
    return ['clock', t <= agora ? 'Na fila para a IA chamar' : 'Chama ' + crmQuando(a.contato_em, agora)];
  }
  if (a.etapa === 'sem_resposta') return ['refresh', a.contato_em && !a.pausada ? `${a.tentativas + 1}ª tentativa ${crmQuando(a.contato_em, agora)}` : `Não respondeu ${a.tentativas} ${a.tentativas === 1 ? 'tentativa' : 'tentativas'}`];
  if (a.etapa === 'qualificacao') return ['spark', `Respondeu ${ziaRespostas(a)} de 3`];
  if (a.etapa === 'roleta') return ['user', a.corretor_id ? ziaCorretor(a.corretor_id) || 'Corretor' : 'Esperando a roleta'];
  return ['xc', a.regiao === 'fora' ? 'Fora de Curitiba e região' : 'Renda abaixo da mínima'];
}

function ziaRoletaHorario(r) {
  if (r.tipo === 'continuo') return '24 horas';
  if (r.tipo === 'horarios') return (r.horarios || []).join(', ') || 'Sem horário';
  if (r.tipo === 'periodo') return (r.periodos || []).map(p => `${p.ini} até ${p.fim}`).join(', ') || 'Sem período';
  const n = (r.escala || []).length;
  return n ? `${n} ${n === 1 ? 'período' : 'períodos'} na semana` : 'Sem período';
}

function ziaRoletaDias(r) {
  const d = (r.tipo === 'escala' ? [...new Set((r.escala || []).map(e => Number(e.dia)))] : (r.dias || []).map(Number)).sort((a, b) => a - b);
  if (!d.length) return 'Nenhum';
  if (d.length === 7) return 'Todos';
  const abrev = n => ZIA_DIAS[n - 1].slice(0, 3);
  return d.length > 2 && d[d.length - 1] - d[0] === d.length - 1 ? `${abrev(d[0])} a ${abrev(d[d.length - 1]).toLowerCase()}` : d.map(abrev).join(', ');
}

// ---------- ações: navegação e filtros ----------
function ziaSetAba(aba) {
  zia.aba = aba; zia.confirma = ''; zia.grande = false;
  // Ajuste ainda não salvo continua lá quando a pessoa volta.
  if (aba !== 'ajustes' && zia.cfg && !zia.cfg.alterado) zia.cfg = null;
  zia.teste.aberto = false;
  if (aba === 'conversas' && zia.conv) zia.rolar = true;
  renderIa();
}
function ziaSetF(k, v) { zia.f[k] = v; zia.mais = {}; renderIa(); }
function ziaSetDias(v) { zia.dias = Number(v) || 7; renderIa(); ziaCarregar(false); }
function ziaMais(etapa) { zia.mais[etapa] = (zia.mais[etapa] || ZIA_POR_COLUNA) + ZIA_POR_COLUNA; renderIa(); }

// ---------- ações: conversa ----------
function ziaAbrir(id, grande) {
  id = Number(id);
  if (!zia.conv || zia.conv.id !== id) { zia.conv = { id, carregando: true, atendimento: null, mensagens: [], eventos: [] }; zia.rascunho = ''; }
  // No celular a conversa sempre abre em tela cheia.
  zia.grande = !!grande || (typeof matchMedia === 'function' && matchMedia('(max-width:920px)').matches);
  zia.grandeAba = 'conversa'; zia.verDados = false; zia.confirma = ''; zia.rolar = true;
  renderIa();
  ziaBuscarConversa(id);
}
function ziaFecharConversa() { zia.grande = false; zia.confirma = ''; if (zia.aba !== 'conversas') zia.conv = null; renderIa(); }

function ziaAplicarConversa(d) {
  if (!zia.conv || !d.atendimento || zia.conv.id !== Number(d.atendimento.id)) return;
  const antes = zia.conv.mensagens;
  const ultima = antes.length ? antes[antes.length - 1].id : 0, nova = d.mensagens.length ? d.mensagens[d.mensagens.length - 1].id : 0;
  if (ultima !== nova) zia.rolar = true;
  Object.assign(zia.conv, { atendimento: d.atendimento, mensagens: d.mensagens, eventos: d.eventos, carregando: false });
  const lista = zia.dados && zia.dados.atendimentos;
  const i = lista ? lista.findIndex(a => Number(a.id) === zia.conv.id) : -1;
  if (i >= 0) lista[i] = d.atendimento;
}

async function ziaBuscarConversa(id, silencioso) {
  try {
    const d = await crmInvocar('crm_ia_conversa', { id });
    if (!zia.conv || zia.conv.id !== Number(id)) return;
    const chave = c => JSON.stringify([c.atendimento, c.mensagens.map(m => [m.id, m.status]), c.eventos.length]);
    const mudou = chave(zia.conv) !== chave(d);
    ziaAplicarConversa(d);
    if (mudou || !silencioso) renderIa();
  } catch (erro) {
    if (silencioso) return;
    if (zia.conv && zia.conv.id === Number(id)) { zia.conv = null; zia.grande = false; }
    ziaAviso('⚠', ziaErroTexto(erro));
    renderIa();
  }
}

function ziaDigitar(el) {
  zia.rascunho = el.value;
  el.style.height = '38px';
  el.style.height = Math.min(140, el.scrollHeight) + 'px';
  const bt = crmEl('zia-enviar');
  if (bt) bt.disabled = !el.value.trim();
}
function ziaTecla(ev) {
  if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
  ev.preventDefault();
  ziaEnviar();
}

async function ziaEnviar() {
  const texto = zia.rascunho.trim(), id = zia.conv && zia.conv.id;
  if (!texto || !id || zia.enviando) return;
  zia.enviando = true;
  renderIa();
  try {
    const d = await crmInvocar('crm_ia_enviar', { id, texto });
    if (zia.conv && zia.conv.id === id) zia.rascunho = '';
    ziaAplicarConversa(d);
  } catch (erro) { ziaAviso('⚠', ziaErroTexto(erro)); }
  zia.enviando = false;
  renderIa();
  const el = crmEl('zia-msg');
  if (el) el.focus();
}

async function ziaDevolver() {
  if (!zia.conv) return;
  const d = await ziaExecutar('crm_ia_devolver', { id: zia.conv.id }, 'A IA voltou a atender esta conversa.');
  if (d) { ziaAplicarConversa(d); renderIa(); }
}

async function ziaApagar() {
  if (!zia.conv) return;
  if (zia.confirma !== 'conversa') { zia.confirma = 'conversa'; renderIa(); return; }
  const id = zia.conv.id;
  const res = await ziaExecutar('crm_ia_apagar', { id }, 'Conversa apagada do Zelony.');
  zia.confirma = '';
  if (res) {
    zia.conv = null; zia.grande = false;
    if (zia.dados) zia.dados.atendimentos = zia.dados.atendimentos.filter(a => Number(a.id) !== id);
    crmCarregadoEm = 0;
  }
  renderIa();
}

function ziaVerNoCrm(id) {
  if (!id || typeof setMod !== 'function') return;
  zia.grande = false;
  setMod('crm', crmEl('sb-crm'));
  crmAbrirLead(Number(id));
}

// ---------- ações: novo lead ----------
function ziaNovoAbrir() { zia.novo = { nome: '', telefone: '', campanha: '', teste: true }; renderIa(); const el = crmEl('zia-n-nome'); if (el) el.focus(); }
async function ziaNovoSalvar() {
  const n = zia.novo;
  if (!n) return;
  if (n.telefone.replace(/\D+/g, '').length < 10) { ziaAviso('⚠', 'Informe o telefone com DDD.'); return; }
  const res = await ziaExecutar('crm_ia_novo_lead', n);
  if (!res) return;
  ziaAviso(res.novo === false ? '⚠' : '✓', res.novo === false ? 'Esse telefone já tem uma conversa com a IA.' : 'Lead na fila. A IA chama no horário e no ritmo dos Ajustes.');
  zia.novo = null;
  await ziaCarregar(true);
  renderIa();
}

// ---------- ações: ajustes e número ----------
function ziaCfgDe(g) {
  const c = { alterado: false };
  for (const k of ZIA_CFG) if (k in g) c[k] = k.startsWith('hora_') ? String(g[k]).slice(0, 5) : k === 'duvidas' ? (g[k] || []).map(d => ({ p: d.p, r: d.r })) : g[k];
  return c;
}
function ziaCfgSet(k, v) {
  zia.cfg[k] = v;
  ziaCfgMudou();
  const ct = crmEl('zia-ct-' + k);
  if (ct) ct.textContent = ziaConta(v, ct.dataset.max);
}
function ziaCfgMudou() {
  zia.cfg.alterado = true;
  const el = crmEl('zia-alterado');
  if (el) el.hidden = false;
}
function ziaCfgTg(k) { ziaCfgSet(k, !zia.cfg[k]); renderIa(); }
function ziaCfgAba(k) { zia.cfgAba = k; zia.duvida = -1; renderIa(); }
function ziaConta(v, max) { return `${String(v || '').length.toLocaleString('pt-BR')} / ${Number(max).toLocaleString('pt-BR')}`; }

function ziaCfgEnvio() {
  const { alterado, ...c } = zia.cfg;
  for (const k of ['tentativas', 'por_hora', 'retomar_min']) c[k] = Number(c[k]);
  return c;
}

async function ziaCfgSalvar() {
  if (!zia.cfg) return;
  const res = await ziaExecutar('crm_ia_config_salvar', ziaCfgEnvio(), 'Ajustes salvos.');
  if (!res) return;
  Object.assign(zia.dados.config, res.config);
  zia.cfg = null; zia.duvida = -1;
  renderIa();
}

// Traz os textos de antes para a tela. Só vale depois de salvar.
function ziaCfgAnterior() {
  const antes = zia.dados.config.anterior;
  if (!antes) return;
  zia.cfg = Object.assign(ziaCfgDe(zia.dados.config), ziaCfgDe(antes), { alterado: true });
  zia.duvida = -1;
  renderIa();
  ziaAviso('✓', 'Versão anterior na tela. Confira e salve para valer.');
}

function ziaDuvAbrir(i) {
  const l = zia.cfg.duvidas;
  if (i < 0) { l.push({ p: '', r: '' }); i = l.length - 1; ziaCfgMudou(); }
  zia.duvida = i;
  renderIa();
  const el = crmEl('zia-d-p');
  if (el) el.focus();
}
function ziaDuvSet(k, v) { zia.cfg.duvidas[zia.duvida][k] = v; ziaCfgMudou(); }
function ziaDuvFechar() {
  const d = zia.cfg.duvidas[zia.duvida];
  if (d && !d.p.trim() && !d.r.trim()) zia.cfg.duvidas.splice(zia.duvida, 1);
  else if (d && (!d.p.trim() || !d.r.trim())) return ziaAviso('⚠', 'Escreva a pergunta e a resposta.');
  zia.duvida = -1;
  renderIa();
}
function ziaDuvTirar(i) { zia.cfg.duvidas.splice(i, 1); zia.duvida = -1; ziaCfgMudou(); renderIa(); }

// ---------- ações: testar a IA (ninguém recebe mensagem) ----------
function ziaTesteAbrir(v) { zia.teste.aberto = v; renderIa(); }
function ziaTesteRecomecar() { const { aberto, n } = zia.teste; zia.teste = Object.assign(ziaTesteVazio(), { aberto, n: n + 1 }); renderIa(); }
function ziaTesteDigitar(el) {
  zia.teste.texto = el.value;
  el.style.height = '38px';
  el.style.height = Math.min(140, el.scrollHeight) + 'px';
  const bt = crmEl('zia-t-enviar');
  if (bt) bt.disabled = !el.value.trim() || zia.teste.enviando;
}
function ziaTesteTecla(ev) {
  if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
  ev.preventDefault();
  ziaTesteEnviar();
}
async function ziaTesteEnviar() {
  const t = zia.teste, n = t.n, texto = t.texto.trim();
  if (!texto || t.enviando) return;
  t.msgs.push({ autor: 'lead', texto });
  Object.assign(t, { texto: '', enviando: true, erro: '' });
  zia.rolar = true;
  renderIa();
  let res = null, erro = '';
  try { res = await crmInvocar('crm_ia_testar', { config: ziaCfgEnvio(), mensagens: t.msgs.filter(m => m.autor !== 'nota'), dados: t.dados, etapa: t.etapa }); } catch (e) { erro = ziaErroTexto(e); }
  if (zia.teste !== t || t.n !== n) return;
  t.enviando = false;
  if (res) {
    if (res.mensagem) t.msgs.push({ autor: 'ia', texto: res.mensagem });
    else t.msgs.push({ autor: 'nota', texto: 'A IA entendeu que não precisa responder.' });
    if (res.pausaria) t.msgs.push({ autor: 'nota', texto: 'Aqui a IA pausaria e esperaria alguém da equipe.' });
    if (res.etapa !== t.etapa) t.msgs.push({ autor: 'nota', texto: res.nota > 0 ? `Qualificado com nota ${res.nota}. Iria para a roleta.` : 'Desqualificado. Iria para Descartados.' });
    Object.assign(t, { dados: res.dados, etapa: res.etapa });
    if (res.nota !== null) t.nota = res.nota;
  } else {
    // Devolve o texto para a caixa: a mensagem não chegou à IA.
    t.msgs.pop();
    Object.assign(t, { texto: t.texto || texto, erro });
  }
  zia.rolar = true;
  renderIa();
}

async function ziaLigar() {
  const c = zia.dados.config;
  if (!c.ativa && c.falta.length) {
    ziaAviso('⚠', c.falta.includes('whatsapp') ? 'Conecte o número da IA em Ajustes antes de ligar.' : 'Falta a chave da IA (ANTHROPIC_API_KEY) no Supabase.');
    return ziaSetAba('ajustes');
  }
  const ativa = !c.ativa;
  const res = await ziaExecutar('crm_ia_config_salvar', { ativa }, ativa ? 'IA ligada.' : 'IA desligada. Ninguém recebe mensagem dela.');
  if (res) { zia.dados.config.ativa = ativa; renderIa(); }
}

async function ziaWaConectar() {
  zia.wa = { qr: '', status: 'conectando', erro: '', ocupado: true };
  renderIa();
  await ziaWaChamar({ fazer: 'conectar' });
}
async function ziaWaConsultar() { if (zia.wa && !zia.wa.ocupado) await ziaWaChamar({ qr: true }); }

async function ziaWaChamar(payload) {
  const wa = zia.wa;
  wa.ocupado = true;
  try {
    const d = await crmInvocar('crm_ia_wa', payload);
    ziaWaAplicar(d);
    Object.assign(wa, { status: d.status, qr: d.qr || (d.status === 'conectando' ? wa.qr : ''), erro: '' });
    if (zia.wa === wa && d.status === 'conectado') { zia.wa = null; ziaAviso('✓', 'Número da IA conectado.'); ziaCarregar(true); }
  } catch (erro) { wa.erro = ziaErroTexto(erro); }
  wa.ocupado = false;
  renderIa();
}

function ziaWaAplicar(d) {
  const c = zia.dados && zia.dados.config;
  if (!c) return;
  c.wa_status = d.status; c.wa_numero = d.numero;
  c.falta = c.falta.filter(x => x !== 'whatsapp').concat(d.status === 'conectado' ? [] : ['whatsapp']);
}

async function ziaWaDesconectar() {
  if (zia.confirma !== 'numero') { zia.confirma = 'numero'; renderIa(); return; }
  zia.confirma = '';
  const d = await ziaExecutar('crm_ia_wa', { fazer: 'desconectar' }, 'Número desconectado. A IA foi desligada.');
  if (d) { ziaWaAplicar(d); zia.dados.config.ativa = false; renderIa(); }
}

// ---------- ações: roleta ----------
function ziaRolAbrir(id) {
  const r = id ? zia.dados.roletas.find(x => Number(x.id) === Number(id)) : null;
  zia.rol = r
    ? { ...JSON.parse(JSON.stringify(r)), nova: false }
    : { id: null, nome: '', padrao: !zia.dados.roletas.length, ativa: true, tipo: 'continuo', dias: [1, 2, 3, 4, 5], horarios: [], periodos: [], escala: [], participantes: [], nova: true };
  Object.assign(zia.rol, { h: '', ini: '', fim: '', drop: false, busca: '', edDia: 0, edIni: '', edFim: '', edPes: [] });
  zia.confirma = '';
  renderIa();
}
function ziaRolSet(k, v) { zia.rol[k] = v; }
function ziaRolTipo(t) { zia.rol.tipo = t; zia.rol.edDia = 0; renderIa(); }
function ziaRolDia(d) { const r = zia.rol; r.dias = r.dias.includes(d) ? r.dias.filter(x => x !== d) : [...r.dias, d]; renderIa(); }

function ziaRolInserir() {
  const r = zia.rol;
  if (r.tipo === 'horarios') {
    if (!r.h) return ziaAviso('⚠', 'Escolha o horário.');
    r.horarios = [...new Set([...r.horarios, r.h])].sort(); r.h = '';
  } else {
    if (!r.ini || !r.fim || r.ini >= r.fim) return ziaAviso('⚠', 'O fim precisa ser depois do início.');
    r.periodos = [...r.periodos, { ini: r.ini, fim: r.fim }].sort((a, b) => a.ini.localeCompare(b.ini)); r.ini = ''; r.fim = '';
  }
  renderIa();
}
function ziaRolTirar(campo, i) { zia.rol[campo].splice(i, 1); renderIa(); }

function ziaRolPart(id) {
  const r = zia.rol; id = Number(id);
  if (r.participantes.some(p => Number(p.id) === id)) ziaRolRemover([id]);
  else r.participantes.push({ id, ativo: true });
  renderIa();
}
// Quem sai da roleta sai também da escala.
function ziaRolRemover(ids) {
  const r = zia.rol, fora = new Set(ids.map(Number));
  r.participantes = r.participantes.filter(p => !fora.has(Number(p.id)));
  r.escala = r.escala.map(e => ({ ...e, participantes: e.participantes.filter(x => !fora.has(Number(x))) }));
  r.edPes = r.edPes.filter(x => !fora.has(Number(x)));
}
function ziaRolTodos(marcar) {
  const r = zia.rol, ids = ziaRolOpcoes().map(u => Number(u.id));
  if (marcar) ids.forEach(id => { if (!r.participantes.some(p => Number(p.id) === id)) r.participantes.push({ id, ativo: true }); });
  else ziaRolRemover(ids);
  renderIa();
}
function ziaRolRemoverTodos() { ziaRolRemover(zia.rol.participantes.map(p => p.id)); renderIa(); }
function ziaRolLigarTodos() { zia.rol.participantes.forEach(p => { p.ativo = true; }); renderIa(); }
function ziaRolAtivo(id) { const p = zia.rol.participantes.find(x => Number(x.id) === Number(id)); p.ativo = !p.ativo; renderIa(); }
function ziaRolDrop() {
  const r = zia.rol;
  r.drop = !r.drop; r.busca = '';
  renderIa();
  const lista = crmEl('zia-r-l');
  if (lista) lista.scrollIntoView({ block: 'nearest' });
}
function ziaRolOpcoes() {
  const b = crmSemAcento(zia.rol.busca).trim();
  return zia.dados.corretores.filter(u => u.ativo && (!b || crmSemAcento(u.nome).includes(b)));
}

function ziaEscNovo(dia) { Object.assign(zia.rol, { edDia: dia, edIni: '', edFim: '', edPes: [] }); renderIa(); }
function ziaEscPes(id) { const r = zia.rol; id = Number(id); r.edPes = r.edPes.includes(id) ? r.edPes.filter(x => x !== id) : [...r.edPes, id]; renderIa(); }
function ziaEscInserir() {
  const r = zia.rol;
  if (!r.edIni || !r.edFim || r.edIni >= r.edFim) return ziaAviso('⚠', 'O fim precisa ser depois do início.');
  if (!r.edPes.length) return ziaAviso('⚠', 'Escolha quem recebe nesse período.');
  r.escala.push({ dia: r.edDia, ini: r.edIni, fim: r.edFim, participantes: r.edPes });
  r.escala.sort((a, b) => a.dia - b.dia || a.ini.localeCompare(b.ini));
  r.edDia = 0;
  renderIa();
}

// O que impede de salvar, em uma frase. Vazio = pode salvar.
function ziaRolProblema(r) {
  if (!String(r.nome || '').trim()) return 'Dê um nome para a roleta.';
  if (r.tipo !== 'escala' && !r.dias.length) return 'Escolha pelo menos um dia da semana.';
  if (r.tipo === 'horarios' && !r.horarios.length) return 'Insira pelo menos um horário.';
  if (r.tipo === 'periodo' && !r.periodos.length) return 'Insira pelo menos um período.';
  if (r.tipo === 'escala' && !r.escala.some(e => e.participantes.length)) return 'Monte a escala com pelo menos um período e um participante.';
  return '';
}

async function ziaRolSalvar() {
  const r = zia.rol, problema = ziaRolProblema(r);
  if (problema) return ziaAviso('⚠', problema);
  const res = await ziaExecutar('crm_roleta_salvar', { id: r.id, nome: r.nome, padrao: r.padrao, ativa: r.ativa, tipo: r.tipo, dias: r.dias, horarios: r.horarios, periodos: r.periodos, escala: r.escala, participantes: r.participantes.map(p => ({ id: p.id, ativo: p.ativo })) }, 'Roleta salva.');
  if (!res) return;
  zia.rol = null;
  await ziaCarregar(true);
}
async function ziaRolAtivar(id, ativa) { if (await ziaExecutar('crm_roleta_ativar', { id, ativa }, ativa ? 'Roleta ligada.' : 'Roleta desligada. Os leads dela ficam esperando.')) await ziaCarregar(true); }
async function ziaRolApagar() {
  if (zia.confirma !== 'roleta') { zia.confirma = 'roleta'; renderIa(); return; }
  zia.confirma = '';
  if (await ziaExecutar('crm_roleta_apagar', { id: zia.rol.id }, 'Roleta apagada.')) { zia.rol = null; await ziaCarregar(true); }
}

// ---------- pedaços de tela ----------
function ziaOrigemHtml(a) { return `<span class="zia-chip ${a.origem === 'formulario' ? 'form' : 'wa'}">${ZIA_ORIGENS[a.origem] || ''}</span>`; }
function ziaTagsHtml(a) {
  return ziaOrigemHtml(a) + (a.nota !== null && a.nota !== undefined && a.etapa !== 'desqualificado' ? crmNotaHtml(a.nota) : '')
    + (a.pausada ? '<span class="zia-chip amb">IA pausada</span>' : '') + (a.teste ? '<span class="zia-chip">Teste</span>' : '');
}
function ziaTgHtml(on, clique, rotulo) { return `<button type="button" class="crm-tg ${on ? 'on' : ''}" role="switch" aria-checked="${!!on}" aria-label="${crmEsc(rotulo)}" onclick="${clique}" ${zia.salvando ? 'disabled' : ''}></button>`; }

function ziaSelHtml(id, rotulo, opcoes, valor, onchange) {
  return `<label class="zia-sel ${valor && id !== 'dias' ? 'on' : ''}"><select id="zia-f-${id}" aria-label="${crmEsc(rotulo)}" onchange="${onchange}">${opcoes.map(([v, n]) => `<option value="${crmEsc(v)}" ${String(v) === String(valor) ? 'selected' : ''}>${crmEsc(n)}</option>`).join('')}</select></label>`;
}

function ziaFiltrosHtml(base, comEtapa) {
  const f = zia.f;
  const campanhas = [...new Set(base.map(ziaCampanha))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  if (f.campanha && !campanhas.includes(f.campanha)) campanhas.push(f.campanha);
  const pausadas = base.filter(a => a.pausada).length;
  return ziaSelHtml('dias', 'Período', [[1, 'Hoje'], [7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias']], zia.dias, 'ziaSetDias(this.value)')
    + (comEtapa ? ziaSelHtml('etapa', 'Etapa', [['', 'Todas as etapas'], ...ZIA_ETAPAS.map(e => [e.id, e.nome])], f.etapa, "ziaSetF('etapa',this.value)") : '')
    + ziaSelHtml('origem', 'Origem', [['', 'Todas as origens'], ...Object.entries(ZIA_ORIGENS)], f.origem, "ziaSetF('origem',this.value)")
    + ziaSelHtml('campanha', 'Campanha', [['', 'Todas as campanhas'], ...campanhas.map(c => [c, c])], f.campanha, "ziaSetF('campanha',this.value)")
    + ziaSelHtml('nota', 'Nota', [['', 'Todas as notas'], ['3', 'Nota 3'], ['2', 'Nota 2'], ['1', 'Nota 1'], ['0', 'Desqualificado'], ['sem', 'Sem nota']], f.nota, "ziaSetF('nota',this.value)")
    + (!comEtapa && (pausadas || f.pausada) ? `<button class="zia-chip amb gd ${f.pausada ? 'on' : ''}" aria-pressed="${f.pausada}" onclick="ziaSetF('pausada',${!f.pausada})">IA pausada · ${pausadas}</button>` : '');
}
function ziaBuscaHtml() { return `<label class="crm-search">${crmIcone('search')}<input id="zia-busca" placeholder="Buscar nome ou telefone" value="${crmEsc(zia.f.busca)}" oninput="ziaSetF('busca',this.value)"></label>`; }

function ziaCartaoHtml(a, agora) {
  const [icone, linha] = ziaSituacao(a, agora);
  return `<button class="zia-card" onclick="ziaAbrir(${Number(a.id)},true)"><span class="zia-q">${crmAvatarLead(a)}<span class="zia-tx"><b>${crmEsc(a.nome || 'Sem nome')}</b><small>${crmEsc(crmTelefoneFmt(a.telefone))}</small></span></span>
    <span><span class="zia-cp" title="${crmEsc(ziaCampanha(a))}">${crmEsc(ziaCampanha(a))}</span><span class="zia-na">${crmIcone(icone)}${crmEsc(linha)}</span><span class="zia-tags">${ziaTagsHtml(a)}</span></span>
    <span class="zia-pe"><span>${crmIcone('wa')}Conversar</span><span title="Tempo nesta etapa">${crmIcone('clock')}${ziaTempo(a.etapa_desde, agora)}</span></span></button>`;
}

function ziaFunilHtml(agora) {
  const todos = zia.dados.atendimentos, lista = ziaFiltrar(todos, zia.f);
  const nota = n => lista.filter(a => a.etapa === 'roleta' && Number(a.nota) === n).length;
  const ev = ziaEvolucao(lista).map(e => `<div><span>${e.nome}</span><p>${e.total}<small>${e.frase}</small></p><i><b style="width:${e.largura}%"></b></i></div>`).join('');
  const porEtapa = Object.fromEntries(ZIA_ETAPAS.map(e => [e.id, lista.filter(a => a.etapa === e.id)]));
  // A fila anda por quem será chamado antes; o resto, por quem mexeu por último.
  porEtapa.aguardando.sort((a, b) => crmMs(a.contato_em) - crmMs(b.contato_em));
  for (const e of ZIA_ETAPAS.slice(1)) porEtapa[e.id].sort((a, b) => crmMs(b.ultima_msg_em || b.etapa_desde) - crmMs(a.ultima_msg_em || a.etapa_desde));
  const cols = ZIA_ETAPAS.map(e => {
    const l = porEtapa[e.id], max = zia.mais[e.id] || ZIA_POR_COLUNA;
    return `<div class="crm-col ${zia.colAtiva === e.id ? 'on' : ''}"><div class="crm-colh"><div class="crm-coln"><span>${e.nome}</span><b>${l.length}</b></div><div class="crm-colv"><span>${e.frase}</span></div><div class="crm-colbar" style="background:${e.cor}"></div></div>
      <div class="crm-cards">${l.slice(0, max).map(a => ziaCartaoHtml(a, agora)).join('') || '<div class="crm-colvazia">Ninguém aqui.</div>'}${l.length > max ? `<button class="crm-more" onclick="ziaMais('${e.id}')">Mais ${l.length - max}</button>` : ''}</div></div>`;
  }).join('');
  return `<div class="crm-tb">${ziaBuscaHtml()}${ziaFiltrosHtml(todos, false)}</div>
    <div class="zia-bx"><div class="crm-between"><div class="crm-cfg-t">Evolução etapa por etapa</div><div class="crm-row sm">Na roleta ${[3, 2, 1].map(n => `<span class="crm-nt n${n}">Nota ${n} · ${nota(n)}</span>`).join('')}</div></div><div class="zia-ev">${ev}</div></div>
    <div class="crm-stabs">${ZIA_ETAPAS.map(e => `<button class="${zia.colAtiva === e.id ? 'on' : ''}" onclick="zia.colAtiva='${e.id}';renderIa()">${e.nome}<b>${porEtapa[e.id].length}</b></button>`).join('')}</div>
    <div class="crm-board" style="--crm-cols:5">${cols}</div>`;
}

// ---------- conversa ----------
function ziaMsgsHtml(c, agora) {
  if (c.carregando) return '<div class="crm-chat-vazio">Carregando conversa…</div>';
  const itens = c.mensagens.map(m => ({ t: crmMs(m.enviado_em), m })).concat(c.eventos.map(e => ({ t: crmMs(e.criado_em), e })));
  itens.sort((a, b) => a.t - b.t || (a.e ? -1 : 1));
  let dia = '';
  return itens.map(({ t, m, e }) => {
    const d = new Date(t), chave = d.toLocaleDateString('pt-BR');
    const sep = chave !== dia ? `<div class="crm-msg-dia">${chave === new Date(agora).toLocaleDateString('pt-BR') ? 'Hoje' : chave}</div>` : '';
    dia = chave;
    if (e) return `${sep}<div class="zia-sy ${/^IA pausada/.test(e.texto) ? 'p' : ''}">${crmEsc(e.texto)}</div>`;
    const quem = m.autor === 'ia' ? '<b>IA</b>' : m.autor === 'equipe' ? `<b>${crmEsc(m.usuario_id ? ziaCorretor(m.usuario_id) + ' · equipe' : 'Equipe, pelo celular')}</b>` : '';
    const midia = m.tipo && m.tipo !== 'texto' ? `<span class="crm-msg-tipo">${ZIA_MIDIA[m.tipo] || ZIA_MIDIA.outro}${m.arquivo_nome ? ' · ' + crmEsc(m.arquivo_nome) : ''}</span>${m.texto ? '\n' : ''}` : '';
    return `${sep}<div class="zia-m ${m.autor === 'lead' ? '' : crmEsc(m.autor)}">${quem}${midia}${crmEsc(m.texto || '')}<small>${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}${m.autor === 'lead' ? '' : crmTiqueHtml(m.status)}</small></div>`;
  }).join('') + (c.atendimento && c.atendimento.responder_em && !c.atendimento.pausada && zia.dados.config.ativa ? '<div class="zia-sy">IA escrevendo</div>' : '')
    || '<div class="crm-chat-vazio">Nenhuma mensagem ainda.</div>';
}

function ziaRodapeHtml(a) {
  const cfg = zia.dados.config;
  const aviso = a.pausada ? `<span>${crmEsc(a.pausa_motivo ? 'IA pausada: ' + a.pausa_motivo + '.' : 'A equipe está atendendo.')} Ela não escreve mais nesta conversa.</span><button class="crm-btn sm" onclick="ziaDevolver()" ${zia.salvando ? 'disabled' : ''}>Devolver para a IA</button>`
    : !cfg.ativa ? `${crmIcone('alert')}<span>A IA está desligada e não responde ninguém.</span>`
    : `${crmIcone('spark')}<span>Se você ou alguém da equipe escrever, a IA pausa nesta conversa.</span>`;
  const compor = cfg.wa_status === 'conectado'
    ? `<div class="zia-cz"><textarea id="zia-msg" rows="1" maxlength="4000" placeholder="Digite uma mensagem" oninput="ziaDigitar(this)" onkeydown="ziaTecla(event)">${crmEsc(zia.rascunho)}</textarea><button id="zia-enviar" class="crm-btn gold" onclick="ziaEnviar()" title="Enviar (Enter)" aria-label="Enviar" ${zia.enviando || !zia.rascunho.trim() ? 'disabled' : ''}>${zia.enviando ? '…' : crmIcone('send')}</button></div>`
    : '<div class="crm-chat-aviso">Conecte o número da IA em Ajustes para escrever por aqui.</div>';
  return `<div class="zia-av">${aviso}</div>${compor}`;
}

function ziaPassosHtml(a, agora) {
  const n = ziaRespostas(a), fim = a.etapa === 'roleta' || a.etapa === 'desqualificado';
  const passos = [['d', a.origem === 'formulario' ? 'Preencheu o formulário' : 'Chegou pelo WhatsApp', crmQuando(a.criado_em, agora)]];
  passos.push(a.chamado_em ? ['d', a.origem === 'formulario' ? 'IA chamou' : 'IA atendeu', crmQuando(a.chamado_em, agora) + (a.tentativas > 1 ? `, ${a.tentativas} tentativas` : '')] : ['c', a.origem === 'formulario' ? 'IA vai chamar' : 'IA vai atender', a.contato_em ? crmQuando(a.contato_em, agora) : '']);
  if (a.respondeu_em) passos.push(['d', 'Lead respondeu', crmQuando(a.respondeu_em, agora)]);
  else if (a.chamado_em) passos.push(['c', 'Esperando o lead responder', a.contato_em ? 'Nova tentativa ' + crmQuando(a.contato_em, agora) : '']);
  if (a.respondeu_em) passos.push([fim ? 'd' : 'c', fim ? 'Qualificação encerrada' : 'Em qualificação', `${n} de 3 respostas`]);
  if (a.etapa === 'desqualificado') passos.push(['c', 'Desqualificado', ziaSituacao(a, agora)[1]]);
  else if (a.etapa === 'roleta') passos.push(a.corretor_id ? ['d', 'Roleta: ' + ziaCorretor(a.corretor_id), 'Em Novos leads no CRM'] : ['c', 'Esperando a roleta', 'Sai no próximo horário da roleta']);
  else passos.push(['f', 'Roleta', 'Quando responder tudo']);
  return passos.map(([k, t, s]) => `<div class="zia-et ${k}"><i></i><div>${crmEsc(t)}<small>${crmEsc(s)}</small></div></div>`).join('');
}

function ziaLadoHtml(a, agora) {
  const kv = l => l.filter(Boolean).map(([k, v]) => `<div class="zia-kv"><span>${k}</span><b>${crmEsc(v)}</b></div>`).join('');
  const falta = a.pausada || a.etapa === 'roleta' || a.etapa === 'desqualificado' ? 'Não respondeu' : 'A IA vai perguntar';
  return `<div class="zia-pes">${crmAvatarLead(a)}<div style="min-width:0"><b>${crmEsc(a.nome || 'Sem nome')}</b><span class="muted">${crmEsc(crmTelefoneFmt(a.telefone))}</span></div></div>
    <div class="zia-tags">${ziaTagsHtml(a)}<span class="zia-chip">${crmEsc((ZIA_ETAPAS.find(e => e.id === a.etapa) || {}).nome || '')}</span></div>
    <div><div class="zia-t">Respostas${crmNotaHtml(a.nota)}</div>${kv([['Renda familiar', crmRendaFmt(a.renda) || falta], ['Onde quer morar', a.regiao ? CRM_REGIOES[a.regiao] || a.regiao : falta], ['Nome limpo', a.nome_situacao ? (a.nome_situacao === 'limpo' ? 'Limpo' : 'Sujo') : falta]])}</div>
    ${a.resumo ? `<div><div class="zia-t">Resumo da IA</div><div style="line-height:1.5;color:var(--ts)">${crmEsc(a.resumo)}</div></div>` : ''}
    <div><div class="zia-t" style="margin-bottom:13px">Evolução</div>${ziaPassosHtml(a, agora)}</div>
    <div><div class="zia-t">Dados do lead</div>${kv([['Chegou', crmQuando(a.criado_em, agora)], ['Campanha', ziaCampanha(a)], a.anuncio && a.campanha ? ['Anúncio', a.anuncio] : null, ['Corretor', a.corretor_id ? ziaCorretor(a.corretor_id) : a.etapa === 'desqualificado' ? 'Nenhum' : 'Sai na roleta']])}</div>
    <div class="crm-row">${a.lead_id ? `<button class="crm-btn sm" onclick="ziaVerNoCrm(${Number(a.lead_id)})">Ver no CRM</button>` : ''}<button class="crm-btn sm ${zia.confirma === 'conversa' ? 'red' : ''}" onclick="ziaApagar()" ${zia.salvando ? 'disabled' : ''}>${zia.confirma === 'conversa' ? 'Apagar mesmo? Não dá para desfazer' : 'Apagar conversa'}</button></div>`;
}

function ziaSeloHtml(a) {
  if (a.pausada) return '<span class="zia-chip amb gd">IA pausada</span>';
  if (!zia.dados.config.ativa) return '<span class="zia-chip gd">IA desligada</span>';
  return a.etapa === 'roleta' || a.etapa === 'desqualificado' ? '<span class="zia-chip gd">Encerrada</span>' : '<span class="zia-chip ok gd">IA atendendo</span>';
}

function ziaGrandeHtml(agora) {
  const c = zia.conv, a = c.atendimento || zia.dados.atendimentos.find(x => Number(x.id) === c.id);
  if (!a) return `<div class="crm-ov" onclick="ziaFecharConversa()"></div><div class="zia-big"><div></div><div><div class="crm-chat-vazio">Carregando conversa…</div></div></div>`;
  const hist = c.eventos.slice().reverse().map(e => `<div class="crm-it"><span class="crm-itic">${crmIcone('clock')}</span><div>${crmEsc(e.texto)}<small>${crmEsc([crmQuando(e.criado_em, agora), e.usuario_id ? ziaCorretor(e.usuario_id) : ''].filter(Boolean).join(' · '))}</small></div></div>`).join('');
  const aba = (k, n) => `<button class="${zia.grandeAba === k ? 'on' : ''}" onclick="zia.grandeAba='${k}';zia.rolar=true;renderIa()">${n}</button>`;
  return `<div class="crm-ov" onclick="ziaFecharConversa()"></div><div class="zia-big ${zia.verDados ? 'dados' : ''}" role="dialog" aria-modal="true" aria-label="Conversa com ${crmEsc(a.nome || 'o lead')}">
    <div class="zia-ld"><button class="crm-btn sm zia-volta" style="align-self:flex-start" onclick="zia.verDados=false;zia.rolar=true;renderIa()">${crmIcone('back')}Conversa</button>${ziaLadoHtml(a, agora)}</div>
    <div><div class="zia-hd"><div class="crm-row nw" style="min-width:0"><button class="crm-ibtn zia-volta" onclick="ziaFecharConversa()" aria-label="Voltar">${crmIcone('back')}</button><div class="zia-tx zia-so-cel"><b>${crmEsc(a.nome || 'Sem nome')}</b><small>${ziaRespostas(a)} de 3 respostas</small></div><div class="crm-seg zia-so-pc">${aba('conversa', 'Conversa')}${aba('historico', 'Histórico')}</div></div>
      <div class="crm-row nw">${ziaSeloHtml(a)}<button class="crm-btn sm zia-volta" onclick="zia.verDados=true;renderIa()">Ver lead</button><button class="crm-ibtn zia-so-pc" onclick="ziaFecharConversa()" title="Fechar" aria-label="Fechar">${crmIcone('x')}</button></div></div>
      ${zia.grandeAba === 'historico' ? `<div class="zia-ms crm-tl" id="zia-hist">${hist || '<div class="crm-chat-vazio">Nada registrado ainda.</div>'}</div>` : `<div class="zia-ms" id="zia-ms">${ziaMsgsHtml(c, agora)}</div>${ziaRodapeHtml(a)}`}</div></div>`;
}

function ziaGrupo(a) {
  return a.pausada ? 'pausadas' : a.etapa === 'roleta' || a.etapa === 'desqualificado' ? 'encerradas' : 'ia';
}

function ziaConversasHtml(agora) {
  // Quem a IA ainda não chamou não tem conversa.
  const base = zia.dados.atendimentos.filter(a => a.ultima_msg_em);
  const filtrada = ziaFiltrar(base, { ...zia.f, pausada: false }).filter(a => !zia.f.etapa || a.etapa === zia.f.etapa);
  const conta = g => filtrada.filter(a => g === 'todas' || ziaGrupo(a) === g).length;
  const lista = filtrada.filter(a => zia.f.grupo === 'todas' || ziaGrupo(a) === zia.f.grupo).sort((a, b) => crmMs(b.ultima_msg_em) - crmMs(a.ultima_msg_em));
  const previa = a => (a.ultima_msg_autor === 'ia' ? 'IA: ' : a.ultima_msg_autor === 'equipe' ? 'Equipe: ' : '') + (a.ultima_msg_texto || 'Mensagem');
  const itens = lista.slice(0, 200).map(a => `<button class="zia-it ${zia.conv && zia.conv.id === Number(a.id) ? 'on' : ''}" onclick="ziaAbrir(${Number(a.id)})">${crmAvatarLead(a)}<span class="zia-tx"><span class="zia-l1"><b>${crmEsc(a.nome || crmTelefoneFmt(a.telefone))}</b><small>${crmEsc(crmQuando(a.ultima_msg_em, agora))}</small></span><p>${crmEsc(previa(a))}</p><span class="zia-tags"><span class="zia-chip">${crmEsc((ZIA_ETAPAS.find(e => e.id === a.etapa) || {}).nome || '')}</span>${ziaTagsHtml(a)}</span></span></button>`).join('');
  const c = zia.conv, a = c && (c.atendimento || zia.dados.atendimentos.find(x => Number(x.id) === c.id));
  const meio = a && !zia.grande
    ? `<div class="zia-hd"><div class="crm-row nw" style="min-width:0">${crmAvatarLead(a)}<div class="zia-tx"><b>${crmEsc(a.nome || 'Sem nome')}</b><small>${crmEsc((ZIA_ETAPAS.find(e => e.id === a.etapa) || {}).nome || '')}</small></div></div><div class="crm-row nw">${ziaSeloHtml(a)}<button class="crm-btn sm" onclick="ziaAbrir(${c.id},true)">Tela grande</button></div></div><div class="zia-ms" id="zia-ms">${ziaMsgsHtml(c, agora)}</div>${ziaRodapeHtml(a)}`
    : `<div class="crm-chat-vazio">${crmIcone('chat')}<div>Escolha uma conversa ao lado.</div></div>`;
  return `<div class="crm-tb"><div class="crm-seg">${[['todas', 'Todas'], ['ia', 'Com a IA'], ['pausadas', 'Pausadas'], ['encerradas', 'Encerradas']].map(([k, n]) => `<button class="${zia.f.grupo === k ? 'on' : ''}" onclick="ziaSetF('grupo','${k}')">${n} ${conta(k)}</button>`).join('')}</div>${ziaFiltrosHtml(base, true)}</div>
    <div class="zia-cv"><div class="zia-pn">${ziaBuscaHtml()}<div class="zia-ls" id="zia-ls">${itens || `<div class="crm-chat-vazio">${base.length ? 'Nenhuma conversa com esses filtros.' : 'As conversas da IA com os leads aparecem aqui.'}</div>`}</div></div>
      <div class="zia-pn">${meio}</div><div class="zia-pn zia-ld">${a ? ziaLadoHtml(a, agora) : '<div class="crm-chat-vazio">Os dados do lead aparecem aqui.</div>'}</div></div>`;
}

// ---------- roleta ----------
function ziaRoletaHtml(agora) {
  const d = zia.dados;
  const nomeRoleta = id => (d.roletas.find(r => Number(r.id) === Number(id)) || {}).nome || 'Apagada';
  const linhas = d.roletas.map(r => `<tr><td>${Number(r.id)}</td><td><b>${crmEsc(r.nome)}</b>${r.padrao ? ' <span class="zia-chip gold" style="margin-left:6px">Padrão</span>' : ''}</td><td>${crmEsc((ZIA_TIPOS.find(t => t[0] === r.tipo) || [])[1] || '')}</td><td>${crmEsc(ziaRoletaHorario(r))}</td><td>${crmEsc(ziaRoletaDias(r))}</td><td class="r">${r.participantes.filter(p => p.ativo).length}</td><td class="r">${Number(r.leads7) || 0}</td><td>${ziaTgHtml(r.ativa, `ziaRolAtivar(${Number(r.id)},${!r.ativa})`, 'Roleta ' + r.nome)}</td><td class="r"><button class="crm-btn sm" onclick="ziaRolAbrir(${Number(r.id)})">${crmIcone('edit')}Editar</button></td></tr>`).join('');
  const entregas = d.entregas.map(e => `<tr><td class="muted">${crmEsc(crmQuando(e.entregue_em || e.criado_em, agora))}</td><td><b>${crmEsc(e.nome || 'Sem nome')}</b></td><td>${crmNotaHtml(e.nota)}</td><td>${crmEsc(nomeRoleta(e.roleta_id))}</td><td>${crmEsc(e.corretor_id ? ziaCorretor(e.corretor_id) : '')}</td><td>${e.status === 'entregue' ? '<span class="zia-chip ok">Em Novos leads</span>' : '<span class="zia-chip amb">Esperando a roleta</span>'}</td></tr>`).join('');
  const padrao = d.roletas.find(r => r.padrao);
  const parada = !padrao ? 'Nenhuma roleta é a padrão.' : !padrao.ativa ? 'A roleta padrão está desligada.' : !padrao.participantes.some(p => p.ativo) ? 'A roleta padrão ainda não tem participantes.' : '';
  return `${parada ? `<div class="crm-aviso">${crmIcone('alert')}<div>${parada} Os leads qualificados ficam esperando.</div></div>` : ''}
    <div class="crm-tblw"><div class="crm-between pad"><div><div class="crm-cfg-t">Roletas</div><div class="muted sm">A IA manda o lead qualificado para a roleta padrão.</div></div></div><table class="crm-tbl zia-tbl"><thead><tr><th>Código</th><th>Nome</th><th>Tipo de sorteio</th><th>Horário</th><th>Dias</th><th class="r">Participantes</th><th class="r">Leads em 7 dias</th><th>Ativa</th><th></th></tr></thead><tbody>${linhas || '<tr><td colspan="9" class="muted">Nenhuma roleta.</td></tr>'}</tbody></table></div>
    <div class="crm-tblw"><div class="crm-between pad"><div class="crm-cfg-t">Últimas entregas</div></div><table class="crm-tbl zia-tbl"><thead><tr><th>Quando</th><th>Lead</th><th>Nota</th><th>Roleta</th><th>Corretor</th><th>Situação</th></tr></thead><tbody>${entregas || '<tr><td colspan="6" class="muted" style="text-align:center;padding:30px">Nenhum lead passou pela roleta ainda.</td></tr>'}</tbody></table></div>`;
}

function ziaRolEditarHtml() {
  const r = zia.rol, hora = (id, campo) => `<input type="time" id="zia-r-${id}" class="crm-in" aria-label="${id === 'fim' || id === 'edfim' ? 'Fim' : 'Início'}" value="${crmEsc(r[campo])}" onchange="ziaRolSet('${campo}',this.value)">`;
  const x = clique => `<button type="button" class="zia-x" title="Remover" aria-label="Remover" onclick="${clique}">${crmIcone('trash')}</button>`;
  const usu = id => zia.dados.corretores.find(u => Number(u.id) === Number(id)) || { nome: 'Usuário removido' };
  const depois = {
    horarios: `<div class="zia-hr">${hora('h', 'h')}<button class="crm-btn gold sm" onclick="ziaRolInserir()">Inserir</button></div><div class="zia-lns">${r.horarios.map((h, i) => `<div class="zia-ln"><b>${crmEsc(h)}</b>${x(`ziaRolTirar('horarios',${i})`)}</div>`).join('')}</div>`,
    periodo: `<div class="zia-hr">${hora('ini', 'ini')}<span class="muted">até</span>${hora('fim', 'fim')}<button class="crm-btn gold sm" onclick="ziaRolInserir()">Inserir</button></div><div class="zia-lns">${r.periodos.map((p, i) => `<div class="zia-ln"><b>${crmEsc(p.ini)} até ${crmEsc(p.fim)}</b>${x(`ziaRolTirar('periodos',${i})`)}</div>`).join('')}</div>`
  };
  const tipos = ZIA_TIPOS.map(([k, n, f]) => `<label class="zia-op"><input type="radio" name="zia-tipo" ${r.tipo === k ? 'checked' : ''} onchange="ziaRolTipo('${k}')"><div><b>${n}</b><p>${f}</p></div></label>${r.tipo === k && depois[k] ? depois[k] : ''}`).join('');
  const escala = r.tipo !== 'escala' ? '' : `<div class="zia-esc" style="margin-top:10px">${ZIA_DIAS.map((nome, i) => {
    const dia = i + 1;
    const l = r.escala.map((e, n) => ({ e, n })).filter(o => Number(o.e.dia) === dia).map(({ e, n }) => `<div class="zia-esc-p"><span style="width:104px">${crmEsc(e.ini)} até ${crmEsc(e.fim)}</span>${e.participantes.map(id => `<span class="zia-chip">${crmEsc(usu(id).nome)}</span>`).join('') || '<span class="amb sm">Ninguém</span>'}${x(`ziaRolTirar('escala',${n})`)}</div>`).join('');
    const novo = r.edDia !== dia ? '' : `<div class="zia-esc-p">${hora('edini', 'edIni')}<span class="muted">até</span>${hora('edfim', 'edFim')}</div><div class="zia-pcs">${r.participantes.map(p => `<button type="button" class="zia-chip gd ${r.edPes.includes(Number(p.id)) ? 'on' : ''}" onclick="ziaEscPes(${Number(p.id)})">${crmEsc(usu(p.id).nome)}</button>`).join('') || '<span class="muted">Adicione os participantes abaixo primeiro.</span>'}</div><div class="crm-row"><button class="crm-btn gold sm" onclick="ziaEscInserir()">Inserir período</button><button class="crm-btn sm" onclick="ziaEscNovo(0)">Cancelar</button></div>`;
    return `<div><b>${nome}</b><div>${l || (novo ? '' : '<span class="muted" style="line-height:28px">Sem distribuição</span>')}${novo}</div>${r.edDia === dia ? '' : `<button class="crm-btn sm" onclick="ziaEscNovo(${dia})">${crmIcone('plus')}Período</button>`}</div>`;
  }).join('')}</div>`;
  const opcoes = r.drop ? ziaRolOpcoes() : [], dentro = id => r.participantes.some(p => Number(p.id) === Number(id));
  const todos = opcoes.length > 0 && opcoes.every(u => dentro(u.id));
  const drop = !r.drop ? '' : `<div class="crm-rsp-bg" onclick="zia.rol.drop=false;renderIa()"></div><div class="crm-rsp-pn"><div class="crm-rsp-h"><input id="zia-r-busca" class="crm-rsp-q" placeholder="Buscar colaborador" value="${crmEsc(r.busca)}" oninput="ziaRolSet('busca',this.value);renderIa()"></div><div class="crm-rsp-l" id="zia-r-l"><label class="crm-rsp-it"><input type="checkbox" ${todos ? 'checked' : ''} onchange="ziaRolTodos(this.checked)"><span class="crm-rsp-nm">Selecionar todos</span></label>${opcoes.map(u => `<label class="crm-rsp-it ${dentro(u.id) ? 'on' : ''}"><input type="checkbox" ${dentro(u.id) ? 'checked' : ''} onchange="ziaRolPart(${Number(u.id)})"><span class="crm-rsp-nm">${crmEsc(u.nome)}</span></label>`).join('') || '<div class="crm-rsp-vz">Ninguém encontrado.</div>'}</div></div>`;
  const n = r.participantes.length;
  const rotulo = !n ? 'Colaboradores' : r.participantes.slice(0, 2).map(p => usu(p.id).nome).join(', ') + (n > 2 ? ` +${n - 2}` : '');
  const part = r.participantes.map(p => { const u = usu(p.id); return `<div class="zia-ln"><div class="crm-who"><span class="crm-av" style="width:30px;height:30px;font-size:10.5px">${crmEsc(crmIniciais(u.nome))}</span><div><b>${crmEsc(u.nome)}</b><small>${crmEsc(u.ativo === false ? 'Usuário inativo, não recebe' : u.equipe || '')}</small></div></div><div class="crm-row nw">${ziaTgHtml(p.ativo, `ziaRolAtivo(${Number(p.id)})`, 'Recebe leads: ' + u.nome)}${x(`ziaRolPart(${Number(p.id)})`)}</div></div>`; }).join('');
  return `<div class="crm-ov" onclick="zia.rol=null;renderIa()"></div><div class="crm-drw zia-dw" role="dialog" aria-modal="true" aria-label="${r.nova ? 'Nova' : 'Editar'} roleta">
    <div class="zia-dw-h"><button class="crm-ibtn" onclick="zia.rol=null;renderIa()" title="Fechar" aria-label="Fechar">${crmIcone('x')}</button><div>${r.nova ? 'Nova' : 'Editar'} <span>Roleta</span></div><i></i></div>
    <div class="zia-dw-b" id="zia-dw-b"><div><div style="display:grid;grid-template-columns:110px 1fr;gap:12px"><div class="crm-fld"><label>Código</label><input class="crm-in" value="${r.id || 'Novo'}" disabled style="opacity:.6"></div><div class="crm-fld"><label for="zia-r-nome">Nome</label><input id="zia-r-nome" class="crm-in" maxlength="60" value="${crmEsc(r.nome)}" oninput="ziaRolSet('nome',this.value)"></div></div>
        <label class="zia-ck" style="margin-top:12px"><input type="checkbox" ${r.padrao ? 'checked' : ''} ${!r.nova && zia.dados.roletas.some(o => Number(o.id) === Number(r.id) && o.padrao) ? 'disabled title="Para trocar, torne outra roleta a padrão"' : ''} onchange="ziaRolSet('padrao',this.checked)">Tornar roleta padrão</label></div>
      <div><div class="crm-cfg-t" style="margin-bottom:6px">Tipo de sorteio</div>${tipos}${escala}</div>
      ${r.tipo === 'escala' ? '' : `<div><div class="crm-cfg-t" style="margin-bottom:11px">Dias da semana</div><div class="zia-dias">${ZIA_DIAS.map((d, i) => `<button type="button" class="${r.dias.includes(i + 1) ? 'on' : ''}" aria-pressed="${r.dias.includes(i + 1)}" aria-label="${d}" title="${d}" onclick="ziaRolDia(${i + 1})">${d[0]}</button>`).join('')}</div></div>`}
      <div><div class="crm-cfg-t" style="margin-bottom:11px">Adicionar participante</div><div class="zia-drop"><button type="button" class="crm-btn" onclick="ziaRolDrop()">${crmEsc(rotulo)}<span class="crm-rsp-car"></span></button>${drop}</div>
        <div class="crm-between" style="margin:16px 0 9px"><span class="muted">${n} ${n === 1 ? 'participante' : 'participantes'}</span>${n ? '<div class="crm-row"><button class="crm-btn sm" onclick="ziaRolLigarTodos()">Ligar todos</button><button class="crm-btn sm" onclick="ziaRolRemoverTodos()">Remover todos</button></div>' : ''}</div><div class="zia-lns">${part}</div></div></div>
    <div class="zia-dw-f">${!r.nova && !zia.dados.roletas.some(o => Number(o.id) === Number(r.id) && o.padrao) ? `<button class="crm-btn red" onclick="ziaRolApagar()" ${zia.salvando ? 'disabled' : ''}>${zia.confirma === 'roleta' ? 'Apagar mesmo?' : 'Apagar'}</button>` : ''}<button class="crm-btn gold" onclick="ziaRolSalvar()" ${zia.salvando ? 'disabled' : ''}>${zia.salvando ? 'Salvando…' : 'Salvar'}</button></div></div>`;
}

// ---------- ajustes ----------
function ziaTesteHtml() {
  const t = zia.teste, d = t.dados, falta = (d.renda === null || d.renda === undefined ? 1 : 0) + (d.regiao ? 0 : 1) + (d.nome_situacao ? 0 : 1);
  const chip = (tem, rot, vazio) => `<span class="zia-chip ${tem ? 'ok' : ''}">${tem ? crmEsc(rot) : vazio}</span>`;
  const balao = m => m.autor === 'nota' ? `<div class="zia-sy">${crmEsc(m.texto)}</div>` : `<div class="zia-m ${m.autor === 'ia' ? 'ia' : ''}">${m.autor === 'ia' ? '<b>IA</b>' : ''}${crmEsc(m.texto)}</div>`;
  return `<div class="zia-pn zia-tst ${t.aberto ? 'aberto' : ''}"><div class="zia-hd"><div class="crm-row nw"><button class="crm-ibtn zia-volta" onclick="ziaTesteAbrir(false)" title="Voltar" aria-label="Voltar">${crmIcone('back')}</button><div><div class="crm-cfg-t">Testar a IA</div><div class="muted sm">Usa o texto desta tela, mesmo sem salvar.</div></div></div><button class="crm-btn sm" onclick="ziaTesteRecomecar()" ${t.msgs.length ? '' : 'disabled'}>${crmIcone('refresh')}Recomeçar</button></div>
    <div class="zia-ms" id="zia-tms">${t.msgs.map(balao).join('') || '<div class="crm-chat-vazio">Escreva como se fosse o lead.<br>Ninguém recebe mensagem.</div>'}${t.enviando ? '<div class="zia-sy">IA escrevendo</div>' : ''}</div>
    <div class="zia-res"><span>A IA entendeu</span>${d.nome ? chip(true, d.nome) : ''}${chip(d.renda !== null && d.renda !== undefined, 'Renda ' + crmRendaFmt(d.renda), 'Falta renda')}${chip(d.regiao, CRM_REGIOES[d.regiao], 'Falta região')}${chip(d.nome_situacao, d.nome_situacao === 'limpo' ? 'Nome limpo' : 'Nome com restrição', 'Falta nome limpo')}${t.nota !== null && !falta ? `<span class="zia-chip gold">Nota ${t.nota}</span>` : ''}</div>
    ${t.erro ? `<div class="crm-aviso" style="margin:0 14px 12px">${crmIcone('alert')}<div>${crmEsc(t.erro)}</div></div>` : ''}
    <div class="zia-cz"><textarea id="zia-t-msg" rows="1" maxlength="2000" aria-label="Mensagem de teste" placeholder="Escreva como se fosse o lead" oninput="ziaTesteDigitar(this)" onkeydown="ziaTesteTecla(event)">${crmEsc(t.texto)}</textarea><button id="zia-t-enviar" class="crm-btn gold" onclick="ziaTesteEnviar()" title="Enviar (Enter)" aria-label="Enviar" ${t.enviando || !t.texto.trim() ? 'disabled' : ''}>${t.enviando ? '…' : crmIcone('send')}</button></div></div>`;
}

function ziaAjustesHtml(agora) {
  const g = zia.dados.config;
  if (!zia.cfg) zia.cfg = ziaCfgDe(g);
  const c = zia.cfg, conectado = g.wa_status === 'conectado';
  const campo = (k, max, linhas) => `<textarea id="zia-c-${k}" class="crm-in" rows="${linhas}" maxlength="${max}" oninput="ziaCfgSet('${k}',this.value)">${crmEsc(c[k])}</textarea>`;
  const area = (k, rot, max, linhas = 3) => `<div class="crm-fld"><label for="zia-c-${k}">${rot}</label>${campo(k, max, linhas)}</div>`;
  const rg = (t, f, campo, cls = '') => `<div class="zia-rg ${cls}"><div><b>${t}</b><p>${f}</p></div>${campo}</div>`;
  const op = (l, v) => l.map(([k, n]) => `<option value="${k}" ${String(k) === String(v) ? 'selected' : ''}>${n}</option>`).join('');
  const sel = (k, rot, l) => `<select id="zia-c-${k}" class="crm-in" aria-label="${rot}" onchange="ziaCfgSet('${k}',this.value)">${op(l, c[k])}</select>`;
  const cab = (t, f, lado = '') => `<div class="crm-between nw"><div><div class="crm-cfg-t">${t}</div>${f ? `<div class="muted sm" style="margin-top:3px">${f}</div>` : ''}</div>${lado}</div>`;
  const bx = (t, f, corpo, lado) => `<div class="zia-bx">${cab(t, f, lado)}${corpo}</div>`;
  const livre = (k, t, f, max, linhas) => bx(`<label for="zia-c-${k}">${t}</label>`, f, campo(k, max, linhas), `<span class="zia-ct" id="zia-ct-${k}" data-max="${max}">${ziaConta(c[k], max)}</span>`);
  const parado = g.ativa && (!g.tique_em || agora - crmMs(g.tique_em) > 5 * 60000);
  const avisos = [
    g.falta.includes('chave') ? 'Falta a chave da IA no Supabase (ANTHROPIC_API_KEY). Sem ela, a IA não responde, nem no teste.' : '',
    parado ? 'O agendador não está rodando: a IA responde quem escreve, mas não chama os leads do formulário, não retoma quem parou nem roda a roleta no horário.' : ''
  ].filter(Boolean).map(t => `<div class="crm-aviso">${crmIcone('alert')}<div>${t}</div></div>`).join('');

  const quem = () => livre('personalidade', 'Como ela é e como fala', 'Quem ela é, o tom e o tamanho das mensagens.', 2000, 5) + livre('objetivo', 'Objetivo da conversa', 'O que ela precisa conseguir.', 2000, 4)
    + `<div class="zia-2">${livre('pode_prometer', 'Pode prometer', 'O que ela pode falar sem medo.', 1000, 5)}${livre('nao_pode', 'Não pode', 'O que fica só com o corretor.', 1000, 5)}</div>`
    + bx('Motor da IA', 'Os mais capazes e com mais esforço entendem melhor a conversa e custam mais.', `<div class="zia-2">${sel('modelo', 'Modelo', ZIA_MODELOS)}${sel('esforco', 'Esforço', ZIA_ESFORCOS)}</div>`);

  const duvida = (d, i) => i === zia.duvida
    ? `<div class="zia-qa ed"><div class="crm-fld"><label for="zia-d-p">Dúvida do lead</label><input type="text" id="zia-d-p" class="crm-in" maxlength="200" value="${crmEsc(d.p)}" oninput="ziaDuvSet('p',this.value)"></div><div class="crm-fld"><label for="zia-d-r">O que a IA responde</label><textarea id="zia-d-r" class="crm-in" rows="3" maxlength="1000" oninput="ziaDuvSet('r',this.value)">${crmEsc(d.r)}</textarea></div><div class="crm-row end"><button class="crm-btn sm red" onclick="ziaDuvTirar(${i})">Apagar</button><button class="crm-btn sm gold" onclick="ziaDuvFechar()">Pronto</button></div></div>`
    : `<div class="zia-qa"><div><b>${crmEsc(d.p)}</b><p>${crmEsc(d.r)}</p></div><button class="crm-ibtn" onclick="ziaDuvAbrir(${i})" title="Editar" aria-label="Editar dúvida" ${zia.duvida >= 0 ? 'disabled' : ''}>${crmIcone('edit')}</button></div>`;
  const sabe = () => livre('conhecimento', 'Sobre a Zelony e os imóveis', 'Informações que ela pode usar para responder.', 4000, 8)
    + bx('Dúvidas comuns', 'Se a dúvida não estiver aqui, ela diz que o corretor responde.', `<div>${c.duvidas.map(duvida).join('') || '<div class="muted sm">Nenhuma dúvida cadastrada.</div>'}</div>`, `<button class="crm-btn sm" onclick="ziaDuvAbrir(-1)" ${zia.duvida >= 0 || c.duvidas.length >= 40 ? 'disabled' : ''}>${crmIcone('plus')}Nova dúvida</button>`);

  const perguntas = () => bx('As três perguntas', 'A nota sai destas respostas, pela regra que já está em Configurações.', `<div>${[['renda', '1. Renda familiar'], ['regiao', '2. Onde quer morar'], ['nome', '3. Nome limpo']].map(([k, t]) => `<div class="zia-pg"><b>${t}</b><div class="zia-2">${area('pergunta_' + k, 'Pergunta', 300)}${area('retomada_' + k, 'Se parar de responder aqui', 500)}</div></div>`).join('')}</div>`)
    + bx('Retomada', 'Uma mensagem por pergunta, só dentro do horário de atendimento.', '<div>' + rg('Retomar quem parou no meio', 'Quem respondeu uma parte e sumiu recebe a mensagem acima.', `<div class="crm-row">${sel('retomar_min', 'Tempo para retomar', [[30, 'Depois de 30 minutos'], [60, 'Depois de 1 hora'], [120, 'Depois de 2 horas'], [240, 'Depois de 4 horas'], [1440, 'Depois de 1 dia']])}${ziaTgHtml(c.retomar, "ziaCfgTg('retomar')", 'Retomar quem parou no meio')}</div>`)
      + rg('Adaptar o texto à conversa', 'A IA ajusta a retomada ao que o lead já contou e não insiste com quem disse que não quer.', ziaTgHtml(c.retomar_adaptar, "ziaCfgTg('retomar_adaptar')", 'Adaptar o texto à conversa')) + '</div>');

  const mensagens = () => bx('Mensagens prontas', '{nome} vira o primeiro nome do lead e {corretor}, o de quem a roleta escolheu.', area('primeira_mensagem', 'Primeira mensagem, para quem veio do formulário', 1000) + area('mensagem_retorno', 'Nova tentativa, para quem nunca respondeu', 1000) + area('mensagem_qualificado', 'Quando o lead é qualificado', 1000) + area('mensagem_desqualificado', 'Quando o lead não se encaixa', 1000));

  const tg = (k, t, f) => rg(t, f, ziaTgHtml(c[k], `ziaCfgTg('${k}')`, t), 'nw');
  const sempre = '<span class="zia-chip ok gd">Sempre</span>';
  const atende = () => bx('Quem a IA atende', 'Quem fica de fora aparece em Conversas, em Pausadas. Ali você responde ou passa para a IA.', '<div>'
      + tg('atende_anuncio', 'Anúncio da Meta que abre o WhatsApp', 'A pessoa clicou no anúncio e mandou mensagem.')
      + tg('atende_formulario', 'Formulário da Meta', 'A IA chama a pessoa no WhatsApp. Começa a valer quando o formulário for ligado em Marketing.')
      + tg('atende_organico', 'Contato orgânico', 'Quem achou o número por conta própria: indicação, placa, Instagram ou site.') + '</div>')
    + bx('<label for="zia-c-frases_anuncio">Mensagens que contam como anúncio</label>', 'O WhatsApp nem sempre avisa que a pessoa veio de um anúncio. Escreva aqui a mensagem que já vem pronta em cada anúncio, uma por linha: quem chegar com ela é atendido.', campo('frases_anuncio', 2000, 3), `<span class="zia-ct" id="zia-ct-frases_anuncio" data-max="2000">${ziaConta(c.frases_anuncio, 2000)}</span>`)
    + bx('Quem ela deixa para a equipe', 'Vale mesmo que a pessoa tenha vindo de um anúncio.', '<div>'
      + tg('pula_cliente', 'Já é cliente', 'O telefone está em uma venda.')
      + tg('pula_corretor', 'Já tem corretor no CRM', 'O lead está em andamento com alguém da equipe.')
      + tg('pula_equipe', 'É alguém da Zelony', 'O telefone é de um usuário do sistema.')
      + tg('pula_assunto', 'O assunto não é compra de imóvel', 'Vaga, boleto, fornecedor ou pós-venda. Ela manda a mensagem abaixo e para.') + '</div>'
      + (c.pula_assunto ? area('mensagem_assunto', 'Mensagem quando o assunto é outro', 500, 2) : ''))
    + bx('Quando ela para', 'Depois de parar, só volta se alguém devolver a conversa.', '<div>'
      + rg('Alguém da equipe respondeu', 'Vale para o celular e para o sistema.', sempre, 'nw')
      + tg('pausar_pedido', 'O lead pediu para falar com uma pessoa', 'A conversa fica marcada como pausada.')
      + rg('O lead foi para a roleta', 'Ela não faz mais perguntas. Só tira uma dúvida curta e lembra que o corretor vai chamar.', sempre, 'nw') + '</div>');

  const horario = () => `<div class="zia-bx crm-between"><div class="crm-row nw"><span class="crm-itic" style="width:42px;height:42px">${crmIcone('wa')}</span><div><div class="crm-cfg-t">Número da IA${g.wa_numero ? ': ' + crmEsc(crmTelefoneFmt(String(g.wa_numero).replace(/^55/, ''))) : ''}</div><div class="muted sm" style="margin-top:3px">${conectado ? 'Conectado pelo QR Code. É o número que deve aparecer nos anúncios.' : 'Use um número separado, só para a IA.'}</div></div></div>
      <div class="crm-row"><span class="zia-chip gd ${conectado ? 'ok' : ''}">${conectado ? 'Conectado' : 'Desconectado'}</span>${conectado ? `<button class="crm-btn sm ${zia.confirma === 'numero' ? 'red' : ''}" onclick="ziaWaDesconectar()" ${zia.salvando ? 'disabled' : ''}>${zia.confirma === 'numero' ? 'Desconectar mesmo?' : 'Desconectar'}</button>` : `<button class="crm-btn sm gold" onclick="ziaWaConectar()">${crmIcone('wa')}Conectar número</button>`}</div></div>`
    + bx('Horário e tentativas', 'Quem chama no WhatsApp é atendido a qualquer hora.', '<div>' + rg('Horário de atendimento', 'Para chamar leads de formulário e retomar quem parou.', `<div class="crm-row"><input type="time" id="zia-c-ini" class="crm-in" aria-label="Início" value="${crmEsc(c.hora_ini)}" onchange="ziaCfgSet('hora_ini',this.value)"><span class="muted">às</span><input type="time" id="zia-c-fim" class="crm-in" aria-label="Fim" value="${crmEsc(c.hora_fim)}" onchange="ziaCfgSet('hora_fim',this.value)"></div>`)
      + rg('Tentativas sem resposta', 'Depois da última, o lead fica em Sem resposta.', sel('tentativas', 'Tentativas', [1, 2, 3, 4, 5].map(n => [n, n === 1 ? '1 tentativa' : n + ' tentativas'])))
      + rg('Ritmo de novos contatos', 'Ajuda a evitar bloqueio do número pelo WhatsApp.', sel('por_hora', 'Ritmo', [...new Set([5, 10, 20, 30, 40, 60, Number(c.por_hora)])].sort((a, b) => a - b).map(n => [n, `Até ${n} por hora`]))) + '</div>');

  return `${avisos}<div class="zia-cf"><div class="zia-sn" role="tablist">${ZIA_MENU.map(([k, i, n]) => `<button role="tab" aria-selected="${zia.cfgAba === k}" class="${zia.cfgAba === k ? 'on' : ''}" onclick="ziaCfgAba('${k}')">${crmIcone(i)}<span>${n}</span></button>`).join('')}</div>
    <div class="zia-cc">${{ quem, atende, sabe, perguntas, mensagens, horario }[zia.cfgAba]()}<button class="crm-btn zia-so-cel" style="justify-content:center;padding:12px" onclick="ziaTesteAbrir(true)">${crmIcone('chat')}Testar a IA</button></div>${ziaTesteHtml()}</div>`;
}

function ziaNovoHtml() {
  const n = zia.novo, campo = (k, rot, extra = '') => `<div class="crm-fld"><label for="zia-n-${k}">${rot}</label><input id="zia-n-${k}" class="crm-in" value="${crmEsc(n[k])}" oninput="zia.novo.${k}=this.value" ${extra}></div>`;
  const fecha = 'zia.novo=null;renderIa()';
  return `<div class="crm-modal-bg" onclick="if(event.target===event.currentTarget){${fecha}}"><div class="crm-modal" role="dialog" aria-modal="true" aria-label="Chamar um lead" style="max-width:460px"><div class="crm-between"><div class="crm-h1 sm">Chamar um lead</div><button class="crm-ibtn" onclick="${fecha}" title="Fechar" aria-label="Fechar">${crmIcone('x')}</button></div>
    <div class="muted">A IA chama essa pessoa no WhatsApp, como faria com um lead do formulário.</div>
    ${campo('nome', 'Nome', 'maxlength="120"')}${campo('telefone', 'Telefone com DDD', 'inputmode="tel" maxlength="20" placeholder="(41) 9 0000-0000"')}${campo('campanha', 'Campanha (opcional)', 'maxlength="120"')}
    <label class="zia-ck"><input type="checkbox" ${n.teste ? 'checked' : ''} onchange="zia.novo.teste=this.checked">É um teste meu</label>
    <div class="crm-row end"><button class="crm-btn" onclick="${fecha}">Cancelar</button><button class="crm-btn gold" onclick="ziaNovoSalvar()" ${zia.salvando ? 'disabled' : ''}>${zia.salvando ? 'Enviando…' : 'Colocar na fila'}</button></div></div></div>`;
}

function ziaWaHtml() {
  const w = zia.wa, fecha = 'zia.wa=null;renderIa()';
  const qr = /^data:image\//.test(w.qr) ? `<img src="${crmEsc(w.qr)}" alt="QR Code do WhatsApp">` : `<span class="muted">${w.erro ? 'Sem QR Code.' : 'Gerando o QR Code…'}</span>`;
  return `<div class="crm-modal-bg"><div class="crm-modal" role="dialog" aria-modal="true" aria-label="Conectar o número da IA" style="max-width:420px"><div class="crm-between"><div class="crm-h1 sm">Conectar o número da IA</div><button class="crm-ibtn" onclick="${fecha}" title="Fechar" aria-label="Fechar">${crmIcone('x')}</button></div>
    ${w.erro ? `<div class="crm-aviso">${crmIcone('alert')}<div>${crmEsc(w.erro)}</div></div>` : ''}<div class="crm-wa-qr">${qr}</div><ol class="crm-wa-passos"><li>Abra o WhatsApp no celular do número da IA.</li><li>Toque em Aparelhos conectados e em Conectar um aparelho.</li><li>Aponte a câmera para o código.</li></ol></div></div>`;
}

// ---------- desenho ----------
function renderIa() {
  const alvo = crmEl('ia-content');
  if (!alvo) return;
  if (!ziaPodeAcessar()) { alvo.innerHTML = ''; return; }
  const TIT = { funil: ['Funil da IA', 'Cada lead anda sozinho conforme a conversa avança.'], conversas: ['Conversas da IA', 'Acompanhe cada conversa enquanto ela acontece.'], roleta: ['Roletas', 'O lead qualificado vai para um corretor e cai em Novos leads no CRM dele.'], ajustes: ['Ajustes da IA', 'Escreva com as suas palavras e teste antes de salvar.'] }[zia.aba];
  const c = zia.dados && zia.dados.config;
  const ligar = c ? `<span class="zia-lig ${c.ativa ? 'on' : ''}">${c.ativa ? 'IA ligada' : 'IA desligada'}${ziaTgHtml(c.ativa, 'ziaLigar()', 'Ligar a IA')}</span>` : '';
  const acoes = !c ? '' : zia.aba === 'roleta' ? `<button class="crm-btn gold" onclick="ziaRolAbrir(0)">${crmIcone('plus')}Nova roleta</button>`
    : zia.aba === 'ajustes' ? `<span id="zia-alterado" class="zia-chip amb gd" ${zia.cfg && zia.cfg.alterado ? '' : 'hidden'}>Não salvo</span>${ligar}<button class="crm-btn" onclick="ziaCfgAnterior()" ${c.anterior ? '' : 'disabled title="Aparece depois do primeiro salvamento"'}>Voltar à versão anterior</button><button class="crm-btn gold" onclick="ziaCfgSalvar()" ${zia.salvando ? 'disabled' : ''}>${zia.salvando ? 'Salvando…' : 'Salvar ajustes'}</button>`
    : `${ligar}<button class="crm-btn" onclick="ziaNovoAbrir()">${crmIcone('plus')}Chamar um lead</button>`;
  const topo = `<div class="crm-top"><div><div class="crm-row"><span class="crm-kick">Atendimento com IA</span><span class="crm-priv">Privado · só você vê</span></div><div class="crm-h1">${TIT[0]}</div><div class="muted sm">${TIT[1]}</div></div><div class="crm-row">${acoes}</div></div>
    <div class="crm-tabs">${[['funil', 'Funil'], ['conversas', 'Conversas'], ['roleta', 'Roleta'], ['ajustes', 'Ajustes']].map(([k, n]) => `<button class="${zia.aba === k ? 'on' : ''}" onclick="ziaSetAba('${k}')">${n}</button>`).join('')}</div>`;
  if (!zia.dados) {
    alvo.innerHTML = `<div class="crm-wrap">${topo}<div class="crm-vazio">${zia.erro ? `<h2>Não foi possível abrir</h2><p>${crmEsc(zia.erro)}</p><button class="crm-btn gold" onclick="ziaCarregar()">Tentar de novo</button>` : '<p>Carregando…</p>'}</div></div>`;
    return;
  }
  // Cada desenho recria a tela: guarda onde a pessoa estava (campo, cursor e rolagem).
  const foco = document.activeElement && alvo.contains(document.activeElement) ? document.activeElement : null;
  const fid = foco && foco.id, tipoTexto = foco && (foco.tagName === 'TEXTAREA' || (foco.tagName === 'INPUT' && foco.type === 'text'));
  const cursor = tipoTexto ? [foco.selectionStart, foco.selectionEnd] : null;
  const ROL = ['zia-ms', 'zia-tms', 'zia-ls', 'zia-dw-b', 'zia-r-l', 'zia-hist', ...[...alvo.querySelectorAll('textarea[id]')].map(el => el.id)], onde = {};
  ROL.forEach(id => { const el = crmEl(id); if (el) onde[id] = { top: el.scrollTop, fim: el.scrollHeight - el.scrollTop - el.clientHeight < 60 }; });
  const quadro = alvo.querySelector('.crm-board'), lado = quadro ? quadro.scrollLeft : 0;

  const agora = Date.now();
  const corpo = { funil: ziaFunilHtml, conversas: ziaConversasHtml, roleta: ziaRoletaHtml, ajustes: ziaAjustesHtml }[zia.aba](agora);
  alvo.innerHTML = `<div class="crm-wrap">${topo}${corpo}</div>${zia.grande && zia.conv ? ziaGrandeHtml(agora) : ''}${zia.rol ? ziaRolEditarHtml() : ''}${zia.novo ? ziaNovoHtml() : ''}${zia.wa ? ziaWaHtml() : ''}`;

  ROL.forEach(id => { const el = crmEl(id); if (el && onde[id]) el.scrollTop = onde[id].top; });
  const mid = crmEl('zia-ms') ? 'zia-ms' : 'zia-tms', ms = crmEl(mid);
  // Mensagem nova desce a conversa só para quem já estava no fim dela.
  if (ms && (!onde[mid] || (zia.rolar && onde[mid].fim))) ms.scrollTop = ms.scrollHeight;
  if (ms && !(zia.conv && zia.conv.carregando)) zia.rolar = false;
  const q2 = alvo.querySelector('.crm-board');
  if (q2 && lado) q2.scrollLeft = lado;
  // No celular o menu dos ajustes rola de lado: deixa o item aberto à vista.
  const menu = alvo.querySelector('.zia-sn'), item = menu && menu.querySelector('.on');
  if (item) menu.scrollLeft = item.offsetLeft - menu.offsetLeft - 60;
  const campo = fid ? crmEl(fid) : null;
  if (campo) { campo.focus({ preventScroll: true }); if (cursor) campo.setSelectionRange(cursor[0], cursor[1]); }
}

if (typeof zRegisterModule === 'function') {
  zRegisterModule('ia', { ziaAoAbrirModulo, ziaCarregar, ziaLimpar, renderIa });
}
