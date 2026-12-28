import { describe, expect, it } from "vitest";
import { act, renderHook } from "@testing-library/react";

import { cloneTreeBuilderState } from "@/tree-builder/utils/treeOps";
import { useBuilderHistory } from "@/components/shared/builder-header";

type State = { label: string; render?: () => string };

describe("useBuilderHistory", () => {
    it("undoes and redoes", () => {
        const { result } = renderHook(() => useBuilderHistory({ n: 1 }));
        act(() => result.current.set({ n: 2 }));
        act(() => result.current.undo());
        expect(result.current.state.n).toBe(1);
        act(() => result.current.redo());
        expect(result.current.state.n).toBe(2);
    });

    it("drops functions with the default JSON clone (why the tree builder passes its own)", () => {
        const { result } = renderHook(() =>
            useBuilderHistory<State>({ label: "a", render: () => "custom" }),
        );
        expect(result.current.state.render).toBeUndefined();
    });

    it("keeps functions through set / undo / reset with a function-preserving clone", () => {
        const render = () => "custom";
        const { result } = renderHook(() =>
            useBuilderHistory<State>({ label: "a", render }, { clone: cloneTreeBuilderState }),
        );
        expect(result.current.state.render).toBe(render);

        act(() => result.current.set((prev) => ({ ...prev, label: "b" })));
        expect(result.current.state.render).toBe(render);
        act(() => result.current.undo());
        expect(result.current.state).toMatchObject({ label: "a" });
        expect(result.current.state.render).toBe(render);

        act(() => result.current.reset({ label: "c", render }));
        expect(result.current.state.render).toBe(render);
    });

    it("still isolates history entries from later mutation with a custom clone", () => {
        const { result } = renderHook(() =>
            useBuilderHistory<{ list: string[] }>({ list: ["x"] }, { clone: cloneTreeBuilderState }),
        );
        act(() => result.current.set((prev) => {
            prev.list.push("y"); // updater mutates its private copy
            return prev;
        }));
        act(() => result.current.undo());
        expect(result.current.state.list).toEqual(["x"]);
    });

    it("keeps set / reset stable across renders even with an inline clone", () => {
        const { result, rerender } = renderHook(() =>
            useBuilderHistory({ n: 1 }, { clone: (v) => ({ ...v }) }),
        );
        const { set, reset } = result.current;
        rerender();
        expect(result.current.set).toBe(set);
        expect(result.current.reset).toBe(reset);
    });
});
