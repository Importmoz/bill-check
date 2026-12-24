import React, { useEffect, useState } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, View } from 'react-native';

// Import Screens
import LoginScreen from './screens/LoginScreen';
import MenuScreen from './screens/MenuScreen';
import UploadScreen from './screens/UploadScreen';
import WarehouseProjectsScreen from './screens/WarehouseProjectsScreen';
import WarehouseDischargeScreen from './screens/WarehouseDischargeScreen';
import WarehouseGuidesScreen from './screens/WarehouseGuidesScreen';
import WarehouseDetailScreen from './screens/WarehouseDetailScreen';

const Stack = createNativeStackNavigator();

export default function App() {
  const [initialRoute, setInitialRoute] = useState(null);

  useEffect(() => {
    checkToken();
  }, []);

  const checkToken = async () => {
    try {
      const token = await AsyncStorage.getItem('pb_token');
      setInitialRoute(token ? 'Menu' : 'Login');
    } catch (error) {
      setInitialRoute('Login');
    }
  };

  if (!initialRoute) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color="#0D9488" />
      </View>
    );
  }

  return (
    <NavigationContainer>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          headerStyle: { backgroundColor: '#FFFFFF' },
          headerShadowVisible: false,
          headerTintColor: '#0F172A',
          headerTitleStyle: { fontWeight: 'bold' }
        }}
      >
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Menu" component={MenuScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Upload" component={UploadScreen} options={{ title: 'Extractos Bancários' }} />
        <Stack.Screen
          name="WarehouseProjects"
          component={WarehouseProjectsScreen}
          options={({ route }) => ({
            title: route?.params?.mode === 'discharge' ? 'Descarga — Contentores' : 'Saídas — Contentores'
          })}
        />
        <Stack.Screen
          name="WarehouseDischarge"
          component={WarehouseDischargeScreen}
          options={{ title: 'Conferência de Descarga' }}
        />
        <Stack.Screen
          name="WarehouseGuides"
          component={WarehouseGuidesScreen}
          options={{ title: 'Saída / Levantamento' }}
        />
        <Stack.Screen
          name="WarehouseDetail"
          component={WarehouseDetailScreen}
          options={{ title: 'Confirmar Levantamento' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
