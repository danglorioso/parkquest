import { Platform } from 'react-native';
import { CLIENT_PLATFORM_HEADER } from '@parkquest/types';

// Which device this is, sent with API requests so the server can record where
// an account was made (user_profiles.signup_platform; Dan, Dec 19). iPads
// (and Macs running the iPad app) say ipad.
const CLIENT_PLATFORM = Platform.OS === 'ios' ? (Platform.isPad ? 'ipad' : 'iphone') : Platform.OS;

export const CLIENT_HEADERS: Record<string, string> = { [CLIENT_PLATFORM_HEADER]: CLIENT_PLATFORM };
