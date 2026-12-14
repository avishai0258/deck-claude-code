const manifest = {"name":"Claude Code"};
const API_VERSION = 3;
const internalAPIConnection = window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit;
if (!internalAPIConnection) {
    throw new Error('[@decky/api]: Failed to connect to the loader as as the loader API was not initialized. This is likely a bug in Decky Loader.');
}
let api;
try {
    api = internalAPIConnection.connect(API_VERSION, manifest.name);
}
catch {
    api = internalAPIConnection.connect(1, manifest.name);
    console.warn(`[@decky/api] Requested API version ${API_VERSION} but the running loader only supports version 1. Some features may not work.`);
}
if (api._version != API_VERSION) {
    console.warn(`[@decky/api] Requested API version ${API_VERSION} but the running loader only supports version ${api._version}. Some features may not work.`);
}
const callable = api.callable;
const definePlugin = (fn) => {
    return (...args) => {
        return fn(...args);
    };
};

var DefaultContext = {
  color: undefined,
  size: undefined,
  className: undefined,
  style: undefined,
  attr: undefined
};
var IconContext = SP_REACT.createContext && /*#__PURE__*/SP_REACT.createContext(DefaultContext);

var _excluded = ["attr", "size", "title"];
function _objectWithoutProperties(e, t) { if (null == e) return {}; var o, r, i = _objectWithoutPropertiesLoose(e, t); if (Object.getOwnPropertySymbols) { var n = Object.getOwnPropertySymbols(e); for (r = 0; r < n.length; r++) o = n[r], -1 === t.indexOf(o) && {}.propertyIsEnumerable.call(e, o) && (i[o] = e[o]); } return i; }
function _objectWithoutPropertiesLoose(r, e) { if (null == r) return {}; var t = {}; for (var n in r) if ({}.hasOwnProperty.call(r, n)) { if (-1 !== e.indexOf(n)) continue; t[n] = r[n]; } return t; }
function _extends() { return _extends = Object.assign ? Object.assign.bind() : function (n) { for (var e = 1; e < arguments.length; e++) { var t = arguments[e]; for (var r in t) ({}).hasOwnProperty.call(t, r) && (n[r] = t[r]); } return n; }, _extends.apply(null, arguments); }
function ownKeys(e, r) { var t = Object.keys(e); if (Object.getOwnPropertySymbols) { var o = Object.getOwnPropertySymbols(e); r && (o = o.filter(function (r) { return Object.getOwnPropertyDescriptor(e, r).enumerable; })), t.push.apply(t, o); } return t; }
function _objectSpread(e) { for (var r = 1; r < arguments.length; r++) { var t = null != arguments[r] ? arguments[r] : {}; r % 2 ? ownKeys(Object(t), true).forEach(function (r) { _defineProperty(e, r, t[r]); }) : Object.getOwnPropertyDescriptors ? Object.defineProperties(e, Object.getOwnPropertyDescriptors(t)) : ownKeys(Object(t)).forEach(function (r) { Object.defineProperty(e, r, Object.getOwnPropertyDescriptor(t, r)); }); } return e; }
function _defineProperty(e, r, t) { return (r = _toPropertyKey(r)) in e ? Object.defineProperty(e, r, { value: t, enumerable: true, configurable: true, writable: true }) : e[r] = t, e; }
function _toPropertyKey(t) { var i = _toPrimitive(t, "string"); return "symbol" == typeof i ? i : i + ""; }
function _toPrimitive(t, r) { if ("object" != typeof t || !t) return t; var e = t[Symbol.toPrimitive]; if (void 0 !== e) { var i = e.call(t, r); if ("object" != typeof i) return i; throw new TypeError("@@toPrimitive must return a primitive value."); } return ("string" === r ? String : Number)(t); }
function Tree2Element(tree) {
  return tree && tree.map((node, i) => /*#__PURE__*/SP_REACT.createElement(node.tag, _objectSpread({
    key: i
  }, node.attr), Tree2Element(node.child)));
}
function GenIcon(data) {
  return props => /*#__PURE__*/SP_REACT.createElement(IconBase, _extends({
    attr: _objectSpread({}, data.attr)
  }, props), Tree2Element(data.child));
}
function IconBase(props) {
  var elem = conf => {
    var attr = props.attr,
      size = props.size,
      title = props.title,
      svgProps = _objectWithoutProperties(props, _excluded);
    var computedSize = size || conf.size || "1em";
    var className;
    if (conf.className) className = conf.className;
    if (props.className) className = (className ? className + " " : "") + props.className;
    return /*#__PURE__*/SP_REACT.createElement("svg", _extends({
      stroke: "currentColor",
      fill: "currentColor",
      strokeWidth: "0"
    }, conf.attr, attr, svgProps, {
      className: className,
      style: _objectSpread(_objectSpread({
        color: props.color || conf.color
      }, conf.style), props.style),
      height: computedSize,
      width: computedSize,
      xmlns: "http://www.w3.org/2000/svg"
    }), title && /*#__PURE__*/SP_REACT.createElement("title", null, title), props.children);
  };
  return IconContext !== undefined ? /*#__PURE__*/SP_REACT.createElement(IconContext.Consumer, null, conf => elem(conf)) : elem(DefaultContext);
}

