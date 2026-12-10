import { Dom, Loc, Tag, Text, Type } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { AvatarRound } from 'ui.avatar';
import { Icon, Outline, Solid } from 'ui.icon-set.api.core';
import { Text as TypographyText } from 'ui.system.typography';

import 'ui.icon-set.outline';
import 'ui.icon-set.solid';
import 'ui.tooltip';

import { type Avatar, type FacesData, type StepData } from './types/workflow-faces';

export type AirFacesViewOptions = {
	showArrow?: boolean,
};

type StepIcon = {
	icon: string,
	tone: 'success' | 'wait' | 'cancel' | 'neutral',
};

type RealtimeFooter = {
	node: HTMLElement,
	duration: number,
	elapsed: number,
};

const MIN_STEPS_COUNT = 3;
const AVATAR_SIZE = 28;
const STEP_ICON_SIZE = 32;
const STATUS_ICON_SIZE = 16;
const AUTO_DECISION_ICON_SIZE = 12;
const DURATION_FORMAT = [
	['s', 'sdiff'], ['i', 'idiff'], ['H', 'Hdiff'], ['d', 'ddiff'], ['m', 'mdiff'], ['Y', 'Ydiff'],
];
// a running step counts its time on the page for an hour, as the legacy queue does
const REALTIME_BOUNDARY = 60 * 60;

const STACK_STATUS_ICONS: { [status: string]: StepIcon } = {
	success: { icon: Solid.CIRCLE_CHECK, tone: 'success' },
	wait: { icon: Solid.CLOCK, tone: 'wait' },
	'not-success': { icon: Solid.CIRCLE_CROSS, tone: 'cancel' },
};

// the test id of the mark of the legacy queue, kept for the tests relying on it
const AUTO_DECISION_MARK_TESTID = 'ui-image-stack-steps-user-badge';

// the queue of the participants in the Air design: avatars and icons of ui instead of ui.image-stack-steps
export class AirFacesView
{
	#data: FacesData;
	#showArrow: boolean;
	#root: ?HTMLElement = null;
	#realtimeFooters: Array<RealtimeFooter> = [];
	#timer: ?number = null;

	constructor(data: FacesData, options: AirFacesViewOptions = {})
	{
		this.#data = data;
		this.#showArrow = options?.showArrow === true;
	}

