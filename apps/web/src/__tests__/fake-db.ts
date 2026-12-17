/**
 * In-memory fake of the Prisma client for route handler tests. No database.
 *
 * In a test file:
 *   vi.mock("@/lib/prisma", () => import("./fake-db"));
 *   import { db, resetFakeDb } from "./fake-db";
 *   beforeEach(() => resetFakeDb());
 *
 * Models, defaults, required fields, unique keys and relations are read from
 * apps/web/prisma/schema.prisma when this file loads, so the fake follows the
 * schema. Errors are Prisma's own classes and codes: P2002 (unique),
 * P2003 (foreign key or restricted delete), P2025 (record not found).
 * orderBy also takes a scalar of a to-one relation ({ slot: { date: "asc" } }).
 * Calls are lazy like PrismaPromise and each call is atomic. Transactions
 * (array and callback forms) roll back on error but take no locks, so awaits
 * interleave the way concurrent requests do. Anything the fake does not
 * support throws "fake-db: unsupported ..." instead of guessing.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Prisma } from "@prisma/client";

export type Row = Record<string, any>;
export type Args = Record<string, any>;
type Undo = () => void;

type FieldDef = {
  name: string;
  type: string;
  list: boolean;
  optional: boolean;
  isRelation: boolean;
  isUpdatedAt: boolean;
  default?: string;
  relationName?: string;
  relationFields?: string[];
  relationReferences?: string[];
  onDelete?: string;
};

type UniqueDef = { fields: string[]; key: string };

type ModelDef = {
  name: string;
  key: string;
  fields: FieldDef[];
  uniques: UniqueDef[];
};

// ---------------------------------------------------------------- schema

const SCALARS = new Set([
  "String",
  "Int",
  "BigInt",
  "Float",
  "Decimal",
  "Boolean",
  "DateTime",
  "Json",
  "Bytes",
]);

function stripComments(src: string): string {
  return src
    .split("\n")
    .map((line) => {
      let inString = false;
      for (let i = 0; i < line.length; i++) {
        if (line[i] === '"' && line[i - 1] !== "\\") inString = !inString;
        if (!inString && line[i] === "/" && line[i + 1] === "/") {
          return line.slice(0, i);
        }
      }
      return line;
    })
    .join("\n");
}

/** The text inside "@name(...)", or undefined when the attribute is absent. */
function attributeArgs(attrs: string, name: string): string | undefined {
  const start = attrs.indexOf("@" + name + "(");
  if (start < 0) return undefined;
  const open = start + name.length + 1;
  let depth = 0;
  let inString = false;
  for (let i = open; i < attrs.length; i++) {
    const c = attrs[i];
    if (c === '"' && attrs[i - 1] !== "\\") inString = !inString;
    if (inString) continue;
    if (c === "(") depth++;
    if (c === ")" && --depth === 0) return attrs.slice(open + 1, i);
  }
  throw new Error("fake-db: cannot parse @" + name + "(...) in: " + attrs);
}

function namedList(args: string, key: string): string[] | undefined {
  const m = args.match(new RegExp(key + "\\s*:\\s*\\[([^\\]]*)\\]"));
  return m ? m[1].split(",").map((s) => s.trim()).filter(Boolean) : undefined;
}

function blockUnique(args: string): UniqueDef {
  const fields =
    namedList(args, "fields") ??
    (args.match(/^\s*\[([^\]]*)\]/)?.[1] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  const name = args.match(/name\s*:\s*"(\w+)"/)?.[1];
  return { fields, key: name ?? fields.join("_") };
}

