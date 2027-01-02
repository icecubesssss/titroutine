# CLAUDE.md — Titroutine

Cozy habit tracker + virtual companion. The mascot is **Tít** = Tiger Boy (`components/ui/TitHead.tsx`, app icons). Turborepo monorepo. The app code
is all in `apps/web` (Next.js 16 App Router, React 19, Supabase, Tailwind).

## Start here

- **How to work in this repo, and how to read it quickly:** `docs/quy-trinh.md`.
- **Find code:** `grep -n <word> PROJECT_MAP.md` first (generated: every file's purpose and
  exports, and which files touch which table). Refresh with `npm run map` after adding or
  moving files.
- **Delegating** to Claude sub-agents and Gemini workers (`scripts/gemini/tho.py`):
  `docs/goi-agent.md`. The user likes independent parts to be handed out this way.
- Reply to the user in Vietnamese.

## Commands

```bash
npm run dev                       # turbo -> next dev (all workspaces)
cd apps/web && npm run build      # build + typecheck (the real verification)
cd apps/web && npm test           # streak rules (tests/*.test.ts, plain node)
```

- `npm run lint` is **broken** (`next lint` was removed in Next 16). Rely on
  `next build`, which runs the TypeScript check.

## Architecture (read this before changing data flow)

- **Server-driven, no client data store.** There is no Zustand/localStorage for
  app data. The home page is a server component that calls `getDashboard()`;
  mutations are Server Actions. Client components hold only UI state + optimistic
  mirrors of server data.
- **Auth + locale live in `middleware.ts`**: refreshes the Supabase session,
  runs next-intl routing, and gates routes (no session → `/<locale>/login`).
- **Today/streaks are timezone-aware**: computed in the user's IANA timezone
  (captured client-side on first load), never UTC.
- **The streak is derived from history, never incremented.** Rules are pure in
  `lib/streak.ts`; `lib/streak_server.ts` reads/saves. Call `settleStreak` after
  anything that adds or removes activity, and `checkpointStreak` before changing a
  habit's schedule or type. State (base, frozen days, vacations, slips) is in
  `profiles.preferences.streak_state`. `current_streak` and `last_active_date` are
  only a cache; the latter is the last day the streak is *safe through*. Days with
  nothing scheduled are not misses.
- **Single source of truth for pet stage = `ratchetStage(stored, streak)`** in
  `lib/game.ts` (= `max(stored pet_stage, stageFromStreak(streak))`). The streak
  sets a floor via `STAGE_STREAK_THRESHOLDS`, but evolution **never reverses** — a
  broken streak keeps the stage already reached. Both the server (`pet_stage`
  column) and the UI go through `ratchetStage`. Do NOT reintroduce an EXP-based
  stage. `total_exp`/`coins` are economy only.
- **A goal's steps are ordinary tasks** (`tasks.goal_id`; `parent_id` for a split step,
  `period` for week/month ones, whose deadline is the period's last day). Progress is
  derived in `lib/goals.ts` from the leaf steps, or from `goal_logs` for number goals;
  nothing is stored. `tasks.completed_at` and `tasks.started_at` are set by triggers, never by the app.
  Every clock on a running task (web card, extension, AgentPet) counts up from `started_at`.
- **Push notifications:** `pg_cron` in Supabase calls `api/push/cron` every 15 minutes; when to
  send is pure in `lib/reminders.ts`, sending is in `lib/push_server.ts` (service role: only pass
  it user ids that were verified). Neighbour events go out right away through `after()`.
  `public/sw.js` only shows notifications, it caches nothing. Keys: `npm run push:keys`.
- **Browser extension** in `extension/` (plain JS, no build) talks to `api/widget` with the app's
  cookies: habits, tasks, check-in, SOS log, meditation (`sitting.js`, ended and saved by `background.js`), focus timer (`focus.js`), site blocking (`background.js`), the garden and verses (`scene.js`), and `bridge.js`,
  which reads the app's own focus timer from localStorage. Bump its version and run
  `npm run extension:zip` after a change: users download that file from Settings.
