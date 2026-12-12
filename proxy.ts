import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/app/lib/supabase";

const ROOT_DOMAINS = ["besmart.com.br", "www.besmart.com.br", "localhost:3000"];
const SUBDOMAIN_SUFFIX = ".besmart.com.br";

// Landing pages estáticas (HTML próprio em /public), servidas por subdomínio.
// Mapeia o host -> pasta dentro de /public. Precisa vir ANTES da regra
// genérica de subdomínio (que roteia para /lp/<slug> via Supabase).
const STATIC_LP_HOSTS: Record<string, string> = {
  "laisabarth.besmart.com.br": "/laisabarth",
};

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host") ?? "";

  const staticLpDir = STATIC_LP_HOSTS[host];
  if (staticLpDir) {
    // "/" serve o index.html da landing; os assets (imagens) já moram em
    // /public/<dir>/... e são entregues direto, então deixa passar.
    if (pathname === "/") {
      return NextResponse.rewrite(new URL(`${staticLpDir}/index.html`, request.url));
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
