/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core, note_ui_notify, note_client) {
	'use strict';

	const MARKDOWN_FILE_EXTENSION = '.md';
	const MARKDOWN_FILE_MAX_BYTES = 1_048_576;
	const MARKDOWN_FILE_LIMIT = 50;
	const MARKDOWN_IMPORT_FORMAT = Object.freeze({
		extension: MARKDOWN_FILE_EXTENSION,
		accept: MARKDOWN_FILE_EXTENSION,
		maxBytes: MARKDOWN_FILE_MAX_BYTES,
		label: MARKDOWN_FILE_EXTENSION
	});

	const ARTICLE_IMPORT_MAX_BYTES = 1_048_576;
	const ARTICLE_IMPORT_SERVER_MAX_BYTES = 5 * 1_048_576;
	const ARTICLE_IMPORT_DOCX_MAX_BYTES = 20 * 1_048_576;
	const ARTICLE_IMPORT_PDF_MAX_BYTES = 20 * 1_048_576;
	function format(extensions, reader, maxBytes = ARTICLE_IMPORT_MAX_BYTES) {
		return Object.freeze({
			extensions: [...extensions],
			maxBytes,
			label: extensions[0],
			reader
		});
	}
	const ARTICLE_IMPORT_FORMATS = Object.freeze([format(['.md'], 'markdown'), format(['.txt'], 'text'), format(['.csv'], 'csv'), format(['.html', '.htm'], 'server', ARTICLE_IMPORT_SERVER_MAX_BYTES), format(['.docx'], 'server', ARTICLE_IMPORT_DOCX_MAX_BYTES), format(['.pdf'], 'pdf', ARTICLE_IMPORT_PDF_MAX_BYTES)]);
	function findArticleImportFormat(fileName, formats = ARTICLE_IMPORT_FORMATS) {
		const name = String(fileName ?? '').toLowerCase();
		return formats.find(item => item.extensions.some(extension => {
			return name.length > extension.length && name.endsWith(extension);
		})) ?? null;
	}
	function extensionsOf(formats) {
		return formats.flatMap(item => item.extensions);
	}
	function articleImportAccept(formats = ARTICLE_IMPORT_FORMATS) {
		return extensionsOf(formats).join(',');
	}
	function articleImportLabel(formats = ARTICLE_IMPORT_FORMATS) {
		return extensionsOf(formats).join(', ');
	}

	function selectMarkdownFiles(files, {
		limit = MARKDOWN_FILE_LIMIT
	} = {}) {
		const valid = [];
		let skipped = 0;
		let overflow = 0;
		for (const file of files ?? []) {
			const title = extractMarkdownTitle(file.name);
			if (title === null || file.size > MARKDOWN_FILE_MAX_BYTES) {
				skipped += 1;
				continue;
			}
			if (valid.length >= limit) {
				if (limit === 1) {
					skipped += 1;
				} else {
					overflow += 1;
				}
				continue;
			}
			valid.push({
				file,
				title
			});
		}
		return {
			valid,
			skipped,
			overflow
		};
	}
	function extractMarkdownTitle(fileName) {
		const name = String(fileName || '');
		if (name.length <= MARKDOWN_FILE_EXTENSION.length || !name.toLowerCase().endsWith(MARKDOWN_FILE_EXTENSION)) {
			return null;
		}
		return name.slice(0, -MARKDOWN_FILE_EXTENSION.length);
	}

	function notifySelection({
		skipped,
		overflow,
		validCount
	}) {
		if (skipped > 0) {
			show(main_core.Loc.getMessage('NOTE_CORE_MD_FILES_SKIPPED', {
				'#COUNT#': String(skipped)
			}));
		}
		if (overflow > 0) {
			show(main_core.Loc.getMessage('NOTE_CORE_MD_FILES_LIMIT', {
				'#COUNT#': String(overflow)
			}));
		}
		if (validCount === 0) {
			show(main_core.Loc.getMessage('NOTE_CORE_MD_FILES_NONE'));
		}
	}
	function notifyImportSummary({
		created,
		total
	}) {
		show(created === total ? main_core.Loc.getMessage('NOTE_CORE_MD_FILES_CREATED', {
			'#COUNT#': String(created)
		}) : main_core.Loc.getMessage('NOTE_CORE_MD_FILES_CREATED_PARTIAL', {
			'#CREATED#': String(created),
			'#TOTAL#': String(total)
		}));
	}
	function show(content) {
		note_ui_notify.notify({
			content: content ?? '',
			position: 'top-right'
		});
	}

	class DocumentService {
		#client;
		constructor(client = null) {
			this.#client = client ?? note_client.getNoteClient();
		}
		create(payload) {
			return this.#client.run('note.infrastructure.DocumentController.create', {
				collectionId: payload.collectionId,
				parentId: payload.parentId,
				title: payload.title,
				markdown: payload.markdown
			});
		}
	}

	function createDocument({
		collectionId,
		parentId = null,
		title = '',
		markdown = '',
		client = null
	}) {
		return new DocumentService(client).create({
			collectionId,
			parentId,
			title,
			markdown
		});
	}

	async function createDocumentsFromMarkdownFiles({
		collectionId,
		parentId = null,
		entries,
		onCreated,
		client = null
	}) {
		let created = 0;
		for (const entry of entries) {
			try {
				const markdown = await entry.file.text();
				const dto = await createDocument({
					collectionId,
					parentId,
					title: entry.title,
					markdown,
					client
				});
				if (onCreated) {
					await onCreated(dto, entry);
				}
				created += 1;
			} catch {
			}
		}
		return {
			created,
			total: entries.length
		};
	}

	exports.ARTICLE_IMPORT_FORMATS = ARTICLE_IMPORT_FORMATS;
	exports.MARKDOWN_FILE_EXTENSION = MARKDOWN_FILE_EXTENSION;
	exports.MARKDOWN_FILE_LIMIT = MARKDOWN_FILE_LIMIT;
	exports.MARKDOWN_FILE_MAX_BYTES = MARKDOWN_FILE_MAX_BYTES;
	exports.MARKDOWN_IMPORT_FORMAT = MARKDOWN_IMPORT_FORMAT;
	exports.articleImportAccept = articleImportAccept;
	exports.articleImportLabel = articleImportLabel;
	exports.createDocument = createDocument;
	exports.createDocumentsFromMarkdownFiles = createDocumentsFromMarkdownFiles;
	exports.findArticleImportFormat = findArticleImportFormat;
	exports.notifyImportSummary = notifyImportSummary;
	exports.notifySelection = notifySelection;
	exports.selectMarkdownFiles = selectMarkdownFiles;

})(this.BX.Note.Core = this.BX.Note.Core || {}, BX, BX.Note.Ui, BX.Note);
//# sourceMappingURL=core.bundle.js.map
