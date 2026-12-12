// ═══════════════════════════════════════════════════════════════
// USUÁRIOS — novo visual (classes ux-* em #mod-usuarios)
// Só monta HTML. Dados, permissões, status, convites e gravação
// continuam em js/usuarios.js; os botões chamam as mesmas funções.
// ═══════════════════════════════════════════════════════════════

const UX_ICONES = {
  users: '<path d="M16 21v-2a4 4 0 00-4-4H6a4 4 0 00-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 00-3-3.87"/><path d="M16 3.13a4 4 0 010 7.75"/>',
  check: '<path d="M20 6L9 17l-5-5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  pause: '<circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  send: '<path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4 12.5-12.5z"/>',
  key: '<circle cx="7.5" cy="15.5" r="4.5"/><path d="M10.7 12.3L21 2M17 6l3 3M14 9l2 2"/>',
  trash: '<path d="M3 6h18"/><path d="M8 6V4a1 1 0 011-1h6a1 1 0 011 1v2"/><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 01-1-1V4a1 1 0 011-1h10a1 1 0 011 1v1"/>',
  phone: '<path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1.9.4 1.8.7 2.7a2 2 0 01-.5 2.1L8 9.8a16 16 0 006 6l1.3-1.3a2 2 0 012.1-.4c.9.3 1.8.6 2.7.7a2 2 0 011.7 2z"/>',
  mail: '<rect x="2" y="4" width="20" height="16" rx="2"/><path d="M22 6l-10 7L2 6"/>',
  bank: '<path d="M3 21h18M5 21V10M19 21V10M9 21V10M15 21V10M2 10l10-6 10 6"/>',
  pix: '<path d="M12 2l4.5 4.5-4.5 4.5-4.5-4.5z"/><path d="M12 13l4.5 4.5L12 22l-4.5-4.5z"/><path d="M2 12l4.5-4.5L11 12l-4.5 4.5z"/><path d="M13 12l4.5-4.5L22 12l-4.5 4.5z"/>',
  pin: '<path d="M12 22s7-6.3 7-12a7 7 0 10-14 0c0 5.7 7 12 7 12z"/><circle cx="12" cy="10" r="2.5"/>',
  file: '<path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z"/><path d="M14 2v6h6"/>',
  x: '<path d="M18 6L6 18M6 6l12 12"/>',
  power: '<path d="M18.4 6.6a9 9 0 11-12.8 0"/><path d="M12 2v10"/>',
  wppoff: '<path d="M21 11.5a8.4 8.4 0 01-12.3 7.5L3 21l2-5.6A8.4 8.4 0 1121 11.5z"/><path d="M4 4l16 16"/>',
  alert: '<path d="M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z"/><path d="M12 9v4M12 17h.01"/>'
};

function uxIcone(nome, classe = '') {
  return `<svg class="ux-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${UX_ICONES[nome] || ''}</svg>`;
}

function uxStatusDe(u) {
  return typeof usuarioStatusNormalizado === 'function'
    ? usuarioStatusNormalizado(u)
    : zUiText((u && u.status) || 'Ativo');
}

function uxStatusPill(status) {
  const cls = status === 'Ativo' ? 'ok' : status === 'Pendente' ? 'pend' : 'off';
  return `<span class="ux-pill ${cls}"><i></i>${zUiText(status)}</span>`;
}

function uxStatusDesde(u, status) {
  const iso = status === 'Inativo' ? u.dataInativacao : status === 'Ativo' ? u.dataAtivacao : '';
  const br = iso && typeof usuarioDataIsoParaBr === 'function' ? usuarioDataIsoParaBr(iso) : '';
  return br ? `<div class="ux-desde">${zUiText(status === 'Inativo' ? 'desde' : 'desde')} ${zUiHtml(br)}</div>` : '';
}

function uxPerfilTag(u) {
  const meta = PERFIL_META[perfilRoleUsuario(u)] || PERFIL_META.cor;
  return `<span class="ux-perfil ${meta.tag}">${zUiText(meta.label)}</span>`;
}

function uxAvatar(u, classe = '') {
  const meta = PERFIL_META[perfilRoleUsuario(u)] || PERFIL_META.cor;
  return `<div class="ux-av ${classe}" style="--ux-av:${meta.color};">${zUiHtml(iniUser(String(u.nome || '?')))}</div>`;
}

