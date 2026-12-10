/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports) {
	'use strict';

	function normalizeName(name) {
		return name.normalize('NFC');
	}
	function readBatch(reader) {
		return new Promise((resolve, reject) => {
			reader.readEntries(resolve, reject);
		});
	}
	async function readAllEntries(reader) {
		const all = [];
		let batch = await readBatch(reader);
		while (batch.length > 0) {
			all.push(...batch);
			batch = await readBatch(reader);
		}
		return all;
	}
	const NO_FILE_LIMIT = Number.POSITIVE_INFINITY;
	const COUNTS_EVERY_FILE = () => true;
	function isOverLimit(budget) {
		return budget.counted > budget.fileLimit;
	}
	function keepFile(walked, budget, file, relativePath) {
		walked.files.push({
			file,
			relativePath
		});
		if (budget.countsTowardLimit(file.name)) {
			budget.counted += 1;
		}
	}
	function entryToFile(entry) {
		return new Promise((resolve, reject) => {
			entry.file(resolve, reject);
		});
	}
	async function walkDirectory(dirEntry, basePath, walked, budget) {
		walked.directories.push(basePath);
		const entries = await readAllEntries(dirEntry.createReader());
		for (const entry of entries) {
			if (isOverLimit(budget)) {
				return;
			}
			const path = `${basePath}/${normalizeName(entry.name)}`;
			if (entry.isFile) {
				keepFile(walked, budget, await entryToFile(entry), path);
			} else if (entry.isDirectory) {
				await walkDirectory(entry, path, walked, budget);
			}
		}
	}
	async function walkFolder(rootEntry, fileLimit = NO_FILE_LIMIT, countsTowardLimit = COUNTS_EVERY_FILE) {
		const walked = {
			files: [],
			directories: []
		};
		const budget = {
			fileLimit,
			counted: 0,
			countsTowardLimit
		};
		await walkDirectory(rootEntry, normalizeName(rootEntry.name), walked, budget);
		return walked;
	}
	async function walkHandle(dirHandle, basePath, walked, budget) {
		walked.directories.push(basePath);
		for await (const handle of dirHandle.values()) {
			if (isOverLimit(budget)) {
				return;
			}
			const path = `${basePath}/${normalizeName(handle.name)}`;
			if (handle.kind === 'file') {
				keepFile(walked, budget, await handle.getFile(), path);
			} else if (handle.kind === 'directory') {
				await walkHandle(handle, path, walked, budget);
			}
		}
	}
	async function walkDirectoryHandle(rootHandle, fileLimit = NO_FILE_LIMIT, countsTowardLimit = COUNTS_EVERY_FILE) {
		const walked = {
			files: [],
			directories: []
		};
		const budget = {
			fileLimit,
			counted: 0,
			countsTowardLimit
		};
		await walkHandle(rootHandle, normalizeName(rootHandle.name), walked, budget);
		return walked;
	}

	function captureDrop(dataTransfer) {
		const items = dataTransfer.items ? [...dataTransfer.items] : [];
		const entries = [];
		items.forEach(item => {
			if (item.kind !== 'file' || item.webkitGetAsEntry === undefined) {
				return;
			}
			const entry = item.webkitGetAsEntry();
			if (entry !== null) {
				entries.push(entry);
			}
		});
		return {
			entries,
			files: dataTransfer.files ? [...dataTransfer.files] : []
		};
	}
	function captureFileList(fileList) {
		return [...fileList];
	}

	exports.captureDrop = captureDrop;
	exports.captureFileList = captureFileList;
	exports.walkDirectoryHandle = walkDirectoryHandle;
	exports.walkFolder = walkFolder;

})(this.BX.Disk.DockedUploaderInternal.Lib = this.BX.Disk.DockedUploaderInternal.Lib || {});
//# sourceMappingURL=directory-walk.bundle.js.map
