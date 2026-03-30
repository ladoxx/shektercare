import React from 'react';
import { createStackNavigator } from '@react-navigation/stack';
import HospitalListScreen from '../../screens/hospital/HospitalListScreen';

const Stack = createStackNavigator();

export default function HospitalStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="HospitalList" component={HospitalListScreen} />
    </Stack.Navigator>
  );
}
