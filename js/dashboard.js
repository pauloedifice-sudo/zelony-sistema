// DASHBOARD
// Resultado comercial em tempo real, sem vendas distratadas e sem comissões.

let dashDataDe = '';
let dashDataAte = '';
let dashRealtimeCanal = null;
let dashRealtimeAtivo = false;
let dashPollTimer = null;
let dashAtualizando = false;
let dashUltimaAtualizacao = '';

const DASH_VENDAS_COLS = 'id,data,mes,cliente,produto,construtora,origem,unidade,corretor,capitao,gerente,diretor,diretor2,cca,valor,pct,imp,pct_cor,pct_cap,pct_ger,pct_dir,pct_dir2,pct_rh,bonus,bonus_pct_dir,bonus_pct_dir2,bonus_pct_ger,bonus_pct_cor,bonus_forma,bonus_status,bonus_obs,etapa,hist,distratada,ref_local,proponente1,proponente2,telefone1,telefone2,comissao_recebida_em';

function dashSyncState() {
  zSetState('state.ui.dashboard', {
    dataDe: dashDataDe,
    dataAte: dashDataAte,
    realtimeAtivo: dashRealtimeAtivo,
    ultimaAtualizacao: dashUltimaAtualizacao
  });
}

dashSyncState();

function dashModuloVisivel() {
  const el = document.getElementById('mod-dashboard');
  return !!(el && !el.classList.contains('hidden'));
}

function dashTexto(valor, fallback = '') {
  const bruto = String(valor || '').trim();
  if (!bruto) return fallback;
  return typeof zUiText === 'function' ? zUiText(bruto) : bruto;
}

function dashAttr(valor) {
  return String(valor == null ? '' : valor)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function dashNorm(valor) {
  if (typeof normalizarTextoBusca === 'function') return normalizarTextoBusca(valor);
  return String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

function dashMoney(valor) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0
  }).format(Number(valor) || 0);
}

function dashNumero(valor) {
  return new Intl.NumberFormat('pt-BR').format(Number(valor) || 0);
}

function dashHojeISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function dashParseISO(valor) {
  const bruto = String(valor || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(bruto)) return null;
  const [ano, mes, dia] = bruto.split('-').map(Number);
  const data = new Date(ano, mes - 1, dia, 12, 0, 0, 0);
  return Number.isNaN(data.getTime()) ? null : data;
}

function dashDataSomenteDia(data) {
  if (!(data instanceof Date) || Number.isNaN(data.getTime())) return null;
  return new Date(data.getFullYear(), data.getMonth(), data.getDate(), 12, 0, 0, 0);
}

function dashMesAtualNome() {
  const meses = ['JANEIRO', 'FEVEREIRO', 'MARCO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'];
  const mes = meses[new Date().getMonth()];
  return typeof normalizarMesVenda === 'function' ? normalizarMesVenda(mes) : mes;
}

function dashPeriodoLiberado() {
  // Dono e Diretor podem escolher um período customizado (semestre, trimestre etc.)
  // e assim ver quem lidera o ranking fora do mês atual. Os demais perfis
  // (corretor, capitão, gerente...) ficam sempre travados no mês atual.
  return ['dono', 'dir'].includes(role);
}

function dashPeriodoLabel() {
  if (dashPeriodoLiberado() && (dashDataDe || dashDataAte)) {
    const de = dashDataDe ? dashFormatarDataISO(dashDataDe) : 'início';
    const ate = dashDataAte ? dashFormatarDataISO(dashDataAte) : 'hoje';
    return `${de} até ${ate}`;
  }
  return dashTexto(dashMesAtualNome());
}

function dashFormatarDataISO(valor) {
  const data = dashParseISO(valor);
  if (!data) return '';
  return `${String(data.getDate()).padStart(2, '0')}/${String(data.getMonth() + 1).padStart(2, '0')}/${data.getFullYear()}`;
}

