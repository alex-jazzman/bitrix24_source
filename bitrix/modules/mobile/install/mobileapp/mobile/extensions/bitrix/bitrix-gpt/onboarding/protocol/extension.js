/**
 * @module bitrix-gpt/onboarding/protocol
 */
jn.define('bitrix-gpt/onboarding/protocol', (require, exports, module) => {
	const storage = () => Application.sharedStorage('bitrix-gpt.onboarding');
	const key = (name) => `${name}:${env.userId}`;
	const OnboardingEvents = {
		REQUEST: 'BitrixGPT.Onboarding:request',
		REVOKE: 'BitrixGPT.Onboarding:revoke',
		CLOSED: 'BitrixGPT.Onboarding:closed',
		CLAIM: 'BitrixGPT.Onboarding:claim',
		CLAIM_RELEASED: 'BitrixGPT.Onboarding:opened',
	};

	class OnboardingProtocol
	{
		/** @param {string|null} ownerToken */
		static setPresentationToken(ownerToken)
		{
			storage().set(key('presentation'), ownerToken ?? '');
		}

		/**
		 * @param {string} ownerToken
		 * @return {boolean}
		 */
		static isPresentationCurrent(ownerToken)
		{
			return Boolean(ownerToken) && storage().get(key('presentation')) === ownerToken;
		}

		/** @param {string|null} ownerToken */
		static setOpenToken(ownerToken)
		{
			storage().set(key('open'), ownerToken ?? '');
		}

		/**
		 * @param {string} ownerToken
		 * @return {boolean}
		 */
		static isOpenCurrent(ownerToken)
		{
			return Boolean(ownerToken) && storage().get(key('open')) === ownerToken;
		}
	}

	module.exports = { OnboardingProtocol, OnboardingEvents };
});