- **iPhone/iPad widget** = a script for the app Scriptable (`lib/widget_script.ts`), copied from
  Settings. It signs in to `api/widget` with a key whose hash is in `preferences.widget_key`; those
  requests run as `actingUser` with the service role, so only call actions there that filter by user id.
- **Visits render the host's room, always.** `visit_sessions` stores
  `visitor_id`/`host_id`; "I go over" makes me the visitor, "I invite you over"
  makes me the host. `getDashboard` resolves the row into `activeVisit` with a
  `partner` field, so the UI never has to work out which side it is on.
- **Co-op rewards are never written to another user's profile.** `sendCoopAction`
  pays the actor immediately and leaves an unclaimed `coop_interactions` row; the
  target collects it with `claimCoopsAction` next time they open the app (same
  pattern as `social_vibes`).

---

## Complete File Map

### Core Data Layer
| Concern | File | Lines |
|---|---|---|
| DB schema (source of truth) | `packages/database/schema.sql` | ~183 |
| DB migrations | `packages/database/migrations/*.sql` | varies |
| Manual clean-up (inactive accounts) | `packages/database/maintenance/*.sql` | run by hand in the SQL editor |
| Server data fetch (`getDashboard`) | `apps/web/src/lib/data.ts` | ~250 |
| All server mutations (barrel) | `apps/web/src/app/[locale]/actions.ts` | ~11 |
| Server mutations by domain | `apps/web/src/app/[locale]/actions/{profile,character,habits,badges,shop,wardrobe,meditation,health,streak,sos,feedback,social,social_neighbors,visits,memories,tasks,goals,vision,push}.ts` + `_shared.ts` | 30–335 ea |
| Auth actions (signIn/signUp/signOut) | `apps/web/src/app/[locale]/login/actions.ts` | ~70 |
| TypeScript types (`DashboardData`, `Task`, `ProfileSummary`, etc.) | `apps/web/src/lib/types.ts` | ~116 |
| Streak rules (pure) / reading + saving them | `apps/web/src/lib/streak.ts` / `streak_server.ts` | ~240 / ~290 |
| Pure game rules (freezes, stage, coins) | `apps/web/src/lib/game.ts` | ~206 |
| Supabase client (browser) | `apps/web/src/utils/supabase/client.ts` | ~10 |
| Supabase client (server) | `apps/web/src/utils/supabase/server.ts` | ~30 |

### Pages & Routing
| Route | File |
|---|---|
| Home (server component → HomeView) | `apps/web/src/app/[locale]/page.tsx` |
| Yearly goals + vision board (`?year=`, `?user=` for a neighbour) | `apps/web/src/app/[locale]/(pages)/goals/page.tsx` |
| Login | `apps/web/src/app/[locale]/login/page.tsx` |
| Analytics | `apps/web/src/app/[locale]/analytics/page.tsx` |
| Meditation / Health / SOS | `apps/web/src/app/[locale]/(pages)/{meditation,health,sos}/page.tsx` |
| Frame of those pages and goals (left bar, phone bottom bar, toaster) | `apps/web/src/app/[locale]/(pages)/layout.tsx` → `components/shell/AppShell.tsx`; each page scrolls in `shell/Page.tsx` |
| Email report API | `apps/web/src/app/api/send-report/route.ts` |
| Layout (locale wrapper) | `apps/web/src/app/[locale]/layout.tsx` |
| Middleware (auth + locale) | `apps/web/src/middleware.ts` |

