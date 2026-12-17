import { Dom, Event, Loc, Tag, Type } from 'main.core';
import { LiveAnnouncer } from 'ui.a11y';
import {
	AirButtonStyle,
	type AirButtonStyleValue,
	Button,
	ButtonSize,
	type ButtonOptions,
	type ButtonSizeValue,
} from 'ui.buttons';
import { Icon, Outline, Solid } from 'ui.icon-set.api.core';
import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import { Alert, AlertDesign } from 'ui.system.alert';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip';
import { Input, InputDesign, type InputOptions } from 'ui.system.input';
import { Line as SkeletonLine } from 'ui.system.skeleton';
import { Headline, Text as Typography } from 'ui.system.typography';

import { formatValidity } from 'biconnector.ai-agent-connection-status';

import {
	type ConnectionSnapshot,
	PopupState,
	type RefusalDisplay,
	type RefusalText,
	RefusalTextSource,
} from '../../const/connection';

import './popup.css';

const BLOCK_CLASS = 'biconnector-agent-connection';

// The name of the window for a screen reader. The visible heading is the promo title, as in the window that
// connects an agent in the editor of business processes, so this key names the dialog and nothing on screen.
const TITLE_KEY = 'BICONNECTOR_AGENT_CONNECTION_TITLE';
const CLOSE_KEY = 'BICONNECTOR_AGENT_CONNECTION_CLOSE';

// Test markers of the popup. The end-to-end spec of the feature addresses these and never the classes of
// the layout, so a later transfer of the visual leaves it working.
const TestId = Object.freeze({
	Popup: 'biconnector-agent-connection-popup',
	Promo: 'biconnector-agent-connection-promo',
	Benefits: 'biconnector-agent-connection-benefits',
	Step: 'biconnector-agent-connection-step',
	ReissuedWarning: 'biconnector-agent-connection-reissued-warning',
	Body: 'biconnector-agent-connection-body',
	CommandSecretWarning: 'biconnector-agent-connection-command-secret-warning',
	TerminalHint: 'biconnector-agent-connection-terminal-hint',
	CommandField: 'biconnector-agent-connection-command-field',
	Command: 'biconnector-agent-connection-command',
	Status: 'biconnector-agent-connection-status',
	ExpiresAt: 'biconnector-agent-connection-expires-at',
	IssueButton: 'biconnector-agent-connection-issue-btn',
	ReissueButton: 'biconnector-agent-connection-reissue-btn',
	RetryButton: 'biconnector-agent-connection-retry-btn',
	Close: 'biconnector-agent-connection-close',
});

// Placeholder bars of the reading state as [width, height] in pixels: the skeleton primitive of the design
// system takes its geometry as numbers, not as classes.
const READING_BARS: Array<[number, number]> = [[240, 12], [300, 12], [180, 12]];
const READING_BAR_RADIUS = 4;

// BitrixGPT branding of the AI marks of the popup, assembled from design tokens only: the icon is a mask over
// a background, so the background takes a gradient the same way it takes a colour.
const GPT_ICON_GRADIENT = [
	'linear-gradient(263.02deg,',
	'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-5) 2.92%,',
	'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-4) 25.99%,',
	'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-3) 49.07%,',
	'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-2) 76.77%,',
	'var(--ui-color-design-filled-bitrix-gpt-bg-gradient-1) 86%)',
].join(' ');

// The decorative layer of the promo header is a step brighter than the tinted header itself, so it reads as
// part of the surface: soft palette instead of opacity.
const WATERMARK_GRADIENT = [
	'linear-gradient(135deg,',
	'var(--ui-color-accent-soft-blue-2) 0%,',
	'var(--ui-color-accent-soft-violet-2) 50%,',
	'var(--ui-color-accent-soft-red-2) 100%)',
].join(' ');

const BENEFIT_KEYS: string[] = [
	'BICONNECTOR_AGENT_CONNECTION_BENEFIT_BUILD',
	'BICONNECTOR_AGENT_CONNECTION_BENEFIT_EXPLAIN',
	'BICONNECTOR_AGENT_CONNECTION_BENEFIT_ANOMALIES',
];

