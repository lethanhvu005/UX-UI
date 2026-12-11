import { readFileSync } from 'node:fs';

const google = JSON.parse(readFileSync(new URL('./src/config/google.json', import.meta.url), 'utf8'));
const pluginName = '@react-native-google-signin/google-signin';

export default ({ config }) => {
  // OAuth client IDs identify the app and are public configuration. Gemini's
  // private API key is never copied into Expo's public config or JS bundle.
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || google.iosClientId;
  const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || google.webClientId;
  const localApi = process.env.GREENSTEPS_LOCAL_API === '1';
  return {
    ...config,
    scheme: 'greensteps',
    ios: {
      ...config.ios,
      bundleIdentifier: google.iosBundleIdentifier,
      infoPlist: {
        ...config.ios?.infoPlist,
        GIDClientID: iosClientId,
        GIDServerClientID: webClientId,
        NSLocalNetworkUsageDescription: 'GreenSteps kết nối máy chủ phát triển trên máy tính cùng mạng Wi-Fi.',
        NSAppTransportSecurity: {
          ...config.ios?.infoPlist?.NSAppTransportSecurity,
          NSAllowsLocalNetworking: true,
          NSAllowsArbitraryLoads: localApi,
        },
      },
    },
    plugins: [
      ...(config.plugins || []).filter(plugin => (Array.isArray(plugin) ? plugin[0] : plugin) !== pluginName),
      [pluginName, { iosUrlScheme: iosClientId.split('.').reverse().join('.') }],
    ],
    extra: { ...config.extra, google: { iosClientId, webClientId } },
  };
};
