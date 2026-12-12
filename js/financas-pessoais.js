// FINANÇAS PESSOAIS
// Controle financeiro pessoal do dono: entradas, contas fixas e variáveis,
// investimentos, reserva de emergência, bens e dívidas, relatório em Excel.
// Não tem ligação com o Financeiro da empresa. Os dados vêm só da Edge
// Function usuario-self-service (actions fp_*), que libera apenas os usuários
// cadastrados em fp_acessos. Nada é guardado no localStorage.
// Classes pf-* dentro de #mod-financas-pessoais (fp-* já é usado pela Folha).

let pfPermitido = false;
let pfVerificandoAcesso = false;
let pfCarregando = false;
let pfCarregado = false;
let pfErro = '';
let pfSalvando = false;
let pfCarregadoEm = 0;
let pfAba = 'visao';
let pfMes = '';
let pfFiltro = 'tudo';
let pfBusca = '';
let pfDiaSel = '';
let pfAnoRel = 0;
let pfModal = null;
let pfDados = pfDadosVazios();
let pfSincronizando = false;
let pfSincAutoTentada = false;
const PF_SINC_AUTO_APOS_MS = 6 * 60 * 60 * 1000;
const PF_ATUALIZAR_APOS_MS = 60000;
const PF_PERFIS_QUE_CONSULTAM = ['dono', 'dir'];

const PF_ABAS = [
  { id: 'visao', nome: 'Visão 360', icone: 'grid' },
  { id: 'contas', nome: 'Contas do mês', icone: 'lista' },
  { id: 'calendario', nome: 'Calendário', icone: 'cal' },
  { id: 'invest', nome: 'Investimentos', icone: 'trend' },
  { id: 'reserva', nome: 'Reserva', icone: 'umb' },
  { id: 'relatorios', nome: 'Relatórios', icone: 'chart' },
  { id: 'config', nome: 'Categorias e contas fixas', icone: 'gear', direita: true }
];

const PF_ICONES = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  lista: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  trend: '<path d="M3 17l6-6 4 4 8-8"/><path d="M15 7h6v6"/>',
  umb: '<path d="M3 12a9 9 0 0 1 18 0z"/><path d="M12 12v7a2 2 0 0 0 4 0"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  voltar: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  xls: '<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 8l6 8M15 8l-6 8"/>',
  repeat: '<path d="M17 2l4 4-4 4"/><path d="M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4"/><path d="M21 13v2a3 3 0 0 1-3 3H3"/>',
  alerta: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/>',
  lixo: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  banco: '<path d="M3 10 12 4l9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  baixar: '<path d="M12 4v11m-5-5 5 5 5-5M4 20h16"/>',
  atualizar: '<path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/>'
};

const PF_MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const PF_MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const PF_CLASSES_ATIVO = { investimento: 'Investimento', reserva: 'Reserva de emergência', bem: 'Bem (imóvel, veículo…)', divida: 'Dívida' };
const PF_TIPOS_INVEST = ['Renda fixa', 'Tesouro Direto', 'Ações', 'FIIs', 'Fundos', 'Previdência', 'Cripto', 'Exterior', 'Outros'];
const PF_TIPOS_CONTA = { corrente: 'Conta corrente', poupanca: 'Poupança', cartao: 'Cartão de crédito', dinheiro: 'Dinheiro' };
const PF_CORES = ['#C99A2E', '#7FA8F0', '#4CC38A', '#B38BE0', '#E0705A', '#E5B04A', '#6FC7C7', '#8C6D27', '#D98CB3'];

function pfDadosVazios() {
  return { hoje: '', categorias: [], contas: [], recorrencias: [], lancamentos: [], ativos: [], movimentos: [], regras: [], config: {} };
}

