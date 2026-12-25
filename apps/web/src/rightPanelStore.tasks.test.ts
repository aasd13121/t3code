import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { beforeEach, describe, expect, it } from "vite-plus/test";

import { useClosedViewStore } from "./closedViewStore";
import { selectThreadRightPanelState, useRightPanelStore } from "./rightPanelStore";

// The task board's module surface is the fork's addition, so its store cases
// live here rather than inside upstream's rightPanelStore.test.ts.
const refA = scopeThreadRef("env-1" as EnvironmentId, ThreadId.make("thread-A"));

beforeEach(() => {
  useClosedViewStore.setState({ entries: [] });
  useRightPanelStore.setState({
    byThreadKey: {},
    threadPanelVisibilityByThreadKey: {},
    terminalObservationsByThreadKey: {},
    userActionRevisionByThreadKey: {},
    closeRevisionByThreadKey: {},
  });
});

async function reloadRightPanelStore() {
  const { storage, name } = useRightPanelStore.persist.getOptions();
  const persisted = await storage!.getItem(name!);
  expect(persisted).not.toBeNull();
  useRightPanelStore.setState(useRightPanelStore.getInitialState());
  await storage!.setItem(name!, persisted!);
  await useRightPanelStore.persist.rehydrate();
  expect(useRightPanelStore.persist.hasHydrated()).toBe(true);
}

describe("rightPanelStore task board", () => {
  it("preserves distinct module tabs across reloads and remembers a closed module", async () => {
    const store = useRightPanelStore.getState();
    store.openModule(refA, "shared-tasks", "任务板");
    store.openModule(refA, "notes", "笔记");
    store.openModule(refA, "shared-tasks", "任务板");
    await reloadRightPanelStore();
    const restored = selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, refA);
    expect(restored.surfaces.map((surface) => surface.id)).toEqual([
      "module:shared-tasks",
      "module:notes",
    ]);
    expect(restored.activeSurfaceId).toBe("module:shared-tasks");
    useRightPanelStore.getState().closeSurface(refA, "module:shared-tasks");
    expect(useClosedViewStore.getState().entries[0]).toMatchObject({
      kind: "panel-tab",
      surface: { kind: "module", moduleId: "shared-tasks", title: "任务板" },
    });
  });

  it.each(["one", "all", "others", "right"])(
    "keeps a task board the user closed out of automatic reopens after %s",
    (mode) => {
      const store = useRightPanelStore.getState();
      store.open(refA, "files");
      store.openModule(refA, "shared-tasks", "任务板");
      if (mode === "one") store.closeSurface(refA, "module:shared-tasks");
      if (mode === "all") store.closeAllSurfaces(refA);
      if (mode === "others") store.closeOtherSurfaces(refA, "files");
      if (mode === "right") store.closeSurfacesToRight(refA, "files");
      store.openModuleAutomatic(refA, "shared-tasks", "任务板");
      expect(
        selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, refA).surfaces.some(
          (surface) => surface.kind === "module",
        ),
      ).toBe(false);
      store.openModule(refA, "shared-tasks", "任务板");
      expect(
        selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, refA).surfaces.some(
          (surface) => surface.kind === "module",
        ),
      ).toBe(true);
    },
  );

  it("opens the task board automatically while the panel shows something else", () => {
    const store = useRightPanelStore.getState();
    store.open(refA, "diff");
    store.openModuleAutomatic(refA, "shared-tasks", "任务板");
    const state = selectThreadRightPanelState(useRightPanelStore.getState().byThreadKey, refA);
    expect(state.surfaces.map((surface) => surface.id)).toEqual(["diff", "module:shared-tasks"]);
    expect(state.activeSurfaceId).toBe("diff");
  });
});
