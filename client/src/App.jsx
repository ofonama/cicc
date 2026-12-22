import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import {
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import "./App.css";
import "bootstrap/dist/css/bootstrap.min.css";
import "bootstrap/dist/js/bootstrap.min.js";
import brandLogo from "./assets/img/CICC_IMG.jpg";
import heroImage from "./assets/img/IMG-20261030-WA0007.jpg";
import churchFamily from "./assets/img/IMG-20261030-WA0005.jpg";
import outreach from "./assets/img/IMG-20261030-WA0010.jpg";
import prayer from "./assets/img/IMG-20261030-WA0012.jpg";
import celebration from "./assets/img/IMG-20261030-WA0014.jpg";
import { apiRequest } from "./api";
import Sermons from "./pages/Sermons";
import { SermonCard } from "./components/SermonCard";
import { searchSermons } from "./utils/sermons";
import { createVideoThumbnail } from "./utils/videoThumbnail";
import { enableDeviceNotifications } from "./utils/pushNotifications";
import {
  AboutPage,
  ContactPage,
  MinistriesPage,
  WelfarePage,
} from "./pages/ChurchPages";

function useSermonNotifications() {
  const [toast, setToast] = useState(null);
  const timeoutRef = useRef(null);

  useEffect(() => {
    let active = true;
    let initialized = false;
    let polling = false;
    const seenIds = new Set();

    function announce(sermon) {
      if (!sermon?.id || seenIds.has(sermon.id)) return;
      seenIds.add(sermon.id);
      setToast(sermon);
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = window.setTimeout(() => setToast(null), 10000);
    }

    async function checkForSermons() {
      if (polling) return;
      polling = true;
      try {
        const data = await apiRequest("/sermons");
        if (!active) return;
        const newSermons = data.sermons.filter(
          (sermon) => sermon.id && !seenIds.has(sermon.id),
        );
        if (!initialized) {
          newSermons.forEach((sermon) => seenIds.add(sermon.id));
          initialized = true;
          return;
        }
        if (newSermons.length) {
          newSermons.slice(1).forEach((sermon) => seenIds.add(sermon.id));
          announce(newSermons[0]);
        }
      } catch {
        // A later poll can recover if the API is temporarily unavailable.
      } finally {
        polling = false;
      }
    }

    function handlePushMessage(event) {
      if (event.data?.type !== "SERMON_PUBLISHED") return;
      announce(event.data.sermon);
    }

    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
      navigator.serviceWorker.addEventListener("message", handlePushMessage);
    }
    checkForSermons();
    const intervalId = window.setInterval(checkForSermons, 30000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      window.clearTimeout(timeoutRef.current);
      navigator.serviceWorker?.removeEventListener(
        "message",
        handlePushMessage,
      );
    };
  }, []);

  return [toast, () => setToast(null)];
}

function Header() {
  return (
    <header className="site-header">
      <nav className="navbar navbar-expand-lg container">
        <Link className="navbar-brand brand-lockup" to="/">
          <span className="brand-mark" aria-hidden="true">
            {/* <i className="bi bi-cross" /> */}
            <img
              src={brandLogo}
              alt="Christ In-you Christian Centre"
              className="brand-logo img-fluid"
            />
          </span>
          <span>
            <strong>Christ In-you</strong>
            <small>Christian Centre</small>
          </span>
        </Link>
        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#mainNavigation"
          aria-controls="mainNavigation"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon" />
        </button>
        <div className="collapse navbar-collapse" id="mainNavigation">
          <div className="navbar-nav ms-auto align-items-lg-center">
            <a className="nav-link" href="/#welcome">
              Welcome
            </a>
            <a className="nav-link" href="/#sermons">
              Sermons
            </a>
            <a className="nav-link" href="/#visit">
              Visit us
            </a>
            <NavLink className="nav-link" to={"/about"}>
              About
            </NavLink>
            <NavLink className="nav-link" to={"/ministries"}>
              Ministries
            </NavLink>
            <NavLink className="nav-link" to={"/welfare"}>
              Welfare
            </NavLink>
            <a className="btn btn-dark nav-visit" href="/#subscribe">
              Get sermon updates
            </a>
          </div>
        </div>
      </nav>
    </header>
  );
}

