import { useTheme } from "./../components/theme";
import { useEffect, useRef, useState, type ComponentRef } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSession } from "../providers/SessionProvider";
import { post } from "../lib/data";
import { MarkdownMessage } from "../components/MarkdownMessage";
import { demoMode } from "../lib/supabase";
import type { Message } from "../lib/contracts";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import { localDate } from "../lib/dates";
import { Button, Copy, Icon, Input, Notice, Title } from "../components/ui";

export default function Chat() {
  const params = useLocalSearchParams<{
    personId?: string;
    personName?: string;
  }>();
  return (
    <ChatPanel
      key={params.personId || "personal"}
      personId={params.personId}
      personName={params.personName}
    />
  );
}
function ChatPanel({
  personId,
  personName,
}: {
  personId?: string;
  personName?: string;
}) {
  const { colors, color: themedColor } = useTheme();
  const { user } = useSession();
  const insets = useSafeAreaInsets();
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardOpen(true),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardOpen(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lock = useRef(false);
  const alive = useRef(true);
  const controller = useRef(new AbortController());
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  useEffect(
    () => () => {
      alive.current = false;
      controller.current.abort();
    },
    [],
  );
  async function send() {
    if (lock.current || !input.trim()) return;
    const text = input.trim();
    lock.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await post<{ response: string }>(
        personId ? "/api/chat-person" : "/api/personal-chat",
        user!.id,
        {
          message: text,
          conversationHistory: messages.slice(-50),
          currentDate: localDate(),
          ...(personId ? { person: { id: personId } } : { userId: user!.id }),
        },
        controller.current.signal,
      );
      if (alive.current) {
        setMessages((previous) => [
          ...previous,
          { role: "user", content: text },
          { role: "assistant", content: result.response },
        ]);
        setInput("");
      }
    } catch (failure) {
      if (alive.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  return (
    <SafeAreaView
      style={{ flex: 1, backgroundColor: themedColor("#fff") }}
      edges={["top", "left", "right"]}
    >
      <View
        style={{
          minHeight: 64,
          paddingHorizontal: 12,
          paddingVertical: 8,
          flexDirection: "row",
          alignItems: "center",
          gap: 10,
          borderBottomWidth: 1,
          borderBottomColor: themedColor("#f1edf8"),
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Volver"
          onPress={() =>
            router.canGoBack() ? router.back() : router.replace("/explore")
          }
          style={{
            width: 44,
            height: 44,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="chevron-left" size={26} color={colors.purple} />
        </Pressable>
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 14,
            backgroundColor: themedColor("#f0eaff"),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="message-circle" color={colors.purple} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text
            accessibilityRole="header"
            style={{ fontSize: 19, fontWeight: "700", color: colors.ink }}
          >
            {personName ? `Chat · ${personName}` : "Chat personal"}
          </Text>
          <Text style={{ fontSize: 12, color: colors.muted }}>
            LumaDiary · Un espacio para reflexionar
          </Text>
        </View>
      </View>
      {demoMode && (
        <Text
          style={{
            textAlign: "center",
            fontSize: 10,
            letterSpacing: 1,
            padding: 6,
            color: colors.purple,
            backgroundColor: themedColor("#ede9fe"),
          }}
        >
          DEMOSTRACIÓN · DATOS FICTICIOS
        </Text>
      )}
      <KeyboardAvoidingView
        style={{ flex: 1, minHeight: 0 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          testID="chat-conversation"
          ref={scroll}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={
            Platform.OS === "ios" ? "interactive" : "on-drag"
          }
          contentContainerStyle={{
            paddingHorizontal: 18,
            paddingVertical: 22,
            gap: 18,
            flexGrow: 1,
          }}
          onContentSizeChange={() => {
            if (messages.length || busy)
              scroll.current?.scrollToEnd({ animated: true });
          }}
        >
          {messages.length === 0 && !busy && (
            <View
              style={{
                flexGrow: 1,
                justifyContent: "center",
                gap: 24,
                width: "100%",
                maxWidth: 600,
                alignSelf: "center",
                paddingVertical: 12,
              }}
            >
              <View style={{ alignItems: "center", gap: 14 }}>
                <View
                  style={{
                    width: 68,
                    height: 68,
                    borderRadius: 24,
                    backgroundColor: themedColor("#f0eaff"),
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon name="message-circle" color={colors.purple} size={32} />
                </View>
                <Title>
                  {personName
                    ? `Hablemos de ${personName}`
                    : "Tu diario tiene mucho que contarte"}
                </Title>
                <Text
                  style={{
                    color: colors.muted,
                    fontSize: 16,
                    lineHeight: 25,
                    textAlign: "center",
                    maxWidth: 380,
                  }}
                >
                  Reflexiona sobre tus recuerdos y encuentra conexiones entre lo
                  que has vivido.
                </Text>
              </View>
              <View style={{ gap: 10 }}>
                {[
                  "¿Qué cosas me han hecho sentir bien?",
                  "Ayúdame a reflexionar sobre estos días",
                  "¿Qué patrones aparecen en mi diario?",
                ].map((question) => (
                  <Pressable
                    key={question}
                    accessibilityRole="button"
                    accessibilityLabel={question}
                    onPress={() => setInput(question)}
                    style={({ pressed }) => ({
                      minHeight: 54,
                      padding: 15,
                      borderRadius: 18,
                      backgroundColor: pressed
                        ? themedColor("#e9e1fa")
                        : themedColor("#f7f5fc"),
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 12,
                    })}
                  >
                    <Icon
                      name="corner-up-left"
                      color={colors.purple}
                      size={18}
                    />
                    <Text
                      style={{
                        flex: 1,
                        color: colors.ink,
                        fontSize: 15,
                        lineHeight: 22,
                      }}
                    >
                      {question}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
          )}
          {messages.map((message, index) => (
            <View
              key={index}
              style={{
                alignSelf: message.role === "user" ? "flex-end" : "flex-start",
                maxWidth: "92%",
                backgroundColor:
                  message.role === "user"
                    ? colors.primary
                    : themedColor("#f5f3fa"),
                padding: 16,
                borderRadius: 20,
                borderBottomRightRadius: message.role === "user" ? 6 : 20,
                borderBottomLeftRadius: message.role === "assistant" ? 6 : 20,
                gap: 7,
              }}
            >
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: "600",
                  color: message.role === "user" ? "#ddd6fe" : colors.muted,
                }}
              >
                {message.role === "user" ? "Tú" : "LumaDiary"}
              </Text>
              {message.role === "assistant" ? (
                <MarkdownMessage content={message.content} />
              ) : (
                <Text
                  selectable
                  style={{ fontSize: 16, lineHeight: 25, color: "#fff" }}
                >
                  {message.content}
                </Text>
              )}
            </View>
          ))}
          {busy && <Copy muted>LumaDiary está escribiendo…</Copy>}
        </ScrollView>
        <View
          testID="chat-composer"
          style={{
            paddingHorizontal: 14,
            paddingTop: 12,
            paddingBottom: keyboardOpen ? 10 : Math.max(insets.bottom, 12),
            backgroundColor: themedColor("#fff"),
            borderTopWidth: 1,
            borderTopColor: themedColor("#f1edf8"),
            gap: 8,
          }}
        >
          {!!error && <Notice error>{error}</Notice>}
          <View
            style={{
              flexDirection: "row",
              alignItems: "flex-end",
              gap: 8,
              width: "100%",
              maxWidth: 760,
              alignSelf: "center",
            }}
          >
            <Input
              accessibilityLabel="Mensaje para LumaDiary"
              placeholder="Escribe tu mensaje…"
              value={input}
              onChangeText={setInput}
              multiline
              maxLength={12000}
              editable={!busy}
              style={{
                flex: 1,
                minHeight: 50,
                maxHeight: 140,
                borderRadius: 24,
                backgroundColor: themedColor("#faf9fd"),
                paddingHorizontal: 18,
                paddingVertical: 13,
              }}
            />
            <Button
              title={busy ? "Enviando…" : "Enviar mensaje"}
              icon="arrow-up"
              iconOnly
              onPress={() => void send()}
              disabled={busy || !input.trim()}
            />
          </View>
          <Text
            style={{ fontSize: 10, color: colors.muted, textAlign: "center" }}
          >
            Las respuestas pueden contener errores. Límites compartidos con la
            web.
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
