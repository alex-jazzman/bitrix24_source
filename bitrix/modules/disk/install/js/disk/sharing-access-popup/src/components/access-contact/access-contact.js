import { Loc, Runtime, Text } from 'main.core';
import { Popup } from 'ui.vue3.components.popup';

import { getAccessContact } from '../../api';

const STATUS_IDLE = 'idle';
const STATUS_LOADING = 'loading';
const STATUS_EMPTY = 'empty';
const STATUS_ERROR = 'error';

// @vue/component
export const AccessContact = {
	name: 'AccessContact',
	components: { Popup },
	props: {
		objectId: { type: [Number, String], required: true },
		uniqueCode: { type: String, default: null },
		initialContact: { type: Object, default: null },
		openChatInNewTab: { type: Boolean, default: false },
	},
	data()
	{
		return {
			isOpen: false,
			contact: this.initialContact,
			status: STATUS_IDLE,
			requestPromise: null,
			profilePromise: null,
			popupId: `disk-sharing-access-contact-${Text.getRandom(8)}`,
			actionId: `disk-sharing-access-contact-action-${Text.getRandom(8)}`,
		};
	},
	computed: {
		popupOptions()
		{
			return {
				id: this.popupId,
				bindElement: this.$refs.profileAnchor,
				width: 284,
				padding: 14,
				angle: true,
				autoHide: true,
				closeByEsc: true,
				targetContainer: document.body,
				className: 'disk-sharing-access-contact-popup',
			};
		},
	},
	watch: {
		initialContact(contact)
		{
			if (contact)
			{
				this.contact = contact;
				this.status = STATUS_IDLE;
			}
		},
	},
	methods: {
		// the phrases are read on render: a template string would freeze them at the import of the module
		loc(code)
		{
			return Loc.getMessage(code);
		},
		onOpen()
		{
			if (this.contact)
			{
				void this.showContactProfile();

				return;
			}

			this.isOpen = true;
			if (this.status === STATUS_IDLE)
			{
				void this.loadContact();
			}
		},
		onClose()
		{
			if (!this.isOpen)
			{
				// the window is taken away by the component itself for the mini profile, which owns the focus then
				return;
			}

			this.isOpen = false;
			this.returnFocus();
		},
		returnFocus()
		{
			const action = this.$refs.action;
			const activeElement = document.activeElement;
			const isFocusLost = !activeElement || activeElement === document.body || !activeElement.isConnected;
			const isFocusInside = Boolean(document.getElementById(this.popupId)?.contains(activeElement));

			// a click outside has already put the focus where the user wanted it
			if (action && (isFocusLost || isFocusInside))
			{
				action.focus();
			}
		},
		loadContact()
		{
			if (this.requestPromise !== null)
			{
				return this.requestPromise;
			}

			this.status = STATUS_LOADING;
			this.requestPromise = getAccessContact({
				objectId: this.objectId,
				uniqueCode: this.uniqueCode,
			})
				.then(async (contact) => {
					this.contact = contact;
					this.status = contact ? STATUS_IDLE : STATUS_EMPTY;

					if (contact && this.isOpen)
					{
						await this.showContactProfile();
					}
				})
				.catch(() => {
					this.status = STATUS_ERROR;
				})
				.finally(() => {
					this.requestPromise = null;
				})
			;

			return this.requestPromise;
		},
		onRetry()
		{
			if (this.contact)
			{
				void this.showContactProfile();

				return;
			}

			void this.loadContact();
		},
		showContactProfile()
		{
			if (!this.contact?.id || this.profilePromise !== null)
			{
				return this.profilePromise;
			}

			const userId = Number(this.contact.id);
			if (this.isOpen)
			{
				this.status = STATUS_LOADING;
			}

			this.profilePromise = Runtime.loadExtension('intranet.user.mini-profile')
				.then(async ({ UserMiniProfileManager }) => {
					if (!UserMiniProfileManager)
					{
						throw new Error('UserMiniProfileManager is not available');
					}

					this.isOpen = false;
					await this.$nextTick();

					UserMiniProfileManager.create({
						id: `disk-sharing-access-contact-${userId}`,
						userId,
						bindElement: this.$refs.profileAnchor,
						direction: 'viewport',
						openChatInNewTab: this.openChatInNewTab,
					}).show();
				})
				.catch(() => {
					this.status = STATUS_ERROR;
					this.isOpen = true;
				})
				.finally(() => {
					this.profilePromise = null;
				})
			;

			return this.profilePromise;
		},
	},
	template: `
		<span
			ref="profileAnchor"
			data-testid="disk-sharing-access-contact-profile-anchor"
		>
			<button
				ref="action"
				:id="actionId"
				type="button"
				class="access-private-block__contact-action"
				data-testid="disk-sharing-access-contact-action"
				aria-haspopup="dialog"
				:aria-expanded="isOpen"
				@click.stop="onOpen"
			>
				{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_ACTION') }}
			</button>
		</span>
		<Popup
			v-if="isOpen"
			:options="popupOptions"
			@close="onClose"
		>
			<div
				class="disk-sharing-access-contact"
				data-testid="disk-sharing-access-contact-content"
				role="dialog"
				:aria-labelledby="actionId"
			>
				<div
					v-if="status === '${STATUS_LOADING}'"
					class="disk-sharing-access-contact__status"
					data-testid="disk-sharing-access-contact-loading"
					role="status"
					aria-live="polite"
					aria-busy="true"
				>
					<span>{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_SEARCHING') }}</span>
					<span class="disk-sharing-access-contact__dots" aria-hidden="true">
						<span v-for="dot in 3" :key="dot" data-testid="disk-sharing-access-contact-dot">.</span>
					</span>
				</div>
				<div
					v-else-if="status === '${STATUS_EMPTY}'"
					class="disk-sharing-access-contact__status"
					data-testid="disk-sharing-access-contact-empty"
					role="status"
				>
					{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_NOT_FOUND') }}
				</div>
				<div
					v-else-if="status === '${STATUS_ERROR}'"
					class="disk-sharing-access-contact__status"
					data-testid="disk-sharing-access-contact-error"
					role="status"
				>
					<span>{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_ERROR') }}</span>
					<button
						type="button"
						class="disk-sharing-access-contact__retry"
						data-testid="disk-sharing-access-contact-retry"
						@click="onRetry"
					>
						{{ loc('DISK_SHARING_ACCESS_POPUP_ACCESS_CONTACT_RETRY') }}
					</button>
				</div>
			</div>
		</Popup>
	`,
};
