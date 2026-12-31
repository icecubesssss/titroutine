/** Tit, the app's mascot: Tiger Boy's head. Decoration only, so screen readers skip it. */
export function TitHead({ size, className = "" }: { size: number; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element -- already small, and it shows before scripts load
  return <img src="/assets/ui/tit.webp" alt="" width={size} height={size} className={`select-none ${className}`} />;
}
