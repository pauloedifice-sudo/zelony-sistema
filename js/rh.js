// DASH RH
// Estrutura atual de usuarios, equipes e unidades com recortes operacionais.

let rhBusca = '';
let rhFiltroUnidade = '';
let rhFiltroEquipe = '';
let rhFiltroPerfil = '';
let rhFiltroStatus = 'todos';
let rhFiltroOrigem = 'todos';
let rhFiltroCadastro = 'todos';
let rhAbaAtiva = 'visao_geral';
let rhFiltroPeriodo = 'all';
let rhBuscaRenderTimer = null;

const RH_ATIVACAO_LEGADO_SEM_VENDA_ISO = '2026-07-01';

const RH_STATUS_LABELS = {
  todos: 'Todos',
  ativo: 'Ativos',
  inativo: 'Inativos',
  pendente: 'Pendentes'
};

const RH_PERFIL_LABELS = {
  dono: 'Dono',
  dir: 'Diretor',
  ger: 'Gerente',
  cap: 'Capitão',
  cor: 'Corretor',
  fin: 'Financeiro',
  rh: 'RH'
};

const RH_CADASTRO_LABELS = {
  todos: 'Todos',
  prontos: 'Prontos para recebimento',
  pendencias: 'Com pendências',
  sem_telefone: 'Sem telefone',
  sem_banco: 'Sem banco/conta',
  sem_pix: 'Sem Pix'
};

const RH_ABA_LABELS = {
  visao_geral: 'Visão geral',
  producao: 'Produção',
  historico_status: 'Histórico de status'
};

const RH_PERIODO_LABELS = {
  all: 'Toda a base',
  ytd: 'Ano atual',
  '12m': 'Últimos 12 meses',
  '6m': 'Últimos 6 meses',
  '3m': 'Últimos 3 meses',
  '1m': 'Mês atual'
};

zSetState('state.ui.rhDashboard', {
  busca: rhBusca,
  unidade: rhFiltroUnidade,
  equipe: rhFiltroEquipe,
  perfil: rhFiltroPerfil,
  status: rhFiltroStatus,
  origem: rhFiltroOrigem,
  cadastro: rhFiltroCadastro,
  aba: rhAbaAtiva,
  periodo: rhFiltroPeriodo
});

function rhSyncState() {
  zSetState('state.ui.rhDashboard', {
    busca: rhBusca,
    unidade: rhFiltroUnidade,
    equipe: rhFiltroEquipe,
    perfil: rhFiltroPerfil,
    status: rhFiltroStatus,
    origem: rhFiltroOrigem,
    cadastro: rhFiltroCadastro,
    aba: rhAbaAtiva,
    periodo: rhFiltroPeriodo
  });
}

function rhDashboardPodeAcessar(roleAtual = role) {
  return ['dono', 'dir', 'fin', 'rh'].includes(String(roleAtual || '').toLowerCase());
}

function rhModuloVisivel() {
  const el = document.getElementById('mod-rh');
  return !!(el && !el.classList.contains('hidden'));
}

function rhTexto(valor, fallback = '') {
  const bruto = String(valor || '').trim();
  if (!bruto) return fallback;
  return typeof zUiText === 'function' ? zUiText(bruto) : bruto;
}

