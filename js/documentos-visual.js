// DOCUMENTOS - visual (dcx-*): topo, filtros e cartões da biblioteca.
// Permissões, cadastro, download e visualizador ficam em documentos.js.

const DCX_ICONES = {
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  arquivo: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h4"/>',
  abrir: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
  baixar: '<path d="M12 4v11M7.5 11l4.5 4.5 4.5-4.5M5 20h14"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  lixo: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  cadeado: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'
};

function dcxIcone(nome, classe = '') {
  return `<svg class="dcx-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${DCX_ICONES[nome] || ''}</svg>`;
}

function dcxTamanho(bytes) {
  const valor = parseInt(bytes, 10) || 0;
  return valor ? fmtTamanho(valor).replace('.', ',').replace(/([KM]?B)$/, ' $1') : '';
}

function dcxDiasDesde(iso) {
  const data = Date.parse(iso || '');
  return Number.isNaN(data) ? Infinity : (Date.now() - data) / 864e5;
}

function dcxTopo(base, docs, categorias) {
  const gestor = podeGerirDocumentos();
  const recentes = base.filter(doc => dcxDiasDesde(doc.atualizadoEm) <= 30).length;
  const restritos = base.filter(doc => Array.isArray(doc.perfisPermitidos) && doc.perfisPermitidos.length).length;
  const temFiltro = !!dBusca || docsNorm(dCategoria) !== 'todos';
  const numeros = [
    { l: 'Documentos', v: base.length, s: base.length === 1 ? 'disponível para você' : 'disponíveis para você', big: true },
    { l: 'Categorias', v: categorias.length - 1, s: 'para filtrar a lista' },
    { l: 'Atualizados', v: recentes, s: 'nos últimos 30 dias' },
    gestor
      ? { l: 'Acesso restrito', v: restritos, s: 'só para alguns perfis' }
      : { l: 'Mais recente', v: base.length ? fmtDocumentoData(base[0].atualizadoEm) : '-', s: 'última atualização' }
  ];
  return `
    <section class="dcx-hero">
      <div class="dcx-hero-top">
        <div>
          <div class="dcx-kick">${zUiText('Central de arquivos')}</div>
          <div class="dcx-h1">${zUiText('Documentos da equipe')}</div>
        </div>
        ${gestor ? `<button type="button" class="dcx-btn cheio" onclick="abrirModalDocumento()">${dcxIcone('mais', 's')}${zUiText('Novo documento')}</button>` : ''}
      </div>
      <div class="dcx-stats">
        ${numeros.map(item => `<div class="dcx-stat${item.big ? ' big' : ''}"><div class="dcx-stat-l">${zUiText(item.l)}</div><div class="dcx-stat-v">${item.v}</div><div class="dcx-stat-s">${zUiText(item.s)}</div></div>`).join('')}
      </div>
      <div class="dcx-filtros">
        <div class="dcx-busca">${dcxIcone('busca', 's')}<input type="text" id="docs-busca" value="${escHtml(dBusca)}" placeholder="${zUiText('Buscar documento')}" aria-label="${zUiText('Buscar documento')}" oninput="setDBusca(this.value)"></div>
        ${categorias.length > 1 ? `<div class="dcx-abas">
          ${categorias.map(cat => {
            const ativa = docsNorm(dCategoria) === docsNorm(cat);
            return `<button type="button" aria-pressed="${ativa}" class="${ativa ? 'on' : ''}" onclick="setDCategoria(decodeURIComponent('${docsTokenSeguro(cat)}'))">${escHtml(cat === 'todos' ? 'Todos' : cat)}</button>`;
          }).join('')}
        </div>` : ''}
        ${temFiltro ? `<button type="button" class="dcx-btn on" onclick="limparFiltrosDocumentos()">${dcxIcone('x', 's')}${zUiText('Limpar')}</button><span class="dcx-mostrando">${docs.length} de ${base.length}</span>` : ''}
      </div>
    </section>
  `;
}

function dcxCartao(doc) {
  const token = documentoToken(doc);
  const gestor = podeGerirDocumentos();
  const titulo = doc.titulo || 'Documento sem título';
  const descricao = String(doc.descricao || '').trim();
  const restrito = Array.isArray(doc.perfisPermitidos) && doc.perfisPermitidos.length > 0;
  const criadoPor = String(doc.criadoPor || '').trim();
  const meta = [dcxTamanho(doc.size), `${zUiText('Atualizado em')} ${fmtDocumentoData(doc.atualizadoEm)}`].filter(Boolean).join(' · ');
  return `
    <article class="dcx-card">
      <button type="button" class="dcx-card-abrir" onclick="visualizarDocumento('${token}')">
        <span class="dcx-card-topo">
          <span class="dcx-pdf">${dcxIcone('arquivo')}<small>PDF</small></span>
          <span class="dcx-tags">
            <span class="dcx-tag">${escHtml(doc.categoria || 'Geral')}</span>
            ${dcxDiasDesde(doc.atualizadoEm) <= 7 ? `<span class="dcx-tag novo">${zUiText('Recente')}</span>` : ''}
            ${restrito ? `<span class="dcx-tag bloq">${dcxIcone('cadeado', 's')}${zUiText('Restrito')}</span>` : ''}
            ${!doc.id ? `<span class="dcx-tag local" title="${zUiText('Este arquivo ainda não foi enviado para a equipe')}">${zUiText('Só neste navegador')}</span>` : ''}
          </span>
        </span>
        <b class="dcx-card-t">${escHtml(titulo)}</b>
        ${descricao ? `<span class="dcx-card-d">${escHtml(descricao)}</span>` : ''}
        <small class="dcx-card-m">${escHtml(meta)}${gestor && criadoPor ? `<br>${escHtml(`${zUiText('Publicado por')} ${criadoPor}`)}` : ''}${gestor && restrito ? `<br>${escHtml(`${zUiText('Visível para')} ${getDocumentoPerfisLabel(doc.perfisPermitidos)}`)}` : ''}</small>
      </button>
      <div class="dcx-card-pe">
        <button type="button" class="dcx-btn on" onclick="visualizarDocumento('${token}')">${dcxIcone('abrir', 's')}${zUiText('Abrir')}</button>
        <button type="button" class="dcx-btn" onclick="baixarDocumento('${token}')">${dcxIcone('baixar', 's')}${zUiText('Baixar')}</button>
        ${gestor ? `
        <button type="button" class="dcx-btn ic" title="${zUiText('Editar')}" aria-label="${zUiText('Editar')} ${escHtml(titulo)}" onclick="abrirModalDocumento('${token}')">${dcxIcone('editar', 's')}</button>
        <button type="button" class="dcx-btn ic perigo" title="${zUiText('Excluir')}" aria-label="${zUiText('Excluir')} ${escHtml(titulo)}" onclick="excluirDocumento('${token}')">${dcxIcone('lixo', 's')}</button>` : ''}
      </div>
    </article>
  `;
}

function dcxHtml(base, docs, categorias) {
  const vazio = base.length
    ? ['Nenhum documento encontrado', 'Mude a busca ou limpe os filtros.']
    : ['Nenhum documento ainda', podeGerirDocumentos() ? 'Clique em "Novo documento" para publicar o primeiro.' : 'Assim que o primeiro for publicado, ele aparece aqui.'];
  return `
    ${dcxTopo(base, docs, categorias)}
    ${docs.length
      ? `<div class="dcx-grade">${docs.map(dcxCartao).join('')}</div>`
      : `<div class="dcx-vazio">${dcxIcone('arquivo')}<strong>${zUiText(vazio[0])}</strong><span>${zUiText(vazio[1])}</span></div>`}
  `;
}
