// DOCUMENTOS
// Biblioteca de PDFs para consulta e download da equipe

let dBusca = '';
let dCategoria = 'todos';
let dEditToken = '';
let dViewToken = '';
let dViewBlobUrl = '';
let dFileObj = null;
let dFileDataUrl = '';
let dFileMeta = null;

const DOCUMENTO_ROLES_GESTAO = ['dono','dir','fin','rh'];
const DOCUMENTO_MAX_SIZE = 12 * 1024 * 1024;

zSetState('state.ui.documentosBusca', dBusca);
zSetState('state.ui.documentosCategoria', dCategoria);

function docsNorm(value){
  return zUiText(String(value || ''))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function escHtml(value){
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// encodeURIComponent não troca o apóstrofo, que quebraria o onclick.
function docsTokenSeguro(value){
  return encodeURIComponent(value).replace(/'/g, '%27');
}

function documentoLocalKey(doc){
  if(!doc) return '';
  return [
    docsNorm(doc.titulo),
    docsNorm(doc.categoria),
    docsNorm(doc.arquivoNome)
  ].join('::');
}

function documentoToken(doc){
  if(!doc) return '';
  if(doc.id != null && String(doc.id) !== '') return `id:${doc.id}`;
  return `local:${docsTokenSeguro(documentoLocalKey(doc))}`;
}

function getDocumentoPorToken(token){
  if(!token) return null;
  if(token.startsWith('id:')){
    const idTxt = token.slice(3);
    return DOCUMENTOS.find(doc => String(doc.id) === idTxt) || null;
  }
  if(token.startsWith('local:')){
    const key = decodeURIComponent(token.slice(6));
    return DOCUMENTOS.find(doc => documentoLocalKey(doc) === key) || null;
  }
  return null;
}

function documentoSorter(a, b){
  if(typeof ordenarDocumentos === 'function') return ordenarDocumentos(a, b);
  const dataA = Date.parse(a && a.atualizadoEm || '') || 0;
  const dataB = Date.parse(b && b.atualizadoEm || '') || 0;
  if(dataA !== dataB) return dataB - dataA;
  return String(a && a.titulo || '').localeCompare(String(b && b.titulo || ''), 'pt-BR');
}

function podeGerirDocumentos(){
  return DOCUMENTO_ROLES_GESTAO.includes(role);
}

function getPerfilNomeDocumento(codigo){
  return String((RD[codigo] && RD[codigo].role) || codigo).replace('Capitao', 'Capitão');
}

function getDocumentoPerfisSelecionaveis(){
  // RD[codigo].nome e o primeiro nome da pessoa (usado no avatar), nao o
  // perfil — o rotulo do checkbox precisa do perfil (RD[codigo].role).
  return Object.keys(RD).map(codigo => ({ codigo, nome: getPerfilNomeDocumento(codigo) }));
}

function getDocumentoPerfisLabel(perfisPermitidos){
  const lista = Array.isArray(perfisPermitidos) ? perfisPermitidos : [];
  if(!lista.length) return zUiText('Todos os perfis');
  return lista.map(getPerfilNomeDocumento).join(', ');
}

function documentoVisivelParaPerfilAtual(doc){
  const lista = Array.isArray(doc && doc.perfisPermitidos) ? doc.perfisPermitidos : [];
  if(!lista.length) return true;
  return lista.includes(role);
}

function fmtDocumentoData(value){
  if(!value) return zUiText('Sem data');
  const data = new Date(value);
  if(Number.isNaN(data.getTime())) return zUiText('Sem data');
  return data.toLocaleDateString('pt-BR');
}

function getCategoriasDocumentos(){
  const categorias = new Set();
  getDocumentosBase().forEach(doc => {
    const categoria = String(doc && doc.categoria || '').trim();
    if(categoria) categorias.add(categoria);
  });
  return ['todos', ...Array.from(categorias).sort((a,b)=>a.localeCompare(b, 'pt-BR'))];
}

function getDocumentosBase(){
  return DOCUMENTOS
    .filter(doc => doc && doc.publicado !== false)
    .filter(doc => podeGerirDocumentos() || documentoVisivelParaPerfilAtual(doc))
    .slice()
    .sort(documentoSorter);
}

function getDocumentosVisiveis(){
  const busca = docsNorm(dBusca);
  const categoria = docsNorm(dCategoria);
  return getDocumentosBase().filter(doc => {
    if(categoria !== 'todos' && docsNorm(doc.categoria) !== categoria) return false;
    if(!busca) return true;
    const alvo = [
      doc.titulo,
      doc.categoria,
      doc.descricao,
      doc.arquivoNome,
      doc.criadoPor
    ].map(docsNorm).join(' ');
    return alvo.includes(busca);
  });
}

function persistirDocumentosUI(){
  zSetState('state.data.documentos', DOCUMENTOS);
  zSetState('state.ui.documentosBusca', dBusca);
  zSetState('state.ui.documentosCategoria', dCategoria);
  salvarLS();
}

function renderDocumentos(){
  const wrap = document.getElementById('documentos-content');
  if(!wrap) return;

  const categorias = getCategoriasDocumentos();
  if(!categorias.some(cat => docsNorm(cat) === docsNorm(dCategoria))){
    dCategoria = 'todos';
    zSetState('state.ui.documentosCategoria', dCategoria);
  }

  const busca = document.activeElement && document.activeElement.id === 'docs-busca' ? document.activeElement : null;
  const cursor = busca ? [busca.selectionStart, busca.selectionEnd] : null;
  wrap.innerHTML = dcxHtml(getDocumentosBase(), getDocumentosVisiveis(), categorias);
  if(cursor){
    const campo = document.getElementById('docs-busca');
    campo.focus({ preventScroll: true });
    campo.setSelectionRange(cursor[0], cursor[1]);
  }
}

function setDBusca(value){
  dBusca = String(value || '');
  zSetState('state.ui.documentosBusca', dBusca);
  renderDocumentos();
}

function setDCategoria(value){
  dCategoria = value || 'todos';
  zSetState('state.ui.documentosCategoria', dCategoria);
  renderDocumentos();
}

function limparFiltrosDocumentos(){
  dBusca = '';
  dCategoria = 'todos';
  zSetState('state.ui.documentosBusca', dBusca);
  zSetState('state.ui.documentosCategoria', dCategoria);
  renderDocumentos();
}

function preencherModalDocumento(doc){
  document.getElementById('md-title').textContent = zUiText(doc ? 'Editar documento' : 'Novo documento');
  document.getElementById('md-titulo').value = doc ? (doc.titulo || '') : '';
  document.getElementById('md-categoria').value = doc ? (doc.categoria || '') : '';
  document.getElementById('md-descricao').value = doc ? (doc.descricao || '') : '';
  document.getElementById('md-categorias').innerHTML = getCategoriasDocumentos().slice(1).map(cat => `<option value="${escHtml(cat)}"></option>`).join('');
  renderPerfisCheckboxesDocumento(doc ? (doc.perfisPermitidos || []) : []);
  dFileObj = null;
  dFileDataUrl = doc ? (doc.dataUrl || '') : '';
  dFileMeta = doc ? {
    name: doc.arquivoNome || 'arquivo.pdf',
    size: parseInt(doc.size, 10) || 0,
    type: doc.mime || 'application/pdf'
  } : null;
  document.getElementById('md-arquivo').value = '';
  renderResumoArquivoDocumento();
}

function renderPerfisCheckboxesDocumento(selecionados = []){
  const wrap = document.getElementById('md-perfis-wrap');
  if(!wrap) return;
  const marcados = new Set(Array.isArray(selecionados) ? selecionados : []);
  wrap.innerHTML = getDocumentoPerfisSelecionaveis().map(perfil => `
    <label class="md-perfil-chip">
      <input type="checkbox" value="${escHtml(perfil.codigo)}" ${marcados.has(perfil.codigo) ? 'checked' : ''}>
      <span>${escHtml(perfil.nome)}</span>
    </label>
  `).join('');
}

function lerPerfisSelecionadosDocumento(){
  const wrap = document.getElementById('md-perfis-wrap');
  if(!wrap) return [];
  return Array.from(wrap.querySelectorAll('input[type="checkbox"]:checked')).map(input => input.value);
}

function abrirModalDocumento(token = ''){
  if(!podeGerirDocumentos()){
    showToast(zUiText('⚠️'), zUiText('Seu perfil não tem permissão para gerenciar documentos.'));
    return;
  }
  const doc = token ? getDocumentoPorToken(token) : null;
  dEditToken = doc ? documentoToken(doc) : '';
  preencherModalDocumento(doc);
  document.getElementById('m-doc').classList.add('show');
  setTimeout(()=>{
    const campo = document.getElementById('md-titulo');
    if(campo) campo.focus();
  },60);
}

function fecharModalDocumento(){
  document.getElementById('m-doc').classList.remove('show');
  dEditToken = '';
  dFileObj = null;
  dFileDataUrl = '';
  dFileMeta = null;
  toggleSalvarDocumento(false);
}

function handleBackdropDocumento(event){
  if(event.target === document.getElementById('m-doc')) fecharModalDocumento();
}

function renderResumoArquivoDocumento(){
  const drop = document.getElementById('md-file-drop');
  const nome = document.getElementById('md-file-nome');
  const info = document.getElementById('md-file-info');
  if(!drop || !nome || !info) return;

  drop.classList.toggle('has-file', !!dFileMeta);
  nome.textContent = dFileMeta ? dFileMeta.name : zUiText('Escolher o PDF');
  info.textContent = dFileMeta
    ? [dcxTamanho(dFileMeta.size), zUiText('Clique para trocar o arquivo')].filter(Boolean).join(' · ')
    : zUiText('Clique para escolher um arquivo de até 12 MB');
}

function toggleSalvarDocumento(loading){
  const btn = document.getElementById('md-save-btn');
  if(!btn) return;
  btn.disabled = !!loading;
  btn.textContent = loading ? zUiText('Salvando...') : zUiText('Salvar documento');
  btn.style.opacity = loading ? '0.8' : '1';
  btn.style.cursor = loading ? 'wait' : 'pointer';
}

function lerArquivoComoDataUrl(file){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('file-read-error'));
    reader.readAsDataURL(file);
  });
}

