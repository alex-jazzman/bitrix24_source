import { Loc, Tag, Text, Event, Dom } from 'main.core';

export type UsagesFolder = {
	id: number;
	title: string;
};

export type UsagesPlace = {
	processTitle: string;
	stageTitle: string;
	url: string | null;
};

export type UsagesData = {
	folder: UsagesFolder | null;
	places: UsagesPlace[];
	placesComplete: boolean;
	placesChecked: boolean;
	/** True while the places search is still running inside the open popup. */
	placesPending?: boolean;
	/**
	 * True when the popup asked for usages and the check finished (success or failure).
	 * Absent when usages were never requested (kit / bulk / safe-folder delete).
	 */
	placesAttempted?: boolean;
};

export type UsagesBlockOptions = {
	data: UsagesData;
	onFolderClick?: (folderId: number) => void;
};

/**
 * Tells the user where the template is used, inside the deletion popup. While the places search
 * runs, the block shows a checking state for robots; after the answer arrives it draws the folder,
 * the places and the incompleteness or failure note. A template that is used nowhere gets no block.
 */
export class UsagesBlock
{
	#options: UsagesBlockOptions;

	constructor(options: UsagesBlockOptions)
	{
		this.#options = options;
	}

	render(): HTMLDivElement | null
	{
		const data = this.#options.data;
		const folder = data.folder ?? null;
		const placesPending = Boolean(data.placesPending);
		const hasPlaces = data.placesChecked && data.places.length > 0;
		const placesIncomplete = data.placesChecked && !data.placesComplete;
		// placesChecked=false alone is also the server "not checked" answer; only an attempted
		// client check may draw the failure note — otherwise kit/bulk deletes would look broken
		const placesFailed = !placesPending && Boolean(data.placesAttempted) && !data.placesChecked;
		const showAdvice = folder !== null || hasPlaces || placesIncomplete;

		if (
			folder === null
			&& !placesPending
			&& !hasPlaces
			&& !placesIncomplete
			&& !placesFailed
		)
		{
			return null;
		}

		const block = Tag.render<HTMLDivElement>`
			<div class="sign-folder-usages" data-test-id="sign-folder-usages"></div>
		`;

		if (folder !== null)
		{
			Dom.append(this.#renderFolder(folder), block);
		}

		if (placesPending)
		{
			Dom.append(this.#renderPlacesChecking(), block);
		}
		else if (placesFailed)
		{
			Dom.append(this.#renderPlacesFailed(), block);
		}
		else if (hasPlaces || placesIncomplete)
		{
			if (hasPlaces)
			{
				Dom.append(this.#renderPlaces(data.places), block);
			}

			if (placesIncomplete)
			{
				Dom.append(this.#renderPlacesIncomplete(), block);
			}
		}

		if (showAdvice)
		{
			Dom.append(this.#renderAdvice(), block);
		}

		return block;
	}

	#renderFolder(folder: UsagesFolder): HTMLDivElement
	{
		// the folder is opened by the caller in a slider, so the link has no href of its own - the
		// role and the tab stop are what keeps it reachable from the keyboard
		const link = Tag.render<HTMLAnchorElement>`
			<a
				class="sign-folder-usages__link"
				data-test-id="sign-folder-usages-folder-link"
				role="link"
				tabindex="0"
			>
				${Text.encode(folder.title)}
			</a>
		`;
		const open = () => {
			this.#options.onFolderClick?.(folder.id);
		};
		Event.bind(link, 'click', open);
		Event.bind(link, 'keydown', (event: KeyboardEvent) => {
			if (event.key === 'Enter' || event.key === ' ')
			{
				event.preventDefault();
				open();
			}
		});

		return Tag.render`
			<div class="sign-folder-usages__item" data-test-id="sign-folder-usages-folder">
				<span>${Text.encode(Loc.getMessage('SIGN_V2_GRID_COMPONENTS_FOLDER_USAGES_FOLDER_LABEL') ?? '')}</span>
				${link}
			</div>
		`;
	}

	#renderPlacesChecking(): HTMLDivElement
	{
		return Tag.render`
			<div
				class="sign-folder-usages__places-checking"
				data-test-id="sign-folder-usages-places-checking"
				aria-busy="true"
			>
				<span class="sign-folder-usages__places-checking-text">
					${Text.encode(Loc.getMessage('SIGN_V2_GRID_COMPONENTS_FOLDER_USAGES_PLACES_CHECKING') ?? '')}
				</span>
				<span
					class="sign-folder-usages__places-checking-loader"
					data-test-id="sign-folder-usages-places-checking-loader"
				></span>
			</div>
		`;
	}

	#renderPlaces(places: UsagesPlace[]): HTMLDivElement
	{
		const list = Tag.render<HTMLUListElement>`
			<ul class="sign-folder-usages__places-list" data-test-id="sign-folder-usages-places"></ul>
		`;

		places.forEach((place) => {
			Dom.append(this.#renderPlace(place), list);
		});

		return Tag.render`
			<div class="sign-folder-usages__places">
				<div class="sign-folder-usages__places-label">
					${Text.encode(Loc.getMessage('SIGN_V2_GRID_COMPONENTS_FOLDER_USAGES_PLACES_LABEL') ?? '')}
				</div>
				${list}
			</div>
		`;
	}

	#renderPlace(place: UsagesPlace): HTMLLIElement
	{
		const title = `${place.processTitle} — ${place.stageTitle}`;
		const content = place.url
			? Tag.render`
				<a
					class="sign-folder-usages__link"
					data-test-id="sign-folder-usages-place-link"
					href="${Text.encode(place.url)}"
					target="_blank"
					rel="noopener noreferrer"
				>${Text.encode(title)}</a>
			`
			: Tag.render`
				<span data-test-id="sign-folder-usages-place-text">${Text.encode(title)}</span>
			`;

		return Tag.render`
			<li class="sign-folder-usages__places-item" data-test-id="sign-folder-usages-place">
				${content}
			</li>
		`;
	}

	#renderPlacesIncomplete(): HTMLDivElement
	{
		return Tag.render`
			<div class="sign-folder-usages__note" data-test-id="sign-folder-usages-places-incomplete">
				${Text.encode(Loc.getMessage('SIGN_V2_GRID_COMPONENTS_FOLDER_USAGES_PLACES_INCOMPLETE') ?? '')}
			</div>
		`;
	}

	#renderPlacesFailed(): HTMLDivElement
	{
		return Tag.render`
			<div class="sign-folder-usages__note" data-test-id="sign-folder-usages-places-failed">
				${Text.encode(Loc.getMessage('SIGN_V2_GRID_COMPONENTS_FOLDER_USAGES_PLACES_FAILED') ?? '')}
			</div>
		`;
	}

	#renderAdvice(): HTMLDivElement
	{
		return Tag.render`
			<div class="sign-folder-usages__advice" data-test-id="sign-folder-usages-advice">
				${Text.encode(Loc.getMessage('SIGN_V2_GRID_COMPONENTS_FOLDER_USAGES_ADVICE') ?? '')}
			</div>
		`;
	}
}