### Main UI Component — HomeView (~1170 lines)
`apps/web/src/components/home/HomeView.tsx` is the **home-screen orchestrator**.
It owns the shared state (coins, wardrobe, badges, `activeTab`, companion drag,
modal routing) and renders the companion's room inline.
**Where to edit what**:
- Habits list / week header / task board → `HabitsPanel.tsx`
- Auto-hide toolbars, timezone capture, companion action → `components/home/hooks/use*.ts`
- The room (sprite, HUD, badges) is still inline in HomeView. Features that are not
  used daily live in `MoreSheet.tsx` (phone: "More" tab, desktop: the room's ☰).
- Mobile: the room is the base screen; the habits/tasks panel is an overlay
  (`isMobilePanelOpen`). Phones get a deliberately reduced UI: 4 bottom tabs, one
  tap to mark a habit (box) or move a task (▶ / ✓), calendar tools behind the 📅 button (`isSimple` in
  HabitsPanel). Don't add a control there without taking one away.

### Component Map (by feature)

#### Companion
| Component | File | Purpose |
|---|---|---|
| CharacterCompanion | `components/pet/CharacterCompanion.tsx` | Sprite-sheet renderer driven by `lib/characters.ts` |
| CharacterAccessories | `components/pet/CharacterAccessories.tsx` | Hats/glasses/scarves pinned to `lib/wardrobeAnchors.ts` |
| WardrobeTab | `components/home/WardrobeTab.tsx` | Shop tab: buy + wear clothes (`lib/wardrobe.ts`) |

#### Habit System
| Component | File | Purpose |
|---|---|---|
| HabitModal | `components/home/HabitModal.tsx` | Create/edit habit form |
| HabitMarkBox | `components/home/HabitMarkBox.tsx` | The box to tap, for today and for each day of the week |
| TimerModal | `components/home/TimerModal.tsx` | Focus timer for timer-type habits |
| CelebrationModal | `components/home/CelebrationModal.tsx` | Completion celebration |

#### Task System
| Component | File | Purpose |
|---|---|---|
| TaskBoard | `components/tasks/TaskBoard.tsx` | Kanban board (todo/in_progress/done) with drag-and-drop |
| TaskList | `components/tasks/TaskList.tsx` | Phone view of the tasks, and the "List" view on a computer (`isDetailed`, never opens the focus screen): Pending / In progress / Done tabs; ▶ starts, ✓ finishes, ↩ or the green ✓ goes back to pending |
| TaskDrawer | `components/tasks/TaskDrawer.tsx` | Create/edit task form (modal) |

#### Other modules
| Component | File | Purpose |
|---|---|---|
| MeditationView | `components/meditation/MeditationView.tsx` | Meditation timer + history |
| HealthView | `components/health/HealthView.tsx` | Weight + body metrics |
| SosView | `components/sos/SosView.tsx` | SOS recovery (tabs in `components/sos/`) |
| FloatingPomodoro | `components/focus/FloatingPomodoro.tsx` | Focus screen: full screen on every device, or a small pill when minimized; Pomodoro + YouTube/ambient audio. The timer survives a reload (`lib/focus_session.ts`). Opens by itself on phones only |
| PushSettings / PushSetupHelp / PushNudge / PushSync | `components/push/*` | Notification settings, "is it set up?" check + how-to, offer on the home screen, silent re-registration |
| VinylPlayer / FocusIntro | `components/focus/{VinylPlayer,FocusIntro}.tsx` | The timer drawn as a record; short intro before a fresh focus session |
| GoalsView (+ GoalCard, GoalSteps, StepSheet, GoalForm…) | `components/goals/*` | Yearly goals page; optimistic changes through `patchGoals` in `goal_ui.ts` |
| VisionBoard | `components/goals/VisionBoard.tsx` | Year's photos, theme and letter (upload: `lib/vision_upload.ts`) |
| YearReview | `components/analytics/YearReview.tsx` | Year in review on the analytics page (`?year=`; data: `getYearReview`) |
| FeedbackChat | `components/feedback/FeedbackChat.tsx` | Chat with the developer |

#### Social
| Component | File | Purpose |
|---|---|---|
| NeighborVisitModal | `components/social/NeighborVisitModal.tsx` | Neighbour browser + "go over" / "invite over" |
| VisitLayer | `components/social/VisitLayer.tsx` | In-room visit banner, co-op dock, co-op reward claim |

#### Home layout / overlays (extracted from HomeView)
| Component | File | Purpose |
|---|---|---|
| HabitsPanel | `components/home/HabitsPanel.tsx` | Bottom half: habit list + weekly mood grid + task board (pure view, callbacks from HomeView) |
| (type) ActiveOverlay | `components/home/overlayTypes.ts` | Union of overlay keys shared by HomeView + overlays |

#### Guidance & feedback
| Component | File | Purpose |
|---|---|---|
| Onboarding | `components/home/Onboarding.tsx` | First run: pick 1–3 habits + short tour (shown when never checked in, no habits, streak 0) |
| WelcomeBack | `components/home/WelcomeBack.tsx` | First visit of the day: tick what was done yesterday, then offer to repair a streak that just broke |
| TodayCard | `components/home/TodayCard.tsx` | Mobile room: today's progress + next habit |
| HabitActionsSheet | `components/home/HabitActionsSheet.tsx` | "⋯" menu of a habit card |
| GuideButton / GuideDialog / GuideCenter | `components/guide/*` | "?" button, one feature's guide, list of all guides |
| Toaster (`showToast`) | `components/ui/Toaster.tsx` | Success/error toast with undo; mounted in HomeView |
| ConfirmDialog | `components/ui/ConfirmDialog.tsx` | Ask before something irreversible |

#### Navigation & Layout
| Component | File | Purpose |
|---|---|---|
| DesktopSidebar | `components/home/DesktopSidebar.tsx` | Left sidebar (desktop) |
| BottomNav | `components/home/BottomNav.tsx` | Phone navigation: Home, Habits, Tasks, More |
| MoreSheet | `components/home/MoreSheet.tsx` | Every other feature, grouped |
| (rules) nav | `lib/nav.ts` | Which features show in the left bar and in MoreSheet: `isNavShown`; chosen in Settings (`preferences.nav`). Health and SOS are hidden by default |
| SettingsModal | `components/home/SettingsModal.tsx` | Settings |

#### Shop & Economy
| Component | File | Purpose |
|---|---|---|
| ShopModal | `components/home/ShopModal.tsx` | Wardrobe, focus themes/sounds, badges, streak freezes |

#### Shared UI
| Component | File |
|---|---|
| DuoButton | `components/ui/DuoButton.tsx` |
| ModalShell (overlay of every modal: Escape, Tab trap, focus restore) | `components/ui/ModalShell.tsx` |
| HeatmapCalendar | `components/analytics/HeatmapCalendar.tsx` |

### Game Logic Libraries
| Lib | File | Key Exports |
|---|---|---|
| game.ts | `lib/game.ts` | `ratchetStage`, `effectiveStreak` (neighbours only), `evaluateFreezeMilestones`, `STAGE_STREAK_THRESHOLDS` |
| habit_mark.ts | `lib/habit_mark.ts` | Box rules: `nextMark` (✓ → ✗ → empty), `readMark` / `logForMark` (storage), `markCoins` |
| characters.ts | `lib/characters.ts` | Companion registry (`outfits`: Cat Girl and Lion Boy only have these outfits, no recoloured hoodies, prints or pants): `CHARACTERS`, `resolveSheet`, `hasSheet`, `characterDisplayName` |
| coop.ts | `lib/coop.ts` | Co-op kinds, rewards, daily caps, affection gates (`coopBlockReason`) |
| coop_server.ts | `lib/coop_server.ts` | `countCoopsSentToday` — server-only, shared by loader + actions |
| analytics.ts | `lib/analytics.ts` | Analytics data processing |

### Hooks
| Hook | File | Purpose |
|---|---|---|
| useIsPhone | `hooks/useIsPhone.ts` | Phone-width layout (below `md`); `useIsMobile` = touch device |
| useSound | `hooks/useSound.ts` | Sound effects (lazy-loaded, failure-tolerant) |
| useAutoHideToolbars | `components/home/hooks/useAutoHideToolbars.ts` | Hide toolbars on scroll-down |
| useHabitMarks | `components/home/hooks/useHabitMarks.ts` | Optimistic habit marks: merges quick taps, saves the last one |
| useCaptureTimezone | `components/home/hooks/useCaptureTimezone.ts` | Persist real IANA tz once |

### i18n
- Config: `src/i18n/routing.ts`, `src/i18n/request.ts`
- String files: `apps/web/messages/{vi,en,zh}.json`
- Default locale: `vi`

---

## Database Schema Summary

### Tables
| Table | Key Columns |
|---|---|
| `profiles` | id(UUID/PK), username, timezone, coins, current_streak, pet_stage, affection_level, pet_exp, satiety, last_fed_date, focus_tokens, adventure_*, personality_* |
| `habits` | id, user_id(FK), title, type(`boolean`/`timer`/`counter`/`negative`), config(JSONB), frequency(JSONB), time_of_day |
| `habit_logs` | id, habit_id(FK), user_id(FK), date, is_completed, value, UNIQUE(habit_id, date) |
| `inventory` | user_id(PK/FK), equipped_items(JSONB), unlocked_items(JSONB), consumables(JSONB) |
| `memories` | id, user_id(FK), memory_key, UNIQUE(user_id, memory_key) |
| `tasks` | id, user_id(FK), title, notes, status(`todo`/`in_progress`/`done`), priority(`low`/`medium`/`high`), assignee_type(`self`/`pet`), focus_duration(int), deadline |
| `goals` | id, user_id(FK), year, title, why, area, kind(`steps`/`number`), target_value, unit, starts_on, due_on |
| `goal_logs` | id, goal_id(FK), user_id(FK), local_date, amount |
| `vision_boards` | user_id + year (PK), theme, letter |
| `push_subscriptions`, `push_settings`, `push_sent` | browsers to notify (server only), what each user wants, reminders already sent today (server only) |
| `vision_images` | id, user_id(FK), year, path (private `vision` storage bucket), caption, area, position |
| `friendships` | id, user_id(FK), friend_id(FK), UNIQUE(user_id, friend_id) |
| `social_vibes` | id, sender_id(FK), receiver_id(FK), vibe_type, claimed_at |

Leftovers of removed features, no longer read or written by the app: `memories`,
`ai_pet_diaries`, `inventory.consumables`/`decor_positions`, and on `profiles`
`pet_exp`, `satiety`, `last_fed_date`, `adventure_*`, `personality_*`, `cleaning_*`.
`daily_bean_logs` (moods) is only read.

All tables have RLS enabled. Policy pattern: `auth.uid() = user_id`. Tasks and
habits with `is_private = FALSE` (the default) are readable by every signed-in user.
Auto-create trigger: new auth.user → profiles row + inventory row.

---

## Server Actions Quick Reference

Actions now live in per-domain modules under `apps/web/src/app/[locale]/actions/`
(each a `"use server"` file); `actions.ts` is just a barrel re-exporting them, so
the import path `@/app/[locale]/actions` is unchanged. Shared helpers
(`getUserId`, `ActionResult`) are in `actions/_shared.ts`. All actions return
`{ error?: string }`. This table is not exhaustive and the `Line` column is
historical — grep the action name.

| Action | Line | Purpose |
|---|---|---|
| `updateTimezoneAction` | 62 | Set user timezone |
| `addHabitAction` | 77 | Create new habit |
| `updateHabitAction` | 112 | Edit habit details |
| `archiveHabitAction` | 151 | Soft-delete habit |
| `setHabitMarkAction` | — | Set a habit's box for a day: `none` / `done` / `failed` (coins, streak) |
| `incrementCounterHabitAction` | 290 | Increment counter-type habit |
| `claimDailyCheckinAction` | 367 | Daily check-in bonus |
| `recordYesterdayAction` | — | Tick yesterday's forgotten habits (no coins) |
| `repairStreakAction` | — | Buy back a streak broken ≤ 3 days ago |
| `buyFreezeAction` | 403 | Purchase streak freeze |
| `sendVibeAction` | 1145 | Send social vibe |
| `claimVibeAction` | 1161 | Claim received vibe |
| `claimKeepsakeAction` | 1212 | Claim memory keepsake |
| `setCharacterAction` | — | Swap companion character (refuses unavailable ones) |
| `renameCharacterAction` | — | Rename companion (empty = back to default name) |
| `setVisitPrivacyAction` | — | `friends` / `nobody` — who may drop by |
| `startVisitAction` | — | Open a visit: `go_over` or `invite_over` |
| `endVisitAction` | — | Close the visit the user is in, from either side |
| `sendCoopAction` | — | Do a co-op action; actor is paid now, target on claim |
| `claimCoopsAction` | — | Collect co-op rewards received while away |
| `createTaskAction` | 1243 | Create new task |
| `deleteTaskAction` | 1272 | Delete task |
| `updateTaskDetailsAction` | 1288 | Update task title/notes/priority/etc |
| `updateTaskStatusAction` | 1323 | Move task status (rewards focus_tokens on done) |

---

## Key TypeScript Types (in `lib/types.ts`)

- **`DashboardData`**: Everything the home page needs (profile, habits, inventory, tasks, etc.)
- **`ProfileSummary`**: User stats (coins, streak, petStage, affection, focusTokens, character, preferences)
- **`Task`**: id, userId, title, notes, status, priority, assigneeType, focusDuration, deadline
- **`HabitWithLog`**: Habit definition + today's completion state
- **`InventorySummary`**: equippedItems, unlockedItems

---

## Conventions

- **All user-facing strings go through next-intl** (`useTranslations`). Add the
  key to **all three** `messages/*.json` files.
- Server Actions return `{ error?: string }` and call `revalidatePath('/', 'layout')`.
- Habit types: `boolean` (daily), `timer` (`config.target_time` in seconds),
  `counter` (`config.target_count`), `negative` (track bad habits).
- Habit box: 1 tap ✓, 2 taps ✗, 3 taps empty. For `negative` habits `is_completed` means
  **slipped** (✗); ✓ ("stayed clean") is `value = 1`. Never read these columns directly for
  display, use `readMark` / `currentMark`.
- Pet stage thresholds: `[0, 7, 21, 42, 70, 105, 120]` days of streak.
- Pet evolution NEVER reverses. Use `ratchetStage()`.
- Tasks: completing a task awards `focus_duration` focus tokens; un-completing takes them back.
- **Every feature has a guide**: list in `lib/guides.ts`, text in `Guide.items.<id>`.
  When a feature's behaviour or rewards change, update its guide in the same change.
  Seen guides are stored in `profiles.preferences.seen_guides`.

## Don't waste tokens reading these

Generated/binary, never relevant: `node_modules/`, `apps/web/.next/`,
`package-lock.json` (252K), `apps/web/public/assets/*.png` sprites, `*.woff`,
`.turbo/`, `apps/web/tsconfig.tsbuildinfo`.

## Known gotchas

- **The computer and phone layouts are separate versions.** A change asked for one must not alter the other. Check both widths (and that the page scrolls and can be left) before deploying.
- **Anything fixed to the bottom needs `env(safe-area-inset-bottom)`** (e.g. `bottom-[calc(6rem+env(safe-area-inset-bottom))]`),
  or it sits under the iPhone/iPad home indicator. The layout sets `viewportFit: "cover"`, so the value is real.

- **Signup needs email confirmation** (`mailer_autoconfirm: false` on the live
  Supabase). New users must confirm via email before login; the UI shows
  "check your inbox". For frictionless onboarding, configure SMTP or disable
  email confirmation in Supabase Auth settings.
- Sound effects: `apps/web/public/assets/sounds/` was removed (the old files were
  broken S3-error placeholders). `useSound` loads sounds lazily and tolerates
  missing files, so add real `*.mp3`s there to re-enable audio.
- `middleware.ts` triggers a Next 16 "use proxy instead" deprecation warning —
  not breaking.

## Code Modification Rules

1. **NEVER modify components unrelated to the current task.**
2. Before editing, explicitly list which files will be changed.
3. If a component is NOT mentioned in the user's request, do NOT touch it.
4. If you think another component needs updating for consistency, ASK first.
