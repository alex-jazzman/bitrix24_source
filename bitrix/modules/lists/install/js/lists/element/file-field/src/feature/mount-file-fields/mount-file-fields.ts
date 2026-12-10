import { Loc, Type } from 'main.core';
import { mountTaskFileControl, type TaskFileControl } from 'bizproc.task.file-field';

/** The container the server draws for a file field of a process form (CFG-01). */
const CONTAINER_SELECTOR: string = '[data-role="lists-file-field"][data-field-key]';

/**
 * The file input of the dropzone. An internal class of `ui.uploader.tile-widget`, spelled the same way in
 * `bizproc.task.file-field`, which exports no way to reach it.
 */
const DROP_INPUT_SELECTOR: string = 'input.ui-tile-uploader-drop-input';

/**
 * The marker the server takes the values of a field by, drawn disabled until the control is mounted. Found by
 * its role: the names of the values start with the name of the marker.
 */
const MARKER_SELECTOR: string = 'input[data-role="lists-file-field-marker"]';

/** The value of every mounted field under a root, keyed by `data-field-key` of its container. */
export type FileFieldSnapshot = Record<string, string[]>;

export type FileFieldSubscriber = {
	/** The value of a field changed: an upload finished, or a tile was taken away. */
	onChange?: () => void,
	/** Whether any field under the root is uploading turned over. */
	onUploadingChange?: (uploading: boolean) => void,
};

type MountedField = {
	control: TaskFileControl,
	readonly: boolean,
	required: boolean,
};

/** What a field is, read off the configuration of its container (CFG-01). */
type FieldFlags = {
	readonly: boolean,
	required: boolean,
};

/** A subscriber as one call of subscribe() took it: a copy, so that each call is unsubscribed on its own. */
type Subscription = FileFieldSubscriber;

/** Every mounted container, by the container: what makes the mount idempotent. */
const mountedFields: WeakMap<HTMLElement, MountedField> = new WeakMap();

const groups: WeakMap<ParentNode, FileFieldGroup> = new WeakMap();

/** The busy state each subscription was last told, so that it hears of a turnover only. */
const toldUploading: WeakMap<Subscription, boolean> = new WeakMap();

/**
 * The subscriptions by the root they were made on. Walked when a control reports, which a WeakMap cannot
 * be; a root leaves the map with its last subscription or with the destroy of its group.
 */
const subscriptions: Map<ParentNode, Set<Subscription>> = new Map();

const containsNode = (root: ParentNode, node: Node): boolean => {
	return root instanceof Node && root.contains(node);
};

const isSameValue = (before: string[], after: string[]): boolean => {
	return before.length === after.length && before.every((fileId: string, index: number) => fileId === after[index]);
};

/**
 * The file fields of a process form under one root. Live: it reads the containers under its root at every
 * call, so a group taken before the mount, or before a container appeared, answers about what is mounted
 * by the time it is asked.
 */
export class FileFieldGroup
{
	readonly #root: ParentNode;

	constructor(root: ParentNode)
	{
		this.#root = root;
	}

	/** An upload of the person is still running in any field, so the form has no value to send yet. */
	isUploading(): boolean
	{
		return this.#getFields().some(([, field]: [HTMLElement, MountedField]) => field.control.isUploading());
	}

