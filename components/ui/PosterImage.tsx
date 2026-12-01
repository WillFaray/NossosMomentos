"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Film, Tv } from "lucide-react";
import { getPosterUrl } from "@/lib/utils";
import { cn } from "@/lib/cn";

interface PosterImageProps {
    posterPath?: string | null;
    alt: string;
    sizes: string;
    quality?: "w185" | "w342" | "w500" | "original";
    priority?: boolean;
    isTv?: boolean;
    compactFallback?: boolean;
    className?: string;
}

export function PosterImage({
    posterPath,
    alt,
    sizes,
    quality = "w342",
    priority = false,
    isTv = false,
    compactFallback = false,
    className
}: PosterImageProps) {
    const src = posterPath ? getPosterUrl(posterPath, quality) : null;
    const imgRef = useRef<HTMLImageElement | null>(null);
    const prevSrcRef = useRef<string | null>(src);
    const [loaded, setLoaded] = useState(false);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (prevSrcRef.current !== src) {
            prevSrcRef.current = src;
            setLoaded(false);
            setFailed(false);
        }

        // Imagens já presentes no cache do navegador (ex: card -> modal) podem já estar completas no mount
        const img = imgRef.current;
        if (img && img.complete) {
            if (img.naturalWidth > 0) {
                setLoaded(true);
                setFailed(false);
            } else {
                setFailed(true);
            }
        }
    }, [src]);

    const Icon = isTv ? Tv : Film;

    if (!src || failed) {
        return (
            <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-gray-100 p-1.5 text-center text-gray-400 dark:bg-gray-800/90 dark:text-gray-500">
                <Icon size={compactFallback ? 14 : 20} strokeWidth={1.75} aria-hidden="true" />
                {!compactFallback && (
                    <span className="text-[10px] font-medium leading-tight">Sem capa</span>
                )}
            </div>
        );
    }

    return (
        <>
            {!loaded && (
                <div
                    aria-hidden="true"
                    className="absolute inset-0 flex items-center justify-center bg-gray-200/90 text-gray-400/60 animate-pulse dark:bg-gray-800 dark:text-gray-600"
                >
                    <Icon size={compactFallback ? 14 : 20} strokeWidth={1.5} />
                </div>
            )}
            <Image
                ref={imgRef}
                src={src}
                alt={alt}
                fill
                sizes={sizes}
                priority={priority}
                onLoad={(e) => {
                    if (e.currentTarget.naturalWidth > 0) {
                        setLoaded(true);
                    }
                }}
                onError={() => setFailed(true)}
                className={cn(
                    "object-cover transition-opacity duration-300",
                    loaded ? "opacity-100" : "opacity-0",
                    className
                )}
            />
        </>
    );
}
