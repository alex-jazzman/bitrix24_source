import
{
	Dom,
	Event,
	Loc,
	Tag,
	Type,
}
	from 'main.core';
import { Dialog } from 'ui.entity-selector';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';

import { TypeMode } from '../model/navigation-snapshot.ts';
const TYPE_ENTITY_ID = 'crm-timeline-navigation-type';
const TECHNICAL_ITEM_ID = 'technical';
const RETRY_ITEM_ID = 'retry';
const RETRY_ITEM_CLASS = 'crm-timeline-navigation-types-picker__retry-item';
const TYPES_PICKER_POPUP_CLASS = 'crm-timeline-navigation-types-picker';
const PICKER_HEADER_CLASS = 'crm-timeline-navigation-picker-header';
const PICKER_WIDTH = 310;
const PICKER_VIEWPORT_GAP = 12;

export class TypeSelector
{
	#dialog = null;
	#options;
	#syncing = false;
	#rows = [];
	#rowKeys = new Map();
	#selected = [];
	#technicalPresent = false;
	#mode = TypeMode.Only;
	#modeButtons = [];
	#loading = false;
	#error = null;
	#contentSignature = '';
	#opening = false;
	#dialogShown = false;
	#pendingArrowDown = false;
	#earlyKeyDownBound = false;
	#renderObserver = null;
	#scrollContent = null;
	#scrollMutationObserver = null;
	#scrollResizeObserver = null;
	#scrollFrame = null;
	#pendingContentFit = false;
	#contentFitReady = false;
	#expectedContentItemTestIds = new Set();
	#resizeBound = false;
	#viewportResizeObserver = null;
	#lastViewportWidth = null;
	#lastDialogWidth = null;
	#lastDialogMaxHeight = null;

	constructor(options)
	{
		this.#options = options;
	}

