import React, { useEffect, useRef } from "react";
import { Alert } from "react-native";
import { Audio } from "expo-av";
import * as Haptics from "expo-haptics";

/**
 * Place a short beep file in your project assets, e.g.:
 *   ./assets/beep.wav
 * Adjust the path below if your assets folder location differs.
 */
const BEEP_ASSET = require("../assets/fonts/beep.mp3"); // <-- adjust path if needed

interface DistanceListenerProps {
  piIpAddress?: string;
  wsPort?: number;
  enabled?: boolean;
}

// Shared preloaded sound reference (module-level to reuse across instances)
let sharedBeepSound: Audio.Sound | null = null;
let audioModeSet = false;

async function ensureAudioMode() {
  try {
    if (audioModeSet) return;
    await Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      staysActiveInBackground: false,
      playsInSilentModeIOS: true, // important on iOS
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });
    audioModeSet = true;
  } catch (e) {
    console.log("ensureAudioMode() failed:", e);
  }
}

/** Preload the beep asset into memory to reduce latency. Safe to call multiple times. */
export async function preloadBeep() {
  try {
    await ensureAudioMode();
    if (!sharedBeepSound) {
      const { sound } = await Audio.Sound.createAsync(BEEP_ASSET, { shouldPlay: false });
      sharedBeepSound = sound;
      // Optionally set volume or other settings:
      // await sharedBeepSound.setVolumeAsync(1.0);
      console.log("Beep preloaded");
    }
  } catch (e) {
    console.log("preloadBeep error:", e);
    sharedBeepSound = null;
  }
}

/** Play the preloaded beep. Fallback to haptics if playback fails. */
export async function playBeepAsset(duration: number = 200) {
  try {
    await ensureAudioMode();
    if (!sharedBeepSound) {
      await preloadBeep();
      if (!sharedBeepSound) throw new Error("Sound not loaded");
    }

    // replayAsync will play from start
    await sharedBeepSound!.replayAsync();

    // Stop after specified duration (best-effort)
    setTimeout(async () => {
      try {
        if (sharedBeepSound) {
          await sharedBeepSound.stopAsync();
        }
      } catch (e) {
        // ignore
      }
    }, duration + 50);
  } catch (err) {
    console.log("playBeepAsset failed:", err);
    try {
      await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } catch (h) {
      // ignore
    }
  }
}

/** SOS pattern using preloaded beeps + haptics */
export const playSOSSound = async () => {
  try {
    const shortDuration = 200;
    const longDuration = 600;
    const gapDuration = 150;

    // 3 short beeps
    for (let i = 0; i < 3; i++) {
      try { await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch {}
      await playBeepAsset(shortDuration);
      await new Promise((r) => setTimeout(r, shortDuration + (i < 2 ? gapDuration : 0)));
    }

    await new Promise((r) => setTimeout(r, 300));

    // 3 long beeps
    for (let i = 0; i < 3; i++) {
      try { await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy); } catch {}
      await playBeepAsset(longDuration);
      await new Promise((r) => setTimeout(r, longDuration + (i < 2 ? gapDuration : 0)));
    }

    await new Promise((r) => setTimeout(r, 300));

    // 3 short beeps (final)
    for (let i = 0; i < 3; i++) {
      try { await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); } catch {}
      await playBeepAsset(shortDuration);
      await new Promise((r) => setTimeout(r, shortDuration + (i < 2 ? gapDuration : 0)));
    }
  } catch (error) {
    console.log("playSOSSound error:", error);
  }
};

export default function DistanceListener({
  piIpAddress = "10.8.7.243",
  wsPort = 8000,
  enabled = true,
}: DistanceListenerProps = {}) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAlertTime = useRef<number>(0);
  const isInProximity = useRef(false);
  const shouldReconnectRef = useRef(true);

  useEffect(() => {
    if (!enabled) return;

    // Preload beep to reduce first-play latency
    preloadBeep().catch((e) => console.log("preloadBeep failed:", e));

    shouldReconnectRef.current = true;
    const wsUrl = `ws://${piIpAddress}:${wsPort}/ws`;

    function connect() {
      console.log("Connecting to WS:", wsUrl);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log("WS connected");
        try {
          ws.send(JSON.stringify({ type: "hello", ts: Date.now() }));
        } catch (e) {
          console.log("send hello failed:", e);
        }
      };

      ws.onmessage = (e) => {
        try {
          const data = JSON.parse(e.data);
          if (data.type === "distance_update") {
            console.log("📏 Distance update received:", data.distance);

            if (data.distance !== undefined && data.distance < 50) {
              const now = Date.now();
              const cooldownPeriod = 5000; // 5s cooldown

              if (!isInProximity.current || now - lastAlertTime.current > cooldownPeriod) {
                console.log("🚨 Triggering PROXIMITY ALERT at", data.distance, "cm");
                isInProximity.current = true;
                lastAlertTime.current = now;

                // Play SOS (audio + haptics)
                playSOSSound().catch((e) => console.log("playSOSSound failed:", e));

                Alert.alert(
                  "🚨 PROXIMITY ALERT",
                  `Object detected at ${data.distance}cm! Too close!`,
                  [{ text: "OK", style: "default" }]
                );
              }
            } else if (data.distance !== undefined && data.distance >= 50) {
              if (isInProximity.current) {
                console.log("✅ Object moved away. Distance:", data.distance, "cm");
                isInProximity.current = false;
              }
            }
          } else if (data.type === "alert") {
            console.log("⚠️ Immediate alert received:", data.distance, "cm");
            Alert.alert("Proximity Alert", `Object at ${data.distance} cm`);
          } else {
            console.log("ℹ️ Unknown message type:", data);
          }
        } catch (err) {
          console.log("❌ Error parsing message:", err, "Raw message:", e.data);
        }
      };

      ws.onerror = (err) => {
        console.log("WS error:", err);
      };

      ws.onclose = (ev) => {
        console.log("WS closed:", ev.code, ev.reason);
        if (shouldReconnectRef.current) {
          reconnectTimer.current = setTimeout(() => {
            console.log("Reconnecting WS...");
            connect();
          }, 2000);
        }
      };
    }

    connect();

    return () => {
      // cleanup
      shouldReconnectRef.current = false;
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      if (wsRef.current) {
        try {
          wsRef.current.close();
        } catch (e) {}
      }

      // Unload shared sound to free resources (optional)
      (async () => {
        try {
          if (sharedBeepSound) {
            await sharedBeepSound.unloadAsync();
            sharedBeepSound = null;
            console.log("Unloaded shared beep sound");
          }
        } catch (e) {
          console.log("Error unloading sound:", e);
        }
      })();
    };
  }, [enabled, piIpAddress, wsPort]);

  return null; // listener-only component
}
