import { randomUUID } from "node:crypto";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { expect, it } from "vitest";
import "./helpers";

it("cancels only the requested source while the sync queue is paused", async () => {
  const prefix = `test-${randomUUID()}`;
  const previousPrefix = process.env.QUEUE_PREFIX;
  process.env.QUEUE_PREFIX = prefix;
  const connection = new IORedis(process.env.VALKEY_URL!, { maxRetriesPerRequest: null });
  const queue = new Queue("sources-sync", { connection, prefix });
  try {
    const { cancelSourceSyncJobs } = await import("@/lib/queues");
    await queue.pause();
    const target = await queue.add("target", { sourceId: "target" });
    const other = await queue.add("other", { sourceId: "other" });

    expect(await queue.getJobCountByTypes("waiting", "active", "delayed")).toBe(2);
    expect(await cancelSourceSyncJobs("target")).toBe(1);
    expect(await queue.getJob(target.id!)).toBeUndefined();
    expect(await queue.getJob(other.id!)).toBeDefined();
    expect(await queue.isPaused()).toBe(true);
  } finally {
    if (previousPrefix === undefined) delete process.env.QUEUE_PREFIX;
    else process.env.QUEUE_PREFIX = previousPrefix;
    await queue.obliterate();
    await queue.close();
    connection.disconnect();
  }
});
