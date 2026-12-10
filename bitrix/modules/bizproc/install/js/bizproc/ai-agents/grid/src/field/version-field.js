import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { Text as TypographyText } from 'ui.system.typography';

// The mark is drawn by a class of the icon set, so the set has to be a dependency of its own.
import 'ui.icon-set.solid';

import { ACTION_TYPE, UPGRADABLE_VERSION_STATES, VERSION_STATE } from '../constants';
import { type VersionFieldType, type VersionState } from '../types';
import { BaseField } from './base-field';

/**
 * Allowlist of the DTO-10 state codes with the phrase each one shows: a code from the server only
 * picks an entry here and never reaches the markup.
 *
 * Every state reads as plain text. The only mark in this column is the icon of a waiting upgrade -
 * it is the one thing worth noticing here, and colour is spent on it alone.
 */
const STATE_MESSAGE_IDS: Map<VersionState, string> = new Map([
	[VERSION_STATE.UP_TO_DATE, 'BIZPROC_AI_AGENTS_GRID_VERSION_UP_TO_DATE'],
	[VERSION_STATE.CUSTOMIZED, 'BIZPROC_AI_AGENTS_GRID_VERSION_CUSTOMIZED'],
	[VERSION_STATE.UNDETERMINED, 'BIZPROC_AI_AGENTS_GRID_VERSION_UNDETERMINED'],
	[VERSION_STATE.MANUAL_BUILD, 'BIZPROC_AI_AGENTS_GRID_VERSION_MANUAL_BUILD'],
]);

const NO_STATE = 'none';

const DASH = '\u2014';

const TEXT_CLASS = 'bizproc-ai-agents-grid-version-text';

const LINE_CLASS = 'bizproc-ai-agents-grid-version-line';

const MARK_CLASS = 'bizproc-ai-agents-grid-version-upgrade';

// The solid arrow of ui.icon-set: the set names its solid icons with the --s- prefix. The set draws
// the icon with a mask, and the mask clips whatever else the element paints - a focus ring
// included - so the arrow lives inside the mark and never takes the focus itself.
const ICON_CLASS = 'ui-icon-set --s-arrow-top';

const UPGRADE_TEST_ID = 'bizproc-ai-agents-grid-version-upgrade';

// The mark carries no text of its own, so this phrase is what names it.
const UPGRADE_MESSAGE_ID = 'BIZPROC_AI_AGENTS_GRID_VERSION_UPGRADE_AVAILABLE';

// The short date the upgrade dialog shows.
const DATE_FORMAT = 'd.m.Y';

/**
 * Version cell of an AI-agents grid row (DTO-10). The state and date params are independent axes:
 * a state is shown as its own text, a date on its own is shown as a date, and neither leaves a dash.
 *
 * Every state reads as plain text, and the only coloured thing in the column is the mark of a
 * waiting upgrade: it opens the cell, and the state of an edited copy reads after it.
 *
 * The cell is a pure function of its params and holds no state of its own, so a row repaint after
 * an upgrade costs nothing. The mark is the only entry into the upgrade, and only for the user the
 * server allows it to: everyone else - the column is visible to users who may not upgrade at all -
 * sees the same mark with nothing to press.
 */
