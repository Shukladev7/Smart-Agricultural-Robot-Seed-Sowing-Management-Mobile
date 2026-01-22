import { Modal } from 'react-native';
import { useRouter as useFieldRouter } from 'expo-router';
import { Text } from '@react-navigation/elements';
import { TouchableOpacity, View, StyleSheet } from 'react-native';
import { useState } from 'react';
import { Link } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import MapView, { Marker } from 'react-native-maps';

const StatCardSmall = ({ title, value }: { title: string, value: string }) => (
  <View style={fieldViewStyles.statCard}>
    <Text style={fieldViewStyles.statTitle}>{title}</Text>
    <View style={fieldViewStyles.statBarBg}>
      <View style={[fieldViewStyles.statBarFg, { width: value }]} />
    </View>
  </View>
);

export default function FieldViewScreen() {
  const router = useFieldRouter();
  const [modalVisible, setModalVisible] = useState(false);
  const [bannerVisible, setBannerVisible] = useState(false);

  const stats = [
    { title: 'बैटरी स्थिति', value: '70%' },
    { title: 'कार्य प्रगति', value: '40%' },
    { title: 'बीज शेष', value: '80%' },
  ];

  // sample robot location (NIT Bhopal area)
  const robotLocation = {
    latitude: 13.051778508101378,
    longitude: 77.54000010628341,
  };

  const handleStop = () => {
    setModalVisible(false);
    setBannerVisible(true);
    setTimeout(() => {
      setBannerVisible(false);
      router.back();
    }, 2000);
  };

  return (
    <View style={{ flex: 1 }}>
      {bannerVisible && (
        <View style={fieldViewStyles.banner}>
          <Text style={fieldViewStyles.bannerText}>✅ क्रिया सफलतापूर्वक रोकी गई!</Text>
        </View>
      )}

      {/* Replaced Image with Map */}
      
<MapView
  style={fieldViewStyles.map}
  mapType="satellite"   // 👈 this makes it satellite view
  initialRegion={{
    latitude: robotLocation.latitude,
    longitude: robotLocation.longitude,
    latitudeDelta: 0.002,
    longitudeDelta: 0.002,
  }}
>
  <Marker
    coordinate={robotLocation}
    title="🤖 Robot"
    description="Seed Sowing Robot"
  />
</MapView>


      <TouchableOpacity onPress={() => router.back()} style={fieldViewStyles.backButton}>
        <Ionicons name="arrow-back" size={24} color="white" />
      </TouchableOpacity>

      <View style={fieldViewStyles.statsContainer}>
        {stats.map((item, index) => (
          <StatCardSmall key={index} title={item.title} value={item.value} />
        ))}
      </View>

      <View style={fieldViewStyles.bottomActions}>
        <Link href="/fieldControl" asChild>
          <TouchableOpacity style={fieldViewStyles.manualButton}>
            <Text style={fieldViewStyles.buttonText}>मैनुअल नियंत्रण</Text>
          </TouchableOpacity>
        </Link>
        <TouchableOpacity style={fieldViewStyles.stopButton} onPress={() => setModalVisible(true)}>
          <Text style={fieldViewStyles.buttonText}>रोकें</Text>
        </TouchableOpacity>
        <View style={fieldViewStyles.speedo}>
          <Text>7 किमी/घंटा</Text>
        </View>
      </View>

      <Modal
        transparent={true}
        visible={modalVisible}
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={fieldViewStyles.modalOverlay}>
          <View style={fieldViewStyles.modalContent}>
            <Text style={fieldViewStyles.modalText}>क्या आप वाकई में रोकना चाहते हैं?</Text>
            <View style={fieldViewStyles.modalActions}>
              <TouchableOpacity style={fieldViewStyles.modalCancel} onPress={() => setModalVisible(false)}>
                <Text>रद्द करें</Text>
              </TouchableOpacity>
              <TouchableOpacity style={fieldViewStyles.modalConfirm} onPress={handleStop}>
                <Text style={fieldViewStyles.buttonText}>पुष्टि करें</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const fieldViewStyles = StyleSheet.create({
  banner: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: '#16a34a', padding: 12, alignItems: 'center', zIndex: 50, paddingTop: 40 },
  bannerText: { color: 'white' },
  map: { width: '100%', height: '100%' },
  backButton: { position: 'absolute', top: 50, left: 16, backgroundColor: 'rgba(0,0,0,0.5)', padding: 8, borderRadius: 20 },
  statsContainer: { position: 'absolute', top: 50, right: 16, gap: 8 },
  statCard: { backgroundColor: 'white', padding: 8, borderRadius: 8, width: 150, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 3, elevation: 5 },
  statTitle: { fontSize: 12, color: '#374151' },
  statBarBg: { height: 8, backgroundColor: '#e5e7eb', borderRadius: 4, marginTop: 4 },
  statBarFg: { height: 8, backgroundColor: '#22c55e', borderRadius: 4 },
  bottomActions: { position: 'absolute', bottom: 30, width: '100%', flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 16, paddingHorizontal: 16 },
  manualButton: { backgroundColor: '#f97316', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12 },
  stopButton: { backgroundColor: '#dc2626', paddingHorizontal: 16, paddingVertical: 12, borderRadius: 12 },
  buttonText: { color: 'white' },
  speedo: { backgroundColor: 'white', paddingHorizontal: 12, paddingVertical: 12, borderRadius: 20, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 3, elevation: 5 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center' },
  modalContent: { backgroundColor: 'white', borderRadius: 12, padding: 24, width: '80%', alignItems: 'center', gap: 16 },
  modalText: { fontSize: 16, fontWeight: '500' },
  modalActions: { flexDirection: 'row', gap: 16 },
  modalCancel: { backgroundColor: '#e5e7eb', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 6 },
  modalConfirm: { backgroundColor: '#dc2626', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 6 },
});