// The width of a row of the command field in characters: the popup of 460px less the paddings, the indent of
// the step and the copy button. It gives only the first count of the rows, while the field is built outside of
// the document: the area wraps on spaces and hyphens in the font of the portal, so the rows a command really
// takes are known once the field stands in the popup, and there the area grows to them (fitCommandField). The
// cap only guards against a runaway value: a real command of the server - some 450 characters with its token -
// stays well under it and is seen whole, without a scroll inside the field.
const COMMAND_CHARS_PER_ROW = 48;
const COMMAND_MAX_ROWS = 20;

const SECRET_MARKUP = /^(.*?)\[secret\](.*?)\[\/secret\](.*)$/su;

export type PopupHandlers = {
	onIssue: () => void,
	onReissue: () => void,
	onRetry: () => void,
	// A popup with no anchor next to it gets the close button of its own corner.
	onClose?: (() => void) | null,
};

/**
 * States of the popup this view draws. Reading the state at the opening and the screen before the issue carry
 * nothing of their own; the states of a connection carry the snapshot of the last successful answer. Waiting
 * for an issue and waiting for a reissue are the screens they were started from with the button that started
 * them switched off. The waiting for a reissue carries no connection where the state it was started from did
 * not assure one: the screen of the doubt stands instead, and nothing on it says that the connection holds.
 *
 * The four refusal states carry the description chosen by the scenarios. An unknown result may have no
 * refusal yet because that signal can arrive later.
 */
export type PopupViewState =
	| { state: typeof PopupState.AwaitState }
	| { state: typeof PopupState.OperationsBeforeIssue }
	| { state: typeof PopupState.AwaitIssue }
	| { state: typeof PopupState.CommandIssued, command: string, expiresAt: string | null, reissued: boolean }
	| { state: typeof PopupState.ConnectionExists, connection: ConnectionSnapshot }
	| { state: typeof PopupState.ActiveConnection, connection: ConnectionSnapshot }
	| { state: typeof PopupState.AwaitReissue, connection: ConnectionSnapshot | null }
	| { state: typeof PopupState.GatewayRefusal, refusal: RefusalDisplay }
	| { state: typeof PopupState.AdapterRefusal, refusal: RefusalDisplay }
	| { state: typeof PopupState.TechnicalRefusal, refusal: RefusalDisplay }
	| { state: typeof PopupState.PreviousConnectionInDoubt, refusal: RefusalDisplay }
	| { state: typeof PopupState.UnknownResult, refusal: RefusalDisplay | null };

// The chip of the promo header: what the popup can vouch for about the connection. Where it can vouch for
// nothing - the reading, a refusal, an unknown result - the header goes without a chip.
type PromoStatus = {
	text: string,
	connected: boolean,
	testId: string | null,
};

const getMessage = (key: string, replacements: Record<string, string> | null = null): string => {
	return Loc.getMessage(key, replacements) ?? '';
};

const compact = (nodes: Array<HTMLElement | null>): HTMLElement[] => {
	return nodes.filter((node: HTMLElement | null): node is HTMLElement => node !== null);
};

const markTestId = (node: HTMLElement, testId: string | null): HTMLElement => {
	if (testId !== null)
	{
		Dom.attr(node, 'data-testid', testId);
	}

	return node;
};

const renderIcon = (icon: string, size: number, color: string): HTMLElement => {
	const node = new Icon({ icon, size, color }).render();
	Dom.attr(node, 'aria-hidden', 'true');

	return node;
};

const renderNotice = (key: string, design: string, testId: string | null = null): HTMLElement => {
	return markTestId(new Alert({ design, content: getMessage(key) }).render(), testId);
};

const renderNote = (
	key: string,
	testId: string | null = null,
	replacements: Record<string, string> | null = null,
): HTMLElement => {
	return markTestId(
		Typography.render(getMessage(key, replacements), {
			size: 'xs',
			tag: 'div',
			className: `${BLOCK_CLASS}__note`,
		}),
		testId,
	);
};

