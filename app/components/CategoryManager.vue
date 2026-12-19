<script setup lang="ts">
import { ref, computed } from "vue";
import { useCategories } from "~/composables/useAdvancedFeatures";
import { useToast } from "~/composables/useToast";
import { useModalFocus } from "~/composables/useModalFocus";
import ConfirmDialog from "~/components/ConfirmDialog.vue";

const { data: categories, createCategory, updateCategory, deleteCategory, isLoading } = useCategories();
const { notify } = useToast();

const showModal = ref(false);
const isEditing = ref(false);
const editingCategory = ref<{ _id: string; name: string; color: string } | null>(null);
const newName = ref("");
const newColor = ref("#10b981");
const dialogPanel = ref<HTMLElement | null>(null);
const { handleKeydown } = useModalFocus(dialogPanel, computed(() => showModal.value));

const confirmDialog = ref<{
  isOpen: boolean;
  title: string;
  message: string;
  action: (() => Promise<void>) | null;
}>({
  isOpen: false,
  title: "",
  message: "",
  action: null,
});

async function handleCreate() {
  if (!newName.value.trim()) return;
  try {
    await createCategory({ name: newName.value, color: newColor.value });
    newName.value = "";
    newColor.value = "#10b981";
    showModal.value = false;
    notify("Category created");
  } catch (e) {
    notify(e instanceof Error ? e.message : "Failed to create category", "error");
  }
}

async function handleUpdate() {
  if (!editingCategory.value) return;
  try {
    await updateCategory({
      id: editingCategory.value._id,
      name: editingCategory.value.name,
      color: editingCategory.value.color,
    });
    editingCategory.value = null;
    showModal.value = false;
    notify("Category updated");
  } catch (e) {
    notify(e instanceof Error ? e.message : "Failed to update category", "error");
  }
}

async function handleDelete(cat: { _id: string; name: string }) {
  confirmDialog.value = {
    isOpen: true,
    title: "Delete Category",
    message: `Delete "${cat.name}"? Expenses will be moved to 'other'.`,
    action: async () => {
      await deleteCategory({ id: cat._id });
      notify("Category deleted");
    },
  };
}

async function handleConfirmAction() {
  if (confirmDialog.value.action) {
    try {
      await confirmDialog.value.action();
    } catch (e) {
      notify(e instanceof Error ? e.message : "Failed to delete category", "error");
    }
  }
  confirmDialog.value.isOpen = false;
}

function handleSubmit() {
  if (isEditing.value) {
    handleUpdate();
  } else {
    handleCreate();
  }
}

function editCategory(cat: { _id: string; name: string; color: string }) {
  isEditing.value = true;
  editingCategory.value = { ...cat };
  showModal.value = true;
}

function newCategoryClick() {
  isEditing.value = false;
  editingCategory.value = null;
  newName.value = "";
  newColor.value = "#10b981";
  showModal.value = true;
}
</script>

<template>
  <div class="category-manager">
    <div class="hhb-flex hhb-justify-between hhb-items-center hhb-mb-4">
      <h2 class="hhb-text-lg hhb-font-semibold">Categories</h2>
      <button :disabled="isLoading" class="hhb-btn hhb-btn--primary" @click="newCategoryClick">
        {{ isLoading ? "Loading..." : "Add Category" }}
      </button>
    </div>

    <table class="hhb-table">
      <thead>
        <tr>
          <th>Name</th>
          <th>Color</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="cat in categories" :key="cat._id">
          <td>{{ cat.name }}</td>
          <td>
            <span class="hhb-flex hhb-items-center hhb-gap-2">
              <span class="hhb-w-4 hhb-h-4 hhb-rounded" :style="{ backgroundColor: cat.color }"/>
              {{ cat.color }}
            </span>
          </td>
          <td class="hhb-flex hhb-gap-2">
            <button :disabled="isLoading" class="hhb-btn hhb-btn--sm hhb-btn--secondary" @click="editCategory(cat)">Edit</button>
            <button :disabled="isLoading" class="hhb-btn hhb-btn--sm hhb-btn--danger" @click="handleDelete(cat)">Delete</button>
          </td>
        </tr>
      </tbody>
    </table>

    <div v-if="categories.length === 0" class="hhb-text-center hhb-text-muted hhb-py-8">No custom categories yet</div>

    <div v-if="showModal" class="hhb-modal-overlay" @click.self="showModal = false">
      <div
        ref="dialogPanel"
        class="hhb-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Category editor"
        @keydown="handleKeydown"
        @keydown.esc="showModal = false"
      >
        <h3 class="hhb-text-lg hhb-font-semibold hhb-mb-4">
          {{ isEditing ? "Edit Category" : "New Category" }}
        </h3>

        <div v-if="isEditing" class="hhb-form-group">
          <label class="hhb-label">Name</label>
          <input
            v-model="editingCategory!.name"
            type="text"
            class="hhb-input"
            placeholder="Category name"
          >
        </div>
        <div v-if="isEditing" class="hhb-form-group">
          <label class="hhb-label">Color</label>
          <input
            v-model="editingCategory!.color"
            type="color"
            class="hhb-input hhb-w-16"
          >
        </div>

        <div v-if="!isEditing" class="hhb-form-group">
          <label class="hhb-label">Name</label>
          <input
            v-model="newName"
            type="text"
            class="hhb-input"
            placeholder="Category name"
          >
        </div>
        <div v-if="!isEditing" class="hhb-form-group">
          <label class="hhb-label">Color</label>
          <input
            v-model="newColor"
            type="color"
            class="hhb-input hhb-w-16"
          >
        </div>

        <div class="hhb-flex hhb-justify-end hhb-gap-2 hhb-mt-4">
          <button :disabled="isLoading" class="hhb-btn hhb-btn--secondary" @click="showModal = false">Cancel</button>
          <button
            :disabled="isLoading"
            class="hhb-btn hhb-btn--primary"
            @click="handleSubmit"
          >
            {{ isLoading ? "Saving..." : (isEditing ? "Update" : "Create") }}
          </button>
        </div>
      </div>
    </div>

    <ConfirmDialog
      :is-open="confirmDialog.isOpen"
      :title="confirmDialog.title"
      :message="confirmDialog.message"
      confirm-label="Delete"
      variant="danger"
      @close="confirmDialog.isOpen = false"
      @confirm="handleConfirmAction"
    />
  </div>
</template>