function cloneWithProp(validPayload, key, value) {
  const payload = structuredClone(validPayload);
  payload[key] = value;
  return payload;
}

function chooseNonIntegerFloat(rule, baselineValue) {
  let candidate = Math.max(rule.minimum ?? 0, baselineValue) + 0.5;
  if (Number.isInteger(candidate)) {
    candidate += 0.5;
  }
  if (rule.maximum !== undefined && candidate > rule.maximum) {
    candidate = rule.maximum - 0.5;
  }
  if (rule.minimum !== undefined && candidate < rule.minimum) {
    return null;
  }
  if (Number.isInteger(candidate)) {
    return null;
  }
  return candidate;
}

function buildValidControls(schema, validPayload) {
  const cases = [
    {
      mutationId: "valid_baseline",
      mutationType: "valid_baseline",
      targetPath: "",
      expectedAccepted: true,
      expectedCategory: null,
      description: "Baseline valid payload from configuration",
      payload: structuredClone(validPayload)
    }
  ];

  const requiredSet = new Set(schema.required || []);
  const properties = schema.properties || {};

  for (const [key, rule] of Object.entries(properties)) {
    if (
      !requiredSet.has(key) &&
      Object.prototype.hasOwnProperty.call(validPayload, key)
    ) {
      const payload = structuredClone(validPayload);
      delete payload[key];
      cases.push({
        mutationId: `valid_optional_omitted_${key}`,
        mutationType: "valid_optional_omitted",
        targetPath: `/${key}`,
        expectedAccepted: true,
        expectedCategory: null,
        description: `Omit optional property '${key}'`,
        payload
      });
    }

    if (!Object.prototype.hasOwnProperty.call(validPayload, key)) {
      continue;
    }

    if (
      (rule.type === "integer" || rule.type === "number") &&
      typeof validPayload[key] === "number"
    ) {
      if (
        rule.minimum !== undefined &&
        validPayload[key] !== rule.minimum &&
        (rule.maximum === undefined || rule.minimum <= rule.maximum)
      ) {
        cases.push({
          mutationId: `valid_boundary_minimum_${key}`,
          mutationType: "valid_boundary",
          targetPath: `/${key}`,
          expectedAccepted: true,
          expectedCategory: null,
          description: `Set '${key}' to exact inclusive minimum (${rule.minimum})`,
          payload: cloneWithProp(validPayload, key, rule.minimum)
        });
      }

      if (
        rule.maximum !== undefined &&
        validPayload[key] !== rule.maximum &&
        (rule.minimum === undefined || rule.maximum >= rule.minimum)
      ) {
        cases.push({
          mutationId: `valid_boundary_maximum_${key}`,
          mutationType: "valid_boundary",
          targetPath: `/${key}`,
          expectedAccepted: true,
          expectedCategory: null,
          description: `Set '${key}' to exact inclusive maximum (${rule.maximum})`,
          payload: cloneWithProp(validPayload, key, rule.maximum)
        });
      }
    }

    if (
      rule.type === "string" &&
      !rule.format &&
      typeof validPayload[key] === "string"
    ) {
      if (
        rule.minLength !== undefined &&
        validPayload[key].length !== rule.minLength &&
        (rule.maxLength === undefined || rule.minLength <= rule.maxLength)
      ) {
        cases.push({
          mutationId: `valid_boundary_minlength_${key}`,
          mutationType: "valid_boundary",
          targetPath: `/${key}`,
          expectedAccepted: true,
          expectedCategory: null,
          description: `Set '${key}' to exact minLength (${rule.minLength})`,
          payload: cloneWithProp(validPayload, key, "a".repeat(rule.minLength))
        });
      }

      if (
        rule.maxLength !== undefined &&
        validPayload[key].length !== rule.maxLength &&
        (rule.minLength === undefined || rule.maxLength >= rule.minLength)
      ) {
        cases.push({
          mutationId: `valid_boundary_maxlength_${key}`,
          mutationType: "valid_boundary",
          targetPath: `/${key}`,
          expectedAccepted: true,
          expectedCategory: null,
          description: `Set '${key}' to exact maxLength (${rule.maxLength})`,
          payload: cloneWithProp(validPayload, key, "a".repeat(rule.maxLength))
        });
      }
    }
  }

  return cases;
}