function parseSchema(src: string) {
  const text = stripComments(src);
  const blocks: Array<[string, string, string]> = [];
  const re = /\b(model|enum)\s+(\w+)\s*\{([^}]*)\}/g;
  for (let m = re.exec(text); m; m = re.exec(text)) blocks.push([m[1], m[2], m[3]]);
  const enums: Record<string, string[]> = {};
  const modelNames = new Set<string>();
  for (const [kind, name, body] of blocks) {
    if (kind === "enum") {
      enums[name] = body
        .split("\n")
        .map((l) => l.trim().split(/\s+/)[0])
        .filter(Boolean);
    } else {
      modelNames.add(name);
    }
  }
  const models: ModelDef[] = [];
  for (const [kind, name, body] of blocks) {
    if (kind !== "model") continue;
    const def: ModelDef = {
      name,
      key: name[0].toLowerCase() + name.slice(1),
      fields: [],
      uniques: [],
    };
    for (const raw of body.split("\n")) {
      const line = raw.trim();
      if (!line) continue;
      if (line.startsWith("@@")) {
        const id = attributeArgs(line.replace(/^@@/, "@"), "id");
        const unique = attributeArgs(line.replace(/^@@/, "@"), "unique");
        if (id !== undefined) def.uniques.push(blockUnique(id));
        if (unique !== undefined) def.uniques.push(blockUnique(unique));
        continue;
      }
      const m = line.match(/^(\w+)\s+(\w+)(\[\])?(\?)?(?:\s+(.*))?$/);
      if (!m) throw new Error("fake-db: cannot parse field line: " + line);
      const [, fieldName, type, list, optional, attrs = ""] = m;
      const isRelation = modelNames.has(type);
      if (!isRelation && !SCALARS.has(type) && !(type in enums)) {
        throw new Error("fake-db: unsupported field type " + type);
      }
      const field: FieldDef = {
        name: fieldName,
        type,
        list: Boolean(list),
        optional: Boolean(optional),
        isRelation,
        isUpdatedAt: /@updatedAt\b/.test(attrs),
        default: attributeArgs(attrs, "default"),
      };
      const relation = attributeArgs(attrs, "relation");
      if (relation !== undefined) {
        field.relationName =
          relation.match(/^\s*"([^"]+)"/)?.[1] ??
          relation.match(/name\s*:\s*"([^"]+)"/)?.[1];
        field.relationFields = namedList(relation, "fields");
        field.relationReferences = namedList(relation, "references");
        field.onDelete = relation.match(/onDelete\s*:\s*(\w+)/)?.[1];
      }
      if (/(^|\s)@id\b/.test(attrs)) {
        def.uniques.push({ fields: [fieldName], key: fieldName });
      }
      if (/(^|\s)@unique\b/.test(attrs)) {
        def.uniques.push({ fields: [fieldName], key: fieldName });
      }
      def.fields.push(field);
    }
    models.push(def);
  }
  return { models, enums };
}

const schemaPath = fileURLToPath(
  new URL("../../prisma/schema.prisma", import.meta.url)
);
const { models, enums } = parseSchema(readFileSync(schemaPath, "utf8"));

// ---------------------------------------------------------------- state

let tables: Record<string, Row[]> = {};
let idSeq = 0;
let lastNow = 0;

/** Empty every table. Call it in beforeEach. */
export function resetFakeDb(): void {
  tables = {};
  for (const m of models) tables[m.key] = [];
  idSeq = 0;
}
resetFakeDb();

function table(def: ModelDef): Row[] {
  return tables[def.key];
}

/** A clock that never returns the same instant twice, like distinct inserts. */
function now(): Date {
  let t = Date.now();
  if (t <= lastNow) t = lastNow + 1;
  lastNow = t;
  return new Date(t);
}

function newId(): string {
  idSeq += 1;
  return "cfake" + String(idSeq).padStart(8, "0");
}

function modelByName(name: string): ModelDef {
  const def = models.find((m) => m.name === name);
  if (!def) throw new Error("fake-db: unknown model " + name);
  return def;
}

function fieldOf(def: ModelDef, name: string): FieldDef {
  const field = def.fields.find((f) => f.name === name);
  if (!field) {
    throw validationError("Unknown field `" + name + "` on model " + def.name + ".");
  }
  return field;
}

// ---------------------------------------------------------------- errors

const clientVersion = Prisma.prismaVersion.client;

function knownError(code: string, message: string, meta?: Record<string, unknown>) {
  return new Prisma.PrismaClientKnownRequestError(message, {
    code,
    clientVersion,
    meta,
  });
}

function validationError(message: string) {
  return new Prisma.PrismaClientValidationError(message, { clientVersion });
}

function unsupported(what: string): Error {
  return new Error(
    "fake-db: unsupported " + what + " (extend apps/web/src/__tests__/fake-db.ts)"
  );
}

// ---------------------------------------------------------------- values

function isPlainObject(v: unknown): v is Row {
  return v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date);
}

function clone<T>(v: T): T {
  return structuredClone(v);
}

function equal(a: unknown, b: unknown): boolean {
  const x = a ?? null;
  const y = b ?? null;
  if (x instanceof Date && y instanceof Date) return x.getTime() === y.getTime();
  if (Array.isArray(x) && Array.isArray(y)) {
    return x.length === y.length && x.every((v, i) => equal(v, y[i]));
  }
  return x === y;
}

function compare(a: unknown, b: unknown): number {
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === "number" && typeof b === "number") return a - b;
  const x = String(a);
  const y = String(b);
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Filter arguments for DateTime fields may be ISO strings. */
function normalize(field: FieldDef, v: unknown): unknown {
  if (field.type === "DateTime" && typeof v === "string") return new Date(v);
  if (Array.isArray(v)) return v.map((x) => normalize(field, x));
  return v;
}

