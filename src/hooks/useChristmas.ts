import { useLocation } from "react-router-dom";
import { christmasActive } from "@/lib/christmas";

const FLAG = "xmas-preview";
function readFlag(search: string): boolean {
  try {
    if (new URLSearchParams(search).get("xmas") === "1") sessionStorage.setItem(FLAG, "1");
    return sessionStorage.getItem(FLAG) === "1";
  } catch {
    return false;
  }
}

export function useChristmas(): boolean {
  const { pathname, search } = useLocation();
  return christmasActive(pathname, search, new Date(), readFlag(search));
}
