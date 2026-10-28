import type { Config } from 'tailwindcss';
import auraPreset from './tailwind.preset';

// Loaded from globals.css via @config. All design values come from the Aura Go preset.
const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [auraPreset as Config],
};
export default config;
