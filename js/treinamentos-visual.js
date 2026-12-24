// TREINAMENTOS - parte 4/5: visual (tnx-*): catálogo e tela de estudo.
// Regras, progresso e gravação ficam nas outras partes.

let tnxPlayerAtual = '';

const TNX_ICONES = {
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  voltar: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  play: '<path d="M8 5.5v13l10.5-6.5z"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  lixo: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  cadeado: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
  ok: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  video: '<rect x="3" y="6" width="12" height="12" rx="2"/><path d="m15 11 6-3.5v9L15 13"/>',
  lista: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  externo: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5H5V6h5"/>',
  livro: '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 21H20"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>'
};

function tnxIcone(nome, classe = '') {
  return `<svg class="tnx-i ${classe}" viewBox="0 0 24 24" aria-hidden="true">${TNX_ICONES[nome] || ''}</svg>`;
}

function tnxPlural(numero, singular, plural) {
  return `${numero} ${Number(numero) === 1 ? singular : plural}`;
}

function tnxToken(t) {
  return treinToken(t).replace(/'/g, '%27');
}

function tnxEmoji(t) {
  const emoji = String((t && t.thumb) || '').trim();
  // Ícones gravados com a codificação quebrada (ex.: "ðŸ") voltam para o padrão.
  return !emoji || /ðŸ|TR$/.test(emoji) ? '🏠' : zUiHtml(emoji);
}

function tnxData(iso) {
  const data = iso ? new Date(iso) : null;
  return data && !Number.isNaN(data.getTime()) ? data.toLocaleDateString('pt-BR') : '';
}

function tnxFinalizado(progresso) {
  return progresso.status === 'aprovado' || progresso.status === 'concluido';
}

function tnxTags(t, progresso) {
  const statusMeta = TREIN_STATUS_META[progresso.status] || TREIN_STATUS_META.nao_iniciado;
  return `
    <span class="tnx-tag">${zUiHtml(normalizarCatTrein(t.cat))}</span>
    ${progresso.status === 'nao_iniciado' ? '' : `<span class="tnx-tag ${statusMeta.cls}">${zUiText(statusMeta.badge)}</span>`}
    ${getTreinMeta(t).obrigatorio ? `<span class="tnx-tag obrig">${zUiText('Obrigatório')}</span>` : ''}
    ${isTreinBloqueado(t) ? `<span class="tnx-tag bloq">${tnxIcone('cadeado', 's')}${zUiText('Bloqueado')}</span>` : ''}
  `;
}

function tnxVoltar() {
  treinSelKey = '';
  zSetState('state.ui.treinSelecionado', treinSelKey);
  renderTrein();
}

function tnxSelecionarVideo(token, indice) {
  const t = getTreinPorToken(token);
  const video = t && getTreinVideos(t)[indice];
  if (video) selecionarTreinVideo(token, video.id);
}

function tnxLimparFiltros() {
  tBusca = '';
  tStatus = 'todos';
  zSetState('state.ui.treinBusca', tBusca);
  zSetState('state.ui.treinStatus', tStatus);
  setTcat(TREIN_CAT_ALL);
}

/* ---------- capa do cartão: começo do primeiro vídeo ---------- */

let tnxCapas = {};
let tnxPreviaTimer = null;
let tnxPreviaCapa = null;

function tnxCapaImg(video) {
  if (!video) return '';
  const src = isTreinVideoYoutube(video) ? getTreinVideoThumb(video) : tnxCapas[video.id];
  // O YouTube devolve uma imagem cinza de 120px quando o vídeo não existe mais.
  return src ? `<img src="${zEscapeHtml(src)}" alt="" onload="if(this.naturalWidth<=120)this.remove()" onerror="this.remove()">` : '';
}

// Vídeo enviado como arquivo não tem imagem pronta: tira uma foto do primeiro segundo.
function tnxFotoDoInicio(src) {
  return new Promise(resolve => {
    const video = document.createElement('video');
    const fim = foto => {
      clearTimeout(limite);
      video.onloadeddata = video.onseeked = video.onerror = null;
      video.removeAttribute('src');
      video.load();
      resolve(foto);
    };
    const limite = setTimeout(() => fim(''), 15000);
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.onloadeddata = () => { video.currentTime = Math.min(1, (video.duration || 0) / 2); };
    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 480;
        canvas.height = Math.round(480 * video.videoHeight / video.videoWidth) || 270;
        canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
        fim(canvas.toDataURL('image/jpeg', 0.8));
      } catch (e) {
        fim('');
      }
    };
    video.onerror = () => fim('');
    video.src = src;
  });
}

