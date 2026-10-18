import { getDatabaseClient } from "./supabase";
import { isExpired, type PlanType } from "./subscription-policy";
import type { UserSubscription } from "./subscription-operations";

// The same database switch is consulted by reserve_usage; never infer access from UI flags.
export async function getEffectiveAccess(subscription: UserSubscription) {
  const { data, error } = await getDatabaseClient().rpc(
    "complimentary_pro_enabled",
  );
  if (error || typeof data !== "boolean")
    throw error || new Error("Courtesy access unavailable");
  const paidPlan: PlanType =
    subscription.status === "active" &&
    !isExpired(subscription.currentPeriodEnd)
      ? subscription.plan
      : "free";
  const complimentaryPro = data && paidPlan !== "elite";
  return {
    currentPlan: complimentaryPro ? ("pro" as const) : paidPlan,
    complimentaryPro,
  };
}
