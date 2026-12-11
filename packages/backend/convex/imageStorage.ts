"use node";

import { v } from "convex/values";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalAction } from "./_generated/server";
import { getImageCdnBaseUrl, isMirrorableExternalImageUrl } from "./lib/cdnUrl";
import { mirrorExternalImageToR2 } from "./lib/r2Images";

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>
): Promise<void> {
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      if (current !== undefined) {
        await worker(current);
      }
    }
  });
  await Promise.all(runners);
}

export const mirrorOfferImageInternal = internalAction({
  args: { offerId: v.id("offers") },
  handler: async (ctx, args) => {
    const offer = await ctx.runQuery(internal.offers.getByIdInternal, { id: args.offerId });
    if (!offer || !isMirrorableExternalImageUrl(offer.imageUrl)) {
      return { mirrored: false, skipped: true };
    }

    const mirrored = await mirrorExternalImageToR2(ctx, offer.imageUrl);
    if (!mirrored) {
      return { mirrored: false, skipped: false };
    }

    await ctx.runMutation(internal.offers.patchImageUrlInternal, {
      id: offer._id,
      imageUrl: mirrored.cdnUrl,
      imageSourceUrl: offer.imageSourceUrl || offer.imageUrl,
    });

    return {
      mirrored: true,
      cdnUrl: mirrored.cdnUrl,
      deduplicated: mirrored.deduplicated,
    };
  },
});

export const mirrorMonitorImageInternal = internalAction({
  args: { monitorId: v.id("priceMonitors") },
  handler: async (ctx, args) => {
    const monitor = await ctx.runQuery(internal.monitors.getMonitorByIdInternal, {
      id: args.monitorId,
    });
    if (!monitor || !isMirrorableExternalImageUrl(monitor.imageUrl)) {
      return { mirrored: false, skipped: true };
    }

    const mirrored = await mirrorExternalImageToR2(ctx, monitor.imageUrl);
    if (!mirrored) {
      return { mirrored: false, skipped: false };
    }

    await ctx.runMutation(internal.monitors.patchImageUrlInternal, {
      id: monitor._id,
      imageUrl: mirrored.cdnUrl,
      imageSourceUrl: monitor.imageSourceUrl || monitor.imageUrl,
    });

    return {
      mirrored: true,
      cdnUrl: mirrored.cdnUrl,
      deduplicated: mirrored.deduplicated,
    };
  },
});

export const backfillExternalImagesInternal = internalAction({
  args: {
    batchSize: v.optional(v.number()),
    includeMonitors: v.optional(v.boolean()),
  },
  handler: async (
    ctx,
    args
  ): Promise<{
    offersProcessed: number;
    offersMirrored: number;
    monitorsProcessed: number;
    monitorsMirrored: number;
    failed: number;
  }> => {
    const limit = Math.max(1, Math.min(200, Math.round(args.batchSize ?? 50)));
    const cdnPrefix = `${getImageCdnBaseUrl()}/`;

    const offers: Array<{
      _id: Id<"offers">;
      imageUrl: string;
      imageSourceUrl?: string;
    }> = await ctx.runQuery(internal.offers.listExternalImageOffersInternal, {
      cdnPrefix,
      limit,
    });

    let offersMirrored = 0;
    let monitorsMirrored = 0;
    let failed = 0;

    await runWithConcurrency(offers, 5, async (offer) => {
      const mirrored = await mirrorExternalImageToR2(ctx, offer.imageUrl);
      if (!mirrored) {
        failed++;
        return;
      }
      await ctx.runMutation(internal.offers.patchImageUrlInternal, {
        id: offer._id,
        imageUrl: mirrored.cdnUrl,
        imageSourceUrl: offer.imageSourceUrl || offer.imageUrl,
      });
      offersMirrored++;
    });

    let monitorsProcessed = 0;
    if (args.includeMonitors !== false) {
      const monitors: Array<{
        _id: Id<"priceMonitors">;
        imageUrl: string;
        imageSourceUrl?: string;
      }> = await ctx.runQuery(internal.monitors.listExternalImageMonitorsInternal, {
        cdnPrefix,
        limit,
      });
      monitorsProcessed = monitors.length;

      await runWithConcurrency(monitors, 5, async (monitor) => {
        const mirrored = await mirrorExternalImageToR2(ctx, monitor.imageUrl);
        if (!mirrored) {
          failed++;
          return;
        }
        await ctx.runMutation(internal.monitors.patchImageUrlInternal, {
          id: monitor._id,
          imageUrl: mirrored.cdnUrl,
          imageSourceUrl: monitor.imageSourceUrl || monitor.imageUrl,
        });
        monitorsMirrored++;
      });
    }

    return {
      offersProcessed: offers.length,
      offersMirrored,
      monitorsProcessed,
      monitorsMirrored,
      failed,
    };
  },
});

export const backfillExternalImages = action({
  args: { batchSize: v.optional(v.number()) },
  handler: async (
    ctx,
    args
  ): Promise<{
    offersProcessed: number;
    offersMirrored: number;
    monitorsProcessed: number;
    monitorsMirrored: number;
    failed: number;
  }> => {
    const viewer = await ctx.runQuery(api.users.viewer, {});
    if (!viewer || viewer.role !== "admin") throw new Error("FORBIDDEN");

    return await ctx.runAction(internal.imageStorage.backfillExternalImagesInternal, {
      batchSize: args.batchSize,
      includeMonitors: true,
    });
  },
});
