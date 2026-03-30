import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import AdoptionListScreen from '../../screens/adoption/AdoptionListScreen';

const Stack = createStackNavigator();

export default function AdoptionStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AdoptionList" component={AdoptionListScreen} />
    </Stack.Navigator>
  );
}
