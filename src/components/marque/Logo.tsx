import Link from "next/link";
import { clsx } from "clsx";
import { STUDIO } from "./RaynStudio";
import { MARQUE_MDC } from "./marque-mdc.mjs";

/** Le nom de l'application, et son nom complet avec celui du studio qui l'a conçue. */
export const NOM_APPLI = "MDCORP";
export const NOM_COMPLET = `${NOM_APPLI} by ${STUDIO}`;

/** Le logo : « MDC » en blanc, la barre du « D » dessinée comme un rayonnage. */
export function MarqueMDC({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 96 40" className={className} fill="#fff" stroke="#fff" role="img" aria-label={NOM_APPLI}>
      <g dangerouslySetInnerHTML={{ __html: MARQUE_MDC }} />
    </svg>
  );
}

export function Logo({ className, lien = true }: { className?: string; lien?: boolean }) {
  const contenu = (
    <span className={clsx("group inline-flex items-center gap-2.5", className)}>
      <MarqueMDC className="h-8 w-auto transition-transform duration-500 ease-[var(--ease-ressort)] group-hover:scale-105" />
    </span>
  );
  return lien ? (
    <Link href="/" aria-label={`${NOM_APPLI} — accueil`} className="rounded-full">
      {contenu}
    </Link>
  ) : (
    contenu
  );
}