// ---------- utilidades ----------
function pfEsc(valor) {
  return typeof zEscapeHtml === 'function' ? zEscapeHtml(valor) : String(valor == null ? '' : valor).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function pfIcone(nome, classe = '') {
  return `<svg class="pf-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${PF_ICONES[nome] || ''}</svg>`;
}

function pfNum(valor) {
  const n = Number(valor);
  return Number.isFinite(n) ? n : 0;
}

function pfMoeda(valor, opcoes = {}) {
  const n = pfNum(valor);
  const casas = opcoes.inteiro ? 0 : 2;
  const txt = Math.abs(n).toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
  const sinal = opcoes.sinal ? (n > 0 ? '+ ' : n < 0 ? '− ' : '') : (n < 0 ? '− ' : '');
  return `${sinal}${opcoes.semRS ? '' : 'R$ '}${txt}`;
}

function pfMoedaCurta(valor) {
  const n = pfNum(valor);
  if (Math.abs(n) >= 1e6) return `R$ ${(n / 1e6).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} mi`;
  if (Math.abs(n) >= 1e3) return `${(n / 1e3).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`;
  return n.toLocaleString('pt-BR', { maximumFractionDigits: 0 });
}

function pfParseValor(valor) {
  if (typeof valor === 'number') return valor;
  let t = String(valor || '').replace(/[^\d,.-]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

function pfValorCampo(valor) {
  const n = pfNum(valor);
  return n ? n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '';
}

function pfHoje() {
  if (pfDados.hoje) return pfDados.hoje;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pfMesAtual() {
  return pfHoje().slice(0, 7);
}

function pfSomarMeses(mes, qtd) {
  const [a, m] = mes.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1 + qtd, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function pfUltimoDia(mes) {
  const [a, m] = mes.split('-').map(Number);
  return `${mes}-${String(new Date(Date.UTC(a, m, 0)).getUTCDate()).padStart(2, '0')}`;
}

function pfNomeMes(mes, curto = false) {
  const [a, m] = mes.split('-').map(Number);
  return curto ? `${PF_MESES_CURTOS[m - 1]} ${a}` : `${PF_MESES[m - 1]} de ${a}`;
}

function pfDataBR(data, comAno = false) {
  if (!data) return '—';
  const [a, m, d] = String(data).slice(0, 10).split('-');
  return comAno ? `${d}/${m}/${a}` : `${d}/${m}`;
}

function pfDiasEntre(de, ate) {
  return Math.round((Date.parse(ate + 'T12:00:00Z') - Date.parse(de + 'T12:00:00Z')) / 86400000);
}

function pfSomarDias(data, dias) {
  return new Date(Date.parse(data + 'T12:00:00Z') + dias * 86400000).toISOString().slice(0, 10);
}

// ---------- acesso e carga ----------
function pfModuloVisivel() {
  const mod = typeof document !== 'undefined' && document.getElementById ? document.getElementById('mod-financas-pessoais') : null;
  return !!(mod && !mod.classList.contains('hidden'));
}

function pfPodeAcessar() {
  return !!pfPermitido;
}

async function pfInvocar(action, payload = {}) {
  if (typeof folhaPagamentoInvocarProtegido !== 'function') throw new Error('Serviço protegido indisponível.');
  return await folhaPagamentoInvocarProtegido(action, payload || {});
}

function pfAtualizarMenu() {
  const item = typeof document !== 'undefined' && document.getElementById ? document.getElementById('sb-financas-pessoais') : null;
  if (item) item.style.display = pfPermitido ? 'flex' : 'none';
}

// Depois do login pergunta ao servidor se este usuário pode ver o módulo
// (a lista é por pessoa, não por perfil) e mostra o item no menu.
async function pfVerificarAcesso() {
  if (pfVerificandoAcesso) return;
  if (typeof usuarioLogado === 'undefined' || !usuarioLogado) return;
  // Só Dono e Diretor perguntam ao servidor (evita uma chamada a mais no login
  // de todo corretor). Quem decide de verdade é a lista fp_acessos no servidor.
  const perfilReal = typeof getPerfil === 'function' ? getPerfil(usuarioLogado.perfil) : '';
  if (!PF_PERFIS_QUE_CONSULTAM.includes(perfilReal)) return;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ avisar: false })) return;
  pfVerificandoAcesso = true;
  try {
    const data = await pfInvocar('fp_acesso');
    pfPermitido = !!(data && data.permitido);
  } catch (erro) {
    console.warn('Finanças pessoais: não foi possível verificar o acesso.', erro);
    pfPermitido = false;
  } finally {
    pfVerificandoAcesso = false;
    pfAtualizarMenu();
  }
}

function pfLimpar() {
  pfPermitido = false;
  pfCarregado = false;
  pfCarregando = false;
  pfErro = '';
  pfModal = null;
  pfDados = pfDadosVazios();
  pfAtualizarMenu();
  const alvo = typeof document !== 'undefined' && document.getElementById ? document.getElementById('financas-pessoais-content') : null;
  if (alvo) alvo.innerHTML = '';
}

async function pfCarregar(opcoes = {}) {
  if (!pfPodeAcessar() || pfCarregando) return;
  const silencioso = !!opcoes.silencioso;
  pfCarregando = true;
  if (!silencioso) { pfErro = ''; if (pfModuloVisivel()) renderFinancasPessoais(); }
  try {
    const data = await pfInvocar('fp_carregar');
    pfDados = {
      hoje: String(data.hoje || ''),
      categorias: Array.isArray(data.categorias) ? data.categorias : [],
      contas: Array.isArray(data.contas) ? data.contas : [],
      recorrencias: Array.isArray(data.recorrencias) ? data.recorrencias : [],
      lancamentos: Array.isArray(data.lancamentos) ? data.lancamentos : [],
      ativos: Array.isArray(data.ativos) ? data.ativos : [],
      movimentos: Array.isArray(data.movimentos) ? data.movimentos : [],
      regras: Array.isArray(data.regras) ? data.regras : [],
      config: data.config || {}
    };
    pfCarregado = true;
    pfCarregadoEm = Date.now();
    pfErro = '';
    if (!pfMes) pfMes = pfMesAtual();
    if (!pfAnoRel) pfAnoRel = Number(pfMesAtual().slice(0, 4));
    pfSincronizarSeAntigo();
  } catch (erro) {
    console.error('Falha ao carregar finanças pessoais:', erro);
    if (!silencioso || !pfCarregado) pfErro = String(erro && erro.message || erro || 'Não foi possível carregar.');
  } finally {
    pfCarregando = false;
    if (pfModuloVisivel()) renderFinancasPessoais();
  }
}

function pfAoAbrirModulo() {
  if (!pfPodeAcessar()) { renderFinancasPessoais(); return; }
  if (!pfCarregado && !pfCarregando) { pfCarregar(); return; }
  renderFinancasPessoais();
  if (pfCarregado && !pfCarregando && Date.now() - pfCarregadoEm > PF_ATUALIZAR_APOS_MS) pfCarregar({ silencioso: true });
}

async function pfExecutar(action, payload, sucesso) {
  if (pfSalvando) return false;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ mensagem: 'Sem conexão com o Supabase. As finanças pessoais estão em modo consulta.' })) return false;
  pfSalvando = true;
  renderFinancasPessoais();
  try {
    await pfInvocar(action, payload);
    pfModal = null;
    if (sucesso && typeof showToast === 'function') showToast('✓', sucesso);
    pfSalvando = false;
    await pfCarregar({ silencioso: true });
    return true;
  } catch (erro) {
    console.error('Finanças pessoais:', action, erro);
    if (typeof showToast === 'function') showToast('⚠️', String(erro && erro.message || 'Não foi possível salvar.'));
    return false;
  } finally {
    pfSalvando = false;
    if (pfModuloVisivel()) renderFinancasPessoais();
  }
}

// ---------- Open Finance (MeuPluggy) ----------
function pfPluggyItens() {
  const v = pfDados.config && pfDados.config.pluggy_itens;
  return Array.isArray(v) ? v.filter(i => i && i.id) : [];
}

function pfPluggyUltimaSync() {
  const v = pfDados.config && pfDados.config.pluggy_ultima_sync;
  return v ? String(v) : '';
}

function pfPluggyErro() {
  const v = pfDados.config && pfDados.config.pluggy_ultimo_erro;
  return v && v.mensagem ? String(v.mensagem) : '';
}

// Ao abrir, busca o que chegou no banco se a última busca tem mais de 6 horas.
function pfSincronizarSeAntigo() {
  if (pfSincAutoTentada || pfSincronizando || !pfPluggyItens().length) return;
  const ultima = Date.parse(pfPluggyUltimaSync());
  if (ultima && Date.now() - ultima < PF_SINC_AUTO_APOS_MS) return;
  pfSincAutoTentada = true;
  setTimeout(() => pfSincronizarBancos({ silencioso: true }), 0);
}