function uxPixCopiar(u) {
  if (!u.pix) return '';
  const arg = encodeURIComponent(String(u.pix || ''));
  return `<button class="ux-copy" type="button" title="${zUiText('Copiar chave Pix')}" onmousedown="event.preventDefault()" onclick="event.preventDefault();event.stopPropagation();copiarTexto(decodeURIComponent('${arg}'),'Chave Pix');return false;">${uxIcone('copy', 's')}<span>${zUiText('Copiar')}</span></button>`;
}

function uxRecebimento(u) {
  const banco = u.banco
    ? `<div class="ux-r1">${zUiHtml(u.banco)}${u.tipoConta ? ` <span>${zUiText('·')} ${zUiHtml(u.tipoConta)}</span>` : ''}</div>`
    : `<div class="ux-r1 ux-falta">${zUiText('Sem dados bancários')}</div>`;
  const pix = u.pixTipo || u.pix
    ? `<div class="ux-r2"><span class="ux-pixk">${zUiText('Pix')} ${zUiHtml(u.pixTipo || '')}</span><span class="ux-pixv" title="${zUiHtml(u.pix || '')}">${zUiHtml(u.pix || '')}</span>${uxPixCopiar(u)}</div>`
    : `<div class="ux-r2 ux-falta">${zUiText('Sem chave Pix')}</div>`;
  return banco + pix;
}

function uxHtmlLinha(u, idx) {
  const status = uxStatusDe(u);
  const emailKey = zUiText(u.email).toLowerCase();
  const statusPendente = STATUS_PENDENTES_USUARIOS[emailKey] || '';
  const podeAlternar = status === 'Ativo' || status === 'Inativo';
  const rotulo = statusPendente === 'Inativo' ? 'Inativando...'
    : statusPendente === 'Ativo' ? 'Reativando...'
    : status === 'Ativo' ? 'Inativar' : 'Reativar';
  const onde = [u.unidade, u.equipe].filter(Boolean).map(v => zUiHtml(v)).join(` ${zUiText('·')} `);
  const telOk = typeof usuarioTelefoneValido === 'function' ? usuarioTelefoneValido(u.tel) : !!u.tel;
  const tel = (u.tel && telOk
    ? `<span class="ux-tel">${uxIcone('phone', 's')}${zUiHtml(u.tel)}</span>`
    : u.tel
      ? `<span class="ux-tel ux-falta" title="${zUiText('Telefone inválido')}">${uxIcone('alert', 's')}${zUiHtml(u.tel)} ${zUiText('(inválido)')}</span>`
      : `<span class="ux-tel ux-falta">${uxIcone('alert', 's')}${zUiText('Sem telefone')}</span>`)
    + (u.recebeWhatsapp === false ? `<span class="ux-wppoff">${uxIcone('wppoff', 's')}${zUiText('WhatsApp desligado')}</span>` : '');
  const qtdVendas = typeof usuarioQtdVendas === 'function' ? usuarioQtdVendas(u) : 0;
  const cls = status === 'Inativo' ? 'is-off' : status === 'Pendente' ? 'is-pend' : '';
  return `<div class="ux-row ${cls}">
    <div class="ux-c ux-c-pessoa">
      ${uxAvatar(u)}
      <div class="ux-quem">
        <div class="ux-nome">${zUiHtml(u.nome)}</div>
        <div class="ux-email">${zUiHtml(u.email || '')}</div>
      </div>
      <div class="ux-st-cel">${uxStatusPill(status)}</div>
    </div>
    <div class="ux-c ux-c-perfil">
      ${uxPerfilTag(u)}
      <div class="ux-onde">${onde ? `${uxIcone('pin', 's')}${onde}` : `<span class="ux-falta">${zUiText('Sem unidade')}</span>`}</div>
    </div>
    <div class="ux-c ux-c-tel">${tel}</div>
    <div class="ux-c ux-c-receb">${uxRecebimento(u)}</div>
    <div class="ux-c ux-c-status">${uxStatusPill(status)}${uxStatusDesde(u, status)}</div>
    <div class="ux-c ux-c-acoes">
      <button class="ux-btn" onclick="editarUsuario(${idx})">${uxIcone('edit', 's')}<span>${zUiText('Editar')}</span></button>
      ${podeAlternar ? `<button class="ux-btn ${status === 'Inativo' ? 'ux-btn-ok' : ''}" onclick="alternarStatusUsuario(${idx})" ${statusPendente ? 'disabled' : ''}>${uxIcone('power', 's')}<span>${zUiText(rotulo)}</span></button>` : ''}
      <button class="ux-btn ux-ic" title="${zUiText('Redefinir senha')}" aria-label="${zUiText('Redefinir senha')}" onclick="abrirResetSenhaUsuario(${idx})">${uxIcone('key', 's')}<span class="ux-lbl-cel">${zUiText('Senha')}</span></button>
      <button class="ux-btn ux-ic ux-btn-del ${qtdVendas ? 'ux-trava' : ''}" title="${zUiText(qtdVendas ? `Tem ${qtdVendas} venda${qtdVendas !== 1 ? 's' : ''}: não pode excluir, use Inativar` : 'Excluir')}" aria-label="${zUiText('Excluir')}" onclick="excluirUsuario(${idx})">${uxIcone('trash', 's')}<span class="ux-lbl-cel">${zUiText('Excluir')}</span></button>
    </div>
  </div>`;
}

