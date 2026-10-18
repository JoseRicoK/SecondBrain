import { getEffectiveAccess } from "@/lib/complimentary-pro";
import { getUserProfile } from "@/lib/subscription-operations";

import {
  PLAN_LIMITS,
  isExpired,
  type PlanType,
  type PlanLimits,
} from "@/lib/subscription-policy";
export {
  PLAN_LIMITS,
  isExpired,
  type PlanType,
  type PlanLimits,
} from "@/lib/subscription-policy";

// Verificar si el usuario puede usar una característica específica
export async function canUseFeature(
  uid: string,
  feature: keyof PlanLimits,
): Promise<boolean> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile) return false;

    const { currentPlan } = await getEffectiveAccess(profile.subscription);
    const limits = PLAN_LIMITS[currentPlan];
    return limits[feature] as boolean;
  } catch (error) {
    console.error("❌ [Subscription] Error verificando característica:", error);
    return false; // En caso de error, denegar acceso
  }
}

// Verificar si el usuario puede crear más transcripciones
export async function canCreateTranscription(
  uid: string,
  currentCount: number,
): Promise<boolean> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile) return false;

    const { currentPlan } = await getEffectiveAccess(profile.subscription);
    const limits = PLAN_LIMITS[currentPlan];

    // -1 significa ilimitado
    if (limits.maxTranscriptions === -1) return true;

    return currentCount < limits.maxTranscriptions;
  } catch (error) {
    console.error(
      "❌ [Subscription] Error verificando límite de transcripciones:",
      error,
    );
    return false;
  }
}

// Verificar si el usuario puede gestionar más personas
export async function canManageMorePeople(
  uid: string,
  currentCount: number,
): Promise<boolean> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile) return false;

    const { currentPlan } = await getEffectiveAccess(profile.subscription);
    const limits = PLAN_LIMITS[currentPlan];

    // -1 significa ilimitado
    if (limits.maxPeopleManagement === -1) return true;

    return currentCount < limits.maxPeopleManagement;
  } catch (error) {
    console.error(
      "❌ [Subscription] Error verificando límite de personas:",
      error,
    );
    return false;
  }
}

// Obtener el plan efectivo del usuario (considerando si está activo)
export async function getEffectivePlan(uid: string): Promise<PlanType> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile) return "free";

    return (await getEffectiveAccess(profile.subscription)).currentPlan;
  } catch (error) {
    console.error("❌ [Subscription] Error obteniendo plan efectivo:", error);
    return "free";
  }
}

// Verificar si el usuario necesita actualizar su suscripción
export async function needsSubscriptionUpgrade(uid: string): Promise<boolean> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile) return true;

    const { currentPlan } = await getEffectiveAccess(profile.subscription);
    return profile.subscription.plan !== "free" && currentPlan === "free";
  } catch (error) {
    console.error(
      "❌ [Subscription] Error verificando necesidad de upgrade:",
      error,
    );
    return true;
  }
}

// Verificar si el usuario puede enviar mensajes de chat personal
export async function canSendPersonalChatMessage(
  uid: string,
  currentMonthUsage: number,
): Promise<boolean> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile) return false;

    const { currentPlan } = await getEffectiveAccess(profile.subscription);
    const limits = PLAN_LIMITS[currentPlan];

    // -1 significa ilimitado
    if (limits.personalChatMessages === -1) return true;

    return currentMonthUsage < limits.personalChatMessages;
  } catch (error) {
    console.error(
      "❌ [Subscription] Error verificando límite de chat personal:",
      error,
    );
    return false;
  }
}

// Verificar si el usuario puede enviar mensajes de chat con personas
export async function canSendPersonChatMessage(
  uid: string,
  currentMonthUsage: number,
): Promise<boolean> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile) return false;

    const { currentPlan } = await getEffectiveAccess(profile.subscription);
    const limits = PLAN_LIMITS[currentPlan];

    // -1 significa ilimitado
    if (limits.personChatMessages === -1) return true;

    return currentMonthUsage < limits.personChatMessages;
  } catch (error) {
    console.error(
      "❌ [Subscription] Error verificando límite de chat con personas:",
      error,
    );
    return false;
  }
}

// Verificar si el usuario puede acceder a estadísticas
export async function canAccessStatistics(
  uid: string,
  currentMonthAccess: number,
): Promise<boolean> {
  try {
    const profile = await getUserProfile(uid);
    if (!profile) return false;

    const { currentPlan } = await getEffectiveAccess(profile.subscription);
    const limits = PLAN_LIMITS[currentPlan];

    // -1 significa ilimitado
    if (limits.statisticsAccess === -1) return true;

    // 0 significa sin acceso
    if (limits.statisticsAccess === 0) return false;

    return currentMonthAccess < limits.statisticsAccess;
  } catch (error) {
    console.error(
      "❌ [Subscription] Error verificando acceso a estadísticas:",
      error,
    );
    return false;
  }
}