export function generateMutations(schema, validPayload) {
  const mutations = [];
  const properties = schema.properties || {};

  // 1. Required-property deletion
  for (const key of schema.required || []) {
    if (Object.prototype.hasOwnProperty.call(validPayload, key)) {
      const payload = structuredClone(validPayload);
      delete payload[key];

      mutations.push({
        mutationId: `missing_required_${key}`,
        mutationType: "missing_required",
        targetPath: `/${key}`,
        expectedAccepted: false,
        expectedCategory: "missing_required",
        description: `Delete required property '${key}'`,
        payload
      });
    }
  }

  // 2. Root-level wrong data types
  if (schema.type === "object") {
    mutations.push(
      {
        mutationId: "wrong_type_root_array",
        mutationType: "wrong_type",
        targetPath: "",
        expectedAccepted: false,
        expectedCategory: "invalid_type",
        description: "Replace root object with empty array",
        payload: []
      },
      {
        mutationId: "wrong_type_root_string",
        mutationType: "wrong_type",
        targetPath: "",
        expectedAccepted: false,
        expectedCategory: "invalid_type",
        description: "Replace root object with string",
        payload: "invalid-object"
      }
    );
  }

  // 3. Property-level constraints
  for (const [key, rule] of Object.entries(properties)) {
    const hasProp = Object.prototype.hasOwnProperty.call(validPayload, key);
    if (!hasProp) continue;

    // 3a. Incorrect data types
    if (rule.type === "integer") {
      mutations.push({
        mutationId: `wrong_type_string_${key}`,
        mutationType: "wrong_type",
        targetPath: `/${key}`,
        expectedAccepted: false,
        expectedCategory: "invalid_type",
        description: `Set integer property '${key}' to numeric string`,
        payload: cloneWithProp(validPayload, key, String(validPayload[key]))
      });

      const floatVal = chooseNonIntegerFloat(rule, validPayload[key]);
      if (floatVal !== null) {
        mutations.push({
          mutationId: `wrong_type_float_${key}`,
          mutationType: "wrong_type",
          targetPath: `/${key}`,
          expectedAccepted: false,
          expectedCategory: "invalid_type",
          description: `Set integer property '${key}' to non-integer float (${floatVal})`,
          payload: cloneWithProp(validPayload, key, floatVal)
        });
      }
    } else if (rule.type === "number") {
      mutations.push(
        {
          mutationId: `wrong_type_string_${key}`,
          mutationType: "wrong_type",
          targetPath: `/${key}`,
          expectedAccepted: false,
          expectedCategory: "invalid_type",
          description: `Set number property '${key}' to string`,
          payload: cloneWithProp(validPayload, key, String(validPayload[key]))
        },
        {
          mutationId: `wrong_type_boolean_${key}`,
          mutationType: "wrong_type",
          targetPath: `/${key}`,
          expectedAccepted: false,
          expectedCategory: "invalid_type",
          description: `Set number property '${key}' to boolean`,
          payload: cloneWithProp(validPayload, key, true)
        }
      );
    } else if (rule.type === "string") {
      mutations.push(
        {
          mutationId: `wrong_type_number_${key}`,
          mutationType: "wrong_type",
          targetPath: `/${key}`,
          expectedAccepted: false,
          expectedCategory: "invalid_type",
          description: `Set string property '${key}' to number`,
          payload: cloneWithProp(validPayload, key, 12345)
        },
        {
          mutationId: `wrong_type_null_${key}`,
          mutationType: "wrong_type",
          targetPath: `/${key}`,
          expectedAccepted: false,
          expectedCategory: "invalid_type",
          description: `Set string property '${key}' to null`,
          payload: cloneWithProp(validPayload, key, null)
        }
      );
    } else if (rule.type === "boolean") {
      mutations.push({
        mutationId: `wrong_type_string_${key}`,
        mutationType: "wrong_type",
        targetPath: `/${key}`,
        expectedAccepted: false,
        expectedCategory: "invalid_type",
        description: `Set boolean property '${key}' to string`,
        payload: cloneWithProp(validPayload, key, "true")
      });
    } else if (rule.type === "array") {
      mutations.push({
        mutationId: `wrong_type_object_${key}`,
        mutationType: "wrong_type",
        targetPath: `/${key}`,
        expectedAccepted: false,
        expectedCategory: "invalid_type",
        description: `Set array property '${key}' to object`,
        payload: cloneWithProp(validPayload, key, {})
      });
    }

    // 3b. Minimum and maximum boundary violations (integer & number)
    if (
      (rule.type === "integer" || rule.type === "number") &&
      typeof validPayload[key] === "number"
    ) {
      if (rule.minimum !== undefined) {
        mutations.push({
          mutationId: `below_minimum_${key}`,
          mutationType: "below_minimum",
          targetPath: `/${key}`,
          expectedAccepted: false,
          expectedCategory: "range_violation",
          description: `Set '${key}' below minimum (${rule.minimum - 1} < ${rule.minimum})`,
          payload: cloneWithProp(validPayload, key, rule.minimum - 1)
        });
      }

      if (rule.maximum !== undefined) {
        mutations.push({
          mutationId: `above_maximum_${key}`,
          mutationType: "above_maximum",
          targetPath: `/${key}`,
          expectedAccepted: false,
          expectedCategory: "range_violation",
          description: `Set '${key}' above maximum (${rule.maximum + 1} > ${rule.maximum})`,
          payload: cloneWithProp(validPayload, key, rule.maximum + 1)
        });
      }
    }

    // 3c. String length violations (single-fault isolated when format is absent)
    if (rule.type === "string" && typeof validPayload[key] === "string") {
      if (rule.minLength !== undefined && rule.minLength > 0 && !rule.format) {
        mutations.push({
          mutationId: `below_minlength_${key}`,
          mutationType: "below_minlength",
          targetPath: `/${key}`,
          expectedAccepted: false,
          expectedCategory: "length_violation",
          description: `Set '${key}' shorter than minLength (${rule.minLength - 1} < ${rule.minLength})`,
          payload: cloneWithProp(
            validPayload,
            key,
            "x".repeat(rule.minLength - 1)
          )
        });
      }

      if (rule.maxLength !== undefined) {
        let tooLong = null;
        if (!rule.format) {
          tooLong = "x".repeat(rule.maxLength + 1);
        } else if (rule.format === "email" && rule.maxLength + 1 >= 14) {
          const suffix = "@example.com";
          tooLong =
            "a".repeat(rule.maxLength + 1 - suffix.length) + suffix;
        }
        if (tooLong !== null) {
          mutations.push({
            mutationId: `above_maxlength_${key}`,
            mutationType: "above_maxlength",
            targetPath: `/${key}`,
            expectedAccepted: false,
            expectedCategory: "length_violation",
            description: `Set '${key}' longer than maxLength (${tooLong.length} > ${rule.maxLength})`,
            payload: cloneWithProp(validPayload, key, tooLong)
          });
        }
      }

      // 3d. Invalid format cases
      if (rule.format === "email") {
        const candidates = [
          { suffix: "missing_at", value: "not-an-email" },
          { suffix: "missing_domain", value: "uday@" },
          { suffix: "missing_tld", value: "uday@localhost" },
          { suffix: "whitespace", value: "uday name@example.com" }
        ];

        for (const candidate of candidates) {
          if (
            (rule.minLength === undefined ||
              candidate.value.length >= rule.minLength) &&
            (rule.maxLength === undefined ||
              candidate.value.length <= rule.maxLength)
          ) {
            mutations.push({
              mutationId: `invalid_format_email_${candidate.suffix}_${key}`,
              mutationType: "invalid_format",
              targetPath: `/${key}`,
              expectedAccepted: false,
              expectedCategory: "format_violation",
              description: `Set email property '${key}' to invalid format (${candidate.suffix})`,
              payload: cloneWithProp(validPayload, key, candidate.value)
            });
          }
        }
      }
    }
  }

  // 4. Additional-property violation
  if (schema.type === "object" && schema.additionalProperties === false) {
    let extraKey = "unexpectedProperty";
    while (
      Object.prototype.hasOwnProperty.call(properties, extraKey) ||
      Object.prototype.hasOwnProperty.call(validPayload, extraKey)
    ) {
      extraKey = `${extraKey}_extra`;
    }

    mutations.push({
      mutationId: `additional_property_${extraKey}`,
      mutationType: "additional_property",
      targetPath: `/${extraKey}`,
      expectedAccepted: false,
      expectedCategory: "additional_properties",
      description: `Add disallowed extra property '${extraKey}'`,
      payload: cloneWithProp(validPayload, extraKey, "unexpected")
    });
  }

  return mutations;
}

export function generateTestSuite(schema, validPayload) {
  return [
    ...buildValidControls(schema, validPayload),
    ...generateMutations(schema, validPayload)
  ];
}
