<script setup lang="ts">
/**
 * Line chart of a product's unit prices over time, one line per shop. All
 * purchases must share one currency and basis. Hover for exact prices; the
 * table below gives the same data without the chart.
 */
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { PriceBasis } from '@/storage'
import { fromLocal } from '@/utils/datetime'
import { formatAmount } from '@/utils/money'
import { basisSuffix, shopsByUsage, type Purchase } from '@/utils/productStats'
import { productKey } from '@/storage'

const props = defineProps<{
  purchases: Purchase[]
  currency: string
  basis: PriceBasis
  /** Shops in colour order, so colours stay put when the unit changes. Defaults to usage order. */
  shops?: string[]
}>()

/** Categorical slots; a ninth shop and beyond fold into the table only. */
const MAX_SERIES = 8
const HEIGHT = 240
const MARGIN = { top: 16, right: 16, bottom: 28, left: 64 }
const LABEL_WIDTH = 84 // room for direct labels at line ends
const DAY = 86_400_000

const root = ref<HTMLElement>()
const width = ref(600)
let observer: ResizeObserver | undefined

onMounted(() => {
  if (!root.value) return
  width.value = root.value.clientWidth || width.value
  if (typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(([entry]) => {
    if (entry) width.value = Math.max(240, entry.contentRect.width)
  })
  observer.observe(root.value)
})
onBeforeUnmount(() => observer?.disconnect())

const format = (minor: number) => formatAmount(minor, props.currency)
const suffix = computed(() => basisSuffix(props.basis))

const allShops = computed(() => {
  const present = new Set(props.purchases.map((p) => productKey(p.shop)))
  const order = props.shops ?? shopsByUsage(props.purchases)
  return order.filter((shop) => present.has(productKey(shop)))
})
const charted = computed(() => allShops.value.slice(0, MAX_SERIES))
const hiddenShops = computed(() => allShops.value.length - charted.value.length)
/** Direct labels at line ends only for a few series; the legend covers the rest. */
const directLabels = computed(() => charted.value.length >= 2 && charted.value.length <= 4)

const plot = computed(() => ({
  left: MARGIN.left,
  right: width.value - MARGIN.right - (directLabels.value ? LABEL_WIDTH : 0),
  top: MARGIN.top,
  bottom: HEIGHT - MARGIN.bottom,
}))

const times = computed(() => props.purchases.map((p) => fromLocal(p.date, p.time).getTime()))

const xDomain = computed(() => {
  const min = Math.min(...times.value)
  const max = Math.max(...times.value)
  return min === max ? [min - DAY, max + DAY] : [min, max]
})

/** Round tick values covering the prices, with a little headroom. */
const yTicks = computed(() => {
  const prices = props.purchases.map((p) => p.unitPrice)
  let min = Math.min(...prices)
  let max = Math.max(...prices)
  if (min === max) {
    const pad = Math.max(1, Math.round(min * 0.1))
    min -= pad
    max += pad
  }
  const rough = (max - min) / 4
  const magnitude = 10 ** Math.floor(Math.log10(rough))
  const step = ([1, 2, 5, 10].find((m) => m * magnitude >= rough) ?? 10) * magnitude
  const start = Math.max(0, Math.floor(min / step) * step)
  const ticks: number[] = []
  for (let v = start; v <= max + step / 2 && ticks.length < 12; v += step) ticks.push(v)
  if (ticks.at(-1)! < max) ticks.push(ticks.at(-1)! + step)
  return ticks
})

const x = (t: number) => {
  const [a, b] = xDomain.value as [number, number]
  return plot.value.left + ((t - a) / (b - a)) * (plot.value.right - plot.value.left)
}
const y = (v: number) => {
  const ticks = yTicks.value
  const a = ticks[0]!
  const b = ticks.at(-1)!
  return plot.value.bottom - ((v - a) / (b - a || 1)) * (plot.value.bottom - plot.value.top)
}

const xTicks = computed(() => {
  const [a, b] = xDomain.value as [number, number]
  const count = Math.max(2, Math.min(5, Math.floor((plot.value.right - plot.value.left) / 110)))
  const sameYear = new Date(a).getFullYear() === new Date(b).getFullYear()
  return Array.from({ length: count }, (_, i) => {
    const t = a + ((b - a) * i) / (count - 1)
    return {
      t,
      label: new Date(t).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        ...(sameYear ? {} : { year: '2-digit' }),
      }),
    }
  })
})

