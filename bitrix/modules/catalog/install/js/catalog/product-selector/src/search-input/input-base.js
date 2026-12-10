import { ProductModel } from 'catalog.product-model';
import { ProductSelector } from 'catalog.product-selector';
import { ajax, Cache, Dom, Event, Loc, Runtime, Tag, Text, Type } from 'main.core';
import { BaseEvent } from 'main.core.events';
import { Dialog, Item } from 'ui.entity-selector';
import { DialogMode } from './dialog-mode';
import { SelectorErrorCode } from '../selector-error-code';

export class ProductSearchInputBase
{
	model: ProductModel;
	selector: ProductSelector;
	cache = new Cache.MemoryCache();

	constructor(id, options = {})
	{
		this.options = options;

		this.id = id || Text.getRandom();
		this.selector = options.selector;
		if (!(this.selector instanceof ProductSelector))
		{
			throw new TypeError('Product selector instance not found.');
		}

		this.model = options.model || {};
		this.isEnabledDetailLink = options.isEnabledDetailLink;
		this.inputName = options.inputName || ProductSelector.INPUT_FIELD_NAME;
		this.loadedSelectedItem = null;

		this.clickNameInputHandler = this.handleClickNameInput.bind(this);
		this.searchInDialogHandler = Runtime.debounce(this.searchInDialog, 500, this);
		this.nameInputBlurHandler = this.#handleNameInputBlur.bind(this);
		this.nameInputKeyDownHandler = this.handleNameInputKeyDown.bind(this);
		this.comboboxKeyDownHandler = this.#handleComboboxKeyDown.bind(this);
		this.iconsSwitchingOnNameInputHandler = this.#handleIconsSwitchingOnNameInput.bind(this);
		this.nameInputChangeHandler = this.#handleNameInputChange.bind(this);
	}

