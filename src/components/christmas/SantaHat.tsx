import hat from "@/assets/christmas/decor/santa-hat.webp";
import { useChristmas } from "@/hooks/useChristmas";

/** Sits tilted on the top-left of a logo. Parent must be `relative inline-block`. */
export function SantaHat({ className = "h-[50%]" }: { className?: string }) {
  const on = useChristmas();
  if (!on) return null;
  return (
    <img
      src={hat}
      alt=""
      aria-hidden="true"
      width={256}
      height={256}
      loading="eager"
      className={`pointer-events-none absolute -left-[7%] -top-[4%] w-auto -rotate-[18deg] ${className}`}
    />
  );
}
