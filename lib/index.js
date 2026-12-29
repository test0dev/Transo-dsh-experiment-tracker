import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomUUID } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { lstat, mkdir, readFile, readdir, realpath, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
// src/data/labRoutes.ts
const prefix$1 = "/api/transo-experiment-tracker/lab";
const labRoutes = {
	command: prefix$1 + "/cmd",
	info: prefix$1 + "/info",
	events: prefix$1 + "/events"
};
// src/data/identity.ts
const localOwner = {
	id: "local-owner",
	role: "owner",
	name: ""
};
// src/data/keys.ts
const databaseName = "exp_tracker.db";
const root = "transo.experiment-tracker.";
const calendarKey = root + "calendar.v1";
const todoKey = root + "todos.v1";
const timerKey = root + "timers.v1";
const designKey = root + "design.v1";
const templateKey = designKey + ".gel-templates";
const projectPrefix = (id = localOwner.id) => root + "project.v1." + id + ".";
const careKey = root + "care.v1." + localOwner.id;
careKey + "";
careKey + "";
const experimentPrefix = root + "experiment.v1." + localOwner.id + ".";
const collections = [
	calendarKey,
	todoKey,
	timerKey,
	designKey,
	templateKey,
	careKey
];
const isLegacyKey = (key) => collections.includes(key) || key.startsWith(projectPrefix());
// src/data/projects.ts
function sopSnapshot({ id, revision, body }) {
	return {
		id,
		revision,
		body
	};
}
const sopLocked = (experiment) => experiment.status >= 3;
const isClosed = (stage) => stage === "completed" || stage === "stopped";
function newExperiment(project, name, summary = "", id = crypto.randomUUID()) {
	return {
		id,
		project,
		ownerId: localOwner.id,
		name: name.trim(),
		summary,
		updated: Date.now(),
		status: 0,
		progress: 0,
		start: "",
		end: "",
		plan: "",
		report: "",
		goal: "",
		deliverable: "",
		phases: ["Plan"],
		materials: [],
		logs: [],
		events: [],
		files: []
	};
}
function suggestProjectCode(taken) {
	const size = 26 ** 4;
	const start = Math.floor(Math.random() * size);
	for (let i = 0; i < size; i++) {
		const n = (start + i) % size;
		const code = [
			3,
			2,
			1,
			0
		].map((k) => String.fromCharCode(65 + Math.floor(n / 26 ** k) % 26)).join("");
		if (!taken(code)) return code;
	}
	throw Error("No project codes left");
}
// src/host/trackerCodes.js
const projects = projectPrefix();
const scope$1 = `(key GLOB '${projects}*' OR key GLOB '${experimentPrefix}*') AND json_valid(body)`;
const code = "json_extract(body,'$.code')";
function retiredCodes(db, kind) {
	return db.prepare("SELECT code FROM retired_codes WHERE kind=?").all(kind).map((row) => row.code);
}
function protocolCodes(db) {
	return db.prepare("SELECT json_extract(body,'$.code') AS code FROM templates UNION SELECT code FROM retired_codes WHERE kind='protocol'").all().map((row) => row.code);
}
function projectCode(db, preset) {
	const check = db.prepare(`SELECT 1 FROM tracker_data WHERE ${scope$1} AND ${code}=?
    UNION ALL SELECT 1 FROM retired_codes WHERE kind='project' AND code=?`);
	const taken = (code) => check.get(code, code);
	if (preset === void 0) return suggestProjectCode((value) => !!taken(value));
	if (typeof preset !== "string" || !/^[A-Za-z]{4}$/.test(preset)) throw Error("invalid");
	const value = preset.toUpperCase();
	if (taken(value)) throw Error("duplicate-code");
	return value;
}
function nextExperimentCode(db, prefix) {
	const pattern = prefix + "-[0-9][0-9][0-9][0-9]";
	const last = db.prepare(`
    SELECT max(value) AS last FROM (
      SELECT max(${code}) AS value FROM tracker_data WHERE ${scope$1} AND ${code} GLOB ?
      UNION ALL SELECT max(code) FROM retired_codes WHERE kind='experiment' AND code GLOB ?
    )`).get(pattern, pattern).last;
	const next = last ? Number(last.slice(-4)) + 1 : 1;
	if (next > 9999) throw Error("sequence-full");
	return prefix + "-" + String(next).padStart(4, "0");
}
function migrateTrackerCodes(db) {
	db.exec("BEGIN IMMEDIATE");
	try {
		if (db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='retired_experiments'").get()) db.exec(`INSERT OR IGNORE INTO retired_codes SELECT 'experiment',code,id FROM retired_experiments;
        DROP TABLE retired_experiments;`);
		db.exec(`
      CREATE TRIGGER IF NOT EXISTS retire_tracker_code AFTER DELETE ON tracker_data
      WHEN (OLD.key GLOB '${projects}*' OR OLD.key GLOB '${experimentPrefix}*') AND json_valid(OLD.body)
      BEGIN
        INSERT OR IGNORE INTO retired_codes VALUES(
          CASE WHEN OLD.key GLOB '${projects}*' THEN 'project' ELSE 'experiment' END,
          json_extract(OLD.body,'$.code'),json_extract(OLD.body,'$.id'));
      END;
      CREATE TRIGGER IF NOT EXISTS retire_protocol_delete AFTER DELETE ON templates BEGIN
        INSERT OR IGNORE INTO retired_codes VALUES('protocol',json_extract(OLD.body,'$.code'),OLD.id);
      END;
      CREATE TRIGGER IF NOT EXISTS retire_protocol_change AFTER UPDATE OF body ON templates
      WHEN json_extract(OLD.body,'$.code') <> json_extract(NEW.body,'$.code') BEGIN
        INSERT OR IGNORE INTO retired_codes VALUES('protocol',json_extract(OLD.body,'$.code'),OLD.id);
      END;
    `);
		db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS tracker_code ON tracker_data(${code}) WHERE ${scope$1}`);
		db.exec(`UPDATE tracker_data SET body=json_set(body,'$.code',
      substr(${code},1,4) || '-' || substr(${code},5))
      WHERE key GLOB '${experimentPrefix}*' AND json_valid(body)
      AND ${code} GLOB '[A-Z][A-Z][A-Z][A-Z][0-9][0-9][0-9][0-9]'`);
		const missing = db.prepare(`SELECT key,body FROM tracker_data WHERE ${scope$1} AND ${code} IS NULL
      AND json_extract(body,'$.id') IS NOT NULL ORDER BY rowid`).all();
		const set = db.prepare("UPDATE tracker_data SET body=json_set(body,'$.code',?) WHERE key=?");
		for (const row of missing) if (row.key.startsWith(projects)) set.run(projectCode(db), row.key);
		const parent = db.prepare(`SELECT ${code} AS value FROM tracker_data WHERE key=? AND json_valid(body)`);
		for (const row of missing) {
			if (!row.key.startsWith(experimentPrefix)) continue;
			const prefix = parent.get(projects + JSON.parse(row.body).project)?.value;
			if (prefix) set.run(nextExperimentCode(db, prefix), row.key);
		}
		db.exec("COMMIT");
	} catch (error) {
		db.exec("ROLLBACK");
		throw error;
	}
}
// src/data/designCode.ts
const prefixes = {
	plate: "PL",
	gel: "GE",
	flow: "FL",
	doc: "DOC"
};
function normalizeCode(value) {
	return value.trim().replace(/[a-z]/g, (letter) => letter.toUpperCase());
}
const validCode = (code) => /^[A-Z]{1,3}[0-9]{4}$/.test(code);
function codeAllocator(used) {
	const cursors = /* @__PURE__ */ new Map();
	return (base) => {
		for (let group = 0; group <= 17576; group++) {
			const n = group - 1;
			const prefix = group === 0 ? base : String.fromCharCode(65 + Math.floor(n / 676), 65 + Math.floor(n / 26) % 26, 65 + n % 26);
			for (let i = cursors.get(prefix) ?? 1; i <= 9999; i++) {
				const code = prefix + String(i).padStart(4, "0");
				if (used.has(code)) continue;
				cursors.set(prefix, i + 1);
				used.add(code);
				return code;
			}
		}
		throw new Error("No design codes available");
	};
}
function nextCode(kind, items, avoid = "") {
	return codeAllocator(/* @__PURE__ */ new Set([avoid, ...items.map((item) => item.code)]))(prefixes[kind]);
}
function numberDesigns(items, reserved = []) {
	const used = new Set(reserved);
	const pending = [];
	for (const item of items) {
		const code = typeof item.code === "string" ? normalizeCode(item.code) : "";
		if (validCode(code) && !used.has(code)) {
			item.code = code;
			used.add(code);
		} else pending.push(item);
	}
	const allocate = codeAllocator(used);
	for (const item of pending) item.code = allocate(prefixes[item.kind]);
	return items;
}
function protocolCodeAllocator(codes) {
	const allocate = codeAllocator(new Set(codes));
	return () => allocate("PR");
}
// src/host/database.js
const trackerDirectory = join(homedir(), ".transo", "experiment-tracker");
function migrateCodes(db) {
	db.exec("BEGIN IMMEDIATE");
	try {
		if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='protocol_code'").get()) {
			const rows = db.prepare("SELECT id,json_extract(body,'$.code') AS code FROM templates ORDER BY rowid").all();
			const reserved = /* @__PURE__ */ new Set();
			const pending = [];
			for (const row of rows) {
				const code = typeof row.code === "string" ? normalizeCode(row.code) : "";
				if (!validCode(code) || reserved.has(code)) pending.push(row.id);
				else {
					reserved.add(code);
					if (code !== row.code) db.prepare("UPDATE templates SET body=json_set(body,'$.code',?) WHERE id=?").run(code, row.id);
				}
			}
			const next = protocolCodeAllocator(reserved);
			const write = db.prepare("UPDATE templates SET body=json_set(body,'$.code',?) WHERE id=?");
			for (const id of pending) write.run(next(), id);
			db.exec("CREATE UNIQUE INDEX protocol_code ON templates(json_extract(body,'$.code') COLLATE NOCASE)");
		}
		db.exec("COMMIT");
	} catch (error) {
		db.exec("ROLLBACK");
		throw error;
	}
}
function migrateDatabaseFile(file) {
	if (basename(file) !== "exp_tracker.db" || existsSync(file)) return;
	const legacy = join(dirname(file), "protocols.sqlite");
	if (!existsSync(legacy)) return;
	const db = new DatabaseSync(legacy);
	try {
		db.exec("PRAGMA busy_timeout=4000");
		if (db.prepare("PRAGMA journal_mode=DELETE").get().journal_mode !== "delete") throw Error("Cannot close the legacy SQLite journal");
		db.exec("BEGIN EXCLUSIVE");
		if (db.prepare("PRAGMA quick_check").get().quick_check !== "ok") throw Error("Legacy database integrity check failed");
		db.exec("COMMIT");
	} finally {
		db.close();
	}
	if (existsSync(file) || [
		"-wal",
		"-shm",
		"-journal"
	].some((s) => existsSync(legacy + s) || existsSync(file + s))) throw Error("Database migration blocked by another database or active journal");
	renameSync(legacy, file);
}
function database(file = join(trackerDirectory, databaseName)) {
	let db;
	function open() {
		if (db) return db;
		mkdirSync(dirname(file), {
			recursive: true,
			mode: 448
		});
		migrateDatabaseFile(file);
		const connection = new DatabaseSync(file);
		try {
			connection.exec(`
        PRAGMA busy_timeout=4000;
        CREATE TABLE IF NOT EXISTS tracker_data(key TEXT PRIMARY KEY, body TEXT NOT NULL);

        CREATE TABLE IF NOT EXISTS retired_codes(
          kind TEXT NOT NULL, code TEXT NOT NULL, id TEXT NOT NULL, PRIMARY KEY(kind,code)
        );
        CREATE TABLE IF NOT EXISTS tracker_imports(key TEXT PRIMARY KEY);
        CREATE TABLE IF NOT EXISTS templates(
          id TEXT PRIMARY KEY, revision INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
          body TEXT NOT NULL, updated INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS favorites(id TEXT PRIMARY KEY);
        CREATE TRIGGER IF NOT EXISTS clear_template_favorite AFTER DELETE ON templates
        BEGIN DELETE FROM favorites WHERE id=OLD.id; END;
      `);
			migrateCodes(connection);
			migrateTrackerCodes(connection);
			db = connection;
			return db;
		} catch (error) {
			connection.close();
			throw error;
		}
	}
	return {
		open,
		close() {
			db?.close();
			db = void 0;
		}
	};
}
// src/host/lab/errors.ts
var LabError = class extends Error {
	code;
	constructor(code, message) {
		super(message);
		this.name = "LabError";
		this.code = code;
	}
};
function invalid(message) {
	throw new LabError("invalid", message);
}
function notFound(entity, id) {
	throw new LabError("not_found", `${entity} not found: ${id}`);
}
function badState(message) {
	throw new LabError("state", message);
}
function conflict$1(message) {
	throw new LabError("conflict", message);
}
var Params = class {
	raw;
	constructor(raw = {}) {
		this.raw = raw;
	}
	has(key) {
		const v = this.raw[key];
		return v !== void 0 && v !== null && v !== "";
	}
	str(key) {
		const v = this.raw[key];
		if (v === void 0 || v === null || v === "") return void 0;
		if (typeof v === "string") return v.trim();
		if (typeof v === "number" || typeof v === "boolean") return String(v);
		return invalid(`parameter "${key}" must be a string`);
	}
	req(key) {
		const v = this.str(key);
		if (v === void 0) return invalid(`missing required parameter "${key}"`);
		return v;
	}
	num(key) {
		const v = this.raw[key];
		if (v === void 0 || v === null || v === "") return void 0;
		const n = typeof v === "number" ? v : Number(v);
		if (!Number.isFinite(n)) return invalid(`parameter "${key}" must be a number`);
		return n;
	}
	reqNum(key) {
		const v = this.num(key);
		if (v === void 0) return invalid(`missing required parameter "${key}"`);
		return v;
	}
	bool(key) {
		const v = this.raw[key];
		if (typeof v === "boolean") return v;
		if (typeof v === "string") return [
			"true",
			"1",
			"yes",
			"y"
		].includes(v.toLowerCase());
		return false;
	}
	list(key) {
		const v = this.raw[key];
		if (v === void 0 || v === null || v === "") return [];
		if (Array.isArray(v)) return v.map((x) => String(x).trim()).filter(Boolean);
		return String(v).split(",").map((x) => x.trim()).filter(Boolean);
	}
	obj(key) {
		const v = this.raw[key];
		if (v === void 0 || v === null || v === "") return {};
		if (typeof v === "string") {
			try {
				const parsed = JSON.parse(v);
				if (typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)) return parsed;
			} catch {
				return invalid(`parameter "${key}" must be a JSON object`);
			}
			return invalid(`parameter "${key}" must be a JSON object`);
		}
		if (typeof v === "object" && !Array.isArray(v)) return v;
		return invalid(`parameter "${key}" must be an object`);
	}
	oneOf(key, allowed) {
		const v = this.str(key);
		if (v === void 0) return void 0;
		if (!allowed.includes(v)) return invalid(`parameter "${key}" must be one of: ${allowed.join(", ")}`);
		return v;
	}
	reqDate(key) {
		const v = this.isoDate(key);
		if (v === void 0) return invalid(`missing required parameter "${key}"`);
		return v;
	}
	isoDate(key) {
		const v = this.str(key);
		if (v === void 0) return void 0;
		const t = Date.parse(v);
		if (Number.isNaN(t)) return invalid(`parameter "${key}" must be an ISO date or datetime`);
		return v;
	}
};
const COLLECTIONS = [
	"samples",
	"materials",
	"batches",
	"stock-tx",
	"approvals",
	"equipment",
	"maintenance",
	"usage",
	"reservations"
];
function migrateLab(db, source) {
	db.exec("CREATE TABLE IF NOT EXISTS lab_records(kind TEXT NOT NULL,id TEXT NOT NULL,body TEXT NOT NULL,PRIMARY KEY(kind,id))");
	if (db.prepare("SELECT 1 FROM lab_records WHERE kind='meta' AND id='v1'").get()) return;
	let current = "meta.json";
	db.exec("BEGIN IMMEDIATE");
	try {
		if (db.prepare("SELECT 1 FROM lab_records LIMIT 1").get()) throw Error("Missing Lab metadata");
		const insert = db.prepare("INSERT INTO lab_records(kind,id,body) VALUES(?,?,?)");
		const read = (file) => {
			current = file;
			const path = join(source, file);
			if (!lstatSync(path).isFile()) throw Error("Expected a regular file");
			return readFileSync(path, "utf8");
		};
		const metaFile = join(source, current);
		if (existsSync(join(source, ".lock"))) throw Error("Lab is busy. Close the old writer and retry.");
		const meta = existsSync(metaFile) ? JSON.parse(read(current)) : {
			schema: 1,
			createdAt: (/* @__PURE__ */ new Date()).toISOString(),
			counters: {}
		};
		if (meta?.schema !== 1 || !meta.counters || typeof meta.counters !== "object" || Array.isArray(meta.counters) || Object.values(meta.counters).some((n) => !Number.isSafeInteger(n) || Number(n) < 0)) throw Error("Invalid or unsupported Lab metadata");
		const advance = (id) => {
			const parts = /^([A-Z]+)-(\d+)$/.exec(id);
			if (parts) meta.counters[parts[1]] = Math.max(meta.counters[parts[1]] ?? 0, Number(parts[2]));
		};
		for (const kind of [
			...COLLECTIONS,
			"config",
			"events"
		]) {
			current = kind;
			const dir = join(source, kind);
			if (!existsSync(dir)) continue;
			if (!lstatSync(dir).isDirectory()) throw Error("Expected a directory");
			for (const name of readdirSync(dir).sort()) {
				const events = kind === "events";
				if (!name.endsWith(events ? ".jsonl" : ".json")) continue;
				if (!existsSync(metaFile)) throw Error("Missing meta.json");
				const input = read(join(kind, name));
				if (events) for (const line of input.split("\n")) {
					if (!line.trim()) continue;
					const e = JSON.parse(line);
					if (!e?.id || typeof e.id !== "string" || typeof e.ts !== "string") throw Error("Invalid event");
					insert.run(kind, e.id, line);
				}
				else {
					const item = JSON.parse(input);
					const id = name.slice(0, -5);
					if (!item || typeof item !== "object" || Array.isArray(item)) throw Error("Invalid record");
					if (kind === "config") {
						if (id === "storage-tree") for (const node of item.nodes) advance(node.id);
					} else {
						if (item.id !== id) throw Error("Record ID does not match filename");
						advance(id);
					}
					insert.run(kind, id, input);
				}
			}
		}
		if (existsSync(join(source, ".lock"))) throw Error("Legacy Lab writer active. Retry after closing it.");
		insert.run("meta", "v1", JSON.stringify(meta));
		db.exec("COMMIT");
	} catch (error) {
		db.exec("ROLLBACK");
		const reason = error instanceof SyntaxError ? "Invalid JSON" : error instanceof Error ? error.message : String(error);
		throw new LabError("io", `Lab import rolled back (${current}): ${reason}`);
	}
}
// src/host/lab/store.ts
function nowIso() {
	return (/* @__PURE__ */ new Date()).toISOString();
}
function stamp(operator, extra) {
	const ts = nowIso();
	return {
		...extra,
		createdAt: ts,
		updatedAt: ts,
		createdBy: operator
	};
}
function touch(rec) {
	rec.updatedAt = nowIso();
	return rec;
}
var LabStore = class {
	dir;
	open;
	source;
	ready = false;
	tail = Promise.resolve();
	listeners = /* @__PURE__ */ new Set();
	constructor(open, dir, source) {
		this.open = open;
		this.dir = dir;
		this.source = source;
	}
	init() {
		if (this.ready) return;
		migrateLab(this.open(), this.source);
		this.ready = true;
	}
	run(command) {
		const next = this.tail.then(command);
		this.tail = next.catch(() => {});
		return next;
	}
	async tx(command) {
		const db = this.open();
		db.exec("BEGIN IMMEDIATE");
		let result;
		try {
			result = await command();
			db.exec("COMMIT");
		} catch (error) {
			db.exec("ROLLBACK");
			throw error;
		}
		for (const fn of this.listeners) fn();
		return result;
	}
	read(kind, id) {
		const row = this.open().prepare("SELECT body FROM lab_records WHERE kind=? AND id=?").get(kind, id);
		return row ? JSON.parse(String(row.body)) : void 0;
	}
	write(kind, id, value) {
		this.open().prepare("INSERT INTO lab_records VALUES(?,?,?) ON CONFLICT(kind,id) DO UPDATE SET body=excluded.body").run(kind, id, JSON.stringify(value));
	}
	async get(kind, id) {
		return this.read(kind, id);
	}
	async list(kind) {
		return this.open().prepare("SELECT body FROM lab_records WHERE kind=? ORDER BY id").all(kind).map((row) => JSON.parse(String(row.body)));
	}
	async put(kind, record) {
		this.write(kind, record.id, record);
		return record;
	}
	async counters() {
		return this.read("meta", "v1").counters;
	}
	async newId(prefix, width) {
		const meta = this.read("meta", "v1");
		const next = (meta.counters[prefix] ?? 0) + 1;
		meta.counters[prefix] = next;
		this.write("meta", "v1", meta);
		return prefix + "-" + String(next).padStart(width, "0");
	}
	async getConfig(name, fallback) {
		return this.read("config", name) ?? fallback;
	}
	async setConfig(name, value) {
		this.write("config", name, value);
	}
	async appendEvent(input) {
		const event = {
			...input,
			id: "EV-" + randomUUID(),
			ts: input.ts ?? nowIso()
		};
		this.write("events", event.id, event);
		return event;
	}
	async queryEvents(q = {}) {
		return this.open().prepare("SELECT body FROM lab_records WHERE kind='events' ORDER BY json_extract(body,'$.ts') DESC,rowid DESC").all().map((row) => JSON.parse(String(row.body))).filter((ev) => (q.entity === void 0 || ev.entity === q.entity) && (q.entityId === void 0 || ev.entityId === q.entityId) && (q.action === void 0 || ev.action === q.action) && (q.operator === void 0 || ev.operator === q.operator) && (q.since === void 0 || ev.ts >= q.since) && (q.until === void 0 || ev.ts <= q.until)).slice(0, q.limit ?? 200);
	}
};
// src/host/lab/context.ts
function page(rows, limit, offset) {
	const start = offset ?? 0;
	return {
		items: rows.slice(start, start + (limit ?? 500)),
		total: rows.length
	};
}
function matchText(q, ...values) {
	if (q === void 0 || q === "") return true;
	const needle = q.toLowerCase();
	return values.some((v) => {
		if (v === void 0 || v === null) return false;
		return (typeof v === "object" ? JSON.stringify(v) : String(v)).toLowerCase().includes(needle);
	});
}
function sortByUpdated(rows) {
	return rows.sort((a, b) => a.updatedAt === b.updatedAt ? b.id.localeCompare(a.id) : b.updatedAt.localeCompare(a.updatedAt));
}
// src/host/lab/enums.ts
/** Status enums shared by the core and the browser client; must stay free of Node imports. */
const SAMPLE_STATUSES = [
	"registered",
	"in_stock",
	"dispensed",
	"in_transit",
	"returned",
	"discarded"
];
const EQUIPMENT_STATUSES = [
	"available",
	"in_use",
	"maintenance",
	"retired"
];
/** Icon keys a sample type may carry. The browser draws each from the vendored Lucide science set. */
const SAMPLE_TYPE_ICONS = [
	"vial",
	"droplet",
	"droplets",
	"microscope",
	"cell",
	"dna",
	"pipette",
	"molecule",
	"flask",
	"beaker",
	"rack",
	"syringe",
	"virus",
	"brain",
	"biohazard",
	"pill",
	"ring",
	"thermometer"
];
/** Type-key fragment to icon, so a category keeps its own glyph even when no icon was saved. */
const ICON_BY_KEYWORD = [
	["general", "vial"],
	["serum", "droplet"],
	["blood", "droplet"],
	["plasma", "droplets"],
	["tissue", "microscope"],
	["organ", "brain"],
	["cell", "cell"],
	["plasmid", "ring"],
	["dna", "dna"],
	["rna", "pipette"],
	["protein", "molecule"],
	["peptide", "molecule"],
	["antibody", "syringe"],
	["virus", "virus"],
	["reagent", "flask"],
	["chemical", "flask"]
];
/** Icon for a sample type that has none, or whose saved icon is no longer in the set. */
function defaultTypeIcon(key) {
	const k = key.toLowerCase();
	const hit = ICON_BY_KEYWORD.find(([word]) => k.includes(word));
	if (hit !== void 0) return hit[1];
	let h = 0;
	for (const ch of k) h = h * 31 + ch.charCodeAt(0) >>> 0;
	const pool = SAMPLE_TYPE_ICONS.filter((i) => i !== "vial");
	return pool[h % pool.length];
}
function isSampleTypeIcon(value) {
	return typeof value === "string" && SAMPLE_TYPE_ICONS.includes(value);
}
// src/host/lab/fields.ts
const text = (key, label) => ({
	key,
	label,
	type: "text"
});
const date = (key, label) => ({
	key,
	label,
	type: "date"
});
const num = (key, label, unit) => ({
	key,
	label,
	type: "number",
	...unit === void 0 ? {} : { unit }
});
const pick = (key, label, options) => ({
	key,
	label,
	type: "select",
	options
});
/** Ready-made sample types and fields; every field is optional so registering stays quick. */
const PRESET_CUSTOM_FIELDS = {
	sampleTypes: {
		general: {
			label: "通用",
			icon: "vial",
			fields: []
		},
		serum: {
			label: "血清",
			icon: "droplet",
			fields: [
				num("volume", "体积", "mL"),
				pick("hemolysis", "溶血情况", [
					"无",
					"轻度",
					"中度",
					"重度"
				]),
				date("collectedAt", "采集日期")
			]
		},
		plasma: {
			label: "血浆",
			icon: "droplets",
			fields: [
				num("volume", "体积", "mL"),
				pick("anticoagulant", "抗凝剂", [
					"EDTA",
					"肝素",
					"枸橼酸钠"
				]),
				date("collectedAt", "采集日期")
			]
		},
		tissue: {
			label: "组织",
			icon: "microscope",
			fields: [
				text("species", "物种"),
				text("organ", "器官"),
				pick("preservation", "保存方式", [
					"液氮",
					"-80℃",
					"福尔马林",
					"RNAlater"
				]),
				date("collectedAt", "采集日期")
			]
		},
		cell: {
			label: "细胞",
			icon: "cell",
			fields: [
				text("cellLine", "细胞系"),
				num("passage", "代次"),
				num("cellCount", "细胞数", "万"),
				text("medium", "培养基")
			]
		},
		dna: {
			label: "DNA",
			icon: "dna",
			fields: [
				num("concentration", "浓度", "ng/µL"),
				num("volume", "体积", "µL"),
				num("purity", "纯度 A260/280")
			]
		},
		rna: {
			label: "RNA",
			icon: "pipette",
			fields: [
				num("concentration", "浓度", "ng/µL"),
				num("volume", "体积", "µL"),
				num("rin", "RIN")
			]
		},
		protein: {
			label: "蛋白",
			icon: "molecule",
			fields: [
				num("concentration", "浓度", "mg/mL"),
				num("volume", "体积", "µL"),
				text("buffer", "缓冲液")
			]
		}
	},
	material: [
		text("casNo", "CAS 号"),
		pick("hazardClass", "危险类别", [
			"无",
			"易燃",
			"腐蚀",
			"有毒",
			"氧化",
			"易制毒"
		]),
		pick("storageCondition", "储存条件", [
			"常温",
			"2-8℃",
			"-20℃",
			"-80℃",
			"避光"
		])
	],
	batch: [num("purity", "纯度", "%"), text("coaNo", "质检单号")],
	document: [text("usage", "用途")],
	equipment: [
		text("assetNo", "资产编号"),
		date("calibrationDue", "校准到期"),
		num("calibrationCycle", "校准周期", "月")
	]
};
const DEFAULT_CUSTOM_FIELDS = PRESET_CUSTOM_FIELDS;
/** Add the preset types and fields missing from `current`. Existing fields and a valid icon are kept.
*  An icon that is not in the current set is replaced, so names from an older icon set do not all collapse into one glyph. */
function mergePresets(current) {
	const missing = (have, want) => [...have, ...want.filter((w) => !have.some((h) => h.key === w.key))];
	const sampleTypes = { ...current.sampleTypes };
	for (const [key, preset] of Object.entries(PRESET_CUSTOM_FIELDS.sampleTypes)) {
		const have = sampleTypes[key];
		const icon = isSampleTypeIcon(have?.icon) ? have.icon : preset.icon ?? defaultTypeIcon(key);
		sampleTypes[key] = have === void 0 ? preset : {
			...have,
			icon,
			fields: missing(have.fields, preset.fields)
		};
	}
	return {
		sampleTypes,
		material: missing(current.material, PRESET_CUSTOM_FIELDS.material),
		batch: missing(current.batch, PRESET_CUSTOM_FIELDS.batch),
		document: missing(current.document, PRESET_CUSTOM_FIELDS.document),
		equipment: missing(current.equipment, PRESET_CUSTOM_FIELDS.equipment)
	};
}
const FIELD_TYPES = [
	"text",
	"number",
	"date",
	"select",
	"bool"
];
const KEY_RE = /^[A-Za-z][A-Za-z0-9_]*$/;
function validateFieldDefs(defs, where) {
	if (!Array.isArray(defs)) return invalid(`${where}: fields must be an array`);
	const seen = /* @__PURE__ */ new Set();
	return defs.map((raw, i) => {
		if (typeof raw !== "object" || raw === null) return invalid(`${where}[${String(i)}]: field must be an object`);
		const d = raw;
		const key = typeof d.key === "string" ? d.key : "";
		if (!KEY_RE.test(key)) return invalid(`${where}[${String(i)}]: invalid field key "${key}"`);
		if (seen.has(key)) return invalid(`${where}: duplicate field key "${key}"`);
		seen.add(key);
		const type = d.type;
		if (!FIELD_TYPES.includes(type)) return invalid(`${where}.${key}: type must be one of ${FIELD_TYPES.join(", ")}`);
		const options = Array.isArray(d.options) ? d.options.map(String) : void 0;
		if (type === "select" && (options === void 0 || options.length === 0)) return invalid(`${where}.${key}: select needs options`);
		return {
			key,
			label: typeof d.label === "string" && d.label !== "" ? d.label : key,
			type,
			...d.required === true ? { required: true } : {},
			...options !== void 0 ? { options } : {},
			...typeof d.unit === "string" && d.unit !== "" ? { unit: d.unit } : {}
		};
	});
}
function validateCustomFieldsConfig(raw) {
	if (typeof raw !== "object" || raw === null) return invalid("custom-fields config must be an object");
	const c = raw;
	const typesRaw = c.sampleTypes ?? DEFAULT_CUSTOM_FIELDS.sampleTypes;
	if (typeof typesRaw !== "object" || typesRaw === null || Array.isArray(typesRaw)) return invalid("sampleTypes must be an object");
	const sampleTypes = {};
	for (const [key, value] of Object.entries(typesRaw)) {
		if (!KEY_RE.test(key)) return invalid(`invalid sample type key "${key}"`);
		const v = value ?? {};
		const icon = isSampleTypeIcon(v.icon) ? v.icon : defaultTypeIcon(key);
		sampleTypes[key] = {
			label: typeof v.label === "string" && v.label !== "" ? v.label : key,
			icon,
			fields: validateFieldDefs(v.fields ?? [], `sampleTypes.${key}`)
		};
	}
	if (Object.keys(sampleTypes).length === 0) sampleTypes.general = {
		label: "通用",
		icon: "vial",
		fields: []
	};
	return {
		sampleTypes,
		material: validateFieldDefs(c.material ?? [], "material"),
		batch: validateFieldDefs(c.batch ?? [], "batch"),
		document: validateFieldDefs(c.document ?? [], "document"),
		equipment: validateFieldDefs(c.equipment ?? [], "equipment")
	};
}
async function loadCustomFields(store) {
	return validateCustomFieldsConfig(await store.getConfig("custom-fields", DEFAULT_CUSTOM_FIELDS));
}
function coerceFields(defs, input, existing = {}) {
	const out = { ...existing };
	const known = new Set(defs.map((d) => d.key));
	for (const key of Object.keys(input)) if (!known.has(key)) return invalid(`unknown custom field "${key}"`);
	for (const d of defs) {
		if (!(d.key in input)) continue;
		const v = input[d.key];
		if (v === null || v === "" || v === void 0) {
			delete out[d.key];
			continue;
		}
		switch (d.type) {
			case "text":
				out[d.key] = String(v);
				break;
			case "number": {
				const n = typeof v === "number" ? v : Number(v);
				if (!Number.isFinite(n)) return invalid(`field "${d.key}" must be a number`);
				out[d.key] = n;
				break;
			}
			case "date": {
				const s = String(v);
				if (Number.isNaN(Date.parse(s))) return invalid(`field "${d.key}" must be a date`);
				out[d.key] = s;
				break;
			}
			case "select": {
				const s = String(v);
				if (!(d.options ?? []).includes(s)) return invalid(`field "${d.key}" must be one of: ${(d.options ?? []).join(", ")}`);
				out[d.key] = s;
				break;
			}
			case "bool": out[d.key] = v === true || v === "true" || v === "1" || v === 1;
		}
	}
	for (const d of defs) if (d.required === true && out[d.key] === void 0) return invalid(`field "${d.key}" is required`);
	return out;
}
// src/host/lab/storage-tree.ts
const STORAGE_KINDS = [
	"fridge",
	"cabinet",
	"shelf",
	"position"
];
async function loadNodes(store) {
	return (await store.getConfig("storage-tree", { nodes: [] })).nodes;
}
async function saveNodes(store, nodes) {
	await store.setConfig("storage-tree", {
		nodes,
		updatedAt: nowIso()
	});
}
function nodeById(nodes, id) {
	const n = nodes.find((x) => x.id === id);
	if (n === void 0) return notFound("storage node", id);
	return n;
}
function pathOf(nodes, id) {
	const names = [];
	let cur = nodes.find((x) => x.id === id);
	const guard = /* @__PURE__ */ new Set();
	while (cur !== void 0 && !guard.has(cur.id)) {
		guard.add(cur.id);
		names.unshift(cur.name);
		const pid = cur.parentId;
		cur = pid === null ? void 0 : nodes.find((x) => x.id === pid);
	}
	return names.join(" / ");
}
function subtreeIds(nodes, id) {
	const out = /* @__PURE__ */ new Set([id]);
	let grew = true;
	while (grew) {
		grew = false;
		for (const n of nodes) if (n.parentId !== null && out.has(n.parentId) && !out.has(n.id)) {
			out.add(n.id);
			grew = true;
		}
	}
	return out;
}
function occupancyMap(samples, batches, exceptId) {
	const counts = /* @__PURE__ */ new Map();
	for (const row of [...samples, ...batches]) {
		if (row.id === exceptId || !row.locationId) continue;
		if ("lotNo" in row ? row.status !== "active" : row.status === "discarded") continue;
		counts.set(row.locationId, (counts.get(row.locationId) ?? 0) + 1);
	}
	return counts;
}
async function storageOccupancy(store, exceptId) {
	const [samples, batches] = await Promise.all([store.list("samples"), store.list("batches")]);
	return occupancyMap(samples, batches, exceptId);
}
function capacityOf(node) {
	return node.capacity ?? 1;
}
function requirePosition(nodes, locationId) {
	const node = nodeById(nodes, locationId);
	if (node.kind !== "position") return badState(`location must be a position (4th level), got ${node.kind}: ${pathOf(nodes, locationId)}`);
	return node;
}
function assertPositionFree(nodes, locationId, occupiedByOthers) {
	const node = requirePosition(nodes, locationId);
	if (occupiedByOthers >= capacityOf(node)) return conflict$1(`position is full: ${pathOf(nodes, locationId)}`);
	return node;
}
async function addNode(ctx, input) {
	return ctx.store.tx(async () => {
		const nodes = await loadNodes(ctx.store);
		const name = input.name.trim();
		if (name === "") return invalid("name is required");
		let kind = "fridge";
		if (input.parentId !== void 0) {
			const parent = nodeById(nodes, input.parentId);
			const idx = STORAGE_KINDS.indexOf(parent.kind);
			if (idx >= STORAGE_KINDS.length - 1) return badState("a position cannot have children");
			kind = STORAGE_KINDS[idx + 1];
		}
		const parentId = input.parentId ?? null;
		if (nodes.some((n) => n.parentId === parentId && n.name === name)) return conflict$1(`duplicate name under the same parent: ${name}`);
		if (input.capacity !== void 0 && (!Number.isInteger(input.capacity) || input.capacity < 1)) return invalid("capacity must be a positive integer");
		if (input.capacity !== void 0 && kind !== "position") return invalid("capacity applies to positions only");
		const id = await ctx.store.newId("ST", 4);
		const node = {
			id,
			parentId,
			kind,
			name,
			...input.capacity !== void 0 ? { capacity: input.capacity } : {},
			...input.note !== void 0 ? { note: input.note } : {}
		};
		await saveNodes(ctx.store, [...nodes, node]);
		await ctx.store.appendEvent({
			entity: "storage",
			entityId: id,
			action: "add",
			operator: ctx.operator,
			toLocation: pathOf([...nodes, node], id)
		});
		return node;
	});
}
async function addPositions(ctx, parentId, names, capacity) {
	const out = [];
	for (const name of names) out.push(await addNode(ctx, {
		parentId,
		name,
		capacity
	}));
	return out;
}
async function updateNode(ctx, id, patch, occupiedOf) {
	return ctx.store.tx(async () => {
		const nodes = await loadNodes(ctx.store);
		const node = nodeById(nodes, id);
		if (patch.name !== void 0) {
			const name = patch.name.trim();
			if (name === "") return invalid("name is required");
			if (nodes.some((n) => n.id !== id && n.parentId === node.parentId && n.name === name)) return conflict$1(`duplicate name under the same parent: ${name}`);
			node.name = name;
			const affected = subtreeIds(nodes, id);
			for (const kind of [
				"samples",
				"materials",
				"batches"
			]) for (const row of await ctx.store.list(kind)) {
				if (!row.locationId || !affected.has(row.locationId)) continue;
				const path = pathOf(nodes, row.locationId);
				if (kind === "samples") Object.assign(row, { locationPath: path });
				else Object.assign(row, { locationText: path });
				await ctx.store.put(kind, row);
			}
		}
		if (patch.capacity !== void 0) {
			if (node.kind !== "position") return invalid("capacity applies to positions only");
			if (!Number.isInteger(patch.capacity) || patch.capacity < 1) return invalid("capacity must be a positive integer");
			if (occupiedOf(id) > patch.capacity) return conflict$1("capacity is below current occupancy");
			node.capacity = patch.capacity;
		}
		if (patch.note !== void 0) node.note = patch.note;
		await saveNodes(ctx.store, nodes);
		await ctx.store.appendEvent({
			entity: "storage",
			entityId: id,
			action: "update",
			operator: ctx.operator,
			toLocation: pathOf(nodes, id)
		});
		return node;
	});
}
async function removeNode(ctx, id, occupiedOf) {
	await ctx.store.tx(async () => {
		const nodes = await loadNodes(ctx.store);
		const node = nodeById(nodes, id);
		if (nodes.some((n) => n.parentId === id)) return conflict$1("node still has children");
		if (occupiedOf(id) > 0) return conflict$1("node still holds samples or stock");
		if ((await ctx.store.list("materials")).some((m) => m.locationId === id)) return conflict$1("该位置仍是物料默认存放位置，请先修改物料 / Position used as material default");
		await saveNodes(ctx.store, nodes.filter((n) => n.id !== id));
		await ctx.store.appendEvent({
			entity: "storage",
			entityId: id,
			action: "remove",
			operator: ctx.operator,
			fromLocation: pathOf(nodes, node.id)
		});
	});
}
function buildTree(nodes, counts) {
	const build = (parentId) => nodes.filter((n) => n.parentId === parentId).map((n) => {
		const children = build(n.id);
		const own = counts.get(n.id) ?? 0;
		return {
			...n,
			path: pathOf(nodes, n.id),
			children,
			occupied: own + children.reduce((s, c) => s + c.occupied, 0),
			capacityTotal: n.kind === "position" ? capacityOf(n) : children.reduce((s, c) => s + c.capacityTotal, 0)
		};
	});
	return build(null);
}
// src/host/lab/materials.ts
const EPS$1 = 1e-9;
function round(n) {
	return Math.round(n * 1e9) / 1e9;
}
function toBase(m, qty, unit) {
	if (!(qty > 0) && qty !== 0) return invalid("quantity must be a number");
	if (unit === void 0 || unit === m.baseUnit) return qty;
	const u = m.units.find((x) => x.name === unit);
	if (u === void 0) return invalid(`unit "${unit}" is not defined for ${m.code}; known: ${[m.baseUnit, ...m.units.map((x) => x.name)].join(", ")}`);
	return round(qty * u.factor);
}
async function getMaterial(ctx, idOrCode) {
	const direct = await ctx.store.get("materials", idOrCode);
	if (direct !== void 0) return direct;
	const hit = (await ctx.store.list("materials")).find((m) => m.code === idOrCode);
	if (hit === void 0) return notFound("material", idOrCode);
	return hit;
}
async function getBatch(ctx, idOrBarcode) {
	const direct = await ctx.store.get("batches", idOrBarcode);
	if (direct !== void 0) return direct;
	const hit = (await ctx.store.list("batches")).find((b) => b.barcode === idOrBarcode);
	if (hit === void 0) return notFound("batch", idOrBarcode);
	return hit;
}
function parseUnits(raw, baseUnit) {
	if (raw === void 0) return [];
	if (!Array.isArray(raw)) return invalid("units must be an array of {name, factor}");
	const names = /* @__PURE__ */ new Set([baseUnit]);
	return raw.map((item) => {
		const u = item;
		const name = typeof u.name === "string" ? u.name.trim() : "";
		const factor = Number(u.factor);
		if (name === "" || !(factor > 0)) return invalid("each unit needs a name and a positive factor (base units per 1 unit)");
		if (names.has(name)) return invalid(`duplicate unit "${name}"`);
		names.add(name);
		return {
			name,
			factor
		};
	});
}
async function setLocation(ctx, row, input) {
	const { locationId, location } = input;
	if (locationId === void 0 && location === void 0) return;
	if (locationId) {
		const nodes = await loadNodes(ctx.store);
		requirePosition(nodes, locationId);
		row.locationId = locationId;
		row.locationText = pathOf(nodes, locationId);
	} else {
		delete row.locationId;
		if (location) row.locationText = location;
		else delete row.locationText;
	}
}
async function checkBatchSpace(ctx, batch) {
	if (!batch.locationId || batch.status !== "active") return;
	const occupied = await storageOccupancy(ctx.store, batch.id);
	assertPositionFree(await loadNodes(ctx.store), batch.locationId, occupied.get(batch.locationId) ?? 0);
}
async function createMaterial(ctx, input) {
	return ctx.store.tx(async () => {
		if (input.code.trim() === "" || input.name.trim() === "" || input.baseUnit.trim() === "") return invalid("code, name and baseUnit are required");
		if ((await ctx.store.list("materials")).some((m) => m.code === input.code.trim())) return conflict$1(`material code already exists: ${input.code}`);
		const cfg = await loadCustomFields(ctx.store);
		const id = await ctx.store.newId("MAT", 4);
		const m = stamp(ctx.operator, {
			id,
			code: input.code.trim(),
			name: input.name.trim(),
			baseUnit: input.baseUnit.trim(),
			units: parseUnits(input.units, input.baseUnit.trim()),
			critical: input.critical === true,
			minStock: input.minStock ?? 0,
			status: "active",
			fields: coerceFields(cfg.material, input.fields ?? {}),
			...input.category !== void 0 ? { category: input.category } : {},
			...input.shelfLifeDays !== void 0 ? { shelfLifeDays: input.shelfLifeDays } : {},
			...input.supplier !== void 0 ? { supplier: input.supplier } : {},
			...input.note !== void 0 ? { note: input.note } : {}
		});
		await setLocation(ctx, m, input);
		await ctx.store.put("materials", m);
		await ctx.store.appendEvent({
			entity: "material",
			entityId: id,
			action: "create",
			operator: ctx.operator,
			data: { code: m.code }
		});
		return m;
	});
}
async function updateMaterial(ctx, idOrCode, patch) {
	return ctx.store.tx(async () => {
		const m = await getMaterial(ctx, idOrCode);
		if (patch.name !== void 0) m.name = patch.name;
		if (patch.category !== void 0) m.category = patch.category;
		if (patch.units !== void 0) m.units = parseUnits(patch.units, m.baseUnit);
		if (patch.critical !== void 0) m.critical = patch.critical;
		if (patch.minStock !== void 0) m.minStock = patch.minStock;
		if (patch.shelfLifeDays !== void 0) m.shelfLifeDays = patch.shelfLifeDays;
		if (patch.supplier !== void 0) m.supplier = patch.supplier;
		await setLocation(ctx, m, patch);
		if (patch.note !== void 0) m.note = patch.note;
		if (patch.status !== void 0) m.status = patch.status;
		if (patch.fields !== void 0) m.fields = coerceFields((await loadCustomFields(ctx.store)).material, patch.fields, m.fields);
		await ctx.store.put("materials", touch(m));
		await ctx.store.appendEvent({
			entity: "material",
			entityId: m.id,
			action: "update",
			operator: ctx.operator
		});
		return m;
	});
}
async function listMaterials(ctx, f) {
	const [mats, batches] = await Promise.all([ctx.store.list("materials"), ctx.store.list("batches")]);
	return page(sortByUpdated(mats.map((m) => {
		const live = batches.filter((b) => b.materialId === m.id && b.status === "active");
		const stock = round(live.reduce((s, b) => s + b.qty, 0));
		const exp = live.map((b) => b.expiry).filter((x) => x !== void 0).sort()[0];
		return {
			...m,
			stock,
			batchCount: live.length,
			locations: [...new Set(live.flatMap((b) => b.locationText ? [b.locationText] : []))],
			...exp !== void 0 ? { nextExpiry: exp } : {},
			low: m.minStock > 0 && stock < m.minStock
		};
	}).filter((r) => (f.category === void 0 || r.category === f.category) && (f.critical === void 0 || r.critical === f.critical) && (f.status === void 0 || r.status === f.status) && (f.lowOnly !== true || r.low) && matchText(f.q, r.id, r.code, r.name, r.category, r.supplier, r.locationText, r.locations, r.fields))), f.limit, f.offset);
}
async function listBatches(ctx, f) {
	const matId = f.material === void 0 ? void 0 : (await getMaterial(ctx, f.material)).id;
	const horizon = f.expiringDays === void 0 ? void 0 : new Date(Date.now() + f.expiringDays * 864e5).toISOString().slice(0, 10);
	return page(sortByUpdated((await ctx.store.list("batches")).filter((b) => (matId === void 0 || b.materialId === matId) && (f.status === void 0 || b.status === f.status) && (horizon === void 0 || b.expiry !== void 0 && b.expiry.slice(0, 10) <= horizon) && matchText(f.q, b.id, b.barcode, b.lotNo, b.supplier, b.locationText, b.fields))), f.limit, f.offset);
}
async function writeTx(ctx, batch, m, type, qtyBase, unit, inputQty, extra) {
	const cfg = await loadCustomFields(ctx.store);
	const wasActive = batch.status === "active";
	batch.qty = round(batch.qty + qtyBase);
	if (batch.qty < -1e-9) return badState(`insufficient stock in ${batch.id}`);
	if (batch.qty <= EPS$1) {
		batch.qty = 0;
		batch.status = type === "scrap" ? "scrapped" : "depleted";
	} else if (batch.status !== "active") batch.status = "active";
	if (!wasActive || type === "receive") await checkBatchSpace(ctx, batch);
	const id = await ctx.store.newId("TX", 6);
	const tx = stamp(ctx.operator, {
		id,
		batchId: batch.id,
		materialId: m.id,
		type,
		qty: qtyBase,
		unit,
		inputQty,
		balanceAfter: batch.qty,
		fields: coerceFields(cfg.document, extra.fields ?? {}),
		...extra.projectId !== void 0 ? { projectId: extra.projectId } : {},
		...extra.ref !== void 0 ? { ref: extra.ref } : {},
		...extra.note !== void 0 ? { note: extra.note } : {},
		...extra.approvalId !== void 0 ? { approvalId: extra.approvalId } : {}
	});
	await ctx.store.put("stock-tx", tx);
	await ctx.store.put("batches", touch(batch));
	await ctx.store.appendEvent({
		entity: "batch",
		entityId: batch.id,
		action: type,
		operator: ctx.operator,
		note: extra.note,
		data: {
			txId: id,
			qty: qtyBase,
			unit: m.baseUnit,
			balanceAfter: batch.qty,
			projectId: extra.projectId
		}
	});
	return tx;
}
async function receive(ctx, input) {
	return ctx.store.tx(async () => {
		const m = await getMaterial(ctx, input.material);
		if (m.status !== "active") return badState(`material ${m.code} is inactive`);
		if (!(input.qty > 0)) return invalid("qty must be greater than 0");
		if (input.lotNo.trim() === "") return invalid("lotNo is required");
		const base = toBase(m, input.qty, input.unit);
		const batches = await ctx.store.list("batches");
		let batch = batches.find((b) => b.materialId === m.id && b.lotNo === input.lotNo.trim());
		const created = batch === void 0;
		if (batch === void 0) {
			const cfg = await loadCustomFields(ctx.store);
			const id = await ctx.store.newId("BAT", 6);
			const barcode = input.barcode ?? id;
			if (batches.some((b) => b.barcode === barcode || b.id === barcode)) return conflict$1(`barcode already in use: ${barcode}`);
			let expiry = input.expiry;
			if (expiry === void 0 && input.mfgDate !== void 0 && m.shelfLifeDays !== void 0) expiry = new Date(Date.parse(input.mfgDate) + m.shelfLifeDays * 864e5).toISOString().slice(0, 10);
			batch = stamp(ctx.operator, {
				id,
				barcode,
				materialId: m.id,
				lotNo: input.lotNo.trim(),
				qty: 0,
				initialQty: 0,
				status: "active",
				fields: coerceFields(cfg.batch, input.fields ?? {}),
				...input.supplier !== void 0 ? { supplier: input.supplier } : m.supplier !== void 0 ? { supplier: m.supplier } : {},
				...input.mfgDate !== void 0 ? { mfgDate: input.mfgDate } : {},
				...expiry !== void 0 ? { expiry } : {},
				...m.locationId ? { locationId: m.locationId } : {},
				...m.locationText ? { locationText: m.locationText } : {}
			});
		} else {
			if (input.fields !== void 0) batch.fields = coerceFields((await loadCustomFields(ctx.store)).batch, input.fields, batch.fields);
			if (input.expiry !== void 0) batch.expiry = input.expiry;
		}
		await setLocation(ctx, batch, input);
		batch.initialQty = round(batch.initialQty + base);
		const tx = await writeTx(ctx, batch, m, "receive", base, input.unit ?? m.baseUnit, input.qty, {
			projectId: input.project,
			ref: input.ref,
			note: input.note,
			fields: input.docFields
		});
		return {
			batch,
			tx,
			created
		};
	});
}
async function updateBatch(ctx, idOrBarcode, patch) {
	return ctx.store.tx(async () => {
		const b = await getBatch(ctx, idOrBarcode);
		if (patch.expiry !== void 0) b.expiry = patch.expiry;
		await setLocation(ctx, b, patch);
		await checkBatchSpace(ctx, b);
		if (patch.supplier !== void 0) b.supplier = patch.supplier;
		if (patch.fields !== void 0) b.fields = coerceFields((await loadCustomFields(ctx.store)).batch, patch.fields, b.fields);
		await ctx.store.put("batches", touch(b));
		await ctx.store.appendEvent({
			entity: "batch",
			entityId: b.id,
			action: "update",
			operator: ctx.operator
		});
		return b;
	});
}
function isExpired(b) {
	return b.expiry !== void 0 && b.expiry.slice(0, 10) < (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
}
async function pickBatch(ctx, input, m, baseQty) {
	if (input.batch !== void 0) return getBatch(ctx, input.batch);
	const pick = (await ctx.store.list("batches")).filter((b) => b.materialId === m.id && b.status === "active" && b.qty + EPS$1 >= baseQty && (input.allowExpired === true || !isExpired(b))).sort((a, b) => (a.expiry ?? "9999").localeCompare(b.expiry ?? "9999") || a.id.localeCompare(b.id))[0];
	if (pick === void 0) return badState(`no single batch of ${m.code} has ${String(baseQty)} ${m.baseUnit} available; specify a batch or reduce the quantity`);
	return pick;
}
function assertIssuable(batch, m, baseQty, allowExpired) {
	if (batch.status !== "active") badState(`batch ${batch.id} is ${batch.status}`);
	if (!allowExpired && isExpired(batch)) badState(`batch ${batch.id} expired on ${batch.expiry ?? ""}`);
	if (batch.qty + EPS$1 < baseQty) badState(`insufficient stock in ${batch.id}: ${String(batch.qty)} ${m.baseUnit} available`);
}
async function issue(ctx, input) {
	return ctx.store.tx(async () => {
		if (input.batch === void 0 && input.material === void 0) return invalid("batch or material is required");
		if (!(input.qty > 0)) return invalid("qty must be greater than 0");
		const m = input.batch !== void 0 ? await ctx.store.get("materials", (await getBatch(ctx, input.batch)).materialId) : await getMaterial(ctx, input.material);
		if (m === void 0) return notFound("material", input.material ?? "");
		const base = toBase(m, input.qty, input.unit);
		const batch = await pickBatch(ctx, input, m, base);
		if (batch.materialId !== m.id) return invalid("batch does not belong to the material");
		assertIssuable(batch, m, base, input.allowExpired === true);
		if (m.critical) {
			const id = await ctx.store.newId("APR", 4);
			const approval = stamp(ctx.operator, {
				id,
				kind: "issue",
				status: "pending",
				materialId: m.id,
				batchId: batch.id,
				qty: base,
				unit: input.unit ?? m.baseUnit,
				inputQty: input.qty,
				fields: coerceFields((await loadCustomFields(ctx.store)).document, input.docFields ?? {}),
				...input.project !== void 0 ? { projectId: input.project } : {},
				...input.note !== void 0 ? { note: input.note } : {}
			});
			await ctx.store.put("approvals", approval);
			await ctx.store.appendEvent({
				entity: "approval",
				entityId: id,
				action: "request",
				operator: ctx.operator,
				toStatus: "pending",
				data: {
					batchId: batch.id,
					materialId: m.id,
					qty: base
				}
			});
			return {
				status: "pending_approval",
				approval
			};
		}
		return {
			status: "issued",
			batch,
			tx: await writeTx(ctx, batch, m, "issue", -base, input.unit ?? m.baseUnit, input.qty, {
				projectId: input.project,
				note: input.note,
				fields: input.docFields
			})
		};
	});
}
async function listApprovals(ctx, f) {
	return page(sortByUpdated((await ctx.store.list("approvals")).filter((a) => (f.status === void 0 || a.status === f.status) && (f.material === void 0 || a.materialId === f.material))), f.limit, void 0);
}
async function decideApproval(ctx, id, decision, reason) {
	return ctx.store.tx(async () => {
		const a = await ctx.store.get("approvals", id);
		if (a === void 0) return notFound("approval", id);
		if (a.status !== "pending") return badState(`approval ${id} is already ${a.status}`);
		if (decision === "rejected" && reason === void 0) return invalid("reason is required to reject");
		a.status = decision;
		a.decidedBy = ctx.operator;
		a.decidedAt = (/* @__PURE__ */ new Date()).toISOString();
		if (reason !== void 0) a.reason = reason;
		let tx;
		let batch;
		if (decision === "approved") {
			const m = await ctx.store.get("materials", a.materialId);
			batch = await ctx.store.get("batches", a.batchId);
			if (m === void 0 || batch === void 0) return notFound("batch", a.batchId);
			assertIssuable(batch, m, a.qty, false);
			tx = await writeTx(ctx, batch, m, "issue", -a.qty, a.unit, a.inputQty, {
				projectId: a.projectId,
				note: a.note,
				approvalId: a.id,
				fields: a.fields
			});
			a.txId = tx.id;
		}
		await ctx.store.put("approvals", touch(a));
		await ctx.store.appendEvent({
			entity: "approval",
			entityId: id,
			action: decision === "approved" ? "approve" : "reject",
			operator: ctx.operator,
			fromStatus: "pending",
			toStatus: decision,
			note: reason
		});
		return {
			approval: a,
			...tx !== void 0 ? { tx } : {},
			...batch !== void 0 ? { batch } : {}
		};
	});
}
async function returnStock(ctx, input) {
	return ctx.store.tx(async () => {
		const batch = await getBatch(ctx, input.batch);
		const m = await ctx.store.get("materials", batch.materialId);
		if (m === void 0) return notFound("material", batch.materialId);
		if (batch.status === "scrapped") return badState(`batch ${batch.id} is scrapped`);
		if (!(input.qty > 0)) return invalid("qty must be greater than 0");
		const base = toBase(m, input.qty, input.unit);
		const txs = (await ctx.store.list("stock-tx")).filter((t) => t.batchId === batch.id);
		const issued = txs.filter((t) => t.type === "issue").reduce((s, t) => s - t.qty, 0);
		const returned = txs.filter((t) => t.type === "return").reduce((s, t) => s + t.qty, 0);
		if (base > issued - returned + EPS$1) return badState(`cannot return more than was issued: ${String(round(issued - returned))} ${m.baseUnit} outstanding`);
		return {
			batch,
			tx: await writeTx(ctx, batch, m, "return", base, input.unit ?? m.baseUnit, input.qty, {
				projectId: input.project,
				note: input.note,
				fields: input.docFields
			})
		};
	});
}
async function stocktake(ctx, input) {
	return ctx.store.tx(async () => {
		const batch = await getBatch(ctx, input.batch);
		const m = await ctx.store.get("materials", batch.materialId);
		if (m === void 0) return notFound("material", batch.materialId);
		if (batch.status === "scrapped") return badState(`batch ${batch.id} is scrapped`);
		if (!(input.counted >= 0)) return invalid("counted must be 0 or greater");
		const diff = round(toBase(m, input.counted, input.unit) - batch.qty);
		return {
			batch,
			tx: await writeTx(ctx, batch, m, "stocktake", diff, input.unit ?? m.baseUnit, input.counted, { note: input.note }),
			diff
		};
	});
}
async function scrap(ctx, input) {
	return ctx.store.tx(async () => {
		if (input.reason.trim() === "") return invalid("reason is required");
		const batch = await getBatch(ctx, input.batch);
		const m = await ctx.store.get("materials", batch.materialId);
		if (m === void 0) return notFound("material", batch.materialId);
		if (batch.status === "scrapped") return badState(`batch ${batch.id} is already scrapped`);
		const base = input.qty === void 0 ? batch.qty : toBase(m, input.qty, input.unit);
		if (!(base > 0)) return badState("nothing to scrap");
		if (base > batch.qty + EPS$1) return badState(`cannot scrap more than on hand: ${String(batch.qty)} ${m.baseUnit}`);
		const tx = await writeTx(ctx, batch, m, "scrap", -base, m.baseUnit, base, { note: input.reason });
		if (batch.qty === 0) batch.status = "scrapped";
		await ctx.store.put("batches", batch);
		return {
			batch,
			tx
		};
	});
}
async function listTx(ctx, f) {
	const matId = f.material === void 0 ? void 0 : (await getMaterial(ctx, f.material)).id;
	const batchId = f.batch === void 0 ? void 0 : (await getBatch(ctx, f.batch)).id;
	return page(sortByUpdated((await ctx.store.list("stock-tx")).filter((t) => (matId === void 0 || t.materialId === matId) && (batchId === void 0 || t.batchId === batchId) && (f.type === void 0 || t.type === f.type) && (f.project === void 0 || t.projectId === f.project))), f.limit, void 0);
}
async function computeAlerts(ctx, expiringDays) {
	const cfg = await ctx.store.getConfig("alerts", { expiringDays: 30 });
	const days = expiringDays ?? cfg.expiringDays;
	const today = (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
	const horizon = new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
	const [mats, batches, approvals] = await Promise.all([
		ctx.store.list("materials"),
		ctx.store.list("batches"),
		ctx.store.list("approvals")
	]);
	const live = batches.filter((b) => b.status === "active");
	return {
		expiringDays: days,
		expired: live.filter((b) => b.expiry !== void 0 && b.expiry.slice(0, 10) < today),
		expiring: live.filter((b) => b.expiry !== void 0 && b.expiry.slice(0, 10) >= today && b.expiry.slice(0, 10) <= horizon),
		lowStock: mats.filter((m) => m.status === "active" && m.minStock > 0).map((m) => ({
			material: m,
			stock: round(live.filter((b) => b.materialId === m.id).reduce((s, b) => s + b.qty, 0))
		})).filter((x) => x.stock < x.material.minStock),
		pendingApprovals: approvals.filter((a) => a.status === "pending")
	};
}
// src/host/lab/doctor.ts
const EPS = 1e-6;
async function doctor(ctx, fix) {
	const issues = [];
	const add = (severity, check, entity, id, message, fixed = false) => {
		issues.push({
			severity,
			check,
			entity,
			id,
			message,
			...fixed ? { fixed } : {}
		});
	};
	const [samples, batches, txs, approvals, equipment, reservations, nodes, materials] = await Promise.all([
		ctx.store.list("samples"),
		ctx.store.list("batches"),
		ctx.store.list("stock-tx"),
		ctx.store.list("approvals"),
		ctx.store.list("equipment"),
		ctx.store.list("reservations"),
		loadNodes(ctx.store),
		ctx.store.list("materials")
	]);
	const sampleById = new Map(samples.map((s) => [s.id, s]));
	const nodeById = new Map(nodes.map((n) => [n.id, n]));
	const materialIds = new Set(materials.map((m) => m.id));
	for (const b of batches) {
		if (!materialIds.has(b.materialId)) add("error", "batch-material", "batch", b.id, `material ${b.materialId} missing`);
		const transactions = txs.filter((t) => t.batchId === b.id);
		if (!transactions.length || !transactions.every((t) => Number.isFinite(t.qty)) || !Number.isFinite(b.qty)) {
			add("error", "batch-ledger", "batch", b.id, "Missing or invalid stock ledger. No balance changes applied.");
			continue;
		}
		const sum = transactions.reduce((s, t) => s + t.qty, 0);
		if (Math.abs(sum - b.qty) > EPS) {
			const oldQty = b.qty;
			if (fix) {
				b.qty = Math.round(sum * 1e9) / 1e9;
				await ctx.store.put("batches", touch(b));
			}
			add("error", "batch-balance", "batch", b.id, `cached qty ${String(oldQty)} differs from transactions ${String(sum)}`, fix);
		}
		if (b.qty > EPS && b.status !== "active") add("warn", "batch-status", "batch", b.id, `has stock but status is ${b.status}`);
	}
	for (const t of txs) if (!batches.some((b) => b.id === t.batchId)) add("error", "tx-batch", "stock-tx", t.id, `batch ${t.batchId} missing`);
	for (const a of approvals) if (a.status === "pending" && !batches.some((b) => b.id === a.batchId)) add("error", "approval-batch", "approval", a.id, `batch ${a.batchId} missing`);
	for (const m of materials) if (m.locationId && nodeById.get(m.locationId)?.kind !== "position") add("error", "material-location", "material", m.id, "invalid default storage position");
	const occ = occupancyMap(samples, batches);
	for (const [loc, n] of occ) {
		const node = nodeById.get(loc);
		if (node === void 0) add("error", "sample-location", "storage", loc, "referenced storage position does not exist");
		else if (n > capacityOf(node)) add("error", "position-overflow", "storage", loc, `${String(n)} items exceed capacity ${String(capacityOf(node))}`);
	}
	for (const s of samples) {
		if (s.parentId !== void 0 && !sampleById.has(s.parentId)) add("error", "sample-parent", "sample", s.id, `parent ${s.parentId} missing`);
		if (s.status === "discarded" && s.locationId !== void 0) add("warn", "sample-status", "sample", s.id, "discarded sample still holds a location");
	}
	for (const eq of equipment) {
		if (eq.status === "in_use" && eq.currentUsageId === void 0) add("error", "equipment-usage", "equipment", eq.id, "in_use without currentUsageId");
		if (eq.status === "maintenance" && eq.currentMaintenanceId === void 0) add("error", "equipment-maintenance", "equipment", eq.id, "maintenance without currentMaintenanceId");
		const booked = reservations.filter((r) => r.equipmentId === eq.id && r.status === "booked").sort((a, b) => a.start.localeCompare(b.start));
		for (let i = 1; i < booked.length; i += 1) {
			const prev = booked[i - 1];
			const cur = booked[i];
			if (cur.start < prev.end) add("error", "reservation-overlap", "equipment", eq.id, `${prev.id} and ${cur.id} overlap`);
		}
	}
	const counts = {
		samples: samples.length,
		materials: materials.length,
		batches: batches.length,
		"stock-tx": txs.length,
		approvals: approvals.length,
		equipment: equipment.length,
		reservations: reservations.length,
		"storage-nodes": nodes.length
	};
	return {
		ok: issues.every((i) => i.severity !== "error" || i.fixed === true),
		issues,
		counts
	};
}
// src/host/lab/equipment.ts
async function getEquipment(ctx, idOrBarcode) {
	const direct = await ctx.store.get("equipment", idOrBarcode);
	if (direct !== void 0) return direct;
	const hit = (await ctx.store.list("equipment")).find((e) => e.barcode === idOrBarcode || e.serial === idOrBarcode);
	if (hit === void 0) return notFound("equipment", idOrBarcode);
	return hit;
}
async function registerEquipment(ctx, input) {
	return ctx.store.tx(async () => {
		if (input.name.trim() === "") return invalid("name is required");
		const all = await ctx.store.list("equipment");
		const id = await ctx.store.newId("EQP", 4);
		const barcode = input.barcode ?? id;
		if (all.some((e) => e.barcode === barcode || e.id === barcode)) return conflict$1(`barcode already in use: ${barcode}`);
		if (input.serial !== void 0 && all.some((e) => e.serial === input.serial)) return conflict$1(`serial already registered: ${input.serial}`);
		const eq = stamp(ctx.operator, {
			id,
			barcode,
			name: input.name.trim(),
			status: "available",
			fields: coerceFields((await loadCustomFields(ctx.store)).equipment, input.fields ?? {}),
			...input.model !== void 0 ? { model: input.model } : {},
			...input.serial !== void 0 ? { serial: input.serial } : {},
			...input.category !== void 0 ? { category: input.category } : {},
			...input.location !== void 0 ? { locationText: input.location } : {},
			...input.owner !== void 0 ? { owner: input.owner } : {},
			...input.note !== void 0 ? { note: input.note } : {}
		});
		await ctx.store.put("equipment", eq);
		await ctx.store.appendEvent({
			entity: "equipment",
			entityId: id,
			action: "register",
			operator: ctx.operator,
			toStatus: "available"
		});
		return eq;
	});
}
async function updateEquipment(ctx, idOrBarcode, patch) {
	return ctx.store.tx(async () => {
		const eq = await getEquipment(ctx, idOrBarcode);
		if (eq.status === "retired") return badState("retired equipment cannot be edited");
		if (patch.name !== void 0) eq.name = patch.name;
		if (patch.model !== void 0) eq.model = patch.model;
		if (patch.serial !== void 0) eq.serial = patch.serial;
		if (patch.category !== void 0) eq.category = patch.category;
		if (patch.location !== void 0) eq.locationText = patch.location;
		if (patch.owner !== void 0) eq.owner = patch.owner;
		if (patch.note !== void 0) eq.note = patch.note;
		if (patch.fields !== void 0) eq.fields = coerceFields((await loadCustomFields(ctx.store)).equipment, patch.fields, eq.fields);
		await ctx.store.put("equipment", touch(eq));
		await ctx.store.appendEvent({
			entity: "equipment",
			entityId: eq.id,
			action: "update",
			operator: ctx.operator,
			toStatus: eq.status
		});
		return eq;
	});
}
async function setStatus(ctx, eq, to, action, note, data) {
	const from = eq.status;
	eq.status = to;
	await ctx.store.put("equipment", touch(eq));
	await ctx.store.appendEvent({
		entity: "equipment",
		entityId: eq.id,
		action,
		operator: ctx.operator,
		fromStatus: from,
		toStatus: to,
		note,
		data
	});
}
async function startMaintenance(ctx, idOrBarcode, input) {
	return ctx.store.tx(async () => {
		const eq = await getEquipment(ctx, idOrBarcode);
		if (eq.status !== "available") return badState(`equipment ${eq.id} is ${eq.status}; maintenance needs "available"`);
		const id = await ctx.store.newId("MNT", 5);
		const m = stamp(ctx.operator, {
			id,
			equipmentId: eq.id,
			kind: input.kind,
			startedAt: nowIso(),
			...input.note !== void 0 ? { note: input.note } : {}
		});
		await ctx.store.put("maintenance", m);
		eq.currentMaintenanceId = id;
		await setStatus(ctx, eq, "maintenance", "maintain-start", input.note, {
			maintenanceId: id,
			kind: input.kind
		});
		return {
			equipment: eq,
			maintenance: m
		};
	});
}
async function endMaintenance(ctx, idOrBarcode, input) {
	return ctx.store.tx(async () => {
		const eq = await getEquipment(ctx, idOrBarcode);
		if (eq.status !== "maintenance" || eq.currentMaintenanceId === void 0) return badState(`equipment ${eq.id} is not under maintenance`);
		const m = await ctx.store.get("maintenance", eq.currentMaintenanceId);
		if (m === void 0) return notFound("maintenance", eq.currentMaintenanceId);
		m.endedAt = nowIso();
		if (input.result !== void 0) m.result = input.result;
		if (input.cost !== void 0) m.cost = input.cost;
		if (input.note !== void 0) m.note = [m.note, input.note].filter(Boolean).join("; ");
		await ctx.store.put("maintenance", touch(m));
		delete eq.currentMaintenanceId;
		await setStatus(ctx, eq, "available", "maintain-end", input.note, {
			maintenanceId: m.id,
			result: input.result
		});
		return {
			equipment: eq,
			maintenance: m
		};
	});
}
async function retireEquipment(ctx, idOrBarcode, reason) {
	return ctx.store.tx(async () => {
		const eq = await getEquipment(ctx, idOrBarcode);
		if (reason.trim() === "") return invalid("reason is required");
		if (eq.status === "retired") return badState(`equipment ${eq.id} is already retired`);
		if (eq.status === "in_use") return badState("end the current usage before retiring");
		if (eq.status === "maintenance") return badState("finish the current maintenance before retiring");
		const booked = (await ctx.store.list("reservations")).filter((r) => r.equipmentId === eq.id && r.status === "booked" && r.end > nowIso());
		for (const r of booked) {
			r.status = "cancelled";
			await ctx.store.put("reservations", touch(r));
		}
		eq.retiredAt = nowIso();
		eq.retireReason = reason;
		await setStatus(ctx, eq, "retired", "retire", reason, { cancelledReservations: booked.map((r) => r.id) });
		return eq;
	});
}
function overlaps(aStart, aEnd, bStart, bEnd) {
	return aStart < bEnd && bStart < aEnd;
}
async function startUse(ctx, idOrBarcode, input) {
	return ctx.store.tx(async () => {
		const eq = await getEquipment(ctx, idOrBarcode);
		if (eq.status !== "available") return badState(`equipment ${eq.id} is ${eq.status}`);
		const now = nowIso();
		const booked = (await ctx.store.list("reservations")).filter((r) => r.equipmentId === eq.id && r.status === "booked");
		let reservation;
		if (input.reservation !== void 0) {
			reservation = booked.find((r) => r.id === input.reservation);
			if (reservation === void 0) return notFound("reservation", input.reservation);
			if (reservation.user !== input.user && input.force !== true) return conflict$1(`reservation belongs to ${reservation.user}`);
		} else {
			const clash = booked.find((r) => r.user !== input.user && r.start <= now && now < r.end);
			if (clash !== void 0 && input.force !== true) return conflict$1(`reserved by ${clash.user} until ${clash.end} (${clash.id}); use force to override`);
			reservation = booked.find((r) => r.user === input.user && r.start <= now && now < r.end);
		}
		const id = await ctx.store.newId("USE", 6);
		const usage = stamp(ctx.operator, {
			id,
			equipmentId: eq.id,
			user: input.user,
			startedAt: now,
			sampleIds: input.sampleIds ?? [],
			...input.project !== void 0 ? { projectId: input.project } : {},
			...input.purpose !== void 0 ? { purpose: input.purpose } : {},
			...reservation !== void 0 ? { reservationId: reservation.id } : {},
			...input.note !== void 0 ? { note: input.note } : {}
		});
		await ctx.store.put("usage", usage);
		eq.currentUsageId = id;
		await setStatus(ctx, eq, "in_use", "use-start", input.purpose, {
			usageId: id,
			user: input.user,
			projectId: input.project
		});
		return {
			equipment: eq,
			usage
		};
	});
}
async function endUse(ctx, idOrBarcode, note) {
	return ctx.store.tx(async () => {
		const eq = await getEquipment(ctx, idOrBarcode);
		if (eq.status !== "in_use" || eq.currentUsageId === void 0) return badState(`equipment ${eq.id} is not in use`);
		const usage = await ctx.store.get("usage", eq.currentUsageId);
		if (usage === void 0) return notFound("usage", eq.currentUsageId);
		usage.endedAt = nowIso();
		if (note !== void 0) usage.note = [usage.note, note].filter(Boolean).join("; ");
		await ctx.store.put("usage", touch(usage));
		if (usage.reservationId !== void 0) {
			const r = await ctx.store.get("reservations", usage.reservationId);
			if (r !== void 0 && r.status === "booked") {
				r.status = "done";
				await ctx.store.put("reservations", touch(r));
			}
		}
		delete eq.currentUsageId;
		await setStatus(ctx, eq, "available", "use-end", note, {
			usageId: usage.id,
			user: usage.user
		});
		return {
			equipment: eq,
			usage
		};
	});
}
async function reserve(ctx, idOrBarcode, input) {
	return ctx.store.tx(async () => {
		const eq = await getEquipment(ctx, idOrBarcode);
		const start = new Date(input.start).toISOString();
		const end = new Date(input.end).toISOString();
		if (!(start < end)) return invalid("end must be after start");
		if (eq.status === "retired") return badState(`equipment ${eq.id} is retired`);
		if (eq.status === "maintenance" && start < nowIso()) return conflict$1("equipment is under maintenance now");
		const clashes = (await ctx.store.list("reservations")).filter((r) => r.equipmentId === eq.id && r.status === "booked" && overlaps(start, end, r.start, r.end));
		if (clashes.length > 0 && input.force !== true) return conflict$1(`time conflict with ${clashes.map((r) => `${r.id} (${r.user} ${r.start} - ${r.end})`).join(", ")}`);
		for (const c of clashes) {
			c.status = "cancelled";
			await ctx.store.put("reservations", touch(c));
			await ctx.store.appendEvent({
				entity: "reservation",
				entityId: c.id,
				action: "override-cancel",
				operator: ctx.operator,
				fromStatus: "booked",
				toStatus: "cancelled"
			});
		}
		const id = await ctx.store.newId("RSV", 6);
		const reservation = stamp(ctx.operator, {
			id,
			equipmentId: eq.id,
			user: input.user,
			start,
			end,
			status: "booked",
			...input.project !== void 0 ? { projectId: input.project } : {},
			...input.note !== void 0 ? { note: input.note } : {}
		});
		await ctx.store.put("reservations", reservation);
		await ctx.store.appendEvent({
			entity: "reservation",
			entityId: id,
			action: "reserve",
			operator: ctx.operator,
			toStatus: "booked",
			data: {
				equipmentId: eq.id,
				user: input.user,
				start,
				end
			}
		});
		return {
			reservation,
			overridden: clashes.map((c) => c.id)
		};
	});
}
async function cancelReservation(ctx, id) {
	return ctx.store.tx(async () => {
		const r = await ctx.store.get("reservations", id);
		if (r === void 0) return notFound("reservation", id);
		if (r.status !== "booked") return badState(`reservation ${id} is ${r.status}`);
		r.status = "cancelled";
		await ctx.store.put("reservations", touch(r));
		await ctx.store.appendEvent({
			entity: "reservation",
			entityId: id,
			action: "cancel",
			operator: ctx.operator,
			fromStatus: "booked",
			toStatus: "cancelled"
		});
		return r;
	});
}
async function listEquipment(ctx, f) {
	const [all, usage, resv] = await Promise.all([
		ctx.store.list("equipment"),
		ctx.store.list("usage"),
		ctx.store.list("reservations")
	]);
	const now = nowIso();
	return page(sortByUpdated(all.filter((e) => (f.status === void 0 || e.status === f.status) && (f.category === void 0 || e.category === f.category) && matchText(f.q, e.id, e.barcode, e.name, e.model, e.serial, e.category, e.owner, e.locationText, e.fields)).map((e) => {
		const u = e.currentUsageId === void 0 ? void 0 : usage.find((x) => x.id === e.currentUsageId);
		const next = resv.filter((r) => r.equipmentId === e.id && r.status === "booked" && r.end > now).sort((a, b) => a.start.localeCompare(b.start))[0];
		return {
			...e,
			...u !== void 0 ? {
				currentUser: u.user,
				...u.projectId !== void 0 ? { currentProject: u.projectId } : {}
			} : {},
			...next !== void 0 ? { nextReservation: next } : {}
		};
	})), f.limit, f.offset);
}
async function listUsage(ctx, f) {
	const eqId = f.equipment === void 0 ? void 0 : (await getEquipment(ctx, f.equipment)).id;
	return page((await ctx.store.list("usage")).filter((u) => (eqId === void 0 || u.equipmentId === eqId) && (f.user === void 0 || u.user === f.user) && (f.project === void 0 || u.projectId === f.project) && (f.openOnly !== true || u.endedAt === void 0)).sort((a, b) => b.startedAt.localeCompare(a.startedAt)), f.limit, void 0);
}
async function listReservations(ctx, f) {
	const eqId = f.equipment === void 0 ? void 0 : (await getEquipment(ctx, f.equipment)).id;
	return page((await ctx.store.list("reservations")).filter((r) => (eqId === void 0 || r.equipmentId === eqId) && (f.user === void 0 || r.user === f.user) && (f.status === void 0 || r.status === f.status) && (f.from === void 0 || r.end >= new Date(f.from).toISOString()) && (f.to === void 0 || r.start <= new Date(f.to).toISOString())).sort((a, b) => a.start.localeCompare(b.start)), f.limit, void 0);
}
async function listMaintenance(ctx, equipment) {
	const eqId = equipment === void 0 ? void 0 : (await getEquipment(ctx, equipment)).id;
	return (await ctx.store.list("maintenance")).filter((m) => eqId === void 0 || m.equipmentId === eqId).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
}
// src/host/lab/samples.ts
const ID_PREFIX = "SMP";
function filterFromParams(p) {
	return {
		status: p.oneOf("status", SAMPLE_STATUSES),
		type: p.str("type"),
		q: p.str("q"),
		location: p.str("location"),
		holder: p.str("holder"),
		project: p.str("project"),
		tag: p.str("tag"),
		parent: p.str("parent"),
		limit: p.num("limit"),
		offset: p.num("offset")
	};
}
async function getSample(ctx, idOrBarcode) {
	const direct = await ctx.store.get("samples", idOrBarcode);
	if (direct !== void 0) return direct;
	const hit = (await ctx.store.list("samples")).find((s) => s.barcode === idOrBarcode);
	if (hit === void 0) return notFound("sample", idOrBarcode);
	return hit;
}
async function listSamples(ctx, f) {
	const [all, nodes] = await Promise.all([ctx.store.list("samples"), loadNodes(ctx.store)]);
	const sub = f.location === void 0 ? void 0 : subtreeIds(nodes, f.location);
	return page(sortByUpdated(all.filter((s) => (f.status === void 0 || s.status === f.status) && (f.type === void 0 || s.type === f.type) && (f.holder === void 0 || s.holder === f.holder) && (f.project === void 0 || s.projectId === f.project) && (f.tag === void 0 || s.tags.includes(f.tag)) && (f.parent === void 0 || s.parentId === f.parent) && (sub === void 0 || s.locationId !== void 0 && sub.has(s.locationId)) && matchText(f.q, s.id, s.barcode, s.name, s.tags, s.fields, s.locationPath, s.holder, s.projectId, s.note))), f.limit, f.offset);
}
async function typeDef(ctx, type) {
	const cfg = await loadCustomFields(ctx.store);
	const def = cfg.sampleTypes[type];
	if (def === void 0) return invalid(`unknown sample type "${type}"; known: ${Object.keys(cfg.sampleTypes).join(", ")}`);
	return def;
}
async function placeIn(ctx, nodes, locationId, exceptId) {
	assertPositionFree(nodes, locationId, (await storageOccupancy(ctx.store, exceptId)).get(locationId) ?? 0);
	return {
		locationId,
		locationPath: pathOf(nodes, locationId)
	};
}
async function registerOne(ctx, input, all, nodes, defaultType) {
	const type = input.type ?? defaultType;
	const def = await typeDef(ctx, type);
	if (input.name.trim() === "") return invalid("name is required");
	const id = await ctx.store.newId(ID_PREFIX, 6);
	const barcode = input.barcode ?? id;
	if (all.some((s) => s.barcode === barcode || s.id === barcode)) return conflict$1(`barcode already in use: ${barcode}`);
	const place = input.location === void 0 ? void 0 : await placeIn(ctx, nodes, input.location, void 0);
	const sample = stamp(ctx.operator, {
		id,
		barcode,
		name: input.name.trim(),
		type,
		status: place === void 0 ? "registered" : "in_stock",
		fields: coerceFields(def.fields, input.fields ?? {}),
		tags: input.tags ?? [],
		...place ?? {},
		...input.project !== void 0 ? { projectId: input.project } : {},
		...input.quantity !== void 0 ? { quantity: input.quantity } : {},
		...input.unit !== void 0 ? { unit: input.unit } : {},
		...input.note !== void 0 ? { note: input.note } : {},
		...input.parentId !== void 0 ? { parentId: input.parentId } : {},
		...input.holder !== void 0 ? { holder: input.holder } : {}
	});
	await ctx.store.put("samples", sample);
	all.push(sample);
	await ctx.store.appendEvent({
		entity: "sample",
		entityId: id,
		action: input.parentId === void 0 ? "register" : "derive",
		operator: ctx.operator,
		toStatus: sample.status,
		toLocation: sample.locationPath,
		data: {
			barcode,
			type,
			...input.parentId !== void 0 ? { parentId: input.parentId } : {}
		}
	});
	return sample;
}
async function registerSamples(ctx, input, count = 1) {
	if (!Number.isInteger(count) || count < 1 || count > 500) return invalid("count must be an integer between 1 and 500");
	if (count > 1 && input.barcode !== void 0) return invalid("barcode cannot be combined with count > 1");
	if (count > 1 && input.location !== void 0) return invalid("location cannot be combined with count > 1; store samples individually");
	return ctx.store.tx(async () => {
		const [all, nodes, cfg] = await Promise.all([
			ctx.store.list("samples"),
			loadNodes(ctx.store),
			loadCustomFields(ctx.store)
		]);
		const defaultType = Object.keys(cfg.sampleTypes)[0];
		const out = [];
		for (let i = 0; i < count; i += 1) out.push(await registerOne(ctx, input, all, nodes, defaultType));
		return out;
	});
}
async function updateSample(ctx, idOrBarcode, patch) {
	return ctx.store.tx(async () => {
		const s = await getSample(ctx, idOrBarcode);
		if (s.status === "discarded") return badState("a discarded sample cannot be edited");
		if (patch.name !== void 0) {
			if (patch.name.trim() === "") return invalid("name is required");
			s.name = patch.name.trim();
		}
		if (patch.fields !== void 0) s.fields = coerceFields((await typeDef(ctx, s.type)).fields, patch.fields, s.fields);
		if (patch.tags !== void 0) s.tags = patch.tags;
		if (patch.note !== void 0) s.note = patch.note;
		if (patch.project !== void 0) s.projectId = patch.project;
		if (patch.quantity !== void 0) s.quantity = patch.quantity;
		if (patch.unit !== void 0) s.unit = patch.unit;
		await ctx.store.put("samples", touch(s));
		await ctx.store.appendEvent({
			entity: "sample",
			entityId: s.id,
			action: "update",
			operator: ctx.operator,
			toStatus: s.status,
			toLocation: s.locationPath
		});
		return s;
	});
}
const FROM = {
	store: [
		"registered",
		"in_stock",
		"returned",
		"in_transit"
	],
	dispense: [
		"registered",
		"in_stock",
		"returned"
	],
	transfer: [
		"in_stock",
		"dispensed",
		"in_transit",
		"registered",
		"returned"
	],
	return: ["dispensed", "in_transit"],
	discard: [
		"registered",
		"in_stock",
		"dispensed",
		"in_transit",
		"returned"
	]
};
async function applyOne(ctx, idOrBarcode, action, input, all, nodes) {
	const s = await getSample(ctx, idOrBarcode);
	const prev = {
		status: s.status,
		location: s.locationPath
	};
	if (!FROM[action].includes(s.status)) return badState(`cannot ${action} a sample in status "${s.status}" (${s.id})`);
	const free = () => {
		delete s.locationId;
		delete s.locationPath;
	};
	switch (action) {
		case "store":
			if (input.location === void 0) return invalid("location is required");
			Object.assign(s, await placeIn(ctx, nodes, input.location, s.id));
			s.status = "in_stock";
			delete s.holder;
			break;
		case "dispense":
			if (input.to === void 0) return invalid("\"to\" (recipient) is required");
			free();
			s.status = "dispensed";
			s.holder = input.to;
			break;
		case "transfer":
			if (input.to === void 0 && input.location === void 0) return invalid("\"to\" or \"location\" is required");
			if (input.location !== void 0) {
				Object.assign(s, await placeIn(ctx, nodes, input.location, s.id));
				s.status = "in_stock";
				delete s.holder;
				if (input.to !== void 0) {
					free();
					s.status = "in_transit";
					s.holder = input.to;
				}
			} else {
				free();
				s.status = "in_transit";
				s.holder = input.to;
			}
			break;
		case "return":
			delete s.holder;
			if (input.location !== void 0) {
				Object.assign(s, await placeIn(ctx, nodes, input.location, s.id));
				s.status = "in_stock";
			} else s.status = "returned";
			break;
		case "discard":
			if (input.reason === void 0) return invalid("reason is required");
			free();
			delete s.holder;
			s.status = "discarded";
			s.discardReason = input.reason;
	}
	if (input.project !== void 0) s.projectId = input.project;
	await ctx.store.put("samples", touch(s));
	const idx = all.findIndex((x) => x.id === s.id);
	if (idx >= 0) all[idx] = s;
	await ctx.store.appendEvent({
		entity: "sample",
		entityId: s.id,
		action,
		operator: ctx.operator,
		fromStatus: prev.status,
		toStatus: s.status,
		fromLocation: prev.location,
		toLocation: s.locationPath,
		note: input.note ?? input.purpose ?? input.reason,
		data: {
			...s.holder !== void 0 ? { holder: s.holder } : {},
			...input.purpose !== void 0 ? { purpose: input.purpose } : {}
		}
	});
	return s;
}
async function sampleAction(ctx, idOrBarcode, action, input) {
	return ctx.store.tx(async () => {
		const [all, nodes] = await Promise.all([ctx.store.list("samples"), loadNodes(ctx.store)]);
		return applyOne(ctx, idOrBarcode, action, input, all, nodes);
	});
}
async function bulkSampleAction(ctx, ids, action, inputs) {
	if (ids.length === 0) return invalid("ids is required");
	if (Array.isArray(inputs) && inputs.length !== ids.length) return invalid("per-sample inputs must match ids length");
	return ctx.store.tx(async () => {
		const [all, nodes] = await Promise.all([ctx.store.list("samples"), loadNodes(ctx.store)]);
		const out = [];
		for (const [i, id] of ids.entries()) {
			const input = Array.isArray(inputs) ? inputs[i] : inputs;
			try {
				out.push({
					id,
					ok: true,
					sample: await applyOne(ctx, id, action, input, all, nodes)
				});
			} catch (error) {
				out.push({
					id,
					ok: false,
					error: error instanceof Error ? error.message : String(error)
				});
			}
		}
		return out;
	});
}
async function deriveSamples(ctx, parentIdOrBarcode, count, overrides) {
	if (!Number.isInteger(count) || count < 1 || count > 200) return invalid("count must be an integer between 1 and 200");
	if (count > 1 && overrides.location !== void 0) return invalid("location cannot be combined with count > 1; store samples individually");
	return ctx.store.tx(async () => {
		const [all, nodes] = await Promise.all([ctx.store.list("samples"), loadNodes(ctx.store)]);
		const parent = await getSample(ctx, parentIdOrBarcode);
		if (parent.status === "discarded") return badState("cannot derive from a discarded sample");
		const out = [];
		for (let i = 1; i <= count; i += 1) {
			const child = await registerOne(ctx, {
				...overrides,
				name: overrides.name === "" ? `${parent.name}-${String(i)}` : overrides.name,
				type: overrides.type ?? parent.type,
				parentId: parent.id,
				...overrides.project === void 0 && parent.projectId !== void 0 ? { project: parent.projectId } : {},
				fields: overrides.fields ?? parent.fields
			}, all, nodes, parent.type);
			out.push(child);
		}
		await ctx.store.appendEvent({
			entity: "sample",
			entityId: parent.id,
			action: "derive-parent",
			operator: ctx.operator,
			toStatus: parent.status,
			data: { children: out.map((c) => c.id) }
		});
		return out;
	});
}
async function lineage(ctx, idOrBarcode) {
	const all = await ctx.store.list("samples");
	const byId = new Map(all.map((s) => [s.id, s]));
	const self = await getSample(ctx, idOrBarcode);
	const ancestors = [];
	let cur = self.parentId === void 0 ? void 0 : byId.get(self.parentId);
	while (cur !== void 0 && ancestors.length < 50) {
		ancestors.unshift(cur);
		cur = cur.parentId === void 0 ? void 0 : byId.get(cur.parentId);
	}
	const descendants = [];
	const queue = [self.id];
	while (queue.length > 0 && descendants.length < 1e3) {
		const pid = queue.shift();
		for (const s of all) if (s.parentId === pid) {
			descendants.push(s);
			queue.push(s.id);
		}
	}
	return {
		ancestors,
		descendants
	};
}
async function listViews(ctx) {
	return (await ctx.store.getConfig("views", { samples: [] })).samples;
}
async function saveView(ctx, view) {
	if (view.name.trim() === "") return invalid("name is required");
	return ctx.store.tx(async () => {
		const views = (await listViews(ctx)).filter((v) => v.name !== view.name);
		views.push(view);
		await ctx.store.setConfig("views", { samples: views });
		return views;
	});
}
async function deleteView(ctx, name) {
	return ctx.store.tx(async () => {
		const views = (await listViews(ctx)).filter((v) => v.name !== name);
		await ctx.store.setConfig("views", { samples: views });
		return views;
	});
}
// src/host/lab/search.ts
async function candidates(ctx, kinds) {
	const want = (k) => kinds === void 0 || kinds.includes(k);
	const out = [];
	if (want("sample")) for (const s of await ctx.store.list("samples")) out.push({
		entity: "sample",
		id: s.id,
		exact: [s.id, s.barcode],
		fuzzy: [
			s.name,
			s.tags,
			s.fields,
			s.locationPath,
			s.holder,
			s.projectId
		],
		title: s.name,
		subtitle: `${s.status} ${s.locationPath ?? s.holder ?? ""}`.trim()
	});
	if (want("material")) for (const m of await ctx.store.list("materials")) out.push({
		entity: "material",
		id: m.id,
		exact: [m.id, m.code],
		fuzzy: [
			m.name,
			m.category,
			m.supplier,
			m.locationText,
			m.fields
		],
		title: m.name,
		subtitle: m.code
	});
	if (want("batch")) for (const b of await ctx.store.list("batches")) out.push({
		entity: "batch",
		id: b.id,
		exact: [
			b.id,
			b.barcode,
			b.lotNo
		],
		fuzzy: [
			b.supplier,
			b.locationText,
			b.fields
		],
		title: `${b.lotNo}`,
		subtitle: `${b.materialId} ${b.status}`
	});
	if (want("equipment")) for (const e of await ctx.store.list("equipment")) out.push({
		entity: "equipment",
		id: e.id,
		exact: [
			e.id,
			e.barcode,
			...e.serial === void 0 ? [] : [e.serial]
		],
		fuzzy: [
			e.name,
			e.model,
			e.category,
			e.owner,
			e.locationText,
			e.fields
		],
		title: e.name,
		subtitle: e.status
	});
	return out;
}
function haystack(values) {
	return values.map((v) => v === void 0 || v === null ? "" : typeof v === "object" ? JSON.stringify(v) : String(v)).join(" ").toLowerCase();
}
async function search(ctx, q, kinds, limit = 50) {
	const needle = q.trim().toLowerCase();
	if (needle === "") return [];
	const hits = [];
	for (const c of await candidates(ctx, kinds)) {
		let score = 0;
		if (c.exact.some((e) => e.toLowerCase() === needle)) score = 100;
		else if (c.exact.some((e) => e.toLowerCase().includes(needle))) score = 60;
		else if (c.title.toLowerCase().includes(needle)) score = 50;
		else if (haystack(c.fuzzy).includes(needle)) score = 20;
		if (score > 0) hits.push({
			entity: c.entity,
			id: c.id,
			title: c.title,
			subtitle: c.subtitle,
			score
		});
	}
	return hits.sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
}
async function scan(ctx, code) {
	const needle = code.trim();
	for (const c of await candidates(ctx, void 0)) if (c.exact.includes(needle)) return {
		entity: c.entity,
		id: c.id,
		record: await ctx.store.get({
			sample: "samples",
			material: "materials",
			batch: "batches",
			equipment: "equipment"
		}[c.entity], c.id)
	};
}
// src/host/lab/commands.ts
const registry = /* @__PURE__ */ new Map();
function def(key, summary, params, write, run) {
	registry.set(key, {
		summary,
		params,
		write,
		run
	});
}
function actionInput(p) {
	return {
		location: p.str("location"),
		to: p.str("to"),
		purpose: p.str("purpose"),
		reason: p.str("reason"),
		note: p.str("note"),
		project: p.str("project")
	};
}
const SAMPLE_ACTIONS = [
	"store",
	"dispense",
	"transfer",
	"return",
	"discard"
];
def("samples.list", "List/filter samples", "status type q location holder project tag parent limit offset", false, (ctx, p) => listSamples(ctx, filterFromParams(p)));
def("samples.get", "Get a sample by id or barcode with lineage and history", "id*", false, async (ctx, p) => {
	const sample = await getSample(ctx, p.req("id"));
	return {
		sample,
		lineage: await lineage(ctx, sample.id),
		events: await ctx.store.queryEvents({
			entity: "sample",
			entityId: sample.id,
			limit: 200
		})
	};
});
def("samples.history", "Circulation log of a sample", "id* limit", false, async (ctx, p) => {
	const sample = await getSample(ctx, p.req("id"));
	return ctx.store.queryEvents({
		entity: "sample",
		entityId: sample.id,
		limit: p.num("limit") ?? 500
	});
});
def("samples.create", "Register one or more samples (barcode defaults to the id)", "name* type barcode fields(json) location project quantity unit tags note holder count", true, async (ctx, p) => {
	return { items: await registerSamples(ctx, {
		name: p.req("name"),
		type: p.str("type"),
		barcode: p.str("barcode"),
		fields: p.obj("fields"),
		location: p.str("location"),
		project: p.str("project"),
		quantity: p.num("quantity"),
		unit: p.str("unit"),
		tags: p.list("tags"),
		note: p.str("note"),
		holder: p.str("holder")
	}, p.num("count") ?? 1) };
});
def("samples.update", "Edit sample metadata (status and location change through actions)", "id* name fields(json) tags note project quantity unit", true, (ctx, p) => updateSample(ctx, p.req("id"), {
	name: p.str("name"),
	fields: p.has("fields") ? p.obj("fields") : void 0,
	tags: p.has("tags") ? p.list("tags") : void 0,
	note: p.str("note"),
	project: p.str("project"),
	quantity: p.num("quantity"),
	unit: p.str("unit")
}));
for (const action of SAMPLE_ACTIONS) {
	const params = {
		store: "id* location* note",
		dispense: "id* to* purpose project note",
		transfer: "id* to location note",
		return: "id* location note",
		discard: "id* reason*"
	}[action];
	const summary = {
		store: "Put a sample into a storage position",
		dispense: "Hand a sample out to a person",
		transfer: "Move a sample to a person (in transit) or a position",
		return: "Return a sample; with location it is stored again",
		discard: "Discard a sample"
	}[action];
	def(`samples.${action}`, summary, params, true, (ctx, p) => sampleAction(ctx, p.req("id"), action, actionInput(p)));
}
def("samples.derive", "Derive child samples from a parent", "id* count name type fields(json) location tags note project", true, async (ctx, p) => {
	return { items: await deriveSamples(ctx, p.req("id"), p.num("count") ?? 1, {
		name: p.str("name") ?? "",
		type: p.str("type"),
		fields: p.has("fields") ? p.obj("fields") : void 0,
		location: p.str("location"),
		tags: p.has("tags") ? p.list("tags") : void 0,
		note: p.str("note"),
		project: p.str("project")
	}) };
});
def("samples.bulk", "Apply one action to many samples; per-sample results", "ids* action* (store|dispense|transfer|return|discard) locations to purpose reason note project", true, async (ctx, p) => {
	const action = p.oneOf("action", SAMPLE_ACTIONS);
	if (action === void 0) return invalid("action is required");
	const ids = p.list("ids");
	const locations = p.list("locations");
	return { results: await bulkSampleAction(ctx, ids, action, locations.length > 0 ? ids.map((_, i) => ({
		...actionInput(p),
		location: locations[i]
	})) : actionInput(p)) };
});
def("samples.views", "Saved sample filter views", "", false, async (ctx) => ({ views: await listViews(ctx) }));
def("samples.view-save", "Save a filter view", "name* filter(json)", true, async (ctx, p) => ({ views: await saveView(ctx, {
	name: p.req("name"),
	filter: p.obj("filter")
}) }));
def("samples.view-delete", "Delete a saved view", "name*", true, async (ctx, p) => ({ views: await deleteView(ctx, p.req("name")) }));
def("storage.tree", "Storage tree (fridge > cabinet > shelf > position) with occupancy", "", false, async (ctx) => {
	const [nodes, occ] = await Promise.all([loadNodes(ctx.store), storageOccupancy(ctx.store)]);
	return { tree: buildTree(nodes, occ) };
});
def("storage.add", "Add a node under a parent (no parent = fridge)", "parent name* capacity note", true, (ctx, p) => addNode(ctx, {
	parentId: p.str("parent"),
	name: p.req("name"),
	capacity: p.num("capacity"),
	note: p.str("note")
}));
def("storage.add-positions", "Add several positions to a shelf", "parent* names* capacity", true, async (ctx, p) => ({ items: await addPositions(ctx, p.req("parent"), p.list("names"), p.num("capacity")) }));
def("storage.update", "Rename a node or change capacity", "id* name capacity note", true, async (ctx, p) => {
	const occ = await storageOccupancy(ctx.store);
	return updateNode(ctx, p.req("id"), {
		name: p.str("name"),
		capacity: p.num("capacity"),
		note: p.str("note")
	}, (id) => occ.get(id) ?? 0);
});
def("storage.remove", "Remove an empty leaf node", "id*", true, async (ctx, p) => {
	const occ = await storageOccupancy(ctx.store);
	const id = p.req("id");
	await removeNode(ctx, id, (nodeId) => occ.get(nodeId) ?? 0);
	return { removed: id };
});
def("materials.list", "List materials with stock totals", "q category critical low(bool) status limit offset", false, (ctx, p) => listMaterials(ctx, {
	q: p.str("q"),
	category: p.str("category"),
	critical: p.has("critical") ? p.bool("critical") : void 0,
	lowOnly: p.bool("low"),
	status: p.str("status"),
	limit: p.num("limit"),
	offset: p.num("offset")
}));
def("materials.get", "Material with batches and recent transactions", "id*", false, async (ctx, p) => {
	const material = await getMaterial(ctx, p.req("id"));
	return {
		material,
		batches: (await listBatches(ctx, { material: material.id })).items,
		transactions: (await listTx(ctx, {
			material: material.id,
			limit: 50
		})).items
	};
});
def("materials.create", "Create material master data", "code* name* baseUnit* units(json [{name,factor}]) category critical(bool) minStock shelfLifeDays supplier locationId(storage.tree position ID) location(legacy) fields(json) note", true, (ctx, p) => createMaterial(ctx, {
	code: p.req("code"),
	name: p.req("name"),
	baseUnit: p.req("baseUnit"),
	units: p.has("units") ? parseJson(p.raw.units) : void 0,
	category: p.str("category"),
	critical: p.has("critical") ? p.bool("critical") : void 0,
	minStock: p.num("minStock"),
	shelfLifeDays: p.num("shelfLifeDays"),
	supplier: p.str("supplier"),
	locationId: p.raw.locationId === "" ? "" : p.str("locationId"),
	location: p.str("location"),
	fields: p.obj("fields"),
	note: p.str("note")
}));
def("materials.update", "Edit material master data", "id* name category units(json) critical(bool) minStock shelfLifeDays supplier locationId(storage.tree position ID) location(legacy) fields(json) note status(active|inactive)", true, (ctx, p) => updateMaterial(ctx, p.req("id"), {
	name: p.str("name"),
	category: p.str("category"),
	units: p.has("units") ? parseJson(p.raw.units) : void 0,
	critical: p.has("critical") ? p.bool("critical") : void 0,
	minStock: p.num("minStock"),
	shelfLifeDays: p.num("shelfLifeDays"),
	supplier: p.str("supplier"),
	locationId: p.raw.locationId === "" ? "" : p.str("locationId"),
	location: p.raw.location === "" ? "" : p.str("location"),
	fields: p.has("fields") ? p.obj("fields") : void 0,
	note: p.str("note"),
	status: p.oneOf("status", ["active", "inactive"])
}));
def("batches.list", "List batches", "material status q expiringDays limit offset", false, (ctx, p) => listBatches(ctx, {
	material: p.str("material"),
	status: p.str("status"),
	q: p.str("q"),
	expiringDays: p.num("expiringDays"),
	limit: p.num("limit"),
	offset: p.num("offset")
}));
def("batches.get", "Batch (id, barcode) with its transactions", "id*", false, async (ctx, p) => {
	const batch = await getBatch(ctx, p.req("id"));
	return {
		batch,
		material: await getMaterial(ctx, batch.materialId),
		transactions: (await listTx(ctx, { batch: batch.id })).items
	};
});
def("batches.receive", "Receive stock; creates a batch or tops up the batch with the same lotNo", "material* lotNo* qty* unit supplier mfgDate expiry locationId(storage.tree position ID) location(legacy) barcode fields(json) docFields(json) project ref note", true, (ctx, p) => receive(ctx, {
	material: p.req("material"),
	lotNo: p.req("lotNo"),
	qty: p.reqNum("qty"),
	unit: p.str("unit"),
	supplier: p.str("supplier"),
	mfgDate: p.str("mfgDate"),
	expiry: p.str("expiry"),
	locationId: p.raw.locationId === "" ? "" : p.str("locationId"),
	location: p.str("location"),
	barcode: p.str("barcode"),
	fields: p.obj("fields"),
	docFields: p.obj("docFields"),
	project: p.str("project"),
	ref: p.str("ref"),
	note: p.str("note")
}));
def("batches.update", "Edit batch expiry/location/supplier/fields", "id* expiry locationId(storage.tree position ID) location(legacy) supplier fields(json)", true, (ctx, p) => updateBatch(ctx, p.req("id"), {
	expiry: p.str("expiry"),
	locationId: p.raw.locationId === "" ? "" : p.str("locationId"),
	location: p.str("location"),
	supplier: p.str("supplier"),
	fields: p.has("fields") ? p.obj("fields") : void 0
}));
def("stock.issue", "Issue stock (FEFO batch if only material is given); critical materials create a pending approval", "batch|material qty* unit project note docFields(json) allowExpired(bool)", true, (ctx, p) => issue(ctx, {
	batch: p.str("batch"),
	material: p.str("material"),
	qty: p.reqNum("qty"),
	unit: p.str("unit"),
	project: p.str("project"),
	note: p.str("note"),
	docFields: p.obj("docFields"),
	allowExpired: p.bool("allowExpired")
}));
def("stock.return", "Return previously issued stock to a batch", "batch* qty* unit project note", true, (ctx, p) => returnStock(ctx, {
	batch: p.req("batch"),
	qty: p.reqNum("qty"),
	unit: p.str("unit"),
	project: p.str("project"),
	note: p.str("note")
}));
def("stock.stocktake", "Record a counted quantity; the difference becomes an adjustment transaction", "batch* counted* unit note", true, (ctx, p) => stocktake(ctx, {
	batch: p.req("batch"),
	counted: p.reqNum("counted"),
	unit: p.str("unit"),
	note: p.str("note")
}));
def("stock.scrap", "Scrap stock (all of the batch when qty is omitted)", "batch* qty unit reason*", true, (ctx, p) => scrap(ctx, {
	batch: p.req("batch"),
	qty: p.num("qty"),
	unit: p.str("unit"),
	reason: p.req("reason")
}));
def("stock.tx", "Stock transactions", "batch material type project limit", false, (ctx, p) => listTx(ctx, {
	batch: p.str("batch"),
	material: p.str("material"),
	type: p.str("type"),
	project: p.str("project"),
	limit: p.num("limit")
}));
def("approvals.list", "Issue approvals", "status material limit", false, (ctx, p) => listApprovals(ctx, {
	status: p.str("status"),
	material: p.str("material"),
	limit: p.num("limit")
}));
def("approvals.approve", "Approve a pending issue; stock is booked now", "id* reason", true, (ctx, p) => decideApproval(ctx, p.req("id"), "approved", p.str("reason")));
def("approvals.reject", "Reject a pending issue", "id* reason*", true, (ctx, p) => decideApproval(ctx, p.req("id"), "rejected", p.req("reason")));
def("equipment.list", "Equipment ledger with live status", "status category q limit offset", false, (ctx, p) => listEquipment(ctx, {
	status: p.oneOf("status", EQUIPMENT_STATUSES),
	category: p.str("category"),
	q: p.str("q"),
	limit: p.num("limit"),
	offset: p.num("offset")
}));
def("equipment.get", "Equipment with usage, maintenance and reservations", "id*", false, async (ctx, p) => {
	const equipment = await getEquipment(ctx, p.req("id"));
	return {
		equipment,
		usage: (await listUsage(ctx, {
			equipment: equipment.id,
			limit: 50
		})).items,
		maintenance: await listMaintenance(ctx, equipment.id),
		reservations: (await listReservations(ctx, {
			equipment: equipment.id,
			status: "booked"
		})).items,
		events: await ctx.store.queryEvents({
			entity: "equipment",
			entityId: equipment.id,
			limit: 100
		})
	};
});
def("equipment.register", "Register equipment", "name* model serial category location owner barcode fields(json) note", true, (ctx, p) => registerEquipment(ctx, {
	name: p.req("name"),
	model: p.str("model"),
	serial: p.str("serial"),
	category: p.str("category"),
	location: p.str("location"),
	owner: p.str("owner"),
	barcode: p.str("barcode"),
	fields: p.obj("fields"),
	note: p.str("note")
}));
def("equipment.update", "Edit equipment", "id* name model serial category location owner fields(json) note", true, (ctx, p) => updateEquipment(ctx, p.req("id"), {
	name: p.str("name"),
	model: p.str("model"),
	serial: p.str("serial"),
	category: p.str("category"),
	location: p.str("location"),
	owner: p.str("owner"),
	fields: p.has("fields") ? p.obj("fields") : void 0,
	note: p.str("note")
}));
def("equipment.maintain-start", "Start maintenance/calibration", "id* kind* note", true, (ctx, p) => startMaintenance(ctx, p.req("id"), {
	kind: p.req("kind"),
	note: p.str("note")
}));
def("equipment.maintain-end", "Finish maintenance", "id* result cost note", true, (ctx, p) => endMaintenance(ctx, p.req("id"), {
	result: p.str("result"),
	cost: p.num("cost"),
	note: p.str("note")
}));
def("equipment.retire", "Retire equipment", "id* reason*", true, async (ctx, p) => retireEquipment(ctx, p.req("id"), p.req("reason")));
def("equipment.use-start", "Start using equipment", "id* user* project purpose sampleIds reservation force(bool) note", true, (ctx, p) => startUse(ctx, p.req("id"), {
	user: p.req("user"),
	project: p.str("project"),
	purpose: p.str("purpose"),
	sampleIds: p.list("sampleIds"),
	reservation: p.str("reservation"),
	force: p.bool("force"),
	note: p.str("note")
}));
def("equipment.use-end", "Finish using equipment", "id* note", true, (ctx, p) => endUse(ctx, p.req("id"), p.str("note")));
def("equipment.usage", "Usage records", "id user project open(bool) limit", false, (ctx, p) => listUsage(ctx, {
	equipment: p.str("id"),
	user: p.str("user"),
	project: p.str("project"),
	openOnly: p.bool("open"),
	limit: p.num("limit")
}));
def("equipment.maintenance", "Maintenance records", "id", false, async (ctx, p) => ({ items: await listMaintenance(ctx, p.str("id")) }));
def("reservations.list", "Reservations", "equipment user status from to limit", false, (ctx, p) => listReservations(ctx, {
	equipment: p.str("equipment"),
	user: p.str("user"),
	status: p.str("status"),
	from: p.str("from"),
	to: p.str("to"),
	limit: p.num("limit")
}));
def("reservations.create", "Reserve equipment; overlapping bookings are rejected unless force", "equipment* user* start* end* project note force(bool)", true, (ctx, p) => reserve(ctx, p.req("equipment"), {
	user: p.req("user"),
	start: p.reqDate("start"),
	end: p.reqDate("end"),
	project: p.str("project"),
	note: p.str("note"),
	force: p.bool("force")
}));
def("reservations.cancel", "Cancel a reservation", "id*", true, (ctx, p) => cancelReservation(ctx, p.req("id")));
const CONFIG_NAMES = [
	"custom-fields",
	"people",
	"projects",
	"alerts"
];
def("config.get", "Read a configuration document", `name* (${CONFIG_NAMES.join("|")})`, false, async (ctx, p) => {
	const name = p.oneOf("name", CONFIG_NAMES);
	if (name === void 0) return invalid("name is required");
	if (name === "custom-fields") return loadCustomFields(ctx.store);
	if (name === "people") return ctx.store.getConfig("people", { people: [] });
	if (name === "projects") return ctx.store.getConfig("projects", { projects: [] });
	return ctx.store.getConfig("alerts", { expiringDays: 30 });
});
def("config.set", "Replace a configuration document", `name* (${CONFIG_NAMES.join("|")}) value*(json)`, true, async (ctx, p) => {
	const name = p.oneOf("name", CONFIG_NAMES);
	if (name === void 0) return invalid("name is required");
	const value = p.obj("value");
	return ctx.store.tx(async () => {
		if (name === "custom-fields") {
			const v = validateCustomFieldsConfig(value);
			await ctx.store.setConfig(name, v);
			return v;
		}
		if (name === "alerts") {
			const days = Number(value.expiringDays);
			if (!Number.isInteger(days) || days < 0 || days > 3650) return invalid("expiringDays must be an integer between 0 and 3650");
			await ctx.store.setConfig(name, { expiringDays: days });
			return { expiringDays: days };
		}
		const list = value[name];
		if (!Array.isArray(list)) return invalid(`value must be {"${name}": [...]}`);
		await ctx.store.setConfig(name, { [name]: list });
		return { [name]: list };
	});
});
def("fields.apply-presets", "Add the preset sample types and custom fields that are missing (nothing is overwritten)", "", true, async (ctx) => ctx.store.tx(async () => {
	const next = mergePresets(await loadCustomFields(ctx.store));
	await ctx.store.setConfig("custom-fields", next);
	return next;
}));
def("events.list", "Audit log (newest first)", "entity id action operator since until limit", false, async (ctx, p) => ({ items: await ctx.store.queryEvents({
	entity: p.str("entity"),
	entityId: p.str("id"),
	action: p.str("action"),
	operator: p.str("operator"),
	since: p.str("since"),
	until: p.str("until"),
	limit: p.num("limit")
}) }));
def("search", "Search all entities by barcode, id or keyword", "q* kinds(sample,material,batch,equipment) limit", false, async (ctx, p) => ({ hits: await search(ctx, p.req("q"), p.has("kinds") ? p.list("kinds") : void 0, p.num("limit")) }));
def("scan", "Resolve a scanned barcode/QR payload to its record", "code*", false, async (ctx, p) => {
	const hit = await scan(ctx, p.req("code"));
	if (hit === void 0) return notFound("code", p.req("code"));
	return hit;
});
def("alerts", "Expired / expiring batches, low stock, pending approvals", "expiringDays", false, (ctx, p) => computeAlerts(ctx, p.num("expiringDays")));
def("doctor", "Check data integrity (balances, links, locations); fix=true repairs derivable issues", "fix(bool)", false, (ctx, p) => doctor(ctx, p.bool("fix")));
def("init", "Initialize the local ledger", "", true, async (ctx) => ({
	dataDir: ctx.store.dir,
	schema: 1
}));
def("info", "Data directory, schema and counters", "", false, async (ctx) => ({
	dataDir: ctx.store.dir,
	schema: 1,
	counters: await ctx.store.counters(),
	operator: ctx.operator
}));
def("export", "Dump every collection and config as one JSON document", "", false, async (ctx) => {
	const data = {};
	for (const c of COLLECTIONS) data[c] = await ctx.store.list(c);
	return {
		schema: 1,
		exportedAt: (/* @__PURE__ */ new Date()).toISOString(),
		data,
		config: {
			customFields: await loadCustomFields(ctx.store),
			storageTree: await loadNodes(ctx.store),
			people: await ctx.store.getConfig("people", { people: [] }),
			projects: await ctx.store.getConfig("projects", { projects: [] })
		},
		events: await ctx.store.queryEvents({ limit: Number.MAX_SAFE_INTEGER })
	};
});
def("schema", "Self-description: commands, enums, custom field definitions, reference data", "", false, async (ctx) => ({
	commands: [...registry.entries()].map(([command, d]) => ({
		command,
		summary: d.summary,
		params: d.params,
		write: d.write
	})),
	enums: {
		sampleStatus: SAMPLE_STATUSES,
		equipmentStatus: EQUIPMENT_STATUSES
	},
	customFields: await loadCustomFields(ctx.store),
	people: (await ctx.store.getConfig("people", { people: [] })).people,
	projects: (await ctx.store.getConfig("projects", { projects: [] })).projects
}));
function parseJson(v) {
	if (typeof v !== "string") return v;
	try {
		return JSON.parse(v);
	} catch {
		return invalid("value is not valid JSON");
	}
}
async function runCommand(ctx, command, raw) {
	const d = registry.get(command);
	if (d === void 0) {
		const known = [...registry.keys()].filter((k) => k.split(".")[0] === command.split(".")[0]);
		return invalid(`unknown command "${command}"${known.length > 0 ? `; try: ${known.join(", ")}` : "; run \"schema\" to list commands"}`);
	}
	return d.run(ctx, new Params(raw));
}
// src/data/protocol/model.ts
const sections = [
	"文档信息",
	"实验目的",
	"适用范围",
	"实验原理",
	"安全与防护",
	"试剂与耗材",
	"仪器与设备",
	"实验前准备",
	"实验设计",
	"实验流程",
	"质量控制",
	"数据记录与分析",
	"注意事项与异常处理",
	"参考资料",
	"修订历史"
];
const domains = [
	"生物化学",
	"分子生物学",
	"细胞生物学",
	"免疫学"
];
const urlOK = (s) => /^https?:\/\/[^/]/i.test(s) && URL.canParse(s);
const refLabel = (r) => [
	r.vendor,
	r.sku,
	r.code,
	r.ver,
	r.page
].filter(Boolean).join(" · ");
function emptyBody(title, domain = domains[0], art = "BC-P01") {
	return {
		title,
		domain,
		art,
		method: "自定义",
		project: "",
		sections: Array(15).fill(""),
		blocks: [],
		refs: [],
		designs: []
	};
}
// src/data/protocol/mapping.mjs
function check(d) {
	const bad = (m) => {
		throw Error(m);
	};
	if (!d || typeof d.name !== "string" || !d.name.trim() || !Array.isArray(d.nodes) || !Array.isArray(d.groups)) bad("缺少设计名称、分组或节点。");
	if (d.name.length > 140) bad("设计名称最多 140 个字");
	if (!d.nodes.some((n) => n?.kind === 0)) bad("请保留一个批次");
	if (d.nodes.length > 2e4 || d.groups.length > 50) bad("单个设计最多包含 20000 个节点、50 个分组。");
	const validId = (x) => typeof x === "string" && /^[a-z0-9_-]{1,90}$/i.test(x);
	const codes = /* @__PURE__ */ new Set(), ids = /* @__PURE__ */ new Map(), groups = /* @__PURE__ */ new Set(), names = /* @__PURE__ */ new Set();
	for (const g of d.groups) {
		if (!g || typeof g.name !== "string" || g.name.length > 60 || g.name.trim() === "未分组" || !validId(g.id) || ["none", ""].includes(g.id) || groups.has(g.id) || !g.name.trim() || names.has(g.name.trim()) || typeof g.color !== "string" || !/^#[\da-f]{6}$/i.test(g.color)) bad("请核对分组名称与颜色，分组名称不能重复。");
		groups.add(g.id);
		names.add(g.name.trim());
	}
	for (const n of d.nodes) {
		if (!n || !validId(n.id) || ids.has(n.id) || ![
			0,
			1,
			2
		].includes(n.kind) || [
			"code",
			"name",
			"note",
			"group",
			"parent"
		].some((k) => typeof n[k] !== "string")) bad("节点数据不完整。");
		const code = n.code.trim().toUpperCase();
		if (!code || !n.name.trim()) bad("编号和名称不能为空。");
		if (n.code.length > 70 || n.name.length > 120 || n.note.length > 3e3) bad("编号、名称或备注超出长度限制。");
		if (codes.has(code)) bad("编号重复：" + n.code + "。请修改编号后再试。");
		if (n.group && n.group !== "none" && !groups.has(n.group)) bad("无法识别 " + n.code + " 的分组。");
		if (n.pos && (!Array.isArray(n.pos) || n.pos.length !== 2 || n.pos.some((x) => !Number.isFinite(x) || Math.abs(x) > 1e5))) bad("画布位置数据有误。");
		codes.add(code);
		ids.set(n.id, n);
	}
	for (const n of d.nodes) if (n.kind === 0 ? n.parent !== "" : !n.parent || ids.get(n.parent)?.kind !== n.kind - 1) bad(n.code + " 的上级类型不匹配。请按批次、来源样本、关联记录的顺序关联。");
	return d;
}
// src/data/protocol/sample.ts
function checkMap(data) {
	return check(data);
}
// src/data/design.ts
const kinds = [
	"plate",
	"gel",
	"flow",
	"doc"
];
// src/data/designValidation.ts
function validReadings(items) {
	return Array.isArray(items) && items.every((r) => r && typeof r.metric === "string" && !!r.metric.trim() && Number.isFinite(r.value) && (r.unit === void 0 || typeof r.unit === "string"));
}
function validResults(d) {
	if (d.readings === void 0) return true;
	return (d.kind === "gel" || d.kind === "flow") && !!d.readings && typeof d.readings === "object" && !Array.isArray(d.readings) && Object.entries(d.readings).every(([key, items]) => {
		const i = Number(key);
		return String(i) === key && Number.isInteger(i) && i >= 0 && i < d.marks.length && !d.gel?.references?.[i % d.cols] && validReadings(items);
	});
}
function validWells(d) {
	if (d.wells === void 0) return true;
	return d.kind === "plate" && !!d.wells && typeof d.wells === "object" && Object.entries(d.wells).every(([key, w]) => {
		const i = Number(key);
		return String(i) === key && !!w && typeof w === "object" && !Array.isArray(w) && Number.isInteger(i) && i >= 0 && i < d.marks.length && (!w.color || /^#[0-9a-f]{6}$/i.test(w.color)) && (w.name === void 0 || typeof w.name === "string") && (w.note === void 0 || typeof w.note === "string") && (w.readings === void 0 || validReadings(w.readings)) && (w.sampled === void 0 || typeof w.sampled === "boolean") && (!w.extra || Array.isArray(w.extra) && w.extra.every((n) => Number.isInteger(n) && n > 0 && n <= d.labels.length));
	});
}
function validScale(values) {
	return values.length >= 2 && values.every((x, i) => Number.isFinite(x) && x > 0 && x <= 1e8 && (i === 0 || values[i - 1] > x));
}
function validTemplate(item) {
	return !!item && ["protein", "nucleic"].includes(item.family) && [
		item.id,
		item.name,
		item.brand,
		item.version
	].every((v) => typeof v === "string") && !!item.name.trim() && !!item.id && Array.isArray(item.bands) && item.bands.every((b) => b && /^#[0-9a-f]{6}$/i.test(b.color) && typeof b.highlight === "boolean" && (item.family === "protein" || Number.isInteger(b.value))) && validScale(item.bands.map((b) => b.value));
}
const colors = [
	"#20897f",
	"#5485cf",
	"#9872c3",
	"#df9060",
	"#d55d76",
	"#749e53",
	"#ccab48",
	"#64788e"
];
const sizes = {
	plate: [
		[2, 3],
		[3, 4],
		[4, 6],
		[6, 8],
		[8, 12],
		[16, 24]
	],
	gel: [
		[12, 8],
		[12, 10],
		[12, 12],
		[12, 15]
	],
	flow: [
		[6, 4],
		[8, 6],
		[12, 6],
		[16, 8]
	],
	doc: [[0, 0]]
};
function newGel(family) {
	return {
		family,
		scale: family === "protein" ? [
			250,
			180,
			130,
			100,
			85,
			70,
			55,
			45,
			35,
			25,
			15,
			10
		] : [
			5e3,
			4e3,
			3e3,
			2500,
			2e3,
			1500,
			1200,
			1e3,
			800,
			600,
			400,
			200
		],
		guides: [],
		kb: false,
		dark: false,
		annotations: true
	};
}
function parseDesigns(raw) {
	const items = JSON.parse(raw);
	if (!Array.isArray(items) || !items.every((d) => kinds.includes(d.kind) && (d.kind === "gel" && d.gel ? d.rows === d.gel.scale.length && Number.isInteger(d.cols) && d.cols > 0 && d.colNames.length === d.cols : sizes[d.kind].some(([r, c]) => r === d.rows && c === d.cols)) && (d.kind === "gel" ? !d.gel || ["protein", "nucleic"].includes(d.gel.family) && validScale(d.gel.scale) && (!d.gel.template || validTemplate(d.gel.template) && d.gel.template.family === d.gel.family) && (!d.gel.references || Object.entries(d.gel.references).every(([key, item]) => {
		const col = Number(key);
		return Number.isInteger(col) && col >= 0 && col < d.cols && validTemplate(item) && item.family === d.gel.family && item.bands.every((b) => d.gel.scale.includes(b.value)) && !d.marks.some((m, i) => m && i % d.cols === col);
	})) && Array.isArray(d.gel.guides) && d.gel.guides.every((i) => Number.isInteger(i) && i >= 0 && i < d.rows - 1) && [
		"kb",
		"dark",
		"annotations"
	].every((k) => typeof d.gel[k] === "boolean") : !d.gel) && typeof d.name === "string" && typeof d.notes === "string" && typeof d.id === "string" && validWells(d) && validResults(d) && Array.isArray(d.labels) && d.labels.every((l) => typeof l.name === "string" && (d.kind === "plate" || d.kind === "gel" ? typeof l.color === "string" && /^#[0-9a-f]{6}$/i.test(l.color) : colors.includes(l.color))) && d.marks.length === d.rows * d.cols && d.marks.every((m) => Number.isInteger(m) && m >= 0 && m <= d.labels.length) && [d.rowNames, d.colNames].every((a, i) => Array.isArray(a) && a.length === (i ? d.cols : d.rows) && a.every((n) => typeof n === "string")))) throw Error();
	for (const item of items) {
		item.ownerId ??= localOwner.id;
		if (item.kind === "gel" && !item.gel) item.gel = newGel("protein");
	}
	return numberDesigns(items);
}
function parseTemplates(raw) {
	const items = JSON.parse(raw);
	if (Array.isArray(items) && items.every(validTemplate)) return items.map((item) => ({
		...item,
		ownerId: item.ownerId ?? localOwner.id
	}));
}
// src/data/protocol/validate.ts
const imageURL = (s) => /^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(s);
const stringArray = (a, n) => Array.isArray(a) && a.length === n && a.every((s) => typeof s === "string" && s.length < 500);
function checkedDesign(d) {
	const bad = () => {
		throw Error("设计 JSON 格式不正确。请使用设计库导出的孔板、电泳或流式矩阵文件。");
	};
	if (!d || ![
		"plate",
		"gel",
		"flow"
	].includes(d.kind) || d.schemaVersion != null && d.schemaVersion !== 1) bad();
	const { rows: r, cols: c, labels, marks } = d;
	if (![r, c].every((x) => Number.isInteger(x) && x > 0 && x <= 128) || r * c > 2048 || !stringArray(d.colNames, c) || !stringArray(d.rowNames, r)) bad();
	if (!Array.isArray(labels) || labels.length > 32 || labels.some((l) => typeof l.name !== "string" || l.name.length > 256 || !/^#[0-9a-f]{6}$/i.test(l.color) || l.concentration != null && typeof l.concentration !== "string")) bad();
	if (!Array.isArray(marks) || marks.length !== r * c || marks.some((x) => !Number.isInteger(x) || x < 0 || x > labels.length) || !validWells(d)) bad();
	if (d.kind === "gel") {
		const gel = d.gel;
		if (!gel || !["nucleic", "protein"].includes(gel.family) || !Array.isArray(gel.scale) || gel.scale.length !== r || !validScale(gel.scale) || !Array.isArray(gel.guides) || gel.template && !validTemplate(gel.template) || !Object.values(gel.references || {}).every(validTemplate)) bad();
	} else if (d.gel) bad();
	if (typeof d.name !== "string") bad();
	return structuredClone(d);
}
function safeBody(x) {
	if (!x || ![
		x.title,
		x.method,
		x.domain,
		x.project,
		x.art
	].every((t) => typeof t === "string") || !Array.isArray(x.sections) || x.sections.length !== 15 || x.sections.some((v) => typeof v !== "string") || !Array.isArray(x.blocks) || !Array.isArray(x.designs) || !Array.isArray(x.refs)) throw Error("无效的方案导出文件");
	if (!x.title.trim() || x.title.length > 300 || [
		...x.blocks,
		...x.refs,
		...x.designs
	].some((v) => !v || typeof v.id !== "string")) throw Error("模板名称或编号无效");
	if (x.cover != null && (typeof x.cover !== "string" || !imageURL(x.cover))) throw Error("封面数据无效");
	if (x.designRef !== void 0) {
		const { designId, revision, snapshot } = x.designRef;
		if (typeof designId !== "string" || !designId.trim() || !Number.isSafeInteger(revision) || revision < 1) throw Error("设计引用无效");
		if (snapshot) {
			if (snapshot.id !== designId || !Number.isFinite(snapshot.updated) || typeof snapshot.name !== "string") throw Error("设计快照与引用不匹配");
			if (snapshot.kind === "doc") {
				if (typeof snapshot.notes !== "string") throw Error("设计文档无效");
			} else checkedDesign(snapshot);
		}
	}
	for (const d of x.designs) {
		if ([
			d.mapping,
			d.image,
			d.model
		].filter(Boolean).length !== 1) throw Error("设计内容无效");
		if (d.mapping) checkMap(d.mapping);
		else if (d.model) checkedDesign(d.model);
		else if (!d.image || !imageURL(d.image)) throw Error("设计图数据无效");
		if (typeof d.label !== "string" || typeof d.source !== "string" || !Number.isInteger(d.rev)) throw Error("设计版本无效");
	}
	for (const b of x.blocks) if (!Number.isInteger(b.section) || b.section < 0 || b.section > 14 || typeof b.caption !== "string" || typeof b.data !== "string" || ![
		"table",
		"text",
		"image"
	].includes(b.kind) || b.kind === "image" && !imageURL(b.data) || b.kind === "table" && (!Array.isArray(b.table) || !b.table.length || !b.table.every((t) => Array.isArray(t) && t.every((l) => typeof l === "string")))) throw Error("附加内容无效");
	for (const r of x.refs) if (!r || typeof r.title !== "string" || Object.values(r).some((v) => v != null && typeof v !== "string" && typeof v !== "number") || r.url && !urlOK(r.url) || r.route && !/^(tpl|doc)\/[a-zA-Z0-9/-]+$/.test(r.route)) throw Error("引用数据无效");
	return x;
}
// src/data/protocol/preview.ts
function sectionNames(zh) {
	return zh ? sections : [
		"Document information",
		"Objective",
		"Scope",
		"Principle",
		"Safety",
		"Materials",
		"Equipment",
		"Preparation",
		"Design",
		"Procedure",
		"Quality control",
		"Data and analysis",
		"Notes and exceptions",
		"References",
		"Revision history"
	];
}
const cell = (value) => value.replaceAll("|", "\\|").replace(/\r?\n/g, " ");
function markdownPreview(b, names, zh, hit) {
	return names.map((name, i) => {
		const md = [];
		md.push("", "## `" + String(i).padStart(2, "0") + "` " + name, "");
		const text = b.sections[i]?.trim();
		const blocks = b.blocks.filter((k) => k.section === i);
		if (i === 0 && hit) md.push("**" + (zh ? "模板编号" : "Template ID") + "**　" + hit.project.id + "　 · 　**" + (zh ? "方法编号" : "Method ID") + "**　" + hit.method.id, "", "**" + (zh ? "方法名称" : "Method") + "**　" + hit.method.en, "", ...hit.source ? ["**" + (zh ? "所选来源" : "Selected source") + "**　" + [hit.source.title, refLabel(hit.source)].filter(Boolean).join(" · "), ""] : [], "> " + (zh ? "本模板用于整理实验记录。请依据所选产品和本单位审核文件补全内容，归档前核对资料版本、编写人和修订日期。" : "Complete this record using the selected product documentation and reviewed local documents. Check source versions, authorship and the revision date before archiving."));
		else if (text) md.push(text);
		else if (!blocks.length && i !== 8 && !(i === 13 && b.refs.length)) md.push(zh ? "*本节待填写。*" : "*No content yet.*");
		if (i === 0 && !text) md.push("", zh ? "- 编写人　待填写\n- 复核人　待填写\n- 修订日期　待填写" : "- Author · Pending\n- Reviewer · Pending\n- Revision date · Pending");
		for (const k of blocks) {
			if (k.caption) md.push("", "### " + k.caption);
			md.push("");
			if (k.kind === "table" && k.table) k.table.forEach((row, j) => {
				md.push("| " + row.map(cell).join(" | ") + " |");
				if (!j) md.push("|" + row.map(() => "---|").join(""));
			});
			else md.push(k.kind === "text" ? k.data : "![图片](" + k.data + ")");
		}
		if (i === 13 && b.refs.length) {
			md.push("");
			b.refs.forEach((r, index) => {
				const title = r.title.replace(/([\\[\]])/g, "\\$1");
				const link = r.url && urlOK(r.url) ? "[" + title + "](<" + r.url + ">)" : title;
				md.push(index + 1 + ". " + [link, refLabel(r)].filter(Boolean).join(" · "));
			});
		}
		return md.join("\n");
	});
}
// src/data/experimentDocuments.ts
const projectPath = "project.md";
function projectMarkdown(p) {
	const members = p.memberNames?.join("、");
	return [
		"# " + [p.code, p.name].filter(Boolean).join(" · "),
		p.responsible && "**负责人**　" + p.responsible,
		members && "**项目成员**　" + members,
		"## 项目简介",
		p.intro?.trim() || "暂无项目简介。"
	].filter(Boolean).join("\n\n") + "\n";
}
const planPath = "/plan.md";
const sopPath = "/sop.md";
function documentPath(code, path) {
	return code ? "experiments/" + code + path : path;
}
function documentPaths(e) {
	return (e.sop ? [planPath, sopPath] : [planPath]).map((path) => documentPath(e.code, path));
}
function experimentDocuments(e, zh) {
	const code = e.code ? e.code + " · " : "";
	const section = (title, text) => text?.trim() ? "## " + title + "\n\n" + text : "";
	const plan = [
		"# " + code + e.name,
		section(zh ? "实验目标" : "Objective", e.goal),
		section(zh ? "实验方案" : "Protocol", e.plan),
		section(zh ? "预期产出" : "Expected output", e.deliverable)
	].filter(Boolean).join("\n\n");
	const docs = [{
		path: planPath,
		name: code + (zh ? "实验方案" : "Protocol"),
		text: plan
	}];
	if (e.sop) {
		const { body, revision } = e.sop;
		const name = [
			body.code || "SOP",
			body.title,
			"v" + revision
		].join(" · ");
		const parts = markdownPreview(body, sectionNames(zh), zh).filter((_, i) => body.sections[i]?.trim() || body.blocks.some((b) => b.section === i) || i === 13 && body.refs.length);
		const meta = [
			body.domain,
			body.project,
			body.method
		].filter(Boolean).join(" · ");
		const ref = body.designRef;
		const figures = ref ? [ref.snapshot?.name || ref.designId] : (body.designs ?? []).map((d) => d.label);
		const designs = figures.length ? section(zh ? "设计附件" : "Design attachments", figures.join(" · ")) : "";
		docs.push({
			path: sopPath,
			name,
			text: [
				"# " + name,
				meta,
				...parts,
				designs
			].filter(Boolean).join("\n\n")
		});
	}
	return docs;
}
// src/data/designFile.ts
const designExtensions = [
	"plate",
	"gel",
	"flow"
];
const isDesignFile = (path) => designExtensions.some((ext) => path.toLowerCase().endsWith("." + ext));
function encodeDesign(design) {
	const { id, name, kind, updated, created, pinned, ownerId, participantIds, file, ...data } = design;
	return JSON.stringify({
		version: 1,
		kind,
		id,
		name,
		createdAt: new Date(created ?? updated).toISOString(),
		updatedAt: new Date(updated).toISOString(),
		data
	}, null, 2) + "\n";
}
function readDesign(raw, path) {
	const input = JSON.parse(raw);
	if (!isDesignFile(path) || input.kind !== path.split(".").pop()?.toLowerCase()) throw Error("format");
	const legacy = input.schemaVersion === 1 && input.version === void 0;
	if (!legacy && input.version !== 1) throw Error("version");
	const { schemaVersion, ...flat } = input;
	const data = legacy ? flat : input.data;
	const updated = legacy ? input.updated : Date.parse(input.updatedAt);
	const created = legacy ? updated : Date.parse(input.createdAt);
	if (!Number.isFinite(updated) || !Number.isFinite(created) || typeof input.id !== "string" || !input.id.trim() || !data || !Array.isArray(data.labels) || !data.labels.length || data.rows * data.cols > 1e5) throw Error("format");
	const d = parseDesigns(JSON.stringify([{
		...data,
		id: input.id,
		name: input.name,
		kind: input.kind,
		updated,
		created,
		ownerId: localOwner.id,
		pinned: false
	}]))[0];
	if (d.labels.some((l) => [
		l.concentration,
		l.note,
		l.numeratorUnit,
		l.denominatorUnit,
		l.stockUnit
	].some((v) => v !== void 0 && typeof v !== "string")) || d.plate && [
		d.plate.code,
		d.plate.date,
		d.plate.owner
	].some((v) => v !== void 0 && typeof v !== "string")) throw Error("format");
	delete d.file;
	delete d.participantIds;
	return d;
}
// src/host/designFiles.js
const maxBytes = 16777216;
const conflict = () => {
	throw Error("conflict");
};
const key = (file) => JSON.stringify([file.projectId, file.experimentId]);
const extension = (d) => d.kind === "doc" ? "md" : d.kind;
const filename$1 = (d) => (d.name.normalize().replace(/[\x00-\x1f\\/:*?"<>|]/g, "-").replace(/^[. ]+|[. ]+$/g, "").slice(0, 70) || "Design") + "." + extension(d);
function availablePath(dir, name, kind, original) {
	let target = join(dir, name);
	for (let n = 2; target !== original && existsSync(target); n++) target = join(dir, name.replace(/\.[^.]+$/, " (" + n + ")." + kind));
	return target;
}
function temporaryDesign(root, design) {
	const dir = join(root, "tmp");
	mkdirSync(dir, {
		recursive: true,
		mode: 448
	});
	if (!lstatSync(dir).isDirectory() || realpathSync(dir) !== dir) throw Error("工作区 tmp 目录不可用，请检查目录或符号链接。");
	const target = availablePath(dir, filename$1(design), design.kind);
	const text = encodeDesign(design);
	readDesign(text, target);
	writeFileSync(target, text, {
		flag: "wx",
		mode: 384
	});
	if (encodeDesign(readDesign(readFileSync(target, "utf8"), target)) !== text) throw Error("临时文件回读失败，请核对工作区 tmp 目录。");
	return {
		scope: "temporary",
		path: "tmp/" + basename(target)
	};
}
const rawIndex = (db) => JSON.parse(db.prepare("SELECT body FROM tracker_data WHERE key=?").get("transo.experiment-tracker.design.v1")?.body ?? "null");
function folders$1(db, registry) {
	const result = /* @__PURE__ */ new Map();
	function add(base, file, relative) {
		if (!base) return;
		let dir = base;
		for (const part of relative.split("/")) {
			dir = join(dir, part);
			if (existsSync(dir) && !lstatSync(dir).isDirectory()) return;
		}
		result.set(key(file), {
			dir,
			file,
			relative
		});
	}
	add(realpathSync(dirname(db.location())), {}, "designs");
	const projects = /* @__PURE__ */ new Map(), codes = /* @__PURE__ */ new Map();
	const rows = (prefix) => db.prepare("SELECT body FROM tracker_data WHERE key GLOB ?").all(prefix + "*");
	for (const row of rows(projectPrefix())) try {
		const p = JSON.parse(row.body);
		const base = p.workspaceId && registry?.get(p.workspaceId)?.path;
		if (!base || realpathSync(p.path) !== base) continue;
		projects.set(p.id, base);
		codes.set(p.code, p.id);
		add(base, { projectId: p.id }, "designs");
	} catch {}
	const experiments = db.prepare(`SELECT json_extract(body,'$.id') AS id, json_extract(body,'$.code') AS code,
    json_extract(body,'$.project') AS project FROM tracker_data WHERE key GLOB ? AND json_valid(body)`);
	for (const e of experiments.all(experimentPrefix + "*")) if (/^[A-Z]{4}-\d{4}$/.test(e.code)) add(projects.get(e.project), {
		projectId: e.project,
		experimentId: e.id
	}, "experiments/" + e.code + "/designs");
	for (const { id, code } of db.prepare("SELECT id,code FROM retired_codes WHERE kind='experiment'").all()) {
		const projectId = codes.get(code.slice(0, 4));
		if (projectId && /^[A-Z]{4}-\d{4}$/.test(code)) add(projects.get(projectId), {
			projectId,
			experimentId: id
		}, "experiments/" + code + "/designs");
	}
	return result;
}
function entry(d) {
	const { id, file, pinned, ownerId, participantIds, notes, rows, cols, marks, rowNames, colNames, ...rest } = d;
	return {
		id,
		code: d.code,
		file,
		pinned,
		ownerId,
		participantIds,
		...d.kind === "doc" && { doc: rest }
	};
}
function inspectDesigns(db, registry) {
	const index = rawIndex(db);
	const legacy = Array.isArray(index);
	const previous = index?.files ?? [];
	const retired = new Map(db.prepare("SELECT code,id FROM retired_codes WHERE kind='design'").all().map((row) => [row.code, row.id]));
	const byId = new Map(previous.map((d) => [d.id, d]));
	const roots = folders$1(db, registry);
	const found = /* @__PURE__ */ new Map(), issues = [];
	for (const { dir, file, relative } of roots.values()) {
		if (!existsSync(dir)) continue;
		let names;
		try {
			names = readdirSync(dir);
		} catch {
			issues.push(relative);
			continue;
		}
		for (const name of names) {
			if (name.startsWith(".")) continue;
			const path = relative + "/" + name;
			const doc = name.endsWith(".md") && previous.find((d) => d.doc && key(d.file) === key(file) && d.file.path === path);
			if (!doc && !isDesignFile(name)) continue;
			try {
				const full = join(dir, name);
				const stat = lstatSync(full);
				if (!stat.isFile() || stat.size > maxBytes) throw Error();
				const text = readFileSync(full, "utf8");
				const d = doc ? {
					...doc.doc,
					rows: 0,
					cols: 0,
					marks: [],
					rowNames: [],
					colNames: [],
					id: doc.id,
					notes: text
				} : readDesign(text, name);
				if (retired.has(d.code) && retired.get(d.code) !== d.id) throw Error("duplicate-code");
				const old = byId.get(d.id);
				if (found.has(d.id)) {
					found.set(d.id, null);
					throw Error();
				}
				found.set(d.id, {
					...d,
					ownerId: old?.ownerId ?? d.ownerId,
					...old?.participantIds && { participantIds: old.participantIds },
					pinned: old?.pinned ?? false,
					file: {
						...file,
						path
					}
				});
			} catch {
				issues.push(path);
			}
		}
	}
	const missing = previous.filter((d) => !found.get(d.id));
	for (const d of missing) issues.push(d.file.path);
	const items = previous.map((d) => found.get(d.id)).filter(Boolean);
	for (const [id, d] of found) if (d && !byId.has(id)) items.push(d);
	return {
		roots,
		items,
		missing,
		issues,
		legacy,
		index
	};
}
function retireDesign(db, { id, code }) {
	if (code) db.prepare("INSERT OR IGNORE INTO retired_codes VALUES('design',?,?)").run(code, id);
}
function reservedDesignCodes(db) {
	const index = rawIndex(db);
	return [...db.prepare("SELECT id,code FROM retired_codes WHERE kind='design'").all(), ...(index?.files ?? []).filter((d) => d.code).map(({ id, code }) => ({
		id,
		code
	}))];
}
function forgetMovedDesigns(db, projectId, paths) {
	const index = rawIndex(db);
	if (!index?.files || !paths.length) return;
	index.files = index.files.filter((d) => {
		if (d.file.projectId !== projectId || !paths.includes(d.file.path)) return true;
		retireDesign(db, d);
		return false;
	});
	db.prepare("UPDATE tracker_data SET body=? WHERE key=?").run(JSON.stringify(index), designKey);
}
function storeIndex(db, items, missing) {
	const files = [...items.map(entry), ...missing];
	const previous = rawIndex(db)?.files ?? [];
	const codes = new Map(files.map((d) => [d.id, d.code]));
	for (const old of previous) if (old.code !== codes.get(old.id)) retireDesign(db, old);
	const current = new Map(files.map((d) => [d.id, d.file]));
	const changes = /* @__PURE__ */ new Map();
	for (const { id, file } of previous) {
		const next = current.get(id);
		if (!file.projectId || next && (next.projectId !== file.projectId || next.path === file.path)) continue;
		if (!changes.has(file.projectId)) changes.set(file.projectId, /* @__PURE__ */ new Map());
		changes.get(file.projectId).set(file.path, next?.path);
	}
	if (changes.size) {
		const update = db.prepare("UPDATE tracker_data SET body=? WHERE key=?");
		for (const row of db.prepare("SELECT key,body FROM tracker_data WHERE key GLOB ? OR key GLOB ?").all(projectPrefix() + "*", experimentPrefix + "*")) {
			const data = JSON.parse(row.body);
			const paths = changes.get(data.project ?? data.id);
			if (!paths) continue;
			let modified = false;
			for (const item of data.history ?? [data]) {
				if (!item.files?.some((path) => paths.has(path))) continue;
				item.files = [...new Set(item.files.map((path) => paths.has(path) ? paths.get(path) : path).filter(Boolean))];
				modified = true;
			}
			if (modified) update.run(JSON.stringify(data), row.key);
		}
	}
	const body = JSON.stringify({ files });
	db.prepare("INSERT OR REPLACE INTO tracker_data VALUES(?,?)").run(designKey, body);
}
function writeDesigns(db, registry, designs, undo, cleanup, expected, appendOnly = false) {
	const { roots, items, missing, legacy, index } = inspectDesigns(db, registry);
	const prior = new Map(items.map((d) => [d.id, d]));
	if (expected !== void 0 && !legacy && !isDeepStrictEqual(JSON.parse(JSON.stringify(items)), JSON.parse(expected ?? "[]"))) conflict();
	if (legacy && expected !== void 0) conflict();
	const reserved = new Map(reservedDesignCodes(db).map((d) => [d.code, d.id]));
	for (const d of items) reserved.set(d.code, d.id);
	if (appendOnly) {
		designs = designs.filter((d) => !prior.has(d.id));
		if (new Set(items.map((d) => d.code)).size !== items.length) conflict();
		numberDesigns(designs, reserved.keys());
	}
	const next = /* @__PURE__ */ new Map();
	for (const input of designs) {
		const d = { ...input };
		if (!d.id || next.has(d.id) || missing.some((m) => m.id === d.id)) conflict();
		if (reserved.has(d.code) && reserved.get(d.code) !== d.id) throw Error("duplicate-code");
		const old = prior.get(d.id);
		if (legacy && old && encodeDesign(old) !== encodeDesign(d)) conflict();
		const folder = roots.get(key(old?.file ?? d.file ?? {}));
		if (!folder || old && old.kind !== d.kind) conflict();
		const { dir, file, relative } = folder;
		const original = old && join(dir, basename(old.file.path));
		const target = availablePath(dir, old && old.name === d.name ? basename(old.file.path) : filename$1(d), extension(d), original);
		d.file = {
			...file,
			path: relative + "/" + basename(target)
		};
		d.created = old?.created ?? d.created ?? d.updated;
		if (old && old.pinned !== d.pinned) d.updated = old.updated;
		d.pinned ??= false;
		const text = d.kind === "doc" ? d.notes : encodeDesign(d);
		if (!old || target !== original || text !== (old.kind === "doc" ? old.notes : encodeDesign(old))) {
			if (Buffer.byteLength(text) > maxBytes) throw Error("invalid");
			mkdirSync(dir, {
				recursive: true,
				mode: 448
			});
			const temp = join(dir, "." + randomUUID());
			const removeTemp = () => {
				if (existsSync(temp)) unlinkSync(temp);
			};
			undo.push(removeTemp);
			writeFileSync(temp, text, {
				flag: "wx",
				mode: 384
			});
			if (readFileSync(temp, "utf8") !== text) throw Error("verify");
			if (d.kind !== "doc" && encodeDesign(readDesign(text, target)) !== text) throw Error("verify");
			if (original) stage(original, undo, cleanup);
			renameSync(temp, target);
			undo.push(() => unlinkSync(target));
		}
		next.set(d.id, d);
	}
	for (const old of items) if (!next.has(old.id)) {
		if (legacy || !index || expected === void 0) next.set(old.id, old);
		else stage(join(roots.get(key(old.file)).dir, basename(old.file.path)), undo, cleanup);
	}
	const saved = [...next.values()];
	storeIndex(db, saved, missing);
	return JSON.stringify(saved);
}
function stage(path, undo, cleanup) {
	const backup = join(dirname(path), "." + randomUUID());
	renameSync(path, backup);
	undo.push(() => renameSync(backup, path));
	cleanup.push(() => {
		if (existsSync(backup)) unlinkSync(backup);
	});
}
function designSnapshot(db, registry) {
	const { items, missing, index, legacy } = inspectDesigns(db, registry);
	if (legacy) return JSON.stringify(parseDesigns(JSON.stringify(index)));
	if (!index && !items.length) return null;
	if (JSON.stringify(index?.files) !== JSON.stringify([...items.map(entry), ...missing])) {
		db.exec("BEGIN IMMEDIATE");
		try {
			storeIndex(db, items, missing);
			db.exec("COMMIT");
		} catch (error) {
			db.exec("ROLLBACK");
			throw error;
		}
	}
	return JSON.stringify(items);
}
// src/host/experimentFiles.js
const outputLimit = 5e5;
const nameOK = (name) => typeof name === "string" && /^[^./\\:<>|?*"\x00-\x1f][^/\\:<>|?*"\x00-\x1f]{0,119}\.(csv|tsv|md|txt|json)$/iu.test(name);
const folders = ["raw", "analysis"];
function rootFor(project, registry) {
	const root = project.workspaceId && registry?.get(project.workspaceId)?.path;
	if (!root || realpathSync(project.path) !== root) throw Error("workspace");
	return root;
}
function outputPath(code, folder, name) {
	if (!/^[A-Z]{4}-\d{4}$/.test(code) || !folders.includes(folder) || !nameOK(name)) throw Error("Use raw or analysis and a plain .csv, .tsv, .txt, .json or .md filename.");
	return "experiments/" + code + "/" + folder + "/" + name;
}
function managedPath(path) {
	return /^(?:designs|experiments\/[^/]+\/(?:raw|analysis|designs))\//.test(path);
}
function outputs(db, project, registry, includeText = true, documents = false) {
	const root = rootFor(project, registry);
	const files = /* @__PURE__ */ new Map();
	function readDocument(path, locate, content) {
		try {
			const file = locate();
			if (!existsSync(file)) writeFileSync(file, content, {
				flag: "wx",
				mode: 384
			});
			const stat = lstatSync(file);
			if (stat.isFile() && stat.size <= 2097152 && realpathSync(file) === file) {
				const text = readFileSync(file, "utf8");
				files.set(path, {
					path,
					text,
					modified: stat.mtimeMs,
					divergent: text !== content
				});
			}
		} catch {}
	}
	if (documents) readDocument(projectPath, () => join(root, projectPath), projectMarkdown(project));
	for (const { body } of db.prepare("SELECT body FROM tracker_data WHERE key GLOB ?").all(experimentPrefix + "*")) {
		const e = JSON.parse(body);
		if (e.project !== project.id) continue;
		if (documents && e.code) for (const doc of experimentDocuments(e, true)) readDocument(documentPath(e.code, doc.path), () => documentFile(root, e.code, doc.path), doc.text);
		for (const path of e.files) {
			const [, code, folder, name] = path.split("/");
			if (code !== e.code || !folders.includes(folder) || !nameOK(name) || path !== outputPath(code, folder, name)) continue;
			const full = join(root, path);
			if (!existsSync(full) || realpathSync(full) !== full) continue;
			const stat = lstatSync(full);
			if (stat.isFile() && stat.size <= 5e5) files.set(path, {
				path,
				text: includeText ? readFileSync(full, "utf8") : void 0,
				modified: stat.mtimeMs
			});
		}
	}
	return [...files.values()];
}
function writeOutput(project, registry, code, { folder, name, text }, undo, keepExisting = false) {
	const path = outputPath(code, folder, name);
	if (typeof text !== "string" || !text.trim()) throw Error("Output text must not be empty.");
	if (Buffer.byteLength(text) > 5e5) throw Error("Output exceeds 500000 UTF-8 bytes. Stop and report the size limit.");
	const dir = experimentFolder(rootFor(project, registry), code, folder);
	const file = join(dir, name);
	if (existsSync(file)) {
		if (!lstatSync(file).isFile()) throw Error("Output path conflict: target is not a regular file.");
		if (!keepExisting && readFileSync(file, "utf8") !== text) throw Error("Output conflict: " + path + " exists with different content. Not overwritten. Stop and report.");
	} else {
		writeFileSync(file, text, {
			flag: "wx",
			mode: 384
		});
		undo.push(() => unlinkSync(file));
		if (readFileSync(file, "utf8") !== text) throw Error("verify");
	}
	return path;
}
function experimentFolder(root, code, ...parts) {
	if (!/^[A-Z]{4}-\d{4}$/.test(code)) throw Error("invalid");
	let dir = root;
	for (const part of [
		"experiments",
		code,
		...parts
	]) {
		dir = join(dir, part);
		if (!existsSync(dir)) mkdirSync(dir, { mode: 448 });
		if (!lstatSync(dir).isDirectory() || realpathSync(dir) !== dir) throw Error("workspace");
	}
	return dir;
}
function documentFile(root, code, suffix) {
	return join(experimentFolder(root, code), suffix);
}
function syncDocuments(project, registry, e, previous, undo, cleanup) {
	if (!project.workspaceId || !registry?.get || !e.code) return;
	const before = new Map(previous ? experimentDocuments(previous, true).map((d) => [d.path, d.text]) : []);
	const after = new Map(experimentDocuments(e, true).map((d) => [d.path, d.text]));
	for (const suffix of /* @__PURE__ */ new Set([...before.keys(), ...after.keys()])) {
		const text = after.get(suffix);
		if (text === before.get(suffix)) continue;
		saveDocument(documentFile(rootFor(project, registry), e.code, suffix), before.get(suffix), text, undo, cleanup);
	}
}
function syncProjectDocument(project, registry, previous, undo, cleanup) {
	if (!project.workspaceId || !registry?.get) return;
	const before = previous?.id ? projectMarkdown(previous) : void 0;
	const text = projectMarkdown(project);
	if (text === before) return;
	saveDocument(join(rootFor(project, registry), projectPath), before, text, undo, cleanup, true);
}
function saveDocument(file, previous, text, undo, cleanup, keepExisting = false) {
	if (existsSync(file)) {
		const stat = lstatSync(file);
		const existing = stat.isFile() && stat.size <= 2097152 ? readFileSync(file, "utf8") : null;
		if (existing === text) return;
		if (existing !== previous) {
			if (keepExisting) return;
			throw Error("document-conflict");
		}
		stage(file, undo, cleanup);
	}
	if (text !== void 0) {
		writeFileSync(file, text, {
			flag: "wx",
			mode: 384
		});
		undo.push(() => unlinkSync(file));
	}
}
// src/host/projectProtocols.js
const digest = (text) => createHash("sha256").update(text).digest("hex");
const filename = (code) => "protocols/" + code + ".md";
function locate(db, registry, { projectId, code }, create = false) {
	if (!validCode(code)) throw Error("invalid");
	const row = db.prepare("SELECT body FROM tracker_data WHERE key=?").get(projectPrefix() + projectId);
	if (!row) throw Error("workspace");
	const root = rootFor(JSON.parse(row.body), registry);
	const dir = join(root, "protocols");
	if (create && !existsSync(dir)) mkdirSync(dir, { mode: 448 });
	if (!lstatSync(dir).isDirectory() || realpathSync(dir) !== dir) throw Error("workspace");
	return join(root, filename(code));
}
function render({ title, code, sections: content, ...attributes }) {
	const defaults = emptyBody(title);
	const extra = Object.fromEntries(Object.entries(attributes).filter(([key, value]) => JSON.stringify(value) !== JSON.stringify(defaults[key])));
	const lines = ["# " + code + " · " + title];
	if (Object.keys(extra).length) lines.push("<!-- transo-sop " + JSON.stringify(extra).replaceAll("<", "\\u003c").replaceAll(">", "\\u003e") + " -->");
	content.forEach((text, i) => {
		if (text) lines.push("## `" + String(i).padStart(2, "0") + "` " + sections[i], text);
	});
	return lines.join("\n\n") + "\n";
}
function parse(text, code) {
	const header = /^# ([A-Z0-9]+) · (.+)\n+(?:<!-- transo-sop (.+) -->\n+)?/.exec(text);
	if (!header || header[1] !== code) throw Error("document-conflict");
	const body = emptyBody(header[2]);
	if (header[3]) {
		const extra = JSON.parse(header[3]);
		for (const key of [
			...Object.keys(body),
			"designRef",
			"cover"
		]) if (key !== "sections" && key !== "title" && Object.hasOwn(extra, key)) body[key] = extra[key];
	}
	body.code = code;
	const source = text.slice(header[0].length);
	const headings = [...source.matchAll(/^## `(\d\d)` (.+)$/gm)].filter((m) => sections[Number(m[1])] === m[2]);
	if (source && headings[0]?.index !== 0) throw Error("document-conflict");
	headings.forEach((match, i) => {
		const index = Number(match[1]);
		if (body.sections[index]) throw Error("document-conflict");
		const next = headings[i + 1];
		body.sections[index] = source.slice(match.index + match[0].length, next?.index).replace(/^\n\n?/, "").replace(next ? /\n\n?$/ : /\n$/, "");
	});
	safeBody(body);
	return body;
}
function readProjectProtocol(db, registry, index) {
	const file = locate(db, registry, index);
	const stat = lstatSync(file);
	if (!stat.isFile() || stat.size > 19e6) throw Error("document-conflict");
	const text = readFileSync(file, "utf8");
	return {
		body: parse(text.replaceAll("\r\n", "\n"), index.code),
		text,
		hash: digest(text),
		updated: stat.mtimeMs,
		file: {
			projectId: index.projectId,
			path: filename(index.code)
		}
	};
}
function saveProjectProtocol(db, registry, projectId, body, previous, revision) {
	const id = previous?.id || randomUUID();
	const index = {
		projectId,
		code: body.code
	};
	const undo = [], cleanup = [];
	db.exec("BEGIN IMMEDIATE");
	try {
		let before;
		if (previous) {
			const ref = JSON.parse(previous.body);
			if (ref.code !== body.code || previous.revision !== revision || previous.archived) throw Error("conflict");
			if (!ref.sections) {
				before = readProjectProtocol(db, registry, ref);
				if (before.hash !== ref.hash) throw Error("conflict");
			}
		}
		const text = render(body);
		if (Buffer.byteLength(text) > 2097152) throw Error("size");
		const path = locate(db, registry, index, !before);
		if (!before && existsSync(path)) throw Error("document-conflict");
		saveDocument(path, before?.text, text, undo, cleanup);
		const check = readProjectProtocol(db, registry, index);
		if (check.text !== text || check.body.title !== body.title || check.body.sections.some((value, i) => value !== body.sections[i].replaceAll("\r\n", "\n"))) throw Error("document-conflict");
		const value = JSON.stringify({
			...index,
			hash: check.hash
		});
		const updated = Date.now();
		if (!previous) db.prepare("INSERT INTO templates(id,revision,body,updated) VALUES(?,1,?,?)").run(id, value, updated);
		else if (!db.prepare("UPDATE templates SET body=?,updated=?,revision=revision+1 WHERE id=? AND revision=? AND archived=0").run(value, updated, id, revision).changes) throw Error("conflict");
		db.exec("COMMIT");
		for (const remove of cleanup) try {
			remove();
		} catch {}
		return {
			id,
			code: body.code,
			revision: (previous?.revision ?? 0) + 1,
			updated,
			file: check.file
		};
	} catch (error) {
		db.exec("ROLLBACK");
		for (const revert of undo.reverse()) revert();
		throw error;
	}
}
// src/data/planning.ts
function validEndpoint(address) {
	try {
		const url = new URL(address);
		return !url.username && !url.password && !url.hash && (url.protocol === "https:" || url.protocol === "http:" && [
			"localhost",
			"127.0.0.1",
			"[::1]"
		].includes(url.hostname));
	} catch {
		return false;
	}
}
function isTimer(value) {
	const t = value;
	return !!t && typeof t.id === "string" && typeof t.ownerId === "string" && typeof t.runId === "string" && typeof t.name === "string" && typeof t.sound === "boolean" && (!t.webhook || typeof t.webhook === "string" && validEndpoint(t.webhook)) && (t.changedAt === void 0 || Number.isSafeInteger(t.changedAt)) && (t.todoId === void 0 || typeof t.todoId === "string") && (!t.experimentId || typeof t.experimentId === "string") && [
		"running",
		"paused",
		"ready",
		"finished"
	].includes(t.state) && Number.isSafeInteger(t.duration) && t.duration > 0 && Number.isSafeInteger(t.deadline) && Math.abs(t.deadline) < 864e13 && Number.isSafeInteger(t.remaining) && t.remaining >= 0 && t.remaining <= t.duration;
}
const pad = (v) => String(v).padStart(2, "0");
function localDate(d) {
	return [
		d.getFullYear(),
		pad(d.getMonth() + 1),
		pad(d.getDate())
	].join("-");
}
function localTime(d) {
	return localDate(d) + "T" + pad(d.getHours()) + ":" + pad(d.getMinutes());
}
function validRange(a) {
	const format = a.allDay ? localDate : localTime;
	const read = (s) => new Date(a.allDay ? s + "T12:00" : s);
	return [a.start, a.end].every((s) => typeof s === "string" && format(read(s)) === s) && a.start < a.end;
}
function parseAppointments(raw) {
	const list = JSON.parse(raw);
	if (!Array.isArray(list) || !list.every((a) => a && typeof a.id === "string" && typeof a.title === "string" && typeof a.notes === "string" && typeof a.allDay === "boolean" && (a.ownerId === void 0 || typeof a.ownerId === "string") && (!a.participantIds || Array.isArray(a.participantIds)) && validRange(a))) return null;
	return list.map((a) => ({
		...a,
		ownerId: a.ownerId ?? localOwner.id
	}));
}
function parseTodos(raw) {
	const rows = JSON.parse(raw);
	if (!Array.isArray(rows) || !rows.every((r) => r && typeof r.id === "string" && typeof r.title === "string" && typeof r.date === "string" && typeof r.ownerId === "string" && (!r.completed || typeof r.completed === "string"))) return null;
	return rows;
}
const shared = {
	current: "localStorage",
	authority: "server",
	scope: "workspace"
};
const identity = {
	...shared,
	current: "planned"
};
const device = {
	current: "localStorage",
	authority: "local",
	scope: "private",
	scope: "device"
};
({ ...identity }), { ...identity }, { ...identity }, { ...shared }, { ...identity }, { ...shared }, { ...device }, { ...device };
// src/data/projectStore.ts
const prefix = projectPrefix();
function restoreProjects(rows, defaults) {
	const projects = new Map(defaults.map((p) => [p.id, p]));
	for (const [key, raw] of rows) {
		if (!key?.startsWith(prefix)) continue;
		const id = key.slice(prefix.length);
		try {
			const p = JSON.parse(raw);
			if (!p || p.responsible !== void 0 && typeof p.responsible !== "string") continue;
			const existing = projects.get(id);
			if (existing) projects.set(id, {
				...existing,
				responsible: p.responsible
			});
			else if (p.id === id && p.ownerId === localOwner.id && typeof p.name === "string" && typeof p.path === "string" && (p.workspaceId === void 0 || typeof p.workspaceId === "string" && !!p.workspaceId) && (p.memberNames === void 0 || Array.isArray(p.memberNames) && p.memberNames.every((name) => typeof name === "string" && name.trim())) && typeof p.intro === "string" && Array.isArray(p.history) && p.history.length && p.history.every((r) => Number.isFinite(r.time) && Math.abs(r.time) < 864e13 && [
				"planning",
				"running",
				"review",
				"completed",
				"stopped"
			].includes(r.stage) && typeof r.conclusion === "string" && Array.isArray(r.files) && r.files.every((s) => typeof s === "string") && Array.isArray(r.evidence) && r.evidence.every((s) => typeof s === "string"))) projects.set(id, {
				...p,
				updated: Number.isFinite(p.updated) ? p.updated : p.history.at(-1).time
			});
		} catch {}
	}
	return [...projects.values()];
}
// src/data/care.ts
function nextRackCode(racks, kind) {
	const used = new Set(racks.map((r) => r.code?.toUpperCase()));
	const prefix = kind === "animal" ? "AN-" : "CL-";
	let index = 1;
	while (used.has(prefix + String(index).padStart(3, "0"))) index++;
	return prefix + String(index).padStart(3, "0");
}
function parseRegistry(raw) {
	if (raw === null) return {
		racks: [],
		records: []
	};
	const db = JSON.parse(raw);
	const strings = (...values) => values.every((v) => typeof v === "string");
	const valid = (r) => r.id && typeof r.id === "string" && (r.kind === "animal" || r.kind === "cell");
	if (!Array.isArray(db.racks) || !Array.isArray(db.records) || !db.racks.every((r) => valid(r) && strings(r.name) && (r.code === void 0 || strings(r.code)) && [r.rows, r.columns].every((n) => Number.isInteger(n) && n >= 1 && n <= 24)) || !db.records.every((i) => valid(i) && strings(i.code, i.name, i.responsible, i.rack, i.slot, i.note) && (i.project === void 0 || typeof i.project === "string") && typeof i.archived === "boolean" && Array.isArray(i.history) && i.history.every((e) => Number.isFinite(e.time) && strings(e.location) && [
		"create",
		"edit",
		"move",
		"archive",
		"restore"
	].includes(e.action)))) throw Error("storage");
	for (const rack of db.racks) if (!rack.code?.trim()) rack.code = nextRackCode(db.racks, rack.kind);
	return db;
}
// src/host/repository.js
const strings = (a) => Array.isArray(a) && a.every((s) => typeof s === "string");
const entries = (a) => Array.isArray(a) && a.every((e) => Number.isFinite(e.time) && typeof e.text === "string" && (!e.pictures || Array.isArray(e.pictures) && e.pictures.every((p) => typeof p.name === "string" && /^\/api\/transo-experiment-tracker\/images\?id=[\da-f-]{36}\.(png|jpeg|webp|gif)$/.test(p.src))));
function decode(key, raw) {
	if (typeof raw !== "string") throw Error("invalid");
	if (key === careKey) return parseRegistry(raw);
	if (key === "transo.experiment-tracker.calendar.v1") return parseAppointments(raw);
	if (key === "transo.experiment-tracker.todos.v1") return parseTodos(raw);
	if (key === "transo.experiment-tracker.design.v1.gel-templates") return parseTemplates(raw);
	if (key === "transo.experiment-tracker.design.v1") return parseDesigns(raw);
	const value = JSON.parse(raw);
	if (key === "transo.experiment-tracker.timers.v1" && Array.isArray(value) && value.every(isTimer)) return value;
	if (key.startsWith(projectPrefix()) && key.length > projectPrefix().length) {
		if (value && !Array.isArray(value) && typeof value === "object" && Object.keys(value).every((k) => k === "responsible" && typeof value[k] === "string")) return value;
		return restoreProjects(/* @__PURE__ */ new Map([[key, raw]]), [])[0];
	}
	if (key.startsWith(experimentPrefix) && key === experimentPrefix + value.id && value.ownerId === localOwner.id && value.id && value.project && strings([
		value.id,
		value.project,
		value.name,
		value.goal,
		value.deliverable,
		value.start,
		value.end,
		value.plan,
		value.summary,
		value.report
	]) && [
		0,
		1,
		2,
		3,
		4
	].includes(value.status) && Number.isFinite(value.updated) && Number.isFinite(value.progress) && value.progress >= 0 && value.progress <= 100 && strings(value.phases) && strings(value.files) && (!value.sop || typeof value.sop.id === "string" && Number.isSafeInteger(value.sop.revision) && value.sop.revision > 0 && safeBody(value.sop.body)) && entries(value.logs) && entries(value.events) && Array.isArray(value.materials) && value.materials.every((m) => strings([
		m.name,
		m.code,
		m.locationText,
		m.unit
	]) && Array.isArray(m.allocations) && m.allocations.length <= value.phases.length && m.allocations.every((a) => a === null || Number.isFinite(a.qty) && typeof a.ready === "boolean"))) return value;
	return null;
}
function repository(open, registry) {
	const rawRead = (key) => open().prepare("SELECT body FROM tracker_data WHERE key=?").get(key)?.body ?? null;
	let failed = false;
	function read(key) {
		const raw = rawRead(key);
		if (key !== "transo.experiment-tracker.design.v1") return raw;
		failed = false;
		if (raw?.trimStart().startsWith("[")) try {
			write({ [key]: raw });
		} catch {
			failed = true;
			return raw;
		}
		return designSnapshot(open(), registry?.());
	}
	const snapshot = (designs = read(designKey)) => {
		const result = Object.fromEntries(open().prepare("SELECT key,body FROM tracker_data").all().map((r) => [r.key, r.body]));
		if (designs !== null) result[designKey] = designs;
		return result;
	};
	const imported = () => open().prepare("SELECT key FROM tracker_imports").all().map((r) => r.key);
	function write(rows, importing = false, expected, examples = false) {
		const db = open();
		const undo = [], cleanup = [];
		const links = /* @__PURE__ */ new Map();
		function checkAdded(projectId, files, previous = []) {
			if (importing || examples) return;
			for (const path of files) {
				if (!managedPath(path) || previous.includes(path)) continue;
				if (!links.has(projectId)) links.set(projectId, /* @__PURE__ */ new Set());
				links.get(projectId).add(path);
			}
		}
		const skipped = [];
		const saved = {};
		const insert = db.prepare("INSERT INTO tracker_data VALUES(?,?) ON CONFLICT(key) DO UPDATE SET body=excluded.body");
		const get = db.prepare("SELECT body FROM tracker_data WHERE key=?");
		const done = db.prepare("SELECT 1 FROM tracker_imports WHERE key=?");
		const mark = db.prepare("INSERT OR IGNORE INTO tracker_imports VALUES(?)");
		db.exec("BEGIN IMMEDIATE");
		try {
			for (const [key, raw] of Object.entries(rows)) {
				if (importing && (!isLegacyKey(key) || done.get(key))) continue;
				if (key !== "transo.experiment-tracker.design.v1" && expected !== void 0 && (get.get(key)?.body ?? null) !== expected) throw Error("conflict");
				const prior = importing && get.get(key);
				if (prior && key !== "transo.experiment-tracker.todos.v1") {
					mark.run(key);
					continue;
				}
				let body, data, documents;
				try {
					data = decode(key, raw);
					if (!data) throw Error();
					if (key.startsWith(projectPrefix()) && data.id) {
						const existing = JSON.parse(get.get(key)?.body ?? "null");
						data.code = existing?.code ?? projectCode(db, data.code);
						checkAdded(data.id, data.history.flatMap((h) => h.files), existing?.history?.flatMap((h) => h.files));
					}
					if (key.startsWith(experimentPrefix)) {
						const project = JSON.parse(get.get(projectPrefix() + data.project)?.body ?? "null");
						if (!project?.id) throw Error();
						const existing = JSON.parse(get.get(key)?.body ?? "null");
						if (!existing && db.prepare("SELECT 1 FROM retired_codes WHERE kind='experiment' AND id=?").get(data.id)) throw Error("conflict");
						if (existing && existing.project !== data.project) throw Error();
						if (existing && sopLocked(existing) && !isDeepStrictEqual(existing.sop ?? null, data.sop ?? null)) throw Error("conflict");
						if (!existing && (isClosed(project.history.at(-1).stage) || !data.name.trim())) throw Error();
						if (!existing || existing.start !== data.start || existing.end !== data.end) {
							if (!validRange({
								start: data.start,
								end: data.end,
								allDay: false
							})) throw Error("schedule");
						}
						if (examples && data.sop) {
							const { id, revision, body } = data.sop;
							if (!db.prepare("SELECT 1 FROM templates WHERE id=?").get(id)) {
								const codes = protocolCodes(db);
								if (!body.code || codes.includes(body.code)) body.code = protocolCodeAllocator(codes)();
								db.prepare("INSERT INTO templates(id,revision,body,updated) VALUES(?,?,?,?)").run(id, revision, JSON.stringify(body), data.updated);
							}
						}
						const code = existing?.code ?? nextExperimentCode(db, project.code);
						if (examples && data.code !== code) throw Error("conflict");
						data.code = code;
						if (!importing && project.workspaceId) documents = {
							project,
							existing
						};
						if (!importing && !examples && data.status === 3) data.progress = 100;
						checkAdded(project.id, data.files, existing?.files);
					}
					if (prior) {
						const existing = JSON.parse(prior.body);
						const ids = new Set(existing.map((t) => t.id));
						data = [...existing, ...data.filter((t) => !ids.has(t.id))];
					}
					body = JSON.stringify(data);
				} catch (error) {
					if (!importing && [
						"duplicate-code",
						"sequence-full",
						"schedule",
						"conflict"
					].includes(error.message)) throw error;
					if (!importing) throw Error("invalid");
					skipped.push(key);
					continue;
				}
				if (key.startsWith(projectPrefix()) && !importing) {
					const previous = JSON.parse(get.get(key)?.body ?? "null");
					if (previous?.id && !data.id) throw Error("conflict");
					if (previous?.workspaceId && (previous.workspaceId !== data.workspaceId || previous.path !== data.path)) throw Error("conflict");
					if (data.workspaceId && !previous) {
						if (db.prepare(`
              SELECT 1 FROM tracker_data WHERE instr(key, ?) = 1 AND json_valid(body)
                AND (json_extract(body, '$.workspaceId') = ? OR json_extract(body, '$.path') = ?)
            `).get(projectPrefix(), data.workspaceId, data.path)) throw Error("conflict");
					}
					if (data.workspaceId) syncProjectDocument(data, registry?.(), previous, undo, cleanup);
				}
				if (documents) syncDocuments(documents.project, registry?.(), data, documents.existing, undo, cleanup);
				if (key === "transo.experiment-tracker.design.v1") body = writeDesigns(db, registry?.(), data, undo, cleanup, expected, examples);
				else insert.run(key, body);
				if (importing) mark.run(key);
				saved[key] = body;
			}
			for (const [id, paths] of links) {
				const project = JSON.parse(get.get(projectPrefix() + id).body);
				const workspaces = registry?.();
				const available = new Set(outputs(db, project, workspaces, false).map((file) => file.path));
				if ([...paths].some((path) => path.includes("designs/"))) {
					for (const d of inspectDesigns(db, workspaces).items) if (d.file.projectId === id) available.add(d.file.path);
				}
				for (const path of paths) if (!available.has(path)) throw Error("Unknown output in this project: " + path);
			}
			db.exec("COMMIT");
			return {
				saved,
				skipped
			};
		} catch (err) {
			db.exec("ROLLBACK");
			cleanup.length = 0;
			for (const restore of undo.reverse()) restore();
			throw err;
		} finally {
			for (const remove of cleanup) try {
				remove();
			} catch {}
		}
	}
	return {
		reservedDesigns: () => reservedDesignCodes(open()),
		read,
		snapshot,
		imported,
		write,
		migrationFailed: () => failed
	};
}
// src/host/maintenance.js
const lists = /* @__PURE__ */ new Map([
	[calendarKey, "appointments"],
	[todoKey, "todos"],
	[timerKey, "timers"],
	[designKey, "designs"],
	[templateKey, "markers"]
]);
function exportTracker(db, registry) {
	const data = {};
	for (const { key, body } of db.prepare("SELECT * FROM tracker_data").all()) {
		if (key === "transo.experiment-tracker.design.v1" && !Array.isArray(JSON.parse(body))) {
			const { items, issues } = inspectDesigns(db, registry);
			data[key] = items;
			if (issues.length) data.designFileIssues = issues;
			continue;
		}
		const value = JSON.parse(body);
		data[key] = key === "transo.experiment-tracker.timers.v1" ? value.map(({ webhook, ...timer }) => timer) : value;
	}
	return {
		version: 1,
		retiredCodes: db.prepare("SELECT kind,code,id FROM retired_codes").all(),
		data,
		templates: db.prepare("SELECT * FROM templates").all().map((row) => {
			const index = JSON.parse(row.body);
			if (!index.projectId || index.sections) return {
				...row,
				body: index
			};
			try {
				const { body, file } = readProjectProtocol(db, registry, index);
				return {
					...row,
					body,
					file
				};
			} catch {
				return {
					...row,
					body: index,
					missing: true
				};
			}
		}),
		favorites: db.prepare("SELECT id FROM favorites").all().map((r) => r.id),
		migrationKeys: db.prepare("SELECT key FROM tracker_imports").all().map((r) => r.key)
	};
}
function checkTracker(protocols, dir, report, fix, registry) {
	const db = protocols.open();
	const { counts, issues } = report;
	const issue = (check, id, message, severity = "error", fixed = false) => issues.push({
		check,
		entity: "tracker",
		id,
		message,
		severity,
		fixed
	});
	for (const row of db.prepare("PRAGMA integrity_check").all()) if (row.integrity_check !== "ok") issue("sqlite", databaseName, row.integrity_check);
	const projects = /* @__PURE__ */ new Map(), experiments = /* @__PURE__ */ new Map(), listsByKey = /* @__PURE__ */ new Map();
	let care = {
		racks: [],
		records: []
	};
	for (const { key, body } of db.prepare("SELECT * FROM tracker_data").all()) try {
		if (key === "transo.experiment-tracker.design.v1" && !Array.isArray(JSON.parse(body))) {
			const { items, issues } = inspectDesigns(db, registry);
			listsByKey.set(key, items);
			for (const path of new Set(issues)) issue("design-file", path, "设计文件缺失、格式异常或标识重复，已保留原记录");
			continue;
		}
		const record = decode(key, body);
		if (!record) throw Error();
		if (key.startsWith(projectPrefix())) {
			if (record.id) projects.set(record.id, record);
		} else if (key.startsWith(experimentPrefix)) experiments.set(record.id, record);
		else if (key === careKey) care = record;
		else if (lists.has(key)) listsByKey.set(key, JSON.parse(body));
	} catch {
		issue("record", key, "记录格式异常，原数据已保留");
	}
	Object.assign(counts, {
		projects: projects.size,
		experiments: experiments.size,
		logs: 0,
		images: 0,
		care: care.records.length,
		racks: care.racks.length,
		protocols: 0,
		favorites: 0
	});
	for (const { kind, count } of db.prepare("SELECT kind,count(*) AS count FROM lab_records GROUP BY kind").all()) if (kind !== "meta") counts[kind] = count;
	const seen = /* @__PURE__ */ new Set();
	for (const { kind, code, id } of db.prepare("SELECT * FROM retired_codes").all()) {
		if (kind === "design" && listsByKey.get("transo.experiment-tracker.design.v1")?.some((d) => d.id === id && d.code === code)) continue;
		seen.add(kind + "-code:" + code);
	}
	function unique(kind, value) {
		if (!value || seen.has(kind + ":" + value)) issue(kind, String(value), "编号为空或重复");
		seen.add(kind + ":" + value);
	}
	for (const [key, name] of lists) {
		const list = listsByKey.get(key) ?? [];
		counts[name] = list.length;
		for (const item of list) {
			unique(name, item.id);
			if (key === "transo.experiment-tracker.design.v1") unique("design-code", item.code);
		}
	}
	for (const p of projects.values()) {
		unique("project-code", p.code);
		if (!/^[A-Z]{4}$/.test(p.code ?? "")) issue("project-code", p.id, "项目编号异常");
	}
	for (const e of experiments.values()) {
		unique("experiment-code", e.code);
		const project = projects.get(e.project);
		if (!project) issue("experiment-project", e.code ?? e.id, "所属项目缺失");
		else if (!/^[A-Z]{4}-[0-9]{4}$/.test(e.code ?? "") || !e.code.startsWith(project.code)) issue("experiment-code", e.id, "实验编号与项目不匹配");
		if ((e.start.includes("T") || e.end.includes("T")) && !validRange({
			start: e.start,
			end: e.end,
			allDay: false
		})) issue("experiment-period", e.code ?? e.id, "实验计划起止时间异常");
		counts.logs += e.logs.length;
		for (const entry of e.logs) for (const pic of entry.pictures ?? []) {
			counts.images++;
			if (!existsSync(join(dir, "images", pic.src.split("?id=")[1]))) issue("log-image", e.id, "日志图片缺失");
		}
	}
	for (const p of projects.values()) for (const stage of p.history) for (const id of stage.evidence) if (experiments.get(id)?.project !== p.id) issue("project-evidence", p.id, "成果引用的实验缺失或不属于本项目");
	for (const item of listsByKey.get("transo.experiment-tracker.calendar.v1") ?? []) if (item.projectId && !/^P\d+$/.test(item.projectId) && !projects.has(item.projectId)) issue("appointment-project", item.id, "关联项目缺失", "warn");
	for (const key of [timerKey, todoKey]) for (const item of listsByKey.get(key) ?? []) {
		if (item.experimentId && !/^EXP-\d+$/.test(item.experimentId) && !experiments.has(item.experimentId)) issue("plan-experiment", item.id, "关联实验缺失", "warn");
		if (item.todoId && !seen.has("todos:" + item.todoId)) issue("timer-todo", item.id, "关联待办已删除", "warn");
	}
	const occupied = /* @__PURE__ */ new Set();
	for (const rack of care.racks) unique("rack", rack.id);
	for (const item of care.records) {
		unique("care", item.id);
		if (!item.rack && !item.slot) continue;
		const rack = care.racks.find((r) => r.id === item.rack);
		const pos = item.rack + "/" + item.slot;
		if (!rack || rack.kind !== item.kind || !/^([A-X])([1-9]\d*)$/.test(item.slot) || item.slot.charCodeAt(0) - 65 >= rack.rows || Number(item.slot.slice(1)) > rack.columns || occupied.has(pos)) issue("rack-slot", item.id, "架位无效或重复占用");
		occupied.add(pos);
	}
	const ids = new Set(protocols.builtins().map((p) => p.id));
	for (const row of db.prepare("SELECT * FROM templates").all()) {
		counts.protocols++;
		ids.add(row.id);
		try {
			const index = JSON.parse(row.body);
			const body = index.projectId && !index.sections ? readProjectProtocol(db, registry, index).body : safeBody(index);
			if (!validCode(body.code) || row.revision < 1 || ![0, 1].includes(row.archived)) throw Error();
			unique("protocol-code", body.code);
			const ref = body.designRef;
			if (ref && !ref.snapshot && !ref.designId.startsWith("builtin-") && !seen.has("designs:" + ref.designId)) issue("design-ref", row.id, "关联设计缺失，且未保存快照", "warn");
		} catch {
			issue("protocol", row.id, "模板格式或版本异常");
		}
	}
	for (const { id } of db.prepare("SELECT id FROM favorites").all()) {
		counts.favorites++;
		if (!ids.has(id)) issue("favorite", id, "收藏目标不存在，已保留引用", "warn");
	}
	if (fix && !issues.some((i) => i.check === "sqlite")) db.exec("REINDEX protocol_code");
	report.ok = issues.every((i) => i.severity !== "error" || i.fixed);
	return report;
}
// src/host/lab.js
const json$1 = (data, status = 200) => Response.json(data, {
	status,
	headers: { "cache-control": "no-store" }
});
function labService(protocols, options = {}) {
	const dir = options.directory ?? trackerDirectory;
	const legacy = options.legacyLabDir || process.env.LAB_MATERIALS_DATA_DIR || options.dataDir;
	const source = legacy ? resolve(legacy) : join(homedir(), ".transo", "lab-materials");
	const operator = options.operator || process.env.LAB_MATERIALS_OPERATOR || process.env.USER || process.env.USERNAME || "unknown";
	const store = new LabStore(protocols.open, dir, source);
	const clients = /* @__PURE__ */ new Set();
	function init() {
		if (legacy && !existsSync(source)) {
			const db = protocols.open();
			if (!db.prepare("SELECT 1 FROM sqlite_master WHERE name='lab_records'").get() || !db.prepare("SELECT 1 FROM lab_records WHERE kind='meta' AND id='v1'").get()) throw new LabError("io", "找不到原台账目录 / Legacy Lab directory unavailable");
		}
		store.init();
	}
	async function execute(command, params = {}, who = operator) {
		if (typeof command !== "string" || !params || Array.isArray(params) || typeof params !== "object") throw new LabError("invalid", "Invalid command");
		return store.run(async () => {
			init();
			const ctx = {
				store,
				operator: who
			};
			if (command === "doctor") {
				const fix = params.fix === true;
				const check = async () => {
					const broken = protocols.open().prepare("SELECT kind,id FROM lab_records WHERE NOT json_valid(body)").all();
					const report = broken.length ? {
						counts: {},
						issues: broken.map(({ kind, id }) => ({
							check: "lab-json",
							entity: kind,
							id,
							severity: "error",
							message: "台账格式无效，已跳过余额修复"
						}))
					} : await runCommand(ctx, command, { fix });
					return checkTracker(protocols, dir, report, fix, options.registry?.());
				};
				return fix ? store.tx(check) : check();
			}
			const result = await runCommand(ctx, command, params);
			if (command === "export") {
				const db = protocols.open();
				const configs = Object.fromEntries(db.prepare("SELECT id,body FROM lab_records WHERE kind='config'").all().map((r) => [r.id, JSON.parse(r.body)]));
				return {
					...result,
					configs,
					counters: await store.counters(),
					tracker: exportTracker(db, options.registry?.())
				};
			}
			return result;
		});
	}
	function events(request) {
		let close;
		const stream = new ReadableStream({
			start(controller) {
				const send = (type) => controller.enqueue(new TextEncoder().encode("data: " + JSON.stringify({ type }) + "\n\n"));
				const changed = () => send("changed");
				const timer = setInterval(() => send("ping"), 15e3);
				timer.unref();
				close = () => {
					if (!clients.delete(close)) return;
					clearInterval(timer);
					store.listeners.delete(changed);
					request.signal.removeEventListener("abort", close);
					try {
						controller.close();
					} catch {}
				};
				clients.add(close);
				store.listeners.add(changed);
				request.signal.addEventListener("abort", close, { once: true });
				if (request.signal.aborted) close();
				else send("hello");
			},
			cancel() {
				close();
			}
		});
		return new Response(stream, { headers: {
			"content-type": "text/event-stream",
			"cache-control": "no-cache"
		} });
	}
	const route = (path, method, fetch) => ({
		path,
		methods: [method],
		requestBody: "buffered",
		fetch
	});
	return {
		store,
		execute,
		searchRows() {
			init();
			return protocols.open().prepare("SELECT kind,body FROM lab_records WHERE kind IN ('samples','equipment','materials','batches')").all();
		},
		routes: [
			route(labRoutes.info, "GET", async () => json$1({
				dataDir: dir,
				operator
			})),
			route(labRoutes.events, "GET", events),
			route(labRoutes.command, "POST", async (request) => {
				if (!request.headers.get("content-type")?.startsWith("application/json")) return json$1({
					ok: false,
					error: {
						code: "invalid",
						message: "Expected JSON"
					}
				}, 415);
				const body = await request.json().catch(() => null);
				if (!body || typeof body.command !== "string") return json$1({
					ok: false,
					error: {
						code: "invalid",
						message: "Command required"
					}
				}, 400);
				try {
					const who = typeof body.operator === "string" && body.operator.trim() || operator;
					return json$1({
						ok: true,
						data: await execute(body.command, body.params, who)
					});
				} catch (e) {
					return json$1({
						ok: false,
						error: {
							code: e instanceof LabError ? e.code : "internal",
							message: e.message
						}
					});
				}
			})
		],
		close() {
			for (const close of clients) close();
		}
	};
}
// src/client/design/gelCatalog.ts
const markers = [
	{
		id: "thermo26616-180",
		brand: "Thermo Scientific",
		name: "26616",
		version: "180 kDa",
		bands: [
			[180, "#367FC2"],
			[130, "#367FC2"],
			[100, "#367FC2"],
			[70, "#DB7A39"],
			[55, "#367FC2"],
			[40, "#367FC2"],
			[35, "#367FC2"],
			[25, "#367FC2"],
			[15, "#367FC2"],
			[10, "#329B69"]
		]
	},
	{
		id: "thermo26616-170",
		brand: "Thermo Scientific",
		name: "26616",
		version: "170 kDa",
		bands: [
			[170, "#367FC2"],
			[130, "#367FC2"],
			[100, "#367FC2"],
			[70, "#DB7A39"],
			[55, "#367FC2"],
			[40, "#367FC2"],
			[35, "#367FC2"],
			[25, "#367FC2"],
			[15, "#367FC2"],
			[10, "#329B69"]
		]
	},
	{
		id: "wj101",
		brand: "雅酶 EpiZyme",
		name: "WJ101",
		version: "",
		bands: [
			[150, "#367FC2"],
			[100, "#367FC2"],
			[70, "#D95961"],
			[50, "#367FC2"],
			[40, "#367FC2"],
			[35, "#367FC2"],
			[25, "#D95961"],
			[20, "#367FC2"],
			[15, "#367FC2"]
		]
	},
	{
		id: "wj102",
		brand: "雅酶 EpiZyme",
		name: "WJ102",
		version: "",
		bands: [
			[250, "#367FC2"],
			[150, "#367FC2"],
			[100, "#367FC2"],
			[70, "#D95961"],
			[50, "#367FC2"],
			[40, "#367FC2"],
			[35, "#367FC2"],
			[25, "#D95961"],
			[20, "#367FC2"],
			[15, "#367FC2"],
			[10, "#367FC2"]
		]
	},
	{
		id: "wj103",
		brand: "雅酶 EpiZyme",
		name: "WJ103",
		version: "",
		bands: [
			[250, "#367FC2"],
			[150, "#367FC2"],
			[100, "#367FC2"],
			[70, "#D95961"],
			[50, "#367FC2"],
			[40, "#367FC2"],
			[35, "#367FC2"],
			[25, "#329B69"],
			[20, "#367FC2"],
			[15, "#367FC2"],
			[10, "#367FC2"]
		]
	},
	{
		id: "wj106",
		brand: "雅酶 EpiZyme",
		name: "WJ106",
		version: "",
		bands: [
			[250, "#367FC2"],
			[150, "#367FC2"],
			[100, "#367FC2"],
			[70, "#329B69"],
			[50, "#367FC2"],
			[40, "#367FC2"],
			[35, "#367FC2"],
			[25, "#329B69"],
			[20, "#367FC2"],
			[15, "#367FC2"],
			[10, "#367FC2"]
		]
	},
	{
		id: "biorad1610374",
		brand: "Bio-Rad",
		name: "1610374",
		version: "",
		bands: [
			[250, "#367FC2"],
			[150, "#367FC2"],
			[100, "#367FC2"],
			[75, "#C95B91"],
			[50, "#367FC2"],
			[37, "#367FC2"],
			[25, "#C95B91"],
			[20, "#367FC2"],
			[15, "#367FC2"],
			[10, "#367FC2"]
		]
	},
	{
		id: "nebP7719",
		brand: "NEB",
		name: "P7719",
		version: "",
		bands: [
			[250, "#367FC2"],
			[180, "#367FC2"],
			[130, "#367FC2"],
			[95, "#367FC2"],
			[72, "#DB7A39"],
			[55, "#367FC2"],
			[43, "#367FC2"],
			[34, "#367FC2"],
			[26, "#329B69"],
			[17, "#367FC2"],
			[10, "#367FC2"]
		]
	},
	{
		id: "beyotimeP0075",
		brand: "碧云天 Beyotime",
		name: "P0075",
		version: "",
		bands: [
			[170, "#367FC2"],
			[130, "#367FC2"],
			[100, "#367FC2"],
			[70, "#D95961"],
			[55, "#367FC2"],
			[45, "#367FC2"],
			[35, "#367FC2"],
			[25, "#367FC2"],
			[15, "#D95961"],
			[10, "#367FC2"]
		]
	},
	{
		id: "vazymeMP102",
		brand: "诺唯赞 Vazyme",
		name: "MP102",
		version: "",
		bands: [
			[180, "#367FC2"],
			[130, "#367FC2"],
			[100, "#367FC2"],
			[70, "#D95961"],
			[55, "#367FC2"],
			[40, "#367FC2"],
			[35, "#367FC2"],
			[25, "#367FC2"],
			[15, "#367FC2"],
			[10, "#329B69"]
		]
	},
	{
		id: "genscriptM00624-tris",
		brand: "GenScript",
		name: "M00624",
		version: "Tris-Glycine",
		bands: [
			[270, "#DB7A39"],
			[175, "#367FC2"],
			[130, "#367FC2"],
			[95, "#367FC2"],
			[65, "#367FC2"],
			[50, "#329B69"],
			[35, "#367FC2"],
			[30, "#DB7A39"],
			[15, "#367FC2"],
			[10, "#367FC2"]
		]
	},
	{
		id: "genscriptM00624-mops",
		brand: "GenScript",
		name: "M00624",
		version: "Bis-Tris / MOPS",
		bands: [
			[240, "#DB7A39"],
			[140, "#367FC2"],
			[115, "#367FC2"],
			[80, "#367FC2"],
			[58, "#367FC2"],
			[50, "#329B69"],
			[31, "#367FC2"],
			[25, "#DB7A39"],
			[15, "#367FC2"],
			[6.5, "#367FC2"]
		]
	}
];
const ladders = [
	{
		id: "takara-dl2000",
		brand: "Takara",
		name: "DL2000",
		version: "",
		bands: [
			[2e3, false],
			[1e3, false],
			[750, true],
			[500, false],
			[250, false],
			[100, false]
		]
	},
	{
		id: "takara-dl5000",
		brand: "Takara",
		name: "DL5000",
		version: "",
		bands: [
			[5e3, false],
			[3e3, false],
			[2e3, false],
			[1500, false],
			[1e3, true],
			[750, false],
			[500, false],
			[250, false],
			[100, false]
		]
	},
	{
		id: "takara-dl10000",
		brand: "Takara",
		name: "DL10000",
		version: "",
		bands: [
			[1e4, false],
			[7e3, false],
			[4e3, false],
			[2e3, true],
			[1e3, false],
			[500, false],
			[250, false]
		]
	},
	{
		id: "thermo-100",
		brand: "Thermo Scientific",
		name: "GeneRuler 100 bp",
		version: "",
		bands: [
			[1e3, false],
			[900, false],
			[800, false],
			[700, false],
			[600, false],
			[500, true],
			[400, false],
			[300, false],
			[200, false],
			[100, false]
		]
	},
	{
		id: "thermo-100plus",
		brand: "Thermo Scientific",
		name: "GeneRuler 100 bp Plus",
		version: "",
		bands: [
			[3e3, false],
			[2e3, false],
			[1500, false],
			[1200, false],
			[1e3, true],
			[900, false],
			[800, false],
			[700, false],
			[600, false],
			[500, true],
			[400, false],
			[300, false],
			[200, false],
			[100, false]
		]
	},
	{
		id: "thermo-1kb",
		brand: "Thermo Scientific",
		name: "GeneRuler 1 kb",
		version: "",
		bands: [
			[1e4, false],
			[8e3, false],
			[6e3, true],
			[5e3, false],
			[4e3, false],
			[3500, false],
			[3e3, true],
			[2500, false],
			[2e3, false],
			[1500, false],
			[1e3, true],
			[750, false],
			[500, false],
			[250, false]
		]
	},
	{
		id: "thermo-1kbplus",
		brand: "Thermo Scientific",
		name: "GeneRuler 1 kb Plus",
		version: "",
		bands: [
			[2e4, false],
			[1e4, false],
			[7e3, false],
			[5e3, true],
			[4e3, false],
			[3e3, false],
			[2e3, false],
			[1500, true],
			[1e3, false],
			[700, false],
			[500, true],
			[400, false],
			[300, false],
			[200, false],
			[75, false]
		]
	},
	{
		id: "neb-100",
		brand: "NEB",
		name: "100 bp DNA Ladder",
		version: "",
		bands: [
			[1517, false],
			[1200, false],
			[1e3, true],
			[900, false],
			[800, false],
			[700, false],
			[600, false],
			[500, true],
			[400, false],
			[300, false],
			[200, false],
			[100, false]
		]
	},
	{
		id: "neb-1kbplus",
		brand: "NEB",
		name: "1 kb Plus DNA Ladder",
		version: "",
		bands: [
			[1e4, false],
			[8e3, false],
			[6e3, false],
			[5e3, false],
			[4e3, false],
			[3e3, true],
			[2e3, false],
			[1500, false],
			[1200, false],
			[1e3, true],
			[900, false],
			[800, false],
			[700, false],
			[600, false],
			[500, true],
			[400, false],
			[300, false],
			[200, false],
			[100, false]
		]
	},
	{
		id: "vazyme-md101",
		brand: "Vazyme",
		name: "MD101 · DL2000 Plus",
		version: "",
		bands: [
			[2e3, false],
			[1500, false],
			[1e3, false],
			[750, true],
			[500, false],
			[250, false],
			[100, false]
		]
	},
	{
		id: "vazyme-md103",
		brand: "Vazyme",
		name: "MD103 · DL15000",
		version: "",
		bands: [
			[15e3, false],
			[1e4, false],
			[7500, false],
			[5e3, false],
			[2500, false],
			[1e3, false],
			[250, false]
		]
	}
];
function builtins(family) {
	if (family === "protein") return markers.map(({ bands, ...info }) => ({
		...info,
		family,
		bands: bands.map(([value, color]) => ({
			value,
			color,
			highlight: false
		}))
	}));
	return ladders.map(({ bands, ...info }) => ({
		...info,
		family,
		bands: bands.map(([value, highlight]) => ({
			value,
			color: "#468cc1",
			highlight
		}))
	}));
}
function gelCatalog(items) {
	const local = new Set(items.map((item) => item.id));
	return [...items, ...[...builtins("protein"), ...builtins("nucleic")].filter((item) => !local.has(item.id))];
}
// src/host/projectWorkspace.js
async function bindWorkspace(project, registry, base = join(homedir(), "Transo", "Projects")) {
	if (!registry?.create) throw Error("workspace");
	let root = project.path;
	if (root && !isAbsolute(root)) throw Error("workspace");
	try {
		if (!root) {
			root = join(base, project.id);
			await mkdir(root, {
				recursive: true,
				mode: 448
			});
		}
		const workspace = await registry.create(root, project.name);
		if (!workspace?.id || !workspace.path) throw Error();
		return {
			...project,
			path: (project.path || workspace.path).replaceAll("\\", "/"),
			workspaceId: workspace.id
		};
	} catch {
		throw Error("workspace");
	}
}
// src/host/examples.js
function exampleRows(dir, fallback, repository) {
	const file = join(dir, "backups", "mock-data.json");
	const { projects, experiments, designs } = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {
		projects: [],
		experiments: [],
		designs: fallback
	};
	return mergeRows(repository, projects, experiments, designs);
}
function mergeRows(repository, projects, experiments, designs) {
	experiments.sort((a, b) => a.code.localeCompare(b.code));
	const rows = {};
	for (const [prefix, items] of [[projectPrefix(), projects], [experimentPrefix, experiments]]) for (const item of items) {
		const key = prefix + item.id;
		const current = repository.read(key);
		if (current === null) rows[key] = JSON.stringify(item);
		else if (JSON.parse(current).code !== item.code) throw Error("conflict");
	}
	rows[designKey] = JSON.stringify(designs);
	return rows;
}
async function importDemo(repository, workspaces, data = JSON.parse(readFileSync(new URL(import.meta.url.endsWith("/src/host/examples.js") ? "../../examples/whey.json" : "../examples/whey.json", import.meta.url), "utf8"))) {
	const { project, experiments, designs, outputs } = data;
	if (!/^[a-f0-9-]{36}$/.test(project.id) || experiments.some((e) => e.project !== project.id) || designs.some((d) => d.file?.projectId !== project.id)) throw Error("invalid");
	const key = projectPrefix() + project.id;
	const registry = workspaces?.registry();
	const bound = JSON.parse(repository.read(key) ?? "null") ?? await bindWorkspace({
		...project,
		path: ""
	}, registry, workspaces?.base);
	if (bound.code !== project.code || !registry?.get(bound.workspaceId)) throw Error("workspace");
	const rows = mergeRows(repository, [bound], experiments, designs);
	const undo = [];
	try {
		for (const { path, text } of outputs) {
			const [, code, folder, name] = path.split("/");
			if (!experiments.some((e) => e.code === code && e.files.includes(path)) || path !== outputPath(code, folder, name)) throw Error("invalid");
			writeOutput(bound, registry, code, {
				folder,
				name,
				text
			}, undo, true);
		}
		repository.write(rows, false, void 0, true);
	} catch (error) {
		for (const restore of undo.reverse()) restore();
		throw error;
	}
	return bound;
}
// src/host/directory.js
const visible = (name) => name && !name.startsWith(".") && name !== "node_modules" && !/[\\/:\0]/.test(name);
async function directoryIndex(root, documents = /* @__PURE__ */ new Map()) {
	const entries = [];
	async function visit(parent) {
		const dir = join(root, parent);
		if (parent && await realpath(dir) !== dir) return;
		for (const e of await readdir(dir, { withFileTypes: true })) {
			if (!visible(e.name) || !e.isDirectory() && !e.isFile()) continue;
			const path = parent ? parent + "/" + e.name : e.name;
			try {
				const info = await lstat(join(root, path));
				if (!info.isDirectory() && !info.isFile()) continue;
				entries.push({
					path,
					folder: info.isDirectory(),
					size: info.size,
					modified: info.mtimeMs,
					...documents.get(path)
				});
				if (info.isDirectory()) await visit(path);
			} catch (error) {
				if (![
					"ENOENT",
					"ENOTDIR",
					"EACCES",
					"EPERM"
				].includes(error.code)) throw error;
			}
		}
	}
	await visit("");
	return {
		root,
		entries
	};
}
async function directoryFile(root, path) {
	if (typeof path !== "string" || !path.split("/").every(visible)) throw Error("invalid");
	const full = join(root, path);
	if (await realpath(full) !== full) throw Error("invalid");
	const stat = await lstat(full);
	if (!stat.isFile() || stat.size > 16777216) throw Error("invalid");
	return new Response(await readFile(full), { headers: {
		"cache-control": "no-store",
		"content-type": "application/octet-stream"
	} });
}
// src/data/designFactory.ts
const defaults = {
	plate: 4,
	gel: 2,
	flow: 1,
	doc: 0
};
function make(kind, name, zh, size, sample = false, family = "protein") {
	const [rows, cols] = sizes[kind][size];
	const prefix = kind === "plate" ? zh ? "条件 " : "Condition " : zh ? "分组 " : "Group ";
	const labels = colors.slice(0, kind === "plate" ? 4 : 3).map((color, i) => ({
		color,
		name: prefix + String.fromCharCode(65 + i)
	}));
	const marks = Array.from({ length: rows * cols }, (_, i) => {
		if (!sample) return 0;
		const r = Math.floor(i / cols), c = i % cols;
		if (kind === "plate") return (r + c) % 11 === 0 ? 0 : 1 + (Math.floor(c / 3) + Math.floor(r / 4)) % 4;
		if (kind === "gel" && family === "nucleic") return r === 3 && c % 3 === 0 ? 1 : r === 7 && c % 2 === 1 ? 2 : r === 10 && c % 3 !== 0 ? 3 : 0;
		if (kind === "gel") return r === 2 && c % 4 !== 1 ? 1 : r === 5 && c % 3 !== 0 ? 2 : r === 8 + (c % 3 === 0 ? 1 : 0) ? 3 : 0;
		return (c + r) % 4 === 0 ? 0 : 1 + c % 3;
	});
	const names = (n, prefix) => Array.from({ length: n }, (_, i) => prefix + String(i + 1).padStart(2, "0"));
	if (kind === "gel") labels.forEach((label, i) => {
		label.name = (family === "protein" ? zh ? "蛋白 " : "Protein " : zh ? "片段 " : "Fragment ") + String.fromCharCode(65 + i);
	});
	return {
		...kind === "gel" ? { gel: newGel(family) } : {},
		ownerId: localOwner.id,
		id: crypto.randomUUID(),
		code: nextCode(kind, []),
		kind,
		name,
		rows,
		cols,
		labels,
		marks,
		updated: Date.now(),
		pinned: false,
		rowNames: names(rows, "S"),
		colNames: names(cols, kind === "gel" ? "L" : "C"),
		notes: sample && kind === "doc" ? zh ? "影像归档 · 模拟交接\n\n已复核 22 / 24 张图像。\n\n□ 核对 IMG-07 编号\n□ 补充 IMG-19 原图路径\n\n交接标准\n两项补齐后逐一复核，确认 24 张图像编号唯一、原图可定位。" : "Mock handover\n\n22 / 24 images reviewed.\n\n□ Review IMG-07\n□ Locate IMG-19\n\nAcceptance\nRecheck both items and confirm all 24 images have unique IDs and accessible originals." : ""
	};
}
// src/host/designTools.js
const designKind = {
	type: "string",
	enum: designExtensions
};
const names = {
	type: "array",
	items: { type: "string" }
};
const readingList = {
	type: "array",
	items: {
		type: "object",
		required: ["metric", "value"],
		properties: {
			metric: { type: "string" },
			value: { type: "number" },
			unit: { type: "string" }
		}
	}
};
const designProperties = {
	kind: designKind,
	rows: { type: "integer" },
	cols: { type: "integer" },
	notes: { type: "string" },
	labels: {
		type: "array",
		items: { type: "object" }
	},
	marks: {
		type: "array",
		items: { type: "integer" }
	},
	rowNames: names,
	colNames: names,
	plate: { type: "object" },
	wells: {
		type: "object",
		description: "Plate wells keyed by zero-based row-major index. Each well may include readings: [{metric: string, value: number, unit?: string}]. Updates merge by well index. A supplied readings array replaces that well’s readings.",
		additionalProperties: {
			type: "object",
			properties: { readings: readingList }
		}
	},
	readings: {
		type: "object",
		description: "Gel and flow only. Zero-based row-major index to reading list. Gel: scale row × lane, excluding Marker/Ladder lanes. Flow: sample × test. Omit missing measurements. Updates replace only supplied cells, [] clears one cell.",
		additionalProperties: readingList
	},
	wellLabelMode: { type: "boolean" },
	gel: { type: "object" }
};
const fields$1 = Object.keys(designProperties);
const example = (kind) => {
	const design = make(kind, "示例", true, defaults[kind], true);
	if (kind === "gel" || kind === "flow") design.readings = {};
	return Object.fromEntries(fields$1.filter((k) => k in design).map((k) => [k, design[k]]));
};
const summary = ({ id, code, name }) => ({
	id,
	code,
	name
});
const scope = (file) => file?.experimentId ? "experiment" : file?.projectId ? "project" : "library";
function designLocation(d) {
	return {
		scope: scope(d.file),
		...d.file
	};
}
function workspaceFor(session, workspaces) {
	if (!session) return;
	const directory = workspaces?.directory?.();
	if (directory?.host(session)) return;
	const id = session.id ?? session.header?.id;
	const cwd = directory?.get(session) ?? session.header?.cwd;
	const all = workspaces?.registry()?.list() ?? [];
	const bound = id && all.find((w) => w.sessionIds?.includes(id));
	if (!cwd) return bound;
	if (!isAbsolute(cwd)) return;
	let root;
	try {
		root = realpathSync(cwd);
	} catch {
		return;
	}
	if (bound && !directory) return bound.path === root ? bound : void 0;
	return all.find((w) => w.path === root) ?? {
		path: root,
		title: basename(root)
	};
}
function designTools(db, workspaces, write) {
	function current(session) {
		const workspace = workspaceFor(session, workspaces);
		if (!workspace) return {};
		if (!workspace.id) return { workspace };
		const records = db.snapshot(null);
		const project = restoreProjects(new Map(Object.entries(records)), []).find((p) => p.workspaceId === workspace.id && p.ownerId === localOwner.id);
		if (project) records[designKey] = db.read(designKey);
		return {
			workspace,
			project,
			records
		};
	}
	function context(session, kind) {
		const { workspace, project, records } = current(session);
		const result = {
			workspace: workspace ? {
				id: workspace.id,
				title: workspace.title
			} : null,
			project: project ? {
				...summary(project),
				closed: isClosed(project.history.at(-1).stage)
			} : null,
			protocolDirectory: project ? "protocols/" : null,
			designDirectory: project ? "designs/" : workspace ? "tmp/" : null,
			operator: {
				id: localOwner.id,
				name: localOwner.name || "我"
			},
			capabilities: {
				write: [
					"protocol",
					"project",
					"experiment",
					"todo",
					"design",
					"experiment log"
				],
				read: [
					"sample",
					"equipment",
					"material",
					"batch",
					"care",
					"rack",
					"appointment",
					"timer",
					"marker"
				],
				designs: designExtensions,
				workflow: "Project SOPs are Markdown files in protocols/. Report the returned file.path. Update SOP by id and current revision. Stop on error, never duplicate. Create protocol with title and text, pin protocolId on experiment. On resume read logs, files and report first. Use stable requestId for each log. Update with output {folder:raw|analysis,name,text}, files (linked relative paths), status 0-4, progress 0-100 and report. Completion requires report and sets progress to 100. Read a linked text output via experiment_get(entity=experiment,id,file)."
			},
			...kind && {
				example: example(kind),
				sizes: sizes[kind],
				createDesign: "experiment_create({entity:\"design\", title, design, experimentId?}). Use the returned experiment id for linked designs. All readings belong inside design. Never use Shell."
			}
		};
		if (!project) return {
			...result,
			guidance: workspace ? "独立设计使用 experiment_create 写入当前工作区 tmp/，无需绑定项目或提权。" : "无法确认当前工作区，请切换工作区。不要搜索本机目录或提权。"
		};
		const experiments = Object.entries(records).filter(([key]) => key.startsWith(experimentPrefix)).map(([, raw]) => JSON.parse(raw)).filter((e) => e.project === project.id);
		const designs = JSON.parse(records["transo.experiment-tracker.design.v1"] ?? "[]").filter((d) => d.ownerId === localOwner.id && d.file?.projectId === project.id);
		return {
			...result,
			experimentCount: experiments.length,
			experiments: experiments.slice(0, 12).map(summary),
			designCount: designs.length,
			designs: designs.slice(0, 12).map((d) => ({
				...summary(d),
				kind: d.kind,
				file: designLocation(d)
			}))
		};
	}
	function saveDesign(action, args, session) {
		if (session && workspaces?.policy?.()?.resolve({ session }).mode === "read-only") throw Error("当前会话只读，无法写入设计。");
		const { workspace, project, records } = current(session);
		const creating = action === "create";
		const temporary = workspace && !project && creating && !args.projectId && !args.experimentId;
		if (!temporary && (!project || args.projectId && ![project.id, project.code].includes(args.projectId))) throw Error("请用 experiment_context 核对当前项目并切换到对应工作区，不要搜索本机目录。");
		if (project && isClosed(project.history.at(-1).stage)) throw Error("项目已关闭，无法写入设计。");
		const raw = temporary ? null : records["transo.experiment-tracker.design.v1"] ?? null;
		const items = JSON.parse(raw ?? "[]");
		if (new Set(items.map((d) => d.code)).size !== items.length) throw Error("设计编号重复，请在数据维护中核对后重试。");
		const patch = args.design ?? {};
		const old = creating ? void 0 : items.find((d) => d.id === args.id);
		if (!creating && (!old || old.ownerId !== localOwner.id || old.file?.projectId !== project.id || !designExtensions.includes(old.kind))) throw Error("只能修改当前项目中的设计。请用 experiment_context 核对设计 ID。");
		const kind = patch.kind ?? old?.kind;
		if (!designExtensions.includes(kind) || old && old.kind !== kind || Object.keys(patch).some((k) => !fields$1.includes(k))) throw Error("请指定 plate、gel 或 flow。不可修改类型、路径、编号或归属。");
		const experimentId = args.experimentId ?? old?.file?.experimentId;
		if (experimentId) {
			if (JSON.parse(records[experimentPrefix + experimentId] ?? "null")?.project !== project.id) throw Error("实验不属于当前项目或已删除。");
		}
		const size = sizes[kind].findIndex(([rows, cols]) => rows === patch.rows && cols === patch.cols);
		if (creating && (patch.rows !== void 0 || patch.cols !== void 0) && size < 0) throw Error("请使用 experiment_context 返回的 sizes 中的行列组合。");
		const base = old ?? make(kind, args.title.trim(), true, size < 0 ? defaults[kind] : size);
		const d = {
			...base,
			...patch,
			name: args.title?.trim() ?? base.name,
			updated: Date.now(),
			code: old?.code ?? nextCode(kind, [...items, ...db.reservedDesigns()]),
			file: old?.file ?? {
				projectId: project?.id,
				experimentId
			}
		};
		try {
			if (!d.labels.length || kind !== "plate" && (patch.plate || patch.wells || patch.wellLabelMode !== void 0)) throw Error();
			for (const [k, value] of Object.entries(patch)) {
				const type = designProperties[k].type;
				if (type === "object" && (!value || typeof value !== "object" || Array.isArray(value))) throw Error();
				if (type === "boolean" && typeof value !== "boolean") throw Error();
			}
			if (old && patch.wells && old.rows === d.rows && old.cols === d.cols) {
				d.wells = { ...old.wells };
				for (const [index, well] of Object.entries(patch.wells)) {
					if (!/^\d+$/.test(index) || !well || typeof well !== "object" || Array.isArray(well)) throw Error();
					d.wells[index] = {
						...old.wells?.[index],
						...well
					};
				}
			}
			if (old?.readings) {
				const resized = old.rows !== d.rows || old.cols !== d.cols;
				if (resized && !patch.readings && Object.keys(old.readings).length) throw Error();
				if (!resized && patch.readings) d.readings = {
					...old.readings,
					...patch.readings
				};
			}
			parseDesigns(JSON.stringify([d]));
			if (d.readings) {
				d.readings = Object.fromEntries(Object.entries(d.readings).filter(([, items]) => items.length));
				if (!Object.keys(d.readings).length) delete d.readings;
			}
		} catch {
			throw Error("设计格式错误。请用 experiment_context 获取同类示例，核对行列、分组和读数索引。调整网格尺寸时请提交重新定位的全部读数。");
		}
		if (temporary) {
			const file = temporaryDesign(workspace.path, d);
			return {
				entity: "design",
				...summary(d),
				kind,
				file,
				verified: true,
				indexed: false
			};
		}
		const next = creating ? [...items, d] : items.map((item) => item.id === d.id ? d : item);
		try {
			write({ [designKey]: JSON.stringify(next) }, false, raw);
		} catch (err) {
			throw Error(err.message === "conflict" ? "设计已变更或目录不可用，请重新获取上下文并核对记录。" : "设计保存失败，请检查格式及工作区写入权限。不要通过 Shell 重试。");
		}
		const saved = JSON.parse(db.read("transo.experiment-tracker.design.v1") ?? "[]").find((item) => item.id === d.id);
		if (!saved || saved.kind !== kind || saved.file?.projectId !== project.id || saved.file.experimentId !== experimentId) throw Error("设计写入后未通过回读校验。请先核对设计库，避免重复创建。");
		const cells = kind === "plate" ? Object.values(saved.wells ?? {}).map((w) => w.readings) : Object.values(saved.readings ?? {});
		return {
			entity: "design",
			...summary(saved),
			kind,
			file: designLocation(saved),
			verified: true,
			rows: saved.rows,
			cols: saved.cols,
			measuredCells: cells.filter((list) => list?.length).length
		};
	}
	return {
		context,
		saveDesign
	};
}
// src/host/deleteExperiment.js
function pictures(experiment) {
	return [...experiment.logs, ...experiment.events].flatMap((entry) => (entry.pictures ?? []).map((pic) => pic.src.split("?id=")[1]));
}
function moveFile(root, path, code, moves, bins) {
	if (!root || !path || path.includes("\\") || path.includes(":") || path.split("/").some((part) => !part || part.startsWith("."))) return false;
	const source = join(root, path);
	if (!existsSync(source) || !lstatSync(source).isFile() || realpathSync(source) !== source) return false;
	if (!bins.has(root)) bins.set(root, mkdtempSync(join(root, ".experiment-trash-" + code + "-")));
	const target = join(bins.get(root), path);
	mkdirSync(dirname(target), { recursive: true });
	renameSync(source, target);
	moves.push({
		source,
		target
	});
	return true;
}
function moveOutputs(db, project, experiment, registry, moves) {
	const bins = /* @__PURE__ */ new Map();
	const images = new Set(pictures(experiment));
	const files = new Set(experiment.files.filter((path) => !path.startsWith("experiments/") || path.startsWith("experiments/" + experiment.code + "/")));
	if (project.workspaceId) for (const path of documentPaths(experiment)) files.add(path);
	const total = images.size + files.size;
	const protectedPaths = /* @__PURE__ */ new Set();
	const projects = /* @__PURE__ */ new Map();
	const pathKey = (root, path) => {
		const full = resolve(root, path);
		return (existsSync(full) ? realpathSync(full) : full).normalize().toLowerCase();
	};
	const protect = (root, path) => protectedPaths.add(pathKey(root, path));
	for (const { body } of db.prepare("SELECT body FROM tracker_data WHERE key GLOB ?").all(projectPrefix() + "*")) {
		const p = JSON.parse(body);
		if (!p.id) continue;
		projects.set(p.id, p);
		for (const stage of p.history) for (const file of stage.files) protect(p.path, file);
	}
	for (const { body } of db.prepare("SELECT body FROM tracker_data WHERE key GLOB ?").all(experimentPrefix + "*")) {
		const other = JSON.parse(body);
		if (other.id === experiment.id) continue;
		for (const image of pictures(other)) images.delete(image);
		const parent = projects.get(other.project);
		if (parent) for (const file of other.files) protect(parent.path, file);
	}
	const moved = [];
	const imageDir = join(realpathSync(dirname(db.location())), "images");
	for (const image of images) moveFile(imageDir, image, experiment.code, moves, bins);
	const root = project.workspaceId && registry?.get(project.workspaceId)?.path;
	if (root && existsSync(project.path) && realpathSync(project.path) === root) for (const file of files) {
		if (protectedPaths.has(pathKey(project.path, file))) continue;
		if (moveFile(root, file, experiment.code, moves, bins)) moved.push(file);
	}
	return {
		files: moved,
		folders: [...bins.values()],
		count: moves.length,
		skipped: total - moves.length
	};
}
function deleteExperiment(db, input, registry) {
	const { id, confirmation, expected, removeOutputs } = input;
	if (typeof id !== "string" || !id || typeof removeOutputs !== "boolean" || typeof confirmation !== "string" || !/^[A-Z]{4}-[0-9]{4}$/.test(confirmation)) throw Error("invalid");
	const key = experimentPrefix + id;
	const moves = [];
	db.exec("BEGIN IMMEDIATE");
	try {
		const get = db.prepare("SELECT body FROM tracker_data WHERE key=?");
		const update = db.prepare("UPDATE tracker_data SET body=? WHERE key=?");
		const raw = get.get(key)?.body;
		if (!raw || JSON.stringify(JSON.parse(raw)) !== expected) throw Error("conflict");
		const experiment = decode(key, raw);
		if (!experiment || experiment.code !== confirmation) throw Error("invalid");
		const parent = projectPrefix() + experiment.project;
		const project = JSON.parse(get.get(parent)?.body ?? "null");
		if (!project || project.ownerId !== localOwner.id || project.path.startsWith("examples/")) throw Error("invalid");
		for (const stage of project.history) stage.evidence = stage.evidence.filter((item) => item !== id);
		update.run(JSON.stringify(project), parent);
		for (const listKey of [todoKey, timerKey]) {
			const body = get.get(listKey)?.body;
			if (!body) continue;
			const rows = JSON.parse(body);
			if (!rows.some((item) => item.experimentId === id)) continue;
			for (const item of rows) if (item.experimentId === id) delete item.experimentId;
			update.run(JSON.stringify(rows), listKey);
		}
		db.prepare("DELETE FROM tracker_data WHERE key=?").run(key);
		if (removeOutputs) for (const { file } of inspectDesigns(db, registry).items) {
			if (file.projectId !== project.id) continue;
			if (file.experimentId === id && input.designs?.includes(file.path)) experiment.files.push(file.path);
			else if (file.experimentId !== id) experiment.files = experiment.files.filter((path) => path !== file.path);
		}
		const result = removeOutputs ? moveOutputs(db, project, experiment, registry, moves) : {
			files: [],
			folders: [],
			count: 0,
			skipped: 0
		};
		forgetMovedDesigns(db, project.id, result.files);
		db.exec("COMMIT");
		return result;
	} catch (error) {
		db.exec("ROLLBACK");
		for (const { source, target } of moves.reverse()) if (!existsSync(source)) renameSync(target, source);
		throw error;
	}
}
// node_modules/.pnpm/minisearch@7.3.0/node_modules/minisearch/dist/es/index.js
/** @ignore */
const ENTRIES = "ENTRIES";
/** @ignore */
const KEYS = "KEYS";
/** @ignore */
const VALUES = "VALUES";
/** @ignore */
const LEAF = "";
/**
* @private
*/
var TreeIterator = class {
	constructor(set, type) {
		const node = set._tree;
		const keys = Array.from(node.keys());
		this.set = set;
		this._type = type;
		this._path = keys.length > 0 ? [{
			node,
			keys
		}] : [];
	}
	next() {
		const value = this.dive();
		this.backtrack();
		return value;
	}
	dive() {
		while (this._path.length > 0) {
			const { node, keys } = last$1(this._path);
			const key = last$1(keys);
			if (key === LEAF) {
				if (node.has(LEAF)) return {
					done: false,
					value: this.result()
				};
			} else {
				const child = node.get(key) || findSubtree(node, key);
				if (child !== void 0 && child.size > 0) {
					this._path.push({
						node: child,
						keys: Array.from(child.keys())
					});
					continue;
				}
			}
			this.backtrack();
		}
		return {
			done: true,
			value: void 0
		};
	}
	backtrack() {
		if (this._path.length === 0) return;
		const keys = last$1(this._path).keys;
		keys.pop();
		if (keys.length > 0) return;
		this._path.pop();
		this.backtrack();
	}
	key() {
		return this.set._prefix + this._path.map(({ keys }) => last$1(keys)).filter((key) => key !== LEAF).join("");
	}
	value() {
		return last$1(this._path).node.get(LEAF);
	}
	result() {
		switch (this._type) {
			case VALUES: return this.value();
			case KEYS: return this.key();
			default: return [this.key(), this.value()];
		}
	}
	[Symbol.iterator]() {
		return this;
	}
};
const last$1 = (array) => {
	return array[array.length - 1];
};
const findSubtree = (node, key) => {
	for (const k of node.keys()) {
		if (k === LEAF) continue;
		if (key.startsWith(k)) {
			const child = node.get(k);
			return key.length === k.length ? child : findSubtree(child, key.slice(k.length));
		}
		if (k.startsWith(key)) {
			const subtree = /* @__PURE__ */ new Map();
			subtree.set(k.slice(key.length), node.get(k));
			return subtree;
		}
	}
};
/**
* @ignore
*/
const fuzzySearch = (node, query, maxDistance) => {
	const results = /* @__PURE__ */ new Map();
	if (query === void 0) return results;
	const n = query.length + 1;
	const m = n + maxDistance;
	const matrix = new Uint8Array(m * n).fill(maxDistance + 1);
	for (let j = 0; j < n; ++j) matrix[j] = j;
	for (let i = 1; i < m; ++i) matrix[i * n] = i;
	recurse(node, query, maxDistance, results, matrix, 1, n, "");
	return results;
};
const recurse = (node, query, maxDistance, results, matrix, m, n, prefix) => {
	const offset = m * n;
	key: for (const key of node.keys()) if (key === LEAF) {
		const distance = matrix[offset - 1];
		if (distance <= maxDistance) results.set(prefix, [node.get(key), distance]);
	} else {
		let i = m;
		for (let pos = 0; pos < key.length; ++pos, ++i) {
			const char = key[pos];
			const thisRowOffset = n * i;
			const prevRowOffset = thisRowOffset - n;
			let minDistance = matrix[thisRowOffset];
			const jmin = Math.max(0, i - maxDistance - 1);
			const jmax = Math.min(n - 1, i + maxDistance);
			for (let j = jmin; j < jmax; ++j) {
				const different = char !== query[j];
				const rpl = matrix[prevRowOffset + j] + +different;
				const del = matrix[prevRowOffset + j + 1] + 1;
				const ins = matrix[thisRowOffset + j] + 1;
				const dist = matrix[thisRowOffset + j + 1] = Math.min(rpl, del, ins);
				if (dist < minDistance) minDistance = dist;
			}
			if (minDistance > maxDistance) continue key;
		}
		recurse(node.get(key), query, maxDistance, results, matrix, i, n, prefix + key);
	}
};
/**
* A class implementing the same interface as a standard JavaScript
* [`Map`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map)
* with string keys, but adding support for efficiently searching entries with
* prefix or fuzzy search. This class is used internally by {@link MiniSearch}
* as the inverted index data structure. The implementation is a radix tree
* (compressed prefix tree).
*
* Since this class can be of general utility beyond _MiniSearch_, it is
* exported by the `minisearch` package and can be imported (or required) as
* `minisearch/SearchableMap`.
*
* @typeParam T  The type of the values stored in the map.
*/
var SearchableMap = class SearchableMap {
	/**
	* The constructor is normally called without arguments, creating an empty
	* map. In order to create a {@link SearchableMap} from an iterable or from an
	* object, check {@link SearchableMap.from} and {@link
	* SearchableMap.fromObject}.
	*
	* The constructor arguments are for internal use, when creating derived
	* mutable views of a map at a prefix.
	*/
	constructor(tree = /* @__PURE__ */ new Map(), prefix = "") {
		this._size = void 0;
		this._tree = tree;
		this._prefix = prefix;
	}
	/**
	* Creates and returns a mutable view of this {@link SearchableMap},
	* containing only entries that share the given prefix.
	*
	* ### Usage:
	*
	* ```javascript
	* let map = new SearchableMap()
	* map.set("unicorn", 1)
	* map.set("universe", 2)
	* map.set("university", 3)
	* map.set("unique", 4)
	* map.set("hello", 5)
	*
	* let uni = map.atPrefix("uni")
	* uni.get("unique") // => 4
	* uni.get("unicorn") // => 1
	* uni.get("hello") // => undefined
	*
	* let univer = map.atPrefix("univer")
	* univer.get("unique") // => undefined
	* univer.get("universe") // => 2
	* univer.get("university") // => 3
	* ```
	*
	* @param prefix  The prefix
	* @return A {@link SearchableMap} representing a mutable view of the original
	* Map at the given prefix
	*/
	atPrefix(prefix) {
		if (!prefix.startsWith(this._prefix)) throw new Error("Mismatched prefix");
		const [node, path] = trackDown(this._tree, prefix.slice(this._prefix.length));
		if (node === void 0) {
			const [parentNode, key] = last(path);
			for (const k of parentNode.keys()) if (k !== LEAF && k.startsWith(key)) {
				const node = /* @__PURE__ */ new Map();
				node.set(k.slice(key.length), parentNode.get(k));
				return new SearchableMap(node, prefix);
			}
		}
		return new SearchableMap(node, prefix);
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/clear
	*/
	clear() {
		this._size = void 0;
		this._tree.clear();
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/delete
	* @param key  Key to delete
	*/
	delete(key) {
		this._size = void 0;
		return remove(this._tree, key);
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/entries
	* @return An iterator iterating through `[key, value]` entries.
	*/
	entries() {
		return new TreeIterator(this, ENTRIES);
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/forEach
	* @param fn  Iteration function
	*/
	forEach(fn) {
		for (const [key, value] of this) fn(key, value, this);
	}
	/**
	* Returns a Map of all the entries that have a key within the given edit
	* distance from the search key. The keys of the returned Map are the matching
	* keys, while the values are two-element arrays where the first element is
	* the value associated to the key, and the second is the edit distance of the
	* key to the search key.
	*
	* ### Usage:
	*
	* ```javascript
	* let map = new SearchableMap()
	* map.set('hello', 'world')
	* map.set('hell', 'yeah')
	* map.set('ciao', 'mondo')
	*
	* // Get all entries that match the key 'hallo' with a maximum edit distance of 2
	* map.fuzzyGet('hallo', 2)
	* // => Map(2) { 'hello' => ['world', 1], 'hell' => ['yeah', 2] }
	*
	* // In the example, the "hello" key has value "world" and edit distance of 1
	* // (change "e" to "a"), the key "hell" has value "yeah" and edit distance of 2
	* // (change "e" to "a", delete "o")
	* ```
	*
	* @param key  The search key
	* @param maxEditDistance  The maximum edit distance (Levenshtein)
	* @return A Map of the matching keys to their value and edit distance
	*/
	fuzzyGet(key, maxEditDistance) {
		return fuzzySearch(this._tree, key, maxEditDistance);
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/get
	* @param key  Key to get
	* @return Value associated to the key, or `undefined` if the key is not
	* found.
	*/
	get(key) {
		if (this._prefix) {
			if (!key.startsWith(this._prefix)) return;
			key = key.slice(this._prefix.length);
		}
		const node = lookup(this._tree, key);
		return node !== void 0 ? node.get(LEAF) : void 0;
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/has
	* @param key  Key
	* @return True if the key is in the map, false otherwise
	*/
	has(key) {
		if (this._prefix) {
			if (!key.startsWith(this._prefix)) return false;
			key = key.slice(this._prefix.length);
		}
		const node = lookup(this._tree, key);
		return node !== void 0 && node.has(LEAF);
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/keys
	* @return An `Iterable` iterating through keys
	*/
	keys() {
		return new TreeIterator(this, KEYS);
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/set
	* @param key  Key to set
	* @param value  Value to associate to the key
	* @return The {@link SearchableMap} itself, to allow chaining
	*/
	set(key, value) {
		if (typeof key !== "string") throw new Error("key must be a string");
		this._size = void 0;
		createPath(this._tree, key).set(LEAF, value);
		return this;
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/size
	*/
	get size() {
		if (this._size) return this._size;
		/** @ignore */
		this._size = 0;
		const iter = this.entries();
		while (!iter.next().done) this._size += 1;
		return this._size;
	}
	/**
	* Updates the value at the given key using the provided function. The function
	* is called with the current value at the key, and its return value is used as
	* the new value to be set.
	*
	* ### Example:
	*
	* ```javascript
	* // Increment the current value by one
	* searchableMap.update('somekey', (currentValue) => currentValue == null ? 0 : currentValue + 1)
	* ```
	*
	* If the value at the given key is or will be an object, it might not require
	* re-assignment. In that case it is better to use `fetch()`, because it is
	* faster.
	*
	* @param key  The key to update
	* @param fn  The function used to compute the new value from the current one
	* @return The {@link SearchableMap} itself, to allow chaining
	*/
	update(key, fn) {
		if (typeof key !== "string") throw new Error("key must be a string");
		this._size = void 0;
		const node = createPath(this._tree, key);
		node.set(LEAF, fn(node.get(LEAF)));
		return this;
	}
	/**
	* Fetches the value of the given key. If the value does not exist, calls the
	* given function to create a new value, which is inserted at the given key
	* and subsequently returned.
	*
	* ### Example:
	*
	* ```javascript
	* const map = searchableMap.fetch('somekey', () => new Map())
	* map.set('foo', 'bar')
	* ```
	*
	* @param key  The key to update
	* @param initial  A function that creates a new value if the key does not exist
	* @return The existing or new value at the given key
	*/
	fetch(key, initial) {
		if (typeof key !== "string") throw new Error("key must be a string");
		this._size = void 0;
		const node = createPath(this._tree, key);
		let value = node.get(LEAF);
		if (value === void 0) node.set(LEAF, value = initial());
		return value;
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/values
	* @return An `Iterable` iterating through values.
	*/
	values() {
		return new TreeIterator(this, VALUES);
	}
	/**
	* @see https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map/@@iterator
	*/
	[Symbol.iterator]() {
		return this.entries();
	}
	/**
	* Creates a {@link SearchableMap} from an `Iterable` of entries
	*
	* @param entries  Entries to be inserted in the {@link SearchableMap}
	* @return A new {@link SearchableMap} with the given entries
	*/
	static from(entries) {
		const tree = new SearchableMap();
		for (const [key, value] of entries) tree.set(key, value);
		return tree;
	}
	/**
	* Creates a {@link SearchableMap} from the iterable properties of a JavaScript object
	*
	* @param object  Object of entries for the {@link SearchableMap}
	* @return A new {@link SearchableMap} with the given entries
	*/
	static fromObject(object) {
		return SearchableMap.from(Object.entries(object));
	}
};
const trackDown = (tree, key, path = []) => {
	if (key.length === 0 || tree == null) return [tree, path];
	for (const k of tree.keys()) if (k !== LEAF && key.startsWith(k)) {
		path.push([tree, k]);
		return trackDown(tree.get(k), key.slice(k.length), path);
	}
	path.push([tree, key]);
	return trackDown(void 0, "", path);
};
const lookup = (tree, key) => {
	if (key.length === 0 || tree == null) return tree;
	for (const k of tree.keys()) if (k !== LEAF && key.startsWith(k)) return lookup(tree.get(k), key.slice(k.length));
};
const createPath = (node, key) => {
	const keyLength = key.length;
	outer: for (let pos = 0; node && pos < keyLength;) {
		for (const k of node.keys()) if (k !== LEAF && key[pos] === k[0]) {
			const len = Math.min(keyLength - pos, k.length);
			let offset = 1;
			while (offset < len && key[pos + offset] === k[offset]) ++offset;
			const child = node.get(k);
			if (offset === k.length) node = child;
			else {
				const intermediate = /* @__PURE__ */ new Map();
				intermediate.set(k.slice(offset), child);
				node.set(key.slice(pos, pos + offset), intermediate);
				node.delete(k);
				node = intermediate;
			}
			pos += offset;
			continue outer;
		}
		const child = /* @__PURE__ */ new Map();
		node.set(key.slice(pos), child);
		return child;
	}
	return node;
};
const remove = (tree, key) => {
	const [node, path] = trackDown(tree, key);
	if (node === void 0) return;
	node.delete(LEAF);
	if (node.size === 0) cleanup(path);
	else if (node.size === 1) {
		const [key, value] = node.entries().next().value;
		merge(path, key, value);
	}
};
const cleanup = (path) => {
	if (path.length === 0) return;
	const [node, key] = last(path);
	node.delete(key);
	if (node.size === 0) cleanup(path.slice(0, -1));
	else if (node.size === 1) {
		const [key, value] = node.entries().next().value;
		if (key !== LEAF) merge(path.slice(0, -1), key, value);
	}
};
const merge = (path, key, value) => {
	if (path.length === 0) return;
	const [node, nodeKey] = last(path);
	node.set(nodeKey + key, value);
	node.delete(nodeKey);
};
const last = (array) => {
	return array[array.length - 1];
};
const OR = "or";
const AND = "and";
const AND_NOT = "and_not";
/**
* {@link MiniSearch} is the main entrypoint class, implementing a full-text
* search engine in memory.
*
* @typeParam T  The type of the documents being indexed.
*
* ### Basic example:
*
* ```javascript
* const documents = [
*   {
*     id: 1,
*     title: 'Moby Dick',
*     text: 'Call me Ishmael. Some years ago...',
*     category: 'fiction'
*   },
*   {
*     id: 2,
*     title: 'Zen and the Art of Motorcycle Maintenance',
*     text: 'I can see by my watch...',
*     category: 'fiction'
*   },
*   {
*     id: 3,
*     title: 'Neuromancer',
*     text: 'The sky above the port was...',
*     category: 'fiction'
*   },
*   {
*     id: 4,
*     title: 'Zen and the Art of Archery',
*     text: 'At first sight it must seem...',
*     category: 'non-fiction'
*   },
*   // ...and more
* ]
*
* // Create a search engine that indexes the 'title' and 'text' fields for
* // full-text search. Search results will include 'title' and 'category' (plus the
* // id field, that is always stored and returned)
* const miniSearch = new MiniSearch({
*   fields: ['title', 'text'],
*   storeFields: ['title', 'category']
* })
*
* // Add documents to the index
* miniSearch.addAll(documents)
*
* // Search for documents:
* let results = miniSearch.search('zen art motorcycle')
* // => [
* //   { id: 2, title: 'Zen and the Art of Motorcycle Maintenance', category: 'fiction', score: 2.77258 },
* //   { id: 4, title: 'Zen and the Art of Archery', category: 'non-fiction', score: 1.38629 }
* // ]
* ```
*/
var MiniSearch = class MiniSearch {
	/**
	* @param options  Configuration options
	*
	* ### Examples:
	*
	* ```javascript
	* // Create a search engine that indexes the 'title' and 'text' fields of your
	* // documents:
	* const miniSearch = new MiniSearch({ fields: ['title', 'text'] })
	* ```
	*
	* ### ID Field:
	*
	* ```javascript
	* // Your documents are assumed to include a unique 'id' field, but if you want
	* // to use a different field for document identification, you can set the
	* // 'idField' option:
	* const miniSearch = new MiniSearch({ idField: 'key', fields: ['title', 'text'] })
	* ```
	*
	* ### Options and defaults:
	*
	* ```javascript
	* // The full set of options (here with their default value) is:
	* const miniSearch = new MiniSearch({
	*   // idField: field that uniquely identifies a document
	*   idField: 'id',
	*
	*   // extractField: function used to get the value of a field in a document.
	*   // By default, it assumes the document is a flat object with field names as
	*   // property keys and field values as string property values, but custom logic
	*   // can be implemented by setting this option to a custom extractor function.
	*   extractField: (document, fieldName) => document[fieldName],
	*
	*   // tokenize: function used to split fields into individual terms. By
	*   // default, it is also used to tokenize search queries, unless a specific
	*   // `tokenize` search option is supplied. When tokenizing an indexed field,
	*   // the field name is passed as the second argument.
	*   tokenize: (string, _fieldName) => string.split(SPACE_OR_PUNCTUATION),
	*
	*   // processTerm: function used to process each tokenized term before
	*   // indexing. It can be used for stemming and normalization. Return a falsy
	*   // value in order to discard a term. By default, it is also used to process
	*   // search queries, unless a specific `processTerm` option is supplied as a
	*   // search option. When processing a term from a indexed field, the field
	*   // name is passed as the second argument.
	*   processTerm: (term, _fieldName) => term.toLowerCase(),
	*
	*   // searchOptions: default search options, see the `search` method for
	*   // details
	*   searchOptions: undefined,
	*
	*   // fields: document fields to be indexed. Mandatory, but not set by default
	*   fields: undefined
	*
	*   // storeFields: document fields to be stored and returned as part of the
	*   // search results.
	*   storeFields: []
	* })
	* ```
	*/
	constructor(options) {
		if ((options === null || options === void 0 ? void 0 : options.fields) == null) throw new Error("MiniSearch: option \"fields\" must be provided");
		const autoVacuum = options.autoVacuum == null || options.autoVacuum === true ? defaultAutoVacuumOptions : options.autoVacuum;
		this._options = {
			...defaultOptions,
			...options,
			autoVacuum,
			searchOptions: {
				...defaultSearchOptions,
				...options.searchOptions || {}
			},
			autoSuggestOptions: {
				...defaultAutoSuggestOptions,
				...options.autoSuggestOptions || {}
			}
		};
		this._index = new SearchableMap();
		this._documentCount = 0;
		this._documentIds = /* @__PURE__ */ new Map();
		this._idToShortId = /* @__PURE__ */ new Map();
		this._fieldIds = {};
		this._fieldLength = /* @__PURE__ */ new Map();
		this._avgFieldLength = [];
		this._nextId = 0;
		this._storedFields = /* @__PURE__ */ new Map();
		this._dirtCount = 0;
		this._currentVacuum = null;
		this._enqueuedVacuum = null;
		this._enqueuedVacuumConditions = defaultVacuumConditions;
		this.addFields(this._options.fields);
	}
	/**
	* Adds a document to the index
	*
	* @param document  The document to be indexed
	*/
	add(document) {
		const { extractField, stringifyField, tokenize, processTerm, fields, idField } = this._options;
		const id = extractField(document, idField);
		if (id == null) throw new Error(`MiniSearch: document does not have ID field "${idField}"`);
		if (this._idToShortId.has(id)) throw new Error(`MiniSearch: duplicate ID ${id}`);
		const shortDocumentId = this.addDocumentId(id);
		this.saveStoredFields(shortDocumentId, document);
		for (const field of fields) {
			const fieldValue = extractField(document, field);
			if (fieldValue == null) continue;
			const tokens = tokenize(stringifyField(fieldValue, field), field);
			const fieldId = this._fieldIds[field];
			const uniqueTerms = new Set(tokens).size;
			this.addFieldLength(shortDocumentId, fieldId, this._documentCount - 1, uniqueTerms);
			for (const term of tokens) {
				const processedTerm = processTerm(term, field);
				if (Array.isArray(processedTerm)) for (const t of processedTerm) this.addTerm(fieldId, shortDocumentId, t);
				else if (processedTerm) this.addTerm(fieldId, shortDocumentId, processedTerm);
			}
		}
	}
	/**
	* Adds all the given documents to the index
	*
	* @param documents  An array of documents to be indexed
	*/
	addAll(documents) {
		for (const document of documents) this.add(document);
	}
	/**
	* Adds all the given documents to the index asynchronously.
	*
	* Returns a promise that resolves (to `undefined`) when the indexing is done.
	* This method is useful when index many documents, to avoid blocking the main
	* thread. The indexing is performed asynchronously and in chunks.
	*
	* @param documents  An array of documents to be indexed
	* @param options  Configuration options
	* @return A promise resolving to `undefined` when the indexing is done
	*/
	addAllAsync(documents, options = {}) {
		const { chunkSize = 10 } = options;
		const acc = {
			chunk: [],
			promise: Promise.resolve()
		};
		const { chunk, promise } = documents.reduce(({ chunk, promise }, document, i) => {
			chunk.push(document);
			if ((i + 1) % chunkSize === 0) return {
				chunk: [],
				promise: promise.then(() => new Promise((resolve) => setTimeout(resolve, 0))).then(() => this.addAll(chunk))
			};
			else return {
				chunk,
				promise
			};
		}, acc);
		return promise.then(() => this.addAll(chunk));
	}
	/**
	* Removes the given document from the index.
	*
	* The document to remove must NOT have changed between indexing and removal,
	* otherwise the index will be corrupted.
	*
	* This method requires passing the full document to be removed (not just the
	* ID), and immediately removes the document from the inverted index, allowing
	* memory to be released. A convenient alternative is {@link
	* MiniSearch#discard}, which needs only the document ID, and has the same
	* visible effect, but delays cleaning up the index until the next vacuuming.
	*
	* @param document  The document to be removed
	*/
	remove(document) {
		const { tokenize, processTerm, extractField, stringifyField, fields, idField } = this._options;
		const id = extractField(document, idField);
		if (id == null) throw new Error(`MiniSearch: document does not have ID field "${idField}"`);
		const shortId = this._idToShortId.get(id);
		if (shortId == null) throw new Error(`MiniSearch: cannot remove document with ID ${id}: it is not in the index`);
		for (const field of fields) {
			const fieldValue = extractField(document, field);
			if (fieldValue == null) continue;
			const tokens = tokenize(stringifyField(fieldValue, field), field);
			const fieldId = this._fieldIds[field];
			const uniqueTerms = new Set(tokens).size;
			this.removeFieldLength(shortId, fieldId, this._documentCount, uniqueTerms);
			for (const term of tokens) {
				const processedTerm = processTerm(term, field);
				if (Array.isArray(processedTerm)) for (const t of processedTerm) this.removeTerm(fieldId, shortId, t);
				else if (processedTerm) this.removeTerm(fieldId, shortId, processedTerm);
			}
		}
		this._storedFields.delete(shortId);
		this._documentIds.delete(shortId);
		this._idToShortId.delete(id);
		this._fieldLength.delete(shortId);
		this._documentCount -= 1;
	}
	/**
	* Removes all the given documents from the index. If called with no arguments,
	* it removes _all_ documents from the index.
	*
	* @param documents  The documents to be removed. If this argument is omitted,
	* all documents are removed. Note that, for removing all documents, it is
	* more efficient to call this method with no arguments than to pass all
	* documents.
	*/
	removeAll(documents) {
		if (documents) for (const document of documents) this.remove(document);
		else if (arguments.length > 0) throw new Error("Expected documents to be present. Omit the argument to remove all documents.");
		else {
			this._index = new SearchableMap();
			this._documentCount = 0;
			this._documentIds = /* @__PURE__ */ new Map();
			this._idToShortId = /* @__PURE__ */ new Map();
			this._fieldLength = /* @__PURE__ */ new Map();
			this._avgFieldLength = [];
			this._storedFields = /* @__PURE__ */ new Map();
			this._nextId = 0;
			this._currentVacuum = null;
			this._enqueuedVacuum = null;
			this._enqueuedVacuumConditions = defaultVacuumConditions;
			this._dirtCount = 0;
		}
	}
	/**
	* Discards the document with the given ID, so it won't appear in search results
	*
	* It has the same visible effect of {@link MiniSearch.remove} (both cause the
	* document to stop appearing in searches), but a different effect on the
	* internal data structures:
	*
	*   - {@link MiniSearch#remove} requires passing the full document to be
	*   removed as argument, and removes it from the inverted index immediately.
	*
	*   - {@link MiniSearch#discard} instead only needs the document ID, and
	*   works by marking the current version of the document as discarded, so it
	*   is immediately ignored by searches. This is faster and more convenient
	*   than {@link MiniSearch#remove}, but the index is not immediately
	*   modified. To take care of that, vacuuming is performed after a certain
	*   number of documents are discarded, cleaning up the index and allowing
	*   memory to be released.
	*
	* After discarding a document, it is possible to re-add a new version, and
	* only the new version will appear in searches. In other words, discarding
	* and re-adding a document works exactly like removing and re-adding it. The
	* {@link MiniSearch.replace} method can also be used to replace a document
	* with a new version.
	*
	* #### Details about vacuuming
	*
	* Repetite calls to this method would leave obsolete document references in
	* the index, invisible to searches. Two mechanisms take care of cleaning up:
	* clean up during search, and vacuuming.
	*
	*   - Upon search, whenever a discarded ID is found (and ignored for the
	*   results), references to the discarded document are removed from the
	*   inverted index entries for the search terms. This ensures that subsequent
	*   searches for the same terms do not need to skip these obsolete references
	*   again.
	*
	*   - In addition, vacuuming is performed automatically by default (see the
	*   `autoVacuum` field in {@link Options}) after a certain number of
	*   documents are discarded. Vacuuming traverses all terms in the index,
	*   cleaning up all references to discarded documents. Vacuuming can also be
	*   triggered manually by calling {@link MiniSearch#vacuum}.
	*
	* @param id  The ID of the document to be discarded
	*/
	discard(id) {
		const shortId = this._idToShortId.get(id);
		if (shortId == null) throw new Error(`MiniSearch: cannot discard document with ID ${id}: it is not in the index`);
		this._idToShortId.delete(id);
		this._documentIds.delete(shortId);
		this._storedFields.delete(shortId);
		(this._fieldLength.get(shortId) || []).forEach((fieldLength, fieldId) => {
			this.removeFieldLength(shortId, fieldId, this._documentCount, fieldLength);
		});
		this._fieldLength.delete(shortId);
		this._documentCount -= 1;
		this._dirtCount += 1;
		this.maybeAutoVacuum();
	}
	maybeAutoVacuum() {
		if (this._options.autoVacuum === false) return;
		const { minDirtFactor, minDirtCount, batchSize, batchWait } = this._options.autoVacuum;
		this.conditionalVacuum({
			batchSize,
			batchWait
		}, {
			minDirtCount,
			minDirtFactor
		});
	}
	/**
	* Discards the documents with the given IDs, so they won't appear in search
	* results
	*
	* It is equivalent to calling {@link MiniSearch#discard} for all the given
	* IDs, but with the optimization of triggering at most one automatic
	* vacuuming at the end.
	*
	* Note: to remove all documents from the index, it is faster and more
	* convenient to call {@link MiniSearch.removeAll} with no argument, instead
	* of passing all IDs to this method.
	*/
	discardAll(ids) {
		const autoVacuum = this._options.autoVacuum;
		try {
			this._options.autoVacuum = false;
			for (const id of ids) this.discard(id);
		} finally {
			this._options.autoVacuum = autoVacuum;
		}
		this.maybeAutoVacuum();
	}
	/**
	* It replaces an existing document with the given updated version
	*
	* It works by discarding the current version and adding the updated one, so
	* it is functionally equivalent to calling {@link MiniSearch#discard}
	* followed by {@link MiniSearch#add}. The ID of the updated document should
	* be the same as the original one.
	*
	* Since it uses {@link MiniSearch#discard} internally, this method relies on
	* vacuuming to clean up obsolete document references from the index, allowing
	* memory to be released (see {@link MiniSearch#discard}).
	*
	* @param updatedDocument  The updated document to replace the old version
	* with
	*/
	replace(updatedDocument) {
		const { idField, extractField } = this._options;
		const id = extractField(updatedDocument, idField);
		this.discard(id);
		this.add(updatedDocument);
	}
	/**
	* Triggers a manual vacuuming, cleaning up references to discarded documents
	* from the inverted index
	*
	* Vacuuming is only useful for applications that use the {@link
	* MiniSearch#discard} or {@link MiniSearch#replace} methods.
	*
	* By default, vacuuming is performed automatically when needed (controlled by
	* the `autoVacuum` field in {@link Options}), so there is usually no need to
	* call this method, unless one wants to make sure to perform vacuuming at a
	* specific moment.
	*
	* Vacuuming traverses all terms in the inverted index in batches, and cleans
	* up references to discarded documents from the posting list, allowing memory
	* to be released.
	*
	* The method takes an optional object as argument with the following keys:
	*
	*   - `batchSize`: the size of each batch (1000 by default)
	*
	*   - `batchWait`: the number of milliseconds to wait between batches (10 by
	*   default)
	*
	* On large indexes, vacuuming could have a non-negligible cost: batching
	* avoids blocking the thread for long, diluting this cost so that it is not
	* negatively affecting the application. Nonetheless, this method should only
	* be called when necessary, and relying on automatic vacuuming is usually
	* better.
	*
	* It returns a promise that resolves (to undefined) when the clean up is
	* completed. If vacuuming is already ongoing at the time this method is
	* called, a new one is enqueued immediately after the ongoing one, and a
	* corresponding promise is returned. However, no more than one vacuuming is
	* enqueued on top of the ongoing one, even if this method is called more
	* times (enqueuing multiple ones would be useless).
	*
	* @param options  Configuration options for the batch size and delay. See
	* {@link VacuumOptions}.
	*/
	vacuum(options = {}) {
		return this.conditionalVacuum(options);
	}
	conditionalVacuum(options, conditions) {
		if (this._currentVacuum) {
			this._enqueuedVacuumConditions = this._enqueuedVacuumConditions && conditions;
			if (this._enqueuedVacuum != null) return this._enqueuedVacuum;
			this._enqueuedVacuum = this._currentVacuum.then(() => {
				const conditions = this._enqueuedVacuumConditions;
				this._enqueuedVacuumConditions = defaultVacuumConditions;
				return this.performVacuuming(options, conditions);
			});
			return this._enqueuedVacuum;
		}
		if (this.vacuumConditionsMet(conditions) === false) return Promise.resolve();
		this._currentVacuum = this.performVacuuming(options);
		return this._currentVacuum;
	}
	async performVacuuming(options, conditions) {
		const initialDirtCount = this._dirtCount;
		const indexWhenVacuumStarted = this._index;
		if (this.vacuumConditionsMet(conditions)) {
			const batchSize = options.batchSize || defaultVacuumOptions.batchSize;
			const batchWait = options.batchWait || defaultVacuumOptions.batchWait;
			let i = 1;
			for (const [term, fieldsData] of this._index) {
				if (this._index !== indexWhenVacuumStarted) return;
				for (const [fieldId, fieldIndex] of fieldsData) for (const [shortId] of fieldIndex) {
					if (this._documentIds.has(shortId)) continue;
					if (fieldIndex.size <= 1) fieldsData.delete(fieldId);
					else fieldIndex.delete(shortId);
				}
				if (this._index.get(term).size === 0) this._index.delete(term);
				if (i % batchSize === 0) await new Promise((resolve) => setTimeout(resolve, batchWait));
				i += 1;
			}
			this._dirtCount -= initialDirtCount;
		}
		await null;
		this._currentVacuum = this._enqueuedVacuum;
		this._enqueuedVacuum = null;
	}
	vacuumConditionsMet(conditions) {
		if (conditions == null) return true;
		let { minDirtCount, minDirtFactor } = conditions;
		minDirtCount = minDirtCount || defaultAutoVacuumOptions.minDirtCount;
		minDirtFactor = minDirtFactor || defaultAutoVacuumOptions.minDirtFactor;
		return this.dirtCount >= minDirtCount && this.dirtFactor >= minDirtFactor;
	}
	/**
	* Is `true` if a vacuuming operation is ongoing, `false` otherwise
	*/
	get isVacuuming() {
		return this._currentVacuum != null;
	}
	/**
	* The number of documents discarded since the most recent vacuuming
	*/
	get dirtCount() {
		return this._dirtCount;
	}
	/**
	* A number between 0 and 1 giving an indication about the proportion of
	* documents that are discarded, and can therefore be cleaned up by vacuuming.
	* A value close to 0 means that the index is relatively clean, while a higher
	* value means that the index is relatively dirty, and vacuuming could release
	* memory.
	*/
	get dirtFactor() {
		return this._dirtCount / (1 + this._documentCount + this._dirtCount);
	}
	/**
	* Returns `true` if a document with the given ID is present in the index and
	* available for search, `false` otherwise
	*
	* @param id  The document ID
	*/
	has(id) {
		return this._idToShortId.has(id);
	}
	/**
	* Returns the stored fields (as configured in the `storeFields` constructor
	* option) for the given document ID. Returns `undefined` if the document is
	* not present in the index.
	*
	* @param id  The document ID
	*/
	getStoredFields(id) {
		const shortId = this._idToShortId.get(id);
		if (shortId == null) return;
		return this._storedFields.get(shortId);
	}
	/**
	* Search for documents matching the given search query.
	*
	* The result is a list of scored document IDs matching the query, sorted by
	* descending score, and each including data about which terms were matched and
	* in which fields.
	*
	* ### Basic usage:
	*
	* ```javascript
	* // Search for "zen art motorcycle" with default options: terms have to match
	* // exactly, and individual terms are joined with OR
	* miniSearch.search('zen art motorcycle')
	* // => [ { id: 2, score: 2.77258, match: { ... } }, { id: 4, score: 1.38629, match: { ... } } ]
	* ```
	*
	* ### Restrict search to specific fields:
	*
	* ```javascript
	* // Search only in the 'title' field
	* miniSearch.search('zen', { fields: ['title'] })
	* ```
	*
	* ### Field boosting:
	*
	* ```javascript
	* // Boost a field
	* miniSearch.search('zen', { boost: { title: 2 } })
	* ```
	*
	* ### Prefix search:
	*
	* ```javascript
	* // Search for "moto" with prefix search (it will match documents
	* // containing terms that start with "moto" or "neuro")
	* miniSearch.search('moto neuro', { prefix: true })
	* ```
	*
	* ### Fuzzy search:
	*
	* ```javascript
	* // Search for "ismael" with fuzzy search (it will match documents containing
	* // terms similar to "ismael", with a maximum edit distance of 0.2 term.length
	* // (rounded to nearest integer)
	* miniSearch.search('ismael', { fuzzy: 0.2 })
	* ```
	*
	* ### Combining strategies:
	*
	* ```javascript
	* // Mix of exact match, prefix search, and fuzzy search
	* miniSearch.search('ismael mob', {
	*  prefix: true,
	*  fuzzy: 0.2
	* })
	* ```
	*
	* ### Advanced prefix and fuzzy search:
	*
	* ```javascript
	* // Perform fuzzy and prefix search depending on the search term. Here
	* // performing prefix and fuzzy search only on terms longer than 3 characters
	* miniSearch.search('ismael mob', {
	*  prefix: term => term.length > 3
	*  fuzzy: term => term.length > 3 ? 0.2 : null
	* })
	* ```
	*
	* ### Combine with AND:
	*
	* ```javascript
	* // Combine search terms with AND (to match only documents that contain both
	* // "motorcycle" and "art")
	* miniSearch.search('motorcycle art', { combineWith: 'AND' })
	* ```
	*
	* ### Combine with AND_NOT:
	*
	* There is also an AND_NOT combinator, that finds documents that match the
	* first term, but do not match any of the other terms. This combinator is
	* rarely useful with simple queries, and is meant to be used with advanced
	* query combinations (see later for more details).
	*
	* ### Filtering results:
	*
	* Filtering of the final results can be done by passing a filter function
	* in the search options:
	*
	* ```javascript
	* // Filter only results in the 'fiction' category (assuming that 'category'
	* // is a stored field)
	* miniSearch.search('motorcycle art', {
	*   filter: (result) => result.category === 'fiction'
	* })
	* ```
	*
	* When working with advanced combination of queries, then the given filter
	* function will be run on the intermediate results.
	*
	* ```javascript
	* miniSearch.search({
	*   combineWith: 'OR',
	*   queries: [{
	*     queries: ['motorcycle art'],
	*     filter: (result) => result.category === 'fiction'
	*   }, {
	*     queries: ['abstract art'],
	*     filter: (result) => result.category === 'history'
	*   }]
	* })
	* ````
	*
	* ### Wildcard query
	*
	* Searching for an empty string (assuming the default tokenizer) returns no
	* results. Sometimes though, one needs to match all documents, like in a
	* "wildcard" search. This is possible by passing the special value
	* {@link MiniSearch.wildcard} as the query:
	*
	* ```javascript
	* // Return search results for all documents
	* miniSearch.search(MiniSearch.wildcard)
	* ```
	*
	* Note that search options such as `filter` and `boostDocument` are still
	* applied, influencing which results are returned, and their order:
	*
	* ```javascript
	* // Return search results for all documents in the 'fiction' category
	* miniSearch.search(MiniSearch.wildcard, {
	*   filter: (result) => result.category === 'fiction'
	* })
	* ```
	*
	* ### Advanced combination of queries:
	*
	* It is possible to combine different subqueries with OR, AND, and AND_NOT,
	* and even with different search options, by passing a query expression
	* tree object as the first argument, instead of a string.
	*
	* ```javascript
	* // Search for documents that contain "zen" and ("motorcycle" or "archery")
	* miniSearch.search({
	*   combineWith: 'AND',
	*   queries: [
	*     'zen',
	*     {
	*       combineWith: 'OR',
	*       queries: ['motorcycle', 'archery']
	*     }
	*   ]
	* })
	*
	* // Search for documents that contain ("apple" or "pear") but not "juice" and
	* // not "tree"
	* miniSearch.search({
	*   combineWith: 'AND_NOT',
	*   queries: [
	*     {
	*       combineWith: 'OR',
	*       queries: ['apple', 'pear']
	*     },
	*     'juice',
	*     'tree'
	*   ]
	* })
	* ```
	*
	* Each node in the expression tree can be either a string, or an object that
	* supports all {@link SearchOptions} fields, plus a `queries` array field for
	* subqueries.
	*
	* Note that, while this can become complicated to do by hand for complex or
	* deeply nested queries, it provides a formalized expression tree API for
	* external libraries that implement a parser for custom query languages.
	*
	* @param query  Search query
	* @param searchOptions  Search options. Each option, if not given, defaults to the corresponding value of `searchOptions` given to the constructor, or to the library default.
	*/
	search(query, searchOptions = {}) {
		const { searchOptions: globalSearchOptions } = this._options;
		const searchOptionsWithDefaults = {
			...globalSearchOptions,
			...searchOptions
		};
		const rawResults = this.executeQuery(query, searchOptions);
		const results = [];
		for (const [docId, rawValue] of rawResults) {
			const result = this.makeResult(docId, rawValue);
			if (searchOptionsWithDefaults.filter == null || searchOptionsWithDefaults.filter(result)) results.push(result);
		}
		if (query === MiniSearch.wildcard && searchOptionsWithDefaults.boostDocument == null) return results;
		results.sort(byScore);
		return results;
	}
	/**
	* Provide suggestions for the given search query
	*
	* The result is a list of suggested modified search queries, derived from the
	* given search query, each with a relevance score, sorted by descending score.
	*
	* By default, it uses the same options used for search, except that by
	* default it performs prefix search on the last term of the query, and
	* combine terms with `'AND'` (requiring all query terms to match). Custom
	* options can be passed as a second argument. Defaults can be changed upon
	* calling the {@link MiniSearch} constructor, by passing a
	* `autoSuggestOptions` option.
	*
	* ### Basic usage:
	*
	* ```javascript
	* // Get suggestions for 'neuro':
	* miniSearch.autoSuggest('neuro')
	* // => [ { suggestion: 'neuromancer', terms: [ 'neuromancer' ], score: 0.46240 } ]
	* ```
	*
	* ### Multiple words:
	*
	* ```javascript
	* // Get suggestions for 'zen ar':
	* miniSearch.autoSuggest('zen ar')
	* // => [
	* //  { suggestion: 'zen archery art', terms: [ 'zen', 'archery', 'art' ], score: 1.73332 },
	* //  { suggestion: 'zen art', terms: [ 'zen', 'art' ], score: 1.21313 }
	* // ]
	* ```
	*
	* ### Fuzzy suggestions:
	*
	* ```javascript
	* // Correct spelling mistakes using fuzzy search:
	* miniSearch.autoSuggest('neromancer', { fuzzy: 0.2 })
	* // => [ { suggestion: 'neuromancer', terms: [ 'neuromancer' ], score: 1.03998 } ]
	* ```
	*
	* ### Filtering:
	*
	* ```javascript
	* // Get suggestions for 'zen ar', but only within the 'fiction' category
	* // (assuming that 'category' is a stored field):
	* miniSearch.autoSuggest('zen ar', {
	*   filter: (result) => result.category === 'fiction'
	* })
	* // => [
	* //  { suggestion: 'zen archery art', terms: [ 'zen', 'archery', 'art' ], score: 1.73332 },
	* //  { suggestion: 'zen art', terms: [ 'zen', 'art' ], score: 1.21313 }
	* // ]
	* ```
	*
	* @param queryString  Query string to be expanded into suggestions
	* @param options  Search options. The supported options and default values
	* are the same as for the {@link MiniSearch#search} method, except that by
	* default prefix search is performed on the last term in the query, and terms
	* are combined with `'AND'`.
	* @return  A sorted array of suggestions sorted by relevance score.
	*/
	autoSuggest(queryString, options = {}) {
		options = {
			...this._options.autoSuggestOptions,
			...options
		};
		const suggestions = /* @__PURE__ */ new Map();
		for (const { score, terms } of this.search(queryString, options)) {
			const phrase = terms.join(" ");
			const suggestion = suggestions.get(phrase);
			if (suggestion != null) {
				suggestion.score += score;
				suggestion.count += 1;
			} else suggestions.set(phrase, {
				score,
				terms,
				count: 1
			});
		}
		const results = [];
		for (const [suggestion, { score, terms, count }] of suggestions) results.push({
			suggestion,
			terms,
			score: score / count
		});
		results.sort(byScore);
		return results;
	}
	/**
	* Total number of documents available to search
	*/
	get documentCount() {
		return this._documentCount;
	}
	/**
	* Number of terms in the index
	*/
	get termCount() {
		return this._index.size;
	}
	/**
	* Deserializes a JSON index (serialized with `JSON.stringify(miniSearch)`)
	* and instantiates a MiniSearch instance. It should be given the same options
	* originally used when serializing the index.
	*
	* ### Usage:
	*
	* ```javascript
	* // If the index was serialized with:
	* let miniSearch = new MiniSearch({ fields: ['title', 'text'] })
	* miniSearch.addAll(documents)
	*
	* const json = JSON.stringify(miniSearch)
	* // It can later be deserialized like this:
	* miniSearch = MiniSearch.loadJSON(json, { fields: ['title', 'text'] })
	* ```
	*
	* @param json  JSON-serialized index
	* @param options  configuration options, same as the constructor
	* @return An instance of MiniSearch deserialized from the given JSON.
	*/
	static loadJSON(json, options) {
		if (options == null) throw new Error("MiniSearch: loadJSON should be given the same options used when serializing the index");
		return this.loadJS(JSON.parse(json), options);
	}
	/**
	* Async equivalent of {@link MiniSearch.loadJSON}
	*
	* This function is an alternative to {@link MiniSearch.loadJSON} that returns
	* a promise, and loads the index in batches, leaving pauses between them to avoid
	* blocking the main thread. It tends to be slower than the synchronous
	* version, but does not block the main thread, so it can be a better choice
	* when deserializing very large indexes.
	*
	* @param json  JSON-serialized index
	* @param options  configuration options, same as the constructor
	* @return A Promise that will resolve to an instance of MiniSearch deserialized from the given JSON.
	*/
	static async loadJSONAsync(json, options) {
		if (options == null) throw new Error("MiniSearch: loadJSON should be given the same options used when serializing the index");
		return this.loadJSAsync(JSON.parse(json), options);
	}
	/**
	* Returns the default value of an option. It will throw an error if no option
	* with the given name exists.
	*
	* @param optionName  Name of the option
	* @return The default value of the given option
	*
	* ### Usage:
	*
	* ```javascript
	* // Get default tokenizer
	* MiniSearch.getDefault('tokenize')
	*
	* // Get default term processor
	* MiniSearch.getDefault('processTerm')
	*
	* // Unknown options will throw an error
	* MiniSearch.getDefault('notExisting')
	* // => throws 'MiniSearch: unknown option "notExisting"'
	* ```
	*/
	static getDefault(optionName) {
		if (defaultOptions.hasOwnProperty(optionName)) return getOwnProperty(defaultOptions, optionName);
		else throw new Error(`MiniSearch: unknown option "${optionName}"`);
	}
	/**
	* @ignore
	*/
	static loadJS(js, options) {
		const { index, documentIds, fieldLength, storedFields, serializationVersion } = js;
		const miniSearch = this.instantiateMiniSearch(js, options);
		miniSearch._documentIds = objectToNumericMap(documentIds);
		miniSearch._fieldLength = objectToNumericMap(fieldLength);
		miniSearch._storedFields = objectToNumericMap(storedFields);
		for (const [shortId, id] of miniSearch._documentIds) miniSearch._idToShortId.set(id, shortId);
		for (const [term, data] of index) {
			const dataMap = /* @__PURE__ */ new Map();
			for (const fieldId of Object.keys(data)) {
				let indexEntry = data[fieldId];
				if (serializationVersion === 1) indexEntry = indexEntry.ds;
				dataMap.set(parseInt(fieldId, 10), objectToNumericMap(indexEntry));
			}
			miniSearch._index.set(term, dataMap);
		}
		return miniSearch;
	}
	/**
	* @ignore
	*/
	static async loadJSAsync(js, options) {
		const { index, documentIds, fieldLength, storedFields, serializationVersion } = js;
		const miniSearch = this.instantiateMiniSearch(js, options);
		miniSearch._documentIds = await objectToNumericMapAsync(documentIds);
		miniSearch._fieldLength = await objectToNumericMapAsync(fieldLength);
		miniSearch._storedFields = await objectToNumericMapAsync(storedFields);
		for (const [shortId, id] of miniSearch._documentIds) miniSearch._idToShortId.set(id, shortId);
		let count = 0;
		for (const [term, data] of index) {
			const dataMap = /* @__PURE__ */ new Map();
			for (const fieldId of Object.keys(data)) {
				let indexEntry = data[fieldId];
				if (serializationVersion === 1) indexEntry = indexEntry.ds;
				dataMap.set(parseInt(fieldId, 10), await objectToNumericMapAsync(indexEntry));
			}
			if (++count % 1e3 === 0) await wait(0);
			miniSearch._index.set(term, dataMap);
		}
		return miniSearch;
	}
	/**
	* @ignore
	*/
	static instantiateMiniSearch(js, options) {
		const { documentCount, nextId, fieldIds, averageFieldLength, dirtCount, serializationVersion } = js;
		if (serializationVersion !== 1 && serializationVersion !== 2) throw new Error("MiniSearch: cannot deserialize an index created with an incompatible version");
		const miniSearch = new MiniSearch(options);
		miniSearch._documentCount = documentCount;
		miniSearch._nextId = nextId;
		miniSearch._idToShortId = /* @__PURE__ */ new Map();
		miniSearch._fieldIds = fieldIds;
		miniSearch._avgFieldLength = averageFieldLength;
		miniSearch._dirtCount = dirtCount || 0;
		miniSearch._index = new SearchableMap();
		return miniSearch;
	}
	/**
	* @ignore
	*/
	executeQuery(query, searchOptions = {}) {
		if (query === MiniSearch.wildcard) return this.executeWildcardQuery(searchOptions);
		if (typeof query !== "string") {
			const options = {
				...searchOptions,
				filter: void 0,
				...query,
				queries: void 0
			};
			const results = query.queries.map((subquery) => this.executeQuery(subquery, options));
			const combined = this.combineResults(results, options.combineWith);
			if (options.filter) for (const [docId, rawValue] of combined) {
				const result = this.makeResult(docId, rawValue);
				if (!options.filter(result)) combined.delete(docId);
			}
			return combined;
		}
		const { tokenize, processTerm, searchOptions: globalSearchOptions } = this._options;
		const options = {
			tokenize,
			processTerm,
			...globalSearchOptions,
			...searchOptions
		};
		const { tokenize: searchTokenize, processTerm: searchProcessTerm } = options;
		const results = searchTokenize(query).flatMap((term) => searchProcessTerm(term)).filter((term) => !!term).map(termToQuerySpec(options)).map((query) => this.executeQuerySpec(query, options));
		return this.combineResults(results, options.combineWith);
	}
	/**
	* @ignore
	*/
	executeQuerySpec(query, searchOptions) {
		const options = {
			...this._options.searchOptions,
			...searchOptions
		};
		const boosts = (options.fields || this._options.fields).reduce((boosts, field) => ({
			...boosts,
			[field]: getOwnProperty(options.boost, field) || 1
		}), {});
		const { boostDocument, weights, maxFuzzy, bm25: bm25params } = options;
		const { fuzzy: fuzzyWeight, prefix: prefixWeight } = {
			...defaultSearchOptions.weights,
			...weights
		};
		const data = this._index.get(query.term);
		const results = this.termResults(query.term, query.term, 1, query.termBoost, data, boosts, boostDocument, bm25params);
		let prefixMatches;
		let fuzzyMatches;
		if (query.prefix) prefixMatches = this._index.atPrefix(query.term);
		if (query.fuzzy) {
			const fuzzy = query.fuzzy === true ? .2 : query.fuzzy;
			const maxDistance = fuzzy < 1 ? Math.min(maxFuzzy, Math.round(query.term.length * fuzzy)) : fuzzy;
			if (maxDistance) fuzzyMatches = this._index.fuzzyGet(query.term, maxDistance);
		}
		if (prefixMatches) for (const [term, data] of prefixMatches) {
			const distance = term.length - query.term.length;
			if (!distance) continue;
			fuzzyMatches === null || fuzzyMatches === void 0 || fuzzyMatches.delete(term);
			const weight = prefixWeight * term.length / (term.length + .3 * distance);
			this.termResults(query.term, term, weight, query.termBoost, data, boosts, boostDocument, bm25params, results);
		}
		if (fuzzyMatches) for (const term of fuzzyMatches.keys()) {
			const [data, distance] = fuzzyMatches.get(term);
			if (!distance) continue;
			const weight = fuzzyWeight * term.length / (term.length + distance);
			this.termResults(query.term, term, weight, query.termBoost, data, boosts, boostDocument, bm25params, results);
		}
		return results;
	}
	/**
	* @ignore
	*/
	executeWildcardQuery(searchOptions) {
		const results = /* @__PURE__ */ new Map();
		const options = {
			...this._options.searchOptions,
			...searchOptions
		};
		for (const [shortId, id] of this._documentIds) {
			const score = options.boostDocument ? options.boostDocument(id, "", this._storedFields.get(shortId)) : 1;
			results.set(shortId, {
				score,
				terms: [],
				match: {}
			});
		}
		return results;
	}
	/**
	* @ignore
	*/
	combineResults(results, combineWith = OR) {
		if (results.length === 0) return /* @__PURE__ */ new Map();
		const operator = combineWith.toLowerCase();
		const combinator = combinators[operator];
		if (!combinator) throw new Error(`Invalid combination operator: ${combineWith}`);
		return results.reduce(combinator) || /* @__PURE__ */ new Map();
	}
	/**
	* Allows serialization of the index to JSON, to possibly store it and later
	* deserialize it with {@link MiniSearch.loadJSON}.
	*
	* Normally one does not directly call this method, but rather call the
	* standard JavaScript `JSON.stringify()` passing the {@link MiniSearch}
	* instance, and JavaScript will internally call this method. Upon
	* deserialization, one must pass to {@link MiniSearch.loadJSON} the same
	* options used to create the original instance that was serialized.
	*
	* ### Usage:
	*
	* ```javascript
	* // Serialize the index:
	* let miniSearch = new MiniSearch({ fields: ['title', 'text'] })
	* miniSearch.addAll(documents)
	* const json = JSON.stringify(miniSearch)
	*
	* // Later, to deserialize it:
	* miniSearch = MiniSearch.loadJSON(json, { fields: ['title', 'text'] })
	* ```
	*
	* @return A plain-object serializable representation of the search index.
	*/
	toJSON() {
		const index = [];
		for (const [term, fieldIndex] of this._index) {
			const data = {};
			for (const [fieldId, freqs] of fieldIndex) data[fieldId] = Object.fromEntries(freqs);
			index.push([term, data]);
		}
		return {
			documentCount: this._documentCount,
			nextId: this._nextId,
			documentIds: Object.fromEntries(this._documentIds),
			fieldIds: this._fieldIds,
			fieldLength: Object.fromEntries(this._fieldLength),
			averageFieldLength: this._avgFieldLength,
			storedFields: Object.fromEntries(this._storedFields),
			dirtCount: this._dirtCount,
			index,
			serializationVersion: 2
		};
	}
	/**
	* @ignore
	*/
	termResults(sourceTerm, derivedTerm, termWeight, termBoost, fieldTermData, fieldBoosts, boostDocumentFn, bm25params, results = /* @__PURE__ */ new Map()) {
		if (fieldTermData == null) return results;
		for (const field of Object.keys(fieldBoosts)) {
			const fieldBoost = fieldBoosts[field];
			const fieldId = this._fieldIds[field];
			const fieldTermFreqs = fieldTermData.get(fieldId);
			if (fieldTermFreqs == null) continue;
			let matchingFields;
			if (this._dirtCount === 0) matchingFields = fieldTermFreqs.size;
			else {
				matchingFields = 0;
				for (const docId of fieldTermFreqs.keys()) if (this._documentIds.has(docId)) matchingFields += 1;
				else {
					this.removeTerm(fieldId, docId, derivedTerm);
					fieldTermFreqs.delete(docId);
				}
			}
			const avgFieldLength = this._avgFieldLength[fieldId];
			for (const docId of fieldTermFreqs.keys()) {
				const docBoost = boostDocumentFn ? boostDocumentFn(this._documentIds.get(docId), derivedTerm, this._storedFields.get(docId)) : 1;
				if (!docBoost) continue;
				const termFreq = fieldTermFreqs.get(docId);
				const fieldLength = this._fieldLength.get(docId)[fieldId];
				const rawScore = calcBM25Score(termFreq, matchingFields, this._documentCount, fieldLength, avgFieldLength, bm25params);
				const weightedScore = termWeight * termBoost * fieldBoost * docBoost * rawScore;
				const result = results.get(docId);
				if (result) {
					result.score += weightedScore;
					assignUniqueTerm(result.terms, sourceTerm);
					const match = getOwnProperty(result.match, derivedTerm);
					if (match) match.push(field);
					else result.match[derivedTerm] = [field];
				} else results.set(docId, {
					score: weightedScore,
					terms: [sourceTerm],
					match: { [derivedTerm]: [field] }
				});
			}
		}
		return results;
	}
	/**
	* @ignore
	*/
	makeResult(docId, { score, terms, match }) {
		const quality = terms.length || 1;
		const result = {
			id: this._documentIds.get(docId),
			score: score * quality,
			terms: Object.keys(match),
			queryTerms: terms,
			match
		};
		Object.assign(result, this._storedFields.get(docId));
		return result;
	}
	/**
	* @ignore
	*/
	addTerm(fieldId, documentId, term) {
		const indexData = this._index.fetch(term, createMap);
		let fieldIndex = indexData.get(fieldId);
		if (fieldIndex == null) {
			fieldIndex = /* @__PURE__ */ new Map();
			fieldIndex.set(documentId, 1);
			indexData.set(fieldId, fieldIndex);
		} else {
			const docs = fieldIndex.get(documentId);
			fieldIndex.set(documentId, (docs || 0) + 1);
		}
	}
	/**
	* @ignore
	*/
	removeTerm(fieldId, documentId, term) {
		if (!this._index.has(term)) {
			this.warnDocumentChanged(documentId, fieldId, term);
			return;
		}
		const indexData = this._index.fetch(term, createMap);
		const fieldIndex = indexData.get(fieldId);
		if (fieldIndex == null || fieldIndex.get(documentId) == null) this.warnDocumentChanged(documentId, fieldId, term);
		else if (fieldIndex.get(documentId) <= 1) {
			if (fieldIndex.size <= 1) indexData.delete(fieldId);
			else fieldIndex.delete(documentId);
		} else fieldIndex.set(documentId, fieldIndex.get(documentId) - 1);
		if (this._index.get(term).size === 0) this._index.delete(term);
	}
	/**
	* @ignore
	*/
	warnDocumentChanged(shortDocumentId, fieldId, term) {
		for (const fieldName of Object.keys(this._fieldIds)) if (this._fieldIds[fieldName] === fieldId) {
			this._options.logger("warn", `MiniSearch: document with ID ${this._documentIds.get(shortDocumentId)} has changed before removal: term "${term}" was not present in field "${fieldName}". Removing a document after it has changed can corrupt the index!`, "version_conflict");
			return;
		}
	}
	/**
	* @ignore
	*/
	addDocumentId(documentId) {
		const shortDocumentId = this._nextId;
		this._idToShortId.set(documentId, shortDocumentId);
		this._documentIds.set(shortDocumentId, documentId);
		this._documentCount += 1;
		this._nextId += 1;
		return shortDocumentId;
	}
	/**
	* @ignore
	*/
	addFields(fields) {
		for (let i = 0; i < fields.length; i++) this._fieldIds[fields[i]] = i;
	}
	/**
	* @ignore
	*/
	addFieldLength(documentId, fieldId, count, length) {
		let fieldLengths = this._fieldLength.get(documentId);
		if (fieldLengths == null) this._fieldLength.set(documentId, fieldLengths = []);
		fieldLengths[fieldId] = length;
		const totalFieldLength = (this._avgFieldLength[fieldId] || 0) * count + length;
		this._avgFieldLength[fieldId] = totalFieldLength / (count + 1);
	}
	/**
	* @ignore
	*/
	removeFieldLength(documentId, fieldId, count, length) {
		if (count === 1) {
			this._avgFieldLength[fieldId] = 0;
			return;
		}
		const totalFieldLength = this._avgFieldLength[fieldId] * count - length;
		this._avgFieldLength[fieldId] = totalFieldLength / (count - 1);
	}
	/**
	* @ignore
	*/
	saveStoredFields(documentId, doc) {
		const { storeFields, extractField } = this._options;
		if (storeFields == null || storeFields.length === 0) return;
		let documentFields = this._storedFields.get(documentId);
		if (documentFields == null) this._storedFields.set(documentId, documentFields = {});
		for (const fieldName of storeFields) {
			const fieldValue = extractField(doc, fieldName);
			if (fieldValue !== void 0) documentFields[fieldName] = fieldValue;
		}
	}
};
/**
* The special wildcard symbol that can be passed to {@link MiniSearch#search}
* to match all documents
*/
MiniSearch.wildcard = Symbol("*");
const getOwnProperty = (object, property) => Object.prototype.hasOwnProperty.call(object, property) ? object[property] : void 0;
const combinators = {
	[OR]: (a, b) => {
		for (const docId of b.keys()) {
			const existing = a.get(docId);
			if (existing == null) a.set(docId, b.get(docId));
			else {
				const { score, terms, match } = b.get(docId);
				existing.score = existing.score + score;
				existing.match = Object.assign(existing.match, match);
				assignUniqueTerms(existing.terms, terms);
			}
		}
		return a;
	},
	[AND]: (a, b) => {
		const combined = /* @__PURE__ */ new Map();
		for (const docId of b.keys()) {
			const existing = a.get(docId);
			if (existing == null) continue;
			const { score, terms, match } = b.get(docId);
			assignUniqueTerms(existing.terms, terms);
			combined.set(docId, {
				score: existing.score + score,
				terms: existing.terms,
				match: Object.assign(existing.match, match)
			});
		}
		return combined;
	},
	[AND_NOT]: (a, b) => {
		for (const docId of b.keys()) a.delete(docId);
		return a;
	}
};
const defaultBM25params = {
	k: 1.2,
	b: .7,
	d: .5
};
const calcBM25Score = (termFreq, matchingCount, totalCount, fieldLength, avgFieldLength, bm25params) => {
	const { k, b, d } = bm25params;
	return Math.log(1 + (totalCount - matchingCount + .5) / (matchingCount + .5)) * (d + termFreq * (k + 1) / (termFreq + k * (1 - b + b * fieldLength / avgFieldLength)));
};
const termToQuerySpec = (options) => (term, i, terms) => {
	return {
		term,
		fuzzy: typeof options.fuzzy === "function" ? options.fuzzy(term, i, terms) : options.fuzzy || false,
		prefix: typeof options.prefix === "function" ? options.prefix(term, i, terms) : options.prefix === true,
		termBoost: typeof options.boostTerm === "function" ? options.boostTerm(term, i, terms) : 1
	};
};
const defaultOptions = {
	idField: "id",
	extractField: (document, fieldName) => document[fieldName],
	stringifyField: (fieldValue, fieldName) => fieldValue.toString(),
	tokenize: (text) => text.split(SPACE_OR_PUNCTUATION),
	processTerm: (term) => term.toLowerCase(),
	fields: void 0,
	searchOptions: void 0,
	storeFields: [],
	logger: (level, message) => {
		if (typeof (console === null || console === void 0 ? void 0 : console[level]) === "function") console[level](message);
	},
	autoVacuum: true
};
const defaultSearchOptions = {
	combineWith: OR,
	prefix: false,
	fuzzy: false,
	maxFuzzy: 6,
	boost: {},
	weights: {
		fuzzy: .45,
		prefix: .375
	},
	bm25: defaultBM25params
};
const defaultAutoSuggestOptions = {
	combineWith: AND,
	prefix: (term, i, terms) => i === terms.length - 1
};
const defaultVacuumOptions = {
	batchSize: 1e3,
	batchWait: 10
};
const defaultVacuumConditions = {
	minDirtFactor: .1,
	minDirtCount: 20
};
const defaultAutoVacuumOptions = {
	...defaultVacuumOptions,
	...defaultVacuumConditions
};
const assignUniqueTerm = (target, term) => {
	if (!target.includes(term)) target.push(term);
};
const assignUniqueTerms = (target, source) => {
	for (const term of source) if (!target.includes(term)) target.push(term);
};
const byScore = ({ score: a }, { score: b }) => b - a;
const createMap = () => /* @__PURE__ */ new Map();
const objectToNumericMap = (object) => {
	const map = /* @__PURE__ */ new Map();
	for (const key of Object.keys(object)) map.set(parseInt(key, 10), object[key]);
	return map;
};
const objectToNumericMapAsync = async (object) => {
	const map = /* @__PURE__ */ new Map();
	let count = 0;
	for (const key of Object.keys(object)) {
		map.set(parseInt(key, 10), object[key]);
		if (++count % 1e3 === 0) await wait(0);
	}
	return map;
};
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const SPACE_OR_PUNCTUATION = /[\n\r\p{Z}\p{P}]+/u;
// src/data/search.ts
function tokenize(value) {
	return (value.normalize("NFKC").toLowerCase().match(/\p{Script=Han}+|(?:(?!\p{Script=Han})[\p{L}\p{N}])+/gu) ?? []).flatMap((word) => {
		if (!/^\p{Script=Han}/u.test(word)) return [word];
		const chars = Array.from(word);
		return [...chars, ...chars.slice(1).map((c, i) => chars[i] + c)];
	});
}
function normalizeExperimentCode(value) {
	return value.replace(/^([a-z]{4})([0-9]{4})$/i, "$1-$2");
}
function buildSearch(rows) {
	const index = new MiniSearch({
		fields: [
			"title",
			"code",
			"text"
		],
		tokenize
	});
	const byId = new Map(rows.map((row) => [row.id, row]));
	index.addAll([...byId.values()]);
	return (query) => {
		const q = query.trim().toLowerCase();
		if (!q) return rows;
		const normalized = normalizeExperimentCode(q);
		const hits = index.search(q, {
			combineWith: "AND",
			boost: {
				code: 5,
				title: 3
			},
			prefix: true,
			fuzzy: (word) => word.length >= 4 && /^[a-z]+$/i.test(word) ? .2 : false
		});
		const matches = new Set(hits.map((h) => byId.get(String(h.id))));
		const exact = [];
		for (const row of rows) {
			const code = row.code?.toLowerCase();
			if (code === q || code === normalized || row.id.toLowerCase() === q) exact.push(row);
			if ([
				row.title,
				row.code,
				row.text
			].some((v) => v?.toLowerCase().includes(q))) matches.add(row);
		}
		return [.../* @__PURE__ */ new Set([...exact, ...matches])];
	};
}
function projectText(p) {
	return [
		p.intro,
		p.responsible,
		...p.memberNames ?? [],
		...p.history.flatMap((h) => [h.conclusion, ...h.files])
	].join(" ");
}
function experimentText(e) {
	return [
		e.summary,
		e.plan,
		e.report,
		e.goal,
		e.deliverable,
		...e.files,
		...e.materials.flatMap((m) => [
			m.name,
			m.code,
			m.locationText
		]),
		...e.logs.map((l) => l.text)
	].join(" ");
}
// src/host/service.js
const ownerId = localOwner.id;
const projectKey = projectPrefix();
const experimentKey = experimentPrefix;
const config = /* @__PURE__ */ new Map([
	[todoKey, "todo"],
	[calendarKey, "appointment"],
	[timerKey, "timer"],
	[designKey, "design"]
]);
function documents(snapshot, protocols, lab) {
	const docs = [];
	function add(entity, item, text, code = item.code ?? item.id) {
		if (item.ownerId && item.ownerId !== ownerId) return;
		const { id } = item;
		const summary = {
			entity,
			id,
			title: item.title || item.name || item.code || id,
			code
		};
		if (entity === "design") summary.file = designLocation(item);
		if (entity === "protocol" && item.file) summary.file = item.file;
		if (entity === "batch") summary.materialId = item.materialId;
		docs.push({
			...summary,
			id: entity + ":" + id,
			summary,
			text,
			record: item
		});
	}
	for (const [key, raw] of Object.entries(snapshot)) {
		const data = JSON.parse(raw);
		if (key.startsWith(projectKey)) {
			if (!data.id) continue;
			const { path, ...project } = data;
			add("project", project, projectText(project));
		} else if (key.startsWith(experimentKey)) add("experiment", data, experimentText(data));
		else if (key === careKey) {
			for (const item of data.records) add("care", item, [
				item.note,
				item.responsible,
				item.slot
			].join(" "));
			for (const item of data.racks) add("rack", item, item.kind);
		} else if (config.has(key)) for (const item of data) {
			const { webhook, ...record } = item;
			add(config.get(key), record, [
				item.notes,
				item.date,
				item.brand,
				item.version,
				item.kind,
				...item.labels?.flatMap((l) => [l.name, l.note]) ?? [],
				...Object.values(item.wells ?? {}).flatMap((w) => [w.name, w.note]),
				item.file?.path
			].join(" "));
		}
	}
	for (const item of gelCatalog(JSON.parse(snapshot["transo.experiment-tracker.design.v1.gel-templates"] ?? "[]"))) add("marker", item, [
		item.brand,
		item.version,
		item.family
	].join(" "));
	for (const doc of protocols.docs) {
		if (doc.archived) continue;
		const { title, code, domain, method, sections } = doc.body;
		add("protocol", {
			id: doc.id,
			title,
			code,
			domain,
			method,
			sections,
			revision: doc.revision,
			file: doc.file
		}, [
			domain,
			method,
			...sections
		].join(" "));
	}
	for (const p of protocols.catalog) add("protocol", {
		id: p.id,
		title: p.title,
		domain: p.domain
	}, [
		p.domain,
		p.aliases,
		p.category,
		...p.methods.flatMap((m) => [
			m.name,
			m.en,
			m.id,
			...m.refs.flatMap((r) => [
				r.vendor,
				r.sku,
				r.title
			])
		])
	].join(" "));
	const resources = {
		samples: "sample",
		equipment: "equipment",
		materials: "material",
		batches: "batch"
	};
	for (const { kind, body } of lab?.searchRows() ?? []) {
		const item = JSON.parse(body);
		add(resources[kind], item, [
			item.id,
			item.barcode,
			item.code,
			item.lotNo,
			item.model,
			item.projectId,
			item.locationText,
			item.note
		].join(" "), item.code || item.barcode || item.lotNo || item.id);
	}
	return docs;
}
function trackerService(protocols, lab, workspaces) {
	protocols.bindRegistry(workspaces?.registry);
	const db = repository(protocols.open, workspaces?.registry);
	let search, version = randomUUID();
	let lastDesigns, lastProtocolVersions;
	function refreshDesigns() {
		const raw = db.read(designKey);
		if (lastDesigns !== raw) {
			lastDesigns = raw;
			search = void 0;
			version = randomUUID();
		}
	}
	function write(rows, importing = false, expected) {
		const result = db.write(rows, importing, expected);
		search = void 0;
		return result;
	}
	function lookup(query = "", entity, id) {
		refreshDesigns();
		if (!search || !entity || entity === "protocol") {
			const library = protocols.library();
			const versions = library.docs.map((d) => d.id + ":" + d.revision).join(",");
			if (!search || lastProtocolVersions !== versions) {
				search = buildSearch(documents(db.snapshot(lastDesigns), library, lab));
				lastProtocolVersions = versions;
			}
		}
		const rows = search(query).filter((d) => !entity || entity === d.entity);
		if (!id) return rows;
		const exact = rows.find((d) => d.summary.id === id);
		if (exact) return [exact];
		const code = normalizeExperimentCode(normalizeCode(id));
		if (![
			"project",
			"experiment",
			"protocol",
			"design"
		].includes(entity)) return [];
		if ((entity === "protocol" || entity === "design") && !validCode(code)) return [];
		const matches = rows.filter((d) => d.summary.code === code);
		if (matches.length > 1) throw Error("Duplicate code. Stop and report the conflict.");
		return matches;
	}
	async function createProject(input) {
		if (!input || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(input.id) || typeof input.name !== "string" || !input.name.trim()) throw Error("invalid");
		const key = projectKey + input.id;
		const project = decode(key, JSON.stringify(input));
		if (!project?.id || project.workspaceId) throw Error("invalid");
		const existing = JSON.parse(db.read(key) ?? "null");
		if (existing) {
			if (existing.workspaceId && existing.name === project.name && (!project.path || project.path === existing.path)) return existing;
			throw Error("conflict");
		}
		project.code = projectCode(protocols.open(), project.code);
		const bound = await bindWorkspace(project, workspaces?.registry(), workspaces?.base);
		write({ [key]: JSON.stringify(bound) }, false, null);
		version = randomUUID();
		return bound;
	}
	function writable(session) {
		if (session && workspaces?.policy?.()?.resolve({ session }).mode === "read-only") throw Error("Read-only session");
	}
	const designs = designTools(db, workspaces, write);
	async function saveProtocol(args, session) {
		writable(session);
		const { id = "", revision } = args;
		const doc = id && protocols.library().docs.find((d) => d.id === id && !d.archived);
		if (id && (!doc || doc.revision !== revision)) throw Error("SOP revision conflict or inactive template. Stop and report. Do not create a copy.");
		const current = designs.context(session).project;
		const projectId = id ? doc.file?.projectId ?? args.projectId : current?.id;
		if (projectId && projectId !== current?.id || args.projectId && args.projectId !== projectId) throw Error("Open the matching project workspace to save this SOP");
		if (projectId && current.closed) throw Error("Project is closed");
		const body = doc ? doc.body : emptyBody(args.title.trim());
		const previous = JSON.stringify(body);
		if (args.title) body.title = args.title.trim();
		if (args.goal) body.sections[1] = args.goal;
		if (args.text) body.sections[9] = args.text;
		if (args.deliverable) body.sections[10] = args.deliverable;
		if (doc && projectId === doc.file?.projectId && JSON.stringify(body) === previous) return {
			entity: "protocol",
			id,
			revision,
			updated: doc.updated,
			file: doc.file,
			code: body.code
		};
		const result = await protocols.saveFromTool(new Request("http://localhost" + protocols.route.path, {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({
				op: "save",
				id,
				revision,
				body
			})
		}), projectId);
		if (result.status === 409) throw Error("SOP revision or file conflict. Stop and report. Do not create a copy.");
		if (result.status === 413) throw Error("SOP exceeds the document size limit");
		if (!result.ok) throw Error("Invalid SOP");
		const saved = await result.json();
		search = void 0;
		version = randomUUID();
		return {
			entity: "protocol",
			...saved
		};
	}
	function mutate(action, args, session) {
		writable(session);
		const { entity, title, text, date, start, end } = args;
		const projectId = args.projectId;
		const undo = [];
		let output;
		if (entity === "experiment" && (action === "create" || start !== void 0 || end !== void 0) && !validRange({
			start,
			end,
			allDay: false
		})) throw Error("Ask the user for both start and end in local YYYY-MM-DDTHH:mm. End must be after start.");
		const id = action === "create" ? randomUUID() : args.id;
		const time = Date.now();
		const read = (key) => JSON.parse(db.read(key) ?? "null");
		const creating = action === "create";
		if (!id || creating && !title?.trim()) throw Error("Missing id or title");
		const key = entity === "project" ? projectKey + id : entity === "experiment" ? experimentKey + id : todoKey;
		let data = read(key);
		if (entity === "todo") {
			const items = data ?? [];
			const current = items.find((t) => t.id === id && t.ownerId === ownerId);
			if (!creating && !current) throw Error("Unknown todo");
			if ((creating || date !== void 0) && (!/^\d{4}-\d\d-\d\d$/.test(date) || new Date(date).toISOString().slice(0, 10) !== date)) throw Error("Expected YYYY-MM-DD");
			const item = {
				...current,
				id,
				ownerId,
				title: title ?? current.title,
				date: date ?? current.date
			};
			data = creating ? [item, ...items] : items.map((t) => t === current ? item : t);
		} else {
			if (!creating && data?.ownerId !== ownerId) throw Error("Unknown record");
			if (creating && entity === "project") return createProject({
				id,
				ownerId,
				name: title.trim(),
				code: args.code,
				path: "",
				intro: text ?? "",
				updated: time,
				history: [{
					ownerId,
					stage: "planning",
					time,
					files: [],
					evidence: [],
					conclusion: ""
				}]
			}).then(({ code }) => ({
				entity,
				id,
				code
			}));
			if (creating && entity === "experiment") {
				const project = read(projectKey + projectId);
				if (!project?.id || isClosed(project.history.at(-1).stage)) throw Error("Select an open local project");
				data = newExperiment(projectId, title, text, id);
			} else if (title !== void 0) data.name = title;
			if (entity === "experiment") {
				if (start) Object.assign(data, {
					start,
					end
				});
				for (const field of [
					"goal",
					"plan",
					"deliverable"
				]) if (args[field] !== void 0) data[field] = args[field].trim();
			}
			if (entity === "experiment") {
				if (args.status === 3 && data.status !== 3 && !(args.report ?? data.report).trim()) throw Error("A non-empty experiment report is required to complete. Supply report or save it first.");
				const changes = [];
				if (args.protocolId) {
					if (sopLocked(data)) throw Error("SOP is read-only on completed or stopped experiments");
					const doc = protocols.library().docs.find((d) => d.id === args.protocolId && !d.archived);
					if (!doc) throw Error("Select an active personal SOP by id");
					data.sop = sopSnapshot(doc);
					changes.push("SOP " + doc.body.title + " v" + doc.revision);
				}
				if (args.status !== void 0 && data.status !== args.status) {
					data.status = args.status;
					data.completedOn = data.status === 3 ? localDate(new Date(time)) : void 0;
					changes.push([
						"方案设计",
						"湿实验",
						"报告整理",
						"已完成",
						"已终止"
					][data.status]);
				}
				if (args.progress !== void 0 || data.status === 3 && args.status === 3) {
					data.progress = data.status === 3 ? 100 : args.progress;
					changes.push(data.progress + "%");
				}
				if (args.report) {
					data.report = args.report;
					changes.push("更新报告");
				}
				if (args.output || args.files) {
					const project = read(projectKey + data.project);
					const registry = workspaces?.registry();
					if (!project?.workspaceId || workspaceFor(session, workspaces)?.id !== project.workspaceId) throw Error("Open the experiment workspace first");
					const files = new Set(data.files);
					if (args.files) for (const path of args.files) {
						if (!managedPath(path)) throw Error("Unknown output in this project: " + path);
						files.add(path);
					}
					if (args.output) {
						output = writeOutput(project, registry, data.code, args.output, undo);
						files.add(output);
					}
					if (files.size !== data.files.length) changes.push("关联文件 " + [...files].slice(data.files.length).join("、"));
					data.files = [...files];
				}
				if (changes.length) data.events.push({
					time,
					ownerId,
					text: changes.join(" · ")
				});
			}
			if (action === "append_log") {
				const requestId = args.requestId;
				const prior = requestId && data.logs.find((entry) => entry.requestId === requestId);
				if (prior) {
					if (prior.text !== text) throw Error("Log requestId conflict. Stop and check the existing log.");
					return {
						entity,
						id,
						duplicate: true
					};
				}
				data.logs.unshift({
					time,
					ownerId,
					text,
					...requestId && { requestId }
				});
				data.events.push({
					time,
					ownerId,
					text: "追加日志"
				});
			} else if (text !== void 0) data[entity === "project" ? "intro" : "summary"] = text;
			data.updated = time;
		}
		let saved;
		try {
			saved = write({ [key]: JSON.stringify(data) }).saved;
		} catch (error) {
			for (const rollback of undo) rollback();
			throw error;
		}
		version = randomUUID();
		if (creating && entity === "experiment") return {
			entity,
			id,
			code: JSON.parse(saved[key]).code
		};
		return {
			entity,
			id,
			output
		};
	}
	function reserved() {
		return {
			projects: retiredCodes(protocols.open(), "project"),
			designs: db.reservedDesigns()
		};
	}
	return {
		saveProtocol,
		readOutput(experiment, path, session) {
			const project = JSON.parse(db.read(projectKey + experiment.project) ?? "null");
			if (!project?.workspaceId || workspaceFor(session, workspaces)?.id !== project.workspaceId || !experiment.files.includes(path)) throw Error("Select a linked output in this workspace");
			const file = outputs(protocols.open(), project, workspaces.registry()).find((f) => f.path === path);
			if (!file) throw Error("Output not found");
			return file;
		},
		lookup,
		mutate,
		...designs,
		invalidate() {
			search = void 0;
		},
		route: {
			path: "/api/transo-experiment-tracker/data",
			methods: ["GET", "POST"],
			requestBody: "buffered",
			async fetch(request) {
				const reply = (data, status = 200) => Response.json(data, {
					status,
					headers: { "Cache-Control": "no-store" }
				});
				try {
					if (request.method === "GET") {
						refreshDesigns();
						return reply({ version });
					}
					if (!request.headers.get("content-type")?.startsWith("application/json")) return reply({}, 415);
					const { op, rows, query, entity, id, expected, project, deletion, knownVersion, includeDocuments, path } = await request.json();
					if ([
						"outputs",
						"directory",
						"file"
					].includes(op) && typeof project === "string") {
						const p = JSON.parse(db.read(projectKey + project) ?? "null");
						if (!p || p.ownerId !== ownerId) return reply({}, 404);
						const registry = workspaces?.registry();
						if (op === "file") return await directoryFile(rootFor(p, registry), path);
						if (op === "directory") {
							const docs = outputs(protocols.open(), p, registry, false, true);
							const documents = new Map(docs.filter((d) => d.divergent !== void 0).map((d) => [d.path, {
								divergent: d.divergent,
								text: d.text
							}]));
							return reply(await directoryIndex(rootFor(p, registry), documents));
						}
						return reply(outputs(protocols.open(), p, workspaces?.registry(), true, includeDocuments === true));
					}
					if (op === "addDemoProject" || op === "addExamples") {
						if (op === "addDemoProject") await importDemo(db, workspaces);
						else db.write(exampleRows(dirname(protocols.open().location()), rows, db), false, void 0, true);
						search = void 0;
						version = randomUUID();
						refreshDesigns();
						return reply({
							rows: db.snapshot(lastDesigns),
							reserved: reserved(),
							version
						});
					}
					if (op === "deleteExperiment" && deletion) {
						const result = deleteExperiment(protocols.open(), deletion, workspaces?.registry());
						search = void 0;
						version = randomUUID();
						return reply({
							rows: db.snapshot(),
							reserved: reserved(),
							version,
							result
						});
					}
					if (op === "createProject") return reply(await createProject(project));
					if (op === "snapshot" || op === "import") {
						const skipped = op === "import" ? write(rows, true).skipped : [];
						refreshDesigns();
						if (op === "snapshot" && knownVersion === version) return reply({ version });
						if (db.migrationFailed()) skipped.push(designKey);
						return reply({
							rows: db.snapshot(lastDesigns),
							reserved: reserved(),
							designRoot: dirname(protocols.open().location()),
							version,
							imported: db.imported(),
							skipped
						});
					}
					if (op === "timers") return reply({ raw: db.read(timerKey) });
					if (op === "search" && typeof query === "string") return reply(lookup(query, entity, typeof id === "string" ? id : void 0).slice(0, 100).map((d) => d.summary));
					if (op === "save") {
						const result = write(rows, false, expected);
						if ("transo.experiment-tracker.design.v1" in rows) result.reserved = reserved();
						return reply(result);
					}
					return reply({}, 400);
				} catch (e) {
					if (e.message.startsWith("Unknown output in this project:")) return reply({ error: "unknown-output" }, 422);
					if ([
						"duplicate-code",
						"sequence-full",
						"schedule"
					].includes(e.message)) return reply({ error: e.message }, 422);
					if (e.message === "workspace") return reply({ error: "workspace" }, 503);
					if (e.message === "document-conflict") return reply({ error: e.message }, 422);
					if (e.message === "conflict") return reply({ error: "conflict" }, 409);
					return reply({ error: "storage" }, e.message === "invalid" ? 400 : 500);
				}
			}
		}
	};
}
// src/data/resourceLink.ts
function resourceLink({ entity, id }) {
	return "transo-lab://" + entity + "/" + encodeURIComponent(id);
}
// src/host/tools.js
function writeResult(result) {
	if (result.indexed === false) return JSON.stringify(result);
	return JSON.stringify({
		...result,
		link: resourceLink(result)
	});
}
const readable = [
	"project",
	"experiment",
	"todo",
	"appointment",
	"timer",
	"design",
	"marker",
	"care",
	"rack",
	"protocol",
	"sample",
	"equipment",
	"material",
	"batch"
];
const writable = [
	"project",
	"experiment",
	"todo",
	"design",
	"protocol"
];
const string = { type: "string" };
const entity = {
	type: "string",
	enum: readable
};
const time = {
	type: "string",
	description: "Local YYYY-MM-DDTHH:mm, required for a new experiment."
};
const design = {
	type: "object",
	description: "Design fields only. Get a standard example via experiment_context(kind). Omit unchanged fields for updates. Never pass file paths, IDs or codes.",
	properties: designProperties,
	additionalProperties: false
};
const planFields = [
	"goal",
	"plan",
	"deliverable"
];
const fields = {
	goal: {
		type: "string",
		description: "Experiment objective."
	},
	plan: {
		type: "string",
		description: "Experiment plan body. Describe the requested design and verification in Markdown."
	},
	deliverable: {
		type: "string",
		description: "Expected outputs, not measured results."
	},
	protocolId: {
		type: "string",
		description: "Pin the current SOP revision by template ID or code. Read-only on completed or stopped experiments."
	},
	design,
	start: time,
	end: time,
	entity: {
		type: "string",
		enum: writable
	},
	title: string,
	text: string,
	date: string
};
const descriptions = {
	context: [
		"实验管理 / Lab management. Start here to identify the session workspace, project, experiments, designs and available tools. Pass kind for a ready-to-use example (plate defaults to 96 wells). No filesystem search or Shell needed.",
		{ kind: designKind },
		[]
	],
	search: [
		"Search local tracker records by title, code or content.",
		{
			query: string,
			entity
		},
		["query"]
	],
	list: [
		"List local tracker records, optionally filtered by entity.",
		{ entity },
		[]
	],
	get: [
		"Read one tracker record by entity and id. Project, experiment, SOP and design codes or IDs are accepted for reads, updates and links. Stop on error. A verified design write already returns the checked path, linkage and number of cells with structured readings.",
		{
			entity,
			id: string,
			file: {
				type: "string",
				description: "For an experiment, optionally read one of its linked raw/analysis text files using the returned relative path."
			}
		},
		["entity", "id"]
	],
	create: [
		"For entity=protocol the current project workspace saves protocols/CODE.md and returns file.path. Optional projectId must match that workspace. Outside projects this creates a personal template only. Provide title and text (SOP Markdown steps), optional goal and deliverable (quality checks). Use returned id as protocolId on experiments. Create one record. Always provide top-level entity and title. For entity=\"experiment\" include projectId, goal, plan, deliverable, start and end (local YYYY-MM-DDTHH:mm). Ask for missing times. text is only a summary. For a linked file make a separate call {\"entity\":\"design\",\"title\":\"…\",\"experimentId\":\"returned experiment id\",\"design\":{\"kind\":\"plate\",…}}. For standalone designs omit experimentId. Use experiment_context(kind) for the layout. The tool saves and verifies the file in the workspace. No Shell or elevation. Project creates a workspace, todo needs date YYYY-MM-DD.",
		{
			...fields,
			projectId: string,
			experimentId: string,
			code: {
				type: "string",
				description: "Optional four-letter project code. Automatically assigned if omitted."
			}
		},
		["entity", "title"]
	],
	update: [
		"For project and personal SOPs use entity=protocol, id, current revision from experiment_get and changed fields only (title, goal, text for full steps, deliverable). Existing experiment snapshots stay pinned. Stop on error, never create a replacement. Update experiment status, progress, report, protocolId, append shared files or save one raw/analysis output. Patch a current project design by id with title or design fields. Change title, project intro or experiment summary (text), experiment goal, plan, deliverable, both start and end times, or todo date YYYY-MM-DD. Project, experiment, SOP and design codes or IDs are accepted. Other fields are preserved.",
		{
			...fields,
			id: string,
			revision: {
				type: "integer",
				minimum: 1,
				description: "Required only for SOP updates."
			},
			projectId: {
				type: "string",
				description: "Only for an explicit request to move an existing personal SOP into its current project as Markdown. Keep id and revision."
			},
			status: {
				type: "integer",
				minimum: 0,
				maximum: 4,
				description: "0 planned, 1 in progress, 2 reporting, 3 complete (requires existing or supplied report, sets progress to 100), 4 stopped."
			},
			progress: {
				type: "integer",
				minimum: 0,
				maximum: 100
			},
			report: {
				type: "string",
				description: "Experiment report in Markdown, at most 50000 UTF-16 code units. A separate .md output does not set report."
			},
			files: {
				type: "array",
				items: string,
				description: "Append existing output or design paths from experiments in the same project."
			},
			output: {
				type: "object",
				required: [
					"folder",
					"name",
					"text"
				],
				additionalProperties: false,
				properties: {
					folder: {
						type: "string",
						enum: ["raw", "analysis"]
					},
					name: string,
					text: string
				},
				description: `Write and link a nonempty .csv/.tsv/.json/.txt/.md file, plain filename, max ${outputLimit} UTF-8 bytes. Same path and content is safe to repeat. Different content is rejected without overwriting. On resume read linked files first.`
			}
		},
		["entity", "id"]
	],
	append_log: [
		"Append one experiment log by ID or code. Read logs before resuming. Reuse requestId only for the same logical entry. Different entries may have identical text.",
		{
			id: string,
			text: string,
			requestId: {
				type: "string",
				description: "Stable key per experiment and log entry. Replaying it with identical text adds nothing. Changed text conflicts."
			}
		},
		["id", "text"]
	]
};
function validArgument(properties, key, value) {
	if (!Object.hasOwn(properties, key)) return false;
	if (key === "revision") return Number.isSafeInteger(value) && value > 0;
	if (key === "status" || key === "progress") return Number.isInteger(value) && value >= 0 && value <= properties[key].maximum;
	if (key === "files") return Array.isArray(value) && value.length > 0 && value.every((x) => typeof x === "string");
	if (key === "output") return value && typeof value === "object" && typeof value.text === "string" && typeof value.name === "string" && ["raw", "analysis"].includes(value.folder);
	if (key === "design") return value && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length && JSON.stringify(value).length <= 5e5;
	return typeof value === "string" && value.trim() && value.length <= (key === "text" || key === "report" || planFields.includes(key) ? 5e4 : 512) && (!properties[key].enum || properties[key].enum.includes(value));
}
function registerTools(tools, service) {
	for (const [action, [description, properties, required]] of Object.entries(descriptions)) tools.register({
		name: "experiment_" + action,
		description,
		parameters: {
			type: "object",
			properties,
			required,
			additionalProperties: false,
			...action === "create" && {
				if: {
					required: ["entity"],
					properties: { entity: { const: "experiment" } }
				},
				then: { required: [
					"projectId",
					"start",
					"end",
					...planFields
				] }
			}
		},
		output: {
			schema: { type: "string" },
			render: (_, text) => [{
				type: "text",
				text
			}]
		},
		async execute(args, exec) {
			const session = exec?.agent?.session;
			if (!args || typeof args !== "object" || Array.isArray(args)) throw Error("Expected a JSON object");
			if (action === "create" && !Object.hasOwn(args, "entity") && designKind.enum.includes(args.design?.kind)) args = {
				...args,
				entity: "design"
			};
			const missing = required.filter((k) => !Object.hasOwn(args, k));
			if (missing.length) throw Error("Missing top-level fields: " + missing.join(", ") + (args.design ? ". Use entity=\"design\" and retain the full design." : ""));
			const invalid = Object.keys(args).filter((k) => !validArgument(properties, k, args[k]));
			if (invalid.length) throw Error("Invalid or unsupported top-level fields: " + invalid.join(", ") + ". Stop and report the invalid fields. Do not retry or remove readings.");
			if ([
				"create",
				"update",
				"append_log"
			].includes(action)) {
				const resolve = (entity, id) => /^[a-z]{1,4}(?:-?[0-9]{4})?$/i.test(id.trim()) ? service.lookup("", entity, id)[0]?.summary.id ?? id : id;
				args = { ...args };
				if (args.projectId) args.projectId = resolve("project", args.projectId);
				if (args.experimentId) args.experimentId = resolve("experiment", args.experimentId);
				if (args.protocolId) args.protocolId = resolve("protocol", args.protocolId);
				if (args.id && args.entity !== "todo") args.id = resolve(args.entity ?? "experiment", args.id);
			}
			if (args.entity === "protocol" && ["create", "update"].includes(action)) {
				const fields = [
					"title",
					"text",
					"goal",
					"deliverable"
				];
				const updating = action === "update";
				const allowed = updating ? [
					"entity",
					"id",
					"revision",
					"projectId",
					...fields
				] : [
					"entity",
					"projectId",
					...fields
				];
				if (Object.keys(args).some((k) => !allowed.includes(k)) || (updating ? !args.revision || !args.projectId && !fields.some((k) => args[k]) : !args.text)) throw Error("Create SOP with title and text. Update with id, revision and changed SOP fields. Stop on error, never duplicate.");
				return writeResult(await service.saveProtocol(args, session));
			}
			if (args.revision !== void 0) throw Error("revision is for SOP updates only");
			const hasPlan = [
				...planFields,
				"protocolId",
				"status",
				"progress",
				"report",
				"files",
				"output"
			].some((k) => Object.hasOwn(args, k));
			if (hasPlan && args.entity !== "experiment") throw Error("goal, plan and deliverable belong to entity=\"experiment\" only.");
			if (action === "create" && args.entity === "experiment") {
				const absent = ["projectId", ...planFields].filter((k) => !args[k]);
				if (absent.length) throw Error("Missing experiment fields: " + absent.join(", ") + ". Supply the objective, plan and expected output separately from text.");
			}
			if (action === "context") return JSON.stringify(service.context(session, args.kind));
			if (action === "search" || action === "list") {
				const rows = service.lookup(args.query, args.entity);
				return JSON.stringify({
					total: rows.length,
					items: rows.slice(0, 100).map((row) => row.summary)
				});
			}
			if (action === "get") {
				if (args.file && args.entity !== "experiment") throw Error("Select an experiment");
				const hit = service.lookup("", args.entity, args.id)[0];
				if (!hit) throw Error("Record not found");
				if (args.file) return JSON.stringify(service.readOutput(hit.record, args.file, session));
				if (args.entity === "design") return JSON.stringify({
					...hit.record,
					file: designLocation(hit.record)
				});
				return JSON.stringify(hit.record);
			}
			if (args.entity === "design") {
				if (action === "create" && !designKind.enum.includes(args.design?.kind)) throw Error("Use top-level entity=\"design\", title and design.kind (plate, gel or flow).");
				if (args.code || args.date || args.start || args.end || args.text || !args.title && !args.design) throw Error("Use title and design fields only.");
				return writeResult(service.saveDesign(action, args, session));
			}
			if (args.design || args.experimentId || args.code && args.entity !== "project" || (args.start || args.end) && args.entity !== "experiment" || args.date && args.entity !== "todo" || args.text && args.entity === "todo" || args.projectId && args.entity !== "experiment" || action === "update" && !hasPlan && !args.title && !args.text && !args.date && !args.start && !args.end) throw Error(args.design || args.experimentId ? "Save a linked design separately with top-level entity=\"design\", title, experimentId and design." : "Invalid fields for " + args.entity);
			const input = action === "append_log" ? {
				...args,
				entity: "experiment"
			} : { ...args };
			if (action === "append_log" && !input.requestId && exec?.callId) input.requestId = JSON.stringify([session?.id, exec.callId]);
			return writeResult(await service.mutate(action, input, session));
		}
	});
}
// src/host/images.js
function imageRoute(dir = join(trackerDirectory, "images")) {
	const path = "/api/transo-experiment-tracker/images";
	return {
		path,
		methods: ["GET", "POST"],
		requestBody: "buffered",
		async fetch(request) {
			if (request.method === "POST") {
				const type = /^image\/(png|webp|gif|jpeg)$/.exec(request.headers.get("content-type") ?? "")?.[1];
				if (!type) return new Response(null, { status: 415 });
				const bytes = new Uint8Array(await request.arrayBuffer());
				if (!bytes.length || bytes.length > 16777216) return new Response(null, { status: 413 });
				await mkdir(dir, {
					recursive: true,
					mode: 448
				});
				const id = randomUUID() + "." + type;
				await writeFile(join(dir, id), bytes, {
					flag: "wx",
					mode: 384
				});
				return Response.json({ src: path + "?id=" + id });
			}
			const id = new URL(request.url).searchParams.get("id") ?? "";
			const type = /^[0-9a-f-]{36}\.(png|webp|gif|jpeg)$/.exec(id)?.[1];
			const bytes = type && await readFile(join(dir, id)).catch(() => null);
			if (!bytes) return new Response(null, { status: 404 });
			return new Response(bytes, { headers: {
				"content-type": "image/" + type,
				"x-content-type-options": "nosniff",
				"content-security-policy": "default-src 'none'"
			} });
		}
	};
}
// src/host/protocols.js
const bundled = new URL(import.meta.url.endsWith("/src/host/protocols.js") ? "../../resources/protocols/" : "../resources/protocols/", import.meta.url);
const headers = { "cache-control": "no-store" };
const json = (data, status = 200) => Response.json(data, {
	status,
	headers
});
function protocolRoute(file, assets = bundled) {
	const { open, close } = database(file);
	let registry;
	let catalog;
	function builtins() {
		return catalog ??= JSON.parse(readFileSync(new URL("catalog.json", assets), "utf8"));
	}
	function library() {
		const store = open();
		const unavailable = [];
		const docs = store.prepare("SELECT * FROM templates ORDER BY updated DESC").all().flatMap((row) => {
			const index = JSON.parse(row.body);
			const doc = {
				...row,
				archived: Boolean(row.archived),
				body: index
			};
			if (!index.projectId || index.sections) return [doc];
			try {
				const { body, hash, file, updated } = readProjectProtocol(store, registry?.(), index);
				if (hash !== index.hash) {
					if (!store.prepare("UPDATE templates SET body=?,revision=revision+1,updated=? WHERE id=? AND revision=?").run(JSON.stringify({
						...index,
						hash
					}), Math.floor(updated), row.id, row.revision).changes) return [];
					doc.revision++;
					doc.updated = Math.floor(updated);
				}
				return [{
					...doc,
					body,
					file
				}];
			} catch {
				unavailable.push(index.code);
				return [];
			}
		});
		return {
			catalog: builtins(),
			retired: [...retiredCodes(store, "protocol"), ...unavailable],
			docs,
			favorites: store.prepare("SELECT id FROM favorites").all().map((row) => row.id)
		};
	}
	async function handle(request, projectId) {
		const art = new URL(request.url).searchParams.get("art");
		if (request.method === "GET" && art !== null) {
			if (!/^[a-zA-Z0-9_-]{1,64}$/.test(art)) return new Response(null, { status: 404 });
			const image = await readFile(new URL("illustrations/" + art + ".svg", assets)).catch(() => null);
			return image ? new Response(image, { headers: {
				"content-type": "image/svg+xml",
				"content-security-policy": "default-src 'none'; style-src 'unsafe-inline'"
			} }) : new Response(null, { status: 404 });
		}
		const store = open();
		if (request.method === "GET") return json(library());
		if (!request.headers.get("content-type")?.startsWith("application/json")) return json({ error: "format" }, 415);
		const bytes = await request.arrayBuffer();
		if (bytes.byteLength > 19e6) return json({ error: "size" }, 413);
		let data;
		try {
			data = JSON.parse(new TextDecoder().decode(bytes));
		} catch {
			return json({ error: "format" }, 400);
		}
		if (!data || typeof data.id !== "string" || data.id.length > 160) return json({ error: "format" }, 400);
		const { op, id, revision, active, body } = data;
		if (op === "favorite" && id && typeof active === "boolean") {
			store.prepare(active ? "INSERT OR IGNORE INTO favorites VALUES(?)" : "DELETE FROM favorites WHERE id=?").run(id);
			return json({
				id,
				active
			});
		}
		if (op === "delete" && id && Number.isSafeInteger(revision)) return store.prepare("DELETE FROM templates WHERE id=? AND revision=?").run(id, revision).changes ? json({ id }) : json({ error: "conflict" }, 409);
		const now = Date.now();
		let result;
		if (op === "save") {
			try {
				safeBody(body);
			} catch {
				return json({ error: "format" }, 400);
			}
			if (body.code === void 0) body.code = (id && store.prepare("SELECT json_extract(body,'$.code') AS code FROM templates WHERE id=?").get(id))?.code ?? protocolCodeAllocator(protocolCodes(store))();
			if (typeof body.code !== "string" || !validCode(normalizeCode(body.code))) return json({ error: "format" }, 400);
			body.code = normalizeCode(body.code);
			if (store.prepare("SELECT 1 FROM retired_codes WHERE kind='protocol' AND code=?").get(body.code)) return json({ error: "duplicate-code" }, 422);
			const value = JSON.stringify(body);
			if (value.length > 15e6) return json({ error: "size" }, 413);
			const previous = id && store.prepare("SELECT * FROM templates WHERE id=?").get(id);
			const ref = previous && JSON.parse(previous.body);
			const owner = ref && !ref.sections ? ref.projectId : projectId;
			if (owner) try {
				return json(saveProjectProtocol(store, registry?.(), owner, body, previous, revision));
			} catch (error) {
				if (error.message === "size") return json({ error: "size" }, 413);
				if (error.errcode === 2067) return json({ error: "duplicate-code" }, 422);
				return json({ error: "document-conflict" }, 409);
			}
			if (!id) {
				const key = randomUUID();
				store.prepare("INSERT INTO templates(id,revision,body,updated) VALUES(?,1,?,?)").run(key, value, now);
				return json({
					id: key,
					revision: 1,
					updated: now
				});
			}
			if (!Number.isSafeInteger(revision)) return json({ error: "format" }, 400);
			result = store.prepare("UPDATE templates SET body=?,updated=?,revision=revision+1 WHERE id=? AND revision=? AND archived=0").run(value, now, id, revision);
		} else if (op === "archive" && typeof active === "boolean" && Number.isSafeInteger(revision)) result = store.prepare("UPDATE templates SET archived=?,updated=?,revision=revision+1 WHERE id=? AND revision=?").run(+active, now, id, revision);
		else return json({ error: "format" }, 400);
		return result.changes ? json({
			id,
			revision: revision + 1,
			updated: now
		}) : json({ error: "conflict" }, 409);
	}
	return {
		open,
		bindRegistry(get) {
			registry = get;
		},
		saveFromTool: handle,
		library,
		builtins,
		route: {
			path: "/api/transo-experiment-tracker/protocols",
			methods: ["GET", "POST"],
			requestBody: "buffered",
			fetch: (request) => handle(request).catch((error) => error.errcode === 2067 ? json({ error: "duplicate-code" }, 422) : json({ error: "storage" }, 500))
		},
		close
	};
}
// src/host/index.js
const name = "transo-experiment-tracker";
const examples = fileURLToPath(new URL("../examples/", import.meta.url));
async function exampleIndex(slug) {
	if (!/^[a-z-]+$/.test(slug) || !(await readdir(examples, { withFileTypes: true })).some((e) => e.name === slug && e.isDirectory())) return null;
	return directoryIndex(join(examples, slug));
}
function apply(ctx, config = {}) {
	const protocols = protocolRoute();
	const lab = labService(protocols, {
		...config,
		registry: () => ctx.get("workspaceRegistry")
	});
	const service = trackerService(protocols, lab, {
		registry: () => ctx.get("workspaceRegistry"),
		directory: () => ctx.get("workingDirectory"),
		policy: () => ctx.get("sandboxPolicy")
	});
	lab.store.listeners.add(service.invalidate);
	ctx.effect(() => () => lab.close());
	ctx.effect(() => () => protocols.close());
	ctx.inject(["skills"], (scope) => {
		const base = import.meta.url.endsWith("/src/host/index.js") ? "../../" : "../";
		for (const skill of ["experiment-tracker", "experiment-design"]) {
			const [, metadata, content] = readFileSync(new URL(base + "skills/" + skill + "/SKILL.md", import.meta.url), "utf8").split(/^---\s*$/m);
			scope.get("skills").register({
				source: "runtime",
				provider: name,
				name: skill,
				description: metadata.match(/^description: (.+)$/m)[1],
				content: content.trim()
			});
		}
	});
	ctx.inject(["tools"], (scope) => registerTools(scope.get("tools"), service));
	ctx.inject(["connection"], (scope) => {
		const { fetch } = scope.get("connection");
		for (const route of lab.routes) scope.effect(() => fetch.register(route));
		scope.effect(() => fetch.register(service.route));
		scope.effect(() => fetch.register(imageRoute()));
		scope.effect(() => fetch.register({
			...protocols.route,
			async fetch(request) {
				const result = await protocols.route.fetch(request);
				if (request.method === "POST" && result.ok) service.invalidate();
				return result;
			}
		}));
		scope.effect(() => fetch.register({
			path: "/api/transo-experiment-tracker/example",
			methods: ["GET"],
			requestBody: "buffered",
			async fetch(request) {
				const params = new URL(request.url).searchParams;
				const data = await exampleIndex(params.get("project") ?? "");
				if (params.has("file")) {
					const entry = data?.entries.find((e) => !e.folder && e.path === params.get("file"));
					if (!entry || !/[.](png|txt|md|csv)$/i.test(entry.path) || entry.size > 16777216) return new Response(null, { status: 404 });
					const bytes = await readFile(join(data.root, entry.path));
					return new Response(bytes, { headers: {
						"content-type": "application/octet-stream",
						"cache-control": "no-store",
						"x-content-type-options": "nosniff"
					} });
				}
				return Response.json(data, {
					status: data ? 200 : 404,
					headers: { "cache-control": "no-store" }
				});
			}
		}));
	});
}
export { apply, exampleIndex, name };