async function pfSincronizarBancos(opcoes = {}) {
  if (pfSincronizando || !pfPodeAcessar()) return;
  pfSincronizando = true;
  if (pfModuloVisivel()) renderFinancasPessoais();
  try {
    const r = await pfInvocar('fp_pluggy_sincronizar');
    if (!opcoes.silencioso || r.novos) {
      const partes = [`${r.novos || 0} lançamento${r.novos === 1 ? '' : 's'} novo${r.novos === 1 ? '' : 's'}`];
      if (r.baixas) partes.push(`${r.baixas} conta${r.baixas === 1 ? '' : 's'} fixa${r.baixas === 1 ? '' : 's'} com baixa automática`);
      if (typeof showToast === 'function') showToast('✓', 'Bancos sincronizados: ' + partes.join(', ') + '.');
    }
  } catch (erro) {
    console.error('Finanças pessoais: sincronização', erro);
    if (!opcoes.silencioso && typeof showToast === 'function') showToast('⚠️', String(erro && erro.message || 'Não foi possível sincronizar os bancos.'));
  } finally {
    pfSincronizando = false;
    await pfCarregar({ silencioso: true });
  }
}

function pfAbrirConexao() {
  pfModal = { tipo: 'pluggy', itemId: '' };
  renderFinancasPessoais();
}

async function pfSalvarConexao(evento) {
  if (evento) evento.preventDefault();
  const itemId = pfLerCampo('pf-p-item').trim();
  if (!itemId) { showToast('⚠️', 'Cole o Item ID da conexão.'); return; }
  const ok = await pfExecutar('fp_pluggy_item', { item_id: itemId }, 'Conexão adicionada. Buscando os lançamentos…');
  if (ok) pfSincronizarBancos();
}

async function pfRemoverConexao(itemId) {
  if (typeof confirm === 'function' && !confirm('Parar de buscar os lançamentos desta conexão? O que já chegou continua aqui.')) return;
  await pfExecutar('fp_pluggy_item', { item_id: itemId, remover: true }, 'Conexão removida.');
}

function pfSemCategoriaDoBanco(mes) {
  return pfDoMes(mes).filter(l => l.origem === 'banco' && !l.categoria_id);
}

function pfCategorizarProximo() {
  const l = pfSemCategoriaDoBanco(pfMes)[0];
  if (l) pfEditarLancamento(l.id);
}

// ---------- cálculos ----------
function pfCategoria(id) {
  return pfDados.categorias.find(c => Number(c.id) === Number(id)) || null;
}

function pfConta(id) {
  return pfDados.contas.find(c => Number(c.id) === Number(id)) || null;
}

function pfLancamentosValidos() {
  return pfDados.lancamentos.filter(l => l.situacao !== 'cancelado');
}

function pfDoMes(mes) {
  return pfLancamentosValidos().filter(l => String(l.data).slice(0, 7) === mes);
}

function pfEhPago(l) {
  return l.situacao === 'pago';
}

function pfGrupoLanc(l) {
  if (l.tipo === 'entrada') return 'entradas';
  return l.recorrencia_id ? 'fixas' : 'variaveis';
}

function pfSoma(lista) {
  return lista.reduce((t, l) => t + pfNum(l.valor), 0);
}

function pfMovimentosAtivo(id) {
  return pfDados.movimentos
    .filter(m => Number(m.ativo_id) === Number(id))
    .sort((a, b) => String(a.data).localeCompare(String(b.data)) || Number(a.id) - Number(b.id));
}

// Valor do ativo numa data: última foto de saldo + aportes − resgates depois dela.
function pfValorAtivoEm(ativo, data) {
  let valor = 0;
  let aplicado = 0;
  let temSaldo = false;
  for (const m of pfMovimentosAtivo(ativo.id)) {
    if (String(m.data) > data) break;
    const v = pfNum(m.valor);
    if (m.tipo === 'saldo') { valor = v; temSaldo = true; }
    else if (m.tipo === 'aporte') { valor += v; aplicado += v; }
    else if (m.tipo === 'resgate') { valor -= v; aplicado -= v; }
  }
  return { valor: Math.max(valor, 0), aplicado, temSaldo };
}

function pfUltimaAtualizacao(ativo) {
  const movs = pfMovimentosAtivo(ativo.id);
  return movs.length ? movs[movs.length - 1].data : '';
}

function pfAtivosAtivos(classe) {
  return pfDados.ativos.filter(a => a.ativo !== false && (!classe || a.classe === classe));
}

function pfSaldoContaEm(conta, data) {
  // Conta ligada ao banco: hoje vale o saldo que o banco informou.
  if (conta.saldo_banco !== null && conta.saldo_banco !== undefined && conta.saldo_banco !== '' && data >= pfHoje()) return pfNum(conta.saldo_banco);
  let saldo = pfNum(conta.saldo_inicial);
  const desde = conta.saldo_inicial_em || '';
  for (const l of pfLancamentosValidos()) {
    if (Number(l.conta_id) !== Number(conta.id) || !pfEhPago(l)) continue;
    const quando = String(l.pago_em || l.data);
    if (quando > data || (desde && quando < desde)) continue;
    saldo += l.tipo === 'entrada' ? pfNum(l.valor) : -pfNum(l.valor);
  }
  return saldo;
}

function pfPatrimonioEm(data) {
  const contas = pfDados.contas.filter(c => c.ativa !== false && c.tipo !== 'cartao').reduce((t, c) => t + pfSaldoContaEm(c, data), 0);
  const soma = classe => pfAtivosAtivos(classe).reduce((t, a) => t + pfValorAtivoEm(a, data).valor, 0);
  const investimentos = soma('investimento');
  const reserva = soma('reserva');
  const bens = soma('bem');
  const dividas = soma('divida');
  return { contas, investimentos, reserva, bens, dividas, total: contas + investimentos + reserva + bens - dividas };
}

function pfInvestidoNoMes(mes) {
  const ids = new Set(pfDados.ativos.filter(a => a.classe === 'investimento' || a.classe === 'reserva').map(a => Number(a.id)));
  return pfDados.movimentos
    .filter(m => ids.has(Number(m.ativo_id)) && String(m.data).slice(0, 7) === mes)
    .reduce((t, m) => t + (m.tipo === 'aporte' ? pfNum(m.valor) : m.tipo === 'resgate' ? -pfNum(m.valor) : 0), 0);
}

