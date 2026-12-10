import 'main.kanban';

export class DropZoneEvent extends BX.Kanban.DropZoneEvent
{
	groupIds = [];
	groupRestore = false;

	constructor(options)
	{
		super(options);
		this.groupIds = [];
		this.groupRestore = false;
	}

	/**
	 * Marks the event as a part of a group restore: the grid handles such items in
	 * Kanban.DropZone:onBeforeGroupRestored and must skip the single item handler.
	 */
	setGroupRestore()
	{
		this.groupRestore = true;
	}

	isGroupRestore()
	{
		return this.groupRestore === true;
	}
}
