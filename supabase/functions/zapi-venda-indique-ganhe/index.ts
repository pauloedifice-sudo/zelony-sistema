import { corsHeaders, jsonResponse } from "../_shared/cors.ts";
import { createServiceClient } from "../_shared/supabase.ts";
import { normalizePhoneToZapi } from "../_shared/zapi.ts";

type VendaRecord = {
  id: number;
  ref_local?: string | null;
  cliente?: string | null;
  proponente1?: string | null;
  proponente2?: string | null;
  telefone1?: string | null;
  telefone2?: string | null;
  etapa?: number | null;
  distratada?: boolean | null;
  comissao_recebida_em?: string | null;
};

type ProponenteAlvo = {
  papel: "proponente1" | "proponente2";
  nome: string;
  telefoneBruto: string;
};

const ETAPA_COMISSAO_RECEBIDA = 8;
const DIAS_ESPERA = 3;
// Só envia para vendas que entraram em "Comissão recebida" há no máximo
// JANELA_MAX_DIAS dias. Evita mandar a mensagem meses depois quando alguém
// cadastra o telefone de uma venda antiga.
const JANELA_MAX_DIAS = 10;
// Uma falha da Z-API (ex.: instância desconectada) é tentada de novo nas
// próximas execuções do agendamento, até este limite de tentativas.
const MAX_TENTATIVAS = 3;

const INDIQUE_GANHE_IMAGE_URL = Deno.env.get("INDIQUE_GANHE_IMAGE_URL") ||
  "https://zelonyimoveisapp.com.br/assets/indique-e-ganhe.png";

const INDIQUE_GANHE_CAPTION = `🥩 *Que tal ganhar um jantar por nossa conta?*

Conhece algum amigo ou familiar que deseja conquistar a casa própria? Indique essa pessoa e, se ela comprar um imóvel conosco, você ganha um jantar para duas pessoas no *Batel Grill ou Jardins Grill!*

*Como participar?*

É muito simples! Basta enviar o nome e o telefone da pessoa indicada, com a autorização dela, aqui neste WhatsApp. Nossa equipe entrará em contato e cuidará de todo o atendimento.

🎁 *E o melhor: não existe limite de indicações!*

A cada compra realizada através de uma indicação sua, você ganha um novo voucher. Indicou 5 pessoas e todas compraram? São 5 jantares por nossa conta!

❤️ O voucher é para duas pessoas, então já escolha aquela pessoa especial para desfrutar desse momento com você.

*Já pensou em alguém? Envie sua indicação agora mesmo!*

Zelony Imóveis | Realizando sonhos e premiando boas indicações.`;

