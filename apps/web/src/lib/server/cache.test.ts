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

  /**
   * Without the pause, every request during a hang starts its own read and
   * waits out the full deadline with a usable answer already in memory.
   */
  it("pauses before retrying once a refresh has failed", async () => {
    const work = vi
      .fn<() => Promise<string>>()
      .mockResolvedValueOnce("good")
      .mockRejectedValue(new Error("down"));
    await cached("pause", 1_000, work);
    vi.advanceTimersByTime(1_001);

    await cached("pause", 1_000, work);
    await cached("pause", 1_000, work);
    expect(work).toHaveBeenCalledTimes(2);

    vi.advanceTimersByTime(10_001);
    await cached("pause", 1_000, work);
    expect(work).toHaveBeenCalledTimes(3);
  });

  it("re-reads when asked for a fresh value, and stores it", async () => {
    await cached("fresh", 60_000, async () => "old");
    const work = async () => "new";

    expect(await cached("fresh", 60_000, work, { fresh: true })).toBe("new");
    expect(await cached("fresh", 60_000, async () => "unused")).toBe("new");
  });

  it("never answers a fresh read with an old value", async () => {
    await cached("strict", 60_000, async () => "old");
    const failing = () => Promise.reject(new Error("down"));

    await expect(
      cached("strict", 60_000, failing, { fresh: true }),
    ).rejects.toThrow("down");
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

  it("stops waiting for a slow read, which still completes", async () => {
    let finish!: (value: string) => void;
    const read = new Promise<string>((resolve) => (finish = resolve));
    const pending = orNull(read, 100);

    await vi.advanceTimersByTimeAsync(101);
    expect(await pending).toBeNull();

    finish("late");
    expect(await read).toBe("late");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("does not hide any other error", async () => {
    await expect(orNull(Promise.reject(new Error("bug")))).rejects.toThrow(
      "bug",
    );
  });
});
