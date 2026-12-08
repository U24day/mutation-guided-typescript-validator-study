import { FormatRegistry, Type } from "@sinclair/typebox";
import { TypeCompiler, ValueErrorType } from "@sinclair/typebox/compiler";

export const validatorId = "typebox";

// TypeBox ships with an empty FormatRegistry by default. Register standard email
// validation matching ajv-formats' HTML5/RFC-aligned email pattern so format
// constraints are enforced without weakening validation.
const EMAIL_FORMAT_REGEX =
  /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i;

if (!FormatRegistry.Has("email")) {
  FormatRegistry.Set("email", value => EMAIL_FORMAT_REGEX.test(value));
}

function convertSchema(schema) {
  switch (schema.type) {
    case "string": {
      const options = {};
      if (schema.minLength !== undefined) options.minLength = schema.minLength;
      if (schema.maxLength !== undefined) options.maxLength = schema.maxLength;
      if (schema.format !== undefined) {
        if (!FormatRegistry.Has(schema.format)) {
          throw new Error(`Unsupported JSON Schema string format: ${schema.format}`);
        }
        options.format = schema.format;
      }
      return Type.String(options);
    }

    case "integer": {
      const options = {};
      if (schema.minimum !== undefined) options.minimum = schema.minimum;
      if (schema.maximum !== undefined) options.maximum = schema.maximum;
      return Type.Integer(options);
    }

    case "number": {
      const options = {};
      if (schema.minimum !== undefined) options.minimum = schema.minimum;
      if (schema.maximum !== undefined) options.maximum = schema.maximum;
      return Type.Number(options);
    }

    case "boolean":
      return Type.Boolean();

    case "array":
      return Type.Array(convertSchema(schema.items || {}));

    case "object": {
      const properties = {};
      const requiredKeys = new Set(schema.required || []);

      for (const [key, value] of Object.entries(schema.properties || {})) {
        const converted = convertSchema(value);

        properties[key] = requiredKeys.has(key)
          ? converted
          : Type.Optional(converted);
      }

      return Type.Object(properties, {
        additionalProperties: schema.additionalProperties !== false
      });
    }

    default:
      throw new Error(`Unsupported JSON Schema type: ${schema.type}`);
  }
}

function categorizeTypeBoxError(errorType) {
  switch (errorType) {
    case ValueErrorType.ObjectRequiredProperty:
      return "missing_required";
    case ValueErrorType.ObjectAdditionalProperties:
      return "additional_properties";
    case ValueErrorType.IntegerMinimum:
    case ValueErrorType.IntegerMaximum:
    case ValueErrorType.IntegerExclusiveMinimum:
    case ValueErrorType.IntegerExclusiveMaximum:
    case ValueErrorType.NumberMinimum:
    case ValueErrorType.NumberMaximum:
    case ValueErrorType.NumberExclusiveMinimum:
    case ValueErrorType.NumberExclusiveMaximum:
    case ValueErrorType.BigIntMinimum:
    case ValueErrorType.BigIntMaximum:
      return "range_violation";
    case ValueErrorType.StringMinLength:
    case ValueErrorType.StringMaxLength:
    case ValueErrorType.ArrayMinItems:
    case ValueErrorType.ArrayMaxItems:
      return "length_violation";
    case ValueErrorType.StringFormat:
    case ValueErrorType.StringFormatUnknown:
    case ValueErrorType.StringPattern:
      return "format_violation";
    case ValueErrorType.Object:
    case ValueErrorType.String:
    case ValueErrorType.Integer:
    case ValueErrorType.Number:
    case ValueErrorType.Boolean:
    case ValueErrorType.Array:
    case ValueErrorType.Null:
      return "invalid_type";
    default:
      return "other";
  }
}

export function compileSchema(schema) {
  const typeboxSchema = convertSchema(schema);
  const compiled = TypeCompiler.Compile(typeboxSchema);

  return {
    validator: validatorId,
    validate(payload) {
      const errors = [...compiled.Errors(payload)];

      return {
        accepted: errors.length === 0,
        errors: errors.map(error => ({
          path: error.path || "",
          message: error.message,
          category: categorizeTypeBoxError(error.type),
          rawCode: error.type
        }))
      };
    }
  };
}
