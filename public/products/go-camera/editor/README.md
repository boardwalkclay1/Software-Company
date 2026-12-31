# Go Time Studio

Open a photo or video with **Import Media**, or choose **Open Gallery** to open
media saved by Go Camera in the same browser and site. The editor works on one
item at a time; opening another replaces the current workspace. Original gallery
files are not changed. Export downloads the edited photo as a PNG.

For photos, use Rotate, Adjust, Filters, layers, and Undo/Redo. Select a layer in
the Layers panel before using layer voice commands. Video playback, seeking,
speed, and volume controls affect the preview only. Video clip editing, video
export, project export, crop, and text editing are not connected yet.

Choose **Start Voice** and allow microphone access to use voice commands. Speech
recognition requires a supported browser and a secure context (HTTPS or
localhost); availability depends on the browser and its speech service. Choose
**Stop Voice** to stop listening. For example, say “rotate left”, “set brightness
to one hundred twenty”, “undo”, or “export photo”. The command phrases and action
definitions are in `data/commands` and `data/actions`.

Run the focused command tests from the repository root with:

```sh
node --test public/products/go-camera/editor/tests/commands.test.js
```
