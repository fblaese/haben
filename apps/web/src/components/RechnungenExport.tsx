import { createPortal } from "react-dom";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { MONTHS } from "@haben/core";
import { Icon } from "./Icon.tsx";

type ExportScope = "alle" | "monat";

interface RechnungenExportProps {
  open: boolean;
  onClose: () => void;
}

/** Dialog zum CSV-Export der Rechnungen (alle oder ein Monat): /api/rechnungen-export */
export function RechnungenExport({ open, onClose }: RechnungenExportProps) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<OpenRechnungenExport onClose={onClose} />, document.body);
}

function OpenRechnungenExport({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [scope, setScope] = useState<ExportScope>("alle");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [month, setMonth] = useState(String(new Date().getMonth() + 1).padStart(2, "0"));
  const currentYear = new Date().getFullYear();

  useEffect(() => {
    dialog.current?.showModal();
    const trigger = document.activeElement;
    return () => {
      if (trigger instanceof HTMLElement) trigger.focus();
    };
  }, []);

  const jahre = [];
  for (let j = currentYear - 5; j <= currentYear + 2; j++) jahre.push(j);

  const monatsWert = `${year}-${month}`;

  const herunterladen = useCallback(async () => {
    const params = new URLSearchParams();
    if (scope === "monat") {
      params.set("jahr", year);
      params.set("monat", month);
    }
    const url = `/api/rechnungen-export?${params.toString()}`;
    const response = await fetch(url);
    if (!response.ok) {
      const text = await response.text();
      alert("Export fehlgeschlagen: " + text);
      return;
    }
    const blob = await response.blob();
    const downloadUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = downloadUrl;
    const contentDisposition = response.headers.get("Content-Disposition");
    const filenameMatch = contentDisposition?.match(/filename="([^"]+)"/);
    link.download = filenameMatch ? filenameMatch[1] : "rechnungen-export.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(downloadUrl);
    onClose();
  }, [scope, year, month, onClose]);

  return (
    <dialog ref={dialog} className="confirm-dialog" aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId}>Rechnungen exportieren</h2>
      <div className="confirm-dialog-body stack" style={{ paddingTop: 0 }}>
        <fieldset className="fieldset-plain stack" style={{ gap: 12 }}>
          <legend>Was soll exportiert werden?</legend>
          <label className="checkbox" style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 400 }}>
            <input
              type="radio"
              name="export-scope"
              value="alle"
              checked={scope === "alle"}
              onChange={() => setScope("alle")}
            />
            Alle Rechnungen
          </label>
          <label className="checkbox" style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 400 }}>
            <input
              type="radio"
              name="export-scope"
              value="monat"
              checked={scope === "monat"}
              onChange={() => setScope("monat")}
            />
            Einen Monat
          </label>
          {scope === "monat" && (
            <div style={{ display: "flex", gap: 12, alignItems: "center", whiteSpace: "nowrap" }}>
              <label style={{ whiteSpace: "nowrap" }}>Jahr</label>
              <select
                value={year}
                onChange={(event) => setYear(event.target.value)}
                style={{ minWidth: 100, whiteSpace: "nowrap" }}
              >
                {jahre.map((j) => (
                  <option key={j} value={String(j)}>
                    {j}
                  </option>
                ))}
              </select>
              <label style={{ whiteSpace: "nowrap" }}>Monat</label>
              <select
                value={month}
                onChange={(event) => setMonth(event.target.value.padStart(2, "0"))}
                style={{ minWidth: 140, whiteSpace: "nowrap" }}
              >
                {MONTHS.map((name, i) => (
                  <option key={i} value={String(i + 1).padStart(2, "0")}>
                    {name}
                  </option>
                ))}
              </select>
              <span style={{ fontSize: 12, color: "var(--muted)", whiteSpace: "nowrap" }}>
                Export: {monatsWert}
              </span>
            </div>
          )}
        </fieldset>
      </div>
      <div className="confirm-dialog-actions">
        <button type="button" className="btn" onClick={onClose}>
          Abbrechen
        </button>
        <button type="button" className="btn btn-primary" onClick={herunterladen}>
          <Icon name="external" size={14} />
          Exportieren
        </button>
      </div>
    </dialog>
  );
}