function rhAttr(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function rhNorm(valor) {
  if (typeof normalizarTextoBusca === 'function') return normalizarTextoBusca(valor);
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function rhNumero(valor) {
  return new Intl.NumberFormat('pt-BR').format(Number(valor) || 0);
}

function rhPercentual(parte, total, casas = 1) {
  if (!total) return '0%';
  return `${((Number(parte) || 0) / total * 100).toFixed(casas).replace('.', ',')}%`;
}

function rhStatusChave(usuario) {
  const status = typeof usuarioStatusNormalizado === 'function'
    ? usuarioStatusNormalizado(usuario)
    : rhTexto(usuario && usuario.status, 'Ativo');
  return rhNorm(status) || 'ativo';
}

function rhPerfilChave(usuario) {
  return typeof getPerfil === 'function' ? getPerfil(usuario && usuario.perfil) : rhNorm(usuario && usuario.perfil);
}

function rhPerfilLabel(chave) {
  return RH_PERFIL_LABELS[chave] || rhTexto(chave, 'Sem perfil');
}

function rhUnidadeValor(usuario) {
  return rhTexto(usuario && usuario.unidade, 'Sem unidade');
}

function rhEquipeValor(usuario) {
  return rhTexto(usuario && usuario.equipe, 'Sem equipe');
}

function rhListaUsuarios() {
  return Array.isArray(USUARIOS) ? USUARIOS.filter(Boolean) : [];
}

function rhUsuarioEhCorretor(usuario) {
  return rhPerfilChave(usuario) === 'cor';
}

function rhUsuarioEntraNaProducao(usuario) {
  const perfil = rhPerfilChave(usuario);
  return perfil === 'cor' || perfil === 'cap';
}

function rhUsuarioTemTelefone(usuario) {
  return !!String(usuario && usuario.tel || '').trim();
}

function rhUsuarioTemBanco(usuario) {
  return !!(String(usuario && usuario.banco || '').trim() && String(usuario && usuario.conta || '').trim());
}

function rhUsuarioTemPix(usuario) {
  return !!(String(usuario && usuario.pixTipo || '').trim() && String(usuario && usuario.pix || '').trim());
}

function rhUsuarioProntoRecebimento(usuario) {
  return rhUsuarioTemTelefone(usuario) && rhUsuarioTemBanco(usuario) && rhUsuarioTemPix(usuario);
}

function rhUsuarioEquipeObrigatoria(usuario) {
  return ['cor', 'cap', 'ger'].includes(rhPerfilChave(usuario));
}

function rhUsuarioTemPendenciaCadastro(usuario) {
  return !rhUsuarioProntoRecebimento(usuario)
    || !String(usuario && usuario.unidade || '').trim()
    || (rhUsuarioEquipeObrigatoria(usuario) && !String(usuario && usuario.equipe || '').trim());
}

function rhStatusAtende(usuario) {
  return rhFiltroStatus === 'todos' || rhStatusChave(usuario) === rhFiltroStatus;
}

function rhUnidadeAtende(usuario) {
  return !rhFiltroUnidade || rhUnidadeValor(usuario) === rhFiltroUnidade;
}

function rhEquipeAtende(usuario) {
  return !rhFiltroEquipe || rhEquipeValor(usuario) === rhFiltroEquipe;
}

function rhPerfilAtende(usuario) {
  return !rhFiltroPerfil || rhPerfilChave(usuario) === rhFiltroPerfil;
}

function rhOrigemAtende(usuario) {
  if (rhFiltroOrigem === 'todos') return true;
  const origemRh = !!(usuario && usuario.rhContratacao);
  return rhFiltroOrigem === 'rh' ? origemRh : !origemRh;
}

function rhCadastroAtende(usuario) {
  if (rhFiltroCadastro === 'todos') return true;
  if (rhFiltroCadastro === 'prontos') return rhUsuarioProntoRecebimento(usuario);
  if (rhFiltroCadastro === 'pendencias') return rhUsuarioTemPendenciaCadastro(usuario);
  if (rhFiltroCadastro === 'sem_telefone') return !rhUsuarioTemTelefone(usuario);
  if (rhFiltroCadastro === 'sem_banco') return !rhUsuarioTemBanco(usuario);
  if (rhFiltroCadastro === 'sem_pix') return !rhUsuarioTemPix(usuario);
  return true;
}

function rhBuscaAtende(usuario) {
  const busca = rhNorm(rhBusca);
  if (!busca) return true;
  return [
    usuario && usuario.nome,
    usuario && usuario.email,
    usuario && usuario.perfil,
    usuario && usuario.status,
    usuario && usuario.unidade,
    usuario && usuario.equipe
  ].some(valor => rhNorm(valor).includes(busca));
}

function rhBaseFiltrada() {
  return rhListaUsuarios().filter(usuario =>
    rhBuscaAtende(usuario)
    && rhStatusAtende(usuario)
    && rhUnidadeAtende(usuario)
    && rhEquipeAtende(usuario)
    && rhPerfilAtende(usuario)
    && rhOrigemAtende(usuario)
    && rhCadastroAtende(usuario)
  );
}

function rhOpcoesFiltros() {
  const lista = rhListaUsuarios();
  const unidades = [...new Set(lista.map(rhUnidadeValor))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const baseEquipes = lista.filter(usuario => !rhFiltroUnidade || rhUnidadeValor(usuario) === rhFiltroUnidade);
  const equipes = [...new Set(baseEquipes.map(rhEquipeValor))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const perfis = [...new Set(lista.map(rhPerfilChave).filter(Boolean))].sort((a, b) => rhPerfilLabel(a).localeCompare(rhPerfilLabel(b), 'pt-BR'));
  return { unidades, equipes, perfis };
}

function rhGarantirFiltrosValidos(opcoes) {
  let mudou = false;
  if (rhFiltroUnidade && !opcoes.unidades.includes(rhFiltroUnidade)) {
    rhFiltroUnidade = '';
    mudou = true;
  }
  if (rhFiltroEquipe && !opcoes.equipes.includes(rhFiltroEquipe)) {
    rhFiltroEquipe = '';
    mudou = true;
  }
  if (rhFiltroPerfil && !opcoes.perfis.includes(rhFiltroPerfil)) {
    rhFiltroPerfil = '';
    mudou = true;
  }
  if (mudou) rhSyncState();
}

function rhAgrupar(lista, seletorNome, seletorMeta) {
  const mapa = new Map();
  lista.forEach(usuario => {
    const nome = rhTexto(seletorNome(usuario), 'Sem identificação');
    const chave = rhNorm(nome) || nome;
    if (!mapa.has(chave)) {
      mapa.set(chave, {
        nome,
        total: 0,
        ativos: 0,
        inativos: 0,
        pendentes: 0,
        corretoresTotal: 0,
        corretoresAtivos: 0,
        origemRh: 0,
        prontos: 0,
        semTelefone: 0,
        semBanco: 0,
        semPix: 0,
        metas: new Set()
      });
    }
    const item = mapa.get(chave);
    const status = rhStatusChave(usuario);
    item.total += 1;
    if (status === 'ativo') item.ativos += 1;
    else if (status === 'inativo') item.inativos += 1;
    else item.pendentes += 1;
    if (rhUsuarioEhCorretor(usuario)) {
      item.corretoresTotal += 1;
      if (status === 'ativo') item.corretoresAtivos += 1;
    }
    if (usuario && usuario.rhContratacao) item.origemRh += 1;
    if (rhUsuarioProntoRecebimento(usuario)) item.prontos += 1;
    if (!rhUsuarioTemTelefone(usuario)) item.semTelefone += 1;
    if (!rhUsuarioTemBanco(usuario)) item.semBanco += 1;
    if (!rhUsuarioTemPix(usuario)) item.semPix += 1;
    const meta = seletorMeta ? rhTexto(seletorMeta(usuario), '') : '';
    if (meta) item.metas.add(meta);
  });

  return [...mapa.values()]
    .map(item => ({
      ...item,
      meta: item.metas.size === 1 ? [...item.metas][0] : item.metas.size > 1 ? 'Múltiplas' : '—'
    }))
    .sort((a, b) =>
      (b.ativos - a.ativos)
      || (b.total - a.total)
      || a.nome.localeCompare(b.nome, 'pt-BR')
    );
}

function rhResumoBase(lista) {
  const ativos = lista.filter(usuario => rhStatusChave(usuario) === 'ativo');
  const inativos = lista.filter(usuario => rhStatusChave(usuario) === 'inativo');
  const pendentes = lista.filter(usuario => rhStatusChave(usuario) === 'pendente');
  const corretores = lista.filter(rhUsuarioEhCorretor);
  const corretoresAtivos = ativos.filter(rhUsuarioEhCorretor);
  const equipesAtivas = new Set(ativos.map(rhEquipeValor).filter(equipe => equipe && equipe !== 'Sem equipe')).size;
  const unidadesAtivas = new Set(ativos.map(rhUnidadeValor).filter(unidade => unidade && unidade !== 'Sem unidade')).size;
  const prontos = ativos.filter(rhUsuarioProntoRecebimento);

  const alertas = {
    semTelefone: ativos.filter(usuario => !rhUsuarioTemTelefone(usuario)),
    semBanco: ativos.filter(usuario => !rhUsuarioTemBanco(usuario)),
    semPix: ativos.filter(usuario => !rhUsuarioTemPix(usuario)),
    semEquipe: ativos.filter(usuario => rhUsuarioEquipeObrigatoria(usuario) && rhEquipeValor(usuario) === 'Sem equipe'),
    semUnidade: ativos.filter(usuario => rhUnidadeValor(usuario) === 'Sem unidade'),
    prontos
  };

  return {
    total: lista.length,
    ativos,
    inativos,
    pendentes,
    corretores,
    corretoresAtivos,
    equipesAtivas,
    unidadesAtivas,
    prontos,
    porUnidade: rhAgrupar(lista, rhUnidadeValor),
    porEquipe: rhAgrupar(lista, rhEquipeValor, rhUnidadeValor),
    porPerfil: rhAgrupar(lista, usuario => rhPerfilLabel(rhPerfilChave(usuario))),
    porOrigem: rhAgrupar(lista, usuario => usuario && usuario.rhContratacao ? 'RH' : 'Direto'),
    alertas
  };
}

function rhFiltrosAtivosCount() {
  return [
    rhBusca,
    rhFiltroUnidade,
    rhFiltroEquipe,
    rhFiltroPerfil,
    rhFiltroStatus !== 'todos' ? rhFiltroStatus : '',
    rhFiltroOrigem !== 'todos' ? rhFiltroOrigem : '',
    rhFiltroCadastro !== 'todos' ? rhFiltroCadastro : '',
    rhAbaAtiva !== 'visao_geral' && rhFiltroPeriodo !== 'all' ? rhFiltroPeriodo : ''
  ].filter(Boolean).length;
}

function rhCancelarBuscaRenderPendente() {
  if (!rhBuscaRenderTimer) return;
  clearTimeout(rhBuscaRenderTimer);
  rhBuscaRenderTimer = null;
}

function rhAgendarRenderBusca() {
  rhCancelarBuscaRenderPendente();
  rhBuscaRenderTimer = setTimeout(() => {
    rhBuscaRenderTimer = null;
    renderRhDashboard();
  }, 140);
}

function rhCapturarEstadoBusca() {
  if (typeof document === 'undefined') return null;
  const ativo = document.activeElement;
  if (!ativo || ativo.id !== 'rh-busca') return null;
  const valor = String(ativo.value || '');
  const fimPadrao = valor.length;
  return {
    inicio: typeof ativo.selectionStart === 'number' ? ativo.selectionStart : fimPadrao,
    fim: typeof ativo.selectionEnd === 'number' ? ativo.selectionEnd : fimPadrao
  };
}

function rhRestaurarEstadoBusca(estado) {
  if (!estado || typeof document === 'undefined') return;
  const campo = document.getElementById('rh-busca');
  if (!campo) return;
  campo.focus({ preventScroll: true });
  const tamanho = String(campo.value || '').length;
  const inicio = Math.max(0, Math.min(estado.inicio, tamanho));
  const fim = Math.max(0, Math.min(estado.fim, tamanho));
  try {
    campo.setSelectionRange(inicio, fim);
  } catch (_e) {}
}

function rhSetFiltro(campo, valor) {
  if (campo === 'busca') rhBusca = valor || '';
  if (campo === 'unidade') rhFiltroUnidade = valor || '';
  if (campo === 'equipe') rhFiltroEquipe = valor || '';
  if (campo === 'perfil') rhFiltroPerfil = valueOrEmpty(valor);
  if (campo === 'status') rhFiltroStatus = valor || 'todos';
  if (campo === 'origem') rhFiltroOrigem = valor || 'todos';
  if (campo === 'cadastro') rhFiltroCadastro = valor || 'todos';
  if (campo === 'periodo') rhFiltroPeriodo = valor || 'all';
  if (campo === 'aba') rhAbaAtiva = valor || 'visao_geral';
  if (campo === 'unidade' && rhFiltroEquipe) {
    const equipes = rhOpcoesFiltros().equipes;
    if (!equipes.includes(rhFiltroEquipe)) rhFiltroEquipe = '';
  }
  rhSyncState();
  if (campo === 'busca') {
    rhAgendarRenderBusca();
    return;
  }
  rhCancelarBuscaRenderPendente();
  renderRhDashboard();
}

function valueOrEmpty(valor) {
  return valor || '';
}

function rhLimparFiltros() {
  rhCancelarBuscaRenderPendente();
  rhBusca = '';
  rhFiltroUnidade = '';
  rhFiltroEquipe = '';
  rhFiltroPerfil = '';
  rhFiltroStatus = 'todos';
  rhFiltroOrigem = 'todos';
  rhFiltroCadastro = 'todos';
  rhFiltroPeriodo = 'all';
  rhSyncState();
  renderRhDashboard();
}

function rhPad2(valor) {
  return String(valor).padStart(2, '0');
}

function rhDateParaIso(data) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) return '';
  return `${data.getFullYear()}-${rhPad2(data.getMonth() + 1)}-${rhPad2(data.getDate())}`;
}

function rhIsoParaDate(valor) {
  const bruto = String(valor || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bruto)) return null;
  const [ano, mes, dia] = bruto.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia, 12, 0, 0, 0);
  return Number.isNaN(data.getTime()) ? null : data;
}

