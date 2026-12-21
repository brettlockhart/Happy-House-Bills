import { describe, expect, it } from "vitest";
import schema from "../../convex/schema";
import { save } from "../../convex/functions/dashboardLayouts";

interface SchemaValidatorNode {
  kind?: string;
  isOptional?: string;
  fields?: Record<string, SchemaValidatorNode>;
  members?: SchemaValidatorNode[];
  key?: SchemaValidatorNode;
  value?: SchemaValidatorNode;
}

interface ExportedField {
  optional: boolean;
  fieldType: {
    type: string;
    value?: Record<string, ExportedField> | ExportedField[];
    keys?: { type: string };
    values?: ExportedField;
  };
}

describe("dashboard widgetSettings schema contract", () => {
  it("declares optional record-shaped widget settings on the dashboardLayouts table", () => {
    const table = (
      schema as unknown as { tables: Record<string, { validator: SchemaValidatorNode }> }
    ).tables.dashboardLayouts;
    const widgetSettings = table.validator.fields?.widgetSettings;

    expect(widgetSettings?.kind).toBe("record");
    expect(widgetSettings?.isOptional).toBe("optional");
    expect(widgetSettings?.key?.kind).toBe("string");
    expect(widgetSettings?.value?.kind).toBe("union");

    const members = widgetSettings?.value?.members ?? [];
    expect(members.map((member) => member.kind)).toEqual(["object", "object"]);
    expect(Object.keys(members[0]?.fields ?? {})).toEqual(["goalId"]);
    expect(Object.keys(members[1]?.fields ?? {})).toEqual(["category"]);
    for (const member of members) {
      const field = Object.values(member.fields ?? {})[0];
      expect(field?.kind).toBe("union");
      expect((field?.members ?? []).map((item) => item.kind).sort()).toEqual([
        "null",
        "string",
      ]);
    }
  });

  it("uses a record validator for widgetSettings in save mutation arguments", () => {
    const rawArgs = (
      save as unknown as { exportArgs: () => string | Record<string, unknown> }
    ).exportArgs();
    const args = (typeof rawArgs === "string" ? JSON.parse(rawArgs) : rawArgs) as {
      value: Record<string, ExportedField>;
    };
    const widgetSettings = args.value.widgetSettings;

    expect(widgetSettings.optional).toBe(true);
    expect(widgetSettings.fieldType.type).toBe("record");
    expect(widgetSettings.fieldType.keys?.type).toBe("string");
    const values = widgetSettings.fieldType.values;
    expect(values?.optional).toBe(false);
    expect(values?.fieldType.type).toBe("union");
    const valueMembers = values?.fieldType.value as Array<{
      type: string;
      value?: Record<string, ExportedField>;
    }>;
    expect(valueMembers.map((member) => member.type)).toEqual(["object", "object"]);
    expect(Object.keys(valueMembers[0]?.value ?? {})).toEqual(["goalId"]);
    expect(Object.keys(valueMembers[1]?.value ?? {})).toEqual(["category"]);
    for (const member of valueMembers) {
      const field = Object.values(member.value ?? {})[0];
      expect(field?.optional).toBe(false);
      expect(field?.fieldType.type).toBe("union");
      expect(
        (field?.fieldType.value as Array<{ type: string }>).map((item) => item.type).sort(),
      ).toEqual(["null", "string"]);
    }
  });
});
