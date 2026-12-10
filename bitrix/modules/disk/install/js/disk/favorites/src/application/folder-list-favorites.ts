import { Dom, Tag } from 'main.core';

import { FavoriteStar } from '../component/favorite-star/favorite-star';
import { type HintAnnouncer, type HintPopupManager } from '../component/onboarding-hint/onboarding-hint';
import { runBulk } from '../feature/bulk-favorites/bulk-favorites';
import { FilterResult } from '../feature/filter-result/filter-result';
import { createNotifyResult, type NotificationCenter } from '../feature/notify-result/notify-result';
import { showOnboarding, type OnboardingQueue, type OnboardingService } from '../feature/onboarding/onboarding';
import {
	toggleFavorite,
	type FavoritesService,
	type ToggleFavoriteDeps,
} from '../feature/toggle-favorite/toggle-favorite';
import { FavoriteStateStore } from '../model/favorite-state/favorite-state';

/**
 * The favorites data of the list (`arResult['FAVORITES']` of disk.folder.list) and the callbacks of the legacy list.
 */
export type FolderListFavoritesOptions = {
	componentId: string,
	enabled: boolean,
	filterActive: boolean,
	loadError: boolean,
	showOnboarding: boolean,
	container: HTMLElement,
	removeRow: (id: number) => void,
	getRowCount: () => number,
	reload: () => void,
};

/**
 * What the facade talks to outside the page: the controller and the platform services. The list gets the real ones.
 */
export type FolderListFavoritesDependencies = {
	service: FavoritesService & OnboardingService,
	notificationCenter: NotificationCenter,
	queue: OnboardingQueue,
	popupManager: HintPopupManager,
	announcer: HintAnnouncer,
};

const PLACEHOLDER_SELECTOR = '.js-disk-favorite-star[data-object-id][data-favorite]';
const STAR_SELECTOR = '.js-disk-favorite-star';
const FOLDER_ROW_SELECTOR = '[data-is-folder]';
const ONBOARDING_ANCHOR_SELECTOR = '.main-ui-filter-search';
const TILE_STAR_CONTEXT_CLASS = '--ui-context-content-light';

type DependenciesFactory = () => FolderListFavoritesDependencies;

let defaultDependencies: DependenciesFactory | null = null;

/**
 * The entry point of the extension hands over the platform services; the unit tests pass fakes to create instead.
 */
export function provideDefaultDependencies(factory: DependenciesFactory): void
{
	defaultDependencies = factory;
}

function createDefaultDependencies(): FolderListFavoritesDependencies
{
	if (!defaultDependencies)
	{
		throw new Error('disk.favorites: the platform services are not provided');
	}

	return defaultDependencies();
}

function toObjectId(value: string | undefined): number | null
{
	const id = Number(value);

	return Number.isInteger(id) && id > 0 ? id : null;
}

/**
 * The favorites of the list of Disk: the stars of the rows and the cards, the group actions, the states of the list
 * under the filter of the favorites and the hint. The legacy list only tells where the rows are and how to take one
 * away; a list without the feature gets an object that does nothing.
 */
export class FolderListFavorites
{
	#options: FolderListFavoritesOptions;
	#store: FavoriteStateStore = new FavoriteStateStore();
	#deps: ToggleFavoriteDeps;
	#stars: Map<number, FavoriteStar[]> = new Map();
	#names: Map<number, string> = new Map();
	#filterActive: boolean;
	#loadError: boolean;
	#filterResult: FilterResult | null = null;
	#stateHost: HTMLElement | null = null;
	#isDestroyed: boolean = false;

	static create(
		options: FolderListFavoritesOptions,
		dependencies: FolderListFavoritesDependencies = createDefaultDependencies(),
	): FolderListFavorites
	{
		return new FolderListFavorites(options, dependencies);
	}

	constructor(options: FolderListFavoritesOptions, dependencies: FolderListFavoritesDependencies)
	{
		this.#options = options;
		this.#filterActive = options.filterActive === true;
		this.#loadError = options.loadError === true;
		this.#deps = {
			store: this.#store,
			service: dependencies.service,
			notify: createNotifyResult(dependencies.notificationCenter),
			onRowGone: (id: number): void => this.#removeRow(id),
		};

		if (!this.#isEnabled())
		{
			return;
		}

		this.#resetFilterResult().render();

		if (options.showOnboarding === true)
		{
			showOnboarding({
				anchorSelector: ONBOARDING_ANCHOR_SELECTOR,
				service: dependencies.service,
				queue: dependencies.queue,
				popupManager: dependencies.popupManager,
				announcer: dependencies.announcer,
			});
		}
	}