function Footer() {
  return (
    <footer className="site-footer">
      <div className="container footer-inner">
        <div>
          <span className="footer-title">Christ In-you Christian Centre</span>
          <p>Growing in faith. Living in love. Sharing the hope of Jesus.</p>
        </div>
        <div className="footer-location">
          <i className="bi bi-geo-alt" aria-hidden="true" />
          Magboro, Ogun State, Nigeria
        </div>
        <div className="footer-page-links">
          <Link to="/about">About</Link>
          <Link to="/ministries">Ministries</Link>
          <Link to="/welfare">Welfare</Link>
          <Link to="/contact">Contact &amp; prayer</Link>
        </div>
        <Link to="/owner" className="owner-link">
          Owner sign in
        </Link>
      </div>
      <div className="container footer-bottom">
        <span>© {new Date().getFullYear()} Christ In-you Christian Centre</span>
        <span>All are welcome.</span>
      </div>
    </footer>
  );
}

function Home() {
  const [sermons, setSermons] = useState([]);
  const [sermonError, setSermonError] = useState("");
  const [subscriber, setSubscriber] = useState({ name: "", email: "" });
  const [searchQuery, setSearchQuery] = useState("");
  const [subscriptionStatus, setSubscriptionStatus] = useState("");
  const [subscriptionError, setSubscriptionError] = useState("");
  const [isSubscribing, setIsSubscribing] = useState(false);
  const [enablePush, setEnablePush] = useState(false);
  const [galleryPhotos, setGalleryPhotos] = useState([
    {
      src: churchFamily,
      alt: "Church family portrait",
      caption: "Welcome home",
    },
    {
      src: outreach,
      alt: "Outreach ministry event",
      caption: "Growing in faith",
    },
    {
      src: prayer,
      alt: "Prayer and worship time",
      caption: "Serving the community",
    },
    {
      src: celebration,
      alt: "Celebration and fellowship",
      caption: "Sharing hope",
    },
  ]);
  const filteredSermons = searchSermons(sermons, searchQuery);
  const visibleSermons = filteredSermons.slice(0, 3);

  useEffect(() => {
    let active = true;

    async function refreshHomeData() {
      try {
        const sermonsData = await apiRequest("/sermons");
        if (active) setSermons(sermonsData.sermons || []);
      } catch {
        if (active)
          setSermonError(
            "Sermons are temporarily unavailable. Please check back soon.",
          );
      }

      try {
        const galleryData = await apiRequest("/gallery");
        if (!active || !galleryData.gallery?.length) return;
        setGalleryPhotos(
          galleryData.gallery.map((image) => ({
            src: image.src,
            alt: image.name,
            caption: image.name.replace(/\.[^/.]+$/, "").replace(/[-_]+/g, " "),
          })),
        );
      } catch {
        // Keep the built-in church photos as a fallback if no gallery is available yet.
      }
    }

    refreshHomeData();

    const socket = io(
      import.meta.env.VITE_SOCKET_URL || "http://localhost:3700",
      {
        transports: ["websocket", "polling"],
      },
    );
    socket.on("sermon:updated", refreshHomeData);
    socket.on("gallery:updated", refreshHomeData);

    return () => {
      active = false;
      socket.disconnect();
    };
  }, []);

  async function handleSubscribe(event) {
    event.preventDefault();
    setSubscriptionError("");
    setSubscriptionStatus("");
    setIsSubscribing(true);
    let pushPermission = "not-requested";
    try {
      if (enablePush) {
        if (!("Notification" in window)) {
          pushPermission = "unsupported";
        } else {
          pushPermission =
            Notification.permission === "granted"
              ? "granted"
              : await Notification.requestPermission();
        }
      }
      const data = await apiRequest("/subscribe", {
        method: "POST",
        body: JSON.stringify(subscriber),
      });
      let status = data.message;
      if (enablePush && pushPermission === "granted") {
        try {
          const pushData = await enableDeviceNotifications(subscriber.email);
          status = `${status} ${pushData.message}`;
        } catch (error) {
          status = `${status} ${error.message}`;
        }
      } else if (enablePush) {
        status = `${status} Device permission was not granted; email updates remain enabled.`;
      }
      setSubscriptionStatus(status);
      setSubscriber({ name: "", email: "" });
    } catch (error) {
      setSubscriptionError(error.message);
    } finally {
      setIsSubscribing(false);
    }
  }

  return (
    <>
      <section className="hero-section" id="welcome">
        <div
          className="hero-photo"
          style={{
            backgroundImage: `linear-gradient(90deg, rgba(22, 32, 29, .78), rgba(22, 32, 29, .15)), url(${heroImage})`,
          }}
        />
        <div className="container hero-content">
          <span className="eyebrow eyebrow-light">A place to belong</span>
          <h1>
            Find hope.
            <br />
            Grow in faith.
          </h1>
          <p>
            We are a community learning to follow Jesus and love our neighbours.
            There is a place for you here.
          </p>
          <div className="hero-actions">
            <a className="btn btn-gold text-light" href="#visit">
              Plan your visit
            </a>
            <a className="btn btn-outline-light" href="#sermons">
              <i className="bi bi-play-circle me-2" aria-hidden="true" />
              Explore sermons
            </a>
          </div>
          <div className="hero-service-note">
            <i className="bi bi-geo-alt" aria-hidden="true" />
            Magboro, Ogun State, Nigeria
          </div>
        </div>
        <div className="hero-side-note">CHRIST IN-YOU · CHRISTIAN CENTRE</div>
      </section>

      <section className="welcome-strip">
        <div className="container welcome-strip-inner">
          <span className="welcome-icon">
            <i className="bi bi-sunrise" aria-hidden="true" />
          </span>
          <p>
            <strong>You are welcome, just as you are.</strong> Come, worship,
            connect, and take your next step with us.
          </p>
          <a href="#visit">
            Come see us <i className="bi bi-arrow-right" aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="section-padding photo-gallery-section">
        <div className="container">
          <div className="section-heading align-items-center">
            <div>
              <span className="eyebrow">A glimpse of our family</span>
              <h2>Faces, fellowship, and faith in motion.</h2>
            </div>
          </div>
          <div className="photo-gallery">
            {galleryPhotos.map((photo, index) => (
              <figure
                key={photo.alt}
                className={`photo-card${index === 0 ? " photo-card-wide" : ""}`}
              >
                <img src={photo.src} alt={photo.alt} />
                <figcaption>{photo.caption}</figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      <section className="section-padding sermons-section" id="sermons">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">Messages for everyday life</span>
              <h2>Listen to the latest sermons and be encouraged.</h2>
            </div>
            <div className="sermon-search">
              <label className="visually-hidden" htmlFor="sermon-search">
                Search sermons by title or link
              </label>
              <input
                id="sermon-search"
                type="text"
                placeholder="Search sermons by title..."
                className="form-control"
                autoComplete="off"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <p>
                Watch our latest teachings and revisit the words that strengthen
                your walk with God.
              </p>
            </div>
          </div>
          {sermonError ? (
            <div className="empty-sermons" role="status">
              {sermonError}
            </div>
          ) : filteredSermons.length ? (
            <>
              {searchQuery.trim() && (
                <p className="sermon-search-count" role="status">
                  {filteredSermons.length}{" "}
                  {filteredSermons.length === 1 ? "sermon" : "sermons"} found
                </p>
              )}
              <div className="sermon-grid">
                {visibleSermons.map((sermon) => (
                  <SermonCard key={sermon.id} sermon={sermon} />
                ))}
              </div>
              {filteredSermons.length > 3 && (
                <div className="sermons-more">
                  <Link to="/sermons" className="btn btn-success">
                    See more <i className="bi bi-arrow-right"></i>
                  </Link>
                </div>
              )}
            </>
          ) : searchQuery.trim() ? (
            <div className="empty-sermons" role="status">
              <h3>No matching sermons found.</h3>
              <p>Try a different title or keyword.</p>
            </div>
          ) : (
            <div className="empty-sermons">
              <span className="empty-sermons-icon">
                <i className="bi bi-mic" aria-hidden="true" />
              </span>
              <h3>New messages are on the way.</h3>
              <p>
                When a sermon is posted, you’ll find it here and subscribers
                will receive it by email.
              </p>
            </div>
          )}
        </div>
      </section>

      <section className="subscribe-section" id="subscribe">
        <div className="container subscribe-layout">
          <div className="subscribe-copy">
            <span className="eyebrow eyebrow-light">
              A little encouragement in your inbox
            </span>
            <h2>Never miss a message.</h2>
            <p>
              Subscribe for an email whenever a new sermon is posted. No noise,
              just a weekly word to carry with you.
            </p>
          </div>
          <form className="subscribe-form" onSubmit={handleSubscribe}>
            <label htmlFor="subscriber-name">Your name</label>
            <input
              id="subscriber-name"
              type="text"
              autoComplete="name"
              required
              maxLength={100}
              placeholder="Your name"
              value={subscriber.name}
              onChange={(event) =>
                setSubscriber({ ...subscriber, name: event.target.value })
              }
            />
            <label htmlFor="subscriber-email">Email address</label>
            <input
              id="subscriber-email"
              type="email"
              autoComplete="email"
              required
              maxLength={255}
              placeholder="you@example.com"
              value={subscriber.email}
              onChange={(event) =>
                setSubscriber({ ...subscriber, email: event.target.value })
              }
            />
            <label className="push-opt-in" htmlFor="subscriber-push">
              <input
                id="subscriber-push"
                type="checkbox"
                checked={enablePush}
                onChange={(event) => setEnablePush(event.target.checked)}
              />
              <span>Also notify this device outside the website</span>
            </label>
            <button
              type="submit"
              className="btn btn-dark w-100"
              disabled={isSubscribing}
            >
              {isSubscribing
                ? "Subscribing..."
                : "Subscribe for sermon updates"}
            </button>
            {subscriptionStatus && (
              <p
                className="form-feedback text-success"
                style={{
                  color: "#008000",
                  marginTop: "0.5rem",
                  backgroundColor: "#d4edda",
                  padding: "0.5rem",
                  borderRadius: "0.25rem",
                }}
                role="status"
              >
                {subscriptionStatus}
              </p>
            )}
            {subscriptionError && (
              <p
                className="form-feedback text-danger"
                style={{
                  color: "#dc3545",
                  marginTop: "0.5rem",
                  backgroundColor: "#f8d7da",
                  padding: "0.5rem",
                  borderRadius: "0.25rem",
                }}
                role="alert"
              >
                {subscriptionError}
              </p>
            )}
            <small>
              By subscribing, you agree to receive new sermon emails. Device
              notifications require your browser permission.
            </small>
          </form>
        </div>
      </section>

      <section className="section-padding visit-section" id="visit">
        <div className="container visit-layout">
          <div className="visit-copy">
            <span className="eyebrow">We’d love to meet you</span>
            <h2>Join us in Magboro.</h2>
            <p>
              Christ In-you Christian Centre is in Magboro, Ogun State, Nigeria.
              Come as you are—we look forward to welcoming you.
            </p>
            <a
              className="btn btn-dark"
              href="https://www.google.com/maps/search/?api=1&query=Magboro%2C%20Ogun%20State%2C%20Nigeria"
              target="_blank"
              rel="noreferrer"
            >
              <i className="bi bi-map me-2" aria-hidden="true" />
              Get directions
            </a>
          </div>
          <div className="map-frame">
            <iframe
              title="Map of Magboro, Ogun State, Nigeria"
              src="https://www.google.com/maps?q=Magboro%2C%20Ogun%20State%2C%20Nigeria&output=embed"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </section>
    </>
  );
}

function OwnerLogin() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  async function handleLogin(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const data = await apiRequest("/owner/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      window.localStorage.setItem("cicc_owner_token", data.token);
      navigate(location.state?.from?.pathname || "/owner", { replace: true });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="owner-page">
      <div className="owner-card">
        <Link to="/" className="owner-back">
          <i className="bi bi-arrow-left" aria-hidden="true" /> Back to the
          church website
        </Link>
        <span className="owner-lock">
          <i className="bi bi-shield-lock" aria-hidden="true" />
        </span>
        <span className="eyebrow">Private access</span>
        <h1>Sermon update login</h1>
        <p>
          This area is only for the website owner. Please sign in to manage
          sermons.
        </p>
        <form onSubmit={handleLogin}>
          <label htmlFor="owner-email">Owner email</label>
          <input
            id="owner-email"
            type="email"
            autoComplete="username"
            required
            maxLength={255}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
          <label htmlFor="owner-password">8-digit password</label>
          <input
            id="owner-password"
            type="password"
            autoComplete="current-password"
            inputMode="numeric"
            pattern="[0-9]{8}"
            minLength={8}
            maxLength={8}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
          {error && (
            <p className="form-feedback error" role="alert">
              {error}
            </p>
          )}
          <button
            type="submit"
            className="btn btn-dark w-100"
            disabled={submitting}
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>
      </div>
    </main>
  );
}

function getSermonExpiryDate(sermon) {
  if (sermon.expires_at) {
    const expiryDate = new Date(sermon.expires_at);
    return Number.isNaN(expiryDate.getTime()) ? null : expiryDate;
  }

  const createdAt = sermon.created_at;
  const createdDate = new Date(createdAt);
  if (Number.isNaN(createdDate.getTime())) return null;

  const targetMonth = createdDate.getUTCMonth() + 6;
  const targetYear = createdDate.getUTCFullYear() + Math.floor(targetMonth / 12);
  const month = targetMonth % 12;
  const lastDay = new Date(Date.UTC(targetYear, month + 1, 0)).getUTCDate();

  return new Date(
    Date.UTC(
      targetYear,
      month,
      Math.min(createdDate.getUTCDate(), lastDay),
      createdDate.getUTCHours(),
      createdDate.getUTCMinutes(),
      createdDate.getUTCSeconds(),
      createdDate.getUTCMilliseconds(),
    ),
  );
}

function formatTimeUntilExpiry(expiryDate, now) {
  const remainingMilliseconds = expiryDate.getTime() - now;
  if (remainingMilliseconds <= 0) {
    return "Due for automatic deletion; cleanup runs daily";
  }

  const remainingHours = Math.ceil(remainingMilliseconds / (60 * 60 * 1000));
  const days = Math.floor(remainingHours / 24);
  const hours = remainingHours % 24;
  return `${days}d ${hours}h remaining`;
}

function OwnerDashboard() {
  const [sermons, setSermons] = useState([]);
  const [now, setNow] = useState(Date.now);
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [postMethod, setPostMethod] = useState("link");
  const [mediaFile, setMediaFile] = useState(null);
  const [thumbnailFile, setThumbnailFile] = useState(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deletingSermonId, setDeletingSermonId] = useState("");
  const [galleryImages, setGalleryImages] = useState([]);
  const [galleryNotice, setGalleryNotice] = useState("");
  const [galleryError, setGalleryError] = useState("");
  const [galleryUploading, setGalleryUploading] = useState(false);
  const [galleryDeletingId, setGalleryDeletingId] = useState("");
  const navigate = useNavigate();
  const token = window.localStorage.getItem("cicc_owner_token");
  const mediaInputRef = useRef(null);
  const thumbnailInputRef = useRef(null);
  const galleryInputRef = useRef(null);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    async function refreshOwnerData() {
      try {
        const sermonsData = await apiRequest("/sermons");
        setSermons((sermonsData.sermons || []).slice(0, 5));
      } catch (requestError) {
        setError(requestError.message);
      }

      try {
        const galleryData = await apiRequest("/gallery");
        setGalleryImages(galleryData.gallery || []);
      } catch {
        setGalleryImages([]);
      }
    }

    refreshOwnerData();

    const socket = io(
      import.meta.env.VITE_SOCKET_URL || "http://localhost:3700",
      {
        transports: ["websocket", "polling"],
      },
    );
    socket.on("sermon:updated", refreshOwnerData);
    socket.on("gallery:updated", refreshOwnerData);

    return () => socket.disconnect();
  }, []);

  async function handlePost(event) {
    event.preventDefault();
    setError("");
    setNotice("");
    if (postMethod === "upload" && !mediaFile) {
      setError("Choose a video or audio file from your device.");
      return;
    }
    if (postMethod === "upload" && !thumbnailFile) {
      setError(
        "Choose a thumbnail image or wait for the video preview to be generated.",
      );
      return;
    }

    setSubmitting(true);
    try {
      let body;
      if (postMethod === "upload") {
        body = new FormData();
        body.append("uploadId", window.crypto.randomUUID());
        body.append("title", title);
        body.append("media", mediaFile);
        body.append("thumbnail", thumbnailFile);
      } else {
        body = JSON.stringify({ title, url });
      }

      const data = await apiRequest(
        postMethod === "upload" ? "/sermons/upload" : "/sermons",
        {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
          body,
        },
      );
      setSermons((current) =>
        [
          data.sermon,
          ...current.filter((item) => item.id !== data.sermon.id),
        ].slice(0, 5),
      );
      setTitle("");
      setUrl("");
      setMediaFile(null);
      setThumbnailFile(null);
      if (mediaInputRef.current) mediaInputRef.current.value = "";
      if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";
      const notification = data.notification;
      const failureDetails = notification.failures
        ?.map((failure) => `${failure.count}: ${failure.message}`)
        .join(" ");
      const emailSummary = `${notification.sent} ${notification.set === 1 ? "subscriber" : "subscribers"} email(s) sent`;
      const pushSummary = notification.pushAttempted
        ? `; ${notification.pushSent} device notification(s) sent`
        : "";
      const deliveryIssues = [
        notification.failed
          ? `${notification.failed} email(s) could not be delivered. ${failureDetails || ""}`
          : "",
        notification.pushFailed
          ? `${notification.pushFailed} device notification(s) could not be delivered.`
          : "",
      ]
        .filter(Boolean)
        .join(" ");
      const expiryDate = getSermonExpiryDate(data.sermon);
      const expiryNotice = expiryDate
        ? ` It is scheduled for automatic deletion after six months (${expiryDate.toLocaleDateString()}); use the delete button in Published sermons to remove it sooner.`
        : " It is scheduled for automatic deletion after six months; use the delete button in Published sermons to remove it sooner.";
      setNotice(
        `Sermon posted. ${emailSummary}${pushSummary}.${expiryNotice}${deliveryIssues ? ` ${deliveryIssues}` : ""}`,
      );
    } catch (requestError) {
      if (requestError.status === 401) {
        window.localStorage.removeItem("cicc_owner_token");
        navigate("/owner/login", { replace: true });
        return;
      }
      setError(requestError.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteSermon(sermon) {
    if (!window.confirm(`Delete "${sermon.title}"? This cannot be undone.`)) {
      return;
    }

    setError("");
    setNotice("");
    setDeletingSermonId(sermon.id);
    try {
      const data = await apiRequest(
        `/sermons/${encodeURIComponent(sermon.id)}`,
        {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        },
      );
      setSermons((current) => current.filter((item) => item.id !== sermon.id));
      setNotice(
        data.filesRemoved
          ? "Sermon deleted."
          : "Sermon deleted, but its uploaded files could not be completely removed. Contact your server administrator.",
      );
    } catch (requestError) {
      if (requestError.status === 401) {
        window.localStorage.removeItem("cicc_owner_token");
        navigate("/owner/login", { replace: true });
        return;
      }
      setError(requestError.message);
    } finally {
      setDeletingSermonId("");
    }
  }

  async function handleGalleryUpload(event) {
    const files = Array.from(event.target.files || []);
    if (!files.length) return;

    setGalleryError("");
    setGalleryNotice("");
    setGalleryUploading(true);

    try {
      const formData = new FormData();
      files.forEach((file) => formData.append("images", file));

      const data = await apiRequest("/gallery", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      setGalleryImages((current) => [...data.gallery, ...current]);
      setGalleryNotice(
        `${data.gallery.length} photo${data.gallery.length === 1 ? "" : "s"} added to the gallery.`,
      );
      if (galleryInputRef.current) galleryInputRef.current.value = "";
    } catch (requestError) {
      if (requestError.status === 401) {
        window.localStorage.removeItem("cicc_owner_token");
        navigate("/owner/login", { replace: true });
        return;
      }
      setGalleryError(requestError.message);
    } finally {
      setGalleryUploading(false);
    }
  }

  async function handleDeleteGalleryImage(image) {
    if (!window.confirm(`Delete this photo from the public gallery?`)) {
      return;
    }

    setGalleryError("");
    setGalleryNotice("");
    setGalleryDeletingId(image.id);

    try {
      await apiRequest(`/gallery/${encodeURIComponent(image.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      setGalleryImages((current) =>
        current.filter((item) => item.id !== image.id),
      );
      setGalleryNotice("Photo removed from the gallery.");
    } catch (requestError) {
      if (requestError.status === 401) {
        window.localStorage.removeItem("cicc_owner_token");
        navigate("/owner/login", { replace: true });
        return;
      }
      setGalleryError(requestError.message);
    } finally {
      setGalleryDeletingId("");
    }
  }

  function handleLogout() {
    window.localStorage.removeItem("cicc_owner_token");
    navigate("/owner/login", { replace: true });
  }

  async function handleMediaSelect(event) {
    const file = event.target.files?.[0] || null;
    setMediaFile(file);
    setThumbnailFile(null);
    setError("");

    if (thumbnailInputRef.current) thumbnailInputRef.current.value = "";
    if (!file || !/\.(mp4|webm|ogg|ogv|mov)$/i.test(file.name)) return;

    try {
      const thumbnail = await createVideoThumbnail(file);
      if (
        thumbnail &&
        mediaInputRef.current?.files?.[0] === file &&
        !thumbnailInputRef.current?.files?.length
      ) {
        setThumbnailFile(
          new File([thumbnail], "sermon-thumbnail.jpg", {
            type: "image/jpeg",
          }),
        );
      } else if (mediaInputRef.current?.files?.[0] === file) {
        setError(
          "Could not generate a video preview. Choose a JPEG thumbnail image.",
        );
      }
    } catch {
      if (mediaInputRef.current?.files?.[0] === file) {
        setError(
          "Could not generate a video preview. Choose a JPEG thumbnail image.",
        );
      }
    }
  }

  const displayedSermons = sermons.slice(0, 5);

  return (
    <main className="owner-page owner-dashboard-page">
      <section className="owner-dashboard">
        <div className="dashboard-heading">
          <div>
            <span className="eyebrow">Private owner area</span>
            <h1>Sermon updates</h1>
            <p>Post a sermon link and subscribers will receive it by email.</p>
          </div>
          <button
            className="btn btn-outline-dark"
            type="button"
            onClick={handleLogout}
          >
            Sign out
          </button>
        </div>
        <div className="dashboard-grid">
          <form className="sermon-editor" onSubmit={handlePost}>
            <h2>Share a new sermon</h2>
            <div
              className="sermon-source-toggle"
              role="group"
              aria-label="Sermon source"
            >
              <button
                type="button"
                className={postMethod === "link" ? "active" : ""}
                aria-pressed={postMethod === "link"}
                onClick={() => setPostMethod("link")}
              >
                <i className="bi bi-link-45deg" aria-hidden="true" /> Paste a
                link
              </button>
              <button
                type="button"
                className={postMethod === "upload" ? "active" : ""}
                aria-pressed={postMethod === "upload"}
                onClick={() => setPostMethod("upload")}
              >
                <i className="bi bi-upload" aria-hidden="true" /> Upload media
              </button>
            </div>
            <label htmlFor="sermon-title">Sermon title</label>
            <input
              id="sermon-title"
              type="text"
              required
              maxLength={1000}
              placeholder="e.g. Walking in faith"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
            {postMethod === "link" ? (
              <>
                <label htmlFor="sermon-url">Sermon URL</label>
                <input
                  id="sermon-url"
                  type="url"
                  required
                  maxLength={20000}
                  placeholder="https://..."
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                />
              </>
            ) : (
              <>
                <label htmlFor="sermon-media">Video or audio file</label>
                <input
                  ref={mediaInputRef}
                  id="sermon-media"
                  type="file"
                  accept=".mp4,.webm,.ogg,.ogv,.mov,.mp3,.m4a,.wav,.flac,video/*,audio/*"
                  required
                  onChange={handleMediaSelect}
                />
                <p className="sermon-upload-help">
                  Choose a sermon recording from your gallery or files.
                  Supported video/audio formats, up to 700 MB. Video thumbnails
                  are generated automatically.
                </p>
                {mediaFile && (
                  <p className="sermon-selected-file">
                    <i className="bi bi-file-earmark-play" aria-hidden="true" />
                    {mediaFile.name} ·{" "}
                    {(mediaFile.size / (1024 * 1024)).toFixed(1)} MB
                  </p>
                )}
                <label htmlFor="sermon-thumbnail">Thumbnail image (JPEG)</label>
                <input
                  ref={thumbnailInputRef}
                  id="sermon-thumbnail"
                  type="file"
                  accept="image/jpeg,.jpg,.jpeg"
                  onChange={(event) =>
                    setThumbnailFile(event.target.files?.[0] || null)
                  }
                />
                <p className="sermon-upload-help">
                  Choose a JPEG cover image to replace the generated frame.
                  Audio sermons need a cover image.
                </p>
                {thumbnailFile && (
                  <p className="sermon-selected-file">
                    <i className="bi bi-image" aria-hidden="true" />
                    Thumbnail ready: {thumbnailFile.name}
                  </p>
                )}
              </>
            )}
            {notice && (
              <p
                className={`form-feedback isValid ${notice.includes("could not be delivered") || notice.includes("could not be completely removed") ? "error" : "success"}`}
                role="status"
              >
                {notice}
              </p>
            )}
            {error && (
              <p className="form-feedback error" role="alert">
                {error}
              </p>
            )}
            <button
              className="btn btn-dark"
              type="submit"
              disabled={submitting}
            >
              {submitting
                ? "Posting sermon..."
                : "Post sermon and notify subscribers"}
            </button>
          </form>

          <aside className="gallery-manager">
            <div className="gallery-manager-header">
              <h2>Gallery photos</h2>
              <label className="btn btn-outline-dark gallery-upload-button">
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  onChange={handleGalleryUpload}
                />
                {galleryUploading ? "Uploading..." : "Upload photos"}
              </label>
            </div>
            {galleryNotice && (
              <p className="form-feedback success" role="status">
                {galleryNotice}
              </p>
            )}
            {galleryError && (
              <p className="form-feedback error" role="alert">
                {galleryError}
              </p>
            )}
            {galleryImages.length ? (
              <div className="owner-gallery-grid">
                {galleryImages.map((image) => (
                  <div key={image.id} className="owner-gallery-item">
                    <img src={image.src} alt={image.name} />
                    <button
                      type="button"
                      onClick={() => handleDeleteGalleryImage(image)}
                      disabled={galleryDeletingId === image.id}
                    >
                      {galleryDeletingId === image.id
                        ? "Deleting..."
                        : "Delete"}
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="dashboard-empty">No photos in the gallery yet.</p>
            )}
          </aside>

          <section className="dashboard-sermons">
            <h2>
              Published sermons <span>{displayedSermons.length}</span>
            </h2>
            {displayedSermons.length ? (
              displayedSermons.map((sermon) => {
                const expiryDate = getSermonExpiryDate(sermon);
                return (
                  <article className="dashboard-sermon" key={sermon.id}>
                    <div>
                      <strong>{sermon.title}</strong>
                      <a href={sermon.url} target="_blank" rel="noreferrer">
                        {sermon.url}
                      </a>
                      <p className="dashboard-sermon-expiry">
                        <i
                          className="bi bi-hourglass-split"
                          aria-hidden="true"
                        />
                        {expiryDate ? (
                          <time dateTime={expiryDate.toISOString()}>
                            Auto-deletes in{" "}
                            {formatTimeUntilExpiry(expiryDate, now)} ·{" "}
                            {expiryDate.toLocaleDateString()}
                          </time>
                        ) : (
                          <span>Automatic deletion date unavailable</span>
                        )}
                      </p>
                    </div>
                    <button
                      className="dashboard-sermon-delete"
                      type="button"
                      onClick={() => handleDeleteSermon(sermon)}
                      disabled={Boolean(deletingSermonId)}
                      aria-label={`Delete ${sermon.title}`}
                      title="Delete sermon"
                    >
                      {deletingSermonId === sermon.id ? (
                        "Deleting..."
                      ) : (
                        <i className="bi bi-trash3" aria-hidden="true" />
                      )}
                    </button>
                  </article>
                );
              })
            ) : (
              <p className="dashboard-empty">
                No sermons have been posted yet.
              </p>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}

function RequireOwner({ children }) {
  const location = useLocation();
  if (!window.localStorage.getItem("cicc_owner_token")) {
    return <Navigate to="/owner/login" replace state={{ from: location }} />;
  }
  return children;
}

function NotFound() {
  return (
    <main className="not-found">
      <h2>404</h2>
      <span className="eyebrow">Page not found</span>
      <h1>Let’s get you home.</h1>
      <Link to="/" className="btn btn-dark">
        Back to home
      </Link>
    </main>
  );
}

export default function App() {
  const [sermonToast, dismissSermonToast] = useSermonNotifications();

  return (
    <>
      <Header />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/sermons" element={<Sermons />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/welfare" element={<WelfarePage />} />
        <Route path="/ministries" element={<MinistriesPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/owner/login" element={<OwnerLogin />} />
        <Route
          path="/owner"
          element={
            <RequireOwner>
              <OwnerDashboard />
            </RequireOwner>
          }
        />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <Footer />
      {sermonToast && (
        <aside className="sermon-toast" role="status" aria-live="polite">
          <span className="sermon-toast-label">New sermon</span>
          <strong>{sermonToast.title}</strong>
          <Link to="/sermons" onClick={dismissSermonToast}>
            Listen now <i className="bi bi-arrow-right" aria-hidden="true" />
          </Link>
          <button
            type="button"
            onClick={dismissSermonToast}
            aria-label="Dismiss sermon notification"
          >
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </aside>
      )}
    </>
  );
}
