import { NextRequest, NextResponse } from "next/server";
import { getTrailerVideo, getWatchProvidersBr } from "@/lib/tmdb";
import type { MediaType } from "@/types";

const TMDB_ID_PATTERN = /^\d{1,16}$/;

export async function GET(
    _request: NextRequest,
    { params }: { params: { type: string; id: string } }
) {
    if (params.type !== "movie" && params.type !== "tv") {
        return NextResponse.json({ error: "Tipo de mídia inválido" }, { status: 400 });
    }
    if (!TMDB_ID_PATTERN.test(params.id)) {
        return NextResponse.json({ error: "ID inválido" }, { status: 400 });
    }

    const mediaType: MediaType = params.type;

    try {
        const [providers, trailer] = await Promise.all([
            getWatchProvidersBr(params.id, mediaType).catch(() => []),
            getTrailerVideo(params.id, mediaType).catch(() => null)
        ]);

        return NextResponse.json(
            { providers, trailer },
            {
                headers: {
                    "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400"
                }
            }
        );
    } catch (error) {
        console.error("TMDB extras error:", error);
        return NextResponse.json(
            { providers: [], trailer: null },
            { status: 200 }
        );
    }
}
