import { createClient } from "npm:@supabase/supabase-js@2";

// Este arquivo é autocontido de propósito (sem importar `_shared/*` de
// outras funções): o editor do painel do Supabase publica só este arquivo,
// sem acesso aos helpers em supabase/functions/_shared/. Ver
// supabase/functions/migrate-create-auth-users (etapa 1) para o mesmo
// motivo. Quando este código também puder ser publicado via CLI, pode
// voltar a importar de "../_shared/cors.ts" e "../_shared/supabase.ts".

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

type UsuarioRow = {
  id: number;
  nome: string;
  email: string;
  perfil?: string | null;
  status?: string | null;
  unidade?: string | null;
  equipe?: string | null;
  tel?: string | null;
  banco?: string | null;
  agencia?: string | null;
  conta?: string | null;
  tipo_conta?: string | null;
  pix_tipo?: string | null;
  pix?: string | null;
  cpf?: string | null;
  nasc?: string | null;
  cep?: string | null;
  endereco?: string | null;
  cidade?: string | null;
  estado?: string | null;
  rh_contratacao?: boolean | null;
  auth_user_id?: string | null;
};

type UpdatePayload = {
  tel?: string;
  banco?: string;
  agencia?: string;
  conta?: string;
  tipoConta?: string;
  pixTipo?: string;
  pix?: string;
};

type PayrollPayload = {
  nome?: string;
  cpf?: string;
  funcao?: string;
  salario?: number | string;
  chave_pix?: string;
  chavePix?: string;
  banco?: string;
  usuario_id?: number | string | null;
  usuarioId?: number | string | null;
};

type AtoRefundPayload = {
  cliente?: string;
  telefone?: string;
  valor?: number | string;
  data_prevista?: string;
  dataPrevista?: string;
  banco?: string;
  chave_pix?: string;
  chavePix?: string;
};

type UserInvitePayload = {
  nome?: string;
  email?: string;
  perfil?: string;
  equipe?: string;
  unidade?: string;
  rhContratacao?: boolean;
  rh_contratacao?: boolean;
};

type UserContractPayload = UserInvitePayload & {
  nomeEmpresa?: string;
  cnpjEmpresa?: string;
  enderecoEmpresa?: string;
};

type UserInviteCompletionPayload = {
  nome?: string;
  tel?: string;
  nasc?: string;
  cpf?: string;
  cep?: string;
  endereco?: string;
  end?: string;
  cidade?: string;
  estado?: string;
  banco?: string;
  agencia?: string;
  conta?: string;
  tipoConta?: string;
  tipo_conta?: string;
  pixTipo?: string;
  pix_tipo?: string;
  pix?: string;
};

const ATO_RECEIPT_BUCKET = "reembolsos-ato";
const ATO_RECEIPT_MAX_SIZE = 10 * 1024 * 1024;
const CONTA_ATO_BUCKET = "conta-ato";
const CONTA_ATO_RECEIPT_MAX_SIZE = 10 * 1024 * 1024;
const CONTA_ATO_RECEIPT_MAX_FILES = 10;
const CONTA_ATO_PAGINA = 1000;
const CONTA_ATO_MOV_SELECT = "id,tipo,data_movimento,valor,cliente,empreendimento,construtora,situacao,data_baixa,entrada_id,reembolso_ato_id,observacao,criado_por,criado_por_id,criado_por_email,criado_em,atualizado_em";
const CONTA_ATO_COMPROVANTE_SELECT = "id,movimento_id,nome,mime,tamanho,storage_bucket,storage_path,enviado_por,criado_em";
// Movimento com comprovantes e, para entradas, o reembolso programado pela
// Conta de ATO (reembolsos_ato.conta_ato_entrada_id).
const CONTA_ATO_MOV_COMPLETO = `${CONTA_ATO_MOV_SELECT},comprovantes:conta_ato_comprovantes(${CONTA_ATO_COMPROVANTE_SELECT}),reembolsos_programados:reembolsos_ato!reembolsos_ato_conta_ato_entrada_fk(id,data_prevista,status)`;
const CONTA_ATO_TIPOS_MANUAIS = ["entrada", "repasse", "devolucao", "desistencia", "tarifa"];
const CONTA_ATO_TIPOS_BAIXA = ["repasse", "devolucao", "desistencia"];
const ATO_REFUND_SELECT = "id,cliente,telefone,valor,data_prevista,banco,chave_pix,status,data_reembolso,financeiro_lancamento_id,conta_ato_movimento_id,conta_ato_entrada_id,comprovante_nome,comprovante_mime,comprovante_size,comprovante_storage_bucket,comprovante_storage_path,criado_por,criado_por_id,criado_por_email,atualizado_em";
const APP_PUBLIC_URL = Deno.env.get("APP_PUBLIC_URL") || "https://www.zelonyimoveisapp.com.br/";
const USER_INVITE_DURATION_DAYS = 7;
const USER_INVITE_SELECT = "id,usuario_id,nome,email,perfil,equipe,unidade,rh_contratacao,expira_em,usado_em,revogado_em";

// --- Contrato de parceria (Corretor PJ) via Clicksign ----------------------
// Documento gerado a partir do modelo "Contrato Corretor" (chave abaixo),
// cadastrado no painel do Clicksign. Ver supabase/migrations/20260921120000_*.
const CLICKSIGN_BASE_URL = "https://app.clicksign.com/api/v3";
const CLICKSIGN_TEMPLATE_KEY = "C776EA72-F872-4C08-A2EF-B9CAD92856A8";
const CLICKSIGN_ZELONY_SIGNER_NOME = "Zelony Imóveis";
const CLICKSIGN_ZELONY_SIGNER_EMAIL = "contato@zelonyimoveis.com";
// Desde 14/12/2026 a Zelony confirma a assinatura com código pelo WhatsApp
// (o token por e-mail parou de chegar em contato@). DDD + número, sem DDI.
// O corretor continua com token por e-mail.
const CLICKSIGN_ZELONY_SIGNER_WHATSAPP = "41997574886";

async function clicksignRequest(path: string, method: string, body?: unknown) {
  const token = Deno.env.get("CLICKSIGN_API_TOKEN");
  if (!token) throw new Error("CLICKSIGN_API_TOKEN não configurado nas secrets do projeto.");
  const response = await fetch(`${CLICKSIGN_BASE_URL}${path}`, {
    method,
    headers: {
      // A API v3 do Clicksign espera o token puro no cabeçalho Authorization
      // (sem o prefixo "Bearer "), diferente do padrão OAuth mais comum.
      "Authorization": token,
      "Content-Type": "application/vnd.api+json",
      "Accept": "application/vnd.api+json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = null;
  }
  if (!response.ok) {
    const detail = parsed ? JSON.stringify(parsed).slice(0, 600) : text.slice(0, 600);
    throw new Error(`Clicksign ${method} ${path} falhou (HTTP ${response.status}): ${detail}`);
  }
  return parsed;
}

async function criarContratoClicksign(params: {
  nomeCorretor: string;
  emailCorretor: string;
  nomeEmpresa: string;
  cnpjEmpresa: string;
  enderecoEmpresa: string;
}) {
  const dataEnvio = new Date().toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });

  const envelope = await clicksignRequest("/envelopes", "POST", {
    data: {
      type: "envelopes",
      attributes: {
        name: `Contrato de Parceria - ${params.nomeCorretor}`.slice(0, 255),
        locale: "pt-BR",
        auto_close: true,
      },
    },
  });
  const envelopeId = envelope?.data?.id;
  if (!envelopeId) throw new Error(`Clicksign não retornou o id do envelope. Resposta: ${JSON.stringify(envelope).slice(0, 400)}`);

  const documento = await clicksignRequest(`/envelopes/${envelopeId}/documents`, "POST", {
    data: {
      type: "documents",
      attributes: {
        filename: `Contrato - ${params.nomeCorretor}.docx`.slice(0, 180),
        template: {
          key: CLICKSIGN_TEMPLATE_KEY,
          data: {
            nome_empresa: params.nomeEmpresa,
            cnpj: params.cnpjEmpresa,
            endereco: params.enderecoEmpresa,
            data_envio: dataEnvio,
          },
        },
      },
    },
  });
  const documentId = documento?.data?.id;
  if (!documentId) throw new Error(`Clicksign não retornou o id do documento gerado a partir do modelo. Resposta: ${JSON.stringify(documento).slice(0, 400)}`);

  const signerZelony = await clicksignRequest(`/envelopes/${envelopeId}/signers`, "POST", {
    data: {
      type: "signers",
      attributes: {
        name: CLICKSIGN_ZELONY_SIGNER_NOME,
        email: CLICKSIGN_ZELONY_SIGNER_EMAIL,
        phone_number: CLICKSIGN_ZELONY_SIGNER_WHATSAPP,
        communicate_events: { signature_request: "email", signature_reminder: "email", document_signed: "email" },
      },
    },
  });
  const signerZelonyId = signerZelony?.data?.id;

  const signerCorretor = await clicksignRequest(`/envelopes/${envelopeId}/signers`, "POST", {
    data: {
      type: "signers",
      attributes: {
        name: params.nomeCorretor,
        email: params.emailCorretor,
        communicate_events: { signature_request: "email", signature_reminder: "email", document_signed: "email" },
      },
    },
  });
  const signerCorretorId = signerCorretor?.data?.id;

  if (!signerZelonyId || !signerCorretorId) {
    throw new Error("Clicksign não retornou o id de um dos signatários.");
  }

  const requisitoAutenticacao = (signerId: string, auth: string) =>
    clicksignRequest(`/envelopes/${envelopeId}/requirements`, "POST", {
      data: {
        type: "requirements",
        attributes: { action: "provide_evidence", auth },
        relationships: {
          document: { data: { type: "documents", id: documentId } },
          signer: { data: { type: "signers", id: signerId } },
        },
      },
    });

  for (const signerId of [signerZelonyId, signerCorretorId]) {
    if (signerId === signerZelonyId) {
      // Zelony: código pelo WhatsApp. Se a conta Clicksign recusar o WhatsApp,
      // volta para o e-mail para o contrato do corretor não deixar de sair.
      try {
        await requisitoAutenticacao(signerId, "whatsapp");
      } catch (e) {
        console.error("Clicksign recusou token por WhatsApp para a Zelony; usando e-mail.", e);
        await requisitoAutenticacao(signerId, "email");
      }
    } else {
      await requisitoAutenticacao(signerId, "email");
    }
    await clicksignRequest(`/envelopes/${envelopeId}/requirements`, "POST", {
      data: {
        type: "requirements",
        attributes: { action: "agree", role: "sign" },
        relationships: {
          document: { data: { type: "documents", id: documentId } },
          signer: { data: { type: "signers", id: signerId } },
        },
      },
    });
  }

  await clicksignRequest(`/envelopes/${envelopeId}`, "PATCH", {
    data: {
      id: envelopeId,
      type: "envelopes",
      attributes: { status: "running" },
    },
  });

  // A Clicksign não dispara o e-mail de "assine este documento" sozinha ao
  // colocar o envelope em "running" — é preciso pedir explicitamente o
  // envio da notificação (só funciona com o envelope já em running, por
  // isso vem depois do PATCH acima). Sem essa chamada o envelope fica
  // criado e pronto para assinatura, mas os signatários nunca recebem nada.
  await clicksignRequest(`/envelopes/${envelopeId}/notifications`, "POST", {
    data: {
      type: "notifications",
      attributes: {},
    },
  });

  return { envelopeId: String(envelopeId), documentId: String(documentId) };
}

function normalizeEmail(value: unknown) {
  return String(value || "").trim().toLowerCase();
}

function normalizeText(value: unknown, max = 120) {
  return String(value || "").trim().slice(0, max);
}

function normalizeErrorMessage(error: unknown) {
  if (error instanceof Error && error.message) return normalizeText(error.message, 500);
  if (error && typeof error === "object") {
    const details = error as Record<string, unknown>;
    for (const candidate of [details.message, details.error_description, details.details, details.hint, details.code]) {
      if (typeof candidate === "string" && candidate.trim()) return normalizeText(candidate, 500);
    }
  }
  const fallback = normalizeText(error, 500);
  return fallback && fallback !== "[object Object]" ? fallback : "Não foi possível concluir a operação no banco de dados.";
}

function isUsuarioAtivo(status: unknown) {
  return String(status || "Ativo").trim().toLowerCase() === "ativo";
}

