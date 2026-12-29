import Expo
import HomeShortcuts
import React
import UIKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate,
          let factory = appDelegate.reactNativeFactory else {
      return
    }

    // A long press on the app icon launched the app (modules/home-shortcuts).
    if let shortcut = connectionOptions.shortcutItem {
      HomeShortcutInbox.receive(shortcut)
    }

    // So did a link. It has to be in place before React Native starts, which
    // asks for it once.
    connectionOptions.urlContexts.forEach { pass($0.url) }
    connectionOptions.userActivities.forEach { pass($0) }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window

    factory.startReactNative(withModuleName: "main", in: window, launchOptions: appDelegate.launchOptions)
  }

  // iOS gives links to the scene, but Expo and React Native listen for them on
  // the app delegate, so each one is passed along.
  private func pass(_ url: URL) {
    _ = (UIApplication.shared.delegate as? AppDelegate)?.application(UIApplication.shared, open: url)
  }

  private func pass(_ activity: NSUserActivity) {
    _ = (UIApplication.shared.delegate as? AppDelegate)?.application(UIApplication.shared, continue: activity) { _ in }
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    URLContexts.forEach { pass($0.url) }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    pass(userActivity)
  }

  // A shortcut picked with the app already running.
  func windowScene(
    _ windowScene: UIWindowScene,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    HomeShortcutInbox.receive(shortcutItem)
    completionHandler(true)
  }
}