function dataUrlToBlob(dataUrl, mimeFallback='application/pdf'){
  if(!dataUrl || typeof dataUrl !== 'string') return null;
  const partes = dataUrl.split(',');
  if(partes.length < 2) return null;
  const meta = partes[0] || '';
  const mimeMatch = meta.match(/data:([^;]+);base64/i);
  const mime = mimeMatch ? mimeMatch[1] : mimeFallback;
  const bin = atob(partes[1]);
  const bytes = new Uint8Array(bin.length);
  for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

function blobToNamedFile(blob, fileName='documento.pdf', mimeFallback='application/pdf'){
  if(!blob) return null;
  try{
    return new File([blob], fileName, { type: blob.type || mimeFallback });
  }catch(e){
    blob.name = fileName;
    return blob;
  }
}

async function obterBlobDocumento(doc){
  if(!doc) return null;
  return await dbBaixarDocumentoArquivo(doc);
}

function liberarBlobViewerDocumento(){
  if(dViewBlobUrl){
    URL.revokeObjectURL(dViewBlobUrl);
    dViewBlobUrl = '';
  }
}

async function onDocumentoFileChange(event){
  const input = event && event.target;
  const file = input && input.files && input.files[0];
  if(!file) return;

  const isPdf = /pdf/i.test(file.type || '') || /\.pdf$/i.test(file.name || '');
  if(!isPdf){
    if(input) input.value = '';
    showToast(zUiText('⚠️'), zUiText('Selecione apenas arquivos em PDF.'));
    return;
  }

  if(file.size > DOCUMENTO_MAX_SIZE){
    if(input) input.value = '';
    showToast(zUiText('⚠️'), zUiText('O PDF ultrapassa o limite de 12 MB para este módulo.'));
    return;
  }

  try{
    dFileObj = file;
    dFileDataUrl = await lerArquivoComoDataUrl(file);
    dFileMeta = {
      name: file.name,
      size: file.size,
      type: file.type || 'application/pdf'
    };
    renderResumoArquivoDocumento();
    showToast(zUiText('✅'), zUiText('PDF carregado com sucesso.'));
  }catch(e){
    console.error('Erro ao ler PDF:', e);
    dFileObj = null;
    dFileDataUrl = '';
    dFileMeta = null;
    renderResumoArquivoDocumento();
    showToast(zUiText('❌'), zUiText('Não foi possível carregar o PDF selecionado.'));
  }
}

async function salvarDocumento(){
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. Os documentos estão em modo consulta.'})) return;
  if(!podeGerirDocumentos()){
    showToast(zUiText('⚠️'), zUiText('Seu perfil não tem permissão para gerenciar documentos.'));
    return;
  }

  const titulo = document.getElementById('md-titulo').value.trim();
  const categoria = document.getElementById('md-categoria').value.trim() || 'Geral';
  const descricao = document.getElementById('md-descricao').value.trim();
  const atual = dEditToken ? getDocumentoPorToken(dEditToken) : null;
  const arquivoAtual = atual ? {
    dataUrl: atual.dataUrl || '',
    arquivoNome: atual.arquivoNome || '',
    mime: atual.mime || 'application/pdf',
    size: parseInt(atual.size, 10) || 0,
    storageBucket: atual.storageBucket || '',
    storagePath: atual.storagePath || ''
  } : null;
  const precisaArquivo = !!dFileDataUrl || !!(arquivoAtual && (arquivoAtual.dataUrl || arquivoAtual.storagePath));
  const fileFoiAlterado = !!dFileObj;
  const precisaMigrarStorage = !fileFoiAlterado && !!(atual && !atual.storagePath && atual.dataUrl);

  if(!titulo){
    showToast(zUiText('⚠️'), zUiText('Informe o título do documento.'));
    document.getElementById('md-titulo').focus();
    return;
  }

  if(!categoria){
    showToast(zUiText('⚠️'), zUiText('Informe a categoria do documento.'));
    document.getElementById('md-categoria').focus();
    return;
  }

  if(!precisaArquivo){
    showToast(zUiText('⚠️'), zUiText('Selecione um arquivo PDF antes de salvar.'));
    return;
  }

  toggleSalvarDocumento(true);

  const destino = atual || {};
  const eraNovo = !atual;
  const dataUrlFallback = dFileDataUrl || (arquivoAtual ? arquivoAtual.dataUrl : '');
  let uploadRealizado = false;
  let storageNovo = null;
  let storageAntigoParaExcluir = null;
  let arquivoUpload = null;

  if(eraNovo) DOCUMENTOS.push(destino);

  Object.assign(destino, {
    titulo,
    categoria,
    descricao,
    arquivoNome: dFileMeta ? dFileMeta.name : (arquivoAtual ? arquivoAtual.arquivoNome : `${titulo}.pdf`),
    mime: dFileMeta ? dFileMeta.type : (arquivoAtual ? arquivoAtual.mime : 'application/pdf'),
    size: dFileMeta ? dFileMeta.size : (arquivoAtual ? arquivoAtual.size : 0),
    dataUrl: dataUrlFallback,
    storageBucket: arquivoAtual ? arquivoAtual.storageBucket : '',
    storagePath: arquivoAtual ? arquivoAtual.storagePath : '',
    criadoPor: atual && atual.criadoPor ? atual.criadoPor : (usuarioLogado && usuarioLogado.nome ? usuarioLogado.nome : 'Sistema'),
    atualizadoEm: new Date().toISOString(),
    publicado: true,
    perfisPermitidos: lerPerfisSelecionadosDocumento()
  });

  if(fileFoiAlterado){
    arquivoUpload = dFileObj;
  }else if(precisaMigrarStorage){
    const blobLegacy = dataUrlToBlob(atual.dataUrl, atual.mime || 'application/pdf');
    arquivoUpload = blobToNamedFile(blobLegacy, atual.arquivoNome || `${titulo}.pdf`, atual.mime || 'application/pdf');
  }

  if(arquivoUpload){
    try{
      storageNovo = await dbUploadDocumentoArquivo(arquivoUpload);
      uploadRealizado = true;
      if(destino.storageBucket && destino.storagePath && (destino.storageBucket !== storageNovo.bucket || destino.storagePath !== storageNovo.path)){
        storageAntigoParaExcluir = {
          storageBucket: destino.storageBucket,
          storagePath: destino.storagePath
        };
      }
      destino.storageBucket = storageNovo.bucket;
      destino.storagePath = storageNovo.path;
      destino.dataUrl = '';
    }catch(e){
      console.warn('Falha ao enviar PDF para o Supabase Storage:', e);
      destino.storageBucket = '';
      destino.storagePath = '';
      DOCUMENTOS.sort(documentoSorter);
      persistirDocumentosUI();
      toggleSalvarDocumento(false);
      fecharModalDocumento();
      renderDocumentos();
      showToast(zUiText('⚠️'), zUiText('Não foi possível enviar o PDF. O documento ficou salvo só neste navegador.'));
      return;
    }
  }

  DOCUMENTOS.sort(documentoSorter);
  persistirDocumentosUI();

  let toastIcon = zUiText('✅');
  let toastMsg = zUiText(eraNovo ? 'Documento cadastrado com sucesso.' : 'Documento atualizado com sucesso.');

  try{
    await dbSalvarDocumento(destino, atual && atual.id ? atual.id : null);
    if(destino.storagePath) destino.dataUrl = '';
    persistirDocumentosUI();
    if(storageAntigoParaExcluir){
      dbExcluirDocumentoArquivo(storageAntigoParaExcluir).catch(err=>console.warn('Falha ao excluir PDF antigo do Storage:', err));
    }
  }catch(e){
    console.warn('Falha ao sincronizar documento com Supabase:', e);
    if(uploadRealizado && storageNovo){
      dbExcluirDocumentoArquivo(storageNovo.bucket, storageNovo.path).catch(err=>console.warn('Falha ao limpar upload orfao do Storage:', err));
      destino.storageBucket = arquivoAtual ? arquivoAtual.storageBucket : '';
      destino.storagePath = arquivoAtual ? arquivoAtual.storagePath : '';
      destino.dataUrl = dataUrlFallback;
    }
    toastIcon = zUiText('⚠️');
    toastMsg = zUiText(eraNovo
      ? 'O documento ficou salvo só neste navegador e ainda não aparece para a equipe. Tente salvar de novo.'
      : 'A alteração ficou salva só neste navegador. Tente salvar de novo.');
    persistirDocumentosUI();
  }

  toggleSalvarDocumento(false);
  fecharModalDocumento();
  renderDocumentos();
  showToast(toastIcon, toastMsg);
}

async function excluirDocumento(token){
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. Os documentos estão em modo consulta.'})) return;
  if(!podeGerirDocumentos()){
    showToast(zUiText('⚠️'), zUiText('Seu perfil não tem permissão para excluir documentos.'));
    return;
  }

  const doc = getDocumentoPorToken(token);
  if(!doc) return;
  if(!confirm(zUiText(`Excluir o documento "${doc.titulo}"?`))) return;

  const idx = DOCUMENTOS.indexOf(doc);
  if(idx < 0) return;

  DOCUMENTOS.splice(idx, 1);
  persistirDocumentosUI();
  renderDocumentos();

  try{
    await dbExcluirDocumento(doc);
    if(doc.storageBucket && doc.storagePath){
      dbExcluirDocumentoArquivo(doc).catch(err=>console.warn('Falha ao excluir PDF do Storage:', err));
    }
    showToast(zUiText('✅'), zUiText('Documento excluído com sucesso.'));
  }catch(e){
    console.warn('Falha ao excluir documento do Supabase:', e);
    showToast(zUiText('⚠️'), zUiText('Documento removido localmente, mas não foi possível excluir do banco.'));
  }
}

function mostrarEstadoViewerDocumento(texto){
  const estado = document.getElementById('doc-view-estado');
  if(!estado) return;
  estado.textContent = zUiText(texto);
  estado.hidden = !texto;
}

async function visualizarDocumento(token){
  const doc = getDocumentoPorToken(token);
  if(!doc){
    showToast(zUiText('⚠️'), zUiText('Não foi possível localizar o PDF deste documento.'));
    return;
  }

  const frame = document.getElementById('doc-view-frame');
  const modal = document.getElementById('m-doc-view');
  const subtitulo = [doc.categoria || 'Geral', dcxTamanho(doc.size), `${zUiText('Atualizado em')} ${fmtDocumentoData(doc.atualizadoEm)}`].filter(Boolean).join(' · ');

  dViewToken = token;
  document.getElementById('doc-view-title').textContent = zUiText(doc.titulo || 'Documento');
  document.getElementById('doc-view-sub').textContent = subtitulo;
  if(frame) frame.src = 'about:blank';
  mostrarEstadoViewerDocumento('Carregando documento...');
  if(modal) modal.classList.add('show');

  try{
    const blob = await obterBlobDocumento(doc);
    if(dViewToken !== token) return;
    if(!blob) throw new Error('pdf-blob-empty');
    liberarBlobViewerDocumento();
    dViewBlobUrl = URL.createObjectURL(blob);
    if(frame) frame.src = `${dViewBlobUrl}#toolbar=1&navpanes=0&scrollbar=1`;
    mostrarEstadoViewerDocumento('');
  }catch(e){
    console.warn('Falha ao preparar preview do PDF:', e);
    if(dViewToken !== token) return;
    mostrarEstadoViewerDocumento('Não foi possível abrir este PDF. Tente baixar o arquivo.');
    if(frame) frame.src = 'about:blank';
    showToast(zUiText('⚠️'), zUiText('Não foi possível abrir este PDF para visualizacao.'));
  }
}

function fecharViewerDocumento(){
  document.getElementById('m-doc-view').classList.remove('show');
  document.getElementById('doc-view-frame').src = 'about:blank';
  liberarBlobViewerDocumento();
  dViewToken = '';
}

function handleBackdropViewerDocumento(event){
  if(event.target === document.getElementById('m-doc-view')) fecharViewerDocumento();
}

async function baixarDocumento(token){
  const doc = getDocumentoPorToken(token);
  if(!doc){
    showToast(zUiText('⚠️'), zUiText('Não foi possível localizar o PDF para download.'));
    return;
  }

  try{
    const blob = await obterBlobDocumento(doc);
    if(!blob) throw new Error('pdf-download-empty');
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = doc.arquivoNome || `${doc.titulo || 'documento'}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(()=>URL.revokeObjectURL(url), 1500);
  }catch(e){
    console.warn('Falha ao baixar documento:', e);
    showToast(zUiText('⚠️'), zUiText('Não foi possível baixar este PDF agora.'));
  }
}

async function baixarDocumentoAtual(){
  if(dViewToken) await baixarDocumento(dViewToken);
}

zRegisterModule('documentos', {
  renderDocumentos,
  abrirModalDocumento,
  fecharModalDocumento,
  salvarDocumento,
  excluirDocumento,
  visualizarDocumento,
  baixarDocumento
});
