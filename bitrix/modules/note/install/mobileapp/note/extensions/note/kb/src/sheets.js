/**
 * @module note/kb/src/sheets
 */
jn.define('note/kb/src/sheets', (require, exports, module) => {
	const { BottomSheet } = require('bottom-sheet');
	const { ContextMenu } = require('layout/ui/context-menu');
	const { getMediumHeight } = require('utils/page-manager');
	const { Color } = require('tokens');
	const { toContextMenuProps } = require('note/kb/src/sheet-menu');
	const { buildSheetHead } = require('note/kb/src/sheet-head');
	const { NoteKbConfirmSheet } = require('note/kb/src/sheet-confirm');
	const { NoteKbTocSheet } = require('note/kb/src/sheet-toc');
	const { NoteKbInputSheet } = require('note/kb/src/sheet-input');

	const MAX_HEIGHT_PERCENT = 82;
	// A sheet taller than its content by this much is not resized after the content has been laid out.
	const FIT_TOLERANCE = 8;
	const CONFIRM_ITEM_ID = 'confirm';
	const INPUT_ITEM_ID = 'submit';
	// The longest wait for the callback of a close after `onViewHidden`: a callback that never comes must not hold
	// back the sheets and the pickers that follow.
	const CLOSE_CALLBACK_WAIT_MS = 1000;

	// The Android app does not create a sheet of a fractional height, and the inset of the gesture navigation
	// is one: the heights go to the sheet whole, as those of `layout/ui/context-menu`.
	function toSheetHeight(height)
	{
		return Math.ceil(getMediumHeight({ height }));
	}

	// The height a body states for its props, or 0: a failed estimate must not keep the sheet from opening.
	function getBodyHeight(body)
	{
		try
		{
			const height = body.constructor.getHeight?.(body.props);

			return Number.isFinite(height) && height > 0 ? height : 0;
		}
		catch (error)
		{
			console.error('note/kb/src/sheets: height of the sheet body', error);

			return 0;
		}
	}

	/**
	 * Measures the body of a bottom sheet: the sheet takes the height of its content. The root of the
	 * sheet is stretched to the sheet itself, so the content is measured one level below it.
	 */
	class NoteKbSheetBody extends LayoutComponent
	{
		render()
		{
			const { body, onHeight } = this.props;

			return View(
				{},
				View(
					{
						onLayout: ({ height }) => onHeight(height),
					},
					body,
				),
			);
		}
	}

	/**
	 * The one native sheet of the page at a time. Every sheet ends with exactly one answer to the page:
	 * a choice or a close, whatever closes it afterwards.
	 */
	class NoteKbSheets
	{
		/** @type {?{sheetId: string, settled: boolean, close: function(): void}} */
		#current = null;

		// Sheets still on the screen, an answered one too: it is on its way off the screen yet.
		#shown = 0;
		#afterHidden = [];
		#menuHeight = 0;

		/**
		 * @param {{
		 *     getParentWidget: function(): ?Object,
		 *     getTestId?: function(string): string,
		 *     onSelect: function(string, string, ?boolean): void,
		 *     onClosed: function(string): void,
		 * }} options
		 */
		constructor({ getParentWidget, getTestId = (suffix) => suffix, onSelect, onClosed })
		{
			this.getParentWidget = getParentWidget;
			this.getTestId = getTestId;
			this.onSelect = onSelect;
			this.onClosed = onClosed;
		}

		/**
		 * @param {NoteKbSheet} sheet already checked by the bridge
		 */
		open(sheet)
		{
			this.close();

			const entry = { sheetId: sheet.sheetId, settled: false, close: () => {} };
			this.#current = entry;

			// A sheet asked for from an item of a menu comes while the menu is still leaving the screen, and the
			// leaving menu takes it along: the next sheet waits for the previous one to be gone.
			this.afterHidden(() => {
				if (this.#current === entry)
				{
					this.#show(entry, sheet);
				}
			});
		}

		#show(entry, sheet)
		{
			if (sheet.kind === 'menu')
			{
				this.#openMenu(entry, sheet);

				return;
			}

			if (sheet.kind === 'input' && sheet.input)
			{
				this.#openInputSheet(entry, sheet);

				return;
			}

			const body = this.#createBody(entry, sheet);
			if (body === null)
			{
				console.error(`[note] kb: sheet of kind "${sheet.kind}" is not shown`);
				this.#reportClosed(entry);

				return;
			}

			this.#openBottomSheet(entry, body);
		}

		/**
		 * Closes the open sheet and tells the page it is closed.
		 *
		 * @param {?string} sheetId the sheet to close; none closes whichever is open
		 */
		close(sheetId = null)
		{
			const entry = this.#current;
			if (entry === null || (sheetId !== null && sheetId !== entry.sheetId))
			{
				return;
			}

			this.#reportClosed(entry);
			entry.close();
		}

		isOpen()
		{
			return this.#current !== null;
		}

		/**
		 * Runs `callback` once no sheet is left on the screen. A picker of the app asked for while a sheet
		 * is still closing is dropped without a word, and a pick is asked for right from an item of a menu.
		 */
		afterHidden(callback)
		{
			if (this.#shown === 0)
			{
				callback();

				return;
			}

			this.#afterHidden.push(callback);
		}

		/**
		 * The height the last menu was opened with, as the menu declared it: a picker asked from it starts as high.
		 */
		getLastMenuHeight()
		{
			return this.#menuHeight;
		}

		// The page is gone together with the screen: nobody is left to answer.
		destroy()
		{
			const entry = this.#current;
			this.#afterHidden.length = 0;
			if (entry === null)
			{
				return;
			}

			this.#settle(entry);
			entry.close();
		}

		#openMenu(entry, sheet)
		{
			const select = (itemId) => this.#reportSelect(entry, itemId);
			const hidden = this.#trackShown();
			// On Android `onViewHidden` comes while the menu is still leaving the screen, and a picker of the app
			// opened then is taken along with it: a menu closed by an item or by the page is gone only once its
			// close calls back.
			let closeRequested = false;
			let waitTimer = null;
			const gone = () => {
				clearTimeout(waitTimer);
				hidden();
			};
			const menu = new ContextMenu({
				...toContextMenuProps(sheet, {
					onSelect: (itemId) => {
						closeRequested = true;
						select(itemId);
					},
					onClosed: gone,
				}),
				// A tile is not an item of the menu, so the menu does not close by itself after it.
				customSection: buildSheetHead(sheet, {
					onSelect: (tileId) => {
						select(tileId);
						entry.close();
					},
					getTestId: this.getTestId,
				}),
				onClose: () => {
					this.#reportClosed(entry);
					if (closeRequested)
					{
						if (waitTimer === null)
						{
							waitTimer = setTimeout(gone, CLOSE_CALLBACK_WAIT_MS);
						}

						return;
					}

					hidden();
				},
			});
			this.#menuHeight = Number(menu.calcMediumHeight?.()) || 0;

			// The widget of the menu comes only once it has opened, and a close asked for before that is
			// lost by `ContextMenu`: it is asked for again then.
			let closeAsked = false;
			let closedWithWidget = false;
			entry.close = () => {
				if (closeAsked)
				{
					return;
				}

				closeAsked = true;
				closeRequested = true;
				closedWithWidget = Boolean(menu.layoutWidget);
				menu.close(gone);
			};

			Promise.resolve(menu.show(this.getParentWidget()))
				.then(() => {
					if (closeAsked && !closedWithWidget)
					{
						menu.close(gone);
					}
				})
				.catch((error) => {
					console.error('[note] kb: native sheet is not shown', error);
					this.#reportClosed(entry);
					hidden();
				})
			;
		}

		#createBody(entry, sheet)
		{
			const finish = (report) => {
				report();
				entry.close();
			};

			if (sheet.kind === 'confirm' && sheet.confirm)
			{
				return new NoteKbConfirmSheet({
					title: sheet.title,
					confirm: sheet.confirm,
					onConfirm: (value) => finish(() => this.#reportSelect(entry, CONFIRM_ITEM_ID, value ?? undefined)),
					onCancel: () => finish(() => this.#reportClosed(entry)),
				});
			}

			if (sheet.kind === 'toc' && sheet.toc)
			{
				return new NoteKbTocSheet({
					title: sheet.title,
					subtitle: sheet.subtitle,
					items: sheet.toc.items,
					onSelect: (itemId) => finish(() => this.#reportSelect(entry, itemId)),
				});
			}

			return null;
		}

		// A sheet with a field grows over the keyboard and takes no height from its content.
		#openInputSheet(entry, sheet)
		{
			const body = new NoteKbInputSheet({
				input: sheet.input,
				onSubmit: (value) => {
					this.#reportSelect(entry, INPUT_ITEM_ID, value);
					entry.close();
				},
			});
			const bottomSheet = new BottomSheet({ component: body })
				.setParentWidget(this.getParentWidget())
				.setBackgroundColor(Color.bgSecondary.toHex())
				.setNavigationBarColor(Color.bgSecondary.toHex())
				.setTitleParams({ text: sheet.title ?? '' })
				.setMediumPositionHeight(NoteKbInputSheet.getHeight())
				.disableOnlyMediumPosition()
				.enableSwipe()
				.disableHorizontalSwipe()
				.enableResizeContent()
				.enableAdoptHeightByKeyboard()
			;

			this.#runBottomSheet(entry, bottomSheet, this.#trackShown());
		}

		// The sheet opens at the height its body states and is fitted to the laid out one afterwards. Without
		// that height it opens at the percent, as ever.
		#openBottomSheet(entry, body)
		{
			let widget = null;
			let contentHeight = 0;
			const hidden = this.#trackShown();
			const maxHeight = Math.floor((device?.screen?.height || 0) * MAX_HEIGHT_PERCENT / 100);
			const bodyHeight = maxHeight > 0 ? getBodyHeight(body) : 0;
			const estimatedHeight = bodyHeight > 0 ? toSheetHeight(bodyHeight) : 0;
			let sheetHeight = estimatedHeight > 0 ? Math.min(estimatedHeight, maxHeight) : 0;
			const fitHeight = () => {
				if (widget === null || !(contentHeight > 0))
				{
					return;
				}

				const height = maxHeight > 0
					? Math.min(toSheetHeight(contentHeight), maxHeight)
					: toSheetHeight(contentHeight)
				;
				// A sheet a bit taller than its content stays as it is; a lower one would cut the content.
				if (height <= sheetHeight && sheetHeight - height <= FIT_TOLERANCE)
				{
					return;
				}

				sheetHeight = height;
				// The sheet is resized only within its medium position, so the position moves first.
				widget.setBottomSheetParams({ mediumPositionHeight: height });
				widget.setBottomSheetHeight(height);
			};

			const bottomSheet = new BottomSheet({
				component: new NoteKbSheetBody({
					body,
					onHeight: (height) => {
						contentHeight = height;
						fitHeight();
					},
				}),
			})
				.setParentWidget(this.getParentWidget())
			;
			if (estimatedHeight > 0 && estimatedHeight < maxHeight)
			{
				bottomSheet.setMediumPositionHeight(estimatedHeight);
			}
			else
			{
				// A long body scrolls within the highest sheet.
				bottomSheet.setMediumPositionPercent(MAX_HEIGHT_PERCENT);
			}

			bottomSheet
				.enableSwipe()
				.enableForceDismissOnSwipeDown()
			;

			this.#runBottomSheet(entry, bottomSheet, hidden, (layoutWidget) => {
				widget = layoutWidget;
				fitHeight();
			});
		}

		#runBottomSheet(entry, bottomSheet, hidden, onShown = () => {})
		{
			// As with the menu: a close asked for before the widget has come is carried out once it has.
			let closeAsked = false;
			entry.close = () => {
				if (closeAsked)
				{
					return;
				}

				closeAsked = true;
				void bottomSheet.close();
			};

			bottomSheet.open()
				.then((layoutWidget) => {
					if (!layoutWidget)
					{
						this.#reportClosed(entry);
						hidden();

						return;
					}

					layoutWidget.setListener((eventName) => {
						if (eventName === 'onViewHidden' || eventName === 'onViewRemoved')
						{
							this.#reportClosed(entry);
							hidden();
						}
					});

					if (closeAsked)
					{
						void bottomSheet.close();

						return;
					}

					onShown(layoutWidget);
				})
				.catch((error) => {
					console.error('[note] kb: native sheet is not shown', error);
					this.#reportClosed(entry);
					hidden();
				})
			;
		}

		// Counts a sheet as shown until the returned function is called; called again, it does nothing.
		#trackShown()
		{
			this.#shown++;
			let done = false;

			return () => {
				if (done)
				{
					return;
				}

				done = true;
				this.#shown--;
				if (this.#shown === 0)
				{
					this.#afterHidden.splice(0).forEach((callback) => callback());
				}
			};
		}

		#settle(entry)
		{
			if (entry.settled)
			{
				return false;
			}

			entry.settled = true;
			if (this.#current === entry)
			{
				this.#current = null;
			}

			return true;
		}

		#reportSelect(entry, itemId, value)
		{
			if (this.#settle(entry))
			{
				this.onSelect(entry.sheetId, itemId, value);
			}
		}

		#reportClosed(entry)
		{
			if (this.#settle(entry))
			{
				this.onClosed(entry.sheetId);
			}
		}
	}

	module.exports = {
		NoteKbSheets,
	};
});
