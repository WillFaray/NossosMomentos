"use client";

import { useEffect, useState } from "react";

/**
 * Adia a montagem (e o download do chunk dinâmico) até a primeira vez que `active`
 * fica verdadeiro, mantendo o componente montado depois disso para preservar
 * animações de saída (AnimatePresence) e modais filhos.
 */
export function useLazyMount(active: boolean): boolean {
    const [hasMounted, setHasMounted] = useState(active);

    useEffect(() => {
        if (active && !hasMounted) {
            setHasMounted(true);
        }
    }, [active, hasMounted]);

    return hasMounted || active;
}
