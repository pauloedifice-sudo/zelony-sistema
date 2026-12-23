// CRM: gestão de leads (funil em Kanban e Lista, lead aberto, histórico)
// e a Configuração do CRM (etapas do funil e motivos de perda).
//
// MÓDULO PRIVADO. Só aparece para quem o servidor confirmar na lista
// crm_acessos (por id do usuário, não por perfil). O menu começa escondido,
// setMod bloqueia a abertura e nenhum dado do CRM é guardado no navegador
// (só a preferência Kanban/Lista). Quem decide de verdade é a Edge Function
// usuario-self-service (actions crm_*), que confere o id em toda chamada.

let crmPermitido = false;
let crmPodeConfigurar = false;
let crmVerificandoAcesso = false;
const CRM_PERFIS_QUE_CONSULTAM = ['dono', 'dir'];

let crmDados = crmDadosVazios();
let crmCarregado = false;
let crmCarregando = false;
let crmCarregadoEm = 0;
let crmErro = '';
let crmSalvando = false;
// Anotação do lead aberto: tamanho para caber uma conversa de WhatsApp colada.
const CRM_NOTA_MAX = 20000;
let crmNota = { leadId: 0, texto: '' };
let crmHistAberto = new Set();
// WhatsApp do usuário conectado pela Evolution API (status vem do servidor).
let crmWa = { status: '', numero: null, qr: null, carregando: false, erro: '' };
let crmWaTimer = null;
let crmConversaToda = false;
let crmNotasF = new Set(); // filtro por nota: '3','2','1','0','sem' (vazio = todas)
let crmQual = null;         // respostas em edição do lead aberto: { leadId, renda, regiao, nome }
let crmVisao = '';
let crmEscopo = 'equipe';
let crmResp = new Set();   // corretores escolhidos em "Equipe" (vazio = todos)
let crmRespPn = null;      // lista aberta: { sel: Set em edição, busca }
let crmBusca = '';
let crmFiltro = '';
let crmAba = 'leads';
let crmEtapaCel = 0;
let crmLimiteCol = {};
let crmPagina = 1;
let crmSel = new Set();
let crmLead = null;      // { id, eventos, carregando }
let crmModal = null;     // { tipo, ... }
let crmDesc = { leads: [], total: 0, pagina: 1, carregando: false, carregado: false };
let crmDescF = { de: '', ate: '', motivo: 0, origem: '', busca: '' }; // filtros do relatório de descartados
let crmBG = { termo: '', res: [], carregando: false, aberto: false, local: false, seq: 0 }; // busca geral de leads
let crmDescExportando = false;
let crmArrastando = 0;
let crmCfg = null;       // rascunho da configuração
let crmCfgSec = 'etapas';

const CRM_POR_COLUNA = 30;
const CRM_POR_PAGINA = 50;
const CRM_ATUALIZAR_APOS_MS = 60000;
const CRM_ORIGENS = ['Manual', 'Meta Ads', 'Site', 'Plantão', 'Indicação', 'Instagram', 'WhatsApp', 'Outro'];
const CRM_ACOES = { ligar: 'Ligar', whatsapp: 'WhatsApp', visita: 'Visita', documento: 'Documentos', outro: 'Outro' };
const CRM_DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

const CRM_ICONES = {
  inbox: '<path d="M4 13l2.5-8h11L20 13v6H4z"/><path d="M4 13h4.5l1.5 2.5h4l1.5-2.5H20"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5"/><path d="M16 4.8a3.3 3.3 0 0 1 0 6.4M18 14.8c1.9.7 3 2.5 3.5 5.2"/>',
  kan: '<rect x="3" y="4" width="5" height="16" rx="1"/><rect x="10" y="4" width="5" height="11" rx="1"/><rect x="17" y="4" width="4" height="7" rx="1"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 19z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 .8a4 4 0 0 1-1.8-1.8l.8-1-1-2z"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  note: '<path d="M4 4h16v12l-4 4H4z"/><path d="M16 20v-4h4M8 9h8M8 13h5"/>',
  file: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/>',
  check: '<path d="M5 12l5 5L20 7"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  swap: '<path d="M4 8h14l-4-4M20 16H6l4 4"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  back: '<path d="M15 6l-6 6 6 6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  xc: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
  send: '<path d="M4 12l16-8-6 16-2.5-6.5z"/><path d="M11.5 13.5L20 4"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
  spark: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16v4M17 18h4"/>',
  book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c.8-4 4-6 8-6s7.2 2 8 6"/>'
};

function crmDadosVazios() {
  return { agora: '', eu: { id: 0, nome: '', gestor: false, config: false }, etapas: [], motivos: [], corretores: [], leads: [], regra: null, naRoleta: new Set(), aoVencer: null };
}

function crmEsc(v) {
  if (typeof zEscapeHtml === 'function') return zEscapeHtml(v == null ? '' : String(v));
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function crmIcone(nome, cls = '') {
  return `<svg class="crm-i ${cls}" viewBox="0 0 24 24" aria-hidden="true">${CRM_ICONES[nome] || ''}</svg>`;
}

function crmEl(id) {
  return typeof document !== 'undefined' && document.getElementById ? document.getElementById(id) : null;
}

// ---------- acesso ----------
function crmPodeAcessar() {
  return !!crmPermitido;
}

async function crmInvocar(action, payload = {}) {
  if (typeof folhaPagamentoInvocarProtegido !== 'function') throw new Error('Serviço protegido indisponível.');
  return await folhaPagamentoInvocarProtegido(action, payload || {});
}

function crmAtualizarMenu() {
  const item = crmEl('sb-crm');
  if (item) item.style.display = crmPermitido ? 'flex' : 'none';
  const mkt = crmEl('sb-marketing');
  if (mkt) mkt.style.display = crmPermitido && crmPodeConfigurar ? 'flex' : 'none';
  const ia = crmEl('sb-ia');
  if (ia) ia.style.display = crmPermitido && crmPodeConfigurar ? 'flex' : 'none';
  const cfg = crmEl('sb-configuracoes');
  if (cfg) cfg.style.display = crmPermitido && crmPodeConfigurar ? 'flex' : 'none';
}

// Depois do login pergunta ao servidor se este usuário pode ver o CRM.
async function crmVerificarAcesso() {
  if (crmVerificandoAcesso) return;
  if (typeof usuarioLogado === 'undefined' || !usuarioLogado) return;
  // Só Dono e Diretor perguntam (evita uma chamada a mais no login de todo
  // corretor). Perguntar não libera nada: o servidor responde pela lista.
  const perfilReal = typeof getPerfil === 'function' ? getPerfil(usuarioLogado.perfil) : '';
  if (!CRM_PERFIS_QUE_CONSULTAM.includes(perfilReal)) return;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ avisar: false })) return;
  crmVerificandoAcesso = true;
  try {
    const data = await crmInvocar('crm_acesso');
    crmPermitido = !!(data && data.permitido === true);
    crmPodeConfigurar = crmPermitido && data.config === true;
  } catch (erro) {
    console.warn('CRM: não foi possível verificar o acesso.', erro);
    crmPermitido = false;
    crmPodeConfigurar = false;
  } finally {
    crmVerificandoAcesso = false;
    crmAtualizarMenu();
  }
}

function crmLimpar() {
  crmPermitido = false;
  crmPodeConfigurar = false;
  crmDados = crmDadosVazios();
  crmCarregado = false;
  crmCarregando = false;
  crmErro = '';
  crmLead = null;
  crmModal = null;
  crmSel = new Set();
  crmNotasF = new Set();
  crmQual = null;
  crmCfg = null;
  if (typeof mktLimpar === 'function') mktLimpar();
  if (typeof ziaLimpar === 'function') ziaLimpar();
  crmDesc = { leads: [], total: 0, pagina: 1, carregando: false, carregado: false };
  crmDescF = { de: '', ate: '', motivo: 0, origem: '', busca: '' };
  crmBG = { termo: '', res: [], carregando: false, aberto: false, local: false, seq: 0 };
  crmConv = { lista: [], carregando: false, carregado: false, sel: 0, msgs: [], msgsCarregando: false, busca: '', etapa: 0, atualizadoEm: 0 };
  crmMsg = { leadId: 0, texto: '' };
  crmImportados = new Set();
  if (crmChatTimer) { clearInterval(crmChatTimer); crmChatTimer = null; }
  crmAtualizarMenu();
  ['crm-content', 'configuracoes-content'].forEach(id => { const el = crmEl(id); if (el) el.innerHTML = ''; });
}

// ---------- regras (puras, testadas) ----------
function crmMs(v) {
  const n = Date.parse(v || '');
  return Number.isFinite(n) ? n : 0;
}

function crmEtapaDe(lead, etapas) {
  return (etapas || crmDados.etapas).find(e => Number(e.id) === Number(lead.etapa_id)) || null;
}

// Situação do lead: atrasado (vermelho), sem próxima ação, e a frase da
// próxima ação. "agora" em ms para poder testar.
function crmSituacao(lead, etapa, agora) {
  const tipo = etapa ? etapa.tipo : 'andamento';
  const res = { vencido: false, atrasada: false, semAcao: false, minutosParado: 0, peso: 0 };
  const ultima = crmMs(lead.ultima_interacao_em) || crmMs(lead.criado_em);
  res.minutosParado = ultima ? Math.max(0, Math.floor((agora - ultima) / 60000)) : 0;
  if (tipo !== 'andamento') return res;
  const acaoEm = crmMs(lead.proxima_acao_em);
  res.semAcao = !lead.proxima_acao;
  res.atrasada = !!(lead.proxima_acao && acaoEm && acaoEm < agora);
  const regra = etapa ? etapa.expira_regra : 'sem_atualizacao';
  const limite = etapa && etapa.expira_minutos ? Number(etapa.expira_minutos) : 0;
  // Com uma ação marcada para o futuro o lead não está parado: o relógio
  // volta a contar quando a ação vence sem ser concluída.
  if (regra === 'sem_atualizacao' && limite) res.vencido = !(acaoEm && acaoEm > agora) && res.minutosParado >= limite;
  else if (regra === 'apos_acao' && limite) res.vencido = acaoEm ? agora - acaoEm >= limite * 60000 : res.minutosParado >= limite;
  // Ordem de urgência: vencido > ação atrasada > sem ação > ação mais próxima.
  if (res.vencido) res.peso = 4e15 - (ultima || 0);
  else if (res.atrasada) res.peso = 3e15 - acaoEm;
  else if (res.semAcao) res.peso = 2e15 - (ultima || 0);
  else res.peso = 1e15 - acaoEm;
  return res;
}

function crmTempo(min) {
  if (min < 60) return min + ' min';
  if (min < 48 * 60) return Math.floor(min / 60) + ' h';
  return Math.floor(min / 1440) + ' dias';
}

function crmQuando(iso, agora) {
  const t = crmMs(iso);
  if (!t) return '';
  const d = new Date(t);
  const hoje = new Date(agora);
  const hora = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  const dia0 = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate()).getTime();
  const diff = Math.floor((new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() - dia0) / 86400000);
  if (diff === 0) return 'hoje ' + hora;
  if (diff === 1) return 'amanhã ' + hora;
  if (diff === -1) return 'ontem ' + hora;
  if (diff > 1 && diff < 7) return CRM_DIAS[d.getDay()] + ' ' + hora;
  return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + ' ' + hora;
}

function crmFraseAcao(lead, sit, agora) {
  if (lead.proxima_acao) {
    const q = crmQuando(lead.proxima_acao_em, agora);
    return (sit.atrasada ? 'Atrasada: ' : '') + lead.proxima_acao + (q ? ' · ' + q : '');
  }
  if (sit.vencido) return 'Parado há ' + crmTempo(sit.minutosParado) + ' · sem próxima ação';
  return 'Sem próxima ação';
}

function crmIconeAcao(lead, sit) {
  if (sit.vencido || sit.atrasada || sit.semAcao) return 'alert';
  return { ligar: 'phone', whatsapp: 'wa', visita: 'cal', documento: 'file' }[lead.proxima_acao_tipo] || 'clock';
}

// ---------- qualificação (nota do lead) ----------
// Mesma regra de crm_calcular_nota no banco, que é quem grava. Aqui serve só
// para mostrar a nota na hora em que a pessoa muda uma resposta.
// 3, 2, 1 = qualificado; 0 = desqualificado; null = falta resposta.
const CRM_REGIOES = { curitiba: 'Curitiba', rm: 'Região metropolitana', fora: 'Fora da região' };
const CRM_QUEM_INFORMOU = { ia: 'IA', formulario: 'Formulário da Meta', whatsapp: 'WhatsApp', manual: 'Equipe' };

function crmCalcularNota(renda, regiao, nome, regra) {
  const alta = Number(regra && regra.renda_alta), minima = Number(regra && regra.renda_minima);
  const temRenda = renda !== null && renda !== undefined && renda !== '';
  if ((temRenda && Number(renda) < minima) || regiao === 'fora') return 0;
  if (!temRenda || !regiao || !nome) return null;
  const cheia = Number(renda) >= alta;
  return nome === 'limpo' ? (cheia ? 3 : 2) : (cheia ? 2 : 1);
}

function crmChaveNota(nota) { return nota === null || nota === undefined ? 'sem' : String(nota); }

// "R$ 4.200,00", "4.200", "4200" -> 4200. Vazio -> null; ilegível -> undefined.
function crmLerRenda(v) {
  let t = String(v == null ? '' : v).replace(/r\$|\s/gi, '');
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d+(,\d{1,2})?$/.test(t)) t = t.replace(',', '.');
  else if (!/^\d+\.\d{1,2}$/.test(t)) return undefined;
  const n = Number(t);
  return Number.isFinite(n) && n < 1e7 ? n : undefined;
}

function crmRendaFmt(v) {
  if (v === null || v === undefined || v === '') return '';
  return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: Number(v) % 1 ? 2 : 0, maximumFractionDigits: 2 });
}

function crmNotaHtml(nota, curta) {
  const k = crmChaveNota(nota);
  const rot = k === 'sem' ? (curta ? '?' : 'Sem nota') : k === '0' ? (curta ? '✕' : 'Desqualificado') : (curta ? k : 'Nota ' + k);
  return `<span class="crm-nt n${k} ${curta ? 'c' : ''}" title="${k === 'sem' ? 'Sem nota: falta alguma resposta' : k === '0' ? 'Desqualificado' : 'Nota ' + k}">${rot}</span>`;
}

function crmSetNotaF(k) {
  if (crmNotasF.has(k)) crmNotasF.delete(k); else crmNotasF.add(k);
  crmPagina = 1;
  renderCrm();
}

// Respostas do lead aberto: as em edição, ou as gravadas.
function crmQualDe(l) {
  if (crmQual && crmQual.leadId === Number(l.id)) return crmQual;
  return { leadId: Number(l.id), renda: crmRendaFmt(l.renda), regiao: l.regiao || '', nome: l.nome_situacao || '' };
}

function crmQualSet(campo, valor) {
  const l = crmLeadAtual();
  if (!l) return;
  crmQual = Object.assign({}, crmQualDe(l), { [campo]: valor });
  renderCrm();
}

async function crmQualSalvar() {
  const l = crmLeadAtual();
  if (!l || !crmQual) return;
  const renda = crmLerRenda(crmQual.renda);
  if (renda === undefined) { if (typeof showToast === 'function') showToast('⚠', 'Confira a renda. Exemplo: 4.200,00'); return; }
  const res = await crmExecutar('crm_qualificar', { lead_id: l.id, renda, regiao: crmQual.regiao || null, nome_situacao: crmQual.nome || null });
  if (!res) return;
  crmQual = null;
  if (res.descartado) crmDesc.carregado = false;
  if (typeof showToast === 'function') showToast('✓', res.descartado ? 'Desqualificado. O lead foi para Descartados.' : res.nota ? 'Qualificação salva: nota ' + res.nota + '.' : 'Qualificação salva.');
  renderCrm();
}

