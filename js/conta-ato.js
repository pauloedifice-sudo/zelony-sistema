// CONTA DE ATO
// Extrato da conta separada onde caem os ATOs pagos pelos clientes.
// Nao conversa com o Financeiro: entradas e saidas daqui nao viram lancamentos
// de contas a pagar/receber. Saldo em conta = saldo inicial + entradas - saidas.
// Dados e comprovantes ficam fechados no servidor (Edge Function
// usuario-self-service); acesso para Dono, Financeiro e Diretor.

const CATO_PERFIS_PERMITIDOS=['dono','fin','dir'];
const CATO_TIPOS={
  saldo_inicial:{label:'Saldo inicial',sinal:1,classe:'saldo'},
  entrada:{label:'Entrada de ATO',sinal:1,classe:'entrada'},
  repasse:{label:'Repasse à construtora',sinal:-1,classe:'repasse'},
  devolucao:{label:'Devolução ao cliente',sinal:-1,classe:'devolucao'},
  desistencia:{label:'Desistência (ATO retido)',sinal:-1,classe:'desistencia'},
  tarifa:{label:'Tarifa bancária',sinal:-1,classe:'tarifa'}
};
const CATO_SITUACOES={
  na_conta:{label:'Na conta Zelony',classe:'na-conta'},
  reembolso_programado:{label:'Reembolso programado',classe:'programado'},
  repassado:{label:'Repassado à construtora',classe:'repassado'},
  devolvido:{label:'Devolvido ao cliente',classe:'devolvido'},
  desistencia:{label:'Desistiu (ATO retido)',classe:'desistencia'}
};
const CATO_SITUACAO_POR_SAIDA={repasse:'repassado',devolucao:'devolvido',desistencia:'desistencia'};
const CATO_TIPOS_SAIDA_MANUAL=['repasse','devolucao','desistencia','tarifa'];
const CATO_TIPOS_BAIXA=['repasse','devolucao','desistencia'];
// Na tela, a devolucao ao cliente e feita por "Programar reembolso".
const CATO_TIPOS_BAIXA_TELA=['repasse','desistencia'];
const CATO_ARQUIVO_MAX=10*1024*1024;

let catoFiltroMes='todos';
let catoFiltroTipo='todos';
let catoFiltroSituacao='todas';
let catoBusca='';
let catoModal=null; // {modo:'novo'|'editar', tipo, id}
let catoBaixa=null; // {id, tipo}
let catoComprovantesId=null;
let catoSalvando=false;
let catoExcluindoId=null;
let catoAbrindoComprovanteId=null;
let catoCarregando=false;
let catoCarregada=false;
let catoErro='';
let catoVinculoId=null; // devolucao de reembolso sendo vinculada a um ATO
let catoProgramarId=null; // ATO com a janela "Programar reembolso" aberta
let catoUltimaCarga=0;
let catoAssinatura='';
const CATO_INTERVALO_ATUALIZACAO=45000;

zSetState('state.ui.contaAtoFiltroMes',catoFiltroMes);

function catoPodeAcessar(){
  return CATO_PERFIS_PERMITIDOS.includes(String(typeof role!=='undefined'?role:'').toLowerCase());
}

function catoLista(){
  return typeof CONTA_ATO_MOVIMENTOS!=='undefined'&&Array.isArray(CONTA_ATO_MOVIMENTOS)?CONTA_ATO_MOVIMENTOS:[];
}

function catoResetarCargaProtegida(){
  catoCarregando=false;
  catoCarregada=false;
  catoErro='';
  catoUltimaCarga=0;
  catoAssinatura='';
  catoVinculoId=null;
  catoProgramarId=null;
}

function catoModuloVisivel(){
  const modulo=typeof document!=='undefined'?document.getElementById('mod-conta-ato'):null;
  return !!modulo&&!modulo.classList.contains('hidden');
}

function catoAssinaturaLista(){
  return JSON.stringify(catoLista().map(item=>[item.id,item.tipo,item.valor,item.dataMovimento,item.cliente,item.empreendimento,item.construtora,item.situacao,item.dataBaixa,item.entradaId,item.observacao,(item.comprovantes||[]).map(c=>c.id).join('.')]));
}

// Pode redesenhar a tela sem atrapalhar quem esta usando? Nao redesenha com
// janela aberta, salvando ou com um filtro (select) em uso.
function catoPodeRedesenharSozinho(){
  if(!catoModuloVisivel()) return false;
  if(catoModal||catoBaixa||catoComprovantesId!=null||catoVinculoId!=null||catoProgramarId!=null||catoSalvando||catoExcluindoId!=null) return false;
  const ativo=typeof document!=='undefined'?document.activeElement:null;
  if(ativo&&ativo.tagName==='SELECT'&&ativo.closest&&ativo.closest('#conta-ato-content')) return false;
  return true;
}

function catoRedesenharMantendoBusca(){
  const ativo=typeof document!=='undefined'?document.activeElement:null;
  const buscando=!!ativo&&ativo.id==='cato-busca';
  const cursor=buscando?ativo.selectionStart:null;
  renderContaAto();
  if(buscando){
    const campo=document.getElementById('cato-busca');
    if(campo){
      campo.focus();
      try{campo.setSelectionRange(cursor,cursor);}catch(_e){}
    }
  }
}

async function catoGarantirDadosProtegidos(forcar=false,silencioso=false){
  if(!catoPodeAcessar()||catoCarregando||(!forcar&&catoCarregada)) return;
  catoCarregando=true;
  if(!silencioso){
    catoErro='';
    renderContaAto();
  }
  try{
    if(typeof recarregarContaAtoProtegida!=='function') throw new Error('Serviço protegido da Conta de ATO indisponível.');
    await recarregarContaAtoProtegida();
    catoCarregada=true;
    catoErro='';
    catoUltimaCarga=Date.now();
  }catch(erro){
    if(silencioso){
      console.warn('Atualização automática da Conta de ATO falhou:',erro);
    }else{
      catoCarregada=false;
      catoErro=catoMensagemErro(erro,'Não foi possível carregar a Conta de ATO.');
      console.error('Falha ao carregar Conta de ATO:',erro);
    }
  }finally{
    catoCarregando=false;
    const assinatura=catoAssinaturaLista();
    const mudou=assinatura!==catoAssinatura;
    catoAssinatura=assinatura;
    if(!silencioso){
      if(catoModuloVisivel()) renderContaAto();
    }else if(catoPodeRedesenharSozinho()){
      // Sem mudanca nos dados, so atualiza o horario da ultima atualizacao.
      if(mudou) catoRedesenharMantendoBusca();
      else catoAtualizarCarimbo();
    }
  }
}

// Busca de novo o extrato sem tela de carregamento (o que outras pessoas
// lancaram aparece sozinho).
function catoAtualizarSilencioso(){
  if(!catoPodeAcessar()||!catoCarregada||catoCarregando||!catoModuloVisivel()) return;
  if(typeof document!=='undefined'&&document.hidden) return;
  if(catoModal||catoBaixa||catoComprovantesId!=null||catoVinculoId!=null||catoProgramarId!=null||catoSalvando) return;
  catoGarantirDadosProtegidos(true,true);
}

// Chamado por outros modulos (ex.: Reembolsos de ATO) quando algo mudou aqui.
function catoMarcarDesatualizada(){
  catoUltimaCarga=0;
  if(catoModuloVisivel()) catoAtualizarSilencioso();
}

function catoCarimboTexto(){
  if(!catoUltimaCarga) return '';
  const hora=new Date(catoUltimaCarga).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'});
  return `Atualizado às ${hora}`;
}

function catoAtualizarCarimbo(){
  const alvo=typeof document!=='undefined'?document.getElementById('cato-carimbo'):null;
  if(alvo) alvo.textContent=catoCarimboTexto();
}

function catoAtualizarAgora(){
  if(catoCarregando) return;
  if(!catoCarregada){
    catoRecarregar();
    return;
  }
  catoGarantirDadosProtegidos(true,true).then(()=>{
    if(typeof showToast==='function') showToast('✅','Conta de ATO atualizada.');
  });
}

if(typeof window!=='undefined'&&typeof setInterval==='function'&&typeof document!=='undefined'&&typeof document.addEventListener==='function'&&!window.__catoAutoAtualizacao){
  window.__catoAutoAtualizacao=true;
  setInterval(catoAtualizarSilencioso,CATO_INTERVALO_ATUALIZACAO);
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden&&Date.now()-catoUltimaCarga>10000) catoAtualizarSilencioso();
  });
}

