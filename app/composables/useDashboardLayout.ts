import { computed, ref, watch } from "vue";
import { useConvexMutation, useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import {
  DEFAULT_DASHBOARD_VIEW,
  applyDashboardLayoutUpdates,
  cloneDashboardLayout,
  createDefaultLayout,
  isDashboardView,
  mergeDashboardLayout,
  moveDashboardWidget,
  setDashboardWidgetRowSpan,
  setDashboardWidgetSpan,
  toggleDashboardWidgetVisibility,
  type DashboardView,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
  type DashboardWidgetSpan,
} from "~/utils/dashboardLayout";

interface DashboardLayoutQueryResult {
  widgets?: unknown;
  view?: unknown;
}

function readServerLayout(data: unknown): DashboardWidgetLayout[] {
  if (data && typeof data === "object" && "widgets" in data) {
    return mergeDashboardLayout((data as DashboardLayoutQueryResult).widgets);
  }
  return createDefaultLayout();
}

function readServerView(data: unknown): DashboardView {
  if (data && typeof data === "object" && "view" in data) {
    const view = (data as DashboardLayoutQueryResult).view;
    if (isDashboardView(view)) return view;
  }
  return DEFAULT_DASHBOARD_VIEW;
}

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

export function useDashboardLayout() {
  const layoutQuery = useConvexQuery(api.functions.dashboardLayouts.get, {});
  const saveMutation = useConvexMutation(api.functions.dashboardLayouts.save);
  const resetMutation = useConvexMutation(api.functions.dashboardLayouts.reset);
  const viewMutation = useConvexMutation(api.functions.dashboardLayouts.setView);
  const queryData = layoutQuery.data ?? ref<unknown>(null);
  const queryError = layoutQuery.error ?? ref<Error | null>(null);
  const queryPending = layoutQuery.isPending ?? ref(false);

  const editMode = ref(false);
  const actionError = ref<string | null>(null);
  const savedView = ref<DashboardView>(DEFAULT_DASHBOARD_VIEW);
  const savedLayout = ref<DashboardWidgetLayout[]>(createDefaultLayout());
  const draftLayout = ref<DashboardWidgetLayout[]>(createDefaultLayout());

  watch(
    () => queryData.value,
    (data) => {
      savedLayout.value = readServerLayout(data);
      savedView.value = readServerView(data);
      if (!editMode.value) {
        draftLayout.value = cloneDashboardLayout(savedLayout.value);
      }
    },
    { immediate: true },
  );

  const view = computed<DashboardView>(() => savedView.value);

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
    () =>
      Boolean(saveMutation.isPending?.value) ||
      Boolean(resetMutation.isPending?.value) ||
      Boolean(viewMutation.isPending?.value),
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

  function applyGridLayout(updates: DashboardWidgetLayout[]) {
    if (!editMode.value) return;
    draftLayout.value = applyDashboardLayoutUpdates(draftLayout.value, updates);
  }

  function setWidgetSpan(widgetId: DashboardWidgetId, span: DashboardWidgetSpan) {
    if (!editMode.value) return;
    draftLayout.value = setDashboardWidgetSpan(draftLayout.value, widgetId, span);
  }

  function setWidgetRowSpan(widgetId: DashboardWidgetId, h: number) {
    if (!editMode.value) return;
    draftLayout.value = setDashboardWidgetRowSpan(draftLayout.value, widgetId, h);
  }

  async function setView(nextView: DashboardView): Promise<boolean> {
    if (!isDashboardView(nextView)) return false;
    if (savedView.value === nextView) return true;
    actionError.value = null;
    const previousView = savedView.value;
    savedView.value = nextView;
    try {
      await viewMutation.mutate({ view: nextView });
      return true;
    } catch (caught) {
      savedView.value = previousView;
      actionError.value = toErrorMessage(caught, "Unable to change dashboard view");
      return false;
    }
  }

  async function saveLayout(): Promise<boolean> {
    if (!editMode.value) return false;
    actionError.value = null;
    try {
      await saveMutation.mutate({
        widgets: cloneDashboardLayout(draftLayout.value),
        view: savedView.value,
      });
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
    view,
    editMode,
    isLoading,
    isSaving,
    error,
    startEditing,
    cancelEditing,
    toggleWidget,
    moveWidget,
    applyGridLayout,
    setWidgetSpan,
    setWidgetRowSpan,
    saveLayout,
    resetToDefault,
    setView,
  };
}