function coerceScalar(def: ModelDef, field: FieldDef, v: unknown): unknown {
  const bad = () =>
    validationError(
      "Invalid value for argument `" + field.name + "` of " + def.name +
        ": expected " + field.type + ", got " + JSON.stringify(v) + "."
    );
  switch (field.type) {
    case "String":
      if (typeof v !== "string") throw bad();
      return v;
    case "Int":
    case "BigInt":
      if (typeof v === "bigint") return v;
      if (typeof v !== "number" || !Number.isInteger(v)) throw bad();
      return v;
    case "Float":
    case "Decimal":
      if (typeof v !== "number" || !Number.isFinite(v)) throw bad();
      return v;
    case "Boolean":
      if (typeof v !== "boolean") throw bad();
      return v;
    case "DateTime": {
      const d =
        v instanceof Date
          ? new Date(v.getTime())
          : typeof v === "string" && /^\d{4}-\d{2}-\d{2}T/.test(v)
            ? new Date(v)
            : null;
      if (!d || Number.isNaN(d.getTime())) throw bad();
      return d;
    }
    case "Json":
    case "Bytes":
      return clone(v);
    default: {
      const values = enums[field.type];
      if (!values || typeof v !== "string" || !values.includes(v)) throw bad();
      return v;
    }
  }
}

function coerceValue(def: ModelDef, field: FieldDef, v: unknown): unknown {
  if (v === null) {
    if (!field.optional) {
      throw validationError(
        "Argument `" + field.name + "` of " + def.name + " must not be null."
      );
    }
    return null;
  }
  if (field.list) {
    const list = isPlainObject(v) && "set" in v ? v.set : v;
    if (!Array.isArray(list)) {
      throw validationError("Argument `" + field.name + "` must be a list.");
    }
    return list.map((x) => coerceScalar(def, field, x));
  }
  return coerceScalar(def, field, v);
}

