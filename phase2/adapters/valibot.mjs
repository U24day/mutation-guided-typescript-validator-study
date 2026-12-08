import * as v from "valibot";

export const validatorId = "valibot";

function convertSchema(schema) {
  switch (schema.type) {
    case "string": {
      const checks = [];

      if (schema.minLength !== undefined) {
        checks.push(v.minLength(schema.minLength));
      }

      if (schema.maxLength !== undefined) {
        checks.push(v.maxLength(schema.maxLength));
      }

      if (schema.format === "email") {
        checks.push(v.email());
      } else if (schema.format !== undefined) {
        throw new Error(`Unsupported JSON Schema string format: ${schema.format}`);
      }

      return checks.length
        ? v.pipe(v.string(), ...checks)
        : v.string();
    }

    case "integer": {
      const checks = [v.integer()];

      if (schema.minimum !== undefined) {
        checks.push(v.minValue(schema.minimum));
      }

      if (schema.maximum !== undefined) {
        checks.push(v.maxValue(schema.maximum));
      }

      return v.pipe(v.number(), ...checks);
    }

    case "number": {
      const checks = [];

      if (schema.minimum !== undefined) {
        checks.push(v.minValue(schema.minimum));
      }

      if (schema.maximum !== undefined) {
        checks.push(v.maxValue(schema.maximum));
      }

      return checks.length
        ? v.pipe(v.number(), ...checks)
        : v.number();
    }

    case "boolean":
      return v.boolean();

    case "array":
      return v.array(convertSchema(schema.items || {}));

    case "object": {
      const entries = {};
      const requiredKeys = new Set(schema.required || []);

      for (const [key, value] of Object.entries(schema.properties || {})) {
        let field = convertSchema(value);

        if (!requiredKeys.has(key)) {
          field = v.optional(field);
        }

        entries[key] = field;
      }

      return schema.additionalProperties === false
        ? v.strictObject(entries)
        : v.object(entries);
    }

    default:
      throw new Error(`Unsupported JSON Schema type: ${schema.type}`);
  }
}

function categorizeValibotIssue(issue) {
  if (issue.type === "strict_object" && issue.expected === "never") {
    return "additional_properties";
  }

  if (
    (issue.type === "strict_object" || issue.type === "object") &&
    issue.received === "undefined"
  ) {
    return "missing_required";
  }

  if (
    issue.type === "integer" ||
    issue.type === "string" ||
    issue.type === "number" ||
    issue.type === "boolean" ||
    issue.type === "array" ||
    issue.type === "object" ||
    issue.type === "strict_object"
  ) {
    return "invalid_type";
  }

  if (issue.type === "min_value" || issue.type === "max_value") {
    return "range_violation";
  }

  if (issue.type === "min_length" || issue.type === "max_length") {
    return "length_violation";
  }

  if (issue.type === "email" || issue.type === "regex") {
    return "format_violation";
  }

  return "other";
}

export function compileSchema(schema) {
  const valibotSchema = convertSchema(schema);

  return {
    validator: validatorId,
    validate(payload) {
      const result = v.safeParse(valibotSchema, payload);

      return {
        accepted: result.success,
        errors: result.success
          ? []
          : result.issues.map(issue => ({
              path: issue.path?.length
                ? `/${issue.path.map(item => item.key).join("/")}`
                : "",
              message: issue.message,
              category: categorizeValibotIssue(issue),
              rawCode: issue.type
            }))
      };
    }
  };
}
