import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/app/lib/supabase";

const ROOT_DOMAINS = ["besmart.com.br", "www.besmart.com.br", "localhost:3000"];
const SUBDOMAIN_SUFFIX = ".besmart.com.br";

// Landing estática da Laisa (HTML próprio em /public/laisabarth). Funciona em
// dois formatos, sem depender de banco:
//  - caminho:    besmartpubli.com.br/laisabarth
//  - subdomínio: laisabarth.besmartpubli.com.br (requer DNS apontando p/ Vercel)
// Precisa vir ANTES da regra genérica de subdomínio (/lp/<slug> via Supabase).
const LAISA_HOST = "laisabarth.besmartpubli.com.br";

// Landing estática da Thaís Salerno (HTML próprio em /public/thaissalerno).
// Mesmo padrão da Laisa:
//  - caminho:    besmartpubli.com.br/thaissalerno
//  - subdomínio: thaissalerno.besmartpubli.com.br (requer DNS apontando p/ Vercel)
const THAIS_HOST = "thaissalerno.besmartpubli.com.br";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host") ?? "";

  // Acesso por caminho: /laisabarth -> serve o index.html da pasta estática.
  // (As imagens usam caminho absoluto /laisabarth/... e são servidas direto.)
  if (pathname === "/laisabarth" || pathname === "/laisabarth/") {
    return NextResponse.rewrite(new URL("/laisabarth/index.html", request.url));
  }

  // Página de vendas das Skills (Funcionário Digital).
  //  - caminho:    besmartpubli.com.br/laisabarth/skills
  //  - subdomínio: laisabarth.besmartpubli.com.br/skills
  if (pathname === "/laisabarth/skills" || pathname === "/laisabarth/skills/") {
    return NextResponse.rewrite(new URL("/laisabarth/skills.html", request.url));
  }

  // Acesso por subdomínio: a raiz do host serve a mesma landing.
  if (host === LAISA_HOST) {
    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/laisabarth/index.html", request.url));
    }
    if (pathname === "/skills" || pathname === "/skills/") {
      return NextResponse.rewrite(new URL("/laisabarth/skills.html", request.url));
    }
    return NextResponse.next();
  }

  // Acesso por caminho: /thaissalerno -> serve o index.html da pasta estática.
  if (pathname === "/thaissalerno" || pathname === "/thaissalerno/") {
    return NextResponse.rewrite(new URL("/thaissalerno/index.html", request.url));
  }

  // Acesso por subdomínio: a raiz do host serve a mesma landing.
  if (host === THAIS_HOST) {
    if (pathname === "/") {
      return NextResponse.rewrite(new URL("/thaissalerno/index.html", request.url));
    }
    return NextResponse.next();
  }

  if (pathname.startsWith("/admin/login")) return NextResponse.next();

  if (pathname.startsWith("/admin")) {
    const session = request.cookies.get("admin_session");
    if (!session || session.value !== "authenticated") {
      return NextResponse.redirect(new URL("/admin/login", request.url));
    }
    return NextResponse.next();
  }

  // Roteamento das Landing Pages por host — só entra aqui em domínios que não
  // são o site principal (evita custo de consulta ao banco no tráfego normal).
  const isRootDomain = ROOT_DOMAINS.includes(host) || host.endsWith(".vercel.app");
  if (!isRootDomain) {
    if (host.endsWith(SUBDOMAIN_SUFFIX)) {
      const subdomain = host.slice(0, -SUBDOMAIN_SUFFIX.length);
      if (subdomain && subdomain !== "www") {
        return NextResponse.rewrite(new URL(`/lp/${subdomain}${pathname}`, request.url));
      }
    } else {
      const { data } = await supabase
        .from("landing_pages")
        .select("slug")
        .eq("dominio_customizado", host)
        .maybeSingle();
      if (data) {
        return NextResponse.rewrite(new URL(`/lp/${data.slug}${pathname}`, request.url));
      }
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|sitemap.xml|robots.txt).*)"],
};
