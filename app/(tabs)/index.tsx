import React, { useEffect, useState, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
} from "react-native";
import { Link } from "expo-router";
import MapView, { Marker } from "react-native-maps";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
// Removed AutonomousToggleButton import as we now have a separate screen
import { useTranslation } from 'react-i18next';
import i18n from '../i18n';
import { getRpiIpAddress, saveRpiIpAddress } from '../utils/ipStorage';

const API_KEY = "486681a39aaa8f03dcec0ade8763bead";
const DEFAULT_CITY = "Bhopal";
// Use current app language for API localization
const getApiLang = () => {
  const lang = i18n.language || 'en';
  // OpenWeather supports these ISO codes directly
  return ['en','hi','ta','te','kn','ml'].includes(lang) ? lang : 'en';
};

// robot location marker
const robotLocation = {
  latitude: 13.051778508101378,
  longitude: 77.54000010628341,
};

const StatCard = ({ title, value, progress }: { title: string; value: string; progress?: number }) => (
  <View style={styles.statCard}>
    <Text style={styles.statCardTitle}>{title}</Text>
    <Text style={styles.statCardValue}>{value}</Text>
    {progress !== undefined && (
      <View style={styles.progressBarBackground}>
        <View style={[styles.progressBarForeground, { width: `${progress}%` }]} />
      </View>
    )}
  </View>
);

