import { Dom, Loc, Tag, Type } from 'main.core';
import { AirButtonStyle, Button, ButtonSize } from 'ui.buttons';
import { Dialog } from 'ui.system.dialog';
import { Illustration, IllustrationName } from 'ui.system.illustration';
import { Headline, Text } from 'ui.system.typography';

import { SimilarChoice, type SimilarChoiceValue } from '../rule/similar-rule';
import { renderCloseButton } from './close-button';
import { setupDialogA11y, type DialogA11yHandle } from './dialog-a11y';
import { confirmExit } from './exit-confirm';
import { taskName, type InformerTask } from './informer-task';

import './similar-informer.css';

const MESSAGE_TITLE = 'BIZPROC_JS_TASK_PERFORMER_SIMILAR_TITLE';
const MESSAGE_NAME_WITH_COUNT = 'BIZPROC_JS_TASK_PERFORMER_SIMILAR_NAME_WITH_COUNT';
const MESSAGE_HINT = 'BIZPROC_JS_TASK_PERFORMER_SIMILAR_HINT';
const MESSAGE_APPLY_TO_ALL = 'BIZPROC_JS_TASK_PERFORMER_SIMILAR_APPLY_TO_ALL';
const MESSAGE_ONE_BY_ONE = 'BIZPROC_JS_TASK_PERFORMER_SIMILAR_ONE_BY_ONE';
const MESSAGE_SHOW_LIST = 'BIZPROC_JS_TASK_PERFORMER_SIMILAR_SHOW_LIST';
const MESSAGE_REFUSE = 'BIZPROC_JS_TASK_PERFORMER_SIMILAR_REFUSE';

const TEST_ID = {
	dialog: 'bizproc-performer-similar-informer',
	title: 'bizproc-performer-similar-title',
	name: 'bizproc-performer-similar-name',
	hint: 'bizproc-performer-similar-hint',
	applyToAll: 'bizproc-performer-similar-apply-to-all',
	oneByOne: 'bizproc-performer-similar-one-by-one',
	showList: 'bizproc-performer-similar-show-list',
	refuse: 'bizproc-performer-similar-refuse',
	close: 'bizproc-performer-similar-close',
	note: 'bizproc-performer-similar-note',
};

const DIALOG_WIDTH = 700;
const ILLUSTRATION_SIZE = 128;

/**
 * Tells the person that the task just performed is not the only one of its kind and asks what to do
 * with the rest: repeat the decision for the whole group, go through the group task by task, look at
 * the group first and split it by hand, or ask not to be offered groups of this kind at all.
 *
 * Closing the dialog is a request to leave the pass rather than an answer about the group: it is
 * confirmed apart, and a confirmed one comes back as {@see SimilarChoice.Cancel} for the rule to end
 * the pass by. Staying brings the question back - nothing about the group is decided behind the
 * person's back.
 *
 * @param group The tasks similar to the performed one, the performed one excluded.
 * @param options.canShowList Whether there is anywhere to show the group as a list. Looking at the
 *   group is an answer only when the caller has a surface for it; without one the question is asked
 *   with two answers, never with a button leading nowhere.
 * @param options.canOneByOne Whether walking the group task by task is an answer here at all. A
 *   caller that cannot open the tasks of the group one after another says so, and the question is
 *   asked without that answer.
 * @param options.note A line of the caller under the name of the group - what the person has to know
 *   about the group while they are deciding about it, and not only while a balloon is on the screen.
 *   The text comes ready: what there is to say about a group belongs to whoever offered it.
 * @param options.canRefuse Whether refusing the offers of this kind is an answer here at all. A pass
 *   the person started themselves offers nothing, so there is nothing to refuse in it; the answer is
 *   drawn only where the question came unasked for.
 */
export async function askSimilar(
	group: Array<InformerTask>,
	options: ?{ canShowList?: boolean, canRefuse?: boolean, canOneByOne?: boolean, note?: ?string },
): Promise<SimilarChoiceValue>
{
	const tasks = Type.isArray(group) ? group.filter((task) => Type.isPlainObject(task)) : [];

	const answers = {
		canShowList: options?.canShowList !== false,
		canRefuse: options?.canRefuse === true,
		canOneByOne: options?.canOneByOne !== false,
	};
	const note = Type.isStringFilled(options?.note) ? options.note : null;

	// nothing to repeat a decision for, so there is nothing to ask about either
	return tasks.length > 0 ? askUntilAnswered(tasks, answers, note) : SimilarChoice.OneByOne;
}

/** Which of the answers about a group this very question is asked with. */
type AvailableAnswers = {
	canShowList: boolean,
	canRefuse: boolean,
	canOneByOne: boolean,
};

