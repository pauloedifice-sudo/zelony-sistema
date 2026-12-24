// DASH RH - visual (rhx-*)
// Só monta HTML. Os cálculos (filtros, produção, histórico) ficam em js/rh.js.

let rhxFocoPendencia = '';
let rhxFiltrosAbertos = false;

const RHX_ICONES = {
  pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c2.6.2 4.4 2 5 4.5"/>',
  cracha: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M10 4V2.5h4V4"/><circle cx="12" cy="11" r="2.2"/><path d="M8.5 17.5c.5-1.8 1.8-2.8 3.5-2.8s3 1 3.5 2.8"/>',
  predio: '<path d="M4 21V5l8-3v19M12 9h8v12M8 8h.01M8 12h.01M8 16h.01M16 13h.01M16 17h.01M2 21h20"/>',
  trofeu: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9 17h6"/>',
  calendario: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  lista: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  alerta: '<path d="M12 4 2.8 20h18.4z"/><path d="M12 10v4.5M12 17.4h.01"/>',
  ok: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7L16 9.6"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/>',
  grafico: '<path d="M4 20V10M10 20V4M16 20v-7M21 20H3"/>',
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  filtro: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>'
};

const RHX_CORES = ['#E8C46A', '#B8902A', '#8B6C1A', '#7FA7C9', '#4CC38A', '#A58BC9', '#8A8578'];

const RHX_PENDENCIAS = [
  { key: 'banco', rotulo: 'Sem banco ou conta', chip: 'Banco', falta: usuario => !rhUsuarioTemBanco(usuario) },
  { key: 'pix', rotulo: 'Sem Pix', chip: 'Pix', falta: usuario => !rhUsuarioTemPix(usuario) },
  { key: 'telefone', rotulo: 'Sem telefone', chip: 'Telefone', falta: usuario => !rhUsuarioTemTelefone(usuario) },
  { key: 'equipe', rotulo: 'Sem equipe', chip: 'Equipe', falta: usuario => rhUsuarioEquipeObrigatoria(usuario) && rhEquipeValor(usuario) === 'Sem equipe' },
  { key: 'unidade', rotulo: 'Sem unidade', chip: 'Unidade', falta: usuario => rhUnidadeValor(usuario) === 'Sem unidade' }
];

function rhxIcone(nome, classe = '') {
  return `<svg class="rhx-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${RHX_ICONES[nome] || ''}</svg>`;
}

function rhxPlural(numero, singular, plural) {
  return `${rhNumero(numero)} ${Number(numero) === 1 ? singular : plural}`;
}

function rhxDecimal(valor) {
  return String(valor || 0).replace('.', ',');
}

function rhxSinal(valor) {
  return `${valor > 0 ? '+' : ''}${rhNumero(valor)}`;
}

function rhxAvatar(nome) {
  return `<span class="rhx-av">${zUiHtml(ini(rhTexto(nome, '?')))}</span>`;
}

function rhxPessoa(usuario, sub) {
  const nome = rhTexto(usuario && usuario.nome, 'Sem nome');
  return `${rhxAvatar(nome)}<span class="rhx-nome"><b>${zUiHtml(nome)}</b><small>${zUiHtml(sub)}</small></span>`;
}

function rhxVazio(titulo, texto, icone = 'pessoas') {
  return `<div class="rhx-vazio">${rhxIcone(icone)}<strong>${zUiText(titulo)}</strong><span>${zUiText(texto)}</span></div>`;
}

function rhxCard({ icone, titulo, sub, contagem = null, classe = '', corpo }) {
  return `
    <section class="rhx-card ${classe}">
      <div class="rhx-card-head">
        <div class="rhx-card-ic">${rhxIcone(icone)}</div>
        <div class="rhx-card-tt"><h3>${zUiText(titulo)}</h3><span>${zUiText(sub)}</span></div>
        ${contagem === null ? '' : `<div class="rhx-count">${rhNumero(contagem)}</div>`}
      </div>
      ${corpo}
    </section>
  `;
}

function rhxSetFoco(chave) {
  rhxFocoPendencia = rhxFocoPendencia === chave ? '' : chave;
  renderRhDashboard();
}

