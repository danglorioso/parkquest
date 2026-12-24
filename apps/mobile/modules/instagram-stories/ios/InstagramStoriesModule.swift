import ExpoModulesCore
import UIKit

// Instagram's Story composer reads its image from the general pasteboard
// under its own keys, then opens from instagram-stories://share. The app ID
// is Meta's public app identifier, not a secret.
public class InstagramStoriesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("InstagramStories")

    AsyncFunction("canShare") { () -> Bool in
      guard let url = URL(string: "instagram-stories://share") else { return false }
      return UIApplication.shared.canOpenURL(url)
    }.runOnQueue(.main)

    // asSticker: false puts the image full screen as the story's background;
    // true places it as a movable sticker over a top-to-bottom gradient.
    AsyncFunction("share") { (appId: String, fileUri: String, asSticker: Bool, topColor: String?, bottomColor: String?, promise: Promise) in
      let fileUrl = fileUri.hasPrefix("file://") ? URL(string: fileUri) : URL(fileURLWithPath: fileUri)
      guard let fileUrl, let data = try? Data(contentsOf: fileUrl) else {
        promise.reject("ERR_IG_FILE", "Couldn't read the image to share.")
        return
      }
      guard let openUrl = URL(string: "instagram-stories://share?source_application=\(appId)"),
            UIApplication.shared.canOpenURL(openUrl) else {
        promise.resolve(false)
        return
      }

      var item: [String: Any] = ["com.instagram.sharedSticker.appID": appId]
      if asSticker {
        item["com.instagram.sharedSticker.stickerImage"] = data
        if let topColor { item["com.instagram.sharedSticker.backgroundTopColor"] = topColor }
        if let bottomColor { item["com.instagram.sharedSticker.backgroundBottomColor"] = bottomColor }
      } else {
        item["com.instagram.sharedSticker.backgroundImage"] = data
      }
      UIPasteboard.general.setItems(
        [item],
        options: [.expirationDate: Date().addingTimeInterval(5 * 60)]
      )
      UIApplication.shared.open(openUrl, options: [:]) { opened in
        promise.resolve(opened)
      }
    }.runOnQueue(.main)
  }
}
