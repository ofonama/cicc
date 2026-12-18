import { Link } from "react-router-dom";

function PageHero({ eyebrow, title, summary }) {
  return (
    <section className="church-page-hero">
      <div className="container">
        <span className="eyebrow eyebrow-light">{eyebrow}</span>
        <h1>{title}</h1>
        <p>{summary}</p>
      </div>
    </section>
  );
}

function PageSection({ eyebrow, title, children, className = "" }) {
  return (
    <section className={`church-page-section ${className}`}>
      <div className="container">
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {children}
      </div>
    </section>
  );
}

export function AboutPage() {
  return (
    <main>
      <PageHero
        eyebrow="Get to know us"
        title="A church family, growing together."
        summary="Christ In-you Christian Centre is a community of people learning to follow Jesus, grow in faith, and serve our neighbours."
      />
      <PageSection
        eyebrow="Who we are"
        title="Faith that shapes everyday life."
      >
        <div className="church-page-copy">
          <p>
            We believe church is more than a Sunday gathering: it is a place to
            belong, discover hope, and walk with others through every season of
            life. Whether you are exploring faith or have followed Jesus for
            years, you are welcome here.
          </p>
          <p>
            Our heart is to help people know Christ, grow through God’s word,
            care for one another, and share the hope of the Gospel in our
            community.
          </p>
        </div>
      </PageSection>
      <PageSection
        eyebrow="What matters to us"
        title="Our values"
        className="church-page-tinted"
      >
        <div className="church-value-grid">
          <article>
            <i className="bi bi-book" aria-hidden="true" />
            <h3>Rooted in Scripture</h3>
            <p>We look to the Bible for truth, wisdom, and direction.</p>
          </article>
          <article>
            <i className="bi bi-heart" aria-hidden="true" />
            <h3>Known by love</h3>
            <p>We welcome people with kindness and care for one another.</p>
          </article>
          <article>
            <i className="bi bi-people" aria-hidden="true" />
            <h3>Growing together</h3>
            <p>We make room for every person to learn, serve, and flourish.</p>
          </article>
        </div>
      </PageSection>
      <PageSection eyebrow="Come and meet us" title="There is a place for you.">
        <p className="church-page-copy">
          We gather in Magboro, Ogun State. We would be glad to welcome you,
          answer your questions, and help you plan a first visit.
        </p>
        <Link className="btn btn-dark" to="/#visit">
          Plan your visit
        </Link>
      </PageSection>
    </main>
  );
}

export function WelfarePage() {
  return (
    <main>
      <PageHero
        eyebrow="Care in action"
        title="No one should have to walk alone."
        summary="Our welfare ministry is one way we seek to show practical care, dignity, and compassion within our church family and local community."
      />
      <PageSection
        eyebrow="Support and community"
        title="A caring church family."
      >
        <div className="church-page-copy">
          <p>
            Life brings seasons when a listening ear, prayer, or practical
            support can make a difference. We aim to respond with compassion,
            respect, and care for each person’s privacy.
          </p>
          <p>
            If you or someone you know needs support, speak with a church leader
            or welfare team member when you visit. Please contact the church
            directly for current assistance and availability.
          </p>
        </div>
      </PageSection>
      <PageSection
        eyebrow="How we care"
        title="Support begins with listening."
        className="church-page-tinted"
      >
        <div className="church-value-grid">
          <article>
            <i className="bi bi-chat-heart" aria-hidden="true" />
            <h3>Talk with us</h3>
            <p>Share what support would be helpful with a church leader.</p>
          </article>
          <article>
            <i className="bi bi-shield-check" aria-hidden="true" />
            <h3>Care with dignity</h3>
            <p>We treat people and their circumstances with respect.</p>
          </article>
          <article>
            <i className="bi bi-people" aria-hidden="true" />
            <h3>Serve together</h3>
            <p>Ask how you can help care for others in our community.</p>
          </article>
        </div>
        <p className="welfare-note">
          For emergencies or urgent medical needs, contact the appropriate local
          emergency services.
        </p>
      </PageSection>
      <PageSection eyebrow="Take the next step" title="We are here to listen.">
        <p className="church-page-copy">
          Visit us in Magboro or send a prayer request through the contact page.
        </p>
        <Link className="btn btn-dark" to="/contact">
          Contact &amp; prayer
        </Link>
      </PageSection>
    </main>
  );
}

