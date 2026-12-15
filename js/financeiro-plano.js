// FINANCEIRO - plano de contas: grupos, categorias, resolucao de nomes antigos,
// seletor de categoria com busca, aba "Plano de contas" e unificacao de duplicadas.
// A categoria de cada lancamento continua gravada como texto (chave). O nome
// exibido vem do plano, entao renomear nao mexe nos lancamentos.

const FIN_PLANO_GRUPOS = [
  { id: 'receitas', nome: 'Receitas', tipo: 'entrada', bloco: 'Entradas', dre: 'outras_receitas' },
  { id: 'pessoal', nome: 'Pessoal', tipo: 'saida', bloco: 'Saídas', dre: 'pessoal' },
  { id: 'comissoes', nome: 'Comissões e repasses', tipo: 'saida', bloco: 'Saídas', dre: 'comissoes' },
  { id: 'ocupacao', nome: 'Ocupação e consumo', tipo: 'saida', bloco: 'Saídas', dre: 'administrativas', dica: 'Despesas das unidades: use o campo Unidade (Matriz; Centro e Cristo Rei só no histórico).' },
  { id: 'administrativas', nome: 'Administrativas', tipo: 'saida', bloco: 'Saídas', dre: 'administrativas' },
  { id: 'comercial', nome: 'Comercial e marketing', tipo: 'saida', bloco: 'Saídas', dre: 'comerciais' },
  { id: 'impostos', nome: 'Impostos', tipo: 'saida', bloco: 'Saídas', dre: 'impostos' },
  { id: 'financeiras', nome: 'Despesas financeiras', tipo: 'saida', bloco: 'Saídas', dre: 'despesa_financeira' },
  { id: 'clientes_ato', nome: 'Clientes e ATO', tipo: 'ambos', bloco: 'Saídas', dre: 'fora' },
  { id: 'fora', nome: 'Sócios, transferências e ajustes', tipo: 'ambos', bloco: 'Fora do resultado', dre: 'fora' }
];

// Linhas do DRE. Os rotulos de grupo seguem os que o DRE ja usava.
const FIN_DRE_LINHAS = {
  receita_operacional: { bucket: 'receita', grupo: 'Receita operacional', nome: 'Receita operacional' },
  outras_receitas: { bucket: 'receita', grupo: 'Outras receitas', nome: 'Outras receitas' },
  receita_financeira: { bucket: 'financeiro_receita', grupo: 'Receitas financeiras', nome: 'Receitas financeiras' },
  impostos: { bucket: 'impostos', grupo: 'Impostos e taxas', nome: 'Impostos e taxas' },
  pessoal: { bucket: 'despesa', grupo: 'Despesas com pessoal', nome: 'Despesas com pessoal' },
  comissoes: { bucket: 'despesa', grupo: 'Comissoes e repasses', nome: 'Comissões e repasses' },
  comerciais: { bucket: 'despesa', grupo: 'Despesas comerciais', nome: 'Despesas comerciais' },
  administrativas: { bucket: 'despesa', grupo: 'Despesas administrativas', nome: 'Despesas administrativas' },
  operacionais: { bucket: 'despesa', grupo: 'Despesas operacionais', nome: 'Despesas operacionais' },
  despesa_financeira: { bucket: 'financeiro_despesa', grupo: 'Despesas financeiras', nome: 'Despesas financeiras' },
  fora: { bucket: 'fora', grupo: 'Movimentacoes fora do DRE', nome: 'Fora do DRE' }
};

// Plano padrao: igual ao que a migracao 20261211120000 grava no banco.
// [tipo, chave, nome, grupo, dre, apelidos, ordem, ativo]
const FIN_PLANO_PADRAO = [
  ['entrada', 'COMISSAO', 'Comissão', 'receitas', 'receita_operacional', [], 10],
  ['entrada', 'BONIFICACAO', 'Bonificação recebida', 'receitas', 'outras_receitas', [], 20],
  ['entrada', 'REEMBOLSO', 'Reembolso recebido', 'receitas', 'outras_receitas', [], 30],
  ['entrada', 'RECEITA FINANCEIRA', 'Receita financeira', 'receitas', 'receita_financeira', [], 40],
  ['entrada', 'OUTRAS ENTRADAS', 'Outras receitas', 'receitas', 'outras_receitas', [], 90],
  ['entrada', 'ATO DE CLIENTE', 'ATO de cliente', 'clientes_ato', 'fora', [], 10],
  ['entrada', 'APORTE', 'Aporte de sócios', 'fora', 'fora', [], 10],
  ['entrada', 'EMPRESTIMO RECEBIDO', 'Empréstimo recebido', 'fora', 'fora', [], 20],
  ['entrada', 'TRANSFERENCIA ENTRE CONTAS', 'Transferência entre contas', 'fora', 'fora', ['TRANFERENCIA ENTRE CONTAS ZELONY'], 30],
  ['entrada', 'AJUSTE DE CONCILIACAO', 'Ajuste de conciliação', 'fora', 'fora', ['CONCILIAÇÃO DE BANCO'], 40],
  ['saida', 'SALARIO', 'Salários', 'pessoal', 'pessoal', [], 10],
  ['saida', 'BONUS SALARIAL', 'Bônus e premiações', 'pessoal', 'pessoal', [], 20],
  ['saida', 'REPASSE COMISSAO', 'Repasse de comissão', 'comissoes', 'comissoes', [], 10],
  ['saida', 'REPASSE BONUS', 'Repasse de bônus', 'comissoes', 'comissoes', [], 20],
  ['saida', 'ALUGUEL', 'Aluguel', 'ocupacao', 'administrativas', [], 10],
  ['saida', 'ENERGIA ELETRICA', 'Energia elétrica', 'ocupacao', 'administrativas', ['COPEL'], 20],
  ['saida', 'AGUA E ESGOTO', 'Água e esgoto', 'ocupacao', 'administrativas', ['SANEPAR'], 30],
  ['saida', 'INTERNET', 'Internet', 'ocupacao', 'administrativas', ['INTERNET CENTRO', 'INTERNET CRISTO REI'], 40],
  ['saida', 'CONTABILIDADE', 'Contabilidade', 'administrativas', 'administrativas', [], 10],
  ['saida', 'SERVICOS', 'Serviços de terceiros', 'administrativas', 'administrativas', [], 20],
  ['saida', 'CRM', 'Sistemas e CRM', 'administrativas', 'administrativas', [], 30],
  ['saida', 'COMPRAS', 'Compras e materiais', 'administrativas', 'administrativas', [], 40],
  ['saida', 'CARTAO DE CREDITO', 'Fatura do cartão de crédito', 'administrativas', 'administrativas', [], 50],
  ['saida', 'REEMBOLSO COMPRAS', 'Reembolso de despesas', 'administrativas', 'administrativas', [], 60],
  ['saida', 'OUTRAS SAIDAS', 'Outras despesas', 'administrativas', 'operacionais', [], 90],
  ['saida', 'MARKETING', 'Marketing', 'comercial', 'comerciais', [], 10],
  ['saida', 'ACOES COMERCIAIS', 'Ações comerciais', 'comercial', 'comerciais', ['OFERTA ATIVA - PIZZA'], 20],
  ['saida', 'EVENTOS', 'Eventos', 'comercial', 'comerciais', [], 30],
  ['saida', 'IMPOSTOS', 'Impostos pagos', 'impostos', 'impostos', [], 10],
  ['saida', 'RESERVA PARA IMPOSTOS', 'Reserva para impostos', 'impostos', 'impostos', ['RESERVA PARA IMPOSTO'], 20],
  ['saida', 'DESPESAS BANCARIAS', 'Tarifas bancárias', 'financeiras', 'despesa_financeira', ['TAXA BANCARIA'], 10],
  ['saida', 'JUROS E MULTAS', 'Juros e multas', 'financeiras', 'despesa_financeira', [], 20],
  ['saida', 'REPASSE DE ATO', 'Repasse de ATO', 'clientes_ato', 'fora', [], 10],
  // Reembolso de ATO agora sai pela Conta de ATO: fica so para o historico (desativada).
  ['saida', 'REEMBOLSO ATO', 'Reembolso de ATO', 'clientes_ato', 'fora', ['REEMBOLSO'], 20, false],
  ['saida', 'DOCUMENTACAO DE CLIENTE', 'Documentação de cliente', 'clientes_ato', 'comerciais', ['DOCUMENTAÇAO DO CLIENTE DA JULIA'], 30],
  ['saida', 'RETIRADA DE SOCIOS', 'Retirada de sócios', 'fora', 'fora', ['RETIRADA ZELONY', 'RETIRADA JAINE'], 10],
  ['saida', 'EMPRESTIMO', 'Pagamento de empréstimo', 'fora', 'fora', [], 20],
  ['saida', 'TRANSFERENCIA ENTRE CONTAS', 'Transferência entre contas', 'fora', 'fora', ['TRANFERENCIA ENTRE CONTAS ZELONY'], 30],
  ['saida', 'AJUSTE DE CONCILIACAO', 'Ajuste de conciliação', 'fora', 'fora', ['CONCILIAÇÃO DE BANCO'], 40],
  ['saida', 'A CLASSIFICAR', 'A classificar', 'fora', 'fora', ['NAO IDENTIFICADO'], 90]
];

