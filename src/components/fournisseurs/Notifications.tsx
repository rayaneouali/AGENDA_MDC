"use client";

import { createContext, use, useCallback, useMemo, useState } from "react";
import { AlertTriangle, Check, Info, X } from "lucide-react";
import { clsx } from "clsx";

type Ton = "succes" | "erreur" | "info";
type Notification = { id: number; ton: Ton; message: string; action?: { libelle: string; faire: () => void } };

type Api = {
  notifier: (message: string, ton?: Ton, action?: Notification["action"]) => void;
};

const ContexteNotifications = createContext<Api | null>(null);
let compteur = 0;

export function FournisseurNotifications({ children }: { children: React.ReactNode }) {
  const [liste, setListe] = useState<Notification[]>([]);

  const retirer = useCallback((id: number) => setListe((l) => l.filter((n) => n.id !== id)), []);

  const notifier = useCallback<Api["notifier"]>(
    (message, ton = "succes", action) => {
      const id = ++compteur;
      setListe((l) => [...l.slice(-2), { id, ton, message, action }]);
      window.setTimeout(() => retirer(id), ton === "erreur" ? 6500 : 3800);
    },
    [retirer],
  );

  const api = useMemo(() => ({ notifier }), [notifier]);

  return (
    <ContexteNotifications value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(10.25rem+env(safe-area-inset-bottom))] z-[70] flex flex-col items-center gap-2 px-4 lg:bottom-8"
      >
        {liste.map((n) => {
          const Icone = n.ton === "succes" ? Check : n.ton === "erreur" ? AlertTriangle : Info;
          return (
            <div
              key={n.id}
              role={n.ton === "erreur" ? "alert" : "status"}
              className="pointer-events-auto flex max-w-md items-center gap-3 rounded-full border border-white/10 bg-nuit-3/95 py-2 pl-3 pr-2 text-sm text-white shadow-[0_20px_60px_-20px_rgb(0_0_0/0.9)] backdrop-blur-xl animate-glisser-haut"
            >
              <span
                className={clsx(
                  "flex size-6 shrink-0 items-center justify-center rounded-full",
                  n.ton === "succes" && "bg-menthe/15 text-menthe",
                  n.ton === "erreur" && "bg-corail/15 text-corail",
                  n.ton === "info" && "bg-iris/20 text-iris-vif",
                )}
              >
                <Icone className="size-3.5" />
              </span>
              <span className="font-normal">{n.message}</span>
              {n.action && (
                <button
                  onClick={() => {
                    n.action?.faire();
                    retirer(n.id);
                  }}
                  className="rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-wider text-safran hover:bg-white/5"
                >
                  {n.action.libelle}
                </button>
              )}
              <button onClick={() => retirer(n.id)} className="rounded-full p-1.5 text-cendre hover:bg-white/5 hover:text-white" aria-label="Fermer">
                <X className="size-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ContexteNotifications>
  );
}

export function useNotifications() {
  const api = use(ContexteNotifications);
  if (!api) throw new Error("useNotifications doit être utilisé dans <FournisseurNotifications>.");
  return api;
}
