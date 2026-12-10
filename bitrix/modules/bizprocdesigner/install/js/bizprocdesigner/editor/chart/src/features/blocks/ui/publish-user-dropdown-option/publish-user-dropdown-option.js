import { Type } from 'main.core';
import { mapActions, mapState } from 'ui.vue3.pinia';
import { inject } from 'ui.vue3';
import { Animated, BIcon, Outline } from 'ui.icon-set.api.vue';
import { Text3Xs } from 'ui.system.typography.vue';
import { AirButtonStyle, Button as UiButton, ButtonSize } from 'ui.vue3.components.button';
import 'ui.icon-set.animated';

import {
	DropdownMenuOption,
	diagramStore as useDiagramStore,
	TEMPLATE_PUBLISH_STATUSES,
} from '../../../../entities/blocks';
import { PilotAudienceSummary, usePilotAudienceStore } from '../../../../features/pilot';
import { PublishOptionGraphic } from '../publish-option-graphic/publish-option-graphic';
import { usePublishMenuOption } from '../../composables/use-publish-menu-option';

import './publish-user-dropdown-option.css';

const PROGRESS_ICON_SIZE = 32;
// The box the progress indicator holds in place of the picture: without this height the column of the
// glyph would collapse and the card would jump for the time of the publication.
const PROGRESS_BOX_SIZE = 56;
// The spinner in place of the stack of avatars: smaller than their circle, so that it does not read as
// one more participant.
const AUDIENCE_LOADER_SIZE = 24;

/**
 * The item of the publish menu that starts a publication to a chosen audience. It is an action and not
 * a switch of the main button: the choice of the audience opens right away, and the mode of publication
 * changes only after the server has accepted the pilot.
 */