function rhIsoParaBr(valor, fallback = 'Sem data') {
  const data = rhIsoParaDate(valor);
  return data ? formatarDataLocal(data, { comAno: true }) : fallback;
}

function rhInicioMes(data) {
  return new Date(data.getFullYear(), data.getMonth(), 1, 12, 0, 0, 0);
}

function rhFimMes(data) {
  return new Date(data.getFullYear(), data.getMonth() + 1, 0, 12, 0, 0, 0);
}

function rhMesKey(data) {
  return `${data.getFullYear()}-${rhPad2(data.getMonth() + 1)}`;
}

function rhMesLabel(chave) {
  const match = String(chave || '').match(/^(\d{4})-(\d{2})$/);
  if (!match) return 'Mês';
  const ano = match[1];
  const mes = parseInt(match[2], 10) - 1;
  const nomes = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ'];
  return `${nomes[mes] || 'MES'}/${ano.slice(-2)}`;
}

function rhCompararDataAsc(a, b) {
  return a.getTime() - b.getTime();
}

function rhCompararDataDesc(a, b) {
  return b.getTime() - a.getTime();
}

function rhEventoTipoNormalizado(tipo) {
  const valor = rhNorm(tipo);
  if (valor === 'ativado') return 'ativado';
  if (valor === 'inativado') return 'inativado';
  if (valor === 'reativado') return 'reativado';
  return '';
}

