import { type BaseEvent } from 'main.core.events';
import { type BitrixVueComponentProps } from 'ui.vue3';

import { type TileWidgetSlotValue } from './tile-widget-slot';

export type TileWidgetOptions = {
	slots?: Partial<Record<TileWidgetSlotValue, BitrixVueComponentProps>>;
	showSettingsButton?: boolean;
	showItemMenuButton?: boolean;
	autoCollapse?: boolean;
	enableDropzone?: boolean;
	insertIntoText?: boolean;
	events?: Record<string, (event: BaseEvent) => void>;
	hideDropArea?: boolean;
	compact?: boolean;
	readonly?: boolean;
	removeFromServer?: boolean;
	forceDisableSelection?: boolean;
	// The visible label of the field without the required mark; it goes into the name of the file list as text.
	fieldLabel?: string;
	// The design context class of the widget root; '--ui-context-content-light' by default.
	contextClass?: string;
};
