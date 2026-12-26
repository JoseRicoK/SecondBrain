import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import ts from "typescript";
import * as projection from "../src/lib/graph-camera";

const require = createRequire(import.meta.url);
const { transformSync } = require("@babel/core");
const filename = fileURLToPath(
  new URL("../src/components/statistics/InteractivePeopleGraph.tsx", import.meta.url),
);

type Worklet = Function & {
  __workletHash?: number;
  __closure: unknown;
  __initData: { code: string };
};
type Element = { type: unknown; props: Record<string, any> };

// Web SharedValue mocks execute any JS callback and missed the device crash.
// Compile the real component with the installed native Worklets plugin, then
// require serialized worklets at the same boundary as native SharedValue.modify.
function mount(source: string) {
  const transformed = transformSync(source, {
    filename,
    babelrc: false,
    configFile: false,
    plugins: [require.resolve("react-native-worklets/plugin")],
    parserOpts: { plugins: ["typescript", "jsx"] },
  }).code;
  const compiled = ts.transpileModule(transformed, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const effects: Function[] = [], values: any[] = [], frames: Function[] = [];
  const gestures: Record<string, any> = {};
  let modifications = 0;
  const shared = (initial: unknown) => {
    let value = initial;
    const mutable = {
      get: () => value,
      set: (next: unknown) => { value = next; },
      modify: (modifier: Worklet) => {
        if (typeof modifier.__workletHash !== "number")
          throw new Error("Tried to synchronously call a Remote Function");
        const uiFunction = runInNewContext(modifier.__initData.code, {
          global: { Error },
        });
        value = uiFunction.call({ __closure: modifier.__closure }, value);
        modifications++;
      },
    };
    values.push(mutable);
    return mutable;
  };
  const jsx = (type: unknown, props: Element["props"]) => ({ type, props });
  const mocks: Record<string, unknown> = {
    react: {
      memo: (fn: Function) => fn,
      useMemo: (fn: Function) => fn(),
      useState: (value: any) => [
        value?.width === 1 ? { width: 390, height: 700 } : value,
        () => {},
      ],
      useEffect: (fn: Function) => effects.push(fn),
    },
    "react/jsx-runtime": { jsx, jsxs: jsx },
    "react-native": { Platform: { OS: "ios" }, View: "View", Text: "Text" },
    "react-native-svg": { default: "Svg", Circle: "Circle", Line: "Line", Text: "SvgText", G: "G" },
    "react-native-reanimated": {
      default: { createAnimatedComponent: (c: unknown) => c },
      useSharedValue: shared,
      useFrameCallback: (fn: Function) => frames.push(fn),
    },
    "react-native-gesture-handler": {
      GestureDetector: "GestureDetector",
      usePanGesture: (g: unknown) => { gestures.pan = g; return g; },
      usePinchGesture: (g: unknown) => { gestures.pinch = g; return g; },
      useTapGesture: (g: unknown) => { gestures.tap = g; return g; },
      useSimultaneousGestures: (...g: unknown[]) => g,
    },
    "react-native-worklets": { scheduleOnRN: (fn: Function, ...args: unknown[]) => fn(...args) },
    "../theme": { useTheme: () => ({ colors: {}, s: {}, color: (c: string) => c }) },
    "../ui": { Button: "Button" },
    "../../lib/graph-camera": projection,
    "../../lib/statistics": {},
  };
  const exports: Record<string, Function> = {};
  runInNewContext(compiled, {
    exports,
    global: { Error },
    require: (name: string) => {
      if (!(name in mocks)) throw new Error(`Unexpected import: ${name}`);
      return { __esModule: true, ...mocks[name] as object };
    },
  });
  const tree: Element = exports.InteractivePeopleGraph({
    points: [{ x: 300, y: 300, radius: 30, person: { name: "fixture" } }],
    side: 600, connections: [], focus: "", mood: false,
    select: () => {}, connect: () => {},
  });
  function button(node: Element, title: string): Element | undefined {
    if (node?.props?.title === title) return node;
    const children = node?.props?.children;
    for (const child of Array.isArray(children) ? children : [children]) {
      if (child && typeof child === "object") {
        const found = button(child, title);
        if (found) return found;
      }
    }
  }
  return { effects, values, frames, gestures, button: (title: string) => button(tree, title)!, modifications: () => modifications };
}

const source = readFileSync(filename, "utf8");
it("serializes camera modifiers for native mount, zoom and reset", () => {
  const graph = mount(source);
  graph.effects.forEach((fn) => fn());
  expect(graph.values[1].get()).toMatchObject({ width: 390, height: 700 });
  graph.button("Acercar mapa").props.onPress();
  expect(graph.values[1].get().zoom).toBe(1.25);
  graph.button("Alejar mapa").props.onPress();
  expect(graph.values[1].get().zoom).toBe(0.75);
  graph.button("Restablecer mapa").props.onPress();
  expect(graph.values[1].get()).toMatchObject({ zoom: 1, x: 0, y: 0 });
  expect(graph.modifications()).toBe(4);
});

it("serializes pan, node drag, pinch and neighbour-frame modifiers", () => {
  const { effects, gestures, frames, values, modifications } = mount(source);
  effects.forEach((fn) => fn());
  gestures.pan.onBegin({ x: 10, y: 10 });
  gestures.pan.onActivate({});
  gestures.pan.onUpdate({ translationX: 20, translationY: 30 });
  expect(values[1].get()).toMatchObject({ x: 20, y: 30 });
  const point = projection.graphScreen(values[0].get()[0], values[1].get());
  gestures.pan.onBegin(point);
  gestures.pan.onActivate({});
  gestures.pan.onUpdate({ translationX: 25, translationY: 0 });
  expect(values[0].get()[0].x).toBeGreaterThan(300);
  frames.forEach((fn) => fn());
  gestures.pinch.onActivate({ focalX: 100, focalY: 200 });
  gestures.pinch.onUpdate({ focalX: 100, focalY: 200, scale: 2 });
  expect(values[1].get().zoom).toBe(2);
  expect(modifications()).toBe(5);
});

it("reproduces the native failure when modifier worklet directives are missing", () => {
  const graph = mount(source.replaceAll('"worklet";', ""));
  expect(() => graph.effects.forEach((fn) => fn())).toThrow(
    "Tried to synchronously call a Remote Function",
  );
});
