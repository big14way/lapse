import { PHOTOS } from "@/lib/photos";

/**
 * A photograph filling its parent. Until the file for a slot exists, a drawn
 * texture stands in: a dark field with a faint ledger grid.
 */
export function Photo({
  slot,
  alt,
  grayscale = false,
  position = "center",
  className = "",
}: {
  slot: keyof typeof PHOTOS | string;
  alt: string;
  grayscale?: boolean;
  position?: string;
  className?: string;
}) {
  const src = PHOTOS[slot] ?? null;
  return (
    <div className={`absolute inset-0 overflow-hidden ${className}`}>
      <div
        aria-hidden
        className="absolute inset-0"
        style={{
          background:
            "radial-gradient(120% 90% at 20% 0%, #2a2c44 0%, #14152a 45%, #0e0f1a 100%)",
        }}
      />
      <div
        aria-hidden
        className="absolute inset-0 opacity-[0.22]"
        style={{
          backgroundImage:
            "linear-gradient(rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.35) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage: "radial-gradient(90% 80% at 50% 40%, #000 30%, transparent 100%)",
        }}
      />
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={alt}
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
          style={{ objectPosition: position, filter: grayscale ? "grayscale(1)" : undefined }}
        />
      ) : null}
    </div>
  );
}
