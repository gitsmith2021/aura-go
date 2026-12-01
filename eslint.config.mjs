// Root lint config for packages/* (apps have their own: Next and Expo presets)
import tseslint from 'typescript-eslint';
export default tseslint.config(
  { ignores: ['**/node_modules/**', '**/dist/**', '**/database.types.ts'] },
  ...tseslint.configs.recommended,
);
