function parseSermonUrl(value) {
  try {
    const url = new URL(value, window.location.origin);
    if (!["http:", "https:"].includes(url.protocol)) return null;

    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const parts = url.pathname.split("/").filter(Boolean);
    const uploadedPosterUrl = url.pathname.startsWith("/uploads/")
      ? `${url.pathname.slice(0, url.pathname.lastIndexOf("."))}.jpg`
      : undefined;

    if (
      [
        "youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtube-nocookie.com",
      ].includes(host) ||
      host === "youtu.be"
    ) {
      const videoId =
        host === "youtu.be"
          ? parts[0]
          : url.pathname === "/watch"
            ? url.searchParams.get("v")
            : parts[0] === "embed" ||
                parts[0] === "shorts" ||
                parts[0] === "live"
              ? parts[1]
              : null;
      if (videoId && /^[\w-]{11}$/.test(videoId)) {
        return {
          embedUrl: `https://www.youtube-nocookie.com/embed/${videoId}`,
          provider: "YouTube",
        };
      }
    }

    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const videoId =
        host === "player.vimeo.com" && parts[0] === "video"
          ? parts[1]
          : [...parts].reverse().find((part) => /^\d+$/.test(part));
      if (videoId) {
        return {
          embedUrl: `https://player.vimeo.com/video/${videoId}`,
          provider: "Vimeo",
        };
      }
    }

    if (host === "dailymotion.com" || host === "dai.ly") {
      const videoIndex = parts.findIndex((part) => part === "video");
      const videoId = host === "dai.ly" ? parts[0] : parts[videoIndex + 1];
      if (videoId) {
        return {
          embedUrl: `https://www.dailymotion.com/embed/video/${encodeURIComponent(videoId)}`,
          provider: "Dailymotion",
        };
      }
    }

    if (["facebook.com", "m.facebook.com", "fb.watch"].includes(host)) {
      return {
        embedUrl: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url.href)}&show_text=false`,
        provider: "Facebook",
      };
    }

    if (host === "instagram.com") {
      const contentIndex = parts.findIndex((part) =>
        ["p", "reel", "tv"].includes(part),
      );
      const shortcode = parts[contentIndex + 1];
      if (shortcode) {
        return {
          embedUrl: `https://www.instagram.com/${parts[contentIndex]}/${encodeURIComponent(shortcode)}/embed/`,
          provider: "Instagram",
        };
      }
    }

    if (host === "twitch.tv" || host === "m.twitch.tv") {
      const videoIndex = parts.findIndex((part) => part === "videos");
      const parent = encodeURIComponent(window.location.hostname);
      if (videoIndex >= 0 && parts[videoIndex + 1]) {
        return {
          embedUrl: `https://player.twitch.tv/?video=${encodeURIComponent(parts[videoIndex + 1])}&parent=${parent}`,
          provider: "Twitch",
        };
      }
      if (parts[0] && parts[0] !== "directory" && parts[0] !== "downloads") {
        return {
          embedUrl: `https://player.twitch.tv/?channel=${encodeURIComponent(parts[0])}&parent=${parent}`,
          provider: "Twitch",
        };
      }
    }

    if (/\.(mp3|m4a|wav|flac|aac)$/i.test(url.pathname)) {
      return {
        mediaUrl: url.href,
        posterUrl: uploadedPosterUrl,
        provider: "audio",
      };
    }

    if (/\.(mp4|webm|ogg|ogv|mov)$/i.test(url.pathname)) {
      return {
        mediaUrl: url.href,
        posterUrl: uploadedPosterUrl,
        provider: "video",
      };
    }

    return { externalUrl: url.href, provider: host };
  } catch {
    return null;
  }
}

export function SermonCard({ sermon }) {
  const media = parseSermonUrl(sermon.url);
  const date = sermon.created_at
    ? new Date(sermon.created_at).toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      })
    : "Recent message";

  return (
    <article className="sermon-card-iframe rounded-3 mb-3">
      <div
        className={`sermon-image-wrap${media?.externalUrl ? " sermon-external-media" : ""}`}
      >
        {media?.embedUrl && (
          <iframe
            src={media.embedUrl}
            title={sermon.title}
            allow="autoplay; encrypted-media; picture-in-picture; web-share"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
            className="sermon-video-iframe"
          />
        )}
        {media?.mediaUrl && media.provider === "video" && (
          <video
            className="sermon-video-iframe"
            src={media.mediaUrl}
            poster={media.posterUrl}
            title={sermon.title}
            controls
            playsInline
            preload="metadata"
          />
        )}
        {media?.mediaUrl && media.provider === "audio" && (
          <div className="sermon-audio-player">
            {media.posterUrl && (
              <img
                src={media.posterUrl}
                alt=""
                className="sermon-audio-cover"
              />
            )}
            <i className="bi bi-soundwave" aria-hidden="true" />
            <span>Audio sermon</span>
            <audio
              src={media.mediaUrl}
              title={sermon.title}
              controls
              preload="metadata"
            />
          </div>
        )}
        {media?.externalUrl && (
          <a
            className="sermon-external-link"
            href={media.externalUrl}
            target="_blank"
            rel="noreferrer"
            aria-label={`Watch ${sermon.title} on ${media.provider}`}
          >
            <span className="sermon-external-play" aria-hidden="true">
              <i className="bi bi-play-fill" />
            </span>
            <span>Watch on {media.provider}</span>
          </a>
        )}
        {!media && (
          <div className="sermon-external-link">
            <span className="sermon-external-play" aria-hidden="true">
              <i className="bi bi-play-fill" />
            </span>
            <span>Video unavailable</span>
          </div>
        )}
        <div className="sermon-title-overlay">
          <span className="sermon-date">{date}</span>
          <h3 className="sermon-card-title" title={sermon.title}>
            {sermon.title}
          </h3>
        </div>
      </div>

      <div className="sermon-card-body">
        {media?.externalUrl ? (
          <a
            href={media.externalUrl}
            target="_blank"
            rel="noreferrer"
            className="sermon-link"
          >
            Open sermon{" "}
            <i className="bi bi-arrow-up-right" aria-hidden="true" />
          </a>
        ) : media ? (
          <span className="sermon-provider-label">
            {media.provider === "audio"
              ? "Audio message"
              : media.provider === "video"
                ? "Video message"
                : `On ${media.provider}`}
          </span>
        ) : (
          <span className="sermon-provider-label">Sermon link unavailable</span>
        )}
      </div>
    </article>
  );
}