// THIS FILE IS AUTO GENERATED
function FaRobot (props) {
  return GenIcon({"attr":{"viewBox":"0 0 640 512"},"child":[{"tag":"path","attr":{"d":"M32,224H64V416H32A31.96166,31.96166,0,0,1,0,384V256A31.96166,31.96166,0,0,1,32,224Zm512-48V448a64.06328,64.06328,0,0,1-64,64H160a64.06328,64.06328,0,0,1-64-64V176a79.974,79.974,0,0,1,80-80H288V32a32,32,0,0,1,64,0V96H464A79.974,79.974,0,0,1,544,176ZM264,256a40,40,0,1,0-40,40A39.997,39.997,0,0,0,264,256Zm-8,128H192v32h64Zm96,0H288v32h64ZM456,256a40,40,0,1,0-40,40A39.997,39.997,0,0,0,456,256Zm-8,128H384v32h64ZM640,256V384a31.96166,31.96166,0,0,1-32,32H576V224h32A31.96166,31.96166,0,0,1,640,256Z"},"child":[]}]})(props);
}

const getStatus = callable("status");
const sendPrompt = callable("send");
const startSession = callable("start");
const stopSession = callable("stop");
const getAssets = callable("get_assets");
const getVersion = callable("get_version");
const applyUpdate = callable("apply_update");
const APP_EXE = "/home/deck/claude-remote-app.sh";
function Content() {
    const [st, setSt] = SP_REACT.useState({ ok: false });
    const [text, setText] = SP_REACT.useState("");
    const [sending, setSending] = SP_REACT.useState(false);
    const [steamMsg, setSteamMsg] = SP_REACT.useState("");
    const [version, setVersion] = SP_REACT.useState("");
    const [updating, setUpdating] = SP_REACT.useState(false);
    const [updateMsg, setUpdateMsg] = SP_REACT.useState("");
    const scroller = SP_REACT.useRef(null);
    const loadVersion = async () => {
        try {
            const v = await getVersion();
            setVersion(((v?.version || "?") + " " + (v?.rev || "")).trim());
        }
        catch { }
    };
    SP_REACT.useEffect(() => { loadVersion(); }, []);
    const doUpdate = async () => {
        setUpdating(true);
        setUpdateMsg("מעדכן…");
        try {
            const r = await applyUpdate();
            const nas = r?.steps?.[0]?.nas;
            const dev = r?.steps?.[1]?.device;
            let m = nas?.ok ? "NAS עודכן ✓" : ("NAS: " + (nas?.error || nas?.output || "נכשל"));
            if (dev)
                m += "  ·  " + (dev.ok ? "תוסף עודכן ✓ (הפעל מחדש את Decky)" : "תוסף: " + (dev.error || "נכשל"));
            setUpdateMsg(m);
            setTimeout(loadVersion, 1500);
        }
        catch (e) {
            setUpdateMsg("שגיאה: " + (e?.message || String(e)));
        }
        finally {
            setUpdating(false);
        }
    };
    const refresh = async () => {
        try {
            setSt(await getStatus());
        }
        catch {
            setSt({ ok: false, error: "no backend" });
        }
    };
    SP_REACT.useEffect(() => {
        refresh();
        const id = setInterval(refresh, 1500);
        return () => clearInterval(id);
    }, []);
    SP_REACT.useEffect(() => {
        if (scroller.current)
            scroller.current.scrollTop = scroller.current.scrollHeight;
    }, [st.lines]);
    const connected = st.ok === true;
    const running = !!st.running;
    const busy = !!st.busy;
    const statusText = !connected
        ? "ה-NAS לא מחובר"
        : busy ? "עובד…" : running ? "מוכן" : "כבוי";
    const statusColor = !connected ? "#ff6b6b" : busy ? "#d2795b" : running ? "#5ad19a" : "#8b94a3";
    const onToggle = async () => {
        if (running)
            await stopSession();
        else
            await startSession();
        setTimeout(refresh, 400);
    };
    const onSend = async () => {
        const t = text.trim();
        if (!t)
            return;
        setSending(true);
        try {
            await sendPrompt(t);
            setText("");
        }
        finally {
            setSending(false);
            setTimeout(refresh, 400);
        }
    };
    const addToSteam = async () => {
        setSteamMsg("מוסיף…");
        try {
            const SC = window.SteamClient;
            if (!SC?.Apps?.AddShortcut) {
                setSteamMsg("SteamClient לא זמין במסך הזה");
                return;
            }
            // reuse an existing shortcut if present, else create one
            let appid = null;
            try {
                const all = await SC.Apps.GetAllShortcuts?.();
                if (Array.isArray(all)) {
                    const m = all.find((s) => (s?.data?.strAppName || s?.strAppName) === "Claude Code");
                    if (m)
                        appid = m?.appid ?? m?.data?.unAppID ?? m?.data?.appid ?? null;
                }
            }
            catch { /* ignore */ }
            if (appid == null)
                appid = await SC.Apps.AddShortcut("Claude Code", APP_EXE, "", "");
            try {
                await SC.Apps.SetShortcutName?.(appid, "Claude Code");
            }
            catch { }
            try {
                await SC.Apps.SetShortcutStartDir?.(appid, "/home/deck");
            }
            catch { }
            try {
                await SC.Apps.SetShortcutLaunchOptions?.(appid, "");
            }
            catch { }
            // artwork + icon
            const done = [];
            try {
                const a = await getAssets();
                if (a?.icon_path && SC.Apps.SetShortcutIcon) {
                    try {
                        await SC.Apps.SetShortcutIcon(appid, a.icon_path);
                        done.push("אייקון");
                    }
                    catch { }
                }
                if (SC.Apps.SetCustomArtworkForApp) {
                    const set = async (b64, type, label) => {
                        if (!b64)
                            return;
                        try {
                            await SC.Apps.SetCustomArtworkForApp(appid, b64, "png", type);
                            done.push(label);
                        }
                        catch { }
                    };
                    await set(a?.portrait, 0, "קפסולה");
                    await set(a?.hero, 1, "hero");
                    await set(a?.logo, 2, "לוגו");
                    await set(a?.header, 3, "כותרת");
                }
            }
            catch { }
            setSteamMsg(`נוסף ✓ ${done.length ? "(" + done.join(", ") + ")" : ""} — חפש "Claude Code" בספרייה`);
        }
        catch (e) {
            setSteamMsg("שגיאה: " + (e?.message || String(e)));
        }
    };
    return (SP_JSX.jsxs(SP_JSX.Fragment, { children: [SP_JSX.jsxs(DFL.PanelSection, { title: "Claude Code", children: [SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsxs("div", { style: { display: "flex", alignItems: "center", gap: "8px", padding: "2px 0" }, children: [SP_JSX.jsx("span", { style: { width: 10, height: 10, borderRadius: "50%", background: statusColor,
                                        boxShadow: busy || running ? `0 0 8px ${statusColor}` : "none" } }), SP_JSX.jsx("span", { style: { fontWeight: 600 }, children: statusText }), connected && st.model ? (SP_JSX.jsx("span", { style: { marginInlineStart: "auto", fontSize: 12, color: "#8b94a3" }, children: st.model })) : null] }) }), SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx(DFL.ToggleField, { label: "\u05E4\u05E2\u05D9\u05DC", description: connected ? (st.cwd || "") : "הפעל/כבה את ה-session על ה-NAS", checked: running, disabled: !connected, onChange: onToggle }) })] }), SP_JSX.jsx(DFL.PanelSection, { title: "\u05D4\u05EA\u05E7\u05D3\u05DE\u05D5\u05EA", children: SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx(DFL.Focusable
                    // @ts-ignore
                    , { 
                        // @ts-ignore
                        ref: scroller, style: {
                            maxHeight: "190px", overflowY: "auto", width: "100%",
                            background: "#0b0e13", border: "1px solid #2a313d", borderRadius: "8px",
                            padding: "8px 10px", fontFamily: "monospace", fontSize: "12px", lineHeight: 1.5,
                        }, children: connected && st.lines && st.lines.length ? (st.lines.map((l, i) => (SP_JSX.jsx("div", { dir: "auto", style: { whiteSpace: "pre-wrap", wordBreak: "break-word", color: "#cfd6e0" }, children: l.s }, i)))) : (SP_JSX.jsx("div", { style: { color: "#8b94a3" }, children: connected ? "אין פעילות עדיין." : "אין חיבור ל-NAS. ודא ש-up.sh רץ." })) }) }) }), SP_JSX.jsxs(DFL.PanelSection, { title: "\u05E9\u05DC\u05D9\u05D7\u05EA \u05D4\u05D5\u05D3\u05E2\u05D4", children: [SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx(DFL.TextField, { label: "\u05D4\u05D5\u05D3\u05E2\u05D4 \u05DC-Claude", value: text, disabled: !connected, 
                            // @ts-ignore
                            onChange: (e) => setText(e?.target?.value ?? "") }) }), SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx(DFL.ButtonItem, { layout: "below", disabled: !connected || sending || !text.trim(), onClick: onSend, children: sending ? "שולח…" : "שלח" }) })] }), SP_JSX.jsxs(DFL.PanelSection, { title: "\u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4", children: [SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx(DFL.ButtonItem, { layout: "below", onClick: addToSteam, children: "\u05D4\u05D5\u05E1\u05E3 \u05D0\u05E4\u05DC\u05D9\u05E7\u05E6\u05D9\u05D4 \u05DC-Steam" }) }), steamMsg ? (SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx("div", { dir: "auto", style: { fontSize: 12, color: "#8b94a3", padding: "0 2px" }, children: steamMsg }) })) : null, SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx("div", { style: { fontSize: 11, color: "#8b94a3", padding: "0 2px" }, children: "\u05E4\u05D5\u05EA\u05D7\u05EA \u05DE\u05DE\u05E9\u05E7 \u05E6'\u05D0\u05D8 \u05DE\u05DC\u05D0 \u05D1\u05D7\u05DC\u05D5\u05DF \u05D3\u05E4\u05D3\u05E4\u05DF \u05D9\u05D9\u05E2\u05D5\u05D3\u05D9." }) })] }), SP_JSX.jsxs(DFL.PanelSection, { title: "\u05E2\u05D3\u05DB\u05D5\u05DF (OTA)", children: [SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsxs("div", { style: { display: "flex", justifyContent: "space-between", fontSize: 13, color: "#9aa4b2", padding: "2px 0" }, children: [SP_JSX.jsx("span", { children: "\u05D2\u05E8\u05E1\u05D4" }), SP_JSX.jsx("span", { dir: "ltr", children: version || "…" })] }) }), SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx(DFL.ButtonItem, { layout: "below", disabled: updating, onClick: doUpdate, children: updating ? "מעדכן…" : "בדוק ועדכן" }) }), updateMsg ? (SP_JSX.jsx(DFL.PanelSectionRow, { children: SP_JSX.jsx("div", { dir: "auto", style: { fontSize: 12, color: "#8b94a3", padding: "0 2px" }, children: updateMsg }) })) : null] })] }));
}
var index = definePlugin(() => ({
    name: "Claude Code",
    titleView: SP_JSX.jsx("div", { className: DFL.staticClasses.Title, children: "Claude Code" }),
    content: SP_JSX.jsx(Content, {}),
    icon: SP_JSX.jsx(FaRobot, {}),
    onDismount() { },
}));

export { index as default };
//# sourceMappingURL=index.js.map
