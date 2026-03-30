import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { colors } from '../constants/colors';
import { UserRole } from '../constants/roles';

import DashboardScreen from '../screens/dashboard/DashboardScreen';
import ShelterStackNavigator from './stacks/ShelterStackNavigator';
import AdoptionStackNavigator from './stacks/AdoptionStackNavigator';
import DogStackNavigator from './stacks/DogStackNavigator';
import HospitalStackNavigator from './stacks/HospitalStackNavigator';
import ManagementStackNavigator from './stacks/ManagementStackNavigator';

const Tab = createBottomTabNavigator();

function TabIcon({ emoji, focused }: { emoji: string; focused: boolean }) {
  return (
    <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.35 }}>{emoji}</Text>
  );
}

export default function AppNavigator() {
  const { user, permissions } = useAuth();
  const insets = useSafeAreaInsets();
  const role = user?.role || '';

  const isAdoptionTeam = role === UserRole.ADOPTION_TEAM;

  // Tab 2: 입양팀은 입양 관리, diğerleri 보호소 관리
  const tab2Component = isAdoptionTeam ? AdoptionStackNavigator : ShelterStackNavigator;
  const tab2Label = isAdoptionTeam ? '입양 관리' : '보호소 관리';
  const tab2Emoji = isAdoptionTeam ? '❤️' : '🏠';

  return (
    <Tab.Navigator
      key={role}
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: 'rgba(18,25,43,0.98)',
          borderTopColor: 'rgba(255,255,255,0.08)',
          borderTopWidth: 1,
          // Android sistem butonları için paddingBottom dinamik
          paddingBottom: insets.bottom > 0 ? insets.bottom : 10,
          paddingTop: 8,
          height: 58 + (insets.bottom > 0 ? insets.bottom : 10),
        },
        tabBarActiveTintColor: colors.tealLight,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 2 },
      }}
    >
      {/* 1. 대시보드 */}
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: '대시보드',
          tabBarIcon: ({ focused }) => <TabIcon emoji="📊" focused={focused} />,
        }}
      />

      {/* 2. 보호소 관리 or 입양 관리 */}
      <Tab.Screen
        name="Tab2"
        component={tab2Component}
        options={{
          tabBarLabel: tab2Label,
          tabBarIcon: ({ focused }) => <TabIcon emoji={tab2Emoji} focused={focused} />,
        }}
      />

      {/* 3. 강아지 */}
      <Tab.Screen
        name="Dogs"
        component={DogStackNavigator}
        options={{
          tabBarLabel: '강아지',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🐕" focused={focused} />,
        }}
      />

      {/* 4. 병원 */}
      <Tab.Screen
        name="Hospital"
        component={HospitalStackNavigator}
        options={{
          tabBarLabel: '병원',
          tabBarIcon: ({ focused }) => <TabIcon emoji="🏥" focused={focused} />,
        }}
      />

      {/* 5. 관리 */}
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
