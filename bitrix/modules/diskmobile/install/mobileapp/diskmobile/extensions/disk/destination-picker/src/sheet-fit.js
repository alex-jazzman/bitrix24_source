/**
 * @module disk/destination-picker/src/sheet-fit
 */
jn.define('disk/destination-picker/src/sheet-fit', (require, exports, module) => {
	/**
	 * Keeps a drawer exactly as tall as what it holds, measured the way it was laid out. The two platforms draw
	 * the fonts, the fields and the buttons at heights of their own, so a height worked out in advance fits one
	 * of them at best - and cuts off whatever does not fit on the other.
	 *
	 * The body and the footer are measured apart: the box pins the footer under the body and lays it out on its
	 * own. The drawer takes its height once both are known and again whenever either of them changes - a line
	 * of an error that appears under a field is exactly such a change.
	 */
	class DestinationSheetFit
	{
		constructor()
		{
			/** @type {?LayoutWidget} */
			this.widget = null;
			this.bodyHeight = 0;
			this.footerHeight = 0;
			this.appliedHeight = 0;
		}

		/**
		 * @param {?LayoutWidget} widget the drawer is laid out in
		 */
		bindWidget(widget)
		{
			this.widget = widget;
			this.#apply();
		}

		/**
		 * @param {{ height: number }} layout of the body
		 */
		handleBodyLayout = ({ height }) => {
			this.bodyHeight = Math.ceil(height);
			this.#apply();
		};

		/**
		 * @param {Function} footer as the box expects it
		 * @return {Function} the same footer, measured on every layout
		 */
		wrapFooter(footer)
		{
			return (boxProps) => footer({
				...boxProps,
				onLayoutFooterHeight: (layout) => {
					boxProps.onLayoutFooterHeight?.(layout);
					this.footerHeight = Math.ceil(layout.height);
					this.#apply();
				},
			});
		}

		#apply()
		{
			if (!this.widget || this.bodyHeight === 0 || this.footerHeight === 0)
			{
				return;
			}

			const height = this.bodyHeight + this.footerHeight;

			if (height === this.appliedHeight)
			{
				return;
			}

			this.appliedHeight = height;
			this.widget.setBottomSheetParams?.({ mediumPositionHeight: height });
			void this.widget.setBottomSheetHeight?.(height);
		}
	}

	module.exports = { DestinationSheetFit };
});
