import { useEffect, useState } from "react";
import { Star } from "lucide-react";

const repository = "https://github.com/ashishgit4/PdfFinalBoss";

type RepositoryStats = {
  stargazers_count: number;
};

type Contributor = {
  id: number;
  login: string;
  avatar_url: string;
  html_url: string;
};

export function CommunityStrip() {
  const [stars, setStars] = useState<number | null>(null);
  const [contributors, setContributors] = useState<Contributor[]>([]);

  useEffect(() => {
    const controller = new AbortController();

    fetch("https://api.github.com/repos/ashishgit4/PdfFinalBoss", {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("GitHub stats unavailable");
        return response.json() as Promise<RepositoryStats>;
      })
      .then((data) => setStars(data.stargazers_count))
      .catch(() => undefined);

    fetch("https://api.github.com/repos/ashishgit4/PdfFinalBoss/contributors?per_page=6", {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error("GitHub contributors unavailable");
        return response.json() as Promise<Contributor[]>;
      })
      .then((data) => setContributors(data.slice(0, 6)))
      .catch(() => undefined);

    return () => controller.abort();
  }, []);

  return (
    <section className="community-strip reveal" aria-label="PdfFinalBoss on GitHub">
      <div className="community-strip-inner">
        <div className="community-rule" />
        <p className="community-stars">
          <Star aria-hidden="true" className="community-star-icon" fill="currentColor" />
          <span>{stars === null ? "Open source PDF tools" : `Starred by ${stars} ${stars === 1 ? "person" : "people"}`}</span>
          <Star aria-hidden="true" className="community-star-icon" fill="currentColor" />
        </p>
        {contributors.length > 0 && (
          <div className="community-people" aria-label="Project contributors">
            <div className="community-avatars">
              {contributors.map((contributor) => (
                <a
                  className="community-avatar-link"
                  href={contributor.html_url}
                  key={contributor.id}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View ${contributor.login} on GitHub`}
                  title={contributor.login}
                >
                  <img src={contributor.avatar_url} alt="" loading="lazy" />
                </a>
              ))}
            </div>
            <span className="community-contributor-label">People building PdfFinalBoss</span>
          </div>
        )}
        <a className="community-cta" href={repository} target="_blank" rel="noopener noreferrer">
          <Star aria-hidden="true" fill="currentColor" />
          <span>Star the repo</span>
        </a>
        <div className="community-rule" />
      </div>
    </section>
  );
}

export default CommunityStrip;
