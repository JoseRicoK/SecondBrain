import {
  createElement,
  memo,
  useMemo,
  useState,
  useEffect,
  type ReactNode,
} from "react";
import { Platform, Text, View } from "react-native";
import Svg, { Circle, Line, Text as SvgText, G } from "react-native-svg";
import {
  GestureDetector,
  usePanGesture,
  usePinchGesture,
  useTapGesture,
  useSimultaneousGestures,
} from "react-native-gesture-handler";
import Animated, {
  useAnimatedProps,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useTheme } from "../theme";
import { Button } from "../ui";
import {
  graphScreen,
  graphWorld,
  graphHit,
  graphRadius,
  relaxGraph,
  type GraphPosition,
  type GraphCamera,
} from "../../lib/graph-camera";
import { personLabel, emotions, type Connection } from "../../lib/statistics";
import type { NetworkPoint } from "../../lib/people-network";

const MovingCircle = Animated.createAnimatedComponent(Circle);
const MovingText = Animated.createAnimatedComponent(SvgText);
const MovingLine = Animated.createAnimatedComponent(Line);
type Scene = {
  positions: SharedValue<GraphPosition[]>;
  camera: SharedValue<GraphCamera>;
};
function Target({
  label,
  activate,
  children,
}: {
  label: string;
  activate: () => void;
  children: ReactNode;
}) {
  if (Platform.OS === "web")
    return createElement(
      "g",
      {
        role: "button",
        "aria-label": label,
        tabIndex: 0,
        onKeyDown: (e: { key: string; preventDefault: () => void }) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            activate();
          }
        },
      },
      children,
    );
  return (
    <G
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      onAccessibilityTap={activate}
    >
      {children}
    </G>
  );
}
const GraphNode = memo(function GraphNode({
  point,
  index,
  scene,
  selected,
  mood,
  select,
  labelThreshold,
}: {
  point: NetworkPoint;
  index: number;
  scene: Scene;
  selected: boolean;
  mood: boolean;
  select: (id: string) => void;
  labelThreshold: number;
}) {
  const { colors } = useTheme();
  const circle = useAnimatedProps(() => {
    const c = scene.camera.get(),
      p = graphScreen(scene.positions.get()[index], c);
    return { cx: p.x, cy: p.y, r: graphRadius(point.radius, c.zoom) };
  });
  const text = useAnimatedProps(() => {
    const c = scene.camera.get(),
      p = graphScreen(scene.positions.get()[index], c);
    return {
      x: p.x,
      y: p.y + graphRadius(point.radius, c.zoom) + 16,
      opacity: c.zoom < labelThreshold && !selected ? 0 : 1,
    };
  });
  const strongest = mood
    ? emotions
        .filter((e) => point.person.emotions?.averages[e.key] != null)
        .sort(
          (a, b) =>
            point.person.emotions!.averages[b.key]! -
            point.person.emotions!.averages[a.key]!,
        )[0]
    : null;
  const tint = strongest?.color || colors.purple;
  return (
    <Target
      label={`${personLabel(point.person)}, ${point.person.count} entradas`}
      activate={() => select(point.person.name)}
    >
      <MovingCircle
        testID={`interactive-person-${index}`}
        animatedProps={circle}
        fill={selected ? colors.primary : tint}
        stroke={selected ? colors.ink : tint}
        strokeWidth={selected ? 2 : 0}
      />
      <MovingText
        animatedProps={text}
        textAnchor="middle"
        fontSize={12}
        fontWeight={selected ? "700" : "500"}
        fill={colors.ink}
      >
        {personLabel(point.person)}
      </MovingText>
    </Target>
  );
});

const GraphEdge = memo(function GraphEdge({
  connection,
  a,
  b,
  scene,
  focus,
  open,
}: {
  connection: Connection;
  a: number;
  b: number;
  scene: Scene;
  focus: string;
  open: (connection: Connection) => void;
}) {
  const { colors } = useTheme();
  const line = useAnimatedProps(() => {
    const c = scene.camera.get(),
      p = scene.positions.get();
    const x = graphScreen(p[a], c),
      y = graphScreen(p[b], c);
    return { x1: x.x, y1: x.y, x2: y.x, y2: y.y };
  });
  const active =
    !focus || connection.source === focus || connection.target === focus;
  return (
    <Target
      label={`Ver ${connection.count} recuerdos de ${connection.sourceLabel || connection.source} y ${connection.targetLabel || connection.target}`}
      activate={() => open(connection)}
    >
      <MovingLine
        animatedProps={line}
        stroke={active ? colors.purple : colors.muted}
        strokeWidth={Math.min(2.5, 0.6 + Math.log1p(connection.count) * 0.4)}
        opacity={active ? 0.55 : 0.2}
      />
    </Target>
  );
});

