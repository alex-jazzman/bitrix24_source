// @vue/component
import { Loc } from 'main.core';
import { TextXl } from 'ui.system.typography.vue';

import { formatAccessDate } from '../../utils/access-date';
import { helpDesk } from '../../utils/help-desk';
import { HELP_DESK_SLIDER_CODE_DESCRIPTION } from '../consts.js';

// an empty suffix means the access carries no restriction to tell about
function getRestrictionSuffix(accessDate, isPassword)
{
	if (!accessDate)
	{
		return isPassword ? '_WITH_PASSWORD' : '';
	}

	return isPassword ? '_WITH_UNTIL_AND_PASSWORD' : '_WITH_UNTIL';
}

export const PublicAccessDescription = {
	name: 'PublicAccessDescription',
	components: { TextXl },
	props: {
		selectedAccessId: { type: String, required: true },
		entityType: { type: String, default: 'FILE' },
		isActive: { type: Boolean, required: true },
		isFullSettings: { type: Boolean, required: true },
		accessEndDate: { type: [Number, Boolean], required: true },
		isPassword: { type: Boolean, required: true },
		isSettingsBlocked: { type: Boolean, default: false },
	},
	computed: {
		publicDescriptionText()
		{
			if (!this.isActive)
			{
				return Loc.getMessage(`DISK_SHARING_ACCESS_POPUP_DEFAULT_PUBLIC_DESCRIPTION_${this.entityType}`);
			}

			if (this.isFullSettings)
			{
				return Loc.getMessage('DISK_SHARING_ACCESS_POPUP_SELECT_ACCESS_PUBLIC_USERS');
			}

			const rights = this.selectedAccessId === 'read' ? 'VIEW' : 'EDIT';
			const baseMessageId = `DISK_SHARING_ACCESS_POPUP_ACTIVE_${rights}_PUBLIC_DESCRIPTION_${this.entityType}`;

			const accessDate = formatAccessDate(this.accessEndDate);
			const suffix = getRestrictionSuffix(accessDate, this.isPassword);

			if (suffix === '')
			{
				return Loc.getMessage(baseMessageId);
			}

			const text = Loc.getMessage(`${baseMessageId}${suffix}`, { '#DATE#': accessDate });

			// a restriction phrase missing from the locale must not hide the description itself
			return text || Loc.getMessage(baseMessageId);
		},
	},
	methods: {
		openHelpDesk()
		{
			helpDesk(HELP_DESK_SLIDER_CODE_DESCRIPTION, true);
		},
		onToggleSettings()
		{
			if (this.isSettingsBlocked)
			{
				this.$emit('blockedSettings');

				return;
			}

			this.$emit('toggleSettings');
		},
	},
	emits: ['toggleSettings', 'blockedSettings'],
	template: `
		<div class="access-public-block__description">
			<TextXl
				tag="p"
				className="access-public-block__description-text"
				data-testid="disk-sharing-access-public-description"
			>
				{{ publicDescriptionText }}
			</TextXl>
		</div>
		<button
			v-if="isActive && !isFullSettings"
			type="button"
			@click="onToggleSettings"
			class="access-public-block__open-settings"
			data-testid="disk-sharing-access-public-settings-toggle"
			:class="{ 'access-public-block__open-settings--disabled': isSettingsBlocked }"
			:aria-disabled="isSettingsBlocked"
		>
			${Loc.getMessage('DISK_SHARING_ACCESS_POPUP_CHANGE_BUTTON')}
		</button>
		<button
			v-if="isFullSettings"
			type="button"
			@click="openHelpDesk"
			class="access-public-block__open-aside-popup"
			data-testid="disk-sharing-access-public-details"
		>
			${Loc.getMessage('DISK_SHARING_ACCESS_POPUP_DETAILS_BUTTON')}
		</button>
	`,
};