// Depois do login (Dono/Financeiro/Diretor) o extrato ja e buscado em segundo
// plano, assim ao clicar no menu os dados normalmente ja estao prontos.
let catoPreCargaAgendada=false;
function catoPreCarregar(){
  if(catoPreCargaAgendada||catoCarregada||catoCarregando||!catoPodeAcessar()) return;
  catoPreCargaAgendada=true;
  setTimeout(()=>{
    catoPreCargaAgendada=false;
    if(catoCarregada||catoCarregando||!catoPodeAcessar()) return;
    if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({avisar:false})) return;
    catoGarantirDadosProtegidos(false,true);
  },2500);
}

function catoRecarregar(){
  catoErro='';
  catoGarantirDadosProtegidos(true);
}

// ── FORMATACAO ───────────────────────────────────────────────────────────────
function catoEscape(valor){
  return String(valor==null?'':valor)
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#39;');
}

function catoArredondar(valor){
  return Math.round((Number(valor)||0)*100)/100;
}

function catoParseValor(valor){
  if(typeof valor==='number') return Number.isFinite(valor)?catoArredondar(valor):0;
  if(typeof zLerValorMonetario==='function') return catoArredondar(zLerValorMonetario(valor,0));
  const texto=String(valor||'').replace(/[^\d,.-]/g,'');
  const normalizado=texto.includes(',')?texto.replace(/\./g,'').replace(',','.'):texto;
  const numero=Number(normalizado);
  return Number.isFinite(numero)?catoArredondar(numero):0;
}

function catoFormatarMoeda(valor){
  return (Number(valor)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
}

function catoValorCampo(valor){
  return (Number(valor)||0).toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2});
}

function catoHoje(){
  const agora=new Date();
  const local=new Date(agora.getTime()-agora.getTimezoneOffset()*60000);
  return local.toISOString().slice(0,10);
}

function catoFormatarData(valor){
  const iso=String(valor||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—';
  const [ano,mes,dia]=iso.split('-');
  return `${dia}/${mes}/${ano}`;
}

const CATO_MESES_NOMES=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];
function catoFormatarMes(chave){
  const m=String(chave||'').match(/^(\d{4})-(\d{2})$/);
  if(!m) return String(chave||'');
  return `${CATO_MESES_NOMES[Number(m[2])-1]||m[2]} de ${m[1]}`;
}

function catoNormalizarTexto(valor){
  const base=typeof zNormalizarCampoTexto==='function'?zNormalizarCampoTexto(valor):String(valor||'').replace(/\s+/g,' ').trim();
  return base.toUpperCase();
}

function catoTextoBusca(valor){
  return String(valor||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
}

function catoFormatarTamanho(bytes){
  const n=Number(bytes)||0;
  if(n>=1024*1024) return `${(n/1024/1024).toFixed(1).replace('.',',')} MB`;
  if(n>=1024) return `${Math.round(n/1024)} KB`;
  return `${n} B`;
}

// Erros que indicam que a tela esta atrasada em relacao ao banco (outra
// pessoa mexeu no mesmo ATO).
function catoErroDadosDesatualizados(erro){
  const texto=String(erro&&(erro.message||erro.details)||erro||'');
  return /j[aá] foi baixado|j[aá] est[aá] vinculada|n[aã]o encontrad/i.test(texto);
}

function catoMensagemErro(erro,fallback='Não foi possível concluir esta operação.'){
  const texto=String(erro&&(erro.message||erro.details||erro.hint)||erro||'').trim();
  if(/a[cç][aã]o inv[aá]lida|ato_account/i.test(texto)) return 'O serviço da Conta de ATO ainda não foi publicado no servidor.';
  if(/PGRST20[25]|42P01|42883|(relation|function|table)[^\n]*conta_ato[^\n]*(does not exist|not find)|could not find the (function|table)[^\n]*conta_ato/i.test(texto)) return 'A estrutura da Conta de ATO ainda não foi atualizada no banco.';
  if(/sess[aã]o|session|token/i.test(texto)) return 'Sua sessão protegida expirou. Entre novamente no sistema e tente outra vez.';
  if(/perfil n[aã]o possui|403/i.test(texto)) return 'Seu perfil não possui acesso à Conta de ATO.';
  return texto||fallback;
}

// ── REGRAS / CALCULOS (funcoes puras) ────────────────────────────────────────
function catoTipoMeta(tipo){
  return CATO_TIPOS[tipo]||{label:String(tipo||'—'),sinal:0,classe:'outro'};
}

function catoSinal(item){
  return catoTipoMeta(item&&item.tipo).sinal;
}

function catoEhEntrada(item){
  return catoSinal(item)>0;
}

function catoEhSaida(item){
  return catoSinal(item)<0;
}

// Situacao que a linha representa: a da propria entrada, ou a que a saida
// de baixa gerou (repasse -> repassado etc.). Tarifa/saldo inicial: nenhuma.
function catoSituacaoDoItem(item){
  if(!item) return '';
  if(item.tipo==='entrada') return item.situacao||'na_conta';
  return CATO_SITUACAO_POR_SAIDA[item.tipo]||'';
}

function catoSaldoEmConta(lista){
  return catoArredondar((lista||[]).reduce((total,item)=>total+catoSinal(item)*(Number(item&&item.valor)||0),0));
}

function catoAguardandoRepasse(lista){
  const abertos=(lista||[]).filter(item=>item&&item.tipo==='entrada'&&(item.situacao||'na_conta')==='na_conta');
  return {
    quantidade:abertos.length,
    valor:catoArredondar(abertos.reduce((total,item)=>total+(Number(item.valor)||0),0))
  };
}

function catoReembolsosProgramados(lista){
  const itens=(lista||[]).filter(item=>item&&item.tipo==='entrada'&&item.situacao==='reembolso_programado');
  return {
    quantidade:itens.length,
    valor:catoArredondar(itens.reduce((total,item)=>total+(Number(item.valor)||0),0))
  };
}

function catoResumo(lista){
  let entradas=0;
  let saidas=0;
  let saldoInicial=0;
  (lista||[]).forEach(item=>{
    const valor=Number(item&&item.valor)||0;
    if(item&&item.tipo==='saldo_inicial') saldoInicial+=valor;
    else if(catoEhEntrada(item)) entradas+=valor;
    else if(catoEhSaida(item)) saidas+=valor;
  });
  return {
    saldoInicial:catoArredondar(saldoInicial),
    entradas:catoArredondar(entradas),
    saidas:catoArredondar(saidas),
    resultado:catoArredondar(saldoInicial+entradas-saidas)
  };
}

function catoMesesDisponiveis(lista){
  const meses=new Set();
  (lista||[]).forEach(item=>{
    const mes=String(item&&item.dataMovimento||'').slice(0,7);
    if(/^\d{4}-\d{2}$/.test(mes)) meses.add(mes);
  });
  meses.add(catoHoje().slice(0,7));
  return Array.from(meses).sort().reverse();
}

function catoFiltrar(lista,filtros={}){
  const mes=filtros.mes||'todos';
  const tipo=filtros.tipo||'todos';
  const situacao=filtros.situacao||'todas';
  const busca=catoTextoBusca(filtros.busca||'');
  return (lista||[]).filter(item=>{
    if(!item) return false;
    if(mes!=='todos'&&String(item.dataMovimento||'').slice(0,7)!==mes) return false;
    if(tipo==='entradas'&&!catoEhEntrada(item)) return false;
    if(tipo==='saidas'&&!catoEhSaida(item)) return false;
    if(tipo!=='todos'&&tipo!=='entradas'&&tipo!=='saidas'&&item.tipo!==tipo) return false;
    if(situacao!=='todas'&&catoSituacaoDoItem(item)!==situacao) return false;
    if(busca){
      const alvo=catoTextoBusca([item.cliente,item.empreendimento,item.construtora,item.observacao].join(' '));
      if(!alvo.includes(busca)) return false;
    }
    return true;
  }).sort(catoOrdenar);
}

function catoOrdenar(a,b){
  const data=String(b&&b.dataMovimento||'').localeCompare(String(a&&a.dataMovimento||''));
  if(data) return data;
  return (Number(b&&b.id)||0)-(Number(a&&a.id)||0);
}

function catoPorId(id){
  return catoLista().find(item=>String(item.id)===String(id))||null;
}

function catoValidarArquivos(arquivos,obrigatorio){
  const lista=Array.from(arquivos||[]);
  if(obrigatorio&&!lista.length) return 'Anexe pelo menos um comprovante (PDF ou imagem).';
  if(lista.length>10) return 'Envie no máximo 10 comprovantes por vez.';
  for(const file of lista){
    const nome=String(file&&file.name||'arquivo');
    const mime=String(file&&file.type||'').toLowerCase();
    const permitido=['application/pdf','image/jpeg','image/jpg','image/png','image/webp'].includes(mime)||/\.(pdf|jpe?g|png|webp)$/i.test(nome);
    if(!permitido) return `O arquivo "${nome}" precisa ser PDF, JPG, PNG ou WEBP.`;
    if((Number(file&&file.size)||0)>CATO_ARQUIVO_MAX) return `O arquivo "${nome}" passa de 10MB.`;
  }
  return '';
}

// Validacao do formulario de lancamento. Retorna {erro, campo} ou {dados}.
function catoValidarMovimento(dados,opcoes={}){
  const tipo=String(dados&&dados.tipo||'');
  if(!CATO_TIPOS[tipo]) return {erro:'Escolha o tipo do lançamento.',campo:'cato-tipo'};
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(dados.dataMovimento||''))) return {erro:'Informe a data.',campo:'cato-data'};
  if(!(Number(dados.valor)>0)) return {erro:'Informe um valor maior que zero.',campo:'cato-valor'};
  const exigeCliente=!['saldo_inicial','tarifa'].includes(tipo);
  if(exigeCliente&&!String(dados.cliente||'').trim()) return {erro:'Informe o nome do cliente.',campo:'cato-cliente'};
  if(exigeCliente&&!String(dados.empreendimento||'').trim()) return {erro:'Informe o empreendimento.',campo:'cato-empreendimento'};
  const erroArquivos=catoValidarArquivos(opcoes.arquivos,!!opcoes.exigirComprovante);
  if(erroArquivos) return {erro:erroArquivos,campo:'cato-arquivos'};
  return {dados};
}

