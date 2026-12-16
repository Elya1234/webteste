/* Calculs repris de l'écran TV (synagogue-display-theme/assets/synagogue-display.js) :
 * zmanim Hebcal (31 jours en une requête), calendrier (Chabbat, paracha, fêtes), calendrier des offices. */
import { GeoLocation, HDate, HebrewCalendar, Location, Zmanim } from "@hebcal/core";
import { read, write } from "./storage";
import { loc, t, getLang } from "./i18n";
import type { SynaConfig } from "../config";

const BASE = "https://www.hebcal.com";

export type Times = Record<string, string>;
export type CalItem = { title: string; date: string; category: string; hebrew?: string; subcat?: string };
export type Bundle = { generatedAt: string; location: { tzid: string; city: string; country: string }; days: Record<string, Times>; calendar: CalItem[]; local?: boolean };

/* ───────── Catalogue des Zmanim ───────── */
const addMin = (iso: string | undefined, m: number) => (iso ? new Date(new Date(iso).getTime() + m * 60000).toISOString() : null);
const shaaZmanitMin = (t: Times) => (t.sunrise && t.sunset ? (+new Date(t.sunset) - +new Date(t.sunrise)) / 60000 / 12 : null);
const DERIVE: Record<string, (t: Times) => string | null> = {
  chatzot30: (t) => addMin(t.chatzot, 30),
  rt72z: (t) => { const m = shaaZmanitMin(t); return m ? addMin(t.sunset, (72 * m) / 60) : null; }
};
export const CATALOG: Record<string, { fr?: string; short?: string; he: string; m: Record<string, string | null> }> = {
  alot: { fr: "Alot HaShahar", he: "עלות השחר", m: { "alot16.1": "alotHaShachar", alot_bht: "alosBaalHatanya" } },
  misheyakir: { short: "Talit & Téfilines", he: "משיכיר", m: { "mish11.5": "misheyakir", "mish10.2": "misheyakirMachmir" } },
  sunrise: { fr: "Hanetz HaHama", he: "הנץ החמה", m: { sunrise: "sunrise" } },
  shemaMGA: { short: 'Sof Zman Shema M"A', he: "סוף זמן שמע מג״א", m: { "mga16.1": "sofZmanShmaMGA16Point1", mga72: "sofZmanShmaMGA", "mga19.8": "sofZmanShmaMGA19Point8" } },
  shemaGRA: { short: 'Sof Zman Shema GR"A', he: "סוף זמן שמע גר״א", m: { gra: "sofZmanShma", bht: "sofZmanShmaBaalHatanya" } },
  tefilaMGA: { short: 'Sof Zman Tefila M"A', he: "סוף זמן תפילה מג״א", m: { "mga16.1": "sofZmanTfillaMGA16Point1", mga72: "sofZmanTfillaMGA", "mga19.8": "sofZmanTfillaMGA19Point8" } },
  tefilaGRA: { short: 'Sof Zman Tefila GR"A', he: "סוף זמן תפילה גר״א", m: { gra: "sofZmanTfilla", bht: "sofZmanTfilaBaalHatanya" } },
  chatzot: { fr: "Hatsot HaYom", he: "חצות היום", m: { chatzot: "chatzot" } },
  minchaG: { fr: "Minha Guedola", he: "מנחה גדולה", m: { gra: "minchaGedola", mga: "minchaGedolaMGA", chatzot30: null } },
  minchaK: { fr: "Minha Ketana", he: "מנחה קטנה", m: { gra: "minchaKetana", mga: "minchaKetanaMGA" } },
  plag: { fr: "Plag HaMinha", he: "פלג המנחה", m: { gra: "plagHaMincha", bht: "plagHaminchaBaalHatanya" } },
  sunset: { fr: "Shkiat HaHama", he: "שקיעת החמה", m: { sunset: "sunset" } },
  tzeit: { fr: "Tzeit HaKokhavim", he: "צאת הכוכבים", m: { "deg7.083": "tzeit7083deg", "deg8.5": "tzeit85deg", min42: "tzeit42min", min50: "tzeit50min", min72: "tzeit72min" } },
  rt: { fr: "Rabbenou Tam", he: "רבנו תם", m: { rt72: "tzeit72min", rt72z: null } },
  chatzotNight: { fr: "Hatsot Laila", he: "חצות הלילה", m: { chatzotNight: "chatzotNight" } }
};
/* Calcul « Torah-Box », comme l'écran TV (réglage partagé zmanimSource, par défaut) : mêmes méthodes et mêmes arrondis
   que les horaires de Torah-Box. Aube 16,1° · Talit 11° · Chéma et Téfila M"A 16,1° et GR"A · Min'ha Guédola = la plus
   tardive de GR"A et Hatsot + 30 min · Tsèt haKokhavim 8° · Rabbénou Tam 16,1°. Débuts à la minute supérieure,
   fins (Chéma, Téfila, coucher) à la minute inférieure. */
