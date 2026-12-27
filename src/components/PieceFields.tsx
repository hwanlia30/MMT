"use client";

import { useT } from "@/lib/i18n/client";
import { useId, useState } from "react";
import { didYouMean, suggestComposers, type ComposerName } from "@/lib/composers";

const field = "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm";
const label = "block space-y-1 text-sm font-medium";

export type PieceValue = { composer: string; title: string; movement: string };

// Composer, piece and movement, all typed freely. The composer box suggests
// names as you type and offers "Did you mean …?" for misspellings.
export function PieceFields({
  composers,
  value,
  onChange,
  disabled,
}: {
  composers: ComposerName[];
  value: PieceValue;
  onChange: (value: PieceValue) => void;
  disabled?: boolean;
}) {
  const t = useT();
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);

  const suggestions = value.composer.trim() ? suggestComposers(value.composer, composers) : [];
  const correction = open ? null : didYouMean(value.composer, composers);

  function pick(name: string) {
    onChange({ ...value, composer: name });
    setOpen(false);
  }

  return (
    <div className="space-y-4">
      <div className="relative">
        <label className={label}>
          <span>{t("Composer")}</span>
          <input
            role="combobox"
            aria-expanded={open && suggestions.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            className={field}
            value={value.composer}
            disabled={disabled}
            required
            maxLength={80}
            placeholder={t("Start typing, e.g. Bach or 바흐")}
            onChange={(e) => {
              onChange({ ...value, composer: e.target.value });
              setOpen(true);
              setActive(0);
            }}
            onFocus={() => setOpen(true)}
            // Let a click on a suggestion land before the list closes.
            onBlur={() => setTimeout(() => setOpen(false), 120)}
            onKeyDown={(e) => {
              if (!open || suggestions.length === 0) return;
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => (a + 1) % suggestions.length);
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => (a - 1 + suggestions.length) % suggestions.length);
              } else if (e.key === "Enter") {
                e.preventDefault();
                pick(suggestions[active].name);
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
          />
        </label>
        {open && suggestions.length > 0 && (
          <ul
            id={listId}
            role="listbox"
            className="absolute z-10 mt-1 w-full overflow-hidden rounded-md border border-zinc-200 bg-white text-sm shadow-lg"
          >
            {suggestions.map((c, i) => (
              <li
                key={c.name}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(c.name);
                }}
                onMouseEnter={() => setActive(i)}
                className={`flex cursor-pointer justify-between px-3 py-2 ${i === active ? "bg-zinc-100" : ""}`}
              >
                <span>{c.name}</span>
                {c.nameKo && <span className="text-zinc-500">{c.nameKo}</span>}
              </li>
            ))}
          </ul>
        )}
        {correction && (
          <p className="mt-1 text-sm text-amber-800">
            {t("Did you mean")}{" "}
            <button type="button" onClick={() => pick(correction.name)} className="font-medium underline" disabled={disabled}>
              {correction.name}
            </button>
            {t("? You can also keep what you typed.")}
          </p>
        )}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          <span>{t("Piece")}</span>
          <input
            className={field}
            value={value.title}
            onChange={(e) => onChange({ ...value, title: e.target.value })}
            disabled={disabled}
            required
            maxLength={140}
            placeholder={t("e.g. Violin Concerto in E minor, Op. 64")}
          />
        </label>
        <label className={label}>
          <span>{t("Movement (optional)")}</span>
          <input
            className={field}
            value={value.movement}
            onChange={(e) => onChange({ ...value, movement: e.target.value })}
            disabled={disabled}
            maxLength={70}
            placeholder={t("e.g. I. Allegro molto appassionato")}
          />
        </label>
      </div>
    </div>
  );
}