// Custo de vida: média das saídas dos últimos 6 meses fechados que têm
// lançamento; sem histórico, usa as saídas previstas do mês atual.
function pfCustoDeVida() {
  const atual = pfMesAtual();
  const totais = [];
  for (let i = 1; i <= 6; i++) {
    const mes = pfSomarMeses(atual, -i);
    const saidas = pfDoMes(mes).filter(l => l.tipo === 'saida');
    if (saidas.length) totais.push(pfSoma(saidas));
  }
  if (totais.length) return { valor: totais.reduce((a, b) => a + b, 0) / totais.length, meses: totais.length };
  return { valor: pfSoma(pfDoMes(atual).filter(l => l.tipo === 'saida')), meses: 0 };
}

function pfMetaReservaMeses() {
  const n = Number(pfDados.config && pfDados.config.meta_reserva_meses);
  return Number.isFinite(n) && n > 0 ? n : 6;
}

function pfResumoMes(mes) {
  const lista = pfDoMes(mes);
  const entradas = lista.filter(l => l.tipo === 'entrada');
  const saidas = lista.filter(l => l.tipo === 'saida');
  const fixas = saidas.filter(l => l.recorrencia_id);
  const variaveis = saidas.filter(l => !l.recorrencia_id);
  const entrou = pfSoma(entradas.filter(pfEhPago));
  const aReceber = pfSoma(entradas.filter(l => !pfEhPago(l)));
  const saiu = pfSoma(saidas.filter(pfEhPago));
  const aPagar = pfSoma(saidas.filter(l => !pfEhPago(l)));
  const investido = pfInvestidoNoMes(mes);
  const rendaTotal = pfSoma(entradas);
  return {
    lista, entradas, saidas, fixas, variaveis,
    entrou, aReceber, saiu, aPagar, investido,
    rendaTotal,
    saidaTotal: pfSoma(saidas),
    fixasTotal: pfSoma(fixas),
    variaveisTotal: pfSoma(variaveis),
    sobrou: entrou - saiu,
    vaiSobrar: rendaTotal - pfSoma(saidas) - investido
  };
}

function pfReserva() {
  const custo = pfCustoDeVida();
  const valor = pfAtivosAtivos('reserva').reduce((t, a) => t + pfValorAtivoEm(a, pfHoje()).valor, 0);
  const metaMeses = pfMetaReservaMeses();
  const meta = metaMeses * custo.valor;
  return { valor, custo: custo.valor, custoMeses: custo.meses, meses: custo.valor > 0 ? valor / custo.valor : 0, metaMeses, meta, falta: Math.max(meta - valor, 0) };
}

// ---------- navegação ----------
function pfSetAba(aba) {
  pfAba = PF_ABAS.some(a => a.id === aba) ? aba : 'visao';
  pfModal = null;
  renderFinancasPessoais();
}

function pfMudarMes(delta) {
  pfMes = delta === 0 ? pfMesAtual() : pfSomarMeses(pfMes || pfMesAtual(), delta);
  pfDiaSel = '';
  renderFinancasPessoais();
}

function pfSetFiltro(filtro) {
  pfFiltro = filtro;
  renderFinancasPessoais();
}

function pfSetBusca(valor) {
  pfBusca = String(valor || '');
  const pos = (document.activeElement && document.activeElement.selectionStart) || pfBusca.length;
  renderFinancasPessoais();
  const campo = document.getElementById('pf-busca');
  if (campo) { campo.focus(); try { campo.setSelectionRange(pos, pos); } catch (e) {} }
}

function pfSelecionarDia(data) {
  pfDiaSel = pfDiaSel === data ? '' : data;
  renderFinancasPessoais();
}

function pfMudarAnoRel(delta) {
  pfAnoRel = (pfAnoRel || Number(pfMesAtual().slice(0, 4))) + delta;
  renderFinancasPessoais();
}

function pfFecharModal() {
  if (pfSalvando) return;
  pfModal = null;
  renderFinancasPessoais();
}

function pfFecharModalFundo(evento) {
  if (evento && evento.target && evento.target.classList && evento.target.classList.contains('pf-modal-bg')) pfFecharModal();
}

// ---------- ações ----------
function pfAbrirNovoLancamento(tipo = 'saida', data = '') {
  const hoje = pfHoje();
  const padrao = data || (pfMes && pfMes !== pfMesAtual() ? `${pfMes}-01` : hoje);
  pfModal = { tipo: 'lanc', lanc: { tipo, descricao: '', valor: '', data: padrao, situacao: padrao <= hoje ? 'pago' : 'previsto', categoria_id: '', conta_id: '', observacao: '' }, frequencia: 'unica', parcelas: 2, ativoId: '' };
  renderFinancasPessoais();
}

function pfEditarLancamento(id) {
  const l = pfDados.lancamentos.find(x => Number(x.id) === Number(id));
  if (!l) return;
  pfModal = { tipo: 'lanc', id: l.id, lanc: { ...l }, frequencia: 'unica', parcelas: 2, lembrar: l.origem === 'banco' && !l.categoria_id };
  renderFinancasPessoais();
}

function pfLerCampo(id) {
  const el = document.getElementById(id);
  return el ? el.value : '';
}

function pfCapturarFormLanc() {
  if (!pfModal || pfModal.tipo !== 'lanc') return;
  const l = pfModal.lanc;
  ['descricao', 'data', 'categoria_id', 'conta_id', 'observacao'].forEach(c => {
    const el = document.getElementById('pf-l-' + c);
    if (el) l[c] = el.value;
  });
  const v = document.getElementById('pf-l-valor');
  if (v) l.valor = v.value;
  const p = document.getElementById('pf-l-parcelas');
  if (p) pfModal.parcelas = Number(p.value) || 2;
  const a = document.getElementById('pf-l-ativo');
  if (a) pfModal.ativoId = a.value;
  const lem = document.getElementById('pf-l-lembrar');
  if (lem) pfModal.lembrar = lem.checked;
}

