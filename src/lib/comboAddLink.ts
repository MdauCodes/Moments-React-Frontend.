import { wantsAutoAdd } from "@/lib/combos";

export interface ComboAddState {
  /** The combo has finished loading. */
  loaded: boolean;
  /** Same test the page's Add to cart button uses to stay disabled (ended, out of stock, not sold). */
  blocked: boolean;
}

/** True when an opened ?add=1 link should put the combo in the cart straight away. */
export function shouldAutoAdd(search: string, state: ComboAddState): boolean {
  return state.loaded && !state.blocked && wantsAutoAdd(search);
}
