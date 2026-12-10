import { ChatType, SidebarMainPanelBlock } from 'im.v2.const';
import { type ImModelChat } from 'im.v2.model';

import { SidebarPreset } from '../classes/preset';
import { chatPreset } from './chat';

const isVibecodeApp = (chatContext: ImModelChat) => chatContext.type === ChatType.vibecodeApp;

const vibecodeAppPreset = new SidebarPreset({
	...chatPreset.get(),
	blocks: [...chatPreset.get().blocks, SidebarMainPanelBlock.vibecodeAppBanner],
});

export { isVibecodeApp, vibecodeAppPreset };
