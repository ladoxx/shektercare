import React from 'react';
import { View, Text, Pressable, Platform, StyleSheet } from 'react-native';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LayoutDashboard, Building2, PawPrint, Stethoscope, Settings2, HeartHandshake } from 'lucide-react-native';
import { useAuth } from '../contexts/AuthContext';
import { useTheme } from '../contexts/ThemeContext';
import { UserRole } from '../constants/roles';
import { hapticTap } from '../components/ui/AnimatedPrimitives';

import DashboardScreen from '../screens/dashboard/DashboardScreen';
import ShelterStackNavigator from './stacks/ShelterStackNavigator';
import AdoptionStackNavigator from './stacks/AdoptionStackNavigator';
import DogStackNavigator from './stacks/DogStackNavigator';
import HospitalStackNavigator from './stacks/HospitalStackNavigator';
import ManagementStackNavigator from './stacks/ManagementStackNavigator';

const Tab = createBottomTabNavigator();

const TAB_ROOT_SCREENS: Record<string, string> = {
  Shelter: 'ShelterList',
  Adoption: 'AdoptionList',
  Dogs: 'DogList',
  Hospital: 'HospitalList',
  Management: 'ManagementHome',
};

function FloatingGlassTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const bottomOffset = Math.max(insets.bottom, 10);

  const tabItems = state.routes.map((route, index) => {
    const { options } = descriptors[route.key];
    const label = (options.tabBarLabel as string) ?? route.name;
    const isFocused = state.index === index;

    const onPress = () => {
      hapticTap('light');
      const event = navigation.emit({
        type: 'tabPress',
        target: route.key,
        canPreventDefault: true,
      });
      if (event.defaultPrevented) return;

      const nestedFirstRoute = route.state?.routes?.[0]?.name;
      const rootScreen = TAB_ROOT_SCREENS[route.name] || nestedFirstRoute;

      if (rootScreen) {
        navigation.navigate(route.name, { screen: rootScreen });
      } else if (!isFocused) {
        navigation.navigate(route.name);
      }
    };

    return (
      <TabItemButton
        key={route.key}
        label={label}
        routeName={route.name}
        isFocused={isFocused}
        onPress={onPress}
        activeColor={colors.brandLight}
        inactiveColor={colors.textMuted}
        pillBg={colors.brandSoft}
      />
    );
  });

  const barStyle = [
    styles.tabGlass,
    {
      backgroundColor: isDark
        ? Platform.OS === 'android'
          ? 'rgba(17, 23, 54, 0.96)'
          : 'rgba(17, 23, 54, 0.84)'
        : Platform.OS === 'android'
          ? 'rgba(255, 255, 255, 0.97)'
          : 'rgba(255, 255, 255, 0.90)',
      borderColor: colors.glassBorder,
    },
  ];

  return (
    <View style={[styles.tabOuter, { bottom: bottomOffset }]} pointerEvents="box-none">
      {Platform.OS === 'ios' ? (
        <BlurView intensity={isDark ? 65 : 80} tint={isDark ? 'dark' : 'light'} style={barStyle}>
          {tabItems}
        </BlurView>
      ) : (
        <View style={barStyle}>{tabItems}</View>
      )}
    </View>
  );
}

function renderFloatingTabBar(props: BottomTabBarProps) {
  return <FloatingGlassTabBar {...props} />;
}

