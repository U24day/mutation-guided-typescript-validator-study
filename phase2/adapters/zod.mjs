import { z } from "zod";

export const validatorId = "zod";

function convertSchema(schema) {
  switch (schema.type) {
    case "string": {
      let result = z.string();

      if (schema.minLength !== undefined) {
        result = result.min(schema.minLength);
      }

      if (schema.maxLength !== undefined) {
        result = result.max(schema.maxLength);
      }

      if (schema.format === "email") {
        result = result.email();
      } else if (schema.format !== undefined) {
        throw new Error(`Unsupported JSON Schema string format: ${schema.format}`);
      }

      return result;
    }

    case "integer": {
      let result = z.number().int();

      if (schema.minimum !== undefined) {
        result = result.min(schema.minimum);
      }

      if (schema.maximum !== undefined) {
        result = result.max(schema.maximum);
      }

      return result;
    }

    case "number": {
      let result = z.number();

      if (schema.minimum !== undefined) {
        result = result.min(schema.minimum);
      }

      if (schema.maximum !== undefined) {
        result = result.max(schema.maximum);
      }

      return result;
    }

    case "boolean":
      return z.boolean();

    case "array":
      return z.array(convertSchema(schema.items || {}));

    case "object": {
      const shape = {};
      const requiredKeys = new Set(schema.required || []);

      for (const [key, value] of Object.entries(schema.properties || {})) {
        let field = convertSchema(value);

        if (!requiredKeys.has(key)) {
          field = field.optional();
        }

        shape[key] = field;
      }

      return schema.additionalProperties === false
        ? z.strictObject(shape)
        : z.object(shape);
    }

    default:
      throw new Error(`Unsupported JSON Schema type: ${schema.type}`);
  }
}

function categorizeZodIssue(issue) {
  if (issue.code === "invalid_type") {
    if (/received undefined$/i.test(issue.message || "")) {
      return "missing_required";
    }
    return "invalid_type";
  }

  if (issue.code === "too_small" || issue.code === "too_big") {
    if (issue.origin === "number" || issue.origin === "int") {
      return "range_violation";
    }
    if (issue.origin === "string" || issue.origin === "array") {
      return "length_violation";
    }
    return "other";
  }

  if (issue.code === "invalid_format") {
    return "format_violation";
  }

  if (issue.code === "unrecognized_keys") {
    return "additional_properties";
  }

  return "other";
}

export function compileSchema(schema) {
  const zodSchema = convertSchema(schema);

  return {
    validator: validatorId,
    validate(payload) {
      const result = zodSchema.safeParse(payload);

      return {
        accepted: result.success,
        errors: result.success
          ? []
          : result.error.issues.map(issue => {
              let path = issue.path?.length ? `/${issue.path.join("/")}` : "";
              if (issue.code === "unrecognized_keys" && issue.keys?.length) {
                path = `${path}/${issue.keys[0]}`;
              }

              return {
                path,
                message: issue.message,
                category: categorizeZodIssue(issue),
                rawCode: issue.code
              };
            })
      };
    }
  };
}
