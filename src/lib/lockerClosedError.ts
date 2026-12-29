// The store's two locker refusals (HTTP 409, in the ApiError's `error`): one locker closed or gone, or lockers switched
// off since the page loaded. They come from order creation and from the M-Pesa call on an order that already exists.
export type LockerRefusal = "LOCKER_CLOSED" | "LOCKERS_UNAVAILABLE";

export const isLockerRefusal = (code: unknown): code is LockerRefusal =>
  code === "LOCKER_CLOSED" || code === "LOCKERS_UNAVAILABLE";

/** The store refused to create a locker order. Nothing was created or charged. */
export class LockerRefusedError extends Error {
  constructor(public reason: LockerRefusal, message = "That locker cannot take the order.") {
    super(message);
    this.name = "LockerRefusedError";
  }
}
