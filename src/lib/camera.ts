export type CameraFailure = "denied" | "missing" | "insecure" | "busy" | "unknown";

export function cameraFailure(error: unknown): CameraFailure {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") return "denied";
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") return "missing";
  if (name === "NotReadableError" || name === "TrackStartError" || name === "AbortError") return "busy";
  if (!window.isSecureContext) return "insecure";
  if (!navigator.mediaDevices?.getUserMedia) return "missing";
  return "unknown";
}

export function cameraHelp(reason: CameraFailure): string {
  if (reason === "denied") {
    return "No hay permiso de cámara. En iPhone: Ajustes → Safari → Cámara, o el ícono aA de la barra y luego Ajustes del sitio. En Android: el candado junto a la dirección → Permisos → Cámara. También puedes elegir una foto de la galería o escribir el código.";
  }
  if (reason === "missing") {
    return "Este teléfono no mostró una cámara disponible. Puedes elegir una foto de la galería o escribir el código de barras.";
  }
  if (reason === "insecure") {
    return "La cámara solo funciona en una página segura (https). Puedes elegir una foto de la galería o escribir el código.";
  }
  if (reason === "busy") {
    return "La cámara está ocupada por otra aplicación. Ciérrala e inténtalo de nuevo, o usa la galería.";
  }
  return "No se pudo abrir la cámara. Puedes elegir una foto de la galería o escribir el código.";
}

export async function startCamera(video: HTMLVideoElement): Promise<MediaStream> {
  if (!window.isSecureContext) throw new DOMException(" insecure", "SecurityError");
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("missing", "NotFoundError");
  const attempts: MediaStreamConstraints[] = [
    { audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } },
    { audio: false, video: true },
  ];
  let lastError: unknown;
  for (const constraints of attempts) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      video.setAttribute("playsinline", "true");
      video.setAttribute("webkit-playsinline", "true");
      video.setAttribute("autoplay", "true");
      video.setAttribute("muted", "true");
      video.setAttribute("disablepictureinpicture", "true");
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;
      video.disablePictureInPicture = true;
      video.srcObject = stream;
      await video.play();
      return stream;
    } catch (error) {
      lastError = error;
      if (cameraFailure(error) === "denied") throw error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error("No se pudo abrir la cámara.");
}

export function stopCamera(stream: MediaStream | null, video?: HTMLVideoElement | null): void {
  stream?.getTracks().forEach((track) => track.stop());
  if (video) {
    video.pause();
    video.srcObject = null;
  }
}

export async function captureVideoFrame(video: HTMLVideoElement): Promise<File> {
  if (!video.videoWidth || !video.videoHeight) {
    await new Promise<void>((resolve, reject) => {
      const timer = window.setTimeout(() => reject(new Error("La cámara todavía no muestra imagen. Espera un momento e inténtalo de nuevo.")), 4000);
      video.onloadeddata = () => {
        window.clearTimeout(timer);
        resolve();
      };
    });
  }
  const width = video.videoWidth;
  const height = video.videoHeight;
  if (!width || !height) throw new Error("La cámara todavía no muestra imagen. Espera un momento e inténtalo de nuevo.");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No se pudo tomar la foto.");
  ctx.drawImage(video, 0, 0, width, height);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => (result ? resolve(result) : reject(new Error("No se pudo tomar la foto."))), "image/jpeg", 0.86);
  });
  return new File([blob], "plato.jpg", { type: "image/jpeg" });
}
