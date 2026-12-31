import qrcode from 'qrcode-generator';
import { h } from './dom';

export function qrCode(text: string): HTMLElement {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const box = h('div', { className: 'qr', role: 'img', 'aria-label': 'QR code to join this game' });
  box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true });
  return box;
}

/** Reads a game code from a scanned link or from what somebody typed. */
export function codeFrom(text: string): string | null {
  const match = /#j=([a-z0-9]+)/i.exec(text) ?? /^\s*([a-z0-9]{6})\s*$/i.exec(text);
  return match ? match[1].toUpperCase() : null;
}

/** Shows the camera in `video` until a game's QR code is seen. Returns a function that stops it. */
export async function scan(video: HTMLVideoElement, found: (code: string) => void): Promise<() => void> {
  const [{ default: jsQR }, stream] = await Promise.all([
    import('jsqr'),
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }),
  ]);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true })!;
  video.srcObject = stream;
  void video.play();
  const stop = () => {
    clearInterval(timer);
    stream.getTracks().forEach((track) => track.stop());
  };
  const timer = setInterval(() => {
    if (!video.videoWidth) return;
    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = video.videoWidth * scale;
    canvas.height = video.videoHeight * scale;
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    const image = context.getImageData(0, 0, canvas.width, canvas.height);
    const code = codeFrom(jsQR(image.data, image.width, image.height)?.data ?? '');
    if (code) {
      stop();
      found(code);
    }
  }, 150);
  return stop;
}
