import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * Account-specific IDs come from the environment, never from the repo, so the Expo / Firebase / Play
 * accounts can move to the client later by changing configuration only:
 *   EAS_PROJECT_ID        Expo project id (needed for push tokens and EAS builds)
 *   EXPO_OWNER            Expo account or organisation that owns the project
 *   GOOGLE_SERVICES_JSON  path to the Firebase google-services.json (FCM); the file itself is git-ignored
 * Everything else lives in app.json.
 */
export default ({ config }: ConfigContext): ExpoConfig => {
  const projectId = process.env.EAS_PROJECT_ID;
  const owner = process.env.EXPO_OWNER;
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return {
    ...config,
    name: config.name ?? 'Aura Go Rider',
    slug: config.slug ?? 'aura-go-rider',
    ...(owner ? { owner } : {}),
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
    extra: { ...config.extra, ...(projectId ? { eas: { projectId } } : {}) },
  };
};