const getConnectedStatus = (expiresAt: string | null): PromoStatus => {
	// An empty result of the formatting counts as no date: the platform formatter answers with an empty string
	// where the format of the culture is missing on the page, and the chip then says the plain fact.
	const date = formatValidity(expiresAt);
	if (!Type.isStringFilled(date))
	{
		return { text: getMessage('BICONNECTOR_AGENT_CONNECTION_STATUS_CONNECTED_SHORT'), connected: true, testId: null };
	}

	return {
		text: getMessage('BICONNECTOR_AGENT_CONNECTION_STATUS_ACCESS_UNTIL', { '#DATE#': date }),
		connected: true,
		testId: TestId.ExpiresAt,
	};
};

const getPromoStatus = (view: PopupViewState): PromoStatus | null => {
	switch (view.state)
	{
		case PopupState.OperationsBeforeIssue:
		case PopupState.AwaitIssue:
			return {
				text: getMessage('BICONNECTOR_AGENT_CONNECTION_STATUS_NOT_CONNECTED'),
				connected: false,
				testId: null,
			};

		case PopupState.CommandIssued:
			return getConnectedStatus(view.expiresAt);

		case PopupState.ConnectionExists:
		case PopupState.ActiveConnection:
			return getConnectedStatus(view.connection.expiresAt);

		// Started where the connection was not assured, the waiting says nothing of a connection (AC-020, AC-033).
		case PopupState.AwaitReissue:
			return view.connection === null ? null : getConnectedStatus(view.connection.expiresAt);

		default:
			return null;
	}
};

// The chip of the design system makes itself a stop of the keyboard. A chip that only reports the state is no
// control, so it leaves the order of the keyboard - otherwise it would take the first focus of every state.
const renderStatus = (status: PromoStatus): HTMLElement => {
	const chip = new Chip({
		design: status.connected ? ChipDesign.FilledSuccess : ChipDesign.Outline,
		size: ChipSize.Sm,
		text: status.text,
		rounded: true,
	}).render();
	Dom.attr(chip, 'tabindex', null);

	return Tag.render`
		<div class="${BLOCK_CLASS}__status" data-testid="${TestId.Status}">
			${markTestId(chip, status.testId)}
		</div>
	`;
};

// The promo header heads every state, as in the editor of business processes: the value of the agent, then
// the chip with what the popup can vouch for about the connection. The decoration is hidden from a reader.
const renderPromo = (status: PromoStatus | null): HTMLElement => {
	const content: HTMLElement = Tag.render`
		<div class="${BLOCK_CLASS}__promo-content">
			<div class="${BLOCK_CLASS}__kicker">
				${renderIcon(Solid.AI_STARS, 18, GPT_ICON_GRADIENT)}
				${Typography.render(getMessage('BICONNECTOR_AGENT_CONNECTION_PROMO_KICKER'), {
					size: '2xs',
					tag: 'div',
					className: `${BLOCK_CLASS}__kicker-text`,
				})}
			</div>
			${Headline.render(getMessage('BICONNECTOR_AGENT_CONNECTION_PROMO_TITLE'), { size: 'sm', tag: 'div' })}
			${Typography.render(getMessage('BICONNECTOR_AGENT_CONNECTION_PROMO_DESCRIPTION'), {
				size: 'sm',
				tag: 'div',
				className: `${BLOCK_CLASS}__promo-text`,
			})}
		</div>
	`;

	if (status !== null)
	{
		Dom.append(renderStatus(status), content);
	}

	return markTestId(
		Tag.render`
			<div class="${BLOCK_CLASS}__promo">
				${content}
				<span class="${BLOCK_CLASS}__watermark" aria-hidden="true">
					${renderIcon(Outline.EARTH, 196, WATERMARK_GRADIENT)}
				</span>
				<span class="${BLOCK_CLASS}__spark --lower" aria-hidden="true">
					${renderIcon(Solid.AI_STARS, 28, WATERMARK_GRADIENT)}
				</span>
				<span class="${BLOCK_CLASS}__spark --upper" aria-hidden="true">
					${renderIcon(Solid.AI_STARS, 18, WATERMARK_GRADIENT)}
				</span>
			</div>
		`,
		TestId.Promo,
	);
};

