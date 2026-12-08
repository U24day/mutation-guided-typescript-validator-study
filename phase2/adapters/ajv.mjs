import Ajv from "ajv";
import addFormats from "ajv-formats";

export const validatorId = "ajv";

const ajv = new Ajv({
  allErrors: true,
  strict: false,
  validateFormats: true
});

addFormats(ajv);

function categorizeAjvError(keyword) {
  switch (keyword) {
    case "required":
      return "missing_required";
    case "type":
      return "invalid_type";
    case "minimum":
    case "maximum":
    case "exclusiveMinimum":
    case "exclusiveMaximum":
      return "range_violation";
    case "minLength":
    case "maxLength":
    case "minItems":
    case "maxItems":
      return "length_violation";
    case "format":
    case "pattern":
      return "format_violation";
    case "additionalProperties":
      return "additional_properties";
    default:
      return "other";
  }
}

export function compileSchema(schema) {
  // Compile a fresh schema instance and clear Ajv's object-reference cache so
  // repeated compilation benchmarks measure genuine compilation cost.
  const schemaCopy = structuredClone(schema);
  const validate = ajv.compile(schemaCopy);
  ajv.removeSchema(schemaCopy);

  return {
    validator: validatorId,
    validate(payload) {
      const accepted = Boolean(validate(payload));

      return {
        accepted,
        errors: accepted
          ? []
          : (validate.errors || []).map(error => {
              let path = error.instancePath || "";
              if (error.keyword === "required" && error.params?.missingProperty) {
                path = `${path}/${error.params.missingProperty}`;
              } else if (
                error.keyword === "additionalProperties" &&
                error.params?.additionalProperty
              ) {
                path = `${path}/${error.params.additionalProperty}`;
              }

              return {
                path,
                message: error.message || "",
                category: categorizeAjvError(error.keyword),
                rawCode: error.keyword
              };
            })
      };
    }
  };
}
