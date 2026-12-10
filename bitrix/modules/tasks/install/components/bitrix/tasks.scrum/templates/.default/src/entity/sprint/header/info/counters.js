import {Tag, Loc} from 'main.core';
import {EventEmitter} from 'main.core.events';

import {Sprint} from '../../sprint';
import {announceUpdate, AnnouncementCategory} from '../announcer';

import 'ui.a11y';
import 'ui.hint';

const announcedCounters: WeakMap<Sprint, string> = new WeakMap();

export class Counters extends EventEmitter
{
	constructor(sprint: Sprint)
	{
		super(sprint);

		this.setEventNamespace('BX.Tasks.Scrum.Sprint.Header.Info.Counters');

		this.sprint = sprint;

		this.node = null;
	}

	render(): HTMLElement
	{
		const tasksLabel = Loc.getMessage('TASKS_SCRUM_TASK_LABEL');
		const storyPointsLabel = Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STORY_POINTS');

		this.node = Tag.render`
			<div class="tasks-scrum__sprint--event-content" data-testid="scrum-sprint-header-counters">
				<div class="tasks-scrum__sprint--event-container">
					<div class="tasks-scrum__sprint--subtitle" aria-hidden="true">
						${tasksLabel}
					</div>
					<div
						class="tasks-scrum__sprint--point"
						data-hint="${tasksLabel}" data-hint-no-icon
						data-testid="scrum-sprint-header-counters-tasks"
					>
						<visually-hidden>${tasksLabel}</visually-hidden>
						${parseInt(this.sprint.getNumberTasks(), 10)}
					</div>
				</div>
				<div class="tasks-scrum__sprint--event-container">
					<div class="tasks-scrum__sprint--subtitle" aria-hidden="true">
						${storyPointsLabel}
					</div>
					<div
						class="tasks-scrum__sprint--point"
						data-hint="${storyPointsLabel}" data-hint-no-icon
						data-testid="scrum-sprint-header-counters-story-points"
					>
						<visually-hidden>${storyPointsLabel}</visually-hidden>
						${this.sprint.getStoryPoints().isEmpty() ? '-' : this.sprint.getStoryPoints().getPoints()}
					</div>
					${this.renderAverageNumberStoryPoints()}
				</div>
			</div>
		`;

		BX.UI.Hint.createInstance({
			popupParameters: {
				closeByEsc: true,
				autoHide: true,
				animation: null
			}
		}).init(this.node);

		this.#announceChange();

		return this.node;
	}

	#announceChange()
	{
		if (!this.sprint.isPlanned() && !this.sprint.isActive())
		{
			return;
		}

		const countersText = this.#getAnnouncementText();
		const previousText = announcedCounters.get(this.sprint);

		announcedCounters.set(this.sprint, countersText);

		if (previousText === undefined || countersText === previousText)
		{
			return;
		}

		announceUpdate(countersText, this.sprint, AnnouncementCategory.counters);
	}

	#getAnnouncementText(): string
	{
		const storyPoints = this.sprint.getStoryPoints();
		const parts = [
			`${Loc.getMessage('TASKS_SCRUM_TASK_LABEL')}: ${parseInt(this.sprint.getNumberTasks(), 10)}`,
			`${Loc.getMessage('TASKS_SCRUM_SPRINT_HEADER_STORY_POINTS')}: `
				+ `${storyPoints.isEmpty() ? '-' : storyPoints.getPoints()}`,
		];

		if (this.sprint.isPlanned() && this.sprint.getAverageNumberStoryPoints())
		{
			parts.push(
				`${Loc.getMessage('TASKS_SCRUM_AVERAGE_NUMBER_STORY_POINTS')}: `
					+ `${this.sprint.getAverageNumberStoryPoints()}`,
			);
		}

		return parts.join(', ');
	}

	renderAverageNumberStoryPoints(): ?HTMLElement
	{
		if (
			!this.sprint.isPlanned()
			|| !this.sprint.getAverageNumberStoryPoints()
		)
		{
			return '';
		}

		const averageLabel = Loc.getMessage('TASKS_SCRUM_AVERAGE_NUMBER_STORY_POINTS');

		return Tag.render`
			<div
				class="tasks-scrum__sprint--point --completed"
				data-hint="${averageLabel}" data-hint-no-icon
				data-testid="scrum-sprint-header-counters-story-points-average"
			>
				<visually-hidden>${averageLabel}</visually-hidden>
				${this.sprint.getAverageNumberStoryPoints()}
			</div>
		`;
	}
}