function TabItemButton({
  label,
  routeName,
  isFocused,
  onPress,
  activeColor,
  inactiveColor,
  pillBg,
}: {
  label: string;
  routeName: string;
  isFocused: boolean;
  onPress: () => void;
  activeColor: string;
  inactiveColor: string;
  pillBg: string;
}) {
  const iconColor = isFocused ? activeColor : inactiveColor;
  const IconComp =
    routeName === 'Dashboard'
      ? LayoutDashboard
      : routeName === 'Shelter'
      ? Building2
      : routeName === 'Adoption'
      ? HeartHandshake
      : routeName === 'Dogs'
      ? PawPrint
      : routeName === 'Hospital'
      ? Stethoscope
      : Settings2;

  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [styles.tabBtn, pressed && { opacity: 0.78 }]}
    >
      <View
        style={[
          styles.tabPill,
          isFocused && { backgroundColor: pillBg },
        ]}
      >
        <IconComp size={20} color={iconColor} strokeWidth={isFocused ? 2.4 : 1.9} />
        <Text
          numberOfLines={1}
          style={[
            styles.tabLabel,
            { color: iconColor, fontWeight: isFocused ? '700' : '600' },
          ]}
        >
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

export default function AppNavigator() {
  const { user, permissions } = useAuth();
  const role = user?.role || '';
  const isSuper = role === UserRole.SUPER_ADMIN;
  const isAdmin = isSuper || role === UserRole.SHELTER_ADMIN;
  const isAdoptionTeam = role === UserRole.ADOPTION_TEAM;

  const canViewShelter =
    isAdmin ||
    Boolean(permissions?.cage_view) ||
    Boolean(permissions?.cage_transfer) ||
    Boolean(permissions?.cage_status_change);
  const canViewDogs = isAdmin || Boolean(permissions?.dog_view);
  const canViewHospital = isAdmin || Boolean(permissions?.hospital_view);
  const canViewAdoption =
    isAdmin || Boolean(permissions?.adoption_view) || Boolean(permissions?.adopt_portal_view);

  // 하단 탭은 최대 5개 유지:
  // 대시보드(고정) + 역할/권한별 핵심 탭 최대 3개 + 전체/관리(고정)
  const showAdoptionTab = isAdoptionTeam || (canViewAdoption && !canViewHospital) || (canViewAdoption && !canViewShelter);
  const showShelterTab = canViewShelter && !isAdoptionTeam;
  const showDogsTab = canViewDogs;
  const showHospitalTab = canViewHospital && !(showAdoptionTab && showShelterTab && showDogsTab);

  // 관리자(SUPER_ADMIN / SHELTER_ADMIN / SHELTER_MANAGER)는 마지막 탭을 '관리자' / '전체'로 구분
  const managementLabel = isSuper
    ? '최고관리'
    : isAdmin
    ? '관리자'
    : '전체메뉴';

  const navKey = `${role}_${showShelterTab}_${showAdoptionTab}_${showDogsTab}_${showHospitalTab}`;

  return (
    <Tab.Navigator
      key={navKey}
      tabBar={renderFloatingTabBar}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ tabBarLabel: '대시보드' }} />
      {showShelterTab && (
        <Tab.Screen name="Shelter" component={ShelterStackNavigator} options={{ tabBarLabel: '보호소' }} />
      )}
      {showAdoptionTab && (
        <Tab.Screen name="Adoption" component={AdoptionStackNavigator} options={{ tabBarLabel: '입양' }} />
      )}
      {showDogsTab && (
        <Tab.Screen name="Dogs" component={DogStackNavigator} options={{ tabBarLabel: '강아지' }} />
      )}
      {showHospitalTab && (
        <Tab.Screen name="Hospital" component={HospitalStackNavigator} options={{ tabBarLabel: '병원' }} />
      )}
      <Tab.Screen name="Management" component={ManagementStackNavigator} options={{ tabBarLabel: managementLabel }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabOuter: {
    position: 'absolute',
    left: 12,
    right: 12,
    zIndex: 50,
  },
  tabGlass: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 26,
    borderWidth: 1,
    paddingHorizontal: 6,
    paddingVertical: 6,
    ...Platform.select({
      ios: {
        overflow: 'hidden',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
      },
      android: {
        elevation: 12,
      },
    }),
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPill: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 6,
    borderRadius: 20,
    width: '100%',
    gap: 2,
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: -0.2,
  },
});