function crmQualHtml(l) {
  if (!crmDados.regra) return '';
  const q = crmQualDe(l);
  const renda = crmLerRenda(q.renda);
  const mudou = !!(crmQual && crmQual.leadId === Number(l.id));
  const nota = mudou ? (renda === undefined ? null : crmCalcularNota(renda, q.regiao, q.nome, crmDados.regra)) : l.nota;
  const etapa = crmEtapaDe(l) || {};
  const descarta = mudou && nota === 0 && etapa.tipo === 'andamento';
  const seg = (v, rot) => `<button type="button" class="${q.nome === v ? 'on' : ''}" onclick="crmQualSet('nome','${v}')">${rot}</button>`;
  return `<div class="crm-qual"><div class="crm-between"><div class="crm-cfg-t">Qualificação</div>${crmNotaHtml(nota)}</div>
    <div class="crm-g2"><div class="crm-fld"><label for="crm-q-renda">Renda familiar</label><input id="crm-q-renda" class="crm-in" inputmode="decimal" autocomplete="off" placeholder="R$ 0,00" value="${crmEsc(q.renda)}" oninput="crmQualSet('renda',this.value)"></div>
      <div class="crm-fld"><label for="crm-q-regiao">Onde quer morar</label><select id="crm-q-regiao" class="crm-in" onchange="crmQualSet('regiao',this.value)"><option value="">Não sei</option>${Object.entries(CRM_REGIOES).map(([k, v]) => `<option value="${k}" ${q.regiao === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="crm-fld"><label>Nome</label><div class="crm-seg">${seg('limpo', 'Limpo')}${seg('sujo', 'Sujo')}${seg('', 'Não sei')}</div></div>
      <div class="crm-fld"><label>Quem informou</label><div class="crm-qual-q">${crmEsc(mudou ? 'Equipe' : CRM_QUEM_INFORMOU[l.qualificado_por] || '—')}</div></div></div>
    ${mudou ? `<div class="crm-between"><span class="muted sm">${descarta ? 'Pela regra, este lead vai para Descartados.' : 'A nota acima já é a nova.'}</span><div class="crm-row"><button class="crm-btn sm" onclick="crmQual=null;renderCrm()">Cancelar</button><button class="crm-btn sm ${descarta ? 'red' : 'gold'}" onclick="crmQualSalvar()" ${crmSalvando ? 'disabled' : ''}>${descarta ? 'Salvar e descartar' : 'Salvar'}</button></div></div>` : ''}</div>`;
}

function crmSemAcento(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

// Aplica escopo (meu/equipe), busca e filtro de alerta. Retorna os leads
// do funil (andamento + ganho) ordenados por urgência.
function crmFiltrar(leads, opcoes, agora) {
  const etapas = opcoes.etapas || crmDados.etapas;
  const eu = Number(opcoes.eu || 0);
  const busca = crmSemAcento(opcoes.busca).trim();
  const digitos = String(opcoes.busca || '').replace(/\D+/g, '');
  const lista = [];
  for (const l of leads || []) {
    const etapa = crmEtapaDe(l, etapas);
    if (!etapa || etapa.ativa === false || etapa.tipo === 'perdido') continue;
    if (opcoes.escopo === 'meu' && Number(l.corretor_id) !== eu) continue;
    if (opcoes.corretores && !opcoes.corretores.has(Number(l.corretor_id))) continue;
    if (busca) {
      const alvo = crmSemAcento([l.nome, l.email, l.campanha, l.interesse].join(' '));
      const okTel = digitos.length >= 3 && String(l.telefone || '').includes(digitos);
      if (!alvo.includes(busca) && !okTel) continue;
    }
    if (opcoes.notas && opcoes.notas.size && !opcoes.notas.has(crmChaveNota(l.nota))) continue;
    const sit = crmSituacao(l, etapa, agora);
    if (opcoes.filtro === 'vencidos' && !(sit.vencido || sit.atrasada)) continue;
    if (opcoes.filtro === 'sem_acao' && !(etapa.tipo === 'andamento' && sit.semAcao)) continue;
    if (opcoes.filtro === 'hoje') {
      const q = crmQuando(l.proxima_acao_em, agora);
      if (!(l.proxima_acao && q.startsWith('hoje'))) continue;
    }
    lista.push({ lead: l, etapa, sit });
  }
  lista.sort((a, b) => b.sit.peso - a.sit.peso || Number(b.lead.id) - Number(a.lead.id));
  return lista;
}

function crmContadores(itens, agora) {
  const c = { ativos: 0, vencidos: 0, semAcao: 0, hoje: 0, valor: 0 };
  for (const it of itens) {
    if (it.etapa.tipo !== 'andamento') continue;
    c.ativos++;
    if (it.sit.vencido || it.sit.atrasada) c.vencidos++;
    if (it.sit.semAcao) c.semAcao++;
    if (it.lead.proxima_acao && crmQuando(it.lead.proxima_acao_em, agora).startsWith('hoje')) c.hoje++;
    c.valor += Number(it.lead.valor) || 0;
  }
  return c;
}

function crmMoedaCurta(v) {
  v = Number(v) || 0;
  if (v >= 1e6) return 'R$ ' + (v / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mi';
  if (v >= 1e3) return 'R$ ' + Math.round(v / 1e3).toLocaleString('pt-BR') + ' mil';
  return 'R$ ' + Math.round(v).toLocaleString('pt-BR');
}

function crmTelefoneFmt(t) {
  const d = String(t || '').replace(/\D+/g, '');
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 3)} ${d.slice(3, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return d;
}

function crmLinkWhats(t) {
  let d = String(t || '').replace(/\D+/g, '');
  if (!d) return '';
  if (d.length <= 11) d = '55' + d;
  return 'https://wa.me/' + d;
}

function crmIniciais(nome) {
  const p = String(nome || '').trim().split(/\s+/).filter(Boolean);
  return ((p[0] || '?')[0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

// Bolinha do lead: foto do WhatsApp quando houver, senão as iniciais (também se a foto não carregar).
function crmAvatarLead(l, cls) {
  const ini = crmEsc(crmIniciais(l && l.nome));
  const url = l && typeof l.wa_foto_url === 'string' && /^https:\/\//.test(l.wa_foto_url) ? l.wa_foto_url : '';
  if (!url) return `<span class="crm-av ${cls || ''}">${ini}</span>`;
  return `<span class="crm-av foto ${cls || ''}">${ini}<img src="${crmEsc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.parentNode.classList.remove('foto');this.remove()"></span>`;
}

function crmNomeCorretor(id) {
  const c = crmDados.corretores.find(u => Number(u.id) === Number(id));
  return c ? c.nome : 'Sem corretor';
}

function crmEtapasFunil() {
  return crmDados.etapas.filter(e => e.ativa !== false && e.tipo !== 'perdido').sort((a, b) => a.ordem - b.ordem);
}

function crmAgora() {
  return Date.now();
}

// ---------- carga ----------
function crmModuloVisivel(id = 'mod-crm') {
  const mod = crmEl(id);
  return !!(mod && !mod.classList.contains('hidden'));
}

function crmRenderTudo() {
  if (crmModuloVisivel('mod-crm')) renderCrm();
  if (crmModuloVisivel('mod-configuracoes')) renderConfiguracoes();
}

async function crmCarregar(opcoes = {}) {
  if (!crmPodeAcessar() || crmCarregando) return;
  crmCarregando = true;
  if (!opcoes.silencioso) { crmErro = ''; crmRenderTudo(); }
  try {
    const data = await crmInvocar('crm_carregar');
    crmDados = {
      agora: String(data.agora || ''),
      eu: data.eu || crmDadosVazios().eu,
      etapas: Array.isArray(data.etapas) ? data.etapas : [],
      motivos: Array.isArray(data.motivos) ? data.motivos : [],
      corretores: Array.isArray(data.corretores) ? data.corretores : [],
      leads: Array.isArray(data.leads) ? data.leads : [],
      regra: data.regra || null,
      naRoleta: new Set((Array.isArray(data.na_roleta) ? data.na_roleta : []).map(Number)),
      // Regras de "ao expirar" e roletas (só para quem configura; null antes do SQL).
      aoVencer: data.ao_vencer && Array.isArray(data.ao_vencer.roletas) ? data.ao_vencer : null
    };
    crmPodeConfigurar = !!crmDados.eu.config;
    crmAtualizarMenu();
    if (!crmVisao) {
      let salva = '';
      try { salva = localStorage.getItem('crm_visao') || ''; } catch (e) {}
      crmVisao = salva === 'lista' || salva === 'kanban' ? salva : (crmDados.eu.gestor ? 'lista' : 'kanban');
      crmEscopo = crmDados.eu.gestor ? 'equipe' : 'meu';
    }
    crmCarregado = true;
    crmCarregadoEm = Date.now();
    crmErro = '';
    if (!crmWa.status) crmWaAtualizar(false);
    crmChatIniciarTimer();
    if (crmAba === 'conversas') crmCarregarConversas(true);
  } catch (erro) {
    console.error('CRM: falha ao carregar.', erro);
    if (!opcoes.silencioso || !crmCarregado) crmErro = String(erro && erro.message || erro || 'Não foi possível carregar o CRM.');
  } finally {
    crmCarregando = false;
    crmRenderTudo();
  }
}

function crmAoAbrirModulo() {
  if (!crmPodeAcessar()) { renderCrm(); return; }
  if (!crmCarregado && !crmCarregando) { crmCarregar(); return; }
  renderCrm();
  if (crmCarregado && !crmCarregando && Date.now() - crmCarregadoEm > CRM_ATUALIZAR_APOS_MS) crmCarregar({ silencioso: true });
}

function configuracoesAoAbrirModulo() {
  if (!crmPodeAcessar() || !crmPodeConfigurar) { renderConfiguracoes(); return; }
  crmCfg = null;
  if (!crmCarregado && !crmCarregando) { crmCarregar(); return; }
  renderConfiguracoes();
}

async function crmExecutar(action, payload, opcoes = {}) {
  if (crmSalvando) return null;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ mensagem: 'Sem conexão com o Supabase. O CRM está em modo consulta.' })) return null;
  crmSalvando = true;
  crmRenderTudo();
  try {
    const data = await crmInvocar(action, payload);
    if (opcoes.fechar !== false) crmModal = null;
    if (opcoes.ok && typeof showToast === 'function') showToast('✓', opcoes.ok);
    crmSalvando = false;
    await crmCarregar({ silencioso: true });
    if (crmLead && opcoes.historico !== false) crmAbrirLead(crmLead.id, true);
    return data || {};
  } catch (erro) {
    crmSalvando = false;
    const msg = String(erro && erro.message || erro || 'Não foi possível salvar.');
    if (opcoes.erro) opcoes.erro(erro, msg);
    else if (typeof showToast === 'function') showToast('⚠', msg);
    crmRenderTudo();
    return null;
  }
}

// ---------- ações da tela ----------
function crmSetVisao(v) {
  crmVisao = v === 'lista' ? 'lista' : 'kanban';
  try { localStorage.setItem('crm_visao', crmVisao); } catch (e) {}
  crmSel = new Set();
  renderCrm();
}
function crmSetEscopo(v) { crmEscopo = v === 'meu' ? 'meu' : 'equipe'; crmResp = new Set(); crmRespPn = null; crmPagina = 1; crmSel = new Set(); renderCrm(); }
function crmRespAbrir() {
  crmRespPn = crmRespPn ? null : { sel: new Set(crmResp), busca: '' };
  renderCrm();
  const el = crmEl('crm-rsp-busca'); if (el) el.focus();
}
function crmRespFechar() { if (crmRespPn) { crmRespPn = null; renderCrm(); } }
function crmRespMarcar(id) {
  if (!crmRespPn) return;
  id = Number(id);
  if (crmRespPn.sel.has(id)) crmRespPn.sel.delete(id); else crmRespPn.sel.add(id);
  crmRespAtualizarPn();
}
function crmRespTodos(marcar) {
  if (!crmRespPn) return;
  const vis = crmRespVisiveis();
  vis.forEach(c => marcar ? crmRespPn.sel.add(Number(c.id)) : crmRespPn.sel.delete(Number(c.id)));
  crmRespAtualizarPn();
}
function crmRespBuscar(v) { if (!crmRespPn) return; crmRespPn.busca = String(v || ''); crmRespAtualizarPn(); }
function crmRespLimpar() { if (!crmRespPn) return; crmRespPn.sel = new Set(); crmRespAtualizarPn(); }
function crmRespAplicar() {
  if (!crmRespPn) return;
  crmResp = new Set(crmRespPn.sel);
  crmRespPn = null; crmPagina = 1; crmSel = new Set();
  renderCrm();
}
function crmRespTirar(id) { crmResp.delete(Number(id)); crmPagina = 1; crmSel = new Set(); renderCrm(); }
// Redesenha só a lista e o rodapé, para não perder o foco da busca.
function crmRespAtualizarPn() {
  const l = crmEl('crm-rsp-l'), f = crmEl('crm-rsp-f'), t = crmEl('crm-rsp-tudo');
  if (!l || !f) { renderCrm(); return; }
  l.innerHTML = crmRespListaHtml();
  f.innerHTML = crmRespRodapeHtml();
  if (t) { const vis = crmRespVisiveis(); const n = vis.filter(c => crmRespPn.sel.has(Number(c.id))).length; t.checked = vis.length > 0 && n === vis.length; t.indeterminate = n > 0 && n < vis.length; }
}

// Quem aparece em "Equipe": gerente vê a equipe dele; dono/diretor veem todos.
function crmCorretoresDaEquipe() {
  const lista = crmDados.corretores || [];
  const eu = lista.find(c => Number(c.id) === Number(crmDados.eu.id)) || {};
  const perfil = crmSemAcento(eu.perfil || '').toLowerCase();
  const gerente = /gerente|^ger$/.test(perfil);
  if (gerente && eu.equipe_id) return lista.filter(c => Number(c.equipe_id) === Number(eu.equipe_id));
  return lista;
}

let crmRespConta = new Map();
function crmRespPessoas() {
  return crmCorretoresDaEquipe().filter(c => crmRespConta.get(Number(c.id)) || crmResp.has(Number(c.id)) || String(c.status || 'Ativo').toLowerCase().startsWith('ativ'))
    .sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
}
function crmRespVisiveis() {
  const termo = crmSemAcento(crmRespPn ? crmRespPn.busca : '').toLowerCase().trim();
  return crmRespPessoas().filter(c => !termo || crmSemAcento(c.nome || '').toLowerCase().includes(termo));
}
function crmRespListaHtml() {
  const vis = crmRespVisiveis();
  if (!vis.length) return '<div class="crm-rsp-vz">Nenhum colaborador encontrado.</div>';
  return vis.map(c => { const on = crmRespPn.sel.has(Number(c.id)); const n = crmRespConta.get(Number(c.id)) || 0;
    return `<label class="crm-rsp-it ${on ? 'on' : ''}"><input type="checkbox" ${on ? 'checked' : ''} onchange="crmRespMarcar(${Number(c.id)})"><span class="crm-rsp-nm">${crmEsc(c.nome || '')}</span><b>${n}</b></label>`; }).join('');
}
function crmRespRodapeHtml() {
  return `<span>${crmRespPn.sel.size} de ${crmRespPessoas().length} selecionados</span><span class="crm-row"><button type="button" class="crm-rsp-lp" onclick="crmRespLimpar()">Limpar</button><button type="button" class="crm-btn gold sm" onclick="crmRespAplicar()">Aplicar</button></span>`;
}
function crmRespHtml(todosItens) {
  crmRespConta = new Map();
  todosItens.forEach(it => crmRespConta.set(Number(it.lead.corretor_id), (crmRespConta.get(Number(it.lead.corretor_id)) || 0) + 1));
  const todos = crmDados.corretores || [];
  const escolhidos = [...crmResp].map(id => todos.find(c => Number(c.id) === id) || { id, nome: 'Corretor ' + id });
  const rot = !escolhidos.length ? 'Selecionar colaboradores' : escolhidos.length === 1 ? String(escolhidos[0].nome || '') : escolhidos.length + ' colaboradores';
  let pn = '';
  if (crmRespPn) {
    const vis = crmRespVisiveis(); const n = vis.filter(c => crmRespPn.sel.has(Number(c.id))).length;
    pn = `<div class="crm-rsp-bg" onclick="crmRespFechar()"></div><div class="crm-rsp-pn">
      <div class="crm-rsp-h"><input type="checkbox" id="crm-rsp-tudo" title="Marcar todos" ${vis.length && n === vis.length ? 'checked' : ''} onchange="crmRespTodos(this.checked)"><input id="crm-rsp-busca" class="crm-rsp-q" placeholder="Buscar colaborador" value="${crmEsc(crmRespPn.busca)}" oninput="crmRespBuscar(this.value)"><button type="button" class="crm-rsp-x" onclick="crmRespFechar()" title="Fechar">✕</button></div>
      <div class="crm-rsp-l" id="crm-rsp-l">${crmRespListaHtml()}</div>
      <div class="crm-rsp-f" id="crm-rsp-f">${crmRespRodapeHtml()}</div></div>`;
  }
  return `<div class="crm-rsp"><button type="button" class="crm-rsp-bt ${crmResp.size ? 'on' : ''}" onclick="crmRespAbrir()">${crmIcone('users')}<span>${crmEsc(rot)}</span><i class="crm-rsp-car"></i></button>${pn}</div>`;
}
function crmSetFiltro(v) { crmFiltro = crmFiltro === v ? '' : v; crmPagina = 1; renderCrm(); }
function crmSetAba(v) {
  crmAba = v === 'descartados' || v === 'conversas' ? v : 'leads';
  if (crmAba === 'descartados' && !crmDesc.carregado) crmCarregarDescartados(1);
  if (crmAba === 'conversas') crmCarregarConversas(crmConv.carregado);
  renderCrm();
}
function crmSetEtapaCel(i) { crmEtapaCel = i; renderCrm(); }
function crmMaisColuna(id) { crmLimiteCol[id] = (crmLimiteCol[id] || CRM_POR_COLUNA) + CRM_POR_COLUNA; renderCrm(); }
function crmSetPagina(p) { crmPagina = p; renderCrm(); }

let crmBuscaTimer = null;
function crmSetBusca(v) {
  crmBusca = String(v || '');
  clearTimeout(crmBuscaTimer);
  crmBuscaTimer = setTimeout(() => {
    crmPagina = 1;
    renderCrm();
    const el = crmEl('crm-busca');
    if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
  }, 200);
}

function crmToggleSel(id, ev) {
  if (ev) ev.stopPropagation();
  id = Number(id);
  if (crmSel.has(id)) crmSel.delete(id); else crmSel.add(id);
  renderCrm();
}

function crmToggleSelTodos(ids) {
  const todos = ids.every(id => crmSel.has(id));
  ids.forEach(id => { if (todos) crmSel.delete(id); else crmSel.add(id); });
  renderCrm();
}

function crmDescPayload(extra) {
  return Object.assign({ de: crmDescF.de || undefined, ate: crmDescF.ate || undefined, motivo_id: crmDescF.motivo || undefined, origem: crmDescF.origem || undefined, busca: crmDescF.busca.trim() || undefined }, extra || {});
}
function crmDescFiltrando() { return !!(crmDescF.de || crmDescF.ate || crmDescF.motivo || crmDescF.origem || crmDescF.busca.trim()); }
// Termo de busca: nome/e-mail sem acento ou só os dígitos do telefone (sem o 55).
function crmTermoLocal(v) {
  const t = String(v || '').trim();
  let d = t.replace(/\D+/g, '');
  if (d.length >= 12 && d.startsWith('55')) d = d.slice(2);
  const soNumero = d.length >= 3 && !/[a-zA-ZÀ-ÿ]/.test(t);
  return { nome: soNumero ? '' : crmSemAcento(t), digitos: soNumero ? d : '' };
}
function crmBateTermo(l, termo) {
  if (termo.digitos) return String(l.telefone || '').replace(/\D+/g, '').includes(termo.digitos);
  if (termo.nome) return crmSemAcento([l.nome, l.email].join(' ')).includes(termo.nome);
  return true;
}
let crmDescBuscaTimer = null;
function crmDescSetBusca(v) {
  crmDescF.busca = String(v || '');
  clearTimeout(crmDescBuscaTimer);
  crmDescBuscaTimer = setTimeout(() => crmCarregarDescartados(1), 350);
}
function crmDescSetF(campo, valor) {
  crmDescF[campo] = campo === 'motivo' ? Number(valor) || 0 : String(valor || '');
  crmCarregarDescartados(1);
}
function crmDescLimparF() { crmDescF = { de: '', ate: '', motivo: 0, origem: '', busca: '' }; crmCarregarDescartados(1); }

// ---------- Busca geral (todos os leads: funil, vendas e descartados) ----------
let crmBGTimer = null;
function crmBGLocal(termo) {
  const vistos = new Set(), res = [];
  for (const l of [...crmDados.leads, ...crmDesc.leads]) {
    if (vistos.has(Number(l.id)) || !crmBateTermo(l, termo)) continue;
    vistos.add(Number(l.id)); res.push(l);
  }
  return res.sort((a, b) => String(b.atualizado_em || '').localeCompare(String(a.atualizado_em || ''))).slice(0, 30);
}
function crmBGSet(v) {
  crmBG.termo = String(v || '');
  crmBG.aberto = true;
  clearTimeout(crmBGTimer);
  const termo = crmTermoLocal(crmBG.termo);
  if (termo.nome.length < 2 && termo.digitos.length < 3) { crmBG.res = []; crmBG.carregando = false; crmBGAtualizarPn(); return; }
  crmBG.carregando = true; crmBGAtualizarPn();
  const seq = ++crmBG.seq;
  crmBGTimer = setTimeout(async () => {
    let res, local = false;
    try { res = (await crmInvocar('crm_buscar', { termo: crmBG.termo.trim() })).leads || []; }
    catch (e) { res = crmBGLocal(termo); local = true; }
    if (seq !== crmBG.seq) return;
    crmBG.res = res; crmBG.local = local; crmBG.carregando = false;
    crmBGAtualizarPn();
  }, 300);
}
function crmBGFechar() { if (!crmBG.aberto) return; crmBG.aberto = false; crmBGAtualizarPn(); }
function crmBGAbrir(id) {
  crmBG.aberto = false;
  crmBGAtualizarPn();
  crmAbrirLead(id);
}
function crmBGListaHtml() {
  if (!crmBG.aberto) return '';
  const termo = crmTermoLocal(crmBG.termo);
  if (termo.nome.length < 2 && termo.digitos.length < 3) return crmBG.termo.trim() ? '<div class="crm-bg-msg">Digite pelo menos 2 letras ou 3 números.</div>' : '';
  if (crmBG.carregando && !crmBG.res.length) return '<div class="crm-bg-msg">Buscando…</div>';
  if (!crmBG.res.length) return '<div class="crm-bg-msg">Nenhum lead encontrado.</div>';
  const itens = crmBG.res.map(l => {
    const et = crmEtapaDe(l, crmDados.etapas);
    const tag = !et ? '' : et.tipo === 'perdido' ? '<span class="crm-bg-tag des">Descartado</span>' : et.tipo === 'ganho' ? `<span class="crm-bg-tag gan">${crmEsc(et.nome)}</span>` : `<span class="crm-bg-tag">${crmEsc(et.nome)}</span>`;
    return `<button type="button" class="crm-bg-it" onmousedown="event.preventDefault()" onclick="crmBGAbrir(${Number(l.id)})">${crmAvatarLead(l)}<span class="crm-bg-tx"><b>${crmEsc(l.nome)}</b><small>${crmEsc([crmTelefoneFmt(l.telefone) || l.email || '', crmNomeCorretor(l.corretor_id)].filter(Boolean).join(' · '))}</small></span>${tag}</button>`;
  }).join('');
  return `<div class="crm-bg-l">${itens}</div>${crmBG.local ? '<div class="crm-bg-msg sm">Mostrando só os leads já carregados na tela.</div>' : ''}`;
}
function crmBGAtualizarPn() {
  const pn = crmEl('crm-bg-pn');
  if (!pn) return;
  const html = crmBGListaHtml();
  pn.innerHTML = html;
  pn.classList.toggle('on', !!html);
}
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('mousedown', e => { if (crmBG.aberto && !(e.target.closest && e.target.closest('.crm-bg'))) crmBGFechar(); });
}
function crmDataBR(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d)) return '';
  return d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}
// Excel com todos os descartados do filtro (até 5 mil), uma aba com a lista e outra com o resumo por motivo e origem.
async function crmExportarDescartados() {
  if (crmDescExportando) return;
  if (typeof XLSX === 'undefined') { if (typeof showToast === 'function') showToast('⚠', 'Excel indisponível. Recarregue a página.'); return; }
  crmDescExportando = true; renderCrm();
  try {
    const data = await crmInvocar('crm_descartados', crmDescPayload({ exportar: true }));
    const leads = data.leads || [];
    if (!leads.length) { if (typeof showToast === 'function') showToast('⚠', 'Nenhum lead descartado com esses filtros.'); return; }
    const motivo = id => (crmDados.motivos.find(m => Number(m.id) === Number(id)) || {}).nome || 'Sem motivo';
    const cab = ['Lead', 'Telefone', 'E-mail', 'Origem', 'Campanha', 'Motivo do descarte', 'Corretor', 'Entrou em', 'Descartado em'];
    const linhas = leads.map(l => [l.nome || '', crmTelefoneFmt(l.telefone) || '', l.email || '', l.origem || '', l.campanha || '', motivo(l.motivo_perda_id), crmNomeCorretor(l.corretor_id), crmDataBR(l.criado_em), crmDataBR(l.etapa_desde)]);
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([cab, ...linhas]);
    ws['!cols'] = [28, 18, 28, 14, 22, 26, 22, 17, 17].map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, 'Descartados');
    const conta = (f) => { const m = new Map(); leads.forEach(l => { const k = f(l); m.set(k, (m.get(k) || 0) + 1); }); return [...m.entries()].sort((a, b) => b[1] - a[1]); };
    const pct = n => String(Math.round(n * 1000 / leads.length) / 10).replace('.', ',') + '%';
    const filtros = [crmDescF.de || crmDescF.ate ? 'Período: ' + (crmDescF.de ? crmDescF.de.split('-').reverse().join('/') : 'início') + ' a ' + (crmDescF.ate ? crmDescF.ate.split('-').reverse().join('/') : 'hoje') : 'Período: todos',
      'Motivo: ' + (crmDescF.motivo ? motivo(crmDescF.motivo) : 'todos'), 'Origem: ' + (crmDescF.origem || 'todas'), ...(crmDescF.busca.trim() ? ['Busca: ' + crmDescF.busca.trim()] : [])];
    const resumo = [['Relatório de descartados'], ...filtros.map(f => [f]), ['Total', leads.length], [],
      ['Por motivo', 'Leads', '%'], ...conta(l => motivo(l.motivo_perda_id)).map(([k, n]) => [k, n, pct(n)]), [],
      ['Por origem', 'Leads', '%'], ...conta(l => l.origem || 'Sem origem').map(([k, n]) => [k, n, pct(n)])];
    const wr = XLSX.utils.aoa_to_sheet(resumo);
    wr['!cols'] = [{ wch: 32 }, { wch: 10 }, { wch: 8 }];
    XLSX.utils.book_append_sheet(wb, wr, 'Resumo');
    const hoje = new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }).split('/').reverse().join('-');
    XLSX.writeFile(wb, 'crm-descartados-' + hoje + '.xlsx');
    if (data.total > leads.length && typeof showToast === 'function') showToast('⚠', 'O Excel saiu com os ' + leads.length + ' mais recentes. Use um período menor para ver todos.');
  } catch (erro) {
    if (typeof showToast === 'function') showToast('⚠', String(erro && erro.message || erro));
  } finally {
    crmDescExportando = false; renderCrm();
  }
}

async function crmCarregarDescartados(pagina) {
  crmDesc.carregando = true;
  renderCrm();
  try {
    const data = await crmInvocar('crm_descartados', crmDescPayload({ pagina }));
    crmDesc = { leads: data.leads || [], total: data.total || 0, pagina: data.pagina || pagina, carregando: false, carregado: true };
  } catch (erro) {
    crmDesc.carregando = false;
    if (typeof showToast === 'function') showToast('⚠', String(erro && erro.message || erro));
  }
  renderCrm();
}

async function crmAbrirLead(id, silencioso) {
  id = Number(id);
  const lead = crmDados.leads.find(l => Number(l.id) === id) || crmDesc.leads.find(l => Number(l.id) === id) || crmBG.res.find(l => Number(l.id) === id);
  const mesmo = silencioso && crmLead && crmLead.id === id;
  if (!mesmo) crmConversaToda = false;
  crmLead = { id, eventos: mesmo ? crmLead.eventos : [], mensagens: mesmo ? crmLead.mensagens : [], carregando: true, lead: lead || (crmLead && crmLead.lead) };
  renderCrm();
  try {
    const data = await crmInvocar('crm_historico', { lead_id: id });
    if (!crmLead || crmLead.id !== id) return;
    crmLead = { id, eventos: data.eventos || [], mensagens: Array.isArray(data.mensagens) ? data.mensagens : [], carregando: false, lead: data.lead || lead };
    if (data.lead) for (const l of [crmDados.leads.find(x => Number(x.id) === id), ...crmConv.lista.filter(c => Number(c.lead_id) === id)]) if (l) { l.wa_foto_url = data.lead.wa_foto_url; l.wa_foto_em = data.lead.wa_foto_em; }
    if (!mesmo) crmChatRolar = true;
  } catch (erro) {
    if (crmLead && crmLead.id === id) crmLead.carregando = false;
    if (typeof showToast === 'function') showToast('⚠', String(erro && erro.message || erro));
  }
  renderCrm();
  crmImportarConversa(id);
}

function crmFecharLead() { crmLead = null; crmQual = null; renderCrm(); }
function crmFecharModal() { crmModal = null; crmWaPararTimer(); crmRenderTudo(); }

// ---------- WhatsApp (Evolution API) ----------
async function crmWaAtualizar(comQr) {
  try {
    const data = await crmInvocar('crm_wa_status', { qr: !!comQr });
    const antes = crmWa.status;
    crmWa = { status: data.status || 'desconectado', numero: data.numero || null, qr: data.qr || (comQr ? crmWa.qr : null), carregando: false, erro: '' };
    if (antes && antes !== 'conectado' && crmWa.status === 'conectado') {
      crmWaPararTimer();
      if (typeof showToast === 'function') showToast('✓', 'WhatsApp conectado. As conversas com seus leads vão aparecer no CRM.');
    }
  } catch (erro) {
    crmWa = Object.assign({}, crmWa, { status: crmWa.status || 'desconectado', carregando: false, erro: String(erro && erro.message || erro) });
  }
  renderCrm();
}

function crmWaPararTimer() { if (crmWaTimer) { clearInterval(crmWaTimer); crmWaTimer = null; } }

function crmWaAbrir() {
  crmModal = { tipo: 'wa' };
  renderCrm();
  if (crmWa.status !== 'conectado') {
    crmWaAtualizar(true);
    crmWaPararTimer();
    // Enquanto a janela está aberta, confere a cada 4s se o QR foi lido.
    crmWaTimer = setInterval(() => {
      if (!crmModal || crmModal.tipo !== 'wa' || crmWa.status === 'conectado') { crmWaPararTimer(); return; }
      crmWaAtualizar(true);
    }, 4000);
  }
}

async function crmWaConectar() {
  crmWa = Object.assign({}, crmWa, { carregando: true, erro: '', qr: null });
  renderCrm();
  try {
    const data = await crmInvocar('crm_wa_conectar', {});
    crmWa = { status: data.status || 'conectando', numero: null, qr: data.qr || null, carregando: false, erro: '' };
  } catch (erro) {
    crmWa = Object.assign({}, crmWa, { carregando: false, erro: String(erro && erro.message || erro) });
  }
  renderCrm();
  crmWaAbrir();
}

async function crmWaDesconectar() {
  if (typeof window !== 'undefined' && typeof window.confirm === 'function' && !window.confirm('Desconectar o WhatsApp do CRM? As conversas já gravadas continuam no CRM.')) return;
  crmWa = Object.assign({}, crmWa, { carregando: true });
  renderCrm();
  try {
    await crmInvocar('crm_wa_desconectar', {});
    crmWa = { status: 'desconectado', numero: null, qr: null, carregando: false, erro: '' };
    if (typeof showToast === 'function') showToast('✓', 'WhatsApp desconectado.');
  } catch (erro) {
    crmWa = Object.assign({}, crmWa, { carregando: false, erro: String(erro && erro.message || erro) });
  }
  renderCrm();
}

function crmWaNumeroFmt(n) {
  const d = String(n || '').replace(/\D+/g, '');
  const l = d.startsWith('55') && d.length >= 12 ? d.slice(2) : d;
  return typeof crmTelefoneFmt === 'function' ? crmTelefoneFmt(l) : l;
}

function crmWaModalHtml() {
  const w = crmWa;
  let corpo;
  if (w.status === 'conectado') {
    corpo = `<div class="crm-wa-ok">${crmIcone('wa')}<div><b>WhatsApp conectado</b><div class="muted sm">${crmEsc(crmWaNumeroFmt(w.numero) || 'Número conectado')}</div></div></div>
      <div class="muted sm">Agora você conversa com os seus leads por aqui: abra o lead ou a aba <b>Conversas</b>. O que você mandar pelo CRM sai do seu WhatsApp, e o que você conversar pelo celular também aparece no CRM. Conversas com quem não é lead não são gravadas.</div>
      <div class="crm-row end"><button type="button" class="crm-btn red" onclick="crmWaDesconectar()" ${w.carregando ? 'disabled' : ''}>Desconectar</button><button type="button" class="crm-btn gold" onclick="crmFecharModal()">Fechar</button></div>`;
  } else if (w.status === 'conectando' || w.qr) {
    corpo = `<div class="crm-wa-qr">${w.qr ? `<img src="${crmEsc(w.qr)}" alt="QR Code do WhatsApp">` : '<div class="muted">Gerando o QR Code…</div>'}</div>
      <ol class="crm-wa-passos"><li>Abra o WhatsApp no seu celular.</li><li>Toque em <b>Mais opções</b> ou <b>Configurações</b> e depois em <b>Dispositivos conectados</b>.</li><li>Toque em <b>Conectar dispositivo</b> e aponte a câmera para este QR Code.</li></ol>
      <div class="muted sm">O QR Code se renova sozinho. Quando o celular ler o código, esta tela mostra que o WhatsApp está conectado.</div>
      <div class="crm-row end"><button type="button" class="crm-btn" onclick="crmWaConectar()" ${w.carregando ? 'disabled' : ''}>Gerar outro QR Code</button><button type="button" class="crm-btn" onclick="crmFecharModal()">Fechar</button></div>`;
  } else {
    corpo = `<div class="muted">Conecte o seu WhatsApp ao CRM para que as conversas com os seus leads fiquem gravadas no histórico de cada lead. O seu celular continua funcionando normalmente.</div>
      <div class="crm-row end"><button type="button" class="crm-btn" onclick="crmFecharModal()">Agora não</button><button type="button" class="crm-btn gold" onclick="crmWaConectar()" ${w.carregando ? 'disabled' : ''}>${w.carregando ? 'Preparando…' : 'Conectar meu WhatsApp'}</button></div>`;
  }
  const erro = w.erro ? `<div class="crm-aviso">${crmIcone('alert')}<div>${crmEsc(w.erro)}</div></div>` : '';
  return crmModalBase('WhatsApp no CRM', 'Conexão', `<div class="crm-form">${erro}${corpo}</div>`, 460);
}

// ---------- Conversa do WhatsApp dentro do CRM ----------
// Mesma conversa do celular do corretor: o que ele manda por aqui sai pelo
// WhatsApp dele, e o que ele manda/recebe no celular aparece aqui.
let crmConv = { lista: [], carregando: false, carregado: false, sel: 0, msgs: [], msgsCarregando: false, busca: '', etapa: 0, atualizadoEm: 0 };
let crmMsg = { leadId: 0, texto: '' };
let crmEnviandoMsg = false;
let crmImportados = new Set();
let crmChatTimer = null;
let crmChatRolar = false;

const CRM_MSG_ROTULO = { imagem: '📷 Foto', documento: '📄 Documento', audio: '🎤 Áudio', video: '🎬 Vídeo', figurinha: 'Figurinha', outro: 'Mensagem' };

function crmMsgPrevia(c) {
  const base = c.texto || CRM_MSG_ROTULO[c.tipo] || 'Mensagem';
  return (c.de_mim ? 'Você: ' : '') + base;
}

function crmChatPodeEnviar(lead) {
  return !!(lead && Number(lead.corretor_id) === Number(crmDados.eu.id) && crmWa.status === 'conectado' && lead.telefone);
}

// Tiques como no WhatsApp: 1 = enviada, 2 = entregue, 2 azuis = lida.
function crmTiqueHtml(status) {
  const um = '<path d="M2 8.5l3.2 3.2L13 4"/>';
  const dois = '<path d="M1 8.5l3.2 3.2L12 4"/><path d="M7.8 11.7L15.5 4"/>';
  const t = { pendente: ['crm-tq', '<circle cx="8" cy="8" r="5.5"/><path d="M8 5v3.2l2 1.2"/>', 'Enviando'], enviada: ['crm-tq', um, 'Enviada'], entregue: ['crm-tq', dois, 'Entregue'], lida: ['crm-tq lida', dois, 'Lida'], erro: ['crm-tq erro', '<circle cx="8" cy="8" r="6"/><path d="M8 5v3.5M8 11h.01"/>', 'Não enviada'] }[status || 'enviada'] || ['crm-tq', um, 'Enviada'];
  return `<svg class="${t[0]}" viewBox="0 0 16 16" aria-label="${t[2]}"><title>${t[2]}</title>${t[1]}</svg>`;
}

function crmChatBolhasHtml(msgs, agora, todas) {
  if (!msgs.length) return '';
  const LIMITE = 60;
  const lista = todas ? msgs : msgs.slice(-LIMITE);
  const mais = msgs.length > LIMITE && !todas ? `<button class="crm-it-more" onclick="crmConversaToda=true;renderCrm()">Ver mensagens anteriores (${msgs.length - LIMITE})</button>` : '';
  let dia = '';
  const bolhas = lista.map(m => {
    const d = new Date(m.enviado_em);
    const chave = Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR');
    const sep = chave && chave !== dia ? `<div class="crm-msg-dia">${crmEsc(chave === new Date(agora).toLocaleDateString('pt-BR') ? 'Hoje' : chave)}</div>` : '';
    if (chave) dia = chave;
    const extra = m.tipo !== 'texto' ? `<span class="crm-msg-tipo">${crmEsc(CRM_MSG_ROTULO[m.tipo] || 'Mensagem')}${m.arquivo_nome ? ' · ' + crmEsc(m.arquivo_nome) : ''}</span>` : '';
    const texto = m.texto ? `<span class="crm-msg-tx">${crmEsc(m.texto)}</span>` : '';
    const hora = Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    return `${sep}<div class="crm-msg ${m.de_mim ? 'eu' : ''}">${extra}${texto}<small>${crmEsc(hora)}${m.de_mim ? crmTiqueHtml(m.status) : ''}</small></div>`;
  }).join('');
  return mais + bolhas;
}

// Caixa da conversa + campo de enviar. Usada no lead aberto e na aba Conversas.
function crmChatHtml(lead, msgs, agora, carregando) {
  if (!lead) return '';
  const meu = Number(lead.corretor_id) === Number(crmDados.eu.id);
  const bolhas = crmChatBolhasHtml(msgs, agora, crmConversaToda);
  const vazio = carregando ? '<div class="crm-chat-vazio">Carregando conversa…</div>'
    : `<div class="crm-chat-vazio">${crmIcone('wa')}<div>${crmWa.status === 'conectado' && meu ? 'Nenhuma mensagem com esse lead ainda.<br>Escreva abaixo ou converse pelo celular: tudo aparece aqui.' : 'Nenhuma mensagem gravada com esse lead.'}</div></div>`;
  let rodape;
  if (!lead.telefone) rodape = '<div class="crm-chat-aviso">Cadastre o telefone do lead para conversar pelo WhatsApp.</div>';
  else if (!meu) rodape = `<div class="crm-chat-aviso">Conversa pelo WhatsApp de ${crmEsc(crmNomeCorretor(lead.corretor_id))}. Só o corretor do lead envia mensagens.</div>`;
  else if (crmWa.status !== 'conectado') rodape = `<div class="crm-chat-aviso">Conecte o seu WhatsApp para conversar com o lead por aqui. <button class="crm-btn gold sm" onclick="crmWaAbrir()">${crmIcone('wa')}Conectar WhatsApp</button></div>`;
  else {
    const rascunho = crmMsg.leadId === Number(lead.id) ? crmMsg.texto : '';
    rodape = `<div class="crm-chat-in"><textarea id="crm-msg-in" class="crm-in" rows="1" maxlength="4000" placeholder="Escreva uma mensagem" oninput="crmMsgDigitar(this,${Number(lead.id)})" onkeydown="crmMsgTecla(event,${Number(lead.id)})">${crmEsc(rascunho)}</textarea><button id="crm-msg-bt" class="crm-btn gold" onclick="crmEnviarMsg(${Number(lead.id)})" ${crmEnviandoMsg || !rascunho.trim() ? 'disabled' : ''} title="Enviar (Enter)">${crmEnviandoMsg ? '…' : crmIcone('send')}</button></div>`;
  }
  return `<div class="crm-chat"><div id="crm-chat-box" class="crm-chat-box">${bolhas || vazio}</div>${rodape}</div>`;
}

function crmMsgDigitar(el, leadId) {
  crmMsg = { leadId: Number(leadId), texto: el.value };
  crmMsgAjustar();
}

function crmMsgAjustar() {
  const el = crmEl('crm-msg-in');
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = Math.min(160, Math.max(40, el.scrollHeight)) + 'px';
  const bt = crmEl('crm-msg-bt');
  if (bt) bt.disabled = crmEnviandoMsg || !el.value.trim();
}

function crmMsgTecla(ev, leadId) {
  if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
    ev.preventDefault();
    crmEnviarMsg(leadId);
  }
}

function crmAplicarMensagens(leadId, msgs) {
  leadId = Number(leadId);
  if (crmLead && crmLead.id === leadId) crmLead.mensagens = msgs;
  if (crmConv.sel === leadId) crmConv.msgs = msgs;
}

async function crmEnviarMsg(leadId) {
  leadId = Number(leadId);
  const texto = crmMsg.leadId === leadId ? crmMsg.texto.trim() : '';
  if (!texto || crmEnviandoMsg) return;
  crmEnviandoMsg = true;
  renderCrm();
  try {
    const data = await crmInvocar('crm_wa_enviar', { lead_id: leadId, texto });
    crmMsg = { leadId, texto: '' };
    if (Array.isArray(data.mensagens)) crmAplicarMensagens(leadId, data.mensagens);
    crmChatRolar = true;
    crmConv.atualizadoEm = 0;
  } catch (erro) {
    if (typeof showToast === 'function') showToast('⚠', String(erro && erro.message || erro));
  }
  crmEnviandoMsg = false;
  renderCrm();
  const el = crmEl('crm-msg-in');
  if (el) el.focus();
}

// Traz a conversa que já estava no celular (uma vez por lead a cada sessão).
async function crmImportarConversa(leadId) {
  leadId = Number(leadId);
  const lead = crmDados.leads.find(l => Number(l.id) === leadId) || (crmLead && crmLead.lead);
  if (crmImportados.has(leadId) || !crmChatPodeEnviar(lead)) return;
  crmImportados.add(leadId);
  try {
    const data = await crmInvocar('crm_wa_importar', { lead_id: leadId });
    if (data && data.novas && Array.isArray(data.mensagens)) {
      crmAplicarMensagens(leadId, data.mensagens);
      crmChatRolar = true;
      crmConv.atualizadoEm = 0;
      renderCrm();
    }
  } catch (erro) { /* silencioso: o histórico antigo é só um extra */ }
}

function crmFocarChat() {
  const el = crmEl('crm-msg-in');
  if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); el.focus(); }
}

// ---------- aba Conversas ----------
async function crmCarregarConversas(silencioso) {
  if (crmConv.carregando) return;
  crmConv.carregando = true;
  if (!silencioso) renderCrm();
  try {
    const data = await crmInvocar('crm_wa_conversas', {});
    const nova = data.conversas || [];
    const mudou = JSON.stringify(nova.map(c => [c.lead_id, c.total, c.enviado_em])) !== JSON.stringify(crmConv.lista.map(c => [c.lead_id, c.total, c.enviado_em]));
    crmConv.lista = nova;
    crmConv.carregado = true;
    crmConv.atualizadoEm = Date.now();
    crmConv.carregando = false;
    if (!silencioso || mudou) renderCrm();
  } catch (erro) {
    crmConv.carregando = false;
    if (!silencioso && typeof showToast === 'function') showToast('⚠', String(erro && erro.message || erro));
    if (!silencioso) renderCrm();
  }
}

async function crmAbrirConversa(leadId) {
  leadId = Number(leadId);
  crmConv.sel = leadId;
  crmConv.msgs = [];
  crmConv.msgsCarregando = true;
  crmConversaToda = false;
  renderCrm();
  try {
    const data = await crmInvocar('crm_wa_mensagens', { lead_id: leadId });
    if (crmConv.sel !== leadId) return;
    crmConv.msgs = data.mensagens || [];
    crmChatRolar = true;
  } catch (erro) {
    if (typeof showToast === 'function') showToast('⚠', String(erro && erro.message || erro));
  }
  crmConv.msgsCarregando = false;
  renderCrm();
  crmImportarConversa(leadId);
}

function crmConvBuscar(v) {
  crmConv.busca = String(v || '');
  renderCrm();
  const el = crmEl('crm-conv-busca');
  if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
}

// Etapa atual da conversa: a do lead já carregado no funil (pode ter mudado) ou a que veio com a conversa.
function crmConvEtapaId(c) {
  const l = crmDados.leads.find(x => Number(x.id) === Number(c.lead_id));
  return Number(l ? l.etapa_id : c.etapa_id) || 0;
}
function crmConvSetEtapa(v) { crmConv.etapa = Number(v) || 0; renderCrm(); }

function crmConvEtapaHtml() {
  const conta = new Map();
  crmConv.lista.forEach(c => { const e = crmConvEtapaId(c); conta.set(e, (conta.get(e) || 0) + 1); });
  const etapas = crmDados.etapas.filter(e => conta.get(Number(e.id)) || (e.ativa !== false && e.tipo !== 'perdido') || Number(e.id) === crmConv.etapa)
    .sort((a, b) => (a.tipo === 'perdido') - (b.tipo === 'perdido') || a.ordem - b.ordem);
  const atual = etapas.find(e => Number(e.id) === crmConv.etapa);
  const opc = (id, nome, n) => `<option value="${id}" ${crmConv.etapa === Number(id) ? 'selected' : ''}>${crmEsc(nome)} (${n})</option>`;
  return `<label class="crm-etp-sel crm-cl-etapa" style="--c:${crmEsc(atual ? atual.cor : 'var(--tm)')}" title="Filtrar conversas pela etapa do funil"><span class="crm-etp-dot"></span><span class="crm-cl-etapa-t">Etapa</span>
    <select onchange="crmConvSetEtapa(this.value)">${opc(0, 'Todas as etapas', crmConv.lista.length)}${etapas.map(e => opc(e.id, e.nome, conta.get(Number(e.id)) || 0)).join('')}</select></label>`;
}

function crmConversasHtml(agora) {
  const termo = crmSemAcento(crmConv.busca).toLowerCase();
  const digitos = crmConv.busca.replace(/\D+/g, '');
  if (crmConv.etapa && !crmDados.etapas.some(e => Number(e.id) === crmConv.etapa)) crmConv.etapa = 0;
  const lista = crmConv.lista.filter(c => (!crmConv.etapa || crmConvEtapaId(c) === crmConv.etapa)
    && (!termo || crmSemAcento(c.nome || '').toLowerCase().includes(termo) || (digitos && String(c.telefone || '').includes(digitos))));
  const itens = lista.map(c => {
    const et = crmDados.etapas.find(e => Number(e.id) === crmConvEtapaId(c));
    return `<button class="crm-ci ${crmConv.sel === Number(c.lead_id) ? 'on' : ''}" onclick="crmAbrirConversa(${Number(c.lead_id)})">
      ${crmAvatarLead(c)}
      <span class="crm-ci-t"><span class="crm-between"><b>${crmEsc(c.nome || 'Lead')}</b><small>${crmEsc(crmQuando(c.enviado_em, agora))}</small></span>
      <span class="crm-between"><span class="crm-ci-p">${crmEsc(crmMsgPrevia(c))}</span>${!c.de_mim ? '<i class="crm-ci-dot" title="Cliente esperando resposta"></i>' : ''}</span>
      ${et && !crmConv.etapa ? `<span class="crm-ci-et" style="--c:${crmEsc(et.cor)}"><i></i>${crmEsc(et.nome)}</span>` : ''}</span></button>`;
  }).join('');
  const vazioLista = crmConv.carregando && !crmConv.carregado ? '<div class="crm-chat-vazio">Carregando conversas…</div>'
    : crmConv.lista.length ? `<div class="crm-chat-vazio">Nenhuma conversa ${crmConv.etapa ? 'nesta etapa' : 'encontrada'}.</div>`
    : `<div class="crm-chat-vazio">${crmIcone('wa')}<div>As conversas com os seus leads aparecem aqui.<br>${crmWa.status === 'conectado' ? 'Abra um lead e mande a primeira mensagem, ou converse pelo celular.' : 'Conecte o seu WhatsApp para começar.'}</div></div>`;
  const c = crmConv.lista.find(x => Number(x.lead_id) === crmConv.sel);
  const lead = crmDados.leads.find(l => Number(l.id) === crmConv.sel) || (c ? { id: c.lead_id, nome: c.nome, telefone: c.telefone, corretor_id: c.corretor_id, etapa_id: c.etapa_id } : null);
  const etapa = lead ? crmEtapaDe(lead) : null;
  const painel = lead ? `<div class="crm-cv-h"><div class="crm-row">${crmAvatarLead(Object.assign({}, c || {}, lead, { wa_foto_url: lead.wa_foto_url || (c && c.wa_foto_url) }), 'lg')}<div><b>${crmEsc(lead.nome)}</b><div class="muted sm">${crmEsc(crmTelefoneFmt(lead.telefone))}${etapa ? ` · <span style="color:${crmEsc(etapa.cor)}">${crmEsc(etapa.nome)}</span>` : ''}</div></div></div>
      <button class="crm-btn sm" onclick="crmAbrirLead(${Number(lead.id)})">Abrir lead</button></div>${crmChatHtml(lead, crmConv.msgs, agora, crmConv.msgsCarregando)}`
    : `<div class="crm-chat-vazio grande">${crmIcone('wa')}<div>Escolha uma conversa ao lado.</div></div>`;
  return `<div class="crm-inbox ${lead ? 'com-sel' : ''}">
    <div class="crm-cl"><label class="crm-search">${crmIcone('search')}<input id="crm-conv-busca" placeholder="Buscar conversa" value="${crmEsc(crmConv.busca)}" oninput="crmConvBuscar(this.value)"></label>${crmConvEtapaHtml()}<div class="crm-cl-l">${itens || vazioLista}</div></div>
    <div class="crm-cv">${lead ? `<button class="crm-btn sm crm-cv-volta" onclick="crmConv.sel=0;renderCrm()">‹ Conversas</button>` : ''}${painel}</div></div>`;
}

// Atualiza a conversa aberta a cada 5s e a lista de conversas a cada 15s.
function crmChatIniciarTimer() {
  if (crmChatTimer || typeof setInterval !== 'function') return;
  crmChatTimer = setInterval(crmChatTique, 5000);
}

async function crmChatTique() {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
  if (!crmModuloVisivel() || crmEnviandoMsg) return;
  const alvo = crmLead ? crmLead.id : (crmAba === 'conversas' ? crmConv.sel : 0);
  if (alvo) {
    try {
      const data = await crmInvocar('crm_wa_mensagens', { lead_id: alvo });
      const msgs = data.mensagens || [];
      const atual = crmLead && crmLead.id === alvo ? (crmLead.mensagens || []) : crmConv.msgs;
      const ultimo = l => l.length + ':' + l.slice(-40).map(m => m.id + (m.status || '')).join(',');
      if (ultimo(msgs) !== ultimo(atual)) { crmAplicarMensagens(alvo, msgs); crmChatRolar = true; renderCrm(); }
    } catch (e) { /* tenta de novo no próximo ciclo */ }
  }
  if (crmAba === 'conversas' && Date.now() - crmConv.atualizadoEm > 15000) crmCarregarConversas(true);
}

function crmFecharModalFundo(ev) { if (ev && ev.target === ev.currentTarget) crmFecharModal(); }

function crmLeadAtual() {
  if (!crmLead) return null;
  return crmDados.leads.find(l => Number(l.id) === crmLead.id) || crmLead.lead || null;
}

function crmNovoLead() {
  const primeira = crmEtapasFunil().find(e => e.tipo === 'andamento');
  crmModal = { tipo: 'lead', lead: { nome: '', telefone: '', email: '', origem: 'Manual', campanha: '', interesse: '', valor: '', temperatura: 'morno', observacao: '', corretor_id: crmDados.eu.id, etapa_id: primeira ? primeira.id : '' } };
  renderCrm();
}

function crmEditarLead() {
  const l = crmLeadAtual();
  if (!l) return;
  crmModal = { tipo: 'lead', lead: Object.assign({}, l, { telefone: crmTelefoneFmt(l.telefone), valor: l.valor == null ? '' : String(l.valor) }) };
  renderCrm();
}

function crmDataLocal(ms) {
  const d = new Date(ms);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function crmValor(id) {
  const el = crmEl(id);
  return el ? el.value : '';
}

async function crmSalvarLead(ev, forcar) {
  if (ev) ev.preventDefault();
  const m = crmModal;
  if (!m) return;
  const lead = {
    id: m.lead.id || null,
    nome: crmValor('crm-f-nome'),
    telefone: crmValor('crm-f-telefone'),
    email: crmValor('crm-f-email'),
    origem: crmValor('crm-f-origem'),
    corretor_id: crmValor('crm-f-corretor') || m.lead.corretor_id,
    // Fora do formulário por enquanto (decisão do César, 18/12): seguem como
    // estão no lead, para a edição não apagar o que veio da Meta.
    campanha: m.lead.campanha || '',
    interesse: m.lead.interesse || '',
    valor: m.lead.valor == null ? '' : m.lead.valor,
    temperatura: m.lead.temperatura || 'morno',
    observacao: m.lead.observacao || ''
  };
  m.lead = Object.assign({}, m.lead, lead);
  m.duplicado = null;
  const res = await crmExecutar('crm_salvar_lead', { lead, forcar: !!forcar }, { fechar: false, historico: !!lead.id });
  if (!res) return;
  if (res.duplicado) { m.duplicado = res.nome ? `Já existe um lead com este telefone: ${res.nome}.` : 'Já existe um lead com este telefone.'; renderCrm(); return; }
  crmModal = null;
  if (typeof showToast === 'function') showToast('✓', lead.id ? 'Lead atualizado.' : 'Lead cadastrado.');
  crmRenderTudo();
}

async function crmMover(leadId, etapaId) {
  leadId = Number(leadId); etapaId = Number(etapaId);
  const etapa = crmDados.etapas.find(e => Number(e.id) === etapaId);
  const lead = crmDados.leads.find(l => Number(l.id) === leadId) || (crmLeadAtual() && Number(crmLeadAtual().id) === leadId ? crmLeadAtual() : null);
  if (!etapa || !lead || Number(lead.etapa_id) === etapaId) return;
  if (etapa.tipo === 'perdido') { crmPedirPerda(leadId); return; }
  // Atualiza na hora (otimista); o servidor confirma em seguida.
  const antes = lead.etapa_id;
  lead.etapa_id = etapaId;
  renderCrm();
  const ok = await crmExecutar('crm_mover_lead', { lead_id: leadId, etapa_id: etapaId }, { ok: 'Movido para ' + etapa.nome + '.' });
  if (!ok) { lead.etapa_id = antes; renderCrm(); }
}

function crmPedirPerda(leadId) {
  crmModal = { tipo: 'perda', leadId: Number(leadId) };
  renderCrm();
}

async function crmSalvarPerda(ev) {
  if (ev) ev.preventDefault();
  const perdido = crmDados.etapas.find(e => e.tipo === 'perdido' && e.ativa !== false);
  const motivo = crmValor('crm-f-motivo');
  if (!motivo) { if (typeof showToast === 'function') showToast('⚠', 'Escolha o motivo.'); return; }
  const ok = await crmExecutar('crm_mover_lead', { lead_id: crmModal.leadId, etapa_id: perdido && perdido.id, motivo_perda_id: Number(motivo), observacao: crmValor('crm-f-perda-obs') }, { ok: 'Lead descartado.', historico: false });
  if (ok) { crmLead = null; crmDesc.carregado = false; renderCrm(); }
}

async function crmReativar(leadId) {
  const primeira = crmEtapasFunil().find(e => e.tipo === 'andamento');
  if (!primeira) return;
  const ok = await crmExecutar('crm_mover_lead', { lead_id: Number(leadId), etapa_id: primeira.id }, { ok: 'Lead reativado em ' + primeira.nome + '.' });
  if (ok) crmCarregarDescartados(crmDesc.pagina);
}

function crmPedirAcao(concluir) {
  const l = crmLeadAtual();
  if (!l) return;
  crmModal = { tipo: 'acao', concluir: !!concluir, acao: { tipo: l.proxima_acao_tipo || 'ligar', texto: concluir ? '' : (l.proxima_acao || ''), em: crmDataLocal(concluir ? Date.now() + 86400000 : (crmMs(l.proxima_acao_em) || Date.now() + 3600000)) } };
  renderCrm();
}

async function crmSalvarAcao(ev) {
  if (ev) ev.preventDefault();
  const l = crmLeadAtual();
  if (!l || !crmModal) return;
  const texto = crmValor('crm-f-acao-texto').trim();
  const em = crmValor('crm-f-acao-em');
  const payload = { lead_id: l.id, concluir: !!crmModal.concluir, nota: crmValor('crm-f-acao-nota') };
  if (texto) {
    if (!em) { if (typeof showToast === 'function') showToast('⚠', 'Informe a data e a hora.'); return; }
    Object.assign(payload, { tipo: crmValor('crm-f-acao-tipo'), texto, em: new Date(em).toISOString() });
  } else if (!crmModal.concluir) {
    if (typeof showToast === 'function') showToast('⚠', 'Descreva a próxima ação.');
    return;
  }
  await crmExecutar('crm_acao', payload, { ok: crmModal.concluir ? 'Ação concluída.' : 'Próxima ação marcada.' });
}

function crmNotaDigitar(el) {
  const l = crmLeadAtual();
  crmNota = { leadId: l ? Number(l.id) : 0, texto: el.value };
  crmNotaAjustar();
}

// A caixa cresce com o texto (até um limite) e mostra quantos caracteres restam.
function crmNotaAjustar() {
  const el = crmEl('crm-nota-in');
  if (!el) return;
  el.style.height = 'auto';
  el.style.height = Math.min(Math.max(el.scrollHeight, 96), 320) + 'px';
  const cont = crmEl('crm-nota-cont');
  if (cont) cont.textContent = el.value.length ? `${el.value.length.toLocaleString('pt-BR')} / ${CRM_NOTA_MAX.toLocaleString('pt-BR')}` : 'Ctrl+Enter salva';
  const bt = crmEl('crm-nota-bt');
  if (bt) bt.disabled = crmSalvando || !el.value.trim();
}

function crmNotaTecla(ev) {
  if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); crmSalvarNota(); }
}

async function crmSalvarNota(ev) {
  if (ev) ev.preventDefault();
  const l = crmLeadAtual();
  const el = crmEl('crm-nota-in');
  const texto = (el ? el.value : '').trim();
  if (!l || !texto) return;
  const res = await crmExecutar('crm_nota', { lead_id: l.id, texto }, { ok: 'Anotação salva.' });
  if (res) { crmNota = { leadId: 0, texto: '' }; renderCrm(); }
}

function crmToggleHist(id) {
  id = Number(id);
  if (crmHistAberto.has(id)) crmHistAberto.delete(id); else crmHistAberto.add(id);
  renderCrm();
}

// Datas gravadas em ISO no texto do histórico (ex.: próxima ação) viram "hoje 21:23".
function crmTextoHistorico(texto, agora) {
  return String(texto || '').replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?Z/g, iso => crmQuando(iso, agora));
}

function crmItemHistoricoHtml(ev, agora) {
  const texto = crmTextoHistorico(ev.texto || ev.tipo, agora);
  const longo = texto.length > 360 || texto.split('\n').length > 6;
  const aberto = crmHistAberto.has(Number(ev.id));
  const corpo = `<div class="crm-it-tx ${longo && !aberto ? 'cut' : ''}">${crmEsc(texto)}</div>${longo ? `<button class="crm-it-more" onclick="crmToggleHist(${Number(ev.id)})">${aberto ? 'Mostrar menos' : 'Ver anotação inteira'}</button>` : ''}`;
  return `<div class="crm-it ${ev.tipo === 'nota' ? 'nota' : ''}"><span class="crm-itic">${crmIcone(crmEventoIcone(ev.tipo))}</span><div style="min-width:0;flex:1">${corpo}<small>${crmEsc(ev.usuario_id ? crmNomeCorretor(ev.usuario_id).split(' ')[0] : 'Automático')} · ${crmEsc(crmQuando(ev.criado_em, agora))}</small></div></div>`;
}

function crmPedirTransferencia(ids) {
  crmModal = { tipo: 'transferir', ids: (ids || [...crmSel]).map(Number) };
  renderCrm();
}

async function crmSalvarTransferencia(ev) {
  if (ev) ev.preventDefault();
  const corretor = Number(crmValor('crm-f-transf'));
  if (!corretor) return;
  const n = crmModal.ids.length;
  const ok = await crmExecutar('crm_transferir', { ids: crmModal.ids, corretor_id: corretor }, { ok: n + (n === 1 ? ' lead transferido.' : ' leads transferidos.') });
  if (ok) { crmSel = new Set(); renderCrm(); }
}

// Arrastar cartão entre colunas (computador).
function crmDragStart(ev, id) { crmArrastando = Number(id); if (ev.dataTransfer) { ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', String(id)); } }
function crmDragOver(ev) { ev.preventDefault(); ev.currentTarget.classList.add('crm-drop'); }
function crmDragLeave(ev) { ev.currentTarget.classList.remove('crm-drop'); }
function crmDrop(ev, etapaId) {
  ev.preventDefault();
  ev.currentTarget.classList.remove('crm-drop');
  const id = crmArrastando || Number(ev.dataTransfer && ev.dataTransfer.getData('text/plain'));
  crmArrastando = 0;
  if (id) crmMover(id, etapaId);
}

// ---------- render: CRM ----------
function renderCrm() {
  const alvo = crmEl('crm-content');
  if (!alvo) return;
  if (!crmPodeAcessar()) { alvo.innerHTML = ''; return; }
  if (!crmCarregado) {
    alvo.innerHTML = `<div class="crm-wrap"><div class="crm-vazio">${crmErro ? `<h2>Não foi possível abrir o CRM</h2><p>${crmEsc(crmErro)}</p><button class="crm-btn gold" onclick="crmCarregar()">Tentar de novo</button>` : '<p>Carregando o CRM…</p>'}</div></div>`;
    return;
  }
  const agora = crmAgora();
  const gestor = !!crmDados.eu.gestor;
  const escopo = gestor ? crmEscopo : 'meu';
  const verEquipe = gestor && escopo === 'equipe';
  const daMinha = verEquipe ? crmCorretoresDaEquipe() : null;
  // Só restringe quando é gerente (equipe dele); dono/diretor veem todos os leads.
  const equipe = daMinha && daMinha.length !== (crmDados.corretores || []).length ? new Set(daMinha.map(c => Number(c.id))) : null;
  const daEquipe = crmFiltrar(crmDados.leads, { etapas: crmDados.etapas, eu: crmDados.eu.id, escopo, busca: crmBusca, filtro: '', corretores: equipe, notas: crmNotasF }, agora);
  const resp = verEquipe && crmResp.size ? new Set(crmResp) : equipe;
  const itensTodos = resp === equipe ? daEquipe : crmFiltrar(crmDados.leads, { etapas: crmDados.etapas, eu: crmDados.eu.id, escopo, busca: crmBusca, filtro: '', corretores: resp, notas: crmNotasF }, agora);
  const itens = crmFiltro ? crmFiltrar(crmDados.leads, { etapas: crmDados.etapas, eu: crmDados.eu.id, escopo, busca: crmBusca, filtro: crmFiltro, corretores: resp, notas: crmNotasF }, agora) : itensTodos;
  const c = crmContadores(itensTodos, agora);
  const cel = typeof window !== 'undefined' && window.innerWidth && window.innerWidth < 760;
  const visao = cel && !gestor ? 'kanban' : crmVisao;
  const busca = document.activeElement && document.activeElement.id === 'crm-busca';
  const notaEl = crmEl('crm-nota-in');
  const notaFoco = notaEl && document.activeElement === notaEl ? [notaEl.selectionStart, notaEl.selectionEnd, notaEl.scrollTop] : null;
  const cnt = (k, n, rot, cls) => `<button type="button" class="crm-cnt ${cls || ''} ${crmFiltro === k ? 'on' : ''}" onclick="crmSetFiltro('${k}')"><b>${n}</b><span>${rot}</span></button>`;
  let corpo = '';
  const msgEl = crmEl('crm-msg-in');
  const msgFoco = msgEl && document.activeElement === msgEl ? [msgEl.selectionStart, msgEl.selectionEnd] : null;
  const boxAntes = crmEl('crm-chat-box');
  const noFim = !boxAntes || boxAntes.scrollHeight - boxAntes.scrollTop - boxAntes.clientHeight < 60;
  const boxTopo = boxAntes ? boxAntes.scrollTop : 0;
  const convBusca = document.activeElement && document.activeElement.id === 'crm-conv-busca';
  const rspBusca = document.activeElement && document.activeElement.id === 'crm-rsp-busca';
  const bgBusca = document.activeElement && document.activeElement.id === 'crm-bg-in';
  const descBusca = document.activeElement && document.activeElement.id === 'crm-desc-busca';
  const qualEl = crmEl('crm-q-renda');
  const qualFoco = qualEl && document.activeElement === qualEl ? [qualEl.selectionStart, qualEl.selectionEnd] : null;
  if (crmAba === 'descartados') corpo = crmDescartadosHtml();
  else if (crmAba === 'conversas') corpo = crmConversasHtml(agora);
  else corpo = (visao === 'lista' ? crmListaHtml(itens, agora, gestor) : crmKanbanHtml(itens, agora));
  alvo.innerHTML = `<div class="crm-wrap">
    <div class="crm-top"><div><div class="crm-row"><span class="crm-kick">Comercial</span><span class="crm-priv">Privado · só você vê</span></div><div class="crm-h1">CRM · Leads</div></div>
      <div class="crm-row"><div class="crm-bg"><label class="crm-search">${crmIcone('search')}<input id="crm-bg-in" placeholder="Buscar lead por nome ou telefone" autocomplete="off" value="${crmEsc(crmBG.termo)}" oninput="crmBGSet(this.value)" onfocus="if(this.value.trim()){crmBG.aberto=true;crmBGAtualizarPn()}" onkeydown="if(event.key==='Escape'){crmBGFechar();this.blur()}"></label><div id="crm-bg-pn" class="crm-bg-pn ${crmBGListaHtml() ? 'on' : ''}">${crmBGListaHtml()}</div></div><button class="crm-btn sm crm-wa-bt ${crmWa.status === 'conectado' ? 'on' : ''}" onclick="crmWaAbrir()" title="WhatsApp no CRM">${crmIcone('wa')}${crmWa.status === 'conectado' ? 'WhatsApp conectado' : 'Conectar WhatsApp'}</button><button class="crm-btn sm" onclick="crmCarregar()" title="Atualizar">${crmIcone('refresh')}</button><button class="crm-btn gold" onclick="crmNovoLead()">${crmIcone('plus')}Novo lead</button></div></div>
    <div class="crm-tabs"><button class="${crmAba === 'leads' ? 'on' : ''}" onclick="crmSetAba('leads')">Leads</button><button class="${crmAba === 'conversas' ? 'on' : ''}" onclick="crmSetAba('conversas')">Conversas${crmConv.carregado && crmConv.lista.filter(c => !c.de_mim).length ? ` <b class="gold">${crmConv.lista.filter(c => !c.de_mim).length}</b>` : ''}</button><button class="${crmAba === 'descartados' ? 'on' : ''}" onclick="crmSetAba('descartados')">Descartados${crmDesc.carregado ? ` <b>${crmDesc.total}</b>` : ''}</button></div>
    ${crmAba === 'leads' ? `<div class="crm-tb">
      <label class="crm-search">${crmIcone('search')}<input id="crm-busca" placeholder="Filtrar o funil por nome ou telefone" value="${crmEsc(crmBusca)}" oninput="crmSetBusca(this.value)"></label>
      ${cel && !gestor ? '' : `<div class="crm-seg"><button class="${visao === 'kanban' ? 'on' : ''}" onclick="crmSetVisao('kanban')">${crmIcone('kan')}Kanban</button><button class="${visao === 'lista' ? 'on' : ''}" onclick="crmSetVisao('lista')">${crmIcone('list')}Lista</button></div>`}
      ${gestor ? `<div class="crm-seg"><button class="${escopo === 'meu' ? 'on' : ''}" onclick="crmSetEscopo('meu')">Meu funil</button><button class="${escopo === 'equipe' ? 'on' : ''}" onclick="crmSetEscopo('equipe')">Equipe</button></div>` : ''}
      ${verEquipe ? crmRespHtml(daEquipe) : ''}
      ${crmDados.regra ? `<div class="crm-ntf">${[['3', 'Nota 3'], ['2', 'Nota 2'], ['1', 'Nota 1'], ['sem', 'Sem nota']].map(([k, rot]) => `<button class="crm-chip ${crmNotasF.has(k) ? 'gold' : ''}" aria-pressed="${crmNotasF.has(k)}" onclick="crmSetNotaF('${k}')">${rot}</button>`).join('')}</div>` : ''}
      ${crmFiltro ? `<button class="crm-chip gold" onclick="crmSetFiltro('${crmFiltro}')">Filtro: ${{ vencidos: 'Vencidos', sem_acao: 'Sem próxima ação', hoje: 'Ações hoje' }[crmFiltro]} ✕</button>` : ''}
    </div>
    <div class="crm-cnts">${cnt('', c.ativos, 'Ativos', 'acc')}${cnt('vencidos', c.vencidos, 'Vencidos', c.vencidos ? 'al' : '')}${cnt('sem_acao', c.semAcao, 'Sem próxima ação', c.semAcao ? 'warn' : '')}${cnt('hoje', c.hoje, 'Ações hoje')}</div>` : ''}
    ${corpo}
  </div>${crmLead ? crmGavetaHtml(agora) : ''}${crmModal ? crmModalHtml() : ''}`;
  for (const [ok, id] of [[bgBusca, 'crm-bg-in'], [descBusca, 'crm-desc-busca']]) if (ok) { const el = crmEl(id); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  if (rspBusca) { const el = crmEl('crm-rsp-busca'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  if (busca) { const el = crmEl('crm-busca'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  if (notaFoco) { const el = crmEl('crm-nota-in'); if (el) { el.focus(); el.setSelectionRange(notaFoco[0], notaFoco[1]); el.scrollTop = notaFoco[2]; } }
  crmNotaAjustar();
  crmMsgAjustar();
  if (msgFoco) { const el = crmEl('crm-msg-in'); if (el) { el.focus(); el.setSelectionRange(msgFoco[0], msgFoco[1]); } }
  if (qualFoco) { const el = crmEl('crm-q-renda'); if (el) { el.focus(); el.setSelectionRange(qualFoco[0], qualFoco[1]); } }
  if (convBusca) { const el = crmEl('crm-conv-busca'); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  const box = crmEl('crm-chat-box');
  if (box) box.scrollTop = crmChatRolar || noFim ? box.scrollHeight : boxTopo;
  crmChatRolar = false;
}

function crmCartaoHtml(it, agora) {
  const l = it.lead, s = it.sit;
  const late = s.vencido || s.atrasada;
  const warn = !late && s.semAcao && it.etapa.tipo === 'andamento';
  return `<div class="crm-card ${late ? 'late' : ''} ${warn ? 'warn' : ''}" draggable="true" ondragstart="crmDragStart(event,${l.id})" onclick="crmAbrirLead(${l.id})">
    <div class="crm-card-t">${crmDados.regra ? crmNotaHtml(l.nota, true) : ''}<span class="crm-nm">${crmEsc(l.nome)}</span><span class="crm-src ${/meta/i.test(l.origem || '') ? 'meta' : ''}">${crmEsc(l.campanha ? l.origem + ' · ' + l.campanha : l.origem)}</span></div>
    ${it.etapa.tipo !== 'andamento' ? '' : crmDados.naRoleta && crmDados.naRoleta.has(Number(l.id)) ? `<div class="crm-na roleta">${crmIcone('refresh')}<span>Na roleta · esperando outro corretor</span></div>` : `<div class="crm-na">${crmIcone(crmIconeAcao(l, s))}<span>${crmEsc(crmFraseAcao(l, s, agora))}</span></div>`}
    <div class="crm-ft"><span class="crm-av" title="${crmEsc(crmNomeCorretor(l.corretor_id))}">${crmEsc(crmIniciais(crmNomeCorretor(l.corretor_id)))}</span><span>${crmEsc(crmTempo(Math.max(0, Math.floor((agora - crmMs(l.etapa_desde)) / 60000))))} na etapa</span><span class="crm-sp"></span>${l.telefone ? `<a class="crm-wa" href="${crmLinkWhats(l.telefone)}" target="_blank" rel="noopener" onclick="event.stopPropagation()" title="WhatsApp">${crmIcone('wa')}</a>` : ''}</div>
  </div>`;
}

function crmKanbanHtml(itens, agora) {
  const etapas = crmEtapasFunil();
  if (!etapas.length) return '<div class="crm-vazio"><p>Nenhuma etapa ativa. Configure o funil em Configurações.</p></div>';
  if (crmEtapaCel >= etapas.length) crmEtapaCel = 0;
  const abas = etapas.map((e, i) => `<button class="${i === crmEtapaCel ? 'on' : ''}" onclick="crmSetEtapaCel(${i})">${crmEsc(e.nome)}<b>${itens.filter(it => Number(it.etapa.id) === Number(e.id)).length}</b></button>`).join('');
  const cols = etapas.map((e, i) => {
    const daEtapa = itens.filter(it => Number(it.etapa.id) === Number(e.id));
    const limite = crmLimiteCol[e.id] || CRM_POR_COLUNA;
    const resto = daEtapa.length - limite;
    return `<div class="crm-col ${i === crmEtapaCel ? 'on' : ''}" ondragover="crmDragOver(event)" ondragleave="crmDragLeave(event)" ondrop="crmDrop(event,${e.id})">
      <div class="crm-colh"><div class="crm-coln"><span>${crmEsc(e.nome)}</span><b>${daEtapa.length}</b></div><div class="crm-colbar" style="background:${crmEsc(e.cor)}"></div></div>
      <div class="crm-cards">${daEtapa.slice(0, limite).map(it => crmCartaoHtml(it, agora)).join('') || '<div class="crm-colvazia">Nenhum lead aqui</div>'}
      ${resto > 0 ? `<button class="crm-more" onclick="crmMaisColuna(${e.id})">Mostrar mais ${Math.min(resto, CRM_POR_COLUNA)} de ${resto}</button>` : ''}</div></div>`;
  }).join('');
  return `<div class="crm-stabs">${abas}</div><div class="crm-board" style="--crm-cols:${etapas.length}">${cols}</div>`;
}

function crmListaHtml(itens, agora, gestor) {
  const total = itens.length;
  const paginas = Math.max(1, Math.ceil(total / CRM_POR_PAGINA));
  if (crmPagina > paginas) crmPagina = paginas;
  const pag = itens.slice((crmPagina - 1) * CRM_POR_PAGINA, crmPagina * CRM_POR_PAGINA);
  const ids = pag.map(it => Number(it.lead.id));
  const todos = ids.length && ids.every(id => crmSel.has(id));
  const linhas = pag.map(it => {
    const l = it.lead, s = it.sit, late = s.vencido || s.atrasada;
    const e = it.etapa;
    return `<tr class="${crmSel.has(Number(l.id)) ? 'on' : ''} ${late ? 'late' : ''}" onclick="crmAbrirLead(${l.id})">
      ${gestor ? `<td class="crm-ckc" onclick="crmToggleSel(${l.id},event)"><span class="crm-ck ${crmSel.has(Number(l.id)) ? 'on' : ''}"></span></td>` : ''}
      <td><div class="crm-who"><div><b>${crmEsc(l.nome)}</b><small>${crmEsc(crmTelefoneFmt(l.telefone) || l.email || '')}</small></div></div></td>
      ${crmDados.regra ? `<td>${crmNotaHtml(l.nota, true)}</td>` : ''}<td><span class="crm-src ${/meta/i.test(l.origem || '') ? 'meta' : ''}">${crmEsc(l.campanha ? l.origem + ' · ' + l.campanha : l.origem)}</span></td>
      <td><span class="crm-stg" style="color:${crmEsc(e.cor)};background:${crmEsc(e.cor)}1f;border-color:${crmEsc(e.cor)}55">${crmEsc(e.nome)}</span></td>
      <td class="${late ? 'red' : s.semAcao && e.tipo === 'andamento' ? 'amb' : ''}">${e.tipo === 'andamento' ? `<span class="crm-row nw">${crmIcone(crmIconeAcao(l, s))}${crmEsc(crmFraseAcao(l, s, agora))}</span>` : '—'}</td>
      <td><span class="crm-row nw"><span class="crm-av">${crmEsc(crmIniciais(crmNomeCorretor(l.corretor_id)))}</span>${crmEsc(crmNomeCorretor(l.corretor_id).split(' ')[0])}</span></td>
      <td class="muted">${crmEsc(crmTempo(Math.max(0, Math.floor((agora - crmMs(l.etapa_desde)) / 60000))))}</td>
      <td class="r">${l.telefone ? `<a class="crm-wa" href="${crmLinkWhats(l.telefone)}" target="_blank" rel="noopener" onclick="event.stopPropagation()">${crmIcone('wa')}</a>` : ''}</td></tr>`;
  }).join('');
  const bulk = gestor && crmSel.size ? `<div class="crm-bulk"><b>${crmSel.size} selecionado${crmSel.size > 1 ? 's' : ''}</b><button class="crm-btn sm" onclick="crmPedirTransferencia()">${crmIcone('swap')}Transferir</button><button class="crm-btn sm" onclick="crmSel=new Set();renderCrm()">Limpar seleção</button></div>` : '';
  const botoes = [];
  for (let p = 1; p <= paginas; p++) if (p === 1 || p === paginas || Math.abs(p - crmPagina) <= 2) botoes.push(p); else if (botoes[botoes.length - 1] !== '…') botoes.push('…');
  return `${bulk}<div class="crm-tblw"><table class="crm-tbl"><thead><tr>${gestor ? `<th class="crm-ckc" onclick="crmToggleSelTodos([${ids.join(',')}])"><span class="crm-ck ${todos ? 'on' : ''}"></span></th>` : ''}<th>Lead</th>${crmDados.regra ? '<th>Nota</th>' : ''}<th>Origem</th><th>Etapa</th><th>Próxima ação ▾</th><th>Corretor</th><th>Na etapa</th><th></th></tr></thead><tbody>${linhas || `<tr><td colspan="9" class="muted" style="text-align:center;padding:30px">Nenhum lead encontrado.</td></tr>`}</tbody></table></div>
    <div class="crm-pg"><span>${total ? `Mostrando ${(crmPagina - 1) * CRM_POR_PAGINA + 1} a ${Math.min(total, crmPagina * CRM_POR_PAGINA)} de ${total} · ordenado por <b class="gold">urgência</b>` : ''}</span><div class="crm-row">${paginas > 1 ? botoes.map(p => p === '…' ? '<span class="muted">…</span>' : `<button class="${p === crmPagina ? 'on' : ''}" onclick="crmSetPagina(${p})">${p}</button>`).join('') : ''}</div></div>`;
}

function crmDescartadosHtml() {
  if (crmDesc.carregando && !crmDesc.carregado && !crmDescFiltrando()) return '<div class="crm-vazio"><p>Carregando…</p></div>';
  const motivo = id => (crmDados.motivos.find(m => Number(m.id) === Number(id)) || {}).nome || '—';
  const termo = crmTermoLocal(crmDescF.busca);
  const visiveis = crmDesc.leads.filter(l => crmBateTermo(l, termo));
  const totalDesc = visiveis.length < crmDesc.leads.length ? visiveis.length : crmDesc.total;
  const linhas = visiveis.map(l => `<tr onclick="crmAbrirLead(${l.id})"><td><div class="crm-who"><div><b>${crmEsc(l.nome)}</b><small>${crmEsc(crmTelefoneFmt(l.telefone) || l.email || '')}</small></div></div></td><td>${crmEsc(motivo(l.motivo_perda_id))}</td><td>${crmEsc(crmNomeCorretor(l.corretor_id))}</td><td>${crmEsc(l.origem || '—')}</td><td class="muted">${crmEsc(crmQuando(l.etapa_desde, crmAgora()))}</td><td class="r"><button class="crm-btn sm" onclick="event.stopPropagation();crmReativar(${l.id})">${crmIcone('undo')}Reativar</button></td></tr>`).join('');
  const paginas = Math.max(1, Math.ceil(crmDesc.total / 50));
  const origens = [...new Set([...CRM_ORIGENS, ...crmDesc.leads.map(l => l.origem).filter(Boolean), crmDescF.origem].filter(Boolean))];
  const motivosOpc = crmDados.motivos.filter(m => m.ativo !== false || Number(m.id) === crmDescF.motivo);
  const filtros = `<div class="crm-dsf">
      <label class="crm-search crm-dsf-b">${crmIcone('search')}<input id="crm-desc-busca" placeholder="Buscar descartado por nome ou telefone" autocomplete="off" value="${crmEsc(crmDescF.busca)}" oninput="crmDescSetBusca(this.value)"></label>
      <label class="crm-dsf-c"><span>De</span><input type="date" class="crm-in" value="${crmEsc(crmDescF.de)}" onchange="crmDescSetF('de',this.value)"></label>
      <label class="crm-dsf-c"><span>Até</span><input type="date" class="crm-in" value="${crmEsc(crmDescF.ate)}" onchange="crmDescSetF('ate',this.value)"></label>
      <label class="crm-dsf-c"><span>Motivo</span><select class="crm-in" onchange="crmDescSetF('motivo',this.value)"><option value="0">Todos</option>${motivosOpc.map(m => `<option value="${m.id}" ${Number(m.id) === crmDescF.motivo ? 'selected' : ''}>${crmEsc(m.nome)}</option>`).join('')}</select></label>
      <label class="crm-dsf-c"><span>Origem</span><select class="crm-in" onchange="crmDescSetF('origem',this.value)"><option value="">Todas</option>${origens.map(o => `<option ${o === crmDescF.origem ? 'selected' : ''}>${crmEsc(o)}</option>`).join('')}</select></label>
      ${crmDescFiltrando() ? `<button class="crm-btn sm" onclick="crmDescLimparF()">${crmIcone('x')}Limpar</button>` : ''}
      <button class="crm-btn gold sm crm-dsf-xl" onclick="crmExportarDescartados()" ${crmDescExportando || !crmDesc.total ? 'disabled' : ''}>${crmIcone('down')}${crmDescExportando ? 'Gerando…' : 'Exportar Excel'}</button>
    </div>`;
  return `${filtros}<div class="crm-tblw"><table class="crm-tbl"><thead><tr><th>Lead</th><th>Motivo do descarte</th><th>Corretor</th><th>Origem</th><th>Descartado em</th><th></th></tr></thead><tbody>${linhas || `<tr><td colspan="6" class="muted" style="text-align:center;padding:30px">${crmDescF.busca.trim() ? 'Nenhum descartado com esse nome ou telefone.' : crmDescFiltrando() ? 'Nenhum lead descartado com esses filtros.' : 'Nenhum lead descartado.'}</td></tr>`}</tbody></table></div>
    <div class="crm-pg"><span>${totalDesc} descartado${totalDesc === 1 ? '' : 's'}${crmDescF.busca.trim() ? ' encontrado' + (totalDesc === 1 ? '' : 's') : ''}</span><div class="crm-row">${crmDesc.pagina > 1 ? `<button onclick="crmCarregarDescartados(${crmDesc.pagina - 1})">‹</button>` : ''}${paginas > 1 ? `<span class="muted">${crmDesc.pagina} de ${paginas}</span>` : ''}${crmDesc.pagina < paginas ? `<button onclick="crmCarregarDescartados(${crmDesc.pagina + 1})">›</button>` : ''}</div></div>`;
}

function crmEventoIcone(tipo) {
  return { criado: 'plus', etapa: 'swap', nota: 'note', acao: 'clock', acao_concluida: 'check', transferido: 'swap', perdido: 'xc', editado: 'edit' }[tipo] || 'note';
}

function crmGavetaHtml(agora) {
  const l = crmLeadAtual();
  if (!l) return '';
  const etapa = crmEtapaDe(l) || {};
  const sit = crmSituacao(l, etapa, agora);
  const funil = crmEtapasFunil();
  const idx = funil.findIndex(e => Number(e.id) === Number(l.etapa_id));
  const perdido = etapa.tipo === 'perdido';
  // Etapa: só a atual, com a lista para trocar e um atalho para a próxima.
  const atual = idx >= 0 ? funil[idx] : etapa;
  const prox = idx >= 0 && idx < funil.length - 1 ? funil[idx + 1] : null;
  const opcoes = funil.map(e => `<option value="${e.id}" ${Number(e.id) === Number(l.etapa_id) ? 'selected' : ''}>${crmEsc(e.nome)}</option>`).join('');
  const steps = `<div class="crm-etp"><label class="crm-etp-sel" style="--c:${crmEsc(atual.cor || '#C9A84C')}"><span class="crm-etp-dot"></span><select onchange="crmMover(${l.id},this.value)" title="Mudar etapa">${opcoes}</select><span class="crm-etp-n">${idx >= 0 ? `${idx + 1} de ${funil.length}` : ''}</span></label>${prox ? `<button class="crm-btn sm" onclick="crmMover(${l.id},${prox.id})">Avançar para ${crmEsc(prox.nome)} ›</button>` : ''}</div>`;
  const hist = crmLead.carregando && !crmLead.eventos.length ? '<div class="muted">Carregando histórico…</div>'
    : crmLead.eventos.map(ev => crmItemHistoricoHtml(ev, agora)).join('') || '<div class="muted">Sem histórico.</div>';
  const rascunho = crmNota.leadId === Number(l.id) ? crmNota.texto : '';
  const nota = `<div class="crm-nota"><div class="crm-kick">Anotação</div>
    <textarea id="crm-nota-in" class="crm-in" maxlength="${CRM_NOTA_MAX}" placeholder="Como está esse lead? Escreva aqui o que combinou, o que falta e próximos passos." oninput="crmNotaDigitar(this)" onkeydown="crmNotaTecla(event)">${crmEsc(rascunho)}</textarea>
    <div class="crm-between"><span id="crm-nota-cont" class="muted sm"></span><button id="crm-nota-bt" class="crm-btn gold sm" onclick="crmSalvarNota()" ${crmSalvando || !rascunho.trim() ? 'disabled' : ''}>${crmIcone('check')}Salvar anotação</button></div></div>`;
  const proxima = etapa.tipo === 'andamento' ? `<div class="crm-nxt ${sit.vencido || sit.atrasada ? 'late' : ''}"><div class="crm-kick">Próxima ação</div>
    ${l.proxima_acao ? `<div class="crm-nxt-t">${crmEsc(l.proxima_acao)} · ${crmEsc(crmQuando(l.proxima_acao_em, agora))}</div><div class="muted sm">${crmEsc(CRM_ACOES[l.proxima_acao_tipo] || '')}${sit.atrasada ? ' · atrasada' : ''}</div>
      <div class="crm-row" style="margin-top:10px"><button class="crm-btn gold sm" onclick="crmPedirAcao(true)">${crmIcone('check')}Concluir</button><button class="crm-btn sm" onclick="crmPedirAcao(false)">${crmIcone('clock')}Remarcar</button></div>`
    : `<div class="crm-nxt-t ${sit.vencido ? 'red' : 'amb'}">${crmEsc(crmFraseAcao(l, sit, agora))}</div><div class="crm-row" style="margin-top:10px"><button class="crm-btn gold sm" onclick="crmPedirAcao(false)">${crmIcone('plus')}Marcar próxima ação</button></div>`}</div>` : '';
  return `<div class="crm-ov" onclick="crmFecharLead()"></div><aside class="crm-drw">
    <div class="crm-between"><div class="crm-row">${crmAvatarLead(l, 'lg')}<div><div class="crm-drw-n">${crmEsc(l.nome)}</div><div class="muted sm">${crmEsc([crmTelefoneFmt(l.telefone), l.email].filter(Boolean).join(' · '))}</div></div></div>
      <div class="crm-row"><button class="crm-ibtn" onclick="crmEditarLead()" title="Editar">${crmIcone('edit')}</button><button class="crm-ibtn" onclick="crmFecharLead()" title="Fechar">${crmIcone('x')}</button></div></div>
    ${perdido ? `<div class="crm-perdido">${crmIcone('xc')}Lead descartado · ${crmEsc((crmDados.motivos.find(m => Number(m.id) === Number(l.motivo_perda_id)) || {}).nome || '')}<button class="crm-btn sm" onclick="crmReativar(${l.id})">${crmIcone('undo')}Reativar</button></div>` : steps}
    ${crmQualHtml(l)}
    <div class="crm-info"><div><small>Origem</small>${crmEsc([l.origem, l.campanha].filter(Boolean).join(' · '))}</div>${l.conjunto ? `<div><small>Conjunto</small>${crmEsc(l.conjunto)}</div>` : ''}${l.anuncio ? `<div><small>Anúncio</small>${crmEsc(l.anuncio)}</div>` : ''}<div><small>Corretor</small>${crmEsc(crmNomeCorretor(l.corretor_id))}</div><div><small>Entrou em</small>${crmEsc(crmQuando(l.criado_em, agora))}</div>${l.observacao ? `<div style="grid-column:1/-1"><small>Observação</small>${crmEsc(l.observacao)}</div>` : ''}</div>
    <div class="crm-sec"><div class="crm-between"><div class="crm-kick">Conversa no WhatsApp</div>${crmChatPodeEnviar(l) ? '<span class="crm-wa-on">● pelo seu WhatsApp</span>' : ''}</div>${crmChatHtml(l, crmLead.mensagens || [], agora, crmLead.carregando)}</div>
    ${nota}
    <div class="crm-acts"><button onclick="crmPedirAcao(false)">${crmIcone('cal')}Agendar</button></div>
    ${proxima}
    <div><div class="crm-kick" style="margin-bottom:4px">Histórico</div><div class="crm-tl">${hist}</div></div>
    ${!perdido ? `<div class="crm-row" style="justify-content:space-between;margin-top:auto">${crmDados.eu.gestor ? `<button class="crm-btn sm" onclick="crmPedirTransferencia([${l.id}])">${crmIcone('swap')}Transferir</button>` : '<span></span>'}<button class="crm-btn sm red" onclick="crmPedirPerda(${l.id})">${crmIcone('xc')}Descartar lead</button></div>` : ''}
  </aside>`;
}

function crmModalBase(titulo, kick, corpo, largura = 560) {
  return `<div class="crm-modal-bg" onclick="crmFecharModalFundo(event)"><div class="crm-modal" style="max-width:${largura}px">
    <div class="crm-between"><div><div class="crm-kick">${crmEsc(kick)}</div><div class="crm-h1 sm">${crmEsc(titulo)}</div></div><button type="button" class="crm-ibtn" onclick="crmFecharModal()" title="Fechar">${crmIcone('x')}</button></div>${corpo}</div></div>`;
}

function crmBotoesModal(rotulo) {
  return `<div class="crm-row end"><button type="button" class="crm-btn" onclick="crmFecharModal()">Cancelar</button><button type="submit" class="crm-btn gold" ${crmSalvando ? 'disabled' : ''}>${crmSalvando ? 'Salvando…' : rotulo}</button></div>`;
}

function crmOpcoesAcao(sel) {
  return Object.entries(CRM_ACOES).map(([k, v]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${v}</option>`).join('');
}

