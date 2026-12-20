import { computed, ref, watch } from "vue";
import { useConvexMutation, useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import {
  cloneDashboardLayout,
  createDefaultLayout,
  mergeDashboardLayout,
  moveDashboardWidget,
  reorderDashboardWidget,
  setDashboardWidgetSpan,
  toggleDashboardWidgetVisibility,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
  type DashboardWidgetPlacement,
  type DashboardWidgetSpan,
} from "~/utils/dashboardLayout";

interface DashboardLayoutQueryResult {
  widgets?: unknown;
}

function readServerLayout(data: unknown): DashboardWidgetLayout[] {
  if (data && typeof data === "object" && "widgets" in data) {
    return mergeDashboardLayout((data as DashboardLayoutQueryResult).widgets);
  }
  return createDefaultLayout();
}

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useDashboardLayout() {
  const layoutQuery = useConvexQuery(api.functions.dashboardLayouts.get, {});
  const saveMutation = useConvexMutation(api.functions.dashboardLayouts.save);
  const resetMutation = useConvexMutation(api.functions.dashboardLayouts.reset);
  const queryData = layoutQuery.data ?? ref<unknown>(null);
  const queryError = layoutQuery.error ?? ref<Error | null>(null);
  const queryPending = layoutQuery.isPending ?? ref(false);

  const editMode = ref(false);
  const actionError = ref<string | null>(null);
  const savedLayout = ref<DashboardWidgetLayout[]>(createDefaultLayout());
  const draftLayout = ref<DashboardWidgetLayout[]>(createDefaultLayout());

  watch(
    () => queryData.value,
    (data) => {
      savedLayout.value = readServerLayout(data);
      if (!editMode.value) {
        draftLayout.value = cloneDashboardLayout(savedLayout.value);
      }
    },
    { immediate: true },
  );

  const layout = computed<DashboardWidgetLayout[]>(() =>
    editMode.value ? draftLayout.value : savedLayout.value,
  );

  const visibleWidgets = computed(() =>
    layout.value.filter((widget) => widget.visible),
  );

  const loadError = computed(() => {
    const error = queryError.value;
    if (!error) return null;
    return toErrorMessage(error, "Unable to load your dashboard layout");
  });

  const error = computed(() => actionError.value ?? loadError.value);

  const isSaving = computed(
    () => Boolean(saveMutation.isPending?.value) || Boolean(resetMutation.isPending?.value),
  );

  const isLoading = computed(() => Boolean(queryPending.value) || isSaving.value);

  function startEditing() {
    draftLayout.value = cloneDashboardLayout(savedLayout.value);
    actionError.value = null;
    editMode.value = true;
  }

  function cancelEditing() {
    draftLayout.value = cloneDashboardLayout(savedLayout.value);
    actionError.value = null;
    editMode.value = false;
  }

  function toggleWidget(widgetId: DashboardWidgetId) {
    if (!editMode.value) return;
    draftLayout.value = toggleDashboardWidgetVisibility(draftLayout.value, widgetId);
  }

  function moveWidget(widgetId: DashboardWidgetId, direction: -1 | 1) {
    if (!editMode.value) return;
    draftLayout.value = moveDashboardWidget(draftLayout.value, widgetId, direction);
  }

  function reorderWidget(
    sourceId: DashboardWidgetId,
    targetId: DashboardWidgetId,
    placement: DashboardWidgetPlacement,
  ) {
    if (!editMode.value) return;
    draftLayout.value = reorderDashboardWidget(draftLayout.value, sourceId, targetId, placement);
  }

  function setWidgetSpan(widgetId: DashboardWidgetId, span: DashboardWidgetSpan) {
    if (!editMode.value) return;
    draftLayout.value = setDashboardWidgetSpan(draftLayout.value, widgetId, span);
  }

  async function saveLayout(): Promise<boolean> {
    if (!editMode.value) return false;
    actionError.value = null;
    try {
      await saveMutation.mutate({ widgets: cloneDashboardLayout(draftLayout.value) });
      savedLayout.value = cloneDashboardLayout(draftLayout.value);
      draftLayout.value = cloneDashboardLayout(savedLayout.value);
      editMode.value = false;
      return true;
    } catch (caught) {
      actionError.value = toErrorMessage(caught, "Unable to save dashboard layout");
      return false;
    }
  }

  async function resetToDefault(): Promise<boolean> {
    actionError.value = null;
    try {
      await resetMutation.mutate({});
      const defaults = createDefaultLayout();
      savedLayout.value = cloneDashboardLayout(defaults);
      draftLayout.value = cloneDashboardLayout(defaults);
      editMode.value = false;
      return true;
    } catch (caught) {
      actionError.value = toErrorMessage(caught, "Unable to reset dashboard layout");
      return false;
    }
  }

  return {
    layout,
    visibleWidgets,
    draftLayout,
    editMode,
    isLoading,
    isSaving,
    error,
    startEditing,
    cancelEditing,
    toggleWidget,
    moveWidget,
    reorderWidget,
    setWidgetSpan,
    saveLayout,
    resetToDefault,
  };
}
