import { FlatList } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@react-navigation/elements';

import { View } from 'react-native';

import { StyleSheet } from 'react-native';

export default function NotificationsScreen() {
    const notifications = [
        { id: '1', text: '🌧️ 3 जून को भारी बारिश की संभावना — फसल सुरक्षा के उपाय करें।' },
        { id: '2', text: '🧪 नई उर्वरक योजना शुरू हुई ਹੈ, विवरण स्थानीय कार्यालय से प्राप्त करें।' },
        { id: '3', text: '🌿 मिट्टी परीक्षण शिविर 7 जून को आयोजित किया जाएगा।' },
    ];

    return (
        <SafeAreaView style={notificationStyles.safeArea}>
            <View style={notificationStyles.container}>
                <Text style={notificationStyles.header}>सूचनाएँ</Text>
                <FlatList
                    data={notifications}
                    keyExtractor={item => item.id}
                    renderItem={({ item }) => (
                        <View style={notificationStyles.card}>
                            <Text>{item.text}</Text>
                        </View>
                    )}
                    ItemSeparatorComponent={() => <View style={{ height: 16 }} />}
                />
            </View>
        </SafeAreaView>
    );
}

const notificationStyles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#fff' },
    container: { flex: 1, padding: 16, paddingTop: 24 },
    header: { fontSize: 24, fontWeight: 'bold', color: '#15803d', marginBottom: 16 },
    card: { backgroundColor: '#f9fafb', padding: 16, borderRadius: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.05, shadowRadius: 2, elevation: 1 },
});
