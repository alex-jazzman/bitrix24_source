'use strict';

const BUTTON_CLASS = 'main-ui-filter-search-collapsed-button';
const WRAP_CLASS = 'main-ui-filter-search-wrap';
const EXPANDED_CLASS = 'main-ui-filter-search-wrap--expanded';
const SHOWED_CLASS = 'main-ui-filter-search--showed';
const COLLAPSE_MAX_WIDTH = 350;
const LABEL_MESSAGE = 'MAIN_UI_FILTER__SEARCH_COLLAPSED_BUTTON_ARIA_LABEL';
const LABEL_COUNT_MESSAGE = 'MAIN_UI_FILTER__SEARCH_COLLAPSED_BUTTON_ARIA_LABEL_COUNT';

/**
 * Disclosure button of the collapsed search row (air theme, W <= 350).
 * Expands the row together with the filter popup and keeps the row state in sync with its width.
 */
class SearchCollapsedButton
{
	constructor(search)
	{
		this.search = search;
		this.button = null;
		this.node = null;
		this.wrap = null;
		this.collapsedMode = false;
		this.lastFocused = null;
		this.resizeObserver = null;
		this.init();
	}

	init()
	{
		const container = this.search.getContainer();
		if (!container || !BX.UI || !BX.UI.ButtonManager)
		{
			return;
		}

		const node = container.querySelector(`.${BUTTON_CLASS}`);
		if (!BX.Type.isDomNode(node))
		{
			return;
		}

		const wrap = container.closest(`.${WRAP_CLASS}`);
		if (!BX.Type.isDomNode(wrap))
		{
			return;
		}

		try
		{
			this.button = BX.UI.ButtonManager.createFromNode(node);
		}
		catch
		{
			this.button = null;

			return;
		}

		if (!this.button)
		{
			return;
		}

		this.node = node;
		this.wrap = wrap;
		this.collapsedMode = this.isCollapsedMode();

		this.onDocumentMouseDown = this.onDocumentMouseDown.bind(this);
		this.onWrapKeyDown = this.onWrapKeyDown.bind(this);
		this.onWrapFocusIn = this.onWrapFocusIn.bind(this);
		this.onWrapFocusOut = this.onWrapFocusOut.bind(this);
		this.onResize = this.onResize.bind(this);

		BX.Event.bind(document, 'mousedown', this.onDocumentMouseDown, { capture: true });
		BX.Event.bind(wrap, 'keydown', this.onWrapKeyDown);
		BX.Event.bind(wrap, 'focusin', this.onWrapFocusIn);
		BX.Event.bind(wrap, 'focusout', this.onWrapFocusOut);

		if (BX.Type.isFunction(window.ResizeObserver))
		{
			this.resizeObserver = new ResizeObserver(this.onResize);
			this.resizeObserver.observe(wrap);
		}

		this.updateCounter();
	}

	isReady()
	{
		return Boolean(this.button && this.node && this.wrap);
	}

	getFilter()
	{
		return this.search.parent;
	}

	isCollapsedMode()
	{
		if (!this.wrap)
		{
			return false;
		}

		return this.wrap.getBoundingClientRect().width <= COLLAPSE_MAX_WIDTH;
	}

	isExpanded()
	{
		return Boolean(this.wrap) && BX.Dom.hasClass(this.wrap, EXPANDED_CLASS);
	}

	isPopupShowed()
	{
		const container = this.search.getContainer();

		return Boolean(container) && BX.Dom.hasClass(container, SHOWED_CLASS);
	}

	containsTarget(node)
	{
		return Boolean(this.node) && BX.Type.isDomNode(node) && this.node.contains(node);
	}

	toggle()
	{
		if (!this.isReady())
		{
			return;
		}

		if (this.isExpanded())
		{
			this.collapse({ closePopup: true, focusButton: true });
		}
		else
		{
			this.expand();
		}
	}

	expand()
	{
		if (!this.isReady())
		{
			return;
		}

		this.setExpanded(true);
		this.search.getInput().focus();
		this.getFilter().showPopup();
	}

	collapse({ closePopup = false, focusButton = false } = {})
	{
		if (!this.isReady())
		{
			return;
		}

		const showed = this.isPopupShowed();
		this.setExpanded(false);

		if (closePopup && showed)
		{
			this.getFilter().closePopupRegular();
		}

		if (focusButton)
		{
			// Safari does not focus a button on click
			this.node.focus();
		}
	}