function rhEventoData(evento) {
  if (!evento || typeof evento !== 'object') return null;
  if (typeof evento.ts === 'string' && evento.ts.trim()) {
    const dataTs = new Date(evento.ts);
    if (!Number.isNaN(dataTs.getTime())) {
      return new Date(dataTs.getFullYear(), dataTs.getMonth(), dataTs.getDate(), 12, 0, 0, 0);
    }
  }
  const bruto = String(evento.data || evento.d || '').trim();
  if (!bruto) return null;
  const info = typeof obterMomentoHistorico === 'function'
    ? obterMomentoHistorico({ d: bruto }, { preferTs: false })
    : null;
  return info && info.date ? new Date(info.date.getFullYear(), info.date.getMonth(), info.date.getDate(), 12, 0, 0, 0) : null;
}

function rhHistAfetaFluxo(hist) {
  const tipo = String(hist && hist.tipo || '').trim().toLowerCase();
  return tipo !== 'edicao'
    && tipo !== 'distrato'
    && tipo !== 'reversao'
    && tipo !== 'obs'
    && tipo !== 'pend_comercial'
    && tipo !== 'pend_comercial_editada'
    && tipo !== 'pend_comercial_resolvida'
    && tipo !== 'corretor_vinculo'
    && tipo !== 'prev_receb_manual'
    && tipo !== 'prev_receb_editada';
}

