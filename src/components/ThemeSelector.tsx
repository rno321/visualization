'use client';

import React, { useState } from 'react';
import { themes, CURRENT_THEME } from '../types/themes';
import { Palette, ChevronDown } from 'lucide-react';

interface ThemeSelectorProps {
  onThemeChange?: (themeKey: string) => void;
  className?: string;
}

export default function ThemeSelector({ onThemeChange, className = '' }: ThemeSelectorProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [currentTheme, setCurrentTheme] = useState(CURRENT_THEME);

  const handleThemeSelect = (themeKey: string) => {
    setCurrentTheme(themeKey);
    setIsOpen(false);
    if (onThemeChange) {
      onThemeChange(themeKey);
    }
  };

  const currentThemeConfig = themes[currentTheme];

  return (
    <div className={`relative ${className}`}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`flex items-center gap-2 px-4 py-2 rounded-lg ${currentThemeConfig.dashboard.header.button} ${currentThemeConfig.dashboard.header.buttonHover} transition-all shadow-lg`}
      >
        <Palette className="w-4 h-4" />
        <span className="font-medium">{currentThemeConfig.name}</span>
        <ChevronDown className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div className={`absolute top-full mt-2 right-0 ${currentThemeConfig.dashboard.cards.background} ${currentThemeConfig.dashboard.cards.border} rounded-lg shadow-xl z-50 min-w-[200px] overflow-hidden`}>
          {Object.entries(themes).map(([key, theme]) => (
            <button
              key={key}
              onClick={() => handleThemeSelect(key)}
              className={`w-full text-left px-4 py-3 ${currentThemeConfig.dashboard.cards.hover} transition-all border-b last:border-b-0 ${currentThemeConfig.dashboard.cards.border}`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className={`font-medium ${currentThemeConfig.dashboard.cards.text}`}>
                    {theme.name}
                  </div>
                  <div className={`text-xs ${currentThemeConfig.dashboard.header.subtitle} mt-1`}>
                    {key === 'dark' && 'Modern dark with neon accents'}
                    {key === 'light' && 'Clean traditional light theme'}
                    {key === 'glass' && 'Semi-transparent with blur effects'}
                    {key === 'gradient' && 'Colorful gradients throughout'}
                  </div>
                </div>
                {currentTheme === key && (
                  <div className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse"></div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Theme Preview */}
      <div className={`mt-4 p-3 rounded-lg ${currentThemeConfig.dashboard.cards.background} ${currentThemeConfig.dashboard.cards.border} ${currentThemeConfig.dashboard.cards.shadow}`}>
        <div className={`text-sm font-medium ${currentThemeConfig.dashboard.cards.text} mb-2`}>
          Theme Preview
        </div>
        <div className="flex gap-2 items-center">
          <div className={`w-6 h-6 rounded border-2 ${currentThemeConfig.workflow.nodes.success.split(' ')[0]}`}></div>
          <div className={`w-6 h-6 rounded border-2 ${currentThemeConfig.workflow.nodes.error.split(' ')[0]}`}></div>
          <div className={`w-6 h-6 rounded border-2 ${currentThemeConfig.workflow.nodes.warning.split(' ')[0]}`}></div>
          <div className={`w-6 h-6 rounded border-2 ${currentThemeConfig.workflow.nodes.running.split(' ')[0]}`}></div>
        </div>
      </div>
    </div>
  );
} 