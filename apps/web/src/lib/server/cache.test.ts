import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cached, orNull, ReadUnavailableError, withTimeout } from "./cache";

/**
 * These functions stand between a slow database and a wrong answer. A failed
 * read used to resolve to an empty result, which was then cached — so one
 * timeout turned pages that exist into 404s for a minute.
 */
beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("withTimeout", () => {
  it("returns the work's result when it finishes in time", async () => {
    expect(await withTimeout(async () => "done", "test")).toBe("done");
  });

  it("rejects rather than hanging when the work never settles", async () => {
    const pending = withTimeout(() => new Promise(() => {}), "test", 50);
    const outcome =
      expect(pending).rejects.toBeInstanceOf(ReadUnavailableError);
    await vi.advanceTimersByTimeAsync(60);
    await outcome;
  });

  it("rejects with the same error when the work throws, keeping the cause", async () => {
    const cause = new Error("connection refused");
    await expect(
      withTimeout(() => Promise.reject(cause), "test"),
    ).rejects.toMatchObject({ name: "ReadUnavailableError", cause });
  });

  /** A pending timer keeps a serverless instance alive, and billable. */
  it("clears its timer once the work resolves", async () => {
    await withTimeout(async () => "done", "test");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("cached", () => {
  it("runs the work once within the TTL and again after it", async () => {
    const work = vi.fn(async () => "value");
    await cached("ttl", 1_000, work);
    await cached("ttl", 1_000, work);
    expect(work).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1_001);
    await cached("ttl", 1_000, work);
    expect(work).toHaveBeenCalledTimes(2);
  });

  it("keys entries separately", async () => {
    await cached("a", 1_000, async () => "a");
    expect(await cached("b", 1_000, async () => "b")).toBe("b");
  });

  it("does not store a failure: the next call within the TTL retries", async () => {
    const work = vi
      .fn<() => Promise<string[]>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce(["Regulations"]);

    await expect(cached("retry", 60_000, work)).rejects.toThrow("down");
    expect(await cached("retry", 60_000, work)).toEqual(["Regulations"]);
  });

  it("serves the last good value when a refresh fails", async () => {
    await cached("stale", 1_000, async () => "good");
    vi.advanceTimersByTime(1_001);

    const failing = () => Promise.reject(new Error("down"));
    expect(await cached("stale", 1_000, failing)).toBe("good");
  });

  it("shares one read between concurrent callers", async () => {
    const work = vi.fn(async () => "value");
    await Promise.all([
      cached("shared", 1_000, work),
      cached("shared", 1_000, work),
    ]);
    expect(work).toHaveBeenCalledTimes(1);
  });
});

describe("orNull", () => {
  it("turns an unavailable read into null", async () => {
    expect(
      await orNull(Promise.reject(new ReadUnavailableError("test"))),
    ).toBeNull();
  });

  it("does not hide any other error", async () => {
    await expect(orNull(Promise.reject(new Error("bug")))).rejects.toThrow(
      "bug",
    );
  });
});
