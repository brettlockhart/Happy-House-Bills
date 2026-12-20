<script setup lang="ts">
import { getDashboardWidgetDefinition } from "~/components/dashboard/registry";
import type { DashboardWidgetLayout } from "~/utils/dashboardLayout";

const props = defineProps<{
  widgets: DashboardWidgetLayout[];
}>();
</script>

<template>
  <section class="dashboard-list" aria-label="Household summary">
    <div
      v-for="widget in props.widgets"
      :key="widget.widgetId"
      class="dashboard-list__item"
      :data-widget-id="widget.widgetId"
    >
      <component :is="getDashboardWidgetDefinition(widget.widgetId).component" />
    </div>
  </section>
</template>
