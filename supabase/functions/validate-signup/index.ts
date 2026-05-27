import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { email } = await req.json();
    if (!email || typeof email !== "string") {
      return new Response(
        JSON.stringify({ allowed: false, message: "Email inválido." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Primeiro usuário sempre passa
    const { count } = await supabase
      .from("profiles")
      .select("*", { count: "exact", head: true });
    if ((count ?? 0) === 0) {
      return new Response(JSON.stringify({ allowed: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: cfg } = await supabase
      .from("project_config")
      .select("key,value")
      .in("key", ["restrict_signup_by_domain", "allowed_email_domains"]);

    const map = new Map((cfg ?? []).map((r: any) => [r.key, r.value]));
    const restrict = map.get("restrict_signup_by_domain") === "true";
    if (!restrict) {
      return new Response(JSON.stringify({ allowed: true }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const domains = (map.get("allowed_email_domains") ?? "")
      .split(",")
      .map((d: string) => d.trim().toLowerCase())
      .filter(Boolean);

    const emailDomain = email.toLowerCase().split("@")[1] ?? "";
    const allowed = domains.some(
      (d: string) => emailDomain === d || emailDomain.endsWith(`.${d}`),
    );

    if (!allowed) {
      return new Response(
        JSON.stringify({
          allowed: false,
          message:
            "O domínio do seu email não é permitido para cadastro nesta plataforma.",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    return new Response(JSON.stringify({ allowed: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("validate-signup error:", err);
    return new Response(
      JSON.stringify({ allowed: false, message: "Erro ao validar cadastro." }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