interface Point {
  cx: number
  cy: number
  purchase: Purchase
  series: number
}

const series = computed(() =>
  charted.value.map((shop, index) => {
    const key = productKey(shop)
    const points: Point[] = props.purchases.flatMap((purchase, i) =>
      productKey(purchase.shop) === key
        ? [{ cx: x(times.value[i]!), cy: y(purchase.unitPrice), purchase, series: index }]
        : [],
    )
    const path = points.map((p, i) => `${i ? 'L' : 'M'}${p.cx},${p.cy}`).join('')
    return { shop, index, points, path }
  }),
)

/** End-of-line labels, nudged apart vertically so they don't overlap. */
const endLabels = computed(() => {
  if (!directLabels.value) return []
  const labels = series.value
    .map((s) => ({ ...s, ly: s.points.at(-1)!.cy }))
    .sort((a, b) => a.ly - b.ly)
  for (let i = 1; i < labels.length; i++) {
    labels[i]!.ly = Math.max(labels[i]!.ly, labels[i - 1]!.ly + 14)
  }
  return labels.map((l) => ({
    index: l.index,
    x: plot.value.right + 10,
    y: l.ly,
    text: l.shop.length > 11 ? `${l.shop.slice(0, 10)}…` : l.shop || 'No shop',
  }))
})

const allPoints = computed(() => series.value.flatMap((s) => s.points))

const active = ref<Point | null>(null)

function onPointerMove(event: PointerEvent) {
  const svg = event.currentTarget as SVGSVGElement
  const box = svg.getBoundingClientRect()
  const px = ((event.clientX - box.left) / (box.width || 1)) * width.value
  const py = ((event.clientY - box.top) / (box.height || 1)) * HEIGHT
  let best: Point | null = null
  let bestDistance = Infinity
  for (const point of allPoints.value) {
    // Favour the horizontal position, like a crosshair, but break ties by height.
    const distance = Math.abs(point.cx - px) * 4 + Math.abs(point.cy - py)
    if (distance < bestDistance) {
      best = point
      bestDistance = distance
    }
  }
  active.value = best
}

const tooltipStyle = computed(() => {
  const point = active.value
  if (!point) return {}
  const flip = point.cx > width.value * 0.6
  return {
    left: `${point.cx}px`,
    top: `${point.cy}px`,
    transform: flip ? 'translate(calc(-100% - 12px), -50%)' : 'translate(12px, -50%)',
  }
})

const formatDate = (date: string) =>
  fromLocal(date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })

/** Newest first for the table. */
const rows = computed(() => [...props.purchases].reverse())
</script>

<template>
  <figure class="price-chart">
    <div ref="root" class="chart-area">
      <ul v-if="charted.length >= 2" class="legend" aria-label="Shops">
        <li v-for="(shop, index) in charted" :key="shop">
          <span class="swatch" :style="{ background: `var(--series-${index + 1})` }" />
          {{ shop || 'No shop' }}
        </li>
      </ul>

      <svg
        :viewBox="`0 0 ${width} ${HEIGHT}`"
        :width="width"
        :height="HEIGHT"
        role="img"
        :aria-label="`Price per ${basis} over time`"
        @pointermove="onPointerMove"
        @pointerleave="active = null"
      >
        <g class="grid">
          <g v-for="tick in yTicks" :key="tick">
            <line :x1="plot.left" :x2="plot.right" :y1="y(tick)" :y2="y(tick)" />
            <text :x="plot.left - 8" :y="y(tick)" text-anchor="end" dominant-baseline="middle">
              {{ format(tick) }}
            </text>
          </g>
          <text
            v-for="tick in xTicks"
            :key="tick.t"
            :x="x(tick.t)"
            :y="plot.bottom + 18"
            :text-anchor="
              tick.t === xTicks[0]!.t ? 'start' : tick.t === xTicks.at(-1)!.t ? 'end' : 'middle'
            "
          >
            {{ tick.label }}
          </text>
        </g>

        <line
          v-if="active"
          class="crosshair"
          :x1="active.cx"
          :x2="active.cx"
          :y1="plot.top"
          :y2="plot.bottom"
        />

        <g v-for="s in series" :key="s.shop" :style="{ '--color': `var(--series-${s.index + 1})` }">
          <path class="line" :d="s.path" />
          <circle
            v-for="(point, i) in s.points"
            :key="i"
            class="dot"
            :class="{ active: point === active }"
            :cx="point.cx"
            :cy="point.cy"
            :r="point === active ? 6 : 4"
          />
        </g>

        <text
          v-for="label in endLabels"
          :key="label.index"
          class="end-label"
          :x="label.x"
          :y="label.y"
          dominant-baseline="middle"
        >
          {{ label.text }}
        </text>
      </svg>

      <div v-if="active" class="tooltip" :style="tooltipStyle" role="status">
        <strong>{{ format(active.purchase.unitPrice) }}{{ suffix }}</strong>
        <span>
          <span
            class="swatch"
            :style="{ background: `var(--series-${active.series + 1})` }"
            aria-hidden="true"
          />
          {{ active.purchase.shop || 'No shop' }}
        </span>
        <span class="muted">{{ formatDate(active.purchase.date) }}</span>
      </div>
    </div>

    <figcaption v-if="hiddenShops" class="note">
      {{ hiddenShops }} more {{ hiddenShops === 1 ? 'shop is' : 'shops are' }} listed in the table
      only.
    </figcaption>

    <details class="table-view">
      <summary>Show as table</summary>
      <table>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Shop</th>
            <th scope="col" class="num">Price{{ suffix }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, i) in rows" :key="i">
            <td>{{ formatDate(row.date) }}</td>
            <td>{{ row.shop || '—' }}</td>
            <td class="num">{{ format(row.unitPrice) }}</td>
          </tr>
        </tbody>
      </table>
    </details>
  </figure>