function rhxAlternarFiltros() {
  rhxFiltrosAbertos = !rhxFiltrosAbertos;
  renderRhDashboard();
}

function rhxAbrirPessoa(id) {
  const idx = USUARIOS.findIndex(usuario => usuario && String(usuario.id) === String(id));
  if (idx >= 0 && typeof editarUsuario === 'function') editarUsuario(idx);
}

/* ---------- topo: título, números, abas e filtros ---------- */

function rhxNumerosTopo({ resumo, origemRhAtiva, producao, historicoStatus }) {
  if (rhAbaAtiva === 'producao') {
    const ativos = producao.linhas.filter(linha => linha.status === 'Ativo');
    const semVenda = ativos.filter(linha => !linha.totalVendas).length;
    return [
      { l: 'Vendas válidas', v: rhNumero(producao.totalVendas), s: 'distratos não contam', big: true },
      { l: 'VGV', v: fmtK(producao.totalVgv), s: 'soma das vendas válidas' },
      { l: 'Média por mês', v: rhxDecimal(producao.mediaMensalOperadores), s: 'vendas por profissional' },
      { l: 'Ativos sem venda', v: rhNumero(semVenda), s: `de ${rhxPlural(ativos.length, 'profissional ativo', 'profissionais ativos')}` },
      { l: 'Equipe líder', v: producao.topEquipe && producao.topEquipe.totalVendas ? zUiHtml(producao.topEquipe.nome) : '—', s: producao.topEquipe && producao.topEquipe.totalVendas ? rhxPlural(producao.topEquipe.totalVendas, 'venda', 'vendas') : 'sem vendas no período', nome: true }
    ];
  }
  if (rhAbaAtiva === 'historico_status') {
    return [
      { l: 'Saldo do período', v: rhxSinal(historicoStatus.saldo), s: 'entradas e retornos menos saídas', big: true },
      { l: 'Entradas', v: rhNumero(historicoStatus.ativados), s: 'pessoas ativadas' },
      { l: 'Saídas', v: rhNumero(historicoStatus.inativados), s: 'pessoas inativadas' },
      { l: 'Retornos', v: rhNumero(historicoStatus.reativados), s: 'pessoas reativadas' },
      { l: 'Movimentações', v: rhNumero(historicoStatus.eventos.length), s: 'no período' }
    ];
  }
  const ativos = resumo.ativos.length;
  return [
    { l: 'Pessoas ativas', v: rhNumero(ativos), s: `${rhPercentual(ativos, resumo.total, 0)} de ${rhxPlural(resumo.total, 'cadastro', 'cadastros')}`, big: true },
    { l: 'Corretores ativos', v: rhNumero(resumo.corretoresAtivos.length), s: `de ${rhNumero(resumo.corretores.length)} cadastrados` },
    { l: 'Prontos para receber', v: rhPercentual(resumo.prontos.length, ativos, 0), s: `${rhNumero(resumo.prontos.length)} de ${rhNumero(ativos)} ativos` },
    { l: 'Vieram pelo RH', v: rhNumero(origemRhAtiva), s: `${rhPercentual(origemRhAtiva, ativos, 0)} dos ativos` },
    { l: 'Fora da operação', v: rhNumero(resumo.inativos.length + resumo.pendentes.length), s: `${rhxPlural(resumo.inativos.length, 'inativo', 'inativos')} · ${rhxPlural(resumo.pendentes.length, 'pendente', 'pendentes')}` }
  ];
}

function rhxSelect(campo, rotulo, opcoes, atual, padrao) {
  return `
    <label class="rhx-sel${atual !== padrao ? ' on' : ''}">
      <span>${zUiText(rotulo)}</span>
      <select onchange="rhSetFiltro('${campo}', this.value)">
        ${opcoes.map(([valor, texto]) => `<option value="${rhAttr(valor)}" ${valor === atual ? 'selected' : ''}>${zUiHtml(texto)}</option>`).join('')}
      </select>
    </label>
  `;
}

