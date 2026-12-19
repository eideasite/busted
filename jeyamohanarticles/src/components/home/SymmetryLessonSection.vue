<template>
  <section
    class="home-symmetry-section surface-card"
    aria-labelledby="symmetry-heading"
  >
    <header class="symmetry-heading">
      <span class="eyebrow">Explore shapes</span>
      <h2 id="symmetry-heading">
        Symmetry: two ways to see a shape
      </h2>
      <p>A fold line and a center point help show how a shape’s parts relate.</p>
    </header>
    <div class="symmetry-panels">
      <article class="symmetry-panel">
        <span class="symmetry-panel-number">01</span>
        <h3>Bilateral symmetry</h3>
        <p>A line is an axis of symmetry when folding a shape along it makes the two halves match. A shape can have more than one axis.</p>
        <p><strong>Examples:</strong> A, M, T, U and V in standard block capitals; a heart; and a human body or butterfly, which are approximate examples in nature.</p>
      </article>
      <article class="symmetry-panel">
        <span class="symmetry-panel-number">02</span>
        <h3>Radial symmetry</h3>
        <p>Similar parts repeat around a center. A radially symmetric shape matches itself after certain rotations; a line through its center does not necessarily divide it into matching halves.</p>
        <p><strong>Examples:</strong> Many starfish, jellyfish and flowers. Their symmetry axes and rotational patterns vary by species.</p>
      </article>
    </div>
    <aside class="symmetry-note">
      <h3>“Half” and “radius” are different</h3>
      <p>A half is one of two equal parts. A circle’s radius is the distance from its center to its circumference; its diameter is two radii.</p>
      <p class="symmetry-correction">
        Earth’s equator divides the Northern and Southern Hemispheres. The Prime Meridian and the opposite 180° meridian are used to define the Eastern and Western Hemispheres.
      </p>
      <div class="symmetry-sources">
        <h4 id="symmetry-sources-heading">
          Sources
        </h4>
        <ul aria-labelledby="symmetry-sources-heading">
          <li>
            <a
              href="https://www.nasa.gov/learning-resources/for-kids-and-students/what-is-earth/"
              target="_blank"
              rel="noopener noreferrer"
            >NASA: Equator</a>
          </li>
          <li>
            <a
              href="https://science.nasa.gov/eclips/resources/glossary/"
              target="_blank"
              rel="noopener noreferrer"
            >NASA: Prime Meridian</a>
          </li>
          <li>
            <a
              href="https://openstax.org/books/intermediate-algebra-2e/pages/11-1-distance-and-midpoint-formulas-circles"
              target="_blank"
              rel="noopener noreferrer"
            >OpenStax: Radius</a>
          </li>
          <li>
            <a
              href="https://www.mathsisfun.com/geometry/symmetry-reflection.html"
              target="_blank"
              rel="noopener noreferrer"
            >Reflection symmetry</a>
          </li>
        </ul>
      </div>
    </aside>
  </section>
</template>

<style scoped>
.home-symmetry-section { display: grid; gap: 14px; padding: 18px; }
.symmetry-heading { display: grid; gap: 7px; }
.symmetry-heading h2, .symmetry-heading p, .symmetry-panel h3, .symmetry-panel p, .symmetry-note h3, .symmetry-note p { margin: 0; }
.symmetry-panels { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
.symmetry-panel, .symmetry-note { padding: 18px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface-muted); }
.symmetry-panel-number { color: var(--brand); font-size: .75rem; font-weight: 700; letter-spacing: .08em; }
.symmetry-panel h3, .symmetry-note h3 { margin: 7px 0 10px; font-size: 1.05rem; }
.symmetry-panel p + p, .symmetry-note p + p { margin-top: 10px; }
.symmetry-note { margin: 0; }
.symmetry-sources { display: grid; gap: 8px; margin-top: 16px; }
.symmetry-sources h4 { margin: 0; font-size: .9rem; }
.symmetry-sources ul { display: flex; flex-wrap: wrap; gap: 8px 18px; margin: 0; padding: 0; list-style: none; }
.symmetry-sources a { color: var(--brand); text-underline-offset: 3px; }
@media (max-width: 600px) { .symmetry-panels { grid-template-columns: minmax(0, 1fr); } .symmetry-panel, .symmetry-note { padding: 15px; } }
</style>