function pfSetCampoModal(campo, valor) {
  if (!pfModal) return;
  pfCapturarFormLanc();
  if (campo === 'tipo') {
    pfModal.lanc.tipo = valor;
    pfModal.lanc.categoria_id = '';
  } else if (campo === 'frequencia') pfModal.frequencia = valor;
  else if (campo === 'situacao') pfModal.lanc.situacao = valor;
  renderFinancasPessoais();
}

async function pfSalvarLancamento(evento) {
  if (evento) evento.preventDefault();
  if (!pfModal) return;
  pfCapturarFormLanc();
  const l = pfModal.lanc;
  const valor = pfParseValor(l.valor);
  if (l.tipo === 'investi') {
    if (!pfModal.ativoId) { showToast('⚠️', 'Escolha a aplicação que recebeu o dinheiro.'); return; }
    if (!(valor > 0) || !l.data) { showToast('⚠️', 'Informe valor e data.'); return; }
    await pfExecutar('fp_salvar_cadastro', { tabela: 'fp_ativo_movimentos', dados: { ativo_id: pfModal.ativoId, tipo: 'aporte', data: l.data, valor, observacao: l.descricao } }, 'Aporte registrado.');
    return;
  }
  if (!String(l.descricao || '').trim() || !(valor > 0) || !l.data) { showToast('⚠️', 'Preencha descrição, valor e data.'); return; }
  // Lançamento do banco: guarda a regra antes, para valer também para os iguais.
  if (pfModal.id && l.origem === 'banco' && pfModal.lembrar && l.categoria_id) {
    try { await pfInvocar('fp_salvar_cadastro', { tabela: 'fp_regras', dados: { contem: String(l.descricao).trim().slice(0, 80), categoria_id: l.categoria_id } }); }
    catch (erro) { console.error('Finanças pessoais: regra', erro); }
  }
  await pfExecutar('fp_salvar_lancamento', {
    id: pfModal.id || null,
    frequencia: pfModal.id ? 'unica' : pfModal.frequencia,
    parcelas: pfModal.parcelas,
    lancamento: { tipo: l.tipo, descricao: l.descricao, valor, data: l.data, situacao: l.situacao, pago_em: l.situacao === 'pago' ? (l.pago_em || (l.data <= pfHoje() ? l.data : pfHoje())) : null, categoria_id: l.categoria_id || null, conta_id: l.conta_id || null, observacao: l.observacao }
  }, pfModal.id ? 'Lançamento atualizado.' : 'Lançamento salvo.');
}

async function pfAlternarPago(id) {
  const l = pfDados.lancamentos.find(x => Number(x.id) === Number(id));
  if (!l) return;
  const pago = !pfEhPago(l);
  const hoje = pfHoje();
  // Otimista: marca na hora e confirma no servidor.
  l.situacao = pago ? 'pago' : 'previsto';
  l.pago_em = pago ? (l.data < hoje ? l.data : hoje) : null;
  renderFinancasPessoais();
  try {
    await pfInvocar('fp_baixar_lancamento', { id, pago, pago_em: l.pago_em });
  } catch (erro) {
    showToast('⚠️', String(erro && erro.message || 'Não foi possível dar baixa.'));
    await pfCarregar({ silencioso: true });
  }
}

function pfPedirExclusao(id) {
  if (!pfModal) return;
  pfCapturarFormLanc();
  pfModal.confirmarExclusao = true;
  renderFinancasPessoais();
}

async function pfExcluirLancamento(id, proximos = false) {
  await pfExecutar('fp_excluir_lancamento', { id, proximos }, 'Lançamento excluído.');
}

// cadastros (ativos, contas, categorias, contas fixas)
function pfAbrirAtivo(classe = 'investimento', id = null) {
  const a = id ? pfDados.ativos.find(x => Number(x.id) === Number(id)) : null;
  pfModal = { tipo: 'ativo', id: a ? a.id : null, dados: a ? { ...a } : { classe, nome: '', tipo: classe === 'investimento' ? 'Renda fixa' : '', instituicao: '', liquidez: classe === 'reserva' ? 'Diária' : '' }, valorInicial: '' };
  renderFinancasPessoais();
}

async function pfSalvarAtivo(evento) {
  if (evento) evento.preventDefault();
  if (!pfModal) return;
  const dados = { classe: pfLerCampo('pf-a-classe'), nome: pfLerCampo('pf-a-nome'), tipo: pfLerCampo('pf-a-tipo'), instituicao: pfLerCampo('pf-a-inst'), liquidez: pfLerCampo('pf-a-liq'), ativo: true };
  const valorInicial = pfParseValor(pfLerCampo('pf-a-valor'));
  const dataInicial = pfLerCampo('pf-a-data') || pfHoje();
  if (!dados.nome.trim()) { showToast('⚠️', 'Dê um nome.'); return; }
  if (pfSalvando) return;
  pfSalvando = true;
  renderFinancasPessoais();
  try {
    const r = await pfInvocar('fp_salvar_cadastro', { tabela: 'fp_ativos', id: pfModal.id || null, dados });
    if (!pfModal.id && valorInicial > 0 && r && r.id) {
      await pfInvocar('fp_salvar_cadastro', { tabela: 'fp_ativo_movimentos', dados: { ativo_id: r.id, tipo: dados.classe === 'bem' || dados.classe === 'divida' ? 'saldo' : 'aporte', data: dataInicial, valor: valorInicial, observacao: 'Valor inicial' } });
    }
    pfModal = null;
    showToast('✓', 'Salvo.');
  } catch (erro) {
    showToast('⚠️', String(erro && erro.message || 'Não foi possível salvar.'));
  } finally {
    pfSalvando = false;
    await pfCarregar({ silencioso: true });
  }
}

async function pfExcluirAtivo(id) {
  const a = pfDados.ativos.find(x => Number(x.id) === Number(id));
  if (!a || !window.confirm(`Excluir "${a.nome}" e todo o histórico de valores?`)) return;
  await pfExecutar('fp_excluir_cadastro', { tabela: 'fp_ativos', id }, 'Excluído.');
}

function pfAbrirMovimento(ativoId, tipo = 'aporte') {
  const a = pfDados.ativos.find(x => Number(x.id) === Number(ativoId));
  if (!a) return;
  pfModal = { tipo: 'mov', ativoId: a.id, movTipo: tipo };
  renderFinancasPessoais();
}