let zmSource = "torahbox";
let zmLoc: { latitude?: number; longitude?: number; tzid: string; city: string } | null = null;
export function setZmanimContext(source: string | undefined, loc: Bundle["location"] | undefined) {
  zmSource = source === "hebcal" ? "hebcal" : "torahbox";
  zmLoc = (loc as typeof zmLoc) || null;
}
const tbCache: Record<string, Record<string, string | null>> = {};
function tbDay(date: string) {
  const l = zmLoc;
  if (!l || l.latitude == null || l.longitude == null || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const key = date + "|" + l.latitude + "|" + l.longitude;
  if (tbCache[key]) return tbCache[key];
  const p = date.split("-").map(Number);
  const z = new Zmanim(new GeoLocation(l.city || "", l.latitude, l.longitude, 0, l.tzid), new Date(p[0], p[1] - 1, p[2], 12), false);
  const r = (d: Date | null, mode: "ceil" | "floor" | "round" = "ceil") => (d && !isNaN(d.getTime()) ? new Date(Math[mode](d.getTime() / 60000) * 60000).toISOString() : null);
  const add = (d: Date, m: number) => new Date(d.getTime() + m * 60000);
  const mg = z.minchaGedola(), m30 = add(z.chatzot(), 30);
  return (tbCache[key] = {
    alot: r(z.alotHaShachar()), misheyakir: r(z.timeAtAngle(11, true)), sunrise: r(z.sunrise(), "round"),
    shemaMGA: r(z.sofZmanShmaMGA16Point1(), "floor"), shemaGRA: r(z.sofZmanShma(), "floor"),
    tefilaMGA: r(z.sofZmanTfillaMGA16Point1(), "floor"), tefilaGRA: r(z.sofZmanTfilla(), "floor"),
    chatzot: r(z.chatzot(), "round"), minchaG: r(mg > m30 ? mg : m30), minchaK: r(z.minchaKetana()), plag: r(z.plagHaMincha()),
    sunset: r(z.sunset(), "floor"), tzeit: r(z.tzeit(8)), rt: r(z.tzeit(16.1)), chatzotNight: r(z.chatzotNight(), "round")
  });
}

export function resolveZman(t: Times | null | undefined, id: string, method: string): string | null {
  if (t && zmSource !== "hebcal") { const tb = tbDay(String(t.sunrise || t.chatzot || "").slice(0, 10)); if (tb && tb[id]) return tb[id]; }
  const def = CATALOG[id];
  if (!t || !def) return null;
  if (!(method in def.m)) method = Object.keys(def.m)[0];
  const key = def.m[method];
  if (key === null) return DERIVE[method] ? DERIVE[method](t) : null;
  return t[key] || null;
}

/* ───────── Dates & fuseaux ───────── */
export const todayIn = (tz: string, d = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export function addDays(ymd: string, n: number) { const d = new Date(ymd + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export const hm = (iso: string | null | undefined, tz: string) =>
  iso ? new Intl.DateTimeFormat(loc(), { timeZone: tz, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso)) : "—";
export function nowParts(tz: string, d: Date) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(d);
  const g = (t: string) => Number(p.find((x) => x.type === t)!.value);
  return { h: g("hour") % 24, m: g("minute"), s: g("second") };
}
export const weekdayIn = (tz: string, d: Date) =>
  ({ Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 } as Record<string, number>)[new Intl.DateTimeFormat("en-US", { timeZone: tz, weekday: "short" }).format(d)];
export const frenchDate = (tz: string, d: Date) =>
  new Intl.DateTimeFormat(loc(), { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(d);
export const wdName = (iso: string, tz: string) => new Intl.DateTimeFormat(loc(), { timeZone: tz, weekday: "long" }).format(new Date(iso));
export const clean = (x: string) => x.normalize("NFC").replace(/[̱̲̣]/g, "");
export const parashaName = (p: CalItem) => clean(p.title).replace(/^Parach?a?h?\s*/i, "");
export const toMin = (t: string) => { const p = t.split(":").map(Number); return p[0] * 60 + p[1]; };
export const validTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/* Le jour hébraïque change au coucher du soleil Hebcal ; sans coucher connu, aucun changement n'est deviné. */
export function hebrewDate(tz: string, now: Date, times: Times | null | undefined) {
  const p = todayIn(tz, now).split("-").map(Number);
  let hd = new HDate(new Date(Date.UTC(p[0], p[1] - 1, p[2], 12)));
  if (times && times.sunset && now >= new Date(times.sunset)) hd = hd.next();
  return { fr: hd.getDate() + " " + hd.getMonthName() + " " + hd.getFullYear(), he: hd.renderGematriya(true) };
}

export function upcoming(cal: CalItem[], tz: string, now: Date) {
  const today = todayIn(tz, now);
  const ymd = (i: CalItem) => i.date.slice(0, 10);
  const future = cal.filter((i) => ymd(i) >= today).sort((a, b) => a.date.localeCompare(b.date));
  const nextOf = (cat: string) => future.find((i) => i.category === cat && ((cat !== "candles" && cat !== "havdalah") || new Date(i.date) >= now));
  return {
    parasha: nextOf("parashat"), candles: nextOf("candles"), havdalah: nextOf("havdalah"),
    roshChodesh: future.find((i) => i.category === "roshchodesh"),
    holidays: future.filter((i) => i.category === "holiday" && ymd(i) <= addDays(today, 30)).slice(0, 5)
  };
}

/* ───────── Hebcal : 30 jours en une requête + calendrier ───────── */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function getJson<T>(url: string, tries = 3): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: "application/json" }, cache: "no-store" });
      if (!r.ok) throw new Error("HTTP " + r.status);
      return (await r.json()) as T;
    } catch (e) {
      if (i + 1 >= tries) throw e;
      await sleep(800 * (i + 1));
    }
  }
}

