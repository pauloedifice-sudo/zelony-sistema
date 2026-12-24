// TREINAMENTOS - parte 3/5: edição e fechamento do modal
async function editarTrein(idx){
  if(role!=='dir'){ showToast(zUiText('🔒'), zUiText('Apenas o Diretor pode editar treinamentos.')); return; }
  const t = TREIN[idx];
  editIdx = idx;
  resetMtVideos();
  document.getElementById('mt-titulo').value = t.titulo;
  document.getElementById('mt-aulas').value = t.aulas;
  document.getElementById('mt-dur').value = t.dur;
  document.getElementById('mt-prog').value = t.prog || 0;
  document.getElementById('mt-cat').value = normalizarCatTrein(t.cat);
  document.getElementById('mt-cat').disabled = true;
  document.getElementById('mt-modal-title').textContent = zUiText('Editar Treinamento');
  document.getElementById('mt-save-btn').textContent = zUiText('✓ Salvar alterações');
  document.getElementById('mt-videos-input').value = '';
  limparCamposMtVideoYoutube();
  emojiSel = t.thumb || '🏠';
  atualizarProgT();
  document.getElementById('emoji-grid').innerHTML = EMOJIS_T.map(e => `<div class="em ${e===emojiSel?'sel':''}" onclick="selEmoji('${e}',this)">${zUiText(e)}</div>`).join('');
  atualizarMtRegras(t);
  document.getElementById('mtrein').classList.add('show');
  renderMtVideos();
  carregarMtVideosTrein(t);
  setTimeout(() => document.getElementById('mt-titulo').focus(), 100);
}

function fecharMT(){
  document.getElementById('mtrein').classList.remove('show');
  editIdx = -1;
  document.getElementById('mt-videos-input').value = '';
  limparCamposMtVideoYoutube();
  resetMtVideos();
  renderMtVideos();
  zSetState('state.ui.editTreinIdx', editIdx);
}
