/**
 * @module vibecode/app-opener/src/app-page
 */
jn.define('vibecode/app-opener/src/app-page', (require, exports, module) => {
	const { Color } = require('tokens');

	class AppPage extends LayoutComponent
	{
		render()
		{
			return WebView({
				internalNavigationEnabled: true,
				style: {
					flex: 1,
					backgroundColor: Color.bgContentPrimary.toHex(),
				},
				data: {
					url: this.props.url,
				},
			});
		}
	}

	module.exports = { AppPage };
});
