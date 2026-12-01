"use client";

import type { HistoryEntry, User } from "@/types";
import type { WrappedStats } from "./wrapped";
import { formatDate, getInitials, getPosterUrl } from "./utils";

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

function drawCircleAvatar(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | null,
    name: string,
    cx: number,
    cy: number,
    radius: number
) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.fillStyle = "#1E2235";
    ctx.fill();
    ctx.clip();

    if (img) {
        drawCoverImage(ctx, img, cx - radius, cy - radius, radius * 2, radius * 2);
    } else {
        ctx.fillStyle = "#4F46E5";
        ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `700 ${Math.round(radius * 0.8)}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(getInitials(name), cx, cy + 2);
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 3;
    ctx.stroke();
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

function drawAtmosphericBackground(ctx: CanvasRenderingContext2D, w: number, h: number) {
    ctx.fillStyle = "#090B12";
    ctx.fillRect(0, 0, w, h);

    const g1 = ctx.createRadialGradient(w * 0.2, h * 0.1, 40, w * 0.2, h * 0.1, w * 0.9);
    g1.addColorStop(0, "rgba(79, 70, 229, 0.34)");
    g1.addColorStop(1, "rgba(9, 11, 18, 0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, w, h);

    const g2 = ctx.createRadialGradient(w * 0.85, h * 0.82, 40, w * 0.85, h * 0.82, w * 0.85);
    g2.addColorStop(0, "rgba(245, 158, 11, 0.22)");
    g2.addColorStop(1, "rgba(9, 11, 18, 0)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, w, h);
}

function drawBrandHeader(ctx: CanvasRenderingContext2D, cx: number, y: number, subtitle: string) {
    ctx.save();
    ctx.textBaseline = "middle";
    ctx.font = "800 44px Inter, system-ui, sans-serif";
    const part1 = "Nossos";
    const part2 = "Momentos";
    const w1 = ctx.measureText(part1).width;
    const w2 = ctx.measureText(part2).width;
    const startX = cx - (w1 + w2) / 2;

    ctx.textAlign = "left";
    ctx.fillStyle = "#FFFFFF";
    ctx.fillText(part1, startX, y);

    const grad = ctx.createLinearGradient(startX + w1, y, startX + w1 + w2, y);
    grad.addColorStop(0, "#FDE68A");
    grad.addColorStop(0.5, "#FBBF24");
    grad.addColorStop(1, "#F59E0B");
    ctx.fillStyle = grad;
    ctx.fillText(part2, startX + w1, y);

    // Subtítulo pill
    ctx.font = "700 22px Inter, system-ui, sans-serif";
    const badgeW = ctx.measureText(subtitle).width + 44;
    roundRectPath(ctx, cx - badgeW / 2, y + 36, badgeW, 42, 21);
    ctx.fillStyle = "rgba(99, 102, 241, 0.22)";
    ctx.fill();
    ctx.strokeStyle = "rgba(129, 140, 248, 0.45)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.fillStyle = "#C7D2FE";
    ctx.fillText(subtitle, cx, y + 58);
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
 * Gera e baixa o card PNG da Retrospectiva / Wrapped nos formatos Stories (9:16) ou Quadrado (1:1).
 */
export async function exportWrappedCardPng(
    stats: WrappedStats,
    user1: User,
    user2: User,
    format: "story" | "square"
): Promise<void> {
    const isStory = format === "story";
    const W = 1080;
    const H = isStory ? 1920 : 1080;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível.");

    const [avatar1, avatar2, ...posters] = await Promise.all([
        loadImage(user1.avatar),
        loadImage(user2.avatar),
        ...stats.top3.map((item) =>
            item.entry.movie.poster_path
                ? loadImage(getPosterUrl(item.entry.movie.poster_path, "w342"))
                : Promise.resolve(null)
        )
    ]);

    drawAtmosphericBackground(ctx, W, H);

    const padX = 72;
    const badgeLabel = `WRAPPED ${stats.periodLabel.toUpperCase()}`;
    drawBrandHeader(ctx, W / 2, isStory ? 115 : 74, badgeLabel);

    // Avatares e nomes do casal
    const coupleY = isStory ? 265 : 190;
    drawCircleAvatar(ctx, avatar1, user1.name, W / 2 - 44, coupleY, 36);
    drawCircleAvatar(ctx, avatar2, user2.name, W / 2 + 44, coupleY, 36);
    ctx.fillStyle = "#E2E8F0";
    ctx.font = "600 26px Inter, system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
        `${user1.name.split(" ")[0]} & ${user2.name.split(" ")[0]}`,
        W / 2,
        coupleY + 62
    );

    // 3 KPIs principais
    const kpiY = isStory ? 375 : 280;
    const kpiH = isStory ? 175 : 136;
    const kpiGap = 24;
    const kpiW = (W - padX * 2 - kpiGap * 2) / 3;
    const kpis = [
        {
            label: "SESSÕES",
            value: String(stats.totalSessions),
            sub:
                stats.seriesCount > 0
                    ? `${stats.moviesCount}F · ${stats.seriesCount}S`
                    : "assistidos juntos"
        },
        {
            label: "TEMPO JUNTOS",
            value: stats.formattedTime,
            sub: `média ${stats.avgCoupleRating.toFixed(1)}★`
        },
        {
            label: "SINTONIA",
            value: `${stats.affinityPercentage}%`,
            sub: "de afinidade"
        }
    ];

    kpis.forEach((k, idx) => {
        const x = padX + idx * (kpiW + kpiGap);
        roundRectPath(ctx, x, kpiY, kpiW, kpiH, 28);
        ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.11)";
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.textAlign = "center";
        ctx.fillStyle = "#94A3B8";
        ctx.font = "700 18px Inter, system-ui, sans-serif";
        ctx.fillText(k.label, x + kpiW / 2, kpiY + 36);

        ctx.fillStyle = idx === 2 ? "#FBBF24" : "#FFFFFF";
        ctx.font = `800 ${isStory ? 46 : 38}px Inter, system-ui, sans-serif`;
        ctx.fillText(k.value, x + kpiW / 2, kpiY + (isStory ? 96 : 76));

        ctx.fillStyle = "#64748B";
        ctx.font = "500 18px Inter, system-ui, sans-serif";
        ctx.fillText(k.sub, x + kpiW / 2, kpiY + kpiH - 28);
    });

    // Top 3 Pôsteres
    const topLabelY = isStory ? 620 : 458;
    ctx.textAlign = "left";
    ctx.fillStyle = "#FBBF24";
    ctx.font = "700 22px Inter, system-ui, sans-serif";
    ctx.fillText("TOP 3 DO PERÍODO", padX, topLabelY);

    const posterGap = 28;
    const posterW = (W - padX * 2 - posterGap * 2) / 3;
    const posterH = isStory ? Math.round(posterW * 1.5) : 340;
    const posterY = topLabelY + 26;

    stats.top3.forEach((item, idx) => {
        const x = padX + idx * (posterW + posterGap);
        roundRectPath(ctx, x, posterY, posterW, posterH, 24);
        ctx.fillStyle = "#161A2B";
        ctx.fill();

        const img = posters[idx];
        if (img) {
            drawCoverImage(ctx, img, x, posterY, posterW, posterH, 24);
        }

        // Borda sutil
        roundRectPath(ctx, x, posterY, posterW, posterH, 24);
        ctx.strokeStyle = idx === 0 ? "rgba(251, 191, 36, 0.7)" : "rgba(255, 255, 255, 0.14)";
        ctx.lineWidth = idx === 0 ? 3 : 2;
        ctx.stroke();

        // Badge #rank + nota
        roundRectPath(ctx, x + 14, posterY + 14, 58, 36, 12);
        ctx.fillStyle = idx === 0 ? "#F59E0B" : "rgba(15, 23, 42, 0.85)";
        ctx.fill();
        ctx.textAlign = "center";
        ctx.fillStyle = idx === 0 ? "#090B12" : "#FFFFFF";
        ctx.font = "800 20px Inter, system-ui, sans-serif";
        ctx.fillText(`#${idx + 1}`, x + 43, posterY + 33);

        roundRectPath(ctx, x + posterW - 84, posterY + 14, 70, 36, 12);
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.fill();
        ctx.fillStyle = "#FBBF24";
        ctx.font = "700 20px Inter, system-ui, sans-serif";
        ctx.fillText(`★${item.combinedRating.toFixed(1)}`, x + posterW - 49, posterY + 33);

        // Título abaixo
        ctx.textAlign = "left";
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "700 22px Inter, system-ui, sans-serif";
        const titleLines = wrapLines(ctx, item.entry.movie.title, posterW, 1);
        ctx.fillText(titleLines[0] ?? "", x + 4, posterY + posterH + 28);
    });

    // Destaques extras (principalmente no Stories 9:16, compacto no 1:1)
    if (isStory) {
        const boxY = posterY + posterH + 92;
        const boxH = 260;
        roundRectPath(ctx, padX, boxY, W - padX * 2, boxH, 28);
        ctx.fillStyle = "rgba(255, 255, 255, 0.045)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.1)";
        ctx.lineWidth = 2;
        ctx.stroke();

        const rows: Array<{ label: string; value: string }> = [];
        if (stats.topGenres[0]) {
            rows.push({
                label: "GÊNERO CAMPEÃO",
                value: `${stats.topGenres[0].genre} (${stats.topGenres[0].count} títulos)`
            });
        }
        if (stats.topDecade) {
            rows.push({
                label: "DÉCADA FAVORITA",
                value: `${stats.topDecade.label} (${stats.topDecade.count})`
            });
        }
        if (stats.busiestMonth) {
            rows.push({
                label: "MÊS MAIS MARATONADO",
                value: `${stats.busiestMonth.label} (${stats.busiestMonth.count} sessões)`
            });
        }

        rows.forEach((row, idx) => {
            const ry = boxY + 56 + idx * 72;
            ctx.textAlign = "left";
            ctx.fillStyle = "#94A3B8";
            ctx.font = "700 18px Inter, system-ui, sans-serif";
            ctx.fillText(row.label, padX + 36, ry);

            ctx.textAlign = "right";
            ctx.fillStyle = "#FFFFFF";
            ctx.font = "700 24px Inter, system-ui, sans-serif";
            ctx.fillText(row.value, W - padX - 36, ry);
        });

        // Rodapé Stories
        ctx.textAlign = "center";
        ctx.fillStyle = "#64748B";
        ctx.font = "600 22px Inter, system-ui, sans-serif";
        ctx.fillText("NossosMomentos · Diário do Casal", W / 2, H - 84);
    } else {
        // Rodapé 1:1 com gênero campeão
        const footerY = H - 72;
        ctx.textAlign = "left";
        ctx.fillStyle = "#94A3B8";
        ctx.font = "600 22px Inter, system-ui, sans-serif";
        const genreHint = stats.topGenres[0]
            ? `Gênero campeão: ${stats.topGenres[0].genre}`
            : "Diário do Casal";
        ctx.fillText(genreHint, padX, footerY);

        ctx.textAlign = "right";
        ctx.fillStyle = "#64748B";
        ctx.font = "600 20px Inter, system-ui, sans-serif";
        ctx.fillText("NossosMomentos", W - padX, footerY);
    }

    const slug = stats.period === "all" ? "geral" : stats.period;
    const suffix = isStory ? "stories" : "quadrado";
    await downloadCanvas(canvas, `nossosmomentos-wrapped-${slug}-${suffix}.png`);
}

