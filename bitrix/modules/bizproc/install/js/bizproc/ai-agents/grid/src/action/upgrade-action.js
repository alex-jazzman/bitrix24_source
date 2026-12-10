import { ajax, Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';
import { UI } from 'ui.notification';
import { Text as TypographyText } from 'ui.system.typography';
import { SetupTemplate, type FieldsSubmitReview } from 'bizproc.setup-template';

import { ACTION_TYPE, AJAX_REQUEST_TYPE, GRID_API_ACTION, UPGRADE_STATUS } from '../constants';
import { gridApi } from '../api';
import { RowHelper } from '../row-helper';
import { AjaxErrorHandler } from '../handler/ajax-error-handler';

import {
	type UpgradeActionParams,
	type ActionConfig,
	type UpgradeActionDataType,
	type UpgradeAgentResponse,
	type FetchAiAgentRowResponse,
} from '../types';

import { BaseAction } from './base-action';

// Template ids the upgrade is already busy with: the confirmation dialog is open,
// the upgrade itself is running, or the review panel is open. A fresh action
// instance is created per grid click, so the guard against re-triggering the
// upgrade must live outside the instance.
const busyTemplates: Set<number> = new Set();

const TEST_ID = {
	POPUP: 'bizproc-ai-agents-grid-upgrade-popup',
	VERSIONS: 'bizproc-ai-agents-grid-upgrade-versions',
	ACTIVE_RUNS: 'bizproc-ai-agents-grid-upgrade-active-runs',
	CHANGELOG: 'bizproc-ai-agents-grid-upgrade-changelog',
	CHANGELOG_TITLE: 'bizproc-ai-agents-grid-upgrade-changelog-title',
	CHANGELOG_LIST: 'bizproc-ai-agents-grid-upgrade-changelog-list',
	CHANGELOG_ITEM: 'bizproc-ai-agents-grid-upgrade-changelog-item',
	CUSTOMIZED_WARNING: 'bizproc-ai-agents-grid-upgrade-customized-warning',
};

// The block unfolds under this class: it is what the stylesheet hangs the transition on, and it
// goes away again once the height is back in the hands of the stylesheet.
const CHANGELOG_EXPANDING_CLASS = '--expanding';

// A ceiling for the unfolding and not its duration - the transition of the stylesheet ends long
// before it. It only keeps an unfolding that never really started, in a dialog no browser is
// animating, from holding the step open for good.
const CHANGELOG_EXPAND_TIMEOUT = 1000;

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';

// How long the dialog gives the list to arrive before it opens without it. A ceiling on the wait
// and never a timeout of the request: once it expires the dialog opens whatever the request is
// doing, and the answer - or the refusal, or the eight-second timeout the api client holds - still
// reaches the dialog that already stands. The confirmation of the upgrade waits for no optional
// request, and a list already in hand is worth a glance rather than an unfolding.
const CHANGELOG_FIRST_FRAME_WAIT = 400;

export class UpgradeAction extends BaseAction
{
	templateId: ?number;
	isCustomized: boolean = false;
	versionChangelog: Array<string> = [];
	#isReviewOpen: boolean = false;
	#isDialogShown: boolean = false;
	#isDialogClosed: boolean = false;
	#confirmationPopup: ?MessageBox = null;
	#changelogAnchor: ?HTMLElement = null;
	#changelogTitleId: string = '';
	#changelogList: ?HTMLElement = null;

	static getActionId(): string
	{
		return ACTION_TYPE.UPGRADE;
	}

	// The confirmation closes the dialog before running, which frees the agent, so the guard is
	// taken again here and held until the request comes back — or, when the request answers with
	// a review, until the panel closes.
	async run(): void
	{
		this.#markBusy();

		try
		{
			await this.sendActionRequest();
		}
		finally
		{
			if (!this.#isReviewOpen)
			{
				this.#markFree();
			}
		}
	}

	// Block a second run (and its confirmation popup) while this agent is already
	// busy — the row keeps the "upgrade" action until the upgrade actually
	// completes, so it can otherwise be clicked again while the confirmation
	// dialog stands open or while the review panel is open.
	//
	// The changelog is asked for alongside the dialog and never before it (ALG-12).
	// The dialog then gives that request a glance of 400 ms: an answer that makes it
	// is built into the first frame of the dialog and moves nothing, and an answer
	// that does not lands in the dialog later, unfolding into it.
	async execute(): Promise<void>
	{
		if (this.templateId && busyTemplates.has(this.templateId))
		{
			return;
		}

		this.#markBusy();

		const changelog = this.#loadVersionChangelog();
		const isChangelogInFirstFrame = await this.#raceChangelogToDialog(changelog);

		try
		{
			await super.execute();
		}
		catch (error)
		{
			this.#markFree();

			throw error;
		}

		if (isChangelogInFirstFrame)
		{
			this.#syncChangelogFocusability();

			return;
		}

		await this.#showVersionChangelog(changelog);
	}

	/**
	 * A glance at the answer before the dialog opens, worth `CHANGELOG_FIRST_FRAME_WAIT` and not a
	 * millisecond more. An answer within it is taken and reported, so the dialog is assembled with
	 * the block already in it; an expired wait leaves the list to `#showVersionChangelog()` and the
	 * dialog opens at once, exactly as it does today.
	 */
	async #raceChangelogToDialog(request: Promise<Array<string>>): Promise<boolean>
	{
		const expired = {};
		let ceiling = null;

		const answer = await Promise.race([
			request,
			new Promise((resolve) => {
				ceiling = setTimeout(() => resolve(expired), CHANGELOG_FIRST_FRAME_WAIT);
			}),
		]);

		clearTimeout(ceiling);

		if (answer === expired)
		{
			return false;
		}

		this.versionChangelog = answer;

		return true;
	}

	#closeDialog(): void
	{
		this.#isDialogClosed = true;
		this.#markFree();
	}

	#markBusy(): void
	{
		busyTemplates.add(this.templateId);
	}

	#markFree(): void
	{
		busyTemplates.delete(this.templateId);
	}

	/**
	 * The list belongs to the dialog, so it is asked for when the dialog opens and never on a row
	 * render. Nothing here can keep the dialog closed or delay the confirmation: the request runs
	 * beside the dialog, and every failure comes back from the api client as an empty list.
	 */
	#loadVersionChangelog(): Promise<Array<string>>
	{
		this.versionChangelog = [];

		return this.templateId ? gridApi.fetchVersionChangelog(this.templateId) : Promise.resolve([]);
	}

	/**
	 * The answer the dialog did not wait for (ALG-12): it enters the standing dialog only when there
	 * is a list to show. An empty list — including every failure, which the api client reports as
	 * one — leaves the dialog exactly as it opened (AC-009), and that is the common case: most
	 * deliveries carry no changelog at all, and nothing about such a dialog may move.
	 *
	 * A dialog closed before the answer arrived gets nothing: the operator is done with it, and the
	 * upgrade may already be running.
	 */
	async #showVersionChangelog(request: Promise<Array<string>>): Promise<void>
	{
		this.versionChangelog = await request;

		if (
			this.#isDialogClosed
			|| !this.#changelogAnchor
			|| !Type.isArrayFilled(this.versionChangelog)
		)
		{
			return;
		}

		const block = this.#renderVersionChangelog();

		Dom.insertBefore(block, this.#changelogAnchor);

		await this.#expandChangelog(block);

		this.#syncChangelogFocusability();
		this.#keepDialogInWindow();
	}

	/**
	 * The block joins a dialog that already stands, so it unfolds to its height instead of jumping
	 * to it. The height is driven from here because the stylesheet cannot know it, and handed back
	 * as soon as the unfolding is over, so a list that reflows later is not held to a stale number.
	 *
	 * Motion the viewer asked not to see is never started, and neither is the unfolding of a block
	 * that measures nothing — one in a dialog no browser is laying out.
	 */
	#expandChangelog(block: HTMLElement): Promise<void>
	{
		const fullHeight = block.getBoundingClientRect().height;

		if (fullHeight === 0 || window.matchMedia(REDUCED_MOTION_QUERY).matches)
		{
			return Promise.resolve();
		}

		Dom.addClass(block, CHANGELOG_EXPANDING_CLASS);
		Dom.style(block, 'height', '0px');

		// Reading the box back applies that zero: both heights set within one frame would leave
		// the browser with nothing to unfold from.
		void block.offsetHeight;

		Dom.style(block, 'height', `${fullHeight}px`);

		return this.#waitForExpansion(block);
	}

	#waitForExpansion(block: HTMLElement): Promise<void>
	{
		return new Promise((resolve) => {
			let timeout = null;

			const settle = (event: ?TransitionEvent) => {
				if (event && (event.target !== block || event.propertyName !== 'height'))
				{
					return;
				}

				clearTimeout(timeout);
				Event.unbind(block, 'transitionend', settle);
				Dom.removeClass(block, CHANGELOG_EXPANDING_CLASS);
				Dom.style(block, 'height', null);

				resolve();
			};

			timeout = setTimeout(settle, CHANGELOG_EXPAND_TIMEOUT);
			Event.bind(block, 'transitionend', settle);
		});
	}

	/**
	 * The dialog keeps the top edge it opened with, so the block unfolds downwards and the popup
	 * stays where the operator is reading it. Only a popup the block pushed below the window is
	 * moved, and the popup itself decides where to: unanswered, that growth leaves the buttons of
	 * the dialog out of reach (AC-013).
	 *
	 * Asked once the unfolding is over: a height read halfway through is not the height the buttons
	 * end up at.
	 */
	#keepDialogInWindow(): void
	{
		if (!this.#isDialogShown)
		{
			return;
		}

		const popup = this.#confirmationPopup?.getPopupWindow();
		const container = popup?.getPopupContainer();

		if (container && container.getBoundingClientRect().bottom > window.innerHeight)
		{
			popup.adjustPosition();
		}
	}

	setActionParams(params: UpgradeActionParams): void
	{
		super.setActionParams(params);

		this.templateId = Number.parseInt(params.templateId, 10);
		this.isCustomized = params.isCustomized === true;
	}

	getActionConfig(): ActionConfig
	{
		return {
			type: AJAX_REQUEST_TYPE.CONTROLLER,
			name: GRID_API_ACTION.UPGRADE,
		};
	}

	getActionData(): UpgradeActionDataType
	{
		const data: UpgradeActionDataType = {
			...super.getActionData(),
		};

		if (!this.templateId || !Type.isNumber(this.templateId))
		{
			return data;
		}

		data.templateId = this.templateId;

		return data;
	}

	getConfirmationPopup(): MessageBox
	{
		this.#confirmationPopup = new MessageBox({
			message: this.#buildConfirmationMessage(),
			title: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_CONFIRM_TITLE'),
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_BUTTON_OK'),
			cancelCaption: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_BUTTON_CANCEL'),
			onCancel: (messageBox) => {
				messageBox.close();
			},
			// Every way out of the dialog frees the agent: the cancel button, the close icon and
			// Escape all end the upgrade here, and the confirmation takes the guard back in `run`
			// before the browser can hand the row another click.
			//
			// Escape and the focus trap are asked for here because the constructor of MessageBox
			// turns on neither (only its static helpers close by Escape, and the trap follows a
			// portal setting that is off by default), while the version status of the row is a
			// keyboard entry into this dialog.
			popupOptions: {
				closeByEsc: true,
				focusTrap: true,
				events: {
					onAfterPopupShow: () => {
						this.#isDialogShown = true;
					},
					onPopupClose: () => this.#closeDialog(),
				},
			},
		});

		return this.#confirmationPopup;
	}

	#buildConfirmationMessage(): HTMLElement
	{
		const versions = this.#renderPhrase(
			'bizproc-ai-agents__upgrade-popup-versions',
			TEST_ID.VERSIONS,
			Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_CONFIRM_VERSIONS'),
		);

		const activeRuns = this.#renderPhrase(
			'bizproc-ai-agents__upgrade-popup-active-runs',
			TEST_ID.ACTIVE_RUNS,
			Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_CONFIRM_ACTIVE_RUNS'),
		);

		// The gain first, the conditions after it. A list that beat the dialog is built in right
		// here; one that did not takes the same place later, so it is remembered either way.
		this.#changelogAnchor = activeRuns;

		return Tag.render`
			<div class="bizproc-ai-agents__upgrade-popup" data-testid="${TEST_ID.POPUP}">
				${versions}
				${this.#renderChangelogInFirstFrame()}
				${activeRuns}
				${this.#renderCustomizedWarning()}
			</div>
		`;
	}

	#renderPhrase(className: string, testId: string, text: string): HTMLElement
	{
		const phrase = Tag.render`<div class="${className}">${text}</div>`;

		Dom.attr(phrase, 'data-testid', testId);

		return phrase;
	}

	#renderChangelogInFirstFrame(): HTMLElement | string
	{
		return Type.isArrayFilled(this.versionChangelog) ? this.#renderVersionChangelog() : '';
	}

	/**
	 * What the offered version changes. Built when the answer is in hand and never before it: a
	 * dialog whose version has nothing to list never grows this block at all (AC-009).
	 */
	#renderVersionChangelog(): HTMLElement
	{
		const title = this.#renderChangelogTitle();

		this.#changelogTitleId = title.id;
		this.#changelogList = this.#renderChangelogList();

		const block = Tag.render`
			<div class="bizproc-ai-agents__upgrade-popup-changelog">
				${title}
				${this.#changelogList}
			</div>
		`;

		Dom.attr(block, 'data-testid', TEST_ID.CHANGELOG);

		return block;
	}

	/**
	 * The lines belong to the server - they come from the delivery of the template and from the
	 * node catalogues of other modules - so each one enters the dialog as a text node and never as
	 * markup (AC-011). Their order is the server's too: nothing here sorts or filters them.
	 *
	 * The list scrolls on its own when it grows (AC-013) and is named by the title of the block, so
	 * the keyboard stop it takes while it scrolls is announced as what it is.
	 */
	#renderChangelogList(): HTMLElement
	{
		return Tag.render`
			<ul
				class="bizproc-ai-agents__upgrade-popup-changelog-list"
				data-testid="${TEST_ID.CHANGELOG_LIST}"
				aria-labelledby="${this.#changelogTitleId}"
			>
				${this.versionChangelog.map((line) => this.#renderChangelogItem(line))}
			</ul>
		`;
	}

	/**
	 * A scrollable region holding nothing focusable is unreachable by keyboard, so the list takes a
	 * stop of its own - but only while it really scrolls, otherwise a short list becomes a stop that
	 * leads nowhere. Whether it scrolls is known once the list stands in the open dialog, which is
	 * exactly where it is put.
	 *
	 * A pixel of slack, because the two heights are rounded from a fractional one and a list that
	 * shows everything it has still reads a pixel taller than itself in some browsers.
	 */
	#syncChangelogFocusability(): void
	{
		const list = this.#changelogList;

		if (!list)
		{
			return;
		}

		Dom.attr(list, 'tabindex', list.scrollHeight - list.clientHeight > 1 ? '0' : null);
	}

	#renderChangelogTitle(): HTMLElement
	{
		const title = TypographyText.render(
			Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_CONFIRM_CHANGELOG_TITLE'),
			{
				size: 'md',
				tag: 'div',
				accent: true,
				className: 'bizproc-ai-agents__upgrade-popup-changelog-title',
			},
		);

		Dom.attr(title, 'data-testid', TEST_ID.CHANGELOG_TITLE);
		// The list points at this title for its name, and the dialog of another agent may still be
		// in the document, so the reference is unique per rendered block.
		Dom.attr(title, 'id', `bizproc-ai-agents-grid-upgrade-changelog-title-${Text.getRandom()}`);

		return title;
	}

	#renderChangelogItem(line: string): HTMLElement
	{
		const item = TypographyText.render(
			line,
			{
				size: 'md',
				tag: 'li',
				className: 'bizproc-ai-agents__upgrade-popup-changelog-item',
			},
		);

		Dom.attr(item, 'data-testid', TEST_ID.CHANGELOG_ITEM);

		return item;
	}

	#renderCustomizedWarning(): HTMLElement | string
	{
		if (!this.isCustomized)
		{
			return '';
		}

		const warningText = Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_CONFIRM_CUSTOMIZED_WARNING');

		return this.#renderPhrase(
			'bizproc-ai-agents__upgrade-popup-customized-warning',
			TEST_ID.CUSTOMIZED_WARNING,
			warningText,
		);
	}

	handleSuccess(result: UpgradeAgentResponse): void
	{
		const status = result?.data?.status;

		if (status === UPGRADE_STATUS.NEEDS_REVIEW)
		{
			this.#openReviewMaster(result?.data?.blocks, result?.data?.values);

			return;
		}

		// Defensive fallback: the review contract (V2′) always returns
		// needs_review on the first call, so the master opens above. A backend
		// that has not yet adopted it may still answer `updated` directly — keep
		// refreshing the row so the upgrade degrades gracefully instead of
		// silently doing nothing.
		if (status === UPGRADE_STATUS.UPDATED)
		{
			this.#reloadRow(result?.data?.row);
			this.#notifyUpdated();

			return;
		}

		// Unknown/unexpected status: surface the failure through the standard
		// action error mechanism instead of a silent no-op that leaves the
		// operator without feedback.
		this.handleErrorByMessage(GRID_API_ACTION.UPGRADE);
	}

	#notifyUpdated(): void
	{
		UI.Notification.Center.notify({
			content: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_NOTIFICATION_TITLE'),
		});
	}

	#reloadRow(rowData: ?FetchAiAgentRowResponse): void
	{
		const rowHelper = new RowHelper(this.grid);
		const row = rowHelper.getByTemplateId(this.templateId);

		if (!row || !rowData?.columns)
		{
			this.grid?.reload();

			return;
		}

		rowHelper.update(row, rowData.columns);
		rowHelper.updateActions(row, rowData.actions);
		rowHelper.highlight(row);
	}

	/**
	 * needs_review (V2′): the master always opens so the operator can review and
	 * edit the new version's editable constants — not only when a required
	 * constant is missing. Field defaults are overridden with the current values
	 * the backend echoes (prefill by constant code); the client never recomputes
	 * them. On submit API-01 re-runs with the collected values — no separate
	 * workflow fill session; the server stays the source of truth for atomicity
	 * and validation.
	 */
	#openReviewMaster(blocks: ?Array<Object>, values: ?{ [key: string]: any }): void
	{
		this.#markReviewOpen();

		SetupTemplate.showFieldsSidePanel({
			templateId: this.templateId,
			blocks: this.#applyValues(Type.isArray(blocks) ? blocks : [], values),
			title: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_SETUP_PANEL_TITLE'),
			submitCaption: Loc.getMessage('BIZPROC_AI_AGENTS_GRID_UPGRADE_ACTION_BUTTON_OK'),
			onSubmit: (constantValues) => this.#submitConstants(constantValues),
			// Release the guard once the panel is gone — covers both a completed
			// upgrade (which closes the panel) and a cancelled review.
			onClose: () => this.#markReviewClosed(),
		});
	}

	#markReviewOpen(): void
	{
		this.#isReviewOpen = true;
		this.#setRowLoading(true);
	}

	#markReviewClosed(): void
	{
		this.#isReviewOpen = false;
		this.#markFree();
		this.#setRowLoading(false);
	}

	#setRowLoading(isLoading: boolean): void
	{
		const rowHelper = new RowHelper(this.grid);
		const row = rowHelper.getByTemplateId(this.templateId);

		if (isLoading)
		{
			rowHelper.markAsLoading(row);
		}
		else
		{
			rowHelper.markAsLoaded(row);
		}
	}

	/**
	 * Prefill: project the current values the backend echoes onto the blocks by
	 * overriding each constant's default (matched by constant code = item id).
	 * The backend is the source of truth for values — the client only maps them
	 * so the master renders current values instead of template defaults. Items
	 * without a matching value keep their original default. Returns fresh block
	 * objects so the response payload is not mutated.
	 */
	#applyValues(blocks: Array<Object>, values: ?{ [key: string]: any }): Array<Object>
	{
		if (!Type.isPlainObject(values))
		{
			return blocks;
		}

		return blocks.map((block) => ({
			...block,
			items: (block.items ?? []).map((item) => (
				values[item.id] === undefined
					? item
					: { ...item, default: values[item.id] }
			)),
		}));
	}

	/**
	 * Re-run the upgrade with the collected constant values. Resolves:
	 *  - a review payload — repeated needs_review (a required value is still
	 *    missing or a value was rejected), re-render the fields prefilled with
	 *    the values the server echoed and report which constants to fix;
	 *  - `false` — keep the panel open (handled error);
	 *  - null — the upgrade completed, close the panel and refresh the row.
	 */
	async #submitConstants(constantValues: { [key: string]: any }): Promise<?FieldsSubmitReview | boolean>
	{
		try
		{
			const response: UpgradeAgentResponse = await ajax.runAction(
				`bizproc.v2.${GRID_API_ACTION.UPGRADE}`,
				{
					method: 'POST',
					json: {
						templateId: this.templateId,
						constantValues,
					},
				},
			);

			if (response?.data?.status === UPGRADE_STATUS.NEEDS_REVIEW)
			{
				return this.#buildReview(response);
			}

			this.#reloadRow(response?.data?.row);
			this.#notifyUpdated();

			return null;
		}
		catch (error)
		{
			new AjaxErrorHandler().handle(GRID_API_ACTION.UPGRADE, error);

			return false;
		}
	}

	/**
	 * Build the repeated needs_review payload: the blocks prefilled with the
	 * values the server echoed (so input is preserved) plus the constant codes
	 * the server still reports as missing or invalid. An empty blocks set stays
	 * a review (not a silent no-op) so the form can still explain the state.
	 */
	#buildReview(response: UpgradeAgentResponse): FieldsSubmitReview
	{
		const data = response.data;
		const blocks = Type.isArray(data.blocks) ? data.blocks : [];

		return {
			blocks: this.#applyValues(blocks, data.values),
			requiredConstants: Type.isArray(data.requiredConstants) ? data.requiredConstants : [],
			invalidConstants: Type.isArray(data.invalidConstants) ? data.invalidConstants : [],
		};
	}

	onAfterActionRequest(): void
	{
		this.grid?.tableUnfade();
	}
}