	setExpanded(expanded)
	{
		if (expanded)
		{
			BX.Dom.addClass(this.wrap, EXPANDED_CLASS);
		}
		else
		{
			BX.Dom.removeClass(this.wrap, EXPANDED_CLASS);
		}

		this.node.setAttribute('aria-expanded', expanded ? 'true' : 'false');
	}

	updateCounter()
	{
		if (!this.button)
		{
			return;
		}

		const count = this.search.getSquares().length;
		this.updateLabel(count);

		if (!BX.Type.isFunction(this.button.hasAirDesign) || !this.button.hasAirDesign())
		{
			return;
		}

		if (count === 0)
		{
			this.button.setRightCounter(null);

			return;
		}

		this.button.setRightCounter({
			value: count,
			style: BX.UI.CounterStyle.FILLED_NO_ACCENT,
		});
	}

	updateLabel(count)
	{
		if (!this.node)
		{
			return;
		}

		const label = (
			count > 0
				? String(BX.Loc.getMessage(LABEL_COUNT_MESSAGE) || '').replace('#COUNT#', String(count))
				: BX.Loc.getMessage(LABEL_MESSAGE)
		);

		if (BX.Type.isStringFilled(label))
		{
			this.node.setAttribute('aria-label', label);
		}
	}

	/**
	 * T7: a mousedown outside the row and the popup collapses the row; the popup is closed by the filter itself
	 */
	onDocumentMouseDown(event)
	{
		if (!this.wrap.isConnected || !this.isExpanded())
		{
			return;
		}

		const filter = this.getFilter();
		if (
			!filter.isInsideFilterEvent(event)
			&& !filter.hasScrollClick(event)
			&& !this.wrap.contains(event.target)
		)
		{
			this.collapse({ closePopup: false, focusButton: false });
		}
	}

	/**
	 * T4: Escape without the popup collapses the row; with the popup (T3) the filter closes it
	 */
	onWrapKeyDown(event)
	{
		const isEscape = event.key === 'Escape' || event.key === 'Esc' || event.keyCode === 27;
		if (!isEscape || this.isPopupShowed() || !this.isExpanded())
		{
			return;
		}

		const active = document.activeElement;
		if (active === this.search.getInput() || active === this.node)
		{
			this.collapse({ closePopup: false, focusButton: true });
		}
	}

	onWrapFocusIn(event)
	{
		this.lastFocused = event.target;
	}

	/**
	 * T5/T6: focus leaving the row collapses it unless the popup is shown
	 */
	onWrapFocusOut(event)
	{
		const target = event.relatedTarget;
		if (!target)
		{
			// Window blur or a click on a non-focusable node; a node hidden by the mode switch is kept
			if (BX.Type.isDomNode(event.target) && event.target.getClientRects().length > 0)
			{
				this.lastFocused = null;
			}

			return;
		}

		if (this.wrap.contains(target))
		{
			return;
		}

		this.lastFocused = null;

		if (!this.isExpanded() || this.isPopupShowed())
		{
			return;
		}

		const popup = this.getFilter().getPopup();
		const popupContainer = popup ? popup.popupContainer : null;
		if (BX.Type.isDomNode(popupContainer) && popupContainer.contains(target))
		{
			return;
		}

		this.collapse({ closePopup: false, focusButton: false });
	}

	/**
	 * Returns the row element that has (or just lost to a hidden state) the focus
	 */
	getFocusedRowNode()
	{
		const active = document.activeElement;
		if (active === this.search.getInput() || active === this.node)
		{
			return active;
		}

		// A focused element hidden by the mode switch loses focus to the body
		if ((!active || active === document.body) && this.lastFocused)
		{
			return this.lastFocused;
		}

		return null;
	}

	/**
	 * T9/T10: switching between the full and the collapsed modes by the width of the row
	 */
	onResize()
	{
		if (!this.wrap.isConnected)
		{
			return;
		}

		const collapsedMode = this.isCollapsedMode();
		if (collapsedMode === this.collapsedMode)
		{
			return;
		}

		this.collapsedMode = collapsedMode;
		const focused = this.getFocusedRowNode();
		const input = this.search.getInput();

		if (collapsedMode)
		{
			const expanded = this.isPopupShowed();
			this.setExpanded(expanded);

			if (!expanded && focused === input)
			{
				this.node.focus();
			}

			return;
		}

		this.setExpanded(false);

		if (focused === this.node)
		{
			input.focus();
		}
	}
}

;(function() {
	BX.namespace('BX.Filter');
	BX.Filter.SearchCollapsedButton = SearchCollapsedButton;
})();
