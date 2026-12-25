/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as auth from "../auth.js";
import type * as authAuth from "../authAuth.js";
import type * as authIdentity from "../authIdentity.js";
import type * as authMutations from "../authMutations.js";
import type * as authQueries from "../authQueries.js";
import type * as betterAuth from "../betterAuth.js";
import type * as categories from "../categories.js";
import type * as crons from "../crons.js";
import type * as dateLearning from "../dateLearning.js";
import type * as devBypass from "../devBypass.js";
import type * as functions_activity from "../functions/activity.js";
import type * as functions_adminNotifications from "../functions/adminNotifications.js";
import type * as functions_analytics from "../functions/analytics.js";
import type * as functions_cleanup from "../functions/cleanup.js";
import type * as functions_clerk from "../functions/clerk.js";
import type * as functions_dashboardLayouts from "../functions/dashboardLayouts.js";
import type * as functions_dashboardWidgets from "../functions/dashboardWidgets.js";
import type * as functions_directory from "../functions/directory.js";
import type * as functions_duplicateDetection from "../functions/duplicateDetection.js";
import type * as functions_email from "../functions/email.js";
import type * as functions_expenses from "../functions/expenses.js";
import type * as functions_formatting from "../functions/formatting.js";
import type * as functions_goals from "../functions/goals.js";
import type * as functions_groups from "../functions/groups.js";
import type * as functions_insights from "../functions/insights.js";
import type * as functions_notificationPreferences from "../functions/notificationPreferences.js";
import type * as functions_notifications from "../functions/notifications.js";
import type * as functions_ocr from "../functions/ocr.js";
import type * as functions_ocrOpenRouter from "../functions/ocrOpenRouter.js";
import type * as functions_orgs from "../functions/orgs.js";
import type * as functions_permissions from "../functions/permissions.js";
import type * as functions_predictions from "../functions/predictions.js";
import type * as functions_receiptUpgrades from "../functions/receiptUpgrades.js";
import type * as functions_recurring from "../functions/recurring.js";
import type * as functions_reports from "../functions/reports.js";
import type * as functions_retention from "../functions/retention.js";
import type * as functions_settlements from "../functions/settlements.js";
import type * as functions_shared_constants from "../functions/shared_constants.js";
import type * as functions_subscriptions from "../functions/subscriptions.js";
import type * as functions_teams from "../functions/teams.js";
import type * as functions_uploadReceipt from "../functions/uploadReceipt.js";
import type * as health from "../health.js";
import type * as http from "../http.js";
import type * as lib_html from "../lib/html.js";
import type * as lib_ocrQuota from "../lib/ocrQuota.js";
import type * as lib_resend from "../lib/resend.js";
import type * as membershipQueries from "../membershipQueries.js";
import type * as profileQueries from "../profileQueries.js";
import type * as reports from "../reports.js";
import type * as seedData from "../seedData.js";
import type * as settleUpReminders from "../settleUpReminders.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  auth: typeof auth;
  authAuth: typeof authAuth;
  authIdentity: typeof authIdentity;
  authMutations: typeof authMutations;
  authQueries: typeof authQueries;
  betterAuth: typeof betterAuth;
  categories: typeof categories;
  crons: typeof crons;
  dateLearning: typeof dateLearning;
  devBypass: typeof devBypass;
  "functions/activity": typeof functions_activity;
  "functions/adminNotifications": typeof functions_adminNotifications;
  "functions/analytics": typeof functions_analytics;
  "functions/cleanup": typeof functions_cleanup;
  "functions/clerk": typeof functions_clerk;
  "functions/dashboardLayouts": typeof functions_dashboardLayouts;
  "functions/dashboardWidgets": typeof functions_dashboardWidgets;
  "functions/directory": typeof functions_directory;
  "functions/duplicateDetection": typeof functions_duplicateDetection;
  "functions/email": typeof functions_email;
  "functions/expenses": typeof functions_expenses;
  "functions/formatting": typeof functions_formatting;
  "functions/goals": typeof functions_goals;
  "functions/groups": typeof functions_groups;
  "functions/insights": typeof functions_insights;
  "functions/notificationPreferences": typeof functions_notificationPreferences;
  "functions/notifications": typeof functions_notifications;
  "functions/ocr": typeof functions_ocr;
  "functions/ocrOpenRouter": typeof functions_ocrOpenRouter;
  "functions/orgs": typeof functions_orgs;
  "functions/permissions": typeof functions_permissions;
  "functions/predictions": typeof functions_predictions;
  "functions/receiptUpgrades": typeof functions_receiptUpgrades;
  "functions/recurring": typeof functions_recurring;
  "functions/reports": typeof functions_reports;
  "functions/retention": typeof functions_retention;
  "functions/settlements": typeof functions_settlements;
  "functions/shared_constants": typeof functions_shared_constants;
  "functions/subscriptions": typeof functions_subscriptions;
  "functions/teams": typeof functions_teams;
  "functions/uploadReceipt": typeof functions_uploadReceipt;
  health: typeof health;
  http: typeof http;
  "lib/html": typeof lib_html;
  "lib/ocrQuota": typeof lib_ocrQuota;
  "lib/resend": typeof lib_resend;
  membershipQueries: typeof membershipQueries;
  profileQueries: typeof profileQueries;
  reports: typeof reports;
  seedData: typeof seedData;
  settleUpReminders: typeof settleUpReminders;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  betterAuth: import("@convex-dev/better-auth/_generated/component.js").ComponentApi<"betterAuth">;
};