let finPlanoDb = null;            // categorias vindas do Supabase (null = ainda nao carregou / tabela ausente)
let finPlanoFonte = 'padrao';     // 'padrao' | 'banco'
let finPlanoCarregando = false;
let finPlanoTentouCarregar = false;
let finPlanoIndiceCache = null;
let finPlanoGrupoFiltro = '';
let finPlanoBusca = '';
let finPlanoMostrarInativas = false;
let finPlanoModal = null;         // { modo: 'nova'|'editar'|'unificar', ... }
let finPlanoSalvando = false;
let finPlanoUnifAberto = false;
let finPlanoUnifEscolhas = {};    // chave da pendencia -> chave da categoria destino ('' = nao unificar)
let finPlanoUnifConfirmar = false;
let finCatPopAberto = false;
let finCatBuscaAtual = '';

function finPlanoNorm(valor) {
  return String(valor == null ? '' : valor)
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
}

function finPlanoMapearItem(item, idx = 0) {
  if (Array.isArray(item)) {
    const [tipo, chave, nome, grupo, dre, apelidos, ordem, ativo] = item;
    return { id: `padrao-${idx}`, tipo, chave, nome, grupo, dre, apelidos: apelidos || [], ativo: ativo !== false, ordem: ordem || 0 };
  }
  const apelidos = Array.isArray(item && item.apelidos) ? item.apelidos : [];
  return {
    id: item && item.id,
    tipo: item && item.tipo === 'entrada' ? 'entrada' : 'saida',
    chave: String(item && item.chave || '').trim(),
    nome: String(item && item.nome || item && item.chave || '').trim(),
    grupo: String(item && item.grupo || 'administrativas'),
    dre: FIN_DRE_LINHAS[item && item.dre] ? item.dre : 'operacionais',
    apelidos: apelidos.map(a => String(a || '').trim()).filter(Boolean),
    ativo: item && item.ativo !== false,
    ordem: Number(item && item.ordem) || 0
  };
}

function finPlanoLista() {
  const base = Array.isArray(finPlanoDb) && finPlanoDb.length ? finPlanoDb : FIN_PLANO_PADRAO;
  return base.map(finPlanoMapearItem).filter(item => item.chave);
}

function finPlanoGrupo(id) {
  return FIN_PLANO_GRUPOS.find(g => g.id === id) || { id, nome: id || 'Outros', tipo: 'ambos', bloco: 'Saídas', dre: 'operacionais' };
}

function finPlanoOrdemGrupo(id) {
  const idx = FIN_PLANO_GRUPOS.findIndex(g => g.id === id);
  return idx < 0 ? 99 : idx;
}

function finPlanoOrdenar(a, b) {
  return finPlanoOrdemGrupo(a.grupo) - finPlanoOrdemGrupo(b.grupo)
    || (a.tipo === b.tipo ? 0 : a.tipo === 'entrada' ? -1 : 1)
    || a.ordem - b.ordem
    || String(a.nome).localeCompare(String(b.nome), 'pt-BR');
}

function finPlanoIndice() {
  const fonte = Array.isArray(finPlanoDb) && finPlanoDb.length ? finPlanoDb : FIN_PLANO_PADRAO;
  if (finPlanoIndiceCache && finPlanoIndiceCache.fonte === fonte && finPlanoIndiceCache.tamanho === fonte.length) {
    return finPlanoIndiceCache.mapa;
  }
  const mapa = new Map();
  const lista = finPlanoLista();
  // Chaves primeiro (ativas antes das inativas), depois apelidos: uma chave nunca e sombreada por apelido.
  lista.slice().sort((a, b) => (b.ativo ? 1 : 0) - (a.ativo ? 1 : 0)).forEach(cat => {
    const k = `${cat.tipo}|${finPlanoNorm(cat.chave)}`;
    if (!mapa.has(k)) mapa.set(k, cat);
  });
  lista.forEach(cat => {
    cat.apelidos.forEach(apelido => {
      const k = `${cat.tipo}|${finPlanoNorm(apelido)}`;
      if (!mapa.has(k)) mapa.set(k, cat);
    });
  });
  finPlanoIndiceCache = { fonte, tamanho: fonte.length, mapa };
  return mapa;
}

function finPlanoInvalidarIndice() {
  finPlanoIndiceCache = null;
}

// Devolve a categoria do plano para um nome gravado num lancamento (chave ou nome antigo).
function finPlanoResolver(tipo, valor) {
  const norm = finPlanoNorm(valor);
  if (!norm) return null;
  const t = tipo === 'entrada' ? 'entrada' : 'saida';
  return finPlanoIndice().get(`${t}|${norm}`) || null;
}