function crmModalHtml() {
  const m = crmModal;
  if (m.tipo === 'wa') return crmWaModalHtml();
  if (m.tipo === 'lead') {
    const l = m.lead;
    const editando = !!l.id;
    const corretores = crmDados.eu.gestor ? `<div class="crm-fld"><label>Corretor</label><select id="crm-f-corretor" class="crm-in">${crmDados.corretores.map(u => `<option value="${u.id}" ${Number(u.id) === Number(l.corretor_id) ? 'selected' : ''}>${crmEsc(u.nome)}</option>`).join('')}</select></div>` : '';
    const dup = m.duplicado ? `<div class="crm-aviso">${crmIcone('alert')}<div>${crmEsc(m.duplicado)}<div class="crm-row" style="margin-top:8px"><button type="button" class="crm-btn sm" onclick="crmSalvarLead(null,true)">Cadastrar mesmo assim</button></div></div></div>` : '';
    return crmModalBase(editando ? 'Editar lead' : 'Novo lead', editando ? 'Lead' : 'Cadastro', `<form class="crm-form" onsubmit="crmSalvarLead(event)">
      <div class="crm-g2"><div class="crm-fld"><label>Nome</label><input id="crm-f-nome" class="crm-in" maxlength="120" required value="${crmEsc(l.nome)}"></div><div class="crm-fld"><label>Telefone (WhatsApp)</label><input id="crm-f-telefone" class="crm-in" inputmode="tel" placeholder="(41) 9 9999-9999" value="${crmEsc(l.telefone || '')}"></div></div>
      <div class="crm-g2"><div class="crm-fld"><label>E-mail</label><input id="crm-f-email" class="crm-in" type="email" maxlength="160" value="${crmEsc(l.email || '')}"></div><div class="crm-fld"><label>Origem</label><select id="crm-f-origem" class="crm-in">${[...new Set([...CRM_ORIGENS, l.origem || 'Manual'])].map(o => `<option ${o === l.origem ? 'selected' : ''}>${crmEsc(o)}</option>`).join('')}</select></div></div>
      ${l.campanha ? `<div class="crm-fld"><label>Campanha (veio da Meta)</label><div class="crm-in" style="opacity:.75">${crmEsc(l.campanha)}</div></div>` : ''}
      ${corretores}
      ${dup}${crmBotoesModal(editando ? 'Salvar' : 'Cadastrar lead')}</form>`, 640);
  }
  if (m.tipo === 'acao') {
    const a = m.acao;
    return crmModalBase(m.concluir ? 'Concluir ação' : 'Próxima ação', crmLeadAtual() ? crmLeadAtual().nome : 'Lead', `<form class="crm-form" onsubmit="crmSalvarAcao(event)">
      ${m.concluir ? `<div class="crm-fld"><label>Como foi? (vai para o histórico)</label><input id="crm-f-acao-nota" class="crm-in" maxlength="1000" placeholder="Ex.: atendeu, pediu simulação"></div><div class="crm-sep">E a próxima ação?</div>` : '<input type="hidden" id="crm-f-acao-nota" value="">'}
      <div class="crm-g3"><div class="crm-fld"><label>Tipo</label><select id="crm-f-acao-tipo" class="crm-in">${crmOpcoesAcao(a.tipo)}</select></div><div class="crm-fld"><label>O que fazer</label><input id="crm-f-acao-texto" class="crm-in" maxlength="160" value="${crmEsc(a.texto)}" ${m.concluir ? '' : 'required'}></div><div class="crm-fld"><label>Quando</label><input id="crm-f-acao-em" class="crm-in" type="datetime-local" value="${crmEsc(a.em)}"></div></div>
      ${m.concluir ? '<div class="muted sm">Deixe "O que fazer" em branco se não houver próxima ação agora (o lead fica marcado como sem próxima ação).</div>' : ''}
      ${crmBotoesModal(m.concluir ? 'Concluir' : 'Salvar')}</form>`);
  }
  if (m.tipo === 'perda') {
    const motivos = crmDados.motivos.filter(x => x.ativo !== false);
    return crmModalBase('Descartar lead', 'Lead', `<form class="crm-form" onsubmit="crmSalvarPerda(event)"><div class="crm-fld"><label>Motivo do descarte</label><select id="crm-f-motivo" class="crm-in" required><option value="">Escolha…</option>${motivos.map(x => `<option value="${x.id}">${crmEsc(x.nome)}</option>`).join('')}</select></div><div class="crm-fld"><label>Observação (opcional)</label><input id="crm-f-perda-obs" class="crm-in" maxlength="500"></div><div class="muted sm">O lead sai do funil e fica na aba Descartados. Dá para reativar depois.</div>${crmBotoesModal('Descartar lead')}</form>`, 480);
  }
  if (m.tipo === 'transferir') {
    return crmModalBase('Transferir', m.ids.length + (m.ids.length === 1 ? ' lead' : ' leads'), `<form class="crm-form" onsubmit="crmSalvarTransferencia(event)"><div class="crm-fld"><label>Para qual corretor?</label><select id="crm-f-transf" class="crm-in" required><option value="">Escolha…</option>${crmDados.corretores.map(u => `<option value="${u.id}">${crmEsc(u.nome)}</option>`).join('')}</select></div>${crmBotoesModal('Transferir')}</form>`, 460);
  }
  return '';
}

