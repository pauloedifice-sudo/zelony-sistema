// TREINAMENTOS - parte 5/5: sincronizacao de videos, categorias, cadastro e registro do módulo
async function sincronizarTreinVideos(t, videosModal){
  const chave = treinKey(t);
  const finais = await Promise.all((videosModal || []).map((video, idx) => normalizarTreinVideoCompartilhado(video, idx, chave)));
  const compartilhados = finais.map(video => ({
    id: video.id,
    provider: video.provider || 'local',
    nome: video.nome,
    mime: video.mime,
    size: video.size,
    ordem: video.ordem || 0,
    dataUrl: video.dataUrl || '',
    youtubeUrl: video.youtubeUrl || '',
    youtubeVideoId: video.youtubeVideoId || '',
    embedUrl: video.embedUrl || '',
    thumbnail: video.thumbnail || ''
  }));

  t.videos = compartilhados;

  try{
    const db = await abrirTreinVideoDB();
    const atuais = await listarTreinVideosDB(chave);
    const finaisLocais = finais.filter(video => !isTreinVideoYoutube(video));
    const manterIds = new Set(finaisLocais.map(v => v.id));
    const removerIds = atuais.filter(v => !manterIds.has(v.id)).map(v => v.id);

    await new Promise((resolve, reject) => {
      const tx = db.transaction(TREIN_VIDEO_STORE, 'readwrite');
      const store = tx.objectStore(TREIN_VIDEO_STORE);
      removerIds.forEach(id => store.delete(id));
      finaisLocais.forEach(video => store.put({
        id: video.id,
        trainingKey: chave,
        nome: video.nome,
        mime: video.mime,
        size: video.size,
        ordem: video.ordem || 0,
        blob: video.blob
      }));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Falha ao salvar os videos do treinamento.'));
    });
  }catch(e){
    console.warn('Falha ao sincronizar os videos localmente:', e.message);
  }

  setTreinVideosCache(chave, compartilhados.map(v => ({ ...v })));
  return compartilhados;
}

function renderMtVideos(){
  const el = document.getElementById('mt-videos-list');
  if(!el) return;
  if(mtVideosLoading){
    el.innerHTML = `<div class="trein-video-empty">${zUiText('Carregando vídeos do treinamento...')}</div>`;
    return;
  }
  if(!mtVideos.length){
    el.innerHTML = `<div class="trein-video-empty">${zUiText('Nenhum vídeo anexado ainda.')}</div>`;
    return;
  }
  el.innerHTML = mtVideos.map((video, idx) => {
    const detalhe = isTreinVideoYoutube(video)
      ? zUiText('YouTube - link incorporado')
      : [zUiText(video.mime || 'video'), fmtTamanho(video.size || 0)].filter(Boolean).join(' - ');
    return `<div class="trein-video-item">
      <div class="trein-video-item-icon">${zUiText(isTreinVideoYoutube(video) ? 'YT' : 'TV')}</div>
      <div class="trein-video-item-main">
        <strong>${zUiHtml(video.nome)}</strong>
        <small>${detalhe}</small>
      </div>
      <span class="trein-video-item-badge ${video.id ? 'saved' : 'new'}">${zUiText(video.id ? 'Salvo' : 'Novo')}</span>
      <button type="button" class="btn-c trein-video-remove" onclick="removerMtVideo(${idx}, event)">${zUiText('Remover')}</button>
    </div>`;
  }).join('');
}

function handleTreinVideoUpload(input){
  const arquivos = Array.from(input.files || []);
  if(!arquivos.length) return;
  const validos = [];
  arquivos.forEach(file => {
    if(!(file.type || '').startsWith('video/')){
      showToast(zUiText('⚠️'), zUiText(`"${file.name}" não é um arquivo de vídeo válido.`));
      return;
    }
    if(file.size > TREIN_VIDEO_MAX_MB * 1024 * 1024){
      showToast(zUiText('⚠️'), zUiText(`"${file.name}" ultrapassa ${TREIN_VIDEO_MAX_MB}MB.`));
      return;
    }
    validos.push({
      nome: file.name,
      mime: file.type,
      size: file.size,
      blob: file
    });
  });
  if(validos.length){
    mtVideos = [...mtVideos, ...validos];
    renderMtVideos();
    showToast(zUiText('✅'), zUiText(`${validos.length} vídeo${validos.length>1?'s':''} adicionado${validos.length>1?'s':''} ao treinamento.`));
  }
  input.value = '';
}