function normalizeProfile(value: unknown) {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

function canManagePayroll(profile: unknown) {
  return ["dono", "financeiro"].includes(normalizeProfile(profile));
}

function canManageAtoRefunds(profile: unknown) {
  return ["dono", "financeiro", "diretor"].includes(normalizeProfile(profile));
}

function canManageAtoAccount(profile: unknown) {
  return ["dono", "financeiro", "diretor"].includes(normalizeProfile(profile));
}

function canManageUserInvites(profile: unknown) {
  return ["dono", "diretor", "financeiro", "rh"].includes(normalizeProfile(profile));
}

function canManageZapiQueue(profile: unknown) {
  return ["dono", "diretor"].includes(normalizeProfile(profile));
}

function canonicalInviteProfile(value: unknown) {
  const profiles: Record<string, string> = {
    dono: "Dono",
    corretor: "Corretor",
    capitao: "Capitão",
    gerente: "Gerente",
    diretor: "Diretor",
    financeiro: "Financeiro",
    rh: "RH",
  };
  return profiles[normalizeProfile(value)] || "";
}

function canonicalInviteUnit(value: unknown) {
  const normalized = normalizeProfile(value);
  // Matriz é a unidade padrão desde 15/12/2026 (Centro e Cristo Rei só no histórico).
  if (normalized === "matriz") return "Matriz";
  if (normalized === "centro") return "Centro";
  if (normalized === "cristo rei") return "Cristo Rei";
  if (normalized === "ambas") return "Ambas";
  return "";
}

function normalizeIsoDate(value: unknown) {
  const date = String(value || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const parsed = new Date(`${date}T12:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return "";
  return date;
}

function normalizeReceiptName(value: unknown) {
  return String(value || "comprovante")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, 180) || "comprovante";
}

function normalizeReceiptMime(value: unknown) {
  const mime = String(value || "").trim().toLowerCase();
  return ["application/pdf", "image/jpeg", "image/jpg", "image/png", "image/webp"].includes(mime) ? mime : "";
}

function receiptExtension(mime: string) {
  if (mime === "application/pdf") return "pdf";
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function normalizeCpf(value: unknown) {
  return String(value || "").replace(/\D/g, "").slice(0, 11);
}

function isValidCpf(value: unknown) {
  const cpf = normalizeCpf(value);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;
  const digit = (length: number) => {
    let sum = 0;
    for (let index = 0; index < length; index++) {
      sum += Number(cpf[index]) * (length + 1 - index);
    }
    const remainder = (sum * 10) % 11;
    return remainder === 10 ? 0 : remainder;
  };
  return digit(9) === Number(cpf[9]) && digit(10) === Number(cpf[10]);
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

function mapUsuarioResponse(usuario: UsuarioRow) {
  return {
    id: usuario.id,
    nome: usuario.nome,
    email: usuario.email,
    perfil: usuario.perfil || "",
    status: usuario.status || "Ativo",
    unidade: usuario.unidade || "",
    equipe: usuario.equipe || "",
    tel: usuario.tel || "",
    banco: usuario.banco || "",
    agencia: usuario.agencia || "",
    conta: usuario.conta || "",
    tipoConta: usuario.tipo_conta || "",
    pixTipo: usuario.pix_tipo || "",
    pix: usuario.pix || "",
    cpf: usuario.cpf || "",
    nasc: usuario.nasc || "",
    cep: usuario.cep || "",
    endereco: usuario.endereco || "",
    cidade: usuario.cidade || "",
    estado: usuario.estado || "",
    rhContratacao: !!usuario.rh_contratacao,
  };
}

// Confere a sessão de verdade do Supabase Auth (o token JWT que o front-end
// manda no cabeçalho Authorization) e devolve o usuário correspondente da
// tabela `usuarios`, já checando se está ativo. Substitui o antigo esquema
// de "sessionToken" caseiro guardado em usuario_sessoes_app.
async function requireAuthenticatedUsuario(
  req: Request,
  supabase: ReturnType<typeof createServiceClient>,
) {
  const authHeader = req.headers.get("Authorization") || "";
  const jwt = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!jwt) {
    return { response: jsonResponse({ error: "Sessão ausente. Entre novamente para continuar." }, { status: 401 }) };
  }

  const { data: userData, error: userError } = await supabase.auth.getUser(jwt);
  if (userError || !userData || !userData.user) {
    return { response: jsonResponse({ error: "Sessão inválida ou expirada. Entre novamente para continuar." }, { status: 401 }) };
  }

  const { data: usuario, error: usuarioError } = await supabase
    .from("usuarios")
    .select("id,nome,email,perfil,status,unidade,equipe,tel,banco,agencia,conta,tipo_conta,pix_tipo,pix,cpf,nasc,cep,endereco,cidade,estado,rh_contratacao,auth_user_id")
    .eq("auth_user_id", userData.user.id)
    .maybeSingle();
  if (usuarioError) throw usuarioError;
  if (!usuario) {
    return { response: jsonResponse({ error: "Usuário não encontrado para esta sessão." }, { status: 404 }) };
  }
  if (!isUsuarioAtivo(usuario.status)) {
    return { response: jsonResponse({ error: "Usuário inativo. Não foi possível continuar." }, { status: 403 }) };
  }

  return { supabase, usuario };
}

function buildAllowedSelfUpdate(updates: UpdatePayload) {
  return {
    tel: normalizeText(updates.tel, 30),
    banco: normalizeText(updates.banco, 60),
    agencia: normalizeText(updates.agencia, 20),
    conta: normalizeText(updates.conta, 30),
    tipo_conta: normalizeText(updates.tipoConta, 30),
    pix_tipo: normalizeText(updates.pixTipo, 30),
    pix: normalizeText(updates.pix, 120),
  };
}

async function updateSelf(req: Request, body: Record<string, unknown>) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth.response;
  const usuario = auth.usuario;

  const updates = buildAllowedSelfUpdate((body.updates || {}) as UpdatePayload);
  if (!updates.tel || !updates.banco || !updates.conta || !updates.tipo_conta || !updates.pix_tipo || !updates.pix) {
    return jsonResponse({ error: "Telefone, banco, conta, tipo de conta, tipo de Pix e chave Pix são obrigatórios." }, { status: 400 });
  }

  const { data: usuarioAtualizado, error: updateError } = await supabase
    .from("usuarios")
    .update(updates)
    .eq("id", usuario.id)
    .select("id,nome,email,perfil,status,unidade,equipe,tel,banco,agencia,conta,tipo_conta,pix_tipo,pix,cpf,nasc,cep,endereco,cidade,estado,rh_contratacao")
    .single();

  if (updateError) throw updateError;

  return jsonResponse({
    ok: true,
    usuario: mapUsuarioResponse(usuarioAtualizado),
  });
}

async function changePassword(req: Request, body: Record<string, unknown>) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth.response;
  const usuario = auth.usuario;

  const novaSenha = String(body.novaSenha || "");
  if (novaSenha.length < 6) {
    return jsonResponse({ error: "A nova senha deve ter pelo menos 6 caracteres." }, { status: 400 });
  }

  if (!usuario.auth_user_id) {
    return jsonResponse({ error: "Conta sem login oficial vinculado. Fale com o administrador." }, { status: 409 });
  }

  const { error: authUpdateError } = await supabase.auth.admin.updateUserById(usuario.auth_user_id, {
    password: novaSenha,
  });
  if (authUpdateError) throw authUpdateError;

  // Mantido por segurança/rollback durante a transição — não é mais o que
  // decide o login, que agora é sempre conferido pelo Supabase Auth acima.
  const { error: upsertError } = await supabase
    .from("senhas")
    .upsert({ email: usuario.email, senha: novaSenha }, { onConflict: "email" });
  if (upsertError) throw upsertError;

  return jsonResponse({ ok: true });
}

// Permite que dono/diretor/financeiro/rh redefinam a senha de OUTRO usuário
// diretamente, sem depender do fluxo de e-mail "esqueci minha senha" (que
// usa o serviço de e-mail padrão do Supabase e tem um limite de envios bem
// baixo — sujeito a "email rate limit exceeded" quando há várias tentativas
// seguidas, como visto em casos de suporte reais). Usa a mesma API
// administrativa (`auth.admin`) já usada em completeUserInvite/changePassword.
async function adminResetPassword(req: Request, body: Record<string, unknown>) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth.response;
  if (!canManageUserInvites(auth.usuario.perfil)) {
    return jsonResponse({ error: "Seu perfil não possui permissão para redefinir a senha de outro usuário." }, { status: 403 });
  }

  const usuarioId = Number(body.usuarioId || 0);
  const novaSenha = String(body.novaSenha || "");
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    return jsonResponse({ error: "Usuário inválido." }, { status: 400 });
  }
  if (novaSenha.length < 6 || novaSenha.length > 200) {
    return jsonResponse({ error: "A nova senha deve ter entre 6 e 200 caracteres." }, { status: 400 });
  }

  const { data: alvo, error: alvoError } = await supabase
    .from("usuarios")
    .select("id,nome,email,auth_user_id")
    .eq("id", usuarioId)
    .maybeSingle();
  if (alvoError) throw alvoError;
  if (!alvo) {
    return jsonResponse({ error: "Usuário não encontrado." }, { status: 404 });
  }

  const emailAuth = String(alvo.email || "").trim().toLowerCase();
  if (alvo.auth_user_id) {
    const { error: authUpdateError } = await supabase.auth.admin.updateUserById(alvo.auth_user_id, {
      password: novaSenha,
    });
    if (authUpdateError) throw authUpdateError;
  } else {
    // Usuário nunca teve a conta oficial de login criada no Auth (ex.:
    // convite antigo que nunca chegou a ser concluído). Cria agora, já com
    // a senha definida — mesma lógica usada em completeUserInvite.
    if (!emailAuth) {
      return jsonResponse({ error: "Usuário sem e-mail cadastrado. Corrija o e-mail antes de redefinir a senha." }, { status: 409 });
    }
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: emailAuth,
      password: novaSenha,
      email_confirm: true,
      user_metadata: { usuario_id: alvo.id, nome: alvo.nome },
    });
    if (createError) throw createError;
    const authUserId = created.user?.id;
    if (authUserId) {
      const { error: linkError } = await supabase
        .from("usuarios")
        .update({ auth_user_id: authUserId })
        .eq("id", alvo.id);
      if (linkError) throw linkError;
    }
  }

  // Mantido por segurança/rollback durante a transição — mesma prática de changePassword.
  const { error: upsertError } = await supabase
    .from("senhas")
    .upsert({ email: emailAuth, senha: novaSenha }, { onConflict: "email" });
  if (upsertError) throw upsertError;

  return jsonResponse({ ok: true });
}

async function authorizeUserInvites(req: Request, _body: Record<string, unknown>) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth;
  if (!canManageUserInvites(auth.usuario.perfil)) {
    return { response: jsonResponse({ error: "Seu perfil não possui permissão para enviar convites." }, { status: 403 }) };
  }
  return auth;
}

async function createUserInvite(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeUserInvites(req, body);
  if ("response" in auth) return auth.response;

  const invite = (body.convite || {}) as UserInvitePayload;
  const nome = normalizeText(invite.nome, 80).toUpperCase();
  const email = normalizeEmail(invite.email);
  const perfil = canonicalInviteProfile(invite.perfil);
  const equipe = normalizeText(invite.equipe, 100);
  const unidade = canonicalInviteUnit(invite.unidade);
  const rhContratacao = Boolean(invite.rhContratacao ?? invite.rh_contratacao);

  if (!nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !perfil || !unidade) {
    return jsonResponse({ error: "Nome, e-mail válido, perfil e unidade são obrigatórios para o convite." }, { status: 400 });
  }

  const token = generateUserInviteToken();
  const tokenHash = await hashUserInviteToken(token);
  const expiraEm = buildUserInviteExpiryIso();
  const { data: registration, error: registrationError } = await auth.supabase.rpc("registrar_convite_usuario", {
    p_token_hash: tokenHash,
    p_nome: nome,
    p_email: email,
    p_perfil: perfil,
    p_equipe: equipe,
    p_unidade: unidade,
    p_rh_contratacao: rhContratacao,
    p_expira_em: expiraEm,
    p_criado_por: auth.usuario.nome,
    p_criado_por_id: auth.usuario.id,
    p_criado_por_email: auth.usuario.email,
  });

  if (registrationError) {
    if (String(registrationError.code || "") === "23505" || /já possui um usuário/i.test(String(registrationError.message || ""))) {
      return jsonResponse({ error: "Este e-mail já possui um usuário ativo ou inativo." }, { status: 409 });
    }
    throw registrationError;
  }

  const result = Array.isArray(registration) ? registration[0] : null;
  const usuarioId = Number(result?.usuario_id || 0);
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    throw new Error("O banco não confirmou o usuário pendente do convite.");
  }

  const { data: usuario, error: userError } = await auth.supabase
    .from("usuarios")
    .select("id,nome,email,perfil,status,unidade,equipe,tel,banco,agencia,conta,tipo_conta,pix_tipo,pix,cpf,nasc,cep,endereco,cidade,estado,rh_contratacao")
    .eq("id", usuarioId)
    .single();
  if (userError) throw userError;

  return jsonResponse({
    ok: true,
    link: buildUserInviteLink(token),
    expiresAt: expiraEm,
    usuario: mapUsuarioResponse(usuario),
  });
}

async function createUserContract(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeUserInvites(req, body);
  if ("response" in auth) return auth.response;

  const invite = (body.convite || {}) as UserContractPayload;
  const nome = normalizeText(invite.nome, 80).toUpperCase();
  const email = normalizeEmail(invite.email);
  const perfil = canonicalInviteProfile(invite.perfil);
  const equipe = normalizeText(invite.equipe, 100);
  const unidade = canonicalInviteUnit(invite.unidade);
  const rhContratacao = Boolean(invite.rhContratacao ?? invite.rh_contratacao);
  const nomeEmpresa = normalizeText(invite.nomeEmpresa, 160);
  const cnpjEmpresa = normalizeText(invite.cnpjEmpresa, 20);
  const enderecoEmpresa = normalizeText(invite.enderecoEmpresa, 240);

  if (!nome || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !unidade) {
    return jsonResponse({ error: "Nome, e-mail válido e unidade são obrigatórios para o contrato." }, { status: 400 });
  }
  if (perfil !== "Corretor") {
    return jsonResponse({ error: "O fluxo de contrato via Clicksign é exclusivo para o perfil Corretor." }, { status: 400 });
  }
  if (!nomeEmpresa || !cnpjEmpresa || !enderecoEmpresa) {
    return jsonResponse({ error: "Informe o nome do MEI, o CNPJ e o endereço da empresa do corretor." }, { status: 400 });
  }

  const usuarioExistente = await auth.supabase
    .from("usuarios")
    .select("id,status")
    .ilike("email", email)
    .maybeSingle();
  if (usuarioExistente.error) throw usuarioExistente.error;
  if (usuarioExistente.data && String(usuarioExistente.data.status || "").toLowerCase() !== "pendente") {
    return jsonResponse({ error: "Este e-mail já possui um usuário ativo ou inativo." }, { status: 409 });
  }

  const contratoExistente = await auth.supabase
    .from("contratos_clicksign_pendentes")
    .select("id")
    .ilike("email", email)
    .eq("status", "aguardando_assinatura")
    .maybeSingle();
  if (contratoExistente.error) throw contratoExistente.error;
  if (contratoExistente.data) {
    return jsonResponse({ error: "Já existe um contrato aguardando assinatura para este e-mail." }, { status: 409 });
  }

  const { envelopeId, documentId } = await criarContratoClicksign({
    nomeCorretor: nome,
    emailCorretor: email,
    nomeEmpresa,
    cnpjEmpresa,
    enderecoEmpresa,
  });

  const { error: insertError } = await auth.supabase.from("contratos_clicksign_pendentes").insert({
    nome,
    email,
    perfil,
    equipe,
    unidade,
    rh_contratacao: rhContratacao,
    nome_empresa: nomeEmpresa,
    cnpj_empresa: cnpjEmpresa,
    endereco_empresa: enderecoEmpresa,
    clicksign_envelope_key: envelopeId,
    clicksign_document_key: documentId,
    criado_por: auth.usuario.nome,
    criado_por_id: auth.usuario.id,
    criado_por_email: auth.usuario.email,
  });
  if (insertError) throw insertError;

  return jsonResponse({ ok: true, envelopeId, documentId });
}

// Reenvia manualmente a notificação por e-mail de um contrato Clicksign que
// já está com o envelope criado e "running", mas cujo signatário não
// recebeu o e-mail (ex.: contratos criados antes da correção que passou a
// chamar POST /envelopes/{id}/notifications automaticamente). Não cria nada
// novo -- só localiza o envelope pendente pelo e-mail e pede à Clicksign
// para notificar de novo.
async function resendContractNotification(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeUserInvites(req, body);
  if ("response" in auth) return auth.response;

  const email = normalizeEmail(body.email);
  if (!email) {
    return jsonResponse({ error: "Informe o e-mail do corretor para reenviar a notificação." }, { status: 400 });
  }

  const { data: contrato, error: contratoError } = await auth.supabase
    .from("contratos_clicksign_pendentes")
    .select("id,email,clicksign_envelope_key,status")
    .ilike("email", email)
    .eq("status", "aguardando_assinatura")
    .maybeSingle();
  if (contratoError) throw contratoError;
  if (!contrato || !contrato.clicksign_envelope_key) {
    return jsonResponse({ error: "Nenhum contrato aguardando assinatura encontrado para este e-mail." }, { status: 404 });
  }

  await clicksignRequest(`/envelopes/${contrato.clicksign_envelope_key}/notifications`, "POST", {
    data: {
      type: "notifications",
      attributes: {},
    },
  });

  return jsonResponse({ ok: true, envelopeId: contrato.clicksign_envelope_key });
}

// Lista os contratos de parceria (Corretor PJ) ainda aguardando assinatura
// no Clicksign. Enquanto o corretor não assina, não existe linha em
// `usuarios` para ele (só é criada pelo webhook, ao concluir a assinatura),
// então é essa consulta que permite ao admin localizar/gerenciar um convite
// que travou antes da assinatura -- caso contrário ele fica "invisível" no
// módulo Usuários.
async function listPendingUserContracts(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeUserInvites(req, body);
  if ("response" in auth) return auth.response;

  const { data, error } = await auth.supabase
    .from("contratos_clicksign_pendentes")
    .select("id,nome,email,perfil,equipe,unidade,nome_empresa,cnpj_empresa,clicksign_envelope_key,criado_por,criado_em")
    .eq("status", "aguardando_assinatura")
    .order("criado_em", { ascending: false });
  if (error) throw error;

  return jsonResponse({ ok: true, contratos: data || [] });
}

// Cancela um contrato aguardando assinatura: tenta cancelar o envelope no
// Clicksign (o link que o corretor recebeu passa a mostrar "cancelado" em
// vez de permitir assinatura) e marca o registro local como "cancelado".
// Isso libera o e-mail para um novo convite -- hoje createUserContract
// recusa criar um segundo contrato enquanto existir um
// "aguardando_assinatura" para o mesmo e-mail.
async function cancelUserContract(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeUserInvites(req, body);
  if ("response" in auth) return auth.response;

  const contratoId = Number(body.contratoId || 0);
  if (!Number.isInteger(contratoId) || contratoId <= 0) {
    return jsonResponse({ error: "Contrato inválido." }, { status: 400 });
  }

  const { data: contrato, error: contratoError } = await auth.supabase
    .from("contratos_clicksign_pendentes")
    .select("id,email,clicksign_envelope_key,status")
    .eq("id", contratoId)
    .maybeSingle();
  if (contratoError) throw contratoError;
  if (!contrato) {
    return jsonResponse({ error: "Contrato não encontrado." }, { status: 404 });
  }
  if (contrato.status !== "aguardando_assinatura") {
    return jsonResponse({ error: "Este contrato não está mais aguardando assinatura." }, { status: 409 });
  }

  let clicksignCancelado = false;
  let avisoClicksign: string | null = null;
  if (contrato.clicksign_envelope_key) {
    try {
      await clicksignRequest(`/envelopes/${contrato.clicksign_envelope_key}`, "PATCH", {
        data: {
          id: contrato.clicksign_envelope_key,
          type: "envelopes",
          attributes: { status: "canceled" },
        },
      });
      clicksignCancelado = true;
    } catch (e) {
      avisoClicksign = normalizeErrorMessage(e);
    }
  }

  const { error: updateError } = await auth.supabase
    .from("contratos_clicksign_pendentes")
    .update({
      status: "cancelado",
      erro: avisoClicksign ? `Cancelado no sistema; Clicksign: ${avisoClicksign}` : null,
    })
    .eq("id", contratoId);
  if (updateError) throw updateError;

  return jsonResponse({ ok: true, clicksignCancelado, aviso: avisoClicksign });
}

// Cancela a fila de mensagens pendentes na Z-API (mensagens ja aceitas pela
// Z-API -- status "enfileirada" -- mas ainda nao confirmadas como entregues).
// Usado antes de reconectar um numero de WhatsApp que foi desconectado por
// suspeita de spam: sem isso, ao reconectar, a Z-API despeja de uma vez todo
// o backlog acumulado, o que pode disparar um novo bloqueio. Chama
// DELETE /queue da Z-API (apaga a fila inteira do lado deles) e marca como
// "cancelada" os registros correspondentes na nossa tabela de notificacoes.
async function cancelarFilaZapiPendente(req: Request, body: Record<string, unknown>) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth.response;
  if (!canManageZapiQueue(auth.usuario.perfil)) {
    return jsonResponse({ error: "Seu perfil não possui acesso para cancelar a fila do WhatsApp." }, { status: 403 });
  }

  const instanceId = Deno.env.get("ZAPI_INSTANCE_ID");
  const token = Deno.env.get("ZAPI_INSTANCE_TOKEN");
  const clientToken = Deno.env.get("ZAPI_CLIENT_TOKEN");
  if (!instanceId || !token || !clientToken) {
    return jsonResponse({ error: "As secrets da Z-API não estão configuradas neste projeto." }, { status: 500 });
  }
  const apiBase = `https://api.z-api.io/instances/${instanceId}/token/${token}`;
  const zapiHeaders = { "Content-Type": "application/json", "Client-Token": clientToken };

  // Só para informar quantas mensagens existiam na fila -- não é crítico se
  // essa leitura falhar (o endpoint de listagem está marcado como obsoleto
  // pela própria Z-API), o importante é o DELETE abaixo.
  let pendentesNaZapiAntes: number | null = null;
  try {
    const listResp = await fetch(`${apiBase}/queue?page=1&pageSize=1000`, { headers: zapiHeaders });
    if (listResp.ok) {
      const listData = await listResp.json().catch(() => null);
      const messages = Array.isArray(listData?.messages)
        ? listData.messages
        : Array.isArray(listData)
        ? listData
        : null;
      if (Array.isArray(messages)) pendentesNaZapiAntes = messages.length;
    }
  } catch {
    // segue mesmo se a leitura falhar
  }

  const deleteResp = await fetch(`${apiBase}/queue`, { method: "DELETE", headers: zapiHeaders });
  const deleteText = await deleteResp.text();
  if (!deleteResp.ok) {
    return jsonResponse({
      error: `Falha ao limpar a fila na Z-API (HTTP ${deleteResp.status}): ${deleteText.slice(0, 300)}`,
    }, { status: 502 });
  }

  const { data: canceladas, error: updateError } = await supabase
    .from("venda_notificacoes_zapi")
    .update({
      status: "ignorado",
      erro: "Fila cancelada manualmente antes de reconectar o WhatsApp.",
      atualizado_em: new Date().toISOString(),
    })
    .eq("status", "enfileirada")
    .select("id");
  if (updateError) throw updateError;

  return jsonResponse({
    ok: true,
    pendentesNaZapiAntes,
    canceladasNoBanco: Array.isArray(canceladas) ? canceladas.length : 0,
  });
}

// Checagem "segura" para a tela de login: confere se o e-mail existe e qual
// o status da conta, SEM devolver nenhum dado sensível (nome, telefone,
// dados bancários, CPF, etc.). Não exige sessão — é chamada antes do login
// de verdade acontecer, então precisa ser deliberadamente mínima.
async function checkLoginEmail(body: Record<string, unknown>) {
  const email = normalizeEmail(body.email);
  if (!email) {
    return jsonResponse({ ok: true, existe: false, status: "" });
  }

  const supabase = createServiceClient();
  const { data: usuario, error } = await supabase
    .from("usuarios")
    .select("status")
    .eq("email", email)
    .maybeSingle();
  if (error) throw error;

  return jsonResponse({
    ok: true,
    existe: !!usuario,
    status: usuario ? String(usuario.status || "Ativo") : "",
  });
}

async function getUserInvite(body: Record<string, unknown>) {
  const token = normalizeText(body.token, 160).toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(token)) {
    return jsonResponse({ error: "Convite inválido. Solicite um novo convite ao administrador." }, { status: 404 });
  }

  const supabase = createServiceClient();
  const tokenHash = await hashUserInviteToken(token);
  const { data: invite, error } = await supabase
    .from("convites_usuarios")
    .select(USER_INVITE_SELECT)
    .eq("token_hash", tokenHash)
    .maybeSingle();
  if (error) throw error;
  if (!invite || invite.usado_em || invite.revogado_em) {
    return jsonResponse({ error: "Convite inválido ou já utilizado. Solicite um novo convite." }, { status: 404 });
  }
  if (Date.parse(String(invite.expira_em || "")) <= Date.now()) {
    return jsonResponse({ error: "Este convite expirou. Solicite um novo convite ao administrador." }, { status: 410 });
  }

  return jsonResponse({
    ok: true,
    convite: {
      nome: invite.nome,
      email: invite.email,
      perfil: invite.perfil,
      equipe: invite.equipe || "",
      unidade: invite.unidade,
      rhContratacao: !!invite.rh_contratacao,
      expiresAt: invite.expira_em,
    },
  });
}

async function completeUserInvite(body: Record<string, unknown>) {
  const token = normalizeText(body.token, 160).toLowerCase();
  const details = (body.dados || {}) as UserInviteCompletionPayload;
  const senha = String(body.senha || "");
  const nome = normalizeText(details.nome, 80).toUpperCase();
  const tel = normalizeText(details.tel, 30);
  const nasc = normalizeIsoDate(details.nasc);
  const cpf = normalizeCpf(details.cpf);
  const cep = String(details.cep || "").replace(/\D/g, "").slice(0, 8);
  const endereco = normalizeText(details.endereco || details.end, 180);
  const cidade = normalizeText(details.cidade, 100);
  const estado = normalizeText(details.estado, 2).toUpperCase();
  const banco = normalizeText(details.banco, 100);
  const agencia = normalizeText(details.agencia, 30);
  const conta = normalizeText(details.conta, 40);
  const tipoConta = normalizeText(details.tipoConta || details.tipo_conta, 30);
  const pixTipo = normalizeText(details.pixTipo || details.pix_tipo, 30);
  const pix = normalizeText(details.pix, 180);

  if (!/^[0-9a-f]{64}$/.test(token)) {
    return jsonResponse({ error: "Convite inválido. Solicite um novo convite ao administrador." }, { status: 404 });
  }
  if (!nome || tel.replace(/\D/g, "").length < 8 || !nasc || !isValidCpf(cpf) || cep.length !== 8 || !endereco || !cidade || estado.length !== 2) {
    return jsonResponse({ error: "Revise os dados pessoais obrigatórios antes de concluir o cadastro." }, { status: 400 });
  }
  if (!banco || !conta || !tipoConta || !pixTipo || !pix) {
    return jsonResponse({ error: "Banco, conta, tipo de conta e chave Pix são obrigatórios." }, { status: 400 });
  }
  if (senha.length < 6 || senha.length > 200) {
    return jsonResponse({ error: "A senha deve ter entre 6 e 200 caracteres." }, { status: 400 });
  }

  const supabase = createServiceClient();
  const tokenHash = await hashUserInviteToken(token);
  const { data: completion, error: completionError } = await supabase.rpc("concluir_convite_usuario", {
    p_token_hash: tokenHash,
    p_nome: nome,
    p_tel: tel,
    p_nasc: nasc,
    p_cpf: cpf,
    p_cep: cep,
    p_endereco: endereco,
    p_cidade: cidade,
    p_estado: estado,
    p_banco: banco,
    p_agencia: agencia,
    p_conta: conta,
    p_tipo_conta: tipoConta,
    p_pix_tipo: pixTipo,
    p_pix: pix,
    p_senha: senha,
  });

  if (completionError) {
    const message = String(completionError.message || "");
    if (/expirou/i.test(message)) return jsonResponse({ error: message }, { status: 410 });
    if (/inválido|utilizado|pendente/i.test(message)) return jsonResponse({ error: message }, { status: 409 });
    throw completionError;
  }

  const result = Array.isArray(completion) ? completion[0] : null;
  const usuarioId = Number(result?.usuario_id || 0);
  if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
    throw new Error("O banco não confirmou a conclusão do cadastro.");
  }

  const { data: usuario, error: userError } = await supabase
    .from("usuarios")
    .select("id,nome,email,perfil,status,unidade,equipe,tel,banco,agencia,conta,tipo_conta,pix_tipo,pix,cpf,nasc,cep,endereco,cidade,estado,rh_contratacao,auth_user_id")
    .eq("id", usuarioId)
    .single();
  if (userError) throw userError;

  // Garante a conta oficial de login no Supabase Auth (`auth.users`) para
  // este usuário. Sem isso o cadastro fica "Ativo" na tabela `usuarios`
  // (e a senha fica salva na tabela legada `senhas`), mas o login sempre
  // falha com "Senha incorreta", pois `signInWithPassword` verifica a senha
  // contra o Auth — não contra a tabela `senhas`. Mesma lógica usada pela
  // migração `migrate-create-auth-users` para os usuários que já existiam.
  const emailAuth = String(usuario.email || "").trim().toLowerCase();
  if (usuario.auth_user_id) {
    const { error: authUpdateError } = await supabase.auth.admin.updateUserById(usuario.auth_user_id, {
      password: senha,
    });
    if (authUpdateError) throw authUpdateError;
  } else {
    const { data: created, error: createError } = await supabase.auth.admin.createUser({
      email: emailAuth,
      password: senha,
      email_confirm: true,
      user_metadata: { usuario_id: usuario.id, nome: usuario.nome },
    });
    if (createError) throw createError;

    const authUserId = created.user?.id;
    if (authUserId) {
      const { error: linkError } = await supabase
        .from("usuarios")
        .update({ auth_user_id: authUserId })
        .eq("id", usuario.id);
      if (linkError) throw linkError;
      usuario.auth_user_id = authUserId;
    }
  }

  return jsonResponse({ ok: true, usuario: mapUsuarioResponse(usuario) });
}

async function authorizePayroll(req: Request, _body: Record<string, unknown>) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth;
  if (!canManagePayroll(auth.usuario.perfil)) {
    return { response: jsonResponse({ error: "Seu perfil não possui acesso à folha de pagamento." }, { status: 403 }) };
  }
  return auth;
}

const PAYROLL_SELECT = "id,nome,cpf,funcao,salario,chave_pix,banco,criado_por,criado_por_id,criado_por_email,atualizado_em";

// Coluna usuario_id (folha ligada ao cadastro, etapa 6). Antes da migração
// ela não existe: a folha segue funcionando sem a ligação.
function payrollMissingUserColumn(error: unknown) {
  const text = String((error as { message?: string })?.message || "").toLowerCase();
  return text.includes("usuario_id") && (text.includes("does not exist") || text.includes("schema cache"));
}

async function listPayroll(req: Request, body: Record<string, unknown>) {
  const auth = await authorizePayroll(req, body);
  if ("response" in auth) return auth.response;

  const comUsuario = await auth.supabase
    .from("folha_pagamento_colaboradores")
    .select(`${PAYROLL_SELECT},usuario_id`)
    .order("nome");
  // deno-lint-ignore no-explicit-any
  let data: any[] | null = comUsuario.data;
  let error = comUsuario.error;
  if (error && payrollMissingUserColumn(error)) {
    ({ data, error } = await auth.supabase
      .from("folha_pagamento_colaboradores")
      .select(PAYROLL_SELECT)
      .order("nome"));
  }
  if (error) throw error;

  return jsonResponse({ ok: true, colaboradores: data || [] });
}

async function savePayroll(req: Request, body: Record<string, unknown>) {
  const auth = await authorizePayroll(req, body);
  if ("response" in auth) return auth.response;

  const colaborador = (body.colaborador || {}) as PayrollPayload;
  const id = Number(body.id || 0);
  const nome = normalizeText(colaborador.nome, 160).toUpperCase();
  const cpf = normalizeCpf(colaborador.cpf);
  const funcao = normalizeText(colaborador.funcao, 100).toUpperCase();
  const salario = Number(colaborador.salario || 0);
  const chavePix = normalizeText(colaborador.chave_pix || colaborador.chavePix, 180);
  const banco = normalizeText(colaborador.banco, 100).toUpperCase();

  if (!nome || !isValidCpf(cpf) || !funcao || !Number.isFinite(salario) || salario <= 0 || !chavePix || !banco) {
    return jsonResponse({ error: "Nome, CPF válido, função, salário, chave PIX e banco são obrigatórios." }, { status: 400 });
  }

  // Cadastro do colaborador no sistema (opcional). Só aceita um que existe.
  const usuarioIdBruto = colaborador.usuario_id ?? colaborador.usuarioId;
  const informouUsuario = usuarioIdBruto !== undefined;
  let usuarioId: number | null = null;
  if (usuarioIdBruto !== null && usuarioIdBruto !== undefined && String(usuarioIdBruto).trim() !== "") {
    usuarioId = Number(usuarioIdBruto);
    if (!Number.isInteger(usuarioId) || usuarioId <= 0) {
      return jsonResponse({ error: "Cadastro do colaborador inválido." }, { status: 400 });
    }
    const { data: usuarioLigado, error: usuarioLigadoError } = await auth.supabase
      .from("usuarios").select("id").eq("id", usuarioId).maybeSingle();
    if (usuarioLigadoError) throw usuarioLigadoError;
    if (!usuarioLigado) {
      return jsonResponse({ error: "O cadastro escolhido não existe mais." }, { status: 400 });
    }
  }

  const payload: Record<string, unknown> = {
    nome,
    cpf,
    funcao,
    salario,
    chave_pix: chavePix,
    banco,
    criado_por: auth.usuario.nome,
    criado_por_id: auth.usuario.id,
    criado_por_email: auth.usuario.email,
    atualizado_em: new Date().toISOString(),
  };
  if (informouUsuario) payload.usuario_id = usuarioId;

  const run = (dados: Record<string, unknown>, select: string) => {
    const query = id > 0
      ? auth.supabase.from("folha_pagamento_colaboradores").update(dados).eq("id", id)
      : auth.supabase.from("folha_pagamento_colaboradores").insert(dados);
    // deno-lint-ignore no-explicit-any
    return query.select(select).single() as unknown as Promise<{ data: any; error: any }>;
  };
  let { data, error } = await run(payload, `${PAYROLL_SELECT},usuario_id`);
  if (error && payrollMissingUserColumn(error)) {
    const { usuario_id: _ignorado, ...semUsuario } = payload;
    ({ data, error } = await run(semUsuario, PAYROLL_SELECT));
  }

  if (error) {
    if (String(error.code || "") === "23505") {
      const texto = String(error.message || "").toLowerCase();
      if (texto.includes("usuario")) {
        return jsonResponse({ error: "Este colaborador do sistema já está ligado a outra pessoa da folha." }, { status: 409 });
      }
      return jsonResponse({ error: "Este CPF já está cadastrado na folha de pagamento." }, { status: 409 });
    }
    throw error;
  }

  return jsonResponse({ ok: true, colaborador: data });
}

async function deletePayroll(req: Request, body: Record<string, unknown>) {
  const auth = await authorizePayroll(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ error: "Cadastro inválido para exclusão." }, { status: 400 });
  }

  const { error } = await auth.supabase
    .from("folha_pagamento_colaboradores")
    .delete()
    .eq("id", id);
  if (error) throw error;
  return jsonResponse({ ok: true });
}

async function authorizeAtoRefunds(req: Request, _body: Record<string, unknown>) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth;
  if (!canManageAtoRefunds(auth.usuario.perfil)) {
    return { response: jsonResponse({ error: "Seu perfil não possui acesso aos reembolsos de ATO." }, { status: 403 }) };
  }
  return auth;
}

async function listAtoRefunds(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoRefunds(req, body);
  if ("response" in auth) return auth.response;

  const { data, error } = await auth.supabase
    .from("reembolsos_ato")
    .select(ATO_REFUND_SELECT)
    .order("data_prevista")
    .order("cliente");
  if (error) throw error;
  return jsonResponse({ ok: true, reembolsos: data || [] });
}

async function saveAtoRefund(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoRefunds(req, body);
  if ("response" in auth) return auth.response;

  const reembolso = (body.reembolso || {}) as AtoRefundPayload;
  const id = Number(body.id || 0);
  let cliente = normalizeText(reembolso.cliente, 160).toUpperCase();
  const telefone = normalizeText(reembolso.telefone, 30);
  let valor = Number(reembolso.valor || 0);
  const dataPrevista = normalizeIsoDate(reembolso.data_prevista || reembolso.dataPrevista);
  const banco = normalizeText(reembolso.banco, 100).toUpperCase();
  const chavePix = normalizeText(reembolso.chave_pix || reembolso.chavePix, 180);

  if (!cliente || telefone.replace(/\D/g, "").length < 8 || !Number.isFinite(valor) || valor <= 0 || !dataPrevista || !banco || !chavePix) {
    return jsonResponse({ error: "Cliente, telefone, valor, data prevista, banco e chave PIX são obrigatórios." }, { status: 400 });
  }

  if (id > 0) {
    const { data: atual, error: atualError } = await auth.supabase
      .from("reembolsos_ato")
      .select("id,status,cliente,valor,conta_ato_entrada_id")
      .eq("id", id)
      .maybeSingle();
    if (atualError) throw atualError;
    if (!atual) return jsonResponse({ error: "Reembolso não encontrado." }, { status: 404 });
    if (String(atual.status) === "reembolsado") {
      return jsonResponse({ error: "Este reembolso já foi reembolsado e não pode ser alterado." }, { status: 409 });
    }
    // Programado pela Conta de ATO: cliente e valor (ATO cheio) ficam travados.
    if (atual.conta_ato_entrada_id) {
      cliente = String(atual.cliente || cliente);
      valor = Number(atual.valor || valor);
    }
  }

  const payload = {
    cliente,
    telefone,
    valor,
    data_prevista: dataPrevista,
    banco,
    chave_pix: chavePix,
    criado_por: auth.usuario.nome,
    criado_por_id: auth.usuario.id,
    criado_por_email: auth.usuario.email,
    atualizado_em: new Date().toISOString(),
  };
  const query = id > 0
    ? auth.supabase.from("reembolsos_ato").update(payload).eq("id", id)
    : auth.supabase.from("reembolsos_ato").insert(payload);
  const { data, error } = await query.select(ATO_REFUND_SELECT).single();
  if (error) throw error;
  return jsonResponse({ ok: true, reembolso: data });
}

async function deleteAtoRefund(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoRefunds(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ error: "Reembolso inválido para exclusão." }, { status: 400 });
  }

  const { data, error } = await auth.supabase.rpc("excluir_reembolso_ato_completo", { p_id: id });
  if (error) throw error;
  const removido = Array.isArray(data) ? data[0] : null;
  if (!removido) return jsonResponse({ error: "Reembolso não encontrado." }, { status: 404 });

  const receiptBucket = String(removido.comprovante_storage_bucket_removido || "");
  const receiptPath = String(removido.comprovante_storage_path_removido || "");
  let receiptRemoved = !receiptPath;
  if (receiptBucket === ATO_RECEIPT_BUCKET && receiptPath.startsWith(`${id}/`)) {
    const { error: removeError } = await auth.supabase.storage.from(ATO_RECEIPT_BUCKET).remove([receiptPath]);
    if (removeError) {
      console.warn("Falha ao remover comprovante do ATO excluído", { id, receiptPath, error: removeError.message });
    } else {
      receiptRemoved = true;
    }
  }

  return jsonResponse({
    ok: true,
    reembolsoId: removido.reembolso_id,
    financeiroLancamentoId: removido.financeiro_lancamento_id_removido || null,
    financeiroRefLocal: `fin-reembolso-ato-${id}`,
    comprovanteRemovido: receiptRemoved,
  });
}

