import { NextRequest, NextResponse } from "next/server";
import { searchCollections } from "@/lib/tmdb";

export async function GET(request: NextRequest) {
    const query = request.nextUrl.searchParams.get("q") ?? "";
    if (!query.trim()) {
        return NextResponse.json({ results: [] });
    }

    try {
        const results = await searchCollections(query);
        return NextResponse.json(
            { results },
            {
                headers: {
                    "Cache-Control": "public, max-age=300, stale-while-revalidate=1800"
                }
            }
        );
    } catch (error) {
        console.error("TMDB collection search error:", error);
        return NextResponse.json(
            { error: "Falha ao buscar coleções no TMDB" },
            { status: 500 }
        );
    }
}
