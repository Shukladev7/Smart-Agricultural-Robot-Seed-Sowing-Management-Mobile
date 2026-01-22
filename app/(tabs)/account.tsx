import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@react-navigation/elements';
import { View } from 'react-native';
import { StyleSheet } from 'react-native';
import { ScrollView } from 'react-native';

import { Linking, TouchableOpacity } from 'react-native';
import { useAuth } from '../_layout';
import { useRouter as useAccountRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import LanguageSelector from '../components/LanguageSelector';

const InfoRow = ({ label, value, link }: { label: string; value: string; link?: string }) => (
    <View style={accountStyles.infoRow}>
        <Text style={accountStyles.label}>{label}:</Text>
        {link ? (
             <Text style={accountStyles.linkValue} onPress={() => Linking.openURL(link)}>{value}</Text>
        ) : (
            <Text style={accountStyles.value}>{value}</Text>
        )}
    </View>
);

export default function AccountScreen() {
    const router = useAccountRouter();
    const { setSetupComplete } = useAuth();
    const { t } = useTranslation();

    const handleReset = async () => {
        try {
          await AsyncStorage.clear();
        } catch (e) {
          console.log("AsyncStorage.clear() threw a non-critical error:", e);
        } finally {
            // This block will run regardless of whether an error was caught.
            setSetupComplete(false);
            // The navigation logic in the root layout will handle the redirect.
        }
    };
    
    return (
        <SafeAreaView style={accountStyles.safeArea}>
            <ScrollView contentContainerStyle={accountStyles.container}>
                <Text style={accountStyles.header}>{t('account.title')}</Text>
                <View style={accountStyles.card}>
                    <LanguageSelector />
                    <InfoRow label={t('account.name')} value="Kisan ji" />
                    <InfoRow label={t('account.location')} value="Madhya Pradesh" />
                    <InfoRow label={t('account.robot_model')} value="KhetRakshak X200" />
                    <InfoRow label={t('account.customer_care')} value="+91 79763 55568" link="tel:+917976355568" />
                    <InfoRow label={t('account.email')} value="support@kashyap.com" link="mailto:support@kashyap.com" />
                    <InfoRow label={t('account.crops')} value="Wheat, Gram" />
                    <InfoRow label={t('account.control_mode')} value="Autonomous" />

                    <TouchableOpacity onPress={handleReset} style={accountStyles.resetButton}>
                        <Text style={accountStyles.resetButtonText}>{t('account.reset_setup')}</Text>
                    </TouchableOpacity>
                </View>
            </ScrollView>
        </SafeAreaView>
    );
};

const accountStyles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#f9fafb' },
    container: { padding: 16, paddingTop: 24 },
    header: { fontSize: 24, fontWeight: 'bold', color: '#15803d', marginBottom: 24 },
    card: { backgroundColor: 'white', padding: 24, borderRadius: 12, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 4, elevation: 2, gap: 16 },
    infoRow: { flexDirection: 'row', flexWrap: 'wrap' },
    label: { fontWeight: '500', marginRight: 8 },
    value: {},
    linkValue: { color: '#16a34a', textDecorationLine: 'underline' },
    resetButton: { backgroundColor: '#ef4444', paddingVertical: 12, borderRadius: 8, alignItems: 'center', marginTop: 24 },
    resetButtonText: { color: 'white', fontWeight: '600' },
});
