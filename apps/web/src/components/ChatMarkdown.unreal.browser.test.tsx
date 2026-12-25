/* oxlint-disable t3code/no-mock-soup-in-tests -- Fork-only test kept out of upstream's allowlist to avoid nightly merge conflicts. */
// Fork-owned browser case: Unreal asset links open in the editor instead of the binary
// preview. It lives apart from ChatMarkdown.browser.test.tsx so upstream's file stays
// unmodified on every nightly.
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import { render } from "../../test/render";
import "../index.css";

import { useRightPanelStore } from "../rightPanelStore";
import ChatMarkdown from "./ChatMarkdown";

const openUnrealAsset = vi.hoisted(() =>
  vi.fn(async (_input: unknown) => ({ _tag: "Success", value: undefined })),
);
vi.mock(import("../state/use-atom-command"), async (original) => {
  const actual = await original();
  const { shellEnvironment } = await import("../state/shell");
  return {
    ...actual,
    useAtomCommand: ((command: unknown, ...args: unknown[]) =>
      command === shellEnvironment.openUnrealAsset
        ? openUnrealAsset
        : Reflect.apply(actual.useAtomCommand, undefined, [
            command,
            ...args,
          ])) as typeof actual.useAtomCommand,
  };
});
vi.mock(import("../state/session"), async (original) => {
  const { AuthStandardClientScopes } = await import("@t3tools/contracts/auth");
  const granted = new Set<string>(AuthStandardClientScopes);
  const hasScope = (environmentId: unknown, scope: string) =>
    environmentId !== null && granted.has(scope);
  return {
    ...(await original()),
    useEnvironmentScope: hasScope as never,
    readEnvironmentScope: hasScope as never,
  };
});

const threadRef = {
  environmentId: EnvironmentId.make("workspace"),
  threadId: ThreadId.make("thread"),
};

describe("ChatMarkdown Unreal asset links", () => {
  it("opens an Unreal asset on its environment without opening the binary file preview", async () => {
    openUnrealAsset.mockClear();
    using openFile = vi.spyOn(useRightPanelStore.getState(), "openFile");
    await using screen = await render(
      <ChatMarkdown
        cwd="D:/Game"
        text="[Combo2](D:/Game/Content/Abilities/Combo2.uasset)"
        threadRef={threadRef}
      />,
    );
    await userEvent.click(screen.getByRole("link", { name: /Combo2/ }));
    await vi.waitFor(() =>
      expect(openUnrealAsset).toHaveBeenCalledWith({
        environmentId: threadRef.environmentId,
        input: { path: "D:/Game/Content/Abilities/Combo2.uasset" },
      }),
    );
    expect(openFile).not.toHaveBeenCalled();
  });
});
