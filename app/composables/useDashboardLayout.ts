import { computed, ref, watch } from "vue";
import { useConvexMutation, useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import {
  DEFAULT_DASHBOARD_VIEW,
  DEFAULT_HYBRID_SECTION_ORDER,
  cloneDashboardLayout,
  createDefaultLayout,
  isDashboardView,
  mergeDashboardLayout,
  moveHybridSectionOrder,
  normalizeHybridSectionOrder,
  reorderSectionWidgets,
  reorderWidgets,
  setDashboardWidgetSection,
  toggleDashboardWidgetVisibility,
  type DashboardHybridSection,
  type DashboardView,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
} from "~/utils/dashboardLayout";

interface DashboardLayoutQueryResult {
  widgets?: unknown;
  view?: unknown;
  hybridSections?: unknown;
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

function readServerSections(data: unknown): DashboardHybridSection[] {
  if (data && typeof data === "object" && "hybridSections" in data) {
    return normalizeHybridSectionOrder(
      (data as DashboardLayoutQueryResult).hybridSections,
    );
  }
  return [...DEFAULT_HYBRID_SECTION_ORDER];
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
  const savedSections = ref<DashboardHybridSection[]>([...DEFAULT_HYBRID_SECTION_ORDER]);
  const draftSections = ref<DashboardHybridSection[]>([...DEFAULT_HYBRID_SECTION_ORDER]);
  const savedLayout = ref<DashboardWidgetLayout[]>(createDefaultLayout());
  const draftLayout = ref<DashboardWidgetLayout[]>(createDefaultLayout());

  watch(
    () => queryData.value,
    (data) => {
      savedLayout.value = readServerLayout(data);
      savedView.value = readServerView(data);
      savedSections.value = readServerSections(data);
      if (!editMode.value) {
        draftLayout.value = cloneDashboardLayout(savedLayout.value);
        draftSections.value = [...savedSections.value];
      }
    },
    { immediate: true },
  );

  const view = computed<DashboardView>(() => savedView.value);

  const hybridSections = computed<DashboardHybridSection[]>(() =>
    editMode.value ? draftSections.value : savedSections.value,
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
    () =>
      Boolean(saveMutation.isPending?.value) ||
      Boolean(resetMutation.isPending?.value) ||
      Boolean(viewMutation.isPending?.value),
  );

  const isLoading = computed(() => Boolean(queryPending.value) || isSaving.value);

  function startEditing() {
    draftLayout.value = cloneDashboardLayout(savedLayout.value);
    draftSections.value = [...savedSections.value];
    actionError.value = null;
    editMode.value = true;
  }

  function cancelEditing() {
    draftLayout.value = cloneDashboardLayout(savedLayout.value);
    draftSections.value = [...savedSections.value];
    actionError.value = null;
    editMode.value = false;
  }

  function toggleWidget(widgetId: DashboardWidgetId) {
    if (!editMode.value) return;
    draftLayout.value = toggleDashboardWidgetVisibility(draftLayout.value, widgetId);
  }

  function reorder(orderedIds: DashboardWidgetId[]) {
    if (!editMode.value) return;
    draftLayout.value = reorderWidgets(draftLayout.value, orderedIds);
  }

  function reorderSection(section: DashboardHybridSection, orderedIds: DashboardWidgetId[]) {
    if (!editMode.value) return;
    draftLayout.value = reorderSectionWidgets(draftLayout.value, section, orderedIds);
  }

  function moveWidgetToSection(widgetId: DashboardWidgetId, section: DashboardHybridSection) {
    if (!editMode.value) return;
    draftLayout.value = setDashboardWidgetSection(draftLayout.value, widgetId, section);
  }

  function moveSection(sectionId: DashboardHybridSection, direction: -1 | 1) {
    if (!editMode.value) return;
    draftSections.value = moveHybridSectionOrder(draftSections.value, sectionId, direction);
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
        hybridSections: [...draftSections.value],
      });
      savedLayout.value = cloneDashboardLayout(draftLayout.value);
      draftLayout.value = cloneDashboardLayout(savedLayout.value);
      savedSections.value = [...draftSections.value];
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
      savedSections.value = [...DEFAULT_HYBRID_SECTION_ORDER];
      draftSections.value = [...DEFAULT_HYBRID_SECTION_ORDER];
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
    hybridSections,
    editMode,
    isLoading,
    isSaving,
    error,
    startEditing,
    cancelEditing,
    toggleWidget,
    reorderWidgets: reorder,
    reorderSection,
    moveWidgetToSection,
    moveSection,
    saveLayout,
    resetToDefault,
    setView,
  };
}
