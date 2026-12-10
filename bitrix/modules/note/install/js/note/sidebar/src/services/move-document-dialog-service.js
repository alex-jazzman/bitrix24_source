import { Event, Loc, Tag, Text, Type } from 'main.core';
import { BitrixVue, nextTick, reactive, watchEffect } from 'ui.vue3';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { LiveAnnouncer } from 'ui.a11y';

import { createCollectionSelector } from 'note.ui.collection-picker';
import { notifyError } from 'note.ui.notify';
import { NoteThemeContext } from 'note.ui.theme-context';

import { MoveDocumentDialog } from '../components/move-document-dialog';
import { watchFocusMoves } from '../utils/row-focus';
import {
	MoveTargetTree,
	type MoveTargetDestination,
	type MoveTargetDocument,
	type MoveTargetLink,
	type MoveTargetPlace,
} from '../application/move/move-target-tree';
import { type DocumentMoveUseCase } from '../application/use-cases/document-move-use-case';
import { type MoveOperationRegistry } from '../application/use-cases/move-operation-registry';
import { type Recorder } from '../application/undo/last-action';
import { type SidebarDocument } from '../type';

// The window is a layer of the page for the back press of the mobile application: back closes it, and
// only the next one closes the drawer under it.
export const MOVE_DOCUMENT_DIALOG_LAYER = 'note-move-document-dialog';

const ACCESS_ESCALATION = 'NOTE_MOVE_ACCESS_ESCALATION';
// Refusals that mean the chosen place is gone or is no place: only these drop the choice and read its
// level again.
const TARGET_GONE_CODES: Set<string> = new Set([
	'DOCUMENT_TRASHED',
	'NOTE_MOVE_TARGET_ARCHIVED',
	'NOTE_MOVE_TARGET_NOT_FOUND',
	'NOTE_INVALID_TARGET',
]);

let windowCount = 0;

type Layers = {
	openLayer: (id: string, close: () => void) => void,
	closeLayer: (id: string) => void,
};

// `dismissed`: the caller has nothing to move any more (its set is gone), and the window goes without a word.
export type MoveDocumentsSubmitResult = {
	moved: boolean,
	outcome?: Object | null,
	error?: Object | null,
	dismissed?: boolean,
};

export type MoveDocumentDialogOptions = {
	// One article moved by the window itself, or many moved by the caller in `onSubmit`.
	mode?: 'single' | 'many',
	doc?: SidebarDocument,
	documents?: MoveTargetDocument[],
	// The base the articles are moved from (many): the window opens on its root, nothing chosen.
	sourceCollectionId?: number,
	collectionTitle?: string,
	// Rows that are no place for the articles besides the articles themselves (many).
	excludeRow?: ((item: SidebarDocument) => boolean) | null,
	// Where all the articles stand, when the caller knows it better than the articles do (many).
	place?: MoveTargetPlace | null,
	title?: string,
	hint?: string,
	// The text of the button that takes the place, when the window picks a place rather than moves.
	submitText?: string,
	// How many articles go, a line under the hint once known; hidden when it never comes.
	count?: number | Promise<number> | null,
	// The "with nested articles" toggle: whether it is shown and ticked (many).
	nested?: { shown: boolean, checked: boolean } | null,
	// The move itself (many): resolves with `moved` true to close the window, else with the error to show.
	onSubmit?: (
		destination: MoveTargetDestination,
		options: { withNested: boolean, operationId: string | null },
	) => Promise<MoveDocumentsSubmitResult>,
	// The ids of the moves of this page, given to the move of many and known in the push of it.
	operations?: MoveOperationRegistry | null,
	api: Object,
	store: Object,
	moveUseCase?: DocumentMoveUseCase,
	// The article open on the page, with the chain its route knows.
	route?: { documentId: number, ancestors: MoveTargetLink[], collectionTitle?: string } | null,
	layers?: Layers | null,
	messages?: Object,
	// The picker of the base; the one of note.ui.collection-picker unless told otherwise.
	createSelector?: typeof createCollectionSelector,
	// The control the window was opened from ("..." of a row, "More" of the page): the focus goes back to
	// it once the window is gone, whichever way it went, unless something else has taken the focus.
	opener?: HTMLElement | null,
	// Puts the focus after a move, once the window is gone; true when it did. `force`: the focus is the
	// window's to give, wherever it stands now.
	focusAfterMove?: ((destination: Object, options: { force: boolean }) => boolean) | null,
	// The draft of the last action for "Undo" (one article only): the move commits it once done.
	recorder?: Recorder | null,
};