function adicionarMtVideoYoutube(){
  const nomeInput = document.getElementById('mt-video-nome');
  const urlInput = document.getElementById('mt-video-youtube-url');
  const nome = String(nomeInput && nomeInput.value || '').trim();
  const url = String(urlInput && urlInput.value || '').trim();

  if(!url){
    if(urlInput) urlInput.focus();
    showToast(zUiText('⚠️'), zUiText('Cole o link do vídeo no YouTube.'));
    return;
  }

  const youtubeVideoId = extrairTreinYoutubeVideoId(url);
  if(!youtubeVideoId){
    if(urlInput) urlInput.focus();
    showToast(zUiText('⚠️'), zUiText('Informe um link válido do YouTube.'));
    return;
  }

  const jaExiste = mtVideos.some(video => getTreinVideoYoutubeId(video) === youtubeVideoId);
  if(jaExiste){
    showToast(zUiText('⚠️'), zUiText('Esse vídeo do YouTube já foi adicionado ao treinamento.'));
    return;
  }

  mtVideos = [...mtVideos, {
    nome: nome || `Vídeo ${mtVideos.length + 1}`,
    provider: 'youtube',
    mime: 'video/youtube',
    size: 0,
    youtubeUrl: `https://youtu.be/${youtubeVideoId}`,
    youtubeVideoId,
    embedUrl: `https://www.youtube-nocookie.com/embed/${youtubeVideoId}`,
    thumbnail: `https://img.youtube.com/vi/${youtubeVideoId}/hqdefault.jpg`
  }];

  limparCamposMtVideoYoutube();
  renderMtVideos();
  showToast(zUiText('✅'), zUiText('Vídeo do YouTube adicionado ao treinamento.'));
}

function iniciarTreinamento(token){
  const t = getTreinPorToken(token);
  if(!t) return;
  if(isTreinBloqueado(t)){
    showToast(zUiText('⚠️'), zUiText('Conclua o pré-requisito antes de iniciar esta trilha.'));
    return;
  }
  const bruto = getTreinProgressoBruto(t);
  if(!bruto) setTreinProgresso(t, criarTreinProgressoInicial(t));
  treinSelKey = treinKey(t);
  zSetState('state.ui.treinSelecionado', treinSelKey);
  renderTrein();
  showToast(zUiText('✅'), zUiText('Treinamento iniciado. Você já pode avancar pelas aulas.'));
}

function toggleAulaTrein(token, idx){
  const t = getTreinPorToken(token);
  if(!t) return;
  if(isTreinBloqueado(t)){
    showToast(zUiText('⚠️'), zUiText('Conclua o pré-requisito antes de marcar aulas nesta trilha.'));
    return;
  }
  const bruto = getTreinProgressoBruto(t) || criarTreinProgressoInicial(t);
  const aulas = Array.isArray(bruto.aulas) ? [...bruto.aulas] : [];
  const pos = aulas.indexOf(idx);
  if(pos >= 0) aulas.splice(pos, 1);
  else aulas.push(idx);
  aulas.sort((a,b) => a - b);
  const total = getTreinLicoes(t).length;
  const concluido = aulas.length >= total;

  setTreinProgresso(t, {
    aulas,
    iniciadaEm: bruto.iniciadaEm || new Date().toISOString(),
    concluidaEm: concluido ? new Date().toISOString() : null,
    atualizadaEm: new Date().toISOString(),
    certificadoEm: concluido ? (bruto.certificadoEm || null) : null
  });

  treinSelKey = treinKey(t);
  zSetState('state.ui.treinSelecionado', treinSelKey);
  renderTrein();

  if(concluido){
    showToast(zUiText('✅'), zUiText('Treinamento concluído com sucesso!'));
  }
}

function marcarProximaAulaTrein(token){
  const t = getTreinPorToken(token);
  if(!t) return;
  if(isTreinBloqueado(t)){
    showToast(zUiText('⚠️'), zUiText('Conclua o pré-requisito antes de continuar esta trilha.'));
    return;
  }
  const progresso = getTreinProgresso(t);
  if(!progresso.proxima){
    showToast(zUiText('✅'), zUiText('Este treinamento já está concluído.'));
    return;
  }
  toggleAulaTrein(token, progresso.proxima.idx);
}

function emitirCertificadoTrein(token){
  const t = getTreinPorToken(token);
  if(!t) return;
  const progresso = getTreinProgresso(t);
  if(progresso.certificadoEm){
    showToast(zUiText('✅'), zUiText('Este certificado já foi registrado.'));
    return;
  }
  if(progresso.concluidas < progresso.total){
    showToast(zUiText('⚠️'), zUiText('Conclua todas as aulas antes de emitir o certificado.'));
    return;
  }
  setTreinProgresso(t, {
    certificadoEm: new Date().toISOString(),
    atualizadaEm: new Date().toISOString()
  });
  treinSelKey = treinKey(t);
  zSetState('state.ui.treinSelecionado', treinSelKey);
  renderTrein();
  showToast(zUiText('✅'), zUiText('Certificado registrado com sucesso.'));
}

