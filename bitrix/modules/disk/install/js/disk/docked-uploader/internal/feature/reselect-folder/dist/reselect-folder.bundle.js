/* eslint-disable */
this.BX = this.BX || {};
this.BX.Disk = this.BX.Disk || {};
this.BX.Disk.DockedUploaderInternal = this.BX.Disk.DockedUploaderInternal || {};
(function (exports, main_core, ui_notification, disk_dockedUploader_internal_const_status, disk_dockedUploader_internal_lib_directoryWalk, disk_dockedUploader_internal_model, disk_dockedUploader_internal_feature_uploadTransport, disk_dockedUploader_internal_feature_ownership, disk_dockedUploader_internal_feature_fileHandleResume, disk_dockedUploader_internal_feature_a11yAnnouncer) {
	'use strict';

	function createLeafQueue() {
		const leaves = [];
		let head = 0;
		return {
			add: leaf => {
				leaves.push(leaf);
			},
			firstFree: () => {
				while (leaves[head]?.taken === true) {
					head += 1;
				}
				return leaves[head] ?? null;
			}
		};
	}
	function pathWithin(store, leaf, folderItemId) {
		const segments = [leaf.name];
		let parentId = leaf.parentItemId;
		while (parentId !== null && parentId !== folderItemId) {
			const parent = store.getItem(parentId);
			if (parent === undefined) {
				break;
			}
			segments.unshift(parent.name);
			parentId = parent.parentItemId;
		}
		return segments.join('/');
	}
	function pathBelowRoot(relativePath) {
		const separator = relativePath.indexOf('/');
		return separator === -1 ? relativePath : relativePath.slice(separator + 1);
	}
	function baseName(path) {
		const segments = path.split('/');
		return segments[segments.length - 1] ?? path;
	}
	function pickedRootName(files) {
		const first = files[0];
		return first === undefined ? '' : first.relativePath.split('/')[0] ?? '';
	}
	function addToIndex(index, key, leaf) {
		const group = index.get(key) ?? {
			bySize: new Map(),
			anySize: createLeafQueue()
		};
		index.set(key, group);
		group.anySize.add(leaf);
		if (leaf.item.size !== null) {
			const sized = group.bySize.get(leaf.item.size) ?? createLeafQueue();
			sized.add(leaf);
			group.bySize.set(leaf.item.size, sized);
		}
	}
	function takeFromGroup(group, size) {
		if (group === undefined) {
			return null;
		}
		return group.bySize.get(size)?.firstFree() ?? group.anySize.firstFree();
	}
	function byRelativePath(one, other) {
		if (one.relativePath === other.relativePath) {
			return 0;
		}
		return one.relativePath < other.relativePath ? -1 : 1;
	}
	function isStrandedTransfer(item) {
		return item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Uploading && item.localFile === null;
	}
	function needsBytes(item) {
		if (item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.InterruptedNeedsFile || isStrandedTransfer(item)) {
			return true;
		}
		return item.displayStatus === disk_dockedUploader_internal_const_status.DisplayStatus.Queued && item.localFile === null;
	}
	function collectPendingLeaves(store, folderItemId) {
		return disk_dockedUploader_internal_model.collectFileDescendants(store.childrenByParent, store.items, folderItemId).filter(needsBytes).map(item => ({
			item,
			path: pathWithin(store, item, folderItemId),
			taken: false
		}));
	}
	function indexLeaves(leaves) {
		const index = {
			byPath: new Map(),
			byName: new Map()
		};
		leaves.forEach(leaf => {
			addToIndex(index.byPath, leaf.path, leaf);
			addToIndex(index.byName, baseName(leaf.path), leaf);
		});
		return index;
	}
	function takeLeaf(index, relativePath, file) {
		const path = pathBelowRoot(relativePath);
		const leaf = takeFromGroup(index.byPath.get(path), file.size) ?? takeFromGroup(index.byName.get(baseName(path)), file.size);
		if (leaf === null) {
			return null;
		}
		leaf.taken = true;
		return leaf;
	}
	function pickMessageId(rootName, folderName, bound, waiting) {
		if (waiting > 0) {
			return bound === 0 ? 'DISK_DOCKED_UPLOADER_RESELECT_FOLDER_NO_MATCH' : 'DISK_DOCKED_UPLOADER_RESELECT_FOLDER_MISMATCH';
		}
		return rootName === folderName ? null : 'DISK_DOCKED_UPLOADER_RESELECT_FOLDER_MISMATCH';
	}
	class ReselectFolderManager {
		execute(item) {
			if (disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.isDirectorySupported()) {
				void this.#pickWithFileSystemAccess(item);
				return;
			}
			this.#openInput(item);
		}
		async #pickWithFileSystemAccess(item) {
			const handle = await disk_dockedUploader_internal_feature_fileHandleResume.FileHandleResume.openDirectoryPicker();
			if (handle === null) {
				return;
			}
			let walked;
			try {
				walked = await disk_dockedUploader_internal_lib_directoryWalk.walkDirectoryHandle(handle);
			} catch {
				const text = main_core.Loc.getMessage('DISK_DOCKED_UPLOADER_RESELECT_FOLDER_READ_FAILED') ?? '';
				ui_notification.Center.notify({
					content: text
				});
				disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.announce(text, true);
				return;
			}
			this.#bindAndStart(item, handle.name, walked.files);
		}
		#openInput(item) {
			const input = main_core.Tag.render`<input type="file" webkitdirectory style="display: none;"/>`;
			const onChange = () => {
				const files = [...(input.files ?? [])].map(file => ({
					file,
					relativePath: (file.webkitRelativePath ?? file.name).normalize('NFC')
				}));
				this.#bindAndStart(item, pickedRootName(files), files);
				main_core.Event.unbind(input, 'change', onChange);
				main_core.Dom.remove(input);
			};
			main_core.Event.bind(input, 'change', onChange);
			main_core.Dom.append(input, document.body);
			input.click();
		}
		#bindAndStart(item, rootName, files) {
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const leaves = collectPendingLeaves(store, item.itemId);
			const index = indexLeaves(leaves);
			const stranded = leaves.filter(leaf => isStrandedTransfer(leaf.item));
			const boundIds = [];
			[...files].sort(byRelativePath).forEach(walked => {
				const leaf = takeLeaf(index, walked.relativePath, walked.file);
				if (leaf === null) {
					return;
				}
				store.setItemFile(leaf.item.itemId, walked.file);
				boundIds.push(leaf.item.itemId);
			});
			const waiting = leaves.filter(leaf => !leaf.taken).length;
			const messageId = pickMessageId(rootName.normalize('NFC'), item.name, boundIds.length, waiting);
			if (messageId !== null) {
				const text = main_core.Loc.getMessage(messageId) ?? '';
				ui_notification.Center.notify({
					content: text
				});
				disk_dockedUploader_internal_feature_a11yAnnouncer.A11yAnnouncer.announce(text, true);
			}
			void this.#start(boundIds, stranded.filter(leaf => leaf.taken).map(leaf => leaf.item));
		}
		async #start(boundIds, stranded) {
			if (stranded.length > 0) {
				await disk_dockedUploader_internal_feature_ownership.Ownership.handBack(stranded);
			}
			const store = disk_dockedUploader_internal_model.useQueueStore();
			const bound = boundIds.map(itemId => store.getItem(itemId)).filter(leaf => leaf !== undefined);
			if (bound.length > 0) {
				disk_dockedUploader_internal_feature_uploadTransport.UploadTransport.upload(bound);
			}
		}
	}
	const ReselectFolder = new ReselectFolderManager();

	exports.ReselectFolder = ReselectFolder;

})(this.BX.Disk.DockedUploaderInternal.Feature = this.BX.Disk.DockedUploaderInternal.Feature || {}, BX, BX.UI.Notification, BX.Disk.DockedUploaderInternal.Const, BX.Disk.DockedUploaderInternal.Lib, BX.Disk.DockedUploaderInternal, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature, BX.Disk.DockedUploaderInternal.Feature);
//# sourceMappingURL=reselect-folder.bundle.js.map
