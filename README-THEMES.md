# 🎨 Theme System Documentation

## Overview

The workflow visualization dashboard now includes a comprehensive theme system with 4 beautiful, pre-designed themes. Each theme provides complete styling for both the dashboard interface and the React Flow workflow visualizer.

## Available Themes

### 1. **Dark Neon** (`"dark"`)
- **Style**: Modern dark theme with neon accents
- **Colors**: Deep grays with emerald, cyan, red, and amber highlights
- **Features**: Glow shadows, glassmorphism effects, high contrast
- **Best for**: Professional dark mode environments

### 2. **Clean Light** (`"light"`)
- **Style**: Traditional clean light theme
- **Colors**: White backgrounds with blue, green, red, yellow accents
- **Features**: Minimal shadows, clean borders, high readability
- **Best for**: Traditional business environments, presentations

### 3. **Glassmorphism** (`"glass"`)
- **Style**: Semi-transparent with blur effects
- **Colors**: Purple-blue gradients with white overlays
- **Features**: Backdrop blur, transparent panels, modern aesthetics
- **Best for**: Modern, cutting-edge UI preferences

### 4. **Gradient Flow** (`"gradient"`)
- **Style**: Colorful gradients throughout
- **Colors**: Pink-purple-indigo gradients with vibrant accents
- **Features**: Multi-color gradients, vibrant styling, dynamic feel
- **Best for**: Creative environments, demonstrations

## Quick Start

### Changing the Active Theme

1. **Edit the theme file**:
   ```typescript
   // In src/types/themes.ts
   export const CURRENT_THEME: keyof typeof themes = "dark"; // Change this value
   ```

2. **Available options**:
   - `"dark"` - Dark Neon theme
   - `"light"` - Clean Light theme
   - `"glass"` - Glassmorphism theme
   - `"gradient"` - Gradient Flow theme

3. **Save and reload** - The theme will be applied immediately

### Using the Theme Selector Component

The dashboard includes a `ThemeSelector` component in the header that allows runtime theme switching (currently logs selection to console):

```tsx
import ThemeSelector from '../components/ThemeSelector';

<ThemeSelector onThemeChange={handleThemeChange} />
```

## Theme Structure

Each theme defines styling for two main areas:

### Dashboard Styling
- **Background**: Main page background
- **Header**: Top navigation bar styling
- **Cards**: Service status cards and content panels
- **Tabs**: Navigation tabs and content areas

### Workflow Styling
- **Background**: React Flow canvas background
- **Grid**: Background grid pattern
- **Nodes**: Workflow step nodes (success, error, warning, running, default)
- **Text**: Primary, secondary, and accent text colors
- **Panel**: Status panel styling
- **Controls**: Zoom controls and minimap styling

## Customization

### Creating a Custom Theme

1. **Add your theme to the themes object**:
   ```typescript
   // In src/types/themes.ts
   export const themes: Record<string, Theme> = {
     // ... existing themes
     
     custom: {
       name: "My Custom Theme",
       dashboard: {
         background: "bg-slate-900",
         header: {
           background: "bg-slate-800",
           border: "border-slate-600",
           title: "text-white",
           subtitle: "text-slate-300",
           button: "bg-blue-600 text-white",
           buttonHover: "hover:bg-blue-700",
           connectionDot: "bg-green-400 animate-pulse",
           connectionText: "text-green-300"
         },
         // ... complete the theme definition
       },
       workflow: {
         background: "bg-slate-900",
         gridColor: "#475569",
         // ... complete the workflow styling
       }
     }
   };
   ```

2. **Update the theme selector**:
   ```typescript
   export const CURRENT_THEME: keyof typeof themes = "custom";
   ```

### Modifying Existing Themes

You can modify any existing theme by editing the theme object in `src/types/themes.ts`:

```typescript
// Example: Making the dark theme more purple
themes.dark.dashboard.header.button = "bg-gradient-to-r from-purple-500 to-indigo-500 text-white";
themes.dark.workflow.nodes.success = "border-purple-400 bg-gray-900 shadow-lg shadow-purple-400/20";
```

## Implementation Details

### How Themes Work

1. **Theme Configuration**: All themes are defined in `src/types/themes.ts`
2. **Current Theme**: Set via `CURRENT_THEME` constant
3. **Component Usage**: Components import and use `currentTheme.category.property`
4. **CSS Classes**: Themes use Tailwind CSS classes for styling

### Key Files

- `src/types/themes.ts` - Theme definitions and configuration
- `src/components/WorkflowVisualizer.tsx` - Workflow visualization theming
- `src/app/page.tsx` - Main dashboard theming
- `src/components/ThemeSelector.tsx` - Runtime theme selection

### CSS Class Structure

Themes use Tailwind CSS classes organized by:
- **Background colors**: `bg-*` classes
- **Text colors**: `text-*` classes
- **Border colors**: `border-*` classes
- **Shadow effects**: `shadow-*` classes
- **Hover states**: `hover:*` classes

## Advanced Usage

### Dynamic Theme Switching

To implement runtime theme switching, you could:

1. **Create a theme context**:
   ```tsx
   const ThemeContext = createContext();
   
   export function ThemeProvider({ children }) {
     const [currentTheme, setCurrentTheme] = useState('dark');
     return (
       <ThemeContext.Provider value={{ currentTheme, setCurrentTheme }}>
         {children}
       </ThemeContext.Provider>
     );
   }
   ```

2. **Update components to use context**:
   ```tsx
   const { currentTheme } = useContext(ThemeContext);
   const theme = themes[currentTheme];
   ```

### Theme-Specific Assets

You can extend themes to include:
- Custom fonts
- Background images
- Icon sets
- Animation preferences

### Performance Considerations

- **CSS-in-JS**: Current implementation uses Tailwind classes for optimal performance
- **Bundle Size**: All themes are included in the bundle
- **Runtime Switching**: Consider code splitting for many themes

## Troubleshooting

### Common Issues

1. **Theme not updating**: Ensure you've saved `themes.ts` and reloaded the page
2. **Missing styles**: Check that all required Tailwind classes are available
3. **Console errors**: Verify theme object structure matches the `Theme` interface

### Debugging Tips

1. **Inspect theme object**: `console.log(themes[CURRENT_THEME])`
2. **Check CSS classes**: Use browser dev tools to verify applied classes
3. **Validate theme structure**: Ensure all required properties are defined

## Contributing

When adding new themes:

1. **Follow the existing structure** defined in the `Theme` interface
2. **Test all components** to ensure complete theme coverage
3. **Use consistent naming** for theme keys and descriptions
4. **Document your theme** with appropriate comments

## Examples

### Switching to Light Theme
```typescript
// In src/types/themes.ts
export const CURRENT_THEME: keyof typeof themes = "light";
```

### Using Theme Colors in Custom Components
```tsx
import { themes, CURRENT_THEME } from '../types/themes';

const currentTheme = themes[CURRENT_THEME];

function CustomCard() {
  return (
    <div className={`${currentTheme.dashboard.cards.background} ${currentTheme.dashboard.cards.border} p-4 rounded-lg`}>
      <h3 className={currentTheme.dashboard.cards.text}>Card Title</h3>
    </div>
  );
}
```

---

**Happy theming! 🎨** The theme system gives you complete control over the visual appearance of your workflow dashboard. 