"use client";

import type { HistoryEntry, User } from "@/types";
import {
    getAffinityPersona,
    getCozyTimeNote,
    getWarmPeriodHeadline,
    getWarmPodiumHeading,
    type WrappedStats
} from "./wrapped";
import { formatDate, getInitials, getPosterUrl } from "./utils";

export type WrappedCardThemeId = "cinema" | "sofa" | "ingresso";

export interface WrappedCardThemeConfig {
    id: WrappedCardThemeId;
    label: string;
    swatch: [string, string];
    isLight: boolean;
    bgBase: string;
    bgGlowA: string;
    bgGlowB: string;
    frameStroke: string;
    textPrimary: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
    accentSoft: string;
    accentText: string;
    heartColor: string;
    ticketBg: string;
    ticketBorder: string;
    ticketDivider: string;
    posterPlaceholder: string;
    badgeDarkBg: string;
    badgeDarkText: string;
}

export const WRAPPED_CARD_THEMES: Record<WrappedCardThemeId, WrappedCardThemeConfig> = {
    cinema: {
        id: "cinema",
        label: "Cinema Clássico",
        swatch: ["#1B1317", "#E5B168"],
        isLight: false,
        bgBase: "#150F13",
        bgGlowA: "rgba(229, 177, 104, 0.24)",
        bgGlowB: "rgba(159, 64, 86, 0.22)",
        frameStroke: "rgba(243, 211, 156, 0.26)",
        textPrimary: "#FFF7EC",
        textSecondary: "#DFCFC2",
        textMuted: "#A59288",
        accent: "#EAB668",
        accentSoft: "rgba(234, 182, 104, 0.16)",
        accentText: "#F7D49A",
        heartColor: "#E87D8C",
        ticketBg: "rgba(255, 245, 232, 0.06)",
        ticketBorder: "rgba(243, 211, 156, 0.24)",
        ticketDivider: "rgba(243, 211, 156, 0.18)",
        posterPlaceholder: "#251A20",
        badgeDarkBg: "rgba(21, 15, 19, 0.86)",
        badgeDarkText: "#FFF7EC"
    },
    sofa: {
        id: "sofa",
        label: "Noite de Sofá",
        swatch: ["#21131D", "#F097A3"],
        isLight: false,
        bgBase: "#1B1119",
        bgGlowA: "rgba(236, 128, 150, 0.26)",
        bgGlowB: "rgba(234, 177, 108, 0.18)",
        frameStroke: "rgba(245, 188, 198, 0.26)",
        textPrimary: "#FFF6F8",
        textSecondary: "#E3CAD1",
        textMuted: "#AE8E98",
        accent: "#F29CA8",
        accentSoft: "rgba(242, 156, 168, 0.16)",
        accentText: "#FBC5CD",
        heartColor: "#F28B99",
        ticketBg: "rgba(255, 240, 244, 0.06)",
        ticketBorder: "rgba(245, 188, 198, 0.24)",
        ticketDivider: "rgba(245, 188, 198, 0.18)",
        posterPlaceholder: "#2C1B28",
        badgeDarkBg: "rgba(27, 17, 25, 0.86)",
        badgeDarkText: "#FFF6F8"
    },
    ingresso: {
        id: "ingresso",
        label: "Ingresso Creme",
        swatch: ["#F6EFE2", "#B56A2C"],
        isLight: true,
        bgBase: "#F7F0E3",
        bgGlowA: "rgba(229, 174, 107, 0.22)",
        bgGlowB: "rgba(216, 125, 134, 0.16)",
        frameStroke: "rgba(150, 104, 62, 0.28)",
        textPrimary: "#241917",
        textSecondary: "#5A4741",
        textMuted: "#8C776E",
        accent: "#B4682A",
        accentSoft: "rgba(180, 104, 42, 0.12)",
        accentText: "#93501B",
        heartColor: "#C85A6B",
        ticketBg: "rgba(255, 252, 246, 0.82)",
        ticketBorder: "rgba(150, 104, 62, 0.28)",
        ticketDivider: "rgba(150, 104, 62, 0.22)",
        posterPlaceholder: "#E9DEC9",
        badgeDarkBg: "rgba(36, 25, 23, 0.88)",
        badgeDarkText: "#FFF8EE"
    }
};

async function resolveFonts(): Promise<{ serif: string; sans: string }> {
    if (typeof document === "undefined") {
        return { serif: "Georgia, serif", sans: "system-ui, sans-serif" };
    }
    try {
        await document.fonts?.ready;
    } catch {
        // ignora
    }
    const rootStyle = getComputedStyle(document.documentElement);
    const serifVar = rootStyle.getPropertyValue("--font-serif").trim();
    const sansVar = rootStyle.getPropertyValue("--font-inter").trim();
    return {
        serif: serifVar ? `${serifVar}, Georgia, serif` : "Georgia, serif",
        sans: sansVar ? `${sansVar}, Inter, system-ui, sans-serif` : "Inter, system-ui, sans-serif"
    };
}

