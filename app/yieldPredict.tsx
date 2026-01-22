import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, ActivityIndicator, ScrollView, Button } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useRouter } from "expo-router";

const FORECAST_API = "https://api.openweathermap.org/data/2.5/forecast";
const API_KEY = "486681a39aaa8f03dcec0ade8763bead";
const ML_API = "https://kashyap-prediction.onrender.com/predict";
const SAMPLE_SOIL_MOISTURE = 25;

export default function YieldPredict() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [yieldPrediction, setYieldPrediction] = useState<number | null>(null);
  const [depthPrediction, setDepthPrediction] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchPrediction = async () => {
      try {
        const saved = await AsyncStorage.getItem("setupData");
        if (!saved) throw new Error("Setup not found");
        const setupData = JSON.parse(saved);

        const soilMoisture = SAMPLE_SOIL_MOISTURE;

        const { lat, lon } = setupData.Location || {};
        let avgTemp = 25;
        let avgRainfall = 0;

        if (lat && lon) {
          try {
            const forecastRes = await fetch(
              `${FORECAST_API}?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`
            );
            const forecastJson = await forecastRes.json();

            let totalRain = 0;
            let totalTemp = 0;
            let count = 0;
            forecastJson.list?.forEach((f: any) => {
              totalTemp += f.main.temp;
              totalRain += f.rain?.["3h"] || 0;
              count++;
            });

            if (count > 0) {
              avgTemp = totalTemp / count;
              avgRainfall = totalRain;
            }
          } catch (weatherErr) {
            console.warn("Failed to fetch weather, using defaults", weatherErr);
          }
        }

        const payload = {
          Soil_Type: setupData.Soil_Type,
          Crop_Type: setupData.Crop_Type,
          Soil_Moisture_at_Planting: soilMoisture,
          Average_Planting_Depth_in_cm: setupData.Average_Planting_Depth_in_cm,
          Average_Plant_Spacing_in_cm: setupData.Average_Plant_Spacing_in_cm,
          Average_Rainfall_during_Crop_Cycle: avgRainfall,
          Average_Temperature_during_Crop_Cycle: avgTemp,
        };

        console.log("Sending payload:", payload);

        const mlRes = await fetch(ML_API, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });

        if (!mlRes.ok) {
          const txt = await mlRes.text().catch(() => "");
          throw new Error(`Prediction API failed: ${mlRes.status} ${txt}`);
        }

        const mlData = await mlRes.json();
        console.log("ML API response:", mlData);

        const yieldVal = typeof mlData.result?.yield === "number" ? mlData.result.yield : (mlData.result?.yield ? Number(mlData.result.yield) : null);
        const depthVal = typeof mlData.result?.depth === "number" ? mlData.result.depth : (mlData.result?.depth ? Number(mlData.result.depth) : null);

        setYieldPrediction(yieldVal);
        setDepthPrediction(depthVal);

        // Save predictions to AsyncStorage (await to ensure write completes)
        if (yieldVal !== null && !isNaN(yieldVal)) {
          await AsyncStorage.setItem("yieldPrediction", String(yieldVal));
          console.log("Saved yieldPrediction:", yieldVal);
        }
        if (depthVal !== null && !isNaN(depthVal)) {
          await AsyncStorage.setItem("depthPrediction", String(depthVal));
          console.log("Saved depthPrediction:", depthVal);
        }
      } catch (err: any) {
        console.error("fetchPrediction error:", err);
        setError(err.message || String(err));
      } finally {
        setLoading(false);
      }
    };

    fetchPrediction();
  }, []);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="green" />
        <Text>Fetching prediction...</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={{ color: "red" }}>⚠️ Error: {error}</Text>
      </View>
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.center}>
      <Text style={styles.title}>🌱 Yield Prediction</Text>

      <Text style={styles.label}>Predicted Yield:</Text>
      <Text style={styles.prediction}>
        {yieldPrediction !== null ? yieldPrediction.toFixed(2) : "--"} kg/hectare
      </Text>

      <Text style={styles.label}>Predicted Planting Depth:</Text>
      <Text style={styles.prediction}>
        {depthPrediction !== null ? depthPrediction.toFixed(2) : "--"} cm
      </Text>

      <View style={{ marginTop: 20, width: "60%" }}>
        <Button title="Go to Home" onPress={() => router.push("/")} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  title: { fontSize: 24, fontWeight: "bold", marginBottom: 20 },
  label: { fontSize: 18, fontWeight: "500", marginTop: 10 },
  prediction: { fontSize: 20, color: "green", fontWeight: "600" },
});