/**
 * Gera e baixa o card PNG individual de uma sessão (filme ou série) a partir do modal de detalhes.
 */
export async function exportSessionCardPng(
    entry: HistoryEntry,
    user1: User,
    user2: User
): Promise<void> {
    const W = 1080;
    const H = 1350;

    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D indisponível.");

    const [posterImg, avatar1, avatar2] = await Promise.all([
        entry.movie.poster_path
            ? loadImage(getPosterUrl(entry.movie.poster_path, "w500"))
            : Promise.resolve(null),
        loadImage(user1.avatar),
        loadImage(user2.avatar)
    ]);

    drawAtmosphericBackground(ctx, W, H);

    // Fundo sutil com a capa escurecida
    if (posterImg) {
        ctx.save();
        ctx.globalAlpha = 0.14;
        ctx.filter = "blur(28px)";
        drawCoverImage(ctx, posterImg, -40, -40, W + 80, H + 80);
        ctx.restore();
    }

    const padX = 76;
    drawBrandHeader(
        ctx,
        W / 2,
        88,
        `ASSISTIDO EM ${formatDate(entry.review.dateWatched)}`
    );

    // Poster central grande + ficha ao lado
    const posterW = 340;
    const posterH = 510;
    const posterX = padX;
    const posterY = 225;

    roundRectPath(ctx, posterX, posterY, posterW, posterH, 28);
    ctx.fillStyle = "#161A2B";
    ctx.fill();
    if (posterImg) {
        drawCoverImage(ctx, posterImg, posterX, posterY, posterW, posterH, 28);
    }
    roundRectPath(ctx, posterX, posterY, posterW, posterH, 28);
    ctx.strokeStyle = "rgba(255,255,255,0.18)";
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Coluna direita: Título, ano, gêneros, média
    const infoX = posterX + posterW + 44;
    const infoW = W - infoX - padX;

    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 42px Inter, system-ui, sans-serif";
    const titleLines = wrapLines(ctx, entry.movie.title, infoW, 3);
    titleLines.forEach((line, i) => {
        ctx.fillText(line, infoX, posterY + 8 + i * 50);
    });

    let cursorY = posterY + 18 + titleLines.length * 50;
    const year = entry.movie.release_date?.slice(0, 4);
    const metaParts = [
        year,
        entry.movie.genres.slice(0, 3).join(" · "),
        entry.review.platform
    ].filter(Boolean);

    ctx.fillStyle = "#94A3B8";
    ctx.font = "500 22px Inter, system-ui, sans-serif";
    const metaLines = wrapLines(ctx, metaParts.join("  •  "), infoW, 2);
    metaLines.forEach((line, i) => {
        ctx.fillText(line, infoX, cursorY + i * 32);
    });
    cursorY += metaLines.length * 32 + 30;

    // Média do casal em destaque
    const coupleAvg = (entry.review.ratingUser1 + entry.review.ratingUser2) / 2;
    roundRectPath(ctx, infoX, cursorY, infoW, 118, 24);
    ctx.fillStyle = "rgba(245, 158, 11, 0.12)";
    ctx.fill();
    ctx.strokeStyle = "rgba(251, 191, 36, 0.35)";
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = "#FCD34D";
    ctx.font = "700 18px Inter, system-ui, sans-serif";
    ctx.fillText("MÉDIA DA DUPLA", infoX + 24, cursorY + 20);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "800 48px Inter, system-ui, sans-serif";
    ctx.fillText(`★ ${coupleAvg.toFixed(1)} / 5.0`, infoX + 24, cursorY + 52);

    cursorY += 144;
    ctx.fillStyle = "#A5B4FC";
    ctx.font = "600 20px Inter, system-ui, sans-serif";
    ctx.fillText(`Indicado por ${entry.recommender.name}`, infoX, cursorY);

    // Cards de nota individual dos dois
    const ratingsY = posterY + posterH + 46;
    const cardGap = 24;
    const halfW = (W - padX * 2 - cardGap) / 2;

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

    partners.forEach((p, idx) => {
        const x = padX + idx * (halfW + cardGap);
        roundRectPath(ctx, x, ratingsY, halfW, 110, 24);
        ctx.fillStyle = "rgba(255,255,255,0.055)";
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.11)";
        ctx.lineWidth = 2;
        ctx.stroke();

        drawCircleAvatar(ctx, p.avatar, p.user.name, x + 52, ratingsY + 55, 30);

        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#E2E8F0";
        ctx.font = "700 24px Inter, system-ui, sans-serif";
        ctx.fillText(p.user.name.split(" ")[0], x + 98, ratingsY + 38);

        ctx.fillStyle = "#FBBF24";
        ctx.font = "800 28px Inter, system-ui, sans-serif";
        ctx.fillText(`★ ${p.rating.toFixed(1)}`, x + 98, ratingsY + 74);
    });

    // Bloco de resenha (individual ou unificada)
    const reviewY = ratingsY + 138;
    const reviewH = H - reviewY - 96;
    roundRectPath(ctx, padX, reviewY, W - padX * 2, reviewH, 28);
    ctx.fillStyle = "rgba(255,255,255,0.045)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.1)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const isSplit = Boolean(entry.review.textReviewUser1 || entry.review.textReviewUser2);
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillStyle = "#818CF8";
    ctx.font = "700 18px Inter, system-ui, sans-serif";
    ctx.fillText(
        isSplit ? "AVALIAÇÕES INDIVIDUAIS" : "AVALIAÇÃO DA DUPLA",
        padX + 34,
        reviewY + 28
    );

    if (isSplit) {
        let yCursor = reviewY + 66;
        for (const p of partners) {
            if (!p.note) continue;
            ctx.fillStyle = "#CBD5E1";
            ctx.font = "700 20px Inter, system-ui, sans-serif";
            ctx.fillText(`${p.user.name.split(" ")[0]}:`, padX + 34, yCursor);
            yCursor += 30;
            ctx.fillStyle = "#F8FAFC";
            ctx.font = "500 23px Inter, system-ui, sans-serif";
            const lines = wrapLines(ctx, `“${p.note}”`, W - padX * 2 - 68, 3);
            lines.forEach((line) => {
                ctx.fillText(line, padX + 34, yCursor);
                yCursor += 32;
            });
            yCursor += 14;
        }
    } else {
        ctx.fillStyle = "#F8FAFC";
        ctx.font = "500 26px Inter, system-ui, sans-serif";
        const lines = wrapLines(ctx, `“${entry.review.textReview}”`, W - padX * 2 - 68, 6);
        lines.forEach((line, i) => {
            ctx.fillText(line, padX + 34, reviewY + 72 + i * 40);
        });
    }

    // Rodapé
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#64748B";
    ctx.font = "600 20px Inter, system-ui, sans-serif";
    ctx.fillText("NossosMomentos · Diário do Casal", W / 2, H - 48);

    const safeTitle = entry.movie.title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 40);
    await downloadCanvas(canvas, `nossosmomentos-${safeTitle || "sessao"}.png`);
}