function uxHtmlLinhas(lista) {
  if (!lista.length) {
    return `<div class="ux-vazio">${uxIcone('search')}<strong>${zUiText('Nenhum usuário encontrado')}</strong><span>${zUiText('Ajuste a busca ou limpe os filtros.')}</span></div>`;
  }
  return lista.map(u => uxHtmlLinha(u, USUARIOS.indexOf(u))).join('');
}

function uxStat(rotulo, valor, icone, cls, filtro) {
  const ativo = filtro !== null && uFiltroStatus === filtro;
  const acao = filtro === null
    ? `uFiltroStatus='';renderUsuarios()`
    : `uFiltroStatus=uFiltroStatus==='${filtro}'?'':'${filtro}';renderUsuarios()`;
  return `<button type="button" class="ux-stat ${cls} ${ativo || (filtro === null && !uFiltroStatus) ? 'on' : ''}" onclick="${acao}">
    <span class="ux-stat-ic">${uxIcone(icone)}</span>
    <span class="ux-stat-tx"><b>${valor}</b><small>${zUiText(rotulo)}</small></span>
  </button>`;
}

function uxHtmlContratos() {
  if (!CONTRATOS_PENDENTES_CLICKSIGN.length) return '';
  return `<div class="ux-aviso">
    <div class="ux-aviso-head">
      <span class="ux-aviso-ic">${uxIcone('file')}</span>
      <div><strong>${zUiText(`Contratos aguardando assinatura (${CONTRATOS_PENDENTES_CLICKSIGN.length})`)}</strong>
      <span>${zUiText('O corretor só entra em Usuários depois de assinar. Cancele aqui antes de enviar um novo convite para o mesmo e-mail.')}</span></div>
    </div>
    <div class="ux-aviso-lista">
      ${CONTRATOS_PENDENTES_CLICKSIGN.map(c => `<div class="ux-aviso-item">
        <div class="ux-quem">
          <div class="ux-nome">${zUiHtml(c.nome)}</div>
          <div class="ux-email">${zUiHtml(c.email)}${c.unidade ? ` ${zUiText('·')} ${zUiHtml(c.unidade)}` : ''}${c.equipe ? ` ${zUiText('·')} ${zUiHtml(c.equipe)}` : ''}</div>
          <div class="ux-email">${zUiText('Enviado em')} ${zUiHtml(formatarDataLocal(c.criado_em, { comAno: true, comHora: true }))}${c.criado_por ? ` ${zUiText('por')} ${zUiHtml(c.criado_por)}` : ''}</div>
        </div>
        <div class="ux-aviso-acoes">
          <button class="ux-btn" onclick="reenviarContratoPendente(${c.id})" id="btn-reenviar-contrato-${c.id}">${uxIcone('send', 's')}<span>${zUiText('Reenviar')}</span></button>
          <button class="ux-btn ux-btn-del" onclick="cancelarContratoPendente(${c.id})" id="btn-cancelar-contrato-${c.id}">${uxIcone('x', 's')}<span>${zUiText('Cancelar')}</span></button>
        </div>
      </div>`).join('')}
    </div>
  </div>`;
}

