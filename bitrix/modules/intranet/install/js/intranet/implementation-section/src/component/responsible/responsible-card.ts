import { Loc, Runtime } from 'main.core';
import { MenuManager } from 'main.popup';
import { SidePanel } from 'main.sidepanel';
import { BIcon, Outline } from 'ui.icon-set.api.vue';
import 'ui.icon-set.outline';
import { Chip, ChipDesign, ChipSize } from 'ui.system.chip.vue';
import { type Item } from 'ui.entity-selector';

import { AssignResponsible, RemoveResponsible } from '../../feature/assign-responsible/assign-responsible';
import { type ImplementationSectionModel, type ResponsibleModel } from '../../model/implementation-section/types';
import { mapSelectedResponsible } from './selected-responsible';
import { Text2Xs } from '../typography';

import './responsible-card.css';

const RESPONSIBLE_ACTIONS_MENU_ID = 'intranet-implementation-section-responsible-actions';

type ResponsibleUser = {
	id: number,
	name: string,
	avatar: string | null,
	position: string,
	status: string,
};

type EntitySelectorExtension = {
	Dialog: new (options: Object) => EntitySelectorDialog,
};

type EntitySelectorDialog = {
	show: () => void,
	hide: () => void,
	destroy: () => void,
};

const responsibleSelectors = new WeakMap<object, EntitySelectorDialog>();
const unmountedComponents = new WeakSet<object>();

