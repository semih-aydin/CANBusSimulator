import { useState, useEffect, useMemo } from "react";

const KNOWN_IDS = new Set([
  "0x100", "0x101", "0x102", "0x200", "0x201",
  "0x300", "0x301", "0x302", "0x303", "0x304",
]);

function parseCandump(text) {
  const rows = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    // Standard candump: (1700000000.123456) bus0 100#0BB80134
    const m = trimmed.match(/^\(([\d.]+)\)\s+\S+\s+([0-9A-Fa-f]+)#([0-9A-Fa-f]*)/);
    if (!m) continue;
    const t = parseFloat(m[1]);
    const idHex = "0x" + parseInt(m[2], 16).toString(16).toUpperCase().padStart(3, "0");
    const hexRaw = m[3].toUpperCase();
    const bytes = [];
    for (let i = 0; i + 1 < hexRaw.length; i += 2) {
      bytes.push(hexRaw.slice(i, i + 2));
    }
    const dlc = bytes.length;
    let alert = null;
    if (dlc > 8) {
      alert = "DLC>8";
    } else if (!KNOWN_IDS.has(idHex)) {
      alert = "UNKNOWN_ID";
    } else if (idHex === "0x100" && dlc === 4) {
      const b0 = parseInt(bytes[0], 16);
      const b1 = parseInt(bytes[1], 16);
      const b2 = parseInt(bytes[2], 16);
      const b3 = parseInt(bytes[3], 16);
      const expectedCs = (0x00 ^ b0 ^ b1 ^ b2) & 0xff;
      const rpm = (b0 << 8) | b1;
      if (b3 !== expectedCs) alert = "BAD_CHECKSUM";
      else if (rpm > 8000) alert = "RPM_OVERFLOW";
    }
    rows.push({ t, id: idHex, dlc, data: bytes.join(" "), alert });
  }
  return rows;
}

