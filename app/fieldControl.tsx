// app/fieldControl.fixed.tsx
import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Keyboard,
  SafeAreaView,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Dimensions,
} from "react-native";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "rpiHost"; // e.g. "192.168.1.42:8000"
const WS_RECONNECT_MS = 1500; // try reconnect after this delay
const SNAPSHOT_FALLBACK_INTERVAL = 600; // ms used only when WS is down and fallback enabled
const THROTTLE_MS = 125;

export default function FieldControlScreen() {
  const router = useRouter();

  const [host, setHost] = useState<string>("");
  const [editingHost, setEditingHost] = useState<string>("");
  const [loadingHost, setLoadingHost] = useState<boolean>(true);

  const [sending, setSending] = useState(false);
  const [lastResp, setLastResp] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const wsConnectedRef = useRef(false);
  const [snapshotUri, setSnapshotUri] = useState<string | null>(null);
  const [cameraPaused, setCameraPaused] = useState(false);
  const [wsAvailable, setWsAvailable] = useState<boolean>(false);

  const snapshotFallbackTimerRef = useRef<number | null>(null);
  const flushTimerRef = useRef<number | null>(null);
  const latestFrameRef = useRef<string | null>(null);

  const windowWidth = Dimensions.get("window").width;
  const imgWidth = Math.min(320, Math.max(200, windowWidth - 32));
  const imgHeight = Math.round((imgWidth * 3) / 4); // 4:3 aspect

  const arrayBufferToBase64 = (buffer: ArrayBuffer | Uint8Array): string | null => {
    try {
      const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer as ArrayBuffer);
      let binary = "";
      const chunkSize = 0x8000;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize) as any);
      }
      return btoa(binary);
    } catch (e) {
      console.warn("arrayBufferToBase64 failed", e);
      return null;
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(STORAGE_KEY);
        if (saved) {
          setHost(saved);
          setEditingHost(saved);
        }
      } catch (e) {
        console.warn("Failed to load rpi host:", e);
      } finally {
        setLoadingHost(false);
      }
    })();

    return () => {
      stopSnapshotFallback();
      closeWs();
      if (flushTimerRef.current) {
        clearInterval(flushTimerRef.current as any);
        flushTimerRef.current = null;
      }
    };
  }, []);

  const buildWsUrlFromHost = (h: string) => {
    if (!h) return null;
    let trimmed = h.trim();
    trimmed = trimmed.replace(/\/+$/, "");
    let orig = trimmed;
    if (trimmed.startsWith("http://")) trimmed = trimmed.replace("http://", "");
    if (trimmed.startsWith("https://")) trimmed = trimmed.replace("https://", "");
    const useWss = h.startsWith("https://") || trimmed.startsWith("443") || orig.startsWith("https://");
    const proto = useWss ? "wss" : "ws";
    return `${proto}://${trimmed}/ws/camera`;
  };

  useEffect(() => {
    if (!host || cameraPaused) {
      closeWs();
      stopSnapshotFallback();
      return;
    }

    let shouldStop = false;
    let reconnectTimeout: any = null;

    const startWs = () => {
      const wsUrl = buildWsUrlFromHost(host);
      if (!wsUrl) {
        console.warn("Invalid host for websocket:", host);
        return;
      }

      try {
        wsRef.current = new WebSocket(wsUrl);
      } catch (err) {
        console.warn("Failed to create WebSocket", err);
        setWsAvailable(false);
        startSnapshotFallback();
        reconnectTimeout = setTimeout(() => startWs(), WS_RECONNECT_MS);
        return;
      }

      wsRef.current.onopen = () => {
        try {
          if (wsRef.current && typeof (wsRef.current as any).binaryType !== "undefined") {
            try { (wsRef.current as any).binaryType = "arraybuffer"; } catch {}
          }
        } catch (e) {}

        console.log("WS open", wsUrl);
        wsConnectedRef.current = true;
        setWsAvailable(true);
        stopSnapshotFallback();
      };

      wsRef.current.onmessage = (evt: any) => {
        try {
          const data = evt.data;
          if (typeof data === "string") {
            latestFrameRef.current = `data:image/jpeg;base64,${data}`;
            return;
          }
          if (data instanceof ArrayBuffer) {
            const b64 = arrayBufferToBase64(data);
            if (b64) latestFrameRef.current = `data:image/jpeg;base64,${b64}`;
            return;
          }
          if (data && (data as any).data instanceof ArrayBuffer) {
            const b64 = arrayBufferToBase64((data as any).data);
            if (b64) latestFrameRef.current = `data:image/jpeg;base64,${b64}`;
            return;
          }
          if (typeof data?.arrayBuffer === "function") {
            data.arrayBuffer().then((ab: ArrayBuffer) => {
              const b64 = arrayBufferToBase64(ab);
              if (b64) latestFrameRef.current = `data:image/jpeg;base64,${b64}`;
            }).catch((e: any) => {
              console.warn("Failed to read blob frame", e);
            });
            return;
          }
          console.warn("Unknown WS message type", typeof data, data);
        } catch (e) {
          console.warn("ws onmessage handler failed", e);
        }
      };

      wsRef.current.onerror = (err) => {
        console.warn("WS error", err);
      };

      wsRef.current.onclose = (evt) => {
        console.log("WS closed", evt?.code, evt?.reason);
        wsConnectedRef.current = false;
        setWsAvailable(false);
        startSnapshotFallback();
        if (!shouldStop) {
          reconnectTimeout = setTimeout(() => startWs(), WS_RECONNECT_MS);
        }
      };
    };

    startWs();

    return () => {
      shouldStop = true;
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
      closeWs();
      stopSnapshotFallback();
    };
  }, [host, cameraPaused, editingHost]);

  useEffect(() => {
    if (flushTimerRef.current) {
      clearInterval(flushTimerRef.current as any);
      flushTimerRef.current = null;
    }

    if (!host || cameraPaused) return;

    if (wsAvailable) {
      const id = setInterval(() => {
        const latest = latestFrameRef.current;
        if (!latest) return;
        setSnapshotUri(prev => (prev === latest ? prev : latest));
      }, THROTTLE_MS) as unknown as number;
      flushTimerRef.current = id;
    }

    return () => {
      if (flushTimerRef.current) {
        clearInterval(flushTimerRef.current as any);
        flushTimerRef.current = null;
      }
    };
  }, [wsAvailable, host, cameraPaused]);

  const startSnapshotFallback = () => {
    if (snapshotFallbackTimerRef.current) return;
    const baseUrl = buildBaseUrl(host);
    if (!baseUrl) return;
    const url = `${baseUrl.replace(/\/+$/, "")}/camera/snapshot`;
    const fetchOnce = async () => {
      if (!host || cameraPaused) return;
      try {
        const ts = Date.now();
        setSnapshotUri(`${url}?ts=${ts}`);
      } catch (e) {
        console.warn("snapshot fetch failed", e);
      }
    };
    fetchOnce();
    const id = setInterval(fetchOnce, SNAPSHOT_FALLBACK_INTERVAL) as unknown as number;
    snapshotFallbackTimerRef.current = id;
  };

  const stopSnapshotFallback = () => {
    if (snapshotFallbackTimerRef.current) {
      clearInterval(snapshotFallbackTimerRef.current as any);
      snapshotFallbackTimerRef.current = null;
    }
  };

  const closeWs = () => {
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch (e) {}
      wsRef.current = null;
    }
    wsConnectedRef.current = false;
    setWsAvailable(false);
  };

  const buildBaseUrl = (h: string | null) => {
    if (!h) return null;
    let trimmed = h.trim();
    trimmed = trimmed.replace(/\/+$/, "");
    if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
      trimmed = `http://${trimmed}`;
    }
    return trimmed;
  };

  const saveHost = async () => {
    Keyboard.dismiss();
    if (!editingHost.trim()) {
      Alert.alert("Enter host", "Please enter your RPi host (IP:port) first and save it.");
      return;
    }
    try {
      await AsyncStorage.setItem(STORAGE_KEY, editingHost.trim());
      setHost(editingHost.trim());
      Alert.alert("Saved", `RPi host saved: ${editingHost.trim()}`);
    } catch (e) {
      console.warn("Failed to save host", e);
      Alert.alert("Error", "Failed to save host.");
    }
  };

  const sendCommandOnce = async (action: string) => {
    if (!host) {
      Alert.alert("No RPi host", "Set the RPi host (IP:port) first and save it.");
      return;
    }

    setSending(true);
    setLastResp(null);

    try {
      const baseUrl = buildBaseUrl(host)!;
      const base = baseUrl.replace(/\/+$/, "");
      const postUrl = `${base}/control`;

      try {
        const res = await fetch(postUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action }),
        });
        const text = await safeParseResponse(res);
        setLastResp(`[POST ${postUrl}] ${res.status}: ${text}`);
        setSending(false);
        return;
      } catch (postErr) {
        console.warn("POST /control failed, trying GET fallback", postErr);
      }

      const getUrl = `${base}/${encodeURIComponent(action)}`;
      const res2 = await fetch(getUrl);
      const text2 = await safeParseResponse(res2);
      setLastResp(`[GET ${getUrl}] ${res2.status}: ${text2}`);
    } catch (err: any) {
      const msg = String(err?.message ?? err);
      setLastResp(msg);
      Alert.alert("Command failed", msg);
    } finally {
      setSending(false);
    }
  };

  const safeParseResponse = async (res: Response) => {
    const ct = res.headers.get("content-type") || "";
    try {
      if (ct.includes("application/json")) {
        const j = await res.json();
        return JSON.stringify(j);
      } else {
        return await res.text();
      }
    } catch {
      return `status:${res.status}`;
    }
  };

  const intervalRef = useRef<number | null>(null);
  const startContinuous = (action: string) => {
    if (intervalRef.current) return;
    sendCommandOnce(action);
    const id = setInterval(() => {
      sendCommandOnce(action);
    }, 250) as unknown as number;
    intervalRef.current = id;
  };
  const stopContinuous = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current as any);
      intervalRef.current = null;
    }
    sendCommandOnce("stop").catch(() => {});
  };

  const ControlButton = ({ label, action }: { label: string; action: string }) => (
    <TouchableOpacity
      activeOpacity={0.8}
      style={styles.controlBtn}
      onPress={() => sendCommandOnce(action)}
      onPressIn={() => startContinuous(action)}
      onPressOut={() => stopContinuous()}
    >
      <Text style={styles.controlBtnText}>{label}</Text>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 0 : 20}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator
        >
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
              <Text style={styles.backButtonText}>← Back</Text>
            </TouchableOpacity>
            <Text style={styles.title}>🎮 Manual Control</Text>
          </View>

          {/* Connection Card */}
          <View style={styles.connectionCard}>
            <Text style={styles.cardTitle}>🤖 Robot Connection</Text>
            <Text style={styles.cardSubtitle}>Enter your Raspberry Pi IP address and port</Text>

            <View style={styles.hostRow}>
              <TextInput
                style={styles.inputBox}
                value={editingHost}
                onChangeText={setEditingHost}
                placeholder="e.g. 192.168.1.42:8000"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <TouchableOpacity style={styles.saveBtn} onPress={saveHost}>
                <Text style={styles.saveBtnText}>💾 Save</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.statusIndicator}>
              <View style={[styles.statusDot, { backgroundColor: host ? "#22c55e" : "#ef4444" }]} />
              <Text style={styles.statusText}>
                {host ? `Connected to: ${host}` : "Not connected"}
              </Text>
            </View>
          </View>

          {/* Control Pad */}
          <View style={styles.controlCard}>
            <Text style={styles.cardTitle}>🕹️ Movement Controls</Text>
            <View style={styles.dpad}>
              <View style={styles.row}>
                <View style={styles.spacer} />
                <ControlButton label="⬆️ Forward" action="forward" />
                <View style={styles.spacer} />
              </View>

              <View style={styles.row}>
                <ControlButton label="⬅️ Left" action="left" />
                <ControlButton label="🛑 Stop" action="stop" />
                <ControlButton label="➡️ Right" action="right" />
              </View>

              <View style={styles.row}>
                <View style={styles.spacer} />
                <ControlButton label="⬇️ Back" action="back" />
                <View style={styles.spacer} />
              </View>
            </View>
          </View>

          {/* Camera Feed */}
          <View style={styles.cameraCard}>
            <Text style={styles.cardTitle}>📹 Live Camera Feed</Text>
            {host ? (
              <>
                <TouchableOpacity
                  onPress={() => {
                    setCameraPaused((p) => !p);
                    if (!cameraPaused) {
                      closeWs();
                      stopSnapshotFallback();
                    } else {
                      setTimeout(() => {}, 200);
                    }
                  }}
                  style={styles.cameraToggle}
                >
                  <Text style={styles.cameraToggleText}>
                    {cameraPaused ? "▶️ Resume Camera" : "⏸️ Pause Camera"}
                  </Text>
                </TouchableOpacity>

                <View style={styles.cameraContainer}>
                  {snapshotUri ? (
                    <Image
                      source={{ uri: snapshotUri }}
                      style={[styles.cameraImage, { width: imgWidth, height: imgHeight }]}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.cameraPlaceholder, { width: imgWidth, height: imgHeight }]}> 
                      <Text style={styles.cameraPlaceholderText}>
                        {wsAvailable ? "📡 Starting..." : "📷 No Camera"}
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.cameraStatus}>
                  <View style={[styles.statusDot, { backgroundColor: wsAvailable ? "#22c55e" : "#f59e0b" }]} />
                  <Text style={styles.cameraStatusText}>
                    {wsAvailable ? "🔴 Live Stream" : "📸 Snapshot Mode"}
                  </Text>
                </View>
              </>
            ) : (
              <View style={[styles.cameraPlaceholder, { width: imgWidth, height: imgHeight }]}> 
                <Text style={styles.cameraPlaceholderText}>🔌 Connect to Robot First</Text>
              </View>
            )}
          </View>

          {/* Status Card */}
          <View style={styles.statusCard}>
            <Text style={styles.cardTitle}>📊 System Status</Text>
            <View style={styles.statusRow}>
              {sending && <ActivityIndicator size="small" color="#007AFF" />}
              <View style={styles.statusInfo}>
                <Text style={styles.statusLabel}>Last Command Response:</Text>
                <Text style={styles.statusValue}>{lastResp ?? "No commands sent yet"}</Text>
              </View>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: "#f8f9fa",
    paddingHorizontal: 16,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingTop: 16,
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
  },
  backButton: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    marginRight: 16,
  },
  backButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
  title: { 
    fontSize: 24, 
    fontWeight: "700", 
    color: "#1f2937",
    flex: 1,
  },

  connectionCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  controlCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  cameraCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20, // reduced from 200 so screen can scroll normally
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  statusCard: {
    backgroundColor: "white",
    borderRadius: 16,
    padding: 20,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  cardTitle: {
    fontSize: 18,
    fontWeight: "700",
    color: "#1f2937",
    marginBottom: 12,
  },
  cardSubtitle: {
    fontSize: 14,
    color: "#6b7280",
    marginBottom: 16,
  },

  hostRow: { 
    flexDirection: "row", 
    marginBottom: 16, 
    alignItems: "center" 
  },
  inputBox: { 
    flex: 1, 
    borderWidth: 1, 
    borderColor: "#d1d5db", 
    borderRadius: 12, 
    padding: 14, 
    backgroundColor: "#f9fafb",
    fontSize: 16,
  },
  saveBtn: { 
    backgroundColor: "#22c55e", 
    paddingHorizontal: 16, 
    paddingVertical: 14, 
    borderRadius: 12,
    shadowColor: "#22c55e",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 4,
    elevation: 3,
    marginLeft: 12,
  },
  saveBtnText: { 
    color: "white", 
    fontWeight: "700",
    fontSize: 14,
  },
  statusIndicator: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 14,
    color: "#374151",
    fontWeight: "500",
  },

  dpad: { 
    alignItems: "center",
  },
  row: { 
    flexDirection: "row", 
    alignItems: "center", 
    justifyContent: "center", 
    gap: 16, 
    marginVertical: 8 
  },
  controlBtn: { 
    backgroundColor: "#007AFF", 
    borderRadius: 16, 
    paddingVertical: 16, 
    paddingHorizontal: 20, 
    minWidth: 100, 
    alignItems: "center",
    shadowColor: "#007AFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 5,
  },
  controlBtnText: { 
    color: "white", 
    fontWeight: "700",
    fontSize: 14,
  },
  spacer: { 
    width: 100,
  },

  cameraToggle: {
    backgroundColor: "#f3f4f6",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    alignSelf: "center",
    marginBottom: 16,
  },
  cameraToggleText: {
    color: "#374151",
    fontSize: 14,
    fontWeight: "600",
  },
  cameraContainer: {
    alignItems: "center",
    marginBottom: 12,
  },
  cameraImage: {
    borderRadius: 12,
    backgroundColor: "#000",
  },
  cameraPlaceholder: {
    borderRadius: 12,
    backgroundColor: "#1f2937",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "#374151",
    borderStyle: "dashed",
  },
  cameraPlaceholderText: {
    color: "#9ca3af",
    fontSize: 16,
    fontWeight: "600",
    textAlign: "center",
  },
  cameraStatus: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  cameraStatusText: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
  },

  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  statusInfo: {
    flex: 1,
  },
  statusLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 4,
  },
  statusValue: {
    fontSize: 13,
    color: "#6b7280",
    fontFamily: "monospace",
  },
});
