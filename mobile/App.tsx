import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/contexts/AuthContext';
import { FontSizeProvider } from './src/contexts/FontSizeContext';
import { ThemeProvider, useTheme } from './src/contexts/ThemeContext';
import RootNavigator from './src/navigation/RootNavigator';
import PhotoPickerSheet from './src/components/ui/PhotoPickerSheet';
import AppDialogModal from './src/components/ui/AppDialogModal';
import AppUpdateModal from './src/components/ui/AppUpdateModal';
import WelcomeSplash from './src/components/ui/WelcomeSplash';

function ThemedApp() {
  const { isDark, colors } = useTheme();
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} backgroundColor={colors.bg} />
      <FontSizeProvider>
        <AuthProvider>
          <RootNavigator />
          <PhotoPickerSheet />
          <AppDialogModal />
          <AppUpdateModal />
          <WelcomeSplash />
        </AuthProvider>
      </FontSizeProvider>
    </>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ThemedApp />
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