// ── FILTROS ──────────────────────────────────────────────────────────────────
function catoAtualizarFiltro(campo,valor){
  if(campo==='mes') catoFiltroMes=valor||'todos';
  if(campo==='tipo') catoFiltroTipo=valor||'todos';
  if(campo==='situacao') catoFiltroSituacao=valor||'todas';
  zSetState('state.ui.contaAtoFiltroMes',catoFiltroMes);
  renderContaAto();
}

function catoAtualizarBusca(valor){
  catoBusca=String(valor||'');
  renderContaAto();
  const campo=document.getElementById('cato-busca');
  if(campo){
    campo.focus();
    const fim=campo.value.length;
    try{campo.setSelectionRange(fim,fim);}catch(_e){}
  }
}

function catoVerCliente(id){
  const item=catoPorId(id);
  if(!item||!item.cliente) return;
  catoBusca=item.cliente;
  catoFiltroMes='todos';
  catoFiltroTipo='todos';
  catoFiltroSituacao='todas';
  renderContaAto();
}

function catoLimparFiltros(){
  catoBusca='';
  catoFiltroMes='todos';
  catoFiltroTipo='todos';
  catoFiltroSituacao='todas';
  renderContaAto();
}

// ── MODAIS ───────────────────────────────────────────────────────────────────
function catoAbrirNovaEntrada(){
  if(!catoPodeAcessar()) return;
  catoModal={modo:'novo',tipo:'entrada',id:null};
  renderContaAto();
}

function catoAbrirNovaSaida(){
  if(!catoPodeAcessar()) return;
  catoModal={modo:'novo',tipo:'repasse',id:null};
  renderContaAto();
}

function catoEditar(id){
  const item=catoPorId(id);
  if(!item||!catoPodeAcessar()) return;
  catoModal={modo:'editar',tipo:item.tipo,id:item.id};
  renderContaAto();
}

function catoAbrirBaixa(id,tipo){
  const item=catoPorId(id);
  if(!item||item.tipo!=='entrada'||(item.situacao||'na_conta')!=='na_conta') return;
  catoBaixa={id:item.id,tipo:CATO_TIPOS_BAIXA_TELA.includes(tipo)?tipo:'repasse'};
  renderContaAto();
}

function catoAbrirComprovantes(id){
  if(!catoPorId(id)) return;
  catoComprovantesId=id;
  renderContaAto();
}

// Devolucoes vindas de Reembolsos de ATO que nao acharam o ATO do cliente
// sozinhas (nome diferente, mais de um ATO). Ligar fecha a entrada.
function catoEntradasParaVinculo(saida){
  const alvo=catoTextoBusca(saida&&saida.cliente).replace(/\s+/g,' ');
  return catoLista()
    .filter(item=>item.tipo==='entrada'&&(item.situacao||'na_conta')==='na_conta')
    .map(item=>({item,mesmoNome:catoTextoBusca(item.cliente).replace(/\s+/g,' ')===alvo,mesmoValor:catoArredondar(item.valor)===catoArredondar(saida&&saida.valor)}))
    .sort((a,b)=>(Number(b.mesmoNome)-Number(a.mesmoNome))||(Number(b.mesmoValor)-Number(a.mesmoValor))||String(a.item.cliente).localeCompare(String(b.item.cliente)));
}

function catoAbrirVinculo(id){
  const item=catoPorId(id);
  if(!item||!item.reembolsoAtoId||item.entradaId||!catoPodeAcessar()) return;
  catoVinculoId=item.id;
  renderContaAto();
}

async function catoConfirmarVinculo(event){
  if(event&&typeof event.preventDefault==='function') event.preventDefault();
  if(catoSalvando||catoVinculoId==null) return;
  const entradaId=String(document.getElementById('cato-vinculo-entrada')?.value||'');
  if(!entradaId){
    if(typeof showToast==='function') showToast('⚠️','Escolha o ATO do cliente.');
    return;
  }
  catoSalvando=true;
  catoBloquearBotao('cato-vinculo-btn','Vinculando...');
  try{
    await dbVincularDevolucaoContaAto(catoVinculoId,entradaId);
    catoSalvando=false;
    catoVinculoId=null;
    renderContaAto();
    if(typeof showToast==='function') showToast('✅','Devolução vinculada. O ATO do cliente ficou como devolvido.');
  }catch(erro){
    console.error('Falha ao vincular devolução na Conta de ATO:',erro);
    catoSalvando=false;
    if(typeof showToast==='function') showToast('❌',catoMensagemErro(erro,'Não foi possível vincular a devolução.'));
    const botao=document.getElementById('cato-vinculo-btn');
    if(botao){
      botao.disabled=false;
      botao.textContent='Vincular';
    }
  }
}

function catoAbrirProgramar(id){
  const item=catoPorId(id);
  if(!item||item.tipo!=='entrada'||(item.situacao||'na_conta')!=='na_conta'||!catoPodeAcessar()) return;
  catoProgramarId=item.id;
  renderContaAto();
  setTimeout(()=>document.getElementById('cato-prog-data')?.focus(),50);
}

async function catoConfirmarProgramar(event){
  if(event&&typeof event.preventDefault==='function') event.preventDefault();
  if(catoSalvando||catoProgramarId==null||!catoPodeAcessar()) return;
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A Conta de ATO está em modo consulta.'})) return;
  const campo=id=>document.getElementById(id);
  const dados={
    dataPrevista:String(campo('cato-prog-data')?.value||'').slice(0,10),
    telefone:String(campo('cato-prog-telefone')?.value||'').trim(),
    banco:catoNormalizarTexto(campo('cato-prog-banco')?.value||''),
    chavePix:String(campo('cato-prog-pix')?.value||'').trim()
  };
  const erro=catoValidarProgramacao(dados);
  if(erro){
    campo(erro.campo)?.focus();
    if(typeof showToast==='function') showToast('⚠️',erro.erro);
    return;
  }
  catoSalvando=true;
  catoBloquearBotao('cato-prog-btn','Programando...');
  try{
    await dbProgramarReembolsoContaAto(catoProgramarId,dados);
    catoSalvando=false;
    catoProgramarId=null;
    renderContaAto();
    if(typeof showToast==='function') showToast('✅',`Reembolso programado para ${catoFormatarData(dados.dataPrevista)}. Ele já aparece em Reembolsos de ATO.`);
  }catch(erro){
    console.error('Falha ao programar reembolso:',erro);
    catoSalvando=false;
    if(typeof showToast==='function') showToast('❌',catoMensagemErro(erro,'Não foi possível programar o reembolso.'));
    if(catoErroDadosDesatualizados(erro)){
      catoProgramarId=null;
      renderContaAto();
      catoGarantirDadosProtegidos(true,true);
      return;
    }
    const botao=campo('cato-prog-btn');
    if(botao){
      botao.disabled=false;
      botao.textContent='Programar reembolso';
    }
  }
}

