// CARTEIRA - parte 4/4: linhas de tabela, cards mobile, render principal e registro do modulo
function renderCarteiraTabelaRows(lista, cols) {
  if (!lista.length) {
    return `<tr><td colspan="${cols.length}" style="padding:28px 12px;text-align:center;color:var(--tm);">${zUiText('Nenhuma venda encontrada para este recorte.')}</td></tr>`;
  }

  return lista.map(v => {
    const statusPill = v.distratada
      ? `<span class="cart-status-pill danger">${zUiText('Distrato')}</span>`
      : v.etapa === ETAPAS.length - 1
        ? `<span class="cart-status-pill success">${zUiText('Concluída')}</span>`
        : `<span class="cart-status-pill warn">${zUiText('Pipeline')}</span>`;

    return `<tr class="${v.distratada ? 'cart-row-distrato' : 'cart-row-normal'}">${cols.map(c => {
      if (c === 'data') return `<td>${zUiText(v.data)}</td>`;
      if (c === 'cliente') return `<td style="max-width:150px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${zUiText(clienteVendaTexto(v.cliente) || '—')}</td>`;
      if (c === 'produto') return `<td>${zUiText(v.produto)}</td>`;
      if (c === 'corretor') return `<td>${zUiText(v.corretor)}</td>`;
      if (c === 'capitao') return `<td>${zUiText(v.capitao || '—')}</td>`;
      if (c === 'gerente') return `<td>${zUiText(v.gerente || '—')}</td>`;
      if (c === 'com_cor') return `<td class="pos">${fmtCarteiraValor(comC(v))}</td>`;
      if (c === 'com_cap') return `<td class="pos">${fmtCarteiraValor(comCap(v))}</td>`;
      if (c === 'com_ger') return `<td class="pos">${fmtCarteiraValor(comG(v))}</td>`;
      if (c === 'com_dir') {
        const valorDiretor = role === 'dir' ? carteiraMinhaComissaoValor(v) : (comD(v) + comD2(v));
        return `<td class="pos">${fmtCarteiraValor(valorDiretor)}</td>`;
      }
      if (c === 'com_zel') return `<td class="pos">${fmtCarteiraValor(comZ(v))}</td>`;
      if (c === 'vgv') return `<td class="pos">${fmtCarteiraValor(v.valor)}</td>`;
      if (c === 'com_bruta') return `<td class="pos">${fmtCarteiraValor(comBruta(v))}</td>`;
      if (c === 'com_total') return `<td class="pos">${fmtCarteiraValor(comTotal(v))}</td>`;
      if (c === 'minha') return `<td class="pos">${fmtCarteiraValor(comVis(v))}</td>`;
      if (c === 'bonus_cor' || c === 'bonus_ger' || c === 'bonus_dir') {
        if (!v.bonus || v.bonus <= 0) return `<td class="pos" style="color:#2E9E6E;">${zUiText('—')}</td>`;
        let totalBonus = 0;
        if (usuarioLogado) {
          const mn = campo => {
            if (!campo) return false;
            const c2 = campo.toLowerCase().trim();
            const nc = usuarioLogado.nome.toLowerCase().trim();
            const pn = nc.split(' ')[0];
            return c2 === nc || (pn.length >= 3 && c2 === pn);
          };
          if (carteiraUsuarioEhCorretorVenda(v)) totalBonus += bonusCor(v);
          if (mn(v.gerente)) totalBonus += bonusGer(v);
          if (mn(v.diretor)) totalBonus += bonusDir(v);
          if (mn(v.diretor2)) totalBonus += bonusDir2(v);
        } else {
          if (c === 'bonus_cor') totalBonus = bonusCor(v);
          if (c === 'bonus_ger') totalBonus = bonusGer(v);
          if (c === 'bonus_dir') totalBonus = bonusDir(v) + bonusDir2(v);
        }
        return `<td class="pos" style="color:#2E9E6E;">${totalBonus > 0 ? fmtCarteiraValor(totalBonus) : zUiText('—')}</td>`;
      }
      if (c === 'bonus_total') return `<td class="pos" style="color:#2E9E6E;">${v.bonus > 0 ? fmtCarteiraValor(bonusLiquidoTotal(v)) : zUiText('—')}</td>`;
      if (c === 'etapa') {
        return `<td><div class="cart-stage-cell"><span class="spill${v.etapa === ETAPAS.length - 1 ? ' f' : ''}">${zUiText(ETAPAS[v.etapa])}</span>${statusPill}</div></td>`;
      }
      return `<td>${zUiText('—')}</td>`;
    }).join('')}</tr>`;
  }).join('');
}

function renderCarteiraMobileCards(lista) {
  if (!lista.length) {
    return `<div class="cart-mobile-empty">${zUiText('Nenhuma venda encontrada para este recorte.')}</div>`;
  }

  const limite = Math.min(carteiraMobileLimite, lista.length);
  const cards = lista.slice(0, limite).map(v => {
    const etapa = ETAPAS[parseInt(v.etapa, 10) || 0] || 'Sem etapa';
    const statusClasse = v.distratada ? 'danger' : (v.etapa === ETAPAS.length - 1 ? 'success' : 'warn');
    const statusTexto = v.distratada ? 'Distrato' : (v.etapa === ETAPAS.length - 1 ? 'Concluída' : 'Pipeline');
    const comissaoLabel = role === 'dono'
      ? 'Lucro Zelony'
      : (role === 'fin' ? 'Comissão líquida' : 'Minha comissão');
    const comissaoValor = role === 'dono'
      ? comZ(v)
      : (role === 'fin' ? comTotal(v) : carteiraMinhaComissaoValor(v));
    const bonusValor = role === 'dono' || role === 'fin'
      ? (Number(v.bonus) > 0 ? bonusLiquidoTotal(v) : 0)
      : carteiraMeuBonusValor(v);

    return `
      <article class="cart-mobile-card ${v.distratada ? 'is-distrato' : ''}">
        <div class="cart-mobile-card-head">
          <div>
            <div class="cart-mobile-date">${zUiText(v.data || 'Sem data')}</div>
            <h3>${zUiText(clienteVendaTexto(v.cliente) || 'Cliente não informado')}</h3>
            <p>${zUiText(v.produto || 'Produto não informado')}</p>
          </div>
          <span class="cart-status-pill ${statusClasse}">${zUiText(statusTexto)}</span>
        </div>
        <div class="cart-mobile-people">
          <span><small>${zUiText('Corretor')}</small><strong>${zUiText(v.corretor || 'Não informado')}</strong></span>
          <span><small>${zUiText('Gerente')}</small><strong>${zUiText(v.gerente || 'Não informado')}</strong></span>
        </div>
        <div class="cart-mobile-values">
          <span><small>${zUiText('Valor da venda')}</small><strong>${fmtCarteiraValor(v.valor)}</strong></span>
          <span><small>${zUiText(comissaoLabel)}</small><strong>${fmtCarteiraValor(comissaoValor)}</strong></span>
          ${bonusValor > 0 ? `<span><small>${zUiText('Bônus')}</small><strong>${fmtCarteiraValor(bonusValor)}</strong></span>` : ''}
        </div>
        <div class="cart-mobile-stage">
          <small>${zUiText('Etapa atual')}</small>
          <strong>${zUiText(etapa)}</strong>
        </div>
      </article>`;
  }).join('');
  const restantes = lista.length - limite;
  if (!restantes) return cards;
  const proximoLote = Math.min(CARTEIRA_MOBILE_PASSO, restantes);
  return `${cards}
    <div class="cart-mobile-more">
      <span>${zUiText(`${limite} de ${lista.length} vendas exibidas`)}</span>
      <button type="button" onclick="mostrarMaisCarteiraMobile()">${zUiText(`Mostrar mais ${proximoLote}`)}</button>
    </div>`;
}

function renderCarteira() {
  const lMinhas = vendasU(VENDAS, true);
  const etapaFinal = ETAPAS.length - 1;
  const calcComissao = v => carteiraMinhaComissaoValor(v);

  const pend = lMinhas.filter(v => !v.distratada).reduce((s, v) => {
    const comissaoPendente = v.etapa < etapaFinal ? calcComissao(v) : 0;
    return s + comissaoPendente + carteiraMeuBonusPendente(v);
  }, 0);
  const nota = lMinhas.filter(v => !v.distratada).reduce((s, v) => s + carteiraMeuBonusNotaGerada(v), 0);
  const rec = lMinhas.filter(v => !v.distratada).reduce((s, v) => {
    const comissaoRecebida = v.etapa === etapaFinal ? calcComissao(v) : 0;
    return s + comissaoRecebida + carteiraMeuBonusRecebido(v);
  }, 0);
  const saldo = rec + nota + pend;
  const distratas = lMinhas.filter(v => v.distratada);
  const perdido = distratas.reduce((s, v) => {
    const comissaoPerdida = v.etapa < etapaFinal ? calcComissao(v) : 0;
    return s + comissaoPerdida + carteiraMeuBonusNaoPago(v);
  }, 0);
  const rd = RD[role];
  const cols = getCols();

  if (role === 'dono' || role === 'fin') {
    const visiveis = aplicarFiltrosCarteira(lMinhas);
    const baseSemSituacao = aplicarFiltrosCarteira(lMinhas, { ignorarSituacao: true });
    const dados = resumoCarteira(visiveis);
    const chips = resumoCarteira(baseSemSituacao);
    const comparativo = resumoComparativoCarteira(lMinhas);
    const meses = carteiraOpcoes(lMinhas, 'mes');
    const unidades = carteiraOpcoes(lMinhas, 'unidade');
    const construtoras = carteiraOpcoes(lMinhas, 'construtora');
    const filtrosAtivos = Object.values(carteiraFiltros).filter(v => v && v !== 'todos').length;
    const rankingBase = carteiraFiltros.situacao === 'distratos' ? visiveis.filter(v => v.distratada) : visiveis.filter(v => !v.distratada);
    const rankingGerentes = rankingCarteira(rankingBase, 'gerente', v => comZ(v));
    const rankingConstrutoras = rankingCarteira(rankingBase, 'construtora', v => comZ(v));
    const concentracaoTopConstr = dados.topConstrutora && dados.vgv ? (dados.topConstrutora[1].vgv / dados.vgv) * 100 : 0;
    const baseDistratoRecorte = aplicarFiltrosCarteira(lMinhas, { ignorarSituacao: true });
    const baseDistratoComparativa = aplicarFiltrosCarteira(lMinhas, { ignorarMes: true, ignorarSituacao: true });
    const analiseConcluidas = resumoConclusoesCarteira(baseDistratoRecorte, baseDistratoComparativa);
    const analiseAndamento = resumoAndamentoCarteira(baseDistratoRecorte, baseDistratoComparativa);
    const analiseAtivas = resumoAtivasCarteira(baseDistratoRecorte, baseDistratoComparativa);
    const andamentoBoard = role === 'dono' && carteiraFiltros.situacao === 'andamento'
      ? renderCarteiraAndamentoBoard(analiseAndamento, {
          cohortCopy: carteiraFiltros.mes
            ? 'A leitura mensal respeita unidade e construtora, mas ignora o filtro de mês para preservar a tendência do pipeline.'
            : 'Mostra quais meses de entrada ainda carregam mais carteira aberta e onde a idade média está aumentando.'
        })
      : '';
    const ativasBoard = role === 'dono' && carteiraFiltros.situacao === 'ativas'
      ? renderCarteiraAtivasBoard(analiseAtivas, {
          cohortCopy: carteiraFiltros.mes
            ? 'A leitura de retenção respeita unidade e construtora, mas ignora o filtro de mês para manter a visão da coorte.'
            : 'Mostra quanto de cada mês lançado ainda está ativo e como esse ativo se divide entre concluídas e pipeline.'
        })
      : '';
    const concluidaBoard = role === 'dono' && carteiraFiltros.situacao === 'concluidas'
      ? renderCarteiraConclusaoBoard(analiseConcluidas, {
          cohortCopy: carteiraFiltros.mes
            ? 'O comparativo de coortes respeita unidade e construtora, mas ignora o filtro de mês para preservar a leitura de tendência.'
            : 'Mostra se as vendas cadastradas em cada mês estão fechando mais rápido ou mais devagar.'
        })
      : '';
    const analiseDistratos = resumoDistratosCarteira(baseDistratoRecorte, baseDistratoComparativa);
    const distratoBoard = role === 'dono' && carteiraFiltros.situacao === 'distratos'
      ? renderCarteiraDistratoBoardRefinado(analiseDistratos, {
          cohortCopy: carteiraFiltros.mes
            ? 'O comparativo mensal respeita unidade e construtora, mas ignora o filtro de mês para preservar a leitura de tendência.'
            : 'Leitura por mês de lançamento. A barra acompanha a taxa de distrato da coorte.'
        })
      : '';
    const tabelaResumo = resumoTabelaCarteira(
      carteiraFiltros.situacao,
      visiveis,
      dados,
      analiseAtivas,
      analiseAndamento,
      analiseDistratos
    );
    const terceiroCard = carteiraFiltros.situacao === 'distratos'
      ? {
          tag: 'Ticket médio distratado',
          valor: fmtK(analiseDistratos.ticketDistrato),
          meta: zUiText('valor médio por venda distratada no recorte')
        }
      : {
          tag: 'Impacto distratos',
          valor: fmtK(dados.valorPerdidoDistrato),
          meta: dados.distratadas.length
            ? `${fmtPctCarteira(dados.taxaDistrato)} ${zUiText('do recorte')} • ${fmtK(dados.impactoDistrato)} ${zUiText('de lucro Zelony perdido')}`
            : zUiText('sem perdas por distrato no recorte')
        };
    const quartoCard = carteiraFiltros.situacao === 'andamento'
      ? {
          tag: 'Retenção da empresa',
          valor: fmtPctCarteira(dados.pctEmpresa),
          meta: `${fmtPctCarteira(dados.pctComercial)} ${zUiText('está com a equipe comercial neste recorte')}`
        }
      : {
          tag: 'Pipeline em aberto',
          valor: `${dados.emAndamento.length} ${zUiText(`venda${dados.emAndamento.length !== 1 ? 's' : ''}`)}`,
          meta: `${fmtK(dados.vgvPipeline)} ${zUiText('de VGV ainda em aberto no recorte')}`
        };

    const leituraExecutiva = [
      dados.topConstrutora ? {
        tag: 'Concentração',
        valor: zUiText(dados.topConstrutora[0]),
        meta: `${fmtPctCarteira(concentracaoTopConstr)} ${zUiText('do VGV do recorte')} • ${fmtK(dados.topConstrutora[1].vgv)}`
      } : null,
      dados.topUnidade ? {
        tag: 'Unidade líder',
        valor: zUiText(dados.topUnidade[0]),
        meta: `${dados.topUnidade[1].n} ${zUiText(`venda${dados.topUnidade[1].n !== 1 ? 's' : ''}`)} • ${fmtK(dados.topUnidade[1].vgv)}`
      } : null,
      terceiroCard,
      quartoCard
    ].filter(Boolean);

    const distribuicao = [
      {
        grupo: 'Equipe comercial',
        destaque: 'Quem captura a maior fatia da comissão líquida.',
        pct: dados.pctComercial,
        total: dados.totalComercial,
        itens: [
          { label: 'Corretores', valor: dados.cCor, cor: '#B8902A' },
          { label: 'Capitães', valor: dados.cCap, cor: '#D7A949' },
          { label: 'Gerentes', valor: dados.cGer, cor: '#8B6C1A' },
          { label: 'Diretoria', valor: dados.cDir, cor: '#5B4610' }
        ]
      },
      {
        grupo: 'Empresa',
        destaque: 'Parcela da operação que fica com estrutura e resultado da empresa.',
        pct: dados.pctEmpresa,
        total: dados.totalEmpresa,
        company: true,
        itens: [
          { label: 'RH', valor: dados.cRH, cor: '#2E9E6E' },
          { label: 'Zelony', valor: dados.zelony, cor: '#1F7A54', forte: true }
        ]
      }
    ];

    document.getElementById('carteira-content').innerHTML = cxHtmlExecutivo({
      dados, chips, comparativo, visiveis, baseSemSituacao, meses, unidades, construtoras, filtrosAtivos,
      boards: `${ativasBoard}${andamentoBoard}${concluidaBoard}${distratoBoard}`,
      leituraExecutiva, rankingGerentes, rankingConstrutoras, distribuicao, tabelaResumo, cols
    });
    return;
  }

  document.getElementById('carteira-content').innerHTML = cxHtmlPessoal({
    lista: lMinhas, saldo, rec, nota, pend, perdido, rd, cols
  });
}

zRegisterModule('carteira', {
  renderCarteira,
  getCols,
  setCarteiraFiltro,
  setCarteiraSituacao,
  resetCarteiraFiltros
});
