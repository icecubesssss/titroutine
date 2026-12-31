import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";

/**
 * A theme colour that also works with an opacity ("text-theme-text/65"): a plain
 * var() can't be faded by Tailwind, which then silently leaves the class out.
 */
const themed = (name: string) =>
  (({ opacityValue }: { opacityValue?: string }) =>
    !opacityValue || opacityValue.startsWith("var(")
      ? `var(${name})`
      : `color-mix(in srgb, var(${name}) calc(${opacityValue} * 100%), transparent)`) as unknown as string;

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    // lib holds class-name data (room bgClass in rooms.ts, …) — without this the
    // classes only referenced there are never generated.
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: themed("--theme-bg"),
        foreground: themed("--theme-text"),
        "earth-bg": themed("--theme-bg"),
        "earth-text": themed("--theme-text"),
        "fire-red": "#FF3B30",
        "earth-brown": themed("--theme-accent"),
        "fire-orange": "#FF9500",
        "theme-bg": themed("--theme-bg"),
        "theme-text": themed("--theme-text"),
        "theme-border": themed("--theme-border"),
        "theme-accent": themed("--theme-accent"),
        "theme-accent-light": themed("--theme-accent-light"),
        "theme-accent-dark": themed("--theme-accent-dark"),
        "theme-card-bg": themed("--theme-card-bg"),
        "theme-card-border": themed("--theme-card-border"),
        "theme-btn-bg": themed("--theme-btn-bg"),
        "theme-btn-text": themed("--theme-btn-text"),
        "theme-btn-border": themed("--theme-btn-border"),
      },
    },
  },
  plugins: [animate],
};
export default config;