async function salvarTrein(){
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. Os treinamentos estão em modo consulta.'})) return;
  const titulo = document.getElementById('mt-titulo').value.trim();
  const aulas = parseInt(document.getElementById('mt-aulas').value, 10);
  const dur = document.getElementById('mt-dur').value.trim();
  const prog = parseInt(document.getElementById('mt-prog').value, 10) || 0;
  const btn = document.getElementById('mt-save-btn');
  const textoOriginal = btn.textContent;

  if(!titulo){
    document.getElementById('mt-titulo').focus();
    showToast(zUiText('⚠️'), zUiText('Informe o título do treinamento.'));
    return;
  }
  if(!aulas || aulas < 1){
    document.getElementById('mt-aulas').focus();
    showToast(zUiText('⚠️'), zUiText('Informe o número de aulas.'));
    return;
  }
  if(!dur){
    document.getElementById('mt-dur').focus();
    showToast(zUiText('⚠️'), zUiText('Informe a duração.'));
    return;
  }

  btn.disabled = true;
  btn.textContent = zUiText('Salvando treinamento...');

  const prevEdit = editIdx >= 0 ? { ...TREIN[editIdx] } : null;
  const metaPayload = lerMtRegras();
  let novoRef = null;

  try{
    if(editIdx >= 0){
      TREIN[editIdx] = {
        ...TREIN[editIdx],
        titulo,
        aulas,
        dur,
        thumb: emojiSel,
        bg: TREIN[editIdx].bg || CAT_BG_T[normalizarCatTrein(TREIN[editIdx].cat)],
        prog
      };
      await dbSalvarTrein(TREIN[editIdx], editIdx);
      novoRef = TREIN[editIdx];
      showToast(zUiText('✅'), zUiText(`"${titulo}" atualizado com sucesso!`));
    }else{
      novoRef = {
        titulo,
        cat: lerMtCategoria(),
        aulas,
        dur,
        thumb: emojiSel,
        bg: CAT_BG_T[lerMtCategoria()],
        prog
      };
      TREIN.push(novoRef);
      try{
        await dbSalvarTrein(novoRef, -1);
      }catch(e){
        TREIN = TREIN.filter(t => t !== novoRef);
        throw e;
      }
      showToast(zUiText('✅'), zUiText(`"${titulo}" adicionado com sucesso!`));
    }

    const chaveAnterior = prevEdit ? getTreinMetaKey(prevEdit) : '';
    const chaveAtual = getTreinMetaKey(novoRef);
    if(chaveAnterior && chaveAnterior !== chaveAtual) limparTreinMeta(prevEdit);
    setTreinMeta(novoRef, metaPayload);
    await dbSalvarTrein(novoRef, editIdx >= 0 ? editIdx : TREIN.indexOf(novoRef));

    try{
      await sincronizarTreinVideos(novoRef, mtVideos);
      await dbSalvarTrein(novoRef, editIdx >= 0 ? editIdx : TREIN.indexOf(novoRef));
    }catch(e){
      console.error('Erro ao salvar videos do treinamento:', e);
      showToast(
        zUiText('⚠️'),
        zUiText(
          treinVideosCompartilhadosNoBanco()
            ? 'Treinamento salvo, mas os vídeos não puderam ser gravados neste navegador.'
            : 'Treinamento salvo, mas os vídeos ficaram apenas neste navegador porque o banco ainda não suporta vídeos compartilhados.'
        )
      );
    }

    zSetState('state.data.treinamentos', TREIN);
    salvarLS();
    treinSelKey = treinKey(novoRef);
    zSetState('state.ui.treinSelecionado', treinSelKey);
    fecharMT();
    renderTrein();
  }catch(e){
    console.error('Erro ao salvar treinamento:', e);
    if(editIdx >= 0 && prevEdit) TREIN[editIdx] = prevEdit;
    showToast(zUiText('❌'), zUiText('Não foi possível salvar o treinamento.'));
  }finally{
    btn.disabled = false;
    btn.textContent = textoOriginal;
  }
}

