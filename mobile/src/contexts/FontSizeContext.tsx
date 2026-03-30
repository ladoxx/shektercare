import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type FontSizeLevel = 'small' | 'medium' | 'large' | 'xlarge';

const SCALE: Record<FontSizeLevel, number> = {
  small:  0.85,
  medium: 1.0,
  large:  1.2,
  xlarge: 1.4,
};

const LABEL: Record<FontSizeLevel, string> = {
  small:  '작게',
  medium: '보통',
  large:  '크게',
  xlarge: '아주 크게',
};

interface FontSizeContextType {
  level: FontSizeLevel;
  multiplier: number;
  setLevel: (l: FontSizeLevel) => void;
  fs: (base: number) => number;
  LABEL: typeof LABEL;
  LEVELS: FontSizeLevel[];
}

const FontSizeContext = createContext<FontSizeContextType>({
  level: 'medium',
  multiplier: 1.0,
  setLevel: () => {},
  fs: (n) => n,
  LABEL,
  LEVELS: ['small', 'medium', 'large', 'xlarge'],
});

const STORAGE_KEY = 'font_size_level';

export function FontSizeProvider({ children }: { children: ReactNode }) {
  const [level, setLevelState] = useState<FontSizeLevel>('medium');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then(saved => {
      if (saved && saved in SCALE) setLevelState(saved as FontSizeLevel);
    });
  }, []);

  const setLevel = (l: FontSizeLevel) => {
    setLevelState(l);
    AsyncStorage.setItem(STORAGE_KEY, l);
  };

  const multiplier = SCALE[level];
  const fs = (base: number) => Math.round(base * multiplier);

  return (
    <FontSizeContext.Provider value={{ level, multiplier, setLevel, fs, LABEL, LEVELS: ['small', 'medium', 'large', 'xlarge'] }}>
      {children}
    </FontSizeContext.Provider>
  );
}

export function useFontSize() {
  return useContext(FontSizeContext);
}
