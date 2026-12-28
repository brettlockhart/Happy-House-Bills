<script setup lang="ts">
import Icon from "~/components/Icon.vue";
import { useUncategorisedExpensesWidgetModel } from "~/composables/dashboardWidgetViewModels";
import { formatCurrency } from "~/utils/formatting";
import { useSpelling } from "~/utils/spelling";

const { spell } = useSpelling();
const { isLoading, uncategorised, total } = useUncategorisedExpensesWidgetModel();
</script>

<template>
  <article class="hhb-card hhb-card--pad dashboard-card" :aria-busy="isLoading">
    <h2 class="dashboard-card__label">{{ spell("Uncategorised expenses") }}</h2>
    <div class="dashboard-card__body">
      <p v-if="isLoading" class="dashboard-card__loading">{{ spell("Checking uncategorised expenses…") }}</p>
      <template v-else>
        <p class="dashboard-card__value">{{ formatCurrency(total) }}</p>
        <p class="dashboard-card__hint">
          {{
            uncategorised.length === 0
              ? spell("All expenses are categorised.")
              : `${uncategorised.length} expense${uncategorised.length === 1 ? "" : "s"} need${uncategorised.length === 1 ? "s" : ""} a category`
          }}
        </p>
      </template>
    </div>
    <NuxtLink to="/expenses" class="dashboard-card__link">
      Review expenses <Icon name="arrow-right" :size="14" />
    </NuxtLink>
  </article>
</template>