function evalDefault(def: ModelDef, field: FieldDef): unknown {
  const d = field.default!.trim();
  if (/^(cuid|uuid|nanoid|ulid)\(/.test(d)) return newId();
  if (d === "now()") return now();
  if (d === "autoincrement()") {
    return table(def).reduce((max, r) => Math.max(max, Number(r[field.name]) || 0), 0) + 1;
  }
  if (d === "true" || d === "false") return d === "true";
  if (/^-?\d+(\.\d+)?$/.test(d)) return Number(d);
  if (d.startsWith('"') || d.startsWith("[")) return JSON.parse(d);
  if (enums[field.type]?.includes(d)) return d;
  throw unsupported("default " + d + " on " + def.name + "." + field.name);
}

// ---------------------------------------------------------------- relations

function backRelation(def: ModelDef, field: FieldDef): FieldDef {
  const target = modelByName(field.type);
  const candidates = target.fields.filter(
    (f) =>
      f.isRelation &&
      f.type === def.name &&
      f.relationFields &&
      f.relationName === field.relationName &&
      f !== field
  );
  if (candidates.length !== 1) {
    throw unsupported("ambiguous relation " + def.name + "." + field.name);
  }
  return candidates[0];
}

/** The rows on the other side of a relation field, unshaped. */
function relatedRows(def: ModelDef, row: Row, field: FieldDef): Row[] {
  const target = modelByName(field.type);
  if (field.relationFields) {
    const values = field.relationFields.map((f) => row[f]);
    if (values.some((v) => v === null || v === undefined)) return [];
    return table(target).filter((r) =>
      field.relationReferences!.every((ref, i) => equal(r[ref], values[i]))
    );
  }
  const fk = backRelation(def, field);
  return table(target).filter((r) =>
    fk.relationFields!.every(
      (f, i) => r[f] !== null && equal(r[f], row[fk.relationReferences![i]])
    )
  );
}

// ---------------------------------------------------------------- filters

function matchesScalar(field: FieldDef, value: unknown, cond: unknown): boolean {
  if (!isPlainObject(cond)) return equal(value, normalize(field, cond));
  for (const [op, raw] of Object.entries(cond)) {
    if (raw === undefined) continue;
    const arg = normalize(field, raw);
    const isNull = value === null || value === undefined;
    switch (op) {
      case "equals":
        if (!equal(value, arg)) return false;
        break;
      case "not":
        if (isPlainObject(arg)) {
          if (matchesScalar(field, value, arg)) return false;
        } else if (arg === null ? isNull : isNull || equal(value, arg)) {
          return false;
        }
        break;
      case "in":
        if (!(arg as unknown[]).some((a) => equal(value, a))) return false;
        break;
      case "notIn":
        if (isNull || (arg as unknown[]).some((a) => equal(value, a))) return false;
        break;
      case "lt":
      case "lte":
      case "gt":
      case "gte": {
        if (isNull) return false;
        const c = compare(value, arg);
        if (op === "lt" && !(c < 0)) return false;
        if (op === "lte" && !(c <= 0)) return false;
        if (op === "gt" && !(c > 0)) return false;
        if (op === "gte" && !(c >= 0)) return false;
        break;
      }
      case "contains":
        if (typeof value !== "string" || !value.includes(arg as string)) return false;
        break;
      case "startsWith":
        if (typeof value !== "string" || !value.startsWith(arg as string)) return false;
        break;
      case "endsWith":
        if (typeof value !== "string" || !value.endsWith(arg as string)) return false;
        break;
      case "has":
        if (!Array.isArray(value) || !value.some((v) => equal(v, arg))) return false;
        break;
      case "hasSome":
        if (!Array.isArray(value) || !(arg as unknown[]).some((a) => value.some((v) => equal(v, a)))) return false;
        break;
      case "hasEvery":
        if (!Array.isArray(value) || !(arg as unknown[]).every((a) => value.some((v) => equal(v, a)))) return false;
        break;
      case "isEmpty":
        if (!Array.isArray(value) || (value.length === 0) !== arg) return false;
        break;
      default:
        throw unsupported("filter " + op + " on " + field.name);
    }
  }
  return true;
}

function matchesWhere(def: ModelDef, row: Row, where: unknown): boolean {
  if (where === undefined || where === null) return true;
  if (!isPlainObject(where)) throw validationError("where must be an object.");
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === "AND" || key === "NOT") {
      const list = (Array.isArray(cond) ? cond : [cond]) as unknown[];
      const hits = list.map((w) => matchesWhere(def, row, w));
      if (key === "AND" && hits.includes(false)) return false;
      if (key === "NOT" && hits.includes(true)) return false;
      continue;
    }
    if (key === "OR") {
      if (!(cond as unknown[]).some((w) => matchesWhere(def, row, w))) return false;
      continue;
    }
    const compound = def.uniques.find((u) => u.fields.length > 1 && u.key === key);
    if (compound) {
      if (!compound.fields.every((f) => equal(row[f], (cond as Row)[f]))) return false;
      continue;
    }
    const field = fieldOf(def, key);
    if (!field.isRelation) {
      if (!matchesScalar(field, row[key], cond)) return false;
      continue;
    }
    const target = modelByName(field.type);
    const rel = relatedRows(def, row, field);
    if (field.list) {
      for (const [op, arg] of Object.entries(cond as Row)) {
        const hit = (r: Row) => matchesWhere(target, r, arg);
        if (op === "some" && !rel.some(hit)) return false;
        else if (op === "every" && !rel.every(hit)) return false;
        else if (op === "none" && rel.some(hit)) return false;
        else if (!["some", "every", "none"].includes(op)) {
          throw unsupported("relation filter " + op + " on " + def.name + "." + key);
        }
      }
      continue;
    }
    const one = rel[0] ?? null;
    if (cond === null) {
      if (one !== null) return false;
      continue;
    }
    const c = cond as Row;
    if ("is" in c || "isNot" in c) {
      if ("is" in c && !(c.is === null ? one === null : one !== null && matchesWhere(target, one, c.is))) return false;
      if ("isNot" in c && (c.isNot === null ? one === null : one !== null && matchesWhere(target, one, c.isNot))) return false;
      continue;
    }
    if (one === null || !matchesWhere(target, one, c)) return false;
  }
  return true;
}

type SortStep = { def: ModelDef; field: FieldDef };
type SortKey = { path: SortStep[]; dir: "asc" | "desc"; nulls: string | undefined };

/**
 * orderBy entries as paths: a scalar field, or a scalar of a to-one relation
 * such as { slot: { date: "asc" } }. Ordering by a list relation is not supported.
 */
function sortKeys(def: ModelDef, o: Row, prefix: SortStep[]): SortKey[] {
  return Object.entries(o).flatMap(([k, v]) => {
    const field = fieldOf(def, k);
    if (field.isRelation) {
      if (field.list || !isPlainObject(v)) throw unsupported("orderBy on relation " + k);
      return sortKeys(modelByName(field.type), v, [...prefix, { def, field }]);
    }
    const dir = typeof v === "string" ? v : (v as Row).sort;
    const nulls = typeof v === "string" ? undefined : (v as Row).nulls;
    return [{ path: [...prefix, { def, field }], dir: dir as "asc" | "desc", nulls: nulls as string | undefined }];
  });
}

/** The value a sort key reads from a row; null when a relation on the path is empty. */
function sortValue(row: Row, key: SortKey): unknown {
  let cur: Row = row;
  for (const { def, field } of key.path) {
    if (!field.isRelation) return cur[field.name];
    const next = relatedRows(def, cur, field)[0];
    if (!next) return null;
    cur = next;
  }
  return null;
}

