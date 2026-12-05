# portfolio

Personal portfolio of João Ramos: AI developer working with LLMs, agents and computer vision.

**Live: [joaoramoss.vercel.app](https://joaoramoss.vercel.app)**

The page is built from scratch, in front of the visitor, by a team of simulated agents. Five
named cursors (planner, writer, designer, coder, reviewer) work in parallel: each one picks the
next node in reading order, flies to it, drags a selection box over it and then types the text,
places the block or reveals the media. Sections are built as they scroll into view, containers
are drawn before their contents, and the agents speed up when there is a backlog. A bar at the
bottom shows who is busy and keeps a trace of every task (node, approximate tokens, time), like
the per-question traces of the featured project,
[agent-text-to-sql](https://github.com/joaoramosss/agent-text-to-sql).

- Plain HTML, CSS and JavaScript: no framework, no build step, no dependencies.
- The content is real HTML from the first byte (SEO, link previews and screen readers see it);
  the agents only reveal it, and layout space is reserved so nothing jumps. Without JavaScript
  everything is simply visible.
- A skip button finishes the build at once, and `prefers-reduced-motion` gets the page ready.
- Portuguese and English (`?lang=en`), with Portuguese read from the HTML and English in
  `js/i18n.js`.

## Run locally

```bash
python -m http.server 8000   # then open http://localhost:8000
```

## Deploy

Hosted on Vercel as a static site: every push to `main` is published.