function toProxiedUrl(url: string): string {
    if (!url) return "";
    if (url.startsWith("/") || url.startsWith("data:")) return url;
    return `/api/image-proxy?url=${encodeURIComponent(url)}`;
}

async function loadImage(url: string): Promise<HTMLImageElement | null> {
    if (!url) return null;
    const proxied = toProxiedUrl(url);
    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = proxied;
    });
}

function roundRectPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
}

/**
 * Desenha o contorno de um ingresso de cinema real com recortes semicirculares nas laterais na altura `notchY`.
 */
function ticketPath(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    notchY: number,
    notchR: number
) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, notchY - notchR);
    ctx.arc(x + w, notchY, notchR, -Math.PI / 2, Math.PI / 2, true);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, notchY + notchR);
    ctx.arc(x, notchY, notchR, Math.PI / 2, -Math.PI / 2, true);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
}

function drawCoverImage(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    x: number,
    y: number,
    w: number,
    h: number,
    radius = 0
) {
    ctx.save();
    if (radius > 0) {
        roundRectPath(ctx, x, y, w, h, radius);
        ctx.clip();
    } else {
        ctx.beginPath();
        ctx.rect(x, y, w, h);
        ctx.clip();
    }
    const imgRatio = img.width / img.height;
    const boxRatio = w / h;
    let drawW = w;
    let drawH = h;
    let offsetX = x;
    let offsetY = y;
    if (imgRatio > boxRatio) {
        drawW = h * imgRatio;
        offsetX = x - (drawW - w) / 2;
    } else {
        drawH = w / imgRatio;
        offsetY = y - (drawH - h) / 2;
    }
    ctx.drawImage(img, offsetX, offsetY, drawW, drawH);
    ctx.restore();
}

function drawFilmGrain(ctx: CanvasRenderingContext2D, w: number, h: number, isLight: boolean) {
    const grain = document.createElement("canvas");
    grain.width = 128;
    grain.height = 128;
    const gctx = grain.getContext("2d");
    if (!gctx) return;

    const imgData = gctx.createImageData(128, 128);
    const data = imgData.data;
    // Ruído determinístico leve para textura de película/papel
    let seed = 42;
    for (let i = 0; i < data.length; i += 4) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const v = (seed >>> 24) & 255;
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = isLight ? 14 : 18;
    }
    gctx.putImageData(imgData, 0, 0);

    const pattern = ctx.createPattern(grain, "repeat");
    if (!pattern) return;
    ctx.save();
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
}

function drawWarmBackdrop(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    theme: WrappedCardThemeConfig,
    heroPoster: HTMLImageElement | null
) {
    ctx.fillStyle = theme.bgBase;
    ctx.fillRect(0, 0, w, h);

    // Pôster #1 super borrado ao fundo para dar luz orgânica de cinema
    if (heroPoster) {
        ctx.save();
        ctx.globalAlpha = theme.isLight ? 0.07 : 0.16;
        ctx.filter = "blur(46px) saturate(1.15)";
        drawCoverImage(ctx, heroPoster, -60, -60, w + 120, h + 120);
        ctx.restore();
    }

    // Luz quente de projetor (topo)
    const g1 = ctx.createRadialGradient(w * 0.5, h * 0.14, 30, w * 0.5, h * 0.14, w * 0.85);
    g1.addColorStop(0, theme.bgGlowA);
    g1.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    // Halo acolhedor inferior
    const g2 = ctx.createRadialGradient(w * 0.78, h * 0.84, 30, w * 0.78, h * 0.84, w * 0.8);
    g2.addColorStop(0, theme.bgGlowB);
    g2.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);

    // Vinheta suave nas bordas (apenas nos temas escuros)
    if (!theme.isLight) {
        const vig = ctx.createRadialGradient(w / 2, h / 2, w * 0.35, w / 2, h / 2, Math.max(w, h) * 0.78);
        vig.addColorStop(0, "rgba(0, 0, 0, 0)");
        vig.addColorStop(1, "rgba(8, 4, 7, 0.52)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, w, h);
    }

    drawFilmGrain(ctx, w, h, theme.isLight);

    // Moldura editorial fina com cantos elegantes
    ctx.save();
    roundRectPath(ctx, 32, 32, w - 64, h - 64, 36);
    ctx.strokeStyle = theme.frameStroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
}