async function markAtoRefunded(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoRefunds(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  const requestedDate = normalizeIsoDate(body.data_reembolso);
  if (!Number.isInteger(id) || id <= 0 || !requestedDate) {
    return jsonResponse({ error: "Reembolso ou data de pagamento inválidos para a baixa." }, { status: 400 });
  }

  const { data: reembolso, error: refundError } = await auth.supabase
    .from("reembolsos_ato")
    .select(ATO_REFUND_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (refundError) throw refundError;
  if (!reembolso) return jsonResponse({ error: "Reembolso não encontrado." }, { status: 404 });

  const dataReembolso = String(reembolso.status) === "reembolsado"
    ? normalizeIsoDate(reembolso.data_reembolso) || requestedDate
    : requestedDate;
  // Reembolsos baixados antes da Conta de ATO continuam com o lancamento no
  // Financeiro. A partir de agora, a devolucao sai da Conta de ATO.
  if (reembolso.financeiro_lancamento_id) {
    const { data: lancamentoLegado, error: legadoError } = await auth.supabase
      .from("financeiro_lancamentos")
      .select("*")
      .eq("id", reembolso.financeiro_lancamento_id)
      .maybeSingle();
    if (legadoError) throw legadoError;
    return jsonResponse({ ok: true, reembolso, lancamento: lancamentoLegado || null, movimentoContaAto: null });
  }

  // A devolucao entra na Conta de ATO e fecha a entrada do mesmo cliente
  // (um ATO so tem uma saida). Ver 20261210200000_conta_ato_reembolso_vinculo.sql.
  const { data: movimentoId, error: movError } = await auth.supabase.rpc("conta_ato_registrar_devolucao_reembolso", {
    p_reembolso_id: id,
    p_data: dataReembolso,
    p_criado_por: auth.usuario.nome,
    p_criado_por_id: auth.usuario.id,
    p_criado_por_email: auth.usuario.email,
  });
  if (movError) throw movError;
  const movimento = await contaAtoBuscarMovimento(auth.supabase, Number(movimentoId));
  if (!movimento) throw new Error("A devolução não foi registrada na Conta de ATO.");
  const entradaContaAto = movimento.entrada_id
    ? await contaAtoBuscarMovimento(auth.supabase, Number(movimento.entrada_id))
    : null;

  const { data: atualizado, error: updateError } = await auth.supabase
    .from("reembolsos_ato")
    .update({
      status: "reembolsado",
      data_reembolso: dataReembolso,
      conta_ato_movimento_id: movimento.id,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", id)
    .select(ATO_REFUND_SELECT)
    .single();
  if (updateError) throw updateError;

  return jsonResponse({ ok: true, reembolso: atualizado, lancamento: null, movimentoContaAto: movimento, entradaContaAto });
}

async function createAtoReceiptUpload(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoRefunds(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  const name = normalizeReceiptName(body.nome);
  const mime = normalizeReceiptMime(body.mime);
  const size = Number(body.size || 0);
  if (!Number.isInteger(id) || id <= 0 || !mime || !Number.isFinite(size) || size <= 0 || size > ATO_RECEIPT_MAX_SIZE) {
    return jsonResponse({ error: "Envie um comprovante em PDF, JPG, PNG ou WEBP com no máximo 10MB." }, { status: 400 });
  }

  const { data: reembolso, error: refundError } = await auth.supabase
    .from("reembolsos_ato")
    .select("id,status")
    .eq("id", id)
    .maybeSingle();
  if (refundError) throw refundError;
  if (!reembolso) return jsonResponse({ error: "Reembolso não encontrado." }, { status: 404 });
  if (String(reembolso.status) !== "reembolsado") {
    return jsonResponse({ error: "O comprovante só pode ser anexado depois que o reembolso for concluído." }, { status: 409 });
  }

  const path = `${id}/${crypto.randomUUID()}.${receiptExtension(mime)}`;
  const { data, error } = await auth.supabase.storage
    .from(ATO_RECEIPT_BUCKET)
    .createSignedUploadUrl(path);
  if (error) throw error;
  if (!data?.token) throw new Error("O armazenamento não retornou a autorização para o upload.");

  return jsonResponse({
    ok: true,
    upload: {
      bucket: ATO_RECEIPT_BUCKET,
      path,
      token: data.token,
      nome: name,
      mime,
      size,
    },
  });
}

async function confirmAtoReceiptUpload(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoRefunds(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  const name = normalizeReceiptName(body.nome);
  const mime = normalizeReceiptMime(body.mime);
  const size = Number(body.size || 0);
  const bucket = String(body.bucket || "").trim();
  const path = String(body.path || "").trim();
  const expectedPrefix = `${id}/`;
  if (!Number.isInteger(id) || id <= 0 || bucket !== ATO_RECEIPT_BUCKET || !path.startsWith(expectedPrefix) || path.includes("..") || !mime || !Number.isFinite(size) || size <= 0 || size > ATO_RECEIPT_MAX_SIZE) {
    return jsonResponse({ error: "Dados do comprovante inválidos para confirmação." }, { status: 400 });
  }

  const { data: reembolso, error: refundError } = await auth.supabase
    .from("reembolsos_ato")
    .select(ATO_REFUND_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (refundError) throw refundError;
  if (!reembolso) return jsonResponse({ error: "Reembolso não encontrado." }, { status: 404 });
  if (String(reembolso.status) !== "reembolsado") {
    return jsonResponse({ error: "O comprovante só pode ser anexado depois que o reembolso for concluído." }, { status: 409 });
  }

  const fileName = path.slice(expectedPrefix.length);
  if (!fileName || fileName.includes("/")) {
    return jsonResponse({ error: "Caminho do comprovante inválido." }, { status: 400 });
  }
  const { data: objects, error: listError } = await auth.supabase.storage
    .from(ATO_RECEIPT_BUCKET)
    .list(String(id), { search: fileName, limit: 20 });
  if (listError) throw listError;
  if (!(objects || []).some((item) => item.name === fileName)) {
    return jsonResponse({ error: "O arquivo enviado não foi localizado no armazenamento." }, { status: 400 });
  }

  const oldBucket = String(reembolso.comprovante_storage_bucket || "");
  const oldPath = String(reembolso.comprovante_storage_path || "");
  const { data: atualizado, error: updateError } = await auth.supabase
    .from("reembolsos_ato")
    .update({
      comprovante_nome: name,
      comprovante_mime: mime,
      comprovante_size: Math.round(size),
      comprovante_storage_bucket: ATO_RECEIPT_BUCKET,
      comprovante_storage_path: path,
      atualizado_em: new Date().toISOString(),
    })
    .eq("id", id)
    .select(ATO_REFUND_SELECT)
    .single();
  if (updateError) throw updateError;

  if (oldBucket === ATO_RECEIPT_BUCKET && oldPath && oldPath !== path) {
    const { error: removeError } = await auth.supabase.storage.from(ATO_RECEIPT_BUCKET).remove([oldPath]);
    if (removeError) console.warn("Falha ao remover comprovante substituído do ATO", { id, oldPath, error: removeError.message });
  }

  // A devolucao gerada na Conta de ATO mostra o mesmo comprovante.
  const movimentoId = Number(atualizado.conta_ato_movimento_id || 0);
  if (movimentoId > 0) {
    const { error: limparError } = await auth.supabase
      .from("conta_ato_comprovantes")
      .delete()
      .eq("movimento_id", movimentoId)
      .eq("storage_bucket", ATO_RECEIPT_BUCKET);
    if (limparError) console.warn("Falha ao limpar comprovante antigo na Conta de ATO", { id, error: limparError.message });
    const { error: espelhoError } = await auth.supabase.from("conta_ato_comprovantes").insert({
      movimento_id: movimentoId,
      nome: name,
      mime,
      tamanho: Math.round(size),
      storage_bucket: ATO_RECEIPT_BUCKET,
      storage_path: path,
      enviado_por: auth.usuario.nome,
      enviado_por_id: auth.usuario.id,
    });
    if (espelhoError) console.warn("Falha ao vincular comprovante do reembolso na Conta de ATO", { id, error: espelhoError.message });
  }
  return jsonResponse({ ok: true, reembolso: atualizado });
}

async function getAtoReceiptUrl(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoRefunds(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ error: "Reembolso inválido para abrir o comprovante." }, { status: 400 });
  }

  const { data: reembolso, error: refundError } = await auth.supabase
    .from("reembolsos_ato")
    .select("id,comprovante_nome,comprovante_storage_bucket,comprovante_storage_path")
    .eq("id", id)
    .maybeSingle();
  if (refundError) throw refundError;
  if (!reembolso) return jsonResponse({ error: "Reembolso não encontrado." }, { status: 404 });
  const bucket = String(reembolso.comprovante_storage_bucket || "");
  const path = String(reembolso.comprovante_storage_path || "");
  if (bucket !== ATO_RECEIPT_BUCKET || !path.startsWith(`${id}/`)) {
    return jsonResponse({ error: "Este reembolso ainda não possui comprovante." }, { status: 404 });
  }

  const { data, error } = await auth.supabase.storage.from(ATO_RECEIPT_BUCKET).createSignedUrl(path, 300);
  if (error) throw error;
  if (!data?.signedUrl) throw new Error("Não foi possível gerar o acesso temporário ao comprovante.");
  return jsonResponse({ ok: true, url: data.signedUrl, nome: reembolso.comprovante_nome || "Comprovante", expiresIn: 300 });
}

// --- Conta de ATO -----------------------------------------------------------
// Extrato da conta separada dos ATOs dos clientes (nao conversa com o
// Financeiro). Ver supabase/migrations/20261210120000_conta_ato.sql.

type ContaAtoReceiptInput = {
  bucket?: string;
  path?: string;
  nome?: string;
  mime?: string;
  size?: number | string;
};

type ContaAtoReceiptValidado = {
  bucket: string;
  path: string;
  nome: string;
  mime: string;
  size: number;
};

async function authorizeAtoAccount(req: Request, _body: Record<string, unknown>) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth;
  if (!canManageAtoAccount(auth.usuario.perfil)) {
    return { response: jsonResponse({ error: "Seu perfil não possui acesso à Conta de ATO." }, { status: 403 }) };
  }
  return auth;
}

function contaAtoMoney(value: unknown) {
  const numero = Number(value || 0);
  if (!Number.isFinite(numero)) return 0;
  return Math.round(numero * 100) / 100;
}

async function contaAtoValidarComprovantes(
  supabase: ReturnType<typeof createServiceClient>,
  lista: unknown,
): Promise<ContaAtoReceiptValidado[] | { erro: string }> {
  const itens = Array.isArray(lista) ? lista as ContaAtoReceiptInput[] : [];
  if (itens.length > CONTA_ATO_RECEIPT_MAX_FILES) {
    return { erro: `Envie no máximo ${CONTA_ATO_RECEIPT_MAX_FILES} comprovantes por vez.` };
  }
  const validados: ContaAtoReceiptValidado[] = [];
  for (const item of itens) {
    const bucket = String(item.bucket || "").trim();
    const path = String(item.path || "").trim();
    const mime = normalizeReceiptMime(item.mime);
    const size = Number(item.size || 0);
    const nome = normalizeReceiptName(item.nome);
    if (bucket !== CONTA_ATO_BUCKET || !/^mov\/\d{4}-\d{2}\/[0-9a-f-]{36}\.(pdf|jpg|png|webp)$/.test(path) || !mime || !Number.isFinite(size) || size <= 0 || size > CONTA_ATO_RECEIPT_MAX_SIZE) {
      return { erro: "Dados de comprovante inválidos. Envie o arquivo novamente." };
    }
    const pasta = path.slice(0, path.lastIndexOf("/"));
    const arquivo = path.slice(path.lastIndexOf("/") + 1);
    const { data: objetos, error } = await supabase.storage.from(CONTA_ATO_BUCKET).list(pasta, { search: arquivo, limit: 5 });
    if (error) throw error;
    if (!(objetos || []).some((obj) => obj.name === arquivo)) {
      return { erro: `O arquivo "${nome}" não foi localizado no armazenamento. Envie novamente.` };
    }
    validados.push({ bucket, path, nome, mime, size: Math.round(size) });
  }
  return validados;
}

async function contaAtoGravarComprovantes(
  supabase: ReturnType<typeof createServiceClient>,
  movimentoId: number,
  comprovantes: ContaAtoReceiptValidado[],
  usuario: { id: number; nome: string },
) {
  if (!comprovantes.length) return;
  const { error } = await supabase.from("conta_ato_comprovantes").insert(comprovantes.map((item) => ({
    movimento_id: movimentoId,
    nome: item.nome,
    mime: item.mime,
    tamanho: item.size,
    storage_bucket: item.bucket,
    storage_path: item.path,
    enviado_por: usuario.nome,
    enviado_por_id: usuario.id,
  })));
  if (error) throw error;
}

async function contaAtoBuscarMovimento(supabase: ReturnType<typeof createServiceClient>, id: number) {
  const { data, error } = await supabase
    .from("conta_ato_movimentos")
    .select(CONTA_ATO_MOV_COMPLETO)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  return data;
}

async function listAtoAccount(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  // O Supabase devolve no maximo 1000 linhas por consulta: busca em paginas
  // (ordem por id, assim lancamentos novos entram no fim e nada se repete).
  const movimentos: Record<string, unknown>[] = [];
  // Segue ate vir uma pagina vazia: funciona mesmo se o limite do projeto
  // for menor que 1000.
  for (let inicio = 0; ; ) {
    const { data, error } = await auth.supabase
      .from("conta_ato_movimentos")
      .select(CONTA_ATO_MOV_COMPLETO)
      .order("id", { ascending: true })
      .range(inicio, inicio + CONTA_ATO_PAGINA - 1);
    if (error) throw error;
    const pagina = data || [];
    if (!pagina.length) break;
    movimentos.push(...pagina);
    inicio += pagina.length;
  }
  return jsonResponse({ ok: true, movimentos });
}

async function createAtoAccountReceiptUpload(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  const nome = normalizeReceiptName(body.nome);
  const mime = normalizeReceiptMime(body.mime);
  const size = Number(body.size || 0);
  if (!mime || !Number.isFinite(size) || size <= 0 || size > CONTA_ATO_RECEIPT_MAX_SIZE) {
    return jsonResponse({ error: "Envie comprovantes em PDF, JPG, PNG ou WEBP com no máximo 10MB cada." }, { status: 400 });
  }
  const mes = new Date().toISOString().slice(0, 7);
  const path = `mov/${mes}/${crypto.randomUUID()}.${receiptExtension(mime)}`;
  const { data, error } = await auth.supabase.storage.from(CONTA_ATO_BUCKET).createSignedUploadUrl(path);
  if (error) throw error;
  if (!data?.token) throw new Error("O armazenamento não retornou a autorização para o upload.");
  return jsonResponse({ ok: true, upload: { bucket: CONTA_ATO_BUCKET, path, token: data.token, nome, mime, size } });
}

async function saveAtoAccountEntry(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;

  const mov = (body.movimento || {}) as Record<string, unknown>;
  const id = Number(body.id || 0);
  const dataMovimento = normalizeIsoDate(mov.data_movimento || mov.dataMovimento);
  const valor = contaAtoMoney(mov.valor);
  const cliente = normalizeText(mov.cliente, 160).toUpperCase();
  const empreendimento = normalizeText(mov.empreendimento, 160).toUpperCase();
  const construtora = normalizeText(mov.construtora, 160).toUpperCase();
  const observacao = normalizeText(mov.observacao, 500);

  if (!dataMovimento || !(valor > 0)) {
    return jsonResponse({ error: "Informe a data e um valor maior que zero." }, { status: 400 });
  }

  const comprovantes = await contaAtoValidarComprovantes(auth.supabase, body.comprovantes);
  if (!Array.isArray(comprovantes)) return jsonResponse({ error: comprovantes.erro }, { status: 400 });

  if (id > 0) {
    const { data: atual, error: atualError } = await auth.supabase
      .from("conta_ato_movimentos")
      .select(CONTA_ATO_MOV_SELECT)
      .eq("id", id)
      .maybeSingle();
    if (atualError) throw atualError;
    if (!atual) return jsonResponse({ error: "Lançamento não encontrado." }, { status: 404 });
    if (atual.reembolso_ato_id) {
      return jsonResponse({ error: "Esta devolução foi gerada pelo módulo Reembolsos de ATO. Altere por lá." }, { status: 409 });
    }
    const vinculado = (atual.tipo === "entrada" && atual.situacao !== "na_conta") || !!atual.entrada_id;
    if (vinculado && contaAtoMoney(atual.valor) !== valor) {
      const programado = atual.tipo === "entrada" && atual.situacao === "reembolso_programado";
      return jsonResponse({ error: programado
        ? "Este ATO tem reembolso programado. Para mudar o valor, exclua o reembolso em Reembolsos de ATO primeiro."
        : "Este ATO já foi baixado. Para mudar o valor, exclua a saída da baixa primeiro." }, { status: 409 });
    }
    const precisaCliente = !["saldo_inicial", "tarifa"].includes(String(atual.tipo));
    if (precisaCliente && (!cliente || !empreendimento)) {
      return jsonResponse({ error: "Cliente e empreendimento são obrigatórios." }, { status: 400 });
    }
    const payload: Record<string, unknown> = {
      data_movimento: dataMovimento,
      valor,
      observacao: observacao || null,
      atualizado_em: new Date().toISOString(),
    };
    if (precisaCliente) {
      payload.cliente = cliente;
      payload.empreendimento = empreendimento;
      payload.construtora = construtora || null;
    }
    const { error: updateError } = await auth.supabase.from("conta_ato_movimentos").update(payload).eq("id", id);
    if (updateError) throw updateError;
    await contaAtoGravarComprovantes(auth.supabase, id, comprovantes, auth.usuario);
    return jsonResponse({ ok: true, movimento: await contaAtoBuscarMovimento(auth.supabase, id) });
  }

  const tipo = String(mov.tipo || "").trim().toLowerCase();
  if (!CONTA_ATO_TIPOS_MANUAIS.includes(tipo)) {
    return jsonResponse({ error: "Tipo de lançamento inválido." }, { status: 400 });
  }
  if (tipo !== "tarifa" && (!cliente || !empreendimento)) {
    return jsonResponse({ error: "Cliente e empreendimento são obrigatórios." }, { status: 400 });
  }
  if (!comprovantes.length) {
    return jsonResponse({ error: "Anexe pelo menos um comprovante (PDF ou imagem)." }, { status: 400 });
  }

  const { data: criado, error: insertError } = await auth.supabase
    .from("conta_ato_movimentos")
    .insert({
      tipo,
      data_movimento: dataMovimento,
      valor,
      cliente: tipo === "tarifa" ? null : cliente,
      empreendimento: tipo === "tarifa" ? null : empreendimento,
      construtora: tipo === "tarifa" ? null : (construtora || null),
      situacao: tipo === "entrada" ? "na_conta" : null,
      observacao: observacao || null,
      criado_por: auth.usuario.nome,
      criado_por_id: auth.usuario.id,
      criado_por_email: auth.usuario.email,
    })
    .select("id")
    .single();
  if (insertError) throw insertError;
  await contaAtoGravarComprovantes(auth.supabase, Number(criado.id), comprovantes, auth.usuario);
  return jsonResponse({ ok: true, movimento: await contaAtoBuscarMovimento(auth.supabase, Number(criado.id)) });
}

async function closeAtoAccountEntry(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  const tipo = String(body.tipo || "").trim().toLowerCase();
  const data = normalizeIsoDate(body.data);
  const observacao = normalizeText(body.observacao, 500);
  if (!Number.isInteger(id) || id <= 0 || !CONTA_ATO_TIPOS_BAIXA.includes(tipo) || !data) {
    return jsonResponse({ error: "Informe o ATO, o tipo de baixa e a data." }, { status: 400 });
  }
  const comprovantes = await contaAtoValidarComprovantes(auth.supabase, body.comprovantes);
  if (!Array.isArray(comprovantes)) return jsonResponse({ error: comprovantes.erro }, { status: 400 });
  if (!comprovantes.length) {
    return jsonResponse({ error: "Anexe pelo menos um comprovante da saída." }, { status: 400 });
  }
  const { data: saidaId, error } = await auth.supabase.rpc("conta_ato_baixar_entrada", {
    p_entrada_id: id,
    p_tipo: tipo,
    p_data: data,
    p_observacao: observacao,
    p_criado_por: auth.usuario.nome,
    p_criado_por_id: auth.usuario.id,
    p_criado_por_email: auth.usuario.email,
  });
  if (error) {
    const mensagem = normalizeErrorMessage(error);
    if (/ja foi baixado|reembolso programado|nao encontrada|invalido|Informe/i.test(mensagem)) {
      return jsonResponse({ error: mensagem }, { status: 409 });
    }
    throw error;
  }
  await contaAtoGravarComprovantes(auth.supabase, Number(saidaId), comprovantes, auth.usuario);
  return jsonResponse({
    ok: true,
    entrada: await contaAtoBuscarMovimento(auth.supabase, id),
    saida: await contaAtoBuscarMovimento(auth.supabase, Number(saidaId)),
  });
}

async function deleteAtoAccountEntry(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ error: "Lançamento inválido para exclusão." }, { status: 400 });
  }
  const { data: atual, error: atualError } = await auth.supabase
    .from("conta_ato_movimentos")
    .select("id,entrada_id")
    .eq("id", id)
    .maybeSingle();
  if (atualError) throw atualError;
  if (!atual) return jsonResponse({ error: "Lançamento não encontrado." }, { status: 404 });

  const { data, error } = await auth.supabase.rpc("conta_ato_excluir_movimento", { p_id: id });
  if (error) {
    const mensagem = normalizeErrorMessage(error);
    if (/nao pode ser excluido|Reembolsos de ATO|reembolso programado|ja foi baixado|nao encontrado/i.test(mensagem)) {
      return jsonResponse({ error: mensagem }, { status: 409 });
    }
    throw error;
  }
  const arquivos = (Array.isArray(data) ? data : [])
    .filter((item) => item && item.storage_bucket === CONTA_ATO_BUCKET && String(item.storage_path || "").startsWith("mov/"))
    .map((item) => String(item.storage_path));
  if (arquivos.length) {
    const { error: removeError } = await auth.supabase.storage.from(CONTA_ATO_BUCKET).remove(arquivos);
    if (removeError) console.warn("Falha ao remover comprovantes da Conta de ATO", { id, error: removeError.message });
  }
  const entradaId = Number(atual.entrada_id || 0);
  return jsonResponse({
    ok: true,
    id,
    entrada: entradaId > 0 ? await contaAtoBuscarMovimento(auth.supabase, entradaId) : null,
  });
}

async function scheduleAtoAccountRefund(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  const entradaId = Number(body.id || 0);
  const dataPrevista = normalizeIsoDate(body.data_prevista);
  const telefone = normalizeText(body.telefone, 30);
  const banco = normalizeText(body.banco, 100).toUpperCase();
  const chavePix = normalizeText(body.chave_pix, 180);
  if (!Number.isInteger(entradaId) || entradaId <= 0) {
    return jsonResponse({ error: "ATO inválido para programar o reembolso." }, { status: 400 });
  }
  if (!dataPrevista || telefone.replace(/\D/g, "").length < 8 || !banco || !chavePix) {
    return jsonResponse({ error: "Informe a data do reembolso, telefone, banco e chave PIX." }, { status: 400 });
  }
  const { data: reembolsoId, error } = await auth.supabase.rpc("conta_ato_programar_reembolso", {
    p_entrada_id: entradaId,
    p_data_prevista: dataPrevista,
    p_telefone: telefone,
    p_banco: banco,
    p_chave_pix: chavePix,
    p_criado_por: auth.usuario.nome,
    p_criado_por_id: auth.usuario.id,
    p_criado_por_email: auth.usuario.email,
  });
  if (error) {
    const mensagem = normalizeErrorMessage(error);
    if (/reembolso programado|ja foi baixado|nao encontrad|Informe/i.test(mensagem)) {
      return jsonResponse({ error: mensagem }, { status: 409 });
    }
    throw error;
  }
  const { data: reembolso, error: reembolsoError } = await auth.supabase
    .from("reembolsos_ato")
    .select(ATO_REFUND_SELECT)
    .eq("id", Number(reembolsoId))
    .single();
  if (reembolsoError) throw reembolsoError;
  return jsonResponse({
    ok: true,
    entrada: await contaAtoBuscarMovimento(auth.supabase, entradaId),
    reembolso,
  });
}

async function linkAtoAccountRefund(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  const saidaId = Number(body.id || 0);
  const entradaId = Number(body.entrada_id || 0);
  if (!Number.isInteger(saidaId) || saidaId <= 0 || !Number.isInteger(entradaId) || entradaId <= 0) {
    return jsonResponse({ error: "Escolha a devolução e o ATO do cliente." }, { status: 400 });
  }
  const { error } = await auth.supabase.rpc("conta_ato_vincular_devolucao", { p_saida_id: saidaId, p_entrada_id: entradaId });
  if (error) {
    const mensagem = normalizeErrorMessage(error);
    if (/ja foi baixado|ja esta vinculada|nao encontrad/i.test(mensagem)) {
      return jsonResponse({ error: mensagem }, { status: 409 });
    }
    throw error;
  }
  return jsonResponse({
    ok: true,
    saida: await contaAtoBuscarMovimento(auth.supabase, saidaId),
    entrada: await contaAtoBuscarMovimento(auth.supabase, entradaId),
  });
}

async function addAtoAccountReceipts(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  const id = Number(body.id || 0);
  if (!Number.isInteger(id) || id <= 0) {
    return jsonResponse({ error: "Lançamento inválido." }, { status: 400 });
  }
  const atual = await contaAtoBuscarMovimento(auth.supabase, id);
  if (!atual) return jsonResponse({ error: "Lançamento não encontrado." }, { status: 404 });
  const comprovantes = await contaAtoValidarComprovantes(auth.supabase, body.comprovantes);
  if (!Array.isArray(comprovantes)) return jsonResponse({ error: comprovantes.erro }, { status: 400 });
  if (!comprovantes.length) return jsonResponse({ error: "Selecione pelo menos um comprovante." }, { status: 400 });
  await contaAtoGravarComprovantes(auth.supabase, id, comprovantes, auth.usuario);
  return jsonResponse({ ok: true, movimento: await contaAtoBuscarMovimento(auth.supabase, id) });
}

async function deleteAtoAccountReceipt(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  const comprovanteId = Number(body.comprovante_id || 0);
  if (!Number.isInteger(comprovanteId) || comprovanteId <= 0) {
    return jsonResponse({ error: "Comprovante inválido." }, { status: 400 });
  }
  const { data: comprovante, error } = await auth.supabase
    .from("conta_ato_comprovantes")
    .select(CONTA_ATO_COMPROVANTE_SELECT)
    .eq("id", comprovanteId)
    .maybeSingle();
  if (error) throw error;
  if (!comprovante) return jsonResponse({ error: "Comprovante não encontrado." }, { status: 404 });
  if (comprovante.storage_bucket !== CONTA_ATO_BUCKET) {
    return jsonResponse({ error: "Este comprovante pertence ao módulo Reembolsos de ATO. Altere por lá." }, { status: 409 });
  }
  const movimento = await contaAtoBuscarMovimento(auth.supabase, Number(comprovante.movimento_id));
  const total = Array.isArray(movimento?.comprovantes) ? movimento.comprovantes.length : 0;
  if (movimento && movimento.tipo !== "saldo_inicial" && total <= 1) {
    return jsonResponse({ error: "O comprovante é obrigatório. Anexe outro antes de remover este." }, { status: 409 });
  }
  const { error: deleteError } = await auth.supabase.from("conta_ato_comprovantes").delete().eq("id", comprovanteId);
  if (deleteError) throw deleteError;
  const { error: removeError } = await auth.supabase.storage.from(CONTA_ATO_BUCKET).remove([String(comprovante.storage_path)]);
  if (removeError) console.warn("Falha ao remover arquivo da Conta de ATO", { comprovanteId, error: removeError.message });
  return jsonResponse({ ok: true, movimento: await contaAtoBuscarMovimento(auth.supabase, Number(comprovante.movimento_id)) });
}

async function getAtoAccountReceiptUrl(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeAtoAccount(req, body);
  if ("response" in auth) return auth.response;
  const comprovanteId = Number(body.comprovante_id || 0);
  if (!Number.isInteger(comprovanteId) || comprovanteId <= 0) {
    return jsonResponse({ error: "Comprovante inválido." }, { status: 400 });
  }
  const { data: comprovante, error } = await auth.supabase
    .from("conta_ato_comprovantes")
    .select(CONTA_ATO_COMPROVANTE_SELECT)
    .eq("id", comprovanteId)
    .maybeSingle();
  if (error) throw error;
  if (!comprovante) return jsonResponse({ error: "Comprovante não encontrado." }, { status: 404 });
  const bucket = String(comprovante.storage_bucket || "");
  if (![CONTA_ATO_BUCKET, ATO_RECEIPT_BUCKET].includes(bucket)) {
    return jsonResponse({ error: "Comprovante em local desconhecido." }, { status: 400 });
  }
  const { data, error: urlError } = await auth.supabase.storage.from(bucket).createSignedUrl(String(comprovante.storage_path), 300);
  if (urlError) throw urlError;
  if (!data?.signedUrl) throw new Error("Não foi possível gerar o acesso temporário ao comprovante.");
  return jsonResponse({ ok: true, url: data.signedUrl, nome: comprovante.nome || "Comprovante", expiresIn: 300 });
}

// ===================== FINANÇAS PESSOAIS (fp_*) =====================
// Dados pessoais do dono. Só quem está em fp_acessos (por id do usuário)
// enxerga; o perfil não basta. Nada aqui toca o Financeiro da empresa.

const FP_LIMITE_PAGINA = 1000;
const FP_MESES_PARA_TRAS = 12;

type FpAuth = { supabase: ReturnType<typeof createServiceClient>; usuario: UsuarioRow };

async function fpTemAcesso(supabase: ReturnType<typeof createServiceClient>, usuarioId: number) {
  const { data, error } = await supabase.from("fp_acessos").select("usuario_id").eq("usuario_id", usuarioId).maybeSingle();
  if (error) throw error;
  return !!data;
}

async function authorizeFp(req: Request): Promise<FpAuth | { response: Response }> {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth;
  if (!(await fpTemAcesso(supabase, Number(auth.usuario.id)))) {
    return { response: jsonResponse({ error: "Você não tem acesso às Finanças pessoais." }, { status: 403 }) };
  }
  return auth as FpAuth;
}

function fpHojeSp() {
  const agora = new Date(Date.now() - 3 * 60 * 60 * 1000);
  return agora.toISOString().slice(0, 10);
}

function fpData(valor: unknown): string | null {
  const texto = String(valor || "").trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(texto)) return null;
  const d = new Date(texto + "T12:00:00Z");
  return Number.isNaN(d.getTime()) ? null : texto;
}

