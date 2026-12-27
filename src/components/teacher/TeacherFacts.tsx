import { MachineText } from "@/components/MachineText";
import { CRITIQUE_LANGUAGES, MIN_CRITIQUES_FOR_STATS, averagesByLength, hoursText, joinedMonth, languageName, minutesText, parseEducation, safeLink, turnaroundText, type TeacherStats } from "@/lib/profile";
import { getT } from "@/lib/i18n/server";

type Props = {
  name: string;
  joinedAt: string;
  stats: TeacherStats | null;
  education: unknown;
  teachingYears: number | null;
  ensembles: string | null;
  ensemblesTranslated?: string;
  languages: string[];
  links: { id: string; title: string; url: string }[];
};

// Facts about a teacher on their portfolio. Critique-time and speed figures
// appear only after MIN_CRITIQUES_FOR_STATS delivered critiques.
export async function TeacherFacts({ name, joinedAt, stats, education, teachingYears, ensembles, ensemblesTranslated, languages, links }: Props) {
  const t = await getT();
  const delivered = stats?.delivered ?? 0;
  const enough = stats && delivered >= MIN_CRITIQUES_FOR_STATS;
  const schools = parseEducation(education);
  const known = new Set(CRITIQUE_LANGUAGES.map(([c]) => c));
  const shownLinks = links.map((l) => ({ ...l, url: safeLink(l.url) })).filter((l): l is typeof l & { url: string } => !!l.url);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-bold">{t("Critiques")}</h2>
        <dl className="grid grid-cols-2 gap-3 text-sm">
          <Fact label={t("Joined")} value={joinedMonth(joinedAt, t)} />
          <Fact label={t("Critiques completed")} value={String(delivered)} />
          {enough && <Fact label={t("Time spent critiquing")} value={hoursText(stats.studio_seconds, t)} />}
          {enough && stats.median_hours !== null && <Fact label={t("Sends critiques back")} value={turnaroundText(Number(stats.median_hours), t)} />}
        </dl>
        {enough ? (
          averagesByLength(stats).length > 0 && (
            <ul className="space-y-1 text-sm text-zinc-700">
              {averagesByLength(stats).map((a) => (
                <li key={a.minutes}>
                  {t("{n}-minute recordings: about {time} of feedback", { n: a.minutes, time: minutesText(a.avg, t) })}
                </li>
              ))}
            </ul>
          )
        ) : (
          <p className="text-xs text-zinc-500">
            {t("Critique time and speed appear after {name}'s first {n} critiques.", { name, n: MIN_CRITIQUES_FOR_STATS })}
          </p>
        )}
        <p className="text-xs text-zinc-500">{t("Time is the active time spent in the critique Studio.")}</p>
      </section>

      <section className="space-y-3 rounded-xl border border-zinc-200 bg-white p-5">
        <h2 className="text-lg font-bold">{t("Training and experience")}</h2>
        <dl className="space-y-3 text-sm">
          {schools.length > 0 && (
            <div>
              <dt className="text-zinc-500">{t("Education")}</dt>
              {schools.map((e, i) => (
                <dd key={i} className="font-medium">
                  {e.school}
                  {e.degree && <span className="font-normal text-zinc-700">, {e.degree}</span>}
                </dd>
              ))}
            </div>
          )}
          {teachingYears !== null && (
            <div>
              <dt className="text-zinc-500">{t("Teaching experience")}</dt>
              <dd className="font-medium">
                {t(teachingYears === 1 ? "{n} year" : "{n} years", { n: teachingYears })}
              </dd>
            </div>
          )}
          {ensembles && (
            <div>
              <dt className="text-zinc-500">{t("Orchestras, ensembles and organizations")}</dt>
              <dd>
                <MachineText as="div" text={ensembles} translated={ensemblesTranslated} className="whitespace-pre-wrap" />
              </dd>
            </div>
          )}
          {languages.filter((l) => known.has(l)).length > 0 && (
            <div>
              <dt className="text-zinc-500">{t("Critiques in")}</dt>
              <dd className="font-medium">{languages.filter((l) => known.has(l)).map((l) => t(languageName(l))).join(", ")}</dd>
            </div>
          )}
          {schools.length === 0 && teachingYears === null && !ensembles && languages.length === 0 && (
            <dd className="text-zinc-500">{t("Not added yet.")}</dd>
          )}
        </dl>
      </section>

      {shownLinks.length > 0 && (
        <section className="space-y-2 rounded-xl border border-zinc-200 bg-white p-5 md:col-span-2">
          <h2 className="text-lg font-bold">{t("More performances")}</h2>
          <p className="text-xs text-zinc-500">{t("Links open on the site where the video is hosted. Free to watch.")}</p>
          <ul className="space-y-1 text-sm">
            {shownLinks.map((l) => (
              <li key={l.id}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="underline">
                  {l.title} ↗
                </a>
                <span className="ml-2 text-xs text-zinc-500">{new URL(l.url).hostname.replace(/^www\./, "")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-zinc-500">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