	render(): HTMLElement
	{
		if (!this.#root)
		{
			this.#root = Tag.render`<div class="bp-workflow-faces-steps --air"></div>`;
			this.#fill();
		}

		return this.#root;
	}

	update(data: FacesData): void
	{
		this.#data = data;
		if (this.#root)
		{
			this.#stopTimer();
			Dom.clean(this.#root);
			this.#fill();
		}
	}

	destroy(): void
	{
		this.#stopTimer();
		Dom.remove(this.#root);
		this.#root = null;
		this.#data = null;
	}

	#fill(): void
	{
		const list = Tag.render`<div class="bp-workflow-faces-steps__list"></div>`;
		const steps = this.#data.steps.map((step: StepData) => this.#renderStep(step));
		while (steps.length < MIN_STEPS_COUNT)
		{
			steps.push(this.#renderStubStep());
		}

		const progressBox = this.#data.progressBox;
		if (progressBox && progressBox.progressTasksCount > 0)
		{
			const firstTrack = steps[0].querySelector('.bp-workflow-faces-step__track');
			Dom.append(this.#renderProgressBox(progressBox.text), firstTrack);
		}

		steps.forEach((step: HTMLElement) => Dom.append(step, list));
		Dom.append(list, this.#root);

		if (this.#showArrow)
		{
			Dom.append(this.#renderArrow(), this.#root);
		}

		this.#startTimer();
	}

	#renderStep(data: StepData): HTMLElement
	{
		const step = Tag.render`
			<div class="bp-workflow-faces-step" data-step-id="${Text.encode(data.id)}">
				<div class="bp-workflow-faces-step__track"></div>
			</div>
		`;
		const name = Type.isString(data.name) ? data.name : '';
		const header = TypographyText.render(name, {
			tag: 'div',
			size: '2xs',
			align: 'center',
			wrap: 'truncate',
			className: 'bp-workflow-faces-step__header',
		});
		Dom.attr(header, 'title', name);

		Dom.prepend(header, step);
		Dom.append(this.#renderStack(data), step.querySelector('.bp-workflow-faces-step__track'));
		Dom.append(this.#renderFooter(data), step);

		return step;
	}

	#renderStack(data: StepData): HTMLElement
	{
		const avatars = this.#getAvatars(data.avatarsData);
		if (!Type.isArrayFilled(avatars))
		{
			return this.#renderStepIcon(this.#getStepIcon(data));
		}

		const stack = Tag.render`<div class="bp-workflow-faces-step__stack"></div>`;
		avatars.forEach((avatar: HTMLElement) => Dom.append(avatar, stack));

		const status = STACK_STATUS_ICONS[data.status];
		if (status)
		{
			const badge = Tag.render`<div class="bp-workflow-faces-step__status --${status.tone}"></div>`;
			Dom.append(new Icon({ icon: status.icon, size: STATUS_ICON_SIZE }).render(), badge);
			Dom.append(badge, stack);
		}

		return stack;
	}

	#getAvatars(avatarsData: ?Array<Avatar>): Array<HTMLElement>
	{
		if (!Type.isArrayFilled(avatarsData))
		{
			return [];
		}

		return avatarsData
			.filter((avatar: Avatar) => Text.toInteger(avatar.id) > 0)
			.map((avatar: Avatar) => {
				const url = encodeURI(String(avatar.avatarUrl || ''));
				const node = new AvatarRound({ size: AVATAR_SIZE, userpicPath: url }).getContainer();
				Dom.addClass(node, 'bp-workflow-faces-step__avatar');
				// the tooltip of the platform shows the user, as on the legacy queue
				Dom.attr(node, 'bx-tooltip-user-id', Text.toInteger(avatar.id));

				const mark = this.#renderAutoDecisionMark(avatar.autoDecision);
				if (mark)
				{
					Dom.append(mark, node);
				}

				return node;
			})
		;
	}

	#renderAutoDecisionMark(autoDecision: ?string): ?HTMLElement
	{
		let title = null;
		switch (autoDecision)
		{
			case 'yes':
				title = Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_AUTO_APPROVED');
				break;
			case 'no':
				title = Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_AUTO_REJECTED');
				break;
			default:
				return null;
		}

		if (!Type.isStringFilled(title))
		{
			return null;
		}

		const mark = Tag.render`
			<div
				class="bp-workflow-faces-step__auto-decision"
				role="img"
				title="${Text.encode(title)}"
				aria-label="${Text.encode(title)}"
				data-testid="${AUTO_DECISION_MARK_TESTID}"
			></div>
		`;
		Dom.append(new Icon({ icon: Solid.ROBOT, size: AUTO_DECISION_ICON_SIZE }).render(), mark);

		return mark;
	}

	#getStepIcon(data: StepData): StepIcon
	{
		switch (data.id)
		{
			case 'completed':
				return data.success
					? { icon: Solid.CIRCLE_CHECK, tone: 'success' }
					: { icon: Solid.CIRCLE_CROSS, tone: 'cancel' }
				;
			case 'running':
				return { icon: Solid.CLOCK, tone: 'wait' };
			case 'done':
				return { icon: Solid.CIRCLE_CHECK, tone: 'success' };
			default:
				return { icon: Outline.BUSINESS_PROCESS, tone: 'neutral' };
		}
	}

	#renderStepIcon({ icon, tone }: StepIcon): HTMLElement
	{
		const node = Tag.render`<div class="bp-workflow-faces-step__icon --${tone}"></div>`;
		Dom.append(new Icon({ icon, size: STEP_ICON_SIZE }).render(), node);

		return node;
	}

	#renderFooter(data: StepData): HTMLElement
	{
		const isRunning = data.id === 'running';
		const isDuration = (Type.isNumber(data.duration) && data.duration > 0) || isRunning;
		const duration = Text.toInteger(data.duration);
		const text = isDuration ? this.#formatDuration(duration) : String(data.duration);

		const footer = TypographyText.render(text, {
			tag: 'div',
			size: '2xs',
			align: 'center',
			wrap: 'truncate',
			className: 'bp-workflow-faces-step__footer',
		});

		if (isRunning)
		{
			this.#realtimeFooters.push({ node: footer, duration, elapsed: 0 });
		}

		return footer;
	}

	#formatDuration(seconds: number): string
	{
		return DateTimeFormat.format(DURATION_FORMAT, 0, seconds);
	}

	#renderStubStep(): HTMLElement
	{
		return Tag.render`
			<div class="bp-workflow-faces-step --stub" aria-hidden="true">
				<div class="bp-workflow-faces-step__stub-text"></div>
				<div class="bp-workflow-faces-step__track">
					<div class="bp-workflow-faces-step__stub-image"></div>
				</div>
				<div class="bp-workflow-faces-step__stub-text"></div>
			</div>
		`;
	}

	#renderProgressBox(title: string): HTMLElement
	{
		const node = Tag.render`
			<div class="bp-workflow-faces-step__progress" title="${Text.encode(String(title ?? ''))}"></div>
		`;
		Dom.append(new Icon({ icon: Outline.MORE_M, size: STATUS_ICON_SIZE }).render(), node);

		return node;
	}

	#renderArrow(): HTMLElement
	{
		const node = Tag.render`<div class="bp-workflow-faces-steps__arrow" aria-hidden="true"></div>`;
		Dom.append(new Icon({ icon: Outline.CHEVRON_RIGHT_L, size: 20 }).render(), node);

		return node;
	}

	#startTimer(): void
	{
		if (!Type.isArrayFilled(this.#realtimeFooters))
		{
			return;
		}

		const startTime = Math.floor(Date.now() / 1000);
		this.#timer = setInterval(() => {
			const elapsed = Math.floor(Date.now() / 1000) - startTime;
			const counting = this.#realtimeFooters.filter(
				(footer: RealtimeFooter) => footer.duration + footer.elapsed < REALTIME_BOUNDARY,
			);
			for (const footer of counting)
			{
				footer.elapsed = elapsed;
				footer.node.textContent = this.#formatDuration(footer.duration + elapsed);
			}

			if (counting.length === 0)
			{
				this.#stopTimer();
			}
		}, 1000);
	}

	#stopTimer(): void
	{
		if (this.#timer)
		{
			clearInterval(this.#timer);
			this.#timer = null;
		}

		this.#realtimeFooters = [];
	}
}
