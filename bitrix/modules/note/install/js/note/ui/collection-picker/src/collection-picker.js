import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { TagSelector } from 'ui.entity-selector';
import { Dialog } from 'ui.system.dialog';
import { NoteThemeContext } from 'note.ui.theme-context';

// The application root sets note-mobile from the server flag or the window width (note-app.js);
// it names the layout of the page, never the mobile application.
function isMobileLayout(): boolean
{
	return Dom.hasClass(document.documentElement, 'note-mobile');
}

const ENTITY_ID = 'note-collection';

export type CollectionSelectorOptions = {
	placeholder?: string,
	accessLevel?: 'view' | 'manage',
	mobileDropdownHeight?: number,
	desktopDropdownHeight?: number,
	allowCreateItem?: boolean,
	createFooterLabel?: string,
	onItemCreateAsync?: (name: string) => Promise,
	// Selects the created collection instead of completing the host flow.
	confirmAfterCreate?: boolean,
	showAvatars?: boolean,
	// Fired whenever the tag selection changes (add/remove/clear). Lets the host
	// dialog keep its confirm button state in sync with the current selection.
	onSelectionChange?: () => void,
	// Shown as chosen from the start. The caller knows both the id and the title, so nothing is
	// requested to draw it.
	preselectedCollection?: { id: number, title: string } | null,
};

export type CollectionDialogOptionsParams = {
	width?: number,
	height?: number,
	showAvatars?: boolean,
	accessLevel?: 'view' | 'manage',
	allowCreateItem?: boolean,
	createFooterLabel?: string,
	events?: { [string]: Function },
	preselectedCollection?: { id: number, title: string } | null,
};

/**
 * Options of the entity dialog behind the selector. A preselected collection is read from the server like
 * any other item: its caption, icon and access come from the provider, not from the caller.
 */
export function buildCollectionDialogOptions(params: CollectionDialogOptionsParams = {}): Object
{
	const allowCreateItem = params?.allowCreateItem === true;
	const options: Object = {
		width: params?.width,
		height: params?.height,
		showAvatars: params?.showAvatars === true,
		popupOptions: {
			// Marker lets mobile.css trim this dropdown's width so its right edge lines up
			// with the input; the left tab-rail gutter of the EntitySelector search rail is
			// kept (inherited from the shared :has(.ui-selector-dialog) rule).
			className: `${NoteThemeContext.getDesignSystemContext()} note-collection-picker-dropdown`,
		},
		entities: [
			{
				id: ENTITY_ID,
				dynamicLoad: true,
				dynamicSearch: true,
				options: { accessLevel: params?.accessLevel === 'view' ? 'view' : 'manage' },
			},
		],
		recentTabOptions: allowCreateItem
			? undefined
			: {
				stubOptions: {
					title: Loc.getMessage('UI_SELECTOR_SEARCH_STUB_TITLE') || '',
				},
			},
		searchOptions: allowCreateItem
			? {
				allowCreateItem: true,
				footerOptions: {
					label: String(params?.createFooterLabel || ''),
				},
			}
			: undefined,
		events: params?.events,
	};

	const preselectedId = Number(params?.preselectedCollection?.id);
	if (Number.isInteger(preselectedId) && preselectedId > 0)
	{
		options.preselectedItems = [[ENTITY_ID, preselectedId]];
	}

	return options;
}

export type CollectionSelector = {
	node: HTMLElement,
	getSelectedCollection: () => { id: number, title: string } | null,
	applyTheme: () => void,
	destroy: () => void,
};

/**
 * Single source of truth for the "note-collection" TagSelector look & wiring.
 * Creates the container node immediately; the TagSelector itself is built lazily
 * on the first `applyTheme()` call so it is constructed once the node is attached
 * to the DOM (correct width, mobile-safe dropdown height).
 */