function rhxFiltros(opcoes, resumo, totalUsuarios) {
  const ativos = rhFiltrosAtivosCount();
  const seletores = [
    rhAbaAtiva !== 'visao_geral' ? rhxSelect('periodo', 'Período', Object.entries(RH_PERIODO_LABELS), rhFiltroPeriodo, 'all') : '',
    rhxSelect('equipe', 'Equipe', [['', 'Todas'], ...opcoes.equipes.map(item => [item, item])], rhFiltroEquipe, ''),
    rhxSelect('status', 'Status', Object.entries(RH_STATUS_LABELS), rhFiltroStatus, 'todos'),
    rhxSelect('perfil', 'Perfil', [['', 'Todos'], ...opcoes.perfis.map(item => [item, rhPerfilLabel(item)])], rhFiltroPerfil, ''),
    opcoes.unidades.length > 1 || rhFiltroUnidade ? rhxSelect('unidade', 'Unidade', [['', 'Todas'], ...opcoes.unidades.map(item => [item, item])], rhFiltroUnidade, '') : '',
    rhxSelect('cadastro', 'Cadastro', Object.entries(RH_CADASTRO_LABELS), rhFiltroCadastro, 'todos'),
    rhxSelect('origem', 'Origem', [['todos', 'Todas'], ['rh', 'RH'], ['direto', 'Direto']], rhFiltroOrigem, 'todos')
  ].join('');
  return `
    <div class="rhx-filtros${rhxFiltrosAbertos ? ' aberto' : ''}">
      <div class="rhx-busca">${rhxIcone('busca', 's')}<input type="text" id="rh-busca" value="${rhAttr(rhBusca)}" placeholder="${zUiText('Buscar pessoa, e-mail ou equipe')}" aria-label="${zUiText('Buscar')}" oninput="rhSetFiltro('busca', this.value)"></div>
      <button type="button" class="rhx-btn rhx-btn-filtros" aria-expanded="${rhxFiltrosAbertos}" onclick="rhxAlternarFiltros()">${rhxIcone('filtro', 's')}${zUiText('Filtros')}${ativos ? ` (${ativos})` : ''}</button>
      <div class="rhx-sels">${seletores}</div>
      ${ativos ? `<button type="button" class="rhx-btn on" onclick="rhLimparFiltros()">${rhxIcone('x', 's')}${zUiText('Limpar')}</button>
      <span class="rhx-mostrando">${zUiText(`${rhNumero(resumo.total)} de ${rhxPlural(totalUsuarios, 'pessoa', 'pessoas')}`)}</span>` : ''}
    </div>
  `;
}

function rhxTopo(dados) {
  const titulos = { visao_geral: 'Quadro de pessoas', producao: 'Produção do time', historico_status: 'Entradas e saídas' };
  const selo = rhAbaAtiva === 'visao_geral' ? 'hoje' : (RH_PERIODO_LABELS[rhFiltroPeriodo] || '').toLowerCase();
  return `
    <section class="rhx-hero">
      <div class="rhx-hero-top">
        <div>
          <div class="rhx-kick">${zUiText('Recursos humanos')}</div>
          <div class="rhx-h1">${zUiText(titulos[rhAbaAtiva] || titulos.visao_geral)} <em>${zUiText(selo)}</em></div>
        </div>
        <div class="rhx-abas">
          ${Object.entries(RH_ABA_LABELS).map(([chave, rotulo]) => `<button type="button" aria-pressed="${rhAbaAtiva === chave}" class="${rhAbaAtiva === chave ? 'on' : ''}" onclick="rhSetFiltro('aba', '${chave}')">${zUiText(rotulo)}</button>`).join('')}
        </div>
      </div>
      <div class="rhx-stats">
        ${rhxNumerosTopo(dados).map(item => `
          <div class="rhx-stat${item.big ? ' big' : ''}${item.nome ? ' nome' : ''}">
            <div class="rhx-stat-l">${zUiText(item.l)}</div>
            <div class="rhx-stat-v">${item.v}</div>
            <div class="rhx-stat-s">${zUiText(item.s)}</div>
          </div>`).join('')}
      </div>
      ${rhxFiltros(dados.opcoes, dados.resumo, dados.totalUsuarios)}
    </section>
  `;
}

/* ---------- visão geral ---------- */