export const ResponsibleCard = {
	name: 'IntranetImplementationSectionResponsibleCard',
	components: {
		BIcon,
		Chip,
		Text2Xs,
	},
	props: {
		section: {
			type: Object,
			required: true,
		},
		responsibles: {
			type: Array,
			default: () => [],
		},
		chatId: { type: Number, default: null },
		assignResponsible: { type: Function, default: AssignResponsible.execute },
		removeResponsible: { type: Function, default: RemoveResponsible.execute },
		joinChat: { type: Function, required: true },
		currentUserId: {
			type: Number,
			default: 0,
		},
		canManage: {
			type: Boolean,
			default: false,
		},
		isReadOnly: {
			type: Boolean,
			default: false,
		},
	},
	data(): { isSaving: boolean, isActionsMenuOpen: boolean, isOpeningChat: boolean }
	{
		return {
			isSaving: false,
			isActionsMenuOpen: false,
			isOpeningChat: false,
		};
	},
	setup(): Object
	{
		return {
			ChipDesign,
			ChipSize,
			Outline,
		};
	},
	computed: {
		responsibleUsers(): ResponsibleUser[]
		{
			const responsible = (this.section as ImplementationSectionModel).responsible;

			return responsible ? [responsible] : [];
		},
		canChangeResponsible(): boolean
		{
			return this.canManage;
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	beforeUnmount(): void
	{
		unmountedComponents.add(this);
		const selector = responsibleSelectors.get(this);
		responsibleSelectors.delete(this);
		selector?.destroy();
	},
	methods: {
		getMessage(code: string): string
		{
			return Loc.getMessage(code) ?? '';
		},
		getResponsibleStatusText(responsible: { status: string }): string
		{
			const statusMessages: Record<string, string> = {
				employee: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_EMPLOYEE',
				integrator: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_INTEGRATOR',
				admin: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_ADMIN',
				external: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_EXTERNAL',
				user: 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_USER',
			};

			return this.getMessage(statusMessages[responsible.status]
			?? 'INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_STATUS_USER');
		},
		openProfile(responsible: { id: number }): void
		{
			if (this.isReadOnly)
			{
				return;
			}

			const siteDir = Loc.getMessage('SITE_DIR') ?? '/';
			SidePanel.Instance.open(`${siteDir}company/personal/user/${responsible.id}/`);
		},
		async openSelector(targetNode: HTMLElement): Promise<void>
		{
			if (this.isReadOnly)
			{
				return;
			}

			const openedSelector = responsibleSelectors.get(this);
			if (openedSelector)
			{
				openedSelector.hide();

				return;
			}

			const { Dialog } = await Runtime.loadExtension('ui.entity-selector') as unknown as EntitySelectorExtension;
			if (unmountedComponents.has(this) || responsibleSelectors.has(this))
			{
				return;
			}

			const targetContainer = targetNode.closest('.side-panel-content-container');
			const dialog = new Dialog({
				targetNode,
				dropdownMode: true,
				enableSearch: true,
				compactView: true,
				width: 360,
				height: 260,
				multiple: false,
				cacheable: false,
				popupOptions: targetContainer ? { targetContainer } : {},
				preselectedItems: this.responsibleUsers
					.map((user: { id: number }) => ['user', user.id]),
				entities: [{
					id: 'user',
					options: {
						intranetUsersOnly: true,
						emailUsers: false,
					},
					filters: [{ id: 'intranet.implementationSectionResponsibleFilter' }],
				}],
				events: {
					onHide: () => responsibleSelectors.delete(this),
					onDestroy: () => responsibleSelectors.delete(this),
					'Item:onSelect': (event: { getData: () => { item: Item } }) => {
						const item = event.getData().item;
						if (item.getEntityId() !== 'user')
						{
							return;
						}

						const responsible = mapSelectedResponsible(item);
						void this.save(dialog, responsible.id, responsible);
					},
				},
			});
			responsibleSelectors.set(this, dialog);
			dialog.show();
		},
		async save(
			dialog: EntitySelectorDialog,
			responsibleId: number,
			responsible: ResponsibleModel | null = null,
		): Promise<void>
		{
			if (this.isReadOnly)
			{
				return;
			}

			this.isSaving = true;
			try
			{
				await this.assignResponsible(
					this.section.moduleId,
					this.section.code,
					responsibleId,
					responsible,
				);
				if (responsibleSelectors.get(this) === dialog)
				{
					dialog.hide();
				}
			}
			catch (error)
			{
				console.error('[ImplementationSection] responsible assignment failed', {
					source: 'card',
					sectionCode: this.section.code,
					error,
				});
			}
			finally
			{
				this.isSaving = false;
			}
		},
		openActionsMenu(targetNode: HTMLElement): void
		{
			if (this.isReadOnly)
			{
				return;
			}

			MenuManager.show({
				id: RESPONSIBLE_ACTIONS_MENU_ID,
				bindElement: targetNode,
				cacheable: false,
				events: {
					onShow: () => {
						this.isActionsMenuOpen = true;
					},
					onClose: () => {
						this.isActionsMenuOpen = false;
					},
				},
				items: [
					{
						text: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_CHANGE'),
						dataset: {
							testid: `razdel-vnedreniya-section-${this.section.code}-responsible-change`,
						},
						onclick: () => {
							MenuManager.getMenuById(RESPONSIBLE_ACTIONS_MENU_ID)?.close();
							this.openSelector(targetNode);
						},
					},
					{
						text: this.getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_REMOVE'),
						dataset: {
							testid: `razdel-vnedreniya-section-${this.section.code}-responsible-remove`,
						},
						onclick: () => {
							void this.onRemoveResponsible(MenuManager.getMenuById(RESPONSIBLE_ACTIONS_MENU_ID));
						},
					},
				],
			});
		},
		async onRemoveResponsible(menu: { close: () => void } | null): Promise<void>
		{
			if (this.isReadOnly)
			{
				return;
			}

			menu?.close();
			this.isSaving = true;

			try
			{
				await this.removeResponsible(this.section.moduleId, this.section.code);
			}
			catch (error)
			{
				console.error('[ImplementationSection] responsible removal failed', {
					source: 'card',
					sectionCode: this.section.code,
					error,
				});
			}
			finally
			{
				this.isSaving = false;
			}
		},
		async openChat(): Promise<void>
		{
			if (this.isReadOnly || this.isOpeningChat)
			{
				return;
			}

			if (!Number.isSafeInteger(this.chatId) || this.chatId <= 0)
			{
				return;
			}

			this.isOpeningChat = true;
			try
			{
				const chatId: number | null = this.canManage ? await this.joinChat() : this.chatId;
				if (this.isReadOnly || unmountedComponents.has(this) || chatId === null
					|| !Number.isSafeInteger(chatId) || chatId <= 0)
				{
					return;
				}

				(globalThis as unknown as {
					BX?: { Messenger?: { Public?: { openChat: (dialogId: string) => void } } },
				}).BX?.Messenger?.Public?.openChat(`chat${chatId}`);
			}
			catch (error: unknown)
			{
				console.error('[ImplementationSection] chat opening failed', error);
			}
			finally
			{
				this.isOpeningChat = false;
			}
		},
		shouldShowImplementationSectionChat(responsible: { id: number }): boolean
		{
			return this.chatId > 0 && responsible.id !== this.currentUserId;
		},
	} as Record<string, (this: any, ...args: Array<any>) => unknown>,
	template: `
		<section
			class="intranet-implementation-section-responsible"
			:class="{ '--assigned': responsibleUsers.length > 0 }"
			:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible'"
		>
			<div
				v-for="responsible in responsibleUsers"
				:key="responsible.id"
				class="intranet-implementation-section-responsible__details"
			>
				<Chip
					class="intranet-implementation-section-responsible__status"
					:design="ChipDesign.FilledSuccess"
					:size="ChipSize.Xs"
					:text="getResponsibleStatusText(responsible)"
				/>
				<div class="intranet-implementation-section-responsible__details-main">
					<span class="intranet-implementation-section-responsible__avatar" aria-hidden="true">
						<img
							v-if="responsible.avatar"
							class="intranet-implementation-section-responsible__avatar-image"
							:src="responsible.avatar"
							alt=""
						>
						<BIcon v-else :name="Outline.PERSON" :size="18" color="var(--ui-color-accent-main-primary)" />
					</span>
					<span class="intranet-implementation-section-responsible__copy">
						<span class="intranet-implementation-section-responsible__title">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TITLE') }}
							<button
								class="intranet-implementation-section-responsible__hint"
								type="button"
								:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TOOLTIP')"
							>
								<BIcon :name="Outline.QUESTION" :size="12" color="var(--ui-color-base-4)" />
							</button>
						</span>
						<button
							v-if="canChangeResponsible"
							class="intranet-implementation-section-responsible__action"
							type="button"
							:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-profile'"
							@click="openProfile(responsible)"
						>
							{{ responsible.name }}
						</button>
						<span v-else class="intranet-implementation-section-responsible__action">
							{{ responsible.name }}
						</span>
						<Text2Xs
							v-if="responsible.position"
							class="intranet-implementation-section-responsible__position"
							tag="div"
						>
							{{ responsible.position }}
						</Text2Xs>
					</span>
				</div>
				<button
					v-if="shouldShowImplementationSectionChat(responsible)"
					class="intranet-implementation-section-responsible__icon-button"
					type="button"
					:disabled="isOpeningChat"
					:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_CHAT')"
					:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-chat'"
					@click="openChat"
				>
					<BIcon :name="Outline.CHATS" :size="24" color="var(--ui-color-base-3)" />
				</button>
				<div class="intranet-implementation-section-responsible__actions">
					<button
						v-if="canChangeResponsible"
						class="intranet-implementation-section-responsible__icon-button intranet-implementation-section-responsible__icon-button--more"
						type="button"
						:disabled="isSaving"
						:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_ACTIONS')"
						aria-haspopup="menu"
						:aria-expanded="isActionsMenuOpen"
						:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-actions-btn'"
						@click="openActionsMenu($event.currentTarget)"
					>
						<BIcon
							class="intranet-implementation-section-responsible__more-icon"
							:name="Outline.MORE_VERTICAL_M"
							:size="24"
							color="var(--ui-color-base-3)"
						/>
					</button>
				</div>
			</div>
			<button
				v-if="responsibleUsers.length === 0 && canChangeResponsible"
				class="intranet-implementation-section-responsible__selector"
				type="button"
				:disabled="isSaving"
				:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-selector'"
				@click="openSelector($refs.responsibleSelector)"
				ref="responsibleSelector"
			>
				<span class="intranet-implementation-section-responsible__avatar" aria-hidden="true">
					<BIcon :name="Outline.PERSON" :size="18" color="var(--ui-color-accent-main-primary)" />
				</span>
				<span class="intranet-implementation-section-responsible__copy">
					<span class="intranet-implementation-section-responsible__title">
						{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TITLE') }}
						<button
							class="intranet-implementation-section-responsible__hint"
							type="button"
							:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TOOLTIP')"
						>
							<BIcon :name="Outline.QUESTION" :size="12" color="var(--ui-color-base-4)" />
						</button>
					</span>
					<span class="intranet-implementation-section-responsible__action">
						{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_SELECT') }}
					</span>
				</span>
				</button>
			<div v-if="responsibleUsers.length === 0 && !canChangeResponsible" class="intranet-implementation-section-responsible__selector --read-only">
					<span class="intranet-implementation-section-responsible__avatar" aria-hidden="true">
						<BIcon :name="Outline.PERSON" :size="18" color="var(--ui-color-accent-main-primary)" />
					</span>
					<span class="intranet-implementation-section-responsible__copy">
						<span class="intranet-implementation-section-responsible__title">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TITLE') }}
							<button
								class="intranet-implementation-section-responsible__hint"
								type="button"
								:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_TOOLTIP')"
							>
								<BIcon :name="Outline.QUESTION" :size="12" color="var(--ui-color-base-4)" />
							</button>
						</span>
						<span class="intranet-implementation-section-responsible__action">
							{{ getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_EMPTY') }}
						</span>
				</span>
			</div>
			<button
				v-if="chatId > 0 && responsibleUsers.length === 0"
				class="intranet-implementation-section-responsible__icon-button"
				type="button"
				:disabled="isOpeningChat"
				:aria-label="getMessage('INTRANET_IMPLEMENTATION_SECTION_RESPONSIBLE_CHAT')"
				:data-testid="'razdel-vnedreniya-section-' + section.code + '-responsible-chat'"
				@click="openChat"
			>
				<BIcon :name="Outline.CHATS" :size="24" color="var(--ui-color-base-3)" />
			</button>
		</section>
	`,
};