async function excluirTrein(idx){
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. Os treinamentos estão em modo consulta.'})) return;
  if(role!=='dir' && role!=='dono'){
    showToast(zUiText('⚠️'), zUiText('Apenas Dono ou Diretor podem excluir treinamentos.'));
    return;
  }
  const t = TREIN[idx];
  if(!t) return;
  const confirmar = window.confirm(zUiText(`Excluir o treinamento "${t.titulo}"? Essa ação não pode ser desfeita.`));
  if(!confirmar) return;

  try{
    await dbExcluirTrein(t);
    await limparTreinVideosTreinamento(t);
    limparTreinProgressoGlobal(t);

    const chaveRemovida = treinKey(t);
    limparTreinMeta(t);
    limparDependenciasTrein(chaveRemovida);
    TREIN.splice(idx, 1);
    zSetState('state.data.treinamentos', TREIN);
    salvarLS();

    if(treinSelKey === chaveRemovida){
      treinSelKey = '';
      zSetState('state.ui.treinSelecionado', treinSelKey);
    }

    renderTrein();
    showToast(zUiText('✅'), zUiText('Treinamento excluído com sucesso.'));
  }catch(e){
    console.error('Erro ao excluir treinamento:', e);
    showToast(zUiText('❌'), zUiText('Não foi possível excluir o treinamento.'));
  }
}

function getCategoriasTreinHierarquia(roleAtual = role){
  return TREIN_CATS_CATALOGO.filter(cat => cat !== TREIN_CAT_ALL);
}

function getCategoriasTreinVisiveis(){
  return [...TREIN_CATS_CATALOGO];
}

function garantirCategoriaTreinAtiva(){
  const cats = getCategoriasTreinVisiveis();
  const atual = tcatAtivo === TREIN_CAT_ALL ? TREIN_CAT_ALL : normalizarCatTrein(tcatAtivo);
  if(!cats.includes(atual)){
    tcatAtivo = TREIN_CAT_ALL;
    zSetState('state.ui.tcatAtivo', tcatAtivo);
  }
  return cats;
}

function getListaTreinBase(){
  if(tcatAtivo === TREIN_CAT_ALL) return [...TREIN];
  return getListaTreinPorCategorias(tcatAtivo);
}

async function abrirModalTrein(){
  if(role!=='dir'){
    showToast(zUiText('⚠️'), zUiText('Apenas o Diretor pode adicionar treinamentos.'));
    return;
  }
  editIdx = -1;
  resetMtVideos();
  document.getElementById('mt-titulo').value = '';
  document.getElementById('mt-aulas').value = '';
  document.getElementById('mt-dur').value = '';
  document.getElementById('mt-prog').value = 0;
  document.getElementById('mt-cat').value = tcatAtivo === TREIN_CAT_ALL ? 'Corretor' : normalizarCatTrein(tcatAtivo);
  document.getElementById('mt-cat').disabled = false;
  document.getElementById('mt-modal-title').textContent = zUiText('Novo Treinamento');
  document.getElementById('mt-save-btn').textContent = zUiText('Adicionar treinamento');
  document.getElementById('mt-videos-input').value = '';
  limparCamposMtVideoYoutube();
  document.getElementById('mt-required').checked = false;
  emojiSel = '🏠';
  atualizarProgT();
  document.getElementById('emoji-grid').innerHTML = EMOJIS_T.map(e => `<div class="em ${e===emojiSel?'sel':''}" onclick="selEmoji('${e}',this)">${zUiText(e)}</div>`).join('');
  atualizarMtRegras();
  renderMtVideos();
  document.getElementById('mtrein').classList.add('show');
  setTimeout(() => document.getElementById('mt-titulo').focus(), 100);
}

function setTcat(c){
  const cats = getCategoriasTreinVisiveis();
  const categoria = c === TREIN_CAT_ALL ? TREIN_CAT_ALL : normalizarCatTrein(c);
  if(!cats.includes(categoria)) return;
  tcatAtivo = categoria;
  treinSelKey = '';
  zSetState('state.ui.tcatAtivo', tcatAtivo);
  zSetState('state.ui.treinSelecionado', treinSelKey);
  renderTrein();
}

carregarTreinProgressoLS();
carregarTreinMetaLS();

zRegisterModule('treinamentos', {
  renderTrein,
  setTcat,
  setTBusca,
  setTStatus,
  selecionarTrein,
  selecionarTreinVideo,
  iniciarTreinamento,
  marcarProximaAulaTrein,
  toggleAulaTrein,
  reiniciarTreinamento,
  emitirCertificadoTrein,
  irParaTreinamento,
  abrirModalTrein,
  editarTrein,
  excluirTrein,
  fecharMT,
  handleTreinVideoUpload,
  adicionarMtVideoYoutube,
  removerMtVideo,
  salvarTrein,
  renderProc,
  showProc
});
