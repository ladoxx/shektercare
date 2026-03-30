import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { colors } from '../constants/colors';
import { UserRole } from '../constants/roles';

// Stacks
import DogStackNavigator from './stacks/DogStackNavigator';
import HospitalStackNavigator from './stacks/HospitalStackNavigator';
import AdoptionStackNavigator from './stacks/AdoptionStackNavigator';
import ShelterStackNavigator from './stacks/ShelterStackNavigator';
import ManagementStackNavigator from './stacks/ManagementStackNavigator';
import DashboardScreen from '../screens/dashboard/DashboardScreen';

const Tab = createBottomTabNavigator();

function TabIcon({ emoji, focused }: { emoji: string; focused: boolean }) {
  return <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.4 }}>{emoji}</Text>;
}

export default function AppNavigator() {
  const { user, permissions } = useAuth();
  const role = user?.role || '';

  const isAdmin = role === UserRole.SUPER_ADMIN || role === UserRole.SHELTER_ADMIN;
  const isManager = role === UserRole.SHELTER_MANAGER;
  const isAdoptionTeam = role === UserRole.ADOPTION_TEAM;
  const isStaff = role === UserRole.STAFF;

  // Tab 4 — rol bazlı: admin→입양, manager→보호소, adoption→입양
  const showAdoption = isAdmin || isAdoptionTeam;
  const showShelter = isManager;
  const showHospital = isAdmin || isManager || isAdoptionTeam;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: 'rgba(30,41,59,0.97)',
          borderTopColor: colors.border,
          height: 64,
          paddingBottom: 8,
        },
        tabBarActiveTintColor: colors.tealLight,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 9, fontWeight: '700' },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: '대시보드',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🏠" focused={focused} />,
        }}
      />

      {permissions?.dog_view !== false && (
        <Tab.Screen
          name="Dogs"
          component={DogStackNavigator}
          options={{
            tabBarLabel: '강아지',
            tabBarIcon: ({ focused }) => <TabIcon emoji="🐕" focused={focused} />,
          }}
        />
      )}

      {showHospital && permissions?.hospital_view !== false && (
        <Tab.Screen
          name="Hospital"
          component={HospitalStackNavigator}
          options={{
            tabBarLabel: '병원',
            tabBarIcon: ({ focused }) => <TabIcon emoji="🏥" focused={focused} />,
          }}
        />
      )}

      {showAdoption && permissions?.adoption_view !== false && (
        <Tab.Screen
          name="Adoption"
          component={AdoptionStackNavigator}
          options={{
            tabBarLabel: '입양',
            tabBarIcon: ({ focused }) => <TabIcon emoji="❤️" focused={focused} />,
          }}
        />
      )}

      {showShelter && (
        <Tab.Screen
          name="Shelter"
          component={ShelterStackNavigator}
          options={{
            tabBarLabel: '보호소',
            tabBarIcon: ({ focused }) => <TabIcon emoji="🏡" focused={focused} />,
          }}
        />
      )}

      <Tab.Screen
        name="Management"
        component={ManagementStackNavigator}
        options={{
          tabBarLabel: '관리',
          tabBarIcon: ({ focused }) => <TabIcon emoji="⚙️" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}