function dashDataVenda(v) {
  const hist = Array.isArray(v && v.hist) ? v.hist[0] : null;
  if (typeof obterMomentoHistorico === 'function') {
    const info = obterMomentoHistorico(hist, { preferTs: false });
    if (info && info.date && info.precision !== 'daymonth') return dashDataSomenteDia(info.date);
  }

  const bruto = String((v && v.data) || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(bruto)) return dashParseISO(bruto);

  const partes = bruto.split('/');
  if (partes.length >= 2) {
    const dia = parseInt(partes[0], 10);
    const mes = parseInt(partes[1], 10) - 1;
    const anoBase = dashDataDe ? dashParseISO(dashDataDe)?.getFullYear() : new Date().getFullYear();
    if (Number.isFinite(dia) && Number.isFinite(mes) && mes >= 0 && mes <= 11) {
      const ano = partes.length >= 3 && Number.isFinite(parseInt(partes[2], 10)) ? parseInt(partes[2], 10) : anoBase;
      const data = new Date(ano, mes, dia, 12, 0, 0, 0);
      return Number.isNaN(data.getTime()) ? null : data;
    }
  }
  return null;
}

function dashVendaNoPeriodo(v) {
  if (v && v.distratada) return false;

  const periodoCustomizado = dashPeriodoLiberado() && (dashDataDe || dashDataAte);

  if (!periodoCustomizado) {
    const dataAtual = dashDataVenda(v);
    if (dataAtual) {
      const agora = new Date();
      return dataAtual.getMonth() === agora.getMonth() && dataAtual.getFullYear() === agora.getFullYear();
    }
    return String(v && v.mes || '') === dashMesAtualNome();
  }

  const data = dashDataVenda(v);
  if (!data) return false;
  const de = dashDataDe ? dashParseISO(dashDataDe) : null;
  const ate = dashDataAte ? dashParseISO(dashDataAte) : dashParseISO(dashHojeISO());
  if (de && data < de) return false;
  if (ate && data > ate) return false;
  return true;
}

function dashCampoBateUsuario(campo, usuario) {
  if (!usuario) return false;
  if (typeof campoVendaBatePessoa === 'function') return campoVendaBatePessoa(campo, usuario);
  return dashNorm(campo) === dashNorm(usuario.nome);
}

function dashVendaVisivelPerfil(v) {
  if (!v) return false;
  // O dashboard funciona como um ranking geral: todos veem o mesmo placar,
  // independentemente do perfil ou da unidade do usuário logado.
  return true;
}

function dashUsuarioPorCampo(v, campo) {
  if (typeof getUsuarioVendaPorCampo === 'function') {
    return getUsuarioVendaPorCampo(v, campo, { permitirAproximado: true });
  }
  const nome = String(v && v[campo] || '').trim();
  if (!nome || typeof USUARIOS === 'undefined') return null;
  return USUARIOS.find(u => dashCampoBateUsuario(nome, u)) || null;
}

function dashEquipeVenda(v) {
  // No dashboard, a produção deve fechar no gerente responsável.
  // Se o gerente nao tiver equipe cadastrada, agrupamos pelo nome dele.
  const usuarioGerente = dashUsuarioPorCampo(v, 'gerente');
  if (usuarioGerente && usuarioGerente.equipe) return usuarioGerente.equipe;
  if (v.gerente) return v.gerente;
  const usuarioCapitao = dashUsuarioPorCampo(v, 'capitao');
  if (usuarioCapitao && usuarioCapitao.equipe) return usuarioCapitao.equipe;
  if (v.capitao) return v.capitao;
  const usuarioCorretor = dashUsuarioPorCampo(v, 'corretor');
  if (usuarioCorretor && usuarioCorretor.equipe) return usuarioCorretor.equipe;
  return 'Sem equipe';
}

