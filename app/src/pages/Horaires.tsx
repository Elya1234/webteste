import { loc, t } from "../lib/i18n";
import { useState } from "react";
import { useNow, useSynagogue } from "../lib/synagogue";
import { addDays, hebrewDate, officeView, schedDayGroup, todayIn, weekdayIn } from "../lib/zmanim";
import { OfficeList, ZmanimList } from "./Home";

export function DayStrip({ day, setDay, days = 8 }: { day: string; setDay: (d: string) => void; days?: number }) {
  const { tz } = useSynagogue();
  const today = todayIn(tz);
  return (
    <div className="day-strip" role="tablist">
      {Array.from({ length: days }, (_, i) => addDays(today, i)).map((d) => {
        const x = new Date(d + "T12:00:00Z");
        return (
          <button key={d} role="tab" aria-selected={d === day} className={"day-chip" + (d === day ? " on" : "")} onClick={() => setDay(d)}>
            <span className="small">{d === today ? t("Auj.") : new Intl.DateTimeFormat(loc(), { timeZone: "UTC", weekday: "short" }).format(x)}</span>
            <b className="num">{x.getUTCDate()}</b>
          </button>
        );
      })}
    </div>
  );
}

export default function Horaires() {
  const { config, schedule, tz } = useSynagogue();
  const [day, setDay] = useState(() => todayIn(tz));
  const sched = schedule && config.useSchedule !== false ? schedule.byDate[day] : null;
  const wd = weekdayIn("UTC", new Date(day + "T12:00:00Z"));
  const groups = sched ? [schedDayGroup(sched)] : officeView(config, null, day, wd === 6 ? "shabbat" : wd === 5 ? "friday" : "weekday").filter((g) => g.isToday);
  return (
    <div className="page narrow">
      <DayStrip day={day} setDay={setDay} days={15} />
      <section className="card tv-prayers">
        <h2 className="serif gold-text">{t("Offices")} <span className="hebrew">תפילות</span></h2>
        {groups.length ? <OfficeList groups={groups.map((g) => ({ ...g, isToday: true, title: sched || day === todayIn(tz) ? g.title : new Intl.DateTimeFormat(loc(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(day + "T12:00:00Z")) }))} /> : <div className="muted">{t("Pas d'horaires pour ce jour.")}</div>}
      </section>
      <a className="btn ghost full" href="#/zmanim">{t("Zmanim de ce jour")}</a>
    </div>
  );
}

export function Zmanim() {
  const { config, bundle, tz } = useSynagogue();
  const [day, setDay] = useState(() => todayIn(tz));
  const now = useNow(30000);
  const hd = hebrewDate("UTC", new Date(day + "T12:00:00Z"), null);
  return (
    <div className="page narrow">
      <DayStrip day={day} setDay={setDay} days={30} />
      <section className="card tv-zmanim">
        <h2 className="serif gold-text">{t("Zmanim")} <span className="hebrew">זמני היום</span></h2>
        <div className="small muted cap">{new Intl.DateTimeFormat(loc(), { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" }).format(new Date(day + "T12:00:00Z"))} · {hd.fr} · <span className="hebrew">{hd.he}</span>{bundle && <> · {config.cityLabel || bundle.location.city}</>}</div>
        <div className="hair" />
        <ZmanimList day={day} now={day === todayIn(tz) ? now : undefined} />
        {!config.validatedByRav && <div className="small muted">{t("Méthodes de calcul à faire valider par le Rav.")}</div>}
      </section>
    </div>
  );
}
