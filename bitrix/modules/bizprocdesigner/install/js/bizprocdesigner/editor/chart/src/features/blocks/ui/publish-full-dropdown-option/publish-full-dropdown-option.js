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
 * The item of the publish menu that publishes the common version and stops the processes started before
 * it. It is an action and not a switch of the main button: the rounds of confirmations the server asks
 * for open right from the click, and the mode of publication changes only after the server has accepted
 * the scheme.
 *
 * The consequences, the confirmations and the outcome of the publication stay inside the scenario: it
 * is started from the main button as well, and an item of the menu is only one of the ways in.
 */
// @vue/component
export const PublishFullDropdownOption = {
	name: 'PublishFullDropdownOption',
	components:
	{
		DropdownMenuOption,
		PublishOptionGraphic,
	},
	setup(): Object
	{
		// Outside the publish menu there is no publication to start.
		const publishStoppingRunning = inject('publishStoppingRunning', null);

		return {
			Outline,
			// The refusal of the write lock and of the permission comes from the scenario itself: a copy
			// of those checks here would answer a click the scenario would have refused anyway, and the
			// two copies would part ways the first time one of them is changed.
			...usePublishMenuOption({
				start: () => publishStoppingRunning?.(),
				startedAnnounceId: 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_STARTED_ANNOUNCE',
				endedAnnounceId: 'BIZPROCDESIGNER_EDITOR_FULL_PUBLISH_ENDED_ANNOUNCE',
			}),
		};
	},
	computed:
	{
		...mapState(useDiagramStore, ['templatePublishStatus', 'isWriteLocked']),
		isActive(): boolean
		{
			return this.templatePublishStatus === TEMPLATE_PUBLISH_STATUSES.FULL;
		},
	},
	template: `
		<DropdownMenuOption
			:disabled="isWriteLocked"
			data-testid="bizprocdesigner-editor-publish-full-option"
			:title="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_MENU_FULL_TITLE')"
			:description="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_MENU_FULL_DESCR')"
			:isActive="isActive"
			:busy="isRunning"
			@click="handleClick"
		>
			<template #icon>
				<PublishOptionGraphic
					:icon="Outline.PROCESS_STOP"
				/>
			</template>
		</DropdownMenuOption>
	`,
};
