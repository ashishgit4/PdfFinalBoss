import { Star } from "lucide-react";

const avatars = [
  "https://github.com/ashishgit4.png",
  "https://github.com/aakashH242.png",
  "https://github.com/Sarthak-Pandey.png",
  "https://github.com/varshith-2010-3-22.png",
  "https://github.com/shubhampatel2535.png",
];

export function CommunityStrip() {
  return (
    <section className="community-strip" aria-label="Star PdfFinalBoss on GitHub">
      <a className="community-strip-inner" href="https://github.com/ashishgit4/PdfFinalBoss" target="_blank" rel="noopener noreferrer">
        <Star aria-hidden="true" className="community-star-icon" fill="currentColor" />
        <span className="community-avatars" aria-hidden="true">
          {avatars.map((avatar) => (
            <img className="community-avatar" src={avatar} alt="" key={avatar} loading="lazy" />
          ))}
        </span>
      </a>
    </section>
  );
}

export default CommunityStrip;