function rhVendaData(venda) {
  if (!venda || typeof venda !== 'object') return null;
  const hist = Array.isArray(venda.hist) ? venda.hist : [];
  const base = hist.find(item => item && rhHistAfetaFluxo(item)) || hist[0] || null;
  const infoHist = base && typeof obterMomentoHistorico === 'function'
    ? (obterMomentoHistorico(base, { preferTs: false }) || obterMomentoHistorico(base))
    : null;
  if (infoHist && infoHist.date) {
    return new Date(infoHist.date.getFullYear(), infoHist.date.getMonth(), infoHist.date.getDate(), 12, 0, 0, 0);
  }
  const bruto = String(venda.data || '').trim();
  if (!bruto || typeof obterMomentoHistorico !== 'function') return null;
  const infoData = obterMomentoHistorico({ d: bruto }, { preferTs: false });
  return infoData && infoData.date
    ? new Date(infoData.date.getFullYear(), infoData.date.getMonth(), infoData.date.getDate(), 12, 0, 0, 0)
    : null;
}

function rhListaVendasIndexadas() {
  const lista = [];
  (Array.isArray(VENDAS) ? VENDAS : []).forEach(venda => {
    if (!venda || venda.distratada) return;
    const data = rhVendaData(venda);
    if (!data) return;
    const usuario = typeof getUsuarioCorretorDaVenda === 'function'
      ? getUsuarioCorretorDaVenda(venda, { permitirAproximado: true })
      : null;
    if (!usuario || usuario.id == null) return;
    lista.push({ venda, data, usuario });
  });
  return lista.sort((a, b) => rhCompararDataAsc(a.data, b.data));
}

function rhPrimeiraVendaPorUsuario(vendasIndexadas) {
  const mapa = new Map();
  (vendasIndexadas || []).forEach(item => {
    const chave = String(item && item.usuario && item.usuario.id || '');
    if (!chave) return;
    const atual = mapa.get(chave);
    if (!atual || item.data.getTime() < atual.getTime()) mapa.set(chave, item.data);
  });
  return mapa;
}

function rhNormalizarDataIso(valor) {
  const bruto = String(valor || '').trim();
  if (!bruto) return '';
  if (typeof normalizarDataUsuarioCampo === 'function') return normalizarDataUsuarioCampo(bruto);
  const iso = rhIsoParaDate(bruto);
  if (iso) return rhDateParaIso(iso);
  const info = typeof obterMomentoHistorico === 'function'
    ? obterMomentoHistorico({ d: bruto }, { preferTs: false })
    : null;
  return info && info.date ? rhDateParaIso(info.date) : '';
}

function rhUsuarioHistoricoStatusBase(usuario) {
  if (typeof usuarioHistoricoStatusLista === 'function') return usuarioHistoricoStatusLista(usuario && usuario.historicoStatus);
  if (Array.isArray(usuario && usuario.historicoStatus)) return usuario.historicoStatus.map(item => ({ ...item }));
  return [];
}

function rhUsuarioPrimeiraAtivacaoHistoricoIso(usuario) {
  let primeiraData = null;
  rhUsuarioHistoricoStatusBase(usuario).forEach(evento => {
    const tipo = rhEventoTipoNormalizado(evento && evento.tipo);
    if (!tipo || (tipo !== 'ativado' && tipo !== 'reativado')) return;
    const data = rhEventoData(evento);
    if (!data) return;
    if (!primeiraData || data.getTime() < primeiraData.getTime()) primeiraData = data;
  });
  return primeiraData ? rhDateParaIso(primeiraData) : '';
}

function rhUsuarioUltimaInativacaoHistoricoIso(usuario) {
  let ultimaData = null;
  rhUsuarioHistoricoStatusBase(usuario).forEach(evento => {
    const tipo = rhEventoTipoNormalizado(evento && evento.tipo);
    if (tipo !== 'inativado') return;
    const data = rhEventoData(evento);
    if (!data) return;
    if (!ultimaData || data.getTime() > ultimaData.getTime()) ultimaData = data;
  });
  return ultimaData ? rhDateParaIso(ultimaData) : '';
}

function rhUsuarioAtivacaoIso(usuario, primeiraVendaMap) {
  const explicita = rhNormalizarDataIso(usuario && (usuario.dataAtivacao || usuario.data_ativacao));
  if (explicita) return explicita;
  const ativacaoHistorico = rhUsuarioPrimeiraAtivacaoHistoricoIso(usuario);
  if (ativacaoHistorico) return ativacaoHistorico;
  const primeiraVenda = primeiraVendaMap && primeiraVendaMap.get(String(usuario && usuario.id || ''));
  if (primeiraVenda instanceof Date && !Number.isNaN(primeiraVenda.getTime())) {
    const dataBase = rhIsoParaDate(RH_ATIVACAO_LEGADO_SEM_VENDA_ISO);
    if (dataBase && primeiraVenda.getTime() < dataBase.getTime()) return rhDateParaIso(primeiraVenda);
  }
  return rhStatusChave(usuario) === 'pendente' ? '' : RH_ATIVACAO_LEGADO_SEM_VENDA_ISO;
}

