"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Sidebar } from "./Sidebar";
import { HeaderMobile } from "./HeaderMobile";

export function AppShell({ children }: { children: React.ReactNode }) {
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const contentRef = useRef<HTMLDivElement>(null);
    const menuButtonRef = useRef<HTMLButtonElement>(null);

    const handleClose = useCallback(() => setSidebarOpen(false), []);
    const handleFocusReturn = useCallback(() => {
        menuButtonRef.current?.focus({ preventScroll: true });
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
                onClosedFocusReturn={handleFocusReturn}
            />
            <div ref={contentRef} className="lg:pl-64">
                <HeaderMobile
                    sidebarOpen={sidebarOpen}
                    onOpenSidebar={() => setSidebarOpen(true)}
                    menuButtonRef={menuButtonRef}
                />
                <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
                    {children}
                </main>
            </div>
        </div>
    );
}