function dashVendasBase() {
  const lista = Array.isArray(VENDAS) ? VENDAS : [];
  return lista
    .map(v => typeof normalizarVendaNumeros === 'function' ? normalizarVendaNumeros(v) : v)
    .filter(v => dashVendaVisivelPerfil(v))
    .filter(dashVendaNoPeriodo);
}

function dashNovoGrupo(nome) {
  return {
    nome: dashTexto(nome, 'Sem identificação'),
    qtd: 0,
    vgv: 0,
    ticket: 0
  };
}

function dashAgrupar(lista, seletorNome) {
  const mapa = new Map();
  lista.forEach(v => {
    const nome = dashTexto(seletorNome(v), 'Sem identificação');
    const chave = dashNorm(nome) || nome;
    if (!mapa.has(chave)) mapa.set(chave, dashNovoGrupo(nome));
    const item = mapa.get(chave);
    item.qtd += 1;
    item.vgv += Number(v.valor) || 0;
  });
  return [...mapa.values()]
    .map(item => ({ ...item, ticket: item.qtd ? item.vgv / item.qtd : 0 }))
    .sort((a, b) => (b.vgv - a.vgv) || (b.qtd - a.qtd) || a.nome.localeCompare(b.nome, 'pt-BR'));
}

function dashResumo() {
  const vendas = dashVendasBase();
  const qtd = vendas.length;
  const vgv = vendas.reduce((soma, v) => soma + (Number(v.valor) || 0), 0);
  const corretores = dashAgrupar(vendas, v => v.corretor || 'Sem corretor');
  const equipes = dashAgrupar(vendas, dashEquipeVenda);
  const unidades = dashAgrupar(vendas, v => v.unidade || 'Sem unidade');
  return {
    vendas,
    qtd,
    vgv,
    ticket: qtd ? vgv / qtd : 0,
    corretores,
    equipes,
    unidades,
    topCorretor: corretores[0] || null,
    topEquipe: equipes[0] || null
  };
}

const DASH_ICONES = {
  casa: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  moeda: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.1-1.6M12 6v2M12 16v2"/>',
  ticket: '<path d="M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z"/><path d="M10 7v12" stroke-dasharray="2 2"/>',
  trofeu: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9 17h6"/>',
  pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c2.6.2 4.4 2 5 4.5"/>',
  predio: '<path d="M4 21V5l8-3v19M12 9h8v12M8 8h.01M8 12h.01M8 16h.01M16 13h.01M16 17h.01M2 21h20"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  atualizar: '<path d="M20 11a8 8 0 0 0-14.9-3.5M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.9 3.5M20 20v-4h-4"/>',
  voltar: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'
};

function dashIcone(nome, classe = '') {
  return `<svg class="dbx-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${DASH_ICONES[nome] || ''}</svg>`;
}

function dashIniciais(nome) {
  const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
  if (!partes.length) return '—';
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return (partes[0][0] + partes[partes.length - 1][0]).toUpperCase();
}

function dashNomeExibicao(nome) {
  // Nomes chegam em caixa alta em algumas vendas; exibimos com iniciais maiusculas.
  const texto = zUiText(String(nome || ''));
  if (texto !== texto.toUpperCase()) return texto;
  const minusculas = ['da', 'de', 'do', 'das', 'dos', 'e'];
  return texto.toLowerCase().split(/\s+/).map((p, i) => (i > 0 && minusculas.includes(p)) ? p : p.charAt(0).toUpperCase() + p.slice(1)).join(' ');
}

function dashPctVgv(vgv, total) {
  if (!total) return '0%';
  const pct = (vgv / total) * 100;
  return `${pct.toLocaleString('pt-BR', { maximumFractionDigits: pct < 10 ? 1 : 0 })}%`;
}

function dashCardKpi({ icone, rotulo, valor, sub = '', classe = '' }) {
  return `
    <div class="dbx-kpi ${classe}">
      <div class="dbx-kpi-ic">${dashIcone(icone)}</div>
      <div class="dbx-kpi-tx">
        <div class="dbx-kpi-l">${zUiText(rotulo)}</div>
        <div class="dbx-kpi-v">${valor}</div>
        <div class="dbx-kpi-s">${sub}</div>
      </div>
    </div>
  `;
}

