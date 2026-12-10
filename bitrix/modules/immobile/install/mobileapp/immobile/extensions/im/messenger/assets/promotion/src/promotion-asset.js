/**
 * @module im/messenger/assets/promotion/src/promotion-asset
 */
jn.define('im/messenger/assets/promotion/src/promotion-asset', (require, exports, module) => {
	const pathToFolder = `${currentDomain}/bitrix/mobileapp/immobile/extensions/im/messenger/assets/promotion`;
	const folderAllOnboardingAssetNames = Object.freeze([
		'folder-all-onboarding-folder',
		'folder-all-onboarding-tasks',
		'folder-all-onboarding-settings',
	]);

	class PromotionAsset
	{
		static get copilotInDefaultTabUrl()
		{
			return `${currentDomain}/bitrix/mobileapp/immobile/extensions/im/messenger/assets/promotion/svg/copilot-in-default-tab.svg`;
		}

		static get recentTasksUrl()
		{
			return `${currentDomain}/bitrix/mobileapp/immobile/extensions/im/messenger/assets/promotion/png/tasks-recent-tab.png`;
		}

		static get folderAllOnboardingFolderUrl()
		{
			return PromotionAsset.#getPngUrl(folderAllOnboardingAssetNames[0]);
		}

		static get folderAllOnboardingTasksUrl()
		{
			return PromotionAsset.#getPngUrl(folderAllOnboardingAssetNames[1]);
		}

		static get folderAllOnboardingSettingsUrl()
		{
			return PromotionAsset.#getPngUrl(folderAllOnboardingAssetNames[2]);
		}

		static get folderAllOnboardingWebpUrls()
		{
			return folderAllOnboardingAssetNames.map((name) => PromotionAsset.#getWebpUrl(name));
		}

		static get folderAllOnboardingImages()
		{
			return folderAllOnboardingAssetNames.map((name) => ({
				uri: PromotionAsset.#getWebpUrl(name),
				fallbackUri: PromotionAsset.#getPngUrl(name),
			}));
		}

		static getFolderAllOnboardingUrls(isReady)
		{
			return folderAllOnboardingAssetNames.map((name) => {
				const webpUrl = PromotionAsset.#getWebpUrl(name);

				return isReady(webpUrl) ? webpUrl : PromotionAsset.#getPngUrl(name);
			});
		}

		static #getPngUrl(name)
		{
			return `${pathToFolder}/png/${name}.png`;
		}

		static #getWebpUrl(name)
		{
			return `${pathToFolder}/webp/${name}.webp`;
		}
	}

	module.exports = { PromotionAsset };
});
