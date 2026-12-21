/* Tema claro / escuro do Zelony.
 *
 * O sistema nasceu escuro (preto e dourado) e tem muitas cores fixas espalhadas
 * pelo CSS e pelos templates dos módulos. Em vez de duplicar milhares de regras
 * à mão, este arquivo gera o tema claro na hora em que ele é ligado:
 *  - lê todas as folhas de estilo da página (styles.css, <style> do index e os
 *    <style> que os módulos injetam) e cria uma cópia de cada regra de cor com o
 *    prefixo html[data-theme="light"], trocando fundos escuros por claros e
 *    textos claros por escuros;
 *  - faz o mesmo com cores escritas direto no atributo style dos elementos;
 *  - por fim aplica a paleta clara (variáveis) e alguns ajustes finos.
 * O tema escuro continua sendo o padrão e não é tocado: voltar para o escuro
 * só tira o atributo data-theme e devolve os estilos originais.
 * A escolha fica salva no aparelho, separada por usuário.
 */
(function () {
  'use strict';

  var ATTR = 'data-theme';
  var PREFIXO = 'html[data-theme="light"]';
  var CHAVE = 'zelony-tema';
  var STYLE_ID = 'z-tema-claro-gerado';

  // ---------- cores ----------
  var NOMES = { white: [255, 255, 255, 1], black: [0, 0, 0, 1] };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var h = 0, s = 0, l = (max + min) / 2;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h /= 6;
    }
    return [h, s, l];
  }

  function hslToRgb(h, s, l) {
    function f(p, q, t) {
      if (t < 0) t += 1; if (t > 1) t -= 1;
      if (t < 1 / 6) return p + (q - p) * 6 * t;
      if (t < 1 / 2) return q;
      if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
      return p;
    }
    var r, g, b;
    if (s === 0) { r = g = b = l; } else {
      var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
      r = f(p, q, h + 1 / 3); g = f(p, q, h); b = f(p, q, h - 1 / 3);
    }
    return [Math.round(r * 255), Math.round(g * 255), Math.round(b * 255)];
  }

  function parseCor(txt) {
    var t = txt.trim().toLowerCase();
    if (NOMES[t]) return NOMES[t].slice();
    var m;
    if ((m = /^#([0-9a-f]{3,8})$/.exec(t))) {
      var hx = m[1];
      if (hx.length === 3 || hx.length === 4) hx = hx.split('').map(function (c) { return c + c; }).join('');
      if (hx.length !== 6 && hx.length !== 8) return null;
      return [parseInt(hx.slice(0, 2), 16), parseInt(hx.slice(2, 4), 16), parseInt(hx.slice(4, 6), 16), hx.length === 8 ? parseInt(hx.slice(6, 8), 16) / 255 : 1];
    }
    if ((m = /^rgba?\(([^)]*)\)$/.exec(t))) {
      var p = m[1].split(/[\s,\/]+/).filter(Boolean);
      if (p.length < 3) return null;
      var a = p.length > 3 ? (p[3].indexOf('%') > -1 ? parseFloat(p[3]) / 100 : parseFloat(p[3])) : 1;
      return [parseFloat(p[0]), parseFloat(p[1]), parseFloat(p[2]), a];
    }
    return null;
  }

  function fmtCor(rgb, a) {
    a = Math.round(a * 1000) / 1000;
    if (a >= 1) return '#' + rgb.map(function (v) { return ('0' + clamp(Math.round(v), 0, 255).toString(16)).slice(-2); }).join('');
    return 'rgba(' + rgb.map(function (v) { return clamp(Math.round(v), 0, 255); }).join(',') + ',' + a + ')';
  }

  // Tom quente usado nos neutros claros (marfim), para combinar com o dourado.
  var HUE_MARFIM = 40 / 360;

  // Fundo, borda e preenchimento: escuro vira claro; claro e colorido ficam.
  function mapFundo(c) {
    var hsl = rgbToHsl(c[0], c[1], c[2]), h = hsl[0], s = hsl[1], l = hsl[2], a = c[3];
    if (l > 0.85 && a < 0.6) return [hslToRgb(HUE_MARFIM, 0.35, 0.18), a * 0.9]; // véu branco -> véu escuro
    if (l < 0.4 && (l < 0.22 || s < 0.35)) { // escuro de verdade (cor forte, como botão verde, fica)
      if (a <= 0.4) return [[90, 66, 20], Math.max(a * 0.16, 0.025)]; // fundo rebaixado vira tom de areia
      if (a < 0.6 || (a < 1 && l < 0.03)) return null; // véu escuro de modal fica como está
      var nl = l <= 0.06 ? 0.955 : clamp(1.01 - (l - 0.08) * 0.55, 0.84, 1);
      var ns = s < 0.15 ? 0.3 : clamp(s * 0.7, 0.2, 0.7);
      var nh = s < 0.15 ? HUE_MARFIM : h;
      if (nl >= 0.995) return [[255, 255, 255], a];
      return [hslToRgb(nh, ns, nl), a];
    }
    return null;
  }

  // Texto e ícone: claro vira escuro; dourado e cores médias escurecem um pouco.
  function mapTexto(c) {
    var hsl = rgbToHsl(c[0], c[1], c[2]), h = hsl[0], s = hsl[1], l = hsl[2], a = c[3];
    if (l > 0.55) {
      var nl = clamp(1.05 - l, 0.1, 0.42);
      if (s < 0.15) return [hslToRgb(HUE_MARFIM, 0.12, nl), a];
      return [hslToRgb(h, clamp(s, 0, 0.75), Math.min(nl, 0.31)), a];
    }
    if (l >= 0.4 && s > 0.3) return [hslToRgb(h, s, 0.31), a];
    return null;
  }

  // Sombra: preta e pesada vira leve e quente.
  function mapSombra(c) {
    var hsl = rgbToHsl(c[0], c[1], c[2]), l = hsl[2], a = c[3];
    if (l < 0.25) return [[90, 66, 20], Math.min(a * 0.32, 0.16)];
    if (l > 0.85 && a < 0.6) return [[255, 255, 255], a]; // brilho branco fica
    return null;
  }

  // Variável de cor solta: decide pelo próprio valor.
  function mapVariavel(c) {
    var l = rgbToHsl(c[0], c[1], c[2])[2], s = rgbToHsl(c[0], c[1], c[2])[1];
    if (l < 0.4 || (l > 0.85 && c[3] < 0.6)) return mapFundo(c);
    if (c[3] >= 0.6 && s > 0.2) return mapTexto(c);
    if (c[3] >= 0.6 && l > 0.8) return mapTexto(c);
    return null;
  }

  var RE_COR = /#[0-9a-fA-F]{3,8}\b|rgba?\([^)]*\)|\b(?:white|black)\b/g;

  function trocarCores(valor, fn) {
    return valor.replace(RE_COR, function (m) {
      var c = parseCor(m);
      if (!c) return m;
      var r = fn(c);
      return r ? fmtCor(r[0], r[1]) : m;
    });
  }

  function temCorFundoColorida(valor) {
    var achou = false;
    (valor.match(RE_COR) || []).forEach(function (m) {
      var c = parseCor(m);
      if (!c || c[3] < 0.6) return;
      var hsl = rgbToHsl(c[0], c[1], c[2]);
      if (hsl[2] >= 0.3 && hsl[2] <= 0.75 && hsl[1] > 0.3) achou = true;
    });
    return achou || /var\(--(gold|danger|success)[^)]*\)/.test(valor);
  }

  // ---------- declarações ----------
  function propCor(p) {
    return /^(color|background|border|outline|box-shadow|text-shadow|fill|stroke|caret-color|text-decoration|column-rule|-webkit-text-fill-color|-webkit-text-stroke|accent-color|scrollbar-color)/.test(p) || p.indexOf('--') === 0;
  }

  function separar(txt, sep) {
    var out = [], prof = 0, atual = '', aspas = null;
    for (var i = 0; i < txt.length; i++) {
      var ch = txt[i];
      if (aspas) { atual += ch; if (ch === aspas && txt[i - 1] !== '\\') aspas = null; continue; }
      if (ch === '"' || ch === "'") { aspas = ch; atual += ch; continue; }
      if (ch === '(' || ch === '[') prof++;
      else if (ch === ')' || ch === ']') prof--;
      if (ch === sep && prof === 0) { out.push(atual); atual = ''; continue; }
      atual += ch;
    }
    if (atual.trim()) out.push(atual);
    return out;
  }

  function lerDecls(txt) {
    return separar(txt, ';').map(function (d) {
      var i = d.indexOf(':');
      if (i < 0) return null;
      var prop = d.slice(0, i).trim(), val = d.slice(i + 1).trim(), imp = '';
      var m = /\s*!\s*important\s*$/i.exec(val);
      if (m) { imp = ' !important'; val = val.slice(0, m.index); }
      return { prop: prop.toLowerCase().indexOf('--') === 0 ? prop : prop.toLowerCase(), val: val, imp: imp };
    }).filter(Boolean);
  }

  // Devolve as declarações já convertidas (todas as de cor, mesmo sem mudança,
  // para manter a ordem da cascata) ou null se a regra não mexe com cor.
  function converterDecls(decls, ehRaiz) {
    var fundoColorido = decls.some(function (d) { return /^background/.test(d.prop) && temCorFundoColorida(d.val); });
    var out = [], mudou = false;
    decls.forEach(function (d) {
      if (!propCor(d.prop)) return;
      if (d.prop.indexOf('--') === 0 && ehRaiz) return; // paleta da raiz é definida à mão
      var v = d.val;
      if (d.prop === 'color-scheme') v = v.replace(/\bdark\b/g, 'light');
      else if (d.prop.indexOf('--') === 0) v = trocarCores(v, mapVariavel);
      else if (/shadow/.test(d.prop)) v = trocarCores(v, mapSombra);
      else if (/^(color|fill|stroke|caret-color|text-decoration|-webkit-text-fill-color|-webkit-text-stroke|accent-color)/.test(d.prop)) {
        // texto claro sobre botão dourado/colorido continua claro
        if (!(fundoColorido && /^(color|fill|stroke|-webkit-text-fill-color)$/.test(d.prop))) v = trocarCores(v, mapTexto);
      } else if (d.prop === 'scrollbar-color') v = trocarCores(v, mapFundo);
      else v = trocarCores(v, mapFundo);
      if (v !== d.val) mudou = true;
      out.push(d.prop + ':' + v + d.imp);
    });
    return out.length ? { decls: out, mudou: mudou } : null;
  }

  function prefixarSeletor(sel) {
    return separar(sel, ',').map(function (s) {
      s = s.trim();
      if (!s) return s;
      if (/^:root\b/.test(s)) return PREFIXO + s.slice(5);
      if (/^html\b/.test(s)) return PREFIXO + s.slice(4);
      return PREFIXO + ' ' + s;
    }).join(',');
  }

  function converterRegras(regras, saida) {
    for (var i = 0; i < regras.length; i++) {
      var r = regras[i];
      try {
        if (r.type === 1) { // CSSStyleRule
          var sel = r.selectorText;
          // Regra já escrita à mão para um tema (html[data-theme=...]): fica como está.
          // Converter de novo transformava o fundo claro do CRM em escuro.
          if (/\[data-theme/.test(sel)) continue;
          var ehRaiz = /^\s*(:root|html)\s*$/.test(sel);
          var conv = converterDecls(lerDecls(r.style.cssText), ehRaiz);
          if (conv) saida.push(prefixarSeletor(sel) + '{' + conv.decls.join(';') + '}');
        } else if (r.type === 4 || r.type === 12) { // @media / @supports
          var dentro = [];
          converterRegras(r.cssRules, dentro);
          if (dentro.length) saida.push('@' + (r.type === 4 ? 'media ' + r.media.mediaText : 'supports ' + r.conditionText) + '{' + dentro.join('\n') + '}');
        }
      } catch (e) { /* regra que o navegador não deixa ler: ignora */ }
    }
  }

  var folhasFeitas = typeof WeakSet === 'function' ? new WeakSet() : null;
  var cacheTexto = {};
  var partesDinamicas = [];

  function cssDaFolha(folha) {
    var regras;
    try { regras = folha.cssRules; } catch (e) { return ''; } // fonte externa (Google Fonts)
    if (!regras) return '';
    var saida = [];
    converterRegras(regras, saida);
    return saida.join('\n');
  }

  function processarStyleTag(el) {
    if (!el.sheet || el.id === STYLE_ID || el.id === 'z-tema-claro-fino') return;
    if (folhasFeitas && folhasFeitas.has(el.sheet)) return;
    if (folhasFeitas) folhasFeitas.add(el.sheet);
    var chave = el.textContent || '';
    if (cacheTexto[chave] !== undefined) return;
    cacheTexto[chave] = cssDaFolha(el.sheet);
    if (cacheTexto[chave]) { partesDinamicas.push(cacheTexto[chave]); agendarEscrita(); }
  }

  var escritaPendente = false;
  function agendarEscrita() {
    if (escritaPendente) return;
    escritaPendente = true;
    Promise.resolve().then(function () { escritaPendente = false; escreverGerado(); });
  }

  var cssBase = null;
  function escreverGerado() {
    var el = document.getElementById(STYLE_ID);
    if (!el) {
      el = document.createElement('style');
      el.id = STYLE_ID;
      // Fica ANTES do styles.css: assim uma regra escrita à mão para o tema claro
      // (html[data-theme="light"] ...) vence a cópia gerada de mesma força.
      var cab = document.head || document.documentElement;
      if (cab.insertBefore && cab.firstChild) cab.insertBefore(el, cab.firstChild);
      else cab.appendChild(el);
    }
    el.textContent = cssBase + '\n' + partesDinamicas.join('\n');
    garantirAjustesFinos();
  }

  function gerarBase() {
    if (cssBase !== null) return;
    var partes = [];
    for (var i = 0; i < document.styleSheets.length; i++) {
      var f = document.styleSheets[i];
      var dono = f.ownerNode;
      if (dono && (dono.id === STYLE_ID || dono.id === 'z-tema-claro-fino')) continue;
      if (folhasFeitas) folhasFeitas.add(f);
      if (dono && dono.tagName === 'STYLE') cacheTexto[dono.textContent || ''] = '';
      partes.push(cssDaFolha(f));
    }
    cssBase = partes.join('\n');
    escreverGerado();
  }

  // ---------- estilos inline ----------
  var originais = typeof WeakMap === 'function' ? new WeakMap() : null;
  var convertidos = [];

  function converterInline(el) {
    if (!originais || !el.getAttribute) return;
    var st = el.getAttribute('style');
    if (!st || !RE_COR.test(st)) { RE_COR.lastIndex = 0; return; }
    RE_COR.lastIndex = 0;
    var reg = originais.get(el);
    if (reg && reg.novo === st) return;
    var conv = converterDecls(lerDecls(st), false);
    if (!conv || !conv.mudou) return;
    var novoDecls = {};
    lerDecls(conv.decls.join(';')).forEach(function (d) { novoDecls[d.prop] = d.val + d.imp; });
    var final = lerDecls(st).map(function (d) {
      return d.prop + ':' + (novoDecls[d.prop] !== undefined ? novoDecls[d.prop] : d.val + d.imp);
    }).join(';');
    originais.set(el, { orig: st, novo: final });
    if (!reg) convertidos.push(el);
    el.setAttribute('style', final);
  }

  function converterArvore(raiz) {
    if (!raiz || raiz.nodeType !== 1) return;
    if (raiz.tagName === 'STYLE') { processarStyleTag(raiz); return; }
    if (raiz.hasAttribute('style')) converterInline(raiz);
    var lista = raiz.querySelectorAll('[style],style');
    for (var i = 0; i < lista.length; i++) {
      if (lista[i].tagName === 'STYLE') processarStyleTag(lista[i]);
      else converterInline(lista[i]);
    }
  }

  function restaurarInline() {
    convertidos.forEach(function (el) {
      var reg = originais.get(el);
      if (reg && el.getAttribute('style') === reg.novo) el.setAttribute('style', reg.orig);
      originais.delete(el);
    });
    convertidos = [];
  }

  var observador = null;
  function ligarObservador() {
    if (observador || typeof MutationObserver !== 'function') return;
    observador = new MutationObserver(function (muts) {
      if (!temaClaroAtivo()) return;
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        if (m.type === 'attributes') converterInline(m.target);
        else for (var j = 0; j < m.addedNodes.length; j++) converterArvore(m.addedNodes[j]);
      }
    });
    observador.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  }

  // ---------- paleta clara e ajustes finos ----------
  var AJUSTES = [
    PREFIXO + '{color-scheme:light;',
    '--bg-main:#F4F1EA;--bg-card:#FFFFFF;--bg-card-soft:#FAF7F0;',
    '--gold:#B0841F;--gold-l:#8F6A12;--gold-light:#8F6A12;',
    '--gold-bg:rgba(176,132,31,0.10);--gold-bd:rgba(176,132,31,0.36);',
    '--white-warm:#1E1A12;--text-muted:#6E6656;',
    '--tx:#1E1A12;--ts:#4A4030;--tm:#77705F;',
    '--bg:#FFFFFF;--bg2:#F7F4EE;--bg3:#F2EDE3;--bg4:#E9E2D3;',
    '--bd:rgba(150,112,30,0.20);--bs:rgba(150,112,30,0.36);',
    '--danger:#B94A3A;--success:#1F8A5B;}',
    PREFIXO + ' body,' + PREFIXO + ' .app,' + PREFIXO + ' .main,' + PREFIXO + ' .content,' + PREFIXO + ' .page{',
    'background:radial-gradient(circle at top left,rgba(201,154,46,0.07),transparent 26%),var(--bg-main);}',
    PREFIXO + ' .topbar{background:#FFFFFF;border-bottom:1px solid rgba(150,112,30,0.16);box-shadow:0 1px 0 rgba(150,112,30,0.06),0 6px 18px rgba(90,66,20,0.05);}',
    PREFIXO + ' .sidebar{background:#FFFFFF;border-right:1px solid rgba(150,112,30,0.14);box-shadow:none;}',
    PREFIXO + ' .sb-item{color:#5A4E38;}',
    PREFIXO + ' .sb-item:hover,' + PREFIXO + ' .sb-item.active{color:#8F6A12;}',
    PREFIXO + ' *::-webkit-scrollbar-track{background:rgba(90,66,20,0.05);}',
    PREFIXO + ' *::-webkit-scrollbar-thumb{background:linear-gradient(180deg,rgba(201,154,46,0.7),rgba(150,112,30,0.8));border:2px solid #F4F1EA;}',
    PREFIXO + ' *{scrollbar-color:rgba(176,132,31,0.6) rgba(90,66,20,0.05);}',
    PREFIXO + ' input,' + PREFIXO + ' select,' + PREFIXO + ' textarea{color-scheme:light;}',
    PREFIXO + ' .tb-logo{color:#9A7216;}',
    PREFIXO + ' .z-tema-toggle button.on{color:#FFFFFF;box-shadow:0 2px 6px rgba(150,112,30,0.25);}'
  ].join('');

  // Botão de alternar (fica na barra do topo).
  var CSS_BOTAO = [
    '.z-tema-toggle{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:999px;border:1px solid var(--gold-bd);background:var(--gold-bg);flex-shrink:0;}',
    '.z-tema-toggle button{width:26px;height:24px;border:none;border-radius:999px;background:transparent;display:flex;align-items:center;justify-content:center;cursor:pointer;color:var(--tm);padding:0;}',
    '.z-tema-toggle button svg{width:14px;height:14px;}',
    '.z-tema-toggle button:hover{color:var(--gold-l);}',
    '.z-tema-toggle button.on{background:var(--gold);color:#171512;box-shadow:0 2px 8px rgba(0,0,0,0.18);}',
    // celular: um botão só, que mostra o tema para onde vai
    '@media (max-width:820px){.tb-right>.z-tema-toggle{width:44px!important;min-width:44px;height:44px;flex:0 0 44px;padding:0;border-radius:12px;justify-content:center;}',
    '.z-tema-toggle button{width:42px;height:42px;}.z-tema-toggle button.on{display:none;}.z-tema-toggle button svg{width:18px;height:18px;}.z-tema-toggle button:not(.on){color:var(--gold-l);}}'
  ].join('');

  function garantirAjustesFinos() {
    var el = document.getElementById('z-tema-claro-fino');
    if (!el) {
      el = document.createElement('style');
      el.id = 'z-tema-claro-fino';
      el.textContent = AJUSTES;
    }
    // sempre por último, para vencer o que foi gerado
    (document.head || document.documentElement).appendChild(el);
  }

  // ---------- preferência ----------
  function idUsuario() {
    try { return (typeof usuarioLogado !== 'undefined' && usuarioLogado && (usuarioLogado.id || usuarioLogado.email)) || ''; } catch (e) { return ''; }
  }
  function lerPreferencia(uid) {
    try {
      if (uid) { var v = localStorage.getItem(CHAVE + ':' + uid); if (v) return v; }
      return localStorage.getItem(CHAVE) || 'dark';
    } catch (e) { return 'dark'; }
  }
  function salvarPreferencia(tema) {
    try {
      localStorage.setItem(CHAVE, tema);
      var uid = idUsuario();
      if (uid) localStorage.setItem(CHAVE + ':' + uid, tema);
    } catch (e) { /* sem localStorage */ }
  }

  function temaClaroAtivo() { return document.documentElement.getAttribute(ATTR) === 'light'; }

  function aplicarTema(tema) {
    var claro = tema === 'light';
    if (claro) {
      gerarBase();
      ligarObservador();
      document.documentElement.setAttribute(ATTR, 'light');
      if (document.body) converterArvore(document.body);
    } else {
      document.documentElement.removeAttribute(ATTR);
      restaurarInline();
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', claro ? '#F4F1EA' : '#0B0B0B');
    atualizarBotoes();
  }

  function zDefinirTema(tema) {
    tema = tema === 'light' ? 'light' : 'dark';
    salvarPreferencia(tema);
    aplicarTema(tema);
  }

  function zTemaAtual() { return temaClaroAtivo() ? 'light' : 'dark'; }

  // Chamado depois do login: cada pessoa tem a sua escolha.
  function zAplicarTemaDoUsuario() {
    var uid = idUsuario();
    var pref = lerPreferencia(uid);
    if (pref !== zTemaAtual()) aplicarTema(pref);
    try { if (uid) localStorage.setItem(CHAVE, pref); } catch (e) {}
  }

  var SVG_SOL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  var SVG_LUA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  function htmlBotao() {
    return '<button type="button" data-tema="light" title="Tema claro" aria-label="Tema claro">' + SVG_SOL + '</button>' +
      '<button type="button" data-tema="dark" title="Tema escuro" aria-label="Tema escuro">' + SVG_LUA + '</button>';
  }

  function atualizarBotoes() {
    var atual = zTemaAtual();
    var bs = document.querySelectorAll('.z-tema-toggle button');
    for (var i = 0; i < bs.length; i++) {
      var on = bs[i].getAttribute('data-tema') === atual;
      bs[i].classList.toggle('on', on);
      bs[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function montarBotoes() {
    var alvos = document.querySelectorAll('[data-z-tema-toggle]');
    for (var i = 0; i < alvos.length; i++) {
      var el = alvos[i];
      if (el.getAttribute('data-montado')) continue;
      el.setAttribute('data-montado', '1');
      el.classList.add('z-tema-toggle');
      el.setAttribute('role', 'group');
      el.setAttribute('aria-label', 'Alternar tema');
      el.title = 'Alternar tema';
      el.innerHTML = htmlBotao();
      el.addEventListener('click', function (ev) {
        var b = ev.target.closest('button[data-tema]');
        if (b) zDefinirTema(b.getAttribute('data-tema'));
      });
    }
    atualizarBotoes();
  }

  function injetarCssBotao() {
    var el = document.createElement('style');
    el.id = 'z-tema-botao';
    el.textContent = CSS_BOTAO;
    (document.head || document.documentElement).appendChild(el);
  }

  window.zDefinirTema = zDefinirTema;
  window.zTemaAtual = zTemaAtual;
  window.zAplicarTemaDoUsuario = zAplicarTemaDoUsuario;
  window.zTemaInterno = { mapFundo: mapFundo, mapTexto: mapTexto, mapSombra: mapSombra, parseCor: parseCor, fmtCor: fmtCor, converterDecls: converterDecls, lerDecls: lerDecls, prefixarSeletor: prefixarSeletor, converterRegras: converterRegras };

  injetarCssBotao();
  if (lerPreferencia('') === 'light') aplicarTema('light');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { montarBotoes(); if (temaClaroAtivo()) converterArvore(document.body); });
  else montarBotoes();
})();
