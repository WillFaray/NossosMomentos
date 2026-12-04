import { NextRequest, NextResponse } from "next/server";
import { getCollectionDetails } from "@/lib/tmdb";

const TMDB_ID_PATTERN = /^\d{1,16}$/;

export async function GET(
    _request: NextRequest,
    { params }: { params: { id: string } }
) {
    if (!TMDB_ID_PATTERN.test(params.id)) {
        return NextResponse.json({ error: "ID de coleção inválido" }, { status: 400 });
    }

    try {
        const collection = await getCollectionDetails(params.id);
        return NextResponse.json(
            { collection },
            {
                headers: {
                    "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400"
                }
            }
        );
    } catch (error) {
        console.error("TMDB collection detail error:", error);
        return NextResponse.json(
            { error: "Falha ao carregar coleção do TMDB" },
            { status: 500 }
        );
    }
}
