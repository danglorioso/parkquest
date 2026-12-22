import ExpoModulesCore
import QuartzCore
import UIKit

// Keyframe loops that Core Animation plays in the render server, instead of
// being stepped from the main thread every frame. Reanimated and React
// Native's native driver both step on the main thread, so they freeze for as
// long as it's busy (the launch screen's sun stalled mid-arc while the app's
// first screen was built underneath it). These keep moving, the way a system
// spinner does.
public class CoreAnimationLoopModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CoreAnimationLoop")

    // Starts every view in the group from the same instant. A view that joins
    // the group later, or gets new keyframes, keeps to that clock.
    AsyncFunction("start") { (group: String) in
      LoopClock.start(group)
    }.runOnQueue(.main)

    // Removes the group's animations, leaving each view at its resting style.
    AsyncFunction("stop") { (group: String) in
      LoopClock.stop(group)
    }.runOnQueue(.main)

    View(CoreAnimationLoopView.self) {
      Prop("group") { (view: CoreAnimationLoopView, value: String) in
        view.group = value
      }
      Prop("keyTimes") { (view: CoreAnimationLoopView, value: [Double]) in
        view.keyTimes = value
      }
      Prop("opacity") { (view: CoreAnimationLoopView, value: [Double]?) in
        view.opacityValues = value
      }
      Prop("translateX") { (view: CoreAnimationLoopView, value: [Double]?) in
        view.translateX = value
      }
      Prop("translateY") { (view: CoreAnimationLoopView, value: [Double]?) in
        view.translateY = value
      }
      // Milliseconds.
      Prop("duration") { (view: CoreAnimationLoopView, value: Double) in
        view.duration = value / 1000
      }
      // How far into the loop it starts, as a fraction of the loop.
      Prop("timeOffset") { (view: CoreAnimationLoopView, value: Double) in
        view.timeOffset = value
      }
      OnViewDidUpdateProps { (view: CoreAnimationLoopView) in
        view.update()
      }
    }
  }
}

// Main thread only: the module's functions run on the main queue, and view
// props are set there.
enum LoopClock {
  private static var starts: [String: CFTimeInterval] = [:]
  private static let views = NSHashTable<CoreAnimationLoopView>.weakObjects()

  static func register(_ view: CoreAnimationLoopView) {
    views.add(view)
  }

  static func startTime(of group: String) -> CFTimeInterval? {
    starts[group]
  }

  static func start(_ group: String) {
    guard !group.isEmpty, starts[group] == nil else { return }
    starts[group] = CACurrentMediaTime()
    for view in views.allObjects where view.group == group {
      view.update()
    }
  }

  static func stop(_ group: String) {
    guard starts.removeValue(forKey: group) != nil else { return }
    for view in views.allObjects where view.group == group {
      view.update()
    }
  }
}

final class CoreAnimationLoopView: ExpoView {
  var group = ""
  var keyTimes: [Double] = []
  var opacityValues: [Double]?
  var translateX: [Double]?
  var translateY: [Double]?
  var duration: Double = 0
  var timeOffset: Double = 0

  // What's on the layer now, so a re-render with the same values doesn't
  // restart the loop.
  private struct Applied: Equatable {
    let start: CFTimeInterval?
    let keyTimes: [Double]
    let opacity: [Double]?
    let translateX: [Double]?
    let translateY: [Double]?
    let duration: Double
    let timeOffset: Double
  }
  private var applied: Applied?

  private static let keyPaths = ["opacity", "transform.translation.x", "transform.translation.y"]

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    LoopClock.register(self)
  }

  func update() {
    let start = LoopClock.startTime(of: group)
    let next = Applied(
      start: start, keyTimes: keyTimes, opacity: opacityValues,
      translateX: translateX, translateY: translateY,
      duration: duration, timeOffset: timeOffset
    )
    if next == applied { return }
    applied = next

    for keyPath in Self.keyPaths {
      layer.removeAnimation(forKey: "loop." + keyPath)
    }
    guard let start, duration > 0, keyTimes.count >= 2 else { return }
    add("opacity", opacityValues, start)
    add("transform.translation.x", translateX, start)
    add("transform.translation.y", translateY, start)
  }

  private func add(_ keyPath: String, _ values: [Double]?, _ start: CFTimeInterval) {
    guard let values, values.count == keyTimes.count else { return }
    let animation = CAKeyframeAnimation(keyPath: keyPath)
    animation.values = values.map { NSNumber(value: $0) }
    animation.keyTimes = keyTimes.map { NSNumber(value: $0) }
    animation.calculationMode = .linear
    animation.duration = duration
    animation.repeatCount = .infinity
    // Every view in the group counts from the same instant.
    animation.beginTime = layer.convertTime(start, from: nil)
    animation.timeOffset = timeOffset * duration
    // Kept if the app goes to the background and comes back.
    animation.isRemovedOnCompletion = false
    layer.add(animation, forKey: "loop." + keyPath)
  }
}