export default function LogAnalyzer() {
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState([]);
  const [idFilter, setIdFilter] = useState("ALL");
  const [onlyAlerts, setOnlyAlerts] = useState(false);
  const [cursor, setCursor] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");

  function loadText(name, content) {
    const parsed = parseCandump(content);
    if (parsed.length === 0) {
      setError("No valid candump lines found. Expected format: (0.100000) bus0 100#0BB80134");
      return;
    }
    setError("");
    setFileName(name);
    setRows(parsed);
    setCursor(parsed.length);
    setPlaying(false);
    setIdFilter("ALL");
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => loadText(file.name, String(e.target.result || ""));
    reader.readAsText(file);
  }

  async function loadSample() {
    try {
      const res = await fetch("/api/sample-log");
      if (!res.ok) throw new Error("Missing");
      const txt = await res.text();
      loadText("logs/anomali.log", txt);
    } catch {
      setError("Sample log logs/anomali.log not found yet. Run the simulator first.");
    }
  }

  useEffect(() => {
    if (!playing || rows.length === 0) return;
    const iv = setInterval(() => {
      setCursor((c) => {
        if (c >= rows.length) {
          setPlaying(false);
          return rows.length;
        }
        return c + 1;
      });
    }, 80);
    return () => clearInterval(iv);
  }, [playing, rows.length]);

  const visibleSlice = useMemo(() => rows.slice(0, cursor), [rows, cursor]);

  const idCounts = useMemo(() => {
    const map = new Map();
    for (const r of visibleSlice) {
      map.set(r.id, (map.get(r.id) || 0) + 1);
    }
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [visibleSlice]);

  const filtered = useMemo(() => {
    return visibleSlice
      .filter((r) => (idFilter === "ALL" || r.id === idFilter) && (!onlyAlerts || r.alert))
      .slice(-150)
      .reverse();
  }, [visibleSlice, idFilter, onlyAlerts]);

  const alertCount = useMemo(() => visibleSlice.filter((r) => r.alert).length, [visibleSlice]);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
      {/* Upload & Controls */}
      <section style={s.panel}>
        <div style={s.panelHead}>
          <span className="mono" style={s.panelTitle}>CANDUMP / LOG FILE ANALYZER</span>
          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <button style={s.btn} onClick={loadSample}>LOAD SAMPLE (anomali.log)</button>
            <label style={{ ...s.btn, borderColor: "var(--amber)", color: "var(--amber)", display: "inline-block" }}>
              OPEN .LOG / .TXT
              <input
                type="file"
                accept=".log,.txt,.asc,.candump"
                style={{ display: "none" }}
                onChange={(e) => handleFile(e.target.files?.[0])}
              />
            </label>
          </div>
        </div>

        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFile(e.dataTransfer.files?.[0]);
          }}
          style={s.dropZone}
        >
          {rows.length === 0 ? (
            <div className="mono" style={{ fontSize: "12px", color: "var(--muted)" }}>
              Drop a SocketCAN <span style={{ color: "var(--amber)" }}>candump</span> file here, or open one above.
              <div style={{ fontSize: "11px", color: "var(--dim)", marginTop: "6px" }}>
                Format: (timestamp) interface ID#HEX_DATA
              </div>
            </div>
          ) : (
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
              <div className="mono" style={{ fontSize: "12px", color: "var(--text)" }}>
                FILE: <span style={{ color: "var(--amber)" }}>{fileName}</span> · {cursor}/{rows.length} frames ·{" "}
                <span style={{ color: alertCount > 0 ? "var(--red)" : "var(--green)" }}>{alertCount} alerts</span>
              </div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <button
                  style={s.btn}
                  onClick={() => {
                    if (cursor >= rows.length) setCursor(1);
                    setPlaying((p) => !p);
                  }}
                >
                  {playing ? "PAUSE" : "REPLAY"}
                </button>
                <button style={s.btn} onClick={() => { setPlaying(false); setCursor(rows.length); }}>
                  SHOW ALL
                </button>
                <input
                  type="range"
                  min={0}
                  max={rows.length}
                  value={cursor}
                  onChange={(e) => { setPlaying(false); setCursor(Number(e.target.value)); }}
                  style={{ width: "160px" }}
                />
              </div>
            </div>
          )}
          {error && <div className="mono" style={{ color: "var(--red)", fontSize: "11px", marginTop: "8px" }}>{error}</div>}
        </div>
      </section>

      {rows.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "minmax(220px, 0.45fr) minmax(0, 1fr)", gap: "18px", alignItems: "start" }}>
          {/* ID Frequency */}
          <section style={s.panel}>
            <div style={s.panelHead}>
              <span className="mono" style={s.panelTitle}>CAN ID DISTRIBUTION ({idCounts.length})</span>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "360px", overflowY: "auto" }}>
              <button
                onClick={() => setIdFilter("ALL")}
                style={{ ...s.idRow, borderColor: idFilter === "ALL" ? "var(--amber)" : "var(--border)" }}
              >
                <span className="mono">ALL IDS</span>
                <span className="mono" style={{ color: "var(--muted)" }}>{visibleSlice.length}</span>
              </button>
              {idCounts.map(([id, cnt]) => (
                <button
                  key={id}
                  onClick={() => setIdFilter(id)}
                  style={{ ...s.idRow, borderColor: idFilter === id ? "var(--amber)" : "var(--border)" }}
                >
                  <span className="mono" style={{ color: KNOWN_IDS.has(id) ? "var(--amber)" : "var(--red)" }}>{id}</span>
                  <span className="mono" style={{ color: "var(--muted)" }}>{cnt}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Parsed Frame Table */}
          <section style={s.panel}>
            <div style={s.panelHead}>
              <span className="mono" style={s.panelTitle}>PARSED FRAMES (LATEST 150)</span>
              <button
                style={{ ...s.btn, borderColor: onlyAlerts ? "var(--red)" : "var(--border)", color: onlyAlerts ? "var(--red)" : "var(--muted)" }}
                onClick={() => setOnlyAlerts((v) => !v)}
              >
                ONLY ALERTS: {onlyAlerts ? "ON" : "OFF"}
              </button>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "6px", maxHeight: "360px", overflowY: "auto" }}>
              <div className="mono" style={{ ...s.frameRow, color: "var(--dim)", borderBottom: "1px solid var(--border)", paddingBottom: "6px" }}>
                <span>TIME</span>
                <span>ID</span>
                <span>DLC</span>
                <span>PAYLOAD</span>
                <span>STATUS</span>
              </div>
              {filtered.map((r, i) => (
                <div key={i} className="mono" style={s.frameRow}>
                  <span style={{ color: "var(--dim)" }}>{r.t.toFixed(3)}</span>
                  <span style={{ color: "var(--amber)", fontWeight: 600 }}>{r.id}</span>
                  <span style={{ color: r.dlc > 8 ? "var(--red)" : "var(--muted)" }}>[{r.dlc}]</span>
                  <span style={{ color: "var(--text)" }}>{r.data || "--"}</span>
                  <span style={{ color: r.alert ? "var(--red)" : "var(--green)", fontSize: "10px" }}>
                    {r.alert || "OK"}
                  </span>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

const s = {
  panel: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    padding: "16px 18px",
    borderRadius: "2px",
  },
  panelHead: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "10px",
    marginBottom: "14px",
    paddingBottom: "10px",
    borderBottom: "1px solid var(--border)",
  },
  panelTitle: { fontSize: "11px", letterSpacing: "2px", color: "var(--muted)", fontWeight: 600 },
  btn: {
    background: "var(--surface-2)",
    color: "var(--text)",
    border: "1px solid var(--border)",
    padding: "6px 10px",
    fontSize: "11px",
    borderRadius: "2px",
  },
  dropZone: {
    border: "1px dashed var(--border)",
    padding: "16px",
    background: "var(--surface-2)",
    borderRadius: "2px",
  },
  idRow: {
    display: "flex",
    justifyContent: "space-between",
    padding: "7px 10px",
    background: "var(--surface-2)",
    color: "var(--text)",
    border: "1px solid var(--border)",
    fontSize: "12px",
    borderRadius: "2px",
  },
  frameRow: {
    display: "grid",
    gridTemplateColumns: "84px 64px 44px 1fr 110px",
    gap: "8px",
    fontSize: "12px",
    alignItems: "center",
  },
};