// ---------- Configurações (aba CRM) ----------
const CRM_REGRAS = { sem_atualizacao: 'sem atualização', apos_acao: 'após a data da ação', nao_expira: 'Não expira' };
const CRM_UNIDADES = { min: 1, h: 60, d: 1440 };

function crmCfgIniciar() {
  crmCfg = {
    etapas: crmDados.etapas.slice().sort((a, b) => a.ordem - b.ordem).map(e => {
      const min = Number(e.expira_minutos) || 0;
      const un = min && min % 1440 === 0 ? 'd' : min && min % 60 === 0 ? 'h' : 'min';
      return { id: e.id, nome: e.nome, cor: e.cor, tipo: e.tipo, expira_regra: e.expira_regra, qtd: min ? min / CRM_UNIDADES[un] : 24, un, ativa: e.ativa !== false, eraAtiva: e.ativa !== false,
        ao_vencer: e.ao_vencer === 'roleta' ? 'roleta' : 'marcar', ao_vencer_roleta_id: e.ao_vencer_roleta_id || null, ao_vencer_etapa_id: e.ao_vencer_etapa_id || null, ao_vencer_horario: e.ao_vencer_horario || null };
    }),
    aoVencer: crmDados.aoVencer ? Object.assign({ excluir_dono: true, max_voltas: 3, apos_limite: 'descartar', motivo_id: null }, crmDados.aoVencer.regras || {}) : null,
    acoes: null,   // etapa com a janela "Ações" aberta: { i, ...rascunho }
    motivos: crmDados.motivos.filter(m => m.ativo !== false).map(m => ({ id: m.id, nome: m.nome })),
    regra: crmDados.regra ? { alta: crmRendaFmt(crmDados.regra.renda_alta), minima: crmRendaFmt(crmDados.regra.renda_minima), cidades: (crmDados.regra.cidades_rm || []).join(', ') } : null,
    regraAlterada: false,
    mover: {},
    alterado: false,
    erro: ''
  };
}

