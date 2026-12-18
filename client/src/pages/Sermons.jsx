import { useEffect, useState } from "react";
import { SermonCard } from "../components/SermonCard";
import { apiRequest } from "../api";
import { searchSermons } from "../utils/sermons";

export default function Sermons() {
  const [sermons, setSermons] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiRequest("/sermons")
      .then((data) => {
        if (active) setSermons(data.sermons);
      })
      .catch(() => {
        if (active) {
          setError("Sermons are temporarily unavailable. Please check back soon.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredSermons = searchSermons(sermons, searchQuery);

  return (
    <main className="section-padding sermons-section">
      <div className="container">
        <div className="sermon-list-heading">
          <div>
            <span className="eyebrow">Messages for everyday life</span>
            <h1>All sermons</h1>
          </div>
          <div className="sermon-search">
            <label className="visually-hidden" htmlFor="all-sermons-search">
              Search sermons by title or link
            </label>
            <input
              id="all-sermons-search"
              type="search"
              className="form-control"
              placeholder="Search sermons by title..."
              autoComplete="off"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>
        </div>

        {error ? (
          <div className="empty-sermons" role="alert">{error}</div>
        ) : filteredSermons.length ? (
          <>
            <p className="sermon-search-count" role="status">
              {filteredSermons.length} {filteredSermons.length === 1 ? "sermon" : "sermons"}
              {searchQuery.trim() ? " found" : ""}
            </p>
            <div className="sermon-grid">
              {filteredSermons.map((sermon) => (
                <SermonCard key={sermon.id} sermon={sermon} />
              ))}
            </div>
          </>
        ) : (
          <div className="empty-sermons" role="status">
            <h3>{sermons.length ? "No matching sermons found." : "No sermons have been posted yet."}</h3>
            <p>
              {sermons.length
                ? "Try a different title or keyword."
                : "Please check back soon for new messages."}
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
