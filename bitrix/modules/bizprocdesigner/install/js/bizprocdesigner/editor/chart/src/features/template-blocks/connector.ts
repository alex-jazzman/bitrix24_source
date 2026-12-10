import { onBeforeUnmount } from 'ui.vue3';

import { registerSettingsRequestDecorator } from '../../shared/composables/property-dialog';
import {
	decorateSettingsRequest,
	decorateFormWorkflow,
} from '../../entities/template-blocks/lib/settings-request.ts';

export function initTemplateBlocksConnector()
{
	const release = registerSettingsRequestDecorator({ decorateSettingsRequest, decorateFormWorkflow });

	onBeforeUnmount(release);
}