function rhxCardEquipes(resumo) {
  // "Sem equipe" junta direção e apoio, então vai sempre por último.
  const semEquipe = item => item.nome === 'Sem equipe';
  const lista = [...resumo.porEquipe].sort((a, b) => Number(semEquipe(a)) - Number(semEquipe(b)));
  const maior = Math.max(1, ...lista.map(item => item.ativos));
  const corpo = lista.length ? `
    <div class="rhx-tab rhx-tab-eq">
      <div class="rhx-tr rhx-th"><span>${zUiText('Equipe')}</span><span class="n">${zUiText('Corretores')}</span><span class="n">${zUiText('Ativos')}</span><span class="n">${zUiText('Total')}</span></div>
      ${lista.map(item => `
        <div class="rhx-tr${semEquipe(item) ? ' apagado' : ''}">
          <span class="rhx-nome"><b>${zUiHtml(item.nome)}</b><i class="rhx-bar"><i style="width:${(item.ativos / maior * 100).toFixed(1)}%"></i></i></span>
          <span class="n">${rhNumero(item.corretoresAtivos)}</span>
          <span class="n forte">${rhNumero(item.ativos)}</span>
          <span class="n">${rhNumero(item.total)}</span>
        </div>`).join('')}
    </div>` : rhxVazio('Nenhuma equipe', 'Ajuste os filtros para ver o quadro.');
  return rhxCard({ icone: 'pessoas', titulo: 'Equipes', sub: 'Onde o quadro ativo está hoje', contagem: lista.filter(item => !semEquipe(item)).length, corpo });
}

function rhxDivisao(lista, total) {
  return `
    <div class="rhx-split">${lista.map((item, i) => `<span style="width:${(item.ativos / total * 100).toFixed(2)}%;background:${RHX_CORES[i % RHX_CORES.length]}"></span>`).join('')}</div>
    <div class="rhx-legs">
      ${lista.map((item, i) => `<div class="rhx-leg"><i style="background:${RHX_CORES[i % RHX_CORES.length]}"></i><b>${zUiHtml(item.nome)}</b><strong>${rhNumero(item.ativos)}</strong><span>${rhPercentual(item.ativos, total, 0)}</span></div>`).join('')}
    </div>
  `;
}

function rhxCardComposicao(resumo) {
  const total = resumo.ativos.length;
  const perfis = resumo.porPerfil.filter(item => item.ativos);
  const unidades = resumo.porUnidade.filter(item => item.ativos);
  const corpo = total ? `
    ${rhxDivisao(perfis, total)}
    ${unidades.length > 1 ? `<div class="rhx-subt">${zUiText('Por unidade')}</div>${rhxDivisao(unidades, total)}` : ''}
  ` : rhxVazio('Ninguém ativo aqui', 'Ajuste os filtros para ver a divisão.');
  return rhxCard({ icone: 'cracha', titulo: 'Funções', sub: 'Como as pessoas ativas se dividem', contagem: total, corpo });
}

function rhxCardSaude(resumo) {
  const total = resumo.ativos.length;
  const prontos = resumo.prontos.length;
  const itens = RHX_PENDENCIAS.map(item => ({ ...item, valor: resumo.ativos.filter(item.falta).length }));
  const corpo = `
    <div class="rhx-meta">
      <div><b>${rhPercentual(prontos, total, 0)}</b><span>${zUiText(`${rhNumero(prontos)} de ${rhNumero(total)} ativos com telefone, banco e Pix`)}</span></div>
      <i class="rhx-bar g"><i style="width:${total ? (prontos / total * 100).toFixed(1) : 0}%"></i></i>
    </div>
    <div class="rhx-saude">
      ${itens.map(item => `
        <button type="button" class="${item.valor ? 'falta' : 'ok'}${rhxFocoPendencia === item.key ? ' on' : ''}" aria-pressed="${rhxFocoPendencia === item.key}" ${item.valor || rhxFocoPendencia === item.key ? '' : 'disabled'} onclick="rhxSetFoco('${item.key}')">
          ${rhxIcone(item.valor ? 'alerta' : 'ok', 's')}<span>${zUiText(item.rotulo)}</span><b>${rhNumero(item.valor)}</b>
        </button>`).join('')}
    </div>
  `;
  return rhxCard({ icone: 'ok', titulo: 'Situação dos cadastros', sub: 'Toque em um item para ver quem falta', corpo });
}

