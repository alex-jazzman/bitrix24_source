/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core, ui_buttons, ui_entitySelector, ui_system_dialog, note_ui_themeContext) {
	'use strict';

	// The application root sets note-mobile from the server flag or the window width (note-app.js);
	// it names the layout of the page, never the mobile application.
	function isMobileLayout() {
		return main_core.Dom.hasClass(document.documentElement, 'note-mobile');
	}
	const ENTITY_ID = 'note-collection';
	/**
	 * Options of the entity dialog behind the selector. A preselected collection is read from the server like
	 * any other item: its caption, icon and access come from the provider, not from the caller.
	 */
	function buildCollectionDialogOptions(params = {}) {
		const allowCreateItem = params?.allowCreateItem === true;
		const options = {
			width: params?.width,
			height: params?.height,
			showAvatars: params?.showAvatars === true,
			popupOptions: {
				// Marker lets mobile.css trim this dropdown's width so its right edge lines up
				// with the input; the left tab-rail gutter of the EntitySelector search rail is
				// kept (inherited from the shared :has(.ui-selector-dialog) rule).
				className: `${note_ui_themeContext.NoteThemeContext.getDesignSystemContext()} note-collection-picker-dropdown`
			},
			entities: [{
				id: ENTITY_ID,
				dynamicLoad: true,
				dynamicSearch: true,
				options: {
					accessLevel: params?.accessLevel === 'view' ? 'view' : 'manage'
				}
			}],
			recentTabOptions: allowCreateItem ? undefined : {
				stubOptions: {
					title: main_core.Loc.getMessage('UI_SELECTOR_SEARCH_STUB_TITLE') || ''
				}
			},
			searchOptions: allowCreateItem ? {
				allowCreateItem: true,
				footerOptions: {
					label: String(params?.createFooterLabel || '')
				}
			} : undefined,
			events: params?.events
		};
		const preselectedId = Number(params?.preselectedCollection?.id);
		if (Number.isInteger(preselectedId) && preselectedId > 0) {
			options.preselectedItems = [[ENTITY_ID, preselectedId]];
		}
		return options;
	}
	/**
	 * Single source of truth for the "note-collection" TagSelector look & wiring.
	 * Creates the container node immediately; the TagSelector itself is built lazily
	 * on the first `applyTheme()` call so it is constructed once the node is attached
	 * to the DOM (correct width, mobile-safe dropdown height).
	 */
	function createCollectionSelector(options = {}) {
		const placeholder = String(options?.placeholder || '');
		const accessLevel = options?.accessLevel === 'view' ? 'view' : 'manage';
		const mobileDropdownHeight = Number(options?.mobileDropdownHeight) || 280;
		const desktopDropdownHeight = Number(options?.desktopDropdownHeight) || 340;
		const allowCreateItem = Boolean(options?.allowCreateItem);
		const createFooterLabel = String(options?.createFooterLabel || '');
		const onItemCreateAsync = main_core.Type.isFunction(options?.onItemCreateAsync) ? options.onItemCreateAsync : null;
		const confirmAfterCreate = Boolean(options?.confirmAfterCreate);
		const showAvatars = Boolean(options?.showAvatars);
		const onSelectionChange = main_core.Type.isFunction(options?.onSelectionChange) ? options.onSelectionChange : () => {};
		const preselectedCollection = options?.preselectedCollection ?? null;
		const node = main_core.Tag.render`
		<div
			class="note-collection-picker__selector"
			data-testid="note-collection-picker-selector"
		></div>
	`;
		let selector = null;
		const build = () => {
			if (selector) {
				return;
			}
			const isMobile = isMobileLayout();
			const targetWidth = node.offsetWidth || 432;
			const dialogEvents = {
				onLoad: () => {
					const entityDialog = main_core.Type.isFunction(selector?.getDialog) ? selector.getDialog() : null;
					const hasAvailableCollections = entityDialog && main_core.Type.isFunction(entityDialog.getEntityItems) && entityDialog.getEntityItems(ENTITY_ID).length > 0;
					if (!entityDialog || allowCreateItem || hasAvailableCollections) {
						return;
					}
					const emptyState = entityDialog.getRecentTab()?.getStub()?.getOuterContainer?.();
					if (emptyState) {
						emptyState.dataset.testid = 'note-collection-picker-empty';
					}
				}
			};
			if (allowCreateItem && onItemCreateAsync) {
				// Inline create via SearchTabFooter — backend auto-assigns LEVEL_MODERATE to creator.
				dialogEvents['Search:onItemCreateAsync'] = event => {
					const name = String(event?.getData()?.searchQuery?.getQuery?.() || '').trim();
					if (name === '') {
						return Promise.resolve();
					}
					return Promise.resolve(onItemCreateAsync(name)).then(created => {
						if (!confirmAfterCreate) {
							return created;
						}
						const id = Number(created?.id);
						if (!Number.isInteger(id) || id <= 0) {
							return created;
						}
						selector.addTag({
							id,
							entityId: ENTITY_ID,
							title: String(created?.title || name),
							animate: false
						});
						const entityDialog = main_core.Type.isFunction(selector.getDialog) ? selector.getDialog() : null;
						if (entityDialog && main_core.Type.isFunction(entityDialog.hide)) {
							setTimeout(() => entityDialog.hide(), 0);
						}
						return created;
					});
				};
			}
			selector = new ui_entitySelector.TagSelector({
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
					preselectedCollection
				}),
				events: {
					onAfterTagAdd: () => onSelectionChange(),
					onAfterTagRemove: () => onSelectionChange(),
					onAfterTagsClear: () => onSelectionChange()
				}
			});
			note_ui_themeContext.NoteThemeContext.applyToTagSelector(selector);
			selector.renderTo(node);
			node.dataset.testid = 'note-collection-picker-selector';

			// The preselected tag arrives before rendering, when the add caption is not refreshed yet.
			if (selector.getTags().length > 0) {
				selector.toggleAddButtonCaption();
			}
			const entityDialog = main_core.Type.isFunction(selector.getDialog) ? selector.getDialog() : null;
			if (entityDialog) {
				note_ui_themeContext.NoteThemeContext.themeEntitySelector(entityDialog);
				const createFooter = allowCreateItem ? entityDialog.getSearchTab()?.getFooter?.() : null;
				const createAction = createFooter?.getContainer?.();
				if (createAction) {
					createAction.dataset.testid = 'note-collection-picker-create';
				}
			}
		};
		return {
			node,
			getSelectedCollection() {
				if (!selector || !main_core.Type.isFunction(selector.getTags)) {
					return null;
				}
				const tags = selector.getTags();
				if (!Array.isArray(tags) || tags.length !== 1) {
					return null;
				}
				const tag = tags[0];
				const id = Number(tag?.id ?? tag?.entityId ?? 0);
				if (!Number.isInteger(id) || id <= 0) {
					return null;
				}
				return {
					id,
					title: String(tag?.title || tag?.searchable || '')
				};
			},
			// Builds the selector on first call (node is attached by now), then themes it.
			applyTheme() {
				build();
			},
			destroy() {
				if (!selector) {
					return;
				}
				const entityDialog = main_core.Type.isFunction(selector.getDialog) ? selector.getDialog() : null;
				if (entityDialog && main_core.Type.isFunction(entityDialog.hide)) {
					entityDialog.hide();
				}
				if (main_core.Type.isFunction(selector.destroy)) {
					selector.destroy();
				}
				selector = null;
			}
		};
	}
	/**
	 * Full "pick a collection" dialog for the plain pickers (create / orphan restore / move).
	 * Resolves with the chosen collection, or null on cancel/close.
	 */
	function openCollectionPicker(options = {}) {
		const title = String(options?.title || '');
		const description = String(options?.description || '');
		const placeholder = String(options?.placeholder || '');
		const primaryLabel = String(options?.primaryLabel || '');
		const cancelLabel = String(options?.cancelLabel || main_core.Loc.getMessage('NOTE_COLLECTION_PICKER_CANCEL') || '');
		const accessLevel = options?.accessLevel === 'view' ? 'view' : 'manage';
		const canCreateCollection = Boolean(options?.canCreateCollection);
		const createFooterLabel = String(options?.createFooterLabel || '');
		const onCreateCollection = main_core.Type.isFunction(options?.onCreateCollection) ? options.onCreateCollection : null;
		const confirmAfterCreate = Boolean(options?.confirmAfterCreate);
		const mobileDropdownHeight = Number(options?.mobileDropdownHeight) || 280;
		const signal = options?.signal ?? null;
		if (signal?.aborted) {
			return Promise.resolve(null);
		}
		return new Promise(resolve => {
			let isResolved = false;
			let primaryButton = null;
			const finish = value => {
				if (isResolved) {
					return;
				}
				isResolved = true;
				resolve(value);
			};
			const updatePrimaryState = () => {
				if (primaryButton) {
					primaryButton.setDisabled(picker.getSelectedCollection() === null);
				}
			};
			const onItemCreateAsync = canCreateCollection && onCreateCollection ? name => Promise.resolve(onCreateCollection(name)).then(created => {
				const id = Number(created?.id);
				if (!Number.isInteger(id) || id <= 0) {
					return;
				}
				const collectionTitle = String(created?.title || name);
				const createdCollection = {
					id,
					title: collectionTitle
				};
				if (!confirmAfterCreate) {
					// Defer hide so SearchTabFooter's post-emit chain can finish first.
					setTimeout(() => {
						finish({
							collectionId: id,
							collectionTitle
						});
						dialog.hide();
					}, 0);
				}
				return createdCollection;
			}) : null;
			const picker = createCollectionSelector({
				placeholder,
				accessLevel,
				mobileDropdownHeight,
				allowCreateItem: canCreateCollection,
				createFooterLabel,
				onItemCreateAsync,
				confirmAfterCreate,
				onSelectionChange: () => updatePrimaryState()
			});
			const textNode = main_core.Tag.render`<div class="note-collection-picker__text"></div>`;
			textNode.textContent = description;
			const content = main_core.Tag.render`
			<div class="note-collection-picker__content">
				${description === '' ? '' : textNode}
				${picker.node}
			</div>
		`;
			primaryButton = new ui_buttons.Button({
				text: primaryLabel,
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.FILLED,
				useAirDesign: true,
				disabled: true,
				// Identity for tests: otherwise reachable only via ui.system.dialog internals.
				dataset: {
					testid: 'note-collection-picker-submit'
				},
				onclick: () => {
					const selected = picker.getSelectedCollection();
					if (!selected) {
						return;
					}
					finish({
						collectionId: selected.id,
						collectionTitle: selected.title
					});
					dialog.hide();
				}
			});
			const cancelButton = new ui_buttons.Button({
				text: cancelLabel,
				size: ui_buttons.ButtonSize.LARGE,
				style: ui_buttons.AirButtonStyle.PLAIN,
				useAirDesign: true,
				dataset: {
					testid: 'note-collection-picker-cancel'
				},
				onclick: () => {
					finish(null);
					dialog.hide();
				}
			});
			const dialog = new ui_system_dialog.Dialog({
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
						main_core.Event.unbind(signal, 'abort', onAbort);
						picker.destroy();
						finish(null);
					}
				}
			});
			const onAbort = () => {
				finish(null);
				dialog.hide();
			};
			main_core.Event.bind(signal, 'abort', onAbort);
			note_ui_themeContext.NoteThemeContext.themeDialog(dialog, content);
			dialog.show();
		});
	}

	exports.createCollectionSelector = createCollectionSelector;
	exports.openCollectionPicker = openCollectionPicker;

})(this.BX.Note.Ui = this.BX.Note.Ui || {}, BX, BX.UI, BX.UI.EntitySelector, BX.UI.System, BX.Note.Ui);
//# sourceMappingURL=collection-picker.bundle.js.map
