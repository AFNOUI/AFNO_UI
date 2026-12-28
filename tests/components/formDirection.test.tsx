import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { z } from "zod";

import { ReactHookForm } from "@/forms/react-hook-form/ReactHookForm";
import { TanstackForm } from "@/forms/tanstack-forms/TanstackForm";
import { ActionForm } from "@/forms/action-forms/ActionForm";
import { FormDirectionProvider, useFormDirection } from "@/forms/FormDirection";
import type { FormConfig, ReactHookFormZodSchema } from "@/forms/types/types";

/**
 * `FormConfig.dir` must reach two places: the form's own root (so layout and
 * `rtl:` variants mirror) and the fields' portaled popups (select menus,
 * popovers, calendars render under <body>, outside that root). A Radix Select
 * trigger reflects the `dir` it was given, so it shows the value got through.
 */

const config = (dir?: FormConfig["dir"]): FormConfig =>
  ({
    id: "dir-test",
    dir,
    sections: [
      {
        id: "s",
        fields: [
          {
            name: "country",
            type: "select",
            label: "Country",
            options: [
              { label: "Nepal", value: "np" },
              { label: "Oman", value: "om" },
            ],
          },
        ],
      },
    ],
  }) as FormConfig;

const schema = z.object({ country: z.string().optional() });
const noop = () => {};

const shells = {
  rhf: (c: FormConfig) => <ReactHookForm config={c} schema={schema as unknown as ReactHookFormZodSchema} onSubmit={noop} />,
  tanstack: (c: FormConfig) => <TanstackForm config={c} schema={schema} onSubmit={noop} />,
  action: (c: FormConfig) => <ActionForm config={c} schema={schema} onSubmit={noop} />,
};

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute("dir");
});

describe("useFormDirection outside a form shell", () => {
  function Probe() {
    return <span data-dir={useFormDirection() ?? "unset"} />;
  }

  it("follows the page", () => {
    document.documentElement.setAttribute("dir", "rtl");
    const { container } = render(<Probe />);
    expect(container.querySelector("span")?.dataset.dir).toBe("rtl");
  });

  it("reads direction keywords case-insensitively", () => {
    document.documentElement.setAttribute("dir", "RTL");
    const { container } = render(<Probe />);
    expect(container.querySelector("span")?.dataset.dir).toBe("rtl");
  });

  it("skips an invalid dir and uses the next ancestor's", () => {
    document.documentElement.setAttribute("dir", "rtl");
    const { container } = render(
      <div dir="sideways">
        <FormDirectionProvider>
          <Probe />
        </FormDirectionProvider>
      </div>,
    );
    expect(container.querySelector("span")?.dataset.dir).toBe("rtl");
  });

  it("is unset when the page sets no direction", () => {
    const { container } = render(<Probe />);
    expect(container.querySelector("span")?.dataset.dir).toBe("unset");
  });
});

describe("form direction", () => {
  for (const [name, renderShell] of Object.entries(shells)) {
    it(`${name}: dir="rtl" reaches the form root and the select field`, () => {
      const { container } = render(renderShell(config("rtl")));
      const form = container.querySelector("form");
      expect(form?.closest("[dir]")?.getAttribute("dir")).toBe("rtl");
      expect(container.querySelector('[role="combobox"]')?.getAttribute("dir")).toBe("rtl");
    });

    it(`${name}: unset dir adds no dir of its own to the form`, () => {
      const { container } = render(renderShell(config()));
      expect(container.querySelector("form")?.closest("[dir]")).toBeNull();
    });

    it(`${name}: unset dir follows an RTL page (e.g. the site switched to Arabic)`, () => {
      document.documentElement.setAttribute("dir", "rtl");
      const { container } = render(renderShell(config()));
      expect(container.querySelector('[role="combobox"]')?.getAttribute("dir")).toBe("rtl");
    });

    it(`${name}: unset dir follows an RTL wrapper around the form`, () => {
      const { container } = render(<div dir="rtl">{renderShell(config())}</div>);
      expect(container.querySelector('[role="combobox"]')?.getAttribute("dir")).toBe("rtl");
    });

    it(`${name}: picks up a direction change after mount`, async () => {
      const { container } = render(renderShell(config()));
      await act(async () => {
        document.documentElement.setAttribute("dir", "rtl");
        await new Promise((r) => setTimeout(r, 0));
      });
      expect(container.querySelector('[role="combobox"]')?.getAttribute("dir")).toBe("rtl");
    });

    for (const [dir, nextKey] of [["rtl", "ArrowLeft"], ["ltr", "ArrowRight"]] as const) {
      it(`${name}: multi-tab ${dir} — ${nextKey} moves to the next tab`, async () => {
        const tabbed = {
          ...config(dir),
          layout: "multi-tab",
          // Three tabs: with two, wrap-around makes "previous" land on "next" too.
          sections: ["A", "B", "C"].map((title) => ({ ...config().sections[0], id: title, title })),
        } as FormConfig;
        const { container } = render(renderShell(tabbed));
        const tabs = container.querySelectorAll<HTMLElement>('[role="tab"]');
        act(() => tabs[0].focus());
        fireEvent.keyDown(tabs[0], { key: nextKey });
        // Radix moves roving focus on the next tick.
        await act(() => new Promise((r) => setTimeout(r, 0)));
        expect(document.activeElement).toBe(tabs[1]);
      });
    }

    it(`${name}: one shared page observer, however many fields`, () => {
      const Observer = globalThis.MutationObserver;
      let created = 0;
      globalThis.MutationObserver = class extends Observer {
        constructor(cb: MutationCallback) {
          super(cb);
          created++;
        }
      };
      try {
        render(<>{renderShell(config())}{renderShell(config())}</>);
      } finally {
        globalThis.MutationObserver = Observer;
      }
      expect(created).toBeLessThanOrEqual(1);
    });

    it(`${name}: an explicit dir wins over the page's`, () => {
      document.documentElement.setAttribute("dir", "rtl");
      const { container } = render(renderShell(config("ltr")));
      expect(container.querySelector('[role="combobox"]')?.getAttribute("dir")).toBe("ltr");
    });
  }
});