	/** Read off the controls and not off the DOM: the hidden inputs are written after the upload event. */
	getSnapshot(): FileFieldSnapshot
	{
		const snapshot: FileFieldSnapshot = {};

		this.#getFields().forEach(([node, field]: [HTMLElement, MountedField]) => {
			snapshot[node.dataset.fieldKey ?? ''] = field.control.getValue();
		});

		return snapshot;
	}

	/** A file added, removed or replaced in any field. A field missing on either side counts as empty. */
	isSnapshotChanged(before: FileFieldSnapshot): boolean
	{
		const current = this.getSnapshot();
		const keys = new Set([...Object.keys(before), ...Object.keys(current)]);

		return [...keys].some((key: string) => !isSameValue(before[key] ?? [], current[key] ?? []));
	}

	/** The dropzone input of the field, the one control a person fills it with. A read-only field has none. */
	getFocusTarget(key: string): HTMLElement | null
	{
		const entry = this.#getFields().find(([node]: [HTMLElement, MountedField]) => node.dataset.fieldKey === key);

		if (Type.isUndefined(entry) || entry[1].readonly)
		{
			return null;
		}

		return entry[0].querySelector<HTMLInputElement>(DROP_INPUT_SELECTOR);
	}

	/**
	 * The dropzone input of the first required field left without a file, the one a refusal naming no field
	 * points at. The input keeps no value of its own - the files are held by the control - so it cannot be
	 * weighed as an empty required control is. A read-only field has no dropzone and is passed by.
	 */
	getUnfilledRequiredTarget(): HTMLElement | null
	{
		const entry = this.#getFields().find(([, field]: [HTMLElement, MountedField]) => {
			return field.required && !field.readonly && field.control.getValue().length === 0;
		});

		return Type.isUndefined(entry) ? null : entry[0].querySelector<HTMLInputElement>(DROP_INPUT_SELECTOR);
	}

	subscribe(subscriber: FileFieldSubscriber): () => void
	{
		const subscription: Subscription = { ...subscriber };
		const rootSubscriptions = subscriptions.get(this.#root) ?? new Set();

		toldUploading.set(subscription, this.isUploading());
		rootSubscriptions.add(subscription);
		subscriptions.set(this.#root, rootSubscriptions);

		return (): void => {
			rootSubscriptions.delete(subscription);

			if (rootSubscriptions.size === 0 && subscriptions.get(this.#root) === rootSubscriptions)
			{
				subscriptions.delete(this.#root);
			}
		};
	}

	/**
	 * Takes every control under the root off its container, keeping the files on the server, and drops the
	 * subscriptions made on the root. The containers can be mounted again.
	 */
	destroy(): void
	{
		this.#getFields().forEach(([node, field]: [HTMLElement, MountedField]) => {
			mountedFields.delete(node);
			field.control.destroy();
			setMarkerEnabled(node, false);
		});

		subscriptions.delete(this.#root);
	}

	#getFields(): Array<[HTMLElement, MountedField]>
	{
		const fields: Array<[HTMLElement, MountedField]> = [];

		this.#root.querySelectorAll<HTMLElement>(CONTAINER_SELECTOR).forEach((node: HTMLElement) => {
			const field = mountedFields.get(node);

			if (!Type.isUndefined(field))
			{
				fields.push([node, field]);
			}
		});

		return fields;
	}
}

/** One group per root, so that a consumer and the mount speak of the same one. */
export const getFileFieldGroup = (root: ParentNode): FileFieldGroup => {
	const known = groups.get(root);

	if (!Type.isUndefined(known))
	{
		return known;
	}

	const group = new FileFieldGroup(root);

	groups.set(root, group);

	return group;
};

const notifyChange = (node: HTMLElement): void => {
	subscriptions.forEach((rootSubscriptions: Set<Subscription>, root: ParentNode) => {
		if (containsNode(root, node))
		{
			rootSubscriptions.forEach((subscription: Subscription) => subscription.onChange?.());
		}
	});
};

/** A control turned over; the group of each root it stands under may or may not have turned with it. */
const notifyUploadingChange = (node: HTMLElement): void => {
	subscriptions.forEach((rootSubscriptions: Set<Subscription>, root: ParentNode) => {
		if (!containsNode(root, node))
		{
			return;
		}

		const uploading = getFileFieldGroup(root).isUploading();

		rootSubscriptions.forEach((subscription: Subscription) => {
			if (toldUploading.get(subscription) === uploading)
			{
				return;
			}

			toldUploading.set(subscription, uploading);
			subscription.onUploadingChange?.(uploading);
		});
	});
};

const setMarkerEnabled = (node: HTMLElement, enabled: boolean): void => {
	const marker = node.querySelector<HTMLInputElement>(MARKER_SELECTOR);

	if (!Type.isNull(marker))
	{
		marker.disabled = !enabled;
	}
};

/**
 * Whether the container shows its files only and whether it is required, read off its configuration
 * (CFG-01). An unreadable one answers null: the control would refuse it as well.
 */
const readFlags = (node: HTMLElement): FieldFlags | null => {
	let parsed: unknown = null;

	try
	{
		parsed = JSON.parse(node.dataset.config ?? '');
	}
	catch
	{
		return null;
	}

	if (!Type.isPlainObject(parsed))
	{
		return null;
	}

	return { readonly: parsed.readonly === true, required: parsed.required === true };
};

const reportUnreadable = (node: HTMLElement): void => {
	console.error('lists.element.file-field: the container carries no readable configuration', node);
};

/**
 * The busy message holds the form back while an upload runs; a read-only field uploads nothing and has no
 * dropzone to carry it.
 */
const mountField = (node: HTMLElement): void => {
	const flags = readFlags(node);

	if (Type.isNull(flags))
	{
		reportUnreadable(node);

		return;
	}

	const { readonly, required } = flags;
	const busyValidityMessage = readonly ? null : Loc.getMessage('LISTS_ELEMENT_FILE_FIELD_UPLOADING');
	const control = mountTaskFileControl(node, {
		onChange: (): void => notifyChange(node),
		onUploadingChange: (): void => notifyUploadingChange(node),
		busyValidityMessage: busyValidityMessage ?? undefined,
	});

	if (Type.isNull(control))
	{
		reportUnreadable(node);

		return;
	}

	mountedFields.set(node, { control, readonly, required });
	// the control has written the values of the seeded files by now
	setMarkerEnabled(node, true);
};

/** Mounts every container under the root that is not mounted yet. Idempotent. */
export const mountFileFields = (root: ParentNode = document): FileFieldGroup => {
	root.querySelectorAll<HTMLElement>(CONTAINER_SELECTOR).forEach((node: HTMLElement) => {
		if (!mountedFields.has(node))
		{
			mountField(node);
		}
	});

	return getFileFieldGroup(root);
};
