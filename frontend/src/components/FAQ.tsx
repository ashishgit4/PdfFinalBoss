import { useState } from "react";

export function FAQ() {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);

  const toggleAccordion = (index: number) => {
    setActiveIndex(activeIndex === index ? null : index);
  };

  const faqItems = [
    {
      q: "What is a password protected PDF?",
      a: "A password protected PDF is an encrypted document that requires an authorization key to either open, edit, print, or copy content. Our tool lets you clear these locks once the correct password has been supplied."
    },
    {
      q: "Is my file secure?",
      a: "Tools marked as browser processing keep files on your device. Server tools tell you before uploading."
    },
    {
      q: "Do you store my password?",
      a: "The server uses your password to protect or unlock the document. The optional classic vault stores saved passwords in your browser."
    },
    {
      q: "How does the Local Password Vault work?",
      a: "The classic tool can save a password in browser storage and offer it again for the same PDF. Saved passwords are readable by anyone with access to that browser profile."
    },
    {
      q: "Is this free?",
      a: "Yes. The tools are free to use without an account or a subscription."
    },
    {
      q: "How long are files stored?",
      a: "Browser tools process files locally. The server removes temporary uploads and results within 24 hours."
    },
    {
      q: "Can I unlock any PDF?",
      a: "You can unlock any document for which you know the correct password. We do not run brute-force crackers or dictionary attacks, ensuring compliance with security standards."
    }
  ];

  return (
    <section id="faq" className="section-faq reveal">
      <div className="container">
        <div className="faq-layout">
          <div className="faq-left">
            <span className="eyebrow">[ FAQ ]</span>
            <h2 className="section-title">Frequently Asked Questions</h2>
          </div>
          
          <div className="faq-right">
            <div className="accordion">
              {faqItems.map((item, index) => (
                <div 
                  key={index} 
                  className={`accordion-item ${activeIndex === index ? "active" : ""}`}
                >
                  <button className="accordion-trigger" onClick={() => toggleAccordion(index)}>
                    <span>{item.q}</span>
                    <svg className="accordion-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <polyline points="6 9 12 15 18 9"></polyline>
                    </svg>
                  </button>
                  <div 
                    className="accordion-content" 
                    style={{ maxHeight: activeIndex === index ? "400px" : "0px" }}
                  >
                    <div className="accordion-content-inner">
                      {item.a}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
export default FAQ;