function finPlanoEhChave(cat, valor) {
  return !!(cat && finPlanoNorm(cat.chave) === finPlanoNorm(valor));
}

function finCatRotulo(tipo, valor) {
  const cat = finPlanoResolver(tipo, valor);
  return cat ? cat.nome : String(valor || '');
}

function finCatGrupoNome(tipo, valor) {
  const cat = finPlanoResolver(tipo, valor);
  return cat ? finPlanoGrupo(cat.grupo).nome : 'Fora do plano';
}

function finPlanoDreLinha(tipo, valor) {
  const cat = finPlanoResolver(tipo, valor);
  if (!cat) return null;
  const linha = FIN_DRE_LINHAS[cat.dre] || FIN_DRE_LINHAS.operacionais;
  const bucket = linha.bucket === 'fora' ? (tipo === 'entrada' ? 'fora_receita' : 'fora_despesa') : linha.bucket;
  return { bucket, grupo: linha.grupo, conta: cat.nome };
}

// Categorias ativas de um tipo, na ordem do plano (para o seletor do lancamento).
function finPlanoOpcoes(tipo) {
  const t = tipo === 'entrada' ? 'entrada' : 'saida';
  return finPlanoLista().filter(cat => cat.tipo === t && cat.ativo).sort(finPlanoOrdenar);
}

function finPlanoPodeEditar() {
  return typeof role !== 'undefined' && ['dono', 'dir', 'fin'].includes(role);
}

async function finPlanoCarregar(forcar = false) {
  if (finPlanoCarregando) return;
  if (finPlanoTentouCarregar && !forcar) return;
  if (typeof sb === 'undefined' || !sb || typeof sb.from !== 'function') return;
  finPlanoCarregando = true;
  finPlanoTentouCarregar = true;
  try {
    const { data, error } = await sb.from('financeiro_categorias').select('*').order('ordem', { ascending: true });
    if (error) throw error;
    finPlanoDb = Array.isArray(data) ? data : [];
    finPlanoFonte = 'banco';
  } catch (erro) {
    console.warn('Plano de contas: usando o plano padrao (tabela financeiro_categorias indisponivel).', erro && (erro.message || erro));
    finPlanoDb = null;
    finPlanoFonte = 'padrao';
  } finally {
    finPlanoCarregando = false;
    finPlanoInvalidarIndice();
    const pagina = typeof document !== 'undefined' ? document.getElementById('mod-financeiro') : null;
    if (pagina && !pagina.classList.contains('hidden') && typeof renderFinanceiro === 'function') renderFinanceiro();
  }
}

// ---------- uso das categorias e pendencias de unificacao ----------

function finPlanoUsoPorCategoria() {
  const uso = new Map();
  (Array.isArray(FINANCEIRO_LANCAMENTOS) ? FINANCEIRO_LANCAMENTOS : []).forEach(item => {
    if (!item) return;
    const tipo = tipoLancamentoFinanceiroNormalizado(item.tipo);
    const cat = finPlanoResolver(tipo, item.categoria);
    if (!cat) return;
    const k = `${cat.tipo}|${cat.chave}`;
    const atual = uso.get(k) || { qtd: 0, total: 0 };
    atual.qtd += 1;
    atual.total += Math.abs(finValorSeguro(item.valor));
    uso.set(k, atual);
  });
  return uso;
}

// Nomes gravados nos lancamentos que nao sao a chave de uma categoria do plano.
function finPlanoPendencias() {
  const mapa = new Map();
  (Array.isArray(FINANCEIRO_LANCAMENTOS) ? FINANCEIRO_LANCAMENTOS : []).forEach(item => {
    if (!item) return;
    const tipo = tipoLancamentoFinanceiroNormalizado(item.tipo);
    const bruto = String(item.categoria || '').trim();
    if (!bruto) return;
    const cat = finPlanoResolver(tipo, bruto);
    if (cat && finPlanoEhChave(cat, bruto)) return;
    const k = `${tipo}|${finPlanoNorm(bruto)}`;
    let p = mapa.get(k);
    if (!p) {
      p = { id: k, tipo, nome: bruto.toUpperCase(), destino: cat ? cat.chave : '', qtd: 0, total: 0, itens: [] };
      mapa.set(k, p);
    }
    p.qtd += 1;
    p.total += Math.abs(finValorSeguro(item.valor));
    p.itens.push(item);
  });
  return Array.from(mapa.values()).sort((a, b) =>
    (a.destino ? 0 : 1) - (b.destino ? 0 : 1)
    || (a.tipo === b.tipo ? 0 : a.tipo === 'entrada' ? -1 : 1)
    || a.nome.localeCompare(b.nome, 'pt-BR'));
}

// ---------- seletor de categoria (modal de lancamento) ----------

function finCatListaHtml(tipo, busca, atual) {
  const termo = finPlanoNorm(busca);
  const opcoes = finPlanoOpcoes(tipo).filter(cat => {
    if (!termo) return true;
    return [cat.nome, cat.chave, ...cat.apelidos].some(txt => finPlanoNorm(txt).includes(termo));
  });
  if (!opcoes.length) {
    return `<div class="fx-cat-vazio">${zUiText('Nenhuma categoria encontrada.')}</div>`;
  }
  const grupos = [];
  opcoes.forEach(cat => {
    let g = grupos.find(x => x.id === cat.grupo);
    if (!g) { g = { id: cat.grupo, itens: [] }; grupos.push(g); }
    g.itens.push(cat);
  });
  return grupos.map(g => `
    <div class="fx-cat-grupo">${zEscapeHtmlSafe(finPlanoGrupo(g.id).nome)}</div>
    ${g.itens.map(cat => {
      const antigos = cat.apelidos.length ? `<small>${zEscapeHtmlSafe((cat.apelidos.length > 1 ? 'antigos: ' : 'antigo: ') + cat.apelidos.join(', '))}</small>` : '';
      const ativo = finPlanoNorm(atual) === finPlanoNorm(cat.chave);
      return `<button type="button" class="fx-cat-op${ativo ? ' on' : ''}" data-chave="${finEscapeAttr(cat.chave)}" onmousedown="event.preventDefault()" onclick="finCatEscolher(this.dataset.chave)"><span>${zEscapeHtmlSafe(cat.nome)}</span>${antigos}</button>`;
    }).join('')}`).join('');
}

