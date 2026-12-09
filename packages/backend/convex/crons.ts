import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.interval(
  "collect-sources",
  { minutes: 5 },
  internal.collector.collectAllActiveInternal,
  {}
);

crons.interval(
  "dispatch-channels",
  { minutes: 1 },
  internal.dispatcher.runDispatchRoundInternal
);

crons.interval(
  "relink-failed-offers",
  { minutes: 10 },
  internal.collector.relinkFailedOffersInternal
);

crons.interval(
  "sync-affiliate-sales",
  { hours: 6 },
  internal.salesSync.syncAllSalesInternal
);

crons.interval(
  "check-price-monitors",
  { minutes: 15 },
  internal.monitorWorker.checkDueMonitorsInternal
);

export default crons;
