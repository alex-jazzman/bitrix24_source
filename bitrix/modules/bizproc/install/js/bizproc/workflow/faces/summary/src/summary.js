import { Dom, Loc, Tag, Type, Text } from 'main.core';
import { DateTimeFormat } from 'main.date';
import { Icon, Outline } from 'ui.icon-set.api.core';
import { Text as TypographyText } from 'ui.system.typography';
import { Timeline } from 'bizproc.workflow.timeline';
import { makeActivatable } from 'bizproc.a11y';

import 'ui.design-tokens';
import 'ui.icons';
import 'ui.icon-set.main';
import 'ui.icon-set.outline';

import './css/style.css';
import './css/air.css';

export type SummaryData = {
	workflowId: string,
	data: {
		name: string,
		duration: number,
		status: 'success' | 'wait',
	},
	useAirDesign?: boolean,
};

export class Summary
{
	#name: string;
	#isFinal: boolean = false;
	#workflowId: string;
	#useAirDesign: boolean = false;
	#durationTexts: {} = {
		nameBefore: '',
		value: '',
		nameAfter: '',
	};

	constructor(props: SummaryData = {})
	{
		if (!Type.isStringFilled(props.workflowId))
		{
			throw new TypeError('workflowId must be filled string');
		}
		this.#workflowId = props.workflowId;

		this.#isFinal = props.data?.status === 'success';
		this.#name = Type.isStringFilled(props.data?.name) ? props.data.name : '';
		this.#useAirDesign = props.useAirDesign === true;

		this.#calculateDurationTexts(props.data?.duration);
	}

	#calculateDurationTexts(time)
	{
		if (!this.#isFinal)
		{
			return;
		}

		const duration = (
			Type.isNumber(time)
				? DateTimeFormat.format(
					[['s', 'sdiff'], ['i', 'idiff'], ['H', 'Hdiff'], ['d', 'ddiff'], ['m', 'mdiff'], ['Y', 'Ydiff']],
					0,
					time,
				)
				: null
		);

		if (duration)
		{
			const pattern = /\d+/;
			const match = duration.match(pattern);
			if (match)
			{
				this.#durationTexts.value = String(match[0]);

				const index = duration.indexOf(this.#durationTexts.value);
				if (index !== -1)
				{
					this.#durationTexts.nameBefore = duration.slice(0, index).trim();
					this.#durationTexts.nameAfter = duration.slice(index + this.#durationTexts.value.length).trim();
				}
			}
			else
			{
				this.#durationTexts.nameAfter = duration;
			}
		}
	}

	render(): HTMLElement
	{
		if (this.#useAirDesign)
		{
			return this.#renderAir();
		}

		const title = Text.encode(this.#name);
		const footerTitle = Text.encode(Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_SUMMARY_TIMELINE_MSGVER_1'));

		const root = Tag.render`
			<div class="bp-workflow-faces-summary-item">
				<div class="bp-workflow-faces-summary-name">
					<div class="bp-workflow-faces-summary__text-area" title="${title}">${title}</div>
				</div>
				${this.#renderContent()}
				<div class="bp-workflow-faces-summary__duration">
					<div class="bp-workflow-faces-summary__text-area" title="${footerTitle}">${footerTitle}</div>
				</div>
			</div>
		`;

		const durationNode = root.querySelector('.bp-workflow-faces-summary__duration');
		if (durationNode)
		{
			makeActivatable(durationNode, this.#openTimeline.bind(this));
		}

		return root;
	}

	#renderContent(): HTMLElement
	{
		if (this.#isFinal)
		{
			return Tag.render`
				<div class="bp-workflow-faces-summary__summary">
					<div class="bp-workflow-faces-summary__summary-name">${Text.encode(this.#durationTexts.nameBefore)}</div>
					<div class="bp-workflow-faces-summary__summary-value">${Text.encode(this.#durationTexts.value)}</div>
					<div class="bp-workflow-faces-summary__summary-name">${Text.encode(this.#durationTexts.nameAfter)}</div>
				</div>
			`;
		}

		return Tag.render`
			<div class="bp-workflow-faces-summary__icon-wrapper">
				<div class="ui-icon-set --clock-2 bp-workflow-faces-summary__icon"></div>
			</div>
		`;
	}

	#renderAir(): HTMLElement
	{
		const root = Tag.render`
			<div class="bp-workflow-faces-summary --air ${this.#isFinal ? '--finished' : '--running'}"></div>
		`;

		const name = TypographyText.render(this.#name, {
			tag: 'div',
			size: '2xs',
			align: 'center',
			wrap: 'truncate',
			className: 'bp-workflow-faces-summary__name',
		});
		Dom.attr(name, 'title', this.#name);

		const timelineLink = TypographyText.render(
			Loc.getMessage('BIZPROC_JS_WORKFLOW_FACES_SUMMARY_TIMELINE_MSGVER_1'),
			{
				tag: 'button',
				size: '2xs',
				wrap: 'truncate',
				className: 'bp-workflow-faces-summary__timeline',
			},
		);
		// the time lies in a form of the grid: the link must not submit it
		Dom.attr(timelineLink, 'type', 'button');
		makeActivatable(timelineLink, this.#openTimeline.bind(this));

		Dom.append(name, root);
		Dom.append(this.#isFinal ? this.#renderAirDuration() : this.#renderAirClock(), root);
		Dom.append(timelineLink, root);

		return root;
	}

	#renderAirDuration(): HTMLElement
	{
		const duration = Tag.render`<div class="bp-workflow-faces-summary__total"></div>`;
		const { nameBefore, value, nameAfter } = this.#durationTexts;
		[
			[nameBefore, { size: '2xs' }],
			[value, { size: '2xl', accent: true }],
			[nameAfter, { size: '2xs' }],
		].forEach(([text, options]) => {
			if (Type.isStringFilled(text))
			{
				Dom.append(TypographyText.render(text, { tag: 'div', align: 'center', ...options }), duration);
			}
		});

		return duration;
	}

	#renderAirClock(): HTMLElement
	{
		const clock = Tag.render`<div class="bp-workflow-faces-summary__clock"></div>`;
		Dom.append(new Icon({ icon: Outline.CLOCK, size: 28 }).render(), clock);

		return clock;
	}

	#openTimeline(event)
	{
		event.stopPropagation();
		event.preventDefault();
		Timeline.open({ workflowId: this.#workflowId });
	}
}
