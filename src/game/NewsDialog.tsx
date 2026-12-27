import { Modal } from "./Modal";
import { NEWS_TAG_NAME, Release } from "./news";

/** What's new: the releases given, each with its lines. */
export function NewsDialog({ news, onRules, onClose }: { news: Release[]; onRules: () => void; onClose: () => void }) {
  return (
    <Modal title="What's new" onClose={onClose}>
      {news.map((r) => (
        <section key={r.id} className="md-news">
          {r.major && <p className="md-news-major">Major update</p>}
          <h3>
            {r.title} <small>{r.date}</small>
          </h3>
          {r.major && (
            <>
              <p>{r.major.intro}</p>
              {r.major.pictures.map((p) => (
                <figure key={p.src}>
                  <img src={p.src} alt={p.alt} width={750} height={400} loading="lazy" />
                  <figcaption>
                    <b>{p.title}</b>
                    {p.text}
                  </figcaption>
                </figure>
              ))}
              <h4>And also</h4>
            </>
          )}
          <ul>
            {r.items.map((item, i) => (
              <li key={i}>
                <span className={`md-news-tag md-news-${item.tag}`}>{NEWS_TAG_NAME[item.tag]}</span>
                <span>{item.text}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="md-row">
        <button className="md-btn" onClick={onRules}>
          Open the rulebook
        </button>
        <button className="md-btn md-primary" onClick={onClose}>
          Got it
        </button>
      </div>
    </Modal>
  );
}
