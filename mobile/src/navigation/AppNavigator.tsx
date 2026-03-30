import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import { colors } from '../constants/colors';
import { UserRole } from '../constants/roles';

import DogStackNavigator from './stacks/DogStackNavigator';
import HospitalStackNavigator from './stacks/HospitalStackNavigator';
import AdoptionStackNavigator from './stacks/AdoptionStackNavigator';
import ShelterStackNavigator from './stacks/ShelterStackNavigator';
import ManagementStackNavigator from './stacks/ManagementStackNavigator';
import DashboardScreen from '../screens/dashboard/DashboardScreen';

const Tab = createBottomTabNavigator();

function TabIcon({ emoji, focused }: { emoji: string; focused: boolean }) {
  return (
    <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.4 }}>{emoji}</Text>
  );
}

function EmptyScreen() {
  return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
}

export default function AppNavigator() {
  const { user, permissions } = useAuth();
  const role = user?.role || '';

  const isAdmin = role === UserRole.SUPER_ADMIN || role === UserRole.SHELTER_ADMIN;
  const isManager = role === UserRole.SHELTER_MANAGER;
  const isAdoptionTeam = role === UserRole.ADOPTION_TEAM;
  const isStaff = role === UserRole.STAFF;

  // Tab 3 görünürlüğü
  const showHospital = isAdmin || isManager || isAdoptionTeam;
  // Tab 4 görünürlüğü
  const showAdoption = isAdmin || isAdoptionTeam;
  const showShelter = isManager;

  // Tab 4'te ne göstereceğimizi belirle
  const tab4Component = showAdoption
    ? AdoptionStackNavigator
    : showShelter
    ? ShelterStackNavigator
    : EmptyScreen;

  const tab4Label = showAdoption ? '입양' : showShelter ? '보호소' : '';
  const tab4Emoji = showAdoption ? '❤️' : showShelter ? '🏡' : '';
  const showTab4 = showAdoption || showShelter;

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: 'rgba(30,41,59,0.97)',
          borderTopColor: colors.border,
          height: 64,
          paddingBottom: 8,
          paddingTop: 4,
        },
        tabBarActiveTintColor: colors.tealLight,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 9, fontWeight: '700' },
      }}
    >
      {/* Tab 1: 대시보드 — herkeste var */}
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: '대시보드',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🏠" focused={focused} />,
        }}
      />

      {/* Tab 2: 강아지 — herkeste var */}
      <Tab.Screen
        name="Dogs"
        component={DogStackNavigator}
        options={{
          tabBarLabel: '강아지',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🐕" focused={focused} />,
        }}
      />

      {/* Tab 3: 병원 — admin/manager/adoption */}
      <Tab.Screen
        name="Hospital"
        component={showHospital ? HospitalStackNavigator : EmptyScreen}
        options={{
          tabBarLabel: '병원',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🏥" focused={focused} />,
          tabBarItemStyle: showHospital ? {} : { display: 'none' },
          tabBarButton: showHospital ? undefined : () => null,
        }}
      />

      {/* Tab 4: 입양(admin/adoption) veya 보호소(manager) */}
      <Tab.Screen
        name="Tab4"
        component={tab4Component}
        options={{
          tabBarLabel: tab4Label,
          tabBarIcon: ({ focused }) => tab4Emoji
            ? <TabIcon emoji={tab4Emoji} focused={focused} />
            : null,
          tabBarButton: showTab4 ? undefined : () => null,
        }}
      />

      {/* Tab 5: 관리 — herkeste var */}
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