function catoValidarProgramacao(dados){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(String(dados&&dados.dataPrevista||''))) return {erro:'Escolha a data do reembolso.',campo:'cato-prog-data'};
  if(String(dados.telefone||'').replace(/\D/g,'').length<8) return {erro:'Informe um telefone válido.',campo:'cato-prog-telefone'};
  if(!String(dados.banco||'').trim()) return {erro:'Informe o banco.',campo:'cato-prog-banco'};
  if(!String(dados.chavePix||'').trim()) return {erro:'Informe a chave PIX.',campo:'cato-prog-pix'};
  return null;
}

function catoFecharModais(){
  if(catoSalvando) return;
  catoModal=null;
  catoBaixa=null;
  catoComprovantesId=null;
  catoVinculoId=null;
  catoProgramarId=null;
  renderContaAto();
}

function catoFecharBackdrop(event){
  if(event&&event.target&&event.target.classList&&event.target.classList.contains('folha-modal-backdrop')) catoFecharModais();
}

function catoTrocarTipoModal(valor){
  if(!catoModal||catoModal.modo!=='novo') return;
  const campos=['cato-data','cato-valor','cato-cliente','cato-empreendimento','cato-construtora','cato-observacao'];
  const valores={};
  campos.forEach(id=>{ const el=document.getElementById(id); if(el) valores[id]=el.value; });
  catoModal.tipo=valor;
  renderContaAto();
  Object.entries(valores).forEach(([id,v])=>{ const el=document.getElementById(id); if(el) el.value=v; });
}

function catoLerArquivos(id){
  const input=document.getElementById(id);
  return input&&input.files?Array.from(input.files):[];
}

function catoListarArquivosEscolhidos(input){
  const alvo=document.getElementById(input&&input.dataset&&input.dataset.lista||'');
  if(!alvo) return;
  const arquivos=input&&input.files?Array.from(input.files):[];
  alvo.innerHTML=arquivos.length
    ? arquivos.map(file=>`<li><span>📎</span>${catoEscape(file.name)} <small>${catoEscape(catoFormatarTamanho(file.size))}</small></li>`).join('')
    : '';
}

function catoBloquearBotao(id,texto){
  const botao=document.getElementById(id);
  if(botao){
    botao.disabled=true;
    botao.textContent=texto;
  }
}

async function catoSalvarMovimento(event){
  if(event&&typeof event.preventDefault==='function') event.preventDefault();
  if(catoSalvando||!catoModal||!catoPodeAcessar()) return;
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A Conta de ATO está em modo consulta.'})) return;
  const campo=id=>document.getElementById(id);
  const original=catoModal.modo==='editar'?catoPorId(catoModal.id):null;
  const tipo=original?original.tipo:String(campo('cato-tipo')?.value||catoModal.tipo||'');
  const dados={
    tipo,
    dataMovimento:String(campo('cato-data')?.value||'').slice(0,10),
    valor:catoParseValor(campo('cato-valor')?.value||''),
    cliente:catoNormalizarTexto(campo('cato-cliente')?.value||''),
    empreendimento:catoNormalizarTexto(campo('cato-empreendimento')?.value||''),
    construtora:catoNormalizarTexto(campo('cato-construtora')?.value||''),
    observacao:String(campo('cato-observacao')?.value||'').trim()
  };
  const arquivos=catoLerArquivos('cato-arquivos');
  const validacao=catoValidarMovimento(dados,{arquivos,exigirComprovante:!original&&tipo!=='saldo_inicial'});
  if(validacao.erro){
    campo(validacao.campo)?.focus();
    if(typeof showToast==='function') showToast('⚠️',validacao.erro);
    return;
  }
  catoSalvando=true;
  catoBloquearBotao('cato-save-btn',arquivos.length?'Enviando comprovantes...':'Salvando...');
  try{
    await dbSalvarContaAtoMovimento(dados,original&&original.id,arquivos);
    catoSalvando=false;
    catoModal=null;
    renderContaAto();
    if(typeof showToast==='function') showToast('✅',original?'Lançamento atualizado.':'Lançamento registrado na Conta de ATO.');
  }catch(erro){
    console.error('Falha ao salvar lançamento da Conta de ATO:',erro);
    catoSalvando=false;
    if(typeof showToast==='function') showToast('❌',catoMensagemErro(erro,'Não foi possível salvar o lançamento.'));
    const botao=campo('cato-save-btn');
    if(botao){
      botao.disabled=false;
      botao.textContent=original?'Salvar alterações':'Registrar lançamento';
    }
  }
}

async function catoConfirmarBaixa(event){
  if(event&&typeof event.preventDefault==='function') event.preventDefault();
  if(catoSalvando||!catoBaixa||!catoPodeAcessar()) return;
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A Conta de ATO está em modo consulta.'})) return;
  const entrada=catoPorId(catoBaixa.id);
  if(!entrada) return;
  const tipo=String(document.getElementById('cato-baixa-tipo')?.value||catoBaixa.tipo);
  const data=String(document.getElementById('cato-baixa-data')?.value||'').slice(0,10);
  const observacao=String(document.getElementById('cato-baixa-observacao')?.value||'').trim();
  const arquivos=catoLerArquivos('cato-baixa-arquivos');
  if(!CATO_TIPOS_BAIXA.includes(tipo)){
    if(typeof showToast==='function') showToast('⚠️','Escolha o que aconteceu com o ATO.');
    return;
  }
  if(!/^\d{4}-\d{2}-\d{2}$/.test(data)){
    document.getElementById('cato-baixa-data')?.focus();
    if(typeof showToast==='function') showToast('⚠️','Informe a data da saída.');
    return;
  }
  const erroArquivos=catoValidarArquivos(arquivos,true);
  if(erroArquivos){
    if(typeof showToast==='function') showToast('⚠️',erroArquivos);
    return;
  }
  catoSalvando=true;
  catoBloquearBotao('cato-baixa-btn','Registrando...');
  try{
    await dbBaixarContaAtoEntrada(entrada.id,tipo,data,observacao,arquivos);
    catoSalvando=false;
    catoBaixa=null;
    renderContaAto();
    const mensagens={repasse:'Repasse registrado. O valor saiu do saldo da conta.',devolucao:'Devolução registrada. O valor saiu do saldo da conta.',desistencia:'Desistência registrada. O cliente ficou sinalizado e o valor saiu da conta.'};
    if(typeof showToast==='function') showToast('✅',mensagens[tipo]);
  }catch(erro){
    console.error('Falha ao baixar ATO:',erro);
    catoSalvando=false;
    if(typeof showToast==='function') showToast('❌',catoMensagemErro(erro,'Não foi possível registrar a saída.'));
    // Outra pessoa ja deu saida neste ATO: fecha a janela e traz o extrato atual.
    if(catoErroDadosDesatualizados(erro)){
      catoBaixa=null;
      renderContaAto();
      catoGarantirDadosProtegidos(true,true);
      return;
    }
    const botao=document.getElementById('cato-baixa-btn');
    if(botao){
      botao.disabled=false;
      botao.textContent='Confirmar saída';
    }
  }
}

async function catoExcluir(id){
  if(!catoPodeAcessar()||catoExcluindoId!=null) return;
  const item=catoPorId(id);
  if(!item) return;
  if(typeof appPodePersistirNoSupabase==='function'&&!appPodePersistirNoSupabase({mensagem:'Sem conexão com o Supabase. A Conta de ATO está em modo consulta.'})) return;
  const meta=catoTipoMeta(item.tipo);
  const extra=item.entradaId?'\n\nO ATO deste cliente volta para "Na conta Zelony".':'';
  if(!window.confirm(`Excluir "${meta.label}" de ${catoFormatarMoeda(item.valor)}${item.cliente?` (${item.cliente})`:''}?${extra}\n\nOs comprovantes deste lançamento também serão apagados.`)) return;
  catoExcluindoId=item.id;
  renderContaAto();
  try{
    await dbExcluirContaAtoMovimento(item.id);
    if(typeof showToast==='function') showToast('✅','Lançamento excluído.');
  }catch(erro){
    console.error('Falha ao excluir lançamento da Conta de ATO:',erro);
    if(typeof showToast==='function') showToast('❌',catoMensagemErro(erro,'Não foi possível excluir o lançamento.'));
    if(catoErroDadosDesatualizados(erro)) setTimeout(()=>catoGarantirDadosProtegidos(true,true),0);
  }finally{
    catoExcluindoId=null;
    renderContaAto();
  }
}