function zEscapeHtmlSafe(valor) {
  if (typeof zEscapeHtml === 'function') return zEscapeHtml(String(valor == null ? '' : valor));
  return String(valor == null ? '' : valor).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function finCatTipoModal() {
  const tipoEl = typeof document !== 'undefined' ? document.getElementById('fin-lanc-tipo') : null;
  return tipoLancamentoFinanceiroNormalizado(tipoEl ? tipoEl.value : finModalTipoAtual());
}

function finCatSeletorHtml(tipo, valorAtual) {
  const cat = valorAtual ? finPlanoResolver(tipo, valorAtual) : null;
  const rotulo = cat ? cat.nome : (valorAtual || '');
  const grupo = cat ? finPlanoGrupo(cat.grupo).nome : (valorAtual ? 'Fora do plano: escolha uma categoria' : '');
  return `
    <input type="hidden" id="fin-lanc-categoria" value="${finEscapeAttr(valorAtual || '')}">
    <div class="fx-cat" id="fin-cat-wrap">
      <button type="button" class="fx-cat-btn${valorAtual && !cat ? ' alerta' : ''}" id="fin-cat-btn" onclick="finCatAlternar()">
        <span class="fx-cat-txt"><b id="fin-cat-label">${zEscapeHtmlSafe(rotulo || zUiText('Escolha a categoria'))}</b><small id="fin-cat-grupo">${zEscapeHtmlSafe(grupo)}</small></span>
        <svg class="fx-i" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></svg>
      </button>
      <div class="fx-cat-pop" id="fin-cat-pop" style="display:none;">
        <div class="fx-cat-busca"><svg class="fx-i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="text" id="fin-cat-busca" placeholder="${finEscapeAttr(zUiText('Buscar categoria...'))}" oninput="finCatFiltrar(this.value)" onkeydown="finCatTecla(event)" autocomplete="off"></div>
        <div class="fx-cat-lista" id="fin-cat-lista"></div>
        <div class="fx-cat-rodape"><svg class="fx-i" viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>${zUiText('Não achou? Categorias novas são criadas só na aba')} <b>${zUiText('Plano de contas')}</b>.</div>
      </div>
    </div>`;
}

function finCatAlternar(forcar) {
  const pop = document.getElementById('fin-cat-pop');
  if (!pop) return;
  finCatPopAberto = typeof forcar === 'boolean' ? forcar : !finCatPopAberto;
  pop.style.display = finCatPopAberto ? 'flex' : 'none';
  if (finCatPopAberto) {
    finCatBuscaAtual = '';
    const busca = document.getElementById('fin-cat-busca');
    if (busca) { busca.value = ''; setTimeout(() => busca.focus(), 20); }
    finCatFiltrar('');
    if (!finCatAlternar.ouvinte) {
      finCatAlternar.ouvinte = event => {
        const wrap = document.getElementById('fin-cat-wrap');
        if (finCatPopAberto && wrap && !wrap.contains(event.target)) finCatAlternar(false);
      };
      document.addEventListener('mousedown', finCatAlternar.ouvinte);
    }
  }
}

function finCatFiltrar(valor) {
  finCatBuscaAtual = String(valor || '');
  const lista = document.getElementById('fin-cat-lista');
  const input = document.getElementById('fin-lanc-categoria');
  if (lista) lista.innerHTML = finCatListaHtml(finCatTipoModal(), finCatBuscaAtual, input ? input.value : '');
}

function finCatTecla(event) {
  if (event.key === 'Escape') { event.preventDefault(); finCatAlternar(false); return; }
  if (event.key === 'Enter') {
    event.preventDefault();
    const primeiro = document.querySelector('#fin-cat-lista .fx-cat-op');
    if (primeiro) finCatEscolher(primeiro.dataset.chave);
  }
}

function finCatEscolher(chave) {
  const input = document.getElementById('fin-lanc-categoria');
  if (input) input.value = chave || '';
  finCatAtualizarRotulo();
  finCatAlternar(false);
}

function finCatAtualizarRotulo() {
  const input = document.getElementById('fin-lanc-categoria');
  const label = document.getElementById('fin-cat-label');
  const grupo = document.getElementById('fin-cat-grupo');
  const btn = document.getElementById('fin-cat-btn');
  if (!input) return;
  const tipo = finCatTipoModal();
  const cat = input.value ? finPlanoResolver(tipo, input.value) : null;
  if (label) label.textContent = cat ? cat.nome : (input.value || zUiText('Escolha a categoria'));
  if (grupo) grupo.textContent = cat ? finPlanoGrupo(cat.grupo).nome : (input.value ? zUiText('Fora do plano: escolha uma categoria') : '');
  if (btn) btn.classList.toggle('alerta', !!(input.value && !cat));
}

// ---------- aba Plano de contas ----------

function finPlanoSetGrupo(id) { finPlanoGrupoFiltro = id || ''; renderFinanceiro(); }
function finPlanoSetBusca(valor) {
  finPlanoBusca = String(valor || '');
  renderFinanceiro();
  const campo = document.getElementById('fx-plano-busca');
  if (campo) { campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); }
}
function finPlanoAlternarInativas() { finPlanoMostrarInativas = !finPlanoMostrarInativas; renderFinanceiro(); }

function finPlanoAvisoMigracao() {
  if (finPlanoFonte === 'banco') return '';
  return `<div class="fx-banner aviso"><div class="fx-banner-ic">!</div><div class="fx-banner-txt"><b>${zUiText('Plano de contas em modo leitura')}</b><span>${zUiText('A tabela do plano de contas ainda não foi criada no banco. As categorias abaixo já valem para leitura e para o DRE; para criar, editar ou unificar, é preciso rodar a migração 20261211120000_financeiro_plano_de_contas.sql.')}</span></div></div>`;
}

