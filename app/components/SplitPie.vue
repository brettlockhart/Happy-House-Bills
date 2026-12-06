<script setup lang="ts">
import { ref, computed, onUnmounted } from "vue";

interface SplitPerson {
  id: string;
  name: string;
  color: string;
  percent: number;
  locked?: boolean;
}

const props = defineProps<{
  people: SplitPerson[];
  amount?: number;
  label?: string;
}>();

const emit = defineEmits<{
  (e: "update", people: SplitPerson[]): void;
}>();

// Internal state — clone of props.people so we can mutate
const people = ref<SplitPerson[]>(props.people.map((p) => ({ ...p })));

watch(() => props.people, (val) => {
  people.value = val.map((p) => ({ ...p }));
}, { deep: true });

// SVG dimensions
const size = 240;
const radius = 100;
const center = size / 2;
const handleRadius = 12;

// Which divider is being dragged
const draggingIndex = ref<number | null>(null);

// Compute slice angles from percentages
const slices = computed(() => {
  let startAngle = -90; // Start at top
  return people.value.map((p, i) => {
    const angle = (p.percent / 100) * 360;
    const endAngle = startAngle + angle;
    const slice = {
      ...p,
      index: i,
      startAngle,
      endAngle,
      midAngle: (startAngle + endAngle) / 2,
    };
    startAngle = endAngle;
    return slice;
  });
});

// Convert polar to cartesian
function polarToCartesian(angle: number, r: number = radius) {
  const rad = (angle * Math.PI) / 180;
  return {
    x: center + r * Math.cos(rad),
    y: center + r * Math.sin(rad),
  };
}