function uxSelect(onchange, valorAtual, opcoes) {
  return `<select class="ux-sel ${valorAtual ? 'on' : ''}" onchange="${onchange}">${opcoes.map(([v, l]) => `<option value="${zUiHtml(v)}" ${valorAtual === v ? 'selected' : ''}>${zUiHtml(l)}</option>`).join('')}</select>`;
}

function uxHtmlLista(d) {
  const filtrosAtivos = !!(uBusca || uFiltroUnidade || uFiltroEquipe || uFiltroPerfil || uFiltroStatus || uFiltroIncompleto);
  const qtdIncompletos = USUARIOS.filter(u => uxStatusDe(u) !== 'Inativo' && usuarioCadastroIncompleto(u)).length;
  return `<div class="ux-wrap">
    <div class="ux-hero">
      <div class="ux-hero-top">
        <div>
          <div class="ux-kick">${zUiText('Equipe e acessos')}</div>
          <div class="ux-h1">${zUiText('Usuários do sistema')}</div>
        </div>
        <div class="ux-hero-acoes">
          ${d.emailsPendentes ? `<button class="ux-btn ux-btn-warn" onclick="corrigirEmailsUsuarios()" id="btn-corrigir-emails">${uxIcone('alert', 's')}<span>${zUiText(`Corrigir e-mail (${d.emailsPendentes})`)}</span></button>` : ''}
          <button class="ux-btn ux-btn-ghost" onclick="abrirConvite()">${uxIcone('send', 's')}<span>${zUiText('Convidar usuário')}</span></button>
          <button class="ux-btn ux-btn-gold" onclick="abrirModalUser()">${uxIcone('plus', 's')}<span>${zUiText('Novo usuário')}</span></button>
        </div>
      </div>
      <div class="ux-stats">
        ${uxStat('Cadastrados', d.total, 'users', 'tot', null)}
        ${uxStat('Ativos', d.ativos, 'check', 'ok', 'Ativo')}
        ${uxStat('Pendentes', d.pendentes, 'clock', 'pend', 'Pendente')}
        ${uxStat('Inativos', d.inativos, 'pause', 'off', 'Inativo')}
      </div>
    </div>

    ${uxHtmlContratos()}

    <div class="ux-card">
      <div class="ux-filtros">
        <label class="ux-busca">${uxIcone('search', 's')}
          <input type="text" id="user-search-input" placeholder="${zUiText('Buscar por nome, e-mail ou equipe')}" value="${zUiHtml(uBusca)}" oninput="uBusca=this.value;filtrarUsuarios()">
        </label>
        ${uxSelect('uFiltroPerfil=this.value;renderUsuarios()', uFiltroPerfil, [['', 'Todos os perfis'], ['dono', 'Dono'], ['dir', 'Diretor'], ['ger', 'Gerente'], ['cap', 'Capitão'], ['cor', 'Corretor'], ['fin', 'Financeiro'], ['rh', 'RH']])}
        ${uxSelect('uFiltroStatus=this.value;renderUsuarios()', uFiltroStatus, [['', 'Todos os status'], ['Ativo', 'Ativos'], ['Pendente', 'Pendentes'], ['Inativo', 'Inativos']])}
        ${uxSelect('uFiltroUnidade=this.value;renderUsuarios()', uFiltroUnidade, [['', 'Todas as unidades'], ['Centro', 'Centro'], ['Cristo Rei', 'Cristo Rei']])}
        ${uxSelect('uFiltroEquipe=this.value;renderUsuarios()', uFiltroEquipe, [['', 'Todas as equipes'], ['__sem_equipe__', 'Sem equipe'], ...d.equipes.map(e => [e, zUiText(e)])])}
        <button type="button" class="ux-chip ${uFiltroIncompleto ? 'on' : ''}" onclick="uFiltroIncompleto=!uFiltroIncompleto;renderUsuarios()" title="${zUiText('Sem telefone válido, sem conta ou sem Pix')}">${uxIcone('alert', 's')}${zUiText('Cadastro incompleto')}<b>${qtdIncompletos}</b></button>
        ${filtrosAtivos ? `<button class="ux-limpar" onclick="uBusca='';uFiltroUnidade='';uFiltroEquipe='';uFiltroPerfil='';uFiltroStatus='';uFiltroIncompleto=false;renderUsuarios();">${uxIcone('x', 's')}${zUiText('Limpar')}</button>` : ''}
        <span class="ux-conta"><b id="u-mostrando">${d.lista.length}</b> ${zUiText('de')} ${d.total}</span>
      </div>
      <div class="ux-thead">
        <span>${zUiText('Pessoa')}</span><span>${zUiText('Perfil e equipe')}</span><span>${zUiText('Telefone')}</span><span>${zUiText('Recebimento')}</span><span>${zUiText('Status')}</span><span></span>
      </div>
      <div class="ux-rows" id="u-cards-grid">${uxHtmlLinhas(d.lista)}</div>
    </div>
  </div>`;
}

