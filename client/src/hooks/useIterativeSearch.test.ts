import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { useIterativeSearch } from "./useIterativeSearch";

interface Item {
  id: string;
  name: string;
}

describe("useIterativeSearch", () => {
  it("loads pages, supports nextPage/prevPage pagination, and filters matches", async () => {
    const page1: Item[] = Array.from({ length: 4 }, (_, i) => ({
      id: `p1-${i}`,
      name: i % 2 === 0 ? `Match ${i}` : `Other ${i}`,
    }));
    const page2: Item[] = [{ id: "p2-0", name: "Final Item" }];

    const fetchFunction = vi.fn().mockImplementation(async (page: number) => {
      if (page === 1) return { status: "success", data: page1 };
      return { status: "success", data: page2 };
    });

    const { result } = renderHook(() =>
      useIterativeSearch<Item>({
        fetchFunction,
        searchQuery: "",
        filterFunction: (item, q) => item.name.toLowerCase().includes(q.toLowerCase()),
        pageSize: 4,
      })
    );

    await waitFor(() => {
      expect(result.current.items).toHaveLength(4);
    });
    expect(result.current.hasMore).toBe(true);
    expect(result.current.hasPrev).toBe(false);

    act(() => {
      result.current.nextPage();
    });

    await waitFor(() => {
      expect(result.current.currentPage).toBe(1);
      expect(result.current.items).toEqual(page2);
    });
    expect(result.current.hasPrev).toBe(true);
    expect(result.current.hasMore).toBe(false);

    act(() => {
      result.current.prevPage();
    });
    expect(result.current.currentPage).toBe(0);
    expect(result.current.items).toEqual(page1);
  });

  it("iteratively fetches across server pages when searchQuery filters out items", async () => {
    const fetchFunction = vi.fn().mockImplementation(async (page: number) => {
      if (page === 1) {
        return {
          status: "success",
          data: [
            { id: "1", name: "Skip A" },
            { id: "2", name: "Match 1" },
            { id: "3", name: "Skip B" },
            { id: "4", name: "Skip C" },
            { id: "5", name: "Skip D" },
            { id: "6", name: "Skip E" },
            { id: "7", name: "Skip F" },
            { id: "8", name: "Skip G" },
          ],
        };
      }
      return {
        status: "success",
        data: [
          { id: "9", name: "Match 2" },
          { id: "10", name: "Skip H" },
        ],
      };
    });

    const { result } = renderHook(() =>
      useIterativeSearch<Item>({
        fetchFunction,
        searchQuery: "Match",
        filterFunction: (item, q) => item.name.toLowerCase().includes(q.toLowerCase()),
        pageSize: 2,
      })
    );

    await waitFor(() => {
      expect(result.current.items).toEqual([
        { id: "2", name: "Match 1" },
        { id: "9", name: "Match 2" },
      ]);
      expect(result.current.serverExhausted).toBe(true);
    });
  });

  it("restarts an active search when resetKey changes", async () => {
    let allowMatch = false;
    const fetchFunction = vi.fn().mockResolvedValue({
      status: "success",
      data: [{ id: "1", name: "Tagged" }],
    });

    const { result, rerender } = renderHook(
      ({ resetKey }) =>
        useIterativeSearch<Item>({
          fetchFunction,
          searchQuery: "work",
          filterFunction: () => allowMatch,
          pageSize: 2,
          resetKey,
        }),
      {
        initialProps: { resetKey: 0 },
      }
    );

    await waitFor(() => {
      expect(result.current.serverExhausted).toBe(true);
    });
    expect(result.current.items).toEqual([]);

    // Simulate tag lookup becoming available and updating resetKey
    allowMatch = true;
    rerender({ resetKey: 1 });

    await waitFor(() => {
      expect(result.current.items).toEqual([{ id: "1", name: "Tagged" }]);
    });
  });
});
