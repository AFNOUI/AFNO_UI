"use client";

import { useEffect } from "react";
import { useTranslation } from "react-i18next";

import { DirectionBoundary } from "@/components/ui/direction";
import appI18n, { preferredLanguage } from "@/lib/i18n";

const RTL_LANGUAGES = ["ar", "he", "fa", "ur"];

let preferenceApplied = false;

export function RtlLayoutProvider({ children }: { children: React.ReactNode }) {
  // Rendered outside I18nextProvider, so the configured instance is passed explicitly.
  const { i18n } = useTranslation(undefined, { i18n: appI18n });

  // Once per page load, after hydration — later changes come from the language selector.
  useEffect(() => {
    if (preferenceApplied) return;
    preferenceApplied = true;
    if (preferredLanguage && preferredLanguage !== appI18n.language) void appI18n.changeLanguage(preferredLanguage);
  }, []);

  useEffect(() => {
    const isRtl = RTL_LANGUAGES.includes(i18n.language);
    document.documentElement.dir = isRtl ? "rtl" : "ltr";
    document.documentElement.lang = i18n.language;
  }, [i18n.language]);

  // Follows <html dir> live so Radix primitives (slider, tabs, menus) mirror too.
  return <DirectionBoundary>{children}</DirectionBoundary>;
}
