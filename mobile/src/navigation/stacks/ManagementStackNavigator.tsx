import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import ManagementScreen from '../../screens/management/ManagementScreen';

const Stack = createStackNavigator();

export default function ManagementStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ManagementHome" component={ManagementScreen} />
    </Stack.Navigator>
  );
}