function rhxCardPendentes(resumo) {
  const foco = RHX_PENDENCIAS.find(item => item.key === rhxFocoPendencia) || null;
  const lista = resumo.ativos
    .map(usuario => ({ usuario, faltas: RHX_PENDENCIAS.filter(item => item.falta(usuario)) }))
    .filter(item => foco ? item.faltas.some(falta => falta.key === foco.key) : item.faltas.length)
    .sort((a, b) => b.faltas.length - a.faltas.length || String(a.usuario.nome || '').localeCompare(String(b.usuario.nome || ''), 'pt-BR'));
  const corpo = lista.length ? `
    <div class="rhx-rola"><div>
      ${lista.map(({ usuario, faltas }) => `
        <button type="button" class="rhx-linha" title="${zUiText('Abrir cadastro')}" onclick="rhxAbrirPessoa(${Number(usuario.id) || 0})">
          ${rhxPessoa(usuario, `${rhPerfilLabel(rhPerfilChave(usuario))} · ${rhEquipeValor(usuario)}`)}
          <span class="rhx-chips">${faltas.map(falta => `<em class="${foco && foco.key === falta.key ? 'on' : ''}">${zUiText(falta.chip)}</em>`).join('')}</span>
        </button>`).join('')}
    </div></div>` : (resumo.ativos.length
    ? rhxVazio('Tudo em dia', 'Nenhuma pessoa ativa com cadastro incompleto aqui.', 'ok')
    : rhxVazio('Ninguém ativo aqui', 'Ajuste os filtros para ver as pessoas.'));
  return rhxCard({
    icone: 'alerta',
    titulo: foco ? foco.rotulo : 'Cadastros para completar',
    sub: 'O que falta em cada pessoa ativa. Toque no nome para abrir o cadastro',
    contagem: lista.length,
    corpo
  });
}

/* ---------- produção ---------- */

function rhxCardRanking(producao) {
  const lista = producao.linhas.filter(linha => linha.totalVendas).slice(0, 10);
  const maior = Math.max(1, ...lista.map(linha => linha.totalVendas));
  const corpo = lista.length ? `
    <div class="rhx-tab rhx-tab-rk">
      <div class="rhx-tr rhx-th"><span>#</span><span>${zUiText('Profissional')}</span><span class="n">${zUiText('Vendas')}</span><span class="n md">${zUiText('Média/mês')}</span><span class="n">${zUiText('VGV')}</span></div>
      ${lista.map((linha, i) => `
        <div class="rhx-tr p${i + 1}">
          <span class="rhx-pos">${i + 1}</span>
          <span class="rhx-quem">${rhxAvatar(linha.usuario.nome)}<span class="rhx-nome"><b>${zUiHtml(rhTexto(linha.usuario.nome, 'Sem nome'))}</b><small>${zUiHtml(linha.equipe)}${linha.status !== 'Ativo' ? ` · ${zUiHtml(linha.status)}` : ''}</small><i class="rhx-bar"><i style="width:${(linha.totalVendas / maior * 100).toFixed(1)}%"></i></i></span></span>
          <span class="n forte">${rhNumero(linha.totalVendas)}</span>
          <span class="n md">${rhxDecimal(linha.mediaMensal)}</span>
          <span class="n ouro">${fmtK(linha.vgv)}</span>
        </div>`).join('')}
    </div>` : rhxVazio('Sem vendas no período', 'Escolha um período maior ou limpe os filtros.', 'trofeu');
  return rhxCard({ icone: 'trofeu', titulo: 'Quem mais vendeu', sub: 'Corretores e capitães, por número de vendas', contagem: lista.length, corpo });
}

