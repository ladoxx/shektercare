import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import ShelterListScreen from '../../screens/shelter/ShelterListScreen';

const Stack = createStackNavigator();

export default function ShelterStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ShelterList" component={ShelterListScreen} />
    </Stack.Navigator>
  );
}
