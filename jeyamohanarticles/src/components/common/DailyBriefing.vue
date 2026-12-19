<script setup>
import { computed } from 'vue'

const props = defineProps({
  now: {
    type: Date,
    required: true,
  },
})

const timeLabel = computed(() => new Intl.DateTimeFormat(undefined, {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
}).format(props.now))

const dateLabel = computed(() => new Intl.DateTimeFormat(undefined, {
  weekday: 'long',
  year: 'numeric',
  month: 'long',
  day: 'numeric',
}).format(props.now))
</script>

<template>
  <section
    class="daily-briefing"
    aria-labelledby="daily-briefing-title"
  >
    <header class="daily-briefing-heading">
      <h2 id="daily-briefing-title">
        See the time
      </h2>
      <time :datetime="props.now.toISOString()">{{ timeLabel }}</time>
      <p>{{ dateLabel }}</p>
    </header>

    <h3 class="daily-briefing-explore">
      Explore
    </h3>
    <nav
      class="daily-briefing-links"
      aria-label="Related links"
    >
      <a
        href="https://www.un.org/en/observances/clean-energy-day"
        target="_blank"
        rel="noopener noreferrer"
      ><span aria-hidden="true">🌿</span> Clean energy day</a>
      <a
        href="https://www.timeanddate.com/calendar/december-solstice.html"
        target="_blank"
        rel="noopener noreferrer"
      ><span aria-hidden="true">🌙</span> December solstice</a>
      <a
        href="https://www.nasa.gov/history/50-years-ago-first-apollo-astronauts-to-drive-on-the-moon-took-final-cruise/"
        target="_blank"
        rel="noopener noreferrer"
      ><span aria-hidden="true">💡</span> Lunar rover</a>
      <a
        href="https://www.nasa.gov/history/50-years-ago-apollo-17-splash-down-ends-the-beginning-of-lunar-exploration/"
        target="_blank"
        rel="noopener noreferrer"
      ><span aria-hidden="true">🚀</span> Apollo 17</a>
    </nav>
  </section>
</template>