function uxCampo(rotulo, valor, extra = '') {
  const vazio = !String(valor || '').trim();
  return `<div class="ux-campo"><span>${zUiText(rotulo)}</span><b class="${vazio ? 'ux-falta' : ''}">${vazio ? zUiText('Não informado') : zUiHtml(valor)}</b>${extra}</div>`;
}

function uxHtmlMeusDados(u) {
  const status = uxStatusDe(u);
  const onde = [u.unidade, u.equipe].filter(Boolean).map(v => zUiHtml(v)).join(` ${zUiText('·')} `);
  const faltando = usuarioCadastroPendencias(u).map(f => f === 'telefone' ? 'telefone válido' : f === 'conta' ? 'dados bancários' : 'chave Pix');
  return `<div class="ux-wrap ux-meus">
    <div class="ux-hero ux-hero-eu">
      <div class="ux-eu">
        ${uxAvatar(u, 'lg')}
        <div class="ux-quem">
          <div class="ux-kick">${zUiText('Meus dados')}</div>
          <div class="ux-h1">${zUiHtml(u.nome)}</div>
          <div class="ux-eu-tags">${uxPerfilTag(u)}${onde ? `<span class="ux-onde">${uxIcone('pin', 's')}${onde}</span>` : ''}${uxStatusPill(status)}</div>
        </div>
      </div>
      <button class="ux-btn ux-btn-gold" onclick="abrirMeuCadastroUsuario()">${uxIcone('edit', 's')}<span>${zUiText('Atualizar meus dados')}</span></button>
    </div>
    ${faltando.length ? `<div class="ux-alerta">${uxIcone('alert', 's')}<span>${zUiText(`Falta preencher: ${faltando.join(', ')}. Sem isso a comissão pode atrasar.`)}</span></div>`
      : `<div class="ux-nota">${zUiText('Mantenha telefone, conta e Pix sempre atualizados para receber sem atraso.')}</div>`}
    <div class="ux-eu-grid">
      <div class="ux-card">
        <div class="ux-card-head"><span class="ux-card-ic">${uxIcone('mail')}</span><h3>${zUiText('Contato')}</h3></div>
        <div class="ux-campos">
          ${uxCampo('E-mail', u.email)}
          ${uxCampo('Telefone / WhatsApp', u.tel)}
        </div>
      </div>
      <div class="ux-card">
        <div class="ux-card-head"><span class="ux-card-ic">${uxIcone('bank')}</span><h3>${zUiText('Recebimento')}</h3></div>
        <div class="ux-campos ux-campos-2">
          ${uxCampo('Banco', u.banco)}
          ${uxCampo('Tipo de conta', u.tipoConta)}
          ${uxCampo('Agência', u.agencia)}
          ${uxCampo('Conta', u.conta)}
        </div>
        <div class="ux-pixbox">
          <span class="ux-card-ic">${uxIcone('pix')}</span>
          <div class="ux-quem"><small>${zUiText('Chave Pix')}${u.pixTipo ? ` ${zUiText('·')} ${zUiHtml(u.pixTipo)}` : ''}</small><b class="${u.pix ? '' : 'ux-falta'}">${u.pix ? zUiHtml(u.pix) : zUiText('Não informada')}</b></div>
          ${uxPixCopiar(u)}
        </div>
      </div>
    </div>
  </div>`;
}
