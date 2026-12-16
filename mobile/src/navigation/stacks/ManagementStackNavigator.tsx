import React from 'react';
import { createStackNavigator, CardStyleInterpolators } from '@react-navigation/stack';
import ManagementScreen from '../../screens/management/ManagementScreen';
import AdoptionListScreen from '../../screens/adoption/AdoptionListScreen';
import ShelterListScreen from '../../screens/shelter/ShelterListScreen';
import HospitalListScreen from '../../screens/hospital/HospitalListScreen';
import UsersAdminScreen from '../../screens/management/UsersAdminScreen';

const Stack = createStackNavigator();

export default function ManagementStackNavigator() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        cardStyleInterpolator: CardStyleInterpolators.forHorizontalIOS,
        gestureEnabled: true,
      }}
    >
      <Stack.Screen name="ManagementHome" component={ManagementScreen} />
      <Stack.Screen name="AdoptionList" component={AdoptionListScreen} />
      <Stack.Screen name="ShelterQuick" component={ShelterListScreen} />
      <Stack.Screen name="HospitalQuick" component={HospitalListScreen} />
      <Stack.Screen name="UsersAdmin" component={UsersAdminScreen} />
    </Stack.Navigator>
  );
}
