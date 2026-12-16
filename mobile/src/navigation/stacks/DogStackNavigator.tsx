import React from 'react';
import { createStackNavigator, CardStyleInterpolators } from '@react-navigation/stack';
import DogListScreen from '../../screens/dogs/DogListScreen';
import DogDetailScreen from '../../screens/dogs/DogDetailScreen';
import DogAddScreen from '../../screens/dogs/DogAddScreen';
import QRScanScreen from '../../screens/dogs/QRScanScreen';

const Stack = createStackNavigator();

export default function DogStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="DogList" component={DogListScreen} />
      <Stack.Screen name="DogDetail" component={DogDetailScreen} />
      <Stack.Screen name="DogAdd" component={DogAddScreen} />
      <Stack.Screen name="QRScan" component={QRScanScreen} />
    </Stack.Navigator>
  );
}
