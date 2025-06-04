# Visualization Dashboard

A modern, beautiful data visualization and analytics platform built with Next.js 15, TypeScript, and Tailwind CSS.

## Features

✨ **Modern UI/UX**
- Clean, responsive dashboard design
- Dark/light mode support
- Beautiful gradient elements and animations
- Mobile-first responsive layout

📊 **Data Visualization**
- Interactive bar charts for revenue trends
- Circular progress charts for user distribution
- Metric cards with trend indicators
- Real-time activity feed

🎯 **User Experience**
- Intuitive navigation with tab switching
- Hover effects and smooth transitions
- Professional color scheme
- Accessibility-focused design

## Tech Stack

- **Framework**: Next.js 15 with App Router
- **Language**: TypeScript
- **Styling**: Tailwind CSS v4
- **Font**: Geist Sans & Geist Mono
- **Package Manager**: pnpm

## Getting Started

### Prerequisites

Make sure you have Node.js 18+ and pnpm installed on your system.

### Installation

The project is already set up! To start the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

### Available Scripts

- `pnpm dev` - Start development server with Turbopack
- `pnpm build` - Build the application for production
- `pnpm start` - Start the production server
- `pnpm lint` - Run ESLint for code quality

## Project Structure

```
src/
├── app/
│   ├── globals.css      # Global styles and Tailwind imports
│   ├── layout.tsx       # Root layout with fonts and metadata
│   └── page.tsx         # Main dashboard page component
├── components/          # (Create for reusable components)
└── lib/                 # (Create for utilities and helpers)
```

## Dashboard Features

### 🎯 **Overview Tab**
- Key performance metrics cards
- Revenue trend visualization
- User distribution chart
- Recent activity feed

### 📈 **Analytics Tab**
- Coming soon - Advanced analytics

### 📋 **Reports Tab**
- Coming soon - Report generation

### ⚙️ **Settings Tab**
- Coming soon - Dashboard configuration

## Customization

### Adding New Metrics
Update the `metrics` array in `src/app/page.tsx`:

```typescript
const metrics = [
  { title: 'Your Metric', value: '1,234', change: '+5%', trend: 'up' },
  // Add more metrics...
];
```

### Modifying Chart Data
Update the `chartData` array for the bar chart:

```typescript
const chartData = [
  { month: 'Jan', value: 400 },
  // Add more data points...
];
```

### Styling
- Primary colors: Blue (#3B82F6) to Purple (#8B5CF6) gradient
- All styling uses Tailwind CSS classes
- Dark mode is automatically supported

## Development

This project uses:
- **ESLint** for code quality
- **TypeScript** for type safety
- **Tailwind CSS** for styling
- **Next.js App Router** for routing

## Contributing

1. Make your changes
2. Test thoroughly
3. Ensure TypeScript and ESLint pass
4. Submit your improvements

## License

This project is open source and available under the [MIT License](LICENSE).

---

Built with ❤️ using Next.js and modern web technologies.