export function createCollectionSelector(options: CollectionSelectorOptions = {}): CollectionSelector
{
	const placeholder = String(options?.placeholder || '');
	const accessLevel = options?.accessLevel === 'view' ? 'view' : 'manage';
	const mobileDropdownHeight = Number(options?.mobileDropdownHeight) || 280;
	const desktopDropdownHeight = Number(options?.desktopDropdownHeight) || 340;
	const allowCreateItem = Boolean(options?.allowCreateItem);
	const createFooterLabel = String(options?.createFooterLabel || '');
	const onItemCreateAsync = Type.isFunction(options?.onItemCreateAsync) ? options.onItemCreateAsync : null;
	const confirmAfterCreate = Boolean(options?.confirmAfterCreate);
	const showAvatars = Boolean(options?.showAvatars);
	const onSelectionChange = Type.isFunction(options?.onSelectionChange) ? options.onSelectionChange : () => {};
	const preselectedCollection = options?.preselectedCollection ?? null;

	const node = Tag.render`
		<div
			class="note-collection-picker__selector"
			data-testid="note-collection-picker-selector"
		></div>
	`;

	let selector = null;

	const build = () => {
		if (selector)
		{
			return;
		}

		const isMobile = isMobileLayout();
		const targetWidth = node.offsetWidth || 432;

		const dialogEvents: { [string]: Function } = {
			onLoad: () => {
				const entityDialog = Type.isFunction(selector?.getDialog) ? selector.getDialog() : null;
				const hasAvailableCollections = entityDialog
					&& Type.isFunction(entityDialog.getEntityItems)
					&& entityDialog.getEntityItems(ENTITY_ID).length > 0
				;

				if (!entityDialog || allowCreateItem || hasAvailableCollections)
				{
					return;
				}

				const emptyState = entityDialog.getRecentTab()?.getStub()?.getOuterContainer?.();
				if (emptyState)
				{
					emptyState.dataset.testid = 'note-collection-picker-empty';
				}
			},
		};
		if (allowCreateItem && onItemCreateAsync)
		{
			// Inline create via SearchTabFooter — backend auto-assigns LEVEL_MODERATE to creator.
			dialogEvents['Search:onItemCreateAsync'] = (event) => {
				const name = String(event?.getData()?.searchQuery?.getQuery?.() || '').trim();
				if (name === '')
				{
					return Promise.resolve();
				}

				return Promise.resolve(onItemCreateAsync(name)).then((created) => {
					if (!confirmAfterCreate)
					{
						return created;
					}

					const id = Number(created?.id);
					if (!Number.isInteger(id) || id <= 0)
					{
						return created;
					}

					selector.addTag({
						id,
						entityId: ENTITY_ID,
						title: String(created?.title || name),
						animate: false,
					});

					const entityDialog = Type.isFunction(selector.getDialog) ? selector.getDialog() : null;
					if (entityDialog && Type.isFunction(entityDialog.hide))
					{
						setTimeout(() => entityDialog.hide(), 0);
					}

					return created;
				});
			};
		}

		selector = new TagSelector({
			multiple: false,
			tagLimit: 1,
			placeholder,
			dialogOptions: buildCollectionDialogOptions({
				width: targetWidth,
				height: isMobile ? mobileDropdownHeight : desktopDropdownHeight,
				showAvatars,
				accessLevel,
				allowCreateItem,
				createFooterLabel,
				events: dialogEvents,
				preselectedCollection,
			}),
			events: {
				onAfterTagAdd: () => onSelectionChange(),
				onAfterTagRemove: () => onSelectionChange(),
				onAfterTagsClear: () => onSelectionChange(),
			},
		});

		NoteThemeContext.applyToTagSelector(selector);
		selector.renderTo(node);
		node.dataset.testid = 'note-collection-picker-selector';

		// The preselected tag arrives before rendering, when the add caption is not refreshed yet.
		if (selector.getTags().length > 0)
		{
			selector.toggleAddButtonCaption();
		}

		const entityDialog = Type.isFunction(selector.getDialog) ? selector.getDialog() : null;
		if (entityDialog)
		{
			NoteThemeContext.themeEntitySelector(entityDialog);

			const createFooter = allowCreateItem ? entityDialog.getSearchTab()?.getFooter?.() : null;
			const createAction = createFooter?.getContainer?.();
			if (createAction)
			{
				createAction.dataset.testid = 'note-collection-picker-create';
			}
		}
	};

	return {
		node,

		getSelectedCollection(): { id: number, title: string } | null
		{
			if (!selector || !Type.isFunction(selector.getTags))
			{
				return null;
			}

			const tags = selector.getTags();
			if (!Array.isArray(tags) || tags.length !== 1)
			{
				return null;
			}

			const tag = tags[0];
			const id = Number(tag?.id ?? tag?.entityId ?? 0);
			if (!Number.isInteger(id) || id <= 0)
			{
				return null;
			}

			return {
				id,
				title: String(tag?.title || tag?.searchable || ''),
			};
		},

		// Builds the selector on first call (node is attached by now), then themes it.
		applyTheme(): void
		{
			build();
		},

		destroy(): void
		{
			if (!selector)
			{
				return;
			}

			const entityDialog = Type.isFunction(selector.getDialog) ? selector.getDialog() : null;
			if (entityDialog && Type.isFunction(entityDialog.hide))
			{
				entityDialog.hide();
			}

			if (Type.isFunction(selector.destroy))
			{
				selector.destroy();
			}

			selector = null;
		},
	};
}

export type CollectionPickerResult = {
	collectionId: number,
	collectionTitle: string,
} | null;