function fpValor(valor: unknown): number {
  const n = Math.round(Number(valor) * 100) / 100;
  return Number.isFinite(n) ? n : NaN;
}

function fpId(valor: unknown): number | null {
  const n = Number(valor || 0);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function fpMesInicio(data: string) {
  return data.slice(0, 7) + "-01";
}

function fpSomarMeses(mes: string, qtd: number) {
  const ano = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7)) - 1 + qtd;
  const d = new Date(Date.UTC(ano, m, 1));
  return d.toISOString().slice(0, 10);
}

function fpDiaNoMes(mes: string, dia: number) {
  const ano = Number(mes.slice(0, 4));
  const m = Number(mes.slice(5, 7));
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return mes.slice(0, 8) + String(Math.min(Math.max(dia, 1), ultimo)).padStart(2, "0");
}

async function fpBuscarTudo(supabase: ReturnType<typeof createServiceClient>, tabela: string, ordem: string) {
  const linhas: Record<string, unknown>[] = [];
  for (let inicio = 0; ; inicio += FP_LIMITE_PAGINA) {
    // fp_config não tem coluna id (a chave é a própria "chave").
    let consulta = supabase.from(tabela).select("*").order(ordem);
    if (tabela !== "fp_config") consulta = consulta.order("id");
    const { data, error } = await consulta.range(inicio, inicio + FP_LIMITE_PAGINA - 1);
    if (error) throw error;
    linhas.push(...((data || []) as Record<string, unknown>[]));
    if (!data || data.length < FP_LIMITE_PAGINA) break;
  }
  return linhas;
}

// Cria os lançamentos previstos das contas fixas que ainda não existem,
// do início da conta (até 12 meses para trás) até o mês que vem.
async function fpGerarRecorrencias(supabase: ReturnType<typeof createServiceClient>, somenteId: number | null = null) {
  let consulta = supabase.from("fp_recorrencias").select("*").eq("ativa", true);
  if (somenteId) consulta = consulta.eq("id", somenteId);
  const { data: recorrencias, error } = await consulta;
  if (error) throw error;
  const hoje = fpHojeSp();
  const limite = fpSomarMeses(fpMesInicio(hoje), 1);
  const piso = fpSomarMeses(fpMesInicio(hoje), -FP_MESES_PARA_TRAS);
  const novos: Record<string, unknown>[] = [];
  for (const r of recorrencias || []) {
    let mes = fpMesInicio(String(r.inicio));
    if (mes < piso) mes = piso;
    const fim = r.fim ? fpMesInicio(String(r.fim)) : null;
    for (; mes <= limite && (!fim || mes <= fim); mes = fpSomarMeses(mes, 1)) {
      novos.push({
        tipo: r.tipo,
        descricao: r.descricao,
        valor: r.valor,
        data: fpDiaNoMes(mes, Number(r.dia)),
        situacao: "previsto",
        categoria_id: r.categoria_id,
        conta_id: r.conta_id,
        recorrencia_id: r.id,
        recorrencia_mes: mes,
        origem: "manual",
      });
    }
  }
  for (let i = 0; i < novos.length; i += 500) {
    const { error: insErro } = await supabase
      .from("fp_lancamentos")
      .upsert(novos.slice(i, i + 500), { onConflict: "recorrencia_id,recorrencia_mes", ignoreDuplicates: true });
    if (insErro) throw insErro;
  }
}

async function fpAcesso(req: Request) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return jsonResponse({ ok: true, permitido: false });
  return jsonResponse({ ok: true, permitido: await fpTemAcesso(supabase, Number(auth.usuario.id)) });
}

async function fpCarregar(req: Request) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const sb = auth.supabase;
  await fpGerarRecorrencias(sb);
  const [categorias, contas, recorrencias, lancamentos, ativos, movimentos, regras, config] = await Promise.all([
    fpBuscarTudo(sb, "fp_categorias", "ordem"),
    fpBuscarTudo(sb, "fp_contas", "nome"),
    fpBuscarTudo(sb, "fp_recorrencias", "descricao"),
    fpBuscarTudo(sb, "fp_lancamentos", "data"),
    fpBuscarTudo(sb, "fp_ativos", "nome"),
    fpBuscarTudo(sb, "fp_ativo_movimentos", "data"),
    fpBuscarTudo(sb, "fp_regras", "contem"),
    fpBuscarTudo(sb, "fp_config", "chave"),
  ]);
  const cfg: Record<string, unknown> = {};
  for (const linha of config) cfg[String(linha.chave)] = linha.valor;
  return jsonResponse({ ok: true, hoje: fpHojeSp(), categorias, contas, recorrencias, lancamentos, ativos, movimentos, regras, config: cfg });
}

function fpDadosLancamento(entrada: Record<string, unknown>) {
  const tipo = entrada.tipo === "entrada" ? "entrada" : entrada.tipo === "saida" ? "saida" : "";
  const descricao = normalizeText(entrada.descricao, 160);
  const valor = fpValor(entrada.valor);
  const data = fpData(entrada.data);
  const situacao = ["previsto", "pago", "a_revisar"].includes(String(entrada.situacao)) ? String(entrada.situacao) : "previsto";
  const pagoEm = situacao === "pago" ? (fpData(entrada.pago_em) || data) : null;
  if (!tipo || !descricao || !(valor > 0) || !data) return null;
  return {
    tipo,
    descricao,
    valor,
    data,
    situacao,
    pago_em: pagoEm,
    categoria_id: fpId(entrada.categoria_id),
    conta_id: fpId(entrada.conta_id),
    observacao: normalizeText(entrada.observacao, 500) || null,
  };
}

async function fpSalvarLancamento(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const sb = auth.supabase;
  const dados = fpDadosLancamento((body.lancamento || {}) as Record<string, unknown>);
  if (!dados) return jsonResponse({ error: "Informe tipo, descrição, valor maior que zero e data." }, { status: 400 });
  const id = fpId(body.id);
  const agora = new Date().toISOString();

  if (id) {
    const { error } = await sb.from("fp_lancamentos").update({ ...dados, atualizado_em: agora }).eq("id", id);
    if (error) throw error;
    return jsonResponse({ ok: true });
  }

  const frequencia = String(body.frequencia || "unica");
  if (frequencia === "mensal") {
    const mes = fpMesInicio(dados.data);
    const { data: rec, error } = await sb.from("fp_recorrencias").insert({
      tipo: dados.tipo,
      descricao: dados.descricao,
      valor: dados.valor,
      dia: Number(dados.data.slice(8, 10)),
      categoria_id: dados.categoria_id,
      conta_id: dados.conta_id,
      inicio: mes,
    }).select("id").single();
    if (error) throw error;
    await fpGerarRecorrencias(sb, Number(rec.id));
    const { error: upErro } = await sb.from("fp_lancamentos")
      .update({ situacao: dados.situacao, pago_em: dados.pago_em, observacao: dados.observacao, data: dados.data, atualizado_em: agora })
      .eq("recorrencia_id", rec.id).eq("recorrencia_mes", mes);
    if (upErro) throw upErro;
    return jsonResponse({ ok: true, recorrencia_id: rec.id });
  }

  if (frequencia === "parcelado") {
    const total = Math.min(Math.max(Number(body.parcelas || 0), 2), 120);
    if (!Number.isInteger(total)) return jsonResponse({ error: "Número de parcelas inválido." }, { status: 400 });
    const grupo = crypto.randomUUID();
    const mes = fpMesInicio(dados.data);
    const dia = Number(dados.data.slice(8, 10));
    const linhas = [];
    for (let i = 0; i < total; i++) {
      const primeira = i === 0;
      linhas.push({
        ...dados,
        data: fpDiaNoMes(fpSomarMeses(mes, i), dia),
        situacao: primeira ? dados.situacao : "previsto",
        pago_em: primeira ? dados.pago_em : null,
        parcela_grupo: grupo,
        parcela_num: i + 1,
        parcela_total: total,
        criado_por_id: auth.usuario.id,
      });
    }
    const { error } = await sb.from("fp_lancamentos").insert(linhas);
    if (error) throw error;
    return jsonResponse({ ok: true });
  }

  const { error } = await sb.from("fp_lancamentos").insert({ ...dados, criado_por_id: auth.usuario.id });
  if (error) throw error;
  return jsonResponse({ ok: true });
}

async function fpBaixarLancamento(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const id = fpId(body.id);
  if (!id) return jsonResponse({ error: "Lançamento inválido." }, { status: 400 });
  const pago = body.pago !== false;
  const update: Record<string, unknown> = {
    situacao: pago ? "pago" : "previsto",
    pago_em: pago ? (fpData(body.pago_em) || fpHojeSp()) : null,
    atualizado_em: new Date().toISOString(),
  };
  if (body.valor !== undefined && body.valor !== null && body.valor !== "") {
    const valor = fpValor(body.valor);
    if (!(valor > 0)) return jsonResponse({ error: "Valor inválido." }, { status: 400 });
    update.valor = valor;
  }
  const { error } = await auth.supabase.from("fp_lancamentos").update(update).eq("id", id);
  if (error) throw error;
  return jsonResponse({ ok: true });
}

// Exclui um lançamento. Mês de conta fixa vira "cancelado" (para não ser
// recriado). Com proximos=true encerra a conta fixa (ou o parcelamento) a
// partir dele, apagando os meses previstos seguintes.
async function fpExcluirLancamento(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const sb = auth.supabase;
  const id = fpId(body.id);
  if (!id) return jsonResponse({ error: "Lançamento inválido." }, { status: 400 });
  const { data: lanc, error } = await sb.from("fp_lancamentos").select("*").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!lanc) return jsonResponse({ error: "Lançamento não encontrado." }, { status: 404 });
  const proximos = body.proximos === true;

  // Veio do banco: só esconde (se apagar, a próxima sincronização traz de volta).
  if (lanc.origem === "banco") {
    const { error: eB } = await sb.from("fp_lancamentos")
      .update({ situacao: "cancelado", atualizado_em: new Date().toISOString() }).eq("id", id);
    if (eB) throw eB;
    return jsonResponse({ ok: true });
  }

  if (lanc.recorrencia_id) {
    if (proximos) {
      const mes = String(lanc.recorrencia_mes);
      const { data: rec, error: eR } = await sb.from("fp_recorrencias").select("inicio").eq("id", lanc.recorrencia_id).maybeSingle();
      if (eR) throw eR;
      const anterior = fpSomarMeses(mes, -1);
      const { error: e1 } = await sb.from("fp_recorrencias")
        .update({ fim: rec && anterior >= String(rec.inicio) ? anterior : null, ativa: false, atualizado_em: new Date().toISOString() })
        .eq("id", lanc.recorrencia_id);
      if (e1) throw e1;
      const { error: e2 } = await sb.from("fp_lancamentos").delete()
        .eq("recorrencia_id", lanc.recorrencia_id).gte("recorrencia_mes", mes).neq("situacao", "pago");
      if (e2) throw e2;
    } else {
      const { error: e3 } = await sb.from("fp_lancamentos")
        .update({ situacao: "cancelado", pago_em: null, atualizado_em: new Date().toISOString() }).eq("id", id);
      if (e3) throw e3;
    }
    return jsonResponse({ ok: true });
  }

  if (proximos && lanc.parcela_grupo) {
    const { error: e4 } = await sb.from("fp_lancamentos").delete()
      .eq("parcela_grupo", lanc.parcela_grupo).gte("parcela_num", lanc.parcela_num).neq("situacao", "pago");
    if (e4) throw e4;
    return jsonResponse({ ok: true });
  }

  const { error: e5 } = await sb.from("fp_lancamentos").delete().eq("id", id);
  if (e5) throw e5;
  return jsonResponse({ ok: true });
}

// Edita uma conta fixa e atualiza os meses ainda não pagos a partir do atual.
async function fpSalvarRecorrencia(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const sb = auth.supabase;
  const id = fpId(body.id);
  const r = (body.recorrencia || {}) as Record<string, unknown>;
  const descricao = normalizeText(r.descricao, 160);
  const valor = fpValor(r.valor);
  const dia = Number(r.dia);
  const tipo = r.tipo === "entrada" ? "entrada" : "saida";
  if (!descricao || !(valor > 0) || !Number.isInteger(dia) || dia < 1 || dia > 31) {
    return jsonResponse({ error: "Informe descrição, valor e dia do vencimento (1 a 31)." }, { status: 400 });
  }
  const fim = fpData(r.fim);
  const dados = {
    tipo,
    descricao,
    valor,
    dia,
    categoria_id: fpId(r.categoria_id),
    conta_id: fpId(r.conta_id),
    fim: fim ? fpMesInicio(fim) : null,
    ativa: r.ativa !== false,
    atualizado_em: new Date().toISOString(),
  };
  const mesAtual = fpMesInicio(fpHojeSp());
  let recId = id;
  if (id) {
    const { error } = await sb.from("fp_recorrencias").update(dados).eq("id", id);
    if (error) throw error;
  } else {
    const inicio = fpData(r.inicio) ? fpMesInicio(String(r.inicio)) : mesAtual;
    const { data, error } = await sb.from("fp_recorrencias").insert({ ...dados, inicio }).select("id").single();
    if (error) throw error;
    recId = Number(data.id);
  }
  if (id) {
    const { data: futuros, error: eF } = await sb.from("fp_lancamentos").select("id,recorrencia_mes")
      .eq("recorrencia_id", id).eq("situacao", "previsto").gte("recorrencia_mes", mesAtual);
    if (eF) throw eF;
    for (const f of futuros || []) {
      const mes = String(f.recorrencia_mes);
      if (!dados.ativa || (dados.fim && mes > dados.fim)) {
        const { error: eD } = await sb.from("fp_lancamentos").delete().eq("id", f.id);
        if (eD) throw eD;
        continue;
      }
      const { error: eU } = await sb.from("fp_lancamentos").update({
        tipo, descricao, valor, data: fpDiaNoMes(mes, dia), categoria_id: dados.categoria_id, conta_id: dados.conta_id,
        atualizado_em: dados.atualizado_em,
      }).eq("id", f.id);
      if (eU) throw eU;
    }
  }
  if (dados.ativa && recId) await fpGerarRecorrencias(sb, recId);
  return jsonResponse({ ok: true, id: recId });
}

function fpDadosCadastro(tabela: string, d: Record<string, unknown>): Record<string, unknown> | null {
  if (tabela === "fp_categorias") {
    const tipo = d.tipo === "entrada" ? "entrada" : "saida";
    const grupo = normalizeText(d.grupo, 60);
    const nome = normalizeText(d.nome, 80);
    if (!grupo || !nome) return null;
    const orc = d.orcamento === "" || d.orcamento === null || d.orcamento === undefined ? null : fpValor(d.orcamento);
    return { tipo, grupo, nome, orcamento: orc !== null && orc >= 0 ? orc : null, ativa: d.ativa !== false, ordem: Number(d.ordem) || 0 };
  }
  if (tabela === "fp_contas") {
    const nome = normalizeText(d.nome, 80);
    const tipo = ["corrente", "poupanca", "cartao", "dinheiro"].includes(String(d.tipo)) ? String(d.tipo) : "corrente";
    if (!nome) return null;
    const saldo = fpValor(d.saldo_inicial || 0);
    return { nome, tipo, instituicao: normalizeText(d.instituicao, 80) || null, saldo_inicial: Number.isFinite(saldo) ? saldo : 0, saldo_inicial_em: fpData(d.saldo_inicial_em), ativa: d.ativa !== false };
  }
  if (tabela === "fp_ativos") {
    const classe = ["investimento", "reserva", "bem", "divida"].includes(String(d.classe)) ? String(d.classe) : "";
    const nome = normalizeText(d.nome, 120);
    if (!classe || !nome) return null;
    return { classe, nome, tipo: normalizeText(d.tipo, 60) || null, instituicao: normalizeText(d.instituicao, 80) || null, liquidez: normalizeText(d.liquidez, 60) || null, ativo: d.ativo !== false };
  }
  if (tabela === "fp_ativo_movimentos") {
    const ativoId = fpId(d.ativo_id);
    const tipo = ["aporte", "resgate", "saldo"].includes(String(d.tipo)) ? String(d.tipo) : "";
    const data = fpData(d.data);
    const valor = fpValor(d.valor);
    if (!ativoId || !tipo || !data || !(valor >= 0)) return null;
    return { ativo_id: ativoId, tipo, data, valor, observacao: normalizeText(d.observacao, 300) || null };
  }
  if (tabela === "fp_regras") {
    const contem = normalizeText(d.contem, 80).toUpperCase();
    const categoriaId = fpId(d.categoria_id);
    if (!contem || !categoriaId) return null;
    return { contem, categoria_id: categoriaId };
  }
  return null;
}

const FP_TABELAS_CADASTRO = ["fp_categorias", "fp_contas", "fp_ativos", "fp_ativo_movimentos", "fp_regras"];

async function fpSalvarCadastro(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const tabela = String(body.tabela || "");
  if (!FP_TABELAS_CADASTRO.includes(tabela)) return jsonResponse({ error: "Cadastro inválido." }, { status: 400 });
  const dados = fpDadosCadastro(tabela, (body.dados || {}) as Record<string, unknown>);
  if (!dados) return jsonResponse({ error: "Preencha os campos obrigatórios." }, { status: 400 });
  const id = fpId(body.id);
  const temAtualizado = tabela !== "fp_ativo_movimentos" && tabela !== "fp_regras";
  if (id) {
    const { error } = await auth.supabase.from(tabela).update(temAtualizado ? { ...dados, atualizado_em: new Date().toISOString() } : dados).eq("id", id);
    if (error) throw error;
    return jsonResponse({ ok: true, id });
  }
  if (tabela === "fp_regras") {
    // Mesma frase de novo só troca a categoria da regra existente.
    const { data: existente, error: eE } = await auth.supabase.from("fp_regras").select("id").ilike("contem", String(dados.contem)).maybeSingle();
    if (eE) throw eE;
    if (existente) {
      const { error: eU } = await auth.supabase.from("fp_regras").update({ categoria_id: dados.categoria_id }).eq("id", existente.id);
      if (eU) throw eU;
    } else {
      const { error: eI } = await auth.supabase.from("fp_regras").insert(dados);
      if (eI) throw eI;
    }
    const aplicados = await fpAplicarRegraNosSemCategoria(auth.supabase, String(dados.contem), Number(dados.categoria_id));
    return jsonResponse({ ok: true, aplicados });
  }
  const { data, error } = await auth.supabase.from(tabela).insert(dados).select("id").single();
  if (error) throw error;
  return jsonResponse({ ok: true, id: data.id });
}

async function fpExcluirCadastro(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const tabela = String(body.tabela || "");
  const id = fpId(body.id);
  if (!FP_TABELAS_CADASTRO.includes(tabela) || !id) return jsonResponse({ error: "Cadastro inválido." }, { status: 400 });
  // Categoria e conta usadas em lançamentos só são desativadas, para não perder o histórico.
  if (tabela === "fp_categorias" || tabela === "fp_contas") {
    const coluna = tabela === "fp_categorias" ? "categoria_id" : "conta_id";
    const { count, error: eC } = await auth.supabase.from("fp_lancamentos").select("id", { count: "exact", head: true }).eq(coluna, id);
    if (eC) throw eC;
    if ((count || 0) > 0) {
      const { error } = await auth.supabase.from(tabela).update({ ativa: false, atualizado_em: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
      return jsonResponse({ ok: true, desativado: true });
    }
  }
  const { error } = await auth.supabase.from(tabela).delete().eq("id", id);
  if (error) throw error;
  return jsonResponse({ ok: true });
}

async function fpSalvarConfig(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const chave = String(body.chave || "");
  if (chave !== "meta_reserva_meses") return jsonResponse({ error: "Configuração inválida." }, { status: 400 });
  const meses = Number(body.valor);
  if (!Number.isInteger(meses) || meses < 1 || meses > 36) return jsonResponse({ error: "Meta deve ser de 1 a 36 meses." }, { status: 400 });
  const { error } = await auth.supabase.from("fp_config").upsert({ chave, valor: meses, atualizado_em: new Date().toISOString() });
  if (error) throw error;
  return jsonResponse({ ok: true });
}


// ---------- Open Finance (Pluggy / MeuPluggy) ----------
// As chaves ficam nos Secrets da Edge Function (PLUGGY_CLIENT_ID e
// PLUGGY_CLIENT_SECRET). Os ids das conexões (itens) ficam em fp_config
// (chave pluggy_itens). Cada transação vira um lançamento pago com
// origem "banco" e externo_id "pluggy:<id>", o que evita duplicar.

const PLUGGY_API = "https://api.pluggy.ai";
const FP_PLUGGY_DIAS_PRIMEIRA = 90;
const FP_PLUGGY_DIAS_SOBREPOSICAO = 10;
const FP_PAGAMENTO_FATURA = /credit card payment|pagamento de fatura|pagamento da fatura|pagto fatura|pgto fatura|pag fatura|pagamento cart[aã]o|pagto cart|fatura cart/i;

async function fpConfigLer(sb: ReturnType<typeof createServiceClient>, chave: string) {
  const { data, error } = await sb.from("fp_config").select("valor").eq("chave", chave).maybeSingle();
  if (error) throw error;
  return data ? data.valor : null;
}

async function fpConfigGravar(sb: ReturnType<typeof createServiceClient>, chave: string, valor: unknown) {
  if (valor === null || valor === undefined) {
    const { error: erroApagar } = await sb.from("fp_config").delete().eq("chave", chave);
    if (erroApagar) throw erroApagar;
    return;
  }
  const { error } = await sb.from("fp_config").upsert({ chave, valor, atualizado_em: new Date().toISOString() });
  if (error) throw error;
}

async function fpPluggyChave() {
  const clientId = Deno.env.get("PLUGGY_CLIENT_ID") || "";
  const clientSecret = Deno.env.get("PLUGGY_CLIENT_SECRET") || "";
  if (!clientId || !clientSecret) throw new Error("As chaves da Pluggy ainda não foram cadastradas no Supabase (PLUGGY_CLIENT_ID e PLUGGY_CLIENT_SECRET).");
  const resp = await fetch(PLUGGY_API + "/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ clientId, clientSecret }),
  });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok || !json.apiKey) throw new Error("A Pluggy recusou as chaves (" + resp.status + "). Confira o Client ID e o Client Secret.");
  return String(json.apiKey);
}

async function fpPluggyGet(apiKey: string, caminho: string) {
  const resp = await fetch(PLUGGY_API + caminho, { headers: { "X-API-KEY": apiKey } });
  const json = await resp.json().catch(() => ({}));
  if (!resp.ok) throw new Error("Pluggy " + resp.status + " em " + caminho.split("?")[0] + ": " + normalizeText(json.message || json.error || "", 200));
  return json;
}

function fpPluggyItens(valor: unknown): { id: string; nome: string }[] {
  if (!Array.isArray(valor)) return [];
  return valor
    .map((v) => (typeof v === "string" ? { id: v, nome: "" } : { id: String((v as Record<string, unknown>)?.id || ""), nome: String((v as Record<string, unknown>)?.nome || "") }))
    .filter((v) => /^[0-9a-f-]{36}$/i.test(v.id));
}

