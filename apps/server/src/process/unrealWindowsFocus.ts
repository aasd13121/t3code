import * as NodeModule from "node:module";
import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";

export const UnrealWindow = Schema.Struct({
  handle: Schema.Int.check(Schema.isGreaterThan(0)),
  processId: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 0xffffffff })),
});

// The packaged server loads native modules from disk via require.
const requireForFfi = NodeModule.createRequire(import.meta.url);

const makeWindowsFocus = () => {
  const { DataType, load, open } = requireForFfi("ffi-rs") as typeof import("ffi-rs");
  const user32 = "t3-unreal-user32";
  const kernel32 = "t3-unreal-kernel32";
  open({ library: user32, path: "user32.dll" });
  open({ library: kernel32, path: "kernel32.dll" });

  const getForegroundWindow = () =>
    load({
      library: user32,
      funcName: "GetForegroundWindow",
      retType: DataType.BigInt,
      paramsType: [],
      paramsValue: [],
    }) as bigint;
  const windowIdentity = (handle: bigint) => {
    const processId = Buffer.alloc(4);
    const threadId = load({
      library: user32,
      funcName: "GetWindowThreadProcessId",
      retType: DataType.U32,
      paramsType: [DataType.BigInt, DataType.U8Array],
      paramsValue: [handle, processId],
    });
    return { processId: processId.readUInt32LE(), threadId };
  };

  return () => {
    const source = getForegroundWindow();
    return ({ handle, processId }: typeof UnrealWindow.Type) => {
      const target = BigInt(handle);
      if (source === 0n || source === target || getForegroundWindow() !== source) return;
      const targetClass = Buffer.alloc(128);
      const length = load({
        library: user32,
        funcName: "GetClassNameW",
        retType: DataType.I32,
        paramsType: [DataType.BigInt, DataType.U8Array, DataType.I32],
        paramsValue: [target, targetClass, targetClass.length / 2],
      });
      if (
        length <= 0 ||
        targetClass.subarray(0, length * 2).toString("utf16le") !== "UnrealWindow" ||
        windowIdentity(target).processId !== processId
      ) {
        return;
      }

      const foregroundThread = windowIdentity(source).threadId;
      const currentThread = load({
        library: kernel32,
        funcName: "GetCurrentThreadId",
        retType: DataType.U32,
        paramsType: [],
        paramsValue: [],
      });
      // Node has no Windows message queue until it calls a message API.
      load({
        library: user32,
        funcName: "PeekMessageW",
        retType: DataType.Boolean,
        paramsType: [DataType.U8Array, DataType.BigInt, DataType.U32, DataType.U32, DataType.U32],
        paramsValue: [Buffer.alloc(64), 0n, 0, 0, 0],
      });
      const attachInput = (attach: boolean) =>
        load({
          library: user32,
          funcName: "AttachThreadInput",
          retType: DataType.Boolean,
          paramsType: [DataType.U32, DataType.U32, DataType.Boolean],
          paramsValue: [currentThread, foregroundThread, attach],
        });
      const attached =
        foregroundThread !== 0 && currentThread !== foregroundThread && attachInput(true);
      try {
        if (getForegroundWindow() !== source) return;
        const minimized = load({
          library: user32,
          funcName: "IsIconic",
          retType: DataType.Boolean,
          paramsType: [DataType.BigInt],
          paramsValue: [target],
        });
        if (minimized) {
          load({
            library: user32,
            funcName: "ShowWindowAsync",
            retType: DataType.Boolean,
            paramsType: [DataType.BigInt, DataType.I32],
            paramsValue: [target, 9], // SW_RESTORE
          });
        }
        load({
          library: user32,
          funcName: "SetForegroundWindow",
          retType: DataType.Boolean,
          paramsType: [DataType.BigInt],
          paramsValue: [target],
        });
      } finally {
        if (attached) attachInput(false);
      }
    };
  };
};

let getWindowsFocus: ReturnType<typeof makeWindowsFocus> | undefined;

export const prepareUnrealWindowsFocus = Effect.fn("unrealAsset.prepareWindowsFocus")(function* () {
  const focus = yield* Effect.try({
    try: () => {
      getWindowsFocus ??= makeWindowsFocus();
      return getWindowsFocus();
    },
    catch: () => "windows-focus-unavailable" as const,
  }).pipe(Effect.option);
  if (focus._tag === "None") return undefined;
  return (window: typeof UnrealWindow.Type) =>
    Effect.try({
      try: () => focus.value(window),
      catch: () => "windows-focus-failed" as const,
    }).pipe(Effect.ignore);
});
