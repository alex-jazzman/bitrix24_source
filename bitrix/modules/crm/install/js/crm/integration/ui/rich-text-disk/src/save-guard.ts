import { Loc, Type } from 'main.core';
import { type BaseEvent, EventEmitter } from 'main.core.events';
import { Center } from 'ui.notification';

type EntityEditor = {
	getFormElement?: () => HTMLFormElement | null,
	getSchemeElementByName?: (name: string) => {
		getDataParam: (name: string, fallback: unknown) => unknown,
		setDataParam: (name: string, value: unknown) => void,
	} | null,
	release?: (...args: any[]) => any,
};
type EditorMethod = (this: EntityEditor, ...args: any[]) => any;
type EditorPrototype = EntityEditor & Record<string, EditorMethod>;
type Registration = {
	form: HTMLFormElement | null,
	editor: EntityEditor | null,
};
type RegisterOptions = {
	controlId: string,
	form: HTMLFormElement | null,
	editor?: EntityEditor | null,
};
export type SaveGuardOptions = {
	blockingEvent: string,
	autoRegisterForms?: boolean,
	editorPrototype?: EditorPrototype,
	onBlocked?: () => void,
};
export type RichTextDiskSaveGuardConfig = {
	version: 1,
	mode: 'upload' | 'maintenance',
};
export type RegisterEditorOptions = {
	controlId: string,
	editor: EntityEditor,
	richTextDiskConfig: unknown,
	editorPrototype?: EditorPrototype,
	onBlocked?: () => void,
};
type BlockingEventData = {
	form: HTMLFormElement | null,
	blocked: boolean,
	controlId: string,
};

const guardedMethods = ['performSaveAction', 'performInnerSaveAction', 'saveControl'];
export const RICH_TEXT_DISK_BLOCKING_EVENT = 'EVENT-CRM-RTF-DISK-BLOCKING-01';
export type SaveGuard = {
	register: (options: RegisterOptions) => () => void,
	unregister: (controlId: string) => void,
	destroy: () => void,
};
let instance: SaveGuardImpl | null = null;

export function getSaveGuard(options: SaveGuardOptions): SaveGuard
{
	instance ??= new SaveGuardImpl(options);

	return instance;
}

export function registerRichTextDiskSaveGuard(options: RegisterEditorOptions): () => void
{
	if (!isSupportedConfig(options.richTextDiskConfig))
	{
		return (): void => {};
	}

	const editor = options.editor;
	const guard = getSaveGuard({
		blockingEvent: RICH_TEXT_DISK_BLOCKING_EVENT,
		editorPrototype: options.editorPrototype ?? BX.Crm.EntityEditor.prototype,
		onBlocked: options.onBlocked,
	});
	const unregister = guard.register({
		controlId: options.controlId,
		form: editor.getFormElement?.() ?? null,
		editor,
	});
	const originalRelease = editor.release;
	let active = true;

	const cleanup = (): void => {
		if (!active)
		{
			return;
		}

		active = false;
		unregister();
		if (editor.release === wrappedRelease)
		{
			editor.release = originalRelease;
		}
	};

	const wrappedRelease = function(this: EntityEditor, ...args: any[]): any {
		cleanup();

		return originalRelease?.apply(this, args);
	};

	if (Type.isFunction(originalRelease))
	{
		editor.release = wrappedRelease;
	}

	return cleanup;
}

function isSupportedConfig(config: unknown): config is RichTextDiskSaveGuardConfig
{
	return Type.isPlainObject(config)
		&& config.version === 1
		&& (config.mode === 'upload' || config.mode === 'maintenance')
	;
}

class SaveGuardImpl implements SaveGuard
{
	#blockingEvent: string;
	#autoRegisterForms: boolean;
	#editorPrototype: EditorPrototype;
	#onBlocked: () => void;
	#registrations: Map<string, Registration> = new Map();
	#registeredForms: Map<HTMLFormElement, number> = new Map();
	#autoRegisteredForms: WeakSet<HTMLFormElement> = new WeakSet();
	#blockedForms: WeakSet<HTMLFormElement> = new WeakSet();
	#blockedControls: Set<string> = new Set();
	#originalMethods: Map<string, EditorMethod> = new Map();
	#wrappedMethods: Map<string, EditorMethod> = new Map();
	#onBlockingChange: (event: BaseEvent) => void;

