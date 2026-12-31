"use client";

import type { ReactNode } from "react";

import { DirectionBoundary, useDirection } from "@/components/ui/direction";

import type { FormConfig } from "./types/types";

/** An explicit `dir` wins; unset, the form follows the page's direction. */
export function FormDirectionProvider({ dir, children }: { dir?: FormConfig["dir"]; children: ReactNode }) {
  return <DirectionBoundary dir={dir}>{children}</DirectionBoundary>;
}

/** The enclosing form's direction; outside a form shell, the page's. */
export const useFormDirection: () => FormConfig["dir"] = useDirection;