let current: MoveDocumentWindow | null = null;

function phrase(messages: Object, key: string, code: string): string
{
	return String(messages?.[key] || Loc.getMessage(code) || '');
}

function toId(value: mixed): number | null
{
	const id = Number(value);

	return Number.isInteger(id) && id > 0 ? id : null;
}

function codesOf(error: Object | null): string[]
{
	if (Type.isArray(error?.codes))
	{
		return error.codes.map(String);
	}

	return Type.isStringFilled(error?.code) ? [error.code] : [];
}

function readPath(doc: SidebarDocument, api: Object): Promise<{ ancestors: MoveTargetLink[], collectionTitle: string }>
{
	return Promise.resolve()
		.then(() => api.getDocumentPath(doc.id))
		.then((path) => {
			if (!path || !Type.isArray(path.ancestors))
			{
				throw new Error('No path of the document');
			}

			return { ancestors: path.ancestors, collectionTitle: String(path.collectionTitle ?? '') };
		})
	;
}

// The ancestors of the article, root first: from the branches the sidebar holds when they reach the root
// of the base, else from the route of the article open on the page, else read from the server.
function resolveChain(doc: SidebarDocument, store: Object, route: Object | null, api: Object): Array | Promise
{
	const known = store?.queries?.getAncestorChain?.(doc.id);
	if (known?.complete === true)
	{
		return known.ancestors;
	}

	if (route && toId(route.documentId) === toId(doc.id) && Type.isArray(route.ancestors))
	{
		return route.ancestors;
	}

	return readPath(doc, api).then((path) => path.ancestors);
}

function collectionTitleOf(doc: SidebarDocument, store: Object, route: Object | null): string
{
	const collection = store?.queries?.findCollection?.(doc.collectionId);

	return String(collection?.name || doc.collectionTitle || route?.collectionTitle || '');
}

function createButton(text: string, style: string, testid: string, onclick: () => void): Button
{
	return new Button({
		text,
		size: ButtonSize.LARGE,
		style,
		useAirDesign: true,
		dataset: { testid: `note-move-dialog-${testid}` },
		onclick,
	});
}

type WindowView = {
	error: string | null,
	submitting: boolean,
	collectionTitle: string,
	nested: { shown: boolean, checked: boolean },
};

// One opening of the window, from the show to the one way out.
class MoveDocumentWindow
{
	#options: MoveDocumentDialogOptions;
	#messages: Object;
	#many: boolean;
	#document: { id: number | null, collectionId: number | null, parentId: number | null } | null = null;
	#sourceCollectionId: number | null;
	#resolve: (moved: boolean) => void;
	#closed: boolean = false;
	#view: WindowView;
	#tree: MoveTargetTree;
	#picker: Object | null = null;
	#pickerSlot: HTMLElement;
	#countNode: HTMLElement;
	#shown: boolean = false;
	#id: string;
	#submitButton: Button;
	#app: Object;
	#component: Object;
	#dialog: Dialog | null = null;
	#popup: HTMLElement | null = null;
	#destination: Object | null = null;
	// The moved article being shown in its new place in the sidebar: the focus waits for it.
	#revealing: Promise | null = null;
	// Who moves the focus while the focus waits: the person, or the platform putting a lost focus back by its
	// history (a row taken out of the page as the branch is read anew).
	#focusMoves: { isPutByReader: () => boolean, stop: () => void } | null = null;
	// Whether the window held the focus as it started hiding: whatever has the focus once it is gone (the
	// focus trap of the window gives it back to the opener) got it from the window, not from the person.
	#heldFocus: boolean = false;
	// A base picked while a move was on its way (the list of bases open over the window), followed once refused.
	#pickedWhileSubmitting: boolean = false;
	#stopButtonSync: () => void;