async function pfSalvarMovimento(evento) {
  if (evento) evento.preventDefault();
  if (!pfModal) return;
  const valor = pfParseValor(pfLerCampo('pf-m-valor'));
  const data = pfLerCampo('pf-m-data');
  if (!(valor >= 0) || !data || (pfModal.movTipo !== 'saldo' && !(valor > 0))) { showToast('⚠️', 'Informe valor e data.'); return; }
  const msg = { aporte: 'Aporte registrado.', resgate: 'Resgate registrado.', saldo: 'Saldo atualizado.' }[pfModal.movTipo];
  await pfExecutar('fp_salvar_cadastro', { tabela: 'fp_ativo_movimentos', dados: { ativo_id: pfModal.ativoId, tipo: pfModal.movTipo, data, valor, observacao: pfLerCampo('pf-m-obs') } }, msg);
}

async function pfExcluirMovimento(id) {
  if (!window.confirm('Excluir este registro do histórico?')) return;
  await pfExecutar('fp_excluir_cadastro', { tabela: 'fp_ativo_movimentos', id }, 'Registro excluído.');
}

function pfAbrirHistorico(ativoId) {
  pfModal = { tipo: 'hist', ativoId };
  renderFinancasPessoais();
}

// Atualizar saldos do mês: uma tela com todas as aplicações de uma vez.
function pfAbrirAtualizarSaldos(classe) {
  pfModal = { tipo: 'saldos', classe };
  renderFinancasPessoais();
}

async function pfSalvarSaldos(evento) {
  if (evento) evento.preventDefault();
  if (!pfModal || pfSalvando) return;
  const data = pfLerCampo('pf-s-data') || pfHoje();
  const itens = [];
  document.querySelectorAll('[data-pf-saldo]').forEach(el => {
    const v = pfParseValor(el.value);
    if (String(el.value).trim() !== '' && v >= 0) itens.push({ ativo_id: el.getAttribute('data-pf-saldo'), valor: v });
  });
  if (!itens.length) { showToast('⚠️', 'Preencha pelo menos um saldo.'); return; }
  pfSalvando = true;
  renderFinancasPessoais();
  try {
    for (const item of itens) {
      await pfInvocar('fp_salvar_cadastro', { tabela: 'fp_ativo_movimentos', dados: { ativo_id: item.ativo_id, tipo: 'saldo', data, valor: item.valor } });
    }
    pfModal = null;
    showToast('✓', `${itens.length} saldo(s) atualizado(s).`);
  } catch (erro) {
    showToast('⚠️', String(erro && erro.message || 'Não foi possível salvar.'));
  } finally {
    pfSalvando = false;
    await pfCarregar({ silencioso: true });
  }
}

async function pfSalvarMetaReserva(meses) {
  pfDados.config.meta_reserva_meses = meses;
  renderFinancasPessoais();
  try {
    await pfInvocar('fp_salvar_config', { chave: 'meta_reserva_meses', valor: meses });
  } catch (erro) {
    showToast('⚠️', String(erro && erro.message || 'Não foi possível salvar a meta.'));
    await pfCarregar({ silencioso: true });
  }
}

function pfAbrirConta(id = null) {
  const c = id ? pfConta(id) : null;
  pfModal = { tipo: 'conta', id: c ? c.id : null, dados: c ? { ...c } : { nome: '', tipo: 'corrente', instituicao: '', saldo_inicial: '', saldo_inicial_em: pfHoje() } };
  renderFinancasPessoais();
}

async function pfSalvarConta(evento) {
  if (evento) evento.preventDefault();
  const dados = { nome: pfLerCampo('pf-c-nome'), tipo: pfLerCampo('pf-c-tipo'), instituicao: pfLerCampo('pf-c-inst'), saldo_inicial: pfParseValor(pfLerCampo('pf-c-saldo')) || 0, saldo_inicial_em: pfLerCampo('pf-c-data') || null, ativa: true };
  if (!dados.nome.trim()) { showToast('⚠️', 'Dê um nome à conta.'); return; }
  await pfExecutar('fp_salvar_cadastro', { tabela: 'fp_contas', id: pfModal && pfModal.id || null, dados }, 'Conta salva.');
}

async function pfExcluirConta(id) {
  const c = pfConta(id);
  if (!c || !window.confirm(`Remover a conta "${c.nome}"? Se tiver lançamentos, ela só fica inativa.`)) return;
  await pfExecutar('fp_excluir_cadastro', { tabela: 'fp_contas', id }, 'Conta removida.');
}

function pfAbrirCategoria(id = null, tipo = 'saida') {
  const c = id ? pfCategoria(id) : null;
  pfModal = { tipo: 'cat', id: c ? c.id : null, dados: c ? { ...c } : { tipo, grupo: '', nome: '', orcamento: '' } };
  renderFinancasPessoais();
}

async function pfSalvarCategoria(evento) {
  if (evento) evento.preventDefault();
  const orc = pfLerCampo('pf-k-orc');
  const dados = { tipo: pfLerCampo('pf-k-tipo'), grupo: pfLerCampo('pf-k-grupo'), nome: pfLerCampo('pf-k-nome'), orcamento: String(orc).trim() === '' ? null : pfParseValor(orc), ativa: true, ordem: pfModal && pfModal.dados && pfModal.dados.ordem || 50 };
  if (!dados.grupo.trim() || !dados.nome.trim()) { showToast('⚠️', 'Preencha grupo e nome.'); return; }
  await pfExecutar('fp_salvar_cadastro', { tabela: 'fp_categorias', id: pfModal && pfModal.id || null, dados }, 'Categoria salva.');
}

async function pfExcluirCategoria(id) {
  const c = pfCategoria(id);
  if (!c || !window.confirm(`Remover a categoria "${c.nome}"? Se já tiver lançamentos, ela só fica inativa.`)) return;
  await pfExecutar('fp_excluir_cadastro', { tabela: 'fp_categorias', id }, 'Categoria removida.');
}

function pfAbrirRecorrencia(id = null) {
  const r = id ? pfDados.recorrencias.find(x => Number(x.id) === Number(id)) : null;
  pfModal = { tipo: 'rec', id: r ? r.id : null, dados: r ? { ...r } : { tipo: 'saida', descricao: '', valor: '', dia: 10, categoria_id: '', conta_id: '', inicio: `${pfMesAtual()}-01`, fim: '' } };
  renderFinancasPessoais();
}

