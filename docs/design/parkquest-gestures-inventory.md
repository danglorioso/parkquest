# ParkQuest: gesture and shortcut inventory (must keep)

Source: a screen recording of the park page (Acadia, Jul 2026) plus a read of `apps/mobile` at commit `26d6092`. These are deliberate, hand-tuned behaviors. Many of them have long code comments explaining earlier attempts that failed. **The v2.1 redesign must not lose any of them.** When restyling a screen, keep its gesture code and change only the visuals.

Search to find everything: `grep -rn "Gesture\.\|PanResponder\|onLongPress\|setInterval" apps/mobile/app apps/mobile/components`

## Park page (`app/park/[id].tsx`)

| Gesture | Behavior | Notes |
|---|---|---|
| **Auto-advance hero** | The hero photo moves to the next NPS image every **5s** and loops | Paused while the hero is collapsed (scrolled), and when the park has fewer than 2 images. Starts after the first image loads. |
| **Swipe left/right on the hero** | Next / previous photo | Each manual swipe **restarts the 5s timer** (`heroSwipeEpoch`) so an auto-advance never lands right after a swipe. |
| **Thumbnail strip syncs** | The strip under the hero follows the active photo and scrolls to keep it in view; tapping a thumbnail jumps to that photo | Seen in the recording. |
| **Tap the hero / a thumbnail** | Opens the full-screen lightbox | See Lightbox below. |
| **Glass buttons adapt** | ✕ / check / edit / share are `clear` Liquid Glass and take on the brightness and color of the photo behind them as it changes | They look lighter over bright photos and darker over dark ones. Keep this, don't use a fixed tint. |
| **Direction lock on the hero** | A drag on the hero is classified once, as horizontal (change photo) or vertical (drag the sheet), and keeps that classification for the rest of the touch | Stops a wobbly finger from switching between paging and sheet-dragging mid-gesture. |
| **Vertical drag (sheet mode, from the map)** | Drags the park sheet between half and full; scrolling is disabled until the full detent | The custom sheet replaced two native-formSheet attempts (see the code comments). |
| **Left-edge swipe** | Dismisses the park (sheet or page), like iOS swipe-back | A narrow 14pt strip at the left edge that stays clear of the ✕ button. Needs dx > 60 or vx > 0.5. |
| **Scroll** | Collapses the hero into the sticky blurred header; pulling down past the top stretches it back | See `parkquest-interactions-to-keep.md` §2. |

## Tab bar (`components/FloatingTabBar.tsx`)

- **Drag across the bar** to scrub between tabs: the glass bubble follows your finger, with a selection haptic on each tab.
- **Press and hold the active tab:** the glass bubble swells (the "droplet") and settles back on release. It's a real `GlassView` inside the bar's shared `GlassContainer`, so the materials merge the way Apple's tab bar does.
- **Drag onto the + slot:** opens Log a visit, with a medium haptic.

## Segmented controls (`components/GlassScrubTabs.tsx`)

- **Drag across segments:** the selection follows your finger continuously, like iOS Camera's mode strip. Built on gesture-handler and reanimated after an earlier PanResponder version stuttered.
- **Tap a segment:** selects it.

## Image lightbox (`components/ImageLightbox.tsx`)

- **Pinch** to zoom, **pan** while zoomed, **double-tap** to zoom in or out, **swipe down** to dismiss (the background fades as you drag), and **single tap** to toggle the controls. These are combined as `Simultaneous(pinch, pan, dismissPan, Exclusive(doubleTap, tap))`.

## Passport (`components/PassportBackdrop.tsx`)

- **Left-edge swipe to close.** It's an overlay rather than a pushed screen, so this rebuilds iOS swipe-back by hand: a narrow strip, activeOffsetX 15, and it gives way to vertical scrolling.
- The **tilt / holographic shine** (`HolographicShine.tsx`) is driven by device motion.

## Posts (`components/PostCard.tsx`)

- **Long-press the like count:** shows who liked the post.
- **Comment/detail sheet:** swipe down to dismiss, but only when scrolled to the top (`scrollY <= 0 && dy > 6`).

## Notifications (`components/NotificationCenter.tsx`)

- **Swipe a row left:** reveals an **Unread** action (the row settles open), or dismisses it.
- **Swipe the sheet down:** closes it.

## Other sheets

- `MapDetailsSheet.tsx` and similar sheets: **swipe down to dismiss.** The slide animation carries on from wherever the finger let go, so it doesn't jump.

## Haptics already in use

- Selection ticks while scrubbing the tab bar and segmented controls.
- Medium impact when opening Log a visit from the tab bar.
- Keep these, and extend them as described in `parkquest-native-ios-patterns.md` §3.

## Web equivalents (for parity)

- **Park hero carousel:** auto-advance every 5s, with ‹ › arrows on hover, trackpad horizontal swipe, ←/→ keys when focused, and the timer resetting on manual navigation. It pauses on hover and when scrolled out of view.
- **Thumbnail strip:** synced, and clicking a thumbnail opens the lightbox (the web already has `LightboxModal`).
- **Lightbox:** ←/→, Esc to close, scroll or pinch to zoom.
- **Panels and modals:** Esc closes them and ⌘K opens search (already on web).
- **Segmented controls:** keyboard ←/→.

## Rule for the v2.1 redesign

Each component above keeps its gesture logic exactly. Visual changes (tokens, glass, layout) wrap around it. If a redesigned layout moves an element (for example, the thumbnail strip, or new guide blocks on the park page), make sure the gesture's hit areas and claiming order still work. For example, the edge-swipe strip must stay clear of new buttons.
