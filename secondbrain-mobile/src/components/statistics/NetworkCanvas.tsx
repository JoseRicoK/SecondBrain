import { useTheme } from "./../theme";
import { createElement, useMemo, useId, type ReactNode } from "react";
import { Platform } from "react-native";
import Svg, {
  Circle,
  G,
  Line,
  Text as SvgText,
  Defs,
  LinearGradient,
  Stop,
  Rect,
} from "react-native-svg";
import {
  emotions,
  personLabel,
  type Connection,
  type PersonMetric,
} from "../../lib/statistics";
import { connectionBadges, layoutPeople } from "../../lib/people-network";
import { InteractivePeopleGraph } from "./InteractivePeopleGraph";
// React Native Web rewrites SVG groups with a button accessibility role into
// HTML <button> elements, which cannot draw SVG children. Keep real SVG groups
// in the browser while preserving native SVG touch/accessibility on devices.
function InteractiveGroup({
  children,
  label,
  onPress,
}: {
  children: ReactNode;
  label: string;
  onPress: () => void;
}) {
  if (Platform.OS === "web")
    return createElement(
      "g",
      {
        role: "button",
        "aria-label": label,
        tabIndex: 0,
        onClick: onPress,
        onKeyDown: (event: { key: string; preventDefault: () => void }) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            onPress();
          }
        },
        style: { cursor: "pointer" },
      },
      children,
    );
  return (
    <G onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      {children}
    </G>
  );
}

