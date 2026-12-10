/**
 * @module vibecode/catalog/opener
 */
jn.define('vibecode/catalog/opener', (require, exports, module) => {
	const { Loc } = require('loc');
	const { VibeCodeCatalog } = require('vibecode/catalog');

	class VibeCodeCatalogOpener
	{
		static open({
			parentWidget = PageManager,
			previewUserId = null,
		} = {})
		{
			const opener = parentWidget ?? PageManager;

			return opener.openWidget('layout', {
				objectName: 'layout',
				titleParams: VibeCodeCatalogOpener.#createTitleParams(),
			}).then((layoutWidget) => {
				VibeCodeCatalogOpener.#initLayoutWidget(layoutWidget, { previewUserId });

				return layoutWidget;
			}).catch((error) => {
				console.error('[vibecode/catalog/opener] failed to open catalog', error);

				return null;
			});
		}

		static #createTitleParams()
		{
			return {
				type: 'dialog',
				text: Loc.getMessage('MOBILE_VIBECODE_CATALOG_OPENER_TITLE_TEXT'),
				isRounded: false,
			};
		}

		static #initLayoutWidget(layoutWidget, params = {})
		{
			const component = VibeCodeCatalog({
				layout: layoutWidget,
				headerLayout: layoutWidget,
				testId: 'vibecode-catalog',
				hideHeader: true,
				previewUserId: params.previewUserId ?? null,
				onHeaderUpdate: (headerConfig) => {
					VibeCodeCatalogOpener.#syncHeader(layoutWidget, headerConfig.rightButtons);
				},
			});

			VibeCodeCatalogOpener.#syncHeader(layoutWidget, component.headerController.getHeaderRightButtons());
			layoutWidget.showComponent(component);
		}

		static #syncHeader(layoutWidget, rightButtons)
		{
			layoutWidget.setTitle?.(VibeCodeCatalogOpener.#createTitleParams());
			VibeCodeCatalogOpener.#setLeftButtons(layoutWidget);
			layoutWidget.setRightButtons?.(Array.isArray(rightButtons) ? rightButtons : []);
		}

		static #setLeftButtons(layoutWidget)
		{
			layoutWidget.setLeftButtons?.([
				{
					type: 'back',
					callback: () => {
						if (typeof layoutWidget.back === 'function')
						{
							layoutWidget.back();

							return;
						}

						layoutWidget.close?.();
					},
				},
			]);
		}
	}

	module.exports = {
		VibeCodeCatalogOpener,
	};
});