	setState({ rows, selected, technicalPresent, typeMode, loading, error })
	{
		const normalizedMode = typeMode === TypeMode.Except ? TypeMode.Except : TypeMode.Only;
		this.#rows = rows;
		this.#selected = [...selected];
		this.#technicalPresent = technicalPresent;
		this.#mode = normalizedMode;
		this.#loading = loading;
		this.#error = error;

		const signature = JSON.stringify(
			{
				rows: rows.map((row) => [row.key, row.icon, this.#keys(row)]),
				technicalPresent,
				error: Boolean(error),
			},
		);
		const contentChanged = signature !== this.#contentSignature;
		if (this.#dialog && contentChanged)
		{
			this.#pendingContentFit = this.#dialog.isOpen();
			this.#contentFitReady = false;
			this.#rebuildItems();
		}

		this.#contentSignature = signature;
		this.#sync();
		this.#paintMode();
		this.#updateLoader();
		this.#flushPendingArrowDown();
	}

	toggle(targetNode)
	{
		const dialog = this.#getDialog(targetNode);
		if (dialog.isOpen())
		{
			this.#resetPendingNavigation();
			dialog.hide();

			return false;
		}

		dialog.setTargetNode(targetNode);
		this.#fitDialogToViewport();
		this.#bindResize();
		this.#opening = true;
		this.#dialogShown = false;
		this.#bindEarlyKeyDown();
		dialog.show();
		this.#sync();
		this.#updateLoader();
		this.#flushPendingArrowDown();

		return true;
	}

	hide()
	{
		this.#resetPendingNavigation();
		this.#dialog?.hide();
	}

	isOpen()
	{
		return this.#dialog?.isOpen() === true;
	}

	destroy()
	{
		this.#resetPendingNavigation();
		this.#stopObservingScroll();
		this.#unbindResize();
		this.#dialog?.destroy();
		this.#dialog = null;
	}

	#getDialog(targetNode)
	{
		if (this.#dialog)
		{
			return this.#dialog;
		}

		this.#dialog = new Dialog(
			{
				targetNode,
				multiple: true,
				enableSearch: false,
				showAvatars: true,
				hideOnSelect: false,
				hideOnDeselect: false,
				dropdownMode: true,
				header: this.#buildHeaderNode(),
				headerOptions: { containerClass: PICKER_HEADER_CLASS },
				offsetTop: 0,
				compactView: true,
				width: PICKER_WIDTH,
				ariaLabel: Loc.getMessage('CRM_TIMELINE_NAV_TYPES_ARIA_DIALOG'),
				popupOptions:
				{
					className: TYPES_PICKER_POPUP_CLASS,
					events:
					{
						onBeforeAdjustPosition: (event) => this.#handleBeforeAdjustPosition(event),
					},
				},
				entities: [{ id: TYPE_ENTITY_ID }],
				items: this.#buildItems(),
				events:
				{
					onShow: () => {
						this.#opening = false;
						this.#dialogShown = true;
						this.#unbindEarlyKeyDown();
						this.#observeScroll();
						this.#bindResize();
						this.#fitDialogToViewport();
						this.#flushPendingArrowDown();
					},
					'Item:onSelect': (event) => this.#handleSelect(event),
					'Item:onDeselect': (event) => this.#handleDeselect(event),
					onHide: () => {
						this.#resetPendingNavigation();
						this.#stopObservingScroll();
						this.#unbindResize();
						this.#options.onHide?.();
					},
				},
			},
		);
		this.#decorateRetryItem();

		return this.#dialog;
	}

	#handleBeforeAdjustPosition(event)
	{
		const viewportWidth = document.documentElement.clientWidth;
		const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
		const scrollLeft = window.pageXOffset;
		const scrollTop = window.pageYOffset;
		const dialogWidth = this.#dialog.getWidth();
		const popupHeight = this.#dialog.getPopup().getPopupContainer().offsetHeight;
		const minLeft = scrollLeft + PICKER_VIEWPORT_GAP;
		const maxLeft = scrollLeft + viewportWidth - PICKER_VIEWPORT_GAP - dialogWidth;
		const minTop = scrollTop + PICKER_VIEWPORT_GAP;
		const maxTop = Math.max(
			minTop,
			scrollTop + viewportHeight - PICKER_VIEWPORT_GAP - popupHeight,
		);

		// eslint-disable-next-line no-param-reassign
		event.left = Math.min(Math.max(event.left, minLeft), maxLeft);
		// eslint-disable-next-line no-param-reassign
		event.top = Math.min(Math.max(event.top, minTop), maxTop);
	}

	#handleResize = () => {
		this.#fitDialogToViewport();
	};

	#fitDialogToViewport(forceAdjust = false)
	{
		if (!this.#dialog)
		{
			return;
		}

		const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
		const viewportHeight = document.documentElement.clientHeight || window.innerHeight;
		const availableWidth = Math.max(1, viewportWidth - PICKER_VIEWPORT_GAP * 2);
		const dialogWidth = Math.min(PICKER_WIDTH, availableWidth);
		const dialogNode = this.#dialog.getContainer();
		const popupNode = this.#dialog.getPopup().getPopupContainer();
		const popupChromeHeight = Math.max(0, popupNode.offsetHeight - dialogNode.offsetHeight);
		const dialogMaxHeight = Math.max(
			1,
			viewportHeight - PICKER_VIEWPORT_GAP * 2 - popupChromeHeight,
		);
		let layoutChanged = false;
		if (this.#lastDialogMaxHeight !== dialogMaxHeight)
		{
			Dom.style(
				dialogNode,
				'--crm-timeline-navigation-types-dialog-max-height',
				`${dialogMaxHeight}px`,
			);
			this.#lastDialogMaxHeight = dialogMaxHeight;
			layoutChanged = true;
		}

		if (this.#lastViewportWidth !== viewportWidth || this.#lastDialogWidth !== dialogWidth)
		{
			this.#lastViewportWidth = viewportWidth;
			this.#lastDialogWidth = dialogWidth;
			this.#dialog.setWidth(dialogWidth);
			layoutChanged = true;
		}

		if (layoutChanged || forceAdjust)
		{
			this.#dialog.adjustPosition();
		}
	}

	#bindResize()
	{
		if (this.#resizeBound)
		{
			return;
		}

		Event.bind(window, 'resize', this.#handleResize);
		if (Type.isFunction(window.ResizeObserver))
		{
			this.#viewportResizeObserver = new ResizeObserver(this.#handleResize);
			this.#viewportResizeObserver.observe(document.documentElement);
		}

		this.#resizeBound = true;
	}

	#unbindResize()
	{
		if (!this.#resizeBound)
		{
			return;
		}

		Event.unbind(window, 'resize', this.#handleResize);
		this.#viewportResizeObserver?.disconnect();
		this.#viewportResizeObserver = null;
		this.#lastViewportWidth = null;
		this.#lastDialogWidth = null;
		this.#lastDialogMaxHeight = null;
		this.#resizeBound = false;
	}

	#buildHeaderNode()
	{
		const onlyText = Loc.getMessage('CRM_TIMELINE_NAV_TYPES_ALL');
		const exceptText = Loc.getMessage('CRM_TIMELINE_NAV_TYPES_MODE_EXCEPT');
		this.#modeButtons = [
			{ mode: TypeMode.Only, button: this.#buildModeButton(TypeMode.Only, onlyText, 'right') },
			{ mode: TypeMode.Except, button: this.#buildModeButton(TypeMode.Except, exceptText, 'left') },
		];
		this.#paintMode();

		const segment = Tag.render`
			<div
				class="crm-tl-nav-picker-mode__segment"
				role="radiogroup"
				aria-label="${onlyText} / ${exceptText}"
			></div>
		`;
		this.#modeButtons.forEach(({ button }) => Dom.append(button.render(), segment));

		return Tag.render`<div class="crm-tl-nav-picker-mode">${segment}</div>`;
	}

	#buildModeButton(mode, text, joinedSide)
	{
		return new Button(
			{
				text,
				useAirDesign: true,
				size: ButtonSize.SMALL,
				style: AirButtonStyle.OUTLINE_NO_ACCENT,
				noCaps: true,
				removeRightCorners: joinedSide === 'right',
				removeLeftCorners: joinedSide === 'left',
				props:
				{
					type: 'button',
					role: 'radio',
				},
				onclick: () => this.#handleModeClick(mode),
			},
		);
	}

	#paintMode()
	{
		this.#modeButtons.forEach(({ mode, button }) => {
			const checked = mode === this.#mode;
			button.setStyle(checked ? AirButtonStyle.SELECTION : AirButtonStyle.OUTLINE_NO_ACCENT);
			Dom.attr(button.getContainer(), 'aria-checked', checked ? 'true' : 'false');
		});
	}

	#handleModeClick(mode)
	{
		if (mode !== this.#mode)
		{
			this.#options.onModeChange?.(mode);
		}
	}

	#handleEarlyKeyDown = (event) => {
		if (
			event.key !== 'ArrowDown'
			|| this.#dialogShown
			|| (!this.#opening && !this.isOpen())
			|| event.metaKey
			|| event.ctrlKey
			|| event.altKey
		)
		{
			return;
		}

		this.#pendingArrowDown = true;
		event.preventDefault();
	};

	#bindEarlyKeyDown()
	{
		if (this.#earlyKeyDownBound)
		{
			return;
		}

		Event.bind(document, 'keydown', this.#handleEarlyKeyDown, true);
		this.#earlyKeyDownBound = true;
	}

	#unbindEarlyKeyDown()
	{
		if (!this.#earlyKeyDownBound)
		{
			return;
		}

		Event.unbind(document, 'keydown', this.#handleEarlyKeyDown, true);
		this.#earlyKeyDownBound = false;
	}

	#resetPendingNavigation()
	{
		this.#opening = false;
		this.#dialogShown = false;
		this.#pendingArrowDown = false;
		this.#unbindEarlyKeyDown();
		this.#stopObservingRenderedItems();
	}

	#flushPendingArrowDown()
	{
		if (!this.#pendingArrowDown || !this.#dialogShown || !this.isOpen())
		{
			return;
		}

		const itemNode = this.#dialog.focusOnFirstNode();
		const container = itemNode?.getOuterContainer();
		if (!container?.isConnected)
		{
			this.#observeRenderedItems();

			return;
		}

		this.#stopObservingRenderedItems();
		container.tabIndex = 0;
		container.focus();
		this.#pendingArrowDown = false;
	}

	#observeRenderedItems()
	{
		if (this.#renderObserver || !this.#dialog)
		{
			return;
		}

		this.#renderObserver = new MutationObserver(() => this.#flushPendingArrowDown());
		this.#renderObserver.observe(this.#dialog.getContainer(), { childList: true, subtree: true });
	}

	#stopObservingRenderedItems()
	{
		this.#renderObserver?.disconnect();
		this.#renderObserver = null;
	}

	#handleScroll = () => {
		this.#updateScrollFades();
	};

	#observeScroll()
	{
		const content = this.#dialog
			?.getContainer()
			.querySelector('.ui-selector-tab-content-active');
		if (!content)
		{
			this.#scheduleScrollFades();

			return;
		}

		if (content === this.#scrollContent)
		{
			this.#scheduleScrollFades();

			return;
		}

		this.#stopObservingScroll();
		this.#scrollContent = content;
		Event.bind(content, 'scroll', this.#handleScroll);

		this.#scrollMutationObserver = new MutationObserver((records) => {
			if (this.#pendingContentFit && this.#hasExpectedRenderedContent(records))
			{
				this.#contentFitReady = true;
			}
			this.#scheduleScrollFades();
		});
		this.#scrollMutationObserver.observe(content, { childList: true, subtree: true });

		if (Type.isFunction(window.ResizeObserver))
		{
			this.#scrollResizeObserver = new ResizeObserver(() => this.#scheduleScrollFades());
			this.#scrollResizeObserver.observe(content);
		}

		this.#scheduleScrollFades();
	}

	#scheduleScrollFades()
	{
		if (this.#scrollFrame !== null)
		{
			return;
		}

		this.#scrollFrame = requestAnimationFrame(() => {
			this.#scrollFrame = null;
			if (!this.#scrollContent)
			{
				this.#observeScroll();

				return;
			}

			if (this.#contentFitReady)
			{
				this.#pendingContentFit = false;
				this.#contentFitReady = false;
				this.#expectedContentItemTestIds.clear();
				if (this.isOpen())
				{
					this.#fitDialogToViewport(true);
				}
			}

			this.#updateScrollFades();
		});
	}

	#updateScrollFades()
	{
		if (!this.#scrollContent)
		{
			return;
		}

		const content = this.#scrollContent;
		const { scrollTop, scrollHeight, clientHeight, parentElement: viewport } = content;
		const canScrollUp = scrollTop > 1;
		const canScrollDown = scrollTop + clientHeight < scrollHeight - 1;
		(canScrollUp ? Dom.addClass : Dom.removeClass)(content, '--scroll-fade-top');
		(canScrollDown ? Dom.addClass : Dom.removeClass)(content, '--scroll-fade-bottom');
		(canScrollUp ? Dom.addClass : Dom.removeClass)(viewport, '--scroll-shadow-top');
		(canScrollDown ? Dom.addClass : Dom.removeClass)(viewport, '--scroll-shadow-bottom');
	}

	#stopObservingScroll()
	{
		if (this.#scrollContent)
		{
			Event.unbind(this.#scrollContent, 'scroll', this.#handleScroll);
			Dom.removeClass(this.#scrollContent, '--scroll-fade-top');
			Dom.removeClass(this.#scrollContent, '--scroll-fade-bottom');
			Dom.removeClass(this.#scrollContent.parentElement, '--scroll-shadow-top');
			Dom.removeClass(this.#scrollContent.parentElement, '--scroll-shadow-bottom');
		}

		this.#scrollMutationObserver?.disconnect();
		this.#scrollResizeObserver?.disconnect();
		if (this.#scrollFrame !== null)
		{
			cancelAnimationFrame(this.#scrollFrame);
		}

		this.#scrollContent = null;
		this.#scrollMutationObserver = null;
		this.#scrollResizeObserver = null;
		this.#scrollFrame = null;
		this.#pendingContentFit = false;
		this.#contentFitReady = false;
		this.#expectedContentItemTestIds.clear();
	}

	#rebuildItems()
	{
		const items = this.#buildItems();
		this.#expectedContentItemTestIds = this.#pendingContentFit
			? new Set(items.map((item) => `ui-selector-item-${TYPE_ENTITY_ID}-${item.id}`))
			: new Set()
		;
		this.#syncing = true;
		this.#dialog.removeItems();
		items.forEach((item) => this.#dialog.addItem(item));
		this.#decorateRetryItem();
		this.#syncing = false;
		if (this.#pendingContentFit && this.#expectedContentItemTestIds.size === 0)
		{
			this.#contentFitReady = true;
		}
		this.#scheduleScrollFades();
	}

	#decorateRetryItem()
	{
		const retryItem = this.#dialog.getItem({ id: RETRY_ITEM_ID, entityId: TYPE_ENTITY_ID });
		retryItem?.getNodes().forEach((node) => {
			Dom.addClass(node.getOuterContainer(), RETRY_ITEM_CLASS);
		});
	}

	#hasExpectedRenderedContent(records)
	{
		const itemSelector = '[data-testid^="ui-selector-item-"].ui-selector-item-box';
		const hasAddedItem = records.some((record) => [...record.addedNodes].some((node) => (
			node.nodeType === Node.ELEMENT_NODE
			&& (node.matches(itemSelector) || node.querySelector(itemSelector))
		)));
		if (!hasAddedItem)
		{
			return false;
		}

		const renderedItemTestIds = new Set(
			[...this.#scrollContent.querySelectorAll(itemSelector)].map((item) => item.dataset.testid),
		);

		return renderedItemTestIds.size === this.#expectedContentItemTestIds.size
			&& [...this.#expectedContentItemTestIds].every((testId) => renderedItemTestIds.has(testId));
	}

	#buildItems()
	{
		this.#rowKeys = new Map();
		if (this.#error)
		{
			return [
				{
					id: RETRY_ITEM_ID,
					entityId: TYPE_ENTITY_ID,
					title: Loc.getMessage('CRM_TIMELINE_NAV_ERROR'),
					subtitle: Loc.getMessage('CRM_TIMELINE_NAV_RETRY'),
					link: '',
					tabs: 'recents',
					avatarOptions: { icon: 'o-refresh' },
				},
			];
		}

		const items = this.#rows.map((row, index) => {
			this.#rowKeys.set(row.key, this.#keys(row));

			return {
				id: row.key,
				entityId: TYPE_ENTITY_ID,
				title: row.title,
				link: '',
				sort: index,
				tabs: 'recents',
				avatarOptions: row.icon ? { icon: row.icon } : undefined,
			};
		});

		if (this.#technicalPresent || this.#selected.includes(TECHNICAL_ITEM_ID))
		{
			items.push(
				{
					id: TECHNICAL_ITEM_ID,
					entityId: TYPE_ENTITY_ID,
					title: Loc.getMessage('CRM_TIMELINE_NAV_TECHNICAL'),
					link: '',
					sort: 1000,
					tabs: 'recents',
					avatarOptions: { icon: 'o-info-circle' },
				},
			);
		}

		return items;
	}

	#keys(row)
	{
		return [row.key];
	}

	#sync()
	{
		if (!this.#dialog)
		{
			return;
		}

		this.#syncing = true;
		this.#dialog.getItems().forEach((item) => {
			const id = String(item.getId());
			if (id === RETRY_ITEM_ID)
			{
				return;
			}

			const selected = id === TECHNICAL_ITEM_ID
				? this.#selected.includes(TECHNICAL_ITEM_ID)
				: (this.#rowKeys.get(id) ?? []).every((key) => this.#selected.includes(key));
			if (selected && !item.isSelected())
			{
				item.select();
			}
			else if (!selected && item.isSelected())
			{
				item.deselect();
			}
		});
		this.#syncing = false;
	}

	#updateLoader()
	{
		if (!this.#dialog)
		{
			return;
		}

		if (this.#loading && !this.#error)
		{
			this.#dialog.getLoader().setOptions({ size: 40 });
			this.#dialog.showLoader();
		}
		else
		{
			this.#dialog.hideLoader();
		}

		this.#scheduleScrollFades();
	}

	#handleSelect(event)
	{
		if (this.#syncing)
		{
			return;
		}

		const item = event.getData().item;
		const id = String(item.getId());
		if (id === RETRY_ITEM_ID)
		{
			this.#syncing = true;
			item.deselect();
			this.#syncing = false;
			this.#options.onRetry?.();

			return;
		}

		if (id === TECHNICAL_ITEM_ID)
		{
			const selected = new Set(this.#selected);
			selected.add(TECHNICAL_ITEM_ID);
			this.#selected = [...selected];
			this.#options.onChange?.(this.#selected);

			return;
		}

		const selected = new Set(this.#selected);
		(this.#rowKeys.get(id) ?? []).forEach((key) => selected.add(key));
		this.#selected = [...selected];
		this.#options.onChange?.(this.#selected);
	}

	#handleDeselect(event)
	{
		if (this.#syncing)
		{
			return;
		}

		const id = String(event.getData().item.getId());
		if (id === TECHNICAL_ITEM_ID)
		{
			this.#selected = this.#selected.filter((key) => key !== TECHNICAL_ITEM_ID);
			this.#options.onChange?.(this.#selected);

			return;
		}

		const removed = new Set(this.#rowKeys.get(id) ?? []);
		this.#selected = this.#selected.filter((key) => !removed.has(key));
		this.#options.onChange?.(this.#selected);
	}
}

export function clearType(selected, key)
{
	return selected.filter((selectedKey) => selectedKey !== key);
}
