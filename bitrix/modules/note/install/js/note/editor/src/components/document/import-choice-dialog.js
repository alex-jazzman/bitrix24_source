import { Event, Tag } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { RadioButtonSize } from 'ui.system.radiobutton';
import { Headline, Text } from 'ui.system.typography';
import { NoteThemeContext } from 'note.ui.theme-context';

import './import-choice-dialog.css';

const DIALOG_WIDTH = 560;

let dialogCounter = 0;

export type ImportChoice = 'append' | 'replace' | null;

type Choice = 'append' | 'replace';

type Option = { choice: Choice, title: string, hint: string, testId: string };

// The article before and after: grey lines are its text, accent lines are the text of the file.
function renderSchema(choice: Choice): HTMLElement
{
	const after = choice === 'replace'
		? '<i class="--file"></i><i class="--file"></i><i class="--file"></i>'
		: '<i></i><i></i><i class="--file"></i><i class="--file"></i>'
	;

	return Tag.render`
		<span class="note-import-choice__schema" aria-hidden="true">
			<span class="note-import-choice__page"><i></i><i></i><i></i></span>
			<span class="ui-icon-set --arrow-right-s note-import-choice__arrow"></span>
			<span class="note-import-choice__page">${after}</span>
		</span>
	`;
}

function renderCard(option: Option, group: string): HTMLElement
{
	const titleId = `${group}-${option.choice}-title`;
	const hintId = `${group}-${option.choice}-hint`;
	const title = Headline.render(option.title, { size: 'xs', tag: 'span' });
	title.id = titleId;
	const hint = Text.render(option.hint, { size: 'sm', className: 'note-import-choice__card-hint' });
	hint.id = hintId;

	// The card is the radio itself: the drawn mark is the radiobutton's look without its input.
	const card = Tag.render`
		<button
			type="button"
			role="radio"
			class="note-import-choice__card"
			aria-labelledby="${titleId}"
			aria-describedby="${hintId}"
			data-testid="${option.testId}"
		>
			<span class="ui-radio-button --size-${RadioButtonSize.Md}" aria-hidden="true">
				<span class="ui-radio-button__box"><span class="ui-radio-button__dot"></span></span>
			</span>
			${renderSchema(option.choice)}
			<span class="note-import-choice__card-text">
				${title}
				${hint}
			</span>
		</button>
	`;

	return card;
}

/**
 * Asks what to do with a `.md` file loaded into an article that already has text: put it after the
 * text or replace the text with it. The option that loses nothing is picked in advance, so the
 * primary button alone loads the file without touching what is there.
 *
 * Every way out other than the primary button - cancel, the close button, Escape, a click past the
 * dialog, aborting `signal` - answers null: the article stays as it was.
 *
 * @param {{fileName: string, labels: Object}} options
 * @param {?AbortSignal} signal
 * @return {Promise<'append'|'replace'|null>}
 */