function rhUsuarioInativacaoIso(usuario, ativacaoIso = '') {
  const explicita = rhNormalizarDataIso(usuario && (usuario.dataInativacao || usuario.data_inativacao));
  if (explicita) return explicita;
  const historico = rhUsuarioUltimaInativacaoHistoricoIso(usuario);
  if (historico) return historico;
  if (rhStatusChave(usuario) !== 'inativo') return '';
  const ativacaoRef = rhNormalizarDataIso(ativacaoIso || usuario && (usuario.dataAtivacao || usuario.data_ativacao));
  const dataAtivacao = rhIsoParaDate(ativacaoRef);
  const dataBase = rhIsoParaDate(RH_ATIVACAO_LEGADO_SEM_VENDA_ISO);
  if (dataAtivacao && dataBase && dataAtivacao.getTime() < dataBase.getTime()) return RH_ATIVACAO_LEGADO_SEM_VENDA_ISO;
  return ativacaoRef || RH_ATIVACAO_LEGADO_SEM_VENDA_ISO;
}

function rhUsuarioEventosStatus(usuario, primeiraVendaMap) {
  const base = rhUsuarioHistoricoStatusBase(usuario);
  const eventos = base.filter(item => rhEventoTipoNormalizado(item && item.tipo)).map(item => ({ ...item }));
  const ativacaoIso = rhUsuarioAtivacaoIso(usuario, primeiraVendaMap);
  const inativacaoIso = rhUsuarioInativacaoIso(usuario, ativacaoIso);

  if (ativacaoIso) {
    const jaTemAtivacao = eventos.some(item => {
      const tipo = rhEventoTipoNormalizado(item && item.tipo);
      const data = rhEventoData(item);
      return (tipo === 'ativado' || tipo === 'reativado') && data && rhDateParaIso(data) === ativacaoIso;
    });
    if (!jaTemAtivacao) {
      eventos.push({
        tipo: 'ativado',
        data: rhIsoParaBr(ativacaoIso, ''),
        ts: `${ativacaoIso}T12:00:00.000Z`,
        por: 'Sistema',
        statusAnterior: '',
        statusNovo: 'Ativo',
        origem: 'base'
      });
    }
  }

  if (inativacaoIso) {
    const jaTemInativacao = eventos.some(item => {
      const tipo = rhEventoTipoNormalizado(item && item.tipo);
      const data = rhEventoData(item);
      return tipo === 'inativado' && data && rhDateParaIso(data) === inativacaoIso;
    });
    if (!jaTemInativacao) {
      eventos.push({
        tipo: 'inativado',
        data: rhIsoParaBr(inativacaoIso, ''),
        ts: `${inativacaoIso}T12:00:00.000Z`,
        por: 'Sistema',
        statusAnterior: 'Ativo',
        statusNovo: 'Inativo',
        origem: 'base'
      });
    }
  }

  return eventos.sort((a, b) => {
    const dataA = rhEventoData(a) || new Date(0);
    const dataB = rhEventoData(b) || new Date(0);
    return rhCompararDataAsc(dataA, dataB);
  });
}

function rhUsuarioPeriodosAtivos(usuario, primeiraVendaMap) {
  const ativacaoIso = rhUsuarioAtivacaoIso(usuario, primeiraVendaMap);
  const inicioBase = rhIsoParaDate(ativacaoIso);
  if (!inicioBase) return [];
  const eventos = rhUsuarioEventosStatus(usuario, primeiraVendaMap);
  const periodos = [];
  let inicioAtual = new Date(inicioBase.getTime());

  eventos.forEach(evento => {
    const data = rhEventoData(evento);
    if (!data) return;
    const tipo = rhEventoTipoNormalizado(evento && evento.tipo);
    if ((tipo === 'ativado' || tipo === 'reativado') && !inicioAtual) {
      inicioAtual = data;
      return;
    }
    if (tipo !== 'inativado' || !inicioAtual) return;
    const fim = data.getTime() < inicioAtual.getTime() ? inicioAtual : data;
    periodos.push({ inicio: new Date(inicioAtual.getTime()), fim: new Date(fim.getTime()) });
    inicioAtual = null;
  });

  if (inicioAtual) {
    const fimBase = rhStatusChave(usuario) === 'inativo'
      ? (rhIsoParaDate(rhUsuarioInativacaoIso(usuario, ativacaoIso)) || inicioBase)
      : new Date();
    const fim = fimBase.getTime() < inicioAtual.getTime() ? inicioAtual : fimBase;
    periodos.push({ inicio: new Date(inicioAtual.getTime()), fim: new Date(fim.getTime()) });
  }

  return periodos.filter(periodo => periodo.inicio && periodo.fim && periodo.fim.getTime() >= periodo.inicio.getTime());
}

function rhDataNosPeriodos(data, periodos) {
  return (periodos || []).some(periodo => data.getTime() >= periodo.inicio.getTime() && data.getTime() <= periodo.fim.getTime());
}

