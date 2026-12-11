// CARTEIRA - novo visual (classes cx-*): cabecalho, KPIs, etapas, rankings, distribuicao,
// tabela e cartoes do celular. So monta HTML com os valores que renderCarteira ja calcula.

let cxBusca = '';
let cxSituacaoPessoal = 'todos';
let cxEtapaPessoal = -1;

const CX_ICONES = {
  casa: '<path d="M3 11 12 4l9 7"/><path d="M5 10v10h14V10"/>',
  moeda: '<circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.6-1-1.7-1.5-3-1.5-1.7 0-3 .9-3 2.2 0 3 6 1.6 6 4.6 0 1.3-1.3 2.2-3 2.2-1.4 0-2.6-.6-3.1-1.6M12 6v2M12 16v2"/>',
  check: '<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  nota: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
  relogio: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  alerta: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17h.01"/>',
  grafico: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  pct: '<path d="M19 5 5 19"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/>',
  sobe: '<path d="m4 16 6-6 4 4 6-6"/><path d="M14 8h6v6"/>',
  desce: '<path d="m4 8 6 6 4-4 6 6"/><path d="M14 16h6v-6"/>',
  busca: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  presente: '<rect x="3" y="8" width="18" height="13" rx="1"/><path d="M12 8v13M3 12h18M12 8c-2-3-6-3-6 0s6 0 6 0 6 3 6 0-4-3-6 0"/>',
  predio: '<path d="M4 21V5l8-3v19M12 9h8v12M8 8h.01M8 12h.01M8 16h.01M16 13h.01M16 17h.01M2 21h20"/>',
  pessoas: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.5 3.4-5.5 6.5-5.5s5.7 2 6.5 5.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16.5 14.5c2.6.2 4.4 2 5 4.5"/>',
  limpar: '<path d="M18 6 6 18M6 6l12 12"/>'
};

function cxIcone(nome, classe = '') {
  return `<svg class="cx-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${CX_ICONES[nome] || ''}</svg>`;
}

function cxT(valor) {
  return zUiText(String(valor == null ? '' : valor));
}

function cxPlural(n, singular, plural) {
  return `${n} ${cxT(n === 1 ? singular : (plural || `${singular}s`))}`;
}

function cxIniciais(nome) {
  const texto = carteiraTextoBase(nome);
  if (!texto) return '—';
  return typeof ini === 'function' ? ini(texto) : texto.slice(0, 2).toUpperCase();
}

function cxStatus(v) {
  if (v.distratada) return { classe: 'red', texto: 'Distrato' };
  if (v.etapa === ETAPAS.length - 1) return { classe: 'grn', texto: 'Concluída' };
  return { classe: 'amb', texto: 'Em andamento' };
}

function cxProgresso(v) {
  const total = ETAPAS.length;
  const atual = Math.max(0, Math.min(total - 1, parseInt(v.etapa, 10) || 0));
  const pct = Math.round(((atual + 1) / total) * 100);
  return `<div class="cx-prog ${v.distratada ? 'red' : (atual === total - 1 ? 'grn' : '')}"><span style="width:${pct}%"></span></div>`;
}

function cxKpi({ icone, label, valor, sub = '', classe = '', valorClasse = '' }) {
  return `
    <div class="cx-kpi ${classe}">
      <div class="cx-kpi-ic">${cxIcone(icone)}</div>
      <div class="cx-kpi-tx">
        <div class="cx-kpi-l">${cxT(label)}</div>
        <div class="cx-kpi-v ${valorClasse}">${valor}</div>
        ${sub ? `<div class="cx-kpi-s">${sub}</div>` : ''}
      </div>
    </div>`;
}

function cxSetBusca(valor) {
  cxBusca = String(valor || '');
  carteiraMobileLimite = CARTEIRA_MOBILE_PASSO;
  renderCarteira();
  const campo = document.getElementById('cx-busca');
  if (campo) { campo.focus(); campo.setSelectionRange(campo.value.length, campo.value.length); }
}