async function pfSalvarRecorrencia(evento) {
  if (evento) evento.preventDefault();
  const fimMes = pfLerCampo('pf-r-fim');
  const dados = {
    tipo: pfLerCampo('pf-r-tipo'),
    descricao: pfLerCampo('pf-r-desc'),
    valor: pfParseValor(pfLerCampo('pf-r-valor')),
    dia: Number(pfLerCampo('pf-r-dia')),
    categoria_id: pfLerCampo('pf-r-cat') || null,
    conta_id: pfLerCampo('pf-r-conta') || null,
    inicio: (pfLerCampo('pf-r-inicio') || pfMesAtual()) + '-01',
    fim: fimMes ? fimMes + '-01' : null,
    ativa: true
  };
  if (!dados.descricao.trim() || !(dados.valor > 0) || !(dados.dia >= 1 && dados.dia <= 31)) { showToast('⚠️', 'Preencha descrição, valor e dia (1 a 31).'); return; }
  await pfExecutar('fp_salvar_recorrencia', { id: pfModal && pfModal.id || null, recorrencia: dados }, 'Conta fixa salva.');
}

async function pfEncerrarRecorrencia(id) {
  const r = pfDados.recorrencias.find(x => Number(x.id) === Number(id));
  if (!r || !window.confirm(`Encerrar "${r.descricao}"? Os meses a partir deste que ainda não foram pagos serão removidos.`)) return;
  await pfExecutar('fp_salvar_recorrencia', { id, recorrencia: { ...r, fim: pfSomarMeses(pfMesAtual(), -1) + '-01' < String(r.inicio) ? null : pfSomarMeses(pfMesAtual(), -1) + '-01', ativa: false } }, 'Conta fixa encerrada.');
}

// ---------- Excel ----------
function pfAbrirExcel() {
  pfModal = { tipo: 'excel', periodo: 'ano', abas: { resumo: true, mesames: true, lanc: true, fixas: true, invest: true, reserva: true } };
  renderFinancasPessoais();
}

function pfSetPeriodoExcel(periodo) {
  if (!pfModal) return;
  pfModal.periodo = periodo;
  renderFinancasPessoais();
}

function pfAlternarAbaExcel(aba) {
  if (!pfModal) return;
  pfModal.abas[aba] = !pfModal.abas[aba];
  renderFinancasPessoais();
}

function pfPeriodoExcel(periodo) {
  const atual = pfMes || pfMesAtual();
  if (periodo === 'mes') return [atual];
  if (periodo === '3m') return [pfSomarMeses(atual, -2), pfSomarMeses(atual, -1), atual];
  if (periodo === '12m') return Array.from({ length: 12 }, (_, i) => pfSomarMeses(atual, i - 11));
  const ano = atual.slice(0, 4);
  return Array.from({ length: 12 }, (_, i) => `${ano}-${String(i + 1).padStart(2, '0')}`);
}

function pfLinhasMesAMes(meses) {
  const linhas = [];
  const cab = ['Tipo', 'Grupo', 'Categoria', ...meses.map(m => pfNomeMes(m, true)), 'Total', 'Média/mês'];
  linhas.push(cab);
  const blocos = [['entrada', 'Entradas'], ['saida', 'Saídas']];
  const totaisPorTipo = {};
  for (const [tipo, rotulo] of blocos) {
    const porCat = new Map();
    for (const l of pfLancamentosValidos()) {
      if (l.tipo !== tipo) continue;
      const mes = String(l.data).slice(0, 7);
      const idx = meses.indexOf(mes);
      if (idx < 0) continue;
      const cat = pfCategoria(l.categoria_id);
      const chave = cat ? `${cat.grupo}|${cat.nome}` : 'Sem categoria|Sem categoria';
      if (!porCat.has(chave)) porCat.set(chave, new Array(meses.length).fill(0));
      porCat.get(chave)[idx] += pfNum(l.valor);
    }
    const tot = new Array(meses.length).fill(0);
    [...porCat.entries()].sort((a, b) => a[0].localeCompare(b[0], 'pt-BR')).forEach(([chave, vals]) => {
      const [grupo, nome] = chave.split('|');
      const soma = vals.reduce((a, b) => a + b, 0);
      vals.forEach((v, i) => { tot[i] += v; });
      linhas.push([rotulo, grupo, nome, ...vals.map(v => Math.round(v * 100) / 100), Math.round(soma * 100) / 100, Math.round(soma / meses.length * 100) / 100]);
    });
    const somaTot = tot.reduce((a, b) => a + b, 0);
    linhas.push([`Total ${rotulo.toLowerCase()}`, '', '', ...tot.map(v => Math.round(v * 100) / 100), Math.round(somaTot * 100) / 100, Math.round(somaTot / meses.length * 100) / 100]);
    totaisPorTipo[tipo] = tot;
  }
  const sobra = meses.map((_, i) => (totaisPorTipo.entrada[i] || 0) - (totaisPorTipo.saida[i] || 0));
  const somaSobra = sobra.reduce((a, b) => a + b, 0);
  linhas.push(['Sobrou', '', '', ...sobra.map(v => Math.round(v * 100) / 100), Math.round(somaSobra * 100) / 100, Math.round(somaSobra / meses.length * 100) / 100]);
  return linhas;
}