const renderBenefit = (key: string): HTMLElement => {
	return Tag.render`
		<li class="${BLOCK_CLASS}__benefit">
			${renderIcon(Solid.CHECK, 20, GPT_ICON_GRADIENT)}
			${Typography.render(getMessage(key), { size: 'sm', tag: 'div' })}
		</li>
	`;
};

const renderBenefits = (): HTMLElement => {
	return markTestId(
		Tag.render`
			<ul class="${BLOCK_CLASS}__benefits">
				${BENEFIT_KEYS.map((key: string): HTMLElement => renderBenefit(key))}
			</ul>
		`,
		TestId.Benefits,
	);
};

const renderAction = (
	key: string,
	onClick: () => void,
	disabled: boolean,
	testId: string,
	style: AirButtonStyleValue,
	size: ButtonSizeValue = ButtonSize.MEDIUM,
): HTMLElement => {
	const options: Partial<ButtonOptions> = {
		text: getMessage(key),
		style,
		size,
		useAirDesign: true,
		disabled,
		dataset: { testid: testId },
		onclick: (): {} => {
			onClick();

			return {};
		},
	};

	return Tag.render`
		<div class="${BLOCK_CLASS}__actions">
			${new Button(options as ButtonOptions).render()}
		</div>
	`;
};

// While the reading is on its way the popup offers no issue at all: neither the button nor the points with a
// working button under them (AC-036).
const renderReading = (): HTMLElement => {
	return Tag.render`
		<div class="${BLOCK_CLASS}__reading" aria-busy="true">
			${READING_BARS.map(([width, height]: [number, number]): HTMLElement => {
				return SkeletonLine(width, height, READING_BAR_RADIUS);
			})}
		</div>
	`;
};

// The phrase marks the words to stress with [secret]...[/secret]; every part reaches the node as text.
const renderSecretNote = (): HTMLElement => {
	const text = getMessage('BICONNECTOR_AGENT_CONNECTION_COMMAND_SECRET_NOTE');
	const note = Typography.render('', { size: 'xs', tag: 'div', className: `${BLOCK_CLASS}__secret-note` });
	const parts = SECRET_MARKUP.exec(text);

	if (parts === null)
	{
		Dom.adjust(note, { text });
	}
	else
	{
		const accent = Dom.create('span', { props: { className: `${BLOCK_CLASS}__secret-accent` }, text: parts[2] });
		note.append(parts[1], accent, parts[3]);
	}

	return markTestId(note, TestId.CommandSecretWarning);
};

const getCommandRows = (command: string): number => {
	const rows = command.split('\n').reduce((total: number, line: string): number => {
		return total + Math.max(1, Math.ceil(line.length / COMMAND_CHARS_PER_ROW));
	}, 0);

	return Math.min(rows + 1, COMMAND_MAX_ROWS);
};

// The confirmation of the input is a hint a screen reader does not hear, so it is said aloud. The input copies
// by itself and tells nobody the outcome. Its fallback copying selects a node of its own, and Safari leaves
// the pressed button without the focus after it, so the focus is put back on the button.
const announceCopy = (button: HTMLElement | null): void => {
	const activeElement = document.activeElement;
	if (button?.isConnected && (activeElement === null || activeElement === document.body))
	{
		button.focus({ preventScroll: true });
	}

	LiveAnnouncer.announce(getMessage('BICONNECTOR_AGENT_CONNECTION_COPIED_ARIA'), 'polite', { preserveDuplicates: true });
};