function cxSetSituacaoPessoal(valor) {
  cxSituacaoPessoal = valor || 'todos';
  carteiraMobileLimite = CARTEIRA_MOBILE_PASSO;
  renderCarteira();
}

function cxSetEtapaPessoal(idx) {
  cxEtapaPessoal = cxEtapaPessoal === idx ? -1 : idx;
  if (cxEtapaPessoal >= 0) cxSituacaoPessoal = 'todos';
  carteiraMobileLimite = CARTEIRA_MOBILE_PASSO;
  renderCarteira();
}

function cxFiltrarBusca(lista) {
  const termo = normalizarCarteiraTexto(cxBusca);
  if (!termo) return lista;
  return lista.filter(v => normalizarCarteiraTexto([
    clienteVendaTexto(v.cliente), v.produto, v.corretor, v.gerente, v.capitao, v.construtora, v.unidade
  ].filter(Boolean).join(' ')).includes(termo));
}

// ---------- tabela ----------
function cxCelulaValor(v, c) {
  if (c === 'com_cor') return fmtCarteiraValor(comC(v));
  if (c === 'com_cap') return fmtCarteiraValor(comCap(v));
  if (c === 'com_ger') return fmtCarteiraValor(comG(v));
  if (c === 'com_dir') return fmtCarteiraValor(role === 'dir' ? carteiraMinhaComissaoValor(v) : (comD(v) + comD2(v)));
  if (c === 'com_zel') return fmtCarteiraValor(comZ(v));
  if (c === 'vgv') return fmtCarteiraValor(v.valor);
  if (c === 'com_bruta') return fmtCarteiraValor(comBruta(v));
  if (c === 'com_total') return fmtCarteiraValor(comTotal(v));
  if (c === 'minha') return fmtCarteiraValor(comVis(v));
  if (c === 'bonus_total') return v.bonus > 0 ? fmtCarteiraValor(bonusLiquidoTotal(v)) : cxT('—');
  if (c === 'bonus_cor' || c === 'bonus_ger' || c === 'bonus_dir') {
    if (!v.bonus || v.bonus <= 0) return cxT('—');
    let totalBonus = 0;
    if (usuarioLogado) {
      if (carteiraUsuarioEhCorretorVenda(v)) totalBonus += bonusCor(v);
      if (carteiraMatchUsuarioCampo(v.gerente)) totalBonus += bonusGer(v);
      if (carteiraMatchUsuarioCampo(v.diretor)) totalBonus += bonusDir(v);
      if (carteiraMatchUsuarioCampo(v.diretor2)) totalBonus += bonusDir2(v);
    } else {
      if (c === 'bonus_cor') totalBonus = bonusCor(v);
      if (c === 'bonus_ger') totalBonus = bonusGer(v);
      if (c === 'bonus_dir') totalBonus = bonusDir(v) + bonusDir2(v);
    }
    return totalBonus > 0 ? fmtCarteiraValor(totalBonus) : cxT('—');
  }
  return cxT('—');
}

