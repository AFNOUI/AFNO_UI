import fs from "fs";
import path from "path";
import { describe, expect, it } from "vitest";

const REGISTRY = path.join(process.cwd(), "public/registry");

function registryFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return registryFiles(full);
    return entry.name.endsWith(".json") ? [full] : [];
  });
}

describe("shipped registry code", () => {
  // Users install into Vite and other non-Next projects too, where these modules don't exist.
  it("never imports a Next.js-only module", () => {
    const offenders = registryFiles(REGISTRY).filter((file) =>
      /from \\"next\//.test(fs.readFileSync(file, "utf8")),
    );
    expect(offenders.map((file) => path.relative(REGISTRY, file))).toEqual([]);
  });
});
