/** Seconds as a running clock: 05:09, or 1:05:09 from an hour on. */
export function clockText(seconds: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const minutes = `${pad(Math.floor(seconds / 60) % 60)}:${pad(seconds % 60)}`;
  return seconds >= 3600 ? `${Math.floor(seconds / 3600)}:${minutes}` : minutes;
}
