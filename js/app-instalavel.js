/* Zelony instalado no celular, pelo navegador.
 *  - registra o sw.js (só a página de "sem conexão"; nada do sistema fica em cache);
 *  - mostra "Instalar o app" no menu e no login, só no celular e fora do app;
 *  - no app aberto há muito tempo, avisa quando existe versão nova.
 */
(function () {
  'use strict';

  var INTERVALO_VERSAO = 10 * 60 * 1000;
  var scriptAtual = document.currentScript;
  var versaoAberta = (String(scriptAtual && scriptAtual.src || '').match(/[?&]v=([\w.]+)/) || [])[1] || '';
  var convite = null;
  var ultimaChecagem = Date.now();

  function zAppInstalado() {
    return navigator.standalone === true ||
      !!(window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  }

  function zAppPlataforma(ua, toques) {
    ua = String(ua || '');
    // O iPad se apresenta como Mac; a tela de toque é o que diferencia.
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && toques > 1)) return 'ios';
    if (/Android/i.test(ua)) return 'android';
    return 'computador';
  }

  // Navegador de dentro do Instagram, Facebook etc. não consegue instalar.
  function zAppNavegadorEmbutido(ua) {
    return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|; wv\)/i.test(String(ua || ''));
  }

  function zAppPassos(plataforma, embutido) {
    if (embutido) {
      return [
        'Toque no menu desta janela (três pontinhos).',
        plataforma === 'ios' ? 'Escolha <b>Abrir no Safari</b>.' : 'Escolha <b>Abrir no Chrome</b>.',
        'No navegador, toque de novo em <b>Instalar o app</b>.'
      ];
    }
    if (plataforma === 'ios') {
      return [
        'Toque em <b>Compartilhar</b> (quadrado com a seta para cima). Se não aparecer, toque antes nos três pontinhos.',
        'Role a lista e toque em <b>Adicionar à Tela de Início</b>.',
        'Se aparecer a opção <b>Abrir como App da Web</b>, deixe ligada e toque em <b>Adicionar</b>.',
        'Abra pelo ícone do Zelony e entre com seu e-mail e senha.'
      ];
    }
    return [
      'Toque no menu do navegador (três pontinhos).',
      'Toque em <b>Instalar app</b> ou <b>Adicionar à tela inicial</b>.',
      'Confirme em <b>Instalar</b> e abra pelo ícone do Zelony.'
    ];
  }

  function atualizarBotoes() {
    var mostrar = !zAppInstalado() && zAppPlataforma(navigator.userAgent, navigator.maxTouchPoints) !== 'computador';
    document.querySelectorAll('[data-app-instalar]').forEach(function (b) { b.hidden = !mostrar; });
  }

  function fecharPassos() {
    var el = document.getElementById('app-passos');
    if (el) el.remove();
  }

  function abrirPassos() {
    fecharPassos();
    var ua = navigator.userAgent;
    var passos = zAppPassos(zAppPlataforma(ua, navigator.maxTouchPoints), zAppNavegadorEmbutido(ua));
    var el = document.createElement('div');
    el.id = 'app-passos';
    el.className = 'app-passos';
    el.innerHTML = '<div class="app-passos-cx" role="dialog" aria-modal="true" aria-labelledby="app-passos-t">' +
      '<div class="app-passos-top"><img src="/assets/app/icone-192.png" alt="" width="48" height="48">' +
      '<div><h2 id="app-passos-t">Instalar o Zelony</h2><p>Abre pelo ícone, em tela cheia.</p></div></div>' +
      '<ol>' + passos.map(function (p) { return '<li><span>' + p + '</span></li>'; }).join('') + '</ol>' +
      '<button type="button" class="app-passos-ok">Entendi</button></div>';
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('.app-passos-ok')) fecharPassos();
    });
    document.body.appendChild(el);
    el.querySelector('.app-passos-ok').focus();
  }

  function zAppInstalar() {
    if (typeof window.fecharMenuMobile === 'function') window.fecharMenuMobile();
    if (!convite) { abrirPassos(); return; }
    var c = convite;
    convite = null; // o navegador só deixa usar cada convite uma vez
    c.prompt();
  }

  function mostrarAvisoVersao() {
    if (document.getElementById('app-versao')) return;
    var el = document.createElement('div');
    el.id = 'app-versao';
    el.className = 'app-versao';
    el.setAttribute('role', 'status');
    el.innerHTML = '<span>Tem uma versão nova do Zelony.</span><button type="button">Atualizar</button>';
    el.querySelector('button').addEventListener('click', function () { window.location.reload(); });
    document.body.appendChild(el);
  }

  // O celular deixa o app aberto por dias; sem isto a pessoa ficaria na versão antiga.
  async function checarVersao() {
    if (!versaoAberta || !zAppInstalado() || document.visibilityState !== 'visible') return;
    if (Date.now() - ultimaChecagem < INTERVALO_VERSAO) return;
    ultimaChecagem = Date.now();
    try {
      var r = await fetch('/version.json?_=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) return;
      var nova = String((await r.json()).version || '');
      if (nova && nova !== versaoAberta) mostrarAvisoVersao();
    } catch (e) { /* sem conexão: tenta na próxima vez */ }
  }

  window.addEventListener('beforeinstallprompt', function (e) {
    // No computador o navegador segue com o comportamento dele.
    if (zAppPlataforma(navigator.userAgent, navigator.maxTouchPoints) === 'computador') return;
    e.preventDefault();
    convite = e;
  });
  window.addEventListener('appinstalled', function () {
    convite = null;
    document.querySelectorAll('[data-app-instalar]').forEach(function (b) { b.hidden = true; });
  });
  document.addEventListener('visibilitychange', checarVersao);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') fecharPassos(); });
  document.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('[data-app-instalar]')) zAppInstalar();
  });

  atualizarBotoes();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(function (e) {
        console.warn('[app] service worker não registrado:', e && e.message);
      });
    });
  }

  window.zAppInstalado = zAppInstalado;
  window.zAppPlataforma = zAppPlataforma;
  window.zAppNavegadorEmbutido = zAppNavegadorEmbutido;
  window.zAppPassos = zAppPassos;
})();