function finPlanoRenderAba() {
  const lista = finPlanoLista();
  const uso = finPlanoUsoPorCategoria();
  const pendencias = finPlanoPendencias();
  const podeEditar = finPlanoPodeEditar() && finPlanoFonte === 'banco';
  const termo = finPlanoNorm(finPlanoBusca);
  const inativas = lista.filter(c => !c.ativo).length;
  const contagem = id => lista.filter(c => c.grupo === id && (c.ativo || finPlanoMostrarInativas)).length;
  const visiveis = lista
    .filter(c => finPlanoMostrarInativas ? true : c.ativo)
    .filter(c => !finPlanoGrupoFiltro || c.grupo === finPlanoGrupoFiltro)
    .filter(c => !termo || [c.nome, c.chave, ...c.apelidos].some(t => finPlanoNorm(t).includes(termo)))
    .sort(finPlanoOrdenar);
  const blocos = [];
  FIN_PLANO_GRUPOS.forEach(g => { if (!blocos.includes(g.bloco)) blocos.push(g.bloco); });
  const comPendencia = pendencias.filter(p => p.destino);
  const semDestino = pendencias.filter(p => !p.destino);
  const qtdLanc = pendencias.reduce((s, p) => s + p.qtd, 0);

  const banner = pendencias.length ? `
    <div class="fx-banner">
      <div class="fx-banner-ic"><svg class="fx-i" viewBox="0 0 24 24"><circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 7v10M6 9c0 3 3 3 6 3h4"/></svg></div>
      <div class="fx-banner-txt"><b>${zUiText(`${pendencias.length} ${pendencias.length === 1 ? 'nome antigo' : 'nomes antigos'} para organizar (${qtdLanc} ${qtdLanc === 1 ? 'lançamento' : 'lançamentos'})`)}</b>
      <span>${zUiText(`${comPendencia.length} já têm categoria sugerida${semDestino.length ? ` e ${semDestino.length} precisam que você escolha` : ''}. Nada muda nos lançamentos até você confirmar.`)}</span></div>
      <button class="fx-btn gold sm" type="button" onclick="finPlanoAbrirUnificacao()">${zUiText('Revisar unificação')}</button>
    </div>` : '';

  const linhas = [];
  let grupoAtual = null;
  visiveis.forEach(cat => {
    if (cat.grupo !== grupoAtual) {
      grupoAtual = cat.grupo;
      const g = finPlanoGrupo(cat.grupo);
      linhas.push(`<tr class="fx-gh"><td colspan="6">${zEscapeHtmlSafe(g.nome)}${g.dica ? `<small>${zEscapeHtmlSafe(g.dica)}</small>` : ''}</td></tr>`);
    }
    const u = uso.get(`${cat.tipo}|${cat.chave}`) || { qtd: 0, total: 0 };
    const acoes = podeEditar ? `<div class="fx-acts">
        <button type="button" class="fx-ibtn" title="${finEscapeAttr(zUiText('Editar'))}" onclick="finPlanoAbrirEdicao('${finEscapeAttr(cat.tipo)}','${finEscapeAttr(cat.chave)}')"><svg class="fx-i" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg></button>
        <button type="button" class="fx-ibtn" title="${finEscapeAttr(zUiText('Unificar com outra categoria'))}" onclick="finPlanoAbrirUnificarCategoria('${finEscapeAttr(cat.tipo)}','${finEscapeAttr(cat.chave)}')"><svg class="fx-i" viewBox="0 0 24 24"><circle cx="6" cy="5" r="2"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="12" r="2"/><path d="M6 7v10M6 9c0 3 3 3 6 3h4"/></svg></button>
        <button type="button" class="fx-ibtn" title="${finEscapeAttr(zUiText(cat.ativo ? 'Desativar' : 'Reativar'))}" onclick="finPlanoAlternarAtivo('${finEscapeAttr(cat.tipo)}','${finEscapeAttr(cat.chave)}')">${cat.ativo
          ? '<svg class="fx-i" viewBox="0 0 24 24"><path d="M3 3l18 18M10.6 6.1A9.8 9.8 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.6 3.2M6.5 7.6C4.3 9.2 3 12 3 12s4 6 9 6c1.4 0 2.7-.4 3.9-1"/></svg>'
          : '<svg class="fx-i" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>'}</button>
      </div>` : '';
    linhas.push(`<tr class="${cat.ativo ? '' : 'off'}">
      <td class="fx-nm"><b>${zEscapeHtmlSafe(cat.nome)}</b>${cat.apelidos.length ? `<div class="fx-al">${zEscapeHtmlSafe((cat.apelidos.length > 1 ? 'nomes antigos: ' : 'nome antigo: ') + cat.apelidos.join(', '))}</div>` : ''}</td>
      <td><span class="fx-chip ${cat.tipo === 'entrada' ? 'grn' : 'red'}">${zUiText(cat.tipo === 'entrada' ? 'Entrada' : 'Saída')}</span></td>
      <td class="fx-dre">${zEscapeHtmlSafe((FIN_DRE_LINHAS[cat.dre] || FIN_DRE_LINHAS.operacionais).nome)}</td>
      <td class="r">${u.qtd}</td>
      <td><span class="fx-chip ${cat.ativo ? 'grn' : ''}">${zUiText(cat.ativo ? 'Ativa' : 'Desativada')}</span></td>
      <td>${acoes}</td>
    </tr>`);
  });

  return `
    ${finPlanoAvisoMigracao()}
    ${banner}
    <div class="fx-plano">
      <div class="fx-card fx-plano-grupos">
        <div class="fx-input"><svg class="fx-i" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="fx-plano-busca" type="text" value="${finEscapeAttr(finPlanoBusca)}" placeholder="${finEscapeAttr(zUiText('Buscar categoria'))}" oninput="finPlanoSetBusca(this.value)"></div>
        <button type="button" class="fx-gi${!finPlanoGrupoFiltro ? ' on' : ''}" onclick="finPlanoSetGrupo('')">${zUiText('Todos os grupos')}<b>${lista.filter(c => c.ativo || finPlanoMostrarInativas).length}</b></button>
        ${blocos.map(bloco => `<div class="fx-sep">${zUiText(bloco)}</div>${FIN_PLANO_GRUPOS.filter(g => g.bloco === bloco).map(g => `<button type="button" class="fx-gi${finPlanoGrupoFiltro === g.id ? ' on' : ''}" onclick="finPlanoSetGrupo('${g.id}')">${zEscapeHtmlSafe(g.nome)}<b>${contagem(g.id)}</b></button>`).join('')}`).join('')}
        <button type="button" class="fx-gi muted${finPlanoMostrarInativas ? ' on' : ''}" onclick="finPlanoAlternarInativas()">${zUiText(finPlanoMostrarInativas ? 'Ocultar desativadas' : 'Mostrar desativadas')}<b>${inativas}</b></button>
      </div>
      <div class="fx-card fx-plano-tabela">
        <div class="fx-tabela-scroll"><table class="fx-table">
          <thead><tr><th>${zUiText('Categoria')}</th><th>${zUiText('Tipo')}</th><th>${zUiText('Linha no DRE')}</th><th class="r">${zUiText('Lançamentos')}</th><th>${zUiText('Situação')}</th><th></th></tr></thead>
          <tbody>${linhas.join('') || `<tr><td colspan="6" class="fx-vazio">${zUiText('Nenhuma categoria encontrada.')}</td></tr>`}</tbody>
        </table></div>
        <div class="fx-nota">${zUiText('Categoria com lançamentos não é apagada: ela pode ser desativada (some da lista do lançamento) ou unificada com outra. Renomear não mexe nos lançamentos.')}</div>
      </div>
    </div>`;
}

// ---------- modais do plano (nova / editar / unificar categoria) ----------

function finPlanoBuscarCategoria(tipo, chave) {
  return finPlanoLista().find(c => c.tipo === tipo && c.chave === chave) || null;
}

function finPlanoAbrirNova() {
  if (!finPlanoPodeEditar()) return;
  finPlanoModal = { modo: 'nova', tipo: 'saida', grupo: 'administrativas', dre: 'administrativas', nome: '', apelidos: '' };
  renderFinanceiro();
  setTimeout(() => { const el = document.getElementById('fx-pc-nome'); if (el) el.focus(); }, 40);
}

function finPlanoAbrirEdicao(tipo, chave) {
  const cat = finPlanoBuscarCategoria(tipo, chave);
  if (!cat) return;
  finPlanoModal = { modo: 'editar', tipo: cat.tipo, chave: cat.chave, id: cat.id, grupo: cat.grupo, dre: cat.dre, nome: cat.nome, apelidos: cat.apelidos.join(', '), ativo: cat.ativo };
  renderFinanceiro();
}

