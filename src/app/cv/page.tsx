import type { Metadata } from 'next';
import Link from 'next/link';
import PrintButton from '@/components/PrintButton';
import { cart, education, me, medals, moreBuilds, roles, skills, skyvision } from '@/data/content';

export const metadata: Metadata = { title: 'CV, Ahmed Badr' };

const bare = (url: string) => url.replace(/^https:\/\/(www\.)?/, '');

export default function CV() {
  return (
    <main className="cv">
      <div className="cv-bar">
        <Link href="/">Back to the site</Link>
        <PrintButton />
      </div>

      <header>
        <h1>{me.fullName}</h1>
        <p>
          {me.place}, <a href={`mailto:${me.email}`}>{me.email}</a>
          <br />
          <a href={me.github}>{bare(me.github)}</a>, <a href={me.linkedin}>{bare(me.linkedin)}</a>
        </p>
      </header>

      <section>
        <h2>Education</h2>
        {education.map((r) => (
          <article key={r.title}>
            <h3>{r.title}</h3>
            <p className="dates">{r.dates}</p>
            <p>
              {r.place}. {r.detail}
            </p>
          </article>
        ))}
      </section>

      <section>
        <h2>Honours and taekwondo</h2>
        <article className="full">
          <p>
            <strong>Medal of Excellence from the President of Egypt, July 2024.</strong> First place, African Games, March
            2024. {medals.gold} gold, {medals.silver} silver and {medals.bronze} bronze medals with the Egyptian national
            team. Third-dan black belt. Coach at Smouha Sporting Club since November 2021.
          </p>
        </article>
      </section>

      <section>
        <h2>Experience</h2>
        {roles.map((r) => (
          <article key={r.title + r.dates}>
            <h3>
              {r.title}, {r.place}
            </h3>
            <p className="dates">{r.dates}</p>
            <p>{r.detail}</p>
          </article>
        ))}
      </section>

      <section>
        <h2>Projects</h2>
        {[cart, skyvision, ...moreBuilds].map((b) => (
          <article key={b.title} className="full">
            <h3>{b.title}</h3>
            <p>
              {b.text} {b.tools}.
            </p>
          </article>
        ))}
      </section>

      <section>
        <h2>Skills</h2>
        <dl>
          {skills.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </section>
    </main>
  );
}
