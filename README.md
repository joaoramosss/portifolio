# portfolio

Personal portfolio of João Ramos: AI developer working with LLMs, agents and computer vision.

**Live: [joaoramos.vercel.app](https://joaoramos.vercel.app)**

The page is built in front of the visitor by an "agent": every section is a span that starts as a
wireframe and gets written in, and a trace panel logs each span with its node count, approximate
tokens and time. It mirrors the per-question traces of the featured project,
[agent-text-to-sql](https://github.com/joaoramosss/agent-text-to-sql).

- Plain HTML, CSS and JavaScript: no framework, no build step, no dependencies.
- The content is real HTML from the first byte (SEO, link previews and screen readers see it);
  the animation only reveals it. Without JavaScript everything is simply visible.
- `prefers-reduced-motion` skips the animation, there is a skip button, and a second visit in the
  same session loads already built.
- Portuguese and English (`?lang=en`), with Portuguese read from the HTML and English in
  `js/i18n.js`.

## Run locally

```bash
python -m http.server 8000   # then open http://localhost:8000
```

## Deploy

Hosted on Vercel as a static site: every push to `main` is published.