async function catoAdicionarComprovantes(event){
  if(event&&typeof event.preventDefault==='function') event.preventDefault();
  if(catoSalvando||catoComprovantesId==null) return;
  const arquivos=catoLerArquivos('cato-novos-comprovantes');
  const erro=catoValidarArquivos(arquivos,true);
  if(erro){
    if(typeof showToast==='function') showToast('⚠️',erro);
    return;
  }
  catoSalvando=true;
  catoBloquearBotao('cato-comp-add-btn','Enviando...');
  try{
    await dbAdicionarComprovantesContaAto(catoComprovantesId,arquivos);
    if(typeof showToast==='function') showToast('✅','Comprovante anexado.');
  }catch(e){
    console.error('Falha ao anexar comprovante na Conta de ATO:',e);
    if(typeof showToast==='function') showToast('❌',catoMensagemErro(e,'Não foi possível anexar o comprovante.'));
  }finally{
    catoSalvando=false;
    renderContaAto();
  }
}

async function catoRemoverComprovante(comprovanteId){
  if(catoSalvando) return;
  if(!window.confirm('Remover este comprovante?')) return;
  catoSalvando=true;
  try{
    await dbExcluirComprovanteContaAto(comprovanteId);
    if(typeof showToast==='function') showToast('✅','Comprovante removido.');
  }catch(e){
    console.error('Falha ao remover comprovante da Conta de ATO:',e);
    if(typeof showToast==='function') showToast('❌',catoMensagemErro(e,'Não foi possível remover o comprovante.'));
  }finally{
    catoSalvando=false;
    renderContaAto();
  }
}

async function catoAbrirComprovante(comprovanteId){
  if(catoAbrindoComprovanteId!=null) return;
  const janela=window.open('','_blank');
  if(!janela){
    if(typeof showToast==='function') showToast('⚠️','Permita a abertura de uma nova aba para ver o comprovante.');
    return;
  }
  try{
    janela.opener=null;
    if(janela.document){
      janela.document.title='Comprovante';
      janela.document.body.innerHTML='<div style="font-family:Arial,sans-serif;padding:24px;color:#6B5B3E;">Abrindo comprovante...</div>';
    }
  }catch(_e){}
  catoAbrindoComprovanteId=comprovanteId;
  try{
    const acesso=await dbObterUrlComprovanteContaAto(comprovanteId);
    janela.location.href=acesso.url;
  }catch(erro){
    try{janela.close();}catch(_e){}
    console.error('Falha ao abrir comprovante da Conta de ATO:',erro);
    if(typeof showToast==='function') showToast('❌',catoMensagemErro(erro,'Não foi possível abrir o comprovante.'));
  }finally{
    catoAbrindoComprovanteId=null;
  }
}

// ── EXPORTACAO ───────────────────────────────────────────────────────────────
function catoExportarExcel(){
  if(typeof XLSX==='undefined'){
    if(typeof showToast==='function') showToast('⚠️','Exportação indisponível no momento.');
    return;
  }
  const lista=catoFiltrar(catoLista(),{mes:catoFiltroMes,tipo:catoFiltroTipo,situacao:catoFiltroSituacao,busca:catoBusca});
  const linhas=lista.map(item=>[
    catoFormatarData(item.dataMovimento),
    catoTipoMeta(item.tipo).label,
    item.cliente||'',
    item.empreendimento||'',
    item.construtora||'',
    item.tipo==='entrada'?(CATO_SITUACOES[item.situacao]||{}).label||'':'',
    item.tipo==='entrada'&&item.dataBaixa?catoFormatarData(item.dataBaixa):'',
    catoSinal(item)*(Number(item.valor)||0),
    (item.comprovantes||[]).length,
    item.observacao||''
  ]);
  const resumo=catoResumo(lista);
  const wb=XLSX.utils.book_new();
  const ws=XLSX.utils.aoa_to_sheet([
    ['Data','Tipo','Cliente','Empreendimento','Construtora','Situação do ATO','Data da baixa','Valor (R$)','Comprovantes','Observação'],
    ...linhas,
    [],
    ['','','','','','','Saldo inicial',resumo.saldoInicial],
    ['','','','','','','Entradas',resumo.entradas],
    ['','','','','','','Saídas',-resumo.saidas],
    ['','','','','','','Resultado',resumo.resultado]
  ]);
  XLSX.utils.book_append_sheet(wb,ws,'Conta de ATO');
  const sufixo=catoFiltroMes==='todos'?'completo':catoFiltroMes;
  XLSX.writeFile(wb,`conta-de-ato-${sufixo}.xlsx`);
}

// ── RENDER ───────────────────────────────────────────────────────────────────
function catoBadgeTipo(item){
  const meta=catoTipoMeta(item.tipo);
  return `<span class="cato-tipo ${meta.classe}">${meta.sinal>0?'＋':'−'} ${catoEscape(meta.label)}</span>`;
}

function catoBadgeSituacao(item){
  if(item.tipo!=='entrada') {
    if(item.reembolsoAtoId) return '<span class="cato-nota">Via Reembolsos de ATO</span>';
    if(item.tipo==='desistencia') return '<span class="cato-situacao desistencia">Cliente desistiu</span>';
    return '<span class="cato-nota">—</span>';
  }
  const chave=item.situacao||'na_conta';
  const meta=CATO_SITUACOES[chave]||{label:chave,classe:''};
  const programado=chave==='reembolso_programado'&&item.reembolsoProgramado&&item.reembolsoProgramado.dataPrevista
    ? `<small>para ${catoEscape(catoFormatarData(item.reembolsoProgramado.dataPrevista))}</small>`
    : '';
  const data=programado||(chave!=='na_conta'&&item.dataBaixa?`<small>em ${catoEscape(catoFormatarData(item.dataBaixa))}</small>`:'');
  return `<div class="cato-situacao-cell"><span class="cato-situacao ${meta.classe}">${catoEscape(meta.label)}</span>${data}</div>`;
}

function catoAcoes(item){
  const id=catoEscape(item.id);
  const excluindo=String(catoExcluindoId)===String(item.id);
  const botoes=[];
  if(item.reembolsoAtoId){
    const vincular=!item.entradaId&&catoLista().some(mov=>mov.tipo==='entrada'&&(mov.situacao||'na_conta')==='na_conta')
      ? `<button type="button" class="folha-action cato-vincular" onclick="catoAbrirVinculo('${id}')" title="Liga esta devolução ao ATO do cliente, que deixa de ficar na conta">Vincular ao ATO</button>`
      : '';
    return `<div class="folha-actions cato-actions">${vincular}<span class="cato-nota">Gerencie em Reembolsos de ATO</span></div>`;
  }
  if(item.tipo==='entrada'&&item.situacao==='reembolso_programado'){
    botoes.push('<span class="cato-nota">Reembolso em Reembolsos de ATO</span>');
  }
  if(item.tipo==='entrada'&&(item.situacao||'na_conta')==='na_conta'){
    botoes.push(`<button type="button" class="folha-action cato-repassar" onclick="catoAbrirBaixa('${id}','repasse')" title="Repasse à construtora">REPASSE C</button>`);
    botoes.push(`<button type="button" class="folha-action cato-devolver" onclick="catoAbrirProgramar('${id}')" title="Cria o reembolso do ATO no módulo Reembolsos de ATO">PROGRAMAR REEMBOLSO</button>`);
    botoes.push(`<button type="button" class="folha-action cato-desistir" onclick="catoAbrirBaixa('${id}','desistencia')" title="Cliente desistiu: ATO retido como arras">ARRAS</button>`);
  }
  botoes.push(`<button type="button" class="folha-action edit" onclick="catoEditar('${id}')">Editar</button>`);
  const podeExcluir=item.tipo!=='saldo_inicial'&&!(item.tipo==='entrada'&&(item.situacao||'na_conta')!=='na_conta');
  if(podeExcluir){
    botoes.push(`<button type="button" class="folha-action delete" onclick="catoExcluir('${id}')" ${excluindo?'disabled':''}>${excluindo?'Excluindo...':(item.entradaId?'Desfazer baixa':'Excluir')}</button>`);
  }
  return `<div class="folha-actions cato-actions">${botoes.join('')}</div>`;
}

function catoCelulaComprovantes(item){
  const total=(item.comprovantes||[]).length;
  const pendente=!total&&item.tipo!=='saldo_inicial';
  if(pendente) return `<button type="button" class="folha-action cato-comp-pendente" onclick="catoAbrirComprovantes('${catoEscape(item.id)}')">Sem comprovante</button>`;
  return `<button type="button" class="folha-action cato-comp-btn" onclick="catoAbrirComprovantes('${catoEscape(item.id)}')">📎 ${total}</button>`;
}

