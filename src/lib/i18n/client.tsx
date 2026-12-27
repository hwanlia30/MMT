"use client";

import { createContext, useContext, useEffect, useMemo } from "react";
import type { Locale } from "./config";
import { makeT, type T } from "./translate";

const Ctx = createContext<Locale>("en");

export function I18nProvider({ locale, children }: { locale: Locale; children: React.ReactNode }) {
  // The root layout is static, so the page's language is set here.
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <Ctx.Provider value={locale}>{children}</Ctx.Provider>;
}

export function useT(): T {
  const locale = useContext(Ctx);
  return useMemo(() => makeT(locale), [locale]);
}
