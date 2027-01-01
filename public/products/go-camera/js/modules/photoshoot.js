const KEY = "go-camera-photoshoot";
const DEFAULT_PLAN = { interval: 5, duration: 5, steps: Array(5).fill("photo") };

export function createPhotoshoot({ ensureCamera, camera, recorder, saveCapture, message, report }) {
  let plan = structuredClone(DEFAULT_PLAN);
  let running = false;
  let cancelled = false;
  let wake = null;
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? JSON.parse(raw) : null;
    if (saved && Array.isArray(saved.steps) && saved.steps.length === 5 &&
        saved.steps.every(step => ["photo", "video", "slow-video"].includes(step)) &&
        Number.isFinite(saved.interval) && saved.interval >= 0 && saved.interval <= 60 &&
        Number.isFinite(saved.duration) && saved.duration >= 1 && saved.duration <= 60) plan = saved;
  } catch (error) {
    console.warn("[Go Camera] Photoshoot settings unavailable:", error);
  }

  const dialog = document.createElement("dialog");
  dialog.className = "command-book photoshoot-setup";
  dialog.innerHTML = `<h2>Photoshoot setup</h2>
    <p>Choose five steps. Videos use the duration below; the interval is the pause between steps.</p>
    <div class="photoshoot-steps"></div>
    <label>Pause between steps (seconds) <input name="interval" type="number" min="0" max="60" step="1"></label>
    <label>Video duration (seconds) <input name="duration" type="number" min="1" max="60" step="1"></label>
    <div class="photoshoot-buttons"><button type="button" data-action="save">Save setup</button>
    <button type="button" data-action="start">Save and start</button>
    <button type="button" data-action="close">Close</button></div>`;
  const steps = dialog.querySelector(".photoshoot-steps");
  for (let i = 0; i < 5; i++) {
    const label = document.createElement("label");
    label.textContent = `Step ${i + 1} `;
    const select = document.createElement("select");
    select.name = `step${i + 1}`;
    select.innerHTML = '<option value="photo">Photo</option><option value="video">Video</option><option value="slow-video">Slow-motion video</option>';
    label.append(select);
    steps.append(label);
  }
  document.body.append(dialog);

  function persist(next) {
    localStorage.setItem(KEY, JSON.stringify(next));
    plan = next;
  }

  function open() {
    dialog.querySelector('[name="interval"]').value = plan.interval;
    dialog.querySelector('[name="duration"]').value = plan.duration;
    plan.steps.forEach((value, i) => { dialog.querySelector(`[name="step${i + 1}"]`).value = value; });
    dialog.showModal();
  }

  function save() {
    const interval = Number(dialog.querySelector('[name="interval"]').value);
    const duration = Number(dialog.querySelector('[name="duration"]').value);
    if (!Number.isFinite(interval) || interval < 0 || interval > 60 ||
        !Number.isFinite(duration) || duration < 1 || duration > 60) {
      throw new Error("Choose a pause from 0 to 60 seconds and a video duration from 1 to 60 seconds.");
    }
    persist({ interval, duration, steps: Array.from({ length: 5 }, (_, i) =>
      dialog.querySelector(`[name="step${i + 1}"]`).value) });
  }

  function wait(ms) {
    return new Promise(resolve => {
      const timer = setTimeout(() => { wake = null; resolve(); }, ms);
      wake = () => { clearTimeout(timer); wake = null; resolve(); };
    });
  }

  async function run() {
    if (running) throw new Error("A photoshoot is already running.");
    running = true;
    cancelled = false;
    const current = structuredClone(plan);
    try {
      await ensureCamera();
      if (camera.recording) throw new Error("Stop recording before starting a photoshoot.");
      for (let i = 0; i < current.steps.length && !cancelled; i++) {
        message(`Photoshoot: ${current.steps[i]} ${i + 1} of 5`);
        if (current.steps[i] === "photo") {
          await saveCapture(await camera.takePhoto(), "photo");
        } else {
          const previousMode = camera.creativeMode || "standard";
          const slow = current.steps[i] === "slow-video";
          const desiredMode = slow ? "slow-motion" : previousMode === "slow-motion" ? "standard" : previousMode;
          try {
            if (desiredMode !== previousMode) {
              if (previousMode === "portrait") await camera.setCreativeMode("standard");
              await camera.setCreativeMode(desiredMode);
            }
            await recorder.start();
            if (!cancelled) await wait(current.duration * 1000);
            if (recorder.isRecording()) await recorder.stop();
            else if (!cancelled) throw new Error("Photoshoot recording was stopped early.");
          } finally {
            if (desiredMode !== previousMode && camera.creativeMode !== previousMode) {
              if (previousMode === "portrait") await camera.setCreativeMode("standard");
              await camera.setCreativeMode(previousMode);
            }
          }
        }
        if (i < 4 && !cancelled) await wait(current.interval * 1000);
      }
      message(cancelled ? "Photoshoot cancelled." : "Photoshoot complete.");
    } finally {
      running = false;
      wake = null;
    }
  }

  function start() {
    if (running) throw new Error("A photoshoot is already running.");
    run().catch(report);
  }

  dialog.addEventListener("click", event => {
    const action = event.target.dataset.action;
    try {
      if (action === "close") dialog.close();
      if (action === "save" || action === "start") {
        save();
        dialog.close();
        if (action === "start") start();
      }
    } catch (error) { report(error); }
  });
  return {
    open,
    start,
    cancel() {
      if (!running) throw new Error("No photoshoot is running.");
      cancelled = true;
      wake?.();
    },
    setStep(number, type) {
      const stepType = ["slow motion", "slow motion video", "slow video"].includes(type) ? "slow-video" : type;
      if (!Number.isInteger(number) || number < 1 || number > 5 || !["photo", "video", "slow-video"].includes(stepType)) {
        throw new Error("Choose a photoshoot step from 1 to 5 and photo, video or slow motion video.");
      }
      const steps = [...plan.steps];
      steps[number - 1] = stepType;
      persist({ ...plan, steps });
      message(`Photoshoot step ${number}: ${stepType}`);
    },
    setTiming(field, number) {
      const minimum = field === "duration" ? 1 : 0;
      if (!["interval", "duration"].includes(field) || !Number.isFinite(number) || number < minimum || number > 60) {
        throw new Error(`Choose ${field} from ${minimum} to 60 seconds.`);
      }
      persist({ ...plan, [field]: number });
      message(`Photoshoot ${field}: ${number} seconds`);
    }
  };
}
