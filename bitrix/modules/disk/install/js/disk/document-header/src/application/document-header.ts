import { Type } from 'main.core';

import {
	type EditModeAdapter,
	type EditorAdapter,
	type FileChatAdapter,
	type PresentationAdapter,
} from '../const/adapter';
import { RenameRefusal, type RenameResult } from '../const/rename';
import { type SessionBoostContext } from '../feature/show-boost/show-boost';
import { mapCompositionDtoToModel } from '../infrastructure/service/document-header/mappers';
import {
	type HeaderApplicationInstance,
	type HeaderExtension,
	HeaderExtensionName,
	loadHeaderExtension,
} from '../lib/deferred-header/deferred-header';
import { toEditableName } from '../lib/editable-name/editable-name';
import { renderHeaderShell } from '../lib/header-shell/header-shell';
import { requiresDocumentSession } from '../lib/mount-context/mount-context';

export type MountContext = {
	// the opening as the controller knows it; an opening which is not a session of a document has none
	documentSessionHash?: string,
	// the proof of holding the unified link, as the page printed it; an opening reached in any other
	// way carries none, and the header never looks inside the value
	unifiedLinkSignature?: string,
	// the code of the short public address the opening stays on, so the description asked again names
	// that very address to copy; an opening of any other kind carries none
	shortLinkCode?: string,
	adapter: EditorAdapter,
	// the container the existing boost package renders its own button into
	boostContainerId: string,
	// the address the logo leads to; depends on the surface and the mode of the opening
	logoUrl: string,
	// the address of the switch to editing the same opening; computed by the server
	editUrl: string,
	// the fields the switch is posted with to that address; an opening by a short public address keeps
	// the mode out of its address, any other opening gives none and is navigated to the address
	editForm?: Record<string, string>,
	// the shell which owns the presentation mode; a shell which has no such mode gives none
	presentationAdapter?: PresentationAdapter,
	// the page which edits the object in place; a page which leads away to an editor gives none
	editModeAdapter?: EditModeAdapter,
	fileChatAdapter?: FileChatAdapter,
	// the scenario of showing the boost widget automatically; `null` when the server assigned none
	sessionBoost: SessionBoostContext | null,
	shouldShowPromoImmediately: boolean,
	// the header stands on a page of its own and not in a shell of an editor, so the name of the
	// object is the heading of that page; a shell which says nothing gets the name as plain text
	shouldRenderNameAsPageHeading?: boolean,
	// the description of the opening as the page carried it; absent when the page could not describe it
	composition?: unknown,
};

/**
 * Classes of events the header leaves a trace of. Neither of them takes the opened object down: the
 * header simply does not appear, and the failure stays visible before a user reports it.
 */
const FailureEvent = Object.freeze({
	Mount: 'mount',
	Load: 'load',
} as const);

/**
 * The header of an opened document or board. The shell of the page gives it a container and the
 * context of the opening; everything specific to the editor arrives through the adapter, and nothing
 * outside the composition is ever drawn.
 *
 * The application of the header arrives with an extension of its own after the page has started, so
 * the editor of the page is initialized without waiting for Vue; the facade checks the context at
 * once and hands it over to the application as soon as the extension is there.
 */
export class DocumentHeader
{
	#container: HTMLElement;
	#context: MountContext;
	#application: HeaderApplicationInstance | null = null;
	#removeShell: (() => void) | null = null;
	#loading: Promise<void> = Promise.resolve();
	#isUnmounted: boolean = false;

	constructor(container: HTMLElement, context: MountContext)
	{
		this.#container = container;
		this.#context = context;

		const problems = validateMountContext(container, context);
		if (problems.length > 0)
		{
			reportFailure(FailureEvent.Mount, `the mount context is not usable: ${problems.join(', ')}`);

			return;
		}

		this.#drawShell();
		this.#loading = this.#load();
	}

	unmount(): void
	{
		this.#isUnmounted = true;
		this.#removeShell?.();
		this.#removeShell = null;
		this.#application?.unmount();
		this.#application = null;
	}

