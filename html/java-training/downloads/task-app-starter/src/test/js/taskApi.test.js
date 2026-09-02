import { describe, expect, it, vi } from "vitest";
import { createTask, normalizeTitle } from "../../main/resources/static/taskApi.js";

describe("normalizeTitle", () => {
  it("trims whitespace", () => {
    expect(normalizeTitle("  設計  ")).toBe("設計");
  });

  it("rejects blank title", () => {
    expect(() => normalizeTitle("   ")).toThrow("title is required");
  });

  // TODO Exercise 1: Add a test that rejects a title longer than 100 characters.
});

it("posts normalized task title", async () => {
  const fetcher = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => ({ id: 1, title: "設計", completed: false })
  });

  await createTask("  設計  ", fetcher);

  expect(fetcher).toHaveBeenCalledWith("/api/tasks", expect.objectContaining({
    method: "POST",
    body: JSON.stringify({ title: "設計" })
  }));
});