function rhxCardEquipesProducao(producao) {
  const lista = producao.equipes;
  const maior = Math.max(1, ...lista.map(item => item.totalVendas));
  const corpo = lista.length ? `
    <div class="rhx-tab rhx-tab-ep">
      ${lista.map(item => `
        <div class="rhx-tr">
          <span class="rhx-nome"><b>${zUiHtml(item.nome)}</b><small>${zUiText(`${rhxPlural(item.corretoresAtivos, 'ativo', 'ativos')} · média ${rhxDecimal(item.mediaMensal)} por mês`)}</small><i class="rhx-bar"><i style="width:${(item.totalVendas / maior * 100).toFixed(1)}%"></i></i></span>
          <span class="rhx-dupla"><b>${fmtK(item.vgv)}</b><small>${zUiText(rhxPlural(item.totalVendas, 'venda', 'vendas'))}</small></span>
        </div>`).join('')}
    </div>` : rhxVazio('Nenhuma equipe', 'Ajuste os filtros para ver as equipes.');
  return rhxCard({ icone: 'pessoas', titulo: 'Equipes', sub: 'Vendas válidas por equipe', contagem: lista.filter(item => item.nome !== 'Sem equipe').length, corpo });
}

function rhxCardSemVenda(producao) {
  const lista = producao.linhas
    .filter(linha => linha.status === 'Ativo' && !linha.totalVendas)
    .sort((a, b) => String(a.ativacaoIso).localeCompare(String(b.ativacaoIso)));
  const corpo = lista.length ? `
    <div class="rhx-rola"><div>
      ${lista.map(linha => `<div class="rhx-linha">${rhxPessoa(linha.usuario, linha.equipe)}<span class="rhx-dir"><small>${zUiText('ativo desde')}</small>${zUiText(rhIsoParaBr(linha.ativacaoIso))}</span></div>`).join('')}
    </div></div>` : (producao.linhas.some(linha => linha.status === 'Ativo')
    ? rhxVazio('Todo mundo vendeu', 'Nenhum profissional ativo ficou sem venda no período.', 'ok')
    : rhxVazio('Ninguém ativo aqui', 'Ajuste os filtros para ver as pessoas.'));
  return rhxCard({ icone: 'relogio', titulo: 'Ativos sem venda', sub: 'Quem está há mais tempo aparece primeiro', contagem: lista.length, classe: 'cresce', corpo });
}

function rhxCardMatriz(producao) {
  const linhas = producao.linhas.filter(linha => linha.status === 'Ativo');
  if (!linhas.length) {
    return rhxCard({ icone: 'calendario', titulo: 'Vendas mês a mês', sub: 'Corretores e capitães ativos', corpo: rhxVazio('Nada para mostrar', 'Nenhum corretor ou capitão ativo com esses filtros.', 'calendario') });
  }
  const meses = producao.meses;
  const maior = Math.max(1, ...linhas.flatMap(linha => meses.map(mes => linha.meses[mes] || 0)));
  const celula = valor => valor
    ? `<td class="q q${Math.min(4, Math.ceil(valor / maior * 4))}"><i>${rhNumero(valor)}</i></td>`
    : '<td class="q"><i>·</i></td>';
  const corpo = `
    <div class="rhx-matriz">
      <table>
        <thead><tr>
          <th class="fixa">${zUiText('Profissional')}</th><th>${zUiText('Ativação')}</th>
          ${meses.map(mes => `<th class="q">${zUiText(rhMesLabel(mes))}</th>`).join('')}
          <th class="n">${zUiText('Total')}</th><th class="n">${zUiText('Meses')}</th><th class="n">${zUiText('Média')}</th>
        </tr></thead>
        <tbody>
          ${linhas.map(linha => `<tr>
            <td class="fixa"><b>${zUiHtml(rhTexto(linha.usuario.nome, 'Sem nome'))}</b><small>${zUiHtml(linha.equipe)}</small></td>
            <td>${zUiText(rhIsoParaBr(linha.ativacaoIso))}</td>
            ${meses.map(mes => celula(linha.meses[mes] || 0)).join('')}
            <td class="n forte">${rhNumero(linha.totalVendas)}</td><td class="n">${rhNumero(linha.mesesAtivos)}</td><td class="n">${rhxDecimal(linha.mediaMensal)}</td>
          </tr>`).join('')}
        </tbody>
        <tfoot><tr>
          <td class="fixa"><b>${zUiText('Total dos ativos')}</b></td><td></td>
          ${meses.map(mes => `<td class="q">${rhNumero(linhas.reduce((soma, linha) => soma + (linha.meses[mes] || 0), 0))}</td>`).join('')}
          <td class="n forte">${rhNumero(linhas.reduce((soma, linha) => soma + linha.totalVendas, 0))}</td><td></td><td></td>
        </tr></tfoot>
      </table>
    </div>
  `;
  return rhxCard({ icone: 'calendario', titulo: 'Vendas mês a mês', sub: 'Só corretores e capitães ativos. A média usa os meses em que a pessoa esteve ativa', contagem: linhas.length, corpo });
}

