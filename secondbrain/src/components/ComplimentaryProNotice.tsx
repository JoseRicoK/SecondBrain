"use client";

export default function ComplimentaryProNotice({
  active,
}: {
  active?: boolean;
}) {
  if (!active) return null;
  return (
    <aside
      aria-label="Acceso PRO de cortesía"
      className="rounded-2xl border border-purple-200 bg-purple-50 p-4 text-purple-950"
    >
      <p className="font-semibold">Disfruta de PRO gratis</p>
      <p className="mt-1 text-sm leading-relaxed">
        Mientras preparamos los planes de pago, todas las cuentas actuales y
        nuevas disfrutan de los privilegios PRO sin coste. Es un acceso
        temporal, sin fecha de finalización definida.
      </p>
      <p className="mt-2 text-xs leading-relaxed">
        No necesitas tarjeta y este acceso no activa una suscripción de pago.
      </p>
    </aside>
  );
}