function sortRows(def: ModelDef, rows: Row[], orderBy: unknown): Row[] {
  if (!orderBy) return rows;
  const list: unknown[] = Array.isArray(orderBy) ? orderBy : [orderBy];
  const keys = list.flatMap((o) => sortKeys(def, o as Row, []));
  return [...rows].sort((a, b) => {
    for (const key of keys) {
      const { dir, nulls } = key;
      const av = sortValue(a, key);
      const bv = sortValue(b, key);
      const an = av === null || av === undefined;
      const bn = bv === null || bv === undefined;
      if (an && bn) continue;
      if (an || bn) {
        // Postgres: NULLS LAST for ascending, NULLS FIRST for descending.
        const nullsFirst = nulls ? nulls === "first" : dir === "desc";
        return an === nullsFirst ? -1 : 1;
      }
      const c = compare(av, bv);
      if (c !== 0) return dir === "desc" ? -c : c;
    }
    return 0;
  });
}

function query(def: ModelDef, rows: Row[], a: Args): Row[] {
  let out = rows.filter((r) => matchesWhere(def, r, a.where));
  out = sortRows(def, out, a.orderBy);
  if (a.distinct !== undefined) {
    const fields: string[] = Array.isArray(a.distinct) ? a.distinct : [a.distinct];
    const seen = new Set<string>();
    out = out.filter((r) => {
      const k = JSON.stringify(fields.map((f) => r[f]));
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }
  if (a.skip) out = out.slice(a.skip);
  if (a.take !== undefined) {
    if (a.take < 0) throw unsupported("negative take");
    out = out.slice(0, a.take);
  }
  return out;
}

// ---------------------------------------------------------------- results

const NESTED_ARGS = ["where", "orderBy", "skip", "take", "distinct", "select", "include"];

function shapeRelation(def: ModelDef, row: Row, field: FieldDef, v: unknown): unknown {
  const target = modelByName(field.type);
  const sub: Args = v === true ? {} : (v as Args);
  for (const k of Object.keys(sub)) {
    if (!NESTED_ARGS.includes(k)) throw unsupported("nested " + k + " on " + field.name);
  }
  const rel = relatedRows(def, row, field);
  if (field.list) return query(target, rel, sub).map((r) => shape(target, r, sub));
  return rel[0] ? shape(target, rel[0], sub) : null;
}

function shape(def: ModelDef, row: Row, a: Args): Row {
  if (a.select && a.include) {
    throw validationError("Please either use `include` or `select`, but not both.");
  }
  const out: Row = {};
  if (a.select) {
    for (const [k, v] of Object.entries(a.select as Row)) {
      if (!v) continue;
      if (k === "_count") throw unsupported("_count");
      const field = fieldOf(def, k);
      out[k] = field.isRelation ? shapeRelation(def, row, field, v) : clone(row[k]);
    }
    return out;
  }
  for (const field of def.fields) {
    if (!field.isRelation) out[field.name] = clone(row[field.name]);
  }
  for (const [k, v] of Object.entries((a.include ?? {}) as Row)) {
    if (!v) continue;
    if (k === "_count") throw unsupported("_count");
    const field = fieldOf(def, k);
    if (!field.isRelation) throw validationError("`" + k + "` is not a relation.");
    out[k] = shapeRelation(def, row, field, v);
  }
  return out;
}

// ---------------------------------------------------------------- writes

function insertRow(def: ModelDef, row: Row, undo: Undo[]) {
  const t = table(def);
  t.push(row);
  undo.push(() => {
    const i = t.indexOf(row);
    if (i >= 0) t.splice(i, 1);
  });
}

function replaceRow(def: ModelDef, oldRow: Row, newRow: Row, undo: Undo[]) {
  const t = table(def);
  t[t.indexOf(oldRow)] = newRow;
  undo.push(() => {
    const i = t.indexOf(newRow);
    if (i >= 0) t[i] = oldRow;
  });
}

function removeRow(def: ModelDef, row: Row, undo: Undo[]) {
  const t = table(def);
  const i = t.indexOf(row);
  t.splice(i, 1);
  undo.push(() => t.splice(Math.min(i, t.length), 0, row));
}

function rollback(undo: Undo[]) {
  for (let i = undo.length - 1; i >= 0; i--) undo[i]();
  undo.length = 0;
}

function assertUniqueWhere(def: ModelDef, where: unknown): asserts where is Row {
  const ok =
    isPlainObject(where) &&
    def.uniques.some((u) =>
      u.fields.length === 1 ? where[u.fields[0]] !== undefined : where[u.key] !== undefined
    );
  if (!ok) {
    throw validationError(
      "Argument `where` of type " + def.name +
        "WhereUniqueInput needs at least one of: " +
        def.uniques.map((u) => u.key).join(", ") + "."
    );
  }
}

function findUniqueRow(def: ModelDef, where: unknown): Row | null {
  assertUniqueWhere(def, where);
  return table(def).find((r) => matchesWhere(def, r, where)) ?? null;
}

function writeRelation(def: ModelDef, draft: Row, field: FieldDef, v: unknown) {
  if (!field.relationFields || !isPlainObject(v)) {
    throw unsupported("nested write on " + def.name + "." + field.name);
  }
  const ops = Object.keys(v);
  if (ops.length === 1 && ops[0] === "connect") {
    const target = modelByName(field.type);
    const found = findUniqueRow(target, v.connect);
    if (!found) {
      throw knownError(
        "P2025",
        "No '" + target.name + "' record was found for a nested connect on '" +
          def.name + "." + field.name + "'."
      );
    }
    field.relationFields.forEach((fk, i) => {
      draft[fk] = found[field.relationReferences![i]];
    });
    return;
  }
  if (ops.length === 1 && ops[0] === "disconnect" && v.disconnect === true && field.optional) {
    field.relationFields.forEach((fk) => {
      draft[fk] = null;
    });
    return;
  }
  throw unsupported("nested " + ops.join(", ") + " on " + def.name + "." + field.name);
}

function buildRow(def: ModelDef, data: unknown): Row {
  if (!isPlainObject(data)) throw validationError("Argument `data` is missing.");
  const row: Row = {};
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    const field = fieldOf(def, k);
    if (field.isRelation) writeRelation(def, row, field, v);
    else row[k] = coerceValue(def, field, v);
  }
  for (const field of def.fields) {
    if (field.isRelation || row[field.name] !== undefined) continue;
    if (field.default !== undefined) row[field.name] = evalDefault(def, field);
    else if (field.isUpdatedAt) row[field.name] = now();
    else if (field.optional) row[field.name] = null;
    else if (field.list) row[field.name] = [];
    else {
      throw validationError(
        "Argument `" + field.name + "` is missing in " + def.name + ".create()."
      );
    }
  }
  return row;
}

function applyUpdate(def: ModelDef, row: Row, data: unknown): Row {
  if (!isPlainObject(data)) throw validationError("Argument `data` is missing.");
  const next: Row = { ...row };
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined) continue;
    const field = fieldOf(def, k);
    if (field.isRelation) {
      writeRelation(def, next, field, v);
      continue;
    }
    if (!isPlainObject(v) || field.type === "Json") {
      next[k] = coerceValue(def, field, v);
      continue;
    }
    const entries = Object.entries(v);
    if (entries.length !== 1) throw validationError("One update operation per field.");
    const [op, arg] = entries[0];
    const cur = next[k];
    if (op === "set") next[k] = coerceValue(def, field, arg);
    else if (op === "push" && field.list) {
      const items = Array.isArray(arg) ? arg : [arg];
      next[k] = [...((cur as unknown[]) ?? []), ...items.map((x) => coerceScalar(def, field, x))];
    } else if (["increment", "decrement", "multiply", "divide"].includes(op)) {
      if (cur === null) continue;
      const n = arg as number;
      const value =
        op === "increment" ? cur + n : op === "decrement" ? cur - n : op === "multiply" ? cur * n : cur / n;
      next[k] = coerceValue(def, field, field.type === "Int" ? Math.trunc(value) : value);
    } else {
      throw unsupported("update operation " + op + " on " + def.name + "." + k);
    }
  }
  for (const field of def.fields) {
    if (field.isUpdatedAt && !(field.name in data)) next[field.name] = now();
  }
  return next;
}

