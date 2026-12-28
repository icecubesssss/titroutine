// Union of the full-screen overlays HomeView can show, one at a time.
export type ActiveOverlay =
  | null
  | "settings"
  | "shop"
  | "neighbor"
  | "timer"
  | "add_habit"
  | "edit_habit";
