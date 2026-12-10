import type {Entity} from '../entity/entity';
import {ActionPanel} from '../entity/action.panel';

type Announcer = {
	announce: (message: string) => void,
	destroy: () => void,
};

type Session = {
	entity: Entity,
	panel: ActionPanel,
	announcer: Announcer,
	lastQueuedCount: number,
};

/**
 * Every selection change destroys the panel and builds a new one, so the queue of the screen reader
 * cannot belong to the panel: an announcer per panel would lose the pending message of the previous
 * count and would read a technical replacement as a new selection. One announcer serves the whole
 * continuous selection and is destroyed with it.
 */
export class ActionPanelAnnouncementSession
{
	constructor(createAnnouncer: () => Announcer)
	{
		this.createAnnouncer = createAnnouncer;
		this.session = null;
		this.isFinishDeferred = false;
		this.releasedPanels = new WeakSet();
	}

	show(entity: Entity, panel: ActionPanel, count: number)
	{
		// a destroyed panel never becomes the current one again, so it cannot queue anything
		if (this.releasedPanels.has(panel))
		{
			return;
		}

		if (!this.session || this.session.entity !== entity)
		{
			this.finishSession();

			const session: Session = {
				entity,
				panel,
				announcer: this.createAnnouncer(),
				lastQueuedCount: 0,
			};

			this.session = session;
		}
		else
		{
			this.cancelDeferredFinish();

			this.session.panel = panel;
		}

		if (count > 0 && count !== this.session.lastQueuedCount)
		{
			this.session.announcer.announce(ActionPanel.getPanelLabel(count));

			this.session.lastQueuedCount = count;
		}
	}

	panelDestroyed(panel: ActionPanel)
	{
		this.releasedPanels.add(panel);

		if (!this.session || this.session.panel !== panel)
		{
			return;
		}

		// the panel of a changed selection is destroyed and replaced within one synchronous turn;
		// only a destruction left alone until the end of that turn ends the selection itself
		this.isFinishDeferred = true;

		Promise.resolve().then(() => {
			if (this.isFinishDeferred)
			{
				this.finishSession();
			}
		});
	}

	finishSession()
	{
		this.cancelDeferredFinish();

		if (!this.session)
		{
			return;
		}

		this.session.announcer.destroy();
		this.session = null;
	}

	cancelDeferredFinish()
	{
		this.isFinishDeferred = false;
	}
}
