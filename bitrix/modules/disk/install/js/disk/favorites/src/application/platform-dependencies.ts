import { PopupManager } from 'main.popup';
import { LiveAnnouncer } from 'ui.a11y';
import { BannerDispatcher } from 'ui.banner-dispatcher';
import { Center } from 'ui.notification';

import { addFavorites, completeOnboarding, removeFavorites } from '../infrastructure/service/favorites/favorites';
import { type FolderListFavoritesDependencies } from './folder-list-favorites';

/**
 * The real services of the page: the controller of the favorites and the platform extensions.
 */
export function createPlatformDependencies(): FolderListFavoritesDependencies
{
	return {
		service: { addFavorites, removeFavorites, completeOnboarding },
		notificationCenter: Center,
		queue: BannerDispatcher.normal,
		popupManager: PopupManager,
		announcer: LiveAnnouncer,
	};
}