export function MinistriesPage() {
  const ministries = [
    {
      icon: "bi-people",
      title: "Community",
      copy: "Find a place to connect, grow in faith, and build friendships.",
    },
    {
      icon: "bi-music-note-beamed",
      title: "Worship",
      copy: "Join in worship and help create a welcoming gathering.",
    },
    {
      icon: "bi-heart",
      title: "Care & welfare",
      copy: "Offer practical kindness and support to people around us.",
    },
    {
      icon: "bi-book",
      title: "Learning & discipleship",
      copy: "Grow in understanding of Scripture and following Jesus.",
    },
  ];

  return (
    <main>
      <PageHero
        eyebrow="Find your place"
        title="Life is better together."
        summary="Explore ways to connect, grow, and serve at Christ In-you Christian Centre."
      />
      <PageSection
        eyebrow="Get connected"
        title="There is room to take part."
        className="church-page-tinted"
      >
        <div className="church-value-grid">
          {ministries.map((ministry) => (
            <article key={ministry.title}>
              <i className={`bi ${ministry.icon}`} aria-hidden="true" />
              <h3>{ministry.title}</h3>
              <p>{ministry.copy}</p>
            </article>
          ))}
        </div>
        <p className="church-page-copy ministry-note">
          Ministry groups and schedules may change. Visit or get in touch to
          find out what is currently available.
        </p>
      </PageSection>
      <PageSection eyebrow="Join us" title="Start with a visit.">
        <p className="church-page-copy">
          Come as you are, meet the church family, and ask about ways to get
          involved.
        </p>
        <Link className="btn btn-dark" to="/#visit">
          Plan your visit
        </Link>
      </PageSection>
    </main>
  );
}

export function ContactPage() {
  return (
    <main>
      <PageHero
        eyebrow="We would love to hear from you"
        title="You are welcome here."
        summary="Ask a question, plan a visit, or let us know how we can pray with you."
      />
      <PageSection eyebrow="Visit us" title="Find us in Magboro.">
        <div className="contact-card-grid">
          <article>
            <i className="bi bi-geo-alt" aria-hidden="true" />
            <h3>Our location</h3>
            <p>Magboro, Ogun State, Nigeria</p>
            <a
              href="https://www.google.com/maps/search/?api=1&query=Magboro%2C%20Ogun%20State%2C%20Nigeria"
              target="_blank"
              rel="noreferrer"
            >
              Open Google Maps
            </a>
          </article>
          <article>
            <i className="bi bi-chat-heart" aria-hidden="true" />
            <h3>Prayer &amp; care</h3>
            <p>
              We would be glad to pray with you. Speak with a church leader when
              you visit.
            </p>
            <Link to="/welfare">Learn about welfare support</Link>
          </article>
          <article>
            <i className="bi bi-envelope" aria-hidden="true" />
            <h3>Sermon updates</h3>
            <p>Receive an email when a new message is shared.</p>
            <Link to="/#subscribe">Subscribe by email</Link>
          </article>
        </div>
      </PageSection>
      <PageSection
        eyebrow="Your first visit"
        title="Come as you are."
        className="church-page-tinted"
      >
        <p className="church-page-copy">
          We have not listed service times here yet. Please check with the
          church before travelling for a specific gathering.
        </p>
        <Link className="btn btn-dark" to="/#visit">
          View location
        </Link>
      </PageSection>
    </main>
  );
}
