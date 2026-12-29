import { useCallback, useEffect, useState } from "react";
import { getLockerOffer, type LockerOffer } from "@/services/chuiLockersApi";
import { restaurantApi } from "@/services/restaurantApi";

/** Restaurant account members are not offered lockers. null until the store has said; a guest is never a member. */
export function useRestaurantMember(signedIn: boolean): boolean | null {
  const [member, setMember] = useState<boolean | null>(null);
  useEffect(() => {
    setMember(null);
    if (!signedIn) return;
    let cancelled = false;
    restaurantApi.mine()
      .then((r) => { if (!cancelled) setMember(!!r); })
      .catch(() => { if (!cancelled) setMember(false); });
    return () => { cancelled = true; };
  }, [signedIn]);
  return signedIn ? member : false;
}

/** `loaded` turns true once the store has answered (or failed); until then a saved locker must not be dropped. */
export function useLockerOffer() {
  const [state, setState] = useState<{ loaded: boolean; offer: LockerOffer | null }>({ loaded: false, offer: null });
  const [round, setRound] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void getLockerOffer().then((offer) => {
      if (!cancelled) setState({ loaded: true, offer });
    });
    return () => { cancelled = true; };
  }, [round]);
  const reload = useCallback(() => setRound((n) => n + 1), []);
  return { ...state, reload };
}
