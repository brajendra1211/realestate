/** The Pronesto logo. `tone` is the surface it sits on; a logo uploaded in Website settings wins. */
export function BrandLogo({
  tone = "dark",
  logoUrl,
  alt = "Pronesto",
  className = "h-9",
}: {
  tone?: "dark" | "light";
  logoUrl?: string | null;
  alt?: string;
  className?: string;
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={logoUrl || `/brand/logo-${tone}.svg`} alt={alt} width={131} height={36} className={`w-auto shrink-0 object-contain ${className}`} />
  );
}