</template>

<style scoped>
.price-chart {
  --series-1: #257de0;
  --series-2: #f47230;
  --series-3: #00b894;
  --series-4: #f2a600;
  --series-5: #ee7fac;
  --series-6: #008a17;
  --series-7: #6a4ce2;
  --series-8: #ec4647;
  margin: 0;
}

@media (prefers-color-scheme: dark) {
  .price-chart {
    --series-1: #338ced;
    --series-2: #e76624;
    --series-3: #00a888;
    --series-4: #d28e05;
    --series-5: #e24d8b;
    --series-6: #0aac23;
    --series-7: #9887ef;
    --series-8: #eb6263;
  }
}

.chart-area {
  position: relative;
  width: 100%;
}

svg {
  display: block;
  width: 100%;
  height: auto;
  overflow: visible;
  touch-action: pan-y;
}

.grid line {
  stroke: var(--outline-variant);
  stroke-width: 1;
}

.grid text,
.end-label {
  fill: var(--on-surface-variant);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.end-label {
  fill: var(--on-surface);
  font-weight: 500;
}

.crosshair {
  stroke: var(--outline);
  stroke-width: 1;
  stroke-dasharray: 3 3;
}

.line {
  fill: none;
  stroke: var(--color);
  stroke-width: 2;
  stroke-linejoin: round;
  stroke-linecap: round;
}

.dot {
  fill: var(--color);
  stroke: var(--surface-raised);
  stroke-width: 2;
}

.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1rem;
  margin: 0 0 0.5rem;
  padding: 0;
  list-style: none;
  font-size: 0.8125rem;
  color: var(--on-surface-variant);
}

.legend li {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}

.swatch {
  display: inline-block;
  width: 0.625rem;
  height: 0.625rem;
  border-radius: 50%;
}

.tooltip {
  position: absolute;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.5rem 0.75rem;
  border-radius: var(--radius);
  background: var(--inverse-surface);
  color: var(--inverse-on-surface);
  font-size: 0.8125rem;
  white-space: nowrap;
  pointer-events: none;
  box-shadow: var(--shadow-2);
}

.tooltip strong {
  font-size: 0.9375rem;
  font-variant-numeric: tabular-nums;
}

.tooltip span {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
}

.muted {
  opacity: 0.8;
}

.note {
  margin-top: 0.5rem;
  font-size: 0.8125rem;
  color: var(--on-surface-variant);
}

.table-view {
  margin-top: 0.75rem;
  font-size: 0.875rem;
}

.table-view summary {
  color: var(--primary);
  font-weight: 500;
  cursor: pointer;
}

table {
  width: 100%;
  margin-top: 0.5rem;
  border-collapse: collapse;
}

th,
td {
  padding: 0.375rem 0.5rem;
  border-bottom: 1px solid var(--outline-variant);
  text-align: left;
}

th {
  font-weight: 500;
  color: var(--on-surface-variant);
}

.num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
</style>