function dashDestaque(rotulo, icone, item, totalVgv) {
  if (!item) {
    return `
      <div class="dbx-dest vazio">
        <div class="dbx-dest-l">${dashIcone(icone, 's')} ${zUiText(rotulo)}</div>
        <div class="dbx-dest-vazio">${zUiText('Sem vendas no período')}</div>
      </div>
    `;
  }
  return `
    <div class="dbx-dest">
      <div class="dbx-dest-l">${dashIcone(icone, 's')} ${zUiText(rotulo)}</div>
      <div class="dbx-dest-main">
        <div class="dbx-av lg">${dashIniciais(item.nome)}</div>
        <div class="dbx-dest-tx">
          <div class="dbx-dest-nome" title="${dashAttr(item.nome)}">${dashNomeExibicao(item.nome)}</div>
          <div class="dbx-dest-sub">${dashNumero(item.qtd)} ${item.qtd === 1 ? 'venda' : 'vendas'} · ${dashPctVgv(item.vgv, totalVgv)} ${zUiText('do VGV')}</div>
        </div>
        <div class="dbx-dest-v">${dashMoney(item.vgv)}</div>
      </div>
    </div>
  `;
}

function dashRanking(titulo, subtitulo, icone, lista, tipo) {
  const totalVgv = lista.reduce((soma, item) => soma + item.vgv, 0);
  const maiorVgv = lista.length ? lista[0].vgv : 0;
  // Corretores com 2 ou mais nomes ocupam a largura toda em duas colunas (1..k na esquerda, k+1..n na direita).
  const duasColunas = tipo === 'corretores' && lista.length >= 2;
  const porColuna = duasColunas ? Math.ceil(lista.length / 2) : lista.length;
  const linhas = lista.length ? lista.map((item, idx) => {
    const largura = maiorVgv ? Math.max(3, (item.vgv / maiorVgv) * 100) : 0;
    const pos = idx < 3 ? ` p${idx + 1}` : '';
    const fimColuna = (idx === porColuna - 1 || idx === lista.length - 1) ? ' fim' : '';
    const segundaColuna = duasColunas && idx >= porColuna ? ' col2' : '';
    return `
      <div class="dbx-row${pos}${fimColuna}${segundaColuna}">
        <div class="dbx-pos">${idx + 1}</div>
        ${tipo === 'corretores' ? `<div class="dbx-av">${dashIniciais(item.nome)}</div>` : ''}
        <div class="dbx-row-main">
          <div class="dbx-row-top">
            <span class="dbx-row-nome" title="${dashAttr(item.nome)}">${dashNomeExibicao(item.nome)}</span>
            <strong class="dbx-row-vgv">${dashMoney(item.vgv)}</strong>
          </div>
          <div class="dbx-bar"><span style="width:${largura.toFixed(2)}%"></span></div>
          <div class="dbx-row-sub">
            <span>${dashNumero(item.qtd)} ${item.qtd === 1 ? 'venda' : 'vendas'} · ${zUiText('ticket')} ${dashMoney(item.ticket)}</span>
            <span>${dashPctVgv(item.vgv, totalVgv)}</span>
          </div>
        </div>
      </div>
    `;
  }).join('') : `
    <div class="dbx-empty">
      <strong>${zUiText('Sem vendas ativas neste período.')}</strong>
      <span>${zUiText('Quando o financeiro lançar uma venda ativa, ela aparece aqui.')}</span>
    </div>
  `;

  return `
    <section class="dbx-panel dbx-panel-${tipo}">
      <div class="dbx-panel-head">
        <div class="dbx-panel-ic">${dashIcone(icone)}</div>
        <div class="dbx-panel-tt">
          <h3>${zUiText(titulo)}</h3>
          <span>${zUiText(subtitulo)}</span>
        </div>
        <span class="dbx-count">${dashNumero(lista.length)}</span>
      </div>
      <div class="dbx-list${duasColunas ? ' duas' : ''}"${duasColunas ? ` style="--dbx-linhas:${porColuna}"` : ''}>${linhas}</div>
    </section>
  `;
}

