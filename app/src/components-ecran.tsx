/* L'écran de la synagogue, à l'identique des télés (public/ecran : mêmes fichiers que les télés), en plein écran.
 * Ouvert tout seul quand on tourne le téléphone ou la tablette en paysage sur l'accueil, ou avec le bouton de l'accueil. */
import { useEffect, useState } from "react";
import { t } from "./lib/i18n";

const LANDSCAPE = "(orientation: landscape) and (pointer: coarse)";

export function useLandscape() {
  const [on, setOn] = useState(() => typeof matchMedia !== "undefined" && matchMedia(LANDSCAPE).matches);
  useEffect(() => {
    const mq = matchMedia(LANDSCAPE), f = () => setOn(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return on;
}

export function Ecran({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => { document.body.style.overflow = ""; window.removeEventListener("keydown", k); };
  }, [onClose]);
  return (
    <div className="ecran" role="dialog" aria-label={t("Écran de la synagogue")}>
      <iframe src="ecran/index.html" title={t("Écran de la synagogue")} />
      <button type="button" className="ecran-close" onClick={onClose} aria-label={t("Fermer")}>✕</button>
    </div>
  );
}
