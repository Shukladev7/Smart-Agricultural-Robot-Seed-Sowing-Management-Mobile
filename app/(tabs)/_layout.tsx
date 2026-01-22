import { Tabs } from 'expo-router';
import { Ionicons, Feather } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';

export default function TabsLayout() {
  const { t } = useTranslation();
  return (
    <Tabs
      screenOptions={({ route }) => ({
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: any;
          if (route.name === 'index') {
            iconName = focused ? 'home' : 'home-outline';
            return <Ionicons name={iconName} size={size} color={color} />;
          } else if (route.name === 'account') {
            iconName = 'user';
            return <Feather name={iconName} size={size} color={color} />;
          } else if (route.name === 'notifications') {
            iconName = 'bell';
            return <Feather name={iconName} size={size} color={color} />;
          }
        },
        tabBarActiveTintColor: '#22c55e',
        tabBarInactiveTintColor: '#4b5563',
        headerShown: false,
      })}
    >
      <Tabs.Screen 
        name="index" 
        options={{ 
          title: t('navigation.home'),
          tabBarLabel: t('navigation.home')
        }} 
      />
      <Tabs.Screen 
        name="account" 
        options={{ 
          title: t('navigation.account'),
          tabBarLabel: t('navigation.account')
        }} 
      />
      <Tabs.Screen 
        name="notifications" 
        options={{ 
          title: t('navigation.notifications'),
          tabBarLabel: t('navigation.notifications')
        }} 
      />
    </Tabs>
  );
}
