# Go Time Studio

Open a photo or video with **Import Media**, or choose **Open Gallery** to open
media saved by Go Camera in the same browser and site. Gallery items are
numbered; say “view 2” to open a photo, video or voice note. The editor works on
one item at a time; opening another replaces the current workspace. Original
gallery files are not changed.

Photos and videos support crop, rotate, text (fonts, colors, drag to move),
filters, adjustments and Undo/Redo. Videos can also be split, trimmed and have
clips deleted. Export downloads a PNG, or re-records the kept clips as a video.

Limitations:

- Video export runs in real time; keep the tab visible.
- Safari/iOS does not support canvas filters, so filters and adjustments may not
  appear there.
- Zoom and fade affect the preview only.

| Area | Example phrases |
| --- | --- |
| Gallery | open gallery, show videos, view 3, show photo 1, show video 2, close gallery |
| Video | play video, pause, split, split at 2 seconds, delete clip 2, trim start here, reset clips |
| Crop | crop square, crop wide, crop 58 percent, crop negative 20 percent, apply crop |
| Text | add text hello, bigger text, change font to bebas, text color red, move text to top |
| Filters | black and white, apply noir filter, next filter, set brightness to 120 |
| General | switch to filters, undo, redo, export photo, export video |

Use the book button to browse and search the available commands. The camera's
book button is inside its camera controls menu. In Studio, connect up to four
commands with “and”, “then”, or “and then”; they execute in order and stop if
one fails. For example, say “crop square and then apply crop”. Crop percentages
resize the current selection around its center: positive shrinks, negative
expands, and the selection must remain inside the image. Apply the crop to keep
the change. “Zoom 58 percent” sets hardware zoom within its supported range;
“zoom negative 20 percent” decreases it by 20% of that range. Hardware zoom
and front/rear cameras depend on the device.

The gallery sort menu remembers newest, oldest, or name order on this device;
the same preference is available in camera settings. Displayed card numbers
follow the current order and filter.

Open a photo and press **Rename**, or say “rename photo to Family Trip” for the
open or singly selected photo, or “rename photo 2 to Family Trip” for a numbered
photo. Renaming changes its saved name, not the image. Go Camera settings also
offer light, dark and custom colors and an installed font family; these choices
are saved in the browser and shared with Studio.

The camera's
Photoshoot setup configures five photo or video steps, a pause between steps,
and video duration; the default is five photos with five-second pauses.
Say “photoshoot” to start or “cancel photoshoot” to stop. For example, say
“set photoshoot step two to video” or “set photoshoot interval to ten seconds”.
Cinema mode applies a color grade to photos and videos and needs a visible tab
while recording. Portrait mode requires browser and camera support for hardware
background blur. Panorama stitches two to five overlapping photos; it may ask
you to retake frames if it cannot align them. Quick Edit in the gallery can
rotate, square-crop, filter and save a separate copy of a photo.
Slow motion records at 50 fps or faster and then renders video and audio at
half speed; it requires compatible camera/browser support and a visible tab.
If rendering fails, the original recording is saved. Photoshoot can include
slow-motion video steps. Other advanced camera modes remain unimplemented.
The speech-language selector offers basic camera and editor commands in 30
languages; open the command book for the exact translated phrases. Most advanced
phrases are currently English-only. Recognition language availability depends
on the browser and its speech service.
Fullscreen may require tapping its button because browsers restrict voice-initiated
fullscreen.

If voice commands are enabled in Go Camera, Studio resumes them when microphone
access has already been granted. Use **Start Voice** or **Stop Voice** to change
the shared preference. Camera and microphone permissions are managed by the
browser; it may ask again if access expires or is revoked. Speech recognition
requires a supported browser, a secure context (HTTPS or localhost), and may
need a network connection. The command phrases and action definitions are in
`data/commands` and `data/actions`.

## Two-word commands

Common actions work as a verb and a noun: **delete**, **save**, **open**,
**take** and **record** (for example “take photo”, “save work”, “delete clip”).
In the command book (📖), open **Your two-word commands** to register your own
pair, such as “delete picture”. A pair can only point to a built-in action of the
same verb, and is stored in this browser for the camera and editor separately.
Camera deletions still ask for confirmation.

## Editing shortcuts

The quick bar offers auto enhance, compare original, reset all and snapshot.
Keys: Space play/pause, S split, Delete removes the selected text or clip, C crop,
T text, Enter apply crop, Esc select, Ctrl/Cmd+Z undo, Ctrl/Cmd+Y redo.

Run the tests from the repository root with:

```sh
node --test public/products/go-camera/editor/tests/*.test.js
```