function dashSetPeriodo(campo, valor) {
  if (!dashPeriodoLiberado()) return;
  if (campo === 'de') dashDataDe = valor || '';
  if (campo === 'ate') dashDataAte = valor || '';
  dashSyncState();
  renderDashboard();
}

function dashLimparPeriodo() {
  dashDataDe = '';
  dashDataAte = '';
  dashSyncState();
  renderDashboard();
}

function dashRenderSeVisivel() {
  if (dashModuloVisivel()) renderDashboard();
}

function dashMesclarVenda(row) {
  if (!row || row.id == null || !Array.isArray(VENDAS)) return;
  const idx = VENDAS.findIndex(v => String(v.id) === String(row.id));
  const atual = idx >= 0 ? VENDAS[idx] : null;
  const fonte = atual ? { ...atual, ...row } : row;
  const venda = typeof mapVendaIn === 'function' ? mapVendaIn(fonte) : { ...fonte, valor: parseFloat(fonte.valor) || 0, distratada: !!fonte.distratada };
  if (idx >= 0) {
    venda.anexos = Array.isArray(VENDAS[idx].anexos) ? VENDAS[idx].anexos : [];
    venda.anexosCarregados = !!VENDAS[idx].anexosCarregados;
    VENDAS[idx] = venda;
  } else {
    VENDAS.push(venda);
  }
  zSetState('state.data.vendas', VENDAS);
}

function dashAplicarEventoVenda(payload) {
  if (!payload || !Array.isArray(VENDAS)) return;
  if (payload.eventType === 'DELETE' && payload.old && payload.old.id != null) {
    const idx = VENDAS.findIndex(v => String(v.id) === String(payload.old.id));
    if (idx >= 0) VENDAS.splice(idx, 1);
  } else if (payload.new) {
    dashMesclarVenda(payload.new);
  }
  dashUltimaAtualizacao = new Date().toISOString();
  dashSyncState();
  if (typeof salvarLS === 'function') salvarLS();
  else dashRenderSeVisivel();
}

async function dashRecarregarVendasBanco() {
  if (dashAtualizando || typeof sb === 'undefined') return;
  dashAtualizando = true;
  try {
    let pagina = 0;
    const lote = 50;
    const todas = [];
    while (true) {
      const { data, error } = await sb.from('vendas').select(DASH_VENDAS_COLS).order('id').range(pagina * lote, (pagina + 1) * lote - 1);
      if (error) throw error;
      if (!data || !data.length) break;
      todas.push(...data);
      if (data.length < lote) break;
      pagina++;
    }
    todas.forEach(dashMesclarVenda);
    dashUltimaAtualizacao = new Date().toISOString();
    dashSyncState();
    if (typeof salvarLS === 'function') salvarLS();
    else dashRenderSeVisivel();
  } catch (e) {
    console.info('Dashboard: atualização de vendas ficou para a próxima tentativa:', e.message || e);
  } finally {
    dashAtualizando = false;
  }
}

function iniciarDashboardLive() {
  if (!dashPollTimer) {
    dashPollTimer = setInterval(() => {
      if (dashModuloVisivel()) dashRecarregarVendasBanco();
    }, 45000);
  }

  if (dashRealtimeCanal || typeof sb === 'undefined' || typeof sb.channel !== 'function') return;
  try {
    dashRealtimeCanal = sb
      .channel('dashboard-vendas-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendas' }, dashAplicarEventoVenda)
      .subscribe(status => {
        const ativo = status === 'SUBSCRIBED';
        if (dashRealtimeAtivo !== ativo) {
          dashRealtimeAtivo = ativo;
          dashSyncState();
          dashRenderSeVisivel();
        }
      });
  } catch (e) {
    console.info('Dashboard: realtime indisponível, usando atualização periódica.', e.message || e);
  }
}

