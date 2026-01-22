import React, { createContext, useContext, useEffect, useState } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import DistanceListener from './DistanceListener';
import { getRpiIpAddress } from './utils/ipStorage';
import './global.css';
import './i18n';

const AuthContext = createContext<{
  isSetupComplete: boolean | null;
  setSetupComplete: (val: boolean) => void;
} | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

function InitialLayout() {
  const router = useRouter();
  const segments = useSegments();
  const [isSetupComplete, setSetupComplete] = useState<boolean | null>(null);
  const [rpiIpAddress, setRpiIpAddress] = useState<string>("10.8.7.243");

  // Check if setup is complete
  useEffect(() => {
    const checkSetup = async () => {
      try {
        const setupComplete = await AsyncStorage.getItem('setupComplete');
        setSetupComplete(setupComplete === 'true');
      } catch (e) {
        console.error("Failed to read setup status", e);
        setSetupComplete(false);
      }
    };
    checkSetup();
  }, []);

  // Load RPI IP address
  useEffect(() => {
    const loadRpiIp = async () => {
      try {
        const ip = await getRpiIpAddress();
        setRpiIpAddress(ip);
      } catch (e) {
        console.error("Failed to read RPI IP address", e);
      }
    };
    loadRpiIp();
  }, []);

  // Redirect logic
useEffect(() => {
  if (isSetupComplete === null) return;

  const inTabsGroup = segments[0] === '(tabs)';

  // Allow standalone screens
  const allowedStandaloneScreens = ['fieldView', 'fieldControl', 'yieldPredict', 'GpsRecorder', 'ChatBotScreen', 'AutonomousScreen'];
  const isAllowedStandaloneScreen = allowedStandaloneScreens.includes(segments[0]);

  // Delay redirect to ensure router has updated segments
  const redirectTimeout = setTimeout(() => {
    if (isSetupComplete && !inTabsGroup && !isAllowedStandaloneScreen) {
      router.replace('/(tabs)');
    } else if (!isSetupComplete && segments[0] !== 'setup') {
      router.replace('/setup');
    }
  }, 50); // 50ms is enough

  return () => clearTimeout(redirectTimeout);
}, [isSetupComplete, segments, router]);

  // Show loader while checking setup
  if (isSetupComplete === null) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#22c55e" />
      </View>
    );
  }

  return (
    <AuthContext.Provider value={{ isSetupComplete, setSetupComplete }}>
      <StatusBar backgroundColor="#FFC107" style="dark" />
      <DistanceListener piIpAddress={rpiIpAddress} />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="setup" />
        <Stack.Screen name="yieldPredict" />
        <Stack.Screen name="fieldView" />
        <Stack.Screen name="fieldControl" />
        <Stack.Screen name='GpsRecorder'/>
        <Stack.Screen name='ChatBotScreen' options={{ headerShown: true }} />
        <Stack.Screen name='AutonomousScreen' />
      </Stack>
    </AuthContext.Provider>
  );
}

export default InitialLayout;
