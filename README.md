# Winter Snow Globe ❄️

An interactive 3D snow globe for the browser. Inside the glass are a snowy cabin, a pine tree and a frozen waterfall under the northern lights.

## Features

- Drag to rotate the globe, scroll or pinch to zoom
- Shake it with the button, a double tap, or by shaking your phone (where the browser allows it)
- Switch between night, with an aurora, and day, with a sun halo
- Tap the glowing lights to open short notes

## Getting started

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/yacineboudjabout-ummto/winter-snow-globe.git
cd winter-snow-globe
npm install
npm run dev
```

Then open http://localhost:5173.

## Make it your own

All the main text is in [`src/data/notes.ts`](src/data/notes.ts): the header, the subtitle, the word engraved on the plaque and the three notes.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Checks types and builds into `dist` |
| `npm run preview` | Serves the production build locally |
| `npm run typecheck` | Checks types only |

## Built with

React, TypeScript, Three.js, React Three Fiber, Framer Motion, Tailwind CSS and Vite.