/** Unique and foreign key checks, as the database would make them. */
function checkRow(def: ModelDef, row: Row, self: Row | null) {
  for (const u of def.uniques) {
    const values = u.fields.map((f) => row[f]);
    if (values.some((v) => v === null || v === undefined)) continue;
    const clash = table(def).some(
      (r) => r !== self && u.fields.every((f, i) => equal(r[f], values[i]))
    );
    if (clash) {
      throw knownError(
        "P2002",
        "Unique constraint failed on the fields: (" +
          u.fields.map((f) => "`" + f + "`").join(",") + ")",
        { modelName: def.name, target: u.fields }
      );
    }
  }
  for (const field of def.fields) {
    if (!field.isRelation || !field.relationFields) continue;
    const values = field.relationFields.map((f) => row[f]);
    if (values.some((v) => v === null || v === undefined)) continue;
    const target = modelByName(field.type);
    const exists = table(target).some((r) =>
      field.relationReferences!.every((ref, i) => equal(r[ref], values[i]))
    );
    if (!exists) {
      const name = def.name + "_" + field.relationFields.join("_") + "_fkey (index)";
      throw knownError(
        "P2003",
        "Foreign key constraint failed on the field: `" + name + "`",
        { modelName: def.name, field_name: name }
      );
    }
  }
}