// The copying and the visible confirmation of it are the ready copyable sign of the input of the design
// system: no copying code of ours and no confirmation of ours (AC-015). The secret therefore lives in the
// node of this field as well, and the closing of the popup destroys the node along with the rest.
//
// The command is long and is shown whole, so the field has several rows. The value goes in through the API of
// the field and not through its options: the options reach the markup of the field, the API sets the property.
// The design system marks only a one-row field by `dataTestId`, so the marker of the value is put on the area
// here. The button that copies is reached inside the wrapper this function marks.
const renderCommandField = (command: string): HTMLElement => {
	const options: Partial<InputOptions> = {
		readonly: true,
		copyable: true,
		stretched: true,
		rowsQuantity: getCommandRows(command),
		resize: 'none',
		design: InputDesign.Primary,
		ariaLabel: getMessage('BICONNECTOR_AGENT_CONNECTION_STEP_RUN_COMMAND_TITLE'),
		onCopy: (event: MouseEvent): void => {
			const button = event.currentTarget instanceof HTMLElement ? event.currentTarget : null;
			announceCopy(button);
		},
	};

	const input = new Input(options as InputOptions);
	const field = input.render();
	input.setValue(command);

	const area = field.querySelector('textarea');
	if (area !== null)
	{
		Dom.attr(area, 'data-testid', TestId.Command);
	}

	return markTestId(field, TestId.CommandField);
};

// A row at a time until the area holds the command without a scroll of its own. Off the document an area has no
// layout to measure, and the first count of the rows stays.
const fitCommandField = (root: HTMLElement): void => {
	const area = root.querySelector(`textarea[data-testid="${TestId.Command}"]`);
	if (!(area instanceof HTMLTextAreaElement) || !area.isConnected)
	{
		return;
	}

	while (area.scrollHeight > area.clientHeight && area.rows < COMMAND_MAX_ROWS)
	{
		area.rows += 1;
	}
};

const renderStep = (number: string, content: HTMLElement[]): HTMLElement => {
	return markTestId(
		Tag.render`
			<div class="${BLOCK_CLASS}__step">
				<div class="${BLOCK_CLASS}__step-number" aria-hidden="true">
					${Typography.render(number, { size: 'xs', tag: 'span' })}
				</div>
				<div class="${BLOCK_CLASS}__step-content">${content}</div>
			</div>
		`,
		TestId.Step,
	);
};

const renderStepTitle = (key: string, testId: string | null = null): HTMLElement => {
	return markTestId(
		Typography.render(getMessage(key), { size: 'sm', tag: 'div', className: `${BLOCK_CLASS}__step-title` }),
		testId,
	);
};

const renderStepText = (key: string): HTMLElement => {
	return Typography.render(getMessage(key), { size: 'xs', tag: 'div', className: `${BLOCK_CLASS}__step-text` });
};

// The command is shown once, and the note about the secret hangs beside it the whole time it is on the screen.
// The date of the end is told by the chip of the header. A command of a reissue says first that the previous one
// has stopped working. Under the steps stands the reissue, as in the editor of business processes: it passes the
// same confirmation as from a connection that holds (AC-018).
const renderCommand = (command: string, reissued: boolean, handlers: PopupHandlers): HTMLElement[] => {
	return compact([
		reissued
			? renderNotice(
				'BICONNECTOR_AGENT_CONNECTION_REISSUED_WARNING',
				AlertDesign.tintedWarning,
				TestId.ReissuedWarning,
			)
			: null,
		renderStep('1', [
			renderStepTitle('BICONNECTOR_AGENT_CONNECTION_STEP_RUN_COMMAND_TITLE', TestId.TerminalHint),
			renderSecretNote(),
			renderCommandField(command),
			renderStepText('BICONNECTOR_AGENT_CONNECTION_STEP_COPY_RESULT'),
		]),
		renderStep('2', [
			renderStepTitle('BICONNECTOR_AGENT_CONNECTION_STEP_PROMPT_TITLE'),
			renderStepText('BICONNECTOR_AGENT_CONNECTION_STEP_PROMPT_TEXT'),
		]),
		renderAction(
			'BICONNECTOR_AGENT_CONNECTION_BTN_REGENERATE',
			handlers.onReissue,
			false,
			TestId.ReissueButton,
			AirButtonStyle.OUTLINE_ACCENT_2,
			ButtonSize.SMALL,
		),
	]);
};