function catoArquivosHtml(id,obrigatorio,rotulo){
  return `<label class="folha-field folha-field-wide cato-arquivos-field">
    <span>${catoEscape(rotulo)}${obrigatorio?' *':''}</span>
    <input id="${id}" type="file" multiple accept="application/pdf,image/jpeg,image/png,image/webp,.pdf,.jpg,.jpeg,.png,.webp" data-lista="${id}-lista" onchange="catoListarArquivosEscolhidos(this)">
    <small>PDF, JPG, PNG ou WEBP, até 10MB cada. Pode escolher vários arquivos.</small>
    <ul class="cato-arquivos-lista" id="${id}-lista"></ul>
  </label>`;
}

function catoModalMovimentoHtml(){
  if(!catoModal) return '';
  const item=catoModal.modo==='editar'?catoPorId(catoModal.id):null;
  const tipo=item?item.tipo:catoModal.tipo;
  const meta=catoTipoMeta(tipo);
  const novo=!item;
  const ehEntradaNova=novo&&tipo==='entrada';
  const exigeCliente=!['saldo_inicial','tarifa'].includes(tipo);
  const valorTravado=!!item&&((item.tipo==='entrada'&&(item.situacao||'na_conta')!=='na_conta')||!!item.entradaId);
  const titulo=item?`Editar: ${meta.label}`:(ehEntradaNova?'Nova entrada de ATO':'Nova saída da conta');
  const seletorTipo=novo&&!ehEntradaNova
    ? `<label class="folha-field folha-field-wide"><span>Tipo de saída</span><select id="cato-tipo" onchange="catoTrocarTipoModal(this.value)">${CATO_TIPOS_SAIDA_MANUAL.map(t=>`<option value="${t}" ${t===tipo?'selected':''}>${catoEscape(CATO_TIPOS[t].label)}</option>`).join('')}</select><small class="cato-dica">Para um ATO já lançado aqui, use os botões REPASSE C, PROGRAMAR REEMBOLSO ou ARRAS na linha do cliente. Use esta opção para clientes que estão no saldo inicial ou para tarifas.</small></label>`
    : `<input id="cato-tipo" type="hidden" value="${catoEscape(tipo)}">`;
  const camposCliente=exigeCliente?`
        <label class="folha-field folha-field-wide"><span>Cliente *</span><input id="cato-cliente" type="text" maxlength="160" value="${catoEscape(item&&item.cliente||'')}" placeholder="NOME DO CLIENTE" autocomplete="off" required></label>
        <label class="folha-field"><span>Empreendimento *</span><input id="cato-empreendimento" type="text" maxlength="160" value="${catoEscape(item&&item.empreendimento||'')}" placeholder="EX.: RESIDENCIAL ..." autocomplete="off" required></label>
        <label class="folha-field"><span>Construtora</span><input id="cato-construtora" type="text" maxlength="160" value="${catoEscape(item&&item.construtora||'')}" placeholder="NOME DA CONSTRUTORA" autocomplete="off"></label>`:'';
  const comprovantesExistentes=item?`<div class="folha-field folha-field-wide cato-dica">Este lançamento tem ${(item.comprovantes||[]).length} comprovante(s). Novos arquivos escolhidos abaixo serão adicionados.</div>`:'';
  return `<div class="folha-modal-backdrop" onclick="catoFecharBackdrop(event)">
    <form class="folha-modal cato-modal" onsubmit="catoSalvarMovimento(event)">
      <div class="folha-modal-head">
        <div><span>Conta de ATO</span><h3>${catoEscape(titulo)}</h3></div>
        <button type="button" class="folha-icon-btn" onclick="catoFecharModais()" aria-label="Fechar">✕</button>
      </div>
      <div class="folha-form-grid">
        ${seletorTipo}
        <label class="folha-field"><span>Data *</span><input id="cato-data" type="date" value="${catoEscape(item&&item.dataMovimento||catoHoje())}" required></label>
        <label class="folha-field"><span>Valor *</span><div class="folha-money-input"><b>R$</b><input id="cato-valor" type="text" inputmode="decimal" value="${catoEscape(item?catoValorCampo(item.valor):'')}" placeholder="0,00" autocomplete="off" required ${valorTravado?'readonly title="Valor travado: este ATO já foi baixado"':''} oninput="zMascararValorMonetario(this)" onblur="zFinalizarValorMonetario(this,false)"></div></label>
        ${camposCliente}
        <label class="folha-field folha-field-wide"><span>Observação</span><input id="cato-observacao" type="text" maxlength="500" value="${catoEscape(item&&item.observacao||'')}" placeholder="OPCIONAL" autocomplete="off"></label>
        ${comprovantesExistentes}
        ${catoArquivosHtml('cato-arquivos',novo&&tipo!=='saldo_inicial',item?'Adicionar comprovantes':'Comprovantes')}
      </div>
      <div class="folha-modal-foot">
        <button type="button" class="folha-btn secondary" onclick="catoFecharModais()">Cancelar</button>
        <button type="submit" class="folha-btn primary" id="cato-save-btn">${item?'Salvar alterações':'Registrar lançamento'}</button>
      </div>
    </form>
  </div>`;
}

function catoModalBaixaHtml(){
  if(!catoBaixa) return '';
  const item=catoPorId(catoBaixa.id);
  if(!item) return '';
  const explicacoes={
    repasse:'O ATO foi transferido para a construtora.',
    devolucao:'O ATO foi devolvido ao cliente por aqui. Se a devolução for feita pelo módulo Reembolsos de ATO, não use esta opção: a baixa do reembolso já fecha este ATO.',
    desistencia:'O cliente desistiu da compra e perdeu o ATO. O valor é retirado desta conta e o cliente fica sinalizado.'
  };
  const nomeCliente=catoTextoBusca(item.cliente).replace(/\s+/g,' ');
  const reembolsoPendente=typeof REEMBOLSOS_ATO!=='undefined'&&Array.isArray(REEMBOLSOS_ATO)
    ? REEMBOLSOS_ATO.find(r=>r&&String(r.status||'')!=='reembolsado'&&catoTextoBusca(r.cliente).replace(/\s+/g,' ')===nomeCliente)
    : null;
  const avisoReembolso=reembolsoPendente
    ? `<div class="folha-field folha-field-wide cato-aviso">Este cliente tem um reembolso de ${catoEscape(catoFormatarMoeda(reembolsoPendente.valor))} em aberto no módulo Reembolsos de ATO. Se a devolução for por lá, não registre aqui: a baixa do reembolso já tira o valor desta conta e fecha este ATO.</div>`
    : '';
  return `<div class="folha-modal-backdrop" onclick="catoFecharBackdrop(event)">
    <form class="folha-modal cato-modal" onsubmit="catoConfirmarBaixa(event)">
      <div class="folha-modal-head">
        <div><span>Saída do ATO</span><h3>${catoEscape(item.cliente)}</h3></div>
        <button type="button" class="folha-icon-btn" onclick="catoFecharModais()" aria-label="Fechar">✕</button>
      </div>
      <div class="folha-form-grid">
        ${avisoReembolso}
        <div class="folha-field folha-field-wide cato-baixa-resumo">
          <div><small>Empreendimento</small><strong>${catoEscape(item.empreendimento||'—')}</strong></div>
          <div><small>Construtora</small><strong>${catoEscape(item.construtora||'—')}</strong></div>
          <div><small>Valor do ATO</small><strong>${catoEscape(catoFormatarMoeda(item.valor))}</strong></div>
          <div><small>Entrada em</small><strong>${catoEscape(catoFormatarData(item.dataMovimento))}</strong></div>
        </div>
        <label class="folha-field folha-field-wide"><span>O que aconteceu com o ATO?</span>
          <select id="cato-baixa-tipo" onchange="document.getElementById('cato-baixa-explica').textContent=({repasse:'${explicacoes.repasse}',devolucao:'${explicacoes.devolucao}',desistencia:'${explicacoes.desistencia}'})[this.value]||''">
            ${CATO_TIPOS_BAIXA_TELA.map(t=>`<option value="${t}" ${t===catoBaixa.tipo?'selected':''}>${catoEscape(CATO_TIPOS[t].label)}</option>`).join('')}
          </select>
          <small class="cato-dica" id="cato-baixa-explica">${catoEscape(explicacoes[catoBaixa.tipo]||'')}</small>
        </label>
        <label class="folha-field"><span>Data da saída *</span><input id="cato-baixa-data" type="date" value="${catoEscape(catoHoje())}" required></label>
        <label class="folha-field"><span>Observação</span><input id="cato-baixa-observacao" type="text" maxlength="500" placeholder="OPCIONAL" autocomplete="off"></label>
        ${catoArquivosHtml('cato-baixa-arquivos',true,'Comprovante da saída')}
      </div>
      <div class="folha-modal-foot">
        <button type="button" class="folha-btn secondary" onclick="catoFecharModais()">Cancelar</button>
        <button type="submit" class="folha-btn primary" id="cato-baixa-btn">Confirmar saída</button>
      </div>
    </form>
  </div>`;
}

