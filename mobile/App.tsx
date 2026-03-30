import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/contexts/AuthContext';
import { FontSizeProvider } from './src/contexts/FontSizeContext';
import RootNavigator from './src/navigation/RootNavigator';

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" backgroundColor="#0f172a" />
      <FontSizeProvider>
        <AuthProvider>
          <RootNavigator />
        </AuthProvider>
      </FontSizeProvider>
    </SafeAreaProvider>
  );
}
