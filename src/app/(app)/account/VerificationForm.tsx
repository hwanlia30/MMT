"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { DOC_BUCKET, DOC_TYPES, MAX_DOC_BYTES, RULES, ruleTitle, type Orchestra, type Rule } from "@/lib/verification";

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";

export function VerificationForm({
  userId,
  orchestras,
  action,
}: {
  userId: string;
  orchestras: Orchestra[];
  action: (formData: FormData) => Promise<void>;
}) {
  const t = useT();
  const [rule, setRule] = useState<Rule>("degree");
  const [orchestra, setOrchestra] = useState("");
  const [documentPath, setDocumentPath] = useState("");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function upload(file: File | undefined) {
    setError("");
    setDocumentPath("");
    if (!file) return;
    if (!DOC_TYPES.includes(file.type)) return setError(t("Upload a PDF, JPG or PNG file."));
    if (file.size > MAX_DOC_BYTES) return setError(t("The document must be 10 MB or smaller."));
    setUploading(true);
    const ext = file.type === "application/pdf" ? "pdf" : file.type === "image/png" ? "png" : "jpg";
    const path = `${userId}/${crypto.randomUUID()}.${ext}`;
    const { error: e } = await createClient().storage.from(DOC_BUCKET).upload(path, file, { contentType: file.type });
    setUploading(false);
    if (e) return setError(t("Could not upload the document. Please try again."));
    setDocumentPath(path);
  }

  return (
    <form action={action} className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">{t("Which of these do you meet?")}</legend>
        {RULES.map((r) => (
          <label key={r} className={`flex items-center gap-2 rounded-md border p-3 text-sm ${rule === r ? "border-zinc-900 bg-zinc-50" : "border-zinc-200"}`}>
            <input type="radio" name="rule" value={r} checked={rule === r} onChange={() => setRule(r)} />
            {ruleTitle(r, t)}
          </label>
        ))}
      </fieldset>

      {rule === "degree" ? (
        <div className="grid gap-3 sm:grid-cols-3">
          <label className={label}>
            <span>{t("School")}</span>
            <input name="school" required maxLength={200} placeholder={t("e.g. Seoul National University")} className={field} />
          </label>
          <label className={label}>
            <span>{t("Degree")}</span>
            <input name="degree" required maxLength={200} placeholder={t("e.g. Bachelor of Music, violin")} className={field} />
          </label>
          <label className={label}>
            <span>{t("Year")}</span>
            <input name="year" required inputMode="numeric" pattern="\d{4}" maxLength={4} placeholder="2015" className={field} />
          </label>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            <span>{t("Orchestra")}</span>
            <select name="orchestra" required value={orchestra} onChange={(e) => setOrchestra(e.target.value)} className={field}>
              <option value="">{t("Choose…")}</option>
              {orchestras.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.city ? ` (${o.city})` : ""}
                </option>
              ))}
              <option value="other">{t("Other (not on the list)")}</option>
            </select>
          </label>
          {orchestra === "other" && (
            <label className={label}>
              <span>{t("Orchestra name")}</span>
              <input name="orchestra_other" required maxLength={200} className={field} />
            </label>
          )}
          {rule === "soloist" ? (
            <label className={label}>
              <span>{t("Date of the performance")}</span>
              <input name="date" type="date" required max={new Date().toISOString().slice(0, 10)} className={field} />
            </label>
          ) : (
            <label className={label}>
              <span>{t("Your position")}</span>
              <input name="position" required maxLength={200} placeholder={t("e.g. Second violin, section member")} className={field} />
            </label>
          )}
          <label className={`${label} sm:col-span-2`}>
            <span>{t("Link to proof")}</span>
            <input
              name="link"
              type="url"
              pattern="https://.+"
              required={!documentPath}
              placeholder={rule === "soloist" ? t("e.g. the concert page or programme") : t("e.g. the orchestra's members page")}
              className={field}
            />
            <span className="block text-xs font-normal text-zinc-500">{t("Or upload a document below instead of a link.")}</span>
          </label>
        </div>
      )}

      <label className={label}>
        <span>{rule === "degree" ? t("Document (optional), e.g. your diploma") : t("Document (instead of a link)")}</span>
        <input type="file" accept={DOC_TYPES.join(",")} onChange={(e) => upload(e.target.files?.[0])} className="block text-sm font-normal" />
        <span className="block text-xs font-normal text-zinc-500">
          {t("PDF, JPG or PNG, up to 10 MB. Only VirtuosoConnect admins can see it, and it is deleted once we decide. Never include ID card numbers.")}
        </span>
      </label>
      <input type="hidden" name="document_path" value={documentPath} />
      {uploading && <p className="text-sm text-zinc-600">{t("Uploading…")}</p>}
      {documentPath && <p className="text-sm text-emerald-800">{t("Document uploaded.")}</p>}
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button disabled={uploading} className="btn-press rounded-md bg-zinc-900 px-4 py-2 text-sm font-medium text-white hover:bg-zinc-700 disabled:opacity-50">
        {t("Ask to be verified")}
      </button>
    </form>
  );
}
