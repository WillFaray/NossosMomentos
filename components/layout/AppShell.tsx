"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Sidebar } from "./Sidebar";
import { HeaderMobile } from "./HeaderMobile";
import { useLazyMount } from "@/lib/use-lazy-mount";

const CommandPalette = dynamic(
    () => import("./CommandPalette").then((m) => m.CommandPalette),
    { ssr: false }
);

export function AppShell({ children }: { children: React.ReactNode }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [commandOpen, setCommandOpen] = useState(false);
    const mountCommandPalette = useLazyMount(commandOpen);
    const contentRef = useRef<HTMLDivElement>(null);
    const menuButtonRef = useRef<HTMLButtonElement>(null);

    const handleClose = useCallback(() => setSidebarOpen(false), []);
    const handleOpenSearch = useCallback(() => {
        setSidebarOpen(false);
        setCommandOpen(true);
    }, []);
    const handleCloseSearch = useCallback(() => setCommandOpen(false), []);
    const handleFocusReturn = useCallback(() => {
        menuButtonRef.current?.focus({ preventScroll: true });
    }, []);

    // Atalho global Ctrl+K / ⌘K para Busca Rápida
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
                event.preventDefault();
                setSidebarOpen(false);
                setCommandOpen((prev) => !prev);
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, []);

    // Mantém o conteúdo principal inerte enquanto o drawer mobile está aberto
    useEffect(() => {
        const el = contentRef.current as (HTMLDivElement & { inert?: boolean }) | null;
        if (!el) return;
        el.inert = sidebarOpen;
        return () => {
            el.inert = false;
        };
    }, [sidebarOpen]);

    return (
        <div className="min-h-screen">
            <Sidebar
                open={sidebarOpen}
                onClose={handleClose}
                onOpenSearch={handleOpenSearch}
                onClosedFocusReturn={handleFocusReturn}
            />
            <div ref={contentRef} className="lg:pl-64">
                <HeaderMobile
                    sidebarOpen={sidebarOpen}
                    onOpenSidebar={() => setSidebarOpen(true)}
                    onOpenSearch={handleOpenSearch}
                    menuButtonRef={menuButtonRef}
                />
                <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
                    {children}
                </main>
            </div>

            {mountCommandPalette && (
                <CommandPalette open={commandOpen} onClose={handleCloseSearch} />
            )}
        </div>
    );
}