	/**
	 * Renaming of the object from outside the header - the editor of the object may rename it on its
	 * own side, and the object follows. A rename asked before the application arrived waits for it.
	 */
	async rename(newName: string): Promise<RenameResult>
	{
		await this.#loading;

		if (this.#application === null)
		{
			return { success: false, refusal: RenameRefusal.Refused, message: '' };
		}

		return this.#application.rename(newName);
	}

	async #load(): Promise<void>
	{
		const extension: HeaderExtension | null = await loadHeaderExtension();
		if (extension === null)
		{
			reportFailure(FailureEvent.Load, `the extension ${HeaderExtensionName} is not available`);

			return;
		}

		if (this.#isUnmounted)
		{
			return;
		}

		// the application replaces the strip with the ready header once it mounts into the container
		this.#application = new extension.HeaderApplication(this.#container, this.#context);
	}

	/**
	 * The strip with the logo and the name is drawn at once, so the place of the header is never empty
	 * while its application is on its way. An opening the page did not describe has no name to show yet,
	 * and its header appears once the description is asked for.
	 */
	#drawShell(): void
	{
		const composition = mapCompositionDtoToModel(this.#context.composition);
		if (composition === null)
		{
			return;
		}

		this.#removeShell = renderHeaderShell(this.#container, {
			logoUrl: this.#context.logoUrl,
			objectName: toEditableName(composition.object.name, composition.object.extension),
			shouldRenderNameAsPageHeading: this.#context.shouldRenderNameAsPageHeading === true,
		});
	}
}

/**
 * The context is collected by the shell of the page, so it is checked before anything is mounted: a
 * header which cannot be trusted is better absent than wrong.
 */
export function validateMountContext(container: HTMLElement, context: MountContext): string[]
{
	if (!Type.isPlainObject(context))
	{
		return ['context'];
	}

	const problems: string[] = [];

	if (!Type.isElementNode(container))
	{
		problems.push('container');
	}

	// the session names the opening to the controller, so it is asked for only where the header talks to it
	if (requiresDocumentSession(context.composition) && !Type.isStringFilled(context.documentSessionHash))
	{
		problems.push('documentSessionHash');
	}

	if (!isEditorAdapter(context.adapter))
	{
		problems.push('adapter');
	}

	if (!Type.isStringFilled(context.boostContainerId))
	{
		problems.push('boostContainerId');
	}

	if (!Type.isString(context.logoUrl))
	{
		problems.push('logoUrl');
	}

	// an object which cannot be edited simply carries no such element, so an empty address is normal
	if (!Type.isString(context.editUrl))
	{
		problems.push('editUrl');
	}

	// the scenario of the widget is not assigned to every opening, and an absent one is normal
	if (context.sessionBoost !== null && !isSessionBoostContext(context.sessionBoost))
	{
		problems.push('sessionBoost');
	}

	if (!Type.isBoolean(context.shouldShowPromoImmediately))
	{
		problems.push('shouldShowPromoImmediately');
	}

	// only a shell standing on a page of its own says so, and saying nothing is normal
	if (
		context.shouldRenderNameAsPageHeading !== undefined
		&& !Type.isBoolean(context.shouldRenderNameAsPageHeading)
	)
	{
		problems.push('shouldRenderNameAsPageHeading');
	}

	// the mode is not offered by every shell, and an absent adapter is normal
	if (context.presentationAdapter !== undefined && !isPresentationAdapter(context.presentationAdapter))
	{
		problems.push('presentationAdapter');
	}

	// only a page which edits the object in place gives one, and an absent adapter is normal
	if (context.editModeAdapter !== undefined && !isEditModeAdapter(context.editModeAdapter))
	{
		problems.push('editModeAdapter');
	}

	// only an opening reached by the unified link is given the signature, and carrying none is normal
	if (context.unifiedLinkSignature !== undefined && !Type.isString(context.unifiedLinkSignature))
	{
		problems.push('unifiedLinkSignature');
	}

	if (
		context.fileChatAdapter !== undefined
		&& (!Type.isObject(context.fileChatAdapter) || !Type.isFunction(context.fileChatAdapter.run))
	)
	{
		problems.push('fileChatAdapter');
	}

	return problems;
}

/** A scenario without the address of the mark would open the widget on every opening of the object. */
function isSessionBoostContext(boost: SessionBoostContext): boolean
{
	return Type.isPlainObject(boost)
		&& Type.isBoolean(boost.shouldShowWidgetInstantly)
		&& Type.isPlainObject(boost.widgetViewOption)
		&& Type.isStringFilled(boost.widgetViewOption.category)
		&& Type.isStringFilled(boost.widgetViewOption.name)
	;
}

function isEditorAdapter(adapter: EditorAdapter): boolean
{
	return Type.isObject(adapter)
		&& Type.isFunction(adapter.subscribeToSaveStatus)
		&& Type.isFunction(adapter.retrySave)
		&& Type.isFunction(adapter.canRetrySave)
	;
}

function isPresentationAdapter(adapter: PresentationAdapter): boolean
{
	return Type.isObject(adapter)
		&& Type.isFunction(adapter.enter)
		&& Type.isFunction(adapter.exit)
		&& Type.isFunction(adapter.subscribeToState)
		&& Type.isFunction(adapter.isActive)
	;
}

function isEditModeAdapter(adapter: EditModeAdapter): boolean
{
	return Type.isObject(adapter)
		&& Type.isFunction(adapter.enter)
		&& Type.isFunction(adapter.exit)
		&& Type.isFunction(adapter.getState)
		&& Type.isFunction(adapter.subscribeToState)
	;
}

function reportFailure(event: string, detail: string): void
{
	console.error(`[disk.document-header] ${event} failed: ${detail}`);
}
