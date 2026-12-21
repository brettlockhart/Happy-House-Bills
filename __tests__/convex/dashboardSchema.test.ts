import { describe, expect, it } from "vitest";
import schema from "../../convex/schema";
import { save } from "../../convex/functions/dashboardLayouts";

interface SchemaValidatorNode {
  kind?: string;
  isOptional?: string;
  fields?: Record<string, SchemaValidatorNode>;
  members?: SchemaValidatorNode[];
}

interface ExportedField {
  optional: boolean;
  fieldType: {
    type: string;
    value?: Record<string, ExportedField> | ExportedField[];
  };
}

describe("dashboard widgetSettings schema contract", () => {
  it("declares optional widget settings on the dashboardLayouts table", () => {
    const table = (
      schema as unknown as { tables: Record<string, { validator: SchemaValidatorNode }> }
    ).tables.dashboardLayouts;
    const widgetSettings = table.validator.fields?.widgetSettings;

    expect(widgetSettings?.kind).toBe("object");
    expect(widgetSettings?.isOptional).toBe("optional");
    expect(Object.keys(widgetSettings?.fields ?? {})).toEqual([
      "budget-goal",
      "top-categories",
    ]);

    const budgetGoal = widgetSettings?.fields?.["budget-goal"];
    expect(budgetGoal?.kind).toBe("object");
    expect(budgetGoal?.isOptional).toBe("optional");
    expect(Object.keys(budgetGoal?.fields ?? {})).toEqual(["goalId"]);
    expect(budgetGoal?.fields?.goalId?.kind).toBe("union");
    expect((budgetGoal?.fields?.goalId?.members ?? []).map((member) => member.kind).sort()).toEqual(
      ["null", "string"],
    );

    const topCategories = widgetSettings?.fields?.["top-categories"];
    expect(topCategories?.kind).toBe("object");
    expect(topCategories?.isOptional).toBe("optional");
    expect(Object.keys(topCategories?.fields ?? {})).toEqual(["category"]);
    expect(topCategories?.fields?.category?.kind).toBe("union");
    expect(
      (topCategories?.fields?.category?.members ?? []).map((member) => member.kind).sort(),
    ).toEqual(["null", "string"]);
  });

  it("accepts the same widgetSettings shape in the save mutation arguments", () => {
    const rawArgs = (
      save as unknown as { exportArgs: () => string | Record<string, unknown> }
    ).exportArgs();
    const args = (typeof rawArgs === "string" ? JSON.parse(rawArgs) : rawArgs) as {
      value: Record<string, ExportedField>;
    };
    const widgetSettings = args.value.widgetSettings;

    expect(widgetSettings.optional).toBe(true);
    expect(widgetSettings.fieldType.type).toBe("object");
    const fields = widgetSettings.fieldType.value as Record<string, ExportedField>;
    expect(Object.keys(fields)).toEqual(["budget-goal", "top-categories"]);
    expect(fields["budget-goal"]?.optional).toBe(true);
    expect(fields["top-categories"]?.optional).toBe(true);

    const goalFields = fields["budget-goal"]?.fieldType.value as Record<string, ExportedField>;
    expect(goalFields.goalId?.optional).toBe(false);
    expect(goalFields.goalId?.fieldType.type).toBe("union");
    expect(
      (goalFields.goalId?.fieldType.value as ExportedField[]).map((member) => member.type).sort(),
    ).toEqual(["null", "string"]);

    const categoryFields = fields["top-categories"]?.fieldType
      .value as Record<string, ExportedField>;
    expect(categoryFields.category?.optional).toBe(false);
    expect(categoryFields.category?.fieldType.type).toBe("union");
    expect(
      (categoryFields.category?.fieldType.value as ExportedField[])
        .map((member) => member.type)
        .sort(),
    ).toEqual(["null", "string"]);
  });
});