function getEnvOrThrow(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing environment variable: ${name}`);
  return value;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST" && req.method !== "GET") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const supabase = createServiceClient();

    let testPhoneRaw = "";
    let testNome = "Teste";
    try {
      const body = await req.clone().json();
      if (body && body.testPhone) {
        testPhoneRaw = String(body.testPhone);
        testNome = String(body.testNome || testNome);
      }
    } catch (_e) {
      // sem corpo JSON (ex.: invocação via cron) — segue fluxo normal
    }

    // O modo de teste manda mensagem para qualquer número: só com a chave
    // service_role (painel do Supabase), nunca com a chave pública do site.
    if (testPhoneRaw) {
      const authHeader = req.headers.get("Authorization") || "";
      const bearer = authHeader.replace(/^Bearer\s+/i, "").trim();
      const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
      if (!serviceKey || bearer !== serviceKey) {
        return jsonResponse({ error: "Modo de teste exige a chave service_role." }, { status: 403 });
      }
    }

    const limiteSuperior = new Date();
    limiteSuperior.setDate(limiteSuperior.getDate() - DIAS_ESPERA);
    const limiteInferior = new Date();
    limiteInferior.setDate(limiteInferior.getDate() - JANELA_MAX_DIAS);

    const { data: vendas, error: vendasError } = await supabase
      .from("vendas")
      .select(
        "id,ref_local,cliente,proponente1,proponente2,telefone1,telefone2,etapa,distratada,comissao_recebida_em",
      )
      .eq("etapa", ETAPA_COMISSAO_RECEBIDA)
      .eq("distratada", false)
      .not("comissao_recebida_em", "is", null)
      .lte("comissao_recebida_em", limiteSuperior.toISOString())
      .gte("comissao_recebida_em", limiteInferior.toISOString());

    if (vendasError) {
      throw new Error(`Falha ao buscar vendas: ${vendasError.message}`);
    }

    const instanceId = getEnvOrThrow("ZAPI_INSTANCE_ID");
    const token = getEnvOrThrow("ZAPI_INSTANCE_TOKEN");
    const clientToken = getEnvOrThrow("ZAPI_CLIENT_TOKEN");
    const delayMessage = Number(Deno.env.get("ZAPI_DELAY_MESSAGE") || "0");
    const apiBase = `https://api.z-api.io/instances/${instanceId}/token/${token}`;

    if (testPhoneRaw) {
      const phone = normalizePhoneToZapi(testPhoneRaw);
      if (!phone) {
        return jsonResponse({ error: "testPhone inválido." }, { status: 400 });
      }
      const sendPayload: Record<string, unknown> = {
        phone,
        image: INDIQUE_GANHE_IMAGE_URL,
        caption: INDIQUE_GANHE_CAPTION,
      };
      const response = await fetch(`${apiBase}/send-image`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Client-Token": clientToken,
        },
        body: JSON.stringify(sendPayload),
      });
      let responseBody: Record<string, unknown> | null = null;
      try {
        responseBody = await response.json();
      } catch (_error) {
        responseBody = null;
      }
      const dedupeKey = `teste:manual:${Date.now()}`;
      await supabase.from("venda_notificacoes_zapi").insert({
        venda_id: 0,
        etapa_nova: ETAPA_COMISSAO_RECEBIDA,
        etapa_nova_nome: "Teste manual",
        responsavel_avanco: "Sistema",
        destinatario_nome: testNome,
        destinatario_papel: "teste",
        destinatario_papeis: ["teste"],
        telefone_bruto: testPhoneRaw,
        telefone_e164: phone,
        mensagem: INDIQUE_GANHE_CAPTION,
        status: response.ok ? "enfileirada" : "falha",
        tentativas: 1,
        dedupe_key: dedupeKey,
        zapi_instance_id: instanceId,
        zapi_zaap_id: responseBody?.zaapId ? String(responseBody.zaapId) : null,
        zapi_message_id: responseBody?.messageId
          ? String(responseBody.messageId)
          : responseBody?.id
          ? String(responseBody.id)
          : null,
        payload_envio: { request: sendPayload, response: responseBody },
        erro: response.ok ? null : JSON.stringify(responseBody),
        enviado_em: response.ok ? new Date().toISOString() : null,
        atualizado_em: new Date().toISOString(),
      });
      return jsonResponse({
        ok: response.ok,
        teste: true,
        phone,
        status: response.ok ? "enfileirada" : "falha",
        response: responseBody,
      }, { status: response.ok ? 200 : 502 });
    }

    const summary = {
      ok: true,
      vendasAnalisadas: (vendas || []).length,
      sent: 0,
      skipped: 0,
      failed: 0,
      notifications: [] as Array<Record<string, unknown>>,
    };

    for (const vendaRaw of (vendas || []) as VendaRecord[]) {
      const venda = vendaRaw;

      const alvos: ProponenteAlvo[] = [];
      if (String(venda.proponente1 || "").trim()) {
        alvos.push({
          papel: "proponente1",
          nome: String(venda.proponente1).trim(),
          telefoneBruto: String(venda.telefone1 || ""),
        });
      }
      if (String(venda.proponente2 || "").trim()) {
        alvos.push({
          papel: "proponente2",
          nome: String(venda.proponente2).trim(),
          telefoneBruto: String(venda.telefone2 || ""),
        });
      }

      for (const alvo of alvos) {
        const phone = normalizePhoneToZapi(alvo.telefoneBruto);
        const dedupeKey = `venda:${venda.id}|evento:indique_ganhe|proponente:${alvo.papel}`;

        const { data: existing } = await supabase
          .from("venda_notificacoes_zapi")
          .select("id,status,tentativas")
          .eq("dedupe_key", dedupeKey)
          .maybeSingle();

        const tentativasAnteriores = Number(existing?.tentativas) || 0;
        // Pode tentar de novo: sem registro, sem telefone (telefone cadastrado
        // depois, dentro da janela) ou falha com tentativas abaixo do limite.
        const podeTentar = !existing ||
          existing.status === "sem_telefone" ||
          (existing.status === "falha" && tentativasAnteriores < MAX_TENTATIVAS);
        if (!podeTentar) {
          summary.skipped += 1;
          continue;
        }

        // Grava no registro existente (update) ou cria um novo (insert).
        // Não usa upsert: o índice único de dedupe_key é parcial e o upsert falha.
        const gravar = async (registro: Record<string, unknown>) => {
          const { error } = existing
            ? await supabase.from("venda_notificacoes_zapi").update(registro).eq("id", existing.id)
            : await supabase.from("venda_notificacoes_zapi").insert(registro);
          if (error) console.error("zapi-venda-indique-ganhe gravar", dedupeKey, error);
        };

        if (!phone) {
          if (existing) {
            summary.skipped += 1;
            continue;
          }
          await gravar(
            {
              venda_id: venda.id,
              venda_ref_local: venda.ref_local || null,
              etapa_nova: ETAPA_COMISSAO_RECEBIDA,
              etapa_nova_nome: "Comissão recebida",
              responsavel_avanco: "Sistema",
              destinatario_nome: alvo.nome,
              destinatario_papel: alvo.papel,
              destinatario_papeis: [alvo.papel],
              telefone_bruto: alvo.telefoneBruto || null,
              telefone_e164: null,
              mensagem: INDIQUE_GANHE_CAPTION,
              status: "sem_telefone",
              tentativas: 0,
              dedupe_key: dedupeKey,
              erro: "Proponente sem telefone válido para envio na Z-API.",
              atualizado_em: new Date().toISOString(),
            },
          );
          summary.skipped += 1;
          continue;
        }

        const sendPayload: Record<string, unknown> = {
          phone,
          image: INDIQUE_GANHE_IMAGE_URL,
          caption: INDIQUE_GANHE_CAPTION,
        };
        if (Number.isFinite(delayMessage) && delayMessage > 0) sendPayload.delayMessage = delayMessage;

        const response = await fetch(`${apiBase}/send-image`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Client-Token": clientToken,
          },
          body: JSON.stringify(sendPayload),
        });

        let responseBody: Record<string, unknown> | null = null;
        try {
          responseBody = await response.json();
        } catch (_error) {
          responseBody = null;
        }

        if (!response.ok) {
          const errorText = responseBody && (responseBody.error || responseBody.message)
            ? String(responseBody.error || responseBody.message)
            : `Falha HTTP ${response.status} ao enviar para a Z-API.`;
          await gravar({
            venda_id: venda.id,
            venda_ref_local: venda.ref_local || null,
            etapa_nova: ETAPA_COMISSAO_RECEBIDA,
            etapa_nova_nome: "Comissão recebida",
            responsavel_avanco: "Sistema",
            destinatario_nome: alvo.nome,
            destinatario_papel: alvo.papel,
            destinatario_papeis: [alvo.papel],
            telefone_bruto: alvo.telefoneBruto || null,
            telefone_e164: phone,
            mensagem: INDIQUE_GANHE_CAPTION,
            status: "falha",
            tentativas: tentativasAnteriores + 1,
            dedupe_key: dedupeKey,
            erro: errorText,
            zapi_instance_id: instanceId,
            payload_envio: sendPayload,
            atualizado_em: new Date().toISOString(),
          });
          summary.failed += 1;
          summary.notifications.push({
            vendaId: venda.id,
            destinatario: alvo.nome,
            phone,
            status: "falha",
            error: errorText,
          });
          continue;
        }

        await gravar({
          venda_id: venda.id,
          venda_ref_local: venda.ref_local || null,
          etapa_nova: ETAPA_COMISSAO_RECEBIDA,
          etapa_nova_nome: "Comissão recebida",
          responsavel_avanco: "Sistema",
          destinatario_nome: alvo.nome,
          destinatario_papel: alvo.papel,
          destinatario_papeis: [alvo.papel],
          telefone_bruto: alvo.telefoneBruto || null,
          telefone_e164: phone,
          mensagem: INDIQUE_GANHE_CAPTION,
          status: "enfileirada",
          erro: null,
          tentativas: tentativasAnteriores + 1,
          dedupe_key: dedupeKey,
          zapi_instance_id: instanceId,
          zapi_zaap_id: responseBody?.zaapId ? String(responseBody.zaapId) : null,
          zapi_message_id: responseBody?.messageId
            ? String(responseBody.messageId)
            : responseBody?.id
            ? String(responseBody.id)
            : null,
          payload_envio: {
            request: sendPayload,
            response: responseBody,
          },
          enviado_em: new Date().toISOString(),
          atualizado_em: new Date().toISOString(),
        });
        summary.sent += 1;
        summary.notifications.push({
          vendaId: venda.id,
          destinatario: alvo.nome,
          phone,
          status: "enfileirada",
          messageId: responseBody?.messageId || responseBody?.id || null,
        });
      }
    }

    return jsonResponse(summary);
  } catch (error) {
    console.error("zapi-venda-indique-ganhe", error);
    return jsonResponse({
      error: error instanceof Error ? error.message : String(error),
    }, { status: 500 });
  }
});
