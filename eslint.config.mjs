// ESLint configuration — includes machine-enforced layer boundaries.
//
// Canonical architecture rules live in STRUCTURE.md §2. Keeping the import
// boundaries here as lint errors means a layer violation fails `npm run lint`
// instead of relying on review alone. When a rule changes in STRUCTURE.md,
// update the matching pattern in this file (see STRUCTURE.md §0).

import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// --- Layer-boundary patterns (keep in sync with STRUCTURE.md §2) -----------

const DRIVER = {
  group: ["node:sqlite", "pg"],
  message: "Only src/server/db/* may import a database driver directly (STRUCTURE.md §2).",
};
const DB_LAYER = {
  group: ["@/server/db", "@/server/db/*"],
  message: "Query data through @/server/repositories/* instead of @/server/db/* (STRUCTURE.md §2).",
};
const REPO_LAYER = {
  group: ["@/server/repositories", "@/server/repositories/*"],
  message: "Only routes, actions and server/notifications may import repositories (STRUCTURE.md §2).",
};
const ACTION_LAYER = {
  group: ["@/server/actions", "@/server/actions/*"],
  message: "Server actions are entry points for routes/components only (STRUCTURE.md §2).",
};
const NOTIFY_LAYER = {
  group: ["@/server/notifications", "@/server/notifications/*"],
  message: "Notifications are orchestrated by actions; lower layers must not import them (STRUCTURE.md §2).",
};
const UI_LAYER = {
  group: ["@/components", "@/components/*"],
  message: "Server/data layers must not import UI components (STRUCTURE.md §2).",
};
const APP_LAYER = {
  group: ["@/app", "@/app/*"],
  message: "Lower layers must not import route files (STRUCTURE.md §2).",
};
const SERVER_ONLY_LIB = {
  // next/navigation is intentionally allowed in client components (useRouter/usePathname).
  group: ["@/lib/auth", "@/lib/password", "@/lib/rate-limit", "next/headers", "next/cache"],
  message: "Client components must not import server-only modules (STRUCTURE.md §2).",
};
const REPO_FORBIDDEN_RUNTIME = {
  group: ["@/lib/auth", "next/headers", "next/navigation", "next/cache"],
  message: "Repositories are data-access only: no auth, cookies, redirects or cache invalidation (STRUCTURE.md §2).",
};

/**
 * Builds the `no-restricted-imports` rule value for one layer.
 * Every layer entry re-declares its full pattern list because flat-config
 * rule values replace (not merge) earlier matches for the same files.
 */
const boundary = (...patterns) => [
  "error",
  {
    patterns,
  },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),

  // 0. Every source file: never import a database driver outside src/server/db.
  {
    files: ["src/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": boundary(DRIVER) },
  },

  // 1. Components (UI layer): no SQL/data access, no server-only helpers.
  //    Client components may call Server Actions; server components receive data via props.
  {
    files: ["src/components/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": boundary(
        DRIVER,
        DB_LAYER,
        REPO_LAYER,
        NOTIFY_LAYER,
        SERVER_ONLY_LIB,
        APP_LAYER,
      ),
    },
  },

  // 2. lib/ (core helpers): framework-light; no server data layer, UI, or routes.
  //    `src/lib/auth.ts` is the single documented exception (session lookup in adminUsers).
  {
    files: ["src/lib/**/*.ts"],
    ignores: ["src/lib/auth.ts"],
    rules: {
      "no-restricted-imports": boundary(
        DRIVER,
        DB_LAYER,
        REPO_LAYER,
        ACTION_LAYER,
        NOTIFY_LAYER,
        UI_LAYER,
        APP_LAYER,
      ),
    },
  },
  {
    files: ["src/lib/auth.ts"],
    rules: {
      "no-restricted-imports": boundary(
        DRIVER,
        DB_LAYER,
        ACTION_LAYER,
        NOTIFY_LAYER,
        UI_LAYER,
        APP_LAYER,
      ),
    },
  },

  // 3. Database layer (src/server/db): the only place drivers + SQL DDL live.
  //    May import lib/* and other db/* files; never repositories/actions/UI/routes.
  {
    files: ["src/server/db/**/*.ts"],
    rules: {
      "no-restricted-imports": boundary(ACTION_LAYER, REPO_LAYER, NOTIFY_LAYER, UI_LAYER, APP_LAYER),
    },
  },

  // 4. Repositories: the only SQL/DML query layer; no auth/HTTP/UI/actions.
  {
    files: ["src/server/repositories/**/*.ts"],
    rules: {
      "no-restricted-imports": boundary(
        DRIVER,
        ACTION_LAYER,
        NOTIFY_LAYER,
        UI_LAYER,
        APP_LAYER,
        REPO_FORBIDDEN_RUNTIME,
      ),
    },
  },

  // 5. Notification dispatchers: server-only integration layer over repositories + lib.
  {
    files: ["src/server/notifications/**/*.ts"],
    rules: {
      "no-restricted-imports": boundary(DRIVER, DB_LAYER, ACTION_LAYER, UI_LAYER, APP_LAYER),
    },
  },

  // 6. Server actions: orchestration entry points for routes/components.
  //    They authorise, validate, call repositories/dispatchers and revalidate — never touch drivers directly.
  {
    files: ["src/server/actions/**/*.ts"],
    rules: {
      "no-restricted-imports": boundary(DRIVER, DB_LAYER, UI_LAYER, APP_LAYER),
    },
  },

  // 7. Routes (src/app): thin composition layer; may import any public layer except drivers.
  {
    files: ["src/app/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": boundary(DRIVER) },
  },
]);

export default eslintConfig;