function crmCfgLerCampos() {
  if (!crmCfg) return;
  crmCfg.etapas.forEach((e, i) => {
    const v = id => { const el = crmEl(id); return el ? el.value : null; };
    const nome = v('crm-c-nome-' + i); if (nome !== null) e.nome = nome;
    const cor = v('crm-c-cor-' + i); if (cor !== null) e.cor = cor;
    const qtd = v('crm-c-qtd-' + i); if (qtd !== null) e.qtd = Number(qtd);
    const mov = v('crm-c-mover-' + i); if (mov !== null && e.id) crmCfg.mover[e.id] = mov;
  });
  crmCfg.motivos.forEach((m, i) => { const el = crmEl('crm-c-mot-' + i); if (el) m.nome = el.value; });
  if (crmCfg.regra) for (const k of ['alta', 'minima', 'cidades']) { const el = crmEl('crm-c-regra-' + k); if (el) crmCfg.regra[k] = el.value; }
  if (crmCfg.aoVencer) {
    const v = crmEl('crm-c-av-voltas'); if (v) crmCfg.aoVencer.max_voltas = v.value;
    const m = crmEl('crm-c-av-motivo'); if (m) crmCfg.aoVencer.motivo_id = m.value ? Number(m.value) : null;
  }
}

function crmCfgSet(i, campo, valor) {
  crmCfgLerCampos();
  const e = crmCfg.etapas[i];
  if (!e) return;
  e[campo] = campo === 'ativa' ? !e.ativa : valor;
  crmCfg.alterado = true;
  renderConfiguracoes();
}

