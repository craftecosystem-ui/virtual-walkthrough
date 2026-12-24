import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { EXHIBITION_TITLE } from '../src/museum/config/infographics'
import { en } from '../src/museum/i18n/en'
import { figuresIn, LANGS, loc, numberIn } from '../src/museum/i18n/core'
import { home } from '../src/museum/i18n/more/home'
import { alternates, spoken, type Search } from '../src/museum/i18n/page'
import captured from './landing/captured.json'
import { ExhibitionList } from './landing/ExhibitionList'
import { Shot } from './landing/Shot'
import { HeroMedia } from './landing/HeroMedia'
import { LandingNav } from './landing/LandingNav'
import { PageLang } from './PageLang'
import './landing/landing.css'
import { searchWords } from '../src/server/sutradhar'
import { linkCard, wordsIn } from './linkCard'

type SpaceId = keyof typeof home extends infer K ? (K extends `home.space.${infer I}` ? (I extends `${string}.text` ? never : I) : never) : never

/** The curators' title and description are the front page's in English (wordsIn). */
export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const s = await spoken(searchParams)
  const p = s.part(home)
  const w = wordsIn(s, await searchWords())
  return { title: w.title || p('home.title'), description: w.description || p('home.about'), alternates: alternates('/'), ...linkCard(w, s) }
}

/** Query params that belong to the 3D gallery (legacy links used to point at `/`). */
const GALLERY_PARAMS = ['autostart', 'quality', 'static', 'debug', 'tour', 'renderer', 'exhibition', 'vr', 'noanalytics', 'decor', 'fx', 'shadows', 'area', 'ao', 'bloom', 'dpr']

/*
 * Every picture on this page is a real frame of the museum, captured by
 * `node scripts/capture-landing.mjs` into public/brand/landing/. That script also rewrites
 * ./landing/captured.json (bundled, so it works on serverless hosts where /public isn't on
 * disk); anything not listed renders as a quiet placeholder instead of a broken image.
 */
const IMG = '/brand/landing'
const CAPTURED = new Set<string>(captured.files)
const img = (name: string) => (CAPTURED.has(name) ? `${IMG}/${name}` : null)

const NAV = ['about', 'spaces', 'experience', 'visit', 'access'] as const

/** Their names and lines are `home.space.<id>` in i18n/more/home.ts. */
const SPACES: { id: SpaceId; image: string; wide?: boolean }[] = [
  { id: 'atrium', image: 'atrium.jpg', wide: true },
  { id: 'reveal', image: 'court.jpg', wide: true },
  { id: 'passage', image: 'passage.jpg' },
  { id: 'gallery-a', image: 'gallery.jpg' },
  { id: 'gallery-d', image: 'gallery-d.jpg' },
  { id: 'theatre', image: 'theatre.jpg' },
  { id: 'workshop', image: 'workshop.jpg', wide: true },
  { id: 'courtyard', image: 'courtyard.jpg', wide: true },
]

interface Feature {
  id: 'tour' | 'studio' | 'info' | 'examine' | 'inspect' | 'light' | 'theatre' | 'photo'
  image: string
  /** Second image, revealed diagonally (used for the time-of-day pair). */
  pair?: { image: string; labels: ['time.golden', 'time.night'] }
  large?: boolean
  link?: { href: string; label: 'home.exp.tour' | 'home.exp.studio' }
}

/** Their titles and texts are `home.feature.<id>` in i18n/more/home.ts. */
const FEATURES: Feature[] = [
  { id: 'tour', image: 'f-tour.jpg', large: true, link: { href: '/gallery?autostart&tour', label: 'home.exp.tour' } },
  { id: 'studio', image: 'f-studio.jpg', large: true, link: { href: '/gallery#object=print-studio', label: 'home.exp.studio' } },
  { id: 'info', image: 'f-info.jpg' },
  { id: 'examine', image: 'f-examine.jpg' },
  { id: 'inspect', image: 'f-inspect.jpg' },
  { id: 'light', image: 'f-golden.jpg', pair: { image: 'f-night.jpg', labels: ['time.golden', 'time.night'] } },
  { id: 'theatre', image: 'f-theatre.jpg' },
  { id: 'photo', image: 'f-photo.jpg' },
]

function SectionHead({ num, eyebrow, title, lede, id }: { num: string; eyebrow: string; title: string; lede?: string; id: string }) {
  return (
    <header className="lp-head" data-reveal>
      <p className="lp-eyebrow">
        <span>{num}</span>
        {eyebrow}
      </p>
      <div className="lp-head__row">
        <h2 id={id} className="lp-h2">
          {title}
        </h2>
        {lede && <p className="lp-lede">{lede}</p>}
      </div>
    </header>
  )
}