function fpDataSp(iso: unknown) {
  const d = new Date(String(iso || ""));
  if (Number.isNaN(d.getTime())) return null;
  return new Date(d.getTime() - 3 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function fpSomarDias(data: string, dias: number) {
  const d = new Date(data + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

async function fpAplicarRegraNosSemCategoria(sb: ReturnType<typeof createServiceClient>, contem: string, categoriaId: number) {
  const { data: cat, error: eC } = await sb.from("fp_categorias").select("tipo").eq("id", categoriaId).maybeSingle();
  if (eC) throw eC;
  if (!cat) return 0;
  const termo = contem.replace(/[%_]/g, "");
  const { data, error } = await sb.from("fp_lancamentos").update({ categoria_id: categoriaId, atualizado_em: new Date().toISOString() })
    .is("categoria_id", null).eq("origem", "banco").eq("tipo", cat.tipo).ilike("descricao", "%" + termo + "%").select("id");
  if (error) throw error;
  return (data || []).length;
}

// Se uma transação do banco bate com uma conta fixa prevista do mesmo mês
// (mesmo tipo, valor com diferença de até 1% e data até 7 dias de distância),
// a conta fixa recebe a baixa e a transação fica escondida, para não contar duas vezes.
async function fpBaixarFixasPeloBanco(sb: ReturnType<typeof createServiceClient>, novos: Record<string, unknown>[]) {
  if (!novos.length) return 0;
  const datas = novos.map((n) => String(n.data)).sort();
  const { data: previstos, error } = await sb.from("fp_lancamentos").select("id,tipo,valor,data,conta_id")
    .eq("situacao", "previsto").not("recorrencia_id", "is", null)
    .gte("data", fpSomarDias(datas[0], -7)).lte("data", fpSomarDias(datas[datas.length - 1], 7));
  if (error) throw error;
  const livres = [...(previstos || [])];
  let baixas = 0;
  for (const n of novos) {
    if (n.situacao !== "pago") continue;
    const valor = Number(n.valor);
    const idx = livres.findIndex((p) => p.tipo === n.tipo
      && Math.abs(Number(p.valor) - valor) <= Math.max(0.01, valor * 0.01)
      && Math.abs((new Date(String(p.data)).getTime() - new Date(String(n.data)).getTime()) / 86400000) <= 7);
    if (idx < 0) continue;
    const p = livres.splice(idx, 1)[0];
    const { error: e1 } = await sb.from("fp_lancamentos").update({ situacao: "pago", pago_em: n.data, valor, conta_id: p.conta_id || n.conta_id, atualizado_em: new Date().toISOString() }).eq("id", p.id);
    if (e1) throw e1;
    const { error: e2 } = await sb.from("fp_lancamentos").update({ situacao: "cancelado", observacao: "Deu baixa na conta fixa (lançamento #" + p.id + ")" }).eq("externo_id", n.externo_id);
    if (e2) throw e2;
    baixas++;
  }
  return baixas;
}

async function fpPluggySincronizar(sb: ReturnType<typeof createServiceClient>) {
  const itens = fpPluggyItens(await fpConfigLer(sb, "pluggy_itens"));
  if (!itens.length) return { contas: 0, novos: 0, baixas: 0 };
  const ultima = await fpConfigLer(sb, "pluggy_ultima_sync");
  const hoje = fpHojeSp();
  const desde = ultima ? fpSomarDias(String(ultima).slice(0, 10), -FP_PLUGGY_DIAS_SOBREPOSICAO) : fpSomarDias(hoje, -FP_PLUGGY_DIAS_PRIMEIRA);
  const apiKey = await fpPluggyChave();
  const regras = await fpBuscarTudo(sb, "fp_regras", "contem");
  const categorias = await fpBuscarTudo(sb, "fp_categorias", "ordem");
  const tipoCat = new Map(categorias.map((c) => [Number(c.id), String(c.tipo)]));
  let totalContas = 0;
  let totalNovos = 0;
  let totalBaixas = 0;
  const agora = new Date().toISOString();

  for (const item of itens) {
    const contasResp = await fpPluggyGet(apiKey, "/accounts?itemId=" + encodeURIComponent(item.id));
    const contas = Array.isArray(contasResp.results) ? contasResp.results : [];
    for (const acc of contas) {
      const cartao = acc.type === "CREDIT" || acc.subtype === "CREDIT_CARD";
      const tipo = cartao ? "cartao" : acc.subtype === "SAVINGS_ACCOUNT" ? "poupanca" : "corrente";
      const final = String(acc.number || "").replace(/\D/g, "").slice(-4);
      const nome = normalizeText([acc.marketingName || acc.name || "Conta", final ? "final " + final : ""].filter(Boolean).join(" · "), 80);
      const { data: existente, error: eE } = await sb.from("fp_contas").select("id").eq("pluggy_account_id", String(acc.id)).maybeSingle();
      if (eE) throw eE;
      let contaId: number;
      const saldo = Number(acc.balance);
      const dadosSaldo = { saldo_banco: Number.isFinite(saldo) ? Math.round(saldo * 100) / 100 : null, saldo_banco_em: agora };
      if (existente) {
        contaId = Number(existente.id);
        const { error: eU } = await sb.from("fp_contas").update({ ...dadosSaldo, atualizado_em: agora }).eq("id", contaId);
        if (eU) throw eU;
      } else {
        const { data: nova, error: eI } = await sb.from("fp_contas").insert({
          nome, tipo, instituicao: normalizeText(acc.name || item.nome || "Open Finance", 80), saldo_inicial: 0,
          pluggy_item_id: item.id, pluggy_account_id: String(acc.id), ...dadosSaldo,
        }).select("id").single();
        if (eI) throw eI;
        contaId = Number(nova.id);
      }
      totalContas++;

      const linhas: Record<string, unknown>[] = [];
      // /v2/transactions pagina por cursor: "next" é a query pronta da próxima página.
      let caminho: string | null = "/v2/transactions?accountId=" + encodeURIComponent(String(acc.id)) + "&dateFrom=" + desde;
      for (let pagina = 1; caminho && pagina <= 40; pagina++) {
        const tx = await fpPluggyGet(apiKey, caminho);
        const lista = Array.isArray(tx.results) ? tx.results : [];
        for (const t of lista) {
          if (t.status && t.status !== "POSTED") continue;
          const valor = Math.round(Math.abs(Number(t.amount)) * 100) / 100;
          const data = fpDataSp(t.date);
          if (!(valor > 0) || !data) continue;
          const tipoTx = t.type === "CREDIT" ? "entrada" : "saida";
          const descricao = normalizeText(t.description || t.descriptionRaw || "Transação", 160);
          const texto = (descricao + " " + String(t.category || "")).toUpperCase();
          const regra = regras.find((r) => texto.includes(String(r.contem).toUpperCase()) && tipoCat.get(Number(r.categoria_id)) === tipoTx);
          const fatura = FP_PAGAMENTO_FATURA.test(descricao + " " + String(t.category || ""));
          const parcela = t.creditCardMetadata && Number(t.creditCardMetadata.totalInstallments) > 1
            ? " · parcela " + t.creditCardMetadata.installmentNumber + "/" + t.creditCardMetadata.totalInstallments : "";
          linhas.push({
            tipo: tipoTx,
            descricao,
            valor,
            data,
            situacao: fatura ? "cancelado" : "pago",
            pago_em: data,
            categoria_id: regra ? Number(regra.categoria_id) : null,
            conta_id: contaId,
            origem: "banco",
            externo_id: "pluggy:" + t.id,
            observacao: fatura ? "Pagamento de fatura: as compras já contam pelo cartão" : (normalizeText(t.category || "", 80) + parcela) || null,
          });
        }
        const proximo = tx.next ? String(tx.next).replace(/^https?:\/\/[^/]+/, "") : "";
        caminho = !proximo ? null
          : proximo.startsWith("/") ? proximo
          : "/v2/transactions" + (proximo.startsWith("?") ? proximo : "?" + proximo);
      }
      for (let i = 0; i < linhas.length; i += 500) {
        const { data: inseridos, error: eL } = await sb.from("fp_lancamentos")
          .upsert(linhas.slice(i, i + 500), { onConflict: "externo_id", ignoreDuplicates: true }).select("externo_id,tipo,valor,data,situacao,conta_id");
        if (eL) throw eL;
        totalNovos += (inseridos || []).length;
        totalBaixas += await fpBaixarFixasPeloBanco(sb, (inseridos || []) as Record<string, unknown>[]);
      }
    }
  }
  await fpConfigGravar(sb, "pluggy_ultima_sync", agora);
  await fpConfigGravar(sb, "pluggy_ultimo_erro", null);
  return { contas: totalContas, novos: totalNovos, baixas: totalBaixas };
}

async function fpPluggyAcaoSincronizar(req: Request) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  try {
    const r = await fpPluggySincronizar(auth.supabase);
    return jsonResponse({ ok: true, ...r });
  } catch (erro) {
    const msg = normalizeErrorMessage(erro);
    await fpConfigGravar(auth.supabase, "pluggy_ultimo_erro", { mensagem: msg, em: new Date().toISOString() }).catch(() => {});
    return jsonResponse({ error: msg }, { status: 502 });
  }
}

async function fpPluggyAcaoItem(req: Request, body: Record<string, unknown>) {
  const auth = await authorizeFp(req);
  if ("response" in auth) return auth.response;
  const sb = auth.supabase;
  const id = String(body.item_id || "").trim().toLowerCase();
  if (!/^[0-9a-f-]{36}$/.test(id)) return jsonResponse({ error: "Código da conexão inválido. Copie o Item ID no painel da Pluggy." }, { status: 400 });
  let itens = fpPluggyItens(await fpConfigLer(sb, "pluggy_itens"));
  if (body.remover === true) {
    itens = itens.filter((i) => i.id !== id);
    await fpConfigGravar(sb, "pluggy_itens", itens);
    // As contas do banco ficam, só param de atualizar.
    const { error } = await sb.from("fp_contas").update({ pluggy_item_id: null, atualizado_em: new Date().toISOString() }).eq("pluggy_item_id", id);
    if (error) throw error;
    return jsonResponse({ ok: true });
  }
  if (itens.some((i) => i.id === id)) return jsonResponse({ ok: true, ja: true });
  const apiKey = await fpPluggyChave();
  const item = await fpPluggyGet(apiKey, "/items/" + id);
  itens.push({ id, nome: normalizeText(item?.connector?.name || "Conexão", 80) });
  await fpConfigGravar(sb, "pluggy_itens", itens);
  return jsonResponse({ ok: true });
}

// ===================== CRM (crm_*) =====================
// Módulo em construção. Só quem está em crm_acessos (por id do usuário)
// enxerga; o perfil não basta (há vários Diretores e Donos). Toda action
// crm_* nova tem que passar por authorizeCrm antes de tocar em dados.

type CrmAuth = { supabase: ReturnType<typeof createServiceClient>; usuario: UsuarioRow };

async function crmTemAcesso(supabase: ReturnType<typeof createServiceClient>, usuarioId: number) {
  if (!Number.isFinite(usuarioId) || usuarioId <= 0) return false;
  const { data, error } = await supabase.from("crm_acessos").select("usuario_id").eq("usuario_id", usuarioId).maybeSingle();
  if (error) throw error;
  return !!data;
}

async function authorizeCrm(req: Request): Promise<CrmAuth | { response: Response }> {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return auth;
  if (!(await crmTemAcesso(supabase, Number(auth.usuario.id)))) {
    return { response: jsonResponse({ error: "Módulo não disponível." }, { status: 403 }) };
  }
  return auth as CrmAuth;
}

async function crmAcesso(req: Request) {
  const supabase = createServiceClient();
  const auth = await requireAuthenticatedUsuario(req, supabase);
  if ("response" in auth) return jsonResponse({ ok: true, permitido: false });
  try {
    const permitido = await crmTemAcesso(supabase, Number(auth.usuario.id));
    const config = permitido && ["dono", "diretor"].includes(normalizeProfile(auth.usuario.perfil));
    return jsonResponse({ ok: true, permitido, config });
  } catch (_erro) {
    // Em qualquer falha (ex.: tabela ainda não criada) a resposta é "não".
    return jsonResponse({ ok: true, permitido: false });
  }
}

// ---------- CRM etapa 1: leads, funil, histórico e configuração ----------
// Regras de quem vê o quê (valem depois que o CRM for liberado para outros):
// gestor (dono, diretor, gerente) vê e mexe em todos os leads; os demais só
// nos leads em que são o corretor. Configuração: só dono e diretor.

const CRM_LIMITE_PAGINA = 1000;
const CRM_LIMITE_LEADS = 20000;
const CRM_CAMPOS_LEAD = "id,nome,telefone,email,origem,campanha,interesse,valor,temperatura,etapa_id,corretor_id,proxima_acao,proxima_acao_tipo,proxima_acao_em,motivo_perda_id,observacao,etapa_desde,ultima_interacao_em,criado_em,atualizado_em,wa_foto_url,wa_foto_em,renda,regiao,nome_situacao,nota,qualificado_por,entrada,conjunto,anuncio,teste";
const CRM_TIPOS_ACAO = ["ligar", "whatsapp", "visita", "documento", "outro"];
const CRM_TEMPERATURAS = ["quente", "morno", "frio"];
// Anotação cabe uma conversa de WhatsApp colada (pedido do César, 18/12).
const CRM_NOTA_MAX = 20000;

type CrmCtx = CrmAuth & { gestor: boolean; config: boolean; eu: number };

function crmContexto(auth: CrmAuth): CrmCtx {
  const perfil = normalizeProfile(auth.usuario.perfil);
  return {
    ...auth,
    eu: Number(auth.usuario.id),
    gestor: ["dono", "diretor", "gerente"].includes(perfil),
    config: ["dono", "diretor"].includes(perfil),
  };
}

async function crmAuth(req: Request): Promise<CrmCtx | { response: Response }> {
  const auth = await authorizeCrm(req);
  if ("response" in auth) return auth;
  return crmContexto(auth);
}

function crmTexto(v: unknown, max = 160) {
  const t = normalizeText(v, max);
  return t ? t : null;
}

function crmSoDigitos(v: unknown) {
  return String(v || "").replace(/\D+/g, "").slice(0, 20);
}

function crmIdNum(v: unknown) {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : 0;
}

function crmDataHora(v: unknown) {
  if (v === null || v === undefined || v === "") return null;
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString();
}

async function crmLerPaginado(montar: (de: number, ate: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>, limite = CRM_LIMITE_LEADS) {
  const tudo: unknown[] = [];
  for (let de = 0; de < limite; de += CRM_LIMITE_PAGINA) {
    const { data, error } = await montar(de, de + CRM_LIMITE_PAGINA - 1);
    if (error) throw error;
    const linhas = data || [];
    tudo.push(...linhas);
    if (linhas.length < CRM_LIMITE_PAGINA) break;
  }
  return tudo;
}

async function crmEtapas(sb: CrmCtx["supabase"]) {
  const r1 = await sb.from("crm_etapas").select("id,nome,cor,tipo,ordem,expira_regra,expira_minutos,ativa,ao_vencer,ao_vencer_roleta_id,ao_vencer_etapa_id,ao_vencer_horario").order("ordem").order("id");
  if (!r1.error) return (r1.data || []) as Array<Record<string, unknown>>;
  // Antes do SQL 20261223150000 as colunas de "ao vencer" não existem.
  const { data, error } = await sb.from("crm_etapas").select("id,nome,cor,tipo,ordem,expira_regra,expira_minutos,ativa").order("ordem").order("id");
  if (error) throw error;
  return (data || []) as Array<Record<string, unknown>>;
}

// Configurações > CRM: regras gerais do "ao vencer" e as roletas para escolher.
// null quando o SQL ainda não rodou.
async function crmAoVencerDados(sb: CrmCtx["supabase"]) {
  const { data: regras, error } = await sb.from("crm_ao_vencer_config").select("excluir_dono,max_voltas,apos_limite,motivo_id").eq("id", 1).maybeSingle();
  if (error) return null;
  const { data: roletas, error: er } = await sb.from("crm_roletas").select("id,nome,padrao,ativa").order("padrao", { ascending: false }).order("nome");
  if (er) return null;
  return { regras, roletas: roletas || [] };
}

function crmHorarioAoVencer(v: unknown) {
  if (!v || typeof v !== "object") return null;
  const h = v as Record<string, unknown>;
  const hora = (x: unknown) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(x)) ? String(x) : null;
  const dias = Array.isArray(h.dias) ? [...new Set(h.dias.map(Number).filter((d) => d >= 1 && d <= 7))].sort() : [];
  const ini = hora(h.ini), fim = hora(h.fim);
  if (!dias.length || !ini || !fim || ini >= fim) return undefined;
  return { dias, ini, fim };
}

async function crmLeadVisivel(ctx: CrmCtx, leadId: number) {
  if (!leadId) return null;
  const { data, error } = await ctx.supabase.from("crm_leads").select(CRM_CAMPOS_LEAD).eq("id", leadId).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (!ctx.gestor && Number(data.corretor_id) !== ctx.eu) return null;
  return data as Record<string, unknown>;
}

async function crmEvento(ctx: CrmCtx, leadId: number, tipo: string, texto: string | null) {
  const { error } = await ctx.supabase.from("crm_eventos").insert({ lead_id: leadId, usuario_id: ctx.eu, tipo, texto: texto ? texto.slice(0, CRM_NOTA_MAX) : null });
  if (error) throw error;
}

// Leads que venceram e estão esperando a roleta entregar a outro corretor.
async function crmNaRoleta(sb: CrmCtx["supabase"]) {
  const { data, error } = await sb.from("crm_roleta_entregas").select("lead_id").eq("status", "esperando").eq("origem", "vencido").limit(2000);
  if (error) return [];
  return (data || []).map((x: any) => Number(x.lead_id));
}

async function crmCarregar(req: Request) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const sb = ctx.supabase;
  const etapas = await crmEtapas(sb);
  // O funil traz só leads em etapas de andamento e vendas dos últimos 90
  // dias. Perdidos ficam na aba Descartados e são buscados à parte.
  const abertas = etapas.filter((e) => e.tipo === "andamento").map((e) => Number(e.id));
  const ganhas = etapas.filter((e) => e.tipo === "ganho").map((e) => Number(e.id));
  const desde = new Date(Date.now() - 90 * 86400000).toISOString();
  const filtro = (q: any) => ctx.gestor ? q : q.eq("corretor_id", ctx.eu);
  const leads = [
    ...(abertas.length ? await crmLerPaginado((de, ate) => filtro(sb.from("crm_leads").select(CRM_CAMPOS_LEAD).in("etapa_id", abertas)).order("id").range(de, ate)) : []),
    ...(ganhas.length ? await crmLerPaginado((de, ate) => filtro(sb.from("crm_leads").select(CRM_CAMPOS_LEAD).in("etapa_id", ganhas).gte("etapa_desde", desde)).order("id").range(de, ate)) : []),
  ];
  const { data: motivos, error: em } = await sb.from("crm_motivos_perda").select("id,nome,ordem,ativo").order("ordem").order("id");
  if (em) throw em;
  // equipe_id/equipe servem para o filtro "Equipe" (gerente vê os da equipe dele).
  let { data: usuarios, error: eu } = await sb.from("usuarios").select("id,nome,perfil,status,equipe_id,equipe").order("nome");
  if (eu) ({ data: usuarios, error: eu } = await sb.from("usuarios").select("id,nome,perfil,status").order("nome"));
  if (eu) throw eu;
  const corretores = (usuarios || [])
    .filter((u: any) => isUsuarioAtivo(u.status) || Number(u.id) === ctx.eu)
    .map((u: any) => ({ id: u.id, nome: u.nome, perfil: u.perfil, equipe_id: u.equipe_id ?? null, equipe: u.equipe ?? null }));
  return jsonResponse({
    ok: true,
    agora: new Date().toISOString(),
    eu: { id: ctx.eu, nome: ctx.usuario.nome, gestor: ctx.gestor, config: ctx.config },
    etapas, motivos: motivos || [], corretores, leads, regra: await crmRegraNota(sb),
    na_roleta: await crmNaRoleta(sb),
    ao_vencer: ctx.config ? await crmAoVencerDados(sb) : null,
  });
}

// Busca por nome (sem diferenciar maiúsculas) ou por telefone (só dígitos, com ou sem 55).
function crmTermoBusca(v: unknown) {
  const t = String(v || "").normalize("NFC").replace(/[%_,()*\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  let d = t.replace(/\D+/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  const soNumero = d.length >= 3 && !/[a-zA-ZÀ-ÿ]/.test(t);
  return { nome: soNumero ? "" : t, digitos: soNumero ? d : "" };
}
function crmAplicarBusca(q: any, termo: { nome: string; digitos: string }) {
  if (termo.digitos) return q.ilike("telefone", "%" + termo.digitos + "%");
  if (termo.nome) return q.or(`nome.ilike.%${termo.nome}%,email.ilike.%${termo.nome}%`);
  return q;
}

// Busca geral do CRM: todos os leads (funil, vendas antigas e descartados) que a pessoa pode ver.
async function crmBuscar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const termo = crmTermoBusca(body.termo);
  if (termo.nome.length < 2 && termo.digitos.length < 3) return jsonResponse({ ok: true, leads: [] });
  let q = ctx.supabase.from("crm_leads").select(CRM_CAMPOS_LEAD);
  if (!ctx.gestor) q = q.eq("corretor_id", ctx.eu);
  q = crmAplicarBusca(q, termo);
  const { data, error } = await q.order("atualizado_em", { ascending: false }).limit(30);
  if (error) throw error;
  return jsonResponse({ ok: true, leads: data || [] });
}

async function crmDescartados(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const etapas = await crmEtapas(ctx.supabase);
  const perdidas = etapas.filter((e) => e.tipo === "perdido").map((e) => Number(e.id));
  if (!perdidas.length) return jsonResponse({ ok: true, leads: [], total: 0 });
  const pagina = Math.max(1, Math.min(1000, Number(body.pagina) || 1));
  // Filtros do relatório: período do descarte (datas no fuso de Brasília), motivo e origem.
  const dataOk = (v: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(v || "")) ? String(v) : "";
  const de = dataOk(body.de), ate = dataOk(body.ate);
  const motivo = crmIdNum(body.motivo_id);
  const origem = crmTexto(body.origem, 60);
  const exportar = body.exportar === true;
  let q = ctx.supabase.from("crm_leads").select(CRM_CAMPOS_LEAD, { count: "exact" }).in("etapa_id", perdidas);
  if (!ctx.gestor) q = q.eq("corretor_id", ctx.eu);
  if (de) q = q.gte("etapa_desde", de + "T00:00:00-03:00");
  if (ate) q = q.lte("etapa_desde", ate + "T23:59:59.999-03:00");
  if (motivo) q = q.eq("motivo_perda_id", motivo);
  if (origem) q = q.eq("origem", origem);
  q = crmAplicarBusca(q, crmTermoBusca(body.busca));
  q = q.order("etapa_desde", { ascending: false });
  const { data, error, count } = exportar ? await q.range(0, 4999) : await q.range((pagina - 1) * 50, pagina * 50 - 1);
  if (error) throw error;
  return jsonResponse({ ok: true, leads: data || [], total: count || 0, pagina: exportar ? 1 : pagina });
}

async function crmHistorico(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const lead = await crmLeadVisivel(ctx, crmIdNum(body.lead_id));
  if (!lead) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
  const { data, error } = await ctx.supabase.from("crm_eventos").select("id,tipo,texto,usuario_id,criado_em").eq("lead_id", lead.id).order("criado_em", { ascending: false }).limit(200);
  if (error) throw error;
  // Conversa do WhatsApp (últimas 300). Se a tabela ainda não existir, segue sem.
  const { data: msgs, error: em } = await ctx.supabase.from("crm_mensagens").select("id,de_mim,tipo,texto,arquivo_nome,enviado_em,status").eq("lead_id", lead.id).order("enviado_em", { ascending: false }).limit(300);
  await crmWaFotos(ctx, [lead]).catch(() => null);
  return jsonResponse({ ok: true, lead, eventos: data || [], mensagens: em ? [] : (msgs || []).reverse() });
}

async function crmSalvarLead(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const sb = ctx.supabase;
  const l = (body.lead || {}) as Record<string, unknown>;
  const id = crmIdNum(l.id);
  const nome = normalizeText(l.nome, 120);
  if (!nome) return jsonResponse({ error: "Informe o nome do lead." }, { status: 400 });
  const telefone = crmSoDigitos(l.telefone);
  const email = crmTexto(l.email, 160);
  if (!telefone && !email) return jsonResponse({ error: "Informe o telefone ou o e-mail." }, { status: 400 });
  const valorNum = l.valor === null || l.valor === undefined || l.valor === "" ? null : Number(l.valor);
  if (valorNum !== null && (!Number.isFinite(valorNum) || valorNum < 0)) return jsonResponse({ error: "Valor inválido." }, { status: 400 });
  const temperatura = CRM_TEMPERATURAS.includes(String(l.temperatura)) ? String(l.temperatura) : "morno";
  const campos: Record<string, unknown> = {
    nome, telefone: telefone || null, email,
    origem: crmTexto(l.origem, 60) || "Manual",
    campanha: crmTexto(l.campanha, 120),
    interesse: crmTexto(l.interesse, 160),
    valor: valorNum,
    temperatura,
    observacao: crmTexto(l.observacao, 1000),
    atualizado_em: new Date().toISOString(),
  };
  // Só gestor escolhe/troca o corretor; corretor cria sempre para si.
  let corretor = ctx.gestor ? (crmIdNum(l.corretor_id) || null) : ctx.eu;
  if (id) {
    const atual = await crmLeadVisivel(ctx, id);
    if (!atual) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
    if (!ctx.gestor) corretor = Number(atual.corretor_id) || ctx.eu;
    campos.corretor_id = corretor;
    const { error } = await sb.from("crm_leads").update(campos).eq("id", id);
    if (error) throw error;
    await crmEvento(ctx, id, Number(atual.corretor_id) !== Number(corretor) ? "transferido" : "editado", Number(atual.corretor_id) !== Number(corretor) ? "Lead transferido" : "Dados atualizados");
    return jsonResponse({ ok: true, id });
  }
  // Lead novo: avisa se o telefone já existe (a pessoa decide se cria mesmo assim).
  if (telefone && body.forcar !== true) {
    const { data: dup, error: ed } = await sb.from("crm_leads").select("id,nome,corretor_id").eq("telefone", telefone).limit(1);
    if (ed) throw ed;
    if (dup && dup.length) {
      const visivel = ctx.gestor || Number(dup[0].corretor_id) === ctx.eu;
      return jsonResponse({ ok: true, duplicado: true, nome: visivel ? dup[0].nome : null });
    }
  }
  const etapas = await crmEtapas(sb);
  const pedida = crmIdNum(l.etapa_id);
  const etapa = etapas.find((e) => Number(e.id) === pedida && e.ativa && e.tipo === "andamento") || etapas.find((e) => e.ativa && e.tipo === "andamento");
  if (!etapa) return jsonResponse({ error: "Configure ao menos uma etapa em andamento." }, { status: 400 });
  const agora = new Date().toISOString();
  const { data, error } = await sb.from("crm_leads").insert({ ...campos, corretor_id: corretor, etapa_id: etapa.id, criado_por: ctx.eu, etapa_desde: agora, ultima_interacao_em: agora }).select("id").single();
  if (error) throw error;
  await crmEvento(ctx, Number(data.id), "criado", "Lead cadastrado · origem " + campos.origem);
  return jsonResponse({ ok: true, id: data.id });
}

async function crmMoverLead(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const lead = await crmLeadVisivel(ctx, crmIdNum(body.lead_id));
  if (!lead) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
  const etapas = await crmEtapas(ctx.supabase);
  const destino = etapas.find((e) => Number(e.id) === crmIdNum(body.etapa_id) && e.ativa);
  if (!destino) return jsonResponse({ error: "Etapa inválida." }, { status: 400 });
  if (Number(destino.id) === Number(lead.etapa_id)) return jsonResponse({ ok: true });
  const motivo = crmIdNum(body.motivo_perda_id) || null;
  if (destino.tipo === "perdido" && !motivo) return jsonResponse({ error: "Escolha o motivo da perda." }, { status: 400 });
  const agora = new Date().toISOString();
  const { error } = await ctx.supabase.from("crm_leads").update({
    etapa_id: destino.id, etapa_desde: agora, ultima_interacao_em: agora, atualizado_em: agora,
    motivo_perda_id: destino.tipo === "perdido" ? motivo : null,
  }).eq("id", lead.id);
  if (error) throw error;
  const origem = etapas.find((e) => Number(e.id) === Number(lead.etapa_id));
  let texto = `${origem ? origem.nome : "?"} → ${destino.nome}`;
  if (destino.tipo === "perdido") {
    const { data: m } = await ctx.supabase.from("crm_motivos_perda").select("nome").eq("id", motivo).maybeSingle();
    texto += " · " + (m?.nome || "motivo");
    const obs = crmTexto(body.observacao, 500);
    if (obs) texto += " · " + obs;
  }
  await crmEvento(ctx, Number(lead.id), destino.tipo === "perdido" ? "perdido" : "etapa", texto);
  return jsonResponse({ ok: true });
}

async function crmAcao(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const lead = await crmLeadVisivel(ctx, crmIdNum(body.lead_id));
  if (!lead) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
  const agora = new Date().toISOString();
  const concluir = body.concluir === true;
  const nota = crmTexto(body.nota, 1000);
  if (concluir && lead.proxima_acao) await crmEvento(ctx, Number(lead.id), "acao_concluida", String(lead.proxima_acao) + (nota ? " · " + nota : ""));
  else if (nota) await crmEvento(ctx, Number(lead.id), "nota", nota);
  const texto = crmTexto(body.texto, 160);
  const campos: Record<string, unknown> = { ultima_interacao_em: agora, atualizado_em: agora };
  if (texto) {
    const tipo = CRM_TIPOS_ACAO.includes(String(body.tipo)) ? String(body.tipo) : "outro";
    const em = crmDataHora(body.em);
    if (em === undefined || em === null) return jsonResponse({ error: "Informe a data e a hora da próxima ação." }, { status: 400 });
    Object.assign(campos, { proxima_acao: texto, proxima_acao_tipo: tipo, proxima_acao_em: em });
    await crmEvento(ctx, Number(lead.id), "acao", `${texto} · ${em}`);
  } else if (concluir) {
    Object.assign(campos, { proxima_acao: null, proxima_acao_tipo: null, proxima_acao_em: null });
  }
  const { error } = await ctx.supabase.from("crm_leads").update(campos).eq("id", lead.id);
  if (error) throw error;
  return jsonResponse({ ok: true });
}

async function crmNota(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const lead = await crmLeadVisivel(ctx, crmIdNum(body.lead_id));
  if (!lead) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
  const texto = crmTexto(body.texto, CRM_NOTA_MAX);
  if (!texto) return jsonResponse({ error: "Escreva a anotação." }, { status: 400 });
  await crmEvento(ctx, Number(lead.id), "nota", texto);
  const agora = new Date().toISOString();
  const { error } = await ctx.supabase.from("crm_leads").update({ ultima_interacao_em: agora, atualizado_em: agora }).eq("id", lead.id);
  if (error) throw error;
  return jsonResponse({ ok: true });
}

// ---------- CRM: WhatsApp do corretor (Evolution API) ----------
// Cada usuário tem uma instância "zelony-u<id>" na Evolution. Ela manda as
// mensagens para a função crm-whatsapp-webhook, que confere o x-crm-token
// (HMAC da instância com a EVOLUTION_API_KEY) e grava só conversas com leads.

const CRM_WA_URL = (Deno.env.get("EVOLUTION_API_URL") || "https://evolution-api-sfg6.srv2291475.hstgr.cloud").replace(/\/+$/, "");

function crmWaInstancia(usuarioId: number) {
  return "zelony-u" + usuarioId;
}

async function crmWaToken(instancia: string) {
  const chave = Deno.env.get("EVOLUTION_API_KEY") || "";
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(chave), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, new TextEncoder().encode("crm-wa:" + instancia));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function crmWaApi(path: string, init: { method?: string; body?: unknown } = {}) {
  const chave = Deno.env.get("EVOLUTION_API_KEY") || "";
  if (!chave) throw new Error("WhatsApp ainda não configurado (falta a chave EVOLUTION_API_KEY no Supabase).");
  const res = await fetch(CRM_WA_URL + path, {
    method: init.method || "GET",
    headers: { apikey: chave, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const texto = await res.text();
  let data: any = null;
  try { data = texto ? JSON.parse(texto) : null; } catch { data = { message: texto.slice(0, 300) }; }
  return { ok: res.ok, status: res.status, data };
}

function crmWaQr(data: any) {
  const q = data?.qrcode || data;
  const b64 = q?.base64 ? String(q.base64) : "";
  return b64 ? (b64.startsWith("data:") ? b64 : "data:image/png;base64," + b64) : null;
}

async function crmWaWebhookConfig(instancia: string, funcao = "crm-whatsapp-webhook") {
  const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
  const headers: Record<string, string> = { "x-crm-token": await crmWaToken(instancia) };
  if (anon) { headers.Authorization = "Bearer " + anon; headers.apikey = anon; }
  return {
    enabled: true,
    url: (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "") + "/functions/v1/" + funcao,
    byEvents: false,
    base64: false,
    headers,
    events: ["MESSAGES_UPSERT", "MESSAGES_UPDATE", "CONNECTION_UPDATE"],
  };
}

async function crmWaEstado(ctx: CrmCtx, comQr: boolean) {
  const { data: row, error } = await ctx.supabase.from("crm_wa_instancias").select("instancia,status,numero,conectado_em").eq("usuario_id", ctx.eu).maybeSingle();
  if (error) throw error;
  if (!row) return { status: "desconectado", numero: null, qr: null };
  const st = await crmWaApi("/instance/connectionState/" + encodeURIComponent(row.instancia));
  if (!st.ok) {
    if (st.status === 404) {
      await ctx.supabase.from("crm_wa_instancias").update({ status: "desconectado", atualizado_em: new Date().toISOString() }).eq("usuario_id", ctx.eu);
      return { status: "desconectado", numero: null, qr: null };
    }
    throw new Error("Servidor do WhatsApp não respondeu (" + st.status + ").");
  }
  const estado = String(st.data?.instance?.state || st.data?.state || "");
  const status = estado === "open" ? "conectado" : estado === "connecting" ? "conectando" : "desconectado";
  let numero = row.numero || null;
  if (status === "conectado" && !numero) {
    const f = await crmWaApi("/instance/fetchInstances?instanceName=" + encodeURIComponent(row.instancia));
    const it = Array.isArray(f.data) ? f.data[0] : null;
    const jid = String(it?.ownerJid || it?.instance?.owner || "");
    numero = jid ? jid.split("@")[0].split(":")[0] : null;
  }
  if (status !== row.status || numero !== row.numero) {
    await ctx.supabase.from("crm_wa_instancias").update({ status, numero, conectado_em: status === "conectado" && row.status !== "conectado" ? new Date().toISOString() : row.conectado_em, atualizado_em: new Date().toISOString() }).eq("usuario_id", ctx.eu);
  }
  // Garante o webhook atualizado (ex.: novos eventos como os tiques de leitura).
  if (status === "conectado" && !comQr) {
    await crmWaApi("/webhook/set/" + encodeURIComponent(row.instancia), { method: "POST", body: { webhook: await crmWaWebhookConfig(row.instancia) } }).catch(() => null);
  }
  let qr = null;
  if (comQr && status !== "conectado") {
    const c = await crmWaApi("/instance/connect/" + encodeURIComponent(row.instancia));
    qr = crmWaQr(c.data);
  }
  return { status, numero: status === "conectado" ? numero : null, qr };
}

async function crmWaStatus(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  return jsonResponse({ ok: true, ...(await crmWaEstado(ctx, body.qr === true)) });
}

async function crmWaConectar(req: Request) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const instancia = crmWaInstancia(ctx.eu);
  const webhook = await crmWaWebhookConfig(instancia);
  const criar = await crmWaApi("/instance/create", {
    method: "POST",
    body: { instanceName: instancia, integration: "WHATSAPP-BAILEYS", qrcode: true, groupsIgnore: true, alwaysOnline: false, readMessages: false, syncFullHistory: false, webhook },
  });
  if (!criar.ok) {
    // Já existe na Evolution: só garante o webhook e segue para o QR.
    const set = await crmWaApi("/webhook/set/" + encodeURIComponent(instancia), { method: "POST", body: { webhook } });
    if (!set.ok) throw new Error("Não foi possível preparar o WhatsApp (" + criar.status + "/" + set.status + ").");
  }
  const agora = new Date().toISOString();
  const { error } = await ctx.supabase.from("crm_wa_instancias").upsert({ usuario_id: ctx.eu, instancia, status: "conectando", numero: null, atualizado_em: agora }, { onConflict: "usuario_id" });
  if (error) throw error;
  let qr = criar.ok ? crmWaQr(criar.data) : null;
  if (!qr) {
    const c = await crmWaApi("/instance/connect/" + encodeURIComponent(instancia));
    qr = crmWaQr(c.data);
  }
  return jsonResponse({ ok: true, status: "conectando", qr });
}

async function crmWaDesconectar(req: Request) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const instancia = crmWaInstancia(ctx.eu);
  await crmWaApi("/instance/logout/" + encodeURIComponent(instancia), { method: "DELETE" }).catch(() => null);
  await crmWaApi("/instance/delete/" + encodeURIComponent(instancia), { method: "DELETE" }).catch(() => null);
  const { error } = await ctx.supabase.from("crm_wa_instancias").update({ status: "desconectado", numero: null, atualizado_em: new Date().toISOString() }).eq("usuario_id", ctx.eu);
  if (error) throw error;
  return jsonResponse({ ok: true, status: "desconectado" });
}

// ---------- CRM: conversa pelo sistema (enviar, caixa de conversas, histórico) ----------

function crmWaConteudo(msg: any) {
  const m = msg || {};
  const x = m.ephemeralMessage?.message || m.viewOnceMessage?.message || m.viewOnceMessageV2?.message || m;
  if (x.conversation) return { tipo: "texto", texto: String(x.conversation) };
  if (x.extendedTextMessage) return { tipo: "texto", texto: String(x.extendedTextMessage.text || "") };
  if (x.imageMessage) return { tipo: "imagem", texto: x.imageMessage.caption || null };
  if (x.videoMessage) return { tipo: "video", texto: x.videoMessage.caption || null };
  if (x.audioMessage) return { tipo: "audio", texto: null };
  if (x.stickerMessage) return { tipo: "figurinha", texto: null };
  const doc = x.documentMessage || x.documentWithCaptionMessage?.message?.documentMessage;
  if (doc) return { tipo: "documento", texto: doc.caption || null, arquivo: doc.fileName || doc.title || null };
  if (x.protocolMessage || x.reactionMessage || x.senderKeyDistributionMessage) return null;
  return { tipo: "outro", texto: null } as { tipo: string; texto: string | null; arquivo?: string | null };
}

// Tiques do WhatsApp: PENDING / SERVER_ACK (1) / DELIVERY_ACK (2) / READ (2 coloridos).
function crmWaStatusMsg(v: unknown) {
  const s = String(v ?? "").toUpperCase();
  if (s === "READ" || s === "PLAYED" || s === "4" || s === "5") return "lida";
  if (s === "DELIVERY_ACK" || s === "3") return "entregue";
  if (s === "SERVER_ACK" || s === "2") return "enviada";
  if (s === "PENDING" || s === "1") return "pendente";
  if (s === "ERROR" || s === "0") return "erro";
  return null;
}

function crmWaQuando(ts: unknown) {
  const v = ts && typeof ts === "object" && "low" in (ts as any) ? (ts as any).low : ts;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? new Date(n * 1000).toISOString() : new Date().toISOString();
}

// O número do lead como o WhatsApp conhece (com ou sem o 9), conferido na Evolution.
async function crmWaJidDoLead(instancia: string, telefone: unknown) {
  let d = crmSoDigitos(telefone);
  if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
  if (d.length < 10 || d.length > 11) return null;
  const r = await crmWaApi("/chat/whatsappNumbers/" + encodeURIComponent(instancia), { method: "POST", body: { numbers: ["55" + d] } });
  const it = Array.isArray(r.data) ? r.data.find((x: any) => x && x.exists) : null;
  if (it && it.jid) return String(it.jid);
  return null;
}

async function crmWaInstanciaConectada(ctx: CrmCtx) {
  const { data, error } = await ctx.supabase.from("crm_wa_instancias").select("instancia,status").eq("usuario_id", ctx.eu).maybeSingle();
  if (error) throw error;
  return data && data.status === "conectado" ? String(data.instancia) : null;
}

// Foto de perfil do WhatsApp dos leads. O link do WhatsApp expira, então renova a cada 24h
// (no máximo 15 por chamada). Sem WhatsApp conectado ou com foto escondida, fica sem foto.
async function crmWaFotos(ctx: CrmCtx, leads: Array<Record<string, any>>, daIa: string | null = null) {
  const limite = Date.now() - 24 * 3600 * 1000;
  const vencidas = leads.filter((l) => l && l.telefone && (!l.wa_foto_em || new Date(String(l.wa_foto_em)).getTime() < limite)).slice(0, 15);
  if (!vencidas.length) return;
  let instancia: string | null = daIa;
  if (!instancia) { try { instancia = await crmWaInstanciaConectada(ctx); } catch { return; } }
  if (!instancia) return;
  const agora = new Date().toISOString();
  await Promise.all(vencidas.map(async (l) => {
    let d = crmSoDigitos(l.telefone);
    if (d.startsWith("55") && d.length >= 12) d = d.slice(2);
    if (d.length < 10 || d.length > 11) return;
    try {
      const r = await crmWaApi("/chat/fetchProfilePictureUrl/" + encodeURIComponent(instancia!), { method: "POST", body: { number: "55" + d } });
      if (!r.ok) return;
      const url = String(r.data?.profilePictureUrl || "");
      const foto = /^https:\/\//.test(url) ? url.slice(0, 2000) : null;
      await ctx.supabase.from(daIa ? "crm_ia_atendimentos" : "crm_leads").update({ wa_foto_url: foto, wa_foto_em: agora }).eq("id", l.id);
      l.wa_foto_url = foto; l.wa_foto_em = agora;
    } catch { /* tenta de novo na próxima vez */ }
  }));
}

async function crmWaListaMensagens(ctx: CrmCtx, leadId: number) {
  const { data, error } = await ctx.supabase.from("crm_mensagens").select("id,de_mim,tipo,texto,arquivo_nome,enviado_em,status").eq("lead_id", leadId).order("enviado_em", { ascending: false }).limit(300);
  if (error) throw error;
  return (data || []).reverse();
}

async function crmWaMensagens(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const lead = await crmLeadVisivel(ctx, crmIdNum(body.lead_id));
  if (!lead) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
  return jsonResponse({ ok: true, mensagens: await crmWaListaMensagens(ctx, Number(lead.id)) });
}

async function crmWaEnviar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const lead = await crmLeadVisivel(ctx, crmIdNum(body.lead_id));
  if (!lead) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
  if (Number(lead.corretor_id) !== ctx.eu) return jsonResponse({ error: "Só o corretor do lead conversa com ele pelo próprio WhatsApp." }, { status: 403 });
  const texto = crmTexto(body.texto, 4000);
  if (!texto) return jsonResponse({ error: "Escreva a mensagem." }, { status: 400 });
  const instancia = await crmWaInstanciaConectada(ctx);
  if (!instancia) return jsonResponse({ error: "Conecte o seu WhatsApp no CRM para enviar mensagens." }, { status: 409 });
  const jid = await crmWaJidDoLead(instancia, lead.telefone);
  if (!jid) return jsonResponse({ error: "Esse telefone não tem WhatsApp." }, { status: 400 });
  const r = await crmWaApi("/message/sendText/" + encodeURIComponent(instancia), { method: "POST", body: { number: jid.split("@")[0], text: texto } });
  const id = r.data?.key?.id;
  if (!r.ok || !id) throw new Error("O WhatsApp não enviou a mensagem (" + r.status + "). Confira se o celular está conectado.");
  const enviado = crmWaQuando(r.data?.messageTimestamp);
  const { error } = await ctx.supabase.from("crm_mensagens").upsert({ lead_id: lead.id, usuario_id: ctx.eu, wa_id: instancia + ":" + String(id), de_mim: true, tipo: "texto", texto, enviado_em: enviado, status: crmWaStatusMsg(r.data?.status) || "enviada" }, { onConflict: "wa_id", ignoreDuplicates: true });
  if (error) throw error;
  await ctx.supabase.from("crm_leads").update({ ultima_interacao_em: enviado, atualizado_em: new Date().toISOString() }).eq("id", lead.id);
  return jsonResponse({ ok: true, mensagens: await crmWaListaMensagens(ctx, Number(lead.id)) });
}

// Traz a conversa que já estava no WhatsApp antes de o lead ser cadastrado
// (o que a Evolution guardou desde que o celular foi conectado).
async function crmWaImportar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const lead = await crmLeadVisivel(ctx, crmIdNum(body.lead_id));
  if (!lead) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
  if (Number(lead.corretor_id) !== ctx.eu) return jsonResponse({ ok: true, novas: 0 });
  const instancia = await crmWaInstanciaConectada(ctx);
  if (!instancia) return jsonResponse({ ok: true, novas: 0 });
  const jid = await crmWaJidDoLead(instancia, lead.telefone);
  if (!jid) return jsonResponse({ ok: true, novas: 0 });
  const r = await crmWaApi("/chat/findMessages/" + encodeURIComponent(instancia), { method: "POST", body: { where: { key: { remoteJid: jid } }, page: 1, offset: 300 } });
  const recs = Array.isArray(r.data?.messages?.records) ? r.data.messages.records : Array.isArray(r.data?.messages) ? r.data.messages : Array.isArray(r.data) ? r.data : [];
  const linhas = [];
  for (const m of recs) {
    const key = m?.key || {};
    if (!key.id) continue;
    const c = crmWaConteudo(m?.message);
    if (!c) continue;
    linhas.push({
      lead_id: lead.id, usuario_id: ctx.eu, wa_id: instancia + ":" + String(key.id), de_mim: key.fromMe === true,
      status: key.fromMe === true ? crmWaStatusMsg(m?.status ?? m?.MessageUpdate?.[0]?.status) : null,
      tipo: c.tipo, texto: c.texto ? String(c.texto).slice(0, 20000) : null,
      arquivo_nome: (c as any).arquivo ? String((c as any).arquivo).slice(0, 200) : null, enviado_em: crmWaQuando(m?.messageTimestamp),
    });
  }
  let novas = 0;
  if (linhas.length) {
    const { data, error } = await ctx.supabase.from("crm_mensagens").upsert(linhas, { onConflict: "wa_id", ignoreDuplicates: true }).select("id");
    if (error) throw error;
    novas = (data || []).length;
  }
  return jsonResponse({ ok: true, novas, mensagens: novas ? await crmWaListaMensagens(ctx, Number(lead.id)) : undefined });
}

// Caixa de conversas: última mensagem de cada lead visível.
async function crmWaConversas(req: Request) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  let q = ctx.supabase.from("crm_mensagens").select("lead_id,de_mim,tipo,texto,enviado_em,crm_leads!inner(id,nome,telefone,corretor_id,etapa_id,wa_foto_url,wa_foto_em)").order("enviado_em", { ascending: false }).limit(3000);
  if (!ctx.gestor) q = q.eq("crm_leads.corretor_id", ctx.eu);
  const { data, error } = await q;
  if (error) throw error;
  const vistos = new Map<number, Record<string, unknown>>();
  for (const m of (data || []) as any[]) {
    const id = Number(m.lead_id);
    const c = vistos.get(id);
    if (c) { (c.total as number)++; continue; }
    const l = m.crm_leads || {};
    vistos.set(id, { id, lead_id: id, nome: l.nome, telefone: l.telefone, corretor_id: l.corretor_id, etapa_id: l.etapa_id, wa_foto_url: l.wa_foto_url || null, wa_foto_em: l.wa_foto_em || null, de_mim: m.de_mim, tipo: m.tipo, texto: m.texto ? String(m.texto).slice(0, 140) : null, enviado_em: m.enviado_em, total: 1 });
  }
  const conversas = [...vistos.values()].slice(0, 300) as Array<Record<string, any>>;
  await crmWaFotos(ctx, conversas.filter((c) => Number(c.corretor_id) === ctx.eu)).catch(() => null);
  return jsonResponse({ ok: true, conversas });
}

async function crmTransferir(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  if (!ctx.gestor) return jsonResponse({ error: "Só gestores transferem leads." }, { status: 403 });
  const ids = Array.isArray(body.ids) ? [...new Set(body.ids.map(crmIdNum).filter(Boolean))].slice(0, 500) : [];
  const corretor = crmIdNum(body.corretor_id);
  if (!ids.length || !corretor) return jsonResponse({ error: "Escolha os leads e o corretor." }, { status: 400 });
  const { data: u, error: eu } = await ctx.supabase.from("usuarios").select("id,nome,status").eq("id", corretor).maybeSingle();
  if (eu) throw eu;
  if (!u || !isUsuarioAtivo(u.status)) return jsonResponse({ error: "Corretor inválido." }, { status: 400 });
  const agora = new Date().toISOString();
  const { error } = await ctx.supabase.from("crm_leads").update({ corretor_id: corretor, atualizado_em: agora }).in("id", ids);
  if (error) throw error;
  const { error: ee } = await ctx.supabase.from("crm_eventos").insert(ids.map((id) => ({ lead_id: id, usuario_id: ctx.eu, tipo: "transferido", texto: "Transferido para " + u.nome })));
  if (ee) throw ee;
  return jsonResponse({ ok: true, total: ids.length });
}

// ---------- CRM: qualificação (nota) e entrada de leads ----------
// O cálculo da nota e a entrada do lead ficam em funções do banco
// (crm_calcular_nota, crm_receber_lead, crm_qualificar_lead), para a regra ser
// uma só na tela, na IA e nas próximas entradas.

const CRM_REGIOES = ["curitiba", "rm", "fora"];
const CRM_NOME_SITUACOES = ["limpo", "sujo"];
// Número fictício fixo: lead de teste nunca encontra o telefone de um cliente.
const CRM_TELEFONE_TESTE = "41900000000";

async function crmRegraNota(sb: CrmCtx["supabase"]) {
  const { data, error } = await sb.from("crm_regra_nota").select("renda_alta,renda_minima,cidades_rm,motivo_renda_id,motivo_regiao_id").eq("id", 1).maybeSingle();
  if (error) throw error;
  return data;
}

// Respostas da qualificação vindas da tela. undefined = valor inválido.
function crmRespostas(b: Record<string, unknown>) {
  const vazio = (v: unknown) => v === null || v === undefined || v === "";
  const renda = vazio(b.renda) ? null : Number(b.renda);
  const regiao = vazio(b.regiao) ? null : String(b.regiao);
  const nome = vazio(b.nome_situacao) ? null : String(b.nome_situacao);
  if (renda !== null && !(renda >= 0 && renda < 10000000)) return { erro: "Renda inválida." };
  if (regiao !== null && !CRM_REGIOES.includes(regiao)) return { erro: "Região inválida." };
  if (nome !== null && !CRM_NOME_SITUACOES.includes(nome)) return { erro: "Situação do nome inválida." };
  return { renda, regiao, nome_situacao: nome };
}

async function crmQualificar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  const lead = await crmLeadVisivel(ctx, crmIdNum(body.lead_id));
  if (!lead) return jsonResponse({ error: "Lead não encontrado." }, { status: 404 });
  const r = crmRespostas(body);
  if ("erro" in r) return jsonResponse({ error: r.erro }, { status: 400 });
  const { data, error } = await ctx.supabase.rpc("crm_qualificar_lead", { p_lead: lead.id, p_renda: r.renda, p_regiao: r.regiao, p_nome: r.nome_situacao, p_usuario: ctx.eu });
  if (error) throw error;
  return jsonResponse({ ok: true, ...(data as Record<string, unknown>) });
}

async function crmRegraSalvar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  if (!ctx.config) return jsonResponse({ error: "Só Dono e Diretor alteram a configuração." }, { status: 403 });
  const alta = Number(body.renda_alta), minima = Number(body.renda_minima);
  if (!(alta > 0 && alta < 1000000 && minima > 0)) return jsonResponse({ error: "Informe as duas rendas da regra da nota." }, { status: 400 });
  if (minima > alta) return jsonResponse({ error: "A renda mínima não pode ser maior que a renda da nota 3." }, { status: 400 });
  const cidades = [...new Set((Array.isArray(body.cidades_rm) ? body.cidades_rm : []).map((c) => normalizeText(c, 60)).filter(Boolean))].slice(0, 100);
  if (!cidades.length) return jsonResponse({ error: "Deixe ao menos uma cidade da região metropolitana." }, { status: 400 });
  const { error } = await ctx.supabase.from("crm_regra_nota").update({ renda_alta: alta, renda_minima: minima, cidades_rm: cidades, atualizado_em: new Date().toISOString() }).eq("id", 1);
  if (error) throw error;
  return jsonResponse({ ok: true });
}

