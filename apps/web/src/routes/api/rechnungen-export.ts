import { createFileRoute } from "@tanstack/react-router";
import { formatDecimal } from "@haben/core";
import { db } from "../../server/db/index.ts";
import { listInvoices } from "../../server/modules/rechnungen/index.ts";
import { today } from "../../server/today.ts";
import { lesend } from "../../server/lese-route.ts";

const BOM = "\ufeff";

/** ISO-Datum (YYYY-MM-DD) als deutsches Datum (TT.MM.JJJJ); leer, wenn nichts angegeben */
function deutschesDatum(iso: string | null): string {
  if (!iso) return "";
  const teil = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return teil ? `${teil[3]}.${teil[2]}.${teil[1]}` : iso;
}

/** Cent als Euro mit deutschem Dezimaltrennzeichen (123456 → "1.234,56") */
function euro(cents: number): string {
  return formatDecimal(cents);
}

/** Ein CSV-Feld escapen, damit Namen mit Semikolon, Anführungszeichen oder Zeilenumbruch nicht zerbrechen */
function csvFeld(value: string | null | undefined): string {
  const text = value === null || value === undefined ? "" : String(value);
  if (/[",;\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

/** Ersten und letzten Tag eines Monats als ISO-Daten */
function monatsGrenzen(jahr: number, monat: number): { von: string; bis: string } {
  const von = `${jahr}-${String(monat).padStart(2, "0")}-01`;
  // Tag 0 des nächsten Monats = letzter Tag dieses Monats (JS-Monate sind 0-basiert)
  const letzte = new Date(jahr, monat, 0).getDate();
  const bis = `${jahr}-${String(monat).padStart(2, "0")}-${String(letzte).padStart(2, "0")}`;
  return { von, bis };
}

/** Rechnungen als CSV für Excel: /api/rechnungen-export?jahr=2026&monat=3 */
export const Route = createFileRoute("/api/rechnungen-export")({
  server: {
    handlers: {
      GET: lesend(async ({ request }, user) => {
        const searchParams = new URL(request.url).searchParams;
        const jahrRaw = searchParams.get("jahr");
        const monatRaw = searchParams.get("monat");
        let von: string | undefined;
        let bis: string | undefined;
        let monatsSufffix = "";
        if (jahrRaw && monatRaw) {
          const year = Number(jahrRaw);
          const month = Number(monatRaw);
          if (
            !Number.isInteger(year) ||
            year < 2000 ||
            year > 2100 ||
            !Number.isInteger(month) ||
            month < 1 ||
            month > 12
          ) {
            return new Response("Ungültiger Zeitraum", { status: 400 });
          }
          const grenze = monatsGrenzen(year, month);
          von = grenze.von;
          bis = grenze.bis;
          monatsSufffix = `-${jahrRaw}-${String(month).padStart(2, "0")}`;
        }

        // Entwürfe sind Arbeitsstand des Inhabers; für die Steuerberatung zählt nur Festgeschriebenes
        const liste = await listInvoices(today(), undefined, db, bis, von);
        const rechnungen = user.role === "inhaber" ? liste : liste.filter((rechnung) => rechnung.status === "final");

        const zeilen = [
          [
            csvFeld("Position"),
            csvFeld("Rechnungsempfänger"),
            csvFeld("Rechnungsdatum"),
            csvFeld("Brutto"),
            csvFeld("Steuer"),
            csvFeld("Netto"),
            csvFeld("Zahlungsdatum"),
          ].join(";"),
          ...rechnungen.map(
            (rechnung, position) =>
              [
                csvFeld(String(position + 1)),
                csvFeld(rechnung.customer),
                deutschesDatum(rechnung.issueDate),
                euro(rechnung.gross),
                euro(rechnung.tax),
                euro(rechnung.net),
                deutschesDatum(rechnung.settledOn),
              ].join(";"),
          ),
        ];

        return new Response(BOM + zeilen.join("\r\n"), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="rechnungen-export${monatsSufffix}.csv"`,
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
          },
        });
      }),
    },
  },
});