/** Delete one row and apply each referencing relation's onDelete action. */
function deleteRow(def: ModelDef, row: Row, undo: Undo[]) {
  for (const other of models) {
    for (const field of other.fields) {
      if (!field.isRelation || !field.relationFields || field.type !== def.name) continue;
      const refs = table(other).filter((r) =>
        field.relationFields!.every(
          (fk, i) => r[fk] !== null && equal(r[fk], row[field.relationReferences![i]])
        )
      );
      if (!refs.length) continue;
      const optional = field.relationFields.every((fk) => other.fields.find((f) => f.name === fk)?.optional);
      const action = field.onDelete ?? (optional ? "SetNull" : "Restrict");
      if (action === "Cascade") {
        for (const r of refs) if (table(other).includes(r)) deleteRow(other, r, undo);
      } else if (action === "SetNull") {
        for (const r of refs) {
          const cleared = { ...r };
          for (const fk of field.relationFields) cleared[fk] = null;
          replaceRow(other, r, cleared, undo);
        }
      } else {
        const name = other.name + "_" + field.relationFields.join("_") + "_fkey (index)";
        throw knownError(
          "P2003",
          "Foreign key constraint failed on the field: `" + name + "`",
          { modelName: def.name, field_name: name }
        );
      }
    }
  }
  removeRow(def, row, undo);
}

// ---------------------------------------------------------------- client

/** Lazy like Prisma's PrismaPromise: nothing runs until it is awaited. */
export class FakePrismaPromise<T> implements PromiseLike<T> {
  private started?: Promise<T>;

  constructor(
    private readonly exec: (journal: Undo[] | null) => T,
    private readonly journal: Undo[] | null
  ) {}

  /** Run inside a batch $transaction, recording undo steps there. */
  runIn(journal: Undo[]): T {
    return this.exec(journal);
  }

  private start(): Promise<T> {
    if (!this.started) {
      this.started = new Promise<T>((resolve) => resolve(this.exec(this.journal)));
    }
    return this.started;
  }

  then<A = T, B = never>(
    onfulfilled?: ((value: T) => A | PromiseLike<A>) | null,
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null
  ): Promise<A | B> {
    return this.start().then(onfulfilled, onrejected);
  }

  catch<B = never>(
    onrejected?: ((reason: unknown) => B | PromiseLike<B>) | null
  ): Promise<T | B> {
    return this.start().catch(onrejected);
  }

  finally(onfinally?: (() => void) | null): Promise<T> {
    return this.start().finally(onfinally);
  }

  get [Symbol.toStringTag]() {
    return "PrismaPromise";
  }
}

export type FakeModel = {
  findUnique(args: Args): FakePrismaPromise<Row | null>;
  findUniqueOrThrow(args: Args): FakePrismaPromise<Row>;
  findFirst(args?: Args): FakePrismaPromise<Row | null>;
  findFirstOrThrow(args?: Args): FakePrismaPromise<Row>;
  findMany(args?: Args): FakePrismaPromise<Row[]>;
  count(args?: Args): FakePrismaPromise<number>;
  create(args: Args): FakePrismaPromise<Row>;
  createMany(args: Args): FakePrismaPromise<{ count: number }>;
  update(args: Args): FakePrismaPromise<Row>;
  updateMany(args: Args): FakePrismaPromise<{ count: number }>;
  upsert(args: Args): FakePrismaPromise<Row>;
  delete(args: Args): FakePrismaPromise<Row>;
  deleteMany(args?: Args): FakePrismaPromise<{ count: number }>;
};

const READ = ["where", "orderBy", "skip", "take", "distinct", "select", "include"];

function notFound(def: ModelDef, what: string) {
  return knownError(
    "P2025",
    "An operation failed because it depends on one or more records that were required but not found. " + what,
    { modelName: def.name, cause: what }
  );
}