/**
 * The dialog of the design system builds its popup as a single show, so staying in the pass brings the
 * question back as a new dialog instead of reopening the closed one.
 */
async function askUntilAnswered(
	tasks: Array<InformerTask>,
	answers: AvailableAnswers,
	note: ?string,
): Promise<SimilarChoiceValue>
{
	for (;;)
	{
		// eslint-disable-next-line no-await-in-loop
		const choice = await showPrompt(tasks, answers, note);

		if (choice)
		{
			return choice;
		}

		// `confirmExit` is a dialog of the design system, not the native `confirm`
		// eslint-disable-next-line no-await-in-loop, @bitrix24/bitrix24-rules/no-native-dialogs
		const isLeaving = await confirmExit();

		if (isLeaving)
		{
			return SimilarChoice.Cancel;
		}
	}
}

/**
 * Shows the question once and answers with the choice of the person, or with nothing at all when the
 * dialog was closed - by the cross, by Esc or by a click outside.
 *
 * The whole layout is built here and handed over as the content of the dialog: the surface carries no
 * title of its own (the group is named inside the content, in the accent of the name), and the three
 * answers share one row of equal buttons. Neither shape is what the layout of the dialog gives -
 * without a title it hides its header, the cross of the layout with it, and the buttons of its footer
 * do not stretch - so the cross and the buttons live in the content and the dialog stays the frame.
 */
function showPrompt(
	tasks: Array<InformerTask>,
	answers: AvailableAnswers,
	note: ?string,
): Promise<?SimilarChoiceValue>
{
	return new Promise((resolve) => {
		let choice: ?SimilarChoiceValue = null;
		let a11yDialog: ?DialogA11yHandle = null;
		let dialog: ?Dialog = null;

		const chooseAndClose = (chosen: SimilarChoiceValue): void => {
			choice = chosen;
			dialog?.hide();
		};

		const content = renderContent(tasks, {
			onApplyToAll: () => chooseAndClose(SimilarChoice.ApplyToAll),
			onOneByOne: answers.canOneByOne ? () => chooseAndClose(SimilarChoice.OneByOne) : null,
			onShowList: answers.canShowList ? () => chooseAndClose(SimilarChoice.ShowList) : null,
			onRefuse: answers.canRefuse ? () => chooseAndClose(SimilarChoice.Refuse) : null,
			onClose: () => dialog?.hide(),
		}, note);

		dialog = new Dialog({
			content,
			width: DIALOG_WIDTH,
			hasOverlay: true,
			// the layout of the dialog gives no title to hang it on, and the cross is drawn in the content
			hasCloseButton: false,
			// the content sets its own insets: the row of the layout is wider than the padding of the dialog
			hasHorizontalPadding: false,
			hasVerticalPadding: false,
			events: {
				onAfterShow: () => {
					a11yDialog = setupDialogA11y(content, {
						label: Loc.getMessage(MESSAGE_TITLE),
						testId: TEST_ID.dialog,
					});
				},
				onHide: () => {
					// the answer goes out first: a throw while tearing the trap down would otherwise
					// leave the pass waiting for an answer that never comes
					resolve(choice);
					a11yDialog?.destroy();
				},
			},
		});

		dialog.show();
	});
}

type ContentHandlers = {
	onApplyToAll: () => void,
	onOneByOne: ?() => void,
	onShowList: ?() => void,
	onRefuse: ?() => void,
	onClose: () => void,
};

function renderContent(tasks: Array<InformerTask>, handlers: ContentHandlers, note: ?string): HTMLElement
{
	const illustration = new Illustration({
		name: IllustrationName.DOCUMENTS_STACK,
		size: ILLUSTRATION_SIZE,
	});

	return Tag.render`
		<div class="bizproc-task-performer-similar-informer --ui-context-content-light">
			${renderCloseButton(handlers.onClose, {
				testId: TEST_ID.close,
				className: 'bizproc-task-performer-similar-informer__close',
			})}
			<div class="bizproc-task-performer-similar-informer__body">
				${illustration.render()}
				<div class="bizproc-task-performer-similar-informer__text">
					${renderTitle()}
					${renderGroupName(tasks)}
					${note === null ? '' : renderNote(note)}
					${renderHint()}
				</div>
			</div>
			${renderActions(handlers)}
		</div>
	`;
}

function renderTitle(): HTMLElement
{
	const title = Headline.render(Loc.getMessage(MESSAGE_TITLE), {
		tag: 'div',
		size: 'md',
		className: 'bizproc-task-performer-similar-informer__title',
	});

	Dom.attr(title, 'data-testid', TEST_ID.title);

	return title;
}