async function tnxCarregarCapas(lista) {
  for (const t of lista) {
    const compartilhado = Array.isArray(t.videos) ? t.videos[0] : null;
    if (compartilhado && isTreinVideoYoutube(compartilhado)) continue;
    await garantirTreinVideosCarregados(t);
    const video = getTreinVideos(t)[0];
    if (!video) continue;
    if (!isTreinVideoYoutube(video) && tnxCapas[video.id] === undefined) {
      tnxCapas[video.id] = '';
      const src = getTreinVideoSrc(video);
      if (src) tnxCapas[video.id] = await tnxFotoDoInicio(src);
    }
    const capa = document.querySelector(`[data-capa="${tnxToken(t)}"]`);
    if (capa && !capa.querySelector('img')) capa.querySelector('.tnx-emoji').insertAdjacentHTML('afterend', tnxCapaImg(video));
  }
}

function tnxPararPrevia() {
  clearTimeout(tnxPreviaTimer);
  if (tnxPreviaCapa) tnxPreviaCapa.querySelectorAll('.tnx-previa').forEach(el => el.remove());
  tnxPreviaCapa = null;
}

function tnxTocarPrevia(capa) {
  const t = getTreinPorToken(capa.dataset.capa);
  const video = t && getTreinVideos(t)[0];
  const src = video ? getTreinVideoSrc(video) : '';
  if (!src) return;
  const youtube = isTreinVideoYoutube(video);
  const previa = document.createElement(youtube ? 'iframe' : 'video');
  previa.className = 'tnx-previa';
  previa.tabIndex = -1;
  if (youtube) {
    previa.allow = 'autoplay; encrypted-media';
    previa.referrerPolicy = 'strict-origin-when-cross-origin';
    previa.src = `${src}?autoplay=1&mute=1&controls=0&start=0&end=30&playsinline=1&rel=0&disablekb=1`;
  } else {
    previa.muted = true;
    previa.autoplay = true;
    previa.playsInline = true;
    previa.src = src;
  }
  capa.insertBefore(previa, capa.querySelector('.tnx-capa-ic'));
}