/* ---------- histórico ---------- */

function rhxCardMeses(dados) {
  const maior = Math.max(1, ...dados.porMes.map(item => Math.max(item.ativado + item.reativado, item.inativado)));
  const corpo = dados.porMes.length ? `
    <div class="rhx-tab rhx-tab-ms">
      <div class="rhx-tr rhx-th"><span>${zUiText('Mês')}</span><span class="n">${zUiText('Saídas')}</span><span>${zUiText('Entradas e retornos')}</span><span class="n">${zUiText('Saldo')}</span></div>
      ${dados.porMes.map(item => {
        const entradas = item.ativado + item.reativado;
        const saldo = entradas - item.inativado;
        return `
        <div class="rhx-tr">
          <span class="forte">${zUiText(rhMesLabel(item.mes))}</span>
          <span class="rhx-lado sai"><b>${item.inativado || ''}</b><i style="width:${(item.inativado / maior * 75).toFixed(1)}%"></i></span>
          <span class="rhx-lado ent" title="${zUiText(`${rhxPlural(item.ativado, 'entrada', 'entradas')} e ${rhxPlural(item.reativado, 'retorno', 'retornos')}`)}"><i style="width:${(entradas / maior * 75).toFixed(1)}%"></i><b>${entradas || ''}</b></span>
          <span class="n ${saldo > 0 ? 'verde' : saldo < 0 ? 'verm' : ''}">${rhxSinal(saldo)}</span>
        </div>`;
      }).join('')}
    </div>` : rhxVazio('Sem movimentação', 'Nenhuma entrada ou saída no período.', 'grafico');
  return rhxCard({ icone: 'grafico', titulo: 'Movimento por mês', sub: 'Quem entrou e quem saiu', contagem: dados.porMes.length, corpo });
}

function rhxCardEventos(dados) {
  const nomes = { ativado: 'Entrou', inativado: 'Saiu', reativado: 'Voltou' };
  const corpo = dados.eventos.length ? `
    <div class="rhx-rola"><div>
      ${dados.eventos.map(item => `
        <div class="rhx-linha">
          ${rhxPessoa(item.usuario, rhEquipeValor(item.usuario))}
          <span class="rhx-ev ${item.tipo}">${zUiText(nomes[item.tipo] || item.tipo)}</span>
          <span class="rhx-dir">${zUiText(item.dataBr)}<small>${item.origem === 'base' ? zUiText('data do cadastro') : `${zUiText('por')} ${zUiHtml(item.por)}`}</small></span>
        </div>`).join('')}
    </div></div>` : rhxVazio('Sem movimentação', 'As próximas entradas e saídas aparecem aqui sozinhas.', 'lista');
  return rhxCard({ icone: 'lista', titulo: 'Movimentações', sub: 'Da mais recente para a mais antiga', contagem: dados.eventos.length, corpo });
}

function rhxHtml(dados) {
  let conteudo = '';
  if (rhAbaAtiva === 'producao') {
    conteudo = `
      <div class="rhx-grid">
        ${rhxCardRanking(dados.producao)}
        <div class="rhx-col">${rhxCardEquipesProducao(dados.producao)}${rhxCardSemVenda(dados.producao)}</div>
      </div>
      ${rhxCardMatriz(dados.producao)}`;
  } else if (rhAbaAtiva === 'historico_status') {
    conteudo = `<div class="rhx-grid meio">${rhxCardMeses(dados.historicoStatus)}${rhxCardEventos(dados.historicoStatus)}</div>`;
  } else {
    conteudo = `
      <div class="rhx-grid">${rhxCardEquipes(dados.resumo)}${rhxCardComposicao(dados.resumo)}</div>
      <div class="rhx-grid">${rhxCardPendentes(dados.resumo)}${rhxCardSaude(dados.resumo)}</div>`;
  }
  return rhxTopo(dados) + conteudo;
}