/**
 * The group is named by the name of its tasks, and the number of them stands with that name: the tasks
 * of one group share a hash, and with it the name the person reads, so the name alone says nothing
 * about how much the decision would cover. The technical name of the activity names no group in front
 * of anyone, so it stays out of the text.
 *
 * The name comes from the row of the list (DTO-02) and lands in `textContent`, which is where it gets
 * encoded - it is never interpolated into markup.
 */
function renderGroupName(tasks: Array<InformerTask>): HTMLElement
{
	const name = Headline.render(
		Loc.getMessage(MESSAGE_NAME_WITH_COUNT, {
			'#NAME#': taskName(tasks[0]),
			'#COUNT#': tasks.length,
		}),
		{
			tag: 'div',
			size: 'md',
			className: 'bizproc-task-performer-similar-informer__name',
		},
	);

	Dom.attr(name, {
		'data-testid': TEST_ID.name,
		'data-count': tasks.length,
	});

	return name;
}

/**
 * The line of the caller under the name of the group. It stays on the screen for as long as the
 * question does - what the person has to weigh the answer against must not be something that was said
 * once and went away.
 *
 * The text lands in `textContent`, which is where it gets encoded: it is never interpolated into markup.
 */
function renderNote(note: string): HTMLElement
{
	const element = Text.render(note, {
		tag: 'div',
		size: 'sm',
		className: 'bizproc-task-performer-similar-informer__note',
	});

	Dom.attr(element, 'data-testid', TEST_ID.note);

	return element;
}

function renderHint(): HTMLElement
{
	const hint = Text.render(Loc.getMessage(MESSAGE_HINT), {
		tag: 'div',
		size: 'sm',
		className: 'bizproc-task-performer-similar-informer__hint',
	});

	Dom.attr(hint, 'data-testid', TEST_ID.hint);

	return hint;
}

/**
 * The answers about the group in one row, all of the same width. The footer of the dialog is not where
 * they live: its buttons keep the width of their text, and a row of them reads as one strong answer and
 * a few afterthoughts - while going task by task, looking at the group first and refusing the offers
 * are answers of their own.
 */
function renderActions(handlers: ContentHandlers): HTMLElement
{
	const buttons = [
		createChoiceButton({
			message: MESSAGE_APPLY_TO_ALL,
			style: AirButtonStyle.FILLED,
			testId: TEST_ID.applyToAll,
			// the person came here from a decision, so the keyboard starts on repeating it
			isDefault: true,
			onclick: handlers.onApplyToAll,
		}),
	];

	// going through the group task by task is an answer only where the tasks of it can be opened one
	// after another: a caller holding the group by its tasks alone has no way to walk them
	if (Type.isFunction(handlers.onOneByOne))
	{
		buttons.push(createChoiceButton({
			message: MESSAGE_ONE_BY_ONE,
			style: AirButtonStyle.OUTLINE,
			testId: TEST_ID.oneByOne,
			onclick: handlers.onOneByOne,
		}));
	}

	// looking at the group is an answer only where there is a surface to show it on
	if (Type.isFunction(handlers.onShowList))
	{
		buttons.push(createChoiceButton({
			message: MESSAGE_SHOW_LIST,
			style: AirButtonStyle.OUTLINE,
			testId: TEST_ID.showList,
			onclick: handlers.onShowList,
		}));
	}

	// the answer about the offers themselves closes the row: it is the quietest of them by the accent
	// it carries, because it is the only one that decides nothing about the tasks at hand
	if (Type.isFunction(handlers.onRefuse))
	{
		buttons.push(createChoiceButton({
			message: MESSAGE_REFUSE,
			style: AirButtonStyle.OUTLINE_NO_ACCENT,
			testId: TEST_ID.refuse,
			onclick: handlers.onRefuse,
		}));
	}

	const actions = Tag.render`<div class="bizproc-task-performer-similar-informer__actions"></div>`;

	buttons.forEach((button) => {
		// the button fills a cell of its own: the row is laid out by the cells, and the width of a button
		// is its own affair (`wide`) - the classes of the design system are none of ours to style
		const cell = Tag.render`<div class="bizproc-task-performer-similar-informer__action"></div>`;

		button.renderTo(cell);
		Dom.append(cell, actions);
	});

	return actions;
}

type ChoiceButtonOptions = {
	message: string,
	style: string,
	testId: string,
	isDefault?: boolean,
	onclick: () => void,
};

function createChoiceButton(options: ChoiceButtonOptions): Button
{
	const dataset = { testid: options.testId };

	if (options.isDefault === true)
	{
		dataset.autofocus = '';
	}

	return new Button({
		text: Loc.getMessage(options.message),
		useAirDesign: true,
		size: ButtonSize.LARGE,
		style: options.style,
		wide: true,
		dataset,
		onclick: options.onclick,
	});
}
