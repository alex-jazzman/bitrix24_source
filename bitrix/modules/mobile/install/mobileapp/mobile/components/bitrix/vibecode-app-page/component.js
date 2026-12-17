(() => {
	const require = (ext) => jn.require(ext);
	const { AppPage } = require('vibecode/app-opener');

	BX.onViewLoaded(() => {
		layout.showComponent(new AppPage({ url: BX.componentParameters.get('url') }));
	});
})();