function drawCircleAvatar(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | null,
    name: string,
    cx: number,
    cy: number,
    radius: number,
    ringColor: string,
    fallbackBg: string,
    sansFont: string
) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = fallbackBg;
    ctx.fill();
    ctx.clip();

    if (img) {
        drawCoverImage(ctx, img, cx - radius, cy - radius, radius * 2, radius * 2);
    } else {
        ctx.fillStyle = "#A86428";
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        ctx.fillStyle = "#FFF8EE";
        ctx.font = `700 ${Math.round(radius * 0.78)}px ${sansFont}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(getInitials(name), cx, cy + 2);
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.restore();
}

function drawTinyHeart(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number, color: string) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.beginPath();
    const s = size / 2;
    ctx.moveTo(0, s * 0.72);
    ctx.bezierCurveTo(-s * 1.15, 0, -s * 1.1, -s * 0.95, -s * 0.45, -s * 0.95);
    ctx.bezierCurveTo(-s * 0.1, -s * 0.95, 0, -s * 0.6, 0, -s * 0.48);
    ctx.bezierCurveTo(0, -s * 0.6, s * 0.1, -s * 0.95, s * 0.45, -s * 0.95);
    ctx.bezierCurveTo(s * 1.1, -s * 0.95, s * 1.15, 0, 0, s * 0.72);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
}

function drawCoupleAvatars(
    ctx: CanvasRenderingContext2D,
    avatar1: HTMLImageElement | null,
    avatar2: HTMLImageElement | null,
    user1: User,
    user2: User,
    cx: number,
    cy: number,
    radius: number,
    theme: WrappedCardThemeConfig,
    sansFont: string
) {
    const offset = Math.round(radius * 0.84);
    drawCircleAvatar(ctx, avatar1, user1.name, cx - offset, cy, radius, theme.bgBase, theme.posterPlaceholder, sansFont);
    drawCircleAvatar(ctx, avatar2, user2.name, cx + offset, cy, radius, theme.bgBase, theme.posterPlaceholder, sansFont);

    // Anel fino dourado ao redor de cada avatar
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx - offset, cy, radius + 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + offset, cy, radius + 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // Medalhão coraçãozinho no encontro
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy + radius * 0.78, 17, 0, Math.PI * 2);
    ctx.fillStyle = theme.bgBase;
    ctx.fill();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    drawTinyHeart(ctx, cx, cy + radius * 0.79, 17, theme.heartColor);
}

function drawEditorialBarcode(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    h: number,
    color: string
) {
    const widths = [3, 1.5, 4, 1.5, 2, 3, 1.5, 4.5, 2, 1.5, 3, 2, 4, 1.5, 2.5, 3, 1.5, 4, 2];
    ctx.save();
    ctx.fillStyle = color;
    let cursor = x;
    for (let i = 0; i < widths.length; i++) {
        ctx.fillRect(cursor, y, widths[i], h);
        cursor += widths[i] + (i % 3 === 0 ? 4 : 2.5);
    }
    ctx.restore();
}

function wrapLines(
    ctx: CanvasRenderingContext2D,
    text: string,
    maxWidth: number,
    maxLines: number
): string[] {
    const words = text.trim().split(/\s+/);
    const lines: string[] = [];
    let current = "";

    for (const word of words) {
        const test = current ? `${current} ${word}` : word;
        if (ctx.measureText(test).width <= maxWidth) {
            current = test;
        } else {
            if (current) lines.push(current);
            current = word;
            if (lines.length === maxLines - 1) break;
        }
    }
    if (current && lines.length < maxLines) {
        lines.push(current);
    }

    if (lines.length === maxLines) {
        let last = lines[maxLines - 1];
        const joined = words.join(" ");
        if (lines.join(" ").length < joined.length) {
            while (last.length > 3 && ctx.measureText(`${last}…`).width > maxWidth) {
                last = last.slice(0, -1);
            }
            lines[maxLines - 1] = `${last}…`;
        }
    }
    return lines;
}

function drawRotatedPodiumPoster(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | null,
    title: string,
    rating: number,
    rank: number,
    cx: number,
    cy: number,
    w: number,
    h: number,
    angleRad: number,
    theme: WrappedCardThemeConfig,
    sansFont: string
) {
    const isFirst = rank === 1;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);

    // Sombra suave cinematográfica
    ctx.save();
    ctx.shadowColor = isFirst
        ? theme.isLight
            ? "rgba(85, 50, 20, 0.28)"
            : "rgba(234, 182, 104, 0.28)"
        : "rgba(0, 0, 0, 0.38)";
    ctx.shadowBlur = isFirst ? 44 : 28;
    ctx.shadowOffsetY = isFirst ? 18 : 12;
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 24);
    ctx.fillStyle = theme.posterPlaceholder;
    ctx.fill();
    ctx.restore();

    if (img) {
        drawCoverImage(ctx, img, -w / 2, -h / 2, w, h, 24);
    }

    // Borda elegante
    roundRectPath(ctx, -w / 2, -h / 2, w, h, 24);
    ctx.strokeStyle = isFirst ? theme.accent : theme.frameStroke;
    ctx.lineWidth = isFirst ? 3.5 : 2;
    ctx.stroke();

    // Medalha de ranking no topo esquerdo
    const badgeW = isFirst ? 82 : 56;
    const badgeH = isFirst ? 38 : 34;
    roundRectPath(ctx, -w / 2 + 14, -h / 2 + 14, badgeW, badgeH, 14);
    ctx.fillStyle = isFirst ? theme.accent : theme.badgeDarkBg;
    ctx.fill();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = isFirst ? (theme.isLight ? "#FFF8EE" : "#1B1214") : theme.badgeDarkText;
    ctx.font = `800 ${isFirst ? 19 : 18}px ${sansFont}`;
    ctx.fillText(isFirst ? "★ #1" : `#${rank}`, -w / 2 + 14 + badgeW / 2, -h / 2 + 14 + badgeH / 2 + 1);

    // Nota no canto inferior direito
    roundRectPath(ctx, w / 2 - 84, h / 2 - 48, 70, 34, 12);
    ctx.fillStyle = theme.badgeDarkBg;
    ctx.fill();
    ctx.fillStyle = "#F6C873";
    ctx.font = `700 18px ${sansFont}`;
    ctx.fillText(`★ ${rating.toFixed(1)}`, w / 2 - 49, h / 2 - 30);

    ctx.restore();

    // Título abaixo do pôster (horizontal para máxima legibilidade)
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = isFirst ? theme.textPrimary : theme.textSecondary;
    ctx.font = `${isFirst ? 700 : 600} ${isFirst ? 23 : 20}px ${sansFont}`;
    const lines = wrapLines(ctx, title, w + 16, 1);
    ctx.fillText(lines[0] ?? "", cx, cy + h / 2 + (isFirst ? 22 : 20));
    ctx.restore();
}

