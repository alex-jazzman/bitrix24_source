import { Dom, Event, Reflection, Runtime, Type } from 'main.core';
import { type DiskUploadSurface } from '../../rich-text-disk/src/disk-upload-surface';
import { type PendingPasteImagePlugin } from '../../rich-text-disk/src/pending-paste-image-plugin';
import { UploadStateCoordinator, type UploadStateToken } from './disk-upload-state';
import { normalizeDiskFileInfo } from './disk-file-info';

const INPUT_SELECTOR = '.ui-field-rich-text__input';
const CONTAINER_SELECTOR = '.ui-field-rich-text__editor';
const ITEM_SELECTOR = '.ui-field-rich-text-item';
const USER_TYPE_ID = 'rich_text';
const READY_FLAG = 'richTextReady';
const EDITOR_MIN_HEIGHT = 100;
const SYNC_DELAY = 500;

type CopilotConfig = {
	copilotOptions: Record<string, unknown>,
	triggerBySpace?: boolean,
};

type EditorConfig = {
	toolbar: string[],
	copilot: CopilotConfig | null,
	placeholder: string,
	inputName: string,
	protectDiskValue?: boolean,
	file?: unknown,
};

type EditorOptions = {
	toolbar: string[],
	placeholder: string,
	ariaLabel: string,
	minHeight: number,
	newLineMode: 'paragraph',
	copilot?: CopilotConfig,
	extraPlugins: unknown[],
	file?: { mode: 'disk', files: Record<string, unknown>[] },
};

type EditorInstance = {
	renderTo: (container: HTMLElement) => void,
	setText: (text: string) => void,
	getText: () => string,
	subscribe: (event: string, handler: () => void) => void,
	destroy?: () => void,
};

type CloneHandlerInstance = { getClone: (node: HTMLElement) => HTMLElement };
type CloneHandlerConstructor = new () => CloneHandlerInstance;
type PrototypeSource = { prototype: object };

type UfFactory = { setTypeHandler: (type: string, handler: CloneHandlerConstructor) => void };
type UfNamespace = { Factory?: UfFactory, BaseType?: PrototypeSource };
type CrmEntityEditor = {
	getControlById: (id: string) => { markAsChanged: () => void } | null,
};
type CrmEntityEditorClass = { getDefault: () => CrmEntityEditor | null };

type TextEditorExports = {
	RichText: new (options: EditorOptions) => EditorInstance,
	Plugins?: { File?: {
		FilePlugin?: unknown,
		ADD_FILE_COMMAND?: unknown,
		INSERT_FILE_COMMAND?: unknown,
		GET_INSERTED_FILES_COMMAND?: unknown,
		REMOVE_FILE_COMMAND?: unknown,
	} },
};
type DiskEditorExports = {
	DiskUploadSurface: typeof DiskUploadSurface,
	PendingPasteImagePlugin: typeof PendingPasteImagePlugin,
};

type DiskFileConfig = {
	version: 1,
	mode: 'upload' | 'maintenance',
	fieldIdentity: {
		ufId: number,
		fieldName: string,
		valueIndex: number,
	},
	presentation: { files: Record<string, unknown>[] },
	maxFileCount: 50,
	uploader?: { controller: string, controllerOptions: { signedScope: string } },
	selection?: { action: string, signedScope: string },
	proofFields?: { scope: string, proofs: string },
};

const initialized: WeakSet<HTMLTextAreaElement> = new WeakSet();
const controls: WeakMap<HTMLTextAreaElement, RichTextControl> = new WeakMap();
const observedWraps: WeakSet<HTMLElement> = new WeakSet();
let nextControlId = 0;
let observingRemovals = false;

export class RichTextControl
{
	static #libraryPromise: Promise<TextEditorExports> | null = null;

	static loadLibrary(): Promise<TextEditorExports>
	{
		RichTextControl.#libraryPromise ??= Runtime.loadExtension('ui.text-editor')
			.then((exports: unknown): TextEditorExports => exports as TextEditorExports);

		return RichTextControl.#libraryPromise;
	}

