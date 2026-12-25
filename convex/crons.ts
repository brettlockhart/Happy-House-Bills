import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.daily(
  "goal-variance-check",
  { hourUTC: 3, minuteUTC: 0 },
  internal.functions.goals.checkVariance,
);

crons.daily(
  "retention-purge",
  { hourUTC: 4, minuteUTC: 0 },
  internal.functions.retention.scheduleRetention,
);

crons.daily(
  "storage-warning-check",
  { hourUTC: 4, minuteUTC: 15 },
  internal.functions.retention.scheduleStorageWarning,
);

crons.daily(
  "settle-up-reminders",
  { hourUTC: 5, minuteUTC: 0 },
  internal.settleUpReminders.checkAndSend,
);

crons.daily(
  "auto-approve-expenses",
  { hourUTC: 6, minuteUTC: 0 },
  internal.functions.expenses.autoApprovePending,
);

crons.weekly(
  "weekly-admin-report",
  { dayOfWeek: "monday", hourUTC: 8, minuteUTC: 0 },
  internal.functions.adminNotifications.sendAdminReport,
);

crons.daily(
  "prune-admin-audit-log",
  { hourUTC: 4, minuteUTC: 30 },
  internal.functions.adminNotifications.pruneAdminAuditLog,
);

export default crons;