// A connection that holds carries no command: the way to a working one is a reissue and nothing else. As in the
// editor of business processes, the screen says only that and leaves the date of the end to the chip.
const renderConnected = (handlers: PopupHandlers, pending: boolean): HTMLElement[] => {
	return [
		renderNote('BICONNECTOR_AGENT_CONNECTION_HINT_COMMAND_SHOWN_ONCE'),
		renderAction(
			'BICONNECTOR_AGENT_CONNECTION_BTN_REGENERATE',
			handlers.onReissue,
			pending,
			TestId.ReissueButton,
			AirButtonStyle.OUTLINE_ACCENT_2,
			ButtonSize.SMALL,
		),
	];
};

// Both sources are drawn at one typographic scale but reach the node by different doors. The ready server
// text is encoded by the common contract of the module already and goes in as prepared markup: encoding it
// a second time would show the person the entities instead of the words. A phrase of the popup goes in as
// text. The two never share one insertion.
const renderRefusalText = (text: RefusalText): HTMLElement => {
	const content = Typography.render('', { size: 'sm', tag: 'div' });

	if (text.source === RefusalTextSource.Server)
	{
		Dom.adjust(content, { html: text.value });
	}
	else
	{
		Dom.adjust(content, { text: text.value });
	}

	return new Alert({ design: AlertDesign.tintedAlert, content }).render();
};

// A refusal is told by the text that came with it and, where the contract allows it, by the button that
// repeats the same operation (AC-029). A tariff refusal never reaches this state at all: the scenarios open
// the standard window of the offer instead and leave the popup on the screen it stood on (AC-028).
const renderRefusal = (refusal: RefusalDisplay, handlers: PopupHandlers): HTMLElement[] => {
	return compact([
		refusal.text === null ? null : renderRefusalText(refusal.text),
		refusal.canRetry
			? renderAction(
				'BICONNECTOR_AGENT_CONNECTION_BTN_RETRY',
				handlers.onRetry,
				false,
				TestId.RetryButton,
				AirButtonStyle.FILLED,
			)
			: null,
	]);
};

// The result of the operation is unknown, and the popup says so in its own words: it claims neither that the
// operation failed nor that the previous connection still holds, promises no way back to the lost command
// and leads to a new reissue (AC-032...AC-034). A later refusal - one of the rereading of the state included
// - stands beside that message and never in its place (AC-038).
const renderUnknownResult = (
	refusal: RefusalDisplay | null,
	handlers: PopupHandlers,
	pending: boolean,
): HTMLElement[] => {
	const addition = refusal?.text ?? null;

	return compact([
		renderNotice('BICONNECTOR_AGENT_CONNECTION_UNKNOWN_RESULT_ACCESS', AlertDesign.tintedWarning),
		addition === null ? null : renderRefusalText(addition),
		renderAction(
			'BICONNECTOR_AGENT_CONNECTION_BTN_REGENERATE',
			handlers.onReissue,
			pending,
			TestId.ReissueButton,
			AirButtonStyle.OUTLINE_ACCENT_2,
			ButtonSize.SMALL,
		),
	]);
};

// The points of the agent and the issue, and nothing else - as in the editor of business processes. The issue is
// the promoted action of the popup and takes the BitrixGPT style.
const renderBeforeIssue = (handlers: PopupHandlers, pending: boolean): HTMLElement[] => {
	return [
		renderBenefits(),
		renderAction(
			'BICONNECTOR_AGENT_CONNECTION_BTN_CONNECT',
			handlers.onIssue,
			pending,
			TestId.IssueButton,
			AirButtonStyle.FILLED_BITRIX_GPT,
			ButtonSize.LARGE,
		),
	];
};

