(() => {
	const require = (extension) => jn.require(extension);

	const { Tourist } = require('tourist');
	const { ONBOARDING_TOURIST_EVENT, ONBOARDING_OPEN_CHAT_EVENT } = require('bitrix-gpt-onboarding/const');
	const { BitrixGptOnboardingBanner } = require('bitrix-gpt-onboarding/banner');
	let isOpening = false;
	let isOpened = false;

	BX.onViewLoaded(async () => {
		if (isOpening || isOpened)
		{
			return;
		}

		isOpening = true;

		let dialogId = null;

		layout.setListener((eventName) => {
			if (eventName === 'onViewHidden' && dialogId)
			{
				BX.postComponentEvent(ONBOARDING_OPEN_CHAT_EVENT, [dialogId]);
			}
		});

		try
		{
			const banner = await BitrixGptOnboardingBanner.show({
				onClose: ({ dialogId: id } = {}) => {
					dialogId = id ?? null;
					layout.close();
				},
			});

			if (!banner)
			{
				return;
			}

			isOpened = true;
			void Tourist.remember(ONBOARDING_TOURIST_EVENT);
		}
		catch (error)
		{
			console.error('BitrixGptOnboarding: failed to open banner', error);
		}
		finally
		{
			isOpening = false;
		}
	});
})();