function rhRecortePeriodo() {
  const hoje = new Date();
  const fim = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate(), 12, 0, 0, 0);
  if (rhFiltroPeriodo === 'all') return { inicio: null, fim };
  if (rhFiltroPeriodo === 'ytd') return { inicio: new Date(fim.getFullYear(), 0, 1, 12, 0, 0, 0), fim };
  if (rhFiltroPeriodo === '1m') return { inicio: rhInicioMes(fim), fim };
  const meses = parseInt(String(rhFiltroPeriodo).replace(/\D/g, ''), 10);
  if (Number.isFinite(meses) && meses > 0) {
    return { inicio: new Date(fim.getFullYear(), fim.getMonth() - (meses - 1), 1, 12, 0, 0, 0), fim };
  }
  return { inicio: null, fim };
}

function rhDataNoRecorte(data, recorte) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) return false;
  if (!recorte || !recorte.inicio) return data.getTime() <= recorte.fim.getTime();
  return data.getTime() >= recorte.inicio.getTime() && data.getTime() <= recorte.fim.getTime();
}

function rhMesesDosPeriodos(periodos, recorte) {
  const chaves = new Set();
  (periodos || []).forEach(periodo => {
    const inicioReal = recorte && recorte.inicio && periodo.inicio.getTime() < recorte.inicio.getTime()
      ? recorte.inicio
      : periodo.inicio;
    const fimReal = recorte && recorte.fim && periodo.fim.getTime() > recorte.fim.getTime()
      ? recorte.fim
      : periodo.fim;
    if (!inicioReal || !fimReal || fimReal.getTime() < inicioReal.getTime()) return;
    let cursor = rhInicioMes(inicioReal);
    const limite = rhInicioMes(fimReal);
    while (cursor.getTime() <= limite.getTime()) {
      chaves.add(rhMesKey(cursor));
      cursor = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1, 12, 0, 0, 0);
    }
  });
  return [...chaves].sort();
}

function rhMediaNumero(valor, divisor) {
  if (!divisor) return 0;
  return Number((valor / divisor).toFixed(1));
}

function rhMontarDadosProducao(baseUsuarios, vendasIndexadas, primeiraVendaMap) {
  const operadores = (baseUsuarios || []).filter(rhUsuarioEntraNaProducao);
  const recorte = rhRecortePeriodo();
  const vendasPorUsuario = new Map();
  (vendasIndexadas || []).forEach(item => {
    const chave = String(item && item.usuario && item.usuario.id || '');
    if (!chave) return;
    if (!vendasPorUsuario.has(chave)) vendasPorUsuario.set(chave, []);
    vendasPorUsuario.get(chave).push(item);
  });

  const mesesVisiveis = new Set();
  const linhas = operadores.map(usuario => {
    const chave = String(usuario.id);
    const periodos = rhUsuarioPeriodosAtivos(usuario, primeiraVendaMap);
    const mesesAtivos = rhMesesDosPeriodos(periodos, recorte);
    mesesAtivos.forEach(item => mesesVisiveis.add(item));
    const meses = {};
    let totalVendas = 0;
    let vgv = 0;

    (vendasPorUsuario.get(chave) || []).forEach(item => {
      if (!rhDataNoRecorte(item.data, recorte)) return;
      if (!rhDataNosPeriodos(item.data, periodos)) return;
      const mes = rhMesKey(item.data);
      meses[mes] = (meses[mes] || 0) + 1;
      mesesVisiveis.add(mes);
      totalVendas += 1;
      vgv += Number(item.venda && item.venda.valor) || 0;
    });

    const mesesAtivosTotal = mesesAtivos.length || (totalVendas ? new Set(Object.keys(meses)).size : 0);
    const mediaMensal = rhMediaNumero(totalVendas, mesesAtivosTotal || 0);
    return {
      usuario,
      equipe: rhEquipeValor(usuario),
      status: usuarioStatusPadrao(usuario && usuario.status),
      ativacaoIso: rhUsuarioAtivacaoIso(usuario, primeiraVendaMap),
      mesesAtivos: mesesAtivosTotal,
      meses,
      totalVendas,
      mediaMensal,
      vgv,
      periodos
    };
  }).sort((a, b) => b.totalVendas - a.totalVendas || b.mediaMensal - a.mediaMensal || String(a.usuario.nome || '').localeCompare(String(b.usuario.nome || ''), 'pt-BR'));

  const equipesMap = new Map();
  linhas.forEach(linha => {
    const chaveEquipe = rhNorm(linha.equipe) || linha.equipe;
    if (!equipesMap.has(chaveEquipe)) {
      equipesMap.set(chaveEquipe, {
        nome: linha.equipe,
        totalVendas: 0,
        vgv: 0,
        corretores: 0,
        corretoresAtivos: 0,
        semVenda: 0,
        meses: {},
        mesesAtivos: new Set()
      });
    }
    const item = equipesMap.get(chaveEquipe);
    item.totalVendas += linha.totalVendas;
    item.vgv += linha.vgv;
    item.corretores += 1;
    if (linha.status === 'Ativo') item.corretoresAtivos += 1;
    if (!linha.totalVendas) item.semVenda += 1;
    Object.entries(linha.meses).forEach(([mes, valor]) => {
      item.meses[mes] = (item.meses[mes] || 0) + valor;
    });
    rhMesesDosPeriodos(linha.periodos, recorte).forEach(mes => item.mesesAtivos.add(mes));
  });

  const equipes = [...equipesMap.values()].map(item => ({
    nome: item.nome,
    totalVendas: item.totalVendas,
    vgv: item.vgv,
    corretores: item.corretores,
    corretoresAtivos: item.corretoresAtivos,
    semVenda: item.semVenda,
    meses: item.meses,
    mesesAtivos: item.mesesAtivos.size,
    mediaMensal: rhMediaNumero(item.totalVendas, item.mesesAtivos.size || 0)
  })).sort((a, b) => b.totalVendas - a.totalVendas || b.mediaMensal - a.mediaMensal || a.nome.localeCompare(b.nome, 'pt-BR'));

  const totalVendas = linhas.reduce((soma, linha) => soma + linha.totalVendas, 0);
  const totalVgv = linhas.reduce((soma, linha) => soma + linha.vgv, 0);
  const operadoresSemVenda = linhas.filter(linha => !linha.totalVendas).length;
  const mediaMensalOperadores = linhas.length
    ? Number((linhas.reduce((soma, linha) => soma + linha.mediaMensal, 0) / linhas.length).toFixed(1))
    : 0;

  return {
    operadores,
    corretores: operadores,
    linhas,
    equipes,
    meses: [...mesesVisiveis].sort(),
    totalVendas,
    totalVgv,
    operadoresSemVenda,
    corretoresSemVenda: operadoresSemVenda,
    mediaMensalOperadores,
    mediaMensalCorretores: mediaMensalOperadores,
    topOperador: linhas[0] || null,
    topCorretor: linhas[0] || null,
    topEquipe: equipes[0] || null
  };
}