function downloadCanvas(canvas: HTMLCanvasElement, filename: string): Promise<void> {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (!blob) {
                reject(new Error("Não foi possível gerar a imagem PNG."));
                return;
            }
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = filename;
            a.click();
            window.setTimeout(() => URL.revokeObjectURL(url), 1500);
            resolve();
        }, "image/png");
    });
}

/**
 * Gera e baixa o card PNG editorial da Retrospectiva em Stories (9:16) ou Quadrado (1:1).
 */
export async function exportWrappedCardPng(
    stats: WrappedStats,
    user1: User,
    user2: User,
    format: "story" | "square",
    themeId: WrappedCardThemeId = "cinema"
): Promise<void> {
    const theme = WRAPPED_CARD_THEMES[themeId] ?? WRAPPED_CARD_THEMES.cinema;
    const isStory = format === "story";
    const W = 1080;
    const H = isStory ? 1920 : 1080;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível.");

    const [{ serif, sans }, avatar1, avatar2, ...posters] = await Promise.all([
        resolveFonts(),
        loadImage(user1.avatar),
        loadImage(user2.avatar),
        ...stats.top3.map((item) =>
            item.entry.movie.poster_path
                ? loadImage(getPosterUrl(item.entry.movie.poster_path, "w500"))
                : Promise.resolve(null)
        )
    ]);

    drawWarmBackdrop(ctx, W, H, theme, posters[0] ?? null);

    const user1First = user1.name.split(" ")[0];
    const user2First = user2.name.split(" ")[0];
    const persona = getAffinityPersona(stats.affinityPercentage);
    const editionLabel =
        stats.period === "all"
            ? "★   NOSSOS MOMENTOS  ·  EDIÇÃO DE COLECIONADOR   ★"
            : `★   NOSSOS MOMENTOS  ·  RETROSPECTIVA ${stats.period}   ★`;

    // Carimbo editorial no topo
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.accentText;
    ctx.font = `700 ${isStory ? 20 : 18}px ${sans}`;
    ctx.fillText(editionLabel, W / 2, isStory ? 96 : 74);

    // Linha fina decorativa abaixo do carimbo
    ctx.strokeStyle = theme.ticketDivider;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 220, isStory ? 126 : 100);
    ctx.lineTo(W / 2 + 220, isStory ? 126 : 100);
    ctx.stroke();
    ctx.restore();

    // Cabeçalho afetivo do casal
    const avatarY = isStory ? 210 : 162;
    drawCoupleAvatars(ctx, avatar1, avatar2, user1, user2, W / 2, avatarY, isStory ? 44 : 34, theme, sans);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.textPrimary;
    ctx.font = `600 ${isStory ? 62 : 46}px ${serif}`;
    ctx.fillText(`${user1First} & ${user2First}`, W / 2, isStory ? 314 : 244);

    ctx.fillStyle = theme.textSecondary;
    ctx.font = `italic 500 ${isStory ? 26 : 22}px ${serif}`;
    const storySubtitle =
        stats.seriesCount > 0
            ? `${stats.moviesCount} filmes, ${stats.seriesCount} séries e ${stats.formattedTime} de sofá juntos`
            : `${stats.totalSessions} ${stats.totalSessions === 1 ? "filme" : "filmes"} e ${stats.formattedTime} de sofá e pipoca juntos`;
    ctx.fillText(storySubtitle, W / 2, isStory ? 368 : 288);
    ctx.restore();

    // Pódio Assimétrico de Cinema
    const podiumLabelY = isStory ? 446 : 346;
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.accentText;
    ctx.font = `700 18px ${sans}`;
    ctx.fillText(getWarmPodiumHeading(stats.period).toUpperCase(), W / 2, podiumLabelY);
    ctx.restore();

    if (stats.top3.length >= 3) {
        const centerY = isStory ? 730 : 570;
        const sideY = isStory ? 772 : 596;
        const sideW = isStory ? 256 : 210;
        const sideH = Math.round(sideW * 1.5);
        const centerW = isStory ? 310 : 252;
        const centerH = Math.round(centerW * 1.5);
        const sideOffset = isStory ? 312 : 268;

        // Desenha #2 e #3 atrás, depois #1 na frente elevado!
        drawRotatedPodiumPoster(
            ctx,
            posters[1],
            stats.top3[1].entry.movie.title,
            stats.top3[1].combinedRating,
            2,
            W / 2 - sideOffset,
            sideY,
            sideW,
            sideH,
            -0.04,
            theme,
            sans
        );
        drawRotatedPodiumPoster(
            ctx,
            posters[2],
            stats.top3[2].entry.movie.title,
            stats.top3[2].combinedRating,
            3,
            W / 2 + sideOffset,
            sideY,
            sideW,
            sideH,
            0.04,
            theme,
            sans
        );
        drawRotatedPodiumPoster(
            ctx,
            posters[0],
            stats.top3[0].entry.movie.title,
            stats.top3[0].combinedRating,
            1,
            W / 2,
            centerY,
            centerW,
            centerH,
            0,
            theme,
            sans
        );
    } else if (stats.top3.length > 0) {
        const count = stats.top3.length;
        const cardW = isStory ? 300 : 240;
        const cardH = Math.round(cardW * 1.5);
        const gap = 44;
        const totalW = count * cardW + (count - 1) * gap;
        const startX = (W - totalW) / 2 + cardW / 2;
        const cy = isStory ? 740 : 575;
        stats.top3.forEach((item, idx) => {
            drawRotatedPodiumPoster(
                ctx,
                posters[idx],
                item.entry.movie.title,
                item.combinedRating,
                idx + 1,
                startX + idx * (cardW + gap),
                cy,
                cardW,
                cardH,
                0,
                theme,
                sans
            );
        });
    }

    if (isStory) {
        // Ingresso de Cinema Picotado (preenche a parte inferior com equilíbrio e charme!)
        const tx = 76;
        const ty = 1090;
        const tw = W - tx * 2;
        const th = 710;
        const notchY = ty + 556;

        ctx.save();
        ticketPath(ctx, tx, ty, tw, th, 32, notchY, 22);
        ctx.fillStyle = theme.ticketBg;
        ctx.fill();
        ctx.strokeStyle = theme.ticketBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        // Cabeçalho afetivo do ingresso
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = theme.textPrimary;
        ctx.font = `italic 600 34px ${serif}`;
        ctx.fillText(`“${persona.title}”`, W / 2, ty + 62);

        ctx.fillStyle = theme.textMuted;
        ctx.font = `500 21px ${sans}`;
        ctx.fillText(getCozyTimeNote(stats.totalMinutes, stats.totalSessions), W / 2, ty + 104);
        ctx.restore();

        // Linha divisória horizontal sutil
        ctx.save();
        ctx.strokeStyle = theme.ticketDivider;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tx + 44, ty + 144);
        ctx.lineTo(tx + tw - 44, ty + 144);
        ctx.stroke();
        ctx.restore();

        // 3 colunas de destaques (separadas por filetes verticais, sem caixas cinzas)
        const colW = (tw - 88) / 3;
        const colTop = ty + 178;
        const cols = [
            {
                label: "SINTONIA",
                value: `${stats.affinityPercentage}%`,
                sub: "nas avaliações",
                highlight: true
            },
            {
                label: "MÉDIA DA DUPLA",
                value: `★ ${stats.avgCoupleRating.toFixed(1)}`,
                sub: `${user1First} ${stats.avgUser1.toFixed(1)} · ${user2First} ${stats.avgUser2.toFixed(1)}`,
                highlight: false
            },
            {
                label: "GÊNERO CAMPEÃO",
                value: stats.topGenres[0]?.genre ?? "—",
                sub: stats.topGenres[0] ? `${stats.topGenres[0].count} títulos` : "eclético",
                highlight: false
            }
        ];

        cols.forEach((col, i) => {
            const colCx = tx + 44 + i * colW + colW / 2;
            if (i > 0) {
                ctx.save();
                ctx.strokeStyle = theme.ticketDivider;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(tx + 44 + i * colW, colTop);
                ctx.lineTo(tx + 44 + i * colW, colTop + 132);
                ctx.stroke();
                ctx.restore();
            }

            ctx.save();
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = theme.textMuted;
            ctx.font = `700 16px ${sans}`;
            ctx.fillText(col.label, colCx, colTop + 18);

            ctx.fillStyle = col.highlight ? theme.accent : theme.textPrimary;
            const valFontSize = col.value.length > 10 ? 32 : 44;
            ctx.font = `700 ${valFontSize}px ${serif}`;
            const valLines = wrapLines(ctx, col.value, colW - 22, 1);
            ctx.fillText(valLines[0] ?? col.value, colCx, colTop + 70);

            ctx.fillStyle = theme.textSecondary;
            ctx.font = `500 17px ${sans}`;
            ctx.fillText(col.sub, colCx, colTop + 116);
            ctx.restore();
        });

        // Segunda linha divisória sutil
        ctx.save();
        ctx.strokeStyle = theme.ticketDivider;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(tx + 44, ty + 344);
        ctx.lineTo(tx + tw - 44, ty + 344);
        ctx.stroke();
        ctx.restore();

        // 2x2 Memórias do período
        const memories: Array<{ label: string; value: string }> = [
            {
                label: "MÊS MAIS MARATONADO",
                value: stats.busiestMonth
                    ? `${stats.busiestMonth.label} (${stats.busiestMonth.count} sessões)`
                    : "—"
            },
            {
                label: "ÉPOCA FAVORITA",
                value: stats.topDecade
                    ? `${stats.topDecade.label} (${stats.topDecade.count})`
                    : "—"
            },
            {
                label: "CORAÇÃO IGUAL",
                value: stats.bestAgreement ? stats.bestAgreement.entry.movie.title : "—"
            },
            {
                label: "PAPO PÓS-FILME",
                value: stats.mostDivergent
                    ? stats.mostDivergent.entry.movie.title
                    : "Sintonia perfeita!"
            }
        ];

        const memColW = (tw - 116) / 2;
        memories.forEach((m, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const mx = tx + 48 + col * (memColW + 20);
            const my = ty + 382 + row * 82;

            ctx.save();
            ctx.textAlign = "left";
            ctx.textBaseline = "top";
            ctx.fillStyle = theme.accentText;
            ctx.font = `700 15px ${sans}`;
            ctx.fillText(m.label, mx, my);

            ctx.fillStyle = theme.textPrimary;
            ctx.font = `600 22px ${sans}`;
            const line = wrapLines(ctx, m.value, memColW, 1)[0] ?? m.value;
            ctx.fillText(line, mx, my + 24);
            ctx.restore();
        });

        // Linha tracejada de picote do ingresso
        ctx.save();
        ctx.setLineDash([10, 9]);
        ctx.strokeStyle = theme.ticketBorder;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx + 34, notchY);
        ctx.lineTo(tx + tw - 34, notchY);
        ctx.stroke();
        ctx.restore();

        // Canhoto inferior do ingresso
        ctx.save();
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = theme.accentText;
        ctx.font = `700 17px ${sans}`;
        ctx.fillText("ADMIT TWO  ·  SESSÃO ESPECIAL", tx + 48, notchY + 56);

        ctx.fillStyle = theme.textPrimary;
        ctx.font = `600 28px ${serif}`;
        ctx.fillText(getWarmPeriodHeadline(stats.period), tx + 48, notchY + 98);
        ctx.restore();

        drawEditorialBarcode(ctx, tx + tw - 178, notchY + 42, 74, theme.textMuted);

        // Assinatura discreta na moldura
        ctx.save();
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = theme.textMuted;
        ctx.font = `600 18px ${sans}`;
        ctx.fillText("nossosmomentos · nosso diário de cinema", W / 2, H - 68);
        ctx.restore();
    } else {
        // Formato Quadrado 1:1 — Faixa-ingresso elegante na base
        const tx = 68;
        const ty = 838;
        const tw = W - tx * 2;
        const th = 166;
        const notchY = ty + th / 2;

        ctx.save();
        ticketPath(ctx, tx, ty, tw, th, 26, notchY, 16);
        ctx.fillStyle = theme.ticketBg;
        ctx.fill();
        ctx.strokeStyle = theme.ticketBorder;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();

        const sqCols = [
            { label: "SESSÕES", value: String(stats.totalSessions), accent: false },
            { label: "TEMPO JUNTOS", value: stats.formattedTime, accent: false },
            { label: "SINTONIA", value: `${stats.affinityPercentage}%`, accent: true },
            { label: "GÊNERO", value: stats.topGenres[0]?.genre ?? "—", accent: false }
        ];
        const colW = (tw - 64) / 4;
        sqCols.forEach((c, i) => {
            const cx = tx + 32 + i * colW + colW / 2;
            if (i > 0) {
                ctx.save();
                ctx.strokeStyle = theme.ticketDivider;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(tx + 32 + i * colW, ty + 28);
                ctx.lineTo(tx + 32 + i * colW, ty + th - 28);
                ctx.stroke();
                ctx.restore();
            }
            ctx.save();
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillStyle = theme.textMuted;
            ctx.font = `700 14px ${sans}`;
            ctx.fillText(c.label, cx, ty + 46);

            ctx.fillStyle = c.accent ? theme.accent : theme.textPrimary;
            ctx.font = `700 ${c.value.length > 9 ? 26 : 34}px ${serif}`;
            const txt = wrapLines(ctx, c.value, colW - 14, 1)[0] ?? c.value;
            ctx.fillText(txt, cx, ty + 102);
            ctx.restore();
        });
    }

    const slug = stats.period === "all" ? "geral" : stats.period;
    const suffix = isStory ? "stories" : "quadrado";
    await downloadCanvas(canvas, `nossosmomentos-retrospectiva-${slug}-${themeId}-${suffix}.png`);
}