// SVG arc path for a slice
function arcPath(startAngle: number, endAngle: number): string {
  const start = polarToCartesian(startAngle);
  const end = polarToCartesian(endAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${center} ${center} L ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y} Z`;
}

// Handle position (on the circle edge at each divider)
function handlePos(index: number): { x: number; y: number } {
  // Divider is at the end of slice[index]
  const angle = slices.value[index].endAngle;
  return polarToCartesian(angle, radius);
}

// Label position (mid-slice)
function labelPos(index: number): { x: number; y: number } {
  const angle = slices.value[index].midAngle;
  return polarToCartesian(angle, radius * 0.6);
}

// Amount for this slice
function sliceAmount(percent: number): string {
  if (!props.amount) return "";
  const amt = (props.amount * percent) / 100;
  return `$${amt.toFixed(2)}`;
}

// Drag handlers
function onHandleDown(index: number, e: PointerEvent) {
  e.preventDefault();
  draggingIndex.value = index;
}

function onPointerMove(e: PointerEvent) {
  if (draggingIndex.value === null) return;
  e.preventDefault();

  const rect = (e.currentTarget as SVGElement).closest("svg")?.getBoundingClientRect();
  if (!rect) return;

  const x = e.clientX - rect.left - center;
  const y = e.clientY - rect.top - center;
  let angle = Math.atan2(y, x) * (180 / Math.PI);
  // Normalize to 0-360 starting from top
  angle = (angle + 90 + 360) % 360;

  const idx = draggingIndex.value;
  const prevIdx = idx === 0 ? people.value.length - 1 : idx - 1;

  const prevPerson = people.value[prevIdx];
  const currPerson = people.value[idx];

  // Can't adjust if either is locked
  if (prevPerson?.locked || currPerson?.locked) return;

  // Calculate new percentages
  // The divider at end of slice[idx] splits between idx and (idx+1)
  // Moving it changes the boundary between slice[idx] and slice[(idx+1) % n]
  const nextIdx = (idx + 1) % people.value.length;
  const nextPerson = people.value[nextIdx];
  if (nextPerson?.locked) return;

  // Current total of the two slices being adjusted
  const pairTotal = currPerson.percent + nextPerson.percent;

  // New angle for the divider
  // We need to figure out how much of pairTotal goes to currPerson
  // The angle is the cumulative end of slice[idx]
  // We need to find the angle relative to the start of the current pair

  // Find start angle of the current person's slice
  let startAngle = 0;
  for (let i = 0; i < idx; i++) {
    startAngle += (people.value[i].percent / 100) * 360;
  }
  startAngle = startAngle % 360;

  // Relative angle within the pair
  let relAngle = (angle - startAngle + 360) % 360;
  const pairAngle = (pairTotal / 100) * 360;
  // Clamp to pair range
  relAngle = Math.max(0, Math.min(pairAngle, relAngle));

  const newCurrPercent = Math.round((relAngle / pairAngle) * pairTotal);
  const newNextPercent = pairTotal - newCurrPercent;

  if (newCurrPercent >= 0 && newNextPercent >= 0) {
    people.value[idx].percent = newCurrPercent;
    people.value[nextIdx].percent = newNextPercent;
    emit("update", people.value.map((p) => ({ ...p })));
  }
}

function onPointerUp() {
  draggingIndex.value = null;
}

// Lock/unlock a slice
function toggleLock(index: number) {
  people.value[index].locked = !people.value[index].locked;
}

// Reset to equal split
function resetToEqual() {
  const n = people.value.length;
  const equal = Math.floor(100 / n);
  const remainder = 100 - equal * n;
  people.value = people.value.map((p, i) => ({
    ...p,
    percent: i === 0 ? equal + remainder : equal,
    locked: false,
  }));
  emit("update", people.value.map((p) => ({ ...p })));
}

// Global pointer listeners
if (typeof window !== "undefined") {
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointermove", onPointerMove as unknown as EventListener);
  onUnmounted(() => {
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointermove", onPointerMove as unknown as EventListener);
  });
}
</script>

<template>
  <div class="split-pie">
    <div class="split-pie__header">
      <span class="split-pie__label">{{ label || 'Expense Split' }}</span>
      <button type="button" class="split-pie__reset" @click="resetToEqual">
        Reset to equal
      </button>
    </div>

    <svg
      :viewBox="`0 0 ${size} ${size}`"
      class="split-pie__svg"
      @pointermove="onPointerMove"
    >
      <!-- Slices -->
      <path
        v-for="slice in slices"
        :key="slice.id"
        :d="arcPath(slice.startAngle, slice.endAngle)"
        :fill="slice.color"
        :class="['split-pie__slice', { 'is-locked': slice.locked }]"
        @click="toggleLock(slice.index)"
      />

      <!-- Labels -->
      <g v-for="slice in slices" :key="'label-' + slice.id">
        <text
          :x="labelPos(slice.index).x"
          :y="labelPos(slice.index).y"
          text-anchor="middle"
          class="split-pie__label-text"
        >{{ slice.percent }}%</text>
        <text
          v-if="amount"
          :x="labelPos(slice.index).x"
          :y="labelPos(slice.index).y + 18"
          text-anchor="middle"
          class="split-pie__amount"
        >{{ sliceAmount(slice.percent) }}</text>
      </g>

      <!-- Divider handles -->
      <g v-for="(slice, i) in slices" :key="'handle-' + i">
        <circle
          :cx="handlePos(i).x"
          :cy="handlePos(i).y"
          :r="handleRadius"
          class="split-pie__handle"
          @pointerdown="onHandleDown(i, $event)"
        />
      </g>

      <!-- Center circle -->
      <circle :cx="center" :cy="center" :r="8" class="split-pie__center" />
    </svg>

    <!-- Person list -->
    <div class="split-pie__people">
      <div
        v-for="(person, i) in people"
        :key="person.id"
        class="split-pie__person"
      >
        <span class="split-pie__person-dot" :style="{ background: person.color }" />
        <span class="split-pie__person-name">{{ person.name }}</span>
        <span class="split-pie__person-percent">{{ person.percent }}%</span>
        <button
          type="button"
          class="split-pie__lock-btn"
          :class="{ 'is-locked': person.locked }"
          :aria-label="person.locked ? 'Unlock' : 'Lock'"
          @click="toggleLock(i)"
        >
          {{ person.locked ? '🔒' : '🔓' }}
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.split-pie {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-4);
}

.split-pie__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.split-pie__label {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
}

.split-pie__reset {
  background: none;
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-sm);
  padding: var(--hhb-space-1) var(--hhb-space-3);
  font-size: var(--hhb-text-xs);
  color: var(--hhb-color-text-secondary);
  cursor: pointer;
  font-family: var(--hhb-font-sans);
  min-height: 32px;
}

.split-pie__reset:hover {
  background: var(--hhb-color-bg-alt);
}

.split-pie__svg {
  width: 100%;
  max-width: 240px;
  margin: 0 auto;
  touch-action: none;
  cursor: default;
}

.split-pie__slice {
  cursor: pointer;
  transition: opacity var(--hhb-transition);
}

.split-pie__slice.is-locked {
  opacity: 0.5;
}

.split-pie__slice:hover {
  opacity: 0.85;
}

.split-pie__handle {
  fill: var(--hhb-color-bg);
  stroke: var(--hhb-color-text);
  stroke-width: 2;
  cursor: grab;
  transition: fill var(--hhb-transition);
}

.split-pie__handle:hover {
  fill: var(--hhb-color-primary-subtle);
}

.split-pie__handle:active {
  cursor: grabbing;
  fill: var(--hhb-color-primary);
}

.split-pie__center {
  fill: var(--hhb-color-border);
}

.split-pie__label-text {
  font-size: 14px;
  font-weight: 600;
  fill: var(--hhb-color-text);
  pointer-events: none;
}

.split-pie__amount {
  font-size: 10px;
  fill: var(--hhb-color-text-muted);
  pointer-events: none;
}

.split-pie__people {
  display: flex;
  flex-direction: column;
  gap: var(--hhb-space-2);
}

.split-pie__person {
  display: flex;
  align-items: center;
  gap: var(--hhb-space-2);
  padding: var(--hhb-space-2) var(--hhb-space-3);
  background: var(--hhb-color-bg-elevated);
  border: 1px solid var(--hhb-color-border);
  border-radius: var(--hhb-radius-sm);
}

.split-pie__person-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  flex-shrink: 0;
}

.split-pie__person-name {
  flex: 1;
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-medium);
}

.split-pie__person-percent {
  font-size: var(--hhb-text-sm);
  font-weight: var(--hhb-font-semibold);
  font-variant-numeric: tabular-nums;
}

.split-pie__lock-btn {
  background: none;
  border: none;
  font-size: 1rem;
  cursor: pointer;
  min-height: 32px;
  min-width: 32px;
  opacity: 0.5;
  transition: opacity var(--hhb-transition);
}

.split-pie__lock-btn:hover,
.split-pie__lock-btn.is-locked {
  opacity: 1;
}
</style>