// @vue/components
export const PublishUserDropdownOption = {
	name: 'PublishUserDropdownOption',
	components:
	{
		BIcon,
		DropdownMenuOption,
		PilotAudienceSummary,
		PublishOptionGraphic,
		Text3Xs,
		UiButton,
	},
	setup(): Object
	{
		// Outside the publish menu there is no publication to start.
		const publishToPilotAudience = inject('publishToPilotAudience', null);

		return {
			Animated,
			Outline,
			buttonSize: ButtonSize,
			buttonStyle: AirButtonStyle,
			PROGRESS_ICON_SIZE,
			PROGRESS_BOX_SIZE,
			AUDIENCE_LOADER_SIZE,
			// The choice of the audience, the confirmations and the answer of the server come over the
			// editor, and everything the item does around them - the wait it shows, the hold of the menu
			// and the announcements - is the behaviour every item that starts a publication shares.
			...usePublishMenuOption({
				start: () => publishToPilotAudience?.(),
				startedAnnounceId: 'BIZPROCDESIGNER_EDITOR_PILOT_PUBLISH_STARTED_ANNOUNCE',
				endedAnnounceId: 'BIZPROCDESIGNER_EDITOR_PILOT_PUBLISH_ENDED_ANNOUNCE',
			}),
		};
	},
	data(): Object
	{
		return {
			// The composition comes by a request of its own, after the card is already shown. While it is
			// on the way a spinner waits in its place: otherwise the row of the composition stands empty
			// and the card grows at the moment the composition arrives.
			isAudienceLoading: false,
		};
	},
	computed:
	{
		...mapState(useDiagramStore, ['templatePublishStatus', 'isWriteLocked', 'pilot', 'templateId']),
		...mapState(usePilotAudienceStore, ['audience']),
		isActive(): boolean
		{
			return this.templatePublishStatus === TEMPLATE_PUBLISH_STATUSES.USER;
		},
		// Without a live pilot the card has no audience to tell about: the one chosen for the next
		// publication is asked for in the window and belongs to it until the server has taken it.
		hasPilot(): boolean
		{
			return this.pilot.hasPilot === true;
		},
		hasAudience(): boolean
		{
			return this.hasPilot && this.audience.length > 0;
		},
		/**
		 * The composition as the card can show it: every element is named.
		 *
		 * Between the choice made in the window and the answer of the server the store holds the access
		 * codes themselves - the choice must survive a refusal - and codes are not a composition anybody
		 * can read. The spinner waits in their place for the seconds the request takes.
		 */
		hasNamedAudience(): boolean
		{
			return this.hasAudience
				&& this.audience.every((entry) => Type.isStringFilled(entry?.title))
			;
		},
		/**
		 * The store holds bare access codes after a publication the server refused, and nothing else would
		 * ever give them their names back: the spinner would wait for the rest of the session. While the
		 * publication runs the codes are legitimate - the answer of the server is still to come.
		 */
		needsAudienceNames(): boolean
		{
			return this.hasPilot
				&& this.audience.length > 0
				&& !this.hasNamedAudience
				&& !this.isRunning
			;
		},
	},
	watch:
	{
		needsAudienceNames(needsNames: boolean): void
		{
			if (needsNames)
			{
				void this.readAudience();
			}
		},
	},
	mounted(): void
	{
		void this.readAudience();
	},
	methods:
	{
		...mapActions(usePilotAudienceStore, ['loadAudience']),
		/**
		 * The composition of a live pilot is read once the item appears in the menu, unless it is already
		 * at hand with its names. A refusal of that reading costs the card nothing but the stack: the publication it
		 * starts reads the composition again on its own.
		 */
		async readAudience(): Promise<void>
		{
			if (!this.hasPilot || this.hasNamedAudience || this.isAudienceLoading)
			{
				return;
			}

			this.isAudienceLoading = true;

			try
			{
				await this.loadAudience(this.templateId);
			}
			catch
			{
				// The card keeps working without the stack.
			}
			finally
			{
				this.isAudienceLoading = false;
			}
		},
	},
	template: `
		<DropdownMenuOption
			:disabled="isWriteLocked"
			data-testid="bizprocdesigner-editor-publish-user-option"
			:title="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_MENU_PERSONAL_TITLE')"
			:description="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_MENU_PERSONAL_DESCR')"
			:isActive="isActive"
			:busy="isRunning"
			@click="handleClick"
		>
			<template #icon>
				<span
					v-if="isRunning"
					class="editor-chart-publish-user-dropdown-option__progress"
					:style="{ '--editor-chart-publish-user-progress-size': PROGRESS_BOX_SIZE + 'px' }"
					data-testid="bizprocdesigner-editor-publish-user-option-progress"
				>
					<BIcon :name="Animated.LOADER_WAIT" :size="PROGRESS_ICON_SIZE" aria-hidden="true"/>
				</span>
				<PublishOptionGraphic
					v-else
					:icon="Outline.GROUP"
				/>
			</template>
			<template v-if="hasPilot" #footer>
				<span class="editor-chart-publish-user-dropdown-option__pilot" @click.stop>
					<span
						v-if="hasAudience || isAudienceLoading"
						class="editor-chart-publish-user-dropdown-option__audience"
						data-testid="bizprocdesigner-editor-publish-user-option-audience"
					>
						<Text3Xs class="editor-chart-publish-user-dropdown-option__audience-title">
							{{ $Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_AUDIENCE_SUMMARY_TITLE') }}
						</Text3Xs>
						<span class="editor-chart-publish-user-dropdown-option__audience-row">
							<template v-if="hasNamedAudience">
								<PilotAudienceSummary :audience="audience"/>
								<UiButton
									:text="$Bitrix.Loc.getMessage('BIZPROCDESIGNER_EDITOR_PILOT_CARD_AUDIENCE_CHANGE')"
									:size="buttonSize.SMALL"
									:style="buttonStyle.PLAIN"
									:loading="isRunning"
									:disabled="isWriteLocked"
									:dataset="{ testid: 'bizprocdesigner-pilot-audience-change' }"
									@click="handleClick"
								/>
							</template>
							<BIcon
								v-else
								:name="Animated.LOADER_WAIT"
								:size="AUDIENCE_LOADER_SIZE"
								data-testid="bizprocdesigner-editor-publish-user-option-audience-loader"
								aria-hidden="true"
							/>
						</span>
					</span>
				</span>
			</template>
		</DropdownMenuOption>
	`,
};
