/**
 * @module disk/destination-picker/src/notice-card
 */
jn.define('disk/destination-picker/src/notice-card', (require, exports, module) => {
	const { downloadImages, makeLibraryImagePath } = require('asset-manager');
	const { Loc } = require('loc');
	const { PureComponent } = require('layout/pure-component');
	const { Color, Indent } = require('tokens');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons/button');
	const { Card, CardDesign, CardCorner } = require('ui-system/layout/card');
	const { Text4 } = require('ui-system/typography/text');
	const { createTestIdGenerator } = require('utils/test');

	const GRAPHIC_SIZE = 38;
	const TEXT_LINES = 4;
	const ASSETS_FOLDER = 'destination-picker';
	const ASSETS_MODULE = 'disk';

	/**
	 * How bad the state of the place is. The tone says that and nothing more: what caused the state is the
	 * caller's knowledge, and the card never asks for it. The card of the design system carries the tone of
	 * the ground, while the graphic keeps the colours of its own.
	 */
	const DestinationNoticeTone = Object.freeze({
		WARNING: Object.freeze({
			design: CardDesign.WARNING,
		}),
		ALERT: Object.freeze({
			design: CardDesign.ALERT,
		}),
	});

	/**
	 * The illustrations a card may be drawn with: files of the asset library of the picker, one set per theme.
	 */
	const DestinationNoticeGraphic = Object.freeze({
		DOCUMENT: 'document.webp',
		LOCK_WARNING: 'lock--warning.webp',
		STORAGE_ALERT: 'storage--alert.webp',
		CONNECTION_ERROR: 'connection-error.webp',
		WARNING_GENERIC: 'warning-generic.webp',
	});

	const makeGraphicPath = (graphic) => makeLibraryImagePath(graphic, ASSETS_FOLDER, ASSETS_MODULE);

	/**
	 * Puts the illustrations of the current theme into the cache, so that a card appearing later is drawn at
	 * once instead of popping in after its text.
	 *
	 * @return {Promise<void>}
	 */
	const preloadNoticeGraphics = async () => {
		try
		{
			await downloadImages(Object.values(DestinationNoticeGraphic).map((graphic) => makeGraphicPath(graphic)));
		}
		catch (error)
		{
			console.error('DestinationPicker: failed to preload the graphics of the notices', error);
		}
	};

	/**
	 * The card that names what is wrong with the place the drawer stands in.
	 *
	 * It is given a ready text and a tone and draws them - it knows neither the reason of the refusal nor
	 * the drawer it lives in. The same goes for the retry: the card owns the button and its wording, while
	 * what exactly is repeated arrives as `onRetry` and stays the caller's business.
	 *
	 * @param {{
	 *   testId: string,
	 *   text: string,
	 *   graphic: DestinationNoticeGraphic,
	 *   tone: DestinationNoticeTone,
	 *   onRetry: ?function(): void,
	 * }} props
	 */
	class DestinationNoticeCard extends PureComponent
	{
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({ context: this });
		}

		render()
		{
			const { tone } = this.props;

			return View(
				{
					style: {
						paddingHorizontal: Indent.XL3.toNumber(),
						paddingVertical: Indent.XS.toNumber(),
					},
				},
				Card(
					{
						testId: this.getTestId(),
						design: tone.design,
						corner: CardCorner.M,
					},
					this.#renderMessage(),
					this.#renderRetry(),
				),
			);
		}

		#renderMessage()
		{
			const { text, graphic } = this.props;

			return View(
				{
					style: {
						flexDirection: 'row',
						alignItems: 'flex-start',
					},
				},
				Image({
					testId: this.getTestId('graphic'),
					uri: makeGraphicPath(graphic),
					resizeMode: 'contain',
					style: {
						width: GRAPHIC_SIZE,
						height: GRAPHIC_SIZE,
						marginRight: Indent.XL2.toNumber(),
					},
				}),
				Text4({
					testId: this.getTestId('text'),
					text,
					color: Color.base1,
					numberOfLines: TEXT_LINES,
					style: {
						flex: 1,
					},
				}),
			);
		}

		#renderRetry()
		{
			const { onRetry } = this.props;

			if (!onRetry)
			{
				return null;
			}

			return Button({
				testId: this.getTestId('retry-btn'),
				text: Loc.getMessage('M_DISK_DESTINATION_PICKER_NOTICE_RETRY'),
				design: ButtonDesign.FILLED,
				size: ButtonSize.S,
				onClick: onRetry,
				style: {
					alignSelf: 'flex-start',
					marginTop: Indent.L.toNumber(),
				},
			});
		}
	}

	module.exports = {
		DestinationNoticeCard: (props) => new DestinationNoticeCard(props),
		DestinationNoticeTone,
		DestinationNoticeGraphic,
		preloadNoticeGraphics,
	};
});
