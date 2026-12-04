"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Clapperboard, FolderHeart, History, ListPlus, Moon, PlusCircle, Search, Settings, Sparkles, Sun, Users, X } from "lucide-react";
import { useTheme } from "@/components/theme/ThemeProvider";
import { cn } from "@/lib/cn";

interface SidebarProps {
    open: boolean;
    onClose: () => void;
    onOpenSearch?: () => void;
    onClosedFocusReturn?: () => void;
}

const navItems = [
    { href: "/", label: "Histórico", icon: History },
    { href: "/lista-de-interesse", label: "Lista de Interesse", icon: ListPlus },
    { href: "/descobrir", label: "Descobrir", icon: Sparkles },
    { href: "/colecoes", label: "Coleções", icon: FolderHeart },
    { href: "/perfis", label: "Perfis", icon: Users },
    { href: "/configuracoes", label: "Configurações", icon: Settings }
];

const primaryActions = [
    { href: "/adicionar", label: "Adicionar Registro", icon: PlusCircle }
];

export function Sidebar({ open, onClose, onOpenSearch, onClosedFocusReturn }: SidebarProps) {
    const pathname = usePathname();
    const { theme, setTheme } = useTheme();
    const closeBtnRef = useRef<HTMLButtonElement>(null);
    const wasOpenRef = useRef(false);
    const [shortcutHint, setShortcutHint] = useState("Ctrl K");

    useEffect(() => {
        if (typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform)) {
            setShortcutHint("⌘K");
        }
    }, []);

    // Suporte a Escape + gerenciamento de foco quando a sidebar atua como drawer mobile
    useEffect(() => {
        if (open) {
            wasOpenRef.current = true;
            closeBtnRef.current?.focus({ preventScroll: true });

            const handleKeyDown = (event: KeyboardEvent) => {
                if (event.key === "Escape") {
                    event.preventDefault();
                    onClose();
                }
            };

            document.addEventListener("keydown", handleKeyDown);
            return () => document.removeEventListener("keydown", handleKeyDown);
        } else if (wasOpenRef.current) {
            wasOpenRef.current = false;
            onClosedFocusReturn?.();
        }
    }, [open, onClose, onClosedFocusReturn]);

    return (
        <>
            {/* Overlay no mobile */}
            {open && (
                <div
                    className="fixed inset-0 z-30 bg-gray-950/60 backdrop-blur-sm lg:hidden"
                    onClick={onClose}
                    aria-hidden="true"
                />
            )}

            <aside
                id="app-sidebar"
                role={open ? "dialog" : undefined}
                aria-modal={open ? true : undefined}
                aria-label={open ? "Menu de navegação" : "Navegação principal"}
                className={cn(
                    "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-gray-200/80 bg-white/90 backdrop-blur-2xl transition-transform duration-300 lg:translate-x-0 dark:border-white/10 dark:bg-gray-950/75 dark:shadow-glass-lg",
                    open ? "translate-x-0" : "-translate-x-full"
                )}
            >
                {/* Cabeçalho da sidebar */}
                <div className="flex h-16 items-center justify-between px-6">
                    <Link href="/" className="flex items-center gap-2.5" onClick={onClose}>
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-accent-500 to-accent-600 text-white shadow-lg shadow-accent-500/25">
                            <Clapperboard size={18} />
                        </div>
                        <span className="text-lg font-bold tracking-tight text-gray-900 dark:text-white">
                            Nossos<span className="text-gold-gradient">Momentos</span>
                        </span>
                    </Link>
                    <button
                        ref={closeBtnRef}
                        type="button"
                        onClick={onClose}
                        className="rounded-lg p-1.5 text-gray-500 transition-colors hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 lg:hidden dark:text-gray-400 dark:hover:bg-white/10 dark:hover:text-gray-200"
                        aria-label="Fechar menu"
                    >
                        <X size={18} />
                    </button>
                </div>

                {/* Navegação */}
                <nav className="flex-1 space-y-1 px-3 py-4">
                    {primaryActions.map((item) => {
                        const isActive = pathname === item.href;
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={onClose}
                                aria-current={isActive ? "page" : undefined}
                                className={cn(
                                    "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-gray-950",
                                    isActive
                                        ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/25 ring-2 ring-indigo-400/50 dark:bg-indigo-500 dark:shadow-indigo-500/25"
                                        : "bg-indigo-600 text-white shadow-sm shadow-indigo-600/20 hover:bg-indigo-500 dark:bg-indigo-600 dark:hover:bg-indigo-500"
                                )}
                            >
                                <Icon size={18} className="text-white/95" />
                                {item.label}
                            </Link>
                        );
                    })}

                    {onOpenSearch && (
                        <button
                            type="button"
                            onClick={onOpenSearch}
                            className="mt-2 flex w-full items-center justify-between gap-2 rounded-xl border border-gray-200/90 bg-gray-50/90 px-3 py-2 text-xs font-medium text-gray-500 transition-colors hover:border-indigo-300 hover:bg-white hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-white/10 dark:bg-white/[0.04] dark:text-gray-400 dark:hover:border-indigo-500/40 dark:hover:bg-white/[0.07] dark:hover:text-gray-200"
                            aria-label="Abrir busca rápida (Ctrl+K)"
                        >
                            <span className="inline-flex items-center gap-2">
                                <Search size={14} className="text-gray-400 dark:text-gray-500" />
                                Busca rápida...
                            </span>
                            <kbd className="rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] font-semibold text-gray-500 shadow-sm dark:border-white/10 dark:bg-gray-900/80 dark:text-gray-400">
                                {shortcutHint}
                            </kbd>
                        </button>
                    )}

                    <div className="pt-4">
                        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                            Navegação
                        </p>
                    </div>

                    {navItems.map((item) => {
                        const isActive =
                            item.href === "/"
                                ? pathname === "/"
                                : pathname.startsWith(item.href);
                        const Icon = item.icon;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={onClose}
                                aria-current={isActive ? "page" : undefined}
                                className={cn(
                                    "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500",
                                    isActive
                                        ? "bg-indigo-50 font-semibold text-indigo-700 ring-1 ring-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:ring-indigo-500/30"
                                        : "text-gray-600 hover:bg-gray-100/80 hover:text-gray-900 dark:text-gray-300 dark:hover:bg-white/10 dark:hover:text-white"
                                )}
                            >
                                <Icon
                                    size={18}
                                    className={cn(
                                        isActive
                                            ? "text-indigo-600 dark:text-indigo-400"
                                            : "text-gray-400 dark:text-gray-500"
                                    )}
                                />
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>

                {/* Rodapé com seletor segmentado inequívoco de tema */}
                <div className="border-t border-gray-200/70 p-4 dark:border-white/10">
                    <div
                        role="group"
                        aria-label="Tema da interface"
                        className="grid grid-cols-2 gap-1 rounded-xl border border-gray-200/90 bg-gray-100/80 p-1 dark:border-white/10 dark:bg-white/[0.04]"
                    >
                        <button
                            type="button"
                            onClick={() => setTheme("light")}
                            aria-pressed={theme === "light"}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-gray-900 shadow-sm ring-1 ring-gray-200/70 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-transparent dark:text-gray-400 dark:shadow-none dark:ring-0 dark:hover:text-gray-200"
                        >
                            <Sun
                                size={14}
                                className="text-amber-600 dark:text-gray-500"
                            />
                            Claro
                        </button>
                        <button
                            type="button"
                            onClick={() => setTheme("dark")}
                            aria-pressed={theme === "dark"}
                            className="inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-gray-500 transition-all hover:text-gray-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:bg-indigo-600 dark:text-white dark:shadow-sm dark:hover:text-white"
                        >
                            <Moon
                                size={14}
                                className="text-gray-400 dark:text-white"
                            />
                            Escuro
                        </button>
                    </div>
                </div>
            </aside>
        </>
    );
}