function cxTabela(lista, cols) {
  const headerMap = carteiraHeaderMap();
  const valores = cols.filter(c => !['data', 'cliente', 'produto', 'corretor', 'capitao', 'gerente', 'etapa'].includes(c));
  const destaque = new Set(['minha', 'com_zel', 'com_dir'].filter(c => {
    if (c === 'minha') return true;
    if (c === 'com_zel') return role === 'dono';
    return role === 'dir';
  }));
  const densa = valores.length > 6;
  const rotulo = c => ({ com_cor: 'Com. corretor', com_cap: 'Com. capitão', com_ger: 'Com. gerente', com_zel: 'Zelony', com_dir: role === 'dir' ? 'Minha comissão' : 'Com. diretor' }[c] || String(headerMap[c] || c).replace('🎁 ', ''));
  const head = `
    <tr>
      <th>${cxT('Venda')}</th>
      <th>${cxT('Equipe')}</th>
      ${valores.map(c => `<th class="r ${destaque.has(c) ? 'gold' : ''}">${cxT(rotulo(c))}</th>`).join('')}
      ${densa ? '' : `<th>${cxT('Etapa')}</th>`}
    </tr>`;
  if (!lista.length) {
    return `<table class="cx-tbl"><thead>${head}</thead><tbody><tr><td colspan="${valores.length + (densa ? 2 : 3)}" class="cx-vazio">${cxT('Nenhuma venda encontrada para este recorte.')}</td></tr></tbody></table>`;
  }
  const body = lista.map(v => {
    const st = cxStatus(v);
    return `
      <tr class="${v.distratada ? 'is-distrato' : ''}">
        <td>
          <div class="cx-venda">
            <div class="cx-av ${st.classe}">${cxT(cxIniciais(clienteVendaTexto(v.cliente)))}</div>
            <div class="cx-venda-tx">
              <b>${cxT(clienteVendaTexto(v.cliente) || 'Cliente não informado')}</b>
              <small>${cxT(v.produto || 'Produto não informado')} · ${cxT(v.data || 'sem data')}</small>
              ${densa ? `<div class="cx-etapa-mini"><em class="cx-chip ${st.classe}">${cxT(ETAPAS[v.etapa] || 'Sem etapa')}</em>${cxProgresso(v)}</div>` : ''}
            </div>
          </div>
        </td>
        <td><div class="cx-eq"><span>${cxT(v.corretor || '—')}</span><small>${cxT(v.gerente ? `Ger. ${v.gerente}` : 'Sem gerente')}</small></div></td>
        ${valores.map(c => {
          const bonus = c.startsWith('bonus');
          return `<td class="r ${destaque.has(c) ? 'gold strong' : ''} ${bonus ? 'grn' : ''}">${cxCelulaValor(v, c)}</td>`;
        }).join('')}
        ${densa ? '' : `<td>
          <div class="cx-etapa">
            <div class="cx-etapa-top"><span>${cxT(ETAPAS[v.etapa] || 'Sem etapa')}</span><em class="cx-chip ${st.classe}">${cxT(st.texto)}</em></div>
            ${cxProgresso(v)}
          </div>
        </td>`}
      </tr>`;
  }).join('');
  return `<table class="cx-tbl ${densa ? 'densa' : ''}"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

function cxCards(lista) {
  if (!lista.length) return `<div class="cx-vazio">${cxT('Nenhuma venda encontrada para este recorte.')}</div>`;
  const limite = Math.min(carteiraMobileLimite, lista.length);
  const cards = lista.slice(0, limite).map(v => {
    const st = cxStatus(v);
    const comissaoLabel = role === 'dono' ? 'Lucro Zelony' : (role === 'fin' ? 'Comissão líquida' : 'Minha comissão');
    const comissaoValor = role === 'dono' ? comZ(v) : (role === 'fin' ? comTotal(v) : carteiraMinhaComissaoValor(v));
    const bonusValor = role === 'dono' || role === 'fin'
      ? (Number(v.bonus) > 0 ? bonusLiquidoTotal(v) : 0)
      : carteiraMeuBonusValor(v);
    return `
      <article class="cx-card ${v.distratada ? 'is-distrato' : ''}">
        <div class="cx-card-top">
          <div class="cx-av ${st.classe}">${cxT(cxIniciais(clienteVendaTexto(v.cliente)))}</div>
          <div class="cx-card-nome">
            <b>${cxT(clienteVendaTexto(v.cliente) || 'Cliente não informado')}</b>
            <small>${cxT(v.produto || 'Produto não informado')} · ${cxT(v.data || 'sem data')}</small>
          </div>
          <div class="cx-card-val">
            <b class="${v.distratada ? 'red' : 'gold'}">${fmtCarteiraValor(comissaoValor)}</b>
            <small>${cxT(comissaoLabel)}</small>
          </div>
        </div>
        <div class="cx-card-mid">
          <span>${cxIcone('pessoas', 's')} ${cxT(v.corretor || 'Não informado')}${v.gerente ? ` · ${cxT(v.gerente)}` : ''}</span>
          <span>${cxT('Venda')} ${fmtCarteiraValor(v.valor)}</span>
          ${bonusValor > 0 ? `<span class="grn">${cxIcone('presente', 's')} ${cxT('Bônus')} ${fmtCarteiraValor(bonusValor)}</span>` : ''}
        </div>
        <div class="cx-etapa">
          <div class="cx-etapa-top"><span>${cxT(ETAPAS[parseInt(v.etapa, 10) || 0] || 'Sem etapa')}</span><em class="cx-chip ${st.classe}">${cxT(st.texto)}</em></div>
          ${cxProgresso(v)}
        </div>
      </article>`;
  }).join('');
  const restantes = lista.length - limite;
  if (!restantes) return cards;
  return `${cards}
    <div class="cx-mais">
      <span>${cxT(`${limite} de ${lista.length} vendas exibidas`)}</span>
      <button type="button" class="cx-btn" onclick="mostrarMaisCarteiraMobile()">${cxT(`Mostrar mais ${Math.min(CARTEIRA_MOBILE_PASSO, restantes)}`)}</button>
    </div>`;
}

function cxBlocoLista({ titulo, sub, ferramentas = '', pills = [], lista, cols }) {
  return `
    <section class="cx-sec cx-lista">
      <div class="cx-sec-h">
        <div>
          <div class="cx-sec-t">${cxT(titulo)}</div>
          ${sub ? `<div class="cx-sec-s">${cxT(sub)}</div>` : ''}
        </div>
        ${pills.length ? `<div class="cx-pills">${pills.map(p => `<span class="cx-pill"><small>${cxT(p.label)}</small><b>${cxT(p.value)}</b></span>`).join('')}</div>` : ''}
      </div>
      ${ferramentas}
      <div class="cx-tbl-wrap">${cxTabela(lista, cols)}</div>
      <div class="cx-cards">${cxCards(lista)}</div>
    </section>`;
}

// ---------- visao pessoal (corretor, capitao, gerente, diretor, rh) ----------
function cxHtmlPessoal(d) {
  const etapaFinal = ETAPAS.length - 1;
  const ativas = d.lista.filter(v => !v.distratada);
  const concluidas = ativas.filter(v => v.etapa === etapaFinal);
  const andamento = ativas.filter(v => v.etapa < etapaFinal);
  const distratos = d.lista.filter(v => v.distratada);
  const total = Math.max(d.saldo, 0);
  const parte = valor => (total > 0 ? Math.max(0, (valor / total) * 100) : 0);

  const porEtapa = ETAPAS.slice(0, etapaFinal + 1).map((nome, idx) => {
    const itens = ativas.filter(v => v.etapa === idx);
    return { nome, idx, n: itens.length, valor: itens.reduce((s, v) => s + carteiraMinhaComissaoValor(v), 0) };
  });
  const maxEtapa = Math.max(1, ...porEtapa.map(e => e.n));

  let lista = d.lista;
  if (cxEtapaPessoal >= 0) lista = lista.filter(v => !v.distratada && v.etapa === cxEtapaPessoal);
  if (cxSituacaoPessoal === 'andamento') lista = andamento;
  if (cxSituacaoPessoal === 'concluidas') lista = concluidas;
  if (cxSituacaoPessoal === 'distratos') lista = distratos;
  lista = cxFiltrarBusca(lista);

  const chips = [
    { id: 'todos', nome: 'Todas', n: d.lista.length },
    { id: 'andamento', nome: 'Em andamento', n: andamento.length },
    { id: 'concluidas', nome: 'Concluídas', n: concluidas.length },
    { id: 'distratos', nome: 'Distratos', n: distratos.length, red: true }
  ];

  const ferramentas = `
    <div class="cx-tools">
      <label class="cx-search">${cxIcone('busca')}<input id="cx-busca" type="search" placeholder="${cxT('Buscar cliente, produto, corretor...')}" value="${escapeHtmlCarteira(cxBusca)}" oninput="cxSetBusca(this.value)"></label>
      <div class="cx-seg">
        ${chips.map(c => `<button type="button" class="${cxSituacaoPessoal === c.id && cxEtapaPessoal < 0 ? 'on' : ''} ${c.red ? 'red' : ''}" onclick="cxEtapaPessoal=-1;cxSetSituacaoPessoal('${c.id}')">${cxT(c.nome)} <span>${c.n}</span></button>`).join('')}
      </div>
      ${cxEtapaPessoal >= 0 ? `<button type="button" class="cx-btn" onclick="cxSetEtapaPessoal(${cxEtapaPessoal})">${cxIcone('limpar', 's')} ${cxT(ETAPAS[cxEtapaPessoal])}</button>` : ''}
    </div>`;

  return `
    <div class="cx-wrap">
      <div class="cx-top">
        <div>
          <div class="cx-kick">${cxT(`Minha carteira · ${d.rd.role}`)}</div>
          <div class="cx-h1">${cxT(`Olá, ${d.rd.nome}`)}</div>
        </div>
        <div class="cx-upd"><i></i>${carteiraTempoAtualizado()}</div>
      </div>

      <div class="cx-hero">
        <div class="cx-hero-main">
          <div class="cx-kpi-l">${cxT('Total líquido da carteira ativa')}</div>
          <div class="cx-hero-v">${fmtCarteiraValor(d.saldo)}</div>
          <div class="cx-hero-s">${cxT(d.nota > 0 ? 'Já recebido + nota gerada + em aberto' : 'Já recebido + em aberto')} · ${cxPlural(ativas.length, 'venda ativa', 'vendas ativas')}</div>
          <div class="cx-stack">
            <span class="grn" style="width:${parte(d.rec)}%"></span>
            <span class="blu" style="width:${parte(d.nota)}%"></span>
            <span class="amb" style="width:${parte(d.pend)}%"></span>
          </div>
          <div class="cx-leg">
            <span><i class="grn"></i>${cxT('Recebido')} <b>${fmtPctCarteira(parte(d.rec))}</b></span>
            ${d.nota > 0 ? `<span><i class="blu"></i>${cxT('Nota gerada')} <b>${fmtPctCarteira(parte(d.nota))}</b></span>` : ''}
            <span><i class="amb"></i>${cxT('A receber')} <b>${fmtPctCarteira(parte(d.pend))}</b></span>
          </div>
        </div>
        <div class="cx-hero-kpis">
          ${cxKpi({ icone: 'casa', label: 'Minhas vendas', valor: String(ativas.length), sub: cxT(`${concluidas.length} concluída${concluidas.length !== 1 ? 's' : ''} · ${andamento.length} em andamento`) })}
          ${cxKpi({ icone: 'check', label: 'Já recebido', valor: fmtCarteiraValor(d.rec), sub: cxT('comissões recebidas + bônus pagos'), valorClasse: 'grn' })}
          ${cxKpi({ icone: 'nota', label: 'Nota gerada', valor: fmtCarteiraValor(d.nota), sub: cxT(d.nota > 0 ? 'bônus faturados aguardando pagamento' : 'sem bônus com nota gerada'), valorClasse: 'blu' })}
          ${cxKpi({ icone: 'relogio', label: 'A receber', valor: fmtCarteiraValor(d.pend), sub: cxT('comissões pendentes + bônus sem nota'), valorClasse: 'amb', classe: 'acc' })}
        </div>
      </div>

      ${d.perdido > 0 ? `
        <div class="cx-alerta">
          <div class="cx-alerta-ic">${cxIcone('alerta')}</div>
          <div><b>${cxT(`Perdido com distrato${distratos.length > 1 ? 's' : ''}`)}</b><small>${cxT(`${distratos.length} venda${distratos.length > 1 ? 's' : ''} distratada${distratos.length > 1 ? 's' : ''} · comissão e bônus que não serão pagos`)}</small></div>
          <strong>− ${fmtCarteiraValor(d.perdido)}</strong>
        </div>` : ''}

      <section class="cx-sec">
        <div class="cx-sec-h">
          <div>
            <div class="cx-sec-t">${cxT('Minhas vendas por etapa')}</div>
            <div class="cx-sec-s">${cxT('Quantas vendas ativas estão em cada etapa e quanto de comissão está nelas. Toque para filtrar a lista.')}</div>
          </div>
        </div>
        <div class="cx-etapas">
          ${porEtapa.map(e => `
            <button type="button" class="cx-et ${cxEtapaPessoal === e.idx ? 'on' : ''} ${e.idx === etapaFinal ? 'fim' : ''} ${e.n ? '' : 'zero'}" onclick="cxSetEtapaPessoal(${e.idx})">
              <small>${cxT(e.nome)}</small>
              <b>${e.n}</b>
              <em>${e.n ? fmtCarteiraValor(e.valor) : cxT('—')}</em>
              <div class="cx-et-bar"><span style="width:${Math.round((e.n / maxEtapa) * 100)}%"></span></div>
            </button>`).join('')}
        </div>
      </section>

      ${cxBlocoLista({
        titulo: 'Detalhe por venda',
        sub: `${lista.length} de ${d.lista.length} venda${d.lista.length !== 1 ? 's' : ''}`,
        ferramentas,
        lista,
        cols: d.cols
      })}
    </div>`;
}

// ---------- visao executiva (dono e financeiro) ----------
function cxRanking(titulo, icone, itens, vazio) {
  const max = Math.max(1, ...itens.map(i => i.valor));
  return `
    <section class="cx-sec">
      <div class="cx-sec-h">
        <div><div class="cx-sec-t">${cxIcone(icone, 's')} ${cxT(titulo)}</div><div class="cx-sec-s">${cxT('Maior contribuição em lucro Zelony')}</div></div>
      </div>
      <div class="cx-rank">
        ${itens.length ? itens.map((item, idx) => `
          <div class="cx-rank-it">
            <div class="cx-rank-pos ${idx === 0 ? 'top' : ''}">${idx + 1}</div>
            <div class="cx-rank-tx">
              <div class="cx-rank-l"><b>${cxT(item.nome)}</b><strong>${fmtK(item.valor)}</strong></div>
              <div class="cx-rank-bar"><span style="width:${Math.max(4, Math.round((item.valor / max) * 100))}%"></span></div>
              <small>${cxPlural(item.qtd, 'venda')} · ${fmtK(item.vgv)} ${cxT('de VGV')}</small>
            </div>
          </div>`).join('') : `<div class="cx-vazio">${cxT(vazio)}</div>`}
      </div>
    </section>`;
}

function cxDistribuicao(dados, distribuicao) {
  const itens = distribuicao.flatMap(b => b.itens.map(i => ({ ...i, company: !!b.company })));
  const total = dados.cLiq > 0 ? dados.cLiq : 0;
  const pct = valor => (total > 0 ? (valor / total) * 100 : 0);
  return `
    <section class="cx-sec">
      <div class="cx-sec-h">
        <div><div class="cx-sec-t">${cxIcone('pct', 's')} ${cxT('Para onde vai a comissão líquida')}</div><div class="cx-sec-s">${cxT(`${fmtK(dados.cLiq)} no recorte, por cargo`)}</div></div>
      </div>
      <div class="cx-dist-stack">
        ${itens.map(i => `<span style="width:${pct(i.valor)}%;background:${i.cor}" title="${cxT(i.label)}"></span>`).join('')}
      </div>
      <div class="cx-dist-grupos">
        ${distribuicao.map(b => `<div><small>${cxT(b.grupo)}</small><b class="${b.company ? 'grn' : 'gold'}">${fmtPctCarteira(b.pct)}</b><em>${fmtK(b.total)}</em></div>`).join('')}
      </div>
      <div class="cx-dist-rows">
        ${itens.map(i => `
          <div class="cx-dist-row ${i.forte ? 'forte' : ''}">
            <i style="background:${i.cor}"></i>
            <span>${cxT(i.label)}</span>
            <b>${fmt(i.valor)}</b>
            <em>${Math.round(pct(i.valor))}%</em>
          </div>`).join('')}
      </div>
      ${dados.bonus > 0 || dados.distratadas.length ? `
        <div class="cx-dist-foot">
          ${dados.bonus > 0 ? `<span class="grn">${cxIcone('presente', 's')} ${cxT(`Bônus líquidos de construtoras: ${fmt(dados.bonus)}`)}</span>` : ''}
          ${dados.distratadas.length ? `<span class="red">${cxIcone('alerta', 's')} ${cxT(`${dados.distratadas.length} distrato${dados.distratadas.length > 1 ? 's' : ''} no recorte`)}${dados.impactoDistrato > 0 ? ` ${cxT('· impacto Zelony')} ${fmt(dados.impactoDistrato)}` : ''}</span>` : ''}
        </div>` : ''}
    </section>`;
}

function cxDeltaKpi(label, info, comparativo) {
  const desce = info.possuiBase && info.delta < 0;
  const ref = comparativo.mesAtual
    ? `${cxT(comparativo.mesAtual)}${comparativo.mesAnterior ? ` ${cxT('vs')} ${cxT(comparativo.mesAnterior)}` : ''}`
    : cxT('Sem base mensal');
  return cxKpi({
    icone: desce ? 'desce' : 'sobe',
    label,
    valor: fmtDeltaCarteira(info),
    sub: `${ref} · ${fmtDeltaPctCarteira(info)}`,
    valorClasse: info.possuiBase ? (desce ? 'red' : 'grn') : '',
    classe: info.possuiBase ? (desce ? 'warn' : 'ok') : ''
  });
}

function cxHtmlExecutivo(d) {
  const { dados, chips, comparativo, visiveis, baseSemSituacao } = d;
  const dono = role === 'dono';
  const situacoes = [
    { id: 'todos', nome: 'Todas', n: baseSemSituacao.length },
    { id: 'ativas', nome: 'Ativas', n: chips.ativas.length },
    { id: 'concluidas', nome: 'Concluídas', n: chips.concluidas.length, extra: fmtPctCarteira(chips.taxaConclusao) },
    { id: 'andamento', nome: 'Em andamento', n: chips.emAndamento.length },
    { id: 'distratos', nome: 'Distratos', n: chips.distratadas.length, extra: fmtPctCarteira(chips.taxaDistrato), red: true }
  ];
  const sel = (campo, todos, opcoes) => `
    <select class="cx-sel" onchange="setCarteiraFiltro('${campo}', this.value)">
      <option value="">${cxT(todos)}</option>
      ${opcoes.map(o => `<option value="${escapeHtmlCarteira(o)}" ${carteiraFiltros[campo] === o ? 'selected' : ''}>${cxT(o)}</option>`).join('')}
    </select>`;

  const ferramentasLista = `
    <div class="cx-tools">
      <label class="cx-search">${cxIcone('busca')}<input id="cx-busca" type="search" placeholder="${cxT('Buscar cliente, produto, corretor...')}" value="${escapeHtmlCarteira(cxBusca)}" oninput="cxSetBusca(this.value)"></label>
    </div>`;
  const listaTabela = cxFiltrarBusca(visiveis);

  return `
    <div class="cx-wrap">
      <div class="cx-top">
        <div>
          <div class="cx-kick">${cxT(dono ? 'Painel executivo' : 'Painel financeiro')}</div>
          <div class="cx-h1">${cxT('Carteira da empresa')}</div>
        </div>
        <div class="cx-top-acoes">
          <div class="cx-upd"><i></i>${carteiraTempoAtualizado()}</div>
          ${dono && typeof ownerReportButtonHtml === 'function' ? `<span class="cx-wpp">${ownerReportButtonHtml()}</span>` : ''}
        </div>
      </div>

      <div class="cx-kpis">
        ${cxKpi({
          icone: 'moeda',
          label: dono ? 'Lucro líquido Zelony' : 'Comissão líquida total',
          valor: fmtK(dono ? dados.zelony : dados.cLiq),
          sub: `${cxT('Margem')} ${fmtPctCarteira(dados.margemZelony)} ${cxT('sobre a com. líquida')}`,
          classe: 'acc'
        })}
        ${cxKpi({ icone: 'predio', label: 'VGV total', valor: fmtK(dados.vgv), sub: cxPlural(dados.ativas.length, 'venda ativa', 'vendas ativas') })}
        ${cxKpi({ icone: 'grafico', label: 'Comissão líquida', valor: fmtK(dados.cLiq), sub: `${cxT('Imposto retido')} ${fmtK(dados.imposto)}` })}
        ${cxDeltaKpi('Lucro x mês anterior', comparativo.deltaZelony, comparativo)}
        ${cxDeltaKpi('VGV x mês anterior', comparativo.deltaVgv, comparativo)}
      </div>

      <div class="cx-strip">
        <div><small>${cxT('Ticket médio')}</small><b>${fmtK(dados.ticket)}</b></div>
        <div><small>${cxT('% médio construtoras')}</small><b>${fmtPctCarteira(dados.taxaConstrutoras)}</b></div>
        <div><small>${cxT('% médio de imposto')}</small><b>${fmtPctCarteira(dados.taxaImposto)}</b></div>
        <div><small>${cxT('Imposto retido')}</small><b>${fmtK(dados.imposto)}</b></div>
        <div><small>${cxT('Margem Zelony')}</small><b class="gold">${fmtPctCarteira(dados.margemZelony)}</b></div>
      </div>

      <div class="cx-filtros">
        <div class="cx-seg">
          ${situacoes.map(s => `<button type="button" class="${carteiraFiltros.situacao === s.id ? 'on' : ''} ${s.red ? 'red' : ''}" onclick="setCarteiraSituacao('${s.id}')">${cxT(s.nome)} <span>${s.n}</span>${s.extra ? `<small>${s.extra}</small>` : ''}</button>`).join('')}
        </div>
        <div class="cx-filtros-sel">
          ${sel('mes', 'Todos os meses', d.meses)}
          ${sel('unidade', 'Todas as unidades', d.unidades)}
          ${sel('construtora', 'Todas as construtoras', d.construtoras)}
          ${d.filtrosAtivos ? `<button type="button" class="cx-btn" onclick="resetCarteiraFiltros()">${cxIcone('limpar', 's')} ${cxT('Limpar')}</button>` : ''}
        </div>
      </div>
      <div class="cx-visao">${cxIcone('grafico', 's')} <b>${cxT(labelSituacaoCarteira(carteiraFiltros.situacao))}</b> · ${cxT(descricaoSituacaoCarteira(carteiraFiltros.situacao))} <span>${cxPlural(visiveis.length, 'venda')}</span></div>

      ${d.boards}

      <div class="cx-insights">
        ${d.leituraExecutiva.map(item => `
          <div class="cx-ins">
            <small>${cxT(item.tag)}</small>
            <b>${cxT(item.valor)}</b>
            <em>${cxT(item.meta)}</em>
          </div>`).join('')}
      </div>

      <div class="cx-grid3">
        ${cxRanking('Ranking gerentes', 'pessoas', d.rankingGerentes, 'Sem base para ranking de gerentes neste recorte.')}
        ${cxRanking('Ranking construtoras', 'predio', d.rankingConstrutoras, 'Sem base para ranking de construtoras neste recorte.')}
        ${cxDistribuicao(dados, d.distribuicao)}
      </div>

      ${cxBlocoLista({
        titulo: d.tabelaResumo.title,
        sub: d.tabelaResumo.copy,
        pills: d.tabelaResumo.pills,
        ferramentas: ferramentasLista,
        lista: listaTabela,
        cols: d.cols
      })}
    </div>`;
}

zRegisterModule('carteiraVisual', {
  cxHtmlPessoal,
  cxHtmlExecutivo,
  cxSetBusca,
  cxSetSituacaoPessoal,
  cxSetEtapaPessoal
});
