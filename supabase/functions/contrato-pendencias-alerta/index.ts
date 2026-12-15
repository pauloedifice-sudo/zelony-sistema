// Alerta de pendências do contrato de parceria (Corretor PJ).
//
// Roda por agendamento (Supabase Cron, de hora em hora). Avisa no WhatsApp o
// Gerente e o Capitão da equipe do corretor quando:
//   1) "assinatura": o contrato foi enviado pela Clicksign há 24 horas ou
//      mais e o corretor ainda não assinou (status aguardando_assinatura);
//   2) "cadastro": o corretor assinou há 24 horas ou mais, recebeu o e-mail
//      de convite, mas ainda não criou o acesso (usuário segue "Pendente").
// O aviso se repete a cada 24 horas até a pendência acabar: assinatura,
// cancelamento do contrato, cadastro concluído, ou o ADM inativar/excluir o
// usuário pendente. Só envia entre 8h e 20h (horário de Brasília); fora desse
// horário o aviso fica para a próxima execução dentro da janela.
//
// As funções de regra abaixo são escritas sem anotação de tipo para que os
// testes (node:test) consigam executá-las direto deste arquivo.

import { createClient } from "npm:@supabase/supabase-js@2";

// Autocontida (sem ../_shared/*) para poder ser publicada colando o código
// no editor do painel do Supabase, como a clicksign-webhook.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers || {});
  Object.entries(corsHeaders).forEach(([key, value]) => headers.set(key, value));
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), { ...init, headers });
}

function createServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) throw new Error("Supabase service role environment variables are missing.");
  return createClient(url, serviceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
}

// Mesma regra de _shared/zapi.ts.
function normalizePhoneToZapi(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) return digits;
  if (digits.length === 10 || digits.length === 11) return `55${digits}`;
  return "";
}

const HORAS_ENTRE_ALERTAS = 24;
const HORA_INICIO_ENVIO = 8; // horário de Brasília
const HORA_FIM_ENVIO = 20; // exclusivo: envia até 19:59

