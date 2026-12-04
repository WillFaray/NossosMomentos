import { NextResponse } from "next/server";
import { hasFlag } from "country-flag-icons";
import * as FlagStrings from "country-flag-icons/string/3x2";

const FLAG_SVG_MAP = FlagStrings as unknown as Record<string, string | undefined>;
const FLAG_CODE_PATTERN = /^[A-Z]{2}(?:-[A-Z0-9]{2,3})?$/;

export async function GET(
    _request: Request,
    { params }: { params: { code: string } }
) {
    const upper = (params.code ?? "").trim().toUpperCase();
    if (!FLAG_CODE_PATTERN.test(upper) || !hasFlag(upper)) {
        return new NextResponse("Not Found", { status: 404 });
    }

    const flagKey = upper.replace(/-/g, "_");
    const svg = FLAG_SVG_MAP[flagKey];
    if (typeof svg !== "string" || !svg.startsWith("<svg")) {
        return new NextResponse("Not Found", { status: 404 });
    }

    return new NextResponse(svg, {
        status: 200,
        headers: {
            "Content-Type": "image/svg+xml; charset=utf-8",
            "Cache-Control": "public, max-age=31536000, immutable",
            "X-Content-Type-Options": "nosniff"
        }
    });
}
