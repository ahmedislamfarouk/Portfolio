import Link from 'next/link';
import Film from '@/components/Film';
import { asset, journey, me, medals, partners, stack } from '@/data/content';

const parts = [
  { id: 'eye', title: 'It sees', text: 'Finds people and objects' },
  { id: 'brain', title: 'It decides', text: 'Learns by trying, then flies itself' },
  { id: 'team', title: 'It teams up', text: 'Shares work with the fleet' },
];

/** Shown only when the 3D film cannot run. */
const Still = ({ file, alt }: { file: string; alt: string }) => <img className="still" src={asset(`/media/${file}`)} alt={alt} loading="lazy" />;

export default function Home() {
  return (
    <>
      <a className="skip" href="#code">
        Skip the intro
      </a>
      <header className="nav">
        <nav aria-label="Main">
          <a href="#medals">Medals</a>
          <a href="#code">Code</a>
          <a href="#work">Work</a>
          <a href="#experience">Experience</a>
        </nav>
        <nav aria-label="Contact and CV">
          <Link href="/cv/">CV</Link>
          <a href="#contact">Contact</a>
        </nav>
      </header>
      <noscript>
        <style>{`.film{height:auto!important}.film-stage{position:static!important;height:auto!important}.cap{position:static!important;opacity:1!important;padding:3rem 0}.cap h2.sr-only{position:static;clip-path:none;width:auto;height:auto}`}</style>
      </noscript>

      <main>
        <Film>
          <h1 className="film-name">{me.name}</h1>
          <div className="cap cap-open" data-cap="open">
            <p className="big">I teach machines to see.</p>
            <p className="cue">Scroll to fly</p>
          </div>

          {parts.map((c) => (
            <div key={c.id} className={`callout callout-${c.id}`} data-part={c.id}>
              <p>
                <strong>{c.title}</strong>
                <span>{c.text}</span>
              </p>
            </div>
          ))}

          <div className="cap cap-lens" data-cap="lens">
            <p className="big">This is what it sees.</p>
            <p>SkyVision, our graduation project</p>
          </div>
          <div className="cap cap-swarm" data-cap="swarm">
            <p className="big">One drone is not enough.</p>
          </div>

          <section className="cap cap-medal" data-cap="medal">
            <h2>Medal of Excellence</h2>
            <p>From the President of Egypt, July 2024</p>
            <Still file="medal.webp" alt="" />
          </section>
          <div className="cap cap-more" data-cap="more">
            <p className="big">And {medals.gold + medals.silver + medals.bronze} more from taekwondo.</p>
            <p>
              {medals.gold} gold, {medals.silver} silver, {medals.bronze} bronze. First place at the African Games.
            </p>
          </div>

          <h2 className="sr-only">Code</h2>
          <section className="cap side side-left" data-cap="langs">
            <h3 className="big">I code in seven languages</h3>
            <p>Mostly Python. TypeScript, JavaScript, SQL, C++, Java and R when the job needs them.</p>
          </section>
          <section className="cap side side-left" data-cap="stack">
            <h3 className="big">What I build with them</h3>
            <ul className="stack">
              {stack.map((s) => (
                <li key={s.title} data-uses={s.uses.join(' ')}>
                  <strong>{s.title}</strong>
                  <span>{s.tools}</span>
                </li>
              ))}
            </ul>
          </section>

          <h2 className="sr-only">Work</h2>
          <section className="cap side side-left" data-cap="skyvision">
            <h3 className="big">SkyVision</h3>
            <p>Our graduation project: a drone swarm for disasters.</p>
            <Still file="swarm-view.jpg" alt="Five drones flying in formation over a simulated neighbourhood" />
          </section>
          <section className="cap side side-left" data-cap="scan">
            <h3 className="big">Five drones, one map</h3>
            <p>They split up a neighbourhood, look for fires and map it together.</p>
          </section>
          <section className="cap side side-left" data-cap="partners">
            <h3 className="big">{partners.title}</h3>
            <p>{partners.text}</p>
            <p className="fine">{partners.people.replaceAll('-', '\u2011')}</p>
            <Still file="poster-skyvision.webp" alt="Top of the SkyVision poster, with both universities, the team and the problem" />
          </section>

          <h2 className="sr-only">Experience</h2>
          {journey.map((stop) => (
            <section key={stop.cap} className="cap side side-left stop" data-cap={stop.cap}>
              <h3 className="big">{stop.title}</h3>
              {stop.roles?.map((r) => (
                <p key={r.title}>
                  <strong>{r.title}</strong>
                  <span>{r.line}</span>
                  {r.dates && <span className="fine">{r.dates}</span>}
                </p>
              ))}
              {stop.line && <p>{stop.line}</p>}
              {stop.link && (
                <p>
                  <a href={asset(stop.link.href)}>{stop.link.text}</a>
                </p>
              )}
              {stop.cap === 'poster' && <Still file="poster-kidney-small.webp" alt="Research poster on diagnosing kidney transplant rejection, by Ahmed Badr, Israa Sharaby, Mohamed Abou El-Ghar, Sohail Contractor and Ayman El-Baz" />}
              {stop.cap === 'repo' && <Still file="poster-vt-small.webp" alt="Virginia Tech capstone poster: An AI powered Repository, Enhancing Student Project Reuse and Discovery" />}
              {stop.cap === 'cart' && <Still file="zed-wide.jpg" alt="People on a campus path beside the same people as 3D boxes" />}
            </section>
          ))}

          <footer className="cap cap-contact" data-cap="contact">
            <h2 className="sr-only">Let&rsquo;s talk</h2>
            <p>
              <a className="email" href={`mailto:${me.email}`}>
                {me.email}
              </a>
            </p>
            <ul>
              <li>
                <a href={me.github}>GitHub</a>
              </li>
              <li>
                <a href={me.linkedin}>LinkedIn</a>
              </li>
              <li>
                <Link href="/cv/">CV</Link>
              </li>
              <li>{me.place}</li>
            </ul>
          </footer>
        </Film>
      </main>
    </>
  );
}
