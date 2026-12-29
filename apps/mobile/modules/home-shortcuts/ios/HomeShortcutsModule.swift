import ExpoModulesCore
import UIKit

// The menu from a long press on the app's Home Screen icon. iOS hands the
// pick to the scene delegate (ios/ParkQuest/SceneDelegate.swift), which passes
// it to HomeShortcutInbox. When the pick launches the app, that's well before
// JavaScript is running, so the inbox keeps it until something takes it.
public class HomeShortcutsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("HomeShortcuts")

    Events("onShortcut")

    OnStartObserving {
      HomeShortcutInbox.onArrival = { [weak self] in
        self?.sendEvent("onShortcut", [:])
      }
    }

    OnStopObserving {
      HomeShortcutInbox.onArrival = nil
    }

    // Replaces the whole menu. iOS remembers it between launches.
    AsyncFunction("set") { (items: [ShortcutRecord]) in
      UIApplication.shared.shortcutItems = items.map { item in
        UIApplicationShortcutItem(
          type: item.id,
          localizedTitle: item.title,
          localizedSubtitle: nil,
          icon: item.symbol.map { UIApplicationShortcutIcon(systemImageName: $0) }
        )
      }
    }.runOnQueue(.main)

    // The last pick, once.
    AsyncFunction("take") { () -> String? in
      HomeShortcutInbox.take()
    }.runOnQueue(.main)
  }
}

struct ShortcutRecord: Record {
  @Field var id: String = ""
  @Field var title: String = ""
  @Field var symbol: String?
}

// Main thread only: the scene delegate and the module's functions run there.
public enum HomeShortcutInbox {
  private static var pending: String?
  static var onArrival: (() -> Void)?

  public static func receive(_ item: UIApplicationShortcutItem) {
    pending = item.type
    onArrival?()
  }

  static func take() -> String? {
    defer { pending = nil }
    return pending
  }
}