	static createEditor: (options: EditorOptions) => Promise<EditorInstance> = async (
		options: EditorOptions,
	): Promise<EditorInstance> => {
		const { RichText } = await RichTextControl.loadLibrary();

		return new RichText(options);
	};

	static async createDiskUploadSurface(
		options: ConstructorParameters<typeof DiskUploadSurface>[0],
	): Promise<DiskUploadSurface>
	{
		const extension = await RichTextControl.loadDiskLibrary();

		return new extension.DiskUploadSurface(options);
	}

	static async loadDiskLibrary(): Promise<DiskEditorExports>
	{
		return await Runtime.loadExtension('ui.userfield.rich-text-disk') as unknown as DiskEditorExports;
	}

	#textarea: HTMLTextAreaElement;
	#container: HTMLElement | null;
	#editor: EditorInstance | null = null;
	#uploadSurface: DiskUploadSurface | null = null;
	#uploadState: UploadStateToken | null = null;
	#form: HTMLFormElement | null = null;
	#hasDiskFileConfig = false;
	#destroyed = false;

	constructor(textarea: HTMLTextAreaElement)
	{
		this.#textarea = textarea;
		this.#container = textarea.parentElement
			? textarea.parentElement.querySelector(CONTAINER_SELECTOR) as HTMLElement | null
			: null;
	}

