"use client";

/**
 * Stateful logic for the builder insights system.
 */

import { useMemo } from "react";

import { sortIssues, summarizeIssues } from "./utils";
import type { BuilderInsights, BuilderIssue, BuilderIssueSummary } from "./types";

export interface UseBuilderInsightsResult extends BuilderInsights {
  /** Issues ordered errors → warnings → notes. */
  sorted: BuilderIssue[];
  summary: BuilderIssueSummary;
}

/**
 * Derives display order + counts from a builder's insights.
 *
 * Pass the result of `useMemo(() => get*Insights(...), [...])` so a 1k-row
 * table does not re-run the rules on each unrelated keystroke; the rules walk
 * the config, not the data (the table rules sample rows).
 */
export function useBuilderInsights(insights: BuilderInsights): UseBuilderInsightsResult {
  return useMemo(
    () => ({
      ...insights,
      sorted: sortIssues(insights.issues),
      summary: summarizeIssues(insights.issues),
    }),
    [insights],
  );
}
