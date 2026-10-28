import { Stack } from 'expo-router';
import { color } from '@aurago/shared';

export default function AuthLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.surface.canvas } }} />;
}
