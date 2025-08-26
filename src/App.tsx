import React, { useMemo, useRef, useState } from "react";
import CameraPreview from "./components/CameraPreview";

// Tipos básicos
export type ScannedItem = {
  id: string;
  name: string;
  price: number;
  source: "camera" | "manual";
  createdAt: number;
};

export type ApiResult = {
  id: string;
  imageName?: string;
  status: "success" | "error";
  responseText: string;
  detectedPrices: string[];
  bestPrice: number | null;
  itemName: string;
  processingTime: number; // ms
  success: boolean;
  apiEndpoint: string;
};

// Ícones simples com emoji/SVG inline (evita libs externas)
function Icon({ label, path, size = 18 }: { label?: string; path?: string; size?: number }) {
  if (!path) return <span aria-hidden>•</span>;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role={label ? "img" : undefined}
      aria-label={label}
      style={{ display: "inline", verticalAlign: "middle" }}
    >
      <path d={path} />
    </svg>
  );
}

const ICONS = {
  cart: "M6 6h15l-1.5 9h-12z M6 6l-2-3H2 M9 21a1 1 0 100-2 1 1 0 000 2zm8 1a1 1 0 100-2 1 1 0 000 2z",
  sun: "M12 4V2 M12 22v-2 M4.22 4.22L2.81 2.81 M21.19 21.19l-1.41-1.41 M4 12H2 M22 12h-2 M4.22 19.78l-1.41 1.41 M19.78 4.22l1.41-1.41 M12 18a6 6 0 110-12 6 6 0 010 12z",
  moon: "M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z",
  camera: "M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h3l2-3h6l2 3h3a2 2 0 012 2z M12 17a5 5 0 100-10 5 5 0 000 10z",
  edit: "M12 20h9 M16.5 3.5a2.12 2.12 0 013 3L7 19l-4 1 1-4 12.5-12.5z",
  reset: "M1 4v6h6 M3.51 15a9 9 0 108.49-12",
  bug: "M19 8l-3 3 3 3 M5 8l3 3-3 3 M14 5l-4 0 M12 2v3 M12 22v-4 M5 12h14 M6 20l3-3 M18 20l-3-3 M6 4l3 3 M18 4l-3 3",
};

// Estilos mínimos inline + uma tag <style> para estados
const styles: Record<string, React.CSSProperties> = {
  app: {
    fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, Ubuntu, Cantarell, 'Helvetica Neue', sans-serif",
    minHeight: "100vh",
    display: "flex",
    flexDirection: "column",
    background: "var(--bg)",
    color: "var(--fg)",
    transition: "background .2s, color .2s",
  },
  container: { maxWidth: 960, margin: "0 auto", padding: 16, width: "100%" },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    padding: "8px 0 16px",
    borderBottom: "1px solid var(--border)",
  },
  h1: { fontSize: 20, fontWeight: 700, margin: 0, display: "flex", alignItems: "center", gap: 8 },
  row: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
  pill: { padding: "6px 10px", borderRadius: 999, border: "1px solid var(--border)", cursor: "pointer" },
  section: { marginTop: 16, display: "grid", gap: 12 },
  card: { border: "1px solid var(--border)", borderRadius: 12, padding: 12 },
  input: { padding: 10, borderRadius: 10, border: "1px solid var(--border)", background: "var(--mutedBg)", color: "inherit" },
  button: { padding: "10px 14px", borderRadius: 10, border: "1px solid var(--border)", background: "var(--btnBg)", cursor: "pointer" },
  list: { display: "grid", gap: 8, marginTop: 8 },
  item: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, padding: 10, border: "1px solid var(--border)", borderRadius: 10 },
  footer: { marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--border)", opacity: 0.9 },
};

function useDarkMode() {
  const [dark, setDark] = useState(false);
  return { dark, setDark } as const;
}

function currencyBRL(n: number) {
  try {
    return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(n);
  } catch {
    return `R$ ${n.toFixed(2)}`;
  }
}

