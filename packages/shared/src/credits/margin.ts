export type CreditMarginInput = {
  pricePerCreditUsd: number;
  imageCostUsd: number;
  multiple?: number;
};

export type CreditMarginResult = {
  ok: boolean;
  multiple: number;
  floorUsd: number;
  pricePerCreditUsd: number;
  imageCostUsd: number;
};

/**
 * A pack should sell each credit for at least `multiple` times the measured image cost.
 * Callers pass USD amounts. This function does not know FX rates or store commission.
 */
export function creditMarginCheck(input: CreditMarginInput): CreditMarginResult {
  const multiple = input.multiple ?? 3;
  const price = input.pricePerCreditUsd;
  const cost = input.imageCostUsd;
  const floorUsd = cost * multiple;
  const finite = Number.isFinite(price) && Number.isFinite(cost) && Number.isFinite(multiple);
  return {
    ok: finite && multiple > 0 && cost >= 0 && price >= floorUsd && price > 0,
    multiple,
    floorUsd,
    pricePerCreditUsd: price,
    imageCostUsd: cost,
  };
}

/** CAD cents and an explicit FX rate. Returns null when the inputs cannot make a USD price. */
export function pricePerCreditUsd(input: {
  amountCents: number | null;
  credits: number;
  usdPerCad: number | null;
}): number | null {
  if (
    input.amountCents === null ||
    input.usdPerCad === null ||
    !Number.isFinite(input.amountCents) ||
    !Number.isFinite(input.usdPerCad) ||
    input.amountCents <= 0 ||
    input.usdPerCad <= 0 ||
    !Number.isInteger(input.credits) ||
    input.credits <= 0
  ) {
    return null;
  }
  return ((input.amountCents / 100) * input.usdPerCad) / input.credits;
}