function personColor(person: PersonMetric, mood: boolean) {
  if (!mood) return "#8b7bd1";
  const known = emotions.filter(
    (e) => person.emotions?.averages[e.key] != null,
  );
  const strongest = known.sort(
    (a, b) =>
      person.emotions!.averages[b.key]! - person.emotions!.averages[a.key]!,
  )[0];
  return strongest && person.emotions!.averages[strongest.key]! > 0
    ? strongest.color
    : "#94a3b8";
}
export function Network({
  people,
  connections,
  focus,
  select,
  connect,
  mood,
  full = false,
}: {
  people: PersonMetric[];
  connections: Connection[];
  focus: string;
  select: (id: string) => void;
  connect: (pair: Connection) => void;
  mood: boolean;
  full?: boolean;
}) {
  const { colors, color: themedColor } = useTheme();
  const { points, side } = useMemo(
    () => layoutPeople(people, connections, focus),
    [people, connections, focus],
  );
  const byId = useMemo(
    () => new Map(points.map((p) => [p.person.name, p])),
    [points],
  );
  const badges = useMemo(() => {
    const highlighted = connections.filter(
      (c) => !focus || c.source === focus || c.target === focus,
    );
    const labelled =
      points.length > 40
        ? [...highlighted].sort((a, b) => b.count - a.count).slice(0, 60)
        : highlighted;
    return connectionBadges(points, labelled, side);
  }, [points, connections, focus, side]);
  const backgroundId = useId().replace(/:/g, "");
  const maxWeight = Math.max(1, ...connections.map((c) => c.count));
  const drawing = useMemo(
    () => (
      <Svg
        testID="people-network-canvas"
        fontFamily={Platform.OS === "web" ? "system-ui, sans-serif" : "System"}
        width="100%"
        height={330}
        viewBox={`0 0 ${side} ${side}`}
      >
        <Defs>
          <LinearGradient id={backgroundId} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={themedColor("#f0ecff")} />
            <Stop offset="1" stopColor={themedColor("#effaf9")} />
          </LinearGradient>
        </Defs>
        {!full && (
          <Rect
            width={side}
            height={side}
            rx={24}
            fill={`url(#${backgroundId})`}
          />
        )}
        <Circle
          cx={side / 2}
          cy={side / 2}
          r={side * 0.36}
          fill="none"
          stroke={themedColor("#ded8f3")}
          strokeDasharray="3 8"
        />
        <Circle
          cx={side / 2}
          cy={side / 2}
          r={side * 0.2}
          fill="none"
          stroke={themedColor("#ded8f3")}
          strokeDasharray="3 8"
        />
        {connections.map((pair) => {
          const a = byId.get(pair.source),
            b = byId.get(pair.target);
          if (!a || !b) return null;
          const highlighted =
            !focus || pair.source === focus || pair.target === focus;
          const { x, y } = badges.get(pair.key) || {
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
          };
          const label = `Ver ${pair.count} recuerdos de ${pair.sourceLabel || pair.source} y ${pair.targetLabel || pair.target}`;
          const showBadge = highlighted && badges.has(pair.key);
          return (
            <G key={pair.key}>
              <InteractiveGroup
                onPress={() => connect(pair)}
                label={
                  showBadge
                    ? `Explorar conexión de ${pair.sourceLabel || pair.source} y ${pair.targetLabel || pair.target}`
                    : label
                }
              >
                <Line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke="transparent"
                  strokeWidth={24}
                />
                <Line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={highlighted ? "#9a89cf" : themedColor("#d8d3e5")}
                  strokeWidth={1.5 + (3 * pair.count) / maxWeight}
                  opacity={highlighted ? 0.85 : 0.45}
                />
              </InteractiveGroup>
              {showBadge && (
                <InteractiveGroup onPress={() => connect(pair)} label={label}>
                  <Circle cx={x} cy={y} r={18} fill="transparent" />
                  <Circle
                    cx={x}
                    cy={y}
                    r={13}
                    fill={themedColor("#fff")}
                    stroke={themedColor("#e5def4")}
                  />
                  <SvgText
                    x={x}
                    y={y + 4}
                    fill={colors.purple}
                    fontSize={11}
                    textAnchor="middle"
                    fontWeight="700"
                  >
                    {pair.count}
                  </SvgText>
                </InteractiveGroup>
              )}
            </G>
          );
        })}
        {points.map(({ person, x, y, radius }) => {
          const selected = person.name === focus,
            color = personColor(person, mood);
          const label = personLabel(person),
            first = label.split(" ")[0];
          const initials = label
            .split(/\s+/)
            .slice(0, 2)
            .map((word) => word[0])
            .join("")
            .toLocaleUpperCase("es");
          return (
            <InteractiveGroup
              key={person.name}
              onPress={() => select(person.name)}
              label={`${label}, ${person.count} entradas`}
            >
              {selected && (
                <Circle
                  cx={x}
                  cy={y}
                  r={radius + 7}
                  fill="none"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  opacity={0.55}
                />
              )}
              <Circle
                cx={x}
                cy={y + 3}
                r={radius}
                fill={themedColor("#ddd6ed")}
                opacity={0.5}
              />
              <Circle
                cx={x}
                cy={y}
                r={radius}
                fill={selected ? "#7350c6" : themedColor("#fff")}
                stroke={selected ? "#7350c6" : color}
                strokeWidth={2.5}
              />
              <SvgText
                x={x}
                y={y + 5}
                textAnchor="middle"
                fontSize={18}
                fontWeight="700"
                fill={selected ? "#fff" : color}
              >
                {initials}
              </SvgText>
              <Circle
                cx={x + radius * 0.75}
                cy={y - radius * 0.7}
                r={12}
                fill={selected ? "#51378e" : color}
              />
              <SvgText
                x={x + radius * 0.75}
                y={y - radius * 0.7 + 4}
                textAnchor="middle"
                fill="#fff"
                fontSize={10}
                fontWeight="700"
              >
                {person.count}
              </SvgText>
              <SvgText
                x={x}
                y={y + radius + 20}
                textAnchor="middle"
                fontWeight="600"
                fontSize={12}
                fill={colors.ink}
              >
                {first.length > 15 ? first.slice(0, 14) + "…" : first}
              </SvgText>
              {label.includes(" ") && (
                <SvgText
                  x={x}
                  y={y + radius + 35}
                  textAnchor="middle"
                  fontSize={10}
                  fill={colors.muted}
                >
                  {label.slice(first.length + 1, first.length + 19)}
                  {label.length > first.length + 19 ? "…" : ""}
                </SvgText>
              )}
            </InteractiveGroup>
          );
        })}
      </Svg>
    ),
    [
      full,
      side,
      points,
      connections,
      focus,
      mood,
      colors,
      themedColor,
      backgroundId,
      badges,
      maxWeight,
      byId,
      connect,
      select,
    ],
  );
  if (full)
    return (
      <InteractivePeopleGraph
        points={points}
        side={side}
        connections={connections}
        focus={focus}
        mood={mood}
        select={select}
        connect={connect}
      />
    );
  return drawing;
}
