import { Extension, Type } from 'main.core';
import { postAccessPrivateRights } from '../../api';
import { notify } from '../../utils/notify.js';
import {
	ACCESS_PRIVATE_SELECT_ITEMS,
	DEFAULT_MAX_TASK_NAME,
	PREFERRED_DEFAULT_TASK_NAME,
	TASK_WEIGHT,
} from '../consts';
import { AccessSelect as PrivateAccessSelect } from '../access-select';
import { PrivateAccessAddEmployess } from './private-add-employess';
import { PrivateAccessDescription } from './private-description';
import { PrivateAccessFullSettingsSwitcher } from './private-full-settings-switcher';
import { PrivateAccessCheckout } from './private-access-checkout';
import { AccessCopyLink } from '../copy-link';
import { helpDesk } from '../../utils/help-desk';
import { mergeMembersDraft } from '../../utils/members-draft';

const extensionSettings = Extension.getSettings('disk.sharing-access-popup');
const membersAccessDisableReasons = extensionSettings.get('membersAccessDisableReasons', {});
const limitSliders = extensionSettings.get('limitSliders', {});

function cloneMembers(membersById)
{
	const result = {};

	Object.keys(membersById).forEach((entityId) => {
		result[entityId] = { ...membersById[entityId] };
	});

	return result;
}

function getDefaultTaskName(maxTaskName = DEFAULT_MAX_TASK_NAME)
{
	return TASK_WEIGHT[maxTaskName] >= TASK_WEIGHT[PREFERRED_DEFAULT_TASK_NAME]
		? PREFERRED_DEFAULT_TASK_NAME
		: maxTaskName;
}

function getMembersDraftByIdFromAccessRights(accessRights)
{
	const members = accessRights?.membersAccess?.members ?? [];
	const owner = accessRights?.membersAccess?.owner ?? {};
	const maxTaskName = owner.maxTaskName ?? DEFAULT_MAX_TASK_NAME;
	const readOnly = owner.canOnlyShare === true;

	return members.reduce((acc, member) => {
		acc[member.entityId] = {
			entityId: member.entityId,
			title: member.name,
			avatar: member.avatar,
			memberType: member.memberType ?? null,
			ownAvatar: member.ownAvatar ?? null,
			right: member.right,
			maxTaskName,
			readOnly,
		};

		return acc;
	}, {});
}

function stringifyBoolean(value)
{
	return String(value === true);
}

function getAvailableAccessLevelIds(unifiedLink)
{
	if (!Array.isArray(unifiedLink?.availableAccessLevels))
	{
		return [];
	}

	return unifiedLink.availableAccessLevels.map((accessLevel) => accessLevel.value);
}