	/**
	 * Puts a star on every placeholder of the rows; called again after every redraw of the grid.
	 */
	mountGridStars(root: HTMLElement): void
	{
		if (!this.#isEnabled() || !root)
		{
			return;
		}

		const placeholders = [...root.querySelectorAll<HTMLElement>(PLACEHOLDER_SELECTOR)];
		const entries: Array<[number, boolean]> = [];
		placeholders.forEach((placeholder: HTMLElement) => {
			const objectId = toObjectId(placeholder.dataset.objectId);
			if (objectId !== null)
			{
				entries.push([objectId, placeholder.dataset.favorite === '1']);
				this.#rememberName(objectId, placeholder.dataset.name);
			}
		});
		this.#store.hydrate(entries);

		placeholders.forEach((placeholder: HTMLElement) => {
			const objectId = toObjectId(placeholder.dataset.objectId);
			if (objectId === null)
			{
				return;
			}

			const row = placeholder.closest<HTMLElement>(FOLDER_ROW_SELECTOR);
			const isFolder = row?.dataset.isFolder === 'true';
			placeholder.replaceWith(this.#createStar(objectId, isFolder));
		});

		this.#filterResult?.render();
	}

	mountTileStar(objectId: number, isFolder: boolean, isFavorite: boolean, target: HTMLElement, name?: string): void
	{
		const id = toObjectId(String(objectId));
		if (!this.#isEnabled() || id === null || !target)
		{
			return;
		}

		this.#rememberName(id, name);
		this.#store.hydrate([[id, isFavorite === true]]);
		if (target.querySelector(`:scope > ${STAR_SELECTOR}`))
		{
			return;
		}

		const star = this.#createStar(id, isFolder === true);
		// The cards of the tile are light, but they lie on the background of the theme of the page, whose
		// tokens are the ones for the dark one: the empty star would be white on a white card.
		Dom.addClass(star, TILE_STAR_CONTEXT_CLASS);
		Dom.append(star, target);
	}

	/**
	 * The mark the store keeps for the object, so the list can put it back on a card it redraws;
	 * null when the list has no favorites or the id is not one of an object.
	 */
	isFavorite(objectId: number): boolean | null
	{
		const id = toObjectId(String(objectId));
		if (!this.#isEnabled() || id === null)
		{
			return null;
		}

		return this.#store.isFavorite(id);
	}

	/**
	 * An inline rename changes the title of the card in place, without a redraw that would remount the star,
	 * so the list hands the new name over; the state of the star is not touched.
	 */
	updateName(objectId: number, name: string): void
	{
		const id = toObjectId(String(objectId));
		if (!this.#isEnabled() || id === null)
		{
			return;
		}

		this.#rememberName(id, name);
	}

	async addSelected(objectIds: number[]): Promise<void>
	{
		if (!this.#isEnabled())
		{
			return;
		}

		await runBulk('add', objectIds, this.#deps);
	}

	async removeSelected(objectIds: number[]): Promise<void>
	{
		if (!this.#isEnabled())
		{
			return;
		}

		const summary = await runBulk('remove', objectIds, this.#deps);
		summary.succeeded
			.filter((id: number) => !this.#store.isFavorite(id))
			.forEach((id: number) => this.#filterResult?.onUnmarked(id))
		;
	}

	/**
	 * The filter of the list is applied over ajax, so the page learns of the favorites filter from the legacy list.
	 */
	setFilterActive(filterActive: boolean): void
	{
		const isActive = filterActive === true;
		// The legacy list runs the applied filter again on its start: the list stays the one the page came with.
		if (!this.#isEnabled() || isActive === this.#filterActive)
		{
			return;
		}

		this.#filterActive = isActive;
		// The failure of the first load says nothing of the list the new filter brings.
		this.#loadError = false;
		this.#resetFilterResult();
	}

	/**
	 * The page is drawn once, so a list redrawn over ajax tells of its failure in the answer of the redraw.
	 */
	setLoadError(loadError: boolean): void
	{
		const isError = loadError === true;
		if (!this.#isEnabled() || isError === this.#loadError)
		{
			return;
		}

		this.#loadError = isError;
		this.#resetFilterResult().render();
	}

	destroy(): void
	{
		this.#isDestroyed = true;
		this.#stars.forEach((stars: FavoriteStar[]) => stars.forEach((star: FavoriteStar) => star.destroy()));
		this.#stars.clear();
		this.#names.clear();
		Dom.remove(this.#stateHost);
		this.#stateHost = null;
		this.#filterResult = null;
	}

	#isEnabled(): boolean
	{
		return this.#options.enabled === true && !this.#isDestroyed;
	}

	#rememberName(objectId: number, name: string | undefined): void
	{
		const value = (name ?? '').trim();
		if (value !== '')
		{
			this.#names.set(objectId, value);
		}
	}

	#createStar(objectId: number, isFolder: boolean): HTMLButtonElement
	{
		// A star whose row was redrawn has left the page: it no longer needs to follow the store.
		const kept = (this.#stars.get(objectId) ?? []).filter((star: FavoriteStar) => {
			if (star.render().isConnected)
			{
				return true;
			}

			star.destroy();

			return false;
		});

		const star = new FavoriteStar({
			objectId,
			isFolder,
			store: this.#store,
			onToggle: (): void => {
				void this.#toggle(objectId, isFolder);
			},
		});
		kept.push(star);
		this.#stars.set(objectId, kept);

		return star.render();
	}

	async #toggle(objectId: number, isFolder: boolean): Promise<void>
	{
		const wasFavorite = this.#store.isFavorite(objectId);
		let isGone = false;
		await toggleFavorite({ objectId, isFolder, name: this.#names.get(objectId) ?? '' }, {
			...this.#deps,
			onRowGone: (id: number): void => {
				isGone = true;
				this.#removeRow(id);
			},
		});

		if (wasFavorite && !isGone && !this.#store.isFavorite(objectId) && !this.#store.isPending(objectId))
		{
			this.#filterResult?.onUnmarked(objectId);
		}
	}

	#removeRow(id: number): void
	{
		this.#options.removeRow(id);
		this.#filterResult?.render();
	}

	#resetFilterResult(): FilterResult
	{
		Dom.remove(this.#stateHost);
		const stateHost: HTMLElement = Tag.render`<div class="disk-favorites-list-state"></div>`;
		this.#stateHost = stateHost;
		Dom.append(stateHost, this.#options.container);

		const filterResult = new FilterResult({
			filterActive: this.#filterActive,
			loadError: this.#loadError,
			removeRow: (id: number): void => this.#options.removeRow(id),
			getRowCount: (): number => this.#options.getRowCount(),
			container: stateHost,
			reload: (): void => {
				this.#loadError = false;
				this.#resetFilterResult();
				this.#options.reload();
			},
		});
		this.#filterResult = filterResult;

		return filterResult;
	}
}
