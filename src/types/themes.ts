export interface Theme {
  name: string;
  dashboard: {
    background: string;
    header: {
      background: string;
      border: string;
      title: string;
      subtitle: string;
      button: string;
      buttonHover: string;
      connectionDot: string;
      connectionText: string;
    };
    cards: {
      background: string;
      border: string;
      text: string;
      shadow: string;
      hover: string;
    };
    tabs: {
      background: string;
      border: string;
      activeTab: string;
      inactiveTab: string;
      content: string;
    };
  };
  workflow: {
    background: string;
    gridColor: string;
    nodes: {
      success: string;
      error: string;
      warning: string;
      running: string;
      default: string;
    };
    text: {
      primary: string;
      secondary: string;
      accent: string;
    };
    panel: {
      background: string;
      border: string;
      text: string;
    };
    controls: {
      background: string;
      border: string;
      shadow: string;
    };
  };
}

export const themes: Record<string, Theme> = {
  // Modern Dark Theme with Neon Accents
  dark: {
    name: "Dark Neon",
    dashboard: {
      background: "bg-gray-950",
      header: {
        background: "bg-gray-900",
        border: "border-gray-700",
        title: "text-white",
        subtitle: "text-gray-300",
        button: "bg-gradient-to-r from-cyan-500 to-purple-500 text-white",
        buttonHover: "hover:from-cyan-600 hover:to-purple-600",
        connectionDot: "bg-emerald-400 animate-pulse",
        connectionText: "text-emerald-300"
      },
      cards: {
        background: "bg-gray-900",
        border: "border-gray-700",
        text: "text-white",
        shadow: "shadow-lg",
        hover: "hover:shadow-emerald-400/20 hover:shadow-lg"
      },
      tabs: {
        background: "bg-gray-900",
        border: "border-gray-700",
        activeTab: "border-cyan-500 text-cyan-400",
        inactiveTab: "border-transparent text-gray-400 hover:text-white hover:border-gray-600",
        content: "bg-gray-900"
      }
    },
    workflow: {
      background: "bg-gray-950",
      gridColor: "#374151",
      nodes: {
        success: "border-emerald-400 bg-gray-900 shadow-lg shadow-emerald-400/20",
        error: "border-red-400 bg-gray-900 shadow-lg shadow-red-400/20",
        warning: "border-amber-400 bg-gray-900 shadow-lg shadow-amber-400/20",
        running: "border-cyan-400 bg-gray-900 shadow-xl shadow-cyan-400/30 animate-pulse",
        default: "border-gray-600 bg-gray-900 shadow-lg"
      },
      text: {
        primary: "text-white",
        secondary: "text-gray-300",
        accent: "text-cyan-300"
      },
      panel: {
        background: "bg-gray-900",
        border: "border-gray-700",
        text: "text-white"
      },
      controls: {
        background: "bg-gray-900",
        border: "border-gray-700",
        shadow: "shadow-lg shadow-cyan-500/20"
      }
    }
  },

  // Clean Light Theme
  light: {
    name: "Clean Light",
    dashboard: {
      background: "bg-gray-50",
      header: {
        background: "bg-white",
        border: "border-gray-200",
        title: "text-gray-900",
        subtitle: "text-gray-600",
        button: "bg-blue-600 text-white",
        buttonHover: "hover:bg-blue-700",
        connectionDot: "bg-green-500",
        connectionText: "text-green-600"
      },
      cards: {
        background: "bg-white",
        border: "border-gray-200",
        text: "text-gray-900",
        shadow: "shadow-sm",
        hover: "hover:shadow-md"
      },
      tabs: {
        background: "bg-white",
        border: "border-gray-200",
        activeTab: "border-blue-500 text-blue-600",
        inactiveTab: "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300",
        content: "bg-white"
      }
    },
    workflow: {
      background: "bg-white",
      gridColor: "#e5e7eb",
      nodes: {
        success: "border-green-500 bg-green-50",
        error: "border-red-500 bg-red-50",
        warning: "border-yellow-500 bg-yellow-50",
        running: "border-blue-500 bg-blue-50 shadow-lg",
        default: "border-gray-300 bg-gray-50"
      },
      text: {
        primary: "text-gray-900",
        secondary: "text-gray-600",
        accent: "text-blue-600"
      },
      panel: {
        background: "bg-white",
        border: "border-gray-200",
        text: "text-gray-900"
      },
      controls: {
        background: "bg-white",
        border: "border-gray-200",
        shadow: "shadow-sm"
      }
    }
  },

  // Glassmorphism Theme
  glass: {
    name: "Glassmorphism",
    dashboard: {
      background: "bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900",
      header: {
        background: "bg-white/10 backdrop-blur-md",
        border: "border-white/20",
        title: "text-white",
        subtitle: "text-white/80",
        button: "bg-white/20 backdrop-blur-md text-white border border-white/30",
        buttonHover: "hover:bg-white/30",
        connectionDot: "bg-green-400 animate-pulse",
        connectionText: "text-green-300"
      },
      cards: {
        background: "bg-white/10 backdrop-blur-md",
        border: "border-white/20",
        text: "text-white",
        shadow: "shadow-lg",
        hover: "hover:bg-white/15"
      },
      tabs: {
        background: "bg-white/10 backdrop-blur-md",
        border: "border-white/20",
        activeTab: "border-purple-400 text-purple-300",
        inactiveTab: "border-transparent text-white/70 hover:text-white hover:border-white/30",
        content: "bg-white/5 backdrop-blur-sm"
      }
    },
    workflow: {
      background: "bg-gradient-to-br from-purple-900 via-blue-900 to-indigo-900",
      gridColor: "#ffffff20",
      nodes: {
        success: "border-green-400/60 bg-white/10 backdrop-blur-md shadow-lg",
        error: "border-red-400/60 bg-white/10 backdrop-blur-md shadow-lg",
        warning: "border-yellow-400/60 bg-white/10 backdrop-blur-md shadow-lg",
        running: "border-purple-400/60 bg-white/15 backdrop-blur-md shadow-xl animate-pulse",
        default: "border-white/30 bg-white/10 backdrop-blur-md shadow-lg"
      },
      text: {
        primary: "text-white",
        secondary: "text-white/80",
        accent: "text-purple-300"
      },
      panel: {
        background: "bg-white/10 backdrop-blur-md",
        border: "border-white/20",
        text: "text-white"
      },
      controls: {
        background: "bg-white/10 backdrop-blur-md",
        border: "border-white/20",
        shadow: "shadow-lg"
      }
    }
  },

  // Gradient Flow Theme
  gradient: {
    name: "Gradient Flow",
    dashboard: {
      background: "bg-gradient-to-br from-pink-900 via-purple-900 to-indigo-900",
      header: {
        background: "bg-gradient-to-r from-purple-800 to-indigo-800",
        border: "border-purple-600",
        title: "text-white",
        subtitle: "text-purple-200",
        button: "bg-gradient-to-r from-pink-500 to-purple-500 text-white",
        buttonHover: "hover:from-pink-600 hover:to-purple-600",
        connectionDot: "bg-pink-400 animate-pulse",
        connectionText: "text-pink-300"
      },
      cards: {
        background: "bg-gradient-to-br from-purple-800/50 to-indigo-800/50",
        border: "border-purple-500/50",
        text: "text-white",
        shadow: "shadow-lg shadow-purple-500/20",
        hover: "hover:shadow-pink-500/30"
      },
      tabs: {
        background: "bg-gradient-to-r from-purple-800/80 to-indigo-800/80",
        border: "border-purple-500/50",
        activeTab: "border-pink-400 text-pink-300",
        inactiveTab: "border-transparent text-purple-200 hover:text-white hover:border-purple-400",
        content: "bg-gradient-to-br from-purple-900/50 to-indigo-900/50"
      }
    },
    workflow: {
      background: "bg-gradient-to-br from-pink-900 via-purple-900 to-indigo-900",
      gridColor: "#a855f7",
      nodes: {
        success: "border-emerald-400 bg-gradient-to-br from-emerald-900/50 to-green-800/50 shadow-lg shadow-emerald-400/20",
        error: "border-red-400 bg-gradient-to-br from-red-900/50 to-pink-800/50 shadow-lg shadow-red-400/20",
        warning: "border-amber-400 bg-gradient-to-br from-amber-900/50 to-orange-800/50 shadow-lg shadow-amber-400/20",
        running: "border-cyan-400 bg-gradient-to-br from-cyan-900/50 to-blue-800/50 shadow-xl shadow-cyan-400/30 animate-pulse",
        default: "border-purple-400 bg-gradient-to-br from-purple-900/50 to-indigo-800/50 shadow-lg"
      },
      text: {
        primary: "text-white",
        secondary: "text-purple-200",
        accent: "text-pink-300"
      },
      panel: {
        background: "bg-gradient-to-br from-purple-800/80 to-indigo-800/80",
        border: "border-purple-500/50",
        text: "text-white"
      },
      controls: {
        background: "bg-gradient-to-br from-purple-800/80 to-indigo-800/80",
        border: "border-purple-500/50",
        shadow: "shadow-lg shadow-purple-500/20"
      }
    }
  }
};

// Theme selector - change this to switch themes
export const CURRENT_THEME: keyof typeof themes = "light"; // Options: "dark", "light", "glass", "gradient" 