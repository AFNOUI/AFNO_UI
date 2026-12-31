import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render } from "@testing-library/react";
import { z } from "zod";

import { ActionForm } from "@/forms/action-forms/ActionForm";
import { FormTransportProvider } from "@/forms/transport/context";
import type { OptionsQueryAdapter } from "@/forms/transport/types";
import type { FormConfig } from "@/forms/types/types";

/**
 * The options-query port is public, so a consumer adapter can return a fresh
 * `[]` on every render while the first page is pending (`data?.pages ?? []`).
 * The Action multi-value fields re-seed their state when `options` changes, so
 * an unstable empty result used to loop until React threw "Too many re-renders".
 */

let infiniteCalls = 0;
const pendingForever: OptionsQueryAdapter = {
  useAsyncQuery: () => ({ data: undefined, isLoading: true, error: null }),
  useInfiniteQuery: () => {
    infiniteCalls++;
    return { pages: [], isLoading: true, isFetchingNextPage: false, hasNextPage: false, fetchNextPage: () => {} };
  },
};

const config = (type: "infinitemultiselect" | "infinitemulticombobox"): FormConfig =>
  ({
    id: "stability",
    sections: [
      {
        id: "s",
        fields: [
          {
            name: "tags",
            type,
            label: "Tags",
            options: [],
            apiConfig: {
              url: "https://api.example.com/tags",
              method: "GET",
              responseMapping: { dataPath: "data", labelKey: "name", valueKey: "id" },
            },
          },
        ],
      },
    ],
  }) as FormConfig;

const schema = z.object({ tags: z.array(z.string()).optional() });

afterEach(() => {
  cleanup();
  infiniteCalls = 0;
});

describe("infinite options with a pending adapter", () => {
  for (const type of ["infinitemultiselect", "infinitemulticombobox"] as const) {
    it(`${type}: a parent re-render doesn't loop`, () => {
      // The field's error boundary would swallow "Too many re-renders", so
      // count renders instead: one per pass, not React's loop limit.
      const tree = (pass: number) => (
        <FormTransportProvider adapter={pendingForever}>
          <div data-pass={pass}>
            <ActionForm config={config(type)} schema={schema} onSubmit={() => {}} />
          </div>
        </FormTransportProvider>
      );
      const { rerender } = render(tree(1));
      rerender(tree(2));
      expect(infiniteCalls).toBeLessThanOrEqual(4);
    });
  }
});
