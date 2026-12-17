(() => {
	const { DemoActivationSuccess } = jn.require('demo-activation/success');

	BX.onViewLoaded(() => {
		DemoActivationSuccess.showComponent(layout, BX.componentParameters.get('scope'));
	});
})();