	async init(): Promise<boolean>
	{
		if (this.#destroyed)
		{
			return false;
		}

		const config = this.#readConfig();
		if (config === null || !Type.isElementNode(this.#container))
		{
			if (this.#hasSavedDiskReference())
			{
				this.#protectValue();
			}

			return false;
		}

		const fileConfig = this.#getDiskFileConfig(config);
		this.#hasDiskFileConfig = fileConfig !== null;
		if (
			fileConfig === null
			&& (config.protectDiskValue === true || config.file !== undefined)
			&& this.#hasSavedDiskReference()
		)
		{
			this.#protectValue();

			return false;
		}

		// EDIT_FORM_LABEL of the field: its own name, and the only one reaching the editor here
		const label: string = Type.isStringFilled(config.placeholder) ? config.placeholder : '';
		const options: EditorOptions = {
			toolbar: Type.isArray(config.toolbar) ? config.toolbar : [],
			placeholder: '',
			ariaLabel: label,
			minHeight: EDITOR_MIN_HEIGHT,
			newLineMode: 'paragraph',
			extraPlugins: ['BlockToolbar'],
		};

		if (Type.isPlainObject(config.copilot))
		{
			options.copilot = config.copilot;
		}

		if (fileConfig !== null)
		{
			Dom.style(this.#textarea, 'display', 'none');
		}

		const fileCommands = fileConfig === null
			? null
			: (await RichTextControl.loadLibrary()).Plugins?.File;
		if (fileConfig !== null)
		{
			const filePlugin = fileCommands?.FilePlugin;
			if (!filePlugin)
			{
				this.#protectValue();

				return false;
			}

			options.extraPlugins.push(filePlugin);
			options.file = {
				mode: 'disk',
				files: fileConfig.presentation.files.map((file): Record<string, unknown> => normalizeDiskFileInfo(file)),
			};
		}

		if (fileConfig?.mode === 'upload' && !await this.#preparePastePlugin(options))
		{
			this.#protectValue();

			return false;
		}

		const editor = await RichTextControl.createEditor(options);
		if (this.#destroyed || !this.#textarea.isConnected)
		{
			editor.destroy?.();

			return false;
		}

		this.#editor = editor;
		Dom.clean(this.#container);
		editor.renderTo(this.#container);

		if (Type.isStringFilled(this.#textarea.value))
		{
			editor.setText(this.#textarea.value);
		}

		Dom.style(this.#textarea, 'display', 'none');
		this.#textarea.dataset[READY_FLAG] = 'true';

		this.#bindSync(editor);
		if (fileConfig?.mode === 'upload' && !await this.#mountUpload(fileConfig, fileCommands, editor))
		{
			this.#protectValue();

			return false;
		}

		return true;
	}

	async #preparePastePlugin(options: EditorOptions): Promise<boolean>
	{
		try
		{
			const { PendingPasteImagePlugin: plugin } = await RichTextControl.loadDiskLibrary();
			options.extraPlugins.push(plugin);

			return true;
		}
		catch
		{
			return false;
		}
	}

	async #mountUpload(
		fileConfig: DiskFileConfig,
		fileCommands: NonNullable<TextEditorExports['Plugins']>['File'] | null | undefined,
		editor: EditorInstance,
	): Promise<boolean>
	{
		if (
			!fileConfig.uploader
			|| !fileConfig.selection
			|| !fileConfig.proofFields
			|| !fileCommands?.ADD_FILE_COMMAND
			|| !fileCommands.INSERT_FILE_COMMAND
			|| !fileCommands.GET_INSERTED_FILES_COMMAND
			|| !fileCommands.REMOVE_FILE_COMMAND
		)
		{
			return false;
		}

		const stateToken = UploadStateCoordinator.register(this.#form, String(++nextControlId), this.#sync);
		this.#uploadState = stateToken;
		try
		{
			this.#uploadSurface = await RichTextControl.createDiskUploadSurface({
				editor: editor as ConstructorParameters<typeof DiskUploadSurface>[0]['editor'],
				container: this.#container as HTMLElement,
				label: this.#textarea.dataset.fileButtonLabel || '',
				dropLabel: this.#textarea.dataset.fileDropLabel || '',
				selectionErrorLabel: this.#textarea.dataset.diskErrorLabel || '',
				uploader: fileConfig.uploader,
				selection: fileConfig.selection,
				proofFields: fileConfig.proofFields,
				fieldIdentity: fileConfig.fieldIdentity,
				savedFiles: fileConfig.presentation.files,
				maxFileCount: fileConfig.maxFileCount,
				commands: fileCommands as ConstructorParameters<typeof DiskUploadSurface>[0]['commands'],
				stateToken,
				onFileNodesChanged: this.#sync,
			});
			if (this.#destroyed || !this.#textarea.isConnected)
			{
				this.#uploadSurface.destroy();
				this.#uploadSurface = null;

				return false;
			}
		}
		catch (error)
		{
			stateToken.destroy();
			if (this.#uploadState === stateToken)
			{
				this.#uploadState = null;
			}
			throw error;
		}

		return true;
	}

	destroy(): void
	{
		if (this.#destroyed)
		{
			return;
		}

		this.#destroyed = true;
		this.#uploadSurface?.destroy();
		this.#uploadSurface = null;
		this.#uploadState?.destroy();
		this.#uploadState = null;
		if (this.#form)
		{
			Event.unbind(this.#form, 'submit', this.#sync);
			this.#form = null;
		}
		this.#editor?.destroy?.();
		this.#editor = null;
	}

	#getDiskFileConfig(config: EditorConfig): DiskFileConfig | null
	{
		const file = config.file;
		if (!Type.isPlainObject(file) || file.version !== 1)
		{
			return null;
		}

		if (file.mode !== 'upload' && file.mode !== 'maintenance')
		{
			return null;
		}

		const identity = file.fieldIdentity;
		const presentation = file.presentation;
		const proofFields = file.proofFields;
		const inputFieldName = this.#textarea.name.endsWith('[]')
			? this.#textarea.name.slice(0, -2)
			: this.#textarea.name
		;
		if (
			!Type.isPlainObject(identity)
			|| !Type.isNumber(identity.ufId)
			|| !Number.isInteger(identity.ufId) || identity.ufId < 1
			|| !Type.isNumber(identity.valueIndex)
			|| !Number.isInteger(identity.valueIndex) || identity.valueIndex < 0
			|| identity.fieldName !== inputFieldName
			|| !Type.isPlainObject(presentation)
			|| !Type.isArray(presentation.files)
			|| (file.mode === 'upload' && (
				!Type.isPlainObject(proofFields)
				|| !Type.isStringFilled(proofFields.scope)
				|| !Type.isStringFilled(proofFields.proofs)
			))
			|| file.maxFileCount !== 50
		)
		{
			return null;
		}

		return file as DiskFileConfig;
	}

	#hasSavedDiskReference(): boolean
	{
		return /\[disk\s+(?:file\s+)?[^\]]*\bid\s*=/i.test(this.#textarea.value);
	}

	#protectValue(): void
	{
		this.#textarea.disabled = true;
		delete this.#textarea.dataset[READY_FLAG];
	}

	#readConfig(): EditorConfig | null
	{
		const raw = this.#textarea.dataset.config;
		if (!Type.isStringFilled(raw))
		{
			return null;
		}

		try
		{
			const parsed = JSON.parse(raw);

			return Type.isPlainObject(parsed) ? parsed as EditorConfig : null;
		}
		catch
		{
			return null;
		}
	}

	#bindSync(editor: EditorInstance): void
	{
		editor.subscribe('onChange', this.#syncDebounced);

		const form = this.#textarea.closest('form');
		if (Type.isElementNode(form))
		{
			// the last chance to sync, so it is never delayed
			Event.bind(form, 'submit', this.#sync);
			this.#form = form as HTMLFormElement;
		}
	}

	#sync = (): void => {
		if (!this.#destroyed && this.#editor)
		{
			const value = this.#editor.getText();
			const changed = value !== this.#textarea.value;
			this.#textarea.value = value;
			this.#uploadSurface?.syncProofs();
			this.#textarea.dispatchEvent(new window.Event('change', { bubbles: true, cancelable: true }));
			if (changed && this.#hasDiskFileConfig)
			{
				const fieldName = this.#textarea.name.endsWith('[]')
					? this.#textarea.name.slice(0, -2)
					: this.#textarea.name
				;
				const crmEditorClass = Reflection.getClass('BX.Crm.EntityEditor') as unknown as CrmEntityEditorClass | null;
				crmEditorClass?.getDefault()?.getControlById(fieldName)?.markAsChanged();
			}
		}
	};

	// reading the value out of the editor exports the whole document to BBCode: on a document
	// with a large code block that is thousands of nodes walked and as many BBCode nodes built,
	// far too much to repeat on every keystroke
	#syncDebounced: () => void = Runtime.debounce(this.#sync, SYNC_DELAY) as () => void;

	static boot(): void
	{
		RichTextControl.#registerCloneHandler();
		RichTextControl.#initExisting(document);
	}

	static initWrap(wrap: HTMLElement): Promise<void>
	{
		if (!Type.isElementNode(wrap))
		{
			return Promise.resolve();
		}

		RichTextControl.#registerCloneHandler();
		RichTextControl.#observeWrap(wrap);

		return RichTextControl.#initExisting(wrap);
	}

	static initField(textarea: HTMLTextAreaElement): Promise<boolean>
	{
		if (initialized.has(textarea))
		{
			return Promise.resolve(false);
		}

		initialized.add(textarea);

		try
		{
			const control = new RichTextControl(textarea);
			controls.set(textarea, control);

			return control.init().catch((): boolean => {
				if (control.#readConfig()?.file !== undefined)
				{
					control.#protectValue();
				}

				return false;
			});
		}
		catch
		{
			return Promise.resolve(false);
		}
	}

	static #initExisting(root: Document | HTMLElement): Promise<void>
	{
		const jobs: Promise<boolean>[] = [];
		root.querySelectorAll(INPUT_SELECTOR).forEach((input: Element): void => {
			if (input instanceof HTMLTextAreaElement)
			{
				jobs.push(RichTextControl.initField(input));
			}
		});

		return Promise.all(jobs).then((): void => {});
	}

	static #observeWrap(wrap: HTMLElement): void
	{
		if (observedWraps.has(wrap))
		{
			return;
		}

		observedWraps.add(wrap);
		RichTextControl.#observeRemovals();

		const observer = new MutationObserver((mutations: MutationRecord[]): void => {
			mutations.forEach((mutation: MutationRecord): void => {
				mutation.addedNodes.forEach((node: Node): void => {
					if (!Type.isElementNode(node))
					{
						return;
					}

					if (node instanceof HTMLTextAreaElement && node.matches(INPUT_SELECTOR))
					{
						RichTextControl.initField(node);
					}

					node.querySelectorAll(INPUT_SELECTOR).forEach((input: Element): void => {
						if (input instanceof HTMLTextAreaElement)
						{
							RichTextControl.initField(input);
						}
					});
				});
			});
		});

		observer.observe(wrap, { childList: true, subtree: true });
	}

	static #observeRemovals(): void
	{
		if (observingRemovals)
		{
			return;
		}

		observingRemovals = true;
		const observer = new MutationObserver((mutations: MutationRecord[]): void => {
			mutations.forEach((mutation: MutationRecord): void => {
				mutation.removedNodes.forEach((node: Node): void => {
					if (!Type.isElementNode(node) || node.isConnected)
					{
						return;
					}

					const removed = node instanceof HTMLTextAreaElement && node.matches(INPUT_SELECTOR)
						? [node]
						: [...node.querySelectorAll(INPUT_SELECTOR)];
					removed.forEach((input: Element): void => {
						if (input instanceof HTMLTextAreaElement)
						{
							controls.get(input)?.destroy();
							controls.delete(input);
							initialized.delete(input);
						}
					});
				});
			});
		});
		observer.observe(document.documentElement, { childList: true, subtree: true });
	}

	static #registerCloneHandler(): void
	{
		const namespace = Reflection.getClass('BX.Main.UF') as UfNamespace | null;
		const factory = namespace ? namespace.Factory : null;
		const baseType = namespace ? namespace.BaseType : null;
		if (!factory || !Type.isFunction(factory.setTypeHandler) || !Type.isFunction(baseType))
		{
			return;
		}

		factory.setTypeHandler(USER_TYPE_ID, RichTextControl.#createCloneHandler(baseType));
	}

	static #createCloneHandler(baseType: PrototypeSource): CloneHandlerConstructor
	{
		const CloneHandler = function(): void {};
		CloneHandler.prototype = Object.create(baseType.prototype);
		CloneHandler.prototype.constructor = CloneHandler;
		CloneHandler.prototype.getClone = function(node: HTMLElement): HTMLElement {
			const item = Type.isElementNode(node) ? node.closest(ITEM_SELECTOR) : null;
			const source = (item || node) as HTMLElement;
			const clone = source.cloneNode(true) as HTMLElement;
			const nextValueIndex = RichTextControl.#nextValueIndex(source);

			const textarea = clone.querySelector(INPUT_SELECTOR);
			if (textarea instanceof HTMLTextAreaElement)
			{
				textarea.value = '';
				Dom.style(textarea, 'display', null);
				delete textarea.dataset[READY_FLAG];
				try
				{
					const config = JSON.parse(textarea.dataset.config || '{}') as EditorConfig;
					if (Type.isPlainObject(config.file) && Type.isPlainObject(config.file.fieldIdentity))
					{
						const file = config.file as DiskFileConfig;
						file.fieldIdentity.valueIndex = nextValueIndex;
						file.presentation = { files: [] };
						textarea.dataset.config = JSON.stringify(config);
					}
				}
				catch
				{
					delete textarea.dataset.config;
				}
			}

			const container = clone.querySelector(CONTAINER_SELECTOR);
			if (Type.isElementNode(container))
			{
				Dom.clean(container);
			}
			clone.querySelector('.ui-field-rich-text__files')?.remove();
			Dom.removeClass(clone, 'ui-field-rich-text-item--with-files');

			return clone;
		};

		return CloneHandler as unknown as CloneHandlerConstructor;
	}

	static #nextValueIndex(source: HTMLElement): number
	{
		let nextIndex = 1;
		for (const input of source.parentElement?.querySelectorAll(INPUT_SELECTOR) ?? [])
		{
			if (!(input instanceof HTMLTextAreaElement))
			{
				continue;
			}

			try
			{
				const config = JSON.parse(input.dataset.config || '{}') as EditorConfig;
				const identity = Type.isPlainObject(config.file) ? config.file.fieldIdentity : null;
				if (Type.isPlainObject(identity) && Type.isNumber(identity.valueIndex)
					&& Number.isInteger(identity.valueIndex))
				{
					nextIndex = Math.max(nextIndex, identity.valueIndex + 1);
				}
			}
			catch
			{
				continue;
			}
		}

		return nextIndex;
	}
}
