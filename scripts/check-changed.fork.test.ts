// Fork-owned cases for the Windows command-line and platform-suite handling. They live
// apart from check-changed.test.ts so upstream's file stays unmodified on every nightly.
import { assert, describe, it } from "@effect/vitest";

import { commandLineBatches, localTests, splitTests } from "./check-changed.ts";

describe("check:changed fork handling", () => {
  it("splits a file list Windows cannot fit on one command line", () => {
    const paths = Array.from({ length: 959 }, (_, index) => `apps/web/src/components/${index}.tsx`);
    const batches = commandLineBatches(paths, "win32");
    assert.ok(batches.length > 1, "a 959-file list must be split on Windows");
    assert.deepStrictEqual(batches.flat(), paths);
    for (const batch of batches) {
      // The budget covers the paths; the flags and executable spend the rest of
      // the 32767-character limit.
      assert.ok(batch.join(" ").length < 30_000, `batch is ${batch.join(" ").length} characters`);
    }
  });

  it("leaves the platform-bound suite to Linux on Windows", () => {
    const split = splitTests(
      ["apps/server/src/process/externalLauncher.test.ts", "apps/server/src/ws.test.ts"],
      "win32",
    );
    assert.deepStrictEqual(localTests(split, "win32"), ["apps/server/src/ws.test.ts"]);
    assert.deepStrictEqual(localTests(split, "linux"), [
      "apps/server/src/process/externalLauncher.test.ts",
      "apps/server/src/ws.test.ts",
    ]);
  });

  it("passes one command line elsewhere, where the limit does not apply", () => {
    const paths = Array.from({ length: 959 }, (_, index) => `apps/web/src/components/${index}.tsx`);
    assert.deepStrictEqual(commandLineBatches(paths, "linux"), [paths]);
    assert.deepStrictEqual(commandLineBatches([], "win32"), [[]]);
  });
});