function modelApi(def: ModelDef, journal: Undo[] | null): FakeModel {
  function op<T>(
    name: string,
    allowed: string[],
    args: Args | undefined,
    fn: (a: Args, undo: Undo[]) => T
  ): FakePrismaPromise<T> {
    return new FakePrismaPromise<T>((outer) => {
      const a = args ?? {};
      for (const k of Object.keys(a)) {
        if (!allowed.includes(k)) throw unsupported(def.key + "." + name + "({ " + k + " })");
      }
      const undo: Undo[] = [];
      try {
        const result = fn(a, undo);
        outer?.push(...undo);
        return result;
      } catch (err) {
        rollback(undo);
        throw err;
      }
    }, journal);
  }

  const one = (a: Args) => findUniqueRow(def, a.where);

  return {
    findUnique: (args) =>
      op("findUnique", ["where", "select", "include"], args, (a) => {
        const r = one(a);
        return r ? shape(def, r, a) : null;
      }),
    findUniqueOrThrow: (args) =>
      op("findUniqueOrThrow", ["where", "select", "include"], args, (a) => {
        const r = one(a);
        if (!r) throw notFound(def, "No record was found for a query.");
        return shape(def, r, a);
      }),
    findFirst: (args) =>
      op("findFirst", READ, args, (a) => {
        const r = query(def, table(def), a)[0];
        return r ? shape(def, r, a) : null;
      }),
    findFirstOrThrow: (args) =>
      op("findFirstOrThrow", READ, args, (a) => {
        const r = query(def, table(def), a)[0];
        if (!r) throw notFound(def, "No record was found for a query.");
        return shape(def, r, a);
      }),
    findMany: (args) =>
      op("findMany", READ, args, (a) =>
        query(def, table(def), a).map((r) => shape(def, r, a))
      ),
    count: (args) =>
      op("count", ["where", "orderBy", "skip", "take", "distinct"], args, (a) =>
        query(def, table(def), a).length
      ),
    create: (args) =>
      op("create", ["data", "select", "include"], args, (a, undo) => {
        const row = buildRow(def, a.data);
        checkRow(def, row, null);
        insertRow(def, row, undo);
        return shape(def, row, a);
      }),
    createMany: (args) =>
      op("createMany", ["data", "skipDuplicates"], args, (a, undo) => {
        const items: unknown[] = Array.isArray(a.data) ? a.data : [a.data];
        let count = 0;
        for (const data of items) {
          const row = buildRow(def, data);
          try {
            checkRow(def, row, null);
          } catch (err) {
            if (a.skipDuplicates && (err as { code?: string }).code === "P2002") continue;
            throw err;
          }
          insertRow(def, row, undo);
          count += 1;
        }
        return { count };
      }),
    update: (args) =>
      op("update", ["where", "data", "select", "include"], args, (a, undo) => {
        const r = one(a);
        if (!r) throw notFound(def, "Record to update not found.");
        const next = applyUpdate(def, r, a.data);
        checkRow(def, next, r);
        replaceRow(def, r, next, undo);
        return shape(def, next, a);
      }),
    updateMany: (args) =>
      op("updateMany", ["where", "data"], args, (a, undo) => {
        const targets = table(def).filter((r) => matchesWhere(def, r, a.where));
        for (const r of targets) {
          const next = applyUpdate(def, r, a.data);
          checkRow(def, next, r);
          replaceRow(def, r, next, undo);
        }
        return { count: targets.length };
      }),
    upsert: (args) =>
      op("upsert", ["where", "create", "update", "select", "include"], args, (a, undo) => {
        const r = one(a);
        if (r) {
          const next = applyUpdate(def, r, a.update);
          checkRow(def, next, r);
          replaceRow(def, r, next, undo);
          return shape(def, next, a);
        }
        const row = buildRow(def, a.create);
        checkRow(def, row, null);
        insertRow(def, row, undo);
        return shape(def, row, a);
      }),
    delete: (args) =>
      op("delete", ["where", "select", "include"], args, (a, undo) => {
        const r = one(a);
        if (!r) throw notFound(def, "Record to delete does not exist.");
        const out = shape(def, r, a);
        deleteRow(def, r, undo);
        return out;
      }),
    deleteMany: (args) =>
      op("deleteMany", ["where"], args, (a, undo) => {
        const targets = table(def).filter((r) => matchesWhere(def, r, a.where));
        for (const r of targets) if (table(def).includes(r)) deleteRow(def, r, undo);
        return { count: targets.length };
      }),
  };
}

function makeClient(journal: Undo[] | null, inTransaction: boolean): Record<string, any> {
  const client: Record<string, any> = {};
  for (const def of models) client[def.key] = modelApi(def, journal);
  for (const raw of ["$queryRaw", "$executeRaw", "$queryRawUnsafe", "$executeRawUnsafe"]) {
    client[raw] = () => {
      throw unsupported(raw);
    };
  }
  if (inTransaction) return client;
  client.$connect = async () => {};
  client.$disconnect = async () => {};
  client.$transaction = async (arg: unknown) => {
    const undo: Undo[] = [];
    if (Array.isArray(arg)) {
      try {
        return arg.map((p) => {
          if (!(p instanceof FakePrismaPromise)) {
            throw unsupported("$transaction item that is not a fake prisma call");
          }
          return p.runIn(undo);
        });
      } catch (err) {
        rollback(undo);
        throw err;
      }
    }
    if (typeof arg !== "function") throw unsupported("$transaction argument");
    try {
      return await arg(makeClient(undo, true));
    } catch (err) {
      rollback(undo);
      throw err;
    }
  };
  return client;
}

/** Stands in for the `prisma` export of @/lib/prisma. */
export const prisma = makeClient(null, false);

/** The same client, typed for seeding and reading rows in tests. */
export const db = prisma as Record<string, FakeModel>;