// ---------- Marketing > Campanhas: leitura dos números da Meta ----------
const META_API = "https://graph.facebook.com/v27.0/";
const META_GUARDA_MIN = 15;
const META_CAMPOS = "spend,impressions,inline_link_clicks,actions";

class MetaErro extends Error {
  codigo: number;
  constructor(codigo: number, mensagem: string) { super(mensagem); this.codigo = codigo; }
}

// O que a pessoa pode fazer em cada recusa da Meta. O texto original vai só para o log.
function metaMensagem(codigo: number) {
  if ([102, 190].includes(codigo)) return "A chave da Meta venceu ou foi cancelada. Gere outra e troque o META_ACCESS_TOKEN no Supabase.";
  if ([10, 200, 294].includes(codigo)) return "A chave da Meta não tem permissão para ler esta conta. Confira se o usuário do sistema recebeu a conta de anúncios e a permissão ads_read.";
  if ([4, 17, 32, 613].includes(codigo) || (codigo >= 80000 && codigo <= 80014)) return "A Meta pediu para esperar antes de consultar de novo. Tente em alguns minutos.";
  return "A Meta não respondeu como esperado. Tente de novo em alguns minutos.";
}

// Segue as páginas pelo cursor: o endereço pronto que a Meta devolve traz a chave dentro.
async function metaLer(caminho: string, params: Record<string, string>) {
  const linhas: Record<string, any>[] = [];
  let depois = "";
  for (let pagina = 0; pagina < 20; pagina++) {
    const q = new URLSearchParams({ limit: "500", ...params, ...(depois ? { after: depois } : {}) });
    const r = await fetch(META_API + caminho + "?" + q, { headers: { Authorization: "Bearer " + (Deno.env.get("META_ACCESS_TOKEN") || "").trim() }, signal: AbortSignal.timeout(25000) });
    const j = await r.json().catch(() => null);
    if (!r.ok || !j || j.error) {
      const codigo = Number(j?.error?.code || 0);
      console.error("meta", caminho, r.status, codigo, String(j?.error?.message || "").slice(0, 200));
      throw new MetaErro(codigo, metaMensagem(codigo));
    }
    linhas.push(...(j.data || []));
    depois = j.paging?.next ? String(j.paging?.cursors?.after || "") : "";
    if (!depois) break;
  }
  return linhas;
}

// Uma linha da Meta com só o que a tela usa.
function metaNumeros(l: Record<string, any>) {
  const acao = (tipo: string) => {
    const a = (l.actions || []).find((x: Record<string, any>) => x.action_type === tipo);
    return a ? Number(a.value) || 0 : null;
  };
  return {
    g: Number(l.spend) || 0, i: Number(l.impressions) || 0, k: Number(l.inline_link_clicks) || 0,
    f: acao("onsite_conversion.lead_grouped") ?? acao("lead") ?? 0,
    w: acao("onsite_conversion.messaging_conversation_started_7d") ?? 0,
  };
}