	constructor(options: SaveGuardOptions)
	{
		this.#blockingEvent = options.blockingEvent;
		this.#autoRegisterForms = options.autoRegisterForms === true;
		this.#editorPrototype = options.editorPrototype ?? BX.Crm.EntityEditor.prototype;
		this.#onBlocked = options.onBlocked ?? (() => {
			const content = Loc.getMessage('UI_ENTITY_EDITOR_SAVE_ERROR_CONTENT');
			if (content !== null)
			{
				Center.notify({ content });
			}
		});
		this.#onBlockingChange = this.#handleBlockingChange.bind(this);

		guardedMethods.forEach((methodName: string): void => this.#wrapMethod(methodName));
		this.#wrapSaveSuccess();
		EventEmitter.subscribe(this.#blockingEvent, this.#onBlockingChange);
	}

	register(options: RegisterOptions): () => void
	{
		const current = this.#registrations.get(options.controlId);
		if (current?.form === options.form)
		{
			current.editor = options.editor ?? null;

			return (): void => this.unregister(options.controlId);
		}

		this.unregister(options.controlId);
		this.#registrations.set(options.controlId, {
			form: options.form,
			editor: options.editor ?? null,
		});
		if (options.form !== null)
		{
			this.#registeredForms.set(options.form, (this.#registeredForms.get(options.form) ?? 0) + 1);
		}

		return (): void => this.unregister(options.controlId);
	}

	unregister(controlId: string): void
	{
		const registration = this.#registrations.get(controlId);
		if (!registration)
		{
			return;
		}

		this.#registrations.delete(controlId);
		this.#blockedControls.delete(controlId);
		if (registration.form !== null)
		{
			const count = (this.#registeredForms.get(registration.form) ?? 1) - 1;
			if (count === 0)
			{
				this.#registeredForms.delete(registration.form);
				this.#blockedForms.delete(registration.form);
			}
			else
			{
				this.#registeredForms.set(registration.form, count);
			}
		}
	}

	destroy(): void
	{
		EventEmitter.unsubscribe(this.#blockingEvent, this.#onBlockingChange);
		this.#wrappedMethods.forEach((wrapped: EditorMethod, methodName: string): void => {
			const original = this.#originalMethods.get(methodName);
			if (this.#editorPrototype[methodName] === wrapped && original)
			{
				this.#editorPrototype[methodName] = original;
			}
		});
		this.#registrations.clear();
		this.#registeredForms.clear();
		this.#blockedControls.clear();
		if (instance === this)
		{
			instance = null;
		}
	}

	#wrapMethod(methodName: string): void
	{
		const original = this.#editorPrototype[methodName];
		if (!Type.isFunction(original))
		{
			return;
		}

		const isBlocked = this.#isBlocked.bind(this);
		const onBlocked = this.#onBlocked;
		const wrapped = function(this: EntityEditor, ...args: any[]): any {
			if (isBlocked(this))
			{
				onBlocked();

				return methodName === 'performInnerSaveAction' ? false : undefined;
			}

			return original.apply(this, args);
		};
		this.#originalMethods.set(methodName, original);
		this.#wrappedMethods.set(methodName, wrapped);
		this.#editorPrototype[methodName] = wrapped;
	}

	#wrapSaveSuccess(): void
	{
		const original = this.#editorPrototype.onSaveSuccess;
		if (!Type.isFunction(original))
		{
			return;
		}

		const applyFieldInfos = this.#applyFieldInfos.bind(this);
		const wrapped = function(this: EntityEditor, result: unknown, ...args: any[]): any {
			applyFieldInfos(this, result);

			return original.apply(this, [result, ...args]);
		};
		this.#originalMethods.set('onSaveSuccess', original);
		this.#wrappedMethods.set('onSaveSuccess', wrapped);
		this.#editorPrototype.onSaveSuccess = wrapped;
	}

	#applyFieldInfos(editor: EntityEditor, result: unknown): void
	{
		if (
			!Type.isPlainObject(result)
			|| result.ERROR
			|| result.CHECK_ERRORS
			|| result.RESTRICTION
			|| !Type.isStringFilled(result.RICH_TEXT_FILE_FIELD_INFOS_JSON)
			|| !Type.isFunction(editor.getSchemeElementByName)
		)
		{
			return;
		}

		let fieldInfos: unknown = null;
		try
		{
			fieldInfos = JSON.parse(result.RICH_TEXT_FILE_FIELD_INFOS_JSON);
		}
		catch
		{
			return;
		}

		if (!Type.isPlainObject(fieldInfos))
		{
			return;
		}

		Object.entries(fieldInfos).forEach(([fieldName, fieldInfo]) => {
			if (!Type.isPlainObject(fieldInfo) || fieldInfo.USER_TYPE_ID !== 'rich_text')
			{
				return;
			}

			const config = Type.isPlainObject(fieldInfo.ADDITIONAL)
				? fieldInfo.ADDITIONAL.richTextFileConfig
				: null;
			const schemeElement = editor.getSchemeElementByName?.(fieldName);
			const currentFieldInfo = schemeElement?.getDataParam('fieldInfo', null);
			if (
				isSupportedConfig(config)
				&& Type.isPlainObject(currentFieldInfo)
				&& currentFieldInfo.USER_TYPE_ID === 'rich_text'
				&& Type.isFunction(schemeElement?.setDataParam)
			)
			{
				schemeElement.setDataParam('fieldInfo', fieldInfo);
			}
		});
	}

	#handleBlockingChange(event: BaseEvent): void
	{
		const data: BlockingEventData = event.getData();
		if (data.form !== null)
		{
			const isExplicitlyRegistered = this.#registeredForms.has(data.form);
			if (!isExplicitlyRegistered && !this.#autoRegisterForms)
			{
				return;
			}

			if (data.blocked)
			{
				if (!isExplicitlyRegistered)
				{
					this.#autoRegisteredForms.add(data.form);
				}
				this.#blockedForms.add(data.form);
			}
			else
			{
				this.#blockedForms.delete(data.form);
				this.#autoRegisteredForms.delete(data.form);
			}

			return;
		}

		const registration = this.#registrations.get(data.controlId);
		if (!registration || registration.form !== null)
		{
			return;
		}

		if (data.blocked)
		{
			this.#blockedControls.add(data.controlId);
		}
		else
		{
			this.#blockedControls.delete(data.controlId);
		}
	}

	#isBlocked(editor: EntityEditor): boolean
	{
		const form = editor.getFormElement?.() ?? null;
		if (form !== null)
		{
			return (
				this.#registeredForms.has(form) || this.#autoRegisteredForms.has(form)
			) && this.#blockedForms.has(form);
		}

		return [...this.#registrations].some(([controlId, registration]): boolean => {
			return registration.editor === editor && this.#blockedControls.has(controlId);
		});
	}
}
