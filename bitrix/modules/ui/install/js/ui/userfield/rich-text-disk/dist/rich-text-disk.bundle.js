/* eslint-disable */
this.BX = this.BX || {};
this.BX.UI = this.BX.UI || {};
(function (exports, main_core, ui_vue3, ui_iconSet_api_core, ui_iconSet_outline, ui_system_menu, ui_uploader_vue, ui_uploader_core, ui_uploader_tileWidget, ui_notification, ui_lexical_core, ui_lexical_clipboard, ui_lexical_html, ui_lexical_link, ui_textEditor) {
	'use strict';

	function normalizeDiskFileInfo(info) {
		if (!main_core.Type.isPlainObject(info)) {
			return info;
		}
		if (info.treatImageAsFile === true && info.isImage === true) {
			return {
				...info,
				isImage: false
			};
		}
		if (!main_core.Type.isStringFilled(info.serverPreviewUrl) || main_core.Type.isStringFilled(info.previewUrl)) {
			return info;
		}
		return {
			...info,
			previewUrl: info.serverPreviewUrl,
			previewWidth: info.serverPreviewWidth,
			previewHeight: info.serverPreviewHeight
		};
	}

	class DiskFileController {
		#uploader;
		#editor;
		#position;
		#commands;
		#historyTags;
		#fileCompleteEvent;
		#beforeFilesAddEvent;
		#maxFileCount;
		#onUploadConfirmed;
		#inserted = new Set();
		#savedIds = new Set();
		#detachedFiles = new Map();
		#clientPreviewOwners = new Map();
		#pasteBatches = new WeakMap();
		#imagePastes = new WeakMap();
		#reservedPasteSlots = 0;
		#reconciling = false;
		#destroyed = false;
		#hydrating = false;
		#hydrated = false;
		constructor(options) {
			const {
				controller,
				controllerOptions
			} = options.config;
			if (!main_core.Type.isStringFilled(controller) || !main_core.Type.isStringFilled(controllerOptions?.signedScope)) {
				throw new TypeError('Disk uploader requires a signed controller context.');
			}
			this.#editor = options.editor;
			this.#position = options.position;
			this.#commands = options.commands;
			this.#historyTags = options.historyTags;
			this.#fileCompleteEvent = options.fileCompleteEvent ?? ui_uploader_core.UploaderEvent.FILE_COMPLETE;
			this.#beforeFilesAddEvent = options.beforeFilesAddEvent ?? ui_uploader_core.UploaderEvent.BEFORE_FILES_ADD;
			this.#maxFileCount = options.maxFileCount;
			this.#onUploadConfirmed = options.onUploadConfirmed;
			const createUploader = options.createUploader ?? (uploaderOptions => {
				return new ui_uploader_core.Uploader(uploaderOptions);
			});
			this.#uploader = createUploader({
				controller,
				controllerOptions,
				files: [],
				multiple: true,
				maxFileCount: options.maxFileCount,
				assignServerFile: false,
				imagePreviewHeight: 1200,
				imagePreviewWidth: 1200,
				imagePreviewQuality: 0.85,
				treatOversizeImageAsFile: true,
				ignoreUnknownImageTypes: true
			});
			this.#uploader.subscribe(this.#fileCompleteEvent, this.#onFileComplete);
			this.#uploader.subscribe(this.#beforeFilesAddEvent, this.#onBeforeFilesAdd);
			this.#uploader.subscribe(ui_uploader_core.UploaderEvent.FILE_REMOVE, this.#onFileRemove);
		}
		getUploader() {
			return this.#uploader;
		}
		isSavedFileId(id) {
			return this.#savedIds.has(String(id));
		}
		assignBrowse(element) {
			if (!this.#destroyed) {
				this.#uploader.assignBrowse(element);
			}
		}
		hydrateSavedFiles(files) {
			if (this.#destroyed || this.#hydrated) {
				return;
			}
			this.#hydrated = true;
			for (const source of files) {
				const file = source;
				const id = file.serverFileId ?? file.toJSON?.().serverFileId;
				if (main_core.Type.isStringFilled(id) || main_core.Type.isNumber(id)) {
					this.#savedIds.add(String(id));
				}
			}
			this.#hydrating = true;
			try {
				this.#uploader.addFiles(files);
			} finally {
				this.#hydrating = false;
			}
		}
		addFiles(files, pasteBatch = false, resumePasteHistory = false) {
			if (this.#destroyed) {
				return [];
			}
			const added = this.#uploader.addFiles(files);
			if (pasteBatch) {
				const batch = {
					inserted: resumePasteHistory
				};
				added.forEach(file => {
					this.#pasteBatches.set(file, batch);
				});
			}
			return added;
		}
		getRemainingSlots() {
			const occupancy = this.#getOccupancy();
			return occupancy === null ? 0 : Math.max(0, this.#maxFileCount - occupancy);
		}
		reservePasteSlots(count) {
			if (this.#destroyed || count > this.getRemainingSlots()) {
				return false;
			}
			this.#reservedPasteSlots += count;
			return true;
		}
		releasePasteSlot() {
			this.#reservedPasteSlots--;
		}
		addPastedImage(file, complete) {
			this.releasePasteSlot();
			const [upload] = this.addFiles([file]);
			if (upload) {
				this.#imagePastes.set(upload, complete);
			}
			return upload ?? null;
		}
		isPastedImage(file) {
			return this.#imagePastes.has(file);
		}
		insertConfirmedFile(info) {
			const id = info?.serverFileId;
			if (this.#destroyed || !main_core.Type.isStringFilled(id) || !/^n[1-9]\d*$/.test(id) || this.getRemainingSlots() < 1) {
				return false;
			}
			if (!this.#uploader.getFiles().some(file => file.getServerFileId?.() === id)) {
				this.#savedIds.add(id);
				this.#hydrating = true;
				try {
					this.#uploader.addFiles([info]);
				} finally {
					this.#hydrating = false;
				}
			}
			const editorInfo = normalizeDiskFileInfo(info);
			this.#editor.dispatchCommand(this.#commands.addFile, editorInfo);
			this.#position.insert(() => {
				this.#editor.dispatchCommand(this.#commands.insertFile, {
					serverFileId: id,
					info: editorInfo
				});
			});
			return true;
		}
		reconcileFiles() {
			if (this.#destroyed || this.#reconciling) {
				return;
			}
			const insertedIds = this.#getInsertedIds();
			if (insertedIds === null) {
				return;
			}
			this.#reconciling = true;
			try {
				for (const id of insertedIds) {
					const info = this.#detachedFiles.get(id);
					if (info && !this.#hasUploaderFile(id)) {
						this.#editor.dispatchCommand(this.#commands.addFile, info);
						this.#savedIds.add(id);
						this.#hydrating = true;
						try {
							this.#uploader.addFiles([this.#getUploaderInfo(id, info)]);
						} finally {
							this.#hydrating = false;
						}
						if (this.#hasUploaderFile(id)) {
							this.#detachedFiles.delete(id);
						}
					}
				}
				this.#detachUnusedFiles(insertedIds);
			} finally {
				this.#reconciling = false;
			}
		}
		#detachUnusedFiles(insertedIds) {
			for (const file of this.#uploader.getFiles()) {
				if (this.#imagePastes.has(file) && file.getStatus?.() !== ui_uploader_core.FileStatus.COMPLETE) {
					continue;
				}
				const id = file.getServerFileId?.();
				if ((main_core.Type.isStringFilled(id) || main_core.Type.isNumber(id)) && !insertedIds.has(String(id))) {
					this.#uploader.removeFile(file, {
						removeFromServer: false
					});
				}
			}
		}
		getInsertedFileIds() {
			return this.#getInsertedIds();
		}
		discardDetachedFiles(ids) {
			for (const id of ids) {
				this.#clientPreviewOwners.get(id)?.revokeClientPreviewUrl?.();
				this.#clientPreviewOwners.delete(id);
				this.#detachedFiles.delete(id);
			}
		}
		getInsertedFileNodeIds() {
			let ids = null;
			this.#editor.dispatchCommand(this.#commands.getInsertedFiles, nodes => {
				ids = [];
				for (const node of nodes) {
					const id = node.getInfo()?.serverFileId;
					if (main_core.Type.isStringFilled(id) || main_core.Type.isNumber(id)) {
						ids.push(String(id));
					}
				}
			});
			return ids;
		}
		#hasUploaderFile(id) {
			return this.#uploader.getFiles().some(file => String(file.getServerFileId?.()) === id);
		}
		#getInsertedIds() {
			const ids = this.getInsertedFileNodeIds();
			return ids === null ? null : new Set(ids);
		}
		#onFileRemove = event => {
			const file = event.getData()?.file;
			const id = file?.getServerFileId?.();
			if (!this.#destroyed && file && (main_core.Type.isStringFilled(id) || main_core.Type.isNumber(id))) {
				const key = String(id);
				const owner = this.#clientPreviewOwners.get(key);
				if (main_core.Type.isStringFilled(file.getClientPreviewUrl?.()) && !owner) {
					this.#clientPreviewOwners.set(key, file);
				} else if (owner && owner !== file) {
					file.revokeClientPreviewUrl?.();
				}
				this.#detachedFiles.set(key, this.#clientPreviewOwners.get(key)?.toJSON() ?? file.toJSON());
			} else {
				file?.revokeClientPreviewUrl?.();
			}
		};
		#getUploaderInfo(id, info) {
			const owner = this.#clientPreviewOwners.get(id);
			const preview = owner?.getClientPreview?.();
			if (!main_core.Type.isBlob(preview)) {
				return info;
			}
			return {
				...info,
				clientPreview: preview,
				clientPreviewWidth: owner?.getClientPreviewWidth?.() ?? info.clientPreviewWidth,
				clientPreviewHeight: owner?.getClientPreviewHeight?.() ?? info.clientPreviewHeight
			};
		}
		#onBeforeFilesAdd = event => {
			const batch = event.getData()?.files;
			if (this.#hydrating) {
				return;
			}
			if (this.#destroyed || !Array.isArray(batch)) {
				event.preventDefault?.();
				return;
			}
			const occupancy = this.#getOccupancy();
			if (occupancy === null || occupancy + batch.length > this.#maxFileCount) {
				event.preventDefault?.();
			}
		};
		#getOccupancy() {
			let insertedCount = 0;
			let counted = false;
			const insertedIds = new Set();
			this.#editor.dispatchCommand(this.#commands.getInsertedFiles, nodes => {
				counted = true;
				insertedCount = nodes.length;
				for (const node of nodes) {
					const id = node.getInfo()?.serverFileId;
					if (main_core.Type.isStringFilled(id) || main_core.Type.isNumber(id)) {
						insertedIds.add(String(id));
					}
				}
			});
			if (!counted) {
				return null;
			}
			const pendingCount = this.#uploader.getFiles().filter(file => {
				const id = file.getServerFileId?.();
				return id === null || id === undefined || !insertedIds.has(String(id));
			}).length;
			return insertedCount + pendingCount + this.#reservedPasteSlots;
		}
		#onFileComplete = event => {
			if (this.#destroyed || this.#hydrating) {
				return;
			}
			const file = event.getData()?.file;
			const info = file?.toJSON();
			const id = info?.serverFileId;
			if (!file || !info || !this.#uploader.getFiles().includes(file) || !main_core.Type.isStringFilled(id) || !/^n[1-9]\d*$/.test(id) || this.#savedIds.has(id) || this.#inserted.has(id)) {
				return;
			}
			const customData = info?.customData;
			const proof = main_core.Type.isPlainObject(customData) ? customData.uploadProof : null;
			if (!main_core.Type.isStringFilled(proof)) {
				return;
			}
			this.#inserted.add(id);
			this.#onUploadConfirmed?.(id, proof);
			const editorInfo = normalizeDiskFileInfo(info);
			const completeImage = this.#imagePastes.get(file);
			if (completeImage) {
				completeImage(editorInfo);
				return;
			}
			const insert = () => {
				this.#editor.dispatchCommand(this.#commands.addFile, editorInfo);
				this.#position.insert(() => {
					this.#editor.dispatchCommand(this.#commands.insertFile, {
						serverFileId: id,
						info: editorInfo
					});
				});
			};
			const batch = this.#pasteBatches.get(file);
			if (batch) {
				this.#editor.update(insert, {
					tag: batch.inserted ? this.#historyTags.merge : this.#historyTags.push
				});
				batch.inserted = true;
			} else {
				insert();
			}
		};
		destroy() {
			if (this.#destroyed) {
				return;
			}
			this.#destroyed = true;
			this.#uploader.unsubscribe(this.#fileCompleteEvent, this.#onFileComplete);
			this.#uploader.unsubscribe(this.#beforeFilesAddEvent, this.#onBeforeFilesAdd);
			this.#uploader.unsubscribe(ui_uploader_core.UploaderEvent.FILE_REMOVE, this.#onFileRemove);
			this.#position.destroy();
			for (const file of this.#uploader.getFiles()) {
				file.revokeClientPreviewUrl?.();
			}
			this.#uploader.destroy({
				removeFilesFromServer: false
			});
			for (const file of this.#clientPreviewOwners.values()) {
				file.revokeClientPreviewUrl?.();
			}
			this.#inserted.clear();
			this.#savedIds.clear();
			this.#detachedFiles.clear();
			this.#clientPreviewOwners.clear();
		}
	}

	const MAX_PASTED_IMAGE_BYTES = 32 * 1024 * 1024;
	const IMAGE_EXTENSIONS = new Map([['image/png', 'png'], ['image/jpeg', 'jpg'], ['image/gif', 'gif'], ['image/webp', 'webp'], ['image/avif', 'avif'], ['image/bmp', 'bmp']]);
	function getImageExtension(type) {
		return IMAGE_EXTENSIONS.get(type.split(';')[0].trim().toLowerCase());
	}
	function getImageUrl(source) {
		if (!/^https?:/i.test(source)) {
			return null;
		}
		try {
			const url = new URL(source);
			return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
		} catch {
			return null;
		}
	}
	function getEmbeddedPrefix(source) {
		const prefix = /^data:(image\/[\w+.-]+);base64,/i.exec(source);
		return prefix && getImageExtension(prefix[1]) ? prefix : null;
	}
	function decodeEmbeddedImage(source) {
		const prefix = getEmbeddedPrefix(source);
		const type = prefix?.[1].toLowerCase();
		const extension = type && getImageExtension(type);
		if (!prefix || !type || !extension || source.length - prefix[0].length > 4 * Math.ceil(MAX_PASTED_IMAGE_BYTES / 3)) {
			return null;
		}
		try {
			const binary = atob(source.slice(prefix[0].length));
			if (binary.length === 0 || binary.length > MAX_PASTED_IMAGE_BYTES) {
				return null;
			}
			const bytes = Uint8Array.from(binary, byte => byte.codePointAt(0));
			return new File([bytes], `image.${extension}`, {
				type
			});
		} catch {
			return null;
		}
	}
	function getImageName(source) {
		if (!/^(?:file|cid|blob|webkit-fake-url|https?):/i.test(source)) {
			return null;
		}
		try {
			const url = new URL(source);
			return decodeURIComponent(url.pathname.split('/').at(-1) ?? '').toLowerCase() || null;
		} catch {
			return null;
		}
	}
	function indexImages(files) {
		const byName = new Map();
		for (const file of files) {
			if (file.size > 0 && file.size <= MAX_PASTED_IMAGE_BYTES && getImageExtension(file.type)) {
				const name = file.name.toLowerCase();
				byName.set(name, byName.has(name) ? null : file);
			}
		}
		return byName;
	}
	function readImagePaste(data) {
		const html = data.getData('text/html');
		if (!/<img\b/i.test(html)) {
			return null;
		}
		const template = document.createElement('template');
		template.innerHTML = html;
		const slots = [...template.content.querySelectorAll('img')].map(element => {
			const src = element.getAttribute('src')?.trim() ?? '';
			return {
				element,
				src,
				name: getImageName(src)
			};
		});
		const files = indexImages(data.files);
		const singleFile = slots.length === 1 && data.files.length === 1 ? files.get(data.files[0].name.toLowerCase()) : null;
		const counts = new Map();
		for (const {
			name
		} of slots) {
			if (name !== null) {
				counts.set(name, (counts.get(name) ?? 0) + 1);
			}
		}
		const images = [];
		for (const {
			element,
			src,
			name
		} of slots) {
			const fallback = getImageUrl(src);
			const namedFile = name !== null && counts.get(name) === 1 ? files.get(name) : null;
			const matchedFile = namedFile ?? (fallback && singleFile);
			if (getEmbeddedPrefix(src)) {
				images.push({
					element,
					source: {
						embedded: src
					},
					fallback
				});
			} else if (matchedFile) {
				images.push({
					element,
					source: {
						file: matchedFile
					},
					fallback
				});
			} else if (fallback) {
				images.push({
					element,
					source: {
						url: fallback
					},
					fallback
				});
			}
		}
		return images.length > 0 ? {
			fragment: template.content,
			images
		} : null;
	}

	const DOWNLOAD_TIMEOUT_MS = 15000;
	async function fetchPastedImage(url, signal) {
		if (signal.aborted) {
			throw new DOMException('Paste canceled', 'AbortError');
		}
		const controller = new AbortController();
		const configuredLimit = main_core.Extension.getSettings('ui.uploader.core').get('maxFileSize', MAX_PASTED_IMAGE_BYTES);
		const limit = main_core.Type.isNumber(configuredLimit) && configuredLimit > 0 ? Math.min(configuredLimit, MAX_PASTED_IMAGE_BYTES) : MAX_PASTED_IMAGE_BYTES;
		const abort = () => controller.abort();
		main_core.Event.bind(signal, 'abort', abort, {
			once: true
		});
		const timeout = setTimeout(abort, DOWNLOAD_TIMEOUT_MS);
		try {
			const response = await fetch(url.href, {
				mode: 'cors',
				credentials: url.origin === window.location.origin ? 'same-origin' : 'omit',
				referrerPolicy: 'no-referrer',
				signal: controller.signal
			});
			const mime = response.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() ?? '';
			const extension = getImageExtension(mime);
			if (!response.ok || !response.body || !extension) {
				throw new Error('Unsupported pasted image');
			}
			if (Number(response.headers.get('Content-Length')) > limit) {
				throw new Error('Pasted image exceeds the download limit');
			}
			const reader = response.body.getReader();
			const chunks = [];
			let size = 0;
			try {
				for (let part = await reader.read(); !part.done; part = await reader.read()) {
					size += part.value.byteLength;
					if (size > limit) {
						throw new Error('Pasted image exceeds the download limit');
					}
					chunks.push(new Uint8Array(part.value).buffer);
				}
			} finally {
				reader.releaseLock();
			}
			if (size === 0) {
				throw new Error('Empty pasted image');
			}
			return new File(chunks, `image.${extension}`, {
				type: mime
			});
		} finally {
			clearTimeout(timeout);
			main_core.Event.unbind(signal, 'abort', abort);
			controller.abort();
		}
	}

	const identities = new WeakMap();
	const identityState = ui_lexical_core.createState('diskPasteImage', {
		parse: () => null,
		unparse: () => null
	});
	function markPasteImage(element) {
		const identity = {};
		identities.set(element, identity);
		return identity;
	}
	class PendingPasteImageNode extends ui_lexical_core.DecoratorNode {
		$config() {
			return this.config('disk-pending-image', {
				extends: ui_lexical_core.DecoratorNode
			});
		}
		static importDOM() {
			return {
				img: element => {
					const identity = identities.get(element);
					return identity ? {
						priority: 4,
						conversion: () => ({
							node: ui_lexical_core.$setState(new PendingPasteImageNode(), identityState, identity)
						})
					} : null;
				}
			};
		}
		getIdentity() {
			return ui_lexical_core.$getState(this, identityState);
		}
		createDOM() {
			const element = document.createElement('span');
			element.setAttribute('aria-hidden', 'true');
			element.contentEditable = 'false';
			element.textContent = '…';
			return element;
		}
		updateDOM() {
			return false;
		}
		isInline() {
			return true;
		}
		decorate() {
			return null;
		}
		isKeyboardSelectable() {
			return false;
		}
		isSelected() {
			return false;
		}
		exportDOM() {
			return {
				element: null
			};
		}
	}

	const MAX_PARALLEL_DOWNLOADS = 2;
	class DiskImagePaste {
		#editor;
		#controller;
		#uploader;
		#onStateChange;
		#onContentChange;
		#onFailure;
		#unregister;
		#slots = new WeakMap();
		#active = new Set();
		#scheduled = false;
		#destroyed = false;
		#pending = false;
		#downloads = 0;
		constructor({
			editor,
			controller,
			uploader,
			onStateChange,
			onContentChange,
			onFailure
		}) {
			this.#editor = editor;
			this.#controller = controller;
			this.#uploader = uploader;
			this.#onStateChange = onStateChange;
			this.#onContentChange = onContentChange;
			this.#onFailure = onFailure;
			this.#unregister = editor.registerUpdateListener(({
				dirtyElements,
				dirtyLeaves,
				tags
			}) => {
				if (tags.has(ui_lexical_core.HISTORIC_TAG) || this.#active.size > 0 && (dirtyElements.size > 0 || dirtyLeaves.size > 0)) {
					this.#schedule();
				}
			});
			this.#uploader.subscribe(ui_uploader_core.UploaderEvent.FILE_ERROR, this.#onUploadFailed);
			this.#uploader.subscribe(ui_uploader_core.UploaderEvent.FILE_REMOVE, this.#onUploadFailed);
			this.#uploader.subscribe(ui_uploader_core.UploaderEvent.FILE_COMPLETE, this.#onUnconfirmedUpload);
		}
		isPending() {
			return this.#pending;
		}
		handle(data) {
			const paste = readImagePaste(data);
			if (!paste) {
				return false;
			}
			const selection = ui_lexical_core.$getSelection();
			if (!ui_lexical_core.$isRangeSelection(selection)) {
				return false;
			}
			const reserved = this.#controller.reservePasteSlots(paste.images.length);
			const markers = new Map();
			for (const image of paste.images) {
				if (reserved) {
					markers.set(markPasteImage(image.element), image);
				} else {
					this.#replaceRejectedElement(image.element, image.fallback);
				}
			}
			const lexical = this.#editor.getLexicalEditor();
			const pasteDocument = document.implementation.createHTMLDocument();
			pasteDocument.body.append(paste.fragment);
			const nodes = ui_lexical_html.$generateNodesFromDOM(lexical, pasteDocument);
			const batch = {
				notified: false
			};
			const collect = node => {
				if (node instanceof PendingPasteImageNode) {
					const identity = node.getIdentity();
					const image = identity && markers.get(identity);
					if (identity && image) {
						const slot = {
							key: node.getKey(),
							alt: image.element.alt,
							width: image.element.width,
							height: image.element.height,
							source: image.source,
							fallback: image.fallback,
							batch,
							attempt: this.#newAttempt(),
							result: null
						};
						this.#slots.set(identity, slot);
						this.#active.add(slot);
						markers.delete(identity);
					}
				} else if (ui_lexical_core.$isElementNode(node)) {
					node.getChildren().forEach(child => collect(child));
				}
			};
			nodes.forEach(node => collect(node));
			for (let index = 0; index < markers.size; index++) {
				this.#controller.releasePasteSlot();
			}
			ui_lexical_core.$addUpdateTag(ui_lexical_core.PASTE_TAG);
			ui_lexical_core.$addUpdateTag(ui_lexical_core.HISTORY_PUSH_TAG);
			ui_lexical_clipboard.$insertGeneratedNodes(lexical, nodes, selection);
			if (!reserved || markers.size > 0) {
				this.#notify(batch);
			}
			if (reserved && paste.images.length > markers.size) {
				this.#setPending(true);
			}
			return true;
		}
		#replaceRejectedElement(element, url) {
			if (url) {
				const link = element.ownerDocument.createElement('a');
				link.href = url.href;
				link.textContent = element.alt || url.href;
				element.replaceWith(link);
			} else {
				element.remove();
			}
		}
		#newAttempt() {
			return {
				abort: new AbortController(),
				reserved: true,
				downloading: false,
				upload: null
			};
		}
		#schedule() {
			if (!this.#scheduled && !this.#destroyed) {
				this.#scheduled = true;
				queueMicrotask(() => {
					this.#scheduled = false;
					if (!this.#destroyed) {
						this.#reconcile();
					}
				});
			}
		}
		#getMarker(slot) {
			const node = ui_lexical_core.$getNodeByKey(slot.key);
			const identity = node instanceof PendingPasteImageNode ? node.getIdentity() : null;
			return identity && node?.isAttached() && this.#slots.get(identity) === slot ? node : null;
		}
		#isVisible(slot) {
			return this.#editor.getEditorState().read(() => this.#getMarker(slot) !== null);
		}
		#reconcile() {
			const active = this.#editor.getEditorState().read(() => {
				const slots = new Set();
				for (const node of ui_lexical_core.$nodesOfType(PendingPasteImageNode)) {
					const identity = node.getIdentity();
					const slot = identity && this.#slots.get(identity);
					if (slot && slot.key === node.getKey()) {
						slots.add(slot);
					}
				}
				return slots;
			});
			this.#setPending(active.size > 0);
			for (const slot of this.#active) {
				if (!active.has(slot)) {
					this.#cancel(slot);
				}
			}
			this.#active = active;
			for (const slot of active) {
				if (slot.result !== null) {
					this.#replace(slot);
				} else if (!slot.attempt && !this.#controller.reservePasteSlots(1)) {
					this.#fail(slot);
				} else {
					slot.attempt ??= this.#newAttempt();
					this.#start(slot, slot.attempt);
				}
			}
		}
		#start(slot, attempt) {
			const source = slot.source;
			if (!attempt.reserved || attempt.downloading || !source) {
				return;
			}
			const uploads = [...this.#active].filter(entry => entry.attempt?.upload).length;
			if (uploads + this.#downloads >= MAX_PARALLEL_DOWNLOADS) {
				return;
			}
			if ('file' in source) {
				this.#upload(slot, attempt, source.file);
				return;
			}
			if ('embedded' in source) {
				const file = decodeEmbeddedImage(source.embedded);
				if (file) {
					this.#upload(slot, attempt, file);
				} else {
					this.#fail(slot);
				}
				return;
			}
			const entry = slot;
			const active = attempt;
			active.downloading = true;
			this.#downloads++;
			void fetchPastedImage(source.url, attempt.abort.signal).then(file => {
				if (slot.attempt === attempt) {
					entry.source = {
						file
					};
					this.#upload(slot, attempt, file);
				}
			}).catch(() => {
				if (slot.attempt === attempt) {
					this.#fail(slot);
				}
			}).finally(() => {
				this.#downloads--;
				this.#schedule();
			});
		}
		#upload(slot, attempt, file) {
			if (!this.#isVisible(slot)) {
				this.#cancel(slot);
				return;
			}
			const active = attempt;
			const entry = slot;
			active.reserved = false;
			active.upload = this.#controller.addPastedImage(file, info => {
				if (slot.attempt !== attempt || !this.#isVisible(slot)) {
					this.#cancel(slot);
					return;
				}
				entry.attempt = null;
				entry.source = null;
				entry.result = info;
				this.#replace(slot);
			});
			if (!attempt.upload) {
				this.#fail(slot);
			}
		}
		#onUploadFailed = event => {
			const file = event.getData()?.file;
			const slot = [...this.#active].find(entry => entry.attempt?.upload === file);
			if (file && slot) {
				this.#fail(slot);
			}
		};
		#onUnconfirmedUpload = event => {
			this.#onUploadFailed(event);
		};
		#fail(slot) {
			const visible = this.#isVisible(slot);
			this.#cancel(slot);
			if (visible) {
				Object.assign(slot, {
					result: false,
					source: null
				});
				this.#replace(slot);
				this.#notify(slot.batch);
			}
		}
		#replace(slot) {
			this.#editor.update(() => {
				const marker = this.#getMarker(slot);
				if (!marker) {
					return;
				}
				const info = slot.result;
				if (info && info.serverFileId !== null) {
					this.#editor.dispatchCommand(ui_textEditor.Plugins.File.ADD_FILE_COMMAND, info);
					const attachment = info.isImage ? ui_textEditor.Plugins.File.$createFileImageNode(info.serverFileId, info, slot.width || null, slot.height || null, slot.alt) : ui_textEditor.Plugins.File.$createFileNode(info.serverFileId, info);
					marker.replace(attachment);
				} else if (slot.fallback) {
					const link = ui_lexical_link.$createLinkNode(slot.fallback.href);
					link.append(ui_lexical_core.$createTextNode(slot.alt || slot.fallback.href));
					marker.replace(link);
				} else {
					marker.remove();
				}
			}, {
				tag: [ui_lexical_core.HISTORY_MERGE_TAG, ui_lexical_core.SKIP_DOM_SELECTION_TAG],
				discrete: true
			});
			this.#onContentChange();
		}
		#cancel(slot) {
			const entry = slot;
			const attempt = entry.attempt;
			entry.attempt = null;
			if (!attempt) {
				return;
			}
			attempt.abort.abort();
			if (attempt.reserved) {
				this.#controller.releasePasteSlot();
			}
			if (attempt.upload) {
				const file = attempt.upload;
				if (this.#uploader.getFiles().includes(file)) {
					this.#uploader.removeFile(file, {
						removeFromServer: true
					});
				}
			}
		}
		#setPending(pending) {
			if (pending !== this.#pending) {
				this.#pending = pending;
				this.#onStateChange();
			}
		}
		#notify(batch) {
			if (!batch.notified) {
				Object.assign(batch, {
					notified: true
				});
				this.#onFailure();
			}
		}
		destroy() {
			this.#destroyed = true;
			this.#unregister();
			this.#uploader.unsubscribe(ui_uploader_core.UploaderEvent.FILE_ERROR, this.#onUploadFailed);
			this.#uploader.unsubscribe(ui_uploader_core.UploaderEvent.FILE_REMOVE, this.#onUploadFailed);
			this.#uploader.unsubscribe(ui_uploader_core.UploaderEvent.FILE_COMPLETE, this.#onUnconfirmedUpload);
			for (const slot of this.#active) {
				this.#cancel(slot);
			}
			this.#active.clear();
		}
	}

	class DiskInsertionPosition {
		#editor;
		#core;
		#positionCommand;
		#lastSelection = null;
		#unregister = [];
		constructor(editor, core) {
			this.#editor = editor;
			this.#core = core;
			this.#positionCommand = core.createCommand('RICH_TEXT_DISK_FILE_POSITION');
			const unregisterUpdate = editor.registerUpdateListener(({
				editorState
			}) => {
				editorState.read(() => {
					const selection = core.$getSelection();
					if (core.$isRangeSelection(selection)) {
						this.#lastSelection = selection.isCollapsed() ? selection.clone() : null;
					}
				});
			});
			const unregisterCommand = editor.registerCommand(this.#positionCommand, () => {
				this.#restoreOrSelectEnd();
				return true;
			}, core.COMMAND_PRIORITY_HIGH);
			this.#unregister = [unregisterUpdate, unregisterCommand];
		}
		insert(callback) {
			this.#editor.dispatchCommand(this.#positionCommand);
			callback();
		}
		#restoreOrSelectEnd() {
			const core = this.#core;
			const currentSelection = core.$getSelection();
			if (core.$isRangeSelection(currentSelection) && currentSelection.isCollapsed()) {
				return;
			}
			const selection = this.#lastSelection;
			if (selection !== null && core.$getNodeByKey(selection.anchor.key) !== null && core.$getNodeByKey(selection.focus.key) !== null) {
				core.$setSelection(selection.clone());
			} else {
				core.$getRoot().selectEnd();
			}
		}
		destroy() {
			this.#unregister.forEach(unregister => unregister());
			this.#unregister = [];
			this.#lastSelection = null;
		}
	}

	const RichTextBlockingReason = Object.freeze({
		LOADING: 'loading',
		PREPARING: 'preparing',
		UPLOADING: 'uploading',
		WAITING_INSERTION: 'waiting-insertion',
		ERROR: 'error'
	});
	Object.values(RichTextBlockingReason);

	class DiskSelection {
		#options;
		#picker = null;
		#destroyed = false;
		#requestId = 0;
		#busy = false;
		#pendingCount = 0;
		constructor(options) {
			if (!main_core.Type.isStringFilled(options.action) || !main_core.Type.isStringFilled(options.signedScope)) {
				throw new TypeError('Disk selection requires a signed action.');
			}
			this.#options = options;
		}
		async open() {
			const remaining = this.#options.remainingSlots();
			if (this.#destroyed || this.#busy || this.#picker !== null || this.#pendingCount > 0 || !Number.isInteger(remaining) || remaining < 1) {
				return;
			}
			this.#busy = true;
			const requestId = ++this.#requestId;
			try {
				const loadPicker = this.#options.loadPicker ?? (async () => {
					const {
						DiskPicker
					} = await main_core.Runtime.loadExtension('disk.disk-picker');
					return new DiskPicker();
				});
				const picker = await loadPicker();
				if (this.#destroyed || requestId !== this.#requestId) {
					picker.close();
					return;
				}
				this.#picker = picker;
				picker.open({
					selectionMode: 'multiple',
					maxItems: remaining,
					onSelect: result => {
						void this.#confirm(result.items, requestId);
					},
					onError: () => {
						if (this.#picker === picker) {
							this.#picker = null;
						}
						if (!this.#destroyed && requestId === this.#requestId) {
							this.#options.onError?.();
						}
					},
					onClose: () => {
						if (this.#picker === picker) {
							this.#picker = null;
						}
					}
				});
			} catch {
				this.#picker = null;
				if (!this.#destroyed && requestId === this.#requestId) {
					this.#options.onError?.();
				}
			} finally {
				this.#busy = false;
			}
		}
		async confirmObjectIds(objectIds) {
			if (this.#destroyed) {
				return;
			}
			if (this.#busy || this.#picker !== null || this.#pendingCount > 0) {
				this.#options.onError?.();
				return;
			}
			await this.#confirm(objectIds.map(objectId => ({
				objectId
			})), this.#requestId);
		}
		async #confirm(items, requestId) {
			if (this.#destroyed || requestId !== this.#requestId || !Array.isArray(items)) {
				return;
			}
			const objectIds = [...new Set(items.map(item => item.objectId))];
			if (objectIds.length === 0 || objectIds.length > this.#options.remainingSlots() || objectIds.some(id => !Number.isSafeInteger(id) || id < 1)) {
				return;
			}
			const request = this.#options.request ?? (async (action, data) => {
				return main_core.ajax.runAction(action, {
					data
				});
			});
			this.#pendingCount++;
			this.#options.onPending?.(true);
			try {
				const response = await request(this.#options.action, {
					signedScope: this.#options.signedScope,
					objectIds
				});
				if (this.#destroyed || requestId !== this.#requestId) {
					return;
				}
				const data = this.#readConfirmedData(response, objectIds);
				if (data === null) {
					this.#options.onError?.();
					return;
				}
				const remaining = this.#options.remainingSlots();
				if (!Number.isInteger(remaining) || objectIds.length > remaining) {
					return;
				}
				this.#options.onConfirmed(data);
			} catch {
				if (!this.#destroyed && requestId === this.#requestId) {
					this.#options.onError?.();
				}
			} finally {
				this.#pendingCount = Math.max(0, this.#pendingCount - 1);
				if (!this.#destroyed) {
					this.#options.onPending?.(this.#pendingCount > 0);
				}
			}
		}
		#readConfirmedData(response, objectIds) {
			const data = response?.data;
			if (!main_core.Type.isPlainObject(data) || !main_core.Type.isArray(data.files) || !main_core.Type.isStringFilled(data.proof)) {
				return null;
			}
			const allowedIds = new Set(objectIds.map(id => `n${id}`));
			const files = data.files;
			if (files.length !== objectIds.length || files.some(file => !main_core.Type.isPlainObject(file) || !allowedIds.delete(file.serverFileId)) || allowedIds.size > 0) {
				return null;
			}
			return {
				files,
				proof: data.proof
			};
		}
		destroy() {
			this.#destroyed = true;
			this.#requestId++;
			this.#pendingCount = 0;
			this.#options.onPending?.(false);
			this.#picker?.close();
			this.#picker = null;
		}
	}

	class DiskProofTransport {
		#scopeInput;
		#proofInput;
		#records = [];
		constructor(container, ufId, valueIndex, signedScope, fieldNames) {
			this.#scopeInput = document.createElement('input');
			this.#scopeInput.type = 'hidden';
			this.#scopeInput.name = `${fieldNames.scope}[${ufId}][${valueIndex}]`;
			this.#scopeInput.value = signedScope;
			this.#proofInput = document.createElement('input');
			this.#proofInput.type = 'hidden';
			this.#proofInput.name = `${fieldNames.proofs}[${ufId}][${valueIndex}]`;
			this.#proofInput.value = '[]';
			container.append(this.#scopeInput, this.#proofInput);
		}
		addUpload(serverFileId, proof) {
			const objectId = this.#parseObjectId(serverFileId);
			if (objectId !== null && proof.length > 0) {
				this.#add({
					origin: 'upload',
					objectIds: [objectId],
					proof
				});
			}
		}
		addSelection(serverFileIds, proof) {
			const objectIds = serverFileIds.map(id => this.#parseObjectId(id));
			if (objectIds.length > 0 && objectIds.every(id => id !== null) && proof.length > 0) {
				this.#add({
					origin: 'selected',
					objectIds: objectIds,
					proof
				});
			}
		}
		sync(activeIds) {
			this.#proofInput.value = JSON.stringify(activeIds === null ? [] : this.#records.filter(record => {
				return record.objectIds.some(id => activeIds.has(`n${id}`));
			}));
		}
		destroy() {
			this.#scopeInput.remove();
			this.#proofInput.remove();
			this.#records = [];
		}
		#add(record) {
			if (!this.#records.some(existing => existing.proof === record.proof)) {
				this.#records.push(record);
			}
		}
		#parseObjectId(serverFileId) {
			const match = /^n([1-9]\d*)$/.exec(serverFileId);
			const id = match ? Number(match[1]) : 0;
			return Number.isSafeInteger(id) && id > 0 ? id : null;
		}
	}

	let nextAttachmentMenuId = 0;
	class DiskUploadSurface {
		#controller;
		#imagePaste;
		#adapter;
		#app;
		#container;
		#stateToken;
		#uploader;
		#stateEvents;
		#selection;
		#proofTransport;
		#attachButton;
		#toolbar;
		#browseElement;
		#dropOverlay;
		#dragInside = false;
		#dragVersion = 0;
		#menu = null;
		#menuId;
		#menuLoading = false;
		#menuErrorLabel;
		#selectionPending = false;
		#cloudPendingCount = 0;
		#cloudConfirmQueue = Promise.resolve();
		#selectionConfirmedIds = new Set();
		#editor;
		#editorContainer;
		#unregisterPaste;
		#undoCommand;
		#redoCommand;
		#pendingPastes = [];
		#completedPastes = [];
		#historyAction = null;
		#branchEditPending = false;
		#insertedFileSignature = '';
		#onFileNodesChanged;
		#onEditorChange = () => {
			this.#pendingPastes = this.#pendingPastes.filter(paste => {
				if (!paste.canceled || this.#matchesPasteBaseline(paste)) {
					return true;
				}
				this.#controller.discardDetachedFiles(this.#getPasteFileIds(paste));
				return false;
			});
			const insertedFileNodeIds = this.#controller.getInsertedFileNodeIds();
			this.#reconcileCompletedPastes(new Set(insertedFileNodeIds ?? []));
			const signature = insertedFileNodeIds?.sort().join(',');
			const filesChanged = signature !== undefined && signature !== this.#insertedFileSignature;
			if (filesChanged) {
				this.#insertedFileSignature = signature;
			}
			this.#controller.reconcileFiles();
			this.syncProofs();
			if (filesChanged) {
				this.#onFileNodesChanged();
			}
		};
		#onPaste = event => {
			const data = event instanceof ClipboardEvent ? event.clipboardData : event instanceof InputEvent && event.inputType === 'insertFromPaste' ? event.dataTransfer : null;
			if (!data || data.types.includes('application/x-lexical-editor')) {
				return false;
			}
			if (this.#imagePaste.handle(data)) {
				event.preventDefault();
				const prior = this.#pendingPastes.at(-1);
				if (prior && !prior.canceled) {
					prior.interveningEdit = true;
				}
				return true;
			}
			if (!ui_uploader_core.isFilePasted(data)) {
				return false;
			}
			event.preventDefault();
			const paste = {
				files: null,
				retryFiles: null,
				uploads: [],
				baseline: this.#editor.getText(),
				canceled: false,
				completedUndone: false,
				interveningEdit: false,
				loading: true
			};
			this.#pendingPastes.push(paste);
			this.#updateState();
			void ui_uploader_core.getFilesFromDataTransfer(data).then(files => {
				paste.files = files;
				paste.loading = false;
				if (!paste.canceled && this.#pendingPastes.includes(paste)) {
					this.#startPaste(paste);
				}
				this.#updateState();
			}).catch(() => {
				paste.loading = false;
				this.#pendingPastes = this.#pendingPastes.filter(entry => entry !== paste);
				this.#updateState();
			});
			return true;
		};
		#onKeyDown = event => {
			const key = event.key.toLowerCase();
			const redo = key === 'z' && event.shiftKey || key === 'y' && event.ctrlKey && !event.metaKey;
			if (!event.metaKey && !event.ctrlKey || event.altKey || key !== 'z' && !redo) {
				return;
			}
			this.#historyAction = redo ? 'redo' : 'undo';
			const paste = this.#pendingPastes.at(-1);
			if (!paste || (paste.interveningEdit || paste.canceled) && !this.#matchesPasteBaseline(paste)) {
				return;
			}
			if (redo && paste.canceled) {
				paste.canceled = false;
				const restored = paste.completedUndone;
				if (restored) {
					this.#editor.dispatchCommand(this.#redoCommand);
					paste.completedUndone = false;
				}
				if (!paste.loading) {
					this.#startPaste(paste, paste.retryFiles ?? paste.files, restored);
				}
			} else if (!redo && !paste.canceled && this.#isPastePending(paste)) {
				this.#cancelPaste(paste);
			} else {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			this.#updateState();
		};
		#onBeforeInput = event => {
			if (event.inputType === 'historyUndo' || event.inputType === 'historyRedo') {
				return;
			}
			this.#historyAction = null;
			this.#branchEditPending = true;
			const paste = this.#pendingPastes.at(-1);
			if (paste && !paste.canceled) {
				paste.interveningEdit = true;
			}
		};
		#onDragEnter = event => {
			const dataTransfer = event.dataTransfer;
			if (!dataTransfer?.types.includes('Files')) {
				return;
			}
			this.#dragInside = true;
			const version = ++this.#dragVersion;
			void ui_uploader_core.hasDataTransferOnlyFiles(dataTransfer, false).then(onlyFiles => {
				if (onlyFiles && this.#dragInside && version === this.#dragVersion) {
					main_core.Dom.addClass(this.#dropOverlay, 'ui-field-rich-text__drop-overlay--active');
				}
			});
		};
		#onDragLeave = event => {
			const bounds = this.#editorContainer.getBoundingClientRect();
			if (event.clientX > bounds.left && event.clientX < bounds.right && event.clientY > bounds.top && event.clientY < bounds.bottom) {
				return;
			}
			this.#hideDropOverlay();
		};
		#onDragEnd = () => {
			this.#hideDropOverlay();
		};
		#onDragKeyDown = event => {
			if (event.key === 'Escape' && main_core.Dom.hasClass(this.#dropOverlay, 'ui-field-rich-text__drop-overlay--active')) {
				event.preventDefault();
				event.stopImmediatePropagation();
				this.#hideDropOverlay();
			}
		};
		#hideDropOverlay() {
			this.#dragInside = false;
			this.#dragVersion++;
			main_core.Dom.removeClass(this.#dropOverlay, 'ui-field-rich-text__drop-overlay--active');
		}
		#cancelPaste(paste) {
			const activePaste = paste;
			activePaste.canceled = true;
			activePaste.retryFiles = [];
			const completed = [];
			activePaste.uploads.forEach((file, index) => {
				if (file.getStatus?.() === ui_uploader_core.FileStatus.COMPLETE) {
					completed.push(file);
				} else {
					if (activePaste.files?.[index]) {
						activePaste.retryFiles?.push(activePaste.files[index]);
					}
					this.#uploader.removeFile(file, {
						removeFromServer: true
					});
				}
			});
			activePaste.uploads = completed;
			if (completed.length > 0) {
				activePaste.completedUndone = true;
				this.#editor.dispatchCommand(this.#undoCommand);
			}
		}
		#onAttachClick = () => {
			void this.#showAttachMenu().catch(() => {
				ui_notification.Center.notify({
					content: this.#menuErrorLabel
				});
			});
		};
		#onUnconfirmedFileComplete = event => {
			const file = event.getData()?.file;
			const info = file?.toJSON();
			const proof = main_core.Type.isPlainObject(info?.customData) ? info.customData.uploadProof : null;
			if (!file || main_core.Type.isStringFilled(proof) || this.#controller.isPastedImage(file)) {
				return;
			}
			const id = info?.serverFileId;
			if ((main_core.Type.isStringFilled(id) || main_core.Type.isNumber(id)) && (this.#controller.isSavedFileId(id) || this.#selectionConfirmedIds.has(String(id)))) {
				return;
			}
			this.#uploader.removeFile(file, {
				removeFromServer: false
			});
			if (!main_core.Type.isStringFilled(id) || !/^n[1-9]\d*$/.test(id)) {
				ui_notification.Center.notify({
					content: this.#menuErrorLabel
				});
				return;
			}
			this.#cloudPendingCount++;
			this.#updateState();
			this.#cloudConfirmQueue = this.#cloudConfirmQueue.then(async () => {
				try {
					await this.#selection.confirmObjectIds([Number(id.slice(1))]);
				} finally {
					this.#cloudPendingCount--;
					this.#updateState();
				}
			});
		};
		async #showAttachMenu() {
			if (this.#menuLoading) {
				return;
			}
			if (this.#menu !== null) {
				this.#menu.show(this.#attachButton);
				return;
			}
			this.#menuLoading = true;
			const extension = await main_core.Runtime.loadExtension('disk.uploader.user-field-widget').finally(() => {
				this.#menuLoading = false;
			});
			const {
				openCloudFileDialog
			} = extension;
			if (!this.#attachButton.isConnected) {
				return;
			}
			const items = [{
				title: main_core.Loc.getMessage('DISK_UF_WIDGET_UPLOAD_FILES') ?? '',
				icon: ui_iconSet_api_core.Outline.DOWNLOAD,
				onClick: () => {
					this.#menu?.close();
					this.#browseElement.click();
				}
			}, {
				title: main_core.Loc.getMessage('DISK_UF_WIDGET_MY_DRIVE') ?? '',
				icon: ui_iconSet_api_core.Outline.UPLOAD,
				onClick: () => {
					this.#menu?.close();
					void this.#selection.open();
				}
			}];
			const importHandlers = main_core.Extension.getSettings('disk.uploader.user-field-widget').get('importHandlers', {});
			if (main_core.Type.isPlainObject(importHandlers) && Object.keys(importHandlers).length > 0) {
				items.push({
					title: main_core.Loc.getMessage('DISK_UF_WIDGET_EXTERNAL_DRIVES') ?? '',
					subMenu: {
						items: Object.entries(importHandlers).map(([serviceId, service]) => ({
							title: service.name,
							onClick: () => {
								this.#menu?.close();
								openCloudFileDialog({
									dialogId: this.#menuId,
									uploader: this.#uploader,
									serviceId
								});
							}
						}))
					}
				});
			}
			this.#menu = new ui_system_menu.Menu({
				id: this.#menuId,
				minWidth: 250,
				items,
				closeOnItemClick: false
			});
			this.#menu.show(this.#attachButton);
		}
		constructor(options) {
			this.#editor = options.editor;
			this.#menuId = `crm-rich-text-attach-${++nextAttachmentMenuId}`;
			this.#menuErrorLabel = options.selectionErrorLabel;
			this.#editorContainer = options.container;
			this.#stateToken = options.stateToken;
			this.#onFileNodesChanged = options.onFileNodesChanged;
			const core = main_core.Reflection.getClass('BX.UI.Lexical.Core');
			if (!core?.createCommand || !core.$getSelection || !core.PASTE_COMMAND || !core.UNDO_COMMAND || !core.REDO_COMMAND) {
				throw new Error('Lexical core is unavailable for rich-text Disk files.');
			}
			if (options.uploader.controllerOptions.signedScope !== options.selection.signedScope) {
				throw new Error('Rich-text Disk upload and selection scopes differ.');
			}
			const tiles = this.#mountAttachmentControls(options);
			this.#proofTransport = new DiskProofTransport(this.#container, options.fieldIdentity.ufId, options.fieldIdentity.valueIndex, options.selection.signedScope, options.proofFields);
			this.#controller = new DiskFileController({
				config: options.uploader,
				maxFileCount: options.maxFileCount,
				editor: options.editor,
				position: new DiskInsertionPosition(options.editor, core),
				commands: {
					addFile: options.commands.ADD_FILE_COMMAND,
					insertFile: options.commands.INSERT_FILE_COMMAND,
					getInsertedFiles: options.commands.GET_INSERTED_FILES_COMMAND
				},
				historyTags: {
					push: core.HISTORY_PUSH_TAG,
					merge: core.HISTORY_MERGE_TAG
				},
				onUploadConfirmed: (serverFileId, proof) => {
					this.#proofTransport.addUpload(serverFileId, proof);
					this.syncProofs();
				}
			});
			this.#selection = this.#createSelection(options);
			main_core.Event.bind(this.#attachButton, 'click', this.#onAttachClick);
			this.#uploader = this.#controller.getUploader();
			this.#uploader.assignDropzone(this.#editorContainer);
			main_core.Event.bind(this.#editorContainer, 'dragenter', this.#onDragEnter);
			main_core.Event.bind(this.#editorContainer, 'dragleave', this.#onDragLeave);
			main_core.Event.bind(window, 'drop', this.#onDragEnd);
			main_core.Event.bind(window, 'dragend', this.#onDragEnd);
			main_core.Event.bind(window, 'keydown', this.#onDragKeyDown, true);
			this.#adapter = new ui_uploader_vue.VueUploaderAdapter(this.#uploader);
			this.#stateEvents = [ui_uploader_core.UploaderEvent.FILE_ADD, ui_uploader_core.UploaderEvent.FILE_REMOVE, ui_uploader_core.UploaderEvent.FILE_STATUS_CHANGE, ui_uploader_core.UploaderEvent.FILE_ERROR, ui_uploader_core.UploaderEvent.FILE_COMPLETE];
			this.#stateEvents.forEach(eventName => {
				this.#uploader.subscribe(eventName, this.#updateState);
			});
			this.#adapter.subscribe('Item:onRemove', event => {
				const id = event.getData().item?.serverFileId;
				if (main_core.Type.isStringFilled(id) || main_core.Type.isNumber(id)) {
					options.editor.dispatchCommand(options.commands.REMOVE_FILE_COMMAND, {
						serverFileId: id,
						skipHistoryStack: false
					});
				}
			});
			this.#app = ui_vue3.BitrixVue.createApp(ui_uploader_tileWidget.TileWidgetComponent, {
				uploaderAdapter: this.#adapter,
				widgetOptions: {
					removeFromServer: false,
					enableDropzone: false,
					hideDropArea: true,
					insertIntoText: false
				}
			});
			this.#app.mount(tiles);
			this.#controller.assignBrowse(this.#browseElement);
			this.#controller.hydrateSavedFiles(options.savedFiles);
			this.#uploader.subscribe(ui_uploader_core.UploaderEvent.FILE_COMPLETE, this.#onUnconfirmedFileComplete);
			this.#imagePaste = this.#createImagePaste();
			this.#insertedFileSignature = this.#controller.getInsertedFileNodeIds()?.sort().join(',') ?? '';
			this.#bindEditorEvents(core);
		}
		#createImagePaste() {
			return new DiskImagePaste({
				editor: this.#editor,
				controller: this.#controller,
				uploader: this.#uploader,
				onStateChange: this.#updateState,
				onContentChange: this.#onEditorChange,
				onFailure: () => {
					ui_notification.Center.notify({
						content: main_core.Loc.getMessage('TILE_UPLOADER_ERROR_ANNOUNCE') ?? ''
					});
				}
			});
		}
		#mountAttachmentControls(options) {
			this.#container = document.createElement('span');
			this.#container.className = 'ui-field-rich-text__files';
			if (options.container.parentElement) {
				main_core.Dom.addClass(options.container.parentElement, 'ui-field-rich-text-item--with-files');
			}
			options.container.after(this.#container);
			main_core.Dom.addClass(this.#editorContainer, 'ui-field-rich-text__editor--drop-target');
			this.#dropOverlay = document.createElement('div');
			this.#dropOverlay.className = 'ui-field-rich-text__drop-overlay';
			this.#dropOverlay.setAttribute('role', 'status');
			const dropContent = document.createElement('div');
			dropContent.className = 'ui-field-rich-text__drop-overlay-content';
			const dropIcon = new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.ATTACH,
				size: 69
			}).render();
			main_core.Dom.addClass(dropIcon, 'ui-field-rich-text__drop-overlay-icon');
			const dropLabel = document.createElement('span');
			dropLabel.className = 'ui-field-rich-text__drop-overlay-label';
			dropLabel.textContent = options.dropLabel;
			dropContent.append(dropIcon, dropLabel);
			this.#dropOverlay.append(dropContent);
			this.#editorContainer.append(this.#dropOverlay);
			this.#toolbar = document.createElement('span');
			this.#toolbar.className = 'ui-field-rich-text__file-toolbar';
			options.editor.getFooterContainer().append(this.#toolbar);
			this.#attachButton = document.createElement('button');
			this.#attachButton.type = 'button';
			this.#attachButton.className = 'ui-field-rich-text__attach-button';
			this.#attachButton.title = options.label;
			this.#attachButton.setAttribute('aria-label', options.label);
			this.#attachButton.append(new ui_iconSet_api_core.Icon({
				icon: ui_iconSet_api_core.Outline.ATTACH,
				size: 24
			}).render());
			this.#toolbar.append(this.#attachButton);
			this.#browseElement = document.createElement('span');
			this.#browseElement.hidden = true;
			this.#container.append(this.#browseElement);
			const tiles = document.createElement('span');
			tiles.className = 'ui-field-rich-text__tiles';
			this.#container.append(tiles);
			return tiles;
		}
		#bindEditorEvents(core) {
			this.#undoCommand = core.UNDO_COMMAND;
			this.#redoCommand = core.REDO_COMMAND;
			this.#unregisterPaste = this.#editor.registerCommand(core.PASTE_COMMAND, this.#onPaste, core.COMMAND_PRIORITY_NORMAL);
			main_core.Event.bind(this.#editorContainer, 'keydown', this.#onKeyDown, true);
			main_core.Event.bind(this.#editorContainer, 'beforeinput', this.#onBeforeInput, true);
			this.#editor.subscribe('onChange', this.#onEditorChange);
			this.#updateState();
			this.syncProofs();
		}
		#startPaste(paste, files = paste.files, resumeHistory = false) {
			if (!files || files.length === 0) {
				this.#pendingPastes = this.#pendingPastes.filter(entry => entry !== paste);
				return;
			}
			const activePaste = paste;
			activePaste.loading = true;
			try {
				activePaste.uploads.push(...this.#controller.addFiles(files, true, resumeHistory));
			} finally {
				activePaste.loading = false;
			}
			if (activePaste.uploads.length === 0) {
				this.#pendingPastes = this.#pendingPastes.filter(entry => entry !== paste);
			}
			this.#updateState();
		}
		#isPastePending(paste) {
			const pending = new Set([ui_uploader_core.FileStatus.INIT, ui_uploader_core.FileStatus.ADDED, ui_uploader_core.FileStatus.PENDING, ui_uploader_core.FileStatus.PREPARING, ui_uploader_core.FileStatus.LOADING, ui_uploader_core.FileStatus.UPLOADING]);
			return paste.loading || paste.uploads.some(file => {
				const status = file.getStatus?.();
				return status !== undefined && pending.has(status);
			});
		}
		#matchesPasteBaseline(paste) {
			let text = this.#editor.getText();
			for (const file of paste.uploads) {
				const id = file.getServerFileId?.();
				if (main_core.Type.isStringFilled(id) && /^n[1-9]\d*$/.test(id)) {
					text = text.replaceAll(`[DISK FILE ID=${id}]`, '');
				}
			}
			return text === paste.baseline || paste.baseline === '' && /^\s*(?:\[p]\s*\[\/p])?\s*$/.test(text);
		}
		#getPasteFileIds(paste) {
			const ids = [];
			for (const file of paste.uploads) {
				const id = file.getServerFileId?.();
				if (main_core.Type.isStringFilled(id)) {
					ids.push(id);
				}
			}
			return ids;
		}
		#reconcileCompletedPastes(insertedIds) {
			const action = this.#historyAction;
			let currentText = null;
			const getCurrentText = () => {
				currentText ??= this.#editor.getText();
				return currentText;
			};
			const retained = [];
			for (const paste of this.#completedPastes) {
				const visibleIds = paste.fileIds.filter(id => insertedIds.has(id));
				const newlyUndone = action === 'undo' ? paste.visibleIds.filter(id => !insertedIds.has(id)) : [];
				const undoneIds = [...new Set([...paste.undoneIds.filter(id => !insertedIds.has(id)), ...newlyUndone])];
				if (newlyUndone.length > 0) {
					retained.push({
						...paste,
						visibleIds,
						undoneIds,
						undoneText: getCurrentText()
					});
				} else if (action === null && undoneIds.length > 0 && (this.#branchEditPending || getCurrentText() !== paste.undoneText)) {
					this.#controller.discardDetachedFiles(undoneIds);
					const remainingIds = paste.fileIds.filter(id => !undoneIds.includes(id));
					if (remainingIds.length > 0) {
						retained.push({
							fileIds: remainingIds,
							visibleIds,
							undoneIds: [],
							undoneText: null
						});
					}
				} else {
					retained.push({
						...paste,
						visibleIds,
						undoneIds,
						undoneText: undoneIds.length === 0 ? null : paste.undoneText
					});
				}
			}
			this.#completedPastes = retained;
			this.#historyAction = null;
			this.#branchEditPending = false;
		}
		#createSelection(options) {
			return new DiskSelection({
				...options.selection,
				onPending: pending => {
					this.#selectionPending = pending;
					this.#updateState();
				},
				onError: () => {
					ui_notification.Center.notify({
						content: options.selectionErrorLabel
					});
				},
				remainingSlots: () => this.#controller.getRemainingSlots(),
				onConfirmed: ({
					files,
					proof
				}) => {
					let inserted = false;
					files.forEach(file => {
						this.#selectionConfirmedIds.add(file.serverFileId);
						inserted = this.#controller.insertConfirmedFile(file) || inserted;
					});
					if (inserted) {
						this.#proofTransport.addSelection(files.map(file => file.serverFileId), proof);
						this.syncProofs();
					}
				}
			});
		}
		syncProofs() {
			this.#proofTransport.sync(this.#controller.getInsertedFileIds());
		}
		#updateState = () => {
			const files = this.#uploader.getFiles();
			if (files.length > 0) {
				main_core.Dom.addClass(this.#container, 'ui-field-rich-text__files--filled');
			} else {
				main_core.Dom.removeClass(this.#container, 'ui-field-rich-text__files--filled');
			}
			const statuses = files.map(file => file.getStatus());
			const reasons = [];
			if (this.#selectionPending || this.#cloudPendingCount > 0 || this.#imagePaste?.isPending()) {
				reasons.push(RichTextBlockingReason.WAITING_INSERTION);
			}
			if (statuses.includes(ui_uploader_core.FileStatus.LOADING) || this.#pendingPastes.some(paste => paste.loading && !paste.canceled)) {
				reasons.push(RichTextBlockingReason.LOADING);
			}
			const preparing = new Set([ui_uploader_core.FileStatus.INIT, ui_uploader_core.FileStatus.ADDED, ui_uploader_core.FileStatus.PENDING, ui_uploader_core.FileStatus.PREPARING]);
			if (statuses.some(status => preparing.has(status))) {
				reasons.push(RichTextBlockingReason.PREPARING);
			}
			if (statuses.includes(ui_uploader_core.FileStatus.UPLOADING)) {
				reasons.push(RichTextBlockingReason.UPLOADING);
			}
			if (statuses.includes(ui_uploader_core.FileStatus.LOAD_FAILED) || statuses.includes(ui_uploader_core.FileStatus.UPLOAD_FAILED)) {
				reasons.push(RichTextBlockingReason.ERROR);
			}
			this.#stateToken.update(reasons);
			this.#pendingPastes = this.#pendingPastes.filter(paste => {
				if (paste.canceled || this.#isPastePending(paste)) {
					return true;
				}
				const fileIds = this.#getPasteFileIds(paste);
				if (fileIds.length > 0) {
					const insertedIds = new Set(this.#controller.getInsertedFileNodeIds() ?? []);
					this.#completedPastes.push({
						fileIds,
						visibleIds: fileIds.filter(id => insertedIds.has(id)),
						undoneIds: [],
						undoneText: null
					});
				}
				return false;
			});
		};
		destroy() {
			this.#imagePaste.destroy();
			this.#hideDropOverlay();
			main_core.Event.unbind(this.#editorContainer, 'dragenter', this.#onDragEnter);
			main_core.Event.unbind(this.#editorContainer, 'dragleave', this.#onDragLeave);
			main_core.Event.unbind(window, 'drop', this.#onDragEnd);
			main_core.Event.unbind(window, 'dragend', this.#onDragEnd);
			main_core.Event.unbind(window, 'keydown', this.#onDragKeyDown, true);
			this.#unregisterPaste();
			main_core.Event.unbind(this.#editorContainer, 'keydown', this.#onKeyDown, true);
			main_core.Event.unbind(this.#editorContainer, 'beforeinput', this.#onBeforeInput, true);
			this.#pendingPastes = [];
			this.#completedPastes = [];
			main_core.Event.unbind(this.#attachButton, 'click', this.#onAttachClick);
			this.#menu?.destroy();
			this.#menu = null;
			this.#selection.destroy();
			this.#uploader.unsubscribe(ui_uploader_core.UploaderEvent.FILE_COMPLETE, this.#onUnconfirmedFileComplete);
			this.#proofTransport.destroy();
			this.#stateEvents.forEach(eventName => {
				this.#uploader.unsubscribe(eventName, this.#updateState);
			});
			this.#app.unmount();
			this.#controller.destroy();
			this.#toolbar.remove();
			this.#dropOverlay.remove();
			main_core.Dom.removeClass(this.#editorContainer, 'ui-field-rich-text__editor--drop-target');
			this.#container.remove();
			if (this.#editorContainer.parentElement) {
				main_core.Dom.removeClass(this.#editorContainer.parentElement, 'ui-field-rich-text-item--with-files');
			}
		}
	}

	class PendingPasteImagePlugin extends ui_textEditor.BasePlugin {
		static getName() {
			return 'DiskPendingPasteImage';
		}
		static getNodes() {
			return [PendingPasteImageNode];
		}
		exportBBCode() {
			return {
				'disk-pending-image': () => ({
					node: null
				})
			};
		}
	}

	exports.DiskUploadSurface = DiskUploadSurface;
	exports.PendingPasteImagePlugin = PendingPasteImagePlugin;

})(this.BX.UI.UserField = this.BX.UI.UserField || {}, BX, BX.Vue3, BX.UI.IconSet, window, BX.UI.System, BX.UI.Uploader, BX.UI.Uploader, BX.UI.Uploader, BX.UI.Notification, BX.UI.Lexical.Core, BX.UI.Lexical.Clipboard, BX.UI.Lexical.Html, BX.UI.Lexical.Link, BX.UI.TextEditor);
//# sourceMappingURL=rich-text-disk.bundle.js.map
