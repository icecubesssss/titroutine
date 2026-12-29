// Lets node run the app's TypeScript as is: "./game" and "@/lib/x" find their .ts file.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";

const src = new URL("../src/", import.meta.url);
registerHooks({
  resolve(specifier, context, next) {
    if (/^(\.|@\/)/.test(specifier) && !/\.\w+$/.test(specifier)) {
      const url = specifier.startsWith("@/")
        ? new URL(`${specifier.slice(2)}.ts`, src)
        : new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(url)) return next(url.href, context);
    }
    return next(specifier, context);
  },
});