export default function App() {
  const { dark, setDark } = useDarkMode();
  const [scanMode, setScanMode] = useState<"camera" | "manual">("camera");
  const [items, setItems] = useState<ScannedItem[]>([]);
  const [apiResults, setApiResults] = useState<ApiResult[]>([]);
  const [showDebug, setShowDebug] = useState(false);
  const [apiEndpoint, setApiEndpoint] = useState<string>("/api/ocr");

  const inputNameRef = useRef<HTMLInputElement>(null);
  const inputPriceRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const total = useMemo(() => items.reduce((acc, i) => acc + i.price, 0), [items]);
  const successfulCaptures = apiResults.filter(r => r.success).length;
  const successRate = apiResults.length ? (successfulCaptures / apiResults.length) * 100 : 0;

  function addItem(name: string, price: number, source: "camera" | "manual") {
    const newItem: ScannedItem = { id: crypto.randomUUID(), name, price, source, createdAt: Date.now() };
    setItems(prev => [newItem, ...prev]);
  }

  function handleManualAdd(e: React.FormEvent) {
    e.preventDefault();
    const name = inputNameRef.current?.value?.trim() || "";
    const raw = inputPriceRef.current?.value?.replace(/,/g, ".") || "0";
    const price = parseFloat(raw);
    if (!name || !isFinite(price)) return;
    addItem(name, price, "manual");
    if (inputNameRef.current) inputNameRef.current.value = "";
    if (inputPriceRef.current) inputPriceRef.current.value = "";
  }

  async function handleFakeApiOcr(file: File) {
    // Simula chamada à API de OCR (substitua por fetch real se quiser)
    const t0 = performance.now();
    await new Promise(r => setTimeout(r, 400 + Math.random() * 600));

    // Apenas gera valores fictícios
    const detected = ["12,90", "14,50", "19,99"];
    const best = 12.9;
    const itemName = file.name.replace(/\.[^.]+$/, "");
    const ok = Math.random() > 0.15; // 85% sucesso

    const result: ApiResult = {
      id: crypto.randomUUID(),
      imageName: file.name,
      status: ok ? "success" : "error",
      responseText: ok ? "Preço detectado com sucesso" : "Falha no OCR",
      detectedPrices: detected,
      bestPrice: ok ? best : null,
      itemName,
      processingTime: Math.round(performance.now() - t0),
      success: ok,
      apiEndpoint,
    };

    setApiResults(prev => [result, ...prev]);
    if (ok && result.bestPrice != null) {
      addItem(result.itemName || "Produto", result.bestPrice, "camera");
    }
  }

  function onPickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (f) handleFakeApiOcr(f);
    e.currentTarget.value = ""; // permite escolher o mesmo arquivo novamente
  }

  function resetAll() {
    setItems([]);
    setApiResults([]);
  }

  const handleCapture = (file: Blob) => {
    console.log("Captured file:", file);


  };

  return (
    <div data-theme={dark ? "dark" : "light"} style={styles.app}>
      {/* Tema */}
      <style>{`
        :root { --bg:#0b0c0f; --fg:#e7e9ee; --mutedBg:#14161a; --border:#262a33; --btnBg:#171a20 }
        [data-theme='light'] { --bg:#f7f7fb; --fg:#0b0c0f; --mutedBg:#ffffff; --border:#e5e7ef; --btnBg:#ffffff }
        button:focus, input:focus { outline: 2px solid #7aa2ff; outline-offset: 2px; }
        .tab { user-select: none; }
        .muted { opacity:.8 }
        .mono { font-variant-numeric: tabular-nums }
        .kbd { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", monospace; border:1px solid var(--border); padding:2px 6px; border-radius:6px }
      `}</style>

      <div style={styles.container}>
        <header style={styles.header}>
          <h1 style={styles.h1}>
            <Icon path={ICONS.cart} />
            <span>Leitor de Preços (nativo)</span>
            <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>sem libs externas</span>
          </h1>
          <div style={styles.row}>
            <button style={styles.button} onClick={() => setDark(v => !v)} title="Alternar tema">
              <Icon path={dark ? ICONS.sun : ICONS.moon} /> {dark ? "Claro" : "Escuro"}
            </button>
            <button style={styles.button} onClick={resetAll} title="Limpar listas">
              <Icon path={ICONS.reset} /> Resetar
            </button>
            <button style={styles.button} onClick={() => setShowDebug(v => !v)} title="Painel de debug">
              <Icon path={ICONS.bug} /> Debug
            </button>
          </div>
        </header>

        {/* Tabs de modo */}
        <div style={{ ...styles.row, marginTop: 12 }} role="tablist" aria-label="Modo de captura">
          <button
            role="tab"
            aria-selected={scanMode === "camera"}
            onClick={() => setScanMode("camera")}
            style={{ ...styles.pill, background: scanMode === "camera" ? "var(--mutedBg)" : undefined }}
            className="tab"
          >
            <Icon path={ICONS.camera} /> Câmera
          </button>
          <button
            role="tab"
            aria-selected={scanMode === "manual"}
            onClick={() => setScanMode("manual")}
            style={{ ...styles.pill, background: scanMode === "manual" ? "var(--mutedBg)" : undefined }}
            className="tab"
          >
            <Icon path={ICONS.edit} /> Manual
          </button>
        </div>

        {/* Seção principal */}
        <main style={styles.section}>
          {scanMode === "camera" ? (
            <section style={styles.card}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Icon path={ICONS.camera} /> Capturar rótulo
                </strong>
                <div style={styles.row}>
                  <CameraPreview onCapture={handleCapture} />
                  <small className="muted">Somente imagens reais serão enviadas para a API.</small>
                </div>
              </div>
              <div style={{ marginTop: 10, display: "grid", gap: 8 }}>
                <label>
                  <span className="muted">Endpoint da API:</span>
                  <input style={{ ...styles.input, display: "block", width: "100%", marginTop: 6 }} value={apiEndpoint} onChange={e => setApiEndpoint(e.target.value)} />
                </label>
              </div>
            </section>
          ) : (
            <section style={styles.card}>
              <strong style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Icon path={ICONS.edit} /> Adicionar manualmente
              </strong>
              <form onSubmit={handleManualAdd} style={{ ...styles.row, marginTop: 8 }}>
                <input ref={inputNameRef} style={{ ...styles.input, flex: 1 }} placeholder="Nome do produto" />
                <input ref={inputPriceRef} style={{ ...styles.input, width: 140 }} placeholder="Preço (ex: 12,90)" inputMode="decimal" />
                <button type="submit" style={styles.button}>Adicionar</button>
              </form>
            </section>
          )}

          {/* Lista de itens */}
          <section style={styles.card}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <strong>Itens ({items.length})</strong>
              <span className="mono">Total: {currencyBRL(total)}</span>
            </div>
            <div style={styles.list}>
              {items.length === 0 && <div className="muted">Nenhum item ainda.</div>}
              {items.map(it => (
                <div key={it.id} style={styles.item}>
                  <div style={{ display: "grid" }}>
                    <span style={{ fontWeight: 600 }}>{it.name}</span>
                    <small className="muted">{it.source === "camera" ? "📸 câmera" : "✍️ manual"} • {new Date(it.createdAt).toLocaleString()}</small>
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="mono">{currencyBRL(it.price)}</span>
                    <button
                      style={styles.button}
                      aria-label={`Remover ${it.name}`}
                      onClick={() => setItems(prev => prev.filter(p => p.id !== it.id))}
                    >
                      Remover
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Painel de debug OCR */}
          {showDebug && (
            <section style={styles.card}>
              <strong style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Icon path={ICONS.bug} /> OCR / API Debug
              </strong>
              <div style={styles.list}>
                {apiResults.length === 0 && <div className="muted">Sem chamadas ainda.</div>}
                {apiResults.map(r => (
                  <div key={r.id} style={{ ...styles.item, alignItems: "start" }}>
                    <div style={{ display: "grid", gap: 4 }}>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <span className="kbd">{r.status}</span>
                        <small className="muted">{r.processingTime} ms</small>
                        <small className="muted">{r.apiEndpoint}</small>
                      </div>
                      <div className="muted">{r.responseText}</div>
                      <div>
                        <small className="muted">Preços detectados: </small>
                        <span className="mono">{r.detectedPrices.join(", ")}</span>
                      </div>
                      <div>
                        <small className="muted">Melhor preço: </small>
                        <strong className="mono">{r.bestPrice != null ? currencyBRL(r.bestPrice) : "—"}</strong>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              <div style={{ marginTop: 8 }} className="muted">
                Capturas bem-sucedidas: {successfulCaptures}/{apiResults.length} — {successRate.toFixed(0)}%
              </div>
            </section>
          )}
        </main>

        <footer style={styles.footer}>
          <p>
            {scanMode === "camera"
              ? "📸 Sistema de captura: selecione uma imagem real e simulamos o envio para a sua API via POST/PUT."
              : "✍️ Modo Manual: digite manualmente os produtos e preços."}
          </p>
          {scanMode === "camera" && apiResults.length > 0 && (
            <p style={{ marginTop: 4, fontSize: 12 }}>
              📊 Estatísticas API: {successfulCaptures}/{apiResults.length} capturas bem-sucedidas
              ({successRate.toFixed(0)}% de sucesso) — Apenas fotos reais enviadas para API
            </p>
          )}
        </footer>
      </div>
    </div>
  );
}