function catoModalProgramarHtml(){
  if(catoProgramarId==null) return '';
  const item=catoPorId(catoProgramarId);
  if(!item) return '';
  return `<div class="folha-modal-backdrop" onclick="catoFecharBackdrop(event)">
    <form class="folha-modal cato-modal" onsubmit="catoConfirmarProgramar(event)">
      <div class="folha-modal-head">
        <div><span>Programar reembolso</span><h3>${catoEscape(item.cliente)}</h3></div>
        <button type="button" class="folha-icon-btn" onclick="catoFecharModais()" aria-label="Fechar">✕</button>
      </div>
      <div class="folha-form-grid">
        <div class="folha-field folha-field-wide cato-baixa-resumo">
          <div><small>Empreendimento</small><strong>${catoEscape(item.empreendimento||'—')}</strong></div>
          <div><small>Valor a reembolsar</small><strong>${catoEscape(catoFormatarMoeda(item.valor))}</strong></div>
        </div>
        <label class="folha-field"><span>Data do reembolso *</span><input id="cato-prog-data" type="date" min="${catoEscape(catoHoje())}" required></label>
        <label class="folha-field"><span>Telefone *</span><input id="cato-prog-telefone" type="tel" inputmode="tel" maxlength="15" oninput="if(typeof atoMascaraTelefone==='function')atoMascaraTelefone(this)" placeholder="(00) 00000-0000" autocomplete="off" required></label>
        <label class="folha-field"><span>Banco *</span><input id="cato-prog-banco" type="text" maxlength="100" placeholder="BANCO DO CLIENTE" autocomplete="off" required></label>
        <label class="folha-field"><span>Chave PIX *</span><input id="cato-prog-pix" type="text" maxlength="180" placeholder="CPF, e-mail, telefone ou chave" autocomplete="off" required></label>
        <div class="folha-field folha-field-wide cato-dica">O reembolso vai para o módulo Reembolsos de ATO com o valor cheio do ATO. O dinheiro continua na conta até alguém marcar como reembolsado por lá; aí a saída entra aqui sozinha.</div>
      </div>
      <div class="folha-modal-foot">
        <button type="button" class="folha-btn secondary" onclick="catoFecharModais()">Cancelar</button>
        <button type="submit" class="folha-btn primary" id="cato-prog-btn">Programar reembolso</button>
      </div>
    </form>
  </div>`;
}

function catoModalVinculoHtml(){
  if(catoVinculoId==null) return '';
  const saida=catoPorId(catoVinculoId);
  if(!saida) return '';
  const opcoes=catoEntradasParaVinculo(saida);
  const lista=opcoes.map(({item,mesmoNome,mesmoValor})=>`<option value="${catoEscape(item.id)}">${catoEscape(item.cliente)} · ${catoEscape(item.empreendimento||'—')} · ${catoEscape(catoFormatarMoeda(item.valor))} · ${catoEscape(catoFormatarData(item.dataMovimento))}${mesmoNome?' (mesmo nome)':''}${mesmoNome&&mesmoValor?' (mesmo valor)':''}</option>`).join('');
  return `<div class="folha-modal-backdrop" onclick="catoFecharBackdrop(event)">
    <form class="folha-modal cato-modal" onsubmit="catoConfirmarVinculo(event)">
      <div class="folha-modal-head">
        <div><span>Devolução de Reembolsos de ATO</span><h3>${catoEscape(saida.cliente||'Cliente')} · ${catoEscape(catoFormatarMoeda(saida.valor))}</h3></div>
        <button type="button" class="folha-icon-btn" onclick="catoFecharModais()" aria-label="Fechar">✕</button>
      </div>
      <div class="folha-form-grid">
        <div class="folha-field folha-field-wide cato-dica">Escolha o ATO que foi devolvido neste reembolso. Ele passa para "Devolvido ao cliente" e deixa de aparecer como aguardando repasse. Cada ATO só pode ter uma saída.</div>
        <label class="folha-field folha-field-wide"><span>ATO do cliente *</span>
          <select id="cato-vinculo-entrada" required>${lista?`<option value="">Escolha...</option>${lista}`:'<option value="">Nenhum ATO na conta</option>'}</select>
        </label>
      </div>
      <div class="folha-modal-foot">
        <button type="button" class="folha-btn secondary" onclick="catoFecharModais()">Cancelar</button>
        <button type="submit" class="folha-btn primary" id="cato-vinculo-btn" ${lista?'':'disabled'}>Vincular</button>
      </div>
    </form>
  </div>`;
}

function catoModalComprovantesHtml(){
  if(catoComprovantesId==null) return '';
  const item=catoPorId(catoComprovantesId);
  if(!item) return '';
  const lista=(item.comprovantes||[]).map(comp=>{
    const doReembolso=comp.bucket!=='conta-ato';
    return `<li>
      <div><strong title="${catoEscape(comp.nome)}">${catoEscape(comp.nome)}</strong><small>${catoEscape(catoFormatarTamanho(comp.tamanho))}${comp.enviadoPor?` · ${catoEscape(comp.enviadoPor)}`:''}${doReembolso?' · do Reembolso de ATO':''}</small></div>
      <span>
        <button type="button" class="folha-action cato-comp-btn" onclick="catoAbrirComprovante('${catoEscape(comp.id)}')">Abrir</button>
        ${doReembolso?'':`<button type="button" class="folha-action delete" onclick="catoRemoverComprovante('${catoEscape(comp.id)}')">Remover</button>`}
      </span>
    </li>`;
  }).join('');
  const podeAdicionar=!item.reembolsoAtoId;
  return `<div class="folha-modal-backdrop" onclick="catoFecharBackdrop(event)">
    <form class="folha-modal cato-modal" onsubmit="catoAdicionarComprovantes(event)">
      <div class="folha-modal-head">
        <div><span>Comprovantes · ${catoEscape(catoTipoMeta(item.tipo).label)}</span><h3>${catoEscape(item.cliente||catoTipoMeta(item.tipo).label)} · ${catoEscape(catoFormatarMoeda(item.valor))}</h3></div>
        <button type="button" class="folha-icon-btn" onclick="catoFecharModais()" aria-label="Fechar">✕</button>
      </div>
      <div class="folha-form-grid">
        <div class="folha-field folha-field-wide">
          ${lista?`<ul class="cato-comp-lista">${lista}</ul>`:`<div class="cato-dica">${item.reembolsoAtoId?'Anexe o comprovante desta devolução no módulo Reembolsos de ATO.':'Nenhum comprovante anexado ainda.'}</div>`}
        </div>
        ${podeAdicionar?catoArquivosHtml('cato-novos-comprovantes',true,'Adicionar comprovantes'):''}
      </div>
      <div class="folha-modal-foot">
        <button type="button" class="folha-btn secondary" onclick="catoFecharModais()">Fechar</button>
        ${podeAdicionar?'<button type="submit" class="folha-btn primary" id="cato-comp-add-btn">Anexar</button>':''}
      </div>
    </form>
  </div>`;
}

