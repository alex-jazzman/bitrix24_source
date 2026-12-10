(() => {
	const { mountVacationPopup } = jn.require('settings-v2/notification-schedule/vacation-runtime');

	BX.onViewLoaded(() => {
		void mountVacationPopup(layout, {
			requestId: BX.componentParameters.get('requestId'),
			scopeKey: BX.componentParameters.get('scopeKey'),
			dateTo: BX.componentParameters.get('dateTo'),
		});
	});
})();