export default async function LandingPage({ searchParams }: { searchParams: Search }) {
  // Legacy deep links (`/?autostart…`) and museum-only params go straight to the gallery.
  const sp = await searchParams
  if (Object.keys(sp).some((k) => GALLERY_PARAMS.includes(k))) {
    const qs = new URLSearchParams()
    for (const [k, v] of Object.entries(sp)) {
      if (Array.isArray(v)) v.forEach((x) => qs.append(k, x))
      else if (v !== undefined) qs.append(k, v)
    }
    const q = qs.toString().replace(/=(&|$)/g, '$1')
    redirect(`/gallery${q ? `?${q}` : ''}`)
  }

  const speech = await spoken(searchParams)
  const { lang, to } = speech
  const p = speech.part(home)
  const n = (v: number) => numberIn(lang, v)
  const two = (v: number) => numberIn(lang, v, { minimumIntegerDigits: 2 })
  const title = loc(EXHIBITION_TITLE, 'title', lang)
  const heroVideo = img('hero.webm')
  // Poster: the film's first frame, else the hero still, else any captured room (never the
  // share card — it has the title baked in). Nothing captured → a quiet dark gradient.
  const heroPoster = (heroVideo && img('hero-film.jpg')) || img('hero.jpg') || img('court.jpg') || img('atrium.jpg')
  const closing = img('courtyard.jpg') ?? img('hero.jpg') ?? img('court.jpg')
  const year = figuresIn(lang, String(new Date().getFullYear()))

  return (
    <div className="lp" id="top" lang={speech.tag} dir={speech.dir}>
      <PageLang tag={speech.tag} dir={speech.dir} />
      <a className="lp-skip" href="#main">
        {p('home.skip')}
      </a>
      <LandingNav
        lang={lang}
        links={NAV.map((id) => ({ href: `#${id}`, label: p(`home.nav.${id}`), num: two(NAV.indexOf(id) + 1) }))}
        to={{ gallery: to('/gallery'), tour: to('/gallery?autostart&tour'), guide: to('/guide') }}
        words={{ brand: p('home.brand'), sections: p('home.sections'), open: p('home.menu.open'), close: p('home.menu.close'), enter: p('home.enter.short'), enterMenu: p('home.enter.menu'), tour: speech.t('entry.tour'), guide: p('home.guide'), logoDc: speech.t('entry.logoDc'), logoIit: p('home.iit'), language: speech.t('lang.label') }}
      />

      <main id="main">
        {/* ─────────────────────────────── Hero */}
        <section className="lp-hero" aria-labelledby="lp-title">
          <HeroMedia poster={heroPoster} video={heroVideo} alt={p('home.hero.alt')} />
          <div className="lp-hero__scrim" aria-hidden="true" />
          <div className="lp-hero__inner lp-wrap">
            <div className="lp-hero__text">
              <p className="lp-hero__kicker">{loc(EXHIBITION_TITLE, 'kicker', lang)}</p>
              <h1 id="lp-title" className="lp-hero__title">
                {title}
              </h1>
              <p className="lp-hero__sub">{p('home.hero')}</p>
              <div className="lp-cta">
                <a className="lp-btn lp-btn--primary lp-btn--lg" href={to('/gallery')}>
                  {p('home.enter')}
                  <svg className="lp-btn__arrow" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M4 10h11M11 5.5 15.5 10 11 14.5" />
                  </svg>
                </a>
                <a className="lp-btn lp-btn--glass lp-btn--lg" href={to('/gallery?autostart&tour')}>
                  <svg className="lp-btn__play" viewBox="0 0 20 20" aria-hidden="true">
                    <circle cx="10" cy="10" r="8.25" />
                    <path d="M8.3 6.9v6.2l5-3.1z" />
                  </svg>
                  {speech.t('entry.tour')}
                </a>
              </div>
            </div>
            <dl className="lp-hero__facts">
              <div>
                <dt>{p('home.nav.spaces')}</dt>
                <dd>{p('home.facts.spaces')}</dd>
              </div>
              <div>
                <dt>{p('home.facts.languages')}</dt>
                <dd>
                  {LANGS.length > 4
                    ? p('home.facts.count', { n: LANGS.length - 1 })
                    : LANGS.map((l, i) => (
                        <span key={l.id}>
                          {i > 0 && ' · '}
                          <span className="ui-native" lang={l.tag} dir={l.dir}>{l.native}</span>
                        </span>
                      ))}
                </dd>
              </div>
              <div>
                <dt>{p('home.facts.admission')}</dt>
                <dd>{p('home.facts.free')}</dd>
              </div>
            </dl>
          </div>
          <a className="lp-scroll" href="#about">
            <span>{p('home.scroll')}</span>
            <span className="lp-scroll__line" aria-hidden="true" />
          </a>
        </section>

        {/* ─────────────────────────────── 01 Intro */}
        <section className="lp-section lp-intro" aria-labelledby="about">
          <div className="lp-wrap lp-intro__grid">
            <div data-reveal>
              <p className="lp-eyebrow">
                <span>{two(1)}</span>
                {p('home.nav.about')}
              </p>
              <h2 id="about" className="lp-h2 lp-intro__title">
                {p('home.intro.title')}
              </h2>
            </div>
            <div className="lp-intro__body" data-reveal>
              <p className="lp-intro__lead">{loc(EXHIBITION_TITLE, 'intro', lang)}</p>
              <p>
                {p('home.intro.text')}
              </p>
              <ul className="lp-intro__facts">
                <li>
                  <strong>{n(SPACES.length)}</strong>
                  <span>{p('home.intro.spaces')}</span>
                </li>
                <li>
                  <strong>{n(LANGS.length)}</strong>
                  <span>{p('home.intro.languages')}</span>
                </li>
                <li>
                  <strong>{n(0)}</strong>
                  <span>{p('home.intro.none')}</span>
                </li>
              </ul>
            </div>
          </div>
        </section>

        <ExhibitionList also={p('home.expo.also')} main={p('home.expo.main')} lang={lang} />

        {/* ─────────────────────────────── 02 Spaces */}
        <section className="lp-section lp-spaces" aria-labelledby="spaces">
          <div className="lp-wrap">
            <SectionHead id="spaces" num={two(2)} eyebrow={p('home.spaces.eyebrow')} title={p('home.spaces.title')} lede={p('home.spaces.text')} />
            <ul className="lp-spaces__grid">
              {SPACES.map((s, i) => (
                <li key={s.id} className={s.wide ? 'is-wide' : undefined} data-reveal>
                  <a className="lp-space" href={to(`/gallery#zone=${s.id}`)}>
                    <Shot src={img(s.image)} alt="" label={p(`home.space.${s.id}`)} className="lp-space__img" />
                    <span className="lp-space__meta">
                      <span className="lp-space__num">{two(i + 1)}</span>
                      <span className="lp-space__name">{p(`home.space.${s.id}`)}</span>
                    </span>
                    <span className="lp-space__line">{p(`home.space.${s.id}.text`)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ─────────────────────────────── 03 Experience */}
        <section className="lp-section lp-exp" aria-labelledby="experience">
          <div className="lp-wrap">
            <SectionHead id="experience" num={two(3)} eyebrow={p('home.exp.eyebrow')} title={p('home.exp.title')} lede={p('home.exp.text')} />
            <ul className="lp-exp__grid">
              {FEATURES.map((f) => {
                const a = img(f.image)
                const b = f.pair ? img(f.pair.image) : null
                const name = p(`home.feature.${f.id}`)
                return (
                  <li key={f.id} className={`lp-feature${f.large ? ' is-large' : ''}`} data-reveal>
                    {f.pair && a && b ? (
                      <span className="lp-shot lp-feature__img lp-pair">
                        <img src={a} alt={`${name}: ${speech.t(f.pair.labels[0])}`} loading="lazy" decoding="async" />
                        <img className="lp-pair__b" src={b} alt={`${name}: ${speech.t(f.pair.labels[1])}`} loading="lazy" decoding="async" />
                        <span className="lp-pair__label lp-pair__label--a">{speech.t(f.pair.labels[0])}</span>
                        <span className="lp-pair__label lp-pair__label--b">{speech.t(f.pair.labels[1])}</span>
                      </span>
                    ) : (
                      <Shot src={a} alt={p('home.exp.alt', { title: name })} label={name} className="lp-feature__img" />
                    )}
                    <div className="lp-feature__text">
                      <h3>{name}</h3>
                      <p>{p(`home.feature.${f.id}.text`)}</p>
                      {f.link && (
                        <a className="lp-link" href={to(f.link.href)}>
                          {p(f.link.label)}
                          <svg viewBox="0 0 20 20" aria-hidden="true">
                            <path d="M4 10h11M11 5.5 15.5 10 11 14.5" />
                          </svg>
                        </a>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </section>

        {/* ─────────────────────────────── 04 Visit */}
        <section className="lp-section lp-visit" aria-labelledby="visit">
          <div className="lp-wrap lp-split">
            <div className="lp-split__media" data-reveal>
              <Shot src={img('f-walk.jpg')} alt={p('home.visit.alt')} label={p('home.visit.label')} className="lp-split__img" />
            </div>
            <div className="lp-split__text" data-reveal>
              <p className="lp-eyebrow">
                <span>{two(4)}</span>
                {p('home.visit.eyebrow')}
              </p>
              <h2 id="visit" className="lp-h2">
                {p('home.visit.title')}
              </h2>
              <ol className="lp-steps">
                {([1, 2, 3, 4] as const).map((i) => (
                  <li key={i} data-n={two(i)}>
                    <h3>{p(`home.step.${i}`)}</h3>
                    <p>{p(`home.step.${i}.text`)}</p>
                  </li>
                ))}
              </ol>
              <p className="lp-small">{p('home.visit.best')}</p>
            </div>
          </div>
        </section>

        {/* ─────────────────────────────── 05 Access */}
        <section className="lp-section lp-access" aria-labelledby="access">
          <div className="lp-wrap lp-split lp-split--flip">
            <div className="lp-split__media" data-reveal>
              <Shot src={img('f-hindi.jpg')} alt={p('home.access.alt')} label={p('home.access.label')} className="lp-split__img" />
            </div>
            <div className="lp-split__text" data-reveal>
              <p className="lp-eyebrow">
                <span>{two(5)}</span>
                {p('home.access.eyebrow')}
              </p>
              <h2 id="access" className="lp-h2">
                {p('home.access.title')}
              </h2>
              <p className="lp-langs" aria-label={p('home.access.languages')}>
                {LANGS.map((l) => (
                  <span key={l.id} className="ui-native" lang={l.tag} dir={l.dir}>
                    {l.native}
                  </span>
                ))}
              </p>
              <p className="lp-body">{p('home.access.text')}</p>
              <ul className="lp-checks">
                {([1, 2, 3, 4] as const).map((i) => (
                  <li key={i}>{p(`home.access.${i}`)}</li>
                ))}
              </ul>
              <a className="lp-link" href={to('/guide')}>
                {p('home.access.guide')}
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h11M11 5.5 15.5 10 11 14.5" />
                </svg>
              </a>
            </div>
          </div>
        </section>

        {/* ─────────────────────────────── Partners */}
        <section className="lp-partners" aria-labelledby="lp-partners">
          <div className="lp-wrap" data-reveal>
            <h2 id="lp-partners" className="lp-eyebrow lp-eyebrow--center">
              {speech.t('partners.presented')}
            </h2>
            <ul className="lp-partners__logos">
              <li>
                <img src="/brand/dc-handicrafts.png" width={642} height={240} alt={speech.t('entry.logoDc')} loading="lazy" />
                <span lang="en">DC Handicrafts</span>
              </li>
              <li aria-hidden="true" className="lp-partners__rule" />
              <li>
                <img src="/brand/iit-kharagpur.svg" width={268} height={300} alt={speech.t('entry.logoIit')} loading="lazy" />
                <span>{p('home.iit')}</span>
              </li>
            </ul>
          </div>
        </section>

        {/* ─────────────────────────────── Closing CTA */}
        <section className="lp-closing" aria-labelledby="lp-closing">
          {closing && <img className="lp-closing__img" src={closing} alt="" loading="lazy" decoding="async" />}
          <div className="lp-closing__scrim" aria-hidden="true" />
          <div className="lp-wrap lp-closing__inner" data-reveal>
            <p className="lp-hero__kicker">{p('home.open')}</p>
            <h2 id="lp-closing" className="lp-closing__title">
              {p('home.step.inside')}
            </h2>
            <div className="lp-cta lp-cta--center">
              <a className="lp-btn lp-btn--primary lp-btn--lg" href={to('/gallery')}>
                {p('home.enter')}
                <svg className="lp-btn__arrow" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h11M11 5.5 15.5 10 11 14.5" />
                </svg>
              </a>
              <a className="lp-btn lp-btn--glass lp-btn--lg" href={to('/gallery?autostart&tour')}>
                {speech.t('entry.tour')}
              </a>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-foot">
        <div className="lp-wrap lp-foot__grid">
          <div className="lp-foot__brand">
            <p className="lp-foot__title">{speech.t('site.name')}</p>
            <p>{p('home.foot.line')}</p>
          </div>
          <nav className="lp-foot__col" aria-label={p('home.nav.visit')}>
            <p className="lp-foot__label">{p('home.nav.visit')}</p>
            <a href={to('/gallery')}>{p('home.foot.gallery')}</a>
            <a href={to('/gallery?autostart&tour')}>{speech.t('tour.label')}</a>
            <a href={to('/guide')}>{p('home.guide')}</a>
          </nav>
          <nav className="lp-foot__col" aria-label={p('home.foot.about')}>
            <p className="lp-foot__label">{p('home.foot.exhibition')}</p>
            <a href="#about">{p('home.foot.about')}</a>
            <a href="#spaces">{p('home.nav.spaces')}</a>
            <a href="/admin">{p('home.foot.curators')}</a>
          </nav>
        </div>
        <div className="lp-wrap lp-foot__base">
          <span>{p('home.copyright', { year })}</span>
          <a href="#top">{p('home.top')} ↑</a>
        </div>
      </footer>
    </div>
  )
}
