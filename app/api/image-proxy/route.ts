import { NextRequest, NextResponse } from "next/server";

const ALLOWED_IMAGE_HOSTS = new Set([
    "image.tmdb.org",
    "cdn.discordapp.com",
    "media.discordapp.net",
    "i.pravatar.cc",
    "ui-avatars.com"
]);

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export async function GET(request: NextRequest) {
    const rawUrl = request.nextUrl.searchParams.get("url");
    if (!rawUrl) {
        return NextResponse.json({ error: "Parâmetro url obrigatório" }, { status: 400 });
    }

    let parsed: URL;
    try {
        parsed = new URL(rawUrl);
    } catch {
        return NextResponse.json({ error: "URL inválida" }, { status: 400 });
    }

    if (parsed.protocol !== "https:" || !ALLOWED_IMAGE_HOSTS.has(parsed.hostname)) {
        return NextResponse.json({ error: "Domínio não permitido" }, { status: 403 });
    }

    try {
        const upstream = await fetch(parsed.toString(), {
            redirect: "error",
            next: { revalidate: 86400 }
        });

        if (!upstream.ok) {
            return NextResponse.json({ error: "Falha ao carregar imagem" }, { status: 502 });
        }

        const contentType = upstream.headers.get("content-type") || "";
        if (!contentType.toLowerCase().startsWith("image/")) {
            return NextResponse.json({ error: "Conteúdo não é imagem" }, { status: 415 });
        }

        const buffer = await upstream.arrayBuffer();
        if (buffer.byteLength > MAX_IMAGE_BYTES) {
            return NextResponse.json({ error: "Imagem excede tamanho máximo" }, { status: 413 });
        }

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                "Content-Type": contentType,
                "Cache-Control": "public, max-age=86400, immutable"
            }
        });
    } catch (error) {
        console.error("Image proxy error:", error);
        return NextResponse.json({ error: "Erro ao obter imagem" }, { status: 502 });
    }
}
