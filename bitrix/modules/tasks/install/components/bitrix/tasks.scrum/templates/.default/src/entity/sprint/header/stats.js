import {Tag} from 'main.core';
import {EventEmitter} from 'main.core.events';

import {Sprint} from '../sprint';
import {StatsBuilder} from '../stats/stats.builder';

import {announceUpdate, AnnouncementCategory} from './announcer';

// A counter update rebuilds the whole header, so every change is rendered by a brand new instance:
// the text announced last belongs to the sprint and outlives the instance that rendered it.
const announcedStats: WeakMap<Sprint, string> = new WeakMap();

export class Stats extends EventEmitter
{
	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Stats');

		this.sprint = sprint;

		this.node = null;
	}

	render(): HTMLElement
	{
		const stats = StatsBuilder.build(this.sprint);

		this.node = Tag.render`
			<div class="tasks-scrum__content--event-params" data-testid="scrum-sprint-header-stats">
				${stats.render()}
			</div>
		`;

		this.#announceChange();

		return this.node;
	}

	#announceChange()
	{
		const statsText = this.node.textContent.replace(/\s+/g, ' ').trim();
		const previousText = announcedStats.get(this.sprint);

		announcedStats.set(this.sprint, statsText);

		const isFirstRender = (previousText === undefined);

		if (isFirstRender || statsText === '' || statsText === previousText)
		{
			return;
		}

		announceUpdate(statsText, this.sprint, AnnouncementCategory.stats);
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}
}