// Parar o mouse no cartão toca o começo do vídeo, sem som. O clique continua abrindo o curso.
document.addEventListener('pointerover', evento => {
  if (evento.pointerType !== 'mouse' || !evento.target.closest) return;
  const cartao = evento.target.closest('#trein-content .tnx-card');
  const capa = cartao && !cartao.classList.contains('bloqueado') ? cartao.querySelector('.tnx-capa') : null;
  if (capa === tnxPreviaCapa) return;
  tnxPararPrevia();
  if (!capa || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  tnxPreviaCapa = capa;
  tnxPreviaTimer = setTimeout(() => tnxTocarPrevia(capa), 500);
});

/* ---------- catálogo ---------- */

function tnxTopoCatalogo(cats, filtrada) {
  const progressos = TREIN.map(t => ({ t, p: getTreinProgresso(t) }));
  const total = progressos.length;
  const concluidos = progressos.filter(item => tnxFinalizado(item.p)).length;
  const andamento = progressos.filter(item => item.p.status === 'em_andamento').length;
  const certificados = progressos.filter(item => item.p.status === 'aprovado').length;
  const obrigatorios = progressos.filter(item => getTreinMeta(item.t).obrigatorio);
  const pendentes = obrigatorios.filter(item => !tnxFinalizado(item.p)).length;
  const temFiltro = !!tBusca || tStatus !== 'todos' || tcatAtivo !== TREIN_CAT_ALL;
  const numeros = [
    { l: 'Seu progresso', v: `${total ? Math.round(concluidos / total * 100) : 0}%`, s: `${concluidos} de ${tnxPlural(total, 'treinamento concluído', 'treinamentos concluídos')}`, big: true },
    { l: 'Em andamento', v: andamento, s: andamento ? 'continue de onde parou' : 'nenhum começado' },
    { l: 'Obrigatórios pendentes', v: pendentes, s: obrigatorios.length ? `de ${tnxPlural(obrigatorios.length, 'obrigatório', 'obrigatórios')}` : 'nenhum obrigatório' },
    { l: 'Certificados', v: certificados, s: 'registrados por você' }
  ];
  return `
    <section class="tnx-hero">
      <div class="tnx-hero-top">
        <div>
          <div class="tnx-kick">${zUiText('Universidade Zelony')}</div>
          <div class="tnx-h1">${zUiText('Treinamentos da equipe')}</div>
        </div>
        ${role === 'dir' ? `<button type="button" class="tnx-btn cheio" onclick="abrirModalTrein()">${tnxIcone('mais', 's')}${zUiText('Novo treinamento')}</button>` : ''}
      </div>
      <div class="tnx-stats">
        ${numeros.map(item => `<div class="tnx-stat${item.big ? ' big' : ''}"><div class="tnx-stat-l">${zUiText(item.l)}</div><div class="tnx-stat-v">${item.v}</div><div class="tnx-stat-s">${zUiText(item.s)}</div></div>`).join('')}
      </div>
      <div class="tnx-filtros">
        <div class="tnx-abas">
          ${cats.map(cat => `<button type="button" aria-pressed="${tcatAtivo === cat}" class="${tcatAtivo === cat ? 'on' : ''}" onclick="setTcat('${cat}')">${zUiText(cat)}</button>`).join('')}
        </div>
        <div class="tnx-busca">${tnxIcone('busca', 's')}<input type="text" id="tnx-busca" value="${zEscapeHtml(tBusca)}" placeholder="${zUiText('Buscar treinamento')}" aria-label="${zUiText('Buscar treinamento')}" oninput="setTBusca(this.value)"></div>
        <label class="tnx-sel${tStatus !== 'todos' ? ' on' : ''}"><span>${zUiText('Situação')}</span>
          <select onchange="setTStatus(this.value)">${Object.entries(TREIN_STATUS_META).map(([valor, meta]) => `<option value="${valor}" ${tStatus === valor ? 'selected' : ''}>${zUiText(meta.label)}</option>`).join('')}</select>
        </label>
        ${temFiltro ? `<button type="button" class="tnx-btn on" onclick="tnxLimparFiltros()">${tnxIcone('x', 's')}${zUiText('Limpar')}</button><span class="tnx-mostrando">${filtrada.length} de ${tnxPlural(total, 'treinamento', 'treinamentos')}</span>` : ''}
      </div>
    </section>
  `;
}

function tnxContinuar(filtrada) {
  const recente = filtrada
    .map(t => ({ t, p: getTreinProgresso(t) }))
    .filter(item => item.p.status === 'em_andamento' && !isTreinBloqueado(item.t))
    .sort((a, b) => String(b.p.atualizadaEm || '').localeCompare(String(a.p.atualizadaEm || '')))[0];
  if (!recente || tBusca || tStatus !== 'todos') return '';
  const { t, p } = recente;
  return `
    <button type="button" class="tnx-continuar" onclick="selecionarTrein('${tnxToken(t)}')">
      <span class="tnx-emoji">${tnxEmoji(t)}</span>
      <span class="tnx-continuar-tx"><small>${zUiText('Continue de onde parou')}</small><b>${zUiHtml(t.titulo)}</b></span>
      <span class="tnx-continuar-pg"><i class="tnx-bar"><i style="width:${p.pct}%"></i></i><small>${zUiText(`${p.concluidas} de ${tnxPlural(p.total, 'aula', 'aulas')}`)}</small></span>
      <span class="tnx-btn cheio">${tnxIcone('play', 's')}${zUiText('Continuar')}</span>
    </button>
  `;
}

function tnxCartao(t) {
  const p = getTreinProgresso(t);
  const videos = getTreinVideos(t);
  const prerequisito = getTreinPrerequisito(t);
  const bloqueado = isTreinBloqueado(t);
  const acao = bloqueado ? 'Ver o que falta'
    : p.status === 'aprovado' ? 'Rever'
      : p.status === 'concluido' ? 'Finalizar'
        : p.status === 'em_andamento' ? 'Continuar' : 'Começar';
  return `
    <article class="tnx-card${bloqueado ? ' bloqueado' : ''}">
      <button type="button" class="tnx-card-abrir" onclick="selecionarTrein('${tnxToken(t)}')">
        <span class="tnx-capa" data-capa="${tnxToken(t)}">
          <span class="tnx-emoji g">${tnxEmoji(t)}</span>
          ${tnxCapaImg(videos[0])}
          <span class="tnx-capa-ic">${tnxIcone(bloqueado ? 'cadeado' : 'play')}</span>
          ${t.dur ? `<span class="tnx-dur">${zUiHtml(t.dur)}</span>` : ''}
        </span>
        <span class="tnx-card-tx">
          <span class="tnx-tags">${tnxTags(t, p)}</span>
          <b class="tnx-card-t">${zUiHtml(t.titulo)}</b>
          <small>${bloqueado && prerequisito ? `${zUiText('Libera depois de')} "${zUiHtml(prerequisito.titulo)}"` : zUiText(`${tnxPlural(p.total, 'aula', 'aulas')} · ${videos.length ? tnxPlural(videos.length, 'vídeo', 'vídeos') : 'sem vídeo'}`)}</small>
        </span>
        <span class="tnx-card-pe">
          <span class="tnx-card-pg"><i class="tnx-bar${tnxFinalizado(p) ? ' ok' : ''}"><i style="width:${p.pct}%"></i></i><small>${zUiText(`${p.concluidas} de ${tnxPlural(p.total, 'aula', 'aulas')}`)}</small></span>
          <span class="tnx-ir">${zUiText(acao)}</span>
        </span>
      </button>
      ${role === 'dir' ? `<button type="button" class="tnx-card-edit" title="${zUiText('Editar treinamento')}" aria-label="${zUiText('Editar treinamento')}" onclick="editarTrein(${TREIN.indexOf(t)})">${tnxIcone('editar', 's')}</button>` : ''}
    </article>
  `;
}

function tnxAvisoVideos() {
  if (role !== 'dir' || treinVideosCompartilhadosNoBanco()) return '';
  return `<div class="tnx-aviso">${zUiText('O banco ainda não guarda os vídeos dos treinamentos. Por enquanto, eles ficam só no navegador onde foram cadastrados.')}</div>`;
}

function tnxHtmlCatalogo(cats) {
  const filtrada = getListaTreinFiltrada(getListaTreinBase());
  const vazio = TREIN.length
    ? ['Nenhum treinamento encontrado', 'Mude a busca ou limpe os filtros.']
    : ['Nenhum treinamento ainda', role === 'dir' ? 'Clique em "Novo treinamento" para cadastrar o primeiro.' : 'Assim que o primeiro for cadastrado, ele aparece aqui.'];
  return `
    ${tnxTopoCatalogo(cats, filtrada)}
    ${tnxAvisoVideos()}
    ${tnxContinuar(filtrada)}
    ${filtrada.length
      ? `<div class="tnx-grade">${filtrada.map(tnxCartao).join('')}</div>`
      : `<div class="tnx-vazio">${tnxIcone('livro')}<strong>${zUiText(vazio[0])}</strong><span>${zUiText(vazio[1])}</span></div>`}
  `;
}

/* ---------- tela de estudo ---------- */

function tnxTopoEstudo(t, p) {
  const idx = TREIN.indexOf(t);
  return `
    <button type="button" class="tnx-voltar" onclick="tnxVoltar()">${tnxIcone('voltar', 's')}${zUiText('Todos os treinamentos')}</button>
    <section class="tnx-hero tnx-curso">
      <span class="tnx-emoji g">${tnxEmoji(t)}</span>
      <div class="tnx-curso-tx">
        <div class="tnx-tags">${tnxTags(t, p)}</div>
        <div class="tnx-h1">${zUiHtml(t.titulo)}</div>
        <div class="tnx-curso-sub">${[tnxPlural(p.total, 'aula', 'aulas'), zUiHtml(t.dur || ''), getTreinVideos(t).length ? tnxPlural(getTreinVideos(t).length, 'vídeo', 'vídeos') : 'sem vídeo'].filter(Boolean).join(' · ')}</div>
      </div>
      <div class="tnx-curso-adm">
        ${role === 'dir' ? `<button type="button" class="tnx-btn" onclick="editarTrein(${idx})">${tnxIcone('editar', 's')}${zUiText('Editar')}</button>` : ''}
        ${role === 'dir' || role === 'dono' ? `<button type="button" class="tnx-btn perigo" onclick="excluirTrein(${idx})">${tnxIcone('lixo', 's')}${zUiText('Excluir')}</button>` : ''}
      </div>
    </section>
  `;
}

function tnxPlayer(t, video, carregando) {
  if (video && isTreinVideoYoutube(video)) {
    return `<iframe src="${zEscapeHtml(getTreinVideoEmbedUrl(video))}" title="${zUiHtml(video.nome || 'Vídeo do treinamento')}" referrerpolicy="strict-origin-when-cross-origin" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe>`;
  }
  if (video) return `<video controls preload="metadata" src="${zEscapeHtml(getTreinVideoSrc(video))}"></video>`;
  if (carregando) return `<div class="tnx-vazio">${tnxIcone('video')}<span>${zUiText('Carregando vídeos...')}</span></div>`;
  return `<div class="tnx-vazio">${tnxIcone('video')}<strong>${zUiText('Ainda sem vídeo')}</strong><span>${zUiText('Quando o vídeo for publicado, ele aparece aqui.')}</span>${role === 'dir' ? `<button type="button" class="tnx-btn on" onclick="editarTrein(${TREIN.indexOf(t)})">${tnxIcone('mais', 's')}${zUiText('Adicionar vídeo')}</button>` : ''}</div>`;
}

function tnxAcoes(t, p, video) {
  const token = tnxToken(t);
  const prerequisito = getTreinPrerequisito(t);
  const bloqueado = isTreinBloqueado(t);
  let titulo = '';
  let texto = '';
  let botoes = '';
  if (bloqueado) {
    titulo = 'Treinamento bloqueado';
    texto = `${zUiText('Para liberar, conclua antes')} "${zUiHtml(prerequisito.titulo)}".`;
    botoes = `<button type="button" class="tnx-btn cheio" onclick="selecionarTrein('${tnxToken(prerequisito)}')">${zUiText('Abrir pré-requisito')}</button>`;
  } else if (p.status === 'aprovado') {
    titulo = 'Treinamento concluído';
    texto = zUiText(`Certificado registrado em ${tnxData(p.certificadoEm)}.`);
    botoes = `<button type="button" class="tnx-btn" onclick="reiniciarTreinamento('${token}')">${zUiText('Refazer')}</button>`;
  } else if (p.status === 'concluido') {
    titulo = 'Falta só finalizar';
    texto = zUiText('Você marcou todas as aulas. Finalize para registrar o certificado.');
    botoes = `<button type="button" class="tnx-btn" onclick="reiniciarTreinamento('${token}')">${zUiText('Recomeçar')}</button><button type="button" class="tnx-btn cheio" onclick="emitirCertificadoTrein('${token}')">${tnxIcone('ok', 's')}${zUiText('Finalizar treinamento')}</button>`;
  } else {
    titulo = p.proxima ? `Aula ${p.proxima.idx + 1}: ${p.proxima.titulo}` : 'Próxima aula';
    texto = zUiText('Terminou de assistir? Marque a aula como concluída.');
    botoes = `${p.concluidas ? `<button type="button" class="tnx-btn" onclick="reiniciarTreinamento('${token}')">${zUiText('Recomeçar')}</button>` : ''}<button type="button" class="tnx-btn cheio" onclick="marcarProximaAulaTrein('${token}')">${tnxIcone('ok', 's')}${zUiText('Concluir aula')}${p.proxima ? ` ${p.proxima.idx + 1}` : ''}</button>`;
  }
  return `
    ${video ? `<div class="tnx-video-nome"><b>${zUiHtml(video.nome || 'Vídeo')}</b>${isTreinVideoYoutube(video) ? `<a href="${zEscapeHtml(getTreinVideoYoutubeUrl(video))}" target="_blank" rel="noopener noreferrer">${zUiText('Abrir no YouTube')}${tnxIcone('externo', 's')}</a>` : ''}</div>` : ''}
    <div class="tnx-passo${bloqueado ? ' bloq' : ''}"><div><b>${zUiHtml(titulo)}</b><span>${texto}</span></div><div class="tnx-passo-bts">${botoes}</div></div>
  `;
}

function tnxPlaylist(t, videos, ativo) {
  if (videos.length < 2) return '';
  const token = tnxToken(t);
  return `
    <section class="tnx-painel">
      <div class="tnx-painel-head">${tnxIcone('video')}<h3>${zUiText('Vídeos deste treinamento')}</h3><span>${videos.length}</span></div>
      <div class="tnx-videos">
        ${videos.map((video, i) => `
          <button type="button" class="tnx-video${ativo && ativo.id === video.id ? ' on' : ''}" onclick="tnxSelecionarVideo('${token}', ${i})">
            <span class="tnx-mini">${tnxIcone('play', 's')}${isTreinVideoYoutube(video) ? `<img src="${zEscapeHtml(getTreinVideoThumb(video))}" alt="" loading="lazy" onerror="this.remove()">` : ''}</span>
            <span><b>${zUiHtml(video.nome || `Vídeo ${i + 1}`)}</b><small>${ativo && ativo.id === video.id ? zUiText('Aberto agora') : zUiText(`Vídeo ${i + 1}`)}</small></span>
          </button>`).join('')}
      </div>
    </section>
  `;
}

function tnxLado(t, p) {
  const token = tnxToken(t);
  const bloqueado = isTreinBloqueado(t);
  const datas = [p.iniciadaEm && `Começou em ${tnxData(p.iniciadaEm)}`, p.concluidaEm ? `Concluiu em ${tnxData(p.concluidaEm)}` : (p.atualizadaEm && `Última atividade em ${tnxData(p.atualizadaEm)}`)].filter(Boolean);
  return `
    <div class="tnx-pg">
      <div><b>${p.pct}%</b><span>${zUiText(`${p.concluidas} de ${tnxPlural(p.total, 'aula concluída', 'aulas concluídas')}`)}</span></div>
      <i class="tnx-bar${tnxFinalizado(p) ? ' ok' : ''}"><i style="width:${p.pct}%"></i></i>
      ${datas.length ? `<small>${zUiText(datas.join(' · '))}</small>` : ''}
    </div>
    <div class="tnx-painel-head">${tnxIcone('lista')}<h3>${zUiText('Aulas')}</h3><span>${p.concluidas}/${p.total}</span></div>
    <div class="tnx-rola"><div>
      ${getTreinLicoes(t).map(licao => {
        const feita = p.aulas.includes(licao.idx);
        const atual = !feita && !bloqueado && p.proxima && p.proxima.idx === licao.idx;
        return `
        <button type="button" class="tnx-aula${feita ? ' feita' : ''}${atual ? ' atual' : ''}" aria-pressed="${feita}" title="${zUiText(feita ? 'Desmarcar aula' : 'Marcar como concluída')}" ${bloqueado ? 'disabled' : `onclick="toggleAulaTrein('${token}', ${licao.idx})"`}>
          <span class="tnx-aula-n">${feita ? tnxIcone('ok', 's') : licao.idx + 1}</span>
          <b>${zUiHtml(licao.titulo)}</b>
          <small>${zUiText(feita ? 'Concluída' : atual ? 'Próxima' : '')}</small>
        </button>`;
      }).join('')}
    </div></div>
  `;
}

function tnxMostrarEstudo(root, t) {
  const p = getTreinProgresso(t);
  const videos = getTreinVideos(t);
  const ativoId = getTreinVideoAtivoId(t, videos);
  const video = videos.find(item => item.id === ativoId) || videos[0] || null;
  const carregando = !!TREIN_VIDEO_LOADING[treinKey(t)];
  const tela = `estudo:${treinKey(t)}`;
  if (root.dataset.tela !== tela) {
    root.innerHTML = `
      <div data-tnx="topo"></div>
      <div class="tnx-estudo">
        <div class="tnx-col">
          <section class="tnx-painel"><div class="tnx-player" data-tnx="player"></div><div data-tnx="acoes"></div></section>
          <div data-tnx="videos"></div>
        </div>
        <section class="tnx-painel tnx-lado" data-tnx="lado"></section>
      </div>`;
    root.dataset.tela = tela;
    root.scrollTop = 0;
    tnxPlayerAtual = '';
  }
  const parte = nome => root.querySelector(`[data-tnx="${nome}"]`);
  parte('topo').innerHTML = tnxTopoEstudo(t, p);
  parte('acoes').innerHTML = tnxAcoes(t, p, video);
  parte('videos').innerHTML = tnxPlaylist(t, videos, video);
  parte('lado').innerHTML = tnxLado(t, p);

  // O player só é trocado quando o vídeo muda: marcar uma aula não pode reiniciar o que está tocando.
  const src = video ? getTreinVideoSrc(video) : '';
  const chave = video ? `${video.id}|${src.length}|${src.slice(0, 120)}` : `vazio:${carregando}:${role}`;
  if (chave !== tnxPlayerAtual) {
    parte('player').innerHTML = tnxPlayer(t, video, carregando);
    parte('player').classList.toggle('sem', !video);
    tnxPlayerAtual = chave;
  }
}

function renderTrein() {
  const root = document.getElementById('trein-content');
  if (!root) return;
  if (!TREIN_PROGRESSO || typeof TREIN_PROGRESSO !== 'object' || Array.isArray(TREIN_PROGRESSO)) carregarTreinProgressoLS();
  const cats = garantirCategoriaTreinAtiva();
  const selecionado = treinSelKey ? TREIN.find(t => treinKey(t) === treinSelKey) || null : null;
  if (selecionado) {
    tnxPararPrevia();
    garantirTreinVideosCarregados(selecionado);
    tnxMostrarEstudo(root, selecionado);
    return;
  }

  tnxPararPrevia();
  const busca = document.activeElement && document.activeElement.id === 'tnx-busca' ? document.activeElement : null;
  const cursor = busca ? [busca.selectionStart, busca.selectionEnd] : null;
  const trocouDeTela = root.dataset.tela !== 'catalogo';
  root.innerHTML = tnxHtmlCatalogo(cats);
  root.dataset.tela = 'catalogo';
  tnxCarregarCapas(TREIN.slice());
  tnxPlayerAtual = '';
  if (trocouDeTela) root.scrollTop = 0;
  if (cursor) {
    const campo = document.getElementById('tnx-busca');
    campo.focus({ preventScroll: true });
    campo.setSelectionRange(cursor[0], cursor[1]);
  }
}
