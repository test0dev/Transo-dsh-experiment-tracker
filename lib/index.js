import { readFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
// src/host/index.js
const name = "transo-experiment-tracker";
const examples = fileURLToPath(new URL("../examples/", import.meta.url));
async function exampleIndex(slug) {
	if (!/^[a-z-]+$/.test(slug) || !(await readdir(examples, { withFileTypes: true })).some((e) => e.name === slug && e.isDirectory())) return null;
	const root = join(examples, slug);
	const entries = [];
	async function visit(parent) {
		for (const e of await readdir(join(root, parent), { withFileTypes: true })) {
			if (e.name.startsWith(".") || !e.isDirectory() && !e.isFile()) continue;
			const path = parent ? parent + "/" + e.name : e.name;
			const info = await stat(join(root, path));
			entries.push({
				path,
				folder: e.isDirectory(),
				size: info.size,
				modified: info.mtimeMs
			});
			if (e.isDirectory()) await visit(path);
		}
	}
	await visit("");
	return {
		root,
		entries
	};
}
function apply(ctx) {
	ctx.inject(["connection"], (scope) => {
		const { fetch } = scope.get("connection");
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
