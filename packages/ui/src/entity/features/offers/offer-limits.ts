/**
 * Offer limit fields, read the way the Platform API reads them.
 *
 * - `maxOfferRedemptions` is a limit per member: how many coupons (or external
 *   offers) one member can be issued from this offer. 0 or a missing value
 *   means unlimited, but the API saves an OMITTED field as 1, so the form
 *   always sends a number and an empty field sends 0.
 * - `maxOfferUses` is how many times one issued coupon can be used. There is
 *   no unlimited: a missing value means 1, and 0 would make the coupon
 *   unusable, so the form leaves an empty field out and refuses 0.
 */

export type OfferLimitParse = { value: number | undefined } | { error: string };

const WHOLE_NUMBER = /^\d+$/;

export const PER_MEMBER_LIMIT_ERROR = "Enter a whole number, or leave empty for unlimited.";
export const USES_PER_COUPON_ERROR = "Enter a whole number of 1 or more, or leave empty for 1.";

/** Form text for the per-member limit: empty when unlimited (0 or missing). */
export function perMemberLimitInput(value: number | null | undefined): string {
  return value == null || value === 0 ? "" : String(value);
}

/** Form text for uses per coupon: empty when missing. */
export function usesPerCouponInput(value: number | null | undefined): string {
  return value == null ? "" : String(value);
}

/** Empty means unlimited and sends 0; otherwise a whole number of 0 or more. */
export function parsePerMemberLimit(raw: string): { value: number } | { error: string } {
  const text = raw.trim();
  if (text === "") return { value: 0 };
  if (!WHOLE_NUMBER.test(text)) return { error: PER_MEMBER_LIMIT_ERROR };
  return { value: Number.parseInt(text, 10) };
}

/** Empty is left out (the API uses 1); otherwise a whole number of 1 or more. */
export function parseUsesPerCoupon(raw: string): OfferLimitParse {
  const text = raw.trim();
  if (text === "") return { value: undefined };
  if (!WHOLE_NUMBER.test(text)) return { error: USES_PER_COUPON_ERROR };
  const value = Number.parseInt(text, 10);
  return value >= 1 ? { value } : { error: USES_PER_COUPON_ERROR };
}

export function formatPerMemberLimit(value: number | null | undefined): string {
  return value == null || value === 0 ? "Unlimited" : `${value} per member`;
}

export function formatUsesPerCoupon(value: number | null | undefined): string {
  return String(value ?? 1);
}