function crmCfgMover(i, d) {
  crmCfgLerCampos();
  const j = i + d;
  if (j < 0 || j >= crmCfg.etapas.length) return;
  const arr = crmCfg.etapas;
  [arr[i], arr[j]] = [arr[j], arr[i]];
  crmCfg.alterado = true;
  renderConfiguracoes();
}

function crmCfgNovaEtapa() {
  crmCfgLerCampos();
  const iPerdido = crmCfg.etapas.findIndex(e => e.tipo !== 'andamento');
  const nova = { id: null, nome: 'Nova etapa', cor: '#7FA8F0', tipo: 'andamento', expira_regra: 'sem_atualizacao', qtd: 2, un: 'd', ativa: true, eraAtiva: true };
  if (iPerdido >= 0) crmCfg.etapas.splice(iPerdido, 0, nova); else crmCfg.etapas.push(nova);
  crmCfg.alterado = true;
  renderConfiguracoes();
}

function crmCfgRemoverNova(i) {
  crmCfgLerCampos();
  if (crmCfg.etapas[i] && !crmCfg.etapas[i].id) crmCfg.etapas.splice(i, 1);
  renderConfiguracoes();
}

function crmCfgMotivo(acao, i) {
  crmCfgLerCampos();
  if (acao === 'novo') crmCfg.motivos.push({ id: null, nome: '' });
  if (acao === 'remover') crmCfg.motivos.splice(i, 1);
  crmCfg.alterado = true;
  renderConfiguracoes();
  if (acao === 'novo') { const el = crmEl('crm-c-mot-' + (crmCfg.motivos.length - 1)); if (el) el.focus(); }
}