export type CollectionPickerOptions = {
	title: string,
	description?: string,
	placeholder?: string,
	primaryLabel: string,
	cancelLabel?: string,
	accessLevel?: 'view' | 'manage',
	canCreateCollection?: boolean,
	createFooterLabel?: string,
	// Resolves the created collection for immediate completion or explicit confirmation.
	onCreateCollection?: (name: string) => Promise<{ id: number, title: string } | null>,
	// Keeps the picker open with the created collection selected.
	confirmAfterCreate?: boolean,
	mobileDropdownHeight?: number,
	// Aborting closes the picker the way its cancel button does.
	signal?: AbortSignal,
};

/**
 * Full "pick a collection" dialog for the plain pickers (create / orphan restore / move).
 * Resolves with the chosen collection, or null on cancel/close.
 */
export function openCollectionPicker(options: CollectionPickerOptions = {}): Promise<CollectionPickerResult>
{
	const title = String(options?.title || '');
	const description = String(options?.description || '');
	const placeholder = String(options?.placeholder || '');
	const primaryLabel = String(options?.primaryLabel || '');
	const cancelLabel = String(options?.cancelLabel || Loc.getMessage('NOTE_COLLECTION_PICKER_CANCEL') || '');
	const accessLevel = options?.accessLevel === 'view' ? 'view' : 'manage';
	const canCreateCollection = Boolean(options?.canCreateCollection);
	const createFooterLabel = String(options?.createFooterLabel || '');
	const onCreateCollection = Type.isFunction(options?.onCreateCollection) ? options.onCreateCollection : null;
	const confirmAfterCreate = Boolean(options?.confirmAfterCreate);
	const mobileDropdownHeight = Number(options?.mobileDropdownHeight) || 280;
	const signal = options?.signal ?? null;

	if (signal?.aborted)
	{
		return Promise.resolve(null);
	}

	return new Promise((resolve) => {
		let isResolved = false;
		let primaryButton = null;

		const finish = (value) => {
			if (isResolved)
			{
				return;
			}

			isResolved = true;
			resolve(value);
		};

		const updatePrimaryState = () => {
			if (primaryButton)
			{
				primaryButton.setDisabled(picker.getSelectedCollection() === null);
			}
		};

		const onItemCreateAsync = (canCreateCollection && onCreateCollection)
			? (name) => Promise.resolve(onCreateCollection(name)).then((created) => {
				const id = Number(created?.id);
				if (!Number.isInteger(id) || id <= 0)
				{
					return;
				}

				const collectionTitle = String(created?.title || name);
				const createdCollection = { id, title: collectionTitle };
				if (!confirmAfterCreate)
				{
					// Defer hide so SearchTabFooter's post-emit chain can finish first.
					setTimeout(() => {
						finish({ collectionId: id, collectionTitle });
						dialog.hide();
					}, 0);
				}

				return createdCollection;
			})
			: null
		;

		const picker = createCollectionSelector({
			placeholder,
			accessLevel,
			mobileDropdownHeight,
			allowCreateItem: canCreateCollection,
			createFooterLabel,
			onItemCreateAsync,
			confirmAfterCreate,
			onSelectionChange: () => updatePrimaryState(),
		});

		const textNode = Tag.render`<div class="note-collection-picker__text"></div>`;
		textNode.textContent = description;

		const content = Tag.render`
			<div class="note-collection-picker__content">
				${description === '' ? '' : textNode}
				${picker.node}
			</div>
		`;

		primaryButton = new Button({
			text: primaryLabel,
			size: ButtonSize.LARGE,
			style: AirButtonStyle.FILLED,
			useAirDesign: true,
			disabled: true,
			// Identity for tests: otherwise reachable only via ui.system.dialog internals.
			dataset: { testid: 'note-collection-picker-submit' },
			onclick: () => {
				const selected = picker.getSelectedCollection();
				if (!selected)
				{
					return;
				}

				finish({ collectionId: selected.id, collectionTitle: selected.title });
				dialog.hide();
			},
		});

		const cancelButton = new Button({
			text: cancelLabel,
			size: ButtonSize.LARGE,
			style: AirButtonStyle.PLAIN,
			useAirDesign: true,
			dataset: { testid: 'note-collection-picker-cancel' },
			onclick: () => {
				finish(null);
				dialog.hide();
			},
		});

		const dialog = new Dialog({
			title,
			content,
			hasOverlay: true,
			overlay: true,
			width: 480,
			centerButtons: [primaryButton, cancelButton],
			events: {
				onAfterShow: () => {
					picker.applyTheme();
					updatePrimaryState();
				},
				onHide: () => {
					Event.unbind(signal, 'abort', onAbort);
					picker.destroy();
					finish(null);
				},
			},
		});

		const onAbort = () => {
			finish(null);
			dialog.hide();
		};
		Event.bind(signal, 'abort', onAbort);

		NoteThemeContext.themeDialog(dialog, content);
		dialog.show();
	});
}