const metaDiaMais = (dia: string, n: number) => new Date(Date.parse(dia + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);

// Período pedido pela tela e o anterior, do mesmo tamanho. Nulo se não vale.
function metaPeriodo(body: Record<string, unknown>) {
  const de = String(body.de || ""), ate = String(body.ate || "");
  const vale = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d + "T00:00:00Z")) && metaDiaMais(d, 0) === d;
  if (!vale(de) || !vale(ate) || de > ate) return null;
  const dias = Math.round((Date.parse(ate) - Date.parse(de)) / 86400000) + 1;
  return dias > 93 ? null : { de, ate, dias, antes_de: metaDiaMais(de, -dias), antes_ate: metaDiaMais(de, -1) };
}

async function metaBuscar(p: NonNullable<ReturnType<typeof metaPeriodo>>) {
  const contas = (await metaLer("me/adaccounts", { fields: "account_id,name,account_status,currency", limit: "100" }))
    .map((c) => ({ id: String(c.account_id), nome: String(c.name || c.account_id), status: Number(c.account_status), moeda: String(c.currency || ""), erro: "" }));
  const faixa = (since: string, until: string) => JSON.stringify({ since, until });
  const dias: unknown[] = [], antes: unknown[] = [], publico: unknown[] = [], campanhas: Record<string, unknown> = {};
  let ultimo: unknown = null, leu = 0;
  await Promise.all(contas.slice(0, 25).map(async (c) => {
    const ins = "act_" + c.id + "/insights", base = { level: "campaign", fields: "campaign_id,campaign_name," + META_CAMPOS };
    try {
      const [porDia, anterior, idade, lista] = await Promise.all([
        metaLer(ins, { ...base, time_range: faixa(p.de, p.ate), time_increment: "1" }),
        metaLer(ins, { ...base, time_range: faixa(p.antes_de, p.antes_ate) }),
        metaLer(ins, { ...base, time_range: faixa(p.de, p.ate), breakdowns: "age,gender" }),
        metaLer("act_" + c.id + "/campaigns", { fields: "id,effective_status" }),
      ]);
      const status = new Map(lista.map((x) => [String(x.id), String(x.effective_status || "")]));
      for (const l of [...anterior, ...porDia]) campanhas[l.campaign_id] = { nome: String(l.campaign_name || "Sem nome"), conta: c.id, status: status.get(String(l.campaign_id)) || "" };
      for (const l of porDia) dias.push({ c: String(l.campaign_id), d: l.date_start, ...metaNumeros(l) });
      for (const l of anterior) antes.push({ c: String(l.campaign_id), ...metaNumeros(l) });
      for (const l of idade) publico.push({ c: String(l.campaign_id), idade: String(l.age || ""), sexo: String(l.gender || ""), ...metaNumeros(l) });
      leu++;
    } catch (e) {
      ultimo = e;
      c.erro = e instanceof MetaErro ? e.message : metaMensagem(0);
    }
  }));
  if (contas.length && !leu) throw ultimo;
  return { contas, campanhas, dias, antes, publico };
}

// Lê do que foi guardado há pouco; se a Meta recusar, mostra o último que deu certo.
async function metaGuardado(sb: CrmCtx["supabase"], chave: string, forcar: boolean, buscar: () => Promise<unknown>) {
  const { data: g, error } = await sb.from("crm_meta_cache").select("dados,em").eq("chave", chave).maybeSingle();
  if (error) throw error;
  const idade = g ? Date.now() - Date.parse(g.em) : Infinity;
  if (g && idade < (forcar ? 1 : META_GUARDA_MIN) * 60000) return { dados: g.dados, em: g.em, aviso: "" };
  try {
    const dados = await buscar(), em = new Date().toISOString();
    const { error: eg } = await sb.from("crm_meta_cache").upsert({ chave, dados, em });
    if (eg) throw eg;
    await sb.from("crm_meta_cache").delete().lt("em", new Date(Date.now() - 7 * 86400000).toISOString());
    return { dados, em, aviso: "" };
  } catch (e) {
    if (!(e instanceof MetaErro) || !g) throw e;
    return { dados: g.dados, em: g.em, aviso: e.message };
  }
}

// Leads que entraram no período vindos de anúncio: nota e venda saem do CRM.
async function metaLeadsCrm(sb: CrmCtx["supabase"], de: string, ate: string) {
  const { data: etapas, error: ee } = await sb.from("crm_etapas").select("id").eq("tipo", "ganho");
  if (ee) throw ee;
  const ganho = new Set((etapas || []).map((e) => Number(e.id))), leads: unknown[] = [];
  for (let n = 0; n < 10; n++) {
    const { data, error } = await sb.from("crm_leads").select("campanha,meta_campanha_id,nota,etapa_id").eq("teste", false)
      .or("meta_campanha_id.not.is.null,campanha.not.is.null").gte("criado_em", de + "T00:00:00-03:00").lt("criado_em", metaDiaMais(ate, 1) + "T00:00:00-03:00")
      .order("id").range(n * 1000, n * 1000 + 999);
    if (error) throw error;
    leads.push(...(data || []).map((l) => ({ c: l.meta_campanha_id || "", nome: l.campanha || "", nota: l.nota, venda: ganho.has(Number(l.etapa_id)) })));
    if ((data || []).length < 1000) break;
  }
  return leads;
}

async function crmMetaPainel(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const p = metaPeriodo(body);
  if (!p) return jsonResponse({ error: "Escolha um período de até 93 dias." }, { status: 400 });
  if (!(Deno.env.get("META_ACCESS_TOKEN") || "").trim()) return jsonResponse({ ok: true, conectado: false });
  try {
    const [g, leads] = await Promise.all([metaGuardado(ctx.supabase, `painel:${p.de}:${p.ate}`, body.atualizar === true, () => metaBuscar(p)), metaLeadsCrm(ctx.supabase, p.de, p.ate)]);
    return jsonResponse({ ok: true, conectado: true, ...(g.dados as Record<string, unknown>), em: g.em, aviso: g.aviso, leads });
  } catch (e) {
    if (e instanceof MetaErro) return jsonResponse({ error: e.message }, { status: 400 });
    throw e;
  }
}

// Conjuntos e anúncios de uma campanha, só quando a pessoa abre a linha.
async function crmMetaCampanha(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const p = metaPeriodo(body), id = String(body.id || "");
  if (!p || !/^\d{5,30}$/.test(id)) return jsonResponse({ error: "Campanha ou período inválido." }, { status: 400 });
  try {
    const g = await metaGuardado(ctx.supabase, `campanha:${id}:${p.de}:${p.ate}`, false, async () =>
      (await metaLer(id + "/insights", { level: "ad", fields: "adset_id,adset_name,ad_id,ad_name," + META_CAMPOS, time_range: JSON.stringify({ since: p.de, until: p.ate }) }))
        .map((l) => ({ conjunto_id: String(l.adset_id), conjunto: String(l.adset_name || "Sem nome"), id: String(l.ad_id), nome: String(l.ad_name || "Sem nome"), ...metaNumeros(l) })));
    return jsonResponse({ ok: true, anuncios: g.dados });
  } catch (e) {
    if (e instanceof MetaErro) return jsonResponse({ error: e.message }, { status: 400 });
    throw e;
  }
}

// Tela Marketing > Entrada de leads: só quem configura.
async function crmEntradasAuth(req: Request): Promise<CrmCtx | { response: Response }> {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx;
  if (!ctx.config) return { response: jsonResponse({ error: "Só Dono e Diretor veem o Marketing." }, { status: 403 }) };
  return ctx;
}

async function crmEntradasCarregar(req: Request) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const sb = ctx.supabase;
  // Início do dia em Brasília (UTC-3, sem horário de verão).
  const hoje = new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10) + "T00:00:00-03:00";
  const [ent, log, dia, usu, testes] = await Promise.all([
    sb.from("crm_entradas").select("tipo,ativa,corretor_id,chave_fim,chave_em"),
    sb.from("crm_entradas_log").select("id,entrada,lead_id,nome,resultado,nota,detalhe,teste,criado_em").order("id", { ascending: false }).limit(50),
    sb.from("crm_entradas_log").select("entrada,lead_id,nota").eq("teste", false).neq("resultado", "recusado").gte("criado_em", hoje).order("id").limit(1000),
    sb.from("usuarios").select("id,nome,status").order("nome"),
    sb.from("crm_leads").select("id", { count: "exact", head: true }).eq("teste", true),
  ]);
  for (const r of [ent, log, dia, usu, testes]) if (r.error) throw r.error;
  // Mesma pessoa duas vezes no dia conta uma vez, com a última nota.
  const hojePor: Record<string, Map<number, number | null>> = {};
  for (const l of dia.data || []) (hojePor[l.entrada] ||= new Map()).set(Number(l.lead_id), l.nota);
  return jsonResponse({
    ok: true,
    url: String(Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "") + "/functions/v1/crm-entrada-leads",
    entradas: (ent.data || []).map((e) => {
      const notas = [...(hojePor[e.tipo]?.values() || [])];
      return { ...e, hoje: notas.length, qualificados: notas.filter((n) => Number(n) >= 1).length };
    }),
    log: log.data || [],
    testes: testes.count || 0,
    corretores: (usu.data || []).filter((u) => isUsuarioAtivo(u.status)).map((u) => ({ id: u.id, nome: u.nome })),
  });
}

async function crmEntradaSalvar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  // Formulário e WhatsApp entram nas próximas etapas; só a IA pode ser ligada hoje.
  if (body.tipo !== "ia") return jsonResponse({ error: "Esta entrada ainda não está disponível." }, { status: 400 });
  const { data: atual, error: ea } = await ctx.supabase.from("crm_entradas").select("chave_fim").eq("tipo", "ia").single();
  if (ea) throw ea;
  const campos: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
  if (typeof body.ativa === "boolean") {
    if (body.ativa && !atual.chave_fim) return jsonResponse({ error: "Gere a chave antes de ligar a entrada." }, { status: 400 });
    campos.ativa = body.ativa;
  }
  if ("corretor_id" in body) campos.corretor_id = crmIdNum(body.corretor_id) || null;
  const { error } = await ctx.supabase.from("crm_entradas").update(campos).eq("tipo", "ia");
  if (error) throw error;
  return jsonResponse({ ok: true });
}

// Gera a chave da entrada. A anterior para de valer na hora; a nova só
// aparece nesta resposta (no banco fica o SHA-256).
async function crmEntradaChave(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  if (body.tipo !== "ia") return jsonResponse({ error: "Esta entrada ainda não está disponível." }, { status: 400 });
  const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  const chave = "zel_" + hex(crypto.getRandomValues(new Uint8Array(32)));
  const hash = hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(chave))));
  const agora = new Date().toISOString();
  const { error } = await ctx.supabase.from("crm_entradas").update({ chave_hash: hash, chave_fim: chave.slice(-4), chave_em: agora, atualizado_em: agora }).eq("tipo", "ia");
  if (error) throw error;
  return jsonResponse({ ok: true, chave });
}

// Lead fictício para conferir o caminho inteiro, mesmo com a entrada desligada.
async function crmEntradaTestar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const r = crmRespostas(body);
  if ("erro" in r) return jsonResponse({ error: r.erro }, { status: 400 });
  const { data, error } = await ctx.supabase.rpc("crm_receber_lead", {
    p_entrada: "ia", p_teste: true,
    p: { nome: "TESTE " + (normalizeText(body.nome, 60) || "da entrada"), telefone: CRM_TELEFONE_TESTE, origem: "Teste", resumo: "Lead fictício criado pelo botão de teste.", ...r },
  });
  if (error) throw error;
  return jsonResponse({ ok: true, ...(data as Record<string, unknown>) });
}

async function crmEntradaApagarTestes(req: Request) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const { error: el } = await ctx.supabase.from("crm_entradas_log").delete().eq("teste", true);
  if (el) throw el;
  const { data, error } = await ctx.supabase.from("crm_leads").delete().eq("teste", true).eq("telefone", CRM_TELEFONE_TESTE).select("id");
  if (error) throw error;
  return jsonResponse({ ok: true, apagados: (data || []).length });
}

// ---------- IA que atende os leads e roleta (módulo IA) ----------
// As regras (nota, vez na roleta, pausa quando alguém da equipe escreve) ficam
// em funções do banco, usadas também pela função crm-ia-atendimento. Só Dono e
// Diretor de crm_acessos (crmEntradasAuth), como o resto do Marketing.

const CRM_IA_CAMPOS = "id,nome,telefone,origem,etapa,etapa_desde,pausada,pausada_em,pausa_motivo,teste,renda,regiao,tipo_imovel,nome_situacao,nota,resumo,campanha,conjunto,anuncio,lead_id,corretor_id,tentativas,contato_em,responder_em,chamado_em,respondeu_em,concluido_em,ultima_msg_em,ultima_msg_autor,ultima_msg_texto,wa_foto_url,wa_foto_em,criado_em";
// A senha do agendador (tique_chave) nunca entra nesta lista.
const CRM_IA_CONFIG = "ativa,modelo,primeira_mensagem,mensagem_retorno,mensagem_qualificado,mensagem_fora_horario,mensagem_fora_regiao,mensagem_desqualificado,varias_mensagens,roteiro,pergunta_renda,pergunta_regiao,pergunta_tipo,pergunta_nome,personalidade,objetivo,pode_prometer,nao_pode,conhecimento,duvidas,esforco,retomar,retomar_min,retomar_adaptar,retomada_renda,retomada_regiao,retomada_tipo,retomada_nome,hora_ini,hora_fim,tentativas,por_hora,pausar_pedido,anterior,instancia,wa_status,wa_numero,tique_em";
const CRM_IA_MODELOS = ["claude-opus-5-6", "claude-sonnet-5-6", "claude-haiku-5-5"];

async function crmIaConfig(sb: CrmCtx["supabase"]) {
  const { data, error } = await sb.from("crm_ia_config").select(CRM_IA_CONFIG).eq("id", 1).single();
  if (error) throw error;
  return data as Record<string, any>;
}

// O que falta para a IA poder ser ligada.
function crmIaFalta(cfg: Record<string, any>) {
  const falta: string[] = [];
  if (!Deno.env.get("ANTHROPIC_API_KEY")) falta.push("chave");
  if (cfg.wa_status !== "conectado") falta.push("whatsapp");
  return falta;
}

async function crmIaCarregar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const sb = ctx.supabase;
  const dias = [1, 7, 30, 90].includes(Number(body.dias)) ? Number(body.dias) : 7;
  // Início do dia em Brasília (UTC-3, sem horário de verão).
  const desde = new Date(new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10) + "T00:00:00-03:00").getTime() - (dias - 1) * 86400000;
  const [cfg, lista, rol, part, ent, usu] = await Promise.all([
    crmIaConfig(sb),
    crmLerPaginado((de, ate) => sb.from("crm_ia_atendimentos").select(CRM_IA_CAMPOS).eq("oculto", false).gte("criado_em", new Date(desde).toISOString()).order("id", { ascending: false }).range(de, ate), 5000),
    sb.from("crm_roletas").select("id,nome,padrao,ativa,tipo,dias,horarios,periodos,escala").order("id"),
    sb.from("crm_roleta_participantes").select("roleta_id,usuario_id,ativo,ultimo_em"),
    sb.from("crm_roleta_entregas").select("id,roleta_id,atendimento_id,lead_id,corretor_id,status,nota,criado_em,entregue_em,crm_leads(nome)").order("id", { ascending: false }).limit(50),
    sb.from("usuarios").select("id,nome,status,equipe").order("nome"),
  ]);
  for (const r of [rol, part, ent, usu]) if (r.error) throw r.error;
  const sete = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data: conta, error: ec } = await sb.from("crm_roleta_entregas").select("roleta_id").eq("status", "entregue").gte("entregue_em", sete).limit(5000);
  if (ec) throw ec;
  if (cfg.wa_status === "conectado") await crmWaFotos(ctx, lista as Array<Record<string, any>>, cfg.instancia).catch(() => null);
  return jsonResponse({
    ok: true, dias, agora: new Date().toISOString(),
    config: { ...cfg, falta: crmIaFalta(cfg) },
    atendimentos: lista,
    roletas: (rol.data || []).map((r: any) => ({
      ...r,
      participantes: (part.data || []).filter((p: any) => p.roleta_id === r.id).map((p: any) => ({ id: p.usuario_id, ativo: p.ativo, ultimo_em: p.ultimo_em })),
      leads7: (conta || []).filter((x: any) => x.roleta_id === r.id).length,
    })),
    entregas: (ent.data || []).map(({ crm_leads, ...e }: any) => ({ ...e, nome: crm_leads?.nome || null })),
    corretores: (usu.data || []).map((u: any) => ({ id: u.id, nome: u.nome, equipe: u.equipe ?? null, ativo: isUsuarioAtivo(u.status) })),
  });
}

async function crmIaAtendimento(ctx: CrmCtx, id: number) {
  if (!id) return null;
  const { data, error } = await ctx.supabase.from("crm_ia_atendimentos").select(CRM_IA_CAMPOS + ",jid").eq("id", id).eq("oculto", false).maybeSingle();
  if (error) throw error;
  return data as Record<string, any> | null;
}

async function crmIaConversaDados(ctx: CrmCtx, id: number) {
  const [at, msgs, evs] = await Promise.all([
    crmIaAtendimento(ctx, id),
    ctx.supabase.from("crm_ia_mensagens").select("id,autor,usuario_id,tipo,texto,arquivo_nome,status,enviado_em").eq("atendimento_id", id).order("enviado_em", { ascending: false }).order("id", { ascending: false }).limit(300),
    ctx.supabase.from("crm_ia_eventos").select("id,usuario_id,texto,criado_em").eq("atendimento_id", id).order("id").limit(200),
  ]);
  for (const r of [msgs, evs]) if (r.error) throw r.error;
  return { atendimento: at, mensagens: (msgs.data || []).reverse(), eventos: evs.data || [] };
}

async function crmIaConversa(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const d = await crmIaConversaDados(ctx, crmIdNum(body.id));
  if (!d.atendimento) return jsonResponse({ error: "Conversa não encontrada." }, { status: 404 });
  return jsonResponse({ ok: true, ...d });
}

// Mensagem escrita por uma pessoa na tela: a IA pausa antes de a mensagem sair.
async function crmIaEnviar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const at = await crmIaAtendimento(ctx, crmIdNum(body.id));
  if (!at) return jsonResponse({ error: "Conversa não encontrada." }, { status: 404 });
  const texto = crmTexto(body.texto, 4000);
  if (!texto) return jsonResponse({ error: "Escreva a mensagem." }, { status: 400 });
  const cfg = await crmIaConfig(ctx.supabase);
  if (cfg.wa_status !== "conectado") return jsonResponse({ error: "O número da IA não está conectado." }, { status: 409 });
  const jid = at.jid || await crmWaJidDoLead(cfg.instancia, at.telefone);
  if (!jid) return jsonResponse({ error: "Esse telefone não tem WhatsApp." }, { status: 400 });
  const { error: ep } = await ctx.supabase.rpc("crm_ia_pausar", { p_atend: at.id, p_motivo: ctx.usuario.nome + " respondeu", p_usuario: ctx.eu });
  if (ep) throw ep;
  // Gravada antes de sair, para o aviso do WhatsApp não virar uma segunda mensagem.
  const { data: pend, error } = await ctx.supabase.from("crm_ia_mensagens")
    .insert({ atendimento_id: at.id, wa_id: "pend:" + crypto.randomUUID(), autor: "equipe", usuario_id: ctx.eu, texto, status: "pendente" }).select("id").single();
  if (error) throw error;
  const r = await crmWaApi("/message/sendText/" + encodeURIComponent(cfg.instancia), { method: "POST", body: { number: String(jid).split("@")[0], text: texto } }).catch(() => null);
  const waId = r?.ok ? r.data?.key?.id : null;
  if (!waId) {
    await ctx.supabase.from("crm_ia_mensagens").update({ status: "erro" }).eq("id", pend.id).like("wa_id", "pend:%");
    throw new Error("O WhatsApp não enviou a mensagem. Confira se o número da IA está conectado.");
  }
  await ctx.supabase.from("crm_ia_mensagens").update({ wa_id: cfg.instancia + ":" + waId }).eq("id", pend.id);
  await ctx.supabase.from("crm_ia_mensagens").update({ status: "enviada" }).eq("id", pend.id).eq("status", "pendente");
  await ctx.supabase.from("crm_ia_atendimentos").update({ jid, ultima_msg_em: new Date().toISOString(), ultima_msg_autor: "equipe", ultima_msg_texto: texto.slice(0, 160) }).eq("id", at.id);
  return jsonResponse({ ok: true, ...(await crmIaConversaDados(ctx, at.id)) });
}

async function crmIaDevolver(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const at = await crmIaAtendimento(ctx, crmIdNum(body.id));
  if (!at) return jsonResponse({ error: "Conversa não encontrada." }, { status: 404 });
  if (at.pausada) {
    // Se a última palavra foi do lead, a IA responde em até um minuto.
    const agora = new Date().toISOString();
    const { error } = await ctx.supabase.from("crm_ia_atendimentos").update({ pausada: false, pausada_em: null, pausa_motivo: null, erros: 0, responder_em: at.ultima_msg_autor === "lead" ? agora : null }).eq("id", at.id);
    if (error) throw error;
    const { error: ee } = await ctx.supabase.from("crm_ia_eventos").insert({ atendimento_id: at.id, usuario_id: ctx.eu, texto: "Conversa devolvida para a IA" });
    if (ee) throw ee;
  }
  return jsonResponse({ ok: true, ...(await crmIaConversaDados(ctx, at.id)) });
}

// Coloca um lead na fila para a IA chamar (enquanto o formulário da Meta não está ligado, e para testes).
async function crmIaNovoLead(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const telefone = crmSoDigitos(body.telefone);
  if (telefone.length < 10 || telefone.length > 13) return jsonResponse({ error: "Informe o telefone com DDD." }, { status: 400 });
  const { data, error } = await ctx.supabase.rpc("crm_ia_abrir", { p_telefone: telefone, p_origem: "formulario", p: { nome: crmTexto(body.nome, 120), campanha: crmTexto(body.campanha, 120), teste: body.teste === true } });
  if (error) throw error;
  return jsonResponse({ ok: true, ...(data as Record<string, unknown>) });
}

// Apaga a conversa do Zelony (não do WhatsApp). O lead no CRM só sai junto se era de teste.
async function crmIaApagar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const at = await crmIaAtendimento(ctx, crmIdNum(body.id));
  if (!at) return jsonResponse({ error: "Conversa não encontrada." }, { status: 404 });
  const { error } = await ctx.supabase.from("crm_ia_atendimentos").delete().eq("id", at.id);
  if (error) throw error;
  if (at.teste && at.lead_id) {
    const { error: el } = await ctx.supabase.from("crm_leads").delete().eq("id", at.lead_id).eq("teste", true);
    if (el) throw el;
  }
  return jsonResponse({ ok: true });
}

const CRM_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

// [campo, como chamar na mensagem de erro, tamanho máximo, pode ficar vazio]
const CRM_IA_TEXTOS: Array<[string, string, number, boolean]> = [
  ["personalidade", "como ela é e como fala", 2000, false], ["objetivo", "o objetivo da conversa", 2000, false], ["roteiro", "o roteiro e as regras", 10000, true],
  ["pode_prometer", "o que ela pode prometer", 1000, true], ["nao_pode", "o que ela não pode", 1000, true], ["conhecimento", "o que ela sabe da Zelony", 4000, true],
  ["pergunta_renda", "a pergunta da renda", 300, false], ["pergunta_regiao", "a pergunta da região", 300, false], ["pergunta_tipo", "a pergunta de casa ou apartamento", 300, false], ["pergunta_nome", "a pergunta do nome", 300, false],
  ["retomada_renda", "a retomada da renda", 500, false], ["retomada_regiao", "a retomada da região", 500, false], ["retomada_tipo", "a retomada de casa ou apartamento", 500, false], ["retomada_nome", "a retomada do nome", 500, false],
  ["primeira_mensagem", "a primeira mensagem", 1000, false], ["mensagem_retorno", "a mensagem de nova tentativa", 1000, false],
  ["mensagem_qualificado", "a mensagem de quem foi qualificado", 1000, false], ["mensagem_fora_horario", "a mensagem de quem foi qualificado fora do horário", 1000, false], ["mensagem_fora_regiao", "a mensagem de quem quer comprar fora da região", 1000, false], ["mensagem_desqualificado", "a mensagem de quem não se encaixou", 1000, false],
];

// Confere os ajustes que vieram da tela. Usada para salvar e para o chat de teste.
function crmIaConfigCampos(body: Record<string, unknown>): { erro: string } | { campos: Record<string, any> } {
  const campos: Record<string, any> = {};
  for (const [k, rotulo, max, vazio] of CRM_IA_TEXTOS) {
    if (!(k in body)) continue;
    const v = String(body[k] ?? "").trim().slice(0, max);
    if (!v && !vazio) return { erro: "Preencha " + rotulo + "." };
    campos[k] = v;
  }
  if ("duvidas" in body) {
    const lista = (Array.isArray(body.duvidas) ? body.duvidas : []).slice(0, 40)
      .map((d: any) => ({ p: String(d?.p ?? "").trim().slice(0, 200), r: String(d?.r ?? "").trim().slice(0, 1000) })).filter((d) => d.p || d.r);
    if (lista.some((d) => !d.p || !d.r)) return { erro: "Complete a pergunta e a resposta de cada dúvida." };
    campos.duvidas = lista;
  }
  if ("hora_ini" in body || "hora_fim" in body) {
    const i = String(body.hora_ini || "").slice(0, 5), f = String(body.hora_fim || "").slice(0, 5);
    if (!CRM_HORA.test(i) || !CRM_HORA.test(f) || i >= f) return { erro: "Confira o horário: o fim precisa ser depois do início." };
    campos.hora_ini = i; campos.hora_fim = f;
  }
  for (const [k, min, max, rotulo] of [["tentativas", 1, 5, "As tentativas"], ["por_hora", 1, 60, "O ritmo"], ["retomar_min", 30, 1440, "O tempo da retomada, em minutos,"]] as Array<[string, number, number, string]>) {
    if (!(k in body)) continue;
    const n = Number(body[k]);
    if (!Number.isInteger(n) || n < min || n > max) return { erro: `${rotulo} vai de ${min} a ${max}.` };
    campos[k] = n;
  }
  if ("modelo" in body) {
    if (!CRM_IA_MODELOS.includes(String(body.modelo))) return { erro: "Modelo inválido." };
    campos.modelo = body.modelo;
  }
  if ("esforco" in body) {
    if (!["low", "medium", "high"].includes(String(body.esforco))) return { erro: "Esforço inválido." };
    campos.esforco = body.esforco;
  }
  for (const k of ["pausar_pedido", "retomar", "retomar_adaptar", "varias_mensagens"]) if (typeof body[k] === "boolean") campos[k] = body[k];
  return { campos };
}

