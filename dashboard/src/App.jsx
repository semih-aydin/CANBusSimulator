import { useState, useEffect, useRef } from "react";
import Gauge from "./Gauge";
import BarGauge from "./BarGauge";
import LogAnalyzer from "./LogAnalyzer";

const ANOMALI_META = {
  1: { tag: "DLC>8", color: "#ef4444" },
  2: { tag: "UNKNOWN_ID", color: "#f59e0b" },
  3: { tag: "OUT_OF_RANGE", color: "#ef4444" },
  4: { tag: "FLOOD", color: "#ef4444" },
  5: { tag: "SPOOF/REPLAY", color: "#f59e0b" },
};

const KNOWN_IDS = ["ALL", "0x100", "0x101", "0x102", "0x200", "0x201", "0x300", "0x301", "0x302", "0x303", "0x304"];

export default function App() {
  const [veri, setVeri] = useState(null);
  const [toastlar, setToastlar] = useState([]);
  const [idFilter, setIdFilter] = useState("ALL");
  const [autoFuzz, setAutoFuzz] = useState(true);
  const [mode, setMode] = useState("live");
  const aktifToastlar = useRef({});

  function toast(mesaj, tip = "warn") {
    const id = Date.now() + Math.random();
    setToastlar((t) => [...t.slice(-3), { id, mesaj, tip }]);
    setTimeout(() => setToastlar((t) => t.filter((x) => x.id !== id)), 2800);
    return id;
  }

  async function sendCmd(action, label) {
    try {
      const res = await fetch(`/api/cmd?action=${encodeURIComponent(action)}`, { method: "POST" });
      if (res.ok) toast(`CMD SENT: ${label}`, "ok");
    } catch {
      toast("Command failed", "err");
    }
  }

  useEffect(() => {
    let bagliMiydi = false;

    const anomali = (anahtar, mesaj) => {
      if (aktifToastlar.current[anahtar]) return;
      const id = toast(mesaj, "err");
      aktifToastlar.current[anahtar] = id;
      setTimeout(() => {
        delete aktifToastlar.current[anahtar];
      }, 3500);
    };

    const oku = () => {
      fetch("/can_dashboard.json?t=" + Date.now())
        .then((r) => {
          if (!r.ok) throw new Error("HTTP");
          return r.json();
        })
        .then((d) => {
          if (!bagliMiydi) {
            bagliMiydi = true;
            toast("CAN-BUS STREAM CONNECTED", "ok");
          }
          if (d.airbag_aktif) anomali("airbag", "AIRBAG DEPLOYED");
          if (d.sicaklik >= 100) anomali("sicaklik", "ENGINE OVERHEAT (>=100°C)");
          if (d.yakit <= 15) anomali("yakit", "LOW FUEL (<=15%)");
          if (d.lastik && d.lastik.some((p) => p < 28)) anomali("lastik", "LOW TIRE PRESSURE (<28 PSI)");
          setVeri(d);
        })
        .catch(() => {
          if (bagliMiydi) {
            bagliMiydi = false;
            toast("SIMULATOR DISCONNECTED", "err");
          }
          setVeri(null);
        });
    };

    oku();
    const iv = setInterval(oku, 100);
    return () => clearInterval(iv);
  }, []);

  const stats = veri?.bus_stats || { toplam_mesaj: 0, dusurulen_mesaj: 0, toplam_anomali: 0, fuzzer_gonderilen: 0 };
  const frames = (veri?.frames || []).filter((f) => idFilter === "ALL" || f.id === idFilter);
  const anomalies = veri?.anomalies || [];

  return (
    <div style={s.page}>
      {/* Top Instrument Bar */}
      <header style={s.header}>
        <div style={s.brandBlock}>
          <span style={{ ...s.dot, background: veri ? "var(--green)" : "var(--red)" }} />
          <div>
            <div className="mono" style={s.title}>CAN-BUS 2.0A // INSTRUMENT & IDS</div>
            <div className="mono" style={s.subtitle}>
              {veri ? "LIVE TELEMETRY · 10 HZ · 8 ECUs ACTIVE" : "WAITING FOR bin/can_sim.exe ..."}
            </div>
          </div>
        </div>

        <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
          <button
            onClick={() => setMode("live")}
            style={{
              ...s.smallBtn,
              padding: "7px 12px",
              borderColor: mode === "live" ? "var(--amber)" : "var(--border)",
              color: mode === "live" ? "var(--amber)" : "var(--muted)",
            }}
          >
            LIVE SIMULATOR
          </button>
          <button
            onClick={() => setMode("log")}
            style={{
              ...s.smallBtn,
              padding: "7px 12px",
              borderColor: mode === "log" ? "var(--amber)" : "var(--border)",
              color: mode === "log" ? "var(--amber)" : "var(--muted)",
            }}
          >
            LOG ANALYZER
          </button>
        </div>

        <div style={s.statStrip}>
          <StatBox label="FRAMES" value={stats.toplam_mesaj} />
          <StatBox label="DROPPED" value={stats.dusurulen_mesaj} alert={stats.dusurulen_mesaj > 0} />
          <StatBox label="IDS ALERTS" value={stats.toplam_anomali} alert={stats.toplam_anomali > 0} />
          <StatBox label="FUZZED" value={stats.fuzzer_gonderilen} />
        </div>
      </header>

      {mode === "log" ? (
        <LogAnalyzer />
      ) : !veri ? (
        <div style={s.emptyBox}>
          <div className="mono" style={{ fontSize: "13px", color: "var(--muted)" }}>
            NO TELEMETRY SIGNAL ON <span style={{ color: "var(--amber)" }}>/can_dashboard.json</span>
          </div>
          <div className="mono" style={{ fontSize: "11px", color: "var(--dim)", marginTop: "8px" }}>
            Run <span style={{ color: "var(--text)" }}>bin\can_sim.exe</span> from the project root to begin streaming.
          </div>
        </div>
      ) : (
        <main style={s.grid}>
          {/* Left Column: Vehicle Telemetry */}
          <div style={s.col}>
            <Panel title="POWERTRAIN & DYNAMICS">
              <div style={s.gaugeRow}>
                <Gauge label="ENGINE RPM" value={veri.rpm} min={0} max={8000} unit="rpm" renk="#f59e0b" />
                <Gauge label="WHEEL SPEED" value={veri.hiz} min={0} max={240} unit="km/h" renk="#e6e9ef" />
                <Gauge label="STEERING" value={veri.direksiyon_aci} min={-540} max={540} unit="deg" renk="#22c55e" />
              </div>
              <div style={s.barGrid}>
                <BarGauge label="Coolant Temp" value={veri.sicaklik} min={0} max={120} unit="°C" renk="#f59e0b" uyariEsigi={100} />
                <BarGauge label="Fuel Level" value={veri.yakit} min={0} max={100} unit="%" renk="#22c55e" uyariEsigi={15} uyariAlti />
              </div>
              <div style={s.lampRow}>
                <Lamp active={veri.fren} color="#ef4444" label="BRAKE" />
                <Lamp active={veri.abs} color="#f59e0b" label="ABS" />
                <Lamp active={veri.airbag_aktif} color="#ef4444" label="AIRBAG" />
                <Lamp active={veri.klima_kompressor} color="#22c55e" label="A/C COMP" />
              </div>
            </Panel>

            <Panel title="CABIN CLIMATE & TIRE PRESSURE">
              <div style={s.barGrid}>
                <BarGauge label="Target Temp" value={veri.klima_hedef} min={16} max={30} unit="°C" renk="#8b94a3" />
                <BarGauge label="Cabin Temp" value={veri.ic_sicaklik} min={-10} max={50} unit="°C" renk="#e6e9ef" />
                <BarGauge label="Outside Temp" value={veri.dis_sicaklik} min={-20} max={50} unit="°C" renk="#555d6b" />
              </div>
              <div style={{ ...s.barGrid, marginTop: "16px", paddingTop: "16px", borderTop: "1px solid var(--border)" }}>
                {["FL", "FR", "RL", "RR"].map((k, i) => (
                  <BarGauge
                    key={k}
                    label={`Tire ${k}`}
                    value={veri.lastik?.[i] ?? 32}
                    min={20}
                    max={40}
                    unit="PSI"
                    renk="#22c55e"
                    uyariEsigi={28}
                    uyariAlti
                  />
                ))}
              </div>
            </Panel>
          </div>

          {/* Right Column: Attack Injector, IDS & Live CAN Sniffer */}
          <div style={s.col}>
            <Panel
              title="ATTACK INJECTOR (FUZZER)"
              right={
                <button
                  onClick={() => {
                    const next = !autoFuzz;
                    setAutoFuzz(next);
                    sendCmd(next ? "AUTO_ON" : "AUTO_OFF", next ? "AUTO-FUZZ ON" : "AUTO-FUZZ OFF");
                  }}
                  style={{
                    ...s.smallBtn,
                    borderColor: autoFuzz ? "var(--amber)" : "var(--border)",
                    color: autoFuzz ? "var(--amber)" : "var(--muted)",
                  }}
                >
                  AUTO-FUZZ: {autoFuzz ? "ON" : "OFF"}
                </button>
              }
            >
              <div style={s.btnGrid}>
                <button style={s.attackBtn} onClick={() => sendCmd("FUZZ_3", "FLOOD 0x100 (10x)")}>
                  INJECT FLOOD (0x100)
                </button>
                <button style={s.attackBtn} onClick={() => sendCmd("FUZZ_0", "INVALID DLC (>8)")}>
                  INVALID DLC (&gt;8)
                </button>
                <button style={s.attackBtn} onClick={() => sendCmd("FUZZ_1", "UNKNOWN CAN ID")}>
                  UNKNOWN CAN ID
                </button>
                <button style={s.attackBtn} onClick={() => sendCmd("FUZZ_2", "RPM OVERFLOW (60k)")}>
                  RPM OVERFLOW
                </button>
                <button style={{ ...s.attackBtn, gridColumn: "1 / -1", borderColor: "var(--amber)" }} onClick={() => sendCmd("FUZZ_5", "SPOOF / REPLAY RPM")}>
                  INJECT SPOOF / REPLAY (BAD CHECKSUM)
                </button>
              </div>
            </Panel>

            <Panel title="IDS SECURITY ALERTS">
              {anomalies.length === 0 ? (
                <div className="mono" style={{ fontSize: "12px", color: "var(--dim)" }}>
                  No anomalies detected yet.
                </div>
              ) : (
                <div style={s.tableWrap}>
                  {anomalies.map((a, idx) => {
                    const meta = ANOMALI_META[a.tip] || { tag: "ALERT", color: "var(--amber)" };
                    return (
                      <div key={idx} style={s.alertRow}>
                        <span className="mono" style={{ color: "var(--dim)", fontSize: "11px" }}>
                          {Number(a.t).toFixed(1)}s
                        </span>
                        <span className="mono" style={{ color: "var(--text)", fontSize: "12px", fontWeight: 600 }}>
                          {a.id}
                        </span>
                        <span
                          className="mono"
                          style={{
                            fontSize: "10px",
                            padding: "2px 6px",
                            border: `1px solid ${meta.color}`,
                            color: meta.color,
                            borderRadius: "2px",
                          }}
                        >
                          {meta.tag}
                        </span>
                        <span style={{ color: "var(--muted)", fontSize: "12px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {a.aciklama}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </Panel>

            <Panel
              title="LIVE CAN SNIFFER"
              right={
                <select
                  value={idFilter}
                  onChange={(e) => setIdFilter(e.target.value)}
                  className="mono"
                  style={s.select}
                >
                  {KNOWN_IDS.map((id) => (
                    <option key={id} value={id}>
                      {id}
                    </option>
                  ))}
                </select>
              }
            >
              <div style={s.tableWrap}>
                <div style={{ ...s.frameRow, color: "var(--dim)", borderBottom: "1px solid var(--border)", paddingBottom: "6px" }}>
                  <span>ID</span>
                  <span>DLC</span>
                  <span>PAYLOAD (HEX)</span>
                </div>
                {frames.length === 0 ? (
                  <div className="mono" style={{ fontSize: "12px", color: "var(--dim)", paddingTop: "8px" }}>
                    No matching frames in window.
                  </div>
                ) : (
                  frames.map((fr, idx) => (
                    <div key={idx} style={s.frameRow}>
                      <span className="mono" style={{ color: "var(--amber)", fontWeight: 600 }}>
                        {fr.id}
                      </span>
                      <span className="mono" style={{ color: fr.dlc > 8 ? "var(--red)" : "var(--muted)" }}>
                        [{fr.dlc}]
                      </span>
                      <span className="mono" style={{ color: "var(--text)", letterSpacing: "0.5px" }}>
                        {fr.data || "--"}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </Panel>
          </div>
        </main>
      )}

      {/* Toasts */}
      <div style={s.toastWrap}>
        {toastlar.map((t) => (
          <div
            key={t.id}
            className="mono"
            style={{
              ...s.toast,
              borderColor: t.tip === "err" ? "var(--red)" : t.tip === "ok" ? "var(--green)" : "var(--amber)",
            }}
          >
            {t.mesaj}
          </div>
        ))}
      </div>
    </div>
  );
}

function StatBox({ label, value, alert }) {
  return (
    <div style={s.statBox}>
      <div className="mono" style={{ fontSize: "10px", color: "var(--dim)", letterSpacing: "1px" }}>
        {label}
      </div>
      <div className="mono" style={{ fontSize: "16px", fontWeight: 600, color: alert ? "var(--red)" : "var(--text)" }}>
        {value}
      </div>
    </div>
  );
}

function Panel({ title, right, children }) {
  return (
    <section style={s.panel}>
      <div style={s.panelHead}>
        <span className="mono" style={s.panelTitle}>{title}</span>
        {right}
      </div>
      <div>{children}</div>
    </section>
  );
}

function Lamp({ active, color, label }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "6px 10px", background: "var(--surface-2)", border: `1px solid ${active ? color : "var(--border)"}`, borderRadius: "2px" }}>
      <span style={{ width: "8px", height: "8px", borderRadius: "50%", background: active ? color : "#2a303a" }} />
      <span className="mono" style={{ fontSize: "11px", color: active ? "var(--text)" : "var(--dim)" }}>{label}</span>
    </div>
  );
}

const s = {
  page: {
    minHeight: "100vh",
    background: "var(--bg)",
    padding: "20px 24px 48px",
    maxWidth: "1320px",
    margin: "0 auto",
  },
  header: {
    display: "flex",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: "16px",
    paddingBottom: "16px",
    marginBottom: "20px",
    borderBottom: "1px solid var(--border)",
  },
  brandBlock: { display: "flex", alignItems: "center", gap: "12px" },
  dot: { width: "10px", height: "10px", borderRadius: "50%" },
  title: { fontSize: "14px", fontWeight: 600, letterSpacing: "1.5px", color: "var(--text)" },
  subtitle: { fontSize: "11px", color: "var(--muted)", marginTop: "2px" },
  statStrip: { display: "flex", flexWrap: "wrap", gap: "10px" },
  statBox: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    padding: "8px 14px",
    minWidth: "96px",
    borderRadius: "2px",
  },
  emptyBox: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    padding: "48px 24px",
    textAlign: "center",
    marginTop: "32px",
    borderRadius: "2px",
  },
  grid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(380px, 1fr))",
    gap: "18px",
    alignItems: "start",
  },
  col: { display: "flex", flexDirection: "column", gap: "18px" },
  panel: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    padding: "16px 18px",
    borderRadius: "2px",
  },
  panelHead: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "16px",
    paddingBottom: "10px",
    borderBottom: "1px solid var(--border)",
  },
  panelTitle: { fontSize: "11px", letterSpacing: "2px", color: "var(--muted)", fontWeight: 600 },
  gaugeRow: { display: "flex", flexWrap: "wrap", justifyContent: "space-around", gap: "12px", marginBottom: "16px" },
  barGrid: { display: "flex", flexWrap: "wrap", gap: "16px" },
  lampRow: { display: "flex", flexWrap: "wrap", gap: "10px", marginTop: "16px", paddingTop: "14px", borderTop: "1px solid var(--border)" },
  btnGrid: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" },
  attackBtn: {
    background: "var(--surface-2)",
    color: "var(--text)",
    border: "1px solid var(--border)",
    padding: "10px 12px",
    fontSize: "11px",
    letterSpacing: "0.5px",
    textAlign: "left",
    borderRadius: "2px",
  },
  smallBtn: {
    background: "transparent",
    border: "1px solid var(--border)",
    padding: "4px 8px",
    fontSize: "10px",
    borderRadius: "2px",
  },
  select: {
    background: "var(--surface-2)",
    color: "var(--text)",
    border: "1px solid var(--border)",
    padding: "4px 8px",
    fontSize: "11px",
    borderRadius: "2px",
  },
  tableWrap: { display: "flex", flexDirection: "column", gap: "8px", maxHeight: "240px", overflowY: "auto" },
  alertRow: {
    display: "grid",
    gridTemplateColumns: "48px 58px 104px 1fr",
    gap: "8px",
    alignItems: "center",
    padding: "6px 8px",
    background: "var(--surface-2)",
    borderRadius: "2px",
  },
  frameRow: {
    display: "grid",
    gridTemplateColumns: "64px 44px 1fr",
    gap: "8px",
    alignItems: "center",
    fontSize: "12px",
  },
  toastWrap: {
    position: "fixed",
    bottom: "20px",
    right: "20px",
    display: "flex",
    flexDirection: "column",
    gap: "8px",
    zIndex: 999,
  },
  toast: {
    background: "var(--surface-2)",
    color: "var(--text)",
    border: "1px solid var(--border)",
    padding: "9px 14px",
    fontSize: "11px",
    borderRadius: "2px",
  },
};
