import { VisibleStickersObserver } from 'im.v2.component.sticker';

/**
 * One observer for every animated sticker of the feed. The feed is not virtualised and keeps the
 * whole loaded history in the markup, so an observer per message means as many observers as there
 * are sticker messages: the messages share one, and the last one to leave disposes of it.
 */
let observer: ?VisibleStickersObserver = null;
let watcherCount = 0;

export const acquireFeedStickersObserver = (): VisibleStickersObserver => {
	if (!observer)
	{
		observer = new VisibleStickersObserver();
	}

	watcherCount++;

	return observer;
};

export const releaseFeedStickersObserver = () => {
	watcherCount--;
	if (watcherCount > 0)
	{
		return;
	}

	observer?.destroy();
	observer = null;
	watcherCount = 0;
};