	layout(): HTMLElement
	{
		this.#clearInputCache();
		const block = Tag.render`<div class="ui-ctl ui-ctl-w100 ui-ctl-after-icon"></div>`;

		// Icons are absolutely positioned to the right of the field, so they must follow it in the
		// DOM as well: otherwise Tab reaches them before the input they belong to (2.4.3).
		Dom.append(this.getNameBlock(), block);

		this.toggleIcon(this.getClearIcon(), 'none');
		Dom.append(this.getClearIcon(), block);

		if (this.isSearchEnabled())
		{
			if (this.selector.isProductSearchEnabled())
			{
				this.#initHasDialogItems();
			}

			this.toggleIcon(
				this.getSearchIcon(),
				Type.isStringFilled(this.getFilledValue()) ? 'none' : 'block',
			);
			Dom.append(this.getSearchIcon(), block);

			Event.bind(this.getNameInput(), 'click', this.clickNameInputHandler);
			Event.bind(this.getNameInput(), 'input', this.searchInDialogHandler);
			Event.bind(this.getNameInput(), 'blur', this.nameInputBlurHandler);
			Event.bind(this.getNameInput(), 'keydown', this.comboboxKeyDownHandler);
			Event.bind(this.getNameInput(), 'keydown', this.nameInputKeyDownHandler);

			this.dialogMode = this.model.isCatalogExisted()
				? DialogMode.SHOW_PRODUCT_ITEM
				: DialogMode.SHOW_RECENT
			;
		}

		if (this.showDetailLink() && Type.isStringFilled(this.getValue()))
		{
			this.toggleIcon(this.getClearIcon(), 'none');
			this.toggleIcon(this.getSearchIcon(), 'none');
			this.toggleIcon(this.#getArrowIcon(), 'block');
			Dom.append(this.#getArrowIcon(), block);
		}

		Event.bind(this.getNameInput(), 'click', this.iconsSwitchingOnNameInputHandler);
		Event.bind(this.getNameInput(), 'input', this.iconsSwitchingOnNameInputHandler);
		Event.bind(this.getNameInput(), 'change', this.nameInputChangeHandler);

		return block;
	}

	getId(): string
	{
		return this.id;
	}

	getField(fieldName): string
	{
		return this.model.getField(fieldName);
	}

	getValue(): string
	{
		return this.getField(this.inputName);
	}

	getFilledValue(): string
	{
		return this.getNameInput().value || '';
	}

	getSearchQuery(): string
	{
		return this.getFilledValue().trim();
	}

	isSearchQueryEmpty(): boolean
	{
		return this.getSearchQuery() === '';
	}

	isSearchEnabled(): boolean
	{
		return Boolean(this.options.isSearchEnabled);
	}

	toggleIcon(icon, value): void
	{
		if (Type.isDomNode(icon))
		{
			Dom.style(icon, 'display', value);
		}
	}

	getNameBlock(): HTMLElement
	{
		return this.cache.remember('nameBlock', () => {
			return Tag.render`
				<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
					${this.getNameTag()}
					${this.getNameInput()}
					${this.#getHiddenNameInput()}
				</div>
			`;
		});
	}

	getNameTag(): ?HTMLElement
	{
		return null;
	}

	getNameInput(): HTMLInputElement
	{
		return this.cache.remember('nameInput', () => {
			const input = Tag.render`
				<input type="text"
					class="ui-ctl-element ui-ctl-textbox"
					data-testid="catalog-product-selector-${Text.encode(this.inputName.toLowerCase())}-input"
					autocomplete="off"
					data-name="${Text.encode(this.inputName)}"
					value="${Text.encode(this.getValue())}"
					placeholder="${Text.encode(this.getPlaceholder())}"
					title="${Text.encode(this.getValue())}"
					onchange="${this.#handleNameInputHiddenChange.bind(this)}"
				>
			`;

			const accessibleName = this.getPlaceholder();
			if (Type.isStringFilled(accessibleName))
			{
				input.setAttribute('aria-label', accessibleName);
			}

			if (this.isSearchEnabled())
			{
				input.setAttribute('role', 'combobox');
				input.setAttribute('aria-expanded', 'false');
				input.setAttribute('aria-autocomplete', 'list');
			}

			if (this.selector.getConfig('SELECTOR_INPUT_DISABLED', false))
			{
				Dom.addClass(input, 'ui-ctl-disabled');
				input.setAttribute('disabled', true);
			}

			return input;
		});
	}

	getClearIcon(): HTMLElement
	{
		return this.cache.remember('closeIcon', () => {
			return Tag.render`
				<button
					type="button"
					class="ui-ctl-after ui-ctl-icon-clear"
					aria-label="${Loc.getMessage('CATALOG_SELECTOR_CLEAR_ICON_LABEL')}"
					onclick="${this.handleClearIconClick.bind(this)}"
					onkeydown="${this.handleIconKeyDown.bind(this)}"
				></button>
			`;
		});
	}

	showDetailLink(): boolean
	{
		return this.isEnabledDetailLink;
	}

	handleNameInputKeyDown(event: KeyboardEvent): void
	{}

	#handleComboboxKeyDown(event: KeyboardEvent): void
	{
		if (event.key === 'ArrowDown' && (event.altKey || !this.#isDialogOpen()))
		{
			event.preventDefault();
			if (!this.#isDialogOpen())
			{
				this.showItems();
			}

			return;
		}

		if (event.key === 'Enter' && this.#isDialogOpen())
		{
			// the list is open: Enter picks an item and must not submit the form
			event.preventDefault();
		}
	}

	#isDialogOpen(): boolean
	{
		return this.cache.has('dialog') && this.getDialog().isOpen();
	}

	#setExpanded(expanded: boolean, popupContainer: ?HTMLElement = null): void
	{
		const input = this.getNameInput();
		if (input.getAttribute('role') !== 'combobox')
		{
			return;
		}

		input.setAttribute('aria-expanded', expanded ? 'true' : 'false');
		if (expanded && Type.isStringFilled(popupContainer?.id))
		{
			input.setAttribute('aria-controls', popupContainer.id);
		}
	}

	clearErrors(): void
	{
		const errors = this.model.getErrorCollection().getErrors();
		for (const code in errors)
		{
			if (ProductSelector.ErrorCodes.getCodes().includes(code))
			{
				this.model.getErrorCollection().removeError(code);
			}
		}
	}

	focusName(): void
	{
		requestAnimationFrame(() => this.getNameInput().focus());
	}

	focusNameImmediately(): void
	{
		this.getNameInput().focus();
	}

	removeSpotlight(): void
	{}

	removeQrAuth(): void
	{}

	destroy(): void
	{
		Event.unbind(this.getNameInput(), 'click', this.clickNameInputHandler);
		Event.unbind(this.getNameInput(), 'input', this.searchInDialogHandler);
		Event.unbind(this.getNameInput(), 'blur', this.nameInputBlurHandler);
		Event.unbind(this.getNameInput(), 'keydown', this.nameInputKeyDownHandler);
		Event.unbind(this.getNameInput(), 'keydown', this.comboboxKeyDownHandler);
		Event.unbind(this.getNameInput(), 'click', this.iconsSwitchingOnNameInputHandler);
		Event.unbind(this.getNameInput(), 'input', this.iconsSwitchingOnNameInputHandler);
		Event.unbind(this.getNameInput(), 'change', this.nameInputChangeHandler);
	}

	showItems(): void
	{
		if (this.getFilledValue() === '')
		{
			this.showPreselectedItems();

			return;
		}

		if (!this.model.isCatalogExisted() || this.dialogMode !== DialogMode.SHOW_PRODUCT_ITEM)
		{
			this.searchInDialog();

			return;
		}

		this.#showSelectedItem();
	}

	showPreselectedItems(): void
	{
		if (!this.selector.isProductSearchEnabled())
		{
			return;
		}

		this.dialogMode = DialogMode.SHOW_RECENT;
		const dialog = this.getDialog();
		this.loadPreselectedItems();

		dialog.selectFirstTab();
		dialog.show();
		this.#hideFooter();
	}

	isFooterHidable(): boolean
	{
		return true;
	}

	/**
	 * @abstract
	 */
	searchInDialog(): void
	{
		throw new Error('Method "searchInDialog" should be overridden');
	}

	/**
	 * @abstract
	 */
	handleClickNameInput(): void
	{
		throw new Error('Method "handleClickNameInput" should be overridden');
	}

	/**
	 * @abstract
	 */
	getPlaceholder(): string
	{
		throw new Error('Method "getPlaceholder" should be overridden');
	}

	getDialog(): Dialog
	{
		return this.cache.remember('dialog', () => {
			return new Dialog(this.getDialogParams());
		});
	}

	getDialogParams(): Object
	{
		const entity = {
			id: 'product',
			options: {
				iblockId: this.model.getIblockId(),
				basePriceId: this.model.getBasePriceId(),
				currency: this.model.getCurrency(),
			},
			dynamicLoad: true,
			dynamicSearch: true,
		};
		const restrictedProductTypes = this.selector.getConfig('RESTRICTED_PRODUCT_TYPES', null);
		if (!Type.isNil(restrictedProductTypes))
		{
			entity.options.restrictedProductTypes = restrictedProductTypes;
		}

		return {
			id: `${this.id}_product`,
			height: 300,
			width: Math.max(this.getNameInput()?.offsetWidth, 565),
			context: 'catalog-products',
			targetNode: this.getNameInput(),
			enableSearch: false,
			multiple: false,
			dropdownMode: true,
			// Keep DOM focus on the name input while the dropdown loads/updates.
			// Explicit `false` is deterministic regardless of the `useFocusTrapInDialogs` flag.
			popupOptions: {
				focusTrap: false,
			},
			recentTabOptions: {
				stub: true,
				stubOptions: {
					title: Tag.message`${'CATALOG_SELECTOR_RECENT_TAB_STUB_TITLE'}`,
				},
			},
			entities: [entity],
			events: {
				'Item:onSelect': this.onProductSelect.bind(this),
				...this.getComboboxEvents(),
			},
		};
	}

	// Keeps aria-expanded / aria-controls of the combobox input in sync with the dialog.
	getComboboxEvents(): Object
	{
		return {
			onShow: (event: BaseEvent) => {
				this.#setExpanded(true, event.getTarget().getPopup().getPopupContainer());
				this.onDialogShow(event);
			},
			onHide: () => this.#setExpanded(false),
		};
	}

	onDialogShow(event: BaseEvent): void
	{}

	/**
	 * @abstract
	 */
	getOnProductSelectConfig(item: Item): Object
	{
		throw new Error('Method "getOnProductSelectConfig" should be overridden');
	}

	onProductSelect(event: BaseEvent): void
	{
		const item = event.getData().item;

		item.getDialog().getTargetNode().value = item.getTitle();
		this.toggleIcon(this.getSearchIcon(), 'none');
		this.clearErrors();
		if (this.selector)
		{
			this.selector.onProductSelect(
				item.getId(),
				this.getOnProductSelectConfig(item),
			);

			this.selector.clearLayout();
			this.selector.layout();

			// Return focus to the name input of the freshly rendered row (Q-2):
			// the catalog tears down the old row DOM and draws a new one on select.
			// The focus is moved in the same task, before anything else can take the lost focus.
			this.selector.focusNameImmediately();
		}

		this.dialogMode = DialogMode.SHOW_PRODUCT_ITEM;
		this.loadedSelectedItem = item;
		this.cache.delete('dialog');
	}

	onChangeValue(value: string): void
	{
		this.getNameInput().title = value;
		this.getNameInput().value = value;
	}

	handleClearIconClick(event: UIEvent): void
	{
		this.clear();

		event.stopPropagation();
		event.preventDefault();
	}

	clear(): void
	{
		this.selector.emit('onBeforeClear', {
			selectorId: this.selector.getId(),
			rowId: this.selector.getRowId(),
		});

		this.loadedSelectedItem = null;
		if (this.selector.isProductSearchEnabled() && !this.model.isEmpty())
		{
			this.selector.clearState();
			this.selector.clearLayout();
			this.selector.layout();
		}
		else
		{
			const newValue = '';
			this.toggleIcon(this.getClearIcon(), 'none');
			this.onChangeValue(newValue);
		}

		this.selector.focusName();

		this.selector.emit('onClear', {
			selectorId: this.selector.getId(),
			rowId: this.selector.getRowId(),
		});
	}

	#handleIconsSwitchingOnNameInput(event: UIEvent): void
	{
		this.#applyActiveFieldIcons();
	}

	// Icon set shown while the name input itself holds focus: clear for a filled field,
	// search for an empty one, never the detail link.
	#applyActiveFieldIcons(): void
	{
		this.toggleIcon(this.#getArrowIcon(), 'none');

		if (Type.isStringFilled(this.getFilledValue()))
		{
			this.toggleIcon(this.getClearIcon(), 'block');
			this.toggleIcon(this.getSearchIcon(), 'none');
		}
		else
		{
			this.toggleIcon(this.getClearIcon(), 'none');
			if (this.isSearchEnabled())
			{
				this.toggleIcon(this.getSearchIcon(), 'block');
			}
		}
	}

	// main.ui.grid's inline editor listens for Enter on the custom cell and preventDefault()s it to
	// trigger a grid save, which also kills native activation of the icons. Keep the key from
	// reaching it; the browser then activates the button or link on its own.
	handleIconKeyDown(event: KeyboardEvent): void
	{
		if (event.key === 'Enter' || event.key === ' ' || event.key === 'Spacebar')
		{
			event.stopPropagation();
		}
	}

	#initHasDialogItems(): void
	{
		if (!Type.isNil(this.selector.getConfig('EXIST_DIALOG_ITEMS')))
		{
			return;
		}

		if (!this.selector.getModel().isEmpty())
		{
			this.selector.setConfig('EXIST_DIALOG_ITEMS', true);

			return;
		}

		// is null, that not send ajax
		this.selector.setConfig('EXIST_DIALOG_ITEMS', false);

		const dialog = this.getDialog();
		if (dialog.hasDynamicLoad())
		{
			this.loadPreselectedItems();
			dialog.subscribeOnce('onLoad', () => {
				if (dialog.getPreselectedItems().length > 1)
				{
					this.selector.setConfig('EXIST_DIALOG_ITEMS', true);
				}
			});
		}
		else
		{
			this.selector.setConfig('EXIST_DIALOG_ITEMS', true);
		}
	}

	#hideFooter(): void
	{
		if (this.isFooterHidable())
		{
			this.getDialog().getFooter()?.hide();
		}
	}

	#handleNameInputChange(event: UIEvent): void
	{
		const value = event.target.value;
		this.onChangeValue(value);
	}

	#clearInputCache(): void
	{
		this.destroy();
		this.cache.delete('dialog');
		this.cache.delete('nameBlock');
		this.cache.delete('nameInput');
		this.cache.delete('hiddenNameInput');
	}

	loadPreselectedItems(): void
	{
		const dialog = this.getDialog();

		if (dialog.isLoading())
		{
			return;
		}

		dialog.removeItems();
		dialog.loadState = 'UNSENT';
		this.loadedSelectedItem = null;

		dialog.load();
	}

	#showSelectedItem(): void
	{
		const dialog = this.getDialog();

		dialog.removeItems();

		new Promise((resolve, reject) => {
			if (!Type.isNil(this.loadedSelectedItem))
			{
				resolve();

				return;
			}

			dialog.showLoader();
			ajax.runAction(
				'catalog.productSelector.getSkuSelectorItem',
				{
					json: {
						id: this.selector.getModel().getSkuId(),
						options: {
							iblockId: this.model.getIblockId(),
							basePriceId: this.model.getBasePriceId(),
							currency: this.model.getCurrency(),
						},
					},
				},
			)
				.then((response) => {
					dialog.hideLoader();
					this.loadedSelectedItem = null;
					if (Type.isObject(response.data) && !dialog.isLoading())
					{
						this.loadedSelectedItem = dialog.addItem(response.data);
					}
					resolve();
				})
				.catch((error) => reject(error));
		})
			.then(() => {
				if (Type.isNil(this.loadedSelectedItem))
				{
					this.searchInDialog();
				}
				else
				{
					dialog.setPreselectedItems([this.selector.getModel().getSkuId()]);
					dialog.getRecentTab().getRootNode().addItem(this.loadedSelectedItem);
					dialog.selectFirstTab();
					this.#hideFooter();
				}
			})
			.catch((error) => console.error(error));

		dialog.getPopup().show();
		this.#hideFooter();
	}

	#handleNameInputHiddenChange(event: UIEvent)
	{
		this.#getHiddenNameInput().value = event.target.value;
	}

	#handleSearchIconClick(event: UIEvent): void
	{
		this.searchInDialog();
		this.focusName();

		event.stopPropagation();
		event.preventDefault();
	}

	#handleNameInputBlur(event: UIEvent): void
	{
		// timeout to toggle clear icon handler while cursor is inside of name input
		setTimeout(() => this.#settleIcons(), 200);

		if (this.isSearchEnabled() && this.selector.isEnabledEmptyProductError())
		{
			setTimeout(() => {
				if (
					this.#isCurrentSearchInput()
					&& !this.selector.inProcess()
					&& (
						this.model.isEmpty()
						|| !Type.isStringFilled(this.getFilledValue())
					)
				)
				{
					this.model.getErrorCollection().setError(
						SelectorErrorCode.NOT_SELECTED_PRODUCT,
						this.selector.getEmptySelectErrorMessage(),
					);

					this.selector.layoutErrors();
				}
			}, 200);
		}
	}

	// The icons share one absolute slot, so exactly one of them may be visible. If the user tabbed
	// onto an icon, keep it and settle the field only after it loses focus: display:none on a
	// focused node would drop keyboard focus to <body>.
	#settleIcons(): void
	{
		const focusedIcon = [this.getClearIcon(), this.getSearchIcon(), this.#getArrowIcon()]
			.find((icon) => Type.isDomNode(icon) && icon.isConnected && icon === document.activeElement)
		;

		if (focusedIcon)
		{
			Event.bindOnce(focusedIcon, 'blur', () => setTimeout(() => this.#settleIcons(), 0));

			return;
		}

		// Focus came back into the field itself (Shift+Tab off an icon): keep the editing icons.
		if (this.getNameInput() === document.activeElement)
		{
			this.#applyActiveFieldIcons();

			return;
		}

		this.toggleIcon(this.getClearIcon(), 'none');

		if (this.showDetailLink() && Type.isStringFilled(this.getValue()))
		{
			if (this.isSearchEnabled())
			{
				this.toggleIcon(this.getSearchIcon(), 'none');
			}
			this.toggleIcon(this.#getArrowIcon(), 'block');

			return;
		}

		this.toggleIcon(this.#getArrowIcon(), 'none');
		if (this.isSearchEnabled())
		{
			this.toggleIcon(
				this.getSearchIcon(),
				Type.isStringFilled(this.getFilledValue()) ? 'none' : 'block',
			);
		}
	}

	#isCurrentSearchInput(): boolean
	{
		return this.selector.searchInput === this;
	}

	#getHiddenNameInput(): HTMLInputElement
	{
		return this.cache.remember('hiddenNameInput', () => {
			return Tag.render`
				<input
				 	type="hidden"
					name="${Text.encode(this.inputName)}"
					value="${Text.encode(this.getValue())}"
				>
			`;
		});
	}

	#getArrowIcon(): HTMLElement
	{
		return this.cache.remember('arrowIcon', () => {
			return Tag.render`
				<a
					href="${Text.encode(this.model.getDetailPath())}"
					target="_blank"
					class="ui-ctl-after ui-ctl-icon-forward"
					aria-label="${Loc.getMessage('CATALOG_SELECTOR_DETAIL_LINK_LABEL')}"
					onkeydown="${this.handleIconKeyDown.bind(this)}"
				>
			`;
		});
	}

	getSearchIcon(): HTMLElement
	{
		return this.cache.remember('searchIcon', () => {
			return Tag.render`
				<button
					type="button"
					class="ui-ctl-after ui-ctl-icon-search"
					aria-label="${Loc.getMessage('CATALOG_SELECTOR_SEARCH_ICON_LABEL')}"
					onclick="${this.#handleSearchIconClick.bind(this)}"
					onkeydown="${this.handleIconKeyDown.bind(this)}"
				></button>
			`;
		});
	}
}