async function crmIaConfigSalvar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const erro = (m: string) => jsonResponse({ error: m }, { status: 400 });
  const r = crmIaConfigCampos(body);
  if ("erro" in r) return erro(r.erro);
  const atual = await crmIaConfig(ctx.supabase);
  const novo: Record<string, unknown> = { ...r.campos, atualizado_em: new Date().toISOString() };
  // Guarda como estava, só quando algum ajuste mudou de verdade.
  const igual = (k: string) => k.startsWith("hora_") ? String(atual[k]).slice(0, 5) === r.campos[k]
    : k === "duvidas" ? JSON.stringify((atual[k] || []).map((d: any) => [d.p, d.r])) === JSON.stringify(r.campos[k].map((d: any) => [d.p, d.r])) : atual[k] === r.campos[k];
  const chaves = Object.keys(r.campos);
  if (chaves.some((k) => !igual(k))) novo.anterior = Object.fromEntries(chaves.map((k) => [k, atual[k]]));
  if (typeof body.ativa === "boolean") {
    if (body.ativa) {
      const falta = crmIaFalta(atual);
      if (falta.includes("whatsapp")) return erro("Conecte o número da IA antes de ligar.");
      if (falta.includes("chave")) return erro("Falta a chave da IA (ANTHROPIC_API_KEY) no Supabase.");
    }
    novo.ativa = body.ativa;
  }
  const { error } = await ctx.supabase.from("crm_ia_config").update(novo).eq("id", 1);
  if (error) throw error;
  return jsonResponse({ ok: true, config: await crmIaConfig(ctx.supabase) });
}

// Chat "Testar a IA": conversa com os textos que estão na tela, sem salvar.
// Quem fala com a IA é a crm-ia-atendimento, para o teste ser igual ao real.
async function crmIaTestar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const erro = (m: string, status = 400) => jsonResponse({ error: m }, { status });
  const r = crmIaConfigCampos((body.config || {}) as Record<string, unknown>);
  if ("erro" in r) return erro(r.erro);
  const mensagens = (Array.isArray(body.mensagens) ? body.mensagens : []).slice(-60)
    .map((m: any) => ({ autor: m?.autor === "lead" ? "lead" : "ia", tipo: "texto", texto: String(m?.texto ?? "").trim().slice(0, 2000) })).filter((m) => m.texto);
  if (mensagens.at(-1)?.autor !== "lead") return erro("Escreva a mensagem.");
  if (!Deno.env.get("ANTHROPIC_API_KEY")) return erro("Falta a chave da IA (ANTHROPIC_API_KEY) no Supabase.");
  const d = (body.dados || {}) as Record<string, unknown>, renda = Number(d.renda);
  const dados = {
    nome: crmTexto(d.nome, 120), renda: d.renda !== null && d.renda !== undefined && Number.isFinite(renda) && renda >= 0 ? renda : null,
    regiao: ["curitiba", "rm", "fora"].includes(String(d.regiao)) ? d.regiao : null,
    tipo_imovel: ["casa", "apartamento", "tanto_faz"].includes(String(d.tipo_imovel)) ? d.tipo_imovel : null, nome_situacao: ["limpo", "sujo"].includes(String(d.nome_situacao)) ? d.nome_situacao : null,
  };
  const { data: chave, error } = await ctx.supabase.from("crm_ia_config").select("tique_chave").eq("id", 1).single();
  if (error) throw error;
  const res = await fetch(Deno.env.get("SUPABASE_URL") + "/functions/v1/crm-ia-atendimento", {
    method: "POST", headers: { "Content-Type": "application/json", "x-ia-tique": chave.tique_chave },
    body: JSON.stringify({ event: "teste", config: r.campos, mensagens, dados, etapa: body.etapa }), signal: AbortSignal.timeout(130000),
  }).catch(() => null);
  const j = await res?.json().catch(() => null);
  if (!res?.ok || !j?.ok) return erro("A IA não respondeu ao teste. Tente de novo em instantes.", 502);
  return jsonResponse(j);
}

// Número da IA: uma instância própria na Evolution, separada das dos corretores.
async function crmIaWa(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const cfg = await crmIaConfig(ctx.supabase);
  const nome = encodeURIComponent(cfg.instancia);
  const gravar = async (campos: Record<string, unknown>) => {
    const { error } = await ctx.supabase.from("crm_ia_config").update({ ...campos, atualizado_em: new Date().toISOString() }).eq("id", 1);
    if (error) throw error;
  };
  if (body.fazer === "desconectar") {
    await crmWaApi("/instance/logout/" + nome, { method: "DELETE" }).catch(() => null);
    await crmWaApi("/instance/delete/" + nome, { method: "DELETE" }).catch(() => null);
    await gravar({ wa_status: "desconectado", wa_numero: null, ativa: false });
    return jsonResponse({ ok: true, status: "desconectado", numero: null, qr: null });
  }
  if (body.fazer === "conectar") {
    const webhook = await crmWaWebhookConfig(cfg.instancia, "crm-ia-atendimento");
    const criar = await crmWaApi("/instance/create", { method: "POST", body: { instanceName: cfg.instancia, integration: "WHATSAPP-BAILEYS", qrcode: true, groupsIgnore: true, alwaysOnline: false, readMessages: false, syncFullHistory: false, webhook } });
    if (!criar.ok) {
      const set = await crmWaApi("/webhook/set/" + nome, { method: "POST", body: { webhook } });
      if (!set.ok) throw new Error("Não foi possível preparar o WhatsApp (" + criar.status + "/" + set.status + ").");
    }
    await gravar({ wa_status: "conectando", wa_numero: null });
    const qr = (criar.ok ? crmWaQr(criar.data) : null) || crmWaQr((await crmWaApi("/instance/connect/" + nome)).data);
    return jsonResponse({ ok: true, status: "conectando", numero: null, qr });
  }
  const st = await crmWaApi("/instance/connectionState/" + nome);
  if (!st.ok && st.status !== 404) throw new Error("Servidor do WhatsApp não respondeu (" + st.status + ").");
  const estado = st.ok ? String(st.data?.instance?.state || st.data?.state || "") : "";
  const status = estado === "open" ? "conectado" : estado === "connecting" ? "conectando" : "desconectado";
  let numero = status === "conectado" ? cfg.wa_numero : null;
  if (status === "conectado" && !numero) {
    const f = await crmWaApi("/instance/fetchInstances?instanceName=" + nome);
    const it = Array.isArray(f.data) ? f.data[0] : null;
    numero = String(it?.ownerJid || it?.instance?.owner || "").split("@")[0].split(":")[0] || null;
  }
  if (status !== cfg.wa_status || numero !== cfg.wa_numero) await gravar({ wa_status: status, wa_numero: numero });
  const qr = body.qr === true && status === "conectando" ? crmWaQr((await crmWaApi("/instance/connect/" + nome)).data) : null;
  return jsonResponse({ ok: true, status, numero, qr });
}

async function crmRoletaSalvar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const erro = (m: string) => jsonResponse({ error: m }, { status: 400 });
  const id = crmIdNum(body.id) || null;
  const nome = crmTexto(body.nome, 60);
  if (!nome) return erro("Dê um nome para a roleta.");
  const tipo = String(body.tipo || "");
  if (!["continuo", "horarios", "periodo", "escala"].includes(tipo)) return erro("Escolha o tipo de sorteio.");
  const lista = (v: unknown) => Array.isArray(v) ? v.slice(0, 200) as any[] : [];
  const dias = [...new Set(lista(body.dias).map(Number).filter((d) => Number.isInteger(d) && d >= 1 && d <= 7))];
  const horarios = [...new Set(lista(body.horarios).map(String).filter((h) => CRM_HORA.test(h)))];
  const faixa = (p: any) => CRM_HORA.test(String(p?.ini)) && CRM_HORA.test(String(p?.fim)) && p.ini < p.fim;
  const participantes = [...new Map(lista(body.participantes).map((p) => [crmIdNum(p?.id), { id: crmIdNum(p?.id), ativo: p?.ativo !== false }])).values()].filter((p) => p.id);
  const ids = new Set(participantes.map((p) => p.id));
  if (lista(body.periodos).some((p) => !faixa(p)) || lista(body.escala).some((p) => !faixa(p))) return erro("Confira os horários: o fim precisa ser depois do início.");
  const periodos = lista(body.periodos).map((p) => ({ ini: p.ini, fim: p.fim }));
  const escala = lista(body.escala).map((p) => ({ dia: Number(p.dia), ini: p.ini, fim: p.fim, participantes: [...new Set(lista(p.participantes).map(crmIdNum))].filter((x) => ids.has(x)) }))
    .filter((p) => Number.isInteger(p.dia) && p.dia >= 1 && p.dia <= 7);
  if (tipo !== "escala" && !dias.length) return erro("Escolha pelo menos um dia da semana.");
  if (tipo === "horarios" && !horarios.length) return erro("Insira pelo menos um horário.");
  if (tipo === "periodo" && !periodos.length) return erro("Insira pelo menos um período.");
  if (tipo === "escala" && !escala.some((p) => p.participantes.length)) return erro("Monte a escala com pelo menos um período e um participante.");
  if (ids.size) {
    const { data, error } = await ctx.supabase.from("usuarios").select("id").in("id", [...ids]);
    if (error) throw error;
    if ((data || []).length !== ids.size) return erro("Um dos participantes não existe mais. Atualize a tela.");
  }
  const { data, error } = await ctx.supabase.rpc("crm_roleta_salvar", { p_id: id, p: { nome, tipo, dias, horarios, periodos, escala, participantes, padrao: body.padrao === true, ...(typeof body.ativa === "boolean" ? { ativa: body.ativa } : {}) } });
  if (error) throw error;
  await crmRoletaDistribuir(ctx);
  return jsonResponse({ ok: true, id: data });
}

async function crmRoletaDistribuir(ctx: CrmCtx) {
  const { error } = await ctx.supabase.rpc("crm_roleta_distribuir", {});
  if (error) throw error;
}

async function crmRoletaAtivar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const { data, error } = await ctx.supabase.from("crm_roletas").update({ ativa: body.ativa === true, atualizado_em: new Date().toISOString() }).eq("id", crmIdNum(body.id)).select("id");
  if (error) throw error;
  if (!data?.length) return jsonResponse({ error: "Roleta não encontrada." }, { status: 404 });
  if (body.ativa === true) await crmRoletaDistribuir(ctx);
  return jsonResponse({ ok: true });
}

async function crmRoletaApagar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmEntradasAuth(req);
  if ("response" in ctx) return ctx.response;
  const { data, error } = await ctx.supabase.from("crm_roletas").delete().eq("id", crmIdNum(body.id)).eq("padrao", false).select("id");
  if (error) throw error;
  if (!data?.length) return jsonResponse({ error: "A roleta padrão não pode ser apagada. Torne outra a padrão antes." }, { status: 400 });
  return jsonResponse({ ok: true });
}

async function crmConfigSalvar(req: Request, body: Record<string, unknown>) {
  const ctx = await crmAuth(req);
  if ("response" in ctx) return ctx.response;
  if (!ctx.config) return jsonResponse({ error: "Só Dono e Diretor alteram a configuração." }, { status: 403 });
  const sb = ctx.supabase;
  const lista = Array.isArray(body.etapas) ? body.etapas as Array<Record<string, unknown>> : [];
  if (!lista.length || lista.length > 30) return jsonResponse({ error: "Lista de etapas inválida." }, { status: 400 });
  const atuais = await crmEtapas(sb);
  const etapas = lista.map((e, i) => {
    const regra = ["sem_atualizacao", "apos_acao", "nao_expira"].includes(String(e.expira_regra)) ? String(e.expira_regra) : "sem_atualizacao";
    const min = regra === "nao_expira" ? null : Math.round(Number(e.expira_minutos));
    return {
      id: crmIdNum(e.id) || null,
      nome: normalizeText(e.nome, 60),
      cor: /^#[0-9a-fA-F]{6}$/.test(String(e.cor)) ? String(e.cor) : "#C99A2E",
      tipo: ["andamento", "ganho", "perdido"].includes(String(e.tipo)) ? String(e.tipo) : "andamento",
      ordem: i + 1,
      expira_regra: regra,
      expira_minutos: min,
      ativa: e.ativa !== false,
      ao_vencer: e.ao_vencer === "roleta" ? "roleta" : "marcar",
      ao_vencer_roleta_id: crmIdNum(e.ao_vencer_roleta_id) || null,
      ao_vencer_etapa_id: crmIdNum(e.ao_vencer_etapa_id) || null,
      ao_vencer_horario: crmHorarioAoVencer(e.ao_vencer_horario) as unknown,
    };
  });
  if (etapas.some((e) => e.ao_vencer_horario === undefined)) return jsonResponse({ error: "Confira os dias e horários da ação ao vencer (início antes do fim e ao menos um dia)." }, { status: 400 });
  const temAoVencer = atuais.some((a) => "ao_vencer" in a);
  const extras = temAoVencer ? await crmAoVencerDados(sb) : null;
  for (const e of etapas) {
    // Só etapa em andamento que expira pode mandar para a roleta.
    if (e.tipo !== "andamento" || e.expira_regra === "nao_expira") e.ao_vencer = "marcar";
    if (e.ao_vencer_roleta_id && !extras?.roletas.some((r: any) => Number(r.id) === e.ao_vencer_roleta_id)) return jsonResponse({ error: "Roleta não encontrada." }, { status: 400 });
    if (e.ao_vencer_etapa_id && !etapas.some((x) => x.id === e.ao_vencer_etapa_id && x.ativa && x.tipo === "andamento")) {
      return jsonResponse({ error: `A etapa de destino de "${e.nome}" precisa ser uma etapa ativa em andamento.` }, { status: 400 });
    }
    if (e.ao_vencer === "marcar") { e.ao_vencer_roleta_id = null; e.ao_vencer_etapa_id = null; e.ao_vencer_horario = null; }
  }
  const semAoVencer = (e: Record<string, unknown>) => {
    const { ao_vencer: _a, ao_vencer_roleta_id: _b, ao_vencer_etapa_id: _c, ao_vencer_horario: _d, ...resto } = e;
    return resto;
  };
  if (etapas.some((e) => !e.nome)) return jsonResponse({ error: "Toda etapa precisa de nome." }, { status: 400 });
  if (etapas.some((e) => e.expira_regra !== "nao_expira" && !(Number(e.expira_minutos) >= 5 && Number(e.expira_minutos) <= 525600))) {
    return jsonResponse({ error: "Tempo de expiração inválido (mínimo 5 minutos)." }, { status: 400 });
  }
  if (etapas.some((e) => e.id && !atuais.some((a) => Number(a.id) === e.id))) return jsonResponse({ error: "Etapa desconhecida." }, { status: 400 });
  const ativas = etapas.filter((e) => e.ativa);
  if (!ativas.some((e) => e.tipo === "andamento")) return jsonResponse({ error: "Deixe ao menos uma etapa em andamento ativa." }, { status: 400 });
  if (ativas.filter((e) => e.tipo === "ganho").length !== 1) return jsonResponse({ error: "Deixe exatamente uma etapa ativa do tipo Ganho (venda)." }, { status: 400 });
  if (ativas.filter((e) => e.tipo === "perdido").length !== 1) return jsonResponse({ error: "Deixe exatamente uma etapa ativa do tipo Perdido." }, { status: 400 });
  // Etapa que sai do funil (desativada) com leads: precisa dizer para onde vão.
  const mover = (body.mover || {}) as Record<string, unknown>;
  for (const e of etapas.filter((x) => x.id && !x.ativa)) {
    const antes = atuais.find((a) => Number(a.id) === e.id);
    if (!antes?.ativa) continue;
    const { count, error } = await sb.from("crm_leads").select("id", { count: "exact", head: true }).eq("etapa_id", e.id);
    if (error) throw error;
    if (!count) continue;
    const destinoId = crmIdNum(mover[String(e.id)]);
    const destino = etapas.find((x) => x.id === destinoId && x.ativa);
    if (!destino) return jsonResponse({ error: `A etapa "${e.nome}" tem ${count} lead(s). Escolha para qual etapa eles vão.`, precisa_mover: e.id, leads: count }, { status: 400 });
  }
  const agora = new Date().toISOString();
  for (const e of etapas) {
    const { id, ...todos } = e;
    const campos = temAoVencer ? todos : semAoVencer(todos);
    if (id) {
      const { error } = await sb.from("crm_etapas").update({ ...campos, atualizado_em: agora }).eq("id", id);
      if (error) throw error;
    } else {
      const { error } = await sb.from("crm_etapas").insert(campos);
      if (error) throw error;
    }
  }
  for (const [de, para] of Object.entries(mover)) {
    const a = crmIdNum(de), b = crmIdNum(para);
    const e = etapas.find((x) => x.id === a);
    if (!a || !b || !e || e.ativa) continue;
    const { error } = await sb.from("crm_leads").update({ etapa_id: b, etapa_desde: agora, atualizado_em: agora }).eq("etapa_id", a);
    if (error) throw error;
  }
  // Motivos de perda.
  const motivos = Array.isArray(body.motivos) ? (body.motivos as Array<Record<string, unknown>>).slice(0, 60) : null;
  if (motivos) {
    const { data: ma, error: em } = await sb.from("crm_motivos_perda").select("id");
    if (em) throw em;
    const existentes = new Set((ma || []).map((m) => Number(m.id)));
    const mantidos = new Set<number>();
    let ordem = 0;
    for (const m of motivos) {
      const nome = normalizeText(m.nome, 80);
      if (!nome) continue;
      ordem++;
      const id = crmIdNum(m.id);
      if (id && existentes.has(id)) {
        mantidos.add(id);
        const { error } = await sb.from("crm_motivos_perda").update({ nome, ordem, ativo: true }).eq("id", id);
        if (error) throw error;
      } else {
        const { error } = await sb.from("crm_motivos_perda").insert({ nome, ordem, ativo: true });
        if (error) throw error;
      }
    }
    // Removidos viram inativos (leads antigos continuam com o motivo).
    const sair = [...existentes].filter((id) => !mantidos.has(id));
    if (sair.length) {
      const { error } = await sb.from("crm_motivos_perda").update({ ativo: false }).in("id", sair);
      if (error) throw error;
    }
  }
  // Regras gerais do "ao vencer".
  const rg = body.ao_vencer_regras as Record<string, unknown> | undefined;
  if (rg && typeof rg === "object" && extras) {
    const voltas = Math.round(Number(rg.max_voltas));
    if (!(voltas >= 0 && voltas <= 20)) return jsonResponse({ error: "Número de voltas inválido (0 a 20)." }, { status: 400 });
    const motivo = crmIdNum(rg.motivo_id) || null;
    if (motivo) {
      const { data: m, error: emv } = await sb.from("crm_motivos_perda").select("id").eq("id", motivo).eq("ativo", true).maybeSingle();
      if (emv) throw emv;
      if (!m) return jsonResponse({ error: "Motivo de descarte inválido." }, { status: 400 });
    }
    const { error } = await sb.from("crm_ao_vencer_config").upsert({
      id: 1, excluir_dono: rg.excluir_dono !== false, max_voltas: voltas,
      apos_limite: rg.apos_limite === "manter" ? "manter" : "descartar", motivo_id: motivo, atualizado_em: agora,
    });
    if (error) throw error;
  }
  return jsonResponse({ ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, { status: 405 });
  }

  try {
    const body = await req.json();
    const action = String(body?.action || "").trim().toLowerCase();

    if (action === "crm_acesso") {
      return await crmAcesso(req);
    }

    if (action === "crm_ia_carregar") {
      return await crmIaCarregar(req, body);
    }

    if (action === "crm_ia_conversa") {
      return await crmIaConversa(req, body);
    }

    if (action === "crm_ia_enviar") {
      return await crmIaEnviar(req, body);
    }

    if (action === "crm_ia_devolver") {
      return await crmIaDevolver(req, body);
    }

    if (action === "crm_ia_novo_lead") {
      return await crmIaNovoLead(req, body);
    }

    if (action === "crm_ia_apagar") {
      return await crmIaApagar(req, body);
    }

    if (action === "crm_ia_config_salvar") {
      return await crmIaConfigSalvar(req, body);
    }

    if (action === "crm_ia_testar") {
      return await crmIaTestar(req, body);
    }

    if (action === "crm_ia_wa") {
      return await crmIaWa(req, body);
    }

    if (action === "crm_roleta_salvar") {
      return await crmRoletaSalvar(req, body);
    }

    if (action === "crm_roleta_ativar") {
      return await crmRoletaAtivar(req, body);
    }

    if (action === "crm_roleta_apagar") {
      return await crmRoletaApagar(req, body);
    }

    if (action === "crm_carregar") {
      return await crmCarregar(req);
    }

    if (action === "crm_buscar") {
      return await crmBuscar(req, body);
    }

    if (action === "crm_descartados") {
      return await crmDescartados(req, body);
    }

    if (action === "crm_historico") {
      return await crmHistorico(req, body);
    }

    if (action === "crm_salvar_lead") {
      return await crmSalvarLead(req, body);
    }

    if (action === "crm_mover_lead") {
      return await crmMoverLead(req, body);
    }

    if (action === "crm_acao") {
      return await crmAcao(req, body);
    }

    if (action === "crm_nota") {
      return await crmNota(req, body);
    }

    if (action === "crm_transferir") {
      return await crmTransferir(req, body);
    }

    if (action === "crm_wa_status") {
      return await crmWaStatus(req, body);
    }

    if (action === "crm_wa_conectar") {
      return await crmWaConectar(req);
    }

    if (action === "crm_wa_desconectar") {
      return await crmWaDesconectar(req);
    }

    if (action === "crm_wa_mensagens") {
      return await crmWaMensagens(req, body);
    }

    if (action === "crm_wa_enviar") {
      return await crmWaEnviar(req, body);
    }

    if (action === "crm_wa_importar") {
      return await crmWaImportar(req, body);
    }

    if (action === "crm_wa_conversas") {
      return await crmWaConversas(req);
    }

    if (action === "crm_qualificar") {
      return await crmQualificar(req, body);
    }

    if (action === "crm_regra_salvar") {
      return await crmRegraSalvar(req, body);
    }

    if (action === "crm_meta_painel") {
      return await crmMetaPainel(req, body);
    }

    if (action === "crm_meta_campanha") {
      return await crmMetaCampanha(req, body);
    }

    if (action === "crm_entradas_carregar") {
      return await crmEntradasCarregar(req);
    }

    if (action === "crm_entrada_salvar") {
      return await crmEntradaSalvar(req, body);
    }

    if (action === "crm_entrada_chave") {
      return await crmEntradaChave(req, body);
    }

    if (action === "crm_entrada_testar") {
      return await crmEntradaTestar(req, body);
    }

    if (action === "crm_entrada_apagar_testes") {
      return await crmEntradaApagarTestes(req);
    }

    if (action === "crm_config_salvar") {
      return await crmConfigSalvar(req, body);
    }

    if (action === "fp_acesso") {
      return await fpAcesso(req);
    }

    if (action === "fp_carregar") {
      return await fpCarregar(req);
    }

    if (action === "fp_salvar_lancamento") {
      return await fpSalvarLancamento(req, body);
    }

    if (action === "fp_baixar_lancamento") {
      return await fpBaixarLancamento(req, body);
    }

    if (action === "fp_excluir_lancamento") {
      return await fpExcluirLancamento(req, body);
    }

    if (action === "fp_salvar_recorrencia") {
      return await fpSalvarRecorrencia(req, body);
    }

    if (action === "fp_salvar_cadastro") {
      return await fpSalvarCadastro(req, body);
    }

    if (action === "fp_excluir_cadastro") {
      return await fpExcluirCadastro(req, body);
    }

    if (action === "fp_salvar_config") {
      return await fpSalvarConfig(req, body);
    }

    if (action === "fp_pluggy_sincronizar") {
      return await fpPluggyAcaoSincronizar(req);
    }

    if (action === "fp_pluggy_item") {
      return await fpPluggyAcaoItem(req, body);
    }

    if (action === "change_password") {
      return await changePassword(req, body);
    }

    if (action === "admin_reset_password") {
      return await adminResetPassword(req, body);
    }

    if (action === "update_self") {
      return await updateSelf(req, body);
    }

    if (action === "create_user_invite") {
      return await createUserInvite(req, body);
    }

    if (action === "create_user_contract") {
      return await createUserContract(req, body);
    }

    if (action === "resend_contract_notification") {
      return await resendContractNotification(req, body);
    }

    if (action === "list_pending_user_contracts") {
      return await listPendingUserContracts(req, body);
    }

    if (action === "cancel_user_contract") {
      return await cancelUserContract(req, body);
    }

    if (action === "cancelar_fila_zapi_pendente") {
      return await cancelarFilaZapiPendente(req, body);
    }

    if (action === "check_login_email") {
      return await checkLoginEmail(body);
    }

    if (action === "get_user_invite") {
      return await getUserInvite(body);
    }

    if (action === "complete_user_invite") {
      return await completeUserInvite(body);
    }

    if (action === "list_payroll") {
      return await listPayroll(req, body);
    }

    if (action === "save_payroll") {
      return await savePayroll(req, body);
    }

    if (action === "delete_payroll") {
      return await deletePayroll(req, body);
    }

    if (action === "list_ato_refunds") {
      return await listAtoRefunds(req, body);
    }

    if (action === "save_ato_refund") {
      return await saveAtoRefund(req, body);
    }

    if (action === "delete_ato_refund") {
      return await deleteAtoRefund(req, body);
    }

    if (action === "mark_ato_refunded") {
      return await markAtoRefunded(req, body);
    }

    if (action === "create_ato_receipt_upload") {
      return await createAtoReceiptUpload(req, body);
    }

    if (action === "confirm_ato_receipt_upload") {
      return await confirmAtoReceiptUpload(req, body);
    }

    if (action === "get_ato_receipt_url") {
      return await getAtoReceiptUrl(req, body);
    }

    if (action === "list_ato_account") {
      return await listAtoAccount(req, body);
    }

    if (action === "save_ato_account_entry") {
      return await saveAtoAccountEntry(req, body);
    }

    if (action === "close_ato_account_entry") {
      return await closeAtoAccountEntry(req, body);
    }

    if (action === "delete_ato_account_entry") {
      return await deleteAtoAccountEntry(req, body);
    }

    if (action === "create_ato_account_receipt_upload") {
      return await createAtoAccountReceiptUpload(req, body);
    }

    if (action === "schedule_ato_account_refund") {
      return await scheduleAtoAccountRefund(req, body);
    }

    if (action === "link_ato_account_refund") {
      return await linkAtoAccountRefund(req, body);
    }

    if (action === "add_ato_account_receipts") {
      return await addAtoAccountReceipts(req, body);
    }

    if (action === "delete_ato_account_receipt") {
      return await deleteAtoAccountReceipt(req, body);
    }

    if (action === "get_ato_account_receipt_url") {
      return await getAtoAccountReceiptUrl(req, body);
    }

    return jsonResponse({ error: "Ação inválida para o autoatendimento." }, { status: 400 });
  } catch (error) {
    console.error("usuario-self-service", error);
    return jsonResponse({
      error: normalizeErrorMessage(error),
    }, { status: 500 });
  }
});
