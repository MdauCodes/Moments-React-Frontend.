// The four delivery choices: their words, pictures and what "More info" says. Nothing here states opening hours.
import { getDeliveryPartner } from "@/data/deliveryPartners";
import pickupPicture from "@/assets/way-pickup.svg";
import manualPicture from "@/assets/way-manual.svg";
// Placeholder until Chui sends its own picture: swap this one import.
import lockerPicture from "@/assets/way-locker.svg";

export type DeliveryWay = "pickup" | "tuma" | "locker" | "manual";

export const kesWords = (n: number) => "KES " + n.toLocaleString("en-US");

const tumaBoda = getDeliveryPartner("tumaboda");

export const WAYS: { way: DeliveryWay; title: string; text: string; tag: string; price: string; choose: string; picture?: string; logo?: string }[] = [
  { way: "pickup", title: "Pick up at our shop", text: "Weithaga Building, Ukwala Road, OTC, Nairobi CBD", tag: "No delivery fee", price: "", choose: "Choose pickup", picture: pickupPicture },
  { way: "tuma", title: "TumaBoda delivery to my doorstep", text: "A rider brings it to your door. The price depends on your location.", tag: "Most convenient", price: "By location", choose: "Choose TumaBoda", picture: tumaBoda?.photo, logo: tumaBoda?.logo },
  { way: "locker", title: "Chui delivery to a smart locker near you", text: "Collect from a locker near you with a code Chui sends you.", tag: "Affordable", price: "", choose: "Choose a locker", picture: lockerPicture },
  { way: "manual", title: "Manual delivery", text: "For someone outside Nairobi. We send it by courier or sacco.", tag: "Outside Nairobi", price: "Paid to courier", choose: "Choose manual delivery", picture: manualPicture },
];

export interface WayFacts {
  /** null when the store does not offer lockers. */
  lockerFee: number | null;
  lockerCount: number;
  /** null until the store's CBD hand delivery fee has loaded. */
  handDelivery: { feeKes: number; freeFromKes: number } | null;
}

export interface WayInfo {
  steps: string[];
  facts: [string, string][];
  know: string[];
}

/** Lockers: only what Chui itself publishes. Nothing is promised that Chui has not confirmed. */
export function wayInfo(way: DeliveryWay, f: WayFacts): WayInfo {
  if (way === "pickup") {
    return {
      steps: ["You pay, and we pack your order.", "We call you when it is ready.", "You collect it at our shop."],
      facts: [["Price", "No delivery fee"], ["Where", "Weithaga Building, along Ukwala Road, OTC, Nairobi CBD"], ["Good for", "Anyone near town, and large orders"]],
      know: ["Please wait for our call before you come."],
    };
  }
  if (way === "tuma") {
    const hand = f.handDelivery;
    return {
      steps: ["You enter your address and see the exact price.", "You pay, and we pack your order.", "A TumaBoda rider brings it to your door."],
      facts: [["Price", "Depends on your location. You see it before you pay."], ["Where", "Nairobi and nearby. The page tells you at once if your address is too far."], ["Good for", "Getting it at your home, shop or office"]],
      know: [
        ...(hand ? [`In the Nairobi CBD our own team can bring it for ${kesWords(hand.feeKes)}, or free on orders of ${kesWords(hand.freeFromKes)} or more.`] : []),
        "Keep your phone on, so the rider can reach you.",
      ],
    };
  }
  if (way === "locker") {
    return {
      steps: ["You choose a locker near you.", "We pack your order and hand it to Chui.", "Chui sends you a code when it is in the locker.", "You open the locker with the code and take your parcel."],
      facts: [
        ["Price", `${kesWords(f.lockerFee ?? 0)}, the same for every locker`],
        ["Where", `${f.lockerCount} lockers in and around Nairobi`],
        ["Open", "Most lockers are listed as open 24 hours"],
        ["Collect within", "3 days"],
        ["Largest parcel", "61 × 36.5 × 38 cm, up to 25 kg"],
        ["Good for", "When you are not at home, or want to pay less for delivery"],
      ],
      know: ["We need your email for a locker.", "If a large order does not fit, we call you to agree another way.", "If your locker is full, Chui may use the nearest other one.", "If it is not collected in 3 days, it may come back to our shop."],
    };
  }
  return {
    steps: ["You tell us your town and the courier you like.", "We call you to agree the courier and the cost.", "We hand your order to the courier.", "You pay the courier and receive your order."],
    facts: [["Price", "Paid to the courier. It is not in the total here."], ["Where", "Outside Nairobi, anywhere a courier or sacco goes"], ["Good for", "Other towns, and places TumaBoda does not reach"]],
    know: ["We agree the cost with you by phone before we send it."],
  };
}
