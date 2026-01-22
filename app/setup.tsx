import { useState, useEffect } from 'react';
import { View, Text, StyleSheet, SafeAreaView, Image, TouchableOpacity, ScrollView, Modal, FlatList, TextInput, Platform } from 'react-native';
import { useRouter as useSetupRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Feather } from '@expo/vector-icons';
import * as Location from "expo-location";
import { useAuth } from './_layout';
import { useTranslation } from 'react-i18next';
import i18n from './i18n';


// Canonical keys for soils and crops, labels come from i18n
const soilKeys = ['alluvial', 'sandy', 'clay', 'loamy', 'silt'] as const;
type SoilKey = typeof soilKeys[number];

const cropKeys = ['wheat', 'pea', 'gram', 'maize', 'soybean'] as const;
type CropKey = typeof cropKeys[number];

// Default parameters per crop
const cropParams: Record<CropKey, { depth: number; spacing: number }> = {
  wheat: { depth: 5, spacing: 20 },
  pea: { depth: 6, spacing: 10 },
  gram: { depth: 8, spacing: 15 },
  maize: { depth: 7, spacing: 25 },
  soybean: { depth: 4, spacing: 10 },
};

// Dropdown component
const CustomDropdown = ({ label, options, selected, onSelect, translateKeyPrefix }: { label: string; options: string[]; selected: string; onSelect: (value: string) => void; translateKeyPrefix?: string; }) => {
  const [modalVisible, setModalVisible] = useState(false);
  const { t } = useTranslation();

  const handleSelect = (item: string) => {
    onSelect(item);
    setModalVisible(false);
  };

  return (
    <View>
      <Text style={setupStyles.dropdownLabel}>{label}</Text>
      <TouchableOpacity style={setupStyles.pickerWrapper} onPress={() => setModalVisible(true)}>
        <Text style={setupStyles.pickerText}>
          {selected
            ? (translateKeyPrefix ? t(`${translateKeyPrefix}.${selected}`) : selected)
            : t('common.select')}
        </Text>
        <Feather name="chevron-down" size={20} color="#6b7280" />
      </TouchableOpacity>

      <Modal transparent={true} visible={modalVisible} animationType="fade" onRequestClose={() => setModalVisible(false)}>
        <TouchableOpacity style={setupStyles.modalOverlay} onPress={() => setModalVisible(false)}>
          <View style={setupStyles.modalContent}>
            <FlatList
              data={options}
              keyExtractor={(item: string) => item}
              renderItem={({ item }: { item: string }) => (
                <TouchableOpacity style={setupStyles.modalItem} onPress={() => handleSelect(item)}>
                  <Text style={setupStyles.modalItemText}>
                    {translateKeyPrefix ? t(`${translateKeyPrefix}.${item}`) : item}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
};

export default function SetupScreen() {
  const router = useSetupRouter();
  const { t } = useTranslation();
  const [soil, setSoil] = useState<SoilKey | ''>('');
  const [crop, setCrop] = useState<CropKey | ''>('');
  const [depth, setDepth] = useState('');
  const [spacing, setSpacing] = useState('');
  const [location, setLocation] = useState<{ lat: number, lon: number } | null>(null);
  const [showToast, setShowToast] = useState(false);
  const { setSetupComplete } = useAuth();
  
  const soils = soilKeys.map((k) => t(`setup.soil_types.${k}`));
  const crops = cropKeys.map((k) => t(`setup.crops.${k}`));

  // Set default values when crop changes
  useEffect(() => {
    if (crop) {
      const c = crop as CropKey;
      setDepth(cropParams[c].depth.toString());
      setSpacing(cropParams[c].spacing.toString());
    }
  }, [crop]);

  // Get user location
  useEffect(() => {
    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== "granted") {
        console.log("Location permission denied");
        return;
      }
      let loc = await Location.getCurrentPositionAsync({});
      setLocation({ lat: loc.coords.latitude, lon: loc.coords.longitude });
    })();
  }, []);

const handleSubmit = async () => {
  if (soil && crop) {
    try {
      const tEn = i18n.getFixedT('en');
      // Persist English names to keep downstream logic language-agnostic
      const soilEng = tEn(`setup.soil_types.${soil}`);
      const cropEng = tEn(`setup.crops.${crop}`);

      const data = {
        Soil_Type: soilEng,
        Crop_Type: cropEng,
        Average_Planting_Depth_in_cm: Number(depth),
        Average_Plant_Spacing_in_cm: Number(spacing),
        Location: location,
      };

      // Save setup in storage for later use
      await AsyncStorage.setItem("setupData", JSON.stringify(data));
      await AsyncStorage.setItem("setupComplete", "true");

      // mark as complete in context
      setSetupComplete(true);

      // Navigate to yield prediction screen directly
      router.push("/yieldPredict");

      console.log("Saved setup:", data);
    } catch (e) {
      console.error("Failed to save setup data", e);
    }
  }
};


  return (
    <SafeAreaView style={setupStyles.safeArea}>
      <ScrollView contentContainerStyle={setupStyles.scrollContainer}>
        {showToast && (<View style={setupStyles.toast}><Text style={setupStyles.toastText}>{t('setup.setup_success')}</Text></View>)}

        <View style={setupStyles.header}>
          <Image source={require('../assets/images/bg.jpeg')} style={setupStyles.headerImage} />
          <View style={setupStyles.headerOverlay}>
            <Text style={setupStyles.logo}>{t('setup.title')}</Text>
            <Text style={setupStyles.weather}>☀️ 20°C</Text>
            <Text style={setupStyles.welcomeText}>{t('setup.welcome_message')}</Text>
          </View>
        </View>

        <View style={setupStyles.formContainer}>
          {/* Soil selector */}
          <CustomDropdown
            label={t('setup.soil_type_label')}
            options={soilKeys as unknown as string[]}
            selected={soil}
            onSelect={(key) => setSoil(key as SoilKey)}
            translateKeyPrefix="setup.soil_types"
          />
          {/* Crop selector */}
          <CustomDropdown
            label={t('setup.crop_type_label')}
            options={cropKeys as unknown as string[]}
            selected={crop}
            onSelect={(key) => setCrop(key as CropKey)}
            translateKeyPrefix="setup.crops"
          />

          {/* Depth Input */}
          <Text style={setupStyles.dropdownLabel}>{t('setup.planting_depth_label')}</Text>
          <TextInput
            style={setupStyles.input}
            value={depth}
            keyboardType="numeric"
            onChangeText={setDepth}
          />

          {/* Spacing Input */}
          <Text style={setupStyles.dropdownLabel}>{t('setup.plant_spacing_label')}</Text>
          <TextInput
            style={setupStyles.input}
            value={spacing}
            keyboardType="numeric"
            onChangeText={setSpacing}
          />

          <TouchableOpacity onPress={handleSubmit} disabled={!soil || !crop} style={[setupStyles.button, (!soil || !crop) && setupStyles.buttonDisabled]}>
            <Text style={setupStyles.buttonText}>{t('common.confirm')}</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const setupStyles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#f3f4f6' },
  scrollContainer: { flexGrow: 1, paddingBottom: 40 },
  toast: { position: 'absolute', top: 50, alignSelf: 'center', backgroundColor: '#16a34a', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 8, zIndex: 1000 },
  toastText: { color: 'white' },
  header: { height: 384, width: '100%' },
  headerImage: { width: '100%', height: '100%', resizeMode: 'cover' },
  headerOverlay: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, padding: 16, justifyContent: 'space-between' },
  logo: { position: 'absolute', top: 16, left: 16, fontSize: 24, fontWeight: '600', color: '#14532d' },
  weather: { position: 'absolute', top: 16, right: 16, fontSize: 14, color: '#1f2937' },
  welcomeText: { position: 'absolute', bottom: 16, left: 16, fontSize: 30, fontWeight: 'bold', color: 'white' },
  formContainer: {
    padding: 16,
    backgroundColor: 'white',
    borderRadius: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 5,
    gap: 16,
    margin: 16,
    marginTop: -60,
  },
  dropdownLabel: { marginBottom: 4, fontSize: 14, fontWeight: '500', color: '#374151' },
  pickerWrapper: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    height: 50,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  pickerText: { fontSize: 16, color: '#1f2937' },
  input: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    height: 50,
    paddingHorizontal: 12,
    fontSize: 16,
    backgroundColor: '#fff',
  },
  button: { backgroundColor: '#16a34a', paddingVertical: 12, borderRadius: 8, alignItems: 'center' },
  buttonDisabled: { backgroundColor: '#9ca3af' },
  buttonText: { color: 'white', fontSize: 16, fontWeight: '600' },
  modalOverlay: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  modalContent: { backgroundColor: 'white', borderRadius: 8, width: '80%', maxHeight: '50%', shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.25, shadowRadius: 4, elevation: 5 },
  modalItem: { padding: 16, borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  modalItemText: { fontSize: 16 },
});