/**
 * Gera e baixa o card PNG editorial de uma sessão individual (filme ou série).
 */
export async function exportSessionCardPng(
    entry: HistoryEntry,
    user1: User,
    user2: User
): Promise<void> {
    const theme = WRAPPED_CARD_THEMES.cinema;
    const W = 1080;
    const H = 1350;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível.");

    const [{ serif, sans }, posterImg, avatar1, avatar2] = await Promise.all([
        resolveFonts(),
        entry.movie.poster_path
            ? loadImage(getPosterUrl(entry.movie.poster_path, "w500"))
            : Promise.resolve(null),
        loadImage(user1.avatar),
        loadImage(user2.avatar)
    ]);

    drawWarmBackdrop(ctx, W, H, theme, posterImg);

    const padX = 76;

    // Carimbo superior
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.accentText;
    ctx.font = `700 18px ${sans}`;
    ctx.fillText(
        `★   NOSSOS MOMENTOS  ·  ASSISTIDO EM ${formatDate(entry.review.dateWatched)}   ★`,
        W / 2,
        88
    );
    ctx.strokeStyle = theme.ticketDivider;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 220, 118);
    ctx.lineTo(W / 2 + 220, 118);
    ctx.stroke();
    ctx.restore();

    // Pôster 2:3 + Ficha editorial
    const posterW = 340;
    const posterH = 510;
    const posterX = padX;
    const posterY = 170;

    ctx.save();
    ctx.shadowColor = "rgba(0, 0, 0, 0.48)";
    ctx.shadowBlur = 40;
    ctx.shadowOffsetY = 16;
    roundRectPath(ctx, posterX, posterY, posterW, posterH, 28);
    ctx.fillStyle = theme.posterPlaceholder;
    ctx.fill();
    ctx.restore();

    if (posterImg) {
        drawCoverImage(ctx, posterImg, posterX, posterY, posterW, posterH, 28);
    }
    roundRectPath(ctx, posterX, posterY, posterW, posterH, 28);
    ctx.strokeStyle = theme.frameStroke;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    const infoX = posterX + posterW + 46;
    const infoW = W - infoX - padX;

    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = theme.textPrimary;
    ctx.font = `600 46px ${serif}`;
    const titleLines = wrapLines(ctx, entry.movie.title, infoW, 3);
    titleLines.forEach((line, i) => {
        ctx.fillText(line, infoX, posterY + 6 + i * 54);
    });

    let cursorY = posterY + 20 + titleLines.length * 54;
    const year = entry.movie.release_date?.slice(0, 4);
    const metaParts = [
        year,
        entry.movie.genres.slice(0, 3).join(" · "),
        entry.review.platform
    ].filter(Boolean);

    ctx.fillStyle = theme.textSecondary;
    ctx.font = `500 21px ${sans}`;
    const metaLines = wrapLines(ctx, metaParts.join("  •  "), infoW, 2);
    metaLines.forEach((line, i) => {
        ctx.fillText(line, infoX, cursorY + i * 30);
    });
    cursorY += metaLines.length * 30 + 30;

    // Destaque da Média da Dupla
    const coupleAvg = (entry.review.ratingUser1 + entry.review.ratingUser2) / 2;
    roundRectPath(ctx, infoX, cursorY, infoW, 120, 24);
    ctx.fillStyle = theme.accentSoft;
    ctx.fill();
    ctx.strokeStyle = theme.ticketBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = theme.accentText;
    ctx.font = `700 16px ${sans}`;
    ctx.fillText("MÉDIA DA DUPLA", infoX + 26, cursorY + 22);
    ctx.fillStyle = theme.textPrimary;
    ctx.font = `700 50px ${serif}`;
    ctx.fillText(`★ ${coupleAvg.toFixed(1)}`, infoX + 26, cursorY + 48);
    ctx.fillStyle = theme.textMuted;
    ctx.font = `500 24px ${sans}`;
    ctx.fillText("/ 5.0", infoX + 184, cursorY + 68);

    cursorY += 146;
    ctx.fillStyle = theme.textSecondary;
    ctx.font = `italic 500 22px ${serif}`;
    ctx.fillText(`Escolha de ${entry.recommender.name}`, infoX, cursorY);
    ctx.restore();

    // Ingresso inferior com notas + resenha
    const tx = padX;
    const ty = posterY + posterH + 46;
    const tw = W - padX * 2;
    const th = H - ty - 76;
    const notchY = ty + th - 84;

    ctx.save();
    ticketPath(ctx, tx, ty, tw, th, 28, notchY, 18);
    ctx.fillStyle = theme.ticketBg;
    ctx.fill();
    ctx.strokeStyle = theme.ticketBorder;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    // Notas dos dois no topo do ingresso
    const partners = [
        {
            user: user1,
            avatar: avatar1,
            rating: entry.review.ratingUser1,
            note: entry.review.textReviewUser1
        },
        {
            user: user2,
            avatar: avatar2,
            rating: entry.review.ratingUser2,
            note: entry.review.textReviewUser2
        }
    ];

    const halfW = (tw - 64) / 2;
    partners.forEach((p, idx) => {
        const px = tx + 32 + idx * halfW;
        if (idx === 1) {
            ctx.save();
            ctx.strokeStyle = theme.ticketDivider;
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(px, ty + 24);
            ctx.lineTo(px, ty + 114);
            ctx.stroke();
            ctx.restore();
        }
        drawCircleAvatar(
            ctx,
            p.avatar,
            p.user.name,
            px + 44,
            ty + 68,
            28,
            theme.accent,
            theme.posterPlaceholder,
            sans
        );
        ctx.save();
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = theme.textSecondary;
        ctx.font = `600 21px ${sans}`;
        ctx.fillText(p.user.name.split(" ")[0], px + 88, ty + 52);

        ctx.fillStyle = theme.accent;
        ctx.font = `700 28px ${serif}`;
        ctx.fillText(`★ ${p.rating.toFixed(1)}`, px + 88, ty + 86);
        ctx.restore();
    });

    // Divisória abaixo das notas
    ctx.save();
    ctx.strokeStyle = theme.ticketDivider;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx + 36, ty + 132);
    ctx.lineTo(tx + tw - 36, ty + 132);
    ctx.stroke();
    ctx.restore();

    // Bloco de resenha com estilo editorial
    const isSplit = Boolean(entry.review.textReviewUser1 || entry.review.textReviewUser2);
    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = theme.accentText;
    ctx.font = `700 16px ${sans}`;
    ctx.fillText(
        isSplit ? "O QUE CADA UM ACHOU" : "NOSSA AVALIAÇÃO",
        tx + 40,
        ty + 156
    );

    if (isSplit) {
        let yCursor = ty + 194;
        for (const p of partners) {
            if (!p.note) continue;
            ctx.fillStyle = theme.accent;
            ctx.font = `700 20px ${sans}`;
            ctx.fillText(`${p.user.name.split(" ")[0]}:`, tx + 40, yCursor);
            yCursor += 28;
            ctx.fillStyle = theme.textPrimary;
            ctx.font = `italic 500 24px ${serif}`;
            const lines = wrapLines(ctx, `“${p.note}”`, tw - 80, 2);
            lines.forEach((line) => {
                ctx.fillText(line, tx + 40, yCursor);
                yCursor += 34;
            });
            yCursor += 14;
        }
    } else {
        ctx.fillStyle = theme.textPrimary;
        ctx.font = `italic 500 28px ${serif}`;
        const lines = wrapLines(ctx, `“${entry.review.textReview}”`, tw - 80, 5);
        lines.forEach((line, i) => {
            ctx.fillText(line, tx + 40, ty + 196 + i * 42);
        });
    }
    ctx.restore();

    // Picote e canhoto do ingresso da sessão
    ctx.save();
    ctx.setLineDash([8, 8]);
    ctx.strokeStyle = theme.ticketBorder;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(tx + 28, notchY);
    ctx.lineTo(tx + tw - 28, notchY);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = theme.textMuted;
    ctx.font = `700 16px ${sans}`;
    ctx.fillText(
        `ADMIT TWO  ·  ${user1.name.split(" ")[0].toUpperCase()} & ${user2.name.split(" ")[0].toUpperCase()}  ·  NOSSOSMOMENTOS`,
        tx + 40,
        notchY + 42
    );
    ctx.restore();
    drawEditorialBarcode(ctx, tx + tw - 166, notchY + 22, 40, theme.textMuted);

    const safeTitle = entry.movie.title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);
    await downloadCanvas(canvas, `nossosmomentos-${safeTitle || "sessao"}.png`);
}
