import React from 'react';
import { View, Text, Pressable, Platform, StyleSheet } from 'react-native';
import { createBottomTabNavigator, BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { BlurView } from 'expo-blur';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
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

function FloatingGlassTabBar({ state, descriptors, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useTheme();
  const bottomOffset = Math.max(insets.bottom, 10);

  return (
    <View style={[styles.tabOuter, { bottom: bottomOffset }]} pointerEvents="box-none">
      <BlurView
        intensity={isDark ? 65 : 80}
        tint={isDark ? 'dark' : 'light'}
        style={[
          styles.tabGlass,
          {
            backgroundColor: isDark ? 'rgba(17, 23, 54, 0.84)' : 'rgba(255, 255, 255, 0.90)',
            borderColor: colors.glassBorder,
          },
        ]}
      >
        {state.routes.map((route, index) => {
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
            if (!isFocused && !event.defaultPrevented) {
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
        })}
      </BlurView>
    </View>
  );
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
  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: withSpring(isFocused ? 1.06 : 1, { damping: 16, stiffness: 280 }) }],
  }));

  const iconColor = isFocused ? activeColor : inactiveColor;
  const IconComp =
    routeName === 'Dashboard'
      ? LayoutDashboard
      : routeName === 'Tab2'
      ? label === '입양 관리'
        ? HeartHandshake
        : Building2
      : routeName === 'Dogs'
      ? PawPrint
      : routeName === 'Hospital'
      ? Stethoscope
      : Settings2;

  return (
    <Pressable onPress={onPress} style={styles.tabBtn}>
      <Animated.View
        style={[
          styles.tabPill,
          isFocused && { backgroundColor: pillBg },
          animStyle,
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
      </Animated.View>
    </Pressable>
  );
}

export default function AppNavigator() {
  const { user, permissions } = useAuth();
  const role = user?.role || '';
  const isSuper = role === UserRole.SUPER_ADMIN;
  const isAdoptionTeam = role === UserRole.ADOPTION_TEAM;
  const canViewHospital = Boolean(permissions?.hospital_view) || isSuper;

  const tab2Component = isAdoptionTeam ? AdoptionStackNavigator : ShelterStackNavigator;
  const tab2Label = isAdoptionTeam ? '입양 관리' : '보호소';

  return (
    <Tab.Navigator
      key={`${role}_${canViewHospital}`}
      tabBar={(props) => <FloatingGlassTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen} options={{ tabBarLabel: '대시보드' }} />
      <Tab.Screen name="Tab2" component={tab2Component} options={{ tabBarLabel: tab2Label }} />
      <Tab.Screen name="Dogs" component={DogStackNavigator} options={{ tabBarLabel: '강아지' }} />
      {canViewHospital && (
        <Tab.Screen name="Hospital" component={HospitalStackNavigator} options={{ tabBarLabel: '병원' }} />
      )}
      <Tab.Screen name="Management" component={ManagementStackNavigator} options={{ tabBarLabel: '관리' }} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  tabOuter: {
    position: 'absolute',
    left: 14,
    right: 14,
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
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
      },
      android: {
        elevation: 14,
      },
    }),
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
  },
  tabPill: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 7,
    paddingHorizontal: 8,
    borderRadius: 20,
    minWidth: 56,
    gap: 2,
  },
  tabLabel: {
    fontSize: 10,
    letterSpacing: -0.2,
  },
});
