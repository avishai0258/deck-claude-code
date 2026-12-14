import { definePlugin, callable } from "@decky/api";
import { useEffect, useRef, useState } from "react";
import {
  PanelSection,
  PanelSectionRow,
  ButtonItem,
  ToggleField,
  TextField,
  Focusable,
  staticClasses,
} from "@decky/ui";
import { FaRobot } from "react-icons/fa";

interface Line { t: number; s: string; }
interface Status {
  ok: boolean;
  error?: string;
  running?: boolean;
  busy?: boolean;
  model?: string | null;
  cwd?: string;
  lines?: Line[];
  last_result?: { is_error?: boolean } | null;
}

const getStatus = callable<[], Status>("status");
const sendPrompt = callable<[string], any>("send");
const startSession = callable<[], any>("start");
const stopSession = callable<[], any>("stop");
const getAssets = callable<[], any>("get_assets");
const getVersion = callable<[], any>("get_version");
const applyUpdate = callable<[], any>("apply_update");

const APP_EXE = "/home/deck/claude-remote-app.sh";

function Content() {
  const [st, setSt] = useState<Status>({ ok: false });
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [steamMsg, setSteamMsg] = useState("");
  const [version, setVersion] = useState("");
  const [updating, setUpdating] = useState(false);
  const [updateMsg, setUpdateMsg] = useState("");
  const scroller = useRef<HTMLDivElement | null>(null);

  const loadVersion = async () => {
    try { const v = await getVersion(); setVersion(((v?.version || "?") + " " + (v?.rev || "")).trim()); } catch {}
  };
  useEffect(() => { loadVersion(); }, []);

  const doUpdate = async () => {
    setUpdating(true); setUpdateMsg("Updating…");
    try {
      const r = await applyUpdate();
      const nas = r?.steps?.[0]?.nas;
      const dev = r?.steps?.[1]?.device;
      let m = nas?.ok ? "Host updated ✓" : ("Host: " + (nas?.error || nas?.output || "failed"));
      if (dev) m += "  ·  " + (dev.ok ? "Plugin updated ✓ (restart Decky)" : "Plugin: " + (dev.error || "failed"));
      setUpdateMsg(m);
      setTimeout(loadVersion, 1500);
    } catch (e: any) { setUpdateMsg("Error: " + (e?.message || String(e))); }
    finally { setUpdating(false); }
  };

  const refresh = async () => {
    try { setSt(await getStatus()); } catch { setSt({ ok: false, error: "no backend" }); }
  };

  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 1500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (scroller.current) scroller.current.scrollTop = scroller.current.scrollHeight;
  }, [st.lines]);

  const connected = st.ok === true;
  const running = !!st.running;
  const busy = !!st.busy;

  const statusText = !connected
    ? "Host not connected"
    : busy ? "Working…" : running ? "Ready" : "Off";
  const statusColor = !connected ? "#ff6b6b" : busy ? "#d2795b" : running ? "#5ad19a" : "#8b94a3";

  const onToggle = async () => {
    if (running) await stopSession(); else await startSession();
    setTimeout(refresh, 400);
  };

  const onSend = async () => {
    const t = text.trim();
    if (!t) return;
    setSending(true);
    try { await sendPrompt(t); setText(""); } finally { setSending(false); setTimeout(refresh, 400); }
  };

  const addToSteam = async () => {
    setSteamMsg("Adding…");
    try {
      const SC: any = (window as any).SteamClient;
      if (!SC?.Apps?.AddShortcut) { setSteamMsg("SteamClient not available on this screen"); return; }

      // reuse an existing shortcut if present, else create one
      let appid: any = null;
      try {
        const all = await SC.Apps.GetAllShortcuts?.();
        if (Array.isArray(all)) {
          const m = all.find((s: any) =>
            (s?.data?.strAppName || s?.strAppName) === "Claude Code");
          if (m) appid = m?.appid ?? m?.data?.unAppID ?? m?.data?.appid ?? null;
        }
      } catch { /* ignore */ }
      if (appid == null) appid = await SC.Apps.AddShortcut("Claude Code", APP_EXE, "", "");

      try { await SC.Apps.SetShortcutName?.(appid, "Claude Code"); } catch {}
      try { await SC.Apps.SetShortcutStartDir?.(appid, "/home/deck"); } catch {}
      try { await SC.Apps.SetShortcutLaunchOptions?.(appid, ""); } catch {}

      // artwork + icon
      const done: string[] = [];
      try {
        const a = await getAssets();
        if (a?.icon_path && SC.Apps.SetShortcutIcon) {
          try { await SC.Apps.SetShortcutIcon(appid, a.icon_path); done.push("icon"); } catch {}
        }
        if (SC.Apps.SetCustomArtworkForApp) {
          const set = async (b64: string, type: number, label: string) => {
            if (!b64) return;
            try { await SC.Apps.SetCustomArtworkForApp(appid, b64, "png", type); done.push(label); } catch {}
          };
          await set(a?.portrait, 0, "capsule");
          await set(a?.hero, 1, "hero");
          await set(a?.logo, 2, "logo");
          await set(a?.header, 3, "header");
        }
      } catch {}

      setSteamMsg(`Added ✓ ${done.length ? "(" + done.join(", ") + ")" : ""} — find "Claude Code" in your library`);
    } catch (e: any) {
      setSteamMsg("Error: " + (e?.message || String(e)));
    }
  };

  return (
    <>
      <PanelSection title="Claude Code">
        <PanelSectionRow>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", padding: "2px 0" }}>
            <span style={{ width: 10, height: 10, borderRadius: "50%", background: statusColor,
              boxShadow: busy || running ? `0 0 8px ${statusColor}` : "none" }} />
            <span style={{ fontWeight: 600 }}>{statusText}</span>
            {connected && st.model ? (
              <span style={{ marginInlineStart: "auto", fontSize: 12, color: "#8b94a3" }}>{st.model}</span>
            ) : null}
          </div>
        </PanelSectionRow>

        <PanelSectionRow>
          <ToggleField
            label="Active"
            description={connected ? (st.cwd || "") : "Start/stop the Claude session on the host"}
            checked={running}
            disabled={!connected}
            onChange={onToggle}
          />
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Progress">
        <PanelSectionRow>
          <Focusable
            // @ts-ignore
            ref={scroller}
            style={{
              maxHeight: "190px", overflowY: "auto", width: "100%",
              background: "#0b0e13", border: "1px solid #2a313d", borderRadius: "8px",
              padding: "8px 10px", fontFamily: "monospace", fontSize: "12px", lineHeight: 1.5,
            }}
          >
            {connected && st.lines && st.lines.length ? (
              st.lines.map((l, i) => (
                <div key={i} dir="auto" style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", color: "#cfd6e0" }}>
                  {l.s}
                </div>
              ))
            ) : (
              <div style={{ color: "#8b94a3" }}>
                {connected ? "No activity yet." : "No connection to host. Make sure up.sh is running."}
              </div>
            )}
          </Focusable>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Send message">
        <PanelSectionRow>
          <TextField
            label="Message to Claude"
            value={text}
            disabled={!connected}
            // @ts-ignore
            onChange={(e: any) => setText(e?.target?.value ?? "")}
          />
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem
            layout="below"
            disabled={!connected || sending || !text.trim()}
            onClick={onSend}
          >
            {sending ? "Sending…" : "Send"}
          </ButtonItem>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="App">
        <PanelSectionRow>
          <ButtonItem layout="below" onClick={addToSteam}>
            Add app to Steam
          </ButtonItem>
        </PanelSectionRow>
        {steamMsg ? (
          <PanelSectionRow>
            <div dir="auto" style={{ fontSize: 12, color: "#8b94a3", padding: "0 2px" }}>{steamMsg}</div>
          </PanelSectionRow>
        ) : null}
        <PanelSectionRow>
          <div style={{ fontSize: 11, color: "#8b94a3", padding: "0 2px" }}>
            Opens a full chat interface in a dedicated browser window.
          </div>
        </PanelSectionRow>
      </PanelSection>

      <PanelSection title="Update (OTA)">
        <PanelSectionRow>
          <div style={{ display: "flex", justifyContent: "space-between", fontSize: 13, color: "#9aa4b2", padding: "2px 0" }}>
            <span>Version</span><span dir="ltr">{version || "…"}</span>
          </div>
        </PanelSectionRow>
        <PanelSectionRow>
          <ButtonItem layout="below" disabled={updating} onClick={doUpdate}>
            {updating ? "Updating…" : "Check & update"}
          </ButtonItem>
        </PanelSectionRow>
        {updateMsg ? (
          <PanelSectionRow>
            <div dir="auto" style={{ fontSize: 12, color: "#8b94a3", padding: "0 2px" }}>{updateMsg}</div>
          </PanelSectionRow>
        ) : null}
      </PanelSection>
    </>
  );
}

export default definePlugin(() => ({
  name: "Claude Code",
  titleView: <div className={staticClasses.Title}>Claude Code</div>,
  content: <Content />,
  icon: <FaRobot />,
  onDismount() {},
}));
