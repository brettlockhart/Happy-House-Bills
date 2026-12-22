<script setup lang="ts">
import { computed, ref, useId, useSlots, watch } from "vue";
import Icon from "~/components/Icon.vue";
import type { DashboardListSize } from "~/components/dashboard/registry";

const props = withDefaults(
  defineProps<{
    title: string;
    size: DashboardListSize;
    linkTo: string;
    linkLabel: string;
    expandable?: boolean;
    editMode?: boolean;
  }>(),
  {
    expandable: false,
    editMode: false,
  },
);

const slots = useSlots();
const uid = useId();
const detailsId = computed(() => `dashboard-list-details-${uid}`);
const expanded = ref(false);

watch(
  () => [props.editMode, props.expandable] as const,
  ([editing, expandable]) => {
    if (editing || !expandable) expanded.value = false;
  },
);

function toggleExpanded() {
  expanded.value = !expanded.value;
}
</script>

<template>
  <article
    class="hhb-card dashboard-list-item"
    :class="[
      `dashboard-list-item--${props.size}`,
      { 'is-expanded': expanded },
    ]"
  >
    <div class="dashboard-list-item__row">
      <div class="dashboard-list-item__main">
        <div class="dashboard-list-item__topline">
          <h2 class="dashboard-list-item__title">{{ props.title }}</h2>
          <span v-if="slots.value" class="dashboard-list-item__value">
            <slot name="value" />
          </span>
        </div>
        <div v-if="slots.default" class="dashboard-list-item__body">
          <slot />
        </div>
      </div>

      <button
        v-if="props.expandable && !props.editMode"
        type="button"
        class="dashboard-list-item__toggle"
        :aria-expanded="expanded"
        :aria-controls="expanded ? detailsId : undefined"
        :aria-label="`${expanded ? 'Collapse' : 'Expand'} ${props.title} details`"
        :title="expanded ? 'Collapse details' : 'Expand details'"
        @click="toggleExpanded"
      >
        <Icon
          name="chevron-down"
          :size="16"
          class="dashboard-list-item__chevron"
          :class="{ 'is-expanded': expanded }"
        />
      </button>

      <NuxtLink
        :to="props.linkTo"
        class="dashboard-list-item__link"
        :aria-label="props.linkLabel"
        :title="props.linkLabel"
      >
        <Icon name="arrow-right" :size="16" />
      </NuxtLink>
    </div>

    <div
      v-if="expanded && !props.editMode && props.expandable"
      :id="detailsId"
      class="dashboard-list-item__details"
    >
      <slot name="details" />
    </div>
  </article>
</template>
