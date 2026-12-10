import { mapState } from 'ui.vue3.pinia';
import { AirButtonStyle } from 'ui.vue3.components.button';
import { useKeyboardShortcuts } from 'bizprocdesigner.block-diagram';

import {
	diagramStore as useDiagramStore,
	DropdownMenuButton,
	usePublishMenuStore,
	TEMPLATE_PUBLISH_STATUSES,
} from '../../../../entities/blocks';
import { usePublishTemplate } from '../../composables/use-publish-template';
import { EDITOR_ACTION_ID } from '../../../../entities/hotkeys';

// @vue/component
export const PublishDropdownButton = {
	name: 'PublishDropdownButton',
	components: {
		DropdownMenuButton,
	},
	provide(): Object
	{
		return {
			// Every item of the menu is an action, and the scenarios of the publications they offer live
			// here: an item starts one instead of carrying a copy of its own.
			publishMainVersion: this.publishMainVersion,
			publishToPilotAudience: this.publishToChosenAudience,
			publishStoppingRunning: this.publishStoppingRunning,
		};
	},
	props: {
		readonly: {
			type: Boolean,
			default: false,
		},
	},
	setup(props): Object
	{
		const publish = usePublishTemplate(props);

		useKeyboardShortcuts([
			{
				actionId: EDITOR_ACTION_ID.PUBLISH_TEMPLATE,
				// The key leads where the main half of the button leads, and is refused the same way it
				// is: publishCurrentMode() already guards the write lock and a run already in flight,
				// canPublish (the permission) is the one condition that lives in the component instead -
				// checked here to match isPublishDisabled exactly.
				handler: () => {
					if (!publish.canPublish.value)
					{
						return;
					}

					publish.publishCurrentMode();
				},
			},
		]);

		return publish;
	},
	computed: {
		...mapState(
			useDiagramStore,
			[
				'templatePublishStatus',
				'hasUnpublishedChanges',
				'connections',
				'isEditorReadonly',
			],
		),
		// A publication runs over the menu it was chosen in, so the menu stays open while the item holds
		// it and closes when the publication is over.
		...mapState(usePublishMenuStore, { isMenuHeldOpen: 'isHeldOpen' }),
		isPublishDisabled(): boolean
		{
			return !this.canPublish || this.isPublishInert;
		},
		icon(): string
		{
			const icons = {
				[TEMPLATE_PUBLISH_STATUSES.MAIN]: 'ui-btn-icon-workflow',
				[TEMPLATE_PUBLISH_STATUSES.USER]: 'ui-btn-icon-person',
				// The template never lives in that mode: the publication which stops the running processes
				// leaves it on its common version. The entry is kept all the same - the status is written
				// by the server, and the map of the button answers every value it names.
				[TEMPLATE_PUBLISH_STATUSES.FULL]: 'ui-btn-icon-workflow-stop',
			};

			// A value the map does not know would leave the button without an icon: it would narrow and
			// fall out of the row of the panel, telling nothing of why.
			return icons[this.templatePublishStatus] ?? icons[TEMPLATE_PUBLISH_STATUSES.MAIN];
		},
		style(): string
		{
			return this.hasUnpublishedChanges
				? AirButtonStyle.FILLED
				: AirButtonStyle.OUTLINE_ACCENT_2
			;
		},
	},
	template: `
		<DropdownMenuButton
			data-testid="bizprocdesigner-editor-publish-button"
			:data-disabled="isPublishDisabled ? 'true' : 'false'"
			:text="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_PUBLISH')"
			:icon="icon"
			:loading="isPublishing"
			:style="style"
			:disabled="isPublishDisabled"
			:hint="publishHint"
			:keepOpen="isMenuHeldOpen"
			@change="publishCurrentMode"
		>
			<template #default>
				<slot/>
			</template>
		</DropdownMenuButton>
	`,
};