function crmCfgSetSec(s) { crmCfgLerCampos(); crmCfgSec = s; renderConfiguracoes(); }
function crmCfgDescartar() { crmCfg = null; renderConfiguracoes(); }

function crmCfgContarLeads(id) {
  return crmDados.leads.filter(l => Number(l.etapa_id) === Number(id)).length;
}

async function crmCfgSalvar() {
  crmCfgLerCampos();
  const etapas = crmCfg.etapas.map(e => ({ id: e.id, nome: e.nome, cor: e.cor, tipo: e.tipo, expira_regra: e.expira_regra, expira_minutos: e.expira_regra === 'nao_expira' ? null : Math.round(Number(e.qtd) * CRM_UNIDADES[e.un]), ativa: e.ativa,
    ao_vencer: e.ao_vencer, ao_vencer_roleta_id: e.ao_vencer_roleta_id, ao_vencer_etapa_id: e.ao_vencer_etapa_id, ao_vencer_horario: e.ao_vencer_horario }));
  const mover = {};
  crmCfg.etapas.forEach(e => { if (e.id && !e.ativa && e.eraAtiva && crmCfg.mover[e.id]) mover[e.id] = Number(crmCfg.mover[e.id]); });
  crmCfg.erro = '';
  if (crmCfg.regraAlterada) {
    const alta = crmLerRenda(crmCfg.regra.alta), minima = crmLerRenda(crmCfg.regra.minima);
    if (!alta || !minima) { crmCfg.erro = 'Confira as duas rendas da qualificação. Exemplo: 3.600'; renderConfiguracoes(); return; }
    const feito = await crmExecutar('crm_regra_salvar', { renda_alta: alta, renda_minima: minima, cidades_rm: crmCfg.regra.cidades.split(/[,;\n]/).map(c => c.trim()).filter(Boolean) }, {
      ok: 'Regra da nota salva.', historico: false,
      erro: (erro, msg) => { crmCfg.erro = msg; renderConfiguracoes(); }
    });
    if (!feito) return;
    crmCfg.regraAlterada = false;
    if (!crmCfg.alterado) { crmCfg = null; renderConfiguracoes(); return; }
  }
  const extra = {};
  if (crmCfg.aoVencer) {
    const voltas = Number(crmCfg.aoVencer.max_voltas);
    if (!(Number.isInteger(voltas) && voltas >= 0 && voltas <= 20)) { crmCfg.erro = 'Número de voltas na roleta: de 0 a 20 (0 = sem limite).'; renderConfiguracoes(); return; }
    extra.ao_vencer_regras = { excluir_dono: crmCfg.aoVencer.excluir_dono !== false, max_voltas: voltas, apos_limite: crmCfg.aoVencer.apos_limite, motivo_id: crmCfg.aoVencer.motivo_id };
  }
  const ok = await crmExecutar('crm_config_salvar', Object.assign({ etapas, motivos: crmCfg.motivos, mover }, extra), {
    ok: 'Configuração salva.', historico: false,
    erro: (erro, msg) => { crmCfg.erro = msg; renderConfiguracoes(); }
  });
  if (ok) { crmCfg = null; renderConfiguracoes(); }
}

function crmCfgRegraDigitar() {
  crmCfgLerCampos();
  crmCfg.regraAlterada = true;
  // Atualiza só a tabela, para não tirar o cursor do campo.
  const t = crmEl('crm-c-regra-tab');
  if (t) t.innerHTML = crmCfgRegraLinhas(crmCfg.regra);
  const d = crmEl('crm-c-desc');
  if (d) d.disabled = false;
}

function crmCfgRegraLinhas(r) {
  const alta = crmLerRenda(r.alta), minima = crmLerRenda(r.minima);
  const v = n => n ? crmEsc(crmRendaFmt(n)) : '…';
  const meio = `De ${v(minima)} até menos de ${v(alta)}`;
  const reg = 'Curitiba e região metropolitana';
  return [[3, `${v(alta)} ou mais`, reg, 'Limpo'], [2, `${v(alta)} ou mais`, reg, 'Sujo'], [2, meio, reg, 'Limpo'], [1, meio, reg, 'Sujo'],
    [0, `Abaixo de ${v(minima)}`, 'Qualquer', 'Qualquer'], [0, 'Qualquer', 'Fora de Curitiba e região', 'Qualquer']]
    .map(([n, a, b, c]) => `<tr><td>${crmNotaHtml(n)}</td><td>${a}</td><td>${b}</td><td>${c}</td></tr>`).join('');
}

function crmCfgQualHtml(c) {
  const motivo = id => (crmDados.motivos.find(m => Number(m.id) === Number(id)) || {}).nome;
  const nomes = [motivo(crmDados.regra.motivo_renda_id), motivo(crmDados.regra.motivo_regiao_id)].filter(Boolean).map(n => `“${crmEsc(n)}”`).join(' ou ');
  return `<div class="crm-card-cfg"><div class="crm-between pad"><div><div class="crm-cfg-t">Qualificação do lead</div><div class="muted sm">Vale para os próximos leads e quando alguém muda uma resposta. Quem já tem nota continua com ela.</div></div></div>
      <div class="crm-regra-in"><div class="crm-fld"><label for="crm-c-regra-alta">Renda para nota 3</label><input id="crm-c-regra-alta" class="crm-in" inputmode="decimal" value="${crmEsc(c.regra.alta)}" oninput="crmCfgRegraDigitar()"></div>
        <div class="crm-fld"><label for="crm-c-regra-minima">Renda mínima</label><input id="crm-c-regra-minima" class="crm-in" inputmode="decimal" value="${crmEsc(c.regra.minima)}" oninput="crmCfgRegraDigitar()"></div>
        <div class="crm-fld larga"><label for="crm-c-regra-cidades">Cidades da região metropolitana (além de Curitiba)</label><textarea id="crm-c-regra-cidades" class="crm-in" rows="4" oninput="crmCfgRegraDigitar()">${crmEsc(c.regra.cidades)}</textarea><span class="muted sm">Serve para reconhecer a cidade que a IA mandar. Cidade fora da lista entra sem nota, para alguém conferir.</span></div></div></div>
    <div class="crm-card-cfg"><div class="crm-between pad"><div><div class="crm-cfg-t">Como a nota é calculada</div><div class="muted sm">Se faltar uma resposta, o lead fica sem nota. Renda abaixo da mínima ou fora da região desqualifica direto.</div></div></div>
      <table class="crm-tbl crm-regra-t"><thead><tr><th>Resultado</th><th>Renda</th><th>Região</th><th>Nome</th></tr></thead><tbody id="crm-c-regra-tab">${crmCfgRegraLinhas(c.regra)}</tbody></table>
      <div class="crm-note">${crmIcone('alert')}<div>O lead desqualificado vai para Descartados${nomes ? ' com o motivo ' + nomes : ''}. Dá para reativar depois. Notas 1, 2 e 3 contam como qualificado no Marketing.</div></div></div>`;
}