export function askImportChoice(
	{ fileName, labels }: { fileName: string, labels: Object },
	signal: ?AbortSignal = null,
): Promise<ImportChoice>
{
	return new Promise((resolve) => {
		if (signal?.aborted === true)
		{
			resolve(null);

			return;
		}

		const text = (key: string): string => String(labels?.[key] || '');
		let picked: Choice = 'append';
		let answer = null;
		let dismiss = null;
		let dialog = null;

		const close = (choice: ImportChoice): void => {
			answer = choice;
			dialog.hide();
		};

		dialogCounter += 1;
		const group = `note-import-choice-${dialogCounter}`;

		const options: Option[] = [
			{
				choice: 'append',
				title: text('append'),
				hint: text('appendHint'),
				testId: 'note-import-md-choice-append',
			},
			{
				choice: 'replace',
				title: text('replace'),
				hint: text('replaceHint'),
				testId: 'note-import-md-choice-replace',
			},
		];

		const closeButton = Tag.render`
			<button type="button" class="note-import-choice__close" data-testid="note-import-md-choice-close-btn">
				<span class="ui-icon-set --cross-l" aria-hidden="true"></span>
			</button>
		`;
		closeButton.setAttribute('aria-label', text('close'));
		closeButton.title = text('close');
		Event.bind(closeButton, 'click', () => close(null));

		const heading = Headline.render(text('heading'), {
			size: 'xl',
			tag: 'h2',
			className: 'note-import-choice__heading',
		});
		heading.id = `${group}-heading`;
		const question = Text.render(text('question').replace('#NAME#', () => String(fileName ?? '')), {
			size: 'md',
			tag: 'p',
			className: 'note-import-choice__question',
		});
		question.id = `${group}-question`;
		question.dataset.testid = 'note-import-md-choice-question';

		const list = Tag.render`<div class="note-import-choice__cards" role="radiogroup"></div>`;
		list.setAttribute('aria-labelledby', question.id);

		const cards: Map<Choice, HTMLElement> = new Map();
		const submitButton = new Button({
			text: text('append'),
			useAirDesign: true,
			style: AirButtonStyle.FILLED,
			size: ButtonSize.LARGE,
			wide: true,
			dataset: { testid: 'note-import-md-choice-submit-btn' },
			onclick: () => close(picked),
		});

		// One tab stop for the group; the arrows move the pick, as in a native radio group.
		const pick = (choice: Choice, focus: boolean = false): void => {
			picked = choice;
			cards.forEach((card, key) => {
				const checked = key === picked;
				card.setAttribute('aria-checked', String(checked));
				card.tabIndex = checked ? 0 : -1;
				card.querySelector('.ui-radio-button').classList.toggle('--checked', checked);
			});
			submitButton.setText(text(choice));
			if (focus)
			{
				cards.get(choice).focus();
			}
		};

		for (const option of options)
		{
			const card = renderCard(option, group);
			Event.bind(card, 'click', () => pick(option.choice));
			Event.bind(card, 'keydown', (event: KeyboardEvent) => {
				if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key))
				{
					event.preventDefault();
					pick(picked === 'append' ? 'replace' : 'append', true);
				}
			});
			cards.set(option.choice, card);
			list.append(card);
		}

		const cancelButton = new Button({
			text: text('cancel'),
			useAirDesign: true,
			style: AirButtonStyle.PLAIN_NO_ACCENT,
			size: ButtonSize.MEDIUM,
			wide: true,
			dataset: { testid: 'note-import-md-choice-cancel-btn' },
			onclick: () => close(null),
		});

		const undoNote = Text.render(text('undoHint'), {
			size: 'sm',
			tag: 'p',
			className: 'note-import-choice__undo',
		});
		undoNote.insertAdjacentHTML('afterbegin', '<span class="ui-icon-set --o-undo" aria-hidden="true"></span>');

		const content = Tag.render`
			<div class="note-import-choice" data-testid="note-import-md-choice">
				${closeButton}
				<div class="note-import-choice__hero">
					${heading}
					${question}
				</div>
				${list}
				${undoNote}
				<div class="note-import-choice__buttons">
					${submitButton.render()}
					${cancelButton.render()}
				</div>
			</div>
		`;
		content.id = group;
		pick(picked);

		dialog = new Dialog({
			content,
			width: DIALOG_WIDTH,
			hasOverlay: true,
			hasCloseButton: false,
			events: {
				onShow: () => {
					// The dialog draws no title row of its own: the heading in the content names the window.
					const frame = content.closest('[role="dialog"]');
					frame?.setAttribute('aria-labelledby', heading.id);
					frame?.setAttribute('aria-describedby', question.id);
				},
				onAfterShow: () => submitButton.getContainer().focus(),
				onAfterHide: () => {
					if (signal)
					{
						Event.unbind(signal, 'abort', dismiss);
					}

					resolve(answer);
				},
			},
		});

		dismiss = () => close(null);

		if (signal)
		{
			Event.bind(signal, 'abort', dismiss, { once: true });
		}

		NoteThemeContext.themeDialog(dialog, content, { extraClass: 'note-import-choice-dialog' });
		dialog.show();
	});
}
