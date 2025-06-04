'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';
import { themes, CURRENT_THEME } from '../types/themes';

type ThemeKey = keyof typeof themes;

interface ThemeContextType {
  currentTheme: ThemeKey;
  setTheme: (theme: ThemeKey) => void;
  theme: typeof themes[ThemeKey];
}

const ThemeContext = createContext<ThemeContextType | undefined>(undefined);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [currentTheme, setCurrentTheme] = useState<ThemeKey>(CURRENT_THEME);

  const setTheme = (theme: ThemeKey) => {
    setCurrentTheme(theme);
    // Update the data-theme attribute on the HTML element
    document.documentElement.setAttribute('data-theme', theme);
  };

  // Initialize theme on mount
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', currentTheme);
  }, []);

  const contextValue = {
    currentTheme,
    setTheme,
    theme: themes[currentTheme],
  };

  return (
    <ThemeContext.Provider value={contextValue}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (context === undefined) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
} 