import { computed, ref, watch } from "vue";
import { useConvexMutation, useConvexQuery } from "convex-vue";
import { api } from "~~/convex/_generated/api";
import {
  DEFAULT_DASHBOARD_VIEW,
  DEFAULT_HYBRID_SECTION_ORDER,
  cloneDashboardLayout,
  cloneDashboardWidgetSettings,
  createDefaultLayout,
  isDashboardView,
  mergeDashboardLayout,
  moveDashboardWidgetToSection,
  moveHybridSectionOrder,
  normalizeDashboardWidgetSettings,
  normalizeHybridSectionOrder,
  reorderSectionWidgets,
  reorderWidgets,
  serializeDashboardWidgetSettings,
  setDashboardWidgetSection,
  setDashboardWidgetSetting,
  setDashboardWidgetsVisibility,
  toggleDashboardWidgetVisibility,
  type DashboardHybridSection,
  type DashboardSettingsWidgetId,
  type DashboardView,
  type DashboardWidgetId,
  type DashboardWidgetLayout,
  type DashboardWidgetSettings,
  type DashboardWidgetSettingsValue,
} from "~/utils/dashboardLayout";

interface DashboardLayoutQueryResult {
  widgets?: unknown;
  view?: unknown;
  hybridSections?: unknown;
  widgetSettings?: unknown;
}

interface UndoSnapshot {
  widgets: DashboardWidgetLayout[];
  hybridSections: DashboardHybridSection[];
  widgetSettings: DashboardWidgetSettings;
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

function readServerSettings(data: unknown): DashboardWidgetSettings {
  if (data && typeof data === "object" && "widgetSettings" in data) {
    return normalizeDashboardWidgetSettings(
      (data as DashboardLayoutQueryResult).widgetSettings,
    );
  }
  return {};
}

const SAFE_ERROR_PATTERNS = [
  /^Invalid dashboard/,
  /^Unknown dashboard/,
  /^Dashboard layout/,
  /^Duplicate dashboard widget/,
  /^Invalid hybrid section/,
  /^You do not have permission/,
  /^Only active (?:organisation|group) admins/,
];

function toErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    const message = error.message.trim();
    if (message && SAFE_ERROR_PATTERNS.some((pattern) => pattern.test(message))) {
      return message;
    }
  }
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
  const actionPending = ref(false);
  const savedView = ref<DashboardView>(DEFAULT_DASHBOARD_VIEW);
  const savedSections = ref<DashboardHybridSection[]>([...DEFAULT_HYBRID_SECTION_ORDER]);
  const draftSections = ref<DashboardHybridSection[]>([...DEFAULT_HYBRID_SECTION_ORDER]);
  const savedLayout = ref<DashboardWidgetLayout[]>(createDefaultLayout());
  const draftLayout = ref<DashboardWidgetLayout[]>(createDefaultLayout());
  const savedSettings = ref<DashboardWidgetSettings>({});
  const draftSettings = ref<DashboardWidgetSettings>({});
  const undoSnapshot = ref<UndoSnapshot | null>(null);

  watch(
    () => queryData.value,
    (data) => {
      savedLayout.value = readServerLayout(data);
      savedView.value = readServerView(data);
      savedSections.value = readServerSections(data);
      savedSettings.value = readServerSettings(data);
      if (!editMode.value) {
        draftLayout.value = cloneDashboardLayout(savedLayout.value);
        draftSections.value = [...savedSections.value];
        draftSettings.value = cloneDashboardWidgetSettings(savedSettings.value);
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

  const widgetSettings = computed<DashboardWidgetSettings>(() =>
    editMode.value ? draftSettings.value : savedSettings.value,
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
      actionPending.value ||
      Boolean(saveMutation.isPending?.value) ||
      Boolean(resetMutation.isPending?.value) ||
      Boolean(viewMutation.isPending?.value),
  );

  const isLoading = computed(() => Boolean(queryPending.value) || isSaving.value);

  const canUndo = computed(() => undoSnapshot.value !== null);

  function startEditing() {
    draftLayout.value = cloneDashboardLayout(savedLayout.value);
    draftSections.value = [...savedSections.value];
    draftSettings.value = cloneDashboardWidgetSettings(savedSettings.value);
    actionError.value = null;
    editMode.value = true;
  }

  function cancelEditing() {
    draftLayout.value = cloneDashboardLayout(savedLayout.value);
    draftSections.value = [...savedSections.value];
    draftSettings.value = cloneDashboardWidgetSettings(savedSettings.value);
    actionError.value = null;
    editMode.value = false;
  }

  function toggleWidget(widgetId: DashboardWidgetId) {
    if (!editMode.value) return;
    draftLayout.value = toggleDashboardWidgetVisibility(draftLayout.value, widgetId);
  }

  function setWidgetsVisibility(widgetIds: DashboardWidgetId[], visible: boolean) {
    if (!editMode.value) return;
    draftLayout.value = setDashboardWidgetsVisibility(draftLayout.value, widgetIds, visible);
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

  function moveWidgetToSectionAt(
    widgetId: DashboardWidgetId,
    section: DashboardHybridSection,
    index: number,
  ) {
    if (!editMode.value) return;
    draftLayout.value = moveDashboardWidgetToSection(draftLayout.value, widgetId, section, index);
  }

  function setWidgetSetting(
    widgetId: DashboardSettingsWidgetId,
    value: DashboardWidgetSettingsValue,
  ) {
    if (!editMode.value) return;
    draftSettings.value = setDashboardWidgetSetting(draftSettings.value, widgetId, value);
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

  function takeSnapshot(): UndoSnapshot {
    return {
      widgets: cloneDashboardLayout(savedLayout.value),
      hybridSections: [...savedSections.value],
      widgetSettings: cloneDashboardWidgetSettings(savedSettings.value),
    };
  }

  function applySnapshot(snapshot: UndoSnapshot) {
    savedLayout.value = cloneDashboardLayout(snapshot.widgets);
    draftLayout.value = cloneDashboardLayout(savedLayout.value);
    savedSections.value = [...snapshot.hybridSections];
    draftSections.value = [...savedSections.value];
    savedSettings.value = cloneDashboardWidgetSettings(snapshot.widgetSettings);
    draftSettings.value = cloneDashboardWidgetSettings(savedSettings.value);
  }

  async function saveLayout(): Promise<boolean> {
    if (!editMode.value || actionPending.value) return false;
    actionError.value = null;
    const snapshot = takeSnapshot();
    actionPending.value = true;
    try {
      await saveMutation.mutate({
        widgets: cloneDashboardLayout(draftLayout.value),
        view: savedView.value,
        hybridSections: [...draftSections.value],
        widgetSettings: serializeDashboardWidgetSettings(draftSettings.value),
      });
      savedLayout.value = cloneDashboardLayout(draftLayout.value);
      draftLayout.value = cloneDashboardLayout(savedLayout.value);
      savedSections.value = [...draftSections.value];
      draftSections.value = [...savedSections.value];
      savedSettings.value = cloneDashboardWidgetSettings(draftSettings.value);
      draftSettings.value = cloneDashboardWidgetSettings(savedSettings.value);
      undoSnapshot.value = snapshot;
      editMode.value = false;
      return true;
    } catch (caught) {
      actionError.value = toErrorMessage(caught, "Unable to save dashboard layout");
      return false;
    } finally {
      actionPending.value = false;
    }
  }

  async function resetToDefault(): Promise<boolean> {
    if (actionPending.value) return false;
    actionError.value = null;
    const snapshot = takeSnapshot();
    actionPending.value = true;
    try {
      await resetMutation.mutate({});
      const defaults = createDefaultLayout();
      savedLayout.value = cloneDashboardLayout(defaults);
      draftLayout.value = cloneDashboardLayout(defaults);
      savedSections.value = [...DEFAULT_HYBRID_SECTION_ORDER];
      draftSections.value = [...DEFAULT_HYBRID_SECTION_ORDER];
      savedSettings.value = {};
      draftSettings.value = {};
      undoSnapshot.value = snapshot;
      editMode.value = false;
      return true;
    } catch (caught) {
      actionError.value = toErrorMessage(caught, "Unable to reset dashboard layout");
      return false;
    } finally {
      actionPending.value = false;
    }
  }

  async function undoLastAction(): Promise<boolean> {
    const snapshot = undoSnapshot.value;
    if (!snapshot || actionPending.value || editMode.value) return false;
    actionError.value = null;
    actionPending.value = true;
    try {
      await saveMutation.mutate({
        widgets: cloneDashboardLayout(snapshot.widgets),
        view: savedView.value,
        hybridSections: [...snapshot.hybridSections],
        widgetSettings: serializeDashboardWidgetSettings(snapshot.widgetSettings),
      });
      applySnapshot(snapshot);
      undoSnapshot.value = null;
      return true;
    } catch (caught) {
      actionError.value = toErrorMessage(caught, "Unable to undo change");
      return false;
    } finally {
      actionPending.value = false;
    }
  }

  function clearUndo() {
    undoSnapshot.value = null;
  }

  return {
    layout,
    visibleWidgets,
    draftLayout,
    view,
    hybridSections,
    widgetSettings,
    editMode,
    isLoading,
    isSaving,
    canUndo,
    error,
    startEditing,
    cancelEditing,
    toggleWidget,
    setWidgetsVisibility,
    reorderWidgets: reorder,
    reorderSection,
    moveWidgetToSection,
    moveWidgetToSectionAt,
    setWidgetSetting,
    moveSection,
    saveLayout,
    resetToDefault,
    undoLastAction,
    clearUndo,
    setView,
  };
}