export class VersionField extends BaseField
{
	render(params: VersionFieldType): void
	{
		const state = this.#resolveState(params?.state);

		Dom.attr(this.getFieldNode(), {
			// Legacy attribute of the extension, kept until its owner migrates the grid as a whole.
			'data-test-id': 'bizproc-ai-agents-grid-version',
			'data-version-state': state ?? NO_STATE,
		});

		this.appendToFieldNode(this.#renderContent(state, params));
	}

	/**
	 * A known state code or null: an unknown code carries nothing the cell can render, and the
	 * attribute must not report a state that is not shown.
	 */
	#resolveState(state: ?string): ?VersionState
	{
		if (!Type.isStringFilled(state))
		{
			return null;
		}

		return STATE_MESSAGE_IDS.has(state) || UPGRADABLE_VERSION_STATES.has(state) ? state : null;
	}

	#renderContent(state: ?VersionState, params: VersionFieldType): HTMLElement
	{
		if (UPGRADABLE_VERSION_STATES.has(state))
		{
			const upgrade = this.#renderUpgrade(state, params);

			if (upgrade)
			{
				return upgrade;
			}
		}
		else if (state)
		{
			const stateText = this.#renderStateText(state);

			if (stateText)
			{
				return stateText;
			}
		}
		else if (Type.isNumber(params?.date) && params.date > 0)
		{
			return this.#renderText(DateTimeFormat.format(DATE_FORMAT, params.date));
		}

		// A phrase missing from the bundle comes back as an empty string, so a known state can
		// still have nothing to show. An empty place would read as a broken render.
		return this.#renderText(DASH);
	}

	#renderStateText(state: VersionState): ?HTMLElement
	{
		const text = Loc.getMessage(STATE_MESSAGE_IDS.get(state));

		return Type.isStringFilled(text) ? this.#renderText(text) : null;
	}

	/**
	 * The mark of a waiting upgrade, followed in the combined state by the state of the edited
	 * copy: the upgrade opens the cell, the edits it would overwrite read after it.
	 *
	 * The mark carries no text, so a phrase missing from the bundle would leave it unnamed. The
	 * cell then shows what is left without it: the state of an edited copy in the combined state,
	 * the dash of the caller otherwise, the same as any other state without a phrase.
	 */
	#renderUpgrade(state: VersionState, params: VersionFieldType): ?HTMLElement
	{
		const name = Loc.getMessage(UPGRADE_MESSAGE_ID);
		const editedText = (
			state === VERSION_STATE.CUSTOMIZED_UPGRADE_AVAILABLE
				? this.#renderStateText(VERSION_STATE.CUSTOMIZED)
				: null
		);

		if (!Type.isStringFilled(name))
		{
			return editedText;
		}

		const container = Tag.render`<div class="${LINE_CLASS}"></div>`;
		const mark = Tag.render`
			<span class="${MARK_CLASS}">
				<span class="${ICON_CLASS}" aria-hidden="true"></span>
			</span>
		`;

		Dom.attr(mark, { 'aria-label': name, title: name });

		if (this.#isUpgradeOffered(params))
		{
			this.#bindUpgrade(mark, state, params.templateId);
		}
		else
		{
			Dom.attr(mark, { role: 'img' });
		}

		Dom.append(mark, container);

		if (editedText)
		{
			Dom.append(editedText, container);
		}

		return container;
	}

	/**
	 * The state already says there is a newer version to move to, the predicate says this user may
	 * move to it. A row with no id of its own has nothing to upgrade.
	 */
	#isUpgradeOffered(params: VersionFieldType): boolean
	{
		return params?.canUpgrade === true && Type.isNumber(params.templateId);
	}

	/**
	 * The mark opens the upgrade dialog, so the announced role is a button. A span is neither
	 * focusable nor activated from the keyboard on its own, hence the explicit tabindex and the
	 * Enter/Space handler.
	 */
	#bindUpgrade(mark: HTMLElement, state: VersionState, templateId: number): void
	{
		Dom.attr(mark, {
			'data-testid': UPGRADE_TEST_ID,
			role: 'button',
			tabindex: '0',
		});

		// The click is the mark's own: let through, it reaches the row and the grid selects it.
		Event.bind(mark, 'click', (event: MouseEvent) => {
			event.stopPropagation();
			this.#startUpgrade(state, templateId);
		});

		Event.bind(mark, 'keydown', (event: KeyboardEvent) => {
			if (event.key !== 'Enter' && event.key !== ' ' && event.key !== 'Spacebar')
			{
				return;
			}

			if (event.repeat)
			{
				return;
			}

			event.preventDefault();
			mark.click();
		});
	}

	/**
	 * The same path the row action uses. isCustomized is not sent to the client: it is what the
	 * customized state already says, and the dialog needs it to warn about the edits it replaces.
	 */
	#startUpgrade(state: VersionState, templateId: number): void
	{
		this.getGridManager()?.runAction({
			actionId: ACTION_TYPE.UPGRADE,
			params: {
				templateId,
				isCustomized: state === VERSION_STATE.CUSTOMIZED_UPGRADE_AVAILABLE,
			},
		});
	}

	#renderText(text: string): HTMLElement
	{
		return TypographyText.render(
			text,
			{
				size: 'xs',
				tag: 'div',
				className: TEXT_CLASS,
			},
		);
	}
}
