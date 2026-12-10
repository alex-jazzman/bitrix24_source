import {Loc, Tag} from 'main.core';
import {Entity} from './entity';

export class EmptySearchStub
{
	constructor(entity: Entity)
	{
		this.entity = entity;
		this.id = `tasks-scrum-empty-search-stub-${entity.getEntityType()}-${entity.getId()}`;

		this.node = null;
	}

	render(): HTMLElement
	{
		this.node = Tag.render`
			<div id="${this.getId()}" class="tasks-scrum__content-empty --no-results">
				${this.getStubText()}
			</div>
		`;

		return this.node;
	}

	getNode(): ?HTMLElement
	{
		return this.node;
	}

	getId(): string
	{
		return this.id;
	}

	getStubText(): string
	{
		if (this.entity.isBacklog())
		{
			return Loc.getMessage('TASKS_SCRUM_EMPTY_SEARCH_STUB_BACKLOG');
		}
		else
		{
			return Loc.getMessage('TASKS_SCRUM_EMPTY_SEARCH_STUB_SPRINT');
		}
	}
}
