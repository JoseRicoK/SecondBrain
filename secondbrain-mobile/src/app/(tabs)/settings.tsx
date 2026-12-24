import { useTransientNotice } from "../../hooks/useTransientNotice";
import { useTheme } from "./../../components/theme";
import { useEffect, useRef, useState } from "react";
import { Alert, Linking, Platform, Text } from "react-native";
import { useSession } from "../../providers/SessionProvider";
import { useResource } from "../../hooks/useResource";
import { api, post } from "../../lib/data";
import type { Plan } from "../../lib/contracts";
import {
  Button,
  Card,
  Copy,
  Input,
  Notice,
  ResourceState,
  Title,
} from "../../components/ui";
import { CollapsingScreen } from "../../components/CollapsingScreen";
import { demoMode } from "../../lib/supabase";
export default function Settings() {
  const { s, colors, dark } = useTheme();
  const { user, signOut } = useSession();
  const plan = useResource<Plan>("plan", (signal) =>
    api(
      `/api/subscription/status?userId=${encodeURIComponent(user!.id)}`,
      user!.id,
      { signal },
    ),
  );
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useTransientNotice();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const alive = useRef(true);
  const lock = useRef(false);
  const abort = useRef(new AbortController());
  useEffect(
    () => () => {
      alive.current = false;
      abort.current.abort();
    },
    [],
  );
  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await action();
    } catch (failure) {
      if (alive.current) setError((failure as Error).message);
    } finally {
      lock.current = false;
      if (alive.current) setBusy(false);
    }
  }
  async function logout() {
    const action = () => void run(signOut);
    if (Platform.OS === "web") {
      if (
        window.confirm(
          "¿Cerrar sesión? Los borradores sin guardar se perderán.",
        )
      )
        action();
    } else
      Alert.alert("Cerrar sesión", "Los borradores sin guardar se perderán.", [
        { text: "Volver", style: "cancel" },
        { text: "Cerrar sesión", onPress: action },
      ]);
  }
  return (
    <CollapsingScreen title="Ajustes" padded>
      {error && <Notice error>{error}</Notice>}
      {notice && <Notice>{notice}</Notice>}
      <Card>
        <Title>Tu cuenta</Title>
        <Copy>
          {user!.user_metadata.display_name ||
            user!.user_metadata.full_name ||
            "Mi cuenta"}
        </Copy>
        <Text style={s.label}>Correo de tu cuenta</Text>
        <Copy muted>{user!.email}</Copy>
        <Button
          title="Cerrar sesión"
          icon="log-out"
          tone="quiet"
          onPress={() => void logout()}
          disabled={busy}
        />
      </Card>
      <Card>
        <Title>Apariencia</Title>
        <Copy>{dark ? "Modo oscuro" : "Modo claro"}</Copy>
        <Copy muted>
          Se adapta automáticamente a la apariencia de tu dispositivo.
        </Copy>
      </Card>
      <Card>
        <Title>Tu plan</Title>
        <ResourceState
          loading={plan.loading}
          error={plan.error}
          retry={plan.reload}
        />
        {plan.data && (
          <>
            <Text
              style={{ fontSize: 24, fontWeight: "700", color: colors.ink }}
            >
              {plan.data.currentPlan.toUpperCase()}
            </Text>
            <Copy muted>
              Chat personal: {plan.data.monthlyUsage.personalChatMessages || 0}{" "}
              / {plan.data.planLimits.personalChatMessages} este mes.
            </Copy>
            <Copy muted>
              Chats de personas:{" "}
              {plan.data.monthlyUsage.personChatMessages || 0} /{" "}
              {plan.data.planLimits.personChatMessages} este mes, compartidos
              entre todas las personas.
            </Copy>
          </>
        )}
      </Card>
      <Card>
        <Title>Ayúdanos a mejorar</Title>
        <Copy muted>Cuéntanos una sugerencia o algo que no funciona.</Copy>
        <Input
          accessibilityLabel="Sugerencia o problema"
          placeholder="Escribe tu mensaje…"
          value={feedback}
          onChangeText={setFeedback}
          multiline
          maxLength={5000}
          editable={!busy}
        />
        <Button
          title={busy ? "Enviando…" : "Enviar sugerencia"}
          icon="send"
          onPress={() =>
            void run(async () => {
              await post(
                "/api/send-feedback",
                user!.id,
                { type: "suggestion", message: feedback },
                abort.current.signal,
              );
              if (alive.current) {
                setFeedback("");
                setNotice(
                  "Tu sugerencia se ha guardado. Gracias por compartirla.",
                );
              }
            })
          }
          disabled={busy || !feedback.trim() || demoMode}
        />
      </Card>
      <Button
        title="Política de privacidad"
        icon="shield"
        tone="quiet"
        onPress={() => {
          void Linking.openURL("https://www.lumadiary.com/privacidad").catch(
            () => setError("No se pudo abrir el navegador."),
          );
        }}
      />
      <Card>
        <Title>Eliminar cuenta</Title>
        <Copy muted>
          Esta acción elimina tu cuenta y tus datos. Si tienes una suscripción,
          se cancela y finaliza el acceso de pago inmediatamente. No implica un
          reembolso.
        </Copy>
        {confirmDelete ? (
          <>
            <Notice error>
              La eliminación es definitiva. Escribe ELIMINAR para confirmar.
            </Notice>
            <Input
              accessibilityLabel="Escribe ELIMINAR para confirmar"
              value={confirmation}
              onChangeText={setConfirmation}
              autoCapitalize="characters"
              editable={!busy}
            />
            <Button
              title="Eliminar definitivamente mi cuenta"
              tone="danger"
              onPress={() =>
                void run(async () => {
                  await post(
                    "/api/account",
                    user!.id,
                    {},
                    abort.current.signal,
                  );
                  await signOut();
                })
              }
              disabled={busy || confirmation !== "ELIMINAR" || demoMode}
            />
            <Button
              title="Conservar mi cuenta"
              tone="quiet"
              onPress={() => {
                setConfirmDelete(false);
                setConfirmation("");
              }}
              disabled={busy}
            />
          </>
        ) : (
          <Button
            title="Eliminar mi cuenta"
            tone="quiet"
            onPress={() => setConfirmDelete(true)}
            disabled={busy || demoMode}
          />
        )}
      </Card>
    </CollapsingScreen>
  );
}