export const bundleKey = (c: SynaConfig) => "app.bundle.v1." + [getLang(), c.geonameid, c.candleMinutes, c.havdalah, c.elevation].join("|");

/* Secours sans Hebcal : les mêmes calculs (bibliothèque @hebcal/core) faits sur l'appareil, à partir de la
 * position de la synagogue enregistrée lors du dernier accès réussi. Les écrans ne restent jamais vides. */
type Loc = Bundle["location"] & { latitude: number; longitude: number };
const PARIS: Loc = { tzid: "Europe/Paris", city: "Paris", country: "France", latitude: 48.85341, longitude: 2.3488 };
const locKey = (c: SynaConfig) => "app.loc." + c.geonameid;
const LOCAL_KEYS: Record<string, (z: Zmanim) => Date> = {
  alotHaShachar: (z) => z.alotHaShachar(), alosBaalHatanya: (z) => z.alosBaalHatanya(), misheyakir: (z) => z.misheyakir(), misheyakirMachmir: (z) => z.misheyakirMachmir(),
  sunrise: (z) => z.sunrise(), sunset: (z) => z.sunset(), chatzot: (z) => z.chatzot(), chatzotNight: (z) => z.chatzotNight(),
  sofZmanShma: (z) => z.sofZmanShma(), sofZmanShmaMGA: (z) => z.sofZmanShmaMGA(), sofZmanShmaMGA16Point1: (z) => z.sofZmanShmaMGA16Point1(),
  sofZmanShmaMGA19Point8: (z) => z.sofZmanShmaMGA19Point8(), sofZmanShmaBaalHatanya: (z) => z.sofZmanShmaBaalHatanya(),
  sofZmanTfilla: (z) => z.sofZmanTfilla(), sofZmanTfillaMGA: (z) => z.sofZmanTfillaMGA(), sofZmanTfillaMGA16Point1: (z) => z.sofZmanTfillaMGA16Point1(),
  sofZmanTfillaMGA19Point8: (z) => z.sofZmanTfillaMGA19Point8(), sofZmanTfilaBaalHatanya: (z) => z.sofZmanTfilaBaalHatanya(),
  minchaGedola: (z) => z.minchaGedola(), minchaGedolaMGA: (z) => z.minchaGedolaMGA(), minchaKetana: (z) => z.minchaKetana(), minchaKetanaMGA: (z) => z.minchaKetanaMGA(),
  plagHaMincha: (z) => z.plagHaMincha(), plagHaminchaBaalHatanya: (z) => z.plagHaminchaBaalHatanya(),
  tzeit7083deg: (z) => z.tzeit(7.083), tzeit85deg: (z) => z.tzeit(8.5), tzeit42min: (z) => z.sunsetOffset(42, true), tzeit50min: (z) => z.sunsetOffset(50, true), tzeit72min: (z) => z.sunsetOffset(72, true)
};
const localYmd = (d: Date) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