// @vue/component
export const SharingAccessPrivateSettings = {
	name: 'SharingAccessPrivateSettings',
	components: {
		PrivateAccessDescription,
		PrivateAccessSelect,
		PrivateAccessFullSettingsSwitcher,
		PrivateAccessCheckout,
		PrivateAccessAddEmployess,
		AccessCopyLink,
	},
	props: {
		accessRights: { type: Object, default: null },
		objectId: { type: [Number, String], required: true },
		uniqueCode: { type: String, default: null },
		entityType: { type: String, default: 'FILE' },
		openChatInNewTab: { type: Boolean, default: false },
		// called directly instead of an event: saving may outlive the block on a tab switch
		reloadAccessRights: { type: Function, required: true },
	},
	data() {
		return {
			isChangeSettings: false,
			selectedAccessId: 'D',
			isAccessRightsSaving: false,
			isActiveFullSettings: false,
			isDownload: false,
			isAllowControl: false,
			membersDraftById: {},
		};
	},
	computed: {
		getLink()
		{
			const membersAccess = this.accessRights?.membersAccess;
			if (!membersAccess)
			{
				return '';
			}

			const unifiedLink = membersAccess.unifiedLink;
			if (unifiedLink?.link)
			{
				return unifiedLink.link;
			}

			// the grid helper comes with the legacy script of the disk, which not every page carries
			if (this.entityType === 'FOLDER' || !Type.isFunction(BX.Disk?.getUrlToShowObjectInGrid))
			{
				return '';
			}

			return new URL(
				BX.Disk.getUrlToShowObjectInGrid(this.objectId),
				window.location.origin,
			).href;
		},
		canChangeRights()
		{
			return this.accessRights?.membersAccess?.canChangeRights === true;
		},
		membersAccessDisableReason()
		{
			return this.accessRights?.membersAccessDisableReason ?? null;
		},
		isSettingsBlocked()
		{
			return this.membersAccessDisableReason === membersAccessDisableReasons.feature;
		},
		// only a link for employees makes the read-only texts true: the internal fallback link is no such link
		isReadOnlyCopyAccess()
		{
			return this.accessRights?.membersAccess?.canChangeRights === false
				&& this.membersAccessDisableReason === null
				&& Boolean(this.accessRights?.membersAccess?.unifiedLink?.link);
		},
		memberItems()
		{
			return Object.values(this.membersDraftById);
		},
		numberEmployees()
		{
			return this.memberItems.length;
		},
		accessItems()
		{
			const unifiedLink = this.accessRights?.membersAccess?.unifiedLink;
			const availableAccessLevelIds = getAvailableAccessLevelIds(unifiedLink);

			if (availableAccessLevelIds.length === 0)
			{
				return ACCESS_PRIVATE_SELECT_ITEMS;
			}

			const items = ACCESS_PRIVATE_SELECT_ITEMS.filter((item) => availableAccessLevelIds.includes(item.id));

			return items.length > 0 ? items : ACCESS_PRIVATE_SELECT_ITEMS;
		},
	},
	watch: {
		accessRights: {
			immediate: true,
			handler(next)
			{
				this.syncPrivateFlags(next);
				this.syncUnifiedLink(next);
				this.syncMembers(next);
			},
		},
	},
	methods: {
		getTariffSliderCode()
		{
			return limitSliders.membersAccessFileTariff;
		},
		handleBlockedPrivateSettings()
		{
			if (!this.isSettingsBlocked)
			{
				return;
			}

			helpDesk(this.getTariffSliderCode());
		},
		toggleSettings()
		{
			if (!this.canChangeRights)
			{
				return;
			}

			this.isChangeSettings = !this.isChangeSettings;
		},
		syncPrivateFlags(next)
		{
			this.isDownload = next?.allowDownloadingWithViewingRights === true;
			this.isAllowControl = next?.allowManagePublicAccessWithViewingRights === true;
		},
		syncUnifiedLink(next)
		{
			const currentAccessLevel = next?.membersAccess?.unifiedLink?.currentAccessLevel;
			const fallbackAccessLevel = this.accessItems[0]?.id ?? 'D';

			if (currentAccessLevel && this.accessItems.some((item) => item.id === currentAccessLevel))
			{
				this.selectedAccessId = currentAccessLevel;

				return;
			}

			this.selectedAccessId = fallbackAccessLevel;
		},
		syncMembers(next)
		{
			this.membersDraftById = getMembersDraftByIdFromAccessRights(next);

			if ((next?.membersAccess?.members?.length ?? 0) > 0)
			{
				this.isActiveFullSettings = true;
			}
		},
		async onFullSettingsToggle(next)
		{
			if (this.isAccessRightsSaving || next === this.isActiveFullSettings)
			{
				return;
			}

			if (next)
			{
				this.isActiveFullSettings = true;

				return;
			}

			const prevMembersDraftById = cloneMembers(this.membersDraftById);
			const prevIsActiveFullSettings = this.isActiveFullSettings;

			this.isActiveFullSettings = false;
			this.membersDraftById = {};

			try
			{
				await this.savePrivateRights();
			}
			catch
			{
				this.membersDraftById = prevMembersDraftById;
				this.isActiveFullSettings = prevIsActiveFullSettings;
			}
		},
		getMembersSignature(membersById)
		{
			return Object.values(membersById)
				.map((member) => `${member.entityId}:${member.right}`)
				.sort()
				.join('|');
		},
		buildMembersDraftById(items, sourceMembersById = this.membersDraftById)
		{
			const owner = this.accessRights?.membersAccess?.owner ?? {};
			const savedMembersById = getMembersDraftByIdFromAccessRights(this.accessRights);
			const maxTaskName = owner.maxTaskName ?? DEFAULT_MAX_TASK_NAME;

			return mergeMembersDraft(
				items,
				sourceMembersById,
				savedMembersById,
				maxTaskName,
				getDefaultTaskName(maxTaskName),
			);
		},
		buildEntityToNewShared(unifiedAccessLevel = this.selectedAccessId)
		{
			const payload = {};

			if (this.accessRights?.membersAccess?.unifiedLink)
			{
				payload.unifiedLink = {
					newAccessLevel: unifiedAccessLevel,
				};
			}

			Object.values(this.membersDraftById).forEach((member) => {
				payload[member.entityId] = {
					right: member.right,
				};
			});

			return payload;
		},
		buildSavePayload(unifiedAccessLevel = this.selectedAccessId)
		{
			return {
				entityToNewShared: this.buildEntityToNewShared(unifiedAccessLevel),
				allowDownloadingWithViewingRights: stringifyBoolean(this.isDownload),
				allowManagePublicAccessWithViewingRights: stringifyBoolean(this.isAllowControl),
			};
		},
		async savePrivateRights(unifiedAccessLevel = this.selectedAccessId)
		{
			if (this.isAccessRightsSaving)
			{
				return;
			}

			this.isAccessRightsSaving = true;

			try
			{
				await postAccessPrivateRights(
					this.objectId,
					this.buildSavePayload(unifiedAccessLevel),
				);

				this.reloadAccessRights();
			}
			catch (error)
			{
				notify('DISK_SHARING_ACCESS_POPUP_NOTIFY_ERROR_MESSAGE');
				throw error;
			}
			finally
			{
				this.isAccessRightsSaving = false;
			}
		},
		async onAccessRights(next)
		{
			if (this.isAccessRightsSaving || next === this.selectedAccessId)
			{
				return;
			}

			const prev = this.selectedAccessId;
			this.selectedAccessId = next;

			try
			{
				await this.savePrivateRights(next);
			}
			catch
			{
				this.selectedAccessId = prev;
			}
		},
		async onMembersSelection(items)
		{
			if (this.isAccessRightsSaving)
			{
				return;
			}

			const prevSaved = getMembersDraftByIdFromAccessRights(this.accessRights);
			const nextDraftById = this.buildMembersDraftById(items);

			this.membersDraftById = nextDraftById;

			if (this.getMembersSignature(prevSaved) === this.getMembersSignature(nextDraftById))
			{
				return;
			}

			try
			{
				await this.savePrivateRights();
			}
			catch
			{
				this.membersDraftById = prevSaved;
			}
		},
		onMembersSelectionChange(items)
		{
			if (this.isAccessRightsSaving)
			{
				return;
			}

			const nextDraftById = this.buildMembersDraftById(items);

			if (this.getMembersSignature(this.membersDraftById) === this.getMembersSignature(nextDraftById))
			{
				return;
			}

			this.membersDraftById = nextDraftById;
		},
		async onMemberRightChange({ entityId, right })
		{
			if (this.isAccessRightsSaving)
			{
				return;
			}

			const prev = cloneMembers(this.membersDraftById);
			const current = prev[entityId];

			if (!current || current.readOnly || current.right === right)
			{
				return;
			}

			this.membersDraftById = {
				...this.membersDraftById,
				[entityId]: {
					...current,
					right,
				},
			};

			try
			{
				await this.savePrivateRights();
			}
			catch
			{
				this.membersDraftById = prev;
			}
		},
		async updatePrivateFlag(flagName, value)
		{
			if (this.isAccessRightsSaving || this[flagName] === value)
			{
				return;
			}

			const prev = this[flagName];
			this[flagName] = value;

			try
			{
				await this.savePrivateRights();
			}
			catch
			{
				this[flagName] = prev;
			}
		},
		async onToggleDownload(value)
		{
			await this.updatePrivateFlag('isDownload', value);
		},
		async onToggleAllowControl(value)
		{
			await this.updatePrivateFlag('isAllowControl', value);
		},
	},
	template: `
		<div>
			<div class="access-private-block__wrapper" data-testid="disk-sharing-access-private-block">
				<PrivateAccessDescription
					:objectId="objectId"
					:uniqueCode="uniqueCode"
					:accessContact="accessRights?.membersAccess?.accessContact ?? null"
					:openChatInNewTab="openChatInNewTab"
					:isChangeSettings="isChangeSettings"
					:entityType="entityType"
					:selectedAccessId="selectedAccessId"
					:numberEmployees="numberEmployees"
					:canChangeRights="canChangeRights"
					:isSettingsBlocked="isSettingsBlocked"
					:isReadOnlyCopyAccess="isReadOnlyCopyAccess"
					@changeSettings="toggleSettings"
					@blockedSettings="handleBlockedPrivateSettings"
				/>
				<PrivateAccessSelect
					v-if="isChangeSettings"
					:items="accessItems"
					variant="private"
					:selectedId="selectedAccessId"
					data-testid="disk-sharing-access-private-rights"
					@select="onAccessRights"
				/>
			</div>
			<div
				v-if="isChangeSettings"
				class="access-private-full-settings__wrapper"
				data-testid="disk-sharing-access-private-extended-settings"
			>
				<PrivateAccessFullSettingsSwitcher
					:isActive="isActiveFullSettings"
					@toggle="onFullSettingsToggle"
				/>
				<div v-if="isActiveFullSettings">
					<PrivateAccessAddEmployess
						:items="memberItems"
						:isSaving="isAccessRightsSaving"
						@selectionChange="onMembersSelectionChange"
						@selectionApply="onMembersSelection"
						@changeRight="onMemberRightChange"
					/>
					<PrivateAccessCheckout
						:isDownload="isDownload"
						@update:isDownload="onToggleDownload"
						:isAllowControl="isAllowControl"
						@update:isAllowControl="onToggleAllowControl"
					/>
				</div>
			</div>
			<div v-if="getLink" class="access-private-block__copy-link-wrapper" data-testid="disk-sharing-access-copy-link">
				<AccessCopyLink :link="getLink" />
			</div>
		</div>
	`,
};
