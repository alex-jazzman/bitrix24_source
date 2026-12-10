/**
 * @module im/messenger/lib/chat-search/src/ui/openline-web-fallback
 */
jn.define('im/messenger/lib/chat-search/src/ui/openline-web-fallback', (require, exports, module) => {
	const { Color, Component, Indent } = require('tokens');
	const { BottomSheet } = require('bottom-sheet');
	const { Box } = require('ui-system/layout/box');
	const { StatusBlock } = require('ui-system/blocks/status-block');
	const { Button, ButtonDesign, ButtonSize } = require('ui-system/form/buttons');
	const { Loc } = require('im/messenger/loc');
	const { UrlGetParameter } = require('im/messenger/const');
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');

	const TEST_ID_ENTITY = 'chat-search-openline-web-fallback';
	const SHEET_HEIGHT = 420;

	/**
	 * ERR-007: the openline chat the application did not resolve is handed over to the browser.
	 * Built by show() only, so its props stay the pair gathered there: { url, onClose }.
	 */
	class OpenlineWebFallback extends LayoutComponent
	{
		/**
		 * @param {string} dialogId
		 */
		static show(dialogId)
		{
			const url = OpenlineWebFallback.#createWebUrl(dialogId);
			// the heading of the sheet is the one of the status block, so the navigation bar keeps none
			const sheet = new BottomSheet({
				titleParams: {
					type: 'dialog',
					text: '',
				},
			});

			sheet.setComponent(() => new OpenlineWebFallback({
				url,
				onClose: () => {
					void sheet.close();
				},
			}));

			void sheet
				.setMediumPositionHeight(SHEET_HEIGHT)
				.setBackgroundColor(Color.bgContentPrimary.toHex())
				.setNavigationBarColor(Color.bgContentPrimary.toHex())
				.open()
			;
		}

		/**
		 * The address comes from the dialogId of the row, not from the chat model: on this branch
		 * the model is exactly what did not load.
		 *
		 * The parameter is the one of the openlines and not the general one of a chat: the general
		 * one leads the web client into the section of ordinary chats, since it recognises an
		 * openline by an external identifier alone, while the output answers a plain chat address.
		 *
		 * @param {string} dialogId
		 * @return {string}
		 */
		static #createWebUrl(dialogId)
		{
			const host = serviceLocator.get('core').getHost();

			return `${host}/online/?${UrlGetParameter.openLines}=${encodeURIComponent(dialogId)}`;
		}

		render()
		{
			return Box(
				{
					testId: `${TEST_ID_ENTITY}-container`,
					backgroundColor: Color.bgContentPrimary,
					safeArea: { bottom: true },
				},
				StatusBlock({
					testId: `${TEST_ID_ENTITY}-status`,
					title: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_OPENLINE_WEB_TITLE'),
					description: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_OPENLINE_WEB_DESCRIPTION'),
					descriptionColor: Color.base1,
				}),
				this.#renderButton(),
			);
		}

		#renderButton()
		{
			return View(
				{
					style: {
						paddingHorizontal: Component.paddingLrMore.toNumber(),
						paddingBottom: Indent.XL4.toNumber(),
					},
				},
				Button({
					testId: `${TEST_ID_ENTITY}-button`,
					size: ButtonSize.L,
					design: ButtonDesign.FILLED,
					text: Loc.getMessage('IMMOBILE_SEARCH_MESSAGES_OPENLINE_WEB_BUTTON'),
					stretched: true,
					onClick: () => this.#openInBrowser(),
				}),
			);
		}

		#openInBrowser()
		{
			Application.openUrl(this.props.url);
			this.props.onClose();
		}
	}

	module.exports = { OpenlineWebFallback };
});
