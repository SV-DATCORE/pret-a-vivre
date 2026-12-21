// Effet fenêtre : la perspective suit la tête (caméra), l'inclinaison du téléphone ou la souris.
import { clamp } from '../core/sdf.js';

const FACE = 0.15, DISTANCE = 0.6, REACH = { x: 0.42, y: 0.26 }, TILT = 32;
const CENTER = { x: 0, y: 0, z: 1 };

// Position de l'œil déduite du visage : boîte en fractions de l'image, largeur de référence à l'activation.
export function eyeFromFace({ xCenter, yCenter, width }, aspect, reference) {
  const side = (FACE / DISTANCE) / Math.max(0.04, width);
  return {
    x: clamp((0.5 - xCenter) * side * 1.35, -REACH.x * 1.4, REACH.x * 1.4),
    y: clamp(((0.5 - yCenter) * side * 1.35) / aspect, -REACH.y * 1.4, REACH.y * 1.4),
    z: clamp(reference / Math.max(0.04, width), 0.62, 1.6),
  };
}

async function openTracker(onFace) {
  await new Promise((resolve, reject) => { if (window.FaceDetection) { resolve(); return; } document.head.append(Object.assign(document.createElement('script'), { src: './visage/face_detection.js', onload: resolve, onerror: () => reject(new Error('Le suivi du visage n’a pas pu être chargé.')) })); });
  const detector = new window.FaceDetection({ locateFile: (file) => `./visage/${file}` });
  detector.setOptions({ model: 'short', minDetectionConfidence: 0.5 });
  detector.onResults((r) => onFace(r.detections[0]?.boundingBox ?? null));
  return detector;
}

export function createWindowMode({ rig, canvas, onLost, onChange }) {
  let on = false, video = null, stream = null, detector = null, reference = null, tilt = null, session = 0, listening = false, retryTilt = null;
  const notify = () => onChange?.();
  const point = (e) => { if (!on || stream || tilt || e.pointerType === 'touch') return; rig.setEye({ x: ((e.clientX / innerWidth) * 2 - 1) * REACH.x, y: (1 - (e.clientY / innerHeight) * 2) * REACH.y, z: 1 }); };
  const lean = (e) => {
    if (!on || (stream && reference !== null) || e.gamma == null || e.beta == null) return;
    tilt ??= { beta: e.beta, gamma: e.gamma };
    rig.setEye({ x: clamp((e.gamma - tilt.gamma) / TILT, -1, 1) * REACH.x, y: clamp((e.beta - tilt.beta) / TILT, -1, 1) * REACH.y, z: 1 });
  };
  const clearRetry = () => {
    if (!retryTilt) return;
    ['touchend', 'click'].forEach((t) => removeEventListener(t, retryTilt, { capture: true }));
    retryTilt = null;
  };
  const listenTilt = () => {
    if (listening || !on) return;
    listening = true;
    clearRetry();
    addEventListener('deviceorientation', lean);
  };
  const requestTilt = async () => {
    if (typeof DeviceOrientationEvent === 'undefined' || !on || listening) return;
    const ask = DeviceOrientationEvent.requestPermission;
    if (!ask) { listenTilt(); return; }
    try {
      if ((await ask.call(DeviceOrientationEvent)) === 'granted' && on) listenTilt();
    } catch {
      // Sur iOS, requestPermission exige un geste utilisateur : on réessaie au premier toucher.
      if (!retryTilt && on) {
        retryTilt = () => {
          clearRetry();
          if (on && !listening) ask.call(DeviceOrientationEvent).then((r) => { if (r === 'granted' && on) listenTilt(); }).catch(() => {});
        };
        ['touchend', 'click'].forEach((t) => addEventListener(t, retryTilt, { capture: true }));
      }
    }
  };
  addEventListener('pointermove', point);
  // Page mise de côté par le navigateur : la caméra s'éteint, et on le dira au retour.
  let paused = false;
  addEventListener('pagehide', () => { paused = Boolean(stream); closeCamera(); rig.setEye(CENTER); notify(); });
  addEventListener('pageshow', (e) => { if (e.persisted && paused) onLost(); paused = false; });
  // `session` change à chaque arrêt : un démarrage encore en attente sait alors qu'il n'est plus voulu.
  const closeCamera = () => { session += 1; stream?.getTracks().forEach((t) => t.stop()); stream = null; video = null; detector?.close().catch(() => {}); detector = null; reference = null; };
  const onFace = (box) => { if (!box || !on || !video) return; reference ??= box.width; rig.setEye(eyeFromFace(box, video.videoWidth / video.videoHeight, reference)); };
  const watch = async (mine) => {
    while (mine === session) { if (video.readyState >= 2) await detector.send({ image: video }); await new Promise((r) => requestAnimationFrame(r)); }
  };
  return {
    get camera() { return Boolean(stream); },
    async start() {
      on = true; canvas.classList.add('fenetre');
      await requestTilt();
      notify();
    },
    // Demande la webcam. L'image est analysée ici même et n'est ni envoyée ni gardée.
    async startCamera() {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Aucune caméra n’est accessible depuis cette page.');
      closeCamera();
      const mine = session, gone = () => mine !== session;
      let opened = null;
      try { opened = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }); } catch { if (gone()) return; notify(); throw new Error('La caméra n’a pas été autorisée. L’effet fenêtre continue avec l’inclinaison ou la souris.'); }
      if (gone()) { opened.getTracks().forEach((t) => t.stop()); return; }
      stream = opened;
      notify();
      // Caméra débranchée ou suivi en panne : on éteint tout et on le dit.
      const lose = () => { if (gone()) return; closeCamera(); rig.setEye(CENTER); notify(); onLost(); };
      opened.getVideoTracks()[0].addEventListener('ended', lose);
      try {
        video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: stream });
        video.setAttribute('playsinline', ''); video.setAttribute('muted', '');
        await video.play();
        const tracker = await openTracker(onFace);
        if (gone()) { tracker.close().catch(() => {}); return; }
        detector = tracker;
        watch(mine).catch(lose);
      } catch (e) { if (gone()) return; closeCamera(); notify(); throw e; }
    },
    stopCamera() { const had = Boolean(stream); closeCamera(); if (had) rig.setEye(CENTER); notify(); },
    stop() { on = false; tilt = null; listening = false; clearRetry(); canvas.classList.remove('fenetre'); removeEventListener('deviceorientation', lean); closeCamera(); rig.setEye(CENTER); notify(); },
  };
}
