import { describe, expect, it, vi } from "vitest";
import { configSchema } from "@gallery/shared";
import { makePhoto } from "../../test/fixtures.ts";
import { ApiError, createApi, startLoad } from "../api.ts";
import { fakeApi } from "./helpers.tsx";

function apiReturning(body: unknown) {
  const fetchImpl = () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
  return createApi({ token: "t", fetch: fetchImpl });
}

const emptyPreview = { files: [], photos: [], aliases: [], commonTags: [], index: [], ledger: [] };
function validData() {
  return { revision: "rev-1", photos: [makePhoto({})], aliases: {}, commonTags: ["sunset"], config: configSchema.parse({}) };
}

describe("admin API response validation", () => {
  it("AC-7.10: a valid load, preview and save body passes through unchanged", async () => {
    const data = validData();
    expect(await apiReturning(data).load()).toEqual(data);
    expect(await apiReturning(emptyPreview).preview({} as never)).toEqual(emptyPreview);
    const saved = { preview: emptyPreview, data };
    expect(await apiReturning(saved).save({} as never)).toEqual(saved);
  });

  it("AC-7.10: a load body with a photo missing its id throws invalid-response", async () => {
    const data = validData();
    const noId: Record<string, unknown> = { ...data.photos[0] };
    delete noId["id"];
    const err = await apiReturning({ ...data, photos: [noId] }).load().catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe("invalid-response");
  });

  it("AC-7.10: an invalid save result or preview throws invalid-response", async () => {
    const data = validData();
    const bad = await apiReturning({ preview: emptyPreview, data: { ...data, revision: 5 } }).save({} as never).catch((e: unknown) => e);
    expect((bad as ApiError).code).toBe("invalid-response");
    const badPreview = await apiReturning({ ...emptyPreview, files: "x" }).preview({} as never).catch((e: unknown) => e);
    expect((badPreview as ApiError).code).toBe("invalid-response");
  });

  it("AC-7.17: a load body whose common tags break the shared schema throws invalid-response", async () => {
    const data = validData();
    for (const commonTags of [undefined, ["Yahoo office"], ["a", "a"], [""]]) {
      const err = await apiReturning({ ...data, commonTags }).load().catch((e: unknown) => e);
      expect((err as ApiError).code, JSON.stringify(commonTags)).toBe("invalid-response");
    }
  });
});

describe("startLoad", () => {
  it("requests the data at once, hands that answer to the first load() and asks again after it", async () => {
    const api = fakeApi([makePhoto({})]);
    const started = startLoad(api);
    expect(api.load).toHaveBeenCalledTimes(1);
    await started.load();
    expect(api.load).toHaveBeenCalledTimes(1);
    await started.load();
    expect(api.load).toHaveBeenCalledTimes(2);
  });

  it("passes a failed first request to the first load(), so a retry can succeed", async () => {
    const api = fakeApi([makePhoto({})]);
    const load = vi.fn(api.load).mockRejectedValueOnce(new ApiError(0, "network", "down"));
    const started = startLoad({ ...api, load });
    await expect(started.load()).rejects.toThrow("down");
    await expect(started.load()).resolves.toMatchObject({ revision: "rev-1" });
  });
});
