import { PRIVACY_VERSION } from "@/lib/critiques";
import { getT } from "@/lib/i18n/server";

// DRAFT for the pilot. Replace with text reviewed by counsel (PIPA), then
// change PRIVACY_VERSION in src/lib/critiques.ts.
export default async function PrivacyPage() {
  const t = await getT();
  return (
    <article className="max-w-2xl space-y-4 text-sm leading-relaxed">
      <p className="rounded-md bg-amber-50 p-3 text-amber-900">
        {t("Draft notice for the pilot (version {v}). To be replaced with the final, legally reviewed text.", { v: PRIVACY_VERSION })}
      </p>
      <h1 className="text-2xl font-semibold tracking-tight">{t("Privacy notice")}</h1>
      <h2 className="font-semibold">{t("What we collect")}</h2>
      <p>
        {t("Your name, email address, the performance videos and score files you upload, the information you enter about your audition, and the feedback and ratings exchanged on the service.")}
      </p>
      <h2 className="font-semibold">{t("Why")}</h2>
      <p>
        {t("Only to deliver critiques: your video and score are shared with the instructor assigned to your request, and with VirtuosoConnect staff running the pilot. We measure how the service is used (for example, how long a critique takes) to improve it.")}
      </p>
      <h2 className="font-semibold">{t("Where and for how long")}</h2>
      <p>
        {t("Files are stored privately in Seoul, Korea, and are never public. Submissions and critiques are kept for up to 12 months after delivery. You can withdraw a request before the instructor starts, which deletes its files, or ask us to delete your data at any time.")}
      </p>
      <h2 className="font-semibold">{t("Contact")}</h2>
      <p>{t("Questions or deletion requests: contact the VirtuosoConnect team.")}</p>
    </article>
  );
}
