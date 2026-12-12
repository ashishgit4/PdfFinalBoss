import { Star } from "lucide-react";

const usernames = [
  "ashishgit4",
  "aakashH242",
  "Sarthak-Pandey",
  "varshith-2010-3-22",
  "shubhampatel2535",
];

export function CommunityStrip() {
  return (
    <section className="community-strip" aria-label="PdfFinalBoss on GitHub">
      <div className="community-strip-inner">
        <a href="https://github.com/ashishgit4/PdfFinalBoss" target="_blank" rel="noopener noreferrer" aria-label="Star PdfFinalBoss on GitHub">
          <Star aria-hidden="true" className="community-star-icon" fill="currentColor" />
        </a>
        <div className="community-avatars">
          {usernames.map((username) => (
            <a
              className="community-profile"
              key={username}
              href={`https://github.com/${username}`}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open @${username} on GitHub`}
            >
              <img className="community-avatar" src={`https://github.com/${username}.png?size=128`} alt="" loading="lazy" />
              <span className="community-username" aria-hidden="true">@{username}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
}

export default CommunityStrip;