function finPlanoAbrirUnificarCategoria(tipo, chave) {
  const cat = finPlanoBuscarCategoria(tipo, chave);
  if (!cat) return;
  finPlanoModal = { modo: 'unificar', tipo: cat.tipo, chave: cat.chave, id: cat.id, nome: cat.nome, destino: '' };
  renderFinanceiro();
}

function finPlanoFecharModal() {
  if (finPlanoSalvando) return;
  finPlanoModal = null;
  renderFinanceiro();
}

function finPlanoModalCampo(campo, valor) {
  if (!finPlanoModal) return;
  finPlanoModal[campo] = valor;
  if (campo === 'grupo') {
    const g = finPlanoGrupo(valor);
    finPlanoModal.dre = g.dre;
    if (g.tipo !== 'ambos') finPlanoModal.tipo = g.tipo;
    renderFinanceiro();
  }
  if (campo === 'tipo') renderFinanceiro();
}

function finPlanoModalHtml() {
  if (!finPlanoModal) return '';
  const m = finPlanoModal;
  if (m.modo === 'unificar') {
    const uso = finPlanoUsoPorCategoria().get(`${m.tipo}|${m.chave}`) || { qtd: 0 };
    const destinos = finPlanoOpcoes(m.tipo).filter(c => c.chave !== m.chave);
    return `
    <div class="modal-backdrop show" onclick="if(event.target===this)finPlanoFecharModal()">
      <div class="modal fx-modal">
        <div class="fx-modal-top"><div><div class="fx-kick">${zUiText('Plano de contas')}</div><div class="fx-modal-title">${zUiText('Unificar categoria')}</div></div><button class="mclose" onclick="finPlanoFecharModal()">✕</button></div>
        <div class="fx-modal-body">
          <p class="fx-p">${zUiText(`Os ${uso.qtd} lançamentos de`)} <b>${zEscapeHtmlSafe(m.nome)}</b> ${zUiText('passam para a categoria escolhida abaixo. Valores, datas e comprovantes não mudam. O nome antigo vira apelido da categoria escolhida e esta fica desativada.')}</p>
          <label class="fx-lab">${zUiText('Unificar em')}</label>
          <select class="fx-select" onchange="finPlanoModalCampo('destino', this.value)">
            <option value="">${zUiText('Escolha a categoria')}</option>
            ${destinos.map(c => `<option value="${finEscapeAttr(c.chave)}" ${m.destino === c.chave ? 'selected' : ''}>${zEscapeHtmlSafe(finPlanoGrupo(c.grupo).nome + ' · ' + c.nome)}</option>`).join('')}
          </select>
        </div>
        <div class="fx-modal-foot"><button class="btn-c" onclick="finPlanoFecharModal()">${zUiText('Cancelar')}</button><button class="btn-s" id="fx-pc-salvar" onclick="finPlanoExecutarUnificarCategoria()">${zUiText('Unificar')}</button></div>
      </div>
    </div>`;
  }
  const grupos = FIN_PLANO_GRUPOS;
  const g = finPlanoGrupo(m.grupo);
  const tipoTravado = m.modo === 'editar' || g.tipo !== 'ambos';
  return `
  <div class="modal-backdrop show" onclick="if(event.target===this)finPlanoFecharModal()">
    <div class="modal fx-modal">
      <div class="fx-modal-top"><div><div class="fx-kick">${zUiText('Plano de contas')}</div><div class="fx-modal-title">${zUiText(m.modo === 'nova' ? 'Nova categoria' : 'Editar categoria')}</div></div><button class="mclose" onclick="finPlanoFecharModal()">✕</button></div>
      <div class="fx-modal-body">
        <label class="fx-lab">${zUiText('Nome')}</label>
        <input class="fx-select" id="fx-pc-nome" type="text" value="${finEscapeAttr(m.nome)}" oninput="finPlanoModal.nome=this.value" placeholder="${finEscapeAttr(zUiText('Ex.: Internet, Contabilidade, Repasse de comissão'))}">
        <div class="fx-row2">
          <div><label class="fx-lab">${zUiText('Grupo')}</label>
            <select class="fx-select" onchange="finPlanoModalCampo('grupo', this.value)">${grupos.map(x => `<option value="${x.id}" ${m.grupo === x.id ? 'selected' : ''}>${zEscapeHtmlSafe(x.nome)}</option>`).join('')}</select></div>
          <div><label class="fx-lab">${zUiText('Tipo')}</label>
            <select class="fx-select" ${tipoTravado ? 'disabled' : ''} onchange="finPlanoModalCampo('tipo', this.value)"><option value="saida" ${m.tipo === 'saida' ? 'selected' : ''}>${zUiText('Saída')}</option><option value="entrada" ${m.tipo === 'entrada' ? 'selected' : ''}>${zUiText('Entrada')}</option></select></div>
        </div>
        <label class="fx-lab">${zUiText('Linha no DRE')}</label>
        <select class="fx-select" onchange="finPlanoModal.dre=this.value">${Object.entries(FIN_DRE_LINHAS)
          .filter(([, l]) => m.tipo === 'entrada' ? ['receita', 'financeiro_receita', 'fora'].includes(l.bucket) : !['receita', 'financeiro_receita'].includes(l.bucket))
          .map(([id, l]) => `<option value="${id}" ${m.dre === id ? 'selected' : ''}>${zEscapeHtmlSafe(l.nome)}</option>`).join('')}</select>
        <label class="fx-lab">${zUiText('Nomes antigos (opcional)')}</label>
        <input class="fx-select" type="text" value="${finEscapeAttr(m.apelidos)}" oninput="finPlanoModal.apelidos=this.value" placeholder="${finEscapeAttr(zUiText('Separados por vírgula. Ex.: INTERNET CENTRO, INTERNET CRISTO REI'))}">
        <div class="fx-help">${zUiText('Lançamentos antigos com esses nomes passam a aparecer nesta categoria, no filtro e no DRE.')}</div>
      </div>
      <div class="fx-modal-foot"><button class="btn-c" onclick="finPlanoFecharModal()">${zUiText('Cancelar')}</button><button class="btn-s" id="fx-pc-salvar" onclick="finPlanoSalvarModal()">${zUiText(m.modo === 'nova' ? 'Criar categoria' : 'Salvar')}</button></div>
    </div>
  </div>`;
}

function finPlanoChaveDoNome(nome) {
  return finPlanoNorm(nome);
}

function finPlanoListaApelidos(texto) {
  return finListaUnica(String(texto || '').split(',').map(t => t.trim().toUpperCase()).filter(Boolean));
}

function finPlanoUsuario() {
  return typeof usuarioLogado !== 'undefined' && usuarioLogado ? (usuarioLogado.nome || usuarioLogado.email || '') : '';
}

