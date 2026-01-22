import React, { useState, useEffect } from "react";
import { View, Text, Button, StyleSheet, Alert, ActivityIndicator, TouchableOpacity } from "react-native";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import AsyncStorage from "@react-native-async-storage/async-storage";

interface Coordinate {
  lat: number;
  lon: number;
  timestamp: number;
}

export default function GpsRecorder() {
  const router = useRouter();
  const [pointA, setPointA] = useState<Coordinate | null>(null);
  const [pointB, setPointB] = useState<Coordinate | null>(null);
  const [currentLocation, setCurrentLocation] = useState<{ lat: number; lon: number } | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [distance, setDistance] = useState<number | null>(null);

  useEffect(() => {
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        Alert.alert("Permission denied", "GPS access is required.");
        return;
      }
      // Get initial location
      try {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        setCurrentLocation({
          lat: parseFloat(pos.coords.latitude.toFixed(6)),
          lon: parseFloat(pos.coords.longitude.toFixed(6))
        });
      } catch (err) {
        console.warn("Could not get initial location", err);
      }
    })();
  }, []);

  // Calculate distance between two points using Haversine formula
  const calculateDistance = (point1: Coordinate, point2: Coordinate): number => {
    const R = 6371000; // Earth's radius in meters
    const lat1Rad = (point1.lat * Math.PI) / 180;
    const lat2Rad = (point2.lat * Math.PI) / 180;
    const deltaLatRad = ((point2.lat - point1.lat) * Math.PI) / 180;
    const deltaLonRad = ((point2.lon - point1.lon) * Math.PI) / 180;

    const a = Math.sin(deltaLatRad / 2) * Math.sin(deltaLatRad / 2) +
              Math.cos(lat1Rad) * Math.cos(lat2Rad) *
              Math.sin(deltaLonRad / 2) * Math.sin(deltaLonRad / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Distance in meters
  };

  // Update distance when both points are set
  useEffect(() => {
    if (pointA && pointB) {
      const dist = calculateDistance(pointA, pointB);
      setDistance(dist);
    } else {
      setDistance(null);
    }
  }, [pointA, pointB]);

  const recordPointA = async () => {
    setLoading(true);
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      const coordinate: Coordinate = {
        lat: parseFloat(pos.coords.latitude.toFixed(6)),
        lon: parseFloat(pos.coords.longitude.toFixed(6)),
        timestamp: Date.now()
      };
      setPointA(coordinate);
      setCurrentLocation({ lat: coordinate.lat, lon: coordinate.lon });
      Alert.alert("✅ Point A Recorded", `Lat: ${coordinate.lat}\nLon: ${coordinate.lon}`);
    } catch (err: any) {
      Alert.alert("❌ Error", err.message || "Could not get GPS location.");
    } finally {
      setLoading(false);
    }
  };

  const recordPointB = async () => {
    setLoading(true);
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
      const coordinate: Coordinate = {
        lat: parseFloat(pos.coords.latitude.toFixed(6)),
        lon: parseFloat(pos.coords.longitude.toFixed(6)),
        timestamp: Date.now()
      };
      setPointB(coordinate);
      setCurrentLocation({ lat: coordinate.lat, lon: coordinate.lon });
      Alert.alert("✅ Point B Recorded", `Lat: ${coordinate.lat}\nLon: ${coordinate.lon}`);
    } catch (err: any) {
      Alert.alert("❌ Error", err.message || "Could not get GPS location.");
    } finally {
      setLoading(false);
    }
  };

  const resetPoints = () => {
    setPointA(null);
    setPointB(null);
    setDistance(null);
    Alert.alert("🔄 Reset Complete", "All points cleared.");
  };

  const saveAsFieldLength = async () => {
    if (distance === null) {
      Alert.alert("No Distance", "Please measure a distance first.");
      return;
    }

    try {
      await AsyncStorage.setItem("autonomousFieldLength", distance.toString());
      Alert.alert(
        "✅ Field Length Saved", 
        `Distance of ${distance.toFixed(2)}m has been saved as field length for autonomous mode.`,
        [
          { text: "OK" },
          { 
            text: "Go to Autonomous", 
            onPress: () => router.push("/AutonomousScreen")
          }
        ]
      );
    } catch (err) {
      Alert.alert("Error", "Failed to save field length.");
      console.warn("Failed to save field length:", err);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header with Back Button */}
      <View style={styles.header}>
        <TouchableOpacity 
          style={styles.backButton}
          onPress={() => router.push('/(tabs)')}
        >
          <Text style={styles.backButtonText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.title}>Measure Distance</Text>
      </View>

      {/* Current Location Display */}
      <View style={styles.locationCard}>
        <Text style={styles.locationLabel}>📍 Current Location</Text>
        <Text style={styles.locationText}>
          {currentLocation ? `${currentLocation.lat}, ${currentLocation.lon}` : "Getting location..."}
        </Text>
      </View>

      {/* Point A */}
      <View style={styles.pointCard}>
        <Text style={styles.pointLabel}>📍 Point A</Text>
        {pointA ? (
          <Text style={styles.pointText}>
            {pointA.lat}, {pointA.lon}
          </Text>
        ) : (
          <Text style={styles.noPointText}>Not recorded</Text>
        )}
        <TouchableOpacity 
          style={[styles.button, pointA && styles.buttonRecorded]}
          onPress={recordPointA}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {pointA ? "✅ Point A Recorded" : "Record Point A"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Point B */}
      <View style={styles.pointCard}>
        <Text style={styles.pointLabel}>📍 Point B</Text>
        {pointB ? (
          <Text style={styles.pointText}>
            {pointB.lat}, {pointB.lon}
          </Text>
        ) : (
          <Text style={styles.noPointText}>Not recorded</Text>
        )}
        <TouchableOpacity 
          style={[styles.button, pointB && styles.buttonRecorded]}
          onPress={recordPointB}
          disabled={loading}
        >
          <Text style={styles.buttonText}>
            {pointB ? "✅ Point B Recorded" : "Record Point B"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Distance Display */}
      {distance !== null && (
        <View style={styles.distanceCard}>
          <Text style={styles.distanceLabel}>📏 Distance</Text>
          <Text style={styles.distanceValue}>
            {distance.toFixed(2)} meters
          </Text>
          <Text style={styles.distanceValueFeet}>
            ({(distance * 3.28084).toFixed(2)} feet)
          </Text>
          
          {/* Save as Field Length Button */}
          <TouchableOpacity 
            style={styles.saveFieldLengthButton}
            onPress={saveAsFieldLength}
            disabled={loading}
          >
            <Text style={styles.saveFieldLengthText}>
              🚜 Use as Field Length
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Reset Button */}
      <TouchableOpacity 
        style={styles.resetButton}
        onPress={resetPoints}
        disabled={loading || (!pointA && !pointB)}
      >
        <Text style={styles.resetButtonText}>🔄 Reset Points</Text>
      </TouchableOpacity>

      {loading && <ActivityIndicator style={{ marginTop: 12 }} size="large" color="#007AFF" />}

      <Text style={styles.noteText}>
        📝 Record two GPS points to measure the distance between them. GPS accuracy is typically within 3-5 meters.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { 
    flex: 1, 
    backgroundColor: "#f8f9fa", 
    padding: 20 
  },
  header: { 
    flexDirection: "row", 
    alignItems: "center", 
    marginBottom: 20,
    marginTop: 40,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#e5e5e5"
  },
  backButton: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: 8,
    marginRight: 15,
  },
  backButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  title: { 
    fontSize: 24, 
    fontWeight: "bold", 
    color: "#333",
    flex: 1
  },
  locationCard: {
    backgroundColor: "#e3f2fd",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    width: "100%",
    borderLeftWidth: 4,
    borderLeftColor: "#2196f3",
  },
  locationLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#1976d2",
    marginBottom: 4,
  },
  locationText: {
    fontSize: 16,
    color: "#333",
    fontFamily: "monospace",
  },
  pointCard: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    width: "100%",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  pointLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#333",
    marginBottom: 8,
  },
  pointText: {
    fontSize: 14,
    color: "#666",
    fontFamily: "monospace",
    marginBottom: 12,
  },
  noPointText: {
    fontSize: 14,
    color: "#999",
    fontStyle: "italic",
    marginBottom: 12,
  },
  button: {
    backgroundColor: "#007AFF",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
  },
  buttonRecorded: {
    backgroundColor: "#34c759",
  },
  buttonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
  distanceCard: {
    backgroundColor: "#f0fff4",
    borderRadius: 12,
    padding: 20,
    marginBottom: 16,
    width: "100%",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "#34c759",
  },
  distanceLabel: {
    fontSize: 16,
    fontWeight: "600",
    color: "#22c55e",
    marginBottom: 8,
  },
  distanceValue: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#16a34a",
    marginBottom: 4,
  },
  distanceValueFeet: {
    fontSize: 16,
    color: "#666",
  },
  saveFieldLengthButton: {
    backgroundColor: "#ff9500",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 16,
    width: "100%",
  },
  saveFieldLengthText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
  resetButton: {
    backgroundColor: "#ff3b30",
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    width: "100%",
    marginBottom: 16,
  },
  resetButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "600",
  },
  noteText: {
    fontSize: 12,
    color: "#666",
    textAlign: "center",
    lineHeight: 18,
    marginTop: 16,
  },
});
