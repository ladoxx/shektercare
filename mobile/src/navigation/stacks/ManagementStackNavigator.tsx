import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import ManagementScreen from '../../screens/management/ManagementScreen';
import AdoptionListScreen from '../../screens/adoption/AdoptionListScreen';
import ShelterListScreen from '../../screens/shelter/ShelterListScreen';

const Stack = createStackNavigator();

export default function ManagementStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ManagementHome" component={ManagementScreen} />
      <Stack.Screen name="AdoptionList" component={AdoptionListScreen} />
      <Stack.Screen name="ShelterQuick" component={ShelterListScreen} />
    </Stack.Navigator>
  );
}