	constructor(options: MoveDocumentDialogOptions, resolve: (moved: boolean) => void)
	{
		this.#options = options;
		this.#messages = options.messages ?? {};
		this.#resolve = resolve;
		this.#many = options.mode === 'many';
		const nested = this.#many ? (options.nested ?? null) : null;
		this.#view = reactive({
			error: null,
			submitting: false,
			collectionTitle: '',
			nested: {
				shown: nested?.shown === true,
				checked: nested?.checked !== false,
			},
		});
		const loadBranch = (collectionId, parentId, cursor) => this.#loadBranch(collectionId, parentId, cursor);
		if (this.#many)
		{
			this.#sourceCollectionId = toId(options.sourceCollectionId);
			this.#tree = new MoveTargetTree({
				documents: Type.isArray(options.documents) ? options.documents : [],
				excludeRow: options.excludeRow ?? null,
				place: options.place ?? null,
				loadBranch,
			});
		}
		else
		{
			this.#document = {
				id: toId(options.doc.id),
				collectionId: toId(options.doc.collectionId),
				parentId: toId(options.doc.parentId),
			};
			this.#sourceCollectionId = this.#document.collectionId;
			this.#tree = new MoveTargetTree({
				document: this.#document,
				loadBranch,
				locate: () => this.#storedPlace(),
			});
		}
		windowCount += 1;
		this.#id = `note-move-dialog-${windowCount}`;
	}

	open(): void
	{
		const { layers, store, collectionTitle = '' } = this.#options;

		const submitText = this.#options.submitText || Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_SUBMIT') || '';
		this.#submitButton = createButton(submitText, AirButtonStyle.FILLED, 'submit', () => {
			this.#submit();
		});
		this.#submitButton.setDisabled(true);
		const cancelText = Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_CANCEL') || '';
		const cancelButton = createButton(cancelText, AirButtonStyle.PLAIN, 'cancel', () => {
			this.close();
		});

		const mount = Tag.render`<div class="note-move-dialog__mount"></div>`;
		this.#pickerSlot = Tag.render`
			<div
				class="note-move-dialog__picker"
				role="group"
				aria-labelledby="${this.#id}-collection"
			></div>
		`;
		const hint = this.#options.hint
			|| Loc.getMessage(this.#many ? 'NOTE_SIDEBAR_MOVE_DIALOG_HINT_MANY' : 'NOTE_SIDEBAR_MOVE_DIALOG_HINT')
			|| ''
		;
		this.#countNode = Tag.render`
			<p
				id="${this.#id}-count"
				class="note-move-dialog__count"
				data-testid="note-move-dialog-count"
				hidden
			></p>
		`;
		const content = Tag.render`
			<div class="note-move-dialog" data-testid="note-move-dialog">
				<p id="${this.#id}-hint" class="note-move-dialog__hint" data-testid="note-move-dialog-hint">
					${Text.encode(hint)}
				</p>
				${this.#countNode}
				<div class="note-move-dialog__field">
					<div id="${this.#id}-collection" class="note-move-dialog__label">
						${Text.encode(Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_COLLECTION_LABEL') || '')}
					</div>
					${this.#pickerSlot}
				</div>
				${mount}
			</div>
		`;
		this.#mountTree(mount);
		this.#showCount();

		const chain = this.#many ? null : this.#openSingle();
		if (this.#many)
		{
			const collection = store?.queries?.findCollection?.(this.#sourceCollectionId);
			this.#placePicker(String(collection?.name || collectionTitle || ''));
		}
		else
		{
			this.#offerNested();
		}

		const title = this.#options.title
			|| Loc.getMessage(this.#many ? 'NOTE_SIDEBAR_MOVE_DIALOG_TITLE_MANY' : 'NOTE_SIDEBAR_MOVE_DIALOG_TITLE')
			|| ''
		;
		this.#dialog = new Dialog({
			title,
			content,
			width: 520,
			hasOverlay: true,
			centerButtons: [this.#submitButton, cancelButton],
			events: {
				onShow: () => this.#nameWindow(content),
				onAfterShow: () => {
					this.#shown = true;
					this.#picker?.applyTheme();
					this.#component.focus(this.#options.opener ?? null);
				},
				onHide: () => this.#exit(),
				onAfterHide: () => {
					this.#app.unmount();
					this.#giveFocusBack();
				},
			},
		});

		NoteThemeContext.themeDialog(this.#dialog, content, { extraClass: 'note-move-document-dialog' });
		layers?.openLayer?.(MOVE_DOCUMENT_DIALOG_LAYER, () => this.close());
		Event.bind(document, 'keydown', this.#holdEscape, true);

		this.#tree.open(this.#sourceCollectionId, chain);
		this.#dialog.show();
	}

	// The title of a base the sidebar has not read comes with the path of the article, and so does the
	// chain: one read for both. Until it comes the picker waits, so as not to show an empty base.
	#openSingle(): Array | Promise
	{
		const { doc, store, api, route = null } = this.#options;
		const title = collectionTitleOf(doc, store, route);
		if (title !== '')
		{
			this.#placePicker(title);

			return resolveChain(doc, store, route, api);
		}

		const path = readPath(doc, api);
		path
			.then(({ collectionTitle }) => this.#placePicker(collectionTitle))
			.catch(() => this.#placePicker(''))
		;

		return path.then(({ ancestors }) => ancestors);
	}

	// "With nested articles" is offered for an article that holds any, ticked: the way a move has always
	// gone. Whether it holds any is asked of the server when neither the sidebar nor the page knows.
	#offerNested(): void
	{
		const { doc, store, api } = this.#options;
		const stored = store?.queries?.findLoadedDocument?.(this.#document.collectionId, this.#document.id) ?? null;
		const hasChildren = stored?.hasChildren ?? doc.hasChildren;
		if (hasChildren === true)
		{
			this.#view.nested.shown = true;

			return;
		}

		if (hasChildren === false)
		{
			return;
		}

		Promise.resolve()
			.then(() => api.listDocumentsByParent(this.#document.collectionId, this.#document.id, {
				limit: 1,
				fallbackToTree: false,
			}))
			.then((page) => {
				if (!this.#closed && Type.isArrayFilled(page?.items))
				{
					this.#view.nested.shown = true;
				}
			})
			.catch(() => {})
		;
	}

	// The volume is a line of its own: it never holds the window, and one that never comes is not shown.
	#showCount(): void
	{
		const { count = null } = this.#options;
		if (count === null || count === undefined)
		{
			return;
		}

		Promise.resolve(count)
			.then((value) => {
				const number = Number(value);
				if (this.#closed || !Number.isInteger(number) || number < 0)
				{
					return;
				}

				const text = Loc.getMessagePlural('NOTE_SIDEBAR_MOVE_DIALOG_COUNT', number, {
					'#COUNT#': number,
				}) || '';
				this.#countNode.textContent = text;
				this.#countNode.hidden = text === '';
			})
			.catch(() => {})
		;
	}

	close(): void
	{
		this.#dialog?.hide();
	}

	#loadBranch(collectionId: number, parentId: number | null, cursor: Object | null): Promise
	{
		return this.#options.api.listDocumentsByParent(collectionId, parentId, { cursor, fallbackToTree: false })
			.then((page) => ({
				items: page?.items ?? [],
				nextCursor: page?.hasNextPage ? (page.nextCursor ?? null) : null,
			}))
		;
	}

	#placePicker(title: string): void
	{
		if (this.#closed || this.#picker !== null)
		{
			return;
		}

		this.#view.collectionTitle = title;
		this.#picker = this.#createPicker(title);
		this.#pickerSlot.append(this.#picker.node);
		if (this.#shown)
		{
			this.#picker.applyTheme();
		}
	}

	// The window is named by its title, and its cross by a phrase of its own: the dialog of the platform
	// leaves both without a name.
	#nameWindow(content: HTMLElement): void
	{
		const container = content.closest('.popup-window');
		this.#popup = container;
		const title = container?.querySelector('.ui-system-dialog__header-left > :first-child');
		if (title)
		{
			title.id = `${this.#id}-title`;
			container.setAttribute('aria-labelledby', title.id);
			const described = this.#options.count === null || this.#options.count === undefined
				? `${this.#id}-hint`
				: `${this.#id}-hint ${this.#id}-count`
			;
			container.setAttribute('aria-describedby', described);
		}

		const close = container?.querySelector('.ui-system-dialog__header-close-btn');
		if (close)
		{
			close.setAttribute('type', 'button');
			close.setAttribute('aria-label', Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_CLOSE_ARIA') || '');
		}
	}

	#createPicker(title: string): Object
	{
		const createSelector = this.#options.createSelector ?? createCollectionSelector;
		const picker = createSelector({
			placeholder: Loc.getMessage('NOTE_SIDEBAR_PICK_COLLECTION_PLACEHOLDER') || '',
			accessLevel: 'manage',
			preselectedCollection: { id: this.#sourceCollectionId, title },
			// The preselected base reports itself too: the tree takes the same base as no change. While a move
			// is on its way the tree keeps the place it was sent to; it follows the picker once refused.
			onSelectionChange: () => {
				if (this.#view.submitting)
				{
					this.#pickedWhileSubmitting = true;

					return;
				}

				this.#view.error = null;
				this.#followPicker(picker);
			},
		});

		return picker;
	}

	// The tree opens the base chosen in the picker, and its root is named after it.
	#followPicker(picker: Object): void
	{
		const collection = picker.getSelectedCollection();
		this.#tree.setCollection(collection?.id ?? null);
		this.#view.collectionTitle = collection?.title ?? '';
	}

	#mountTree(mount: HTMLElement): void
	{
		const keepsChildren = this.#many
			? 'NOTE_SIDEBAR_MOVE_DIALOG_KEEPS_CHILDREN'
			: 'NOTE_SIDEBAR_MOVE_DIALOG_KEEPS_CHILDREN_SINGLE'
		;
		this.#app = BitrixVue.createApp(MoveDocumentDialog, {
			tree: this.#tree,
			view: this.#view,
			messages: {
				placeLabel: Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_PLACE_LABEL') || '',
				root: Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_ROOT') || '',
				currentPlace: Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_CURRENT_ARIA') || '',
				branchError: phrase(this.#messages, 'favoritesBranchError', 'NOTE_SIDEBAR_FAVORITES_BRANCH_ERROR'),
				retry: phrase(this.#messages, 'favoritesRetry', 'NOTE_SIDEBAR_FAVORITES_RETRY'),
				withNested: Loc.getMessage('NOTE_SIDEBAR_MOVE_DIALOG_WITH_NESTED') || '',
				keepsChildren: Loc.getMessage(keepsChildren) || '',
			},
			setNested: (checked: boolean) => {
				this.#view.nested.checked = checked === true;
			},
		});
		this.#component = this.#app.mount(mount);

		this.#stopButtonSync = watchEffect(() => {
			const ready = !this.#view.submitting && this.#tree.canSubmit();
			this.#submitButton.setDisabled(!ready);
		});
	}

	// The place of the article as the sidebar holds it: it may have seen it moved since the window opened.
	// An article the sidebar does not hold stands where the chain the window opened on puts it.
	#storedPlace(): MoveTargetPlace | null
	{
		if (this.#document === null)
		{
			return null;
		}

		const stored = this.#options.store?.queries?.findLoadedDocument?.(
			this.#document.collectionId,
			this.#document.id,
		) ?? null;

		return stored
			? { collectionId: toId(stored.collectionId), parentId: toId(stored.parentId) }
			: null
		;
	}

	// main.popup closes the window on the keyup of Escape; the drawer of the sidebar under it closes on the
	// keydown nobody has answered. Answered here, the press closes the window only.
	#holdEscape = (event: KeyboardEvent): void => {
		if (event.key === 'Escape')
		{
			event.preventDefault();
		}
	};

	// The one way out, whatever led to it: cancel, the cross, Escape, a press outside, success, the back
	// press of the application or the sidebar going away.
	#exit(): void
	{
		if (this.#closed)
		{
			return;
		}

		this.#closed = true;
		const active = document.activeElement;
		this.#heldFocus = !active
			|| active === document.body
			|| !active.isConnected
			|| this.#popup?.contains(active) === true
		;
		this.#picker?.destroy();
		this.#options.layers?.closeLayer?.(MOVE_DOCUMENT_DIALOG_LAYER);
		Event.unbind(document, 'keydown', this.#holdEscape, true);
		this.#stopButtonSync();
		if (current === this)
		{
			current = null;
		}

		// A move of one article on its way when the window went is not undone by it: the window answers once
		// it comes. The move of many is the caller's to follow: the window answers as it goes.
		if (this.#many || !this.#view.submitting)
		{
			this.#resolve(false);
		}
	}

	async #submit(): Promise<void>
	{
		if (this.#closed || this.#view.submitting || !this.#tree.canSubmit())
		{
			return;
		}

		// Where the article is sent, kept as it was sent: the place the focus goes after it.
		const destination = this.#tree.destination();
		const withNested = this.#view.nested.checked;
		this.#view.submitting = true;
		this.#view.error = null;
		this.#submitButton.setWaiting(true);
		this.#pickerSlot.inert = true;
		this.#pickedWhileSubmitting = false;

		let result = null;
		try
		{
			result = this.#many
				? await this.#submitMany(destination, withNested)
				: await this.#options.moveUseCase.moveTo(
					this.#options.doc,
					destination,
					this.#singleMoveOptions(withNested),
				)
			;
		}
		catch (error)
		{
			result = { moved: false, error };
		}

		this.#view.submitting = false;
		this.#submitButton.setWaiting(false);
		this.#pickerSlot.inert = false;
		if (this.#closed)
		{
			this.#settleAfterExit(result, destination);

			return;
		}

		if (result?.dismissed === true)
		{
			this.close();

			return;
		}

		if (result?.moved)
		{
			this.#destination = destination ?? {};
			this.#revealing = this.#many ? null : this.#reveal(destination, result.path ?? null);
			this.#resolve(true);
			this.close();

			return;
		}

		this.#refuse(result?.error ?? null);
		if (this.#pickedWhileSubmitting && this.#picker)
		{
			this.#followPicker(this.#picker);
		}
	}

	// The window went while the move was on its way: what came of it is told all the same, once - by the window
	// for one article, by the caller for many. The focus is no longer the window's to hold: the moved article
	// is shown where it went, and the focus follows it only if the row it stood on went away with it.
	#settleAfterExit(result: Object | null, destination: MoveTargetDestination | null): void
	{
		const moved = result?.moved === true;
		if (!this.#many)
		{
			if (moved)
			{
				this.#destination = destination ?? {};
				this.#revealing = this.#reveal(destination, result.path ?? null);
				void this.#placeFocusAfterReveal(true, null, false);
				this.#announceMoved();
			}
			else
			{
				const content = Text.encode(this.#refusalMessage(result?.error ?? null));
				notifyError({ content, position: 'top-right' });
			}
		}

		this.#resolve(moved);
	}

	// The move of many is the caller's; its id is this page's, so that the push of it is known as such.
	#singleMoveOptions(withNested: boolean): { withNested: boolean, recorder?: Recorder }
	{
		const recorder = this.#options.recorder ?? null;

		return recorder === null ? { withNested } : { withNested, recorder };
	}

	async #submitMany(destination: MoveTargetDestination, withNested: boolean): Promise<MoveDocumentsSubmitResult>
	{
		const operations = this.#options.operations ?? null;
		const operationId = operations?.issue() ?? null;
		let result = null;
		try
		{
			result = await this.#options.onSubmit(destination, { withNested, operationId });
		}
		catch (error)
		{
			operations?.forget(operationId);

			throw error;
		}

		if (result?.moved)
		{
			operations?.settle(operationId);
		}
		else
		{
			operations?.forget(operationId);
		}

		return result;
	}

	// Shows the moved article in the sidebar where it went, if the sidebar has loaded the base it went to. Never
	// fails: the focus waits for it either way.
	#reveal(destination: Object | null, path: Object | null): Promise | null
	{
		const reveal = this.#options.moveUseCase?.reveal;
		if (!Type.isFunction(reveal) || destination === null)
		{
			return null;
		}

		this.#focusMoves = watchFocusMoves();

		return Promise.resolve()
			.then(() => reveal.call(this.#options.moveUseCase, this.#document.id, destination, path))
			.then(() => nextTick())
			.catch(() => {})
		;
	}

	// The window is gone: the focus it held goes where the move left the article, else back to the control
	// the window was opened from. The move is told once, by the window that made it.
	#giveFocusBack(): void
	{
		// A focus left inside the window that is going away is a lost one.
		if (this.#popup?.contains(document.activeElement) === true)
		{
			document.activeElement.blur();
		}

		const moved = this.#destination !== null;
		if (this.#revealing === null)
		{
			this.#placeFocus(moved, this.#heldFocus);
		}
		else
		{
			void this.#placeFocusAfterReveal(moved, document.activeElement);
		}

		// The move of many is told by the caller, along with what came of it.
		if (moved && !this.#many)
		{
			this.#announceMoved();
		}
	}

	#announceMoved(): void
	{
		const title = String(this.#options.doc?.title ?? '');
		LiveAnnouncer.announce(
			String(Loc.getMessage('NOTE_SIDEBAR_MOVE_DONE_ARIA', { '#TITLE#': title }) || ''),
			'polite',
		);
	}

	// The row is drawn in its new place only once its branches are read. The focus the window gave back
	// meanwhile is still the window's to move, and so is one the platform put back by its history, unless
	// the person has put it elsewhere - or has opened another window, which holds the focus of its own.
	async #placeFocusAfterReveal(moved: boolean, given: Element | null, held: boolean = this.#heldFocus): Promise<void>
	{
		const opened = windowCount;
		await this.#revealing;
		const active = document.activeElement;
		const putByPlatform = this.#focusMoves?.isPutByReader() === false;
		this.#focusMoves?.stop();
		this.#focusMoves = null;
		if (windowCount !== opened)
		{
			return;
		}

		const untouched = active === given
			|| !active
			|| active === document.body
			|| !active.isConnected
			|| putByPlatform
		;
		this.#placeFocus(moved, held && untouched);
	}

	#placeFocus(moved: boolean, force: boolean): void
	{
		const { opener = null, focusAfterMove = null } = this.#options;
		const placed = moved
			&& Type.isFunction(focusAfterMove)
			&& focusAfterMove(this.#destination, { force }) === true
		;
		const active = document.activeElement;
		const lost = !active || active === document.body || !active.isConnected;
		if (!placed && lost && opener instanceof HTMLElement && opener.isConnected)
		{
			opener.focus();
		}
	}

	#refusalMessage(error: Object | null): string
	{
		if (codesOf(error).includes(ACCESS_ESCALATION))
		{
			return phrase(this.#messages, 'moveAccessEscalation', 'NOTE_SIDEBAR_MOVE_ACCESS_ESCALATION');
		}

		return String(error?.message || phrase(this.#messages, 'errorGeneric', 'NOTE_SIDEBAR_ERROR_GENERIC'));
	}

	#refuse(error: Object | null): void
	{
		const codes = codesOf(error);
		this.#view.error = this.#refusalMessage(error);

		// The place is gone: it is no longer offered, and the level it stood in is read again.
		if (codes.some((code) => TARGET_GONE_CODES.has(code)))
		{
			const dropped = this.#tree.dropSelection();
			if (dropped !== null)
			{
				this.#tree.retry(dropped.parentId);
			}
		}

		this.#restoreFocus();
	}

	// The waiting button gave the focus up; once the refusal is on screen it goes back to the chosen place
	// (or the root of the base), unless the person has put it somewhere meanwhile.
	#restoreFocus(): void
	{
		nextTick(() => {
			const active = document.activeElement;
			const lost = !active || active === document.body || active.disabled === true || !active.isConnected;
			if (!this.#closed && lost)
			{
				this.#component.focusSelection({ force: true });
			}
		});
	}
}

/**
 * "Move article": the base and the parent the article goes to, picked in a window. Resolves with true
 * when the article was moved, false for every other way out. A window closed while the move is on its way
 * resolves once the move answers, with what came of it. One window at a time: opening another closes the
 * one on screen.
 */
export function openMoveDocumentDialog(options: MoveDocumentDialogOptions): Promise<boolean>
{
	closeMoveDocumentDialog();

	return new Promise((resolve) => {
		const opening = new MoveDocumentWindow(options, resolve);
		current = opening;
		opening.open();
	});
}

/**
 * "Move articles": the same window for many articles at once. The base they come from is open on its root,
 * nothing chosen; the move itself is `onSubmit`, and a refusal it reports keeps the window open. The window
 * resolves as it goes, false while a move is still on its way: what comes of that move is the caller's.
 */
export function openMoveDocumentsDialog(options: MoveDocumentDialogOptions): Promise<boolean>
{
	return openMoveDocumentDialog({ ...options, mode: 'many' });
}

export function closeMoveDocumentDialog(): void
{
	current?.close();
}
