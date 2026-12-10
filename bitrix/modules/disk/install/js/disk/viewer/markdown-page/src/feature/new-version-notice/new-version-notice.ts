import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Alert, AlertDesign } from 'ui.system.alert';

import { markdownEditorService } from '../../infrastructure/service/markdown-editor/markdown-editor';
import { browserScheduler, type Scheduler } from '../../lib/scheduler/scheduler';

export type NewVersionNoticeDeps = {
	scheduler?: Scheduler,
	// PULL-01: keeps the subscription of the viewer to the tag of the object alive
	watchObject?: (pullTag: string) => boolean,
	reload?: () => void,
	getCurrentUserId?: () => number,
};

export type NewVersionWatch = {
	objectId: number,
	pullTag: string | null,
	// the plaque is ready: the page puts it over the content
	onShow: (notice: HTMLElement) => void,
};

/**
 * The plaque "a new version of the file appeared" over a viewing tab (AC-038): one plaque until the page
 * is reloaded, however many writes follow. The writes of the user in this very tab are no news to it:
 * while it edits and for a while after its own release they are taken as its own.
 */
export class NewVersionNotice
{
	#scheduler: Scheduler;
	#watchObject: (pullTag: string) => boolean;
	#reload: () => void;
	#getCurrentUserId: () => number;

	#watch: NewVersionWatch | null = null;
	#isEditing: boolean = false;
	#suppressOwnUntil: number = 0;
	#notice: HTMLElement | null = null;

	constructor(deps: NewVersionNoticeDeps = {})
	{
		this.#scheduler = deps.scheduler ?? browserScheduler;
		this.#watchObject = deps.watchObject ?? (
			(pullTag: string): boolean => markdownEditorService.watchObject(pullTag)
		);
		this.#reload = deps.reload ?? ((): void => {
			globalThis.location.reload();
		});
		this.#getCurrentUserId = deps.getCurrentUserId ?? getCurrentUserId;
	}

	/** A guest has no tag: the page then never hears of new versions. */
	watch(watch: NewVersionWatch): void
	{
		if (!Type.isStringFilled(watch.pullTag) || watch.objectId <= 0)
		{
			return;
		}

		this.#watch = watch;
		this.#watchObject(watch.pullTag);
	}

	setEditing(isEditing: boolean): void
	{
		this.#isEditing = isEditing;
	}

	/** Own writes reach the tab some time after its release: until the moment they are not news. */
	suppressOwnUntil(timestamp: number): void
	{
		this.#suppressOwnUntil = Math.max(this.#suppressOwnUntil, timestamp);
	}

	/** PULL-01 `disk`/`contentUpdated`: the object and the user who wrote it. */
	applyFromPull(objectId: number, updatedBy: number | null): void
	{
		if (this.#watch === null || this.#notice !== null || objectId !== this.#watch.objectId)
		{
			return;
		}

		if (this.#isOwn(updatedBy) && (this.#isEditing || this.#scheduler.now() < this.#suppressOwnUntil))
		{
			return;
		}

		this.#notice = this.#render();
		this.#watch.onShow(this.#notice);
	}

	isShown(): boolean
	{
		return this.#notice !== null;
	}

	#isOwn(updatedBy: number | null): boolean
	{
		const userId = this.#getCurrentUserId();

		return updatedBy !== null && userId > 0 && updatedBy === userId;
	}

	#render(): HTMLElement
	{
		const text: HTMLElement = Tag.render`<span class="disk-md-viewer-page__notice-text"></span>`;
		text.textContent = Loc.getMessage('DISK_MARKDOWN_PAGE_NEW_VERSION') ?? '';

		const reload = new Button({
			useAirDesign: true,
			style: AirButtonStyle.OUTLINE,
			size: ButtonSize.SMALL,
			collapsedIcon: '',
			text: Loc.getMessage('DISK_MARKDOWN_PAGE_NEW_VERSION_RELOAD') ?? '',
			className: 'disk-md-viewer-page__notice-reload',
			dataset: { testid: 'disk-md-viewer-new-version-reload' },
		}).render();
		Event.bind(reload, 'click', (): void => {
			this.#reload();
		});

		const content: HTMLElement = Tag.render`
			<div class="disk-md-viewer-page__notice-content">${text}${reload}</div>
		`;
		const alert = new Alert({ design: AlertDesign.tinted, content }).render();

		const notice: HTMLElement = Tag.render`
			<div class="disk-md-viewer-page__notice" role="status" data-testid="disk-md-viewer-new-version"></div>
		`;
		Dom.append(alert, notice);

		return notice;
	}
}

function getCurrentUserId(): number
{
	const userId = Number(Loc.getMessage('USER_ID'));

	return Number.isInteger(userId) ? userId : 0;
}

/** The one notice of the page: the pull handler of the module and the page meet at it. */
export const pageNewVersionNotice = new NewVersionNotice();
