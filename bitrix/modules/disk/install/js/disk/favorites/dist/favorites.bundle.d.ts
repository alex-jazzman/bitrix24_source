/* eslint-disable */
declare global {
	namespace BX.Disk {
		/**
		 * The favorites data of the list (`arResult['FAVORITES']` of disk.folder.list) and the callbacks of the legacy list.
		 */
		type FolderListFavoritesOptions = {
			componentId: string;
			enabled: boolean;
			filterActive: boolean;
			loadError: boolean;
			showOnboarding: boolean;
			container: HTMLElement;
			removeRow: (id: number) => void;
			getRowCount: () => number;
			reload: () => void;
		};

		/**
		 * The favorites of the list of Disk: the stars of the rows and the cards, the group actions, the states of the list
		 * under the filter of the favorites and the hint. The legacy list only tells where the rows are and how to take one
		 * away; a list without the feature gets an object that does nothing.
		 */
		class FolderListFavorites {
			static create(options: FolderListFavoritesOptions, dependencies?: FolderListFavoritesDependencies): FolderListFavorites;
			constructor(options: FolderListFavoritesOptions, dependencies: FolderListFavoritesDependencies);
			/**
			 * Puts a star on every placeholder of the rows; called again after every redraw of the grid.
			 */
			mountGridStars(root: HTMLElement): void;
			mountTileStar(objectId: number, isFolder: boolean, isFavorite: boolean, target: HTMLElement, name?: string): void;
			/**
			 * The mark the store keeps for the object, so the list can put it back on a card it redraws;
			 * null when the list has no favorites or the id is not one of an object.
			 */
			isFavorite(objectId: number): boolean | null;
			/**
			 * An inline rename changes the title of the card in place, without a redraw that would remount the star,
			 * so the list hands the new name over; the state of the star is not touched.
			 */
			updateName(objectId: number, name: string): void;
			addSelected(objectIds: number[]): Promise<void>;
			removeSelected(objectIds: number[]): Promise<void>;
			/**
			 * The filter of the list is applied over ajax, so the page learns of the favorites filter from the legacy list.
			 */
			setFilterActive(filterActive: boolean): void;
			/**
			 * The page is drawn once, so a list redrawn over ajax tells of its failure in the answer of the redraw.
			 */
			setLoadError(loadError: boolean): void;
			destroy(): void;
		}
	}
}

/**
 * What the facade talks to outside the page: the controller and the platform services. The list gets the real ones.
 */
type FolderListFavoritesDependencies = {
	service: FavoritesService & OnboardingService;
	notificationCenter: NotificationCenter;
	queue: OnboardingQueue;
	popupManager: HintPopupManager;
	announcer: HintAnnouncer;
};

type FavoritesService = {
	addFavorites(objectIds: number[]): Promise<FavoriteItemResult[]>;
	removeFavorites(objectIds: number[]): Promise<FavoriteItemResult[]>;
};

type FavoriteItemResult = {
	objectId: number;
	status: FavoriteItemStatus;
	isFavorite: boolean | null;
};

type FavoriteItemStatus = 'changed' | 'unchanged' | 'accessDenied' | 'notFound' | 'failed';

type OnboardingService = {
	completeOnboarding(): Promise<void>;
};

/**
 * BX.UI.Notification.Center of ui.notification; the application passes it in.
 */
type NotificationCenter = {
	notify(options: BX.UI.Notification.NotifyOptions): unknown;
};

/**
 * BX.UI.BannerDispatcher.normal of ui.banner-dispatcher; the application passes it in.
 */
type OnboardingQueue = {
	toQueue(launch: (onDone: () => void) => Object): void;
};

/**
 * BX.Main.PopupManager of main.popup; the application passes it in.
 */
type HintPopupManager = {
	create(options: BX.Main.PopupOptions): BX.Main.Popup;
};

/**
 * BX.UI.A11y.LiveAnnouncer of ui.a11y; the application passes it in.
 */
type HintAnnouncer = {
	announce(message: string): unknown;
};

export {};
