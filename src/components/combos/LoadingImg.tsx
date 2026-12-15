import { useState, type ImgHTMLAttributes } from "react";

/** A picture that shows the moving grey shape in its own box until it has arrived (or failed). */
export function LoadingImg({ className = "", onLoad, onError, ...rest }: ImgHTMLAttributes<HTMLImageElement>) {
  const [done, setDone] = useState(false);
  return (
    <img
      {...rest}
      // a picture the browser already has may be complete before React listens for it
      ref={(el) => { if (el?.complete && el.naturalWidth > 0) setDone(true); }}
      onLoad={(e) => { setDone(true); onLoad?.(e); }}
      onError={(e) => { setDone(true); onError?.(e); }}
      className={`${done ? "" : "img-shimmer "}${className}`}
    />
  );
}
