import { useTheme } from "./theme";
import { useMemo, useState, type ReactNode } from "react";
import { Linking, Platform, ScrollView, Text, View } from "react-native";
import type { Definition, Nodes } from "mdast";
import { parseMarkdown, safeMarkdownLink } from "../lib/markdown";

export function MarkdownMessage({ content }: { content: string }) {
  const { colors, color: themedColor } = useTheme();
  const tree = useMemo(() => parseMarkdown(content), [content]);
  const [linkError, setLinkError] = useState(false);
  const definitions = new Map<string, Definition>();
  function collect(node: Nodes) {
    if (node.type === "definition") definitions.set(node.identifier, node);
    if ("children" in node) node.children.forEach(collect);
  }
  collect(tree);
  const body = { fontSize: 16, lineHeight: 25, color: colors.ink };
  function link(label: ReactNode, url: string, key: string) {
    const target = safeMarkdownLink(url);
    return target ? (
      <Text
        key={key}
        accessibilityRole="link"
        style={{ color: colors.purple, textDecorationLine: "underline" }}
        onPress={() => {
          setLinkError(false);
          void Linking.openURL(target).catch(() => setLinkError(true));
        }}
      >
        {label}
      </Text>
    ) : (
      <Text key={key}>{label}</Text>
    );
  }
  function inline(node: Nodes, key: string): ReactNode {
    switch (node.type) {
      case "text":
        return node.value;
      case "strong":
        return (
          <Text key={key} style={{ fontWeight: "700" }}>
            {node.children.map((n, i) => inline(n, `${key}:${i}`))}
          </Text>
        );
      case "emphasis":
        return (
          <Text key={key} style={{ fontStyle: "italic" }}>
            {node.children.map((n, i) => inline(n, `${key}:${i}`))}
          </Text>
        );
      case "delete":
        return (
          <Text key={key} style={{ textDecorationLine: "line-through" }}>
            {node.children.map((n, i) => inline(n, `${key}:${i}`))}
          </Text>
        );
      case "inlineCode":
        return (
          <Text
            key={key}
            style={{
              fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
              fontSize: 14,
              backgroundColor: themedColor("#e9e3f3"),
            }}
          >
            {node.value}
          </Text>
        );
      case "break":
        return "\n";
      case "link":
        return link(
          node.children.map((n, i) => inline(n, `${key}:${i}`)),
          node.url,
          key,
        );
      case "linkReference": {
        const definition = definitions.get(node.identifier);
        const label = node.children.map((n, i) => inline(n, `${key}:${i}`));
        return definition ? (
          link(label, definition.url, key)
        ) : (
          <Text key={key}>{label}</Text>
        );
      }
      case "image":
      case "imageReference":
        return node.alt || "";
      case "html":
        return null;
      default:
        return "value" in node ? node.value : null;
    }
  }
  function blocks(nodes: Nodes[], prefix: string): ReactNode {
    return nodes.map((node, i) => block(node, `${prefix}:${i}`));
  }
  function block(node: Nodes, key: string): ReactNode {
    switch (node.type) {
      case "root":
        return (
          <View key={key} style={{ gap: 12 }}>
            {blocks(node.children, key)}
          </View>
        );
      case "paragraph":
        return (
          <Text key={key} selectable style={body}>
            {node.children.map((n, i) => inline(n, `${key}:${i}`))}
          </Text>
        );
      case "heading":
        return (
          <Text
            key={key}
            accessibilityRole="header"
            selectable
            style={[
              body,
              {
                fontSize: node.depth === 1 ? 23 : node.depth === 2 ? 20 : 18,
                lineHeight: node.depth === 1 ? 31 : 27,
                fontWeight: "700",
                marginTop: 4,
              },
            ]}
          >
            {node.children.map((n, i) => inline(n, `${key}:${i}`))}
          </Text>
        );
      case "blockquote":
        return (
          <View
            key={key}
            style={{
              borderLeftWidth: 3,
              borderLeftColor: themedColor("#c4b5fd"),
              paddingLeft: 12,
              gap: 10,
            }}
          >
            {blocks(node.children, key)}
          </View>
        );
      case "list":
        return (
          <View key={key} style={{ gap: 9 }}>
            {node.children.map((item, i) => (
              <View
                key={`${key}:${i}`}
                style={{
                  flexDirection: "row",
                  gap: 8,
                  alignItems: "flex-start",
                }}
              >
                <Text style={[body, { minWidth: 20, color: colors.purple }]}>
                  {item.checked != null
                    ? item.checked
                      ? "☑"
                      : "☐"
                    : node.ordered
                      ? `${(node.start || 1) + i}.`
                      : "•"}
                </Text>
                <View style={{ flex: 1, minWidth: 0, gap: 8 }}>
                  {blocks(item.children, `${key}:${i}`)}
                </View>
              </View>
            ))}
          </View>
        );
      case "code":
        return (
          <ScrollView
            key={key}
            horizontal
            style={{
              backgroundColor: themedColor("#eae5f3"),
              borderRadius: 10,
            }}
            contentContainerStyle={{ padding: 12 }}
          >
            <Text
              selectable
              style={{
                fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
                fontSize: 13,
                lineHeight: 21,
                color: colors.ink,
              }}
            >
              {node.value}
            </Text>
          </ScrollView>
        );
      case "thematicBreak":
        return (
          <View
            key={key}
            style={{
              height: 1,
              backgroundColor: themedColor("#d8d0e7"),
              marginVertical: 5,
            }}
          />
        );
      case "table":
        return (
          <ScrollView key={key} horizontal style={{ maxWidth: "100%" }}>
            <View
              accessibilityLabel="Tabla"
              style={{
                borderWidth: 1,
                borderColor: themedColor("#ddd6e8"),
                borderRadius: 8,
                overflow: "hidden",
              }}
            >
              {node.children.map((row, r) => (
                <View
                  key={r}
                  style={{
                    flexDirection: "row",
                    backgroundColor:
                      r === 0 ? themedColor("#eae4f4") : themedColor("#faf8fe"),
                  }}
                >
                  {row.children.map((cell, c) => (
                    <View
                      key={c}
                      style={{
                        width: 170,
                        padding: 10,
                        borderRightWidth: 1,
                        borderBottomWidth: 1,
                        borderColor: themedColor("#ddd6e8"),
                      }}
                    >
                      <Text
                        selectable
                        style={[
                          body,
                          {
                            fontSize: 14,
                            fontWeight: r === 0 ? "700" : "400",
                            textAlign: node.align?.[c] || "left",
                          },
                        ]}
                      >
                        {cell.children.map((n, i) =>
                          inline(n, `${key}:${r}:${c}:${i}`),
                        )}
                      </Text>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </ScrollView>
        );
      case "definition":
      case "html":
        return null;
      default:
        return "children" in node ? (
          <View key={key} style={{ gap: 10 }}>
            {blocks(node.children, key)}
          </View>
        ) : (
          <Text key={key} selectable style={body}>
            {inline(node, key)}
          </Text>
        );
    }
  }
  return (
    <View
      testID="markdown-message"
      style={{ gap: 12, flexShrink: 1, maxWidth: "100%" }}
    >
      {blocks(tree.children, "message")}
      {linkError && (
        <Text accessibilityRole="alert" style={{ color: colors.danger }}>
          No se pudo abrir el enlace.
        </Text>
      )}
    </View>
  );
}
