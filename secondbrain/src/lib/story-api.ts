import { NextResponse } from "next/server";
export const storyJson = (value: unknown, status = 200) =>
  NextResponse.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export function storyFailure(error: unknown) {
  const code = (error as { code?: string })?.code;
  const message = (error as { message?: string })?.message;
  if (code === "P0002")
    return storyJson({ error: "Historia o entrada no encontrada." }, 404);
  const messages: Record<string, string> = {
    active_limit:
      "Puedes seguir hasta tres historias a la vez. Cierra una antes de abrir otra.",
    version_conflict:
      "La historia ha cambiado. Actualízala antes de guardar; tu borrador sigue aquí.",
    request_conflict:
      "Esta solicitud ya se guardó con otro contenido. Actualiza la historia antes de continuar.",
    story_closed:
      "Esta historia está cerrada. Vuelve a abrirla para añadir un momento.",
  };
  if (code === "P0001" && message && messages[message])
    return storyJson({ error: messages[message] }, 409);
  if (code === "22023" || code === "23514")
    return storyJson(
      {
        error:
          message === "diary_too_long"
            ? "La entrada de ese día es demasiado larga para añadir este momento."
            : "Revisa el texto y la fecha.",
      },
      400,
    );
  return storyJson(
    {
      error:
        "No se pudo completar la operación. Tu texto sigue aquí; puedes reintentarlo.",
    },
    500,
  );
}
export async function storyBody(request: Request) {
  // Read a bounded body even for requests without a truthful Content-Length.
  const reader = request.body?.getReader();
  if (!reader) return null;
  let text = "";
  const decoder = new TextDecoder();
  let bytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 32000) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
  try {
    const data = JSON.parse(text + decoder.decode());
    return data && typeof data === "object" && !Array.isArray(data)
      ? data
      : null;
  } catch {
    return null;
  }
}
