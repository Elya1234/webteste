// Copie les fichiers de l'écran TV dans l'application (public/ecran) : l'écran de l'appli reste identique aux télés.
import { copyFileSync } from "node:fs";
const src = new URL("../synagogue-display-theme/assets/", import.meta.url), dst = new URL("./public/ecran/", import.meta.url);
for (const f of ["synagogue-display.css", "synagogue-display.js", "hebcal-core.js", "synagogue-bg.jpg", "synagogue-horaires.json"]) copyFileSync(new URL(f, src), new URL(f, dst));
