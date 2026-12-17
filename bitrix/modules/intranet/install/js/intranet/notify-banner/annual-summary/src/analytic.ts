import { type AnalyticsOptions, sendData } from 'ui.analytics';

export class Analytic
{
	#section: string;

	constructor(options: { section?: string })
	{
		this.#section = options.section ?? '';
	}

	send(options: Omit<AnalyticsOptions, 'tool' | 'category'>): void
	{
		sendData({
			...options,
			category: 'year_summary',
			tool: 'intranet',
			c_section: this.#section,
		});
	}

	next(stepId: string, type: string): void
	{
		this.send({
			event: 'next_click',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	prev(stepId: string, type: string): void
	{
		this.send({
			event: 'prev_click',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	share(stepId: string, type: string): void
	{
		this.send({
			event: 'share_click',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	save(stepId: string, type: string): void
	{
		this.send({
			event: 'save_click',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	close(stepId: string, type: string): void
	{
		this.send({
			event: 'close_click',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	show(stepId: string, type: string): void
	{
		this.send({
			event: 'popup_show',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	userAvatar(stepId: string, type: string): void
	{
		this.send({
			event: 'user_avatar',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	finalCard(stepId: string, type: string): void
	{
		this.send({
			event: 'final_card',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	presentClick(stepId: string, type: string): void
	{
		this.send({
			event: 'present_click',
			p1: this.#formatStepId(stepId),
			type,
		});
	}

	#formatStepId(stepId: string): string
	{
		return `step_${stepId}`;
	}
}