async function finPlanoSalvarModal() {
  const m = finPlanoModal;
  if (!m || finPlanoSalvando) return;
  if (!finPlanoPodeEditar() || finPlanoFonte !== 'banco') { showToast('⚠️', zUiText('O plano de contas está em modo leitura.')); return; }
  const nome = String(m.nome || '').trim();
  if (nome.length < 2) { showToast('⚠️', zUiText('Digite o nome da categoria.')); return; }
  const tipo = m.tipo === 'entrada' ? 'entrada' : 'saida';
  const apelidos = finPlanoListaApelidos(m.apelidos);
  const lista = finPlanoLista();
  const normNome = finPlanoNorm(nome);
  const conflito = lista.find(c => c.tipo === tipo && c.chave !== m.chave
    && [c.nome, c.chave, ...c.apelidos].some(t => finPlanoNorm(t) === normNome));
  if (conflito) { showToast('⚠️', zUiText(`Já existe a categoria "${conflito.nome}" com esse nome. Use ela ou unifique.`)); return; }
  finPlanoSalvando = true;
  try {
    const agora = new Date().toISOString();
    if (m.modo === 'nova') {
      const chave = finPlanoChaveDoNome(nome);
      const ordem = Math.max(0, ...lista.filter(c => c.grupo === m.grupo).map(c => c.ordem)) + 10;
      const payload = { tipo, chave, nome, grupo: m.grupo, dre: m.dre, apelidos, ativo: true, ordem, criado_por: finPlanoUsuario(), atualizado_por: finPlanoUsuario(), atualizado_em: agora };
      const { data, error } = await sb.from('financeiro_categorias').insert(payload).select().single();
      if (error) throw error;
      finPlanoDb = [...(finPlanoDb || []), data || payload];
    } else {
      const payload = { nome, grupo: m.grupo, dre: m.dre, apelidos, atualizado_por: finPlanoUsuario(), atualizado_em: agora };
      const { data, error } = await sb.from('financeiro_categorias').update(payload).eq('id', m.id).select().single();
      if (error) throw error;
      finPlanoDb = (finPlanoDb || []).map(c => String(c.id) === String(m.id) ? (data || { ...c, ...payload }) : c);
    }
    finPlanoInvalidarIndice();
    finPlanoSalvando = false;
    finPlanoModal = null;
    showToast('✅', zUiText(m.modo === 'nova' ? 'Categoria criada.' : 'Categoria atualizada.'));
    renderFinanceiro();
  } catch (erro) {
    finPlanoSalvando = false;
    console.warn('Plano de contas: falha ao salvar', erro);
    showToast('⚠️', zUiText('Não foi possível salvar a categoria. Tente de novo.'));
  }
}

async function finPlanoAlternarAtivo(tipo, chave) {
  const cat = finPlanoBuscarCategoria(tipo, chave);
  if (!cat || !finPlanoPodeEditar() || finPlanoFonte !== 'banco') return;
  try {
    const payload = { ativo: !cat.ativo, atualizado_por: finPlanoUsuario(), atualizado_em: new Date().toISOString() };
    const { error } = await sb.from('financeiro_categorias').update(payload).eq('id', cat.id);
    if (error) throw error;
    finPlanoDb = (finPlanoDb || []).map(c => String(c.id) === String(cat.id) ? { ...c, ...payload } : c);
    finPlanoInvalidarIndice();
    showToast('✅', zUiText(cat.ativo ? `"${cat.nome}" desativada. Ela some da lista do lançamento.` : `"${cat.nome}" reativada.`));
    renderFinanceiro();
  } catch (erro) {
    console.warn('Plano de contas: falha ao alterar situacao', erro);
    showToast('⚠️', zUiText('Não foi possível alterar a categoria.'));
  }
}

// Move lancamentos para a categoria destino (por id) e atualiza a copia local.
async function finPlanoMoverLancamentos(itens, destinoChave) {
  const comId = itens.filter(item => Number.isFinite(Number(item.id)) && Number(item.id) > 0 && Number(item.id) < 1e12);
  const ids = comId.map(item => Number(item.id));
  const agora = new Date().toISOString();
  for (let i = 0; i < ids.length; i += 200) {
    const lote = ids.slice(i, i + 200);
    const { error } = await sb.from('financeiro_lancamentos').update({ categoria: destinoChave, atualizado_em: agora }).in('id', lote);
    if (error) throw error;
  }
  comId.forEach(item => { item.categoria = destinoChave; item.atualizadoEm = agora; });
  return { movidos: comId.length, ignorados: itens.length - comId.length };
}

async function finPlanoAdicionarApelidos(destino, nomes) {
  const atuais = destino.apelidos || [];
  const novos = finListaUnica([...atuais, ...nomes.map(n => String(n || '').trim().toUpperCase())])
    .filter(n => finPlanoNorm(n) !== finPlanoNorm(destino.chave));
  if (novos.length === atuais.length) return;
  const payload = { apelidos: novos, atualizado_por: finPlanoUsuario(), atualizado_em: new Date().toISOString() };
  const { error } = await sb.from('financeiro_categorias').update(payload).eq('id', destino.id);
  if (error) throw error;
  finPlanoDb = (finPlanoDb || []).map(c => String(c.id) === String(destino.id) ? { ...c, ...payload } : c);
}

function finPlanoPersistirLocal() {
  if (typeof zSetState === 'function') zSetState('state.data.financeiroLancamentos', FINANCEIRO_LANCAMENTOS);
  if (typeof salvarLS === 'function') salvarLS();
  finPlanoInvalidarIndice();
}

async function finPlanoExecutarUnificarCategoria() {
  const m = finPlanoModal;
  if (!m || finPlanoSalvando || !m.destino) { if (m && !m.destino) showToast('⚠️', zUiText('Escolha a categoria de destino.')); return; }
  if (!finPlanoPodeEditar() || finPlanoFonte !== 'banco') return;
  const origem = finPlanoBuscarCategoria(m.tipo, m.chave);
  const destino = finPlanoBuscarCategoria(m.tipo, m.destino);
  if (!origem || !destino) return;
  finPlanoSalvando = true;
  try {
    const itens = (FINANCEIRO_LANCAMENTOS || []).filter(item => item && tipoLancamentoFinanceiroNormalizado(item.tipo) === m.tipo
      && finPlanoResolver(m.tipo, item.categoria) === origem);
    const res = await finPlanoMoverLancamentos(itens, destino.chave);
    await finPlanoAdicionarApelidos(destino, [origem.chave, ...origem.apelidos]);
    const payload = { ativo: false, apelidos: [], atualizado_por: finPlanoUsuario(), atualizado_em: new Date().toISOString() };
    const { error } = await sb.from('financeiro_categorias').update(payload).eq('id', origem.id);
    if (error) throw error;
    finPlanoDb = (finPlanoDb || []).map(c => String(c.id) === String(origem.id) ? { ...c, ...payload } : c);
    finPlanoPersistirLocal();
    finPlanoSalvando = false;
    finPlanoModal = null;
    showToast('✅', zUiText(`${res.movidos} lançamentos passaram para "${destino.nome}".`));
    renderFinanceiro();
  } catch (erro) {
    finPlanoSalvando = false;
    console.warn('Plano de contas: falha ao unificar', erro);
    showToast('⚠️', zUiText('Não foi possível concluir a unificação. Atualize a página e confira.'));
  }
}

