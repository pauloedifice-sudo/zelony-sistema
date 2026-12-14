import { createClient } from "npm:@supabase/supabase-js@2";

// Função autocontida (sem imports de ../_shared/*): este projeto publica as
// Edge Functions colando o código diretamente no editor do painel do
// Supabase (não via CLI), que não tem acesso aos arquivos irmãos da pasta
// _shared/. Mesmo padrão já usado em usuario-self-service/index.ts.
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, init: ResponseInit = {}) {
  const headers = new Headers(init.headers || {});
  Object.entries(corsHeaders).forEach(([key, value]) => headers.set(key, value));
  headers.set("Content-Type", "application/json; charset=utf-8");
  return new Response(JSON.stringify(body), {
    ...init,
    headers,
  });
}

function createServiceClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) {
    throw new Error("Supabase service role environment variables are missing.");
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

// Recebe as notificações do Clicksign quando o contrato de parceria
// (Corretor PJ) é finalizado — todas as assinaturas concluídas — e então
// libera o convite de acesso ao sistema Zelony (mesmo fluxo que hoje roda
// na hora, para os demais perfis, em usuario-self-service:createUserInvite).
//
// Autenticação: o Clicksign assina cada webhook com HMAC SHA256 do corpo
// bruto da requisição (sem reformatar o JSON), usando o "HMAC SHA256 Secret"
// mostrado no painel (Configurações → API → Webhooks). O resultado vem no
// cabeçalho "Content-Hmac", no formato "sha256=<hex>". Ver
// https://developers.clicksign.com/docs/seguranca-de-webhooks.
// CLICKSIGN_WEBHOOK_SECRET (nas secrets do projeto) precisa ter exatamente
// o mesmo valor do "HMAC SHA256 Secret" que aparece nesse painel.
//
// O nome/local exato dos campos do payload (chave do envelope/documento,
// nome do evento de finalização) não pôde ser confirmado 100% pela
// documentação pública — por isso todo payload recebido é gravado em
// `clicksign_webhook_eventos` e a busca do contrato correspondente é feita
// varrendo o payload inteiro por qualquer UUID que bata com um envelope ou
// documento que criamos. Ajustar aqui assim que virmos um payload real.

const APP_PUBLIC_URL = Deno.env.get("APP_PUBLIC_URL") || "https://www.zelonyimoveisapp.com.br/";
const USER_INVITE_DURATION_DAYS = 7;

const EJS_SERVICE = "service_wirqv1v";
const EJS_TEMPLATE = "template_ylfp3ad";
const EJS_PUBLIC_KEY = "GEXIho24PuM7N3RTZ";

const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;

function extractUuids(value: unknown): string[] {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  const found = text.match(UUID_RE) || [];
  return Array.from(new Set(found.map((item) => item.toLowerCase())));
}

function extractEmails(value: unknown): string[] {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  const found = text.match(EMAIL_RE) || [];
  return Array.from(new Set(found.map((item) => item.toLowerCase())));
}

// O corretor já tinha assinado? Procura um "sign" dele no histórico
// document.events (os payloads reais de fechamento, prazo e cancelamento
// trazem esse histórico). Sem histórico no payload, mantém a regra antiga
// (fechamento libera) para não travar um formato que ainda não vimos.
function corretorAssinouNoHistorico(payload, corretorEmail) {
  const email = String(corretorEmail || "").toLowerCase();
  if (!email) return false;
  const historico = payload && payload.document && Array.isArray(payload.document.events)
    ? payload.document.events
    : null;
  if (!historico) return true;
  return historico.some((ev) =>
    ev && String(ev.name || "") === "sign" &&
    String((ev.data && ev.data.signer && ev.data.signer.email) || "").toLowerCase() === email
  );
}

function generateUserInviteToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashUserInviteToken(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function buildUserInviteExpiryIso() {
  return new Date(Date.now() + USER_INVITE_DURATION_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

function buildUserInviteLink(token: string) {
  const url = new URL(APP_PUBLIC_URL);
  url.search = "";
  url.hash = "";
  url.searchParams.set("c", token);
  return url.toString();
}

async function verificarAssinaturaClicksign(rawBody: string, headerValue: string, secret: string) {
  const match = /^sha256=([0-9a-f]{64})$/i.exec(headerValue.trim());
  if (!match) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const assinatura = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(rawBody));
  const digestHex = Array.from(new Uint8Array(assinatura), (byte) => byte.toString(16).padStart(2, "0")).join("");
  return digestHex.toLowerCase() === match[1].toLowerCase();
}

function montarPayloadEmailConvite(params: {
  nome: string;
  email: string;
  perfil: string;
  equipe: string;
  unidade: string;
  rhContratacao: boolean;
  link: string;
}) {
  const primeiroNome = String(params.nome || "").trim().split(" ")[0] || "";
  const mensagem = [
    `Olá, ${primeiroNome || params.nome}!`,
    "Seu contrato foi assinado e seu acesso ao sistema Zelony foi liberado.",
    `Perfil: ${params.perfil}`,
    params.unidade ? `Unidade: ${params.unidade}` : "",
    params.equipe ? `Equipe: ${params.equipe}` : "",
    params.rhContratacao ? "Origem: RH" : "",
    "",
    "Use o link abaixo para concluir seu cadastro:",
    params.link,
  ].filter(Boolean).join("\n");

  return {
    nome: params.nome,
    name: params.nome,
    nome_completo: params.nome,
    to_name: primeiroNome || params.nome,
    primeiro_nome: primeiroNome || params.nome,
    email: params.email,
    email_para: params.email,
    to_email: params.email,
    user_email: params.email,
    destinatario_email: params.email,
    cargo: params.perfil,
    perfil: params.perfil,
    equipe: params.equipe,
    unidade: params.unidade,
    rh: params.rhContratacao ? "Sim" : "Nao",
    diretor: "Zelony Imóveis",
    from_name: "Zelony Imóveis",
    reply_to: CLICKSIGN_ZELONY_SIGNER_EMAIL,
    link: params.link,
    invite_link: params.link,
    convite_link: params.link,
    onboarding_link: params.link,
    assunto: "Contrato assinado — acesso ao sistema Zelony liberado",
    subject: "Contrato assinado — acesso ao sistema Zelony liberado",
    mensagem,
  };
}

const CLICKSIGN_ZELONY_SIGNER_EMAIL = "contato@zelonyimoveis.com";

async function enviarEmailConviteAcesso(params: {
  nome: string;
  email: string;
  perfil: string;
  equipe: string;
  unidade: string;
  rhContratacao: boolean;
  link: string;
}) {
  const privateKey = Deno.env.get("EMAILJS_PRIVATE_KEY");
  if (!privateKey) {
    throw new Error("EMAILJS_PRIVATE_KEY não configurado nas secrets do projeto — não foi possível enviar o e-mail de acesso.");
  }
  const response = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      service_id: EJS_SERVICE,
      template_id: EJS_TEMPLATE,
      user_id: EJS_PUBLIC_KEY,
      accessToken: privateKey,
      template_params: montarPayloadEmailConvite(params),
    }),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`EmailJS falhou (HTTP ${response.status}): ${text.slice(0, 400)}`);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  const rawBody = await req.text();
  const secretEsperado = Deno.env.get("CLICKSIGN_WEBHOOK_SECRET") || "";
  const assinaturaHeader = req.headers.get("Content-Hmac") || req.headers.get("content-hmac") || "";
  if (!secretEsperado || !(await verificarAssinaturaClicksign(rawBody, assinaturaHeader, secretEsperado))) {
    return jsonResponse({ error: "Assinatura inválida." }, { status: 401 });
  }

  const supabase = createServiceClient();
  let payload: unknown = null;
  try {
    payload = rawBody ? JSON.parse(rawBody) : null;
  } catch {
    payload = null;
  }
  // Preenchido só depois que a trava atômica (abaixo) conseguir virar o
  // status do contrato para "assinado" nesta própria execução — usado no
  // catch para devolver o contrato para "aguardando_assinatura" se algo
  // falhar depois (ex.: EmailJS fora do ar), permitindo nova tentativa em
  // vez de deixar o contrato travado em "assinado" sem e-mail enviado.
  let contratoTravadoId: number | null = null;

  const eventoNome = String(
    (payload as any)?.event?.name || (payload as any)?.event?.data?.name || "desconhecido",
  );

  // Sempre grava o payload bruto, mesmo que nada mais dê certo — é a única
  // forma de ver o formato real e ajustar a extração acima com segurança.
  const { data: logRow } = await supabase
    .from("clicksign_webhook_eventos")
    .insert({ evento: eventoNome, payload })
    .select("id")
    .single();

  try {
    const uuids = extractUuids(payload);
    if (uuids.length === 0) {
      return jsonResponse({ ok: true, ignorado: "sem identificador reconhecível no payload" });
    }

    const { data: contrato, error: contratoError } = await supabase
      .from("contratos_clicksign_pendentes")
      .select("*")
      .eq("status", "aguardando_assinatura")
      .or(
        uuids.map((id) => `clicksign_envelope_key.eq.${id}`).join(",") +
          "," +
          uuids.map((id) => `clicksign_document_key.eq.${id}`).join(","),
      )
      .maybeSingle();
    if (contratoError) throw contratoError;

    if (!contrato) {
      return jsonResponse({ ok: true, ignorado: "nenhum contrato pendente correspondente" });
    }

    // O acesso deve liberar assim que o CORRETOR assinar — especificamente
    // ELE, e só ele. O convite (e-mail com o link de cadastro) é sempre
    // endereçado a `contrato.email` (o corretor), nunca a
    // contato@zelonyimoveis.com — mas isso sozinho não bastava: também é
    // preciso confirmar que foi o CORRETOR quem realmente assinou nesse
    // evento específico, e não a Zelony (o contrato tem 2 signatários, e
    // Paulo pode assinar a parte da Zelony antes ou depois do corretor).
    //
    // Dois bugs já confirmados em produção com payloads reais (ver
    // `clicksign_webhook_eventos`):
    //   1) "add_signer" (signatário apenas ADICIONADO ao envelope, na
    //      CRIAÇÃO do contrato) e "signature_started" (abriu a tela, ainda
    //      não assinou) continham a substring "sign" e combinavam com um
    //      regex solto antigo — corrigido usando o nome de evento exato
    //      "sign" (contrato id 7: criado e marcado "assinado" 0,3s depois,
    //      com 2 convites gerados).
    //   2) mesmo com o nome de evento certo, o payload do "sign" inclui
    //      SEMPRE os dois signatários em `document.signers` (é o estado do
    //      envelope inteiro, não só quem assinou agora) — então checar "o
    //      e-mail do corretor aparece em algum lugar do payload" dava
    //      falso positivo também no "sign" da PRÓPRIA ZELONY. Ex. real:
    //      evento "sign" às 15:46:32 tem `event.data.signer.email =
    //      contato@zelonyimoveis.com` (foi a Zelony quem assinou), mas o
    //      e-mail do corretor também aparece em `document.signers` —
    //      dispararia o convite errado. A identidade de quem assinou
    //      NESTE evento está em `event.data.signer.email`, não em
    //      qualquer lugar do payload — é isso que agora comparamos.
    const eventoSignerEmail = String(
      (payload as any)?.event?.data?.signer?.email || "",
    ).toLowerCase();
    const corretorEmail = String(contrato.email || "").toLowerCase();
    const eventoDeAssinatura = eventoNome === "sign";
    const eventoDeFechamento =
      eventoNome === "document_closed" || eventoNome === "auto_close" || /^close/i.test(eventoNome);
    const foiOCorretorQueAssinou =
      eventoDeAssinatura && !!corretorEmail && eventoSignerEmail === corretorEmail;

    // 14/12/2026: "auto_close"/"document_closed" também chegam quando o
    // prazo vence com só a Zelony tendo assinado (agora a Zelony pode
    // assinar primeiro, pela assinatura automática). Fechamento ou prazo
    // ("deadline") só liberam o acesso se o histórico do documento
    // (document.events) tiver um "sign" do corretor. Sem isso, e sempre em
    // "cancel", o contrato vira "cancelado" — o que também encerra os
    // alertas de pendência (contrato-pendencias-alerta).
    const eventoDeCancelamento = eventoNome === "cancel" || eventoNome === "canceled";
    const eventoDePrazo = eventoNome === "deadline";
    const corretorAssinouAntes = corretorAssinouNoHistorico(payload, corretorEmail);
    if (
      eventoDeCancelamento ||
      (!foiOCorretorQueAssinou && !corretorAssinouAntes && (eventoDeFechamento || eventoDePrazo))
    ) {
      const { data: cancelado } = await supabase
        .from("contratos_clicksign_pendentes")
        .update({
          status: "cancelado",
          erro: eventoDeCancelamento
            ? "Cancelado na Clicksign."
            : `Clicksign: '${eventoNome}' sem a assinatura do corretor.`,
        })
        .eq("id", contrato.id)
        .eq("status", "aguardando_assinatura")
        .select("id")
        .maybeSingle();
      if (logRow?.id) {
        await supabase
          .from("clicksign_webhook_eventos")
          .update({ processado: true, contrato_id: contrato.id })
          .eq("id", logRow.id);
      }
      return jsonResponse({ ok: true, cancelado: !!cancelado, evento: eventoNome });
    }

    if (!foiOCorretorQueAssinou && !eventoDeFechamento && !eventoDePrazo) {
      return jsonResponse({
        ok: true,
        ignorado:
          eventoDeAssinatura
            ? `evento 'sign' foi de outro signatário (${eventoSignerEmail || "desconhecido"}), não do corretor`
            : `evento '${eventoNome}' não indica a assinatura do corretor`,
      });
    }

    // Trava atômica: só segue adiante se este UPDATE conseguir virar o
    // status agora mesmo (WHERE status = 'aguardando_assinatura'). Se o
    // Clicksign reentregar o mesmo webhook (comum) ou dois eventos
    // chegarem quase juntos, só a primeira chamada consegue a troca — as
    // demais recebem 0 linhas e param aqui, sem gerar um segundo
    // convite/e-mail para o mesmo contrato.
    const { data: contratoTravado, error: travaError } = await supabase
      .from("contratos_clicksign_pendentes")
      .update({ status: "assinado", assinado_em: new Date().toISOString() })
      .eq("id", contrato.id)
      .eq("status", "aguardando_assinatura")
      .select("id")
      .maybeSingle();
    if (travaError) throw travaError;
    if (!contratoTravado) {
      return jsonResponse({ ok: true, ignorado: "contrato já havia sido processado por outra entrega do webhook" });
    }
    contratoTravadoId = contrato.id;

    const token = generateUserInviteToken();
    const tokenHash = await hashUserInviteToken(token);
    const expiraEm = buildUserInviteExpiryIso();

    const { data: registration, error: registrationError } = await supabase.rpc("registrar_convite_usuario", {
      p_token_hash: tokenHash,
      p_nome: contrato.nome,
      p_email: contrato.email,
      p_perfil: contrato.perfil,
      p_equipe: contrato.equipe,
      p_unidade: contrato.unidade,
      p_rh_contratacao: contrato.rh_contratacao,
      p_expira_em: expiraEm,
      p_criado_por: contrato.criado_por,
      p_criado_por_id: contrato.criado_por_id,
      p_criado_por_email: contrato.criado_por_email,
    });
    if (registrationError) throw registrationError;

    const usuarioId = Number(Array.isArray(registration) ? registration[0]?.usuario_id : 0);
    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      throw new Error("O banco não confirmou o usuário pendente ao concluir o contrato.");
    }

    const { error: updateUsuarioError } = await supabase
      .from("usuarios")
      .update({
        nome_empresa: contrato.nome_empresa,
        cnpj_empresa: contrato.cnpj_empresa,
        endereco_empresa: contrato.endereco_empresa,
        contrato_status: "assinado",
        contrato_clicksign_envelope_key: contrato.clicksign_envelope_key,
        contrato_enviado_em: contrato.criado_em,
        contrato_assinado_em: new Date().toISOString(),
      })
      .eq("id", usuarioId);
    if (updateUsuarioError) throw updateUsuarioError;

    // Status e assinado_em já foram gravados pela trava atômica acima —
    // aqui só falta vincular o usuário criado ao contrato.
    const { error: updateContratoError } = await supabase
      .from("contratos_clicksign_pendentes")
      .update({ usuario_id: usuarioId })
      .eq("id", contrato.id);
    if (updateContratoError) throw updateContratoError;

    const link = buildUserInviteLink(token);
    await enviarEmailConviteAcesso({
      nome: contrato.nome,
      email: contrato.email,
      perfil: contrato.perfil,
      equipe: contrato.equipe,
      unidade: contrato.unidade,
      rhContratacao: contrato.rh_contratacao,
      link,
    });

    if (logRow?.id) {
      await supabase
        .from("clicksign_webhook_eventos")
        .update({ processado: true, contrato_id: contrato.id })
        .eq("id", logRow.id);
    }

    return jsonResponse({ ok: true, usuarioId });
  } catch (error) {
    const mensagem = error instanceof Error ? error.message : String(error);
    console.error("clicksign-webhook", mensagem);
    if (logRow?.id) {
      await supabase.from("clicksign_webhook_eventos").update({ erro: mensagem.slice(0, 800) }).eq("id", logRow.id);
    }
    if (contratoTravadoId) {
      // Esta execução foi quem travou o contrato em "assinado" e algo deu
      // errado depois (ex.: EmailJS fora do ar) — devolve para
      // "aguardando_assinatura" para que a próxima reentrega do webhook (o
      // Clicksign reenvia automaticamente) ou um reprocessamento manual
      // consiga tentar de novo, em vez de ficar travado para sempre sem o
      // e-mail de cadastro sair.
      await supabase
        .from("contratos_clicksign_pendentes")
        .update({ status: "aguardando_assinatura", assinado_em: null })
        .eq("id", contratoTravadoId)
        .eq("status", "assinado");
    }
    // Responde 200 mesmo em erro para não entrar em loop de reentrega
    // indefinida enquanto ajustamos o parsing do payload real; o erro fica
    // registrado em clicksign_webhook_eventos para investigação manual.
    return jsonResponse({ ok: false, error: mensagem });
  }
});