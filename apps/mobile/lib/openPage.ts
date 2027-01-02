import { Linking } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { modalOpened } from '@/lib/modals';

/**
 * Opens a web page in a Safari sheet over the app, so closing it or swiping it
 * down goes back to where you were (Dan, Jan 1, 2027). For nps.gov and the
 * other sites a park's page links to. Maps, phone, and email links still use
 * Linking, since those belong to other apps.
 */
export async function openPage(url: string) {
  const closed = modalOpened({ keep: false, close: () => { WebBrowser.dismissBrowser().catch(() => {}); } });
  try {
    await WebBrowser.openBrowserAsync(url, {
      presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET,
      dismissButtonStyle: 'close',
    });
  } catch {
    // Not a web address Safari's sheet takes: let iOS decide.
    Linking.openURL(url).catch(() => {});
  } finally {
    closed();
  }
}