/** Calendrier calculé sur l'appareil (titres en anglais / hébreu : la bibliothèque n'a pas le français). */
export function localEvents(c: SynaConfig, start: Date, end: Date): CalItem[] {
  const loc = read<Loc>(locKey(c)) || PARIS;
  const hloc = new Location(loc.latitude, loc.longitude, false, loc.tzid, loc.city, "");
  const ev = HebrewCalendar.calendar({ start, end, location: hloc, candlelighting: true, sedrot: true, omer: true,
    candleLightingMins: c.candleMinutes, ...(c.havdalah ? { havdalahMins: Number(c.havdalah) } : {}) });
  return ev.map((e) => {
    const t = (e as unknown as { eventTime?: Date }).eventTime;
    return { title: e.render("en"), hebrew: e.render("he-x-nonikud"), category: e.getCategories()[0], date: t ? t.toISOString() : localYmd(e.getDate().greg()) };
  });
}

export function localBundle(c: SynaConfig): Bundle {
  const loc = read<Loc>(locKey(c)) || PARIS;
  const gl = new GeoLocation(loc.city, loc.latitude, loc.longitude, 0, loc.tzid);
  const start = todayIn(loc.tzid);
  const days: Record<string, Times> = {};
  for (let i = -1; i <= 30; i++) {
    const ymd = addDays(start, i), [y, m, d] = ymd.split("-").map(Number);
    const z = new Zmanim(gl, new Date(y, m - 1, d), c.elevation);
    const t: Times = {};
    Object.entries(LOCAL_KEYS).forEach(([k, f]) => { const v = f(z); if (v && !isNaN(+v)) t[k] = v.toISOString(); });
    days[ymd] = t;
  }
  const [y, m, d] = start.split("-").map(Number);
  const calendar = localEvents(c, new Date(y, m - 1, d), new Date(y, m - 1, d + 37));
  return { generatedAt: new Date().toISOString(), location: loc, days, calendar, local: true };
}

export async function buildBundle(c: SynaConfig, tzGuess = "Europe/Paris"): Promise<Bundle> {
  try { return await hebcalBundle(c, tzGuess); }
  catch (e) { if (read(locKey(c)) || c.geonameid === 2988507) return localBundle(c); throw e; }
}

async function hebcalBundle(c: SynaConfig, tzGuess: string): Promise<Bundle> {
  const loc = "geonameid=" + c.geonameid + (c.elevation ? "&ue=on" : "");
  const start = todayIn(tzGuess);
  const z = await getJson<{ location: Bundle["location"]; times: Record<string, Record<string, string>> }>(
    BASE + "/zmanim?cfg=json&" + loc + "&start=" + addDays(start, -1) + "&end=" + addDays(start, 30));
  write(locKey(c), z.location);
  const days: Record<string, Times> = {};
  Object.keys(z.times || {}).forEach((key) => {
    Object.keys(z.times[key]).forEach((d) => { (days[d] = days[d] || {})[key] = z.times[key][d]; });
  });
  const s = todayIn(z.location.tzid);
  const hv = c.havdalah ? "&m=" + c.havdalah : "";
  const url = BASE + "/hebcal?v=1&cfg=json&maj=on&min=on&mod=on&nx=on&mf=on&ss=on&s=on&c=on&M=on&i=off&lg=" + (getLang() === "en" ? "s" : "fr") +
    "&b=" + c.candleMinutes + hv + "&" + loc + "&start=" + s + "&end=" + addDays(s, 37);
  const cal = await getJson<{ items: CalItem[] }>(url).then((j) => j.items || [], () => []);
  return { generatedAt: new Date().toISOString(), location: z.location, days, calendar: cal };
}

/* ───────── Offices : calendrier (synagogue-horaires.json) prioritaire sur la semaine type ───────── */
type SchedSlot = { times?: string[]; note?: string; text?: string };
export type SchedDay = { date: string; title?: string; event?: string; sortieLabel?: string } & Partial<Record<"chaharit" | "minha" | "arvit" | "sortie", SchedSlot>>;
export type Schedule = { source?: string; byDate: Record<string, SchedDay> };
export type OfficeRow = { id: string; label: string; labelHe: string; times: string[]; text?: string; note?: string; counts: boolean };
export type OfficeGroup = { date?: string; title: string; he: string; sub: string; isToday: boolean; rows: OfficeRow[] };