function pfExportarExcel() {
  if (typeof XLSX === 'undefined') { showToast('⚠️', 'Biblioteca de Excel não carregou. Recarregue a página.'); return; }
  const cfg = pfModal || { periodo: 'ano', abas: { resumo: true, mesames: true, lanc: true, fixas: true, invest: true, reserva: true } };
  const meses = pfPeriodoExcel(cfg.periodo);
  const wb = XLSX.utils.book_new();
  const add = (nome, linhas, larguras) => {
    const ws = XLSX.utils.aoa_to_sheet(linhas);
    if (larguras) ws['!cols'] = larguras.map(w => ({ wch: w }));
    XLSX.utils.book_append_sheet(wb, ws, nome);
  };
  const hoje = pfHoje();
  if (cfg.abas.resumo) {
    const p = pfPatrimonioEm(hoje);
    const r = pfReserva();
    const linhas = [['Finanças pessoais — resumo 360', ''], ['Gerado em', pfDataBR(hoje, true)], [], ['Patrimônio', 'Valor (R$)'],
      ['Contas e carteira', p.contas], ['Investimentos', p.investimentos], ['Reserva de emergência', p.reserva], ['Imóveis e veículos', p.bens], ['Dívidas', -p.dividas], ['Patrimônio líquido', p.total], [],
      ['Reserva de emergência', ''], ['Guardado (R$)', r.valor], ['Custo de vida por mês (R$)', Math.round(r.custo * 100) / 100], ['Meses cobertos', Math.round(r.meses * 10) / 10], ['Meta (meses)', r.metaMeses], ['Falta para a meta (R$)', Math.round(r.falta * 100) / 100], [],
      ['Mês', 'Entrou (R$)', 'Saiu (R$)', 'Sobrou (R$)', 'Investido (R$)']];
    meses.forEach(m => { const s = pfResumoMes(m); linhas.push([pfNomeMes(m, true), pfSoma(s.entradas), s.saidaTotal, pfSoma(s.entradas) - s.saidaTotal, s.investido]); });
    add('Resumo 360', linhas, [30, 16, 16, 16, 16]);
  }
  if (cfg.abas.mesames) add('Mês a mês', pfLinhasMesAMes(meses), [10, 16, 26, ...meses.map(() => 12), 14, 12]);
  if (cfg.abas.lanc) {
    const linhas = [['Data', 'Tipo', 'Descrição', 'Grupo', 'Categoria', 'Conta', 'Fixa/variável', 'Situação', 'Pago em', 'Valor (R$)', 'Observação']];
    pfLancamentosValidos().filter(l => meses.includes(String(l.data).slice(0, 7))).sort((a, b) => String(a.data).localeCompare(String(b.data))).forEach(l => {
      const cat = pfCategoria(l.categoria_id);
      const conta = pfConta(l.conta_id);
      linhas.push([pfDataBR(l.data, true), l.tipo === 'entrada' ? 'Entrada' : 'Saída', l.descricao, cat ? cat.grupo : '', cat ? cat.nome : '', conta ? conta.nome : '', l.recorrencia_id ? 'Fixa' : l.parcela_total ? `Parcela ${l.parcela_num}/${l.parcela_total}` : 'Variável', pfEhPago(l) ? (l.tipo === 'entrada' ? 'Recebido' : 'Pago') : 'Previsto', l.pago_em ? pfDataBR(l.pago_em, true) : '', l.tipo === 'entrada' ? pfNum(l.valor) : -pfNum(l.valor), l.observacao || '']);
    });
    add('Lançamentos', linhas, [11, 9, 34, 14, 22, 16, 13, 10, 11, 13, 30]);
  }
  if (cfg.abas.fixas) {
    const linhas = [['Descrição', 'Tipo', 'Grupo', 'Categoria', 'Dia', 'Valor (R$)', 'Desde', 'Até', 'Situação']];
    pfDados.recorrencias.forEach(r => {
      const cat = pfCategoria(r.categoria_id);
      linhas.push([r.descricao, r.tipo === 'entrada' ? 'Entrada' : 'Saída', cat ? cat.grupo : '', cat ? cat.nome : '', Number(r.dia), pfNum(r.valor), pfNomeMes(String(r.inicio).slice(0, 7), true), r.fim ? pfNomeMes(String(r.fim).slice(0, 7), true) : '', r.ativa === false ? 'Encerrada' : 'Ativa']);
    });
    add('Contas fixas', linhas, [32, 9, 14, 22, 6, 13, 11, 11, 11]);
  }
  if (cfg.abas.invest) {
    const linhas = [['Nome', 'Classe', 'Tipo', 'Instituição', 'Liquidez', 'Quanto colocou (R$)', 'Valor hoje (R$)', 'Rendeu (R$)', 'Última atualização']];
    pfDados.ativos.filter(a => a.ativo !== false).forEach(a => {
      const v = pfValorAtivoEm(a, hoje);
      const comAplicado = a.classe === 'investimento' || a.classe === 'reserva';
      linhas.push([a.nome, PF_CLASSES_ATIVO[a.classe] || a.classe, a.tipo || '', a.instituicao || '', a.liquidez || '', comAplicado ? v.aplicado : '', a.classe === 'divida' ? -v.valor : v.valor, comAplicado ? v.valor - v.aplicado : '', pfDataBR(pfUltimaAtualizacao(a), true)]);
    });
    linhas.push([], ['Histórico', '', '', '', '', '', '', '', ''], ['Data', 'Nome', 'Movimento', 'Valor (R$)', 'Observação']);
    pfDados.movimentos.slice().sort((a, b) => String(a.data).localeCompare(String(b.data))).forEach(m => {
      const a = pfDados.ativos.find(x => Number(x.id) === Number(m.ativo_id));
      linhas.push([pfDataBR(m.data, true), a ? a.nome : '', { aporte: 'Aporte', resgate: 'Resgate', saldo: 'Atualização de saldo' }[m.tipo] || m.tipo, pfNum(m.valor), m.observacao || '']);
    });
    add('Investimentos e bens', linhas, [30, 22, 14, 16, 14, 18, 16, 14, 16]);
  }
  if (cfg.abas.reserva) {
    const linhas = [['Mês', 'Reserva no fim do mês (R$)']];
    meses.forEach(m => {
      const fim = pfUltimoDia(m);
      linhas.push([pfNomeMes(m, true), pfAtivosAtivos('reserva').reduce((t, a) => t + pfValorAtivoEm(a, fim).valor, 0)]);
    });
    add('Reserva', linhas, [14, 24]);
  }
  if (!wb.SheetNames.length) { showToast('⚠️', 'Escolha pelo menos uma aba.'); return; }
  const sufixo = cfg.periodo === 'ano' ? meses[0].slice(0, 4) : cfg.periodo === 'mes' ? meses[0] : `${meses[0]}_a_${meses[meses.length - 1]}`;
  XLSX.writeFile(wb, `financas-pessoais-${sufixo}.xlsx`);
  pfModal = null;
  renderFinancasPessoais();
}

// ---------- registro ----------
if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
  window.addEventListener('keydown', evento => {
    if (evento && evento.key === 'Escape' && pfModal && pfModuloVisivel()) pfFecharModal();
  });
}
