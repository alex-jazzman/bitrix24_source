/* eslint-disable */
this.BX = this.BX || {};
this.BX.Lists = this.BX.Lists || {};
this.BX.Lists.Element = this.BX.Lists.Element || {};
(function (exports, main_core, bizproc_task_fileField) {
	'use strict';

	const CONTAINER_SELECTOR = '[data-role="lists-file-field"][data-field-key]';
	const DROP_INPUT_SELECTOR = 'input.ui-tile-uploader-drop-input';
	const MARKER_SELECTOR = 'input[data-role="lists-file-field-marker"]';
	const mountedFields = new WeakMap();
	const groups = new WeakMap();
	const toldUploading = new WeakMap();
	const subscriptions = new Map();
	const containsNode = (root, node) => {
		return root instanceof Node && root.contains(node);
	};
	const isSameValue = (before, after) => {
		return before.length === after.length && before.every((fileId, index) => fileId === after[index]);
	};
	class FileFieldGroup {
		#root;
		constructor(root) {
			this.#root = root;
		}
		isUploading() {
			return this.#getFields().some(([, field]) => field.control.isUploading());
		}
		getSnapshot() {
			const snapshot = {};
			this.#getFields().forEach(([node, field]) => {
				snapshot[node.dataset.fieldKey ?? ''] = field.control.getValue();
			});
			return snapshot;
		}
		isSnapshotChanged(before) {
			const current = this.getSnapshot();
			const keys = new Set([...Object.keys(before), ...Object.keys(current)]);
			return [...keys].some(key => !isSameValue(before[key] ?? [], current[key] ?? []));
		}
		getFocusTarget(key) {
			const entry = this.#getFields().find(([node]) => node.dataset.fieldKey === key);
			if (main_core.Type.isUndefined(entry) || entry[1].readonly) {
				return null;
			}
			return entry[0].querySelector(DROP_INPUT_SELECTOR);
		}
		getUnfilledRequiredTarget() {
			const entry = this.#getFields().find(([, field]) => {
				return field.required && !field.readonly && field.control.getValue().length === 0;
			});
			return main_core.Type.isUndefined(entry) ? null : entry[0].querySelector(DROP_INPUT_SELECTOR);
		}
		subscribe(subscriber) {
			const subscription = {
				...subscriber
			};
			const rootSubscriptions = subscriptions.get(this.#root) ?? new Set();
			toldUploading.set(subscription, this.isUploading());
			rootSubscriptions.add(subscription);
			subscriptions.set(this.#root, rootSubscriptions);
			return () => {
				rootSubscriptions.delete(subscription);
				if (rootSubscriptions.size === 0 && subscriptions.get(this.#root) === rootSubscriptions) {
					subscriptions.delete(this.#root);
				}
			};
		}
		destroy() {
			this.#getFields().forEach(([node, field]) => {
				mountedFields.delete(node);
				field.control.destroy();
				setMarkerEnabled(node, false);
			});
			subscriptions.delete(this.#root);
		}
		#getFields() {
			const fields = [];
			this.#root.querySelectorAll(CONTAINER_SELECTOR).forEach(node => {
				const field = mountedFields.get(node);
				if (!main_core.Type.isUndefined(field)) {
					fields.push([node, field]);
				}
			});
			return fields;
		}
	}
	const getFileFieldGroup = root => {
		const known = groups.get(root);
		if (!main_core.Type.isUndefined(known)) {
			return known;
		}
		const group = new FileFieldGroup(root);
		groups.set(root, group);
		return group;
	};
	const notifyChange = node => {
		subscriptions.forEach((rootSubscriptions, root) => {
			if (containsNode(root, node)) {
				rootSubscriptions.forEach(subscription => subscription.onChange?.());
			}
		});
	};
	const notifyUploadingChange = node => {
		subscriptions.forEach((rootSubscriptions, root) => {
			if (!containsNode(root, node)) {
				return;
			}
			const uploading = getFileFieldGroup(root).isUploading();
			rootSubscriptions.forEach(subscription => {
				if (toldUploading.get(subscription) === uploading) {
					return;
				}
				toldUploading.set(subscription, uploading);
				subscription.onUploadingChange?.(uploading);
			});
		});
	};
	const setMarkerEnabled = (node, enabled) => {
		const marker = node.querySelector(MARKER_SELECTOR);
		if (!main_core.Type.isNull(marker)) {
			marker.disabled = !enabled;
		}
	};
	const readFlags = node => {
		let parsed = null;
		try {
			parsed = JSON.parse(node.dataset.config ?? '');
		} catch {
			return null;
		}
		if (!main_core.Type.isPlainObject(parsed)) {
			return null;
		}
		return {
			readonly: parsed.readonly === true,
			required: parsed.required === true
		};
	};
	const reportUnreadable = node => {
		console.error('lists.element.file-field: the container carries no readable configuration', node);
	};
	const mountField = node => {
		const flags = readFlags(node);
		if (main_core.Type.isNull(flags)) {
			reportUnreadable(node);
			return;
		}
		const {
			readonly,
			required
		} = flags;
		const busyValidityMessage = readonly ? null : main_core.Loc.getMessage('LISTS_ELEMENT_FILE_FIELD_UPLOADING');
		const control = bizproc_task_fileField.mountTaskFileControl(node, {
			onChange: () => notifyChange(node),
			onUploadingChange: () => notifyUploadingChange(node),
			busyValidityMessage: busyValidityMessage ?? undefined
		});
		if (main_core.Type.isNull(control)) {
			reportUnreadable(node);
			return;
		}
		mountedFields.set(node, {
			control,
			readonly,
			required
		});
		setMarkerEnabled(node, true);
	};
	const mountFileFields = (root = document) => {
		root.querySelectorAll(CONTAINER_SELECTOR).forEach(node => {
			if (!mountedFields.has(node)) {
				mountField(node);
			}
		});
		return getFileFieldGroup(root);
	};

	main_core.Event.ready(() => {
		mountFileFields(document);
	});

	exports.getFileFieldGroup = getFileFieldGroup;
	exports.mountFileFields = mountFileFields;

})(this.BX.Lists.Element.FileField = this.BX.Lists.Element.FileField || {}, BX, BX.Bizproc.Task);
//# sourceMappingURL=file-field.bundle.js.map