function renderContaAto(){
  const alvo=document.getElementById('conta-ato-content');
  if(!alvo) return;
  if(!catoPodeAcessar()){
    alvo.innerHTML='<div class="folha-locked"><div>🔒</div><strong>Acesso restrito</strong><span>Apenas Dono, Financeiro e Diretor podem consultar a Conta de ATO.</span></div>';
    return;
  }
  if(!catoCarregada&&!catoCarregando&&!catoErro) setTimeout(()=>catoGarantirDadosProtegidos(),0);
  else if(catoCarregada&&!catoCarregando&&Date.now()-catoUltimaCarga>30000) setTimeout(catoAtualizarSilencioso,0);

  const todos=catoLista();
  const filtros={mes:catoFiltroMes,tipo:catoFiltroTipo,situacao:catoFiltroSituacao,busca:catoBusca};
  const lista=catoFiltrar(todos,filtros);
  const saldo=catoSaldoEmConta(todos);
  const aguardando=catoAguardandoRepasse(todos);
  const programados=catoReembolsosProgramados(todos);
  const resumo=catoResumo(lista);
  const filtrando=catoFiltroMes!=='todos'||catoFiltroTipo!=='todos'||catoFiltroSituacao!=='todas'||!!catoBusca;
  const periodo=catoFiltroMes==='todos'?'todo o período':catoFormatarMes(catoFiltroMes);
  const meses=catoMesesDisponiveis(todos);

  const statusCarga=catoCarregando
    ? '<div class="folha-status loading"><span>⏳</span><div><strong>Carregando dados protegidos</strong><p>Validando sua sessão e buscando o extrato da Conta de ATO.</p></div></div>'
    : catoErro
      ? `<div class="folha-status error"><span>!</span><div><strong>Não foi possível carregar a Conta de ATO</strong><p>${catoEscape(catoErro)}</p></div><button type="button" class="folha-btn secondary" onclick="catoRecarregar()">Tentar novamente</button></div>`
      : '';

  const linhas=lista.map(item=>{
    const sinal=catoSinal(item);
    const desistiu=catoSituacaoDoItem(item)==='desistencia';
    const cliente=item.cliente
      ? `<button type="button" class="cato-cliente-link" onclick="catoVerCliente('${catoEscape(item.id)}')" title="Ver tudo deste cliente">${catoEscape(item.cliente)}</button>${desistiu?'<span class="cato-flag">DESISTIU</span>':''}`
      : `<span class="cato-nota">${item.tipo==='saldo_inicial'?'Saldo da conta na implantação':'—'}</span>`;
    return `<tr class="${desistiu?'cato-row-desistencia':''}">
      <td class="folha-nowrap">${catoEscape(catoFormatarData(item.dataMovimento))}</td>
      <td>${catoBadgeTipo(item)}</td>
      <td><div class="cato-cliente">${cliente}</div>${item.observacao?`<small class="cato-obs" title="${catoEscape(item.observacao)}">${catoEscape(item.observacao)}</small>`:''}</td>
      <td>${catoEscape(item.empreendimento||'—')}</td>
      <td>${catoEscape(item.construtora||'—')}</td>
      <td>${catoBadgeSituacao(item)}</td>
      <td class="folha-nowrap cato-valor ${sinal>0?'positivo':'negativo'}">${sinal>0?'+':'−'} ${catoEscape(catoFormatarMoeda(item.valor))}</td>
      <td>${catoCelulaComprovantes(item)}</td>
      <td>${catoAcoes(item)}</td>
    </tr>`;
  }).join('');

  const opcoesMes=['<option value="todos">Todos os meses</option>',...meses.map(m=>`<option value="${m}" ${m===catoFiltroMes?'selected':''}>${catoEscape(catoFormatarMes(m))}</option>`)].join('');
  const opcoesTipo=[['todos','Entradas e saídas'],['entradas','Só entradas'],['saidas','Só saídas'],['repasse','Repasses'],['devolucao','Devoluções'],['desistencia','Desistências'],['tarifa','Tarifas bancárias']]
    .map(([v,l])=>`<option value="${v}" ${v===catoFiltroTipo?'selected':''}>${catoEscape(l)}</option>`).join('');
  const opcoesSituacao=[['todas','Todas as situações'],...Object.entries(CATO_SITUACOES).map(([v,m])=>[v,m.label])]
    .map(([v,l])=>`<option value="${v}" ${v===catoFiltroSituacao?'selected':''}>${catoEscape(l)}</option>`).join('');

  alvo.innerHTML=`<div class="folha-shell cato-shell">
    <section class="folha-hero cato-hero">
      <div><span class="folha-eyebrow">CONTA SEPARADA · NÃO ENTRA NO FINANCEIRO</span><h2>Conta de ATO</h2><p>Entradas e saídas dos ATOs pagos pelos clientes, com comprovantes e saldo em conta.</p></div>
      <div class="cato-hero-actions">
        <button type="button" class="folha-btn primary" onclick="catoAbrirNovaEntrada()"><b>＋</b> Nova entrada</button>
        <button type="button" class="folha-btn secondary" onclick="catoAbrirNovaSaida()"><b>−</b> Nova saída</button>
      </div>
    </section>
    ${statusCarga}
    <section class="folha-kpis cato-kpis">
      <article class="accent"><span>SALDO EM CONTA</span><strong>${catoEscape(catoFormatarMoeda(saldo))}</strong><small>saldo inicial + entradas − saídas (total)</small></article>
      <article><span>ENTRADAS · ${catoEscape(periodo.toUpperCase())}</span><strong class="cato-positivo">${catoEscape(catoFormatarMoeda(resumo.entradas))}</strong><small>${filtrando?'conforme os filtros':'ATOs recebidos'}</small></article>
      <article><span>SAÍDAS · ${catoEscape(periodo.toUpperCase())}</span><strong class="cato-negativo">${catoEscape(catoFormatarMoeda(resumo.saidas))}</strong><small>${filtrando?'conforme os filtros':'repasses, devoluções, desistências e tarifas'}</small></article>
      <article><span>AGUARDANDO REPASSE</span><strong>${catoEscape(catoFormatarMoeda(aguardando.valor))}</strong><small>${aguardando.quantidade} ATO${aguardando.quantidade===1?'':'s'} lançado${aguardando.quantidade===1?'':'s'} ainda na conta${programados.quantidade?` · ${programados.quantidade} com reembolso programado (${catoEscape(catoFormatarMoeda(programados.valor))})`:''}</small></article>
    </section>
    <section class="folha-panel">
      <div class="folha-toolbar cato-toolbar">
        <div><h3>Extrato</h3><p>${lista.length} de ${todos.length} lançamento${todos.length===1?'':'s'}${filtrando?` · <button type="button" class="cato-limpar" onclick="catoLimparFiltros()">limpar filtros</button>`:''} · <span id="cato-carimbo">${catoEscape(catoCarimboTexto())}</span> <button type="button" class="cato-limpar" onclick="catoAtualizarAgora()" title="Buscar de novo os lançamentos">atualizar</button></p></div>
        <div class="ato-filters cato-filters">
          <select onchange="catoAtualizarFiltro('mes',this.value)" aria-label="Filtrar por mês">${opcoesMes}</select>
          <select onchange="catoAtualizarFiltro('tipo',this.value)" aria-label="Filtrar por tipo">${opcoesTipo}</select>
          <select onchange="catoAtualizarFiltro('situacao',this.value)" aria-label="Filtrar por situação">${opcoesSituacao}</select>
          <label class="folha-search"><span>⌕</span><input id="cato-busca" type="search" value="${catoEscape(catoBusca)}" oninput="catoAtualizarBusca(this.value)" placeholder="Buscar cliente, empreendimento ou construtora"></label>
          <button type="button" class="folha-btn secondary cato-export" onclick="catoExportarExcel()">Excel</button>
        </div>
      </div>
      <div class="folha-table-wrap">
        <table class="folha-table cato-table">
          <thead><tr><th>DATA</th><th>TIPO</th><th>CLIENTE</th><th>EMPREENDIMENTO</th><th>CONSTRUTORA</th><th>SITUAÇÃO DO ATO</th><th>VALOR</th><th>COMPROVANTES</th><th>AÇÕES</th></tr></thead>
          <tbody>${linhas||`<tr><td colspan="9"><div class="folha-empty"><span>${filtrando?'⌕':'＋'}</span><strong>${filtrando?'Nenhum lançamento neste filtro':'Nenhum lançamento ainda'}</strong><p>${filtrando?'Ajuste os filtros ou a busca.':'Use “Nova entrada” para registrar o primeiro ATO.'}</p></div></td></tr>`}</tbody>
        </table>
      </div>
      <div class="cato-rodape">
        ${resumo.saldoInicial?`<div><small>Saldo inicial</small><strong>${catoEscape(catoFormatarMoeda(resumo.saldoInicial))}</strong></div><span>+</span>`:''}
        <div><small>Entradas</small><strong class="cato-positivo">${catoEscape(catoFormatarMoeda(resumo.entradas))}</strong></div>
        <span>−</span>
        <div><small>Saídas</small><strong class="cato-negativo">${catoEscape(catoFormatarMoeda(resumo.saidas))}</strong></div>
        <span>=</span>
        <div class="cato-rodape-total"><small>${filtrando?'Resultado do filtro':'Saldo em conta'}</small><strong>${catoEscape(catoFormatarMoeda(resumo.resultado))}</strong></div>
      </div>
    </section>
  </div>${catoModalMovimentoHtml()}${catoModalBaixaHtml()}${catoModalComprovantesHtml()}${catoModalVinculoHtml()}${catoModalProgramarHtml()}`;
}

zRegisterModule('contaAto',{
  renderContaAto,
  catoSaldoEmConta,
  catoAguardandoRepasse,
  catoResumo,
  catoFiltrar,
  catoValidarMovimento,
  catoGarantirDadosProtegidos,
  catoPreCarregar,
  catoResetarCargaProtegida,
  catoMarcarDesatualizada,
  catoReembolsosProgramados,
  catoValidarProgramacao,
  catoAtualizarSilencioso,
  catoExportarExcel
});
