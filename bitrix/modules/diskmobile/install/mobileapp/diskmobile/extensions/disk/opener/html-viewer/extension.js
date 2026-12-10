/**
 * @module disk/opener/html-viewer
 */
jn.define('disk/opener/html-viewer', (require, exports, module) => {
	// a portal address answers the app webview 403: it carries the mobile session and no portal one
	const VIEWER_PAGE_PATH = '/mobile/disk/html-viewer.php';

	const buildViewerUrl = (uniqueCode) => `${VIEWER_PAGE_PATH}?uniqueCode=${encodeURIComponent(uniqueCode)}`;

	/**
	 * Opens the html viewer of a unified link inside the app.
	 *
	 * @param {object} props
	 * @param {string} props.uniqueCode
	 * @param {string} [props.title] name of the file, shown as the title of the widget
	 * @param {object} [props.parentWidget]
	 * @return {Promise<LayoutWidget>}
	 */
	const htmlViewerOpener = ({ uniqueCode, title, parentWidget }) => {
		if (!uniqueCode)
		{
			return Promise.reject(new Error('disk/opener/html-viewer: uniqueCode is required'));
		}

		const parentManager = parentWidget || PageManager;

		return parentManager.openWidget('web', {
			modal: true,
			url: buildViewerUrl(uniqueCode),
			titleParams: {
				text: title ?? '',
			},
		});
	};

	module.exports = { htmlViewerOpener };
});