export function InteractivePeopleGraph({
  points,
  side,
  connections,
  focus,
  mood,
  select,
  connect,
}: {
  points: NetworkPoint[];
  side: number;
  connections: Connection[];
  focus: string;
  mood: boolean;
  select: (id: string) => void;
  connect: (connection: Connection) => void;
}) {
  const { colors, s, color: themedColor } = useTheme();
  const [viewport, setViewport] = useState({ width: 1, height: 1 });
  const [zoom, setZoom] = useState(1);
  const fit = Math.min(viewport.width / side, viewport.height / side) * 0.9;
  const initial = useMemo(
    () => points.map((p) => ({ x: p.x, y: p.y })),
    [points],
  );
  const positions = useSharedValue(initial.map((point) => ({ ...point })));
  const camera = useSharedValue<GraphCamera>({
    ...viewport,
    side,
    fit,
    zoom: 1,
    x: 0,
    y: 0,
  });
  const drag = useSharedValue(-1),
    active = useSharedValue(-1),
    heat = useSharedValue(0);
  const start = useSharedValue({ x: 0, y: 0 }),
    origin = useSharedValue({ x: 0, y: 0 }),
    startCamera = useSharedValue({ x: 0, y: 0, zoom: 1 });
  const anchor = useSharedValue({ x: 0, y: 0 });
  const ids = useMemo(() => points.map((p) => p.person.name), [points]);
  const radii = useMemo(() => points.map((p) => p.radius), [points]);
  const index = useMemo(() => new Map(ids.map((id, i) => [id, i])), [ids]);
  const edges = useMemo(
    () =>
      connections.flatMap((connection) => {
        const a = index.get(connection.source),
          b = index.get(connection.target);
        return a == null || b == null ? [] : [{ connection, a, b }];
      }),
    [connections, index],
  );
  const neighbours = useMemo(() => {
    const lists: { index: number; count: number }[][] = points.map(() => []);
    for (const edge of edges) {
      lists[edge.a].push({ index: edge.b, count: edge.connection.count });
      lists[edge.b].push({ index: edge.a, count: edge.connection.count });
    }
    return lists.map((items) =>
      items
        .sort((a, b) => b.count - a.count)
        .slice(0, 64)
        .map((item) => item.index),
    );
  }, [points, edges]);
  const scene = useMemo(() => ({ positions, camera }), [positions, camera]);
  useEffect(() => {
    camera.modify((c) => {
      "worklet";
      return { ...c, ...viewport, side, fit };
    }, true);
  }, [viewport, side, fit, camera]);
  useFrameCallback(() => {
    "worklet";
    if (heat.get() < 0.01 || active.get() < 0) return;
    positions.modify((value) => {
      "worklet";
      relaxGraph(
        value,
        active.get(),
        neighbours[active.get()] || [],
        radii,
        heat.get(),
      );
      return value;
    }, true);
    if (drag.get() < 0) heat.set(heat.get() * 0.92);
  });
  const pan = usePanGesture({
    minDistance: 4,
    maxPointers: 1,
    onBegin: (event) => {
      "worklet";
      start.set({ x: event.x, y: event.y });
    },
    onActivate: (event) => {
      "worklet";
      const c = camera.get(),
        hit = graphHit(start.get(), positions.get(), radii, c);
      drag.set(hit);
      startCamera.set({ x: c.x, y: c.y, zoom: c.zoom });
      if (hit >= 0) {
        active.set(hit);
        origin.set({ ...positions.get()[hit] });
        heat.set(1);
      }
    },
    onUpdate: (event) => {
      "worklet";
      const i = drag.get();
      if (i >= 0) {
        const c = camera.get(),
          o = origin.get();
        positions.modify((p) => {
          "worklet";
          p[i] = {
            x: o.x + event.translationX / (c.fit * c.zoom),
            y: o.y + event.translationY / (c.fit * c.zoom),
          };
          return p;
        }, true);
      } else {
        const o = startCamera.get();
        camera.modify(
          (c) => {
            "worklet";
            return {
              ...c,
              x: o.x + event.translationX,
              y: o.y + event.translationY,
            };
          },
          true,
        );
      }
    },
    onFinalize: () => {
      "worklet";
      drag.set(-1);
    },
  });
  const pinch = usePinchGesture({
    onActivate: (event) => {
      "worklet";
      drag.set(-1);
      const c = camera.get();
      startCamera.set({ x: c.x, y: c.y, zoom: c.zoom });
      anchor.set(graphWorld({ x: event.focalX, y: event.focalY }, c));
    },
    onUpdate: (event) => {
      "worklet";
      const z = Math.min(
          8,
          Math.max(0.35, startCamera.get().zoom * event.scale),
        ),
        a = anchor.get();
      camera.modify(
        (c) => {
          "worklet";
          return {
            ...c,
            zoom: z,
            x: event.focalX - c.width / 2 - (a.x - c.side / 2) * c.fit * z,
            y: event.focalY - c.height / 2 - (a.y - c.side / 2) * c.fit * z,
          };
        },
        true,
      );
    },
    onDeactivate: () => {
      "worklet";
      scheduleOnRN(setZoom, camera.get().zoom);
    },
  });
  const tap = useTapGesture({
    maxDistance: 4,
    onDeactivate: (event) => {
      "worklet";
      if (event.canceled) return;
      const c = camera.get(),
        p = positions.get(),
        hit = graphHit({ x: event.x, y: event.y }, p, radii, c);
      if (hit >= 0) {
        scheduleOnRN(select, ids[hit]);
        return;
      }
      let best = -1,
        distance = 10;
      for (let i = 0; i < edges.length; i++) {
        const a = graphScreen(p[edges[i].a], c),
          b = graphScreen(p[edges[i].b], c),
          dx = b.x - a.x,
          dy = b.y - a.y,
          t = Math.max(
            0,
            Math.min(
              1,
              ((event.x - a.x) * dx + (event.y - a.y) * dy) /
                Math.max(1, dx * dx + dy * dy),
            ),
          ),
          d = Math.hypot(event.x - a.x - dx * t, event.y - a.y - dy * t);
        if (d < distance) {
          distance = d;
          best = i;
        }
      }
      if (best >= 0) scheduleOnRN(connect, edges[best].connection);
    },
  });
  const gesture = useSimultaneousGestures(pan, pinch, tap);
  function changeZoom(next: number) {
    const z = Math.min(8, Math.max(0.35, next));
    camera.modify((c) => {
      "worklet";
      return { ...c, zoom: z };
    }, true);
    setZoom(z);
  }
  function reset() {
    heat.set(0);
    active.set(-1);
    positions.set(initial.map((p) => ({ ...p })));
    camera.modify((c) => {
      "worklet";
      return { ...c, zoom: 1, x: 0, y: 0 };
    }, true);
    setZoom(1);
  }
  return (
    <View style={{ flex: 1 }}>
      <View
        testID="people-network-viewport"
        style={{ flex: 1, backgroundColor: themedColor("#fff") }}
        onLayout={({ nativeEvent: { layout } }) =>
          setViewport((p) =>
            p.width === layout.width && p.height === layout.height
              ? p
              : { width: layout.width, height: layout.height },
          )
        }
      >
        <GestureDetector gesture={gesture} touchAction="none">
          <View
            testID="people-network-gesture-area"
            collapsable={false}
            style={{ flex: 1, overflow: "hidden" }}
          >
            <Svg
              testID="people-network-canvas"
              fontFamily={Platform.OS === "web" ? "system-ui, sans-serif" : "System"}
              width={viewport.width}
              height={viewport.height}
            >
              {edges.map(({ connection, a, b }) => (
                <GraphEdge
                  key={connection.key}
                  connection={connection}
                  a={a}
                  b={b}
                  scene={scene}
                  focus={focus}
                  open={connect}
                />
              ))}
              {points.map((point, i) => (
                <GraphNode
                  key={point.person.name}
                  point={point}
                  index={i}
                  scene={scene}
                  selected={point.person.name === focus}
                  mood={mood}
                  select={select}
                  labelThreshold={Math.max(
                    0.7,
                    Math.min(3, Math.sqrt(points.length / 24)),
                  )}
                />
              ))}
            </Svg>
          </View>
        </GestureDetector>
      </View>
      <View
        style={[
          s.row,
          {
            justifyContent: "center",
            paddingHorizontal: 16,
            paddingVertical: 10,
            borderTopWidth: 1,
            borderTopColor: colors.border,
          },
        ]}
      >
        <Button
          title="Alejar mapa"
          icon="minus"
          iconOnly
          tone="quiet"
          disabled={zoom <= 0.35}
          onPress={() => changeZoom(zoom - 0.25)}
        />
        <Text style={s.label}>{Math.round(zoom * 100)} %</Text>
        <Button
          title="Acercar mapa"
          icon="plus"
          iconOnly
          tone="quiet"
          disabled={zoom >= 8}
          onPress={() => changeZoom(zoom + 0.25)}
        />
        <Button
          title="Restablecer mapa"
          icon="crosshair"
          iconOnly
          tone="quiet"
          onPress={reset}
        />
      </View>
    </View>
  );
}