export default function HomeScreen() {
  const { t } = useTranslation();
  const [weather, setWeather] = useState<any>(null);
  const [forecast, setForecast] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [yieldValue, setYieldValue] = useState<string>("--");
  const [city, setCity] = useState<string>(DEFAULT_CITY);
  const [setupLocation, setSetupLocation] = useState<{ lat?: number; lon?: number } | null>(null);
  const [rpiIpAddress, setRpiIpAddress] = useState<string>("10.8.7.243");

  useEffect(() => {
    loadSetupData();
    loadRpiIpAddress();
  }, []);

  // Refetch weather when language changes
  useEffect(() => {
    if (setupLocation) {
      fetchWeather(setupLocation.lat, setupLocation.lon);
    } else {
      fetchWeather();
    }
  }, [i18n.language]);

  useFocusEffect(
    useCallback(() => {
      loadYieldPrediction();
    }, [])
  );

  const loadSetupData = async () => {
    setLoading(true);
    try {
      const raw = await AsyncStorage.getItem("setupData");
      if (!raw) {
        setCity(DEFAULT_CITY);
        setSetupLocation(null);
        await fetchWeather();
        await loadYieldPrediction();
        return;
      }

      const setup = JSON.parse(raw);
      if (setup.Location && typeof setup.Location.lat === "number" && typeof setup.Location.lon === "number") {
        setSetupLocation({ lat: setup.Location.lat, lon: setup.Location.lon });
        try {
          setCity("Fetching...");
          const geoRes = await fetch(
            `https://api.openweathermap.org/geo/1.0/reverse?lat=${setup.Location.lat}&lon=${setup.Location.lon}&limit=1&appid=${API_KEY}`
          );
          const geoJson = await geoRes.json();
          if (Array.isArray(geoJson) && geoJson.length > 0 && geoJson[0].name) {
            setCity(geoJson[0].name);
          } else {
            setCity(DEFAULT_CITY);
          }
        } catch (e) {
          console.warn("Reverse geocode failed", e);
          setCity(DEFAULT_CITY);
        }

        await fetchWeather(setup.Location.lat, setup.Location.lon);
      } else {
        setCity(DEFAULT_CITY);
        await fetchWeather();
      }

      await loadYieldPrediction();
    } catch (err) {
      console.warn("loadSetupData error", err);
      setCity(DEFAULT_CITY);
      await fetchWeather();
      await loadYieldPrediction();
    } finally {
      setLoading(false);
    }
  };

  const loadYieldPrediction = async () => {
    try {
      const savedYield = await AsyncStorage.getItem("yieldPrediction");
      if (savedYield && !isNaN(Number(savedYield))) {
        setYieldValue(Number(savedYield).toFixed(2) + " Kgs");
      } else {
        setYieldValue("--");
      }
    } catch (err) {
      console.warn("Failed to load yieldPrediction", err);
      setYieldValue("--");
    }
  };

  const loadRpiIpAddress = async () => {
    try {
      const ip = await getRpiIpAddress();
      setRpiIpAddress(ip);
    } catch (err) {
      console.warn("Failed to load RPI IP address", err);
    }
  };

  const handleSaveRpiIpAddress = async (ip: string) => {
    try {
      await saveRpiIpAddress(ip);
      setRpiIpAddress(ip);
    } catch (err) {
      console.warn("Failed to save RPI IP address", err);
    }
  };

  const fetchWeather = async (lat?: number, lon?: number) => {
    try {
      const apiLang = getApiLang();
      let currentRes, forecastRes;
      if (typeof lat === "number" && typeof lon === "number") {
        currentRes = await fetch(
          `https://api.openweathermap.org/data/2.5/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric&lang=${apiLang}`
        );
        forecastRes = await fetch(
          `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric&lang=${apiLang}`
        );
      } else {
        currentRes = await fetch(
          `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(DEFAULT_CITY)}&appid=${API_KEY}&units=metric&lang=${apiLang}`
        );
        forecastRes = await fetch(
          `https://api.openweathermap.org/data/2.5/forecast?q=${encodeURIComponent(DEFAULT_CITY)}&appid=${API_KEY}&units=metric&lang=${apiLang}`
        );
      }

      const currentJson = await currentRes.json();
      const forecastJson = await forecastRes.json();

      if (currentJson?.main && forecastJson?.list) {
        setWeather({
          temp: `${Math.round(currentJson.main.temp)}°C`,
          feelsLike: `${Math.round(currentJson.main.feels_like)}°C`,
          humidity: `${currentJson.main.humidity}%`,
          wind: `${Math.round(currentJson.wind?.speed ?? 0)} m/s`,
          sunrise: new Date((currentJson.sys?.sunrise ?? 0) * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
          sunset: new Date((currentJson.sys?.sunset ?? 0) * 1000).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }),
        });

        const daily = forecastJson.list
          .filter((_: any, idx: number) => idx % 8 === 0)
          .slice(0, 5)
          .map((item: any) => ({
            day: new Date(item.dt_txt).toLocaleDateString(undefined, {
              weekday: "long",
              day: "numeric",
              month: "long",
            }),
            icon: getWeatherIcon(item.weather[0].main),
            temp: `${Math.round(item.main.temp)}°C`,
            condition: item.weather[0].description,
          }));

        setForecast(daily);
      } else {
        console.warn("Unexpected weather response", currentJson, forecastJson);
      }
    } catch (err) {
      console.warn("fetchWeather error", err);
    }
  };

  const getWeatherIcon = (condition: string) => {
    switch (condition) {
      case "Clear":
        return "☀️";
      case "Clouds":
        return "☁️";
      case "Rain":
        return "🌧️";
      case "Snow":
        return "❄️";
      case "Thunderstorm":
        return "⛈️";
      default:
        return "⛅";
    }
  };

  const renderHeader = () => (
    <>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.logo}>
            {t('setup.title')}
          </Text>
          <Text style={styles.location}>📍 {city}</Text>
        </View>

        {loading ? <ActivityIndicator size="small" color="#166534" /> : <Text style={styles.weather}>{weather?.icon} {weather?.temp}</Text>}
      </View>

      {/* RPI IP Address Input */}
      <View style={styles.ipInputContainer}>
        <Text style={styles.ipLabel}>🤖 Raspberry Pi IP Address</Text>
        <TextInput
          style={styles.ipInput}
          placeholder="e.g. 192.168.1.100"
          value={rpiIpAddress}
          onChangeText={handleSaveRpiIpAddress}
          keyboardType="numeric"
          autoCapitalize="none"
        />
      </View>

      {/* Mini Map (links to field view) */}
      <Link href="/fieldView" asChild>
        <TouchableOpacity>
          <MapView
            style={styles.miniMap}
            mapType="satellite"
            initialRegion={{
              latitude: robotLocation.latitude,
              longitude: robotLocation.longitude,
              latitudeDelta: 0.002,
              longitudeDelta: 0.002,
            }}
          >
            <Marker coordinate={robotLocation} title="🤖 Robot" />
          </MapView>
        </TouchableOpacity>
      </Link>

      <Link href="/GpsRecorder" asChild>
        <TouchableOpacity style={styles.markButton}>
          <Text style={styles.autonomousButtonText}>{t('home.mark_coordinates')}</Text>
        </TouchableOpacity>
      </Link>


      {/* Autonomous Control Button */}
      <Link href="/AutonomousScreen" asChild>
        <TouchableOpacity style={styles.autonomousButton}>
          <Text style={styles.autonomousButtonText}>🤖 Autonomous Control</Text>
        </TouchableOpacity>
      </Link>

      {/* Stats */}
      <View style={styles.statsContainer}>
        <View style={styles.statsRow}>
          <StatCard title={t('home.work_progress')} value="70%" progress={70} />
          <StatCard title={t('home.battery_status')} value="40%" progress={40} />
        </View>

        <View style={styles.statsRow}>
          <StatCard title={t('home.estimated_yield')} value={yieldValue} />
          <StatCard title={t('home.seed_remaining')} value="80%" progress={80} />
        </View>
      </View>

      {/* Current Weather Card */}
      {!loading && weather && (
        <View style={styles.currentWeatherCard}>
          <Text style={styles.sectionTitle}>{t('home.current_weather')}</Text>

          <View style={styles.currentWeatherHeader}>
            <View style={styles.currentWeatherMain}>
              <Text style={styles.currentWeatherTemp}>
                {weather.icon} {weather.temp}
              </Text>
              <Text style={styles.currentWeatherCondition}>{weather.condition}</Text>
            </View>
          </View>

          <View style={styles.weatherDetailsContainer}>
            <View style={styles.weatherDetailsRow}>
              <View style={styles.weatherDetailItem}>
                <Text style={styles.weatherDetailLabel}>{t('home.feels_like')}</Text>
                <Text style={styles.weatherDetailValue}>{weather.feelsLike}</Text>
              </View>
              <View style={styles.weatherDetailItem}>
                <Text style={styles.weatherDetailLabel}>{t('home.humidity')}</Text>
                <Text style={styles.weatherDetailValue}>{weather.humidity}</Text>
              </View>
            </View>

            <View style={styles.weatherDetailsRow}>
              <View style={styles.weatherDetailItem}>
                <Text style={styles.weatherDetailLabel}>{t('home.wind')}</Text>
                <Text style={styles.weatherDetailValue}>{weather.wind}</Text>
              </View>
              <View style={styles.weatherDetailItem}>
                <Text style={styles.weatherDetailLabel}>{t('home.visibility')}</Text>
                <Text style={styles.weatherDetailValue}>10 km</Text>
              </View>
            </View>

            <View style={styles.weatherDetailsRow}>
              <View style={styles.weatherDetailItem}>
                <Text style={styles.weatherDetailLabel}>{t('home.sunrise')}</Text>
                <Text style={styles.weatherDetailValue}>{weather.sunrise}</Text>
              </View>
              <View style={styles.weatherDetailItem}>
                <Text style={styles.weatherDetailLabel}>{t('home.sunset')}</Text>
                <Text style={styles.weatherDetailValue}>{weather.sunset}</Text>
              </View>
            </View>
          </View>
        </View>
      )}

      {/* Forecast */}
      <View style={styles.weatherCard}>
        <Text style={styles.sectionTitle}>{t('home.weather_forecast')}</Text>
        <View style={styles.forecastContainer}>
          {forecast.map((item, i) => (
            <View key={i} style={[styles.forecastItem, i === forecast.length - 1 && styles.forecastItemLast]}>
              <View style={styles.forecastLeft}>
                <Text style={styles.forecastIcon}>{item.icon}</Text>
                <Text style={styles.forecastTemp}>{item.temp}</Text>
              </View>
              <View style={styles.forecastRight}>
                <Text style={styles.forecastCondition}>{item.condition}</Text>
                <Text style={styles.weatherDay}>{item.day}</Text>
              </View>
            </View>
          ))}
        </View>
      </View>
    </>
  );

  return (
    <SafeAreaView style={styles.safeArea}>
      <FlatList
        style={styles.container}
        data={[]}
        renderItem={null as any}
        keyExtractor={(_, index) => index.toString()}
        ListHeaderComponent={renderHeader}
        showsVerticalScrollIndicator={false}
      />
      
      {/* Floating Chatbot Button */}
      <Link href="/ChatBotScreen" asChild>
        <TouchableOpacity style={styles.floatingChatButton}>
          <Text style={styles.floatingChatIcon}>🤖</Text>
        </TouchableOpacity>
      </Link>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: "#f3f4f6" },
  container: { flex: 1, paddingHorizontal: 16 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 16, marginBottom: 20, paddingHorizontal: 4 },
  headerLeft: { alignItems: "flex-start" },
  logo: { fontSize: 28, fontWeight: "700", color: "#166534" },
  location: { fontSize: 12, color: "#6b7280", fontWeight: "500", marginTop: 2 },
  weather: { fontSize: 16, fontWeight: "500", color: "#1f2937" },

  // RPI IP Input
  ipInputContainer: {
    backgroundColor: "white",
    borderRadius: 12,
    padding: 16,
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  ipLabel: {
    fontSize: 14,
    fontWeight: "600",
    color: "#374151",
    marginBottom: 8,
  },
  ipInput: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    padding: 12,
    fontSize: 16,
    backgroundColor: "#f9fafb",
  },

  // Autonomous control button
  autonomousButton: {
    backgroundColor: "#166534",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  markButton: {
    backgroundColor: "#000000",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 20,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  autonomousButtonText: {
    color: "white",
    fontSize: 16,
    fontWeight: "700",
  },

  // Stats
  statsContainer: { marginBottom: 20 },
  statsRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 12 },
  statCard: { backgroundColor: "white", borderRadius: 16, padding: 16, width: "48%", shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3, alignItems: "flex-start" },
  statCardTitle: { color: "#6b7280", fontSize: 12, fontWeight: "500", marginBottom: 4 },
  statCardValue: { fontSize: 20, fontWeight: "700", color: "#1f2937", marginBottom: 12 },
  progressBarBackground: { height: 6, backgroundColor: "#e5e7eb", borderRadius: 3, width: "100%" },
  progressBarForeground: { backgroundColor: "#22c55e", height: 6, borderRadius: 3 },

  // Current weather
  currentWeatherCard: { backgroundColor: "white", borderRadius: 16, padding: 20, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3, marginBottom: 20 },
  sectionTitle: { fontSize: 18, fontWeight: "700", color: "#1f2937", marginBottom: 16, textAlign: "center" },
  currentWeatherHeader: { alignItems: "center", marginBottom: 20 },
  currentWeatherMain: { alignItems: "center" },
  currentWeatherTemp: { fontSize: 24, fontWeight: "700", color: "#1f2937", marginBottom: 4 },
  currentWeatherCondition: { fontSize: 16, color: "#6b7280", fontWeight: "500" },
  weatherDetailsContainer: { gap: 12 },
  weatherDetailsRow: { flexDirection: "row", justifyContent: "space-between" },
  weatherDetailItem: { flex: 1, alignItems: "center", paddingHorizontal: 8 },
  weatherDetailLabel: { fontSize: 12, color: "#6b7280", fontWeight: "500", marginBottom: 4 },
  weatherDetailValue: { fontSize: 16, fontWeight: "600", color: "#1f2937" },

  // Forecast
  weatherCard: { backgroundColor: "white", borderRadius: 16, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 4, elevation: 3, padding: 20, marginBottom: 20 },
  forecastContainer: { gap: 0 },
  forecastItem: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  forecastItemLast: { borderBottomWidth: 0 },
  forecastLeft: { flexDirection: "row", alignItems: "center", flex: 0.4 },
  forecastIcon: { fontSize: 24, marginRight: 12 },
  forecastTemp: { fontSize: 18, fontWeight: "600", color: "#1f2937" },
  forecastRight: { flex: 0.6, alignItems: "flex-end" },
  forecastCondition: { fontSize: 14, color: "#374151", fontWeight: "500", textAlign: "right" },
  weatherDay: { fontSize: 12, color: "#6b7280", marginTop: 2, textAlign: "right" },

  miniMap: { width: "100%", height: 200, marginBottom: 20, borderRadius: 15, overflow: "hidden" },
  
  // Floating chatbot button styles
  floatingChatButton: {
    position: "absolute",
    bottom: 30,
    right: 20,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#166534",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 8,
    zIndex: 1000,
  },
  floatingChatIcon: {
    fontSize: 28,
  },
});
