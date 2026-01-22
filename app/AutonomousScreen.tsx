// AutonomousScreen.tsx
import React, { useEffect, useState, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Vibration,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  SafeAreaView,
} from "react-native";
import { useRouter } from "expo-router";
import { getRpiIpAddress, getRpiBaseUrl } from "./utils/ipStorage";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface Telemetry {
  heading: number;
  current_row: number;
  seeds_planted: number;
  running: boolean;
  field_length?: number;
  row_spacing?: number;
  seed_spacing?: number;
  total_rows?: number;
}

export default function AutonomousScreen() {
  const router = useRouter();
  const [ipAddress, setIpAddress] = useState("");
  const [telemetry, setTelemetry] = useState<Telemetry | null>(null);
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"idle" | "starting" | "running" | "stopping">(
    "idle"
  );
  const [fieldLengthFromGPS, setFieldLengthFromGPS] = useState(false);

  // Field config states
  const [fieldLength, setFieldLength] = useState("20");
  const [rowSpacing, setRowSpacing] = useState("2");
  const [seedSpacing, setSeedSpacing] = useState("5");
  const [totalRows, setTotalRows] = useState("5");
  const [sowingPwm, setSowingPwm] = useState("30");

  const pollRef = useRef<number | null>(null);

  // Load IP address and field length from storage on component mount
  useEffect(() => {
    const loadStoredData = async () => {
      try {
        // Load IP address
        const ip = await getRpiIpAddress();
        setIpAddress(ip);
        
        // Load field length if available
        const storedFieldLength = await AsyncStorage.getItem("autonomousFieldLength");
        if (storedFieldLength) {
          setFieldLength(storedFieldLength);
          setFieldLengthFromGPS(true);
        }
      } catch (err) {
        console.warn("Failed to load stored data", err);
        setIpAddress("10.8.7.243"); // Default fallback
      }
    };
    loadStoredData();
  }, []);

  const getBaseUrl = () => {
    if (!ipAddress.trim()) return null;
    return `http://${ipAddress}:8000`;
  };

  const fetchTelemetry = async () => {
    const baseUrl = getBaseUrl();
    if (!baseUrl) return;
    try {
      const res = await fetch(`${baseUrl}/telemetry`);
      if (res.ok) {
        const data = await res.json();
        setTelemetry(data);
        if (data.running) {
          setMode("running");
        } else if (mode === "running") {
          setMode("idle");
        }
      } else {
        // server reachable but error
        console.warn("Telemetry fetch failed, status:", res.status);
      }
    } catch (err) {
      console.log("Telemetry error:", err);
      // don't spam alerts while polling; just mark disconnected in UI if needed
    }
  };

  useEffect(() => {
    // start polling when IP provided
    if (!getBaseUrl()) return;
    // start immediately
    fetchTelemetry();
    // poll every 2s
    const id = setInterval(fetchTelemetry, 2000);
    pollRef.current = id as unknown as number;
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ipAddress]);

  const handleStart = async () => {
    const baseUrl = getBaseUrl();
    if (!baseUrl) {
      Alert.alert("Error", "Please enter a valid IP address");
      return;
    }

    // validate inputs
    const fLen = parseFloat(fieldLength);
    const rSp = parseFloat(rowSpacing);
    const sSp = parseFloat(seedSpacing);
    const tRows = parseInt(totalRows, 10);
    const pwm = parseInt(sowingPwm, 10);

    if (isNaN(fLen) || isNaN(rSp) || isNaN(sSp) || isNaN(tRows) || isNaN(pwm)) {
      Alert.alert("Validation", "Please enter valid numeric values.");
      return;
    }

    setLoading(true);
    setMode("starting");
    try {
      const res = await fetch(`${baseUrl}/start_with_config`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          field_length: fLen,
          row_spacing: rSp,
          seed_spacing: sSp,
          total_rows: tRows,
          sowing_pwm: pwm,
        }),
      });
      if (res.ok) {
        const j = await res.json();
        setMode("running");
        Vibration.vibrate(200);
        // fetch telemetry immediately
        fetchTelemetry();
      } else {
        const txt = await res.text();
        Alert.alert("Failed to start", txt || "Server returned error");
        setMode("idle");
      }
    } catch (err) {
      console.log("Start error:", err);
      Alert.alert("Error", "Server unreachable. Make sure robot and phone are on the same network.");
      setMode("idle");
    } finally {
      setLoading(false);
    }
  };

  const handleStop = async () => {
    const baseUrl = getBaseUrl();
    if (!baseUrl) {
      Alert.alert("Error", "Please enter a valid IP address");
      return;
    }
    setLoading(true);
    setMode("stopping");
    try {
      const res = await fetch(`${baseUrl}/stop_auto`, { method: "POST" });
      if (res.ok) {
        setMode("idle");
        Vibration.vibrate([100, 100, 100]);
        fetchTelemetry();
      } else {
        const txt = await res.text();
        Alert.alert("Failed to stop", txt || "Server returned error");
      }
    } catch (err) {
      console.log("Stop error:", err);
      Alert.alert("Error", "Server unreachable");
    }
    setLoading(false);
  };

  const inputsDisabled = mode === "running" || mode === "starting" || mode === "stopping";

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.container}
      >
        <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
          {/* Header with Home Button */}
          <View style={styles.header}>
            <TouchableOpacity 
              style={styles.homeButton}
              onPress={() => router.push('/(tabs)')}
            >
              <Text style={styles.homeButtonText}>← Home</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Autonomous Control</Text>
          </View>

          {/* Display current IP (read-only) */}
          <View style={styles.ipDisplayContainer}>
            <Text style={styles.ipDisplayLabel}>🤖 Using Raspberry Pi IP:</Text>
            <Text style={styles.ipDisplayValue}>{ipAddress || "Loading..."}</Text>
            <Text style={styles.ipDisplayNote}>Configure IP on Home screen</Text>
          </View>

        <Text style={styles.sectionTitle}>Field Parameters</Text>

        <View style={styles.inputContainer}>
          <TextInput
            style={[styles.input, fieldLengthFromGPS && styles.inputFromGPS]}
            placeholder="Field Length (m)"
            value={fieldLength}
            onChangeText={(value) => {
              setFieldLength(value);
              setFieldLengthFromGPS(false); // Clear GPS indicator when manually edited
            }}
            keyboardType="numeric"
            editable={!inputsDisabled}
          />
          {fieldLengthFromGPS && (
            <View style={styles.gpsIndicator}>
              <Text style={styles.gpsIndicatorText}>📏 From GPS</Text>
            </View>
          )}
        </View>
        <TextInput
          style={styles.input}
          placeholder="Row Spacing (m)"
          placeholderTextColor="red"
          value={rowSpacing}
          onChangeText={setRowSpacing}
          keyboardType="numeric"
          editable={!inputsDisabled}
        />
        <TextInput
          style={styles.input}
          placeholder="Seed Spacing (m)"
          placeholderTextColor="red"
          value={seedSpacing}
          onChangeText={setSeedSpacing}
          keyboardType="numeric"
          editable={!inputsDisabled}
        />
        <TextInput
          style={styles.input}
          placeholder="Total Rows"
          placeholderTextColor="red"
          value={totalRows}
          onChangeText={setTotalRows}
          keyboardType="numeric"
          editable={!inputsDisabled}
        />
        <TextInput
          style={styles.input}
          placeholder="Sowing PWM (10-70)"
          placeholderTextColor="red" 
          value={sowingPwm}
          onChangeText={setSowingPwm}
          keyboardType="numeric"
          editable={!inputsDisabled}
        />

        <View style={styles.buttonRow}>
          <TouchableOpacity
            style={[styles.button, inputsDisabled ? styles.buttonDisabled : { backgroundColor: "green" }]}
            onPress={handleStart}
            disabled={loading || inputsDisabled}
          >
            {loading && mode === "starting" ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.buttonText}>Start</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.button, { backgroundColor: "red" }]}
            onPress={handleStop}
            disabled={loading || mode === "idle"}
          >
            {loading && mode === "stopping" ? (
              <ActivityIndicator color="white" />
            ) : (
              <Text style={styles.buttonText}>Stop</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Telemetry */}
        <View style={styles.telemetryBox}>
          <Text style={styles.telemetryTitle}>Telemetry</Text>
          <Text style={styles.telemetryText}>
            Heading: {telemetry ? telemetry.heading.toFixed(1) + "°" : "-"}
          </Text>
          <Text style={styles.telemetryText}>
            Current row: {telemetry ? telemetry.current_row : "-"} / {telemetry?.total_rows ?? "-"}
          </Text>
          <Text style={styles.telemetryText}>
            Seeds planted: {telemetry ? telemetry.seeds_planted : "-"}
          </Text>
          <Text style={styles.telemetryText}>
            Running: {telemetry ? (telemetry.running ? "Yes" : "No") : "-"}
          </Text>
          <Text style={styles.telemetryText}>
            Field Length: {telemetry?.field_length ?? fieldLength} m
          </Text>
          <Text style={styles.telemetryText}>
            Row Spacing: {telemetry?.row_spacing ?? rowSpacing} m
          </Text>
          <Text style={styles.telemetryText}>
            Seed Spacing: {telemetry?.seed_spacing ?? seedSpacing} m
          </Text>
        </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#fff" },
  container: { flex: 1, padding: 20, backgroundColor: "#fff" },
  header: { 
    flexDirection: "row", 
    alignItems: "center", 
    marginBottom: 20,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e5e5"
  },
  homeButton: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 8,
    marginRight: 15,
  },
  homeButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  title: { fontSize: 22, fontWeight: "bold", marginBottom: 15 },
  ipDisplayContainer: {
    backgroundColor: "#f0f9ff",
    borderRadius: 8,
    padding: 12,
    marginBottom: 15,
    borderLeftWidth: 4,
    borderLeftColor: "#007AFF",
  },
  ipDisplayLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 4,
  },
  ipDisplayValue: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#007AFF",
    marginBottom: 2,
  },
  ipDisplayNote: {
    fontSize: 12,
    color: "#6b7280",
    fontStyle: "italic",
  },
  sectionTitle: { fontSize: 18, fontWeight: "600", marginVertical: 10 },
  label: { fontSize: 14, marginBottom: 6 },
  inputContainer: {
    position: "relative",
    marginBottom: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ccc",
    borderRadius: 8,
    padding: 10,
    marginBottom: 10,
    color: "#000", // text color black
  },  
  inputFromGPS: {
    borderColor: "#ff9500",
    borderWidth: 2,
    backgroundColor: "#fff8f0",
  },
  gpsIndicator: {
    position: "absolute",
    right: 8,
    top: 8,
    backgroundColor: "#ff9500",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
  },
  gpsIndicatorText: {
    color: "white",
    fontSize: 10,
    fontWeight: "600",
  },
  buttonRow: { flexDirection: "row", justifyContent: "space-between" },
  button: {
    flex: 1,
    marginHorizontal: 5,
    padding: 15,
    borderRadius: 8,
    alignItems: "center",
    backgroundColor: "#333",
  },
  buttonDisabled: { backgroundColor: "#999" },
  buttonText: { color: "#fff", fontWeight: "bold" },
  telemetryBox: {
    marginTop: 20,
    padding: 15,
    borderRadius: 8,
    backgroundColor: "#f5f5f5",
  },
  telemetryTitle: { fontSize: 18, fontWeight: "bold", marginBottom: 8 },
  telemetryText: { fontSize: 16, marginVertical: 2 },
});
