// Barrel re-export. The actual server actions live in ./actions/*.ts (each a
// "use server" module grouped by domain). This file keeps the historical import
// path `@/app/[locale]/actions` working so no consumer needs to change.
export * from "./actions/profile";
export * from "./actions/guides";
export * from "./actions/streak";
export * from "./actions/character";
export * from "./actions/habits";
export * from "./actions/shop";
export * from "./actions/wardrobe";
export * from "./actions/social";
export * from "./actions/social_neighbors";
export * from "./actions/visits";
export * from "./actions/memories";
export * from "./actions/tasks";
export * from "./actions/badges";
export * from "./actions/feedback";
export * from "./actions/meditation";
export * from "./actions/health";
export * from "./actions/sos";
export * from "./actions/goals";
export * from "./actions/vision";
export * from "./actions/push";
export * from "./actions/widget";
