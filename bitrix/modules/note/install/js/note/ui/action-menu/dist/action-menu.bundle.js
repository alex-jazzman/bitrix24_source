/* eslint-disable */
this.BX = this.BX || {};
this.BX.Note = this.BX.Note || {};
(function (exports, main_core, main_popup, note_ui_themeContext, ui_iconSet_api_vue, ui_vue3, note_ui_mobileBridge) {
	'use strict';

	const POPUP_CLASS = 'note-action-menu';
	const COMPACT_MODIFIER = '--compact';
	class ActionMenuService {
		#menu = null;
		#openKey = '';
		#onClose = null;
		#bindElement = null;
		#popupClass;
		#additionalClassName;
		#compact;
		constructor(options = {}) {
			this.#popupClass = main_core.Type.isStringFilled(options?.popupClass) ? options.popupClass : POPUP_CLASS;
			this.#additionalClassName = main_core.Type.isStringFilled(options?.additionalClassName) ? options.additionalClassName : '';
			// A denser look for menus opened from small controls: smaller type, tighter rows and icons.
			this.#compact = options?.compact === true;
		}
		destroy() {
			this.#openKey = '';
			this.#releaseBindElement();
			if (this.#menu) {
				this.#menu.destroy();
				this.#menu = null;
			}
			this.#notifyClose();
		}
		isOpen() {
			return this.#menu !== null;
		}
		close() {
			this.#menu?.close();
		}
		open(items, bindElement, options = {}) {
			if (!Array.isArray(items) || items.length === 0 || !bindElement) {
				return;
			}
			const key = main_core.Type.isStringFilled(options?.key) ? String(options.key) : '';
			if (key !== '' && this.#openKey === key) {
				this.destroy();
				return;
			}
			this.destroy();
			this.#openKey = key;
			this.#onClose = main_core.Type.isFunction(options?.onClose) ? options.onClose : null;

			// The element the menu hangs on is a menu button: it says so, and it says whether the menu is
			// open right now.
			this.#bindElement = bindElement;
			main_core.Dom.attr(bindElement, {
				'aria-haspopup': 'menu',
				'aria-expanded': 'true'
			});
			const popupClass = main_core.Type.isStringFilled(options?.popupClass) ? options.popupClass : this.#popupClass;
			const additionalClassName = main_core.Type.isStringFilled(options?.additionalClassName) ? options.additionalClassName : this.#additionalClassName;
			const menuId = `${popupClass}-${main_core.Text.getRandom()}`;
			const menuItems = items.map((item, index) => this.#isSeparator(item) ? this.#prepareSeparator(item) : this.#prepareItem(item, popupClass, `${menuId}-${index}`));
			const targetContainer = options?.targetContainer ?? document.body;
			const className = [popupClass, additionalClassName, this.#compact ? COMPACT_MODIFIER : ''].filter(name => name !== '').join(' ');
			const menuOptions = {
				// Outside the compatible mode the popup hears a click in the capture phase, so a click on a control
				// that stops its propagation (a chevron of a row) closes the menu too.
				compatibleMode: false,
				autoHide: true,
				closeByEsc: true,
				cacheable: false,
				offsetTop: main_core.Type.isNumber(options?.offsetTop) ? options.offsetTop : 9,
				className,
				targetContainer,
				designSystemContext: note_ui_themeContext.NoteThemeContext.getDesignSystemContext(),
				events: {
					onPopupClose: () => {
						this.#openKey = '';
						this.#menu = null;
						this.#releaseBindElement();
						this.#notifyClose();
					}
				}
			};

			// Only when asked for: without the option main.popup decides on the trap by the portal setting.
			if (main_core.Type.isBoolean(options?.focusTrap) || main_core.Type.isPlainObject(options?.focusTrap)) {
				menuOptions.focusTrap = options.focusTrap;
			}
			if (main_core.Type.isStringFilled(options?.ariaLabel)) {
				menuOptions.ariaLabel = options.ariaLabel;
			}
			this.#menu = main_popup.MenuManager.create(menuId, bindElement, menuItems, menuOptions);
			this.#menu?.show();
			this.#applyToggleAttributes(items, menuId);
			this.#applyCurrentAttributes(items, menuId);
			this.#mountCustomItems(items, menuId);
		}

		// A custom item (`element`) brings its own content - a row of buttons - and, through `onMount`, takes the row
		// of the menu it stands in once it exists: to say its role and to pass the focus on to its own controls.
		#mountCustomItems(items, menuId) {
			items.forEach((item, index) => {
				if (!(item?.element instanceof HTMLElement) || !main_core.Type.isFunction(item?.onMount)) {
					return;
				}
				const container = this.#menu?.getMenuItem(`${menuId}-${index}`)?.getLayout()?.item;
				if (container) {
					item.onMount(container);
				}
			});
		}
		#releaseBindElement() {
			if (this.#bindElement) {
				main_core.Dom.attr(this.#bindElement, 'aria-expanded', 'false');
				this.#bindElement = null;
			}
		}

		// Every way out of the menu reports once: `onPopupClose` covers Esc and a click outside, while
		// `destroy()` covers an item taken and the opener pressed again - popup destruction is silent.
		#notifyClose() {
			const onClose = this.#onClose;
			this.#onClose = null;
			onClose?.();
		}

		// A section break, not an item: main.popup renders it as an aria-hidden, non-focusable
		// <span class="popup-window-delimiter"> and skips every item attribute for it.
		#isSeparator(item) {
			return item?.separator === true;
		}

		// A break with a text is the caption of the section that follows: main.popup draws it as a
		// non-focusable, aria-hidden line of text.
		#prepareSeparator(item) {
			if (!main_core.Type.isStringFilled(item?.text)) {
				return {
					delimiter: true
				};
			}
			return {
				delimiter: true,
				text: String(item.text),
				className: main_core.Type.isStringFilled(item?.className) ? String(item.className) : ''
			};
		}

		// main.popup stamps role="menuitem" on every item after our own attrs are applied, so a
		// toggle item gets its checkbox semantics here, once the layout exists.
		// Separators keep their slot in the index so the ids stay aligned with the source list.
		#applyToggleAttributes(items, menuId) {
			items.forEach((item, index) => {
				if (!main_core.Type.isBoolean(item?.isSelected)) {
					return;
				}
				const container = this.#menu?.getMenuItem(`${menuId}-${index}`)?.getLayout()?.item;
				if (!container) {
					return;
				}
				container.setAttribute('role', 'menuitemcheckbox');
				container.setAttribute('aria-checked', item.isSelected ? 'true' : 'false');
			});
		}
		#applyCurrentAttributes(items, menuId) {
			items.forEach((item, index) => {
				if (item?.current !== true) {
					return;
				}
				this.#menu?.getMenuItem(`${menuId}-${index}`)?.getLayout()?.item?.setAttribute('aria-current', 'location');
			});
		}
		#prepareItem(item, popupClass, id) {
			const text = String(item?.text ?? '');
			const iconModifier = String(item?.iconModifier ?? '');
			const iconColor = main_core.Type.isStringFilled(item?.iconColor) ? String(item.iconColor) : '';
			const iconElement = item?.iconElement instanceof HTMLElement ? item.iconElement : null;
			const danger = Boolean(item?.danger);
			const onClick = main_core.Type.isFunction(item?.onClick) ? item.onClick : () => {};
			const testId = main_core.Type.isStringFilled(item?.testId) ? String(item.testId) : '';
			const title = main_core.Type.isStringFilled(item?.title) ? String(item.title) : '';
			// The very presence of the flag turns the item into a toggle; its value is the state.
			const isSelected = main_core.Type.isBoolean(item?.isSelected) ? item.isSelected : null;
			const baseClass = `${popupClass}-item`;
			const row = item?.element instanceof HTMLElement ? item.element : this.#renderItem(text, iconModifier, iconColor, iconElement, popupClass, testId, isSelected);
			const className = [baseClass, danger ? `${baseClass}--danger` : '', ...this.#applyLevel(item, row, popupClass)].filter(name => name !== '').join(' ');
			return {
				id,
				title,
				html: row,
				className,
				onclick: () => {
					this.destroy();
					onClick();
				}
			};
		}

		// A section of a list: the row is shifted by its depth, and the current one carries its label on the right.
		// Returns the modifiers of the item.
		#applyLevel(item, row, popupClass) {
			const modifiers = [];
			const baseClass = `${popupClass}-item`;
			if (main_core.Type.isNumber(item?.depth) && item.depth >= 0) {
				main_core.Dom.style(row, '--note-action-menu-depth', String(Math.floor(item.depth)));
				modifiers.push(`${baseClass}--level`);
			}
			if (item?.current === true) {
				// The state is said by aria-current, the label repeats it for the eye only.
				main_core.Dom.append(main_core.Dom.create('span', {
					props: {
						className: `${popupClass}-current`
					},
					attrs: {
						'aria-hidden': 'true'
					},
					text: String(item?.currentLabel ?? '')
				}), row);
				modifiers.push(`${baseClass}--current`);
			}
			return modifiers;
		}
		#renderItem(text, iconModifier, iconColor, iconElement, popupClass, testId, isSelected) {
			// The label is a name the user typed as often as a phrase: it goes in as text, never as markup.
			const textNode = main_core.Dom.create('span', {
				props: {
					className: `${popupClass}-text`
				},
				text: String(text || '')
			});
			const iconNode = isSelected === null ? iconElement ?? this.#renderIconSetIcon(iconModifier, iconColor, popupClass) : this.#renderCheck(isSelected, popupClass);
			// Identity for tests: an item is otherwise reachable only by its icon modifier
			// or its localised label, both of which drift.
			const row = main_core.Tag.render`
			<span class="${popupClass}-row">
				${textNode}
				${iconNode}
			</span>
		`;
			if (testId !== '') {
				row.dataset.testid = testId;
			}
			return row;
		}

		// An unchecked toggle keeps the slot: the label must not shift when the state flips.
		#renderCheck(isSelected, popupClass) {
			const checkClass = `${popupClass}-check`;
			if (!isSelected) {
				return main_core.Tag.render`<span class="${checkClass}" aria-hidden="true"></span>`;
			}
			return main_core.Tag.render`
			<span class="${checkClass}" aria-hidden="true">
				<span class="ui-icon-set --check-l"></span>
			</span>
		`;
		}
		#renderIconSetIcon(iconModifier, iconColor, popupClass) {
			const iconClass = iconModifier ? `ui-icon-set --${iconModifier} ${popupClass}-icon` : '';
			const iconStyle = iconColor ? `--ui-icon-set__icon-color: ${iconColor};` : '';
			return main_core.Tag.render`<span class="${iconClass}" style="${iconStyle}" aria-hidden="true"></span>`;
		}
	}

	const ActionMenuButton = {
		name: 'NoteActionMenuButton',
		components: {
			BIcon: ui_iconSet_api_vue.BIcon
		},
		props: {
			items: {
				type: Array,
				default: null
			},
			getItems: {
				type: Function,
				default: null
			},
			menuKey: {
				type: [String, Number],
				default: ''
			},
			popupClass: {
				type: String,
				default: 'note-action-menu'
			},
			size: {
				type: Number,
				default: 24
			},
			iconName: {
				type: String,
				default: ''
			},
			ariaLabel: {
				type: String,
				default: ''
			},
			testId: {
				type: String,
				default: ''
			},
			// Where the menu popup lives; the document body when not given.
			targetContainer: {
				default: null
			},
			// A service shared by several buttons: one open menu among them, the owner creates and
			// destroys it. Without it the button keeps a service of its own.
			service: {
				type: Object,
				default: null
			}
		},
		emits: ['open', 'close'],
		data() {
			return {
				expanded: false
			};
		},
		computed: {
			triggerIcon() {
				return main_core.Type.isStringFilled(this.iconName) ? this.iconName : ui_iconSet_api_vue.Outline.MORE_L;
			},
			triggerLabel() {
				if (main_core.Type.isStringFilled(this.ariaLabel)) {
					return this.ariaLabel;
				}
				return main_core.Loc.getMessage('NOTE_ACTION_MENU_TRIGGER_LABEL') || '';
			}
		},
		created() {
			this.ownsService = !this.service;
			this.menuService = this.ownsService ? ui_vue3.markRaw(new ActionMenuService({
				popupClass: this.popupClass
			})) : ui_vue3.markRaw(ui_vue3.toRaw(this.service));
			this.escapePressed = false;
			this.onDocumentKeydown = this.onDocumentKeydown.bind(this);
		},
		beforeUnmount() {
			// A shared service outlives the button, the menu hanging on it does not.
			if (this.ownsService || this.expanded) {
				this.menuService?.destroy?.();
			}
			this.releaseEscape();
			this.menuService = null;
		},
		methods: {
			onClick(event) {
				event?.stopPropagation?.();
				const target = event?.currentTarget;
				if (!(target instanceof HTMLElement)) {
					return;
				}
				const items = main_core.Type.isFunction(this.getItems) ? this.getItems() : this.items;
				if (!Array.isArray(items) || items.length === 0) {
					return;
				}
				const options = {
					key: String(this.menuKey || ''),
					popupClass: this.popupClass,
					// The menu of a button is reached from the keyboard whatever the portal setting of the focus trap:
					// without the trap main.popup leaves the focus on the button, and the arrows reach no item. With
					// it the keyboard lands on the first item, Escape brings the focus back to the button.
					focusTrap: {
						initialFocus: 'container'
					},
					onClose: () => this.onMenuClose()
				};
				if (this.targetContainer) {
					options.targetContainer = this.targetContainer;
				}
				this.escapePressed = false;
				this.menuService?.open(this.wrapItems(items), target, options);

				// The same press can just as well have closed an open menu, so the flag is taken
				// from the menu that is there now, not from the intent of the click.
				this.expanded = this.menuService?.isOpen() === true;
				if (this.expanded) {
					this.holdEscape();
				}
				this.$emit('open');
			},
			// An item taken leaves the focus on the removed menu, that is on the body: it goes back to the
			// trigger unless the action of the item has moved it on (a dialog, a field).
			wrapItems(items) {
				return items.map(item => {
					if (item?.separator === true) {
						return item;
					}
					return {
						...item,
						onClick: () => {
							if (main_core.Type.isFunction(item?.onClick)) {
								item.onClick();
							}
							this.restoreFocus();
						}
					};
				});
			},
			onMenuClose() {
				this.expanded = false;
				this.releaseEscape();
				if (this.escapePressed) {
					this.escapePressed = false;
					this.restoreFocus();
				}
				this.$emit('close');
			},
			restoreFocus() {
				const trigger = this.$el;
				if (!(trigger instanceof HTMLElement) || !trigger.isConnected) {
					return;
				}
				const active = document.activeElement;
				const isLost = !active || active === document.body || !active.isConnected || Boolean(active.closest?.(`.${this.popupClass}`));
				if (isLost) {
					trigger.focus();
				}
			},
			// The Escape of an open menu closes the menu only: the layer under it (the drawer of the
			// sidebar) skips a press already prevented. main.popup closes the menu on keyup.
			onDocumentKeydown(event) {
				if (event.key !== 'Escape' || !this.expanded) {
					return;
				}
				event.preventDefault();
				this.escapePressed = true;
			},
			holdEscape() {
				main_core.Event.unbind(document, 'keydown', this.onDocumentKeydown, true);
				main_core.Event.bind(document, 'keydown', this.onDocumentKeydown, true);
			},
			releaseEscape() {
				main_core.Event.unbind(document, 'keydown', this.onDocumentKeydown, true);
			}
		},
		// language=Vue
		template: `
		<button
			type="button"
			class="note-action-menu-trigger"
			:aria-label="triggerLabel"
			aria-haspopup="menu"
			:aria-expanded="expanded ? 'true' : 'false'"
			:data-testid="testId || null"
			@click="onClick"
		>
			<BIcon :name="triggerIcon" :size="size" />
		</button>
	`
	};

	// Web icon modifiers to the meaning names of the shell dictionary (NOTE_ICON_NAMES of note.ui.mobile-bridge).
	const MENU_SHEET_ICON_NAMES = new Map([['o-undo', 'restore'], ['o-trashcan', 'delete'], ['o-box-with-lid', 'archive'], ['o-settings', 'access'], ['edit-l', 'edit'], ['o-link', 'copy-link']]);
	function toSheetItem(item, index) {
		const sheetItem = {
			id: String(item.id ?? item.testId ?? `item-${index}`),
			title: item.text,
			destructive: Boolean(item.danger),
			disabled: Boolean(item.disabled)
		};
		const icon = MENU_SHEET_ICON_NAMES.get(item.iconModifier);
		if (icon) {
			sheetItem.icon = icon;
		}
		if (main_core.Type.isBoolean(item.isSelected)) {
			sheetItem.selected = item.isSelected;
		}
		return sheetItem;
	}

	/**
	 * The items of ActionMenuService as a native menu sheet: a separator starts a new section, the choice runs the
	 * same onClick as the web menu.
	 */
	function toMenuSheet(items, {
		title
	} = {}) {
		const handlers = new Map();
		const sections = [];
		let sectionIndex = 0;
		let sectionItems = [];
		const closeSection = () => {
			if (sectionItems.length > 0) {
				sections.push({
					id: `s${sectionIndex}`,
					items: sectionItems
				});
			}
			sectionIndex++;
			sectionItems = [];
		};
		(main_core.Type.isArray(items) ? items : []).forEach((item, index) => {
			if (!main_core.Type.isPlainObject(item)) {
				return;
			}
			if (item.separator === true) {
				closeSection();
				return;
			}
			if (main_core.Type.isArray(item.items)) {
				// eslint-disable-next-line no-console
				console.warn('Note action menu sheet: a submenu item is dropped', item);
				return;
			}
			if (!main_core.Type.isStringFilled(item.text)) {
				return;
			}
			const sheetItem = toSheetItem(item, index);
			sectionItems.push(sheetItem);
			if (!sheetItem.disabled && main_core.Type.isFunction(item.onClick)) {
				handlers.set(sheetItem.id, item.onClick);
			}
		});
		closeSection();
		const descriptor = {
			kind: 'menu',
			sections
		};
		if (main_core.Type.isStringFilled(title)) {
			descriptor.title = title;
		}
		return {
			descriptor,
			handlers
		};
	}

	/**
	 * Opens the items as a native sheet. False when the shell has no sheets: the caller opens the web menu then.
	 */
	async function openMenuSheet(items, options = {}, sheet = note_ui_mobileBridge.NoteNativeSheet) {
		if (!sheet.isAvailable()) {
			return false;
		}
		const {
			descriptor,
			handlers
		} = toMenuSheet(items, options);
		const choice = await sheet.open(descriptor);
		if (main_core.Type.isPlainObject(choice) && main_core.Type.isStringFilled(choice.itemId)) {
			handlers.get(choice.itemId)?.();
		}
		return true;
	}

	/**
	 * Asks the question as a native confirm sheet, the one the rows of the tree ask with. Only the confirm
	 * item counts as consent; a closed sheet is a refusal. Null when the shell has no sheets: the caller asks
	 * with its web dialog then. `value` is the state of the toggle, when one was offered.
	 */
	async function openConfirmSheet({
		title = '',
		message = '',
		confirmLabel = '',
		destructive = false,
		toggle = null
	}, sheet = note_ui_mobileBridge.NoteNativeSheet) {
		if (!sheet.isAvailable()) {
			return null;
		}
		const toggleSpec = toggle ? {
			label: String(toggle.label || ''),
			value: Boolean(toggle.value)
		} : null;
		const choice = await sheet.open({
			kind: 'confirm',
			title: String(title || ''),
			confirm: {
				message: String(message || ''),
				toggle: toggleSpec,
				confirmLabel: String(confirmLabel || title || ''),
				destructive: Boolean(destructive)
			}
		});
		const confirmed = choice?.itemId === 'confirm';
		return {
			confirmed,
			value: confirmed && toggleSpec ? Boolean(choice.value) : Boolean(toggleSpec?.value)
		};
	}

	exports.ActionMenuButton = ActionMenuButton;
	exports.ActionMenuService = ActionMenuService;
	exports.openConfirmSheet = openConfirmSheet;
	exports.openMenuSheet = openMenuSheet;
	exports.toMenuSheet = toMenuSheet;

})(this.BX.Note.Ui = this.BX.Note.Ui || {}, BX, BX.Main, BX.Note.Ui, BX.UI.IconSet, BX.Vue3, BX.Note.Ui);
//# sourceMappingURL=action-menu.bundle.js.map