// ---------- Ao expirar: o que acontece com o lead vencido em cada etapa ----------
const CRM_DIAS_SEMANA = [[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [7, 'Dom']];

function crmCfgPrazo(e) {
  const q = Number(e.qtd);
  return q + ' ' + ({ min: 'min', h: q === 1 ? 'hora' : 'horas', d: q === 1 ? 'dia' : 'dias' }[e.un] || '');
}

function crmCfgPodeAoVencer(e) { return e.tipo === 'andamento' && e.expira_regra !== 'nao_expira'; }

function crmCfgRoletaNome(id) {
  const rs = (crmDados.aoVencer && crmDados.aoVencer.roletas) || [];
  const r = id ? rs.find(x => Number(x.id) === Number(id)) : rs.find(x => x.padrao);
  return r ? r.nome : 'Roleta padrão';
}

// Texto curto da ação, para a linha da etapa e para o resumo.
function crmCfgAoVencerResumo(e) {
  if (!crmCfgPodeAoVencer(e)) return '';
  if (e.ao_vencer !== 'roleta') return 'Só marca como expirado';
  const destino = e.ao_vencer_etapa_id && crmCfg.etapas.find(x => Number(x.id) === Number(e.ao_vencer_etapa_id));
  return crmCfgRoletaNome(e.ao_vencer_roleta_id) + (destino && Number(destino.id) !== Number(e.id) ? ' → ' + destino.nome : '');
}

function crmCfgAcoesAbrir(i) {
  crmCfgLerCampos();
  const e = crmCfg.etapas[i];
  if (!e || !crmCfgPodeAoVencer(e)) return;
  const h = e.ao_vencer_horario;
  crmCfg.acoes = { i, ao_vencer: e.ao_vencer, roleta: e.ao_vencer_roleta_id || '', etapa: e.ao_vencer_etapa_id || '', horario: !!h,
    dias: h ? h.dias.slice() : [1, 2, 3, 4, 5], ini: h ? h.ini : '08:00', fim: h ? h.fim : '20:00', erro: '' };
  renderConfiguracoes();
}

function crmCfgAcoesFechar() { crmCfg.acoes = null; renderConfiguracoes(); }
function crmCfgAcoesFundo(ev) { if (ev && ev.target === ev.currentTarget) crmCfgAcoesFechar(); }

function crmCfgAcoesLer() {
  const a = crmCfg.acoes;
  const v = id => { const el = crmEl(id); return el ? el.value : null; };
  for (const [campo, id] of [['ao_vencer', 'crm-av-acao'], ['roleta', 'crm-av-roleta'], ['etapa', 'crm-av-etapa'], ['ini', 'crm-av-ini'], ['fim', 'crm-av-fim']]) {
    const x = v(id); if (x !== null) a[campo] = x;
  }
}

function crmCfgAcoesSet(campo, valor) {
  crmCfgAcoesLer();
  const a = crmCfg.acoes;
  if (campo === 'dia') a.dias = a.dias.includes(valor) ? a.dias.filter(d => d !== valor) : a.dias.concat(valor).sort();
  else if (campo === 'horario') a.horario = !a.horario;
  else a[campo] = valor;
  renderConfiguracoes();
}

function crmCfgAcoesSalvar() {
  crmCfgAcoesLer();
  const a = crmCfg.acoes, e = crmCfg.etapas[a.i];
  if (a.ao_vencer === 'roleta' && a.horario) {
    if (!a.dias.length) { a.erro = 'Escolha ao menos um dia.'; renderConfiguracoes(); return; }
    if (!(a.ini && a.fim && a.ini < a.fim)) { a.erro = 'O horário de início precisa ser antes do fim.'; renderConfiguracoes(); return; }
  }
  e.ao_vencer = a.ao_vencer === 'roleta' ? 'roleta' : 'marcar';
  e.ao_vencer_roleta_id = e.ao_vencer === 'roleta' && a.roleta ? Number(a.roleta) : null;
  e.ao_vencer_etapa_id = e.ao_vencer === 'roleta' && a.etapa ? Number(a.etapa) : null;
  e.ao_vencer_horario = e.ao_vencer === 'roleta' && a.horario ? { dias: a.dias.slice(), ini: a.ini, fim: a.fim } : null;
  crmCfg.acoes = null;
  crmCfg.alterado = true;
  crmCfgSalvar();
}

function crmCfgAcoesHtml(c) {
  const a = c.acoes, e = c.etapas[a.i];
  const roleta = a.ao_vencer === 'roleta';
  const roletas = (crmDados.aoVencer && crmDados.aoVencer.roletas) || [];
  const destinos = c.etapas.filter(x => x.id && x.ativa && x.tipo === 'andamento');
  const sel = (ok) => ok ? 'selected' : '';
  const dis = roleta ? '' : 'disabled';
  const tempo = e.expira_regra === 'apos_acao' ? crmCfgPrazo(e) + ' depois da data da ação' : crmCfgPrazo(e) + ' sem atualização';
  return `<div class="crm-modal-bg" onclick="crmCfgAcoesFundo(event)"><div class="crm-modal crm-av-modal" style="max-width:820px" role="dialog" aria-label="Ações ao expirar">
    <div class="crm-between"><div><div class="crm-h1 sm">Ações</div><div class="muted sm">${crmEsc(e.nome)} · expira com ${crmEsc(tempo)}</div></div><button type="button" class="crm-ibtn" onclick="crmCfgAcoesFechar()" title="Fechar">${crmIcone('x')}</button></div>
    <div class="crm-av-txt">Quando um lead expirar nesta etapa, o sistema faz sozinho o que estiver escolhido aqui.</div>
    ${a.erro ? `<div class="crm-aviso">${crmIcone('alert')}<div>${crmEsc(a.erro)}</div></div>` : ''}
    <div class="crm-av-g">
      <div class="crm-fld"><label for="crm-av-acao">Ação ao expirar</label><select id="crm-av-acao" class="crm-in" onchange="crmCfgAcoesSet('ao_vencer',this.value)"><option value="marcar" ${sel(!roleta)}>Só marcar como expirado</option><option value="roleta" ${sel(roleta)}>Mover para roleta</option></select></div>
      <div class="crm-fld"><label for="crm-av-roleta">Roleta</label><select id="crm-av-roleta" class="crm-in" ${dis}>${roletas.length ? roletas.map(r => `<option value="${r.padrao ? '' : r.id}" ${sel(r.padrao ? !a.roleta : String(a.roleta) === String(r.id))}>${crmEsc(r.nome)}${r.padrao ? ' (padrão)' : ''}${r.ativa === false ? ' · pausada' : ''}</option>`).join('') : '<option value="">Roleta padrão</option>'}</select></div>
      <div class="crm-fld"><label for="crm-av-etapa">Etapa do funil <span class="muted">(opcional)</span></label><select id="crm-av-etapa" class="crm-in" ${dis}><option value="">Continuar na etapa</option>${destinos.filter(x => Number(x.id) !== Number(e.id)).map(x => `<option value="${x.id}" ${sel(String(a.etapa) === String(x.id))}>${crmEsc(x.nome)}</option>`).join('')}</select></div>
    </div>
    <div class="crm-av-info">${roleta
      ? `O lead sai do corretor que deixou expirar e vai para quem está há mais tempo sem receber nessa roleta, no horário em que ela está aberta. Se o corretor atender enquanto o lead espera, ele continua com o lead. ${c.aoVencer ? (c.aoVencer.excluir_dono !== false ? 'Ele não volta para o mesmo corretor, a não ser que seja o único disponível.' : '') : ''}`
      : 'O lead fica com o mesmo corretor e só aparece em vermelho como expirado, como funciona hoje.'}</div>
    <div class="crm-av-hr ${roleta ? '' : 'off'}">
      <label class="crm-av-chk"><input type="checkbox" ${a.horario ? 'checked' : ''} ${dis} onchange="crmCfgAcoesSet('horario')"><span><b>Horário para a ação ao expirar</b><small class="muted">Definir dias e horários em que a ação pode acontecer. Fora deles, o lead espera.</small></span></label>
      ${roleta && a.horario ? `<div class="crm-av-dias">${CRM_DIAS_SEMANA.map(([n, t]) => `<button type="button" class="crm-chip ${a.dias.includes(n) ? 'gold' : ''}" onclick="crmCfgAcoesSet('dia',${n})">${t}</button>`).join('')}
        <span class="crm-av-de">das <input id="crm-av-ini" type="time" class="crm-in" value="${crmEsc(a.ini)}"> às <input id="crm-av-fim" type="time" class="crm-in" value="${crmEsc(a.fim)}"></span></div>` : ''}
    </div>
    <div class="crm-row end"><button type="button" class="crm-btn" onclick="crmCfgAcoesFechar()">Cancelar</button><button type="button" class="crm-btn gold" onclick="crmCfgAcoesSalvar()" ${crmSalvando ? 'disabled' : ''}>${crmIcone('check')}Salvar</button></div>
  </div></div>`;
}

function crmCfgAvSet(campo, valor) {
  crmCfgLerCampos();
  crmCfg.aoVencer[campo] = campo === 'excluir_dono' ? !crmCfg.aoVencer.excluir_dono : valor;
  crmCfg.alterado = true;
  renderConfiguracoes();
}

// Aba "Lead expirado": regras gerais + o que cada etapa faz.
function crmCfgExpiradoHtml(c) {
  if (!c.aoVencer) return `<div class="crm-card-cfg"><div class="pad"><div class="crm-cfg-t">Lead expirado</div><div class="muted sm" style="margin-top:6px">Falta rodar a atualização do banco para liberar esta parte.</div></div></div>`;
  const r = c.aoVencer;
  const motivos = crmDados.motivos.filter(m => m.ativo !== false);
  const linhas = c.etapas.filter(e => e.ativa).map(e => {
    const i = c.etapas.indexOf(e);
    const pode = crmCfgPodeAoVencer(e);
    const rol = pode && e.ao_vencer === 'roleta';
    const tempo = e.expira_regra === 'nao_expira' ? 'Não expira' : crmCfgPrazo(e) + ' ' + CRM_REGRAS[e.expira_regra];
    const hr = rol && e.ao_vencer_horario ? e.ao_vencer_horario.dias.map(d => CRM_DIAS_SEMANA[d - 1][1]).join(', ') + ' · ' + e.ao_vencer_horario.ini + ' às ' + e.ao_vencer_horario.fim : rol ? 'A qualquer hora' : '';
    return `<tr><td><span class="crm-dot" style="background:${crmEsc(e.cor)}"></span>${crmEsc(e.nome)}</td><td class="muted">${crmEsc(e.tipo === 'andamento' ? tempo : e.tipo === 'ganho' ? 'Venda' : 'Descartados')}</td>
      <td>${pode ? `<span class="crm-av-tag ${rol ? 'on' : ''}">${rol ? crmIcone('refresh') : ''}${crmEsc(crmCfgAoVencerResumo(e))}</span>${hr ? `<div class="muted sm">${crmEsc(hr)}</div>` : ''}` : '<span class="muted">—</span>'}</td>
      <td>${pode ? `<button class="crm-btn sm" onclick="crmCfgAcoesAbrir(${i})">${crmIcone('gear')}Ações</button>` : ''}</td></tr>`;
  }).join('');
  return `<div class="crm-card-cfg"><div class="crm-between pad"><div><div class="crm-cfg-t">O que acontece quando o lead expira</div><div class="muted sm">O prazo de cada etapa fica em Etapas do funil. Aqui você escolhe a ação. O sistema confere de minuto em minuto.</div></div></div>
      <table class="crm-tbl crm-av-t"><thead><tr><th>Etapa</th><th>Expira com</th><th>Ação ao expirar</th><th></th></tr></thead><tbody>${linhas}</tbody></table></div>
    <div class="crm-card-cfg"><div class="pad"><div class="crm-cfg-t">Regras da roleta para lead expirado</div><div class="muted sm">Valem para todas as etapas que mandam para a roleta.</div></div>
      <div class="crm-av-regras">
        <label class="crm-av-chk"><button type="button" class="crm-tg ${r.excluir_dono !== false ? 'on' : ''}" onclick="crmCfgAvSet('excluir_dono')" aria-label="Não devolver ao mesmo corretor"></button><span><b>Não devolver ao corretor que deixou expirar</b><small class="muted">Se ele for o único disponível na roleta, recebe mesmo assim.</small></span></label>
        <div class="crm-av-lin"><span>Cada lead pode passar pela roleta</span><input id="crm-c-av-voltas" class="crm-in" type="number" min="0" max="20" value="${crmEsc(r.max_voltas)}" oninput="crmCfg.alterado=true"><span>vezes seguidas sem atendimento <small class="muted">(0 = sem limite)</small></span></div>
        <div class="crm-av-lin"><span>Depois disso,</span><select class="crm-in" onchange="crmCfgAvSet('apos_limite',this.value)"><option value="descartar" ${r.apos_limite !== 'manter' ? 'selected' : ''}>vai para Descartados</option><option value="manter" ${r.apos_limite === 'manter' ? 'selected' : ''}>fica com o último corretor</option></select>
          ${r.apos_limite !== 'manter' ? `<span>com o motivo</span><select id="crm-c-av-motivo" class="crm-in" onchange="crmCfg.alterado=true">${motivos.map(m => `<option value="${m.id}" ${Number(r.motivo_id) === Number(m.id) ? 'selected' : ''}>${crmEsc(m.nome)}</option>`).join('')}</select>` : ''}</div>
      </div>
      <div class="crm-note">${crmIcone('alert')}<div>Se o corretor atender o lead (mudar etapa, anotar, marcar ação ou conversar), a contagem de voltas recomeça. Cada passagem fica no histórico do lead. As roletas e os corretores de cada uma ficam em IA > Roleta.</div></div></div>`;
}

function renderConfiguracoes() {
  const alvo = crmEl('configuracoes-content');
  if (!alvo) return;
  if (!crmPodeAcessar() || !crmPodeConfigurar) { alvo.innerHTML = ''; return; }
  if (!crmCarregado) { alvo.innerHTML = `<div class="crm-wrap"><div class="crm-vazio"><p>${crmErro ? crmEsc(crmErro) : 'Carregando…'}</p></div></div>`; return; }
  if (!crmCfg) crmCfgIniciar();
  const c = crmCfg;
  const ativasValidas = c.etapas.filter(e => e.ativa && e.id);
  const linhas = c.etapas.map((e, i) => {
    const leads = e.id ? crmCfgContarLeads(e.id) : 0;
    const sai = e.id && e.eraAtiva && !e.ativa;
    return `<div class="crm-stg-row ${e.ativa ? '' : 'off'}">
      <span class="crm-ord"><button onclick="crmCfgMover(${i},-1)" ${i === 0 ? 'disabled' : ''} title="Subir">${crmIcone('up')}</button><button onclick="crmCfgMover(${i},1)" ${i === c.etapas.length - 1 ? 'disabled' : ''} title="Descer">${crmIcone('down')}</button></span>
      <input type="color" id="crm-c-cor-${i}" class="crm-cor" value="${crmEsc(e.cor)}" onchange="crmCfg.alterado=true">
      <input id="crm-c-nome-${i}" class="crm-in" maxlength="60" value="${crmEsc(e.nome)}" oninput="crmCfg.alterado=true">
      <select class="crm-in ${e.tipo === 'ganho' ? 'grn' : e.tipo === 'perdido' ? 'red' : ''}" onchange="crmCfgSet(${i},'tipo',this.value)"><option value="andamento" ${e.tipo === 'andamento' ? 'selected' : ''}>Em andamento</option><option value="ganho" ${e.tipo === 'ganho' ? 'selected' : ''}>Ganho (venda)</option><option value="perdido" ${e.tipo === 'perdido' ? 'selected' : ''}>Perdido</option></select>
      <div class="crm-exp">${e.expira_regra === 'nao_expira' ? '' : `<input id="crm-c-qtd-${i}" class="crm-in" type="number" min="1" max="999" value="${crmEsc(e.qtd)}" oninput="crmCfg.alterado=true"><select class="crm-in" onchange="crmCfgSet(${i},'un',this.value)"><option value="min" ${e.un === 'min' ? 'selected' : ''}>min</option><option value="h" ${e.un === 'h' ? 'selected' : ''}>horas</option><option value="d" ${e.un === 'd' ? 'selected' : ''}>dias</option></select>`}<select class="crm-in" onchange="crmCfgSet(${i},'expira_regra',this.value)">${Object.entries(CRM_REGRAS).map(([k, v]) => `<option value="${k}" ${e.expira_regra === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      ${c.aoVencer ? (crmCfgPodeAoVencer(e) && e.id ? `<button class="crm-av-btn ${e.ao_vencer === 'roleta' ? 'on' : ''}" onclick="crmCfgAcoesAbrir(${i})" title="Ações ao expirar">${crmIcone(e.ao_vencer === 'roleta' ? 'refresh' : 'gear')}<span>${e.ao_vencer === 'roleta' ? 'Roleta' : 'Ações'}</span></button>` : '<span class="muted">—</span>') : ''}
      <span class="muted">${e.id ? leads + (leads === 1 ? ' lead' : ' leads') : 'nova'}</span>
      ${e.id ? `<button class="crm-tg ${e.ativa ? 'on' : ''}" onclick="crmCfgSet(${i},'ativa')" title="${e.ativa ? 'Desativar' : 'Ativar'}"></button>` : `<button class="crm-ibtn" onclick="crmCfgRemoverNova(${i})" title="Remover">${crmIcone('x')}</button>`}
      ${sai && leads ? `<div class="crm-mover">${crmIcone('alert')}Os ${leads} leads desta etapa vão para <select id="crm-c-mover-${i}" class="crm-in">${ativasValidas.map(a => `<option value="${a.id}" ${String(c.mover[e.id]) === String(a.id) ? 'selected' : ''}>${crmEsc(a.nome)}</option>`).join('')}</select></div>` : ''}
    </div>`;
  }).join('');
  const prev = c.etapas.filter(e => e.ativa).map(e => `<span style="color:${crmEsc(e.cor)};background:${crmEsc(e.cor)}1f;border-color:${crmEsc(e.cor)}55">${crmEsc(e.nome)}</span>`).join('');
  const motivos = c.motivos.map((m, i) => `<div class="crm-mot"><input id="crm-c-mot-${i}" class="crm-in" maxlength="80" value="${crmEsc(m.nome)}" placeholder="Motivo" oninput="crmCfg.alterado=true"><button class="crm-ibtn" onclick="crmCfgMotivo('remover',${i})" title="Remover">${crmIcone('x')}</button></div>`).join('');
  const etapasCard = `<div class="crm-card-cfg ${c.aoVencer ? 'crm-av-on' : ''}"><div class="crm-between pad"><div><div class="crm-cfg-t">Etapas do funil</div><div class="muted sm">Use as setas para mudar a ordem. O tipo diz ao relatório o que é venda e o que é perda, mesmo que vocês mudem os nomes.</div></div><button class="crm-btn sm" onclick="crmCfgNovaEtapa()">${crmIcone('plus')}Nova etapa</button></div>
    <div class="crm-stg-row h"><span></span><span></span><span>Etapa</span><span>Tipo</span><span>Expira quando</span>${c.aoVencer ? '<span>Ao expirar</span>' : ''}<span>Leads</span><span>Ativa</span></div>${linhas}
    <div class="crm-note">${crmIcone('alert')}<div>Etapa com leads não é apagada, só desativada. Ao desativar, escolha para qual etapa os leads dela vão. Deixe uma etapa ativa do tipo Ganho e uma do tipo Perdido.</div></div>
    <div class="crm-prev"><span class="muted">Como fica o funil:</span>${prev}</div></div>`;
  const motivosCard = `<div class="crm-card-cfg"><div class="crm-between pad"><div><div class="crm-cfg-t">Motivos de descarte</div><div class="muted sm">O corretor escolhe um ao descartar o lead. Vira relatório na aba Descartados.</div></div><button class="crm-btn sm" onclick="crmCfgMotivo('novo')">${crmIcone('plus')}Novo motivo</button></div><div class="crm-mots">${motivos || '<div class="muted">Nenhum motivo.</div>'}</div></div>`;
  const qualCard = c.regra ? crmCfgQualHtml(c) : '';
  alvo.innerHTML = `<div class="crm-wrap">
    <div class="crm-top"><div><div class="crm-row"><span class="crm-kick">Sistema</span><span class="crm-priv">CRM privado · só você vê</span></div><div class="crm-h1">Configurações</div><div class="muted sm">Só Dono e Diretor veem este item. Vale para todos assim que salvar.</div></div>
      <div class="crm-row"><button class="crm-btn" id="crm-c-desc" onclick="crmCfgDescartar()" ${c.alterado || c.regraAlterada ? '' : 'disabled'}>Descartar</button><button class="crm-btn gold" onclick="crmCfgSalvar()" ${crmSalvando ? 'disabled' : ''}>${crmIcone('check')}${crmSalvando ? 'Salvando…' : 'Salvar alterações'}</button></div></div>
    <div class="crm-tabs"><button class="on">${crmIcone('kan')}CRM</button></div>
    ${c.erro ? `<div class="crm-aviso">${crmIcone('alert')}<div>${crmEsc(c.erro)}</div></div>` : ''}
    <div class="crm-cfgwrap"><div class="crm-cfgnav"><button class="${crmCfgSec === 'etapas' ? 'on' : ''}" onclick="crmCfgSetSec('etapas')">${crmIcone('kan')}Etapas do funil</button><button class="${crmCfgSec === 'motivos' ? 'on' : ''}" onclick="crmCfgSetSec('motivos')">${crmIcone('xc')}Motivos de descarte</button>${c.regra ? `<button class="${crmCfgSec === 'qualificacao' ? 'on' : ''}" onclick="crmCfgSetSec('qualificacao')">${crmIcone('check')}Qualificação</button>` : ''}${c.aoVencer ? `<button class="${crmCfgSec === 'expirado' ? 'on' : ''}" onclick="crmCfgSetSec('expirado')">${crmIcone('refresh')}Lead expirado</button>` : '<span class="soon">Lead expirado<small>em breve</small></span>'}<span class="soon">Origens e campanhas<small>em breve</small></span><span class="soon">Etiquetas<small>em breve</small></span></div>
      <div class="crm-cfgcol">${crmCfgSec === 'motivos' ? motivosCard : crmCfgSec === 'qualificacao' && qualCard ? qualCard : crmCfgSec === 'expirado' ? crmCfgExpiradoHtml(c) : etapasCard}</div></div>
  </div>${c.acoes ? crmCfgAcoesHtml(c) : ''}`;
}

if (typeof zRegisterModule === 'function') {
  zRegisterModule('crm', { crmPodeAcessar, crmVerificarAcesso, crmLimpar, renderCrm, crmAoAbrirModulo, renderConfiguracoes, configuracoesAoAbrirModulo, crmSituacao, crmFiltrar });
}