function rhMontarDadosStatus(baseUsuarios, primeiraVendaMap) {
  const recorte = rhRecortePeriodo();
  const eventos = [];
  const mesesMap = new Map();
  (baseUsuarios || []).forEach(usuario => {
    rhUsuarioEventosStatus(usuario, primeiraVendaMap).forEach(evento => {
      const data = rhEventoData(evento);
      if (!data || !rhDataNoRecorte(data, recorte)) return;
      const tipo = rhEventoTipoNormalizado(evento.tipo);
      if (!tipo) return;
      const mes = rhMesKey(data);
      if (!mesesMap.has(mes)) mesesMap.set(mes, { mes, ativado: 0, inativado: 0, reativado: 0 });
      const resumoMes = mesesMap.get(mes);
      resumoMes[tipo] += 1;
      eventos.push({
        usuario,
        tipo,
        data,
        dataBr: formatarDataLocal(data, { comAno: true }),
        por: String(evento.por || 'Sistema').trim() || 'Sistema',
        origem: String(evento.origem || '').trim(),
        statusAnterior: String(evento.statusAnterior || '').trim(),
        statusNovo: String(evento.statusNovo || '').trim()
      });
    });
  });

  eventos.sort((a, b) => rhCompararDataDesc(a.data, b.data) || String(a.usuario && a.usuario.nome || '').localeCompare(String(b.usuario && b.usuario.nome || ''), 'pt-BR'));
  const porMes = [...mesesMap.values()].sort((a, b) => String(b.mes).localeCompare(String(a.mes)));
  const ativados = eventos.filter(item => item.tipo === 'ativado').length;
  const inativados = eventos.filter(item => item.tipo === 'inativado').length;
  const reativados = eventos.filter(item => item.tipo === 'reativado').length;

  return {
    eventos,
    porMes,
    ativados,
    inativados,
    reativados,
    saldo: ativados + reativados - inativados
  };
}

function renderRhDashboard() {
  const cont = document.getElementById('rh-dashboard-content');
  if (!cont) return;
  const estadoBusca = rhCapturarEstadoBusca();

  if (!rhDashboardPodeAcessar()) {
    cont.innerHTML = `<div class="rh-locked">
      <div class="rh-locked-icon">${zUiText('RH')}</div>
      <div class="rh-locked-title">${zUiText('Acesso restrito')}</div>
      <div class="rh-locked-sub">${zUiText('O Dash RH fica disponível somente para RH, Dono, Diretor e Financeiro, porque reune estrutura da equipe, situação cadastral e leitura gerencial dos usuarios.')}</div>
    </div>`;
    return;
  }

  const opcoes = rhOpcoesFiltros();
  rhGarantirFiltrosValidos(opcoes);
  const listaTotal = rhListaUsuarios();
  const base = rhBaseFiltrada();
  const resumo = rhResumoBase(base);
  const origemRhAtiva = resumo.ativos.filter(usuario => !!(usuario && usuario.rhContratacao)).length;
  const vendasIndexadas = rhListaVendasIndexadas();
  const primeiraVendaMap = rhPrimeiraVendaPorUsuario(vendasIndexadas);
  const producao = rhMontarDadosProducao(base, vendasIndexadas, primeiraVendaMap);
  const historicoStatus = rhMontarDadosStatus(base, primeiraVendaMap);

  cont.innerHTML = rhxHtml({ opcoes, resumo, origemRhAtiva, producao, historicoStatus, totalUsuarios: listaTotal.length });
  rhRestaurarEstadoBusca(estadoBusca);
}

zRegisterModule('rhDashboard', {
  renderRhDashboard,
  rhSetFiltro,
  rhLimparFiltros,
  rhDashboardPodeAcessar
});