// ---------- revisao da unificacao dos nomes antigos ----------

function finPlanoAbrirUnificacao() {
  finPlanoUnifAberto = true;
  finPlanoUnifConfirmar = false;
  finPlanoUnifEscolhas = {};
  finPlanoPendencias().forEach(p => { finPlanoUnifEscolhas[p.id] = p.destino || ''; });
  renderFinanceiro();
}

function finPlanoFecharUnificacao() {
  if (finPlanoSalvando) return;
  finPlanoUnifAberto = false;
  finPlanoUnifConfirmar = false;
  renderFinanceiro();
}

function finPlanoUnifEscolher(id, chave) {
  finPlanoUnifEscolhas[id] = chave || '';
  finPlanoUnifConfirmar = false;
  renderFinanceiro();
}

function finPlanoUnifSelecionadas() {
  return finPlanoPendencias().filter(p => finPlanoUnifEscolhas[p.id]);
}

function finPlanoUnificacaoHtml() {
  if (!finPlanoUnifAberto) return '';
  const pendencias = finPlanoPendencias();
  const podeEditar = finPlanoPodeEditar() && finPlanoFonte === 'banco';
  const selecionadas = pendencias.filter(p => finPlanoUnifEscolhas[p.id]);
  const qtd = selecionadas.reduce((s, p) => s + p.qtd, 0);
  const secoes = [
    { titulo: 'Com categoria sugerida', itens: pendencias.filter(p => p.destino) },
    { titulo: 'Escolha a categoria', itens: pendencias.filter(p => !p.destino) }
  ].filter(s => s.itens.length);
  const linha = p => {
    const opcoes = finPlanoOpcoes(p.tipo);
    const escolha = finPlanoUnifEscolhas[p.id] || '';
    return `<tr>
      <td><span class="fx-old">${zEscapeHtmlSafe(p.nome)}</span></td>
      <td><span class="fx-chip ${p.tipo === 'entrada' ? 'grn' : 'red'}">${zUiText(p.tipo === 'entrada' ? 'Entrada' : 'Saída')}</span></td>
      <td class="r">${p.qtd}</td>
      <td class="r">${finFmtMoeda(p.total)}</td>
      <td class="fx-ar">→</td>
      <td><select class="fx-select sm" ${podeEditar ? '' : 'disabled'} onchange="finPlanoUnifEscolher('${finEscapeAttr(p.id)}', this.value)">
        <option value="">${zUiText('Não unificar agora')}</option>
        ${opcoes.map(c => `<option value="${finEscapeAttr(c.chave)}" ${escolha === c.chave ? 'selected' : ''}>${zEscapeHtmlSafe(finPlanoGrupo(c.grupo).nome + ' · ' + c.nome)}</option>`).join('')}
      </select></td>
    </tr>`;
  };
  return `
  <div class="modal-backdrop show" onclick="if(event.target===this)finPlanoFecharUnificacao()">
    <div class="modal fx-modal fx-modal-wide">
      <div class="fx-modal-top"><div><div class="fx-kick">${zUiText('Plano de contas')}</div><div class="fx-modal-title">${zUiText('Revisar unificação de categorias')}</div>
        <div class="fx-modal-sub">${zUiText('Os lançamentos com o nome antigo passam para a categoria escolhida. Valores, datas e comprovantes não mudam. O nome antigo fica guardado como apelido da categoria.')}</div></div>
        <button class="mclose" onclick="finPlanoFecharUnificacao()">✕</button></div>
      <div class="fx-modal-body fx-unif">
        ${pendencias.length ? `<table class="fx-table">
          <thead><tr><th>${zUiText('Nome usado hoje')}</th><th>${zUiText('Tipo')}</th><th class="r">${zUiText('Lanç.')}</th><th class="r">${zUiText('Valor total')}</th><th></th><th>${zUiText('Vira')}</th></tr></thead>
          <tbody>${secoes.map(s => `<tr class="fx-gh"><td colspan="6">${zUiText(s.titulo)}</td></tr>${s.itens.map(linha).join('')}`).join('')}</tbody>
        </table>` : `<div class="fx-vazio">${zUiText('Tudo organizado: todos os lançamentos já usam categorias do plano.')}</div>`}
      </div>
      <div class="fx-modal-foot">
        <span class="fx-help">${zUiText(`${selecionadas.length} ${selecionadas.length === 1 ? 'nome selecionado' : 'nomes selecionados'} · ${qtd} ${qtd === 1 ? 'lançamento' : 'lançamentos'}`)}</span>
        <div class="fx-row">
          <button class="btn-c" onclick="finPlanoFecharUnificacao()">${zUiText('Fechar')}</button>
          ${podeEditar && selecionadas.length ? (finPlanoUnifConfirmar
            ? `<button class="btn-s fx-confirmar" onclick="finPlanoExecutarUnificacao()">${zUiText(`Confirmar: mover ${qtd} lançamentos`)}</button>`
            : `<button class="btn-s" onclick="finPlanoUnifConfirmar=true;renderFinanceiro()">${zUiText('Unificar selecionadas')}</button>`) : ''}
        </div>
      </div>
    </div>
  </div>`;
}

async function finPlanoExecutarUnificacao() {
  if (finPlanoSalvando || !finPlanoPodeEditar() || finPlanoFonte !== 'banco') return;
  if (typeof appPodePersistirNoSupabase === 'function' && !appPodePersistirNoSupabase({ mensagem: 'Sem conexão com o Supabase.' })) return;
  const selecionadas = finPlanoUnifSelecionadas();
  if (!selecionadas.length) return;
  finPlanoSalvando = true;
  let movidos = 0;
  let falhas = 0;
  for (const p of selecionadas) {
    const destino = finPlanoBuscarCategoria(p.tipo, finPlanoUnifEscolhas[p.id]);
    if (!destino) continue;
    try {
      const res = await finPlanoMoverLancamentos(p.itens, destino.chave);
      movidos += res.movidos;
      await finPlanoAdicionarApelidos(destino, [p.nome]);
      finPlanoInvalidarIndice();
    } catch (erro) {
      falhas += 1;
      console.warn('Plano de contas: falha ao unificar', p.nome, erro);
    }
  }
  finPlanoPersistirLocal();
  finPlanoSalvando = false;
  finPlanoUnifConfirmar = false;
  finPlanoUnifEscolhas = {};
  finPlanoPendencias().forEach(p => { finPlanoUnifEscolhas[p.id] = p.destino || ''; });
  showToast(falhas ? '⚠️' : '✅', zUiText(falhas
    ? `${movidos} lançamentos unificados. ${falhas} nomes não foram concluídos; tente de novo.`
    : `${movidos} lançamentos unificados.`));
  renderFinanceiro();
}
