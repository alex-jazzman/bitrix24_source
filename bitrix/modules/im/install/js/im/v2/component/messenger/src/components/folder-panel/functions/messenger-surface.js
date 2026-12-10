import { SidePanel } from 'main.sidepanel';

import { LayoutManager } from 'im.v2.lib.layout';
import { MessengerSlider } from 'im.v2.lib.slider';

export const isMessengerOnTop = (): boolean => {
	if (LayoutManager.getInstance().isEmbeddedMode())
	{
		return SidePanel.Instance.getOpenSlidersCount() === 0;
	}

	return MessengerSlider.getInstance().isFocused();
};
