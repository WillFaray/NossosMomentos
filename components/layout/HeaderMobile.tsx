"use client";

import type { RefObject } from "react";
import Link from "next/link";
import { Clapperboard, Menu, Search } from "lucide-react";

interface HeaderMobileProps {
    sidebarOpen: boolean;
    onOpenSidebar: () => void;
    onOpenSearch?: () => void;
    menuButtonRef?: RefObject<HTMLButtonElement | null>;
}

export function HeaderMobile({
    sidebarOpen,
    onOpenSidebar,
    onOpenSearch,
    menuButtonRef
}: HeaderMobileProps) {
    return (
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-gray-200/70 bg-white/85 px-4 backdrop-blur-2xl lg:hidden dark:border-white/10 dark:bg-gray-950/70">
            <button
                ref={menuButtonRef}
                type="button"
                onClick={onOpenSidebar}
                aria-label="Abrir menu"
                aria-expanded={sidebarOpen}
                aria-controls="app-sidebar"
                className="rounded-lg p-2 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
            >
                <Menu size={20} />
            </button>
            <Link href="/" className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-accent-500 to-accent-600 text-white shadow-sm shadow-accent-500/25">
                    <Clapperboard size={14} />
                </div>
                <span className="text-base font-bold tracking-tight text-gray-900 dark:text-white">
                    Nossos<span className="text-gold-gradient">Momentos</span>
                </span>
            </Link>
            {onOpenSearch && (
                <button
                    type="button"
                    onClick={onOpenSearch}
                    aria-label="Abrir busca rápida"
                    className="ml-auto rounded-lg p-2 text-gray-600 transition-colors hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
                >
                    <Search size={19} />
                </button>
            )}
        </header>
    );
}
