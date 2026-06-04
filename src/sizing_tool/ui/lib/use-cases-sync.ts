/**
 * Lakebase sync layer for the use-cases Zustand store.
 *
 * Lifecycle:
 *   1. On first mount: GET /api/use-cases + /api/user-settings, hydrate the store.
 *   2. After hydration: subscribe to store changes; debounce-sync to Lakebase.
 *
 * Sync is intentionally bulk (PUT each use case, plus settings) rather than
 * change-tracked — keeps the layer dumb and recoverable. The volume is tiny
 * (a few use cases per user).
 */

import { useEffect, useRef } from "react";
import {
  normalizeWorkloads,
  useUseCasesStore,
  type UseCase,
} from "@/lib/use-cases-store";

const API = {
  useCases: "/api/use-cases",
  settings: "/api/user-settings",
};

let lastSyncedSnapshot: string | null = null;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
// Track ids the server already knows about so we POST vs PUT correctly.
const knownIds: Set<string> = new Set();

function snapshot(useCases: UseCase[], region: string, hasSeededExample: boolean) {
  return JSON.stringify({
    useCases: useCases.map((uc) => ({
      id: uc.id,
      name: uc.name,
      region: uc.region,
      workloads: uc.workloads,
    })),
    region,
    hasSeededExample,
  });
}

async function syncNow() {
  const { useCases, region, hasSeededExample } = useUseCasesStore.getState();
  const snap = snapshot(useCases, region, hasSeededExample);
  if (snap === lastSyncedSnapshot) return;

  // Update settings
  try {
    await fetch(API.settings, {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ region, has_seeded_example: hasSeededExample }),
    });
  } catch (e) {
    console.error("[lakebase-sync] settings PUT failed", e);
  }

  // Delete any use cases the server has but the client no longer has.
  const currentIds = new Set(useCases.map((u) => u.id));
  for (const id of Array.from(knownIds)) {
    if (!currentIds.has(id)) {
      try {
        await fetch(`${API.useCases}/${id}`, {
          method: "DELETE",
          credentials: "include",
        });
        knownIds.delete(id);
      } catch (e) {
        console.error("[lakebase-sync] DELETE failed", id, e);
      }
    }
  }

  // Upsert each use case the client has.
  for (const uc of useCases) {
    const isNew = !knownIds.has(uc.id);
    try {
      await fetch(isNew ? API.useCases : `${API.useCases}/${uc.id}`, {
        method: isNew ? "POST" : "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: isNew ? uc.id : undefined,
          name: uc.name,
          region: uc.region,
          workloads: uc.workloads,
        }),
      });
      knownIds.add(uc.id);
    } catch (e) {
      console.error("[lakebase-sync] upsert failed", uc.id, e);
    }
  }

  lastSyncedSnapshot = snap;
}

function scheduleSync() {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncNow().catch((e) => console.error("[lakebase-sync] sync failed", e));
  }, 800);
}

async function hydrate() {
  const [ucResp, settingsResp] = await Promise.all([
    fetch(API.useCases, { credentials: "include" }).then((r) => {
      if (!r.ok) throw new Error(`use-cases ${r.status}`);
      return r.json();
    }),
    fetch(API.settings, { credentials: "include" }).then((r) => {
      if (!r.ok) throw new Error(`user-settings ${r.status}`);
      return r.json();
    }),
  ]);

  const useCases: UseCase[] = (ucResp.use_cases || []).map((u: UseCase) => ({
    id: u.id,
    name: u.name,
    region: u.region || "eu-west-2",
    // Backfill workload kinds added after this use-case was saved (e.g. aiml),
    // otherwise the UI throws reading `workloads.aiml.enabled`.
    workloads: normalizeWorkloads(u.workloads),
  }));
  for (const uc of useCases) knownIds.add(uc.id);

  useUseCasesStore.setState({
    useCases,
    region: settingsResp.region ?? "eu-west-2",
    hasSeededExample: !!settingsResp.has_seeded_example,
    hydrated: true,
  });

  lastSyncedSnapshot = snapshot(
    useUseCasesStore.getState().useCases,
    useUseCasesStore.getState().region,
    useUseCasesStore.getState().hasSeededExample,
  );
}

/**
 * Mount once at the top of the app. Hydrates from Lakebase, then keeps the
 * store in sync going forward.
 */
export function useLakebaseSync() {
  const startedRef = useRef(false);
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    let unsubscribe: (() => void) | undefined;

    hydrate()
      .catch((e) => {
        console.error("[lakebase-sync] hydration failed — running offline", e);
        // Still mark hydrated so the auto-seed runs in offline mode.
        useUseCasesStore.setState({ hydrated: true });
      })
      .finally(() => {
        unsubscribe = useUseCasesStore.subscribe(() => scheduleSync());
      });

    return () => {
      if (unsubscribe) unsubscribe();
      if (syncTimer) clearTimeout(syncTimer);
    };
  }, []);
}
