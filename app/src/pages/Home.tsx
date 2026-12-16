/* Accueil : la même présentation que l'écran TV de la synagogue (en-tête, Offices, Zmanim, Chabbat, Annonces, dédicace),
 * mise en colonne sur téléphone et en trois colonnes sur grand écran. */
import { loc, t } from "../lib/i18n";
import { useNow, useSynagogue } from "../lib/synagogue";
import { CATALOG, autoAnnouncements, clean, frenchDate, hebrewDate, hm, nextOffice, nowParts, officeView, parashaName, prayerWindow, resolveZman, todayIn, upcoming, wdName, weekdayIn, type OfficeGroup } from "../lib/zmanim";
import { go } from "../lib/router";
import { LITE } from "../lib/backend";
import { useEffect, useState } from "react";
import { Ecran, useLandscape } from "../components-ecran";

const pad = (n: number) => String(n).padStart(2, "0");
const longDay = (iso: string, tz: string) =>
  new Intl.DateTimeFormat(loc(), { timeZone: tz, weekday: "long", day: "numeric", month: "long" }).format(new Date(iso.slice(0, 10) + "T12:00:00Z"));

/** Liste des offices, lignes comme sur l'écran TV : nom, nom hébreu et temps de l'office (début → fin), heures à droite. */
export function OfficeList({ groups, nextId, nextT }: { groups: OfficeGroup[]; nextId?: string; nextT?: string }) {
  const { bundle, config, tz } = useSynagogue();
  return (
    <div className="tv-groups">
      {groups.map((g) => (
        <div key={g.title} className={"tv-group" + (g.isToday ? "" : " dim")}>
          <div className="tv-gtitle"><span>{g.title}</span><span className="hebrew">{g.he}</span></div>
          {!g.isToday && g.sub && <div className="tv-gsub">{g.sub}</div>}
          {g.rows.map((p) => {
            const isNext = g.isToday && nextId === p.id;
            const w = g.isToday ? prayerWindow(p, g.date, bundle?.days, config.zmanim) : null;
            const info = [p.note, w ? t("Permis de {a} à {b}", { a: hm(w[0], tz), b: hm(w[1], tz) }) : ""].filter(Boolean).join(" · ");
            return (
              <div key={p.id} className={"tv-row" + (isNext ? " next-glow" : "")}>
                <div className="tv-plabel"><span className="serif">{p.label}</span>{p.labelHe && <span className="hebrew tv-phe">{p.labelHe}</span>}</div>
                <div className="num tv-ptimes">
                  {p.times.map((x) => <span key={x} className={isNext && nextT === x ? "gold-text" : ""}>{x}</span>)}
                  {p.text && <span className="tv-ptext">{p.text}</span>}
                </div>
                {info && <div className="tv-pnote">{info}</div>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** Zmanim du jour, liste complète comme sur l'écran TV ; aujourd'hui : zmanim passés atténués, prochain zman encadré. */
export function ZmanimList({ day, now }: { day: string; now?: Date }) {
  const { config, bundle, tz } = useSynagogue();
  const times = bundle?.days[day];
  const rows = config.zmanim.map((z) => ({ z, def: CATALOG[z.id], iso: resolveZman(times, z.id, z.method) })).filter((r) => r.def);
  const nextIso = now ? rows.map((r) => r.iso).filter((x): x is string => !!x && new Date(x) > now).sort()[0] : undefined;
  if (!times) return <div className="muted">{t("Horaires indisponibles : en attente de Hebcal…")}</div>;
  return (
    <ul className="tv-zlist">
      {rows.map(({ z, def, iso }) => {
        const past = !!now && !!iso && new Date(iso) <= now;
        return (
          <li key={z.id} className={iso && iso === nextIso ? "next-glow" : past ? "past" : ""}>
            <span className="tv-zl"><span className="tv-zfr">{def.short || def.fr}</span><span className="hebrew tv-zhe">{def.he}</span></span>
            <span className="num gold-text tv-zt">{hm(iso, tz)}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function Home() {
  const { config, bundle, schedule, tz, offline } = useSynagogue();
  const now = useNow();
  const today = todayIn(tz, now);
  const times = bundle?.days[today];
  const hd = hebrewDate(tz, now, times);
  const up = bundle ? upcoming(bundle.calendar, tz, now) : null;
  const np = nowParts(tz, now);
  const nowSec = np.h * 3600 + np.m * 60 + np.s;
  const wd = weekdayIn(tz, now);
  const view = officeView(config, schedule, today, wd === 6 ? "shabbat" : wd === 5 ? "friday" : "weekday");
  const next = nextOffice(view, nowSec);
  const remain = next ? next.min * 60 - nowSec : 0;
  // fêtes, Roch Hodech, jeûnes, Omer du jour (les heures de bougies sont dans le cadre Chabbat)
  const todayEvents = Array.from(new Set((bundle?.calendar || [])
    .filter((i) => i.date.slice(0, 10) === today && !["candles", "havdalah", "parashat", "zmanim", "mevarchim"].includes(i.category))
    .map((i) => clean(i.title))));
  const city = bundle ? (config.cityLabel || bundle.location.city) + (bundle.location.country ? " · " + bundle.location.country : "") : "";
  // annonces comme l'écran TV : événement du jour, annonces automatiques (jeûnes, fêtes, Roch Hodech), puis celles de la synagogue
  const sd0 = schedule?.byDate[today];
  const evs = sd0 ? [sd0.title, sd0.event].filter(Boolean) as string[] : (bundle?.calendar || []).filter((i) => i.date.slice(0, 10) === today && (i.category === "holiday" || i.category === "roshchodesh")).map((i) => clean(i.title));
  const evText = Array.from(new Set(evs)).join(" · ");
  const autoAnn = bundle ? autoAnnouncements(bundle.calendar, today, tz, schedule).slice(0, Math.max(1, 4 - config.announcements.length - (evText ? 1 : 0))) : [];
  const sponsor = String(config.sponsor || "").trim();
  const dedNames = String(config.dedicationNames || "").split("\n").map((x) => x.trim()).filter(Boolean);
  // écran de la synagogue : téléphone tourné en paysage, ou bouton ; « Fermer » le cache jusqu'au prochain changement d'orientation
  const landscape = useLandscape();
  const [ecran, setEcran] = useState(false);
  const [closed, setClosed] = useState(false);
  useEffect(() => { setClosed(false); }, [landscape]);
  const showEcran = ecran || (landscape && !closed);

  return (
    <div className="page tv-page">
      {showEcran && <Ecran onClose={() => { setEcran(false); setClosed(true); }} />}
      {/* En-tête : date grégorienne et hébraïque, horloge avec secondes, paracha de la semaine */}
      <section className="card tv-head">
        {city && <div className="tv-city">{city}</div>}
        <div className="serif tv-greg">{frenchDate(tz, now)}</div>
        <div className="tv-hdate"><span className="gold">{hd.fr}</span><span className="hebrew">{hd.he}</span></div>
        {todayEvents.length > 0 && <div className="today-band">{todayEvents.map((x) => <span key={x}>{x}</span>)}</div>}
        <div className="num gold-text tv-clock" aria-label={t("Heure")}>{pad(np.h)}:{pad(np.m)}{config.showSeconds !== false && <span className="tv-sec">:{pad(np.s)}</span>}</div>
        {up?.parasha && (
          <div className="tv-par"><span>{t("Paracha")}</span><span className="serif">{parashaName(up.parasha)}</span><span className="hebrew">{up.parasha.hebrew}</span></div>
        )}
        {offline && <div className="muted small">{t("Hors connexion : dernières données enregistrées.")}</div>}
        <button type="button" className="tv-open" onClick={() => setEcran(true)}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 5h18v12H3zM8 21h8M12 17v4" /></svg>
          {t("Écran de la synagogue")}<span className="muted small">{t("ou tournez le téléphone")}</span>
        </button>
      </section>

      <div className="tv-grid">
        {/* Offices : cadre doré, prochain office et compte à rebours */}
        <section className="card tv-prayers">
          <div className="tv-phead">
            <h2 className="serif gold-text">{t("Offices")} <span className="hebrew">תפילות</span></h2>
          </div>
          {config.showCountdown !== false && next && (
            <div className="next-glow tv-next">
              <div className="tv-nlabel">{t("Prochain office")}<br /><b className="serif">{next.label} · {next.t}</b></div>
              <div className="num gold-text tv-cd">{pad(Math.floor(remain / 3600))}:{pad(Math.floor((remain % 3600) / 60))}:{pad(remain % 60)}</div>
            </div>
          )}
          <div className="hair" />
          <OfficeList groups={view} nextId={next?.id} nextT={next?.t} />
          <button className="btn ghost full" onClick={() => go("horaires")}>{t("Les offices des jours suivants")}</button>
        </section>

        {/* Zmanim du jour : liste complète */}
        <section className="card tv-zmanim">
          <div className="card-head"><h2 className="serif gold-text">{t("Zmanim")} <span className="hebrew">זמני היום</span></h2><a className="gold small" href="#/zmanim">{t("Autres jours ›")}</a></div>
          <div className="hair" />
          <ZmanimList day={today} now={now} />
          {!config.validatedByRav && <div className="small muted tv-rav">{t("Méthodes de calcul à faire valider par le Rav.")}</div>}
        </section>

        <div className="tv-side">
          {/* Chabbat : paracha, entrée et sortie, Roch Hodech et prochaine fête */}
          <section className="card tv-shabbat">
            <h2 className="serif gold-text">{t("Chabbat")} <span className="hebrew">שבת</span></h2>
            <div className="hair" />
            {up?.parasha && <div className="tv-pbig"><div className="serif">{parashaName(up.parasha)}</div><div className="hebrew gold">{up.parasha.hebrew}</div></div>}
            <div className="tv-tiles">
              {([["Entrée", "הדלקת נרות", up?.candles], ["Sortie", "הבדלה", up?.havdalah]] as const).map(([fr, he, it]) => (
                <div key={fr} className="tv-tile">
                  <div className="tv-tl">{t(fr)}</div>
                  <div className="num gold-text tv-tv">{hm(it?.date, tz)}</div>
                  <div className="tv-ts"><span>{it ? wdName(it.date, tz) : ""}</span><span className="hebrew">{he}</span></div>
                </div>
              ))}
            </div>
            {/* prochains événements avec leur date, triés comme sur l'écran TV */}
            <div className="tv-cal">
              {Array.from(new Map([...(up?.roshChodesh ? [up.roshChodesh] : []), ...(up?.holidays || []).filter((i) => !/bougie/i.test(i.title))]
                .sort((a, b) => a.date.localeCompare(b.date)).map((i) => [clean(i.title), i] as const)).values()).slice(0, 2).map((i) => (
                <div key={i.title}><div className="tv-rc">{clean(i.title)}</div><div className="tv-rcd">{longDay(i.date, tz)}</div></div>
              ))}
            </div>
            <a className="btn ghost full" href="#/calendrier">{t("Calendrier des fêtes")}</a>
          </section>

          <section className="card tv-ann">
            <h2 className="serif gold-text">{t("Annonces")} <span className="hebrew">הודעות</span></h2>
            <div className="hair" />
            {evText || autoAnn.length || config.announcements.length ? (
              <ul className="tv-annl">
                {evText && <li className="tv-ann-ev">{evText}</li>}
                {autoAnn.map((a) => <li key={a.d + a.name} className="tv-ann-auto"><b>{a.when}</b> : {a.name}{a.detail && <span className="tv-ann-d">{a.detail}</span>}</li>)}
                {config.announcements.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            ) : <div className="tv-empty">{t("Aucune annonce pour le moment")}</div>}
          </section>

          {/* Case à dédier, comme l'écran TV (texte modifiable dans l'administration de l'écran) */}
          <section className={"card tv-sponsor" + (sponsor ? " is-on" : "")}>
            <div className="tv-sp-head"><span className="serif">{sponsor ? t("Dédicace") : t("Espace à dédier")}</span><span className="hebrew">הקדשה</span></div>
            {sponsor ? <div className="tv-sp-text">{sponsor}</div> : (
              <div className="tv-sp-text">{t("Anniversaire, Azkara, Bar Mitsva, mariage… Dédiez cet écran à un proche.")}
                <b className="tv-sp-contact">{config.sponsorContact || t("Contactez M. Zarka, responsable de la synagogue")}</b></div>
            )}
          </section>

          {!LITE && <section className="card cta">
            <div><b className="serif">{t("Soutenir la synagogue")}</b><div className="small muted">{t("Don, cotisation, kibboud, dédicace.")}</div></div>
            <button className="btn" onClick={() => go("dons")}>{t("Faire un don")}</button>
          </section>}
        </div>
      </div>

      {(config.dedication || dedNames.length > 0) && (
        <section className="dedication">
          <div className="hair" />
          {config.dedication && <div className="hebrew gold-text tv-ded">{config.dedication}</div>}
          {config.dedication && dedNames.length > 0 && <div className="ded-sep" aria-hidden="true"><i /><span>✦</span><i /></div>}
          {dedNames.length > 0 && <div className="hebrew gold-text tv-ded">{dedNames.join(" ")}</div>}
        </section>
      )}
      <footer className="site-foot">
        <span>{config.footerLeft}</span>
        <span>{bundle ? t("Mis à jour le {d}", { d: new Date(bundle.generatedAt).toLocaleString(loc(), { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) }) : ""}{offline ? t(" · hors connexion") : ""}</span>
        <span>{config.footerRight}</span>
      </footer>
    </div>
  );
}
