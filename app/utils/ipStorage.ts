import AsyncStorage from '@react-native-async-storage/async-storage';

const RPI_IP_KEY = 'rpiIpAddress';
const DEFAULT_RPI_IP = '10.8.7.243';

/**
 * Get the stored Raspberry Pi IP address from AsyncStorage
 * @returns Promise<string> - The stored IP address or default fallback
 */
export const getRpiIpAddress = async (): Promise<string> => {
  try {
    const savedIp = await AsyncStorage.getItem(RPI_IP_KEY);
    return savedIp || DEFAULT_RPI_IP;
  } catch (error) {
    console.warn('Failed to load RPI IP address:', error);
    return DEFAULT_RPI_IP;
  }
};

/**
 * Save the Raspberry Pi IP address to AsyncStorage
 * @param ipAddress - The IP address to save
 * @returns Promise<void>
 */
export const saveRpiIpAddress = async (ipAddress: string): Promise<void> => {
  try {
    await AsyncStorage.setItem(RPI_IP_KEY, ipAddress);
  } catch (error) {
    console.warn('Failed to save RPI IP address:', error);
    throw error;
  }
};

/**
 * Get the base URL for HTTP requests to the Raspberry Pi
 * @param port - Optional port number (default: 8000)
 * @returns Promise<string> - The complete base URL
 */
export const getRpiBaseUrl = async (port: number = 8000): Promise<string> => {
  const ip = await getRpiIpAddress();
  return `http://${ip}:${port}`;
};

/**
 * Get the WebSocket URL for the Raspberry Pi
 * @param port - Optional port number (default: 8000)
 * @param path - Optional WebSocket path (default: '/ws')
 * @returns Promise<string> - The complete WebSocket URL
 */
export const getRpiWebSocketUrl = async (port: number = 8000, path: string = '/ws'): Promise<string> => {
  const ip = await getRpiIpAddress();
  return `ws://${ip}:${port}${path}`;
};
