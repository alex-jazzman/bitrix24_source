import { mapState } from 'ui.vue3.pinia';
import { inject } from 'ui.vue3';
import { Outline } from 'ui.icon-set.api.vue';

import {
	DropdownMenuOption,
	diagramStore as useDiagramStore,
	TEMPLATE_PUBLISH_STATUSES,
} from '../../../../entities/blocks';
import { PublishOptionGraphic } from '../publish-option-graphic/publish-option-graphic';
import { usePublishMenuOption } from '../../composables/use-publish-menu-option';

/**
 * The item of the publish menu that publishes the common version. It is an action and not a switch of
 * the main button: the publication starts from the click, and the mode of publication changes only
 * after the server has accepted it - so the mark of the item points at the mode in force and never at
 * what the publisher has just chosen.
 */
// @vue/component
export const PublishMainDropdownOption = {
	name: 'PublishMainDropdownOption',
	components:
	{
		DropdownMenuOption,
		PublishOptionGraphic,
	},
	setup(): Object
	{
		// Outside the publish menu there is no publication to start.
		const publishMainVersion = inject('publishMainVersion', null);

		return {
			Outline,
			// The refusal of the write lock and of the permission comes from the scenario itself: a copy
			// of those checks here would answer a click the scenario would have refused anyway, and the
			// two copies would part ways the first time one of them is changed.
			...usePublishMenuOption({
				start: () => publishMainVersion?.(),
				startedAnnounceId: 'BIZPROCDESIGNER_EDITOR_MAIN_PUBLISH_STARTED_ANNOUNCE',
				endedAnnounceId: 'BIZPROCDESIGNER_EDITOR_MAIN_PUBLISH_ENDED_ANNOUNCE',
			}),
		};
	},
	computed:
	{
		...mapState(useDiagramStore, ['templatePublishStatus', 'isWriteLocked']),
		isActive(): boolean
		{
			return this.templatePublishStatus === TEMPLATE_PUBLISH_STATUSES.MAIN;
		},
	},
	template: `
		<DropdownMenuOption
			:disabled="isWriteLocked"
			data-testid="bizprocdesigner-editor-publish-main-option"
			:title="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_MENU_MAIN_TITLE')"
			:description="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_MENU_MAIN_DESCR')"
			:isActive="isActive"
			:busy="isRunning"
			@click="handleClick"
		>
			<template #icon>
				<PublishOptionGraphic
					:icon="Outline.BUSINESS_PROCESS"
				/>
			</template>
		</DropdownMenuOption>
	`,
};