const SROWS: [keyof SchedDay, string, string][] = [["chaharit", "Chaharit", "שחרית"], ["minha", "Minha", "מנחה"], ["arvit", "Arvit", "ערבית"], ["sortie", "", ""]];
const HE_DAY = ["יום ראשון", "יום שני", "יום שלישי", "יום רביעי", "יום חמישי", "ערב שבת", "שבת קודש"];
const GROUPS = [{ key: "weekday", title: "Semaine", he: "חול" }, { key: "friday", title: "Vendredi", he: "ערב שבת" }, { key: "shabbat", title: "Chabbat", he: "שבת" }];

export function schedDayGroup(d: SchedDay, label = ""): OfficeGroup {
  const dt = new Date(d.date + "T12:00:00Z");
  const wdn = new Intl.DateTimeFormat(loc(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(dt);
  const rows: OfficeRow[] = [];
  SROWS.forEach(([k, lab, he]) => {
    const c = d[k] as SchedSlot | undefined; if (!c) return;
    rows.push({ id: d.date + k, label: k === "sortie" ? d.sortieLabel || t("Sortie") : lab, labelHe: he,
      times: (c.times || []).filter(validTime), text: c.text || "", note: c.note || "", counts: k !== "sortie" });
  });
  return { date: d.date, title: label + wdn, he: HE_DAY[dt.getUTCDay()], sub: [d.event, d.title].filter(Boolean).join(" · "), isToday: false, rows };
}

export function officeView(c: SynaConfig, schedule: Schedule | null, today: string, group: string): OfficeGroup[] {
  const sd = schedule && c.useSchedule !== false ? schedule.byDate : null;
  if (sd && sd[today]) {
    return [0, 1].map((i) => sd[addDays(today, i)]).filter(Boolean).map((d, i) => {
      const g = schedDayGroup(d, i === 0 ? t("Aujourd'hui · ") : t("Demain · "));
      g.isToday = i === 0;
      return g;
    });
  }
  // date de chaque groupe (pour le temps de l'office) : aujourd'hui, sinon le prochain jour du groupe
  const nextDate = (key: string) => {
    if (key === group) return today;
    for (let i = 1; i < 8; i++) {
      const d = addDays(today, i), w = new Date(d + "T12:00:00Z").getUTCDay();
      if ((key === "friday" && w === 5) || (key === "shabbat" && w === 6) || (key === "weekday" && w < 5)) return d;
    }
    return today;
  };
  return GROUPS.map((g) => ({
    date: nextDate(g.key),
    title: t(g.title) + (g.key === group ? t(" · aujourd'hui") : ""), he: g.he, sub: "", isToday: g.key === group,
    rows: (c.prayers || []).filter((p) => p.group === g.key).map((p) => ({
      id: p.id, label: p.label, labelHe: p.labelHe, counts: true,
      times: String(p.times || "").split(/[/,;]/).map((x) => x.trim()).filter(validTime)
    }))
  })).filter((g) => g.rows.length);
}

export function nextOffice(view: OfficeGroup[], nowSec: number) {
  const all: { id: string; label: string; t: string; min: number }[] = [];
  view.filter((g) => g.isToday).forEach((g) => g.rows.forEach((p) => { if (p.counts) p.times.forEach((t) => all.push({ id: p.id, label: p.label, t, min: toMin(t) })); }));
  all.sort((a, b) => a.min - b.min);
  return all.find((x) => x.min * 60 > nowSec - 1) || null;
}

/* Temps permis de l'office, comme l'écran TV : Chaharit : Talit & Téfilines → fin de la Tefila (GR"A) ;
   Minha : Minha Guedola → Chkia ; Arvit : Plag HaMinha → Hatsot. Pas de temps pour un office double (« Minha-Arvit »).
   Méthodes de calcul : celles des zmanim de l'écran (réglages partagés). */
const WINDOWS: Record<string, [string, string]> = { chaharit: ["misheyakir", "tefilaGRA"], minha: ["minchaG", "sunset"], arvit: ["plag", "chatzotNight"] };
export function prayerWindow(p: OfficeRow, date: string | undefined, days: Record<string, Times> | undefined, zm: { id: string; method: string }[]): [string, string] | null {
  if (!days || !date || !p.counts) return null;
  const l = p.label.toLowerCase();
  if (/[-\u2011]/.test(l)) return null;
  const key = /cha?harit|shacharit/.test(l) || /chaharit$/.test(p.id) ? "chaharit" : /minh?a/.test(l) ? "minha" : /arvit|maariv/.test(l) ? "arvit" : "";
  const w = WINDOWS[key]; if (!w) return null;
  const m = (id: string) => zm.find((z) => z.id === id)?.method || "";
  const a = resolveZman(days[date], w[0], m(w[0])), b = resolveZman(days[date], w[1], m(w[1]));
  return a && b ? [a, b] : null;
}

/* Annonces automatiques du calendrier juif, comme l'écran TV : ce qui arrive dans les prochains jours.
   Jeûnes : 10 jours avant, avec l'heure de début et de fin (celles de la feuille des horaires si elle les donne).
   Fêtes : 3 semaines avant. Fêtes mineures et Chabbatot spéciaux : 10 jours. Roch Hodech : 7 jours. */
const FAST_FR: [RegExp, string][] = [[/assarah|10\s*t[ée]vet/i, "Jeûne du 10 Tévet"], [/esther/i, "Jeûne d'Esther"], [/guedal|gedal/i, "Jeûne de Guedalia"],
  [/tamm?ou?z|17/i, "Jeûne du 17 Tamouz"], [/b[eé]'?\s*av|tich/i, "Jeûne du 9 Av (Ticha Be'Av)"], [/bekhor|bechor|premiers/i, "Jeûne des premiers-nés"]];
export type AutoAnn = { d: string; when: string; name: string; detail: string };
export function autoAnnouncements(cal: CalItem[], today: string, tz: string, schedule: Schedule | null): AutoAnn[] {
  const out: AutoAnn[] = [], seen: Record<string, 1> = {};
  const dayN = (d: string) => Math.round((+new Date(d + "T12:00:00Z") - +new Date(today + "T12:00:00Z")) / 864e5);
  const p2 = (n: number) => String(n).padStart(2, "0");
  const fastT: Record<string, { start?: string; end?: string }> = {};
  cal.forEach((i) => {
    if (i.category !== "zmanim" || i.subcat !== "fast" || i.date.length <= 10) return;
    const d = i.date.slice(0, 10), k = /fin|end/i.test(i.title) ? "end" : "start";
    (fastT[d] = fastT[d] || {})[k] = hm(i.date, tz);
    if (k === "start" && /T(1[5-9]|2)/.test(i.date)) { const n = addDays(d, 1); (fastT[n] = fastT[n] || {}).start = hm(i.date, tz) + " (la veille)"; }
  });
  cal.forEach((i) => {
    const d = i.date.slice(0, 10), n = dayN(d), tt = clean(i.title), sub = i.subcat || "";
    if (n < 1 || (i.category !== "holiday" && i.category !== "roshchodesh") || sub === "modern" || /bougie|hanouk|chouchan|shushan/i.test(tt)) return;
    const lim = i.category === "roshchodesh" ? 7 : sub === "fast" ? 10 : sub === "major" ? 21 : 10;
    if (n > lim) return;
    let name = tt, detail = "";
    if (sub === "fast") {
      FAST_FR.some(([re, fr]) => (re.test(tt) ? ((name = fr), true) : false));
      const sd = schedule?.byDate[d], st = sd ? [sd.title, sd.event].join(" ") : "";
      const m = st.match(/d[ée]but[^0-9]*(\d{1,2})\s*h\s*(\d{2})[\s\S]*?fin[^0-9]*(\d{1,2})\s*h\s*(\d{2})/i);
      const ft = m ? { start: p2(+m[1]) + ":" + m[2], end: p2(+m[3]) + ":" + m[4] } : fastT[d];
      if (ft && (ft.start || ft.end)) detail = (ft.start ? t("Début") + " " + ft.start : "") + (ft.start && ft.end ? " · " : "") + (ft.end ? t("fin") + " " + ft.end : "");
    }
    const key = name.replace(/\s+[IVX]+(\s*\(.*\))?$/, "").replace(/^Roch H\S*odech/i, "Roch Hodech");
    if (seen[key]) return; seen[key] = 1;
    if (/^Erev/i.test(name) && out.some((o) => o.d === d)) return;
    if (/^Roch H/i.test(name)) name = key;
    const when = n === 1 ? t("Demain") : new Intl.DateTimeFormat(loc(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(d + "T12:00:00Z"));
    out.push({ d, when: when.charAt(0).toUpperCase() + when.slice(1), name, detail });
  });
  return out.sort((a, c) => a.d.localeCompare(c.d));
}