function renderDashboard() {
  const cont = document.getElementById('dashboard-content');
  if (!cont) return;
  iniciarDashboardLive();

  const resumo = dashResumo();
  const liveLabel = dashRealtimeAtivo ? 'Ao vivo' : 'Atualização periódica';
  const ultima = dashUltimaAtualizacao
    ? `${zUiText('atualizado')} ${new Date(dashUltimaAtualizacao).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`
    : zUiText('aguardando movimento');
  const periodoLiberado = dashPeriodoLiberado();
  const periodoCustom = periodoLiberado && (dashDataDe || dashDataAte);

  const filtroHtml = periodoLiberado ? `
    <div class="dbx-periodo">
      <div class="dbx-periodo-l">${dashIcone('calendario', 's')} ${zUiText('Período')}</div>
      <label class="dbx-data"><span>De</span><input type="date" value="${dashAttr(dashDataDe)}" onchange="dashSetPeriodo('de', this.value)"></label>
      <label class="dbx-data"><span>${zUiText('Até')}</span><input type="date" value="${dashAttr(dashDataAte)}" onchange="dashSetPeriodo('ate', this.value)"></label>
      <button type="button" class="dbx-btn${periodoCustom ? '' : ' on'}" onclick="dashLimparPeriodo()">${dashIcone('voltar', 's')} ${zUiText('Mês atual')}</button>
      <button type="button" class="dbx-btn" onclick="dashRecarregarVendasBanco()">${dashIcone('atualizar', 's')} ${zUiText('Atualizar agora')}</button>
    </div>
  ` : '';

  cont.innerHTML = `
    <div class="dbx-wrap">
      <div class="dbx-top">
        <div>
          <div class="dbx-kick">${zUiText('Painel comercial')}</div>
          <div class="dbx-h1">${zUiText('Resultado de vendas')}</div>
          <div class="dbx-periodo-atual">${dashNomeExibicao(dashPeriodoLabel())}${periodoCustom ? '' : ` · ${zUiText('mês atual')}`}</div>
        </div>
        <div class="dbx-live${dashRealtimeAtivo ? '' : ' off'}"><i></i><strong>${zUiText(liveLabel)}</strong><span>${ultima}</span></div>
      </div>

      ${filtroHtml}

      <div class="dbx-kpis">
        ${dashCardKpi({ icone: 'casa', rotulo: 'Número de vendas', valor: dashNumero(resumo.qtd), sub: zUiText('somente vendas ativas'), classe: 'acc' })}
        ${dashCardKpi({ icone: 'moeda', rotulo: 'VGV', valor: dashMoney(resumo.vgv), sub: zUiText('valor geral de vendas') })}
        ${dashCardKpi({ icone: 'ticket', rotulo: 'Ticket médio', valor: dashMoney(resumo.ticket), sub: zUiText('VGV dividido por vendas') })}
      </div>

      <div class="dbx-dests">
        ${dashDestaque('Top corretor', 'trofeu', resumo.topCorretor, resumo.vgv)}
        ${dashDestaque('Top equipe', 'pessoas', resumo.topEquipe, resumo.vgv)}
      </div>

      <div class="dbx-pares">
        ${dashRanking('Equipes', 'Produção por gerente', 'pessoas', resumo.equipes, 'equipes')}
        ${dashRanking('Unidades', 'Visão por unidade', 'predio', resumo.unidades, 'unidades')}
      </div>

      ${dashRanking('Corretores', 'Ranking por VGV', 'trofeu', resumo.corretores, 'corretores')}
    </div>
  `;
}

zRegisterModule('dashboard', {
  renderDashboard,
  dashSetPeriodo,
  dashLimparPeriodo,
  dashRecarregarVendasBanco,
  iniciarDashboardLive
});
