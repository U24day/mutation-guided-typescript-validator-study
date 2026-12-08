import fs from 'node:fs';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const schemaDir = './schemas';

const files = fs.existsSync(schemaDir)
  ? fs.readdirSync(schemaDir).filter(file => file.endsWith('.json'))
  : [];

if (!files.length) {
  console.error('Add draft-07 JSON Schema files to ./schemas first.');
  process.exit(1);
}

const ajv = new Ajv({
  allErrors: true,
  strict: false,
  validateFormats: true
});

addFormats(ajv);

const out = fs.createWriteStream('outcomes.jsonl');

function generate(schema) {
  if (schema.enum) return schema.enum[0];
  if (schema.const !== undefined) return schema.const;

  if (schema.type === 'object') {
    const result = {};

    for (const key of schema.required || []) {
      result[key] = generate(schema.properties?.[key] || {});
    }

    return result;
  }

  if (schema.type === 'array') {
    return schema.minItems > 0
      ? [generate(schema.items || {})]
      : [];
  }

  if (schema.type === 'integer') {
    return Math.max(1, schema.minimum || 1);
  }

  if (schema.type === 'number') {
    return Math.max(1, schema.minimum || 1);
  }

  if (schema.type === 'boolean') return true;
  if (schema.type === 'null') return null;

  if (schema.type === 'string') {
    if (schema.format === 'email') return 'user@example.com';
    if (schema.format === 'date') return '2024-01-15';
    if (schema.format === 'date-time') return '2024-01-15T10:00:00Z';

    const min = schema.minLength || 0;
    return 'sample'.padEnd(min, 'x');
  }

  return null;
}

function write(record) {
  out.write(JSON.stringify(record) + '\n');
}

let processed = 0;

for (const file of files) {
  const schema = JSON.parse(fs.readFileSync(`${schemaDir}/${file}`, 'utf8'));
  const validate = ajv.compile(schema);

  const payload = generate(schema);
  const baselineValid = validate(payload);

  write({
    schema: file,
    kind: 'generated_baseline',
    payload,
    oracle_accept: Boolean(baselineValid),
    errors: validate.errors || []
  });

  if (!baselineValid) {
    write({
      schema: file,
      kind: 'excluded_invalid_baseline',
      reason: 'Generated payload failed oracle validation; mutation experiment skipped.'
    });
    processed++;
    continue;
  }

  if (schema.type === 'object' && Array.isArray(schema.required)) {
    for (const key of schema.required) {
      const mutant = structuredClone(payload);
      delete mutant[key];

      const accepted = validate(mutant);

      write({
        schema: file,
        kind: 'mutant',
        operator: 'required-deletion',
        target: key,
        payload: mutant,
        oracle_reject: !accepted,
        errors: validate.errors || []
      });
    }
  } else {
    write({
      schema: file,
      kind: 'mutation_skipped',
      reason: 'No required-property deletion operator applicable.'
    });
  }

  processed++;
}

out.end(() => {
  console.log(`Processed ${processed} schemas. Wrote outcomes.jsonl`);
});
