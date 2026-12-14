const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const ler = p => fs.readFileSync(path.join(root, p), 'utf8').replace(/\r\n/g, '\n');
const usuariosSource = ler('js/usuarios.js');
const mappersSource = ler('js/supabase-mappers.js');
const etapaSource = ler('supabase/functions/zapi-venda-etapa/index.ts');

function sourceFunction(source, name) {
  const declarations = [...source.matchAll(new RegExp('^(?:async )?function ' + name + '\\(', 'gm'))];
  assert.ok(declarations.length, `Funcao nao encontrada: ${name}`);
  const start = declarations.at(-1).index;
  let depth = 0, started = false;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '{') { depth++; started = true; }
    if (source[i] === '}') depth--;
    if (started && depth === 0) return source.slice(start, i + 1);
  }
  throw new Error(`Fim da funcao nao encontrado: ${name}`);
}

function contexto(extra = {}) {
  const ctx = vm.createContext({ ...extra });
  ['usuarioTelefoneValido', 'usuarioCadastroPendencias', 'usuarioCadastroIncompleto', 'usuarioQtdVendas']
    .forEach(n => vm.runInContext(sourceFunction(usuariosSource, n), ctx));
  return ctx;
}

test('telefone valido exige DDD + 8 ou 9 digitos', () => {
  const c = contexto();
  ['(41) 99812-3344', '41998123344', '+55 41 99812-3344', '(41) 3333-4444'].forEach(t => assert.equal(c.usuarioTelefoneValido(t), true, t));
  ['0', '', '99812-3344', '12345', '041 99812-3344', null].forEach(t => assert.equal(c.usuarioTelefoneValido(t), false, String(t)));
});

test('cadastro incompleto aponta telefone, conta e Pix', () => {
  const c = contexto();
  const completo = { tel: '(41) 99812-3344', banco: 'Nubank', conta: '1-0', pixTipo: 'CPF', pix: '1' };
  assert.equal(c.usuarioCadastroIncompleto(completo), false);
  assert.deepEqual([...c.usuarioCadastroPendencias({ ...completo, tel: '0' })], ['telefone']);
  assert.deepEqual([...c.usuarioCadastroPendencias({ tel: '', banco: '', conta: '', pix: '' })], ['telefone', 'conta', 'Pix']);
});

test('exclusao fica travada para quem aparece em venda', () => {
  const c = contexto({
    VENDAS: [{ corretor: 'Lucas Ferreira' }, { gerente: 'LUCAS FERREIRA', distratada: true }, { corretor: 'Ana Prado' }],
    campoVendaBatePessoa: (campo, u) => String(campo || '').toLowerCase() === String(u.nome).toLowerCase(),
  });
  assert.equal(c.usuarioQtdVendas({ id: 1, nome: 'Lucas Ferreira' }), 2);
  assert.equal(c.usuarioQtdVendas({ id: 2, nome: 'Novo Corretor' }), 0);
  const excluir = sourceFunction(usuariosSource, 'excluirUsuario');
  assert.ok(excluir.indexOf('usuarioQtdVendas') < excluir.indexOf('dbExcluirUsuario'));
  assert.ok(excluir.indexOf('usuarioQtdVendas') < excluir.indexOf('confirm('));
});

test('recebe_whatsapp: so grava false quando desligado e nao sobrescreve quando ausente', () => {
  const ctx = vm.createContext({ normalizarCampoSistema: v => v, normalizarDataUsuarioCampo: v => v || '', normalizarUsuarioHistoricoStatus: v => v || [] });
  vm.runInContext(sourceFunction(mappersSource, 'mapUsuarioIn'), ctx);
  vm.runInContext(sourceFunction(mappersSource, 'mapUsuarioOut'), ctx);
  assert.equal(ctx.mapUsuarioIn({ recebe_whatsapp: false }).recebeWhatsapp, false);
  assert.equal(ctx.mapUsuarioIn({ recebe_whatsapp: true }).recebeWhatsapp, true);
  assert.equal('recebeWhatsapp' in ctx.mapUsuarioIn({}), false);
  assert.equal(ctx.mapUsuarioOut({ recebeWhatsapp: false }).recebe_whatsapp, false);
  assert.equal('recebe_whatsapp' in ctx.mapUsuarioOut({}), false);
  assert.equal(ctx.mapUsuarioOut({ recebeWhatsapp: true }).recebe_whatsapp, true);
});

test('zapi-venda-etapa nao envia para quem desligou o WhatsApp', () => {
  assert.match(etapaSource, /\.select\("\*"\)/);
  // Os 5 papéis passam pelo mesmo laço, que marca quem desligou o WhatsApp.
  assert.match(etapaSource, /for \(const papel of \["corretor", "capitao", "gerente", "diretor", "diretor2"\]\)/);
  assert.match(etapaSource, /whatsapp_desligado: usuario\.recebe_whatsapp === false/);
  assert.match(etapaSource, /if \(!active \|\| whatsappDesligado\)/);
});

test('lista nao conta vendas por linha (render rapido)', () => {
  const visual = fs.readFileSync(path.join(root, 'js/usuarios-visual.js'), 'utf8');
  assert.doesNotMatch(sourceFunction(visual, 'uxHtmlLinha'), /usuarioQtdVendas/);
});
