export function createVideoThumbnail(file) {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const video = document.createElement("video");
    const timeout = window.setTimeout(() => finish(null), 15000);
    let finished = false;

    function finish(thumbnail) {
      if (finished) return;
      finished = true;
      window.clearTimeout(timeout);
      video.removeEventListener("loadeddata", handleLoadedData);
      video.removeEventListener("seeked", captureFrame);
      video.removeEventListener("error", handleError);
      video.removeAttribute("src");
      video.load();
      URL.revokeObjectURL(objectUrl);
      resolve(thumbnail);
    }

    function captureFrame() {
      if (!video.videoWidth || !video.videoHeight) {
        finish(null);
        return;
      }

      const scale = Math.min(1, 1280 / video.videoWidth);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(video.videoWidth * scale);
      canvas.height = Math.round(video.videoHeight * scale);
      const context = canvas.getContext("2d");
      if (!context) {
        finish(null);
        return;
      }

      try {
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob((blob) => finish(blob), "image/jpeg", 0.84);
      } catch {
        finish(null);
      }
    }

    function handleLoadedData() {
      if (video.duration > 0) {
        video.currentTime = Math.min(1, video.duration / 2);
      } else {
        captureFrame();
      }
    }

    function handleError() {
      finish(null);
    }

    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.addEventListener("loadeddata", handleLoadedData, { once: true });
    video.addEventListener("seeked", captureFrame, { once: true });
    video.addEventListener("error", handleError, { once: true });
    video.src = objectUrl;
    video.load();
  });
}