function getEnvOrThrow(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

function cpaNormalizar(valor) {
  return String(valor == null ? "" : valor)
    .replace(/Ã£/g, "ã").replace(/Ã§/g, "ç").replace(/Ã©/g, "é").replace(/Ãª/g, "ê")
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .trim().toLowerCase().replace(/\s+/g, " ");
}

function cpaPapelLider(perfil) {
  const p = cpaNormalizar(perfil);
  if (p.startsWith("gerente")) return "gerente";
  if (p.startsWith("capit")) return "capitao";
  return "";
}

function cpaHoraBrasilia(agora) {
  // Brasília é UTC-3 o ano todo (sem horário de verão desde 2019).
  return (new Date(agora).getUTCHours() + 24 - 3) % 24;
}

function cpaDentroDoHorario(agora) {
  const hora = cpaHoraBrasilia(agora);
  return hora >= HORA_INICIO_ENVIO && hora < HORA_FIM_ENVIO;
}

// A pendência só começa a avisar 24h depois do marco (envio ou assinatura) e,
// depois do primeiro aviso, de novo a cada 24h. A tolerância de 10 minutos
// evita que o cron de hora em hora "escorregue" uma hora a cada dia.
function cpaAlertaDevido(marcoIso, ultimoAlertaIso, agora) {
  const agoraMs = new Date(agora).getTime();
  const marcoMs = Date.parse(String(marcoIso || ""));
  if (!Number.isFinite(marcoMs)) return false;
  const intervaloMs = HORAS_ENTRE_ALERTAS * 60 * 60 * 1000;
  const toleranciaMs = 10 * 60 * 1000;
  if (agoraMs - marcoMs < intervaloMs - toleranciaMs) return false;
  const ultimoMs = Date.parse(String(ultimoAlertaIso || ""));
  if (!Number.isFinite(ultimoMs)) return true;
  return agoraMs - ultimoMs >= intervaloMs - toleranciaMs;
}

// Gerente e Capitão(ães) ativos da equipe do corretor. Com a tabela de
// equipes, o gerente é o que está no cadastro da equipe e os capitães são os
// ligados a ela pelo número; sem a tabela (ou equipe não achada), compara o
// nome da equipe como antes. Quando o líder atende uma unidade específica,
// ela precisa bater com a do corretor (sem unidade, "Ambas" ou "Matriz" vale
// para todas: Centro e Cristo Rei foram encerradas e tudo novo vai para a Matriz).
function cpaLideresDaEquipe(usuarios, equipe, unidade, equipes, equipeId) {
  const lista = Array.isArray(usuarios) ? usuarios : [];
  const unidadeAlvo = cpaNormalizar(unidade);
  const unidadeBate = (u) => {
    const unidadeLider = cpaNormalizar(u.unidade);
    const abrangeTodas = (u) => !u || u === "ambas" || u === "matriz";
    if (abrangeTodas(unidadeLider) || abrangeTodas(unidadeAlvo)) return true;
    return unidadeLider === unidadeAlvo;
  };
  const ativoLider = (u) => !!u && cpaNormalizar(u.status) === "ativo" && !!cpaPapelLider(u.perfil);
  const tabela = Array.isArray(equipes) ? equipes : [];
  const alvoId = Number(equipeId);
  const equipeNome = cpaNormalizar(equipe);
  const equipeCadastro = tabela.find((e) => e && Number.isFinite(alvoId) && alvoId > 0 && Number(e.id) === alvoId)
    || (equipeNome ? tabela.find((e) => e && cpaNormalizar(e.nome) === equipeNome) : null)
    || null;
  if (equipeCadastro) {
    const idEquipe = Number(equipeCadastro.id);
    const idGerente = Number(equipeCadastro.gerente_id);
    return lista.filter((u) => {
      if (!ativoLider(u) || !unidadeBate(u)) return false;
      const papel = cpaPapelLider(u.perfil);
      const temGerenteOficial = Number.isFinite(idGerente) && idGerente > 0;
      if (papel === "gerente" && temGerenteOficial) return Number(u.id) === idGerente;
      return Number(u.equipe_id) === idEquipe
        || (u.equipe_id == null && cpaNormalizar(u.equipe) === cpaNormalizar(equipeCadastro.nome));
    });
  }
  if (!equipeNome) return [];
  return lista.filter((u) => ativoLider(u) && cpaNormalizar(u.equipe) === equipeNome && unidadeBate(u));
}

// Destinatários com telefone válido e aviso no WhatsApp ligado. Sem nenhum
// líder na equipe, o aviso vai para quem enviou o convite (o ADM que criou o
// contrato), para a pendência não ficar sem ninguém sabendo.
function cpaDestinatarios(usuarios, contrato, equipes) {
  let lideres = cpaLideresDaEquipe(usuarios, contrato && contrato.equipe, contrato && contrato.unidade, equipes, contrato && contrato.equipe_id)
    .map((u) => ({ usuario: u, papel: cpaPapelLider(u.perfil) }));
  if (!lideres.length && contrato && contrato.criado_por_id) {
    const criador = (Array.isArray(usuarios) ? usuarios : [])
      .find((u) => Number(u && u.id) === Number(contrato.criado_por_id) && cpaNormalizar(u.status) === "ativo");
    if (criador) lideres = [{ usuario: criador, papel: "quem_enviou" }];
  }
  const vistos = new Set();
  const lista = [];
  for (const item of lideres) {
    const u = item.usuario;
    const telefone = normalizePhoneToZapi(u.tel || u.telefone);
    const base = { usuarioId: u.id, nome: u.nome || "", papel: item.papel, telefone };
    if (u.recebe_whatsapp === false) { lista.push({ ...base, pular: "whatsapp_desligado" }); continue; }
    if (!telefone) { lista.push({ ...base, pular: "sem_telefone" }); continue; }
    if (vistos.has(telefone)) continue;
    vistos.add(telefone);
    lista.push(base);
  }
  return lista;
}

function cpaPrimeiroNome(nome) {
  const primeiro = String(nome || "").trim().split(/\s+/)[0] || "";
  return primeiro ? primeiro.charAt(0).toUpperCase() + primeiro.slice(1).toLowerCase() : "";
}

function cpaDataBr(iso) {
  const ms = Date.parse(String(iso || ""));
  if (!Number.isFinite(ms)) return "";
  const d = new Date(ms - 3 * 60 * 60 * 1000);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getUTCFullYear()}`;
}

function cpaDiasDesde(iso, agora) {
  const ms = Date.parse(String(iso || ""));
  if (!Number.isFinite(ms)) return 0;
  return Math.max(1, Math.floor((new Date(agora).getTime() - ms) / (24 * 60 * 60 * 1000)));
}

function cpaMensagem(tipo, contrato, destinatarioNome, agora) {
  const ola = cpaPrimeiroNome(destinatarioNome);
  const corretor = String(contrato.nome || "").trim();
  const equipe = String(contrato.equipe || "").trim();
  const equipeTxt = equipe ? ` (equipe ${equipe})` : "";
  if (tipo === "assinatura") {
    const dias = cpaDiasDesde(contrato.criado_em, agora);
    return [
      "⚠️ *Contrato pendente de assinatura*",
      "",
      `Olá${ola ? ", " + ola : ""}! O corretor *${corretor}*${equipeTxt} recebeu o contrato de parceria em ${cpaDataBr(contrato.criado_em)} e ainda não assinou (${dias} ${dias === 1 ? "dia" : "dias"}).`,
      "",
      "Peça para ele procurar o e-mail da Clicksign (vale olhar no spam) e assinar. Assim que assinar, ele recebe o convite para criar o acesso ao sistema.",
      "",
      "_Este aviso se repete a cada 24 horas até o contrato ser assinado ou cancelado._",
    ].join("\n");
  }
  const dias = cpaDiasDesde(contrato.assinado_em, agora);
  return [
    "⚠️ *Cadastro pendente no sistema*",
    "",
    `Olá${ola ? ", " + ola : ""}! O corretor *${corretor}*${equipeTxt} assinou o contrato em ${cpaDataBr(contrato.assinado_em)}, mas ainda não criou o acesso ao Zelony App (${dias} ${dias === 1 ? "dia" : "dias"}).`,
    "",
    "Peça para ele abrir o e-mail \"Contrato assinado — acesso ao sistema Zelony liberado\" (vale olhar no spam) e concluir o cadastro. O link vale 7 dias; se venceu, peça ao ADM para reenviar o convite.",
    "",
    "_Este aviso se repete a cada 24 horas até o cadastro ser concluído ou o usuário ser inativado._",
  ].join("\n");
}

async function cpaEnviarWhatsApp(apiBase: string, clientToken: string, phone: string, message: string) {
  const response = await fetch(`${apiBase}/send-text`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "Client-Token": clientToken },
    body: JSON.stringify({ phone, message }),
  });
  let body: Record<string, unknown> | null = null;
  try {
    body = await response.json();
  } catch (_e) {
    body = null;
  }
  if (!response.ok) {
    const erro = body && (body.error || body.message) ? String(body.error || body.message) : `HTTP ${response.status}`;
    return { ok: false, erro, messageId: null };
  }
  const messageId = body && (body.messageId || body.id || body.zaapId) ? String(body.messageId || body.id || body.zaapId) : null;
  return { ok: true, erro: null, messageId };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST" && req.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const agora = new Date();
    if (!cpaDentroDoHorario(agora)) {
      return jsonResponse({ ok: true, skipped: true, reason: "Fora do horário de envio (8h às 20h)." });
    }

    const supabase = createServiceClient();

    const { data: aguardando, error: aguardandoError } = await supabase
      .from("contratos_clicksign_pendentes")
      .select("id,nome,email,equipe,unidade,status,criado_em,assinado_em,usuario_id,criado_por_id,alerta_assinatura_ultimo_em,alerta_assinatura_qtd,alerta_cadastro_ultimo_em,alerta_cadastro_qtd")
      .eq("status", "aguardando_assinatura");
    if (aguardandoError) throw new Error(`Falha ao buscar contratos aguardando: ${aguardandoError.message}`);

    const { data: assinados, error: assinadosError } = await supabase
      .from("contratos_clicksign_pendentes")
      .select("id,nome,email,equipe,unidade,status,criado_em,assinado_em,usuario_id,criado_por_id,alerta_assinatura_ultimo_em,alerta_assinatura_qtd,alerta_cadastro_ultimo_em,alerta_cadastro_qtd")
      .eq("status", "assinado")
      .not("usuario_id", "is", null);
    if (assinadosError) throw new Error(`Falha ao buscar contratos assinados: ${assinadosError.message}`);

    const { data: usuarios, error: usuariosError } = await supabase.from("usuarios").select("*");
    if (usuariosError || !Array.isArray(usuarios)) throw new Error("Falha ao carregar usuários.");
    const usuarioPorId = new Map(usuarios.map((u) => [Number(u.id), u]));
    // Tabela de equipes (gerente oficial de cada uma). Se ainda não existir,
    // segue comparando o nome da equipe como antes.
    const { data: equipesData, error: equipesError } = await supabase.from("equipes").select("id,nome,gerente_id,ativa");
    const equipes = !equipesError && Array.isArray(equipesData) ? equipesData : [];

    const pendencias: Array<{ tipo: "assinatura" | "cadastro"; contrato: Record<string, any> }> = [];
    for (const c of aguardando || []) {
      if (cpaAlertaDevido(c.criado_em, c.alerta_assinatura_ultimo_em, agora)) pendencias.push({ tipo: "assinatura", contrato: c });
    }
    for (const c of assinados || []) {
      const usuario = usuarioPorId.get(Number(c.usuario_id));
      // Cadastro concluído (Ativo) ou usuário inativado pelo ADM: sem aviso.
      if (!usuario || cpaNormalizar(usuario.status) !== "pendente") continue;
      if (cpaAlertaDevido(c.assinado_em, c.alerta_cadastro_ultimo_em, agora)) {
        // Equipe/unidade atuais do cadastro valem mais que as do convite.
        pendencias.push({
          tipo: "cadastro",
          contrato: { ...c, equipe: usuario.equipe || c.equipe, equipe_id: usuario.equipe_id ?? null, unidade: usuario.unidade || c.unidade },
        });
      }
    }

    const resumo = { ok: true, pendencias: pendencias.length, enviados: 0, falhas: 0, semDestinatario: 0, detalhes: [] as unknown[] };
    if (!pendencias.length) return jsonResponse(resumo);

    const instanceId = getEnvOrThrow("ZAPI_INSTANCE_ID");
    const token = getEnvOrThrow("ZAPI_INSTANCE_TOKEN");
    const clientToken = getEnvOrThrow("ZAPI_CLIENT_TOKEN");
    const apiBase = `https://api.z-api.io/instances/${instanceId}/token/${token}`;

    for (const { tipo, contrato } of pendencias) {
      const destinatarios = cpaDestinatarios(usuarios, contrato, equipes);
      const enviaveis = destinatarios.filter((d) => !d.pular);
      let enviouAlgum = false;

      for (const d of destinatarios) {
        const registro: Record<string, unknown> = {
          contrato_id: contrato.id,
          tipo,
          destinatario_usuario_id: d.usuarioId || null,
          destinatario_nome: d.nome || null,
          papel: d.papel,
          telefone: d.telefone || null,
        };
        if (d.pular) {
          await supabase.from("contrato_pendencia_alertas").insert({ ...registro, status: d.pular });
          continue;
        }
        const envio = await cpaEnviarWhatsApp(apiBase, clientToken, d.telefone, cpaMensagem(tipo, contrato, d.nome, agora));
        await supabase.from("contrato_pendencia_alertas").insert({
          ...registro,
          status: envio.ok ? "enviado" : "falha",
          erro: envio.erro,
          zapi_message_id: envio.messageId,
        });
        if (envio.ok) {
          enviouAlgum = true;
          resumo.enviados++;
        } else {
          resumo.falhas++;
        }
      }

      if (!enviaveis.length) {
        resumo.semDestinatario++;
        if (!destinatarios.length) {
          await supabase.from("contrato_pendencia_alertas").insert({ contrato_id: contrato.id, tipo, status: "sem_destinatario" });
        }
      }

      // Marca o aviso do dia quando alguém recebeu, ou quando não há ninguém
      // que possa receber (evita tentar de hora em hora). Se todas as
      // tentativas falharam na Z-API, tenta de novo na próxima hora.
      if (enviouAlgum || !enviaveis.length) {
        const campos = tipo === "assinatura"
          ? { alerta_assinatura_ultimo_em: agora.toISOString(), alerta_assinatura_qtd: Number(contrato.alerta_assinatura_qtd || 0) + 1 }
          : { alerta_cadastro_ultimo_em: agora.toISOString(), alerta_cadastro_qtd: Number(contrato.alerta_cadastro_qtd || 0) + 1 };
        await supabase.from("contratos_clicksign_pendentes").update(campos).eq("id", contrato.id);
      }

      resumo.detalhes.push({ contratoId: contrato.id, tipo, destinatarios: destinatarios.map((d) => ({ nome: d.nome, papel: d.papel, pular: d.pular || null })) });
    }

    return jsonResponse(resumo);
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error("contrato-pendencias-alerta", mensagem);
    return jsonResponse({ ok: false, error: mensagem }, { status: 500 });
  }
});