// The button that started a changing request stays off until the answer comes (AC-011); the ban on closing
// the popup for that same time is the business of the surface and is switched from the outside.
const renderBody = (view: PopupViewState, handlers: PopupHandlers): HTMLElement[] => {
	switch (view.state)
	{
		case PopupState.AwaitState:
			return [renderReading()];

		case PopupState.OperationsBeforeIssue:
			return renderBeforeIssue(handlers, false);

		case PopupState.AwaitIssue:
			return renderBeforeIssue(handlers, true);

		case PopupState.CommandIssued:
			return renderCommand(view.command, view.reissued, handlers);

		case PopupState.ConnectionExists:
		case PopupState.ActiveConnection:
			return renderConnected(handlers, false);

		// Started from the unknown result or from the doubt of the server, the waiting carries no connection:
		// the screen of the doubt stands with its button off, and the popup claims nothing of a connection it
		// cannot vouch for (AC-020, AC-033).
		case PopupState.AwaitReissue:
			return view.connection === null
				? renderUnknownResult(null, handlers, true)
				: renderConnected(handlers, true)
			;

		// The refusal of the rereading of the state is drawn by the state of its form and by nothing of its
		// own, so the four states below serve both it and the refusal of a changing request.
		case PopupState.GatewayRefusal:
		case PopupState.AdapterRefusal:
		case PopupState.TechnicalRefusal:
		case PopupState.PreviousConnectionInDoubt:
			return renderRefusal(view.refusal, handlers);

		// UnknownResult, the last member of the union.
		default:
			return renderUnknownResult(view.refusal, handlers, false);
	}
};

/**
 * The view of the popup: a pure function of the state and of the handler set. It reaches no server, changes no
 * state of the scenario and decides nothing about it - this is the seam the visual is laid into.
 *
 * The promo header stands still and the body under it scrolls once the popup reaches the height the surface
 * allows.
 */
export const renderPopup = (view: PopupViewState, handlers: PopupHandlers): HTMLElement => {
	return Tag.render`
		<div class="${BLOCK_CLASS}__content">
			${renderPromo(getPromoStatus(view))}
			<div class="${BLOCK_CLASS}__body" data-testid="${TestId.Body}">${renderBody(view, handlers)}</div>
		</div>
	`;
};

/**
 * Mounted view: it holds the bubble the surface is given once and redraws it on a change of the state. The
 * redrawing follows the state and nothing else - the same state handed in twice repaints nothing.
 */
export class PopupView
{
	#bubble: HTMLElement = Tag.render`<div class="${BLOCK_CLASS}" data-testid="${TestId.Popup}"></div>`;
	#handlers: PopupHandlers;
	#state: PopupViewState | null = null;
	#closeButton: HTMLButtonElement | null = null;

	constructor(handlers: PopupHandlers)
	{
		this.#handlers = handlers;
		// The engine of the popover builds no root of its own, so the role of the window and its name live on
		// the bubble.
		Dom.attr(this.#bubble, { role: 'dialog', 'aria-label': getMessage(TITLE_KEY) });

		const onClose = handlers.onClose;
		if (Type.isFunction(onClose))
		{
			this.#closeButton = Tag.render`
				<button
					type="button"
					class="${BLOCK_CLASS}__close"
					aria-label="${getMessage(CLOSE_KEY)}"
					data-testid="${TestId.Close}"
				>${renderIcon(Outline.CROSS_L, 24, 'var(--ui-color-base-4)')}</button>
			` as HTMLButtonElement;
			Event.bind(this.#closeButton, 'click', (): void => onClose());
			Dom.addClass(this.#bubble, '--with-close');
		}
	}

	// The close button is put away while the popup may not be closed at all (AC-012).
	setClosable(closable: boolean): void
	{
		if (this.#closeButton !== null)
		{
			this.#closeButton.hidden = !closable;
		}
	}

	getBubble(): HTMLElement
	{
		return this.#bubble;
	}

	setState(view: PopupViewState): void
	{
		if (view === this.#state)
		{
			return;
		}

		this.#state = view;
		Dom.clean(this.#bubble);
		Dom.append(renderPopup(view, this.#handlers), this.#bubble);
		if (this.#closeButton !== null)
		{
			Dom.append(this.#closeButton, this.#bubble);
		}
		fitCommandField(this.#bubble);
	}

	// The physical destruction of the drawn nodes, the field the command was copied from included. The rule
	// of who owns the secret lives in the scenarios; the emptying of the node lives here.
	clear(): void
	{
		this.#state = null;
		Dom.clean(this.#bubble);
	}
}
