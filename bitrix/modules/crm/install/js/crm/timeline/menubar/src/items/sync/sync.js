import { DatetimeConverter } from 'crm.timeline.tools';
import { ajax, Dom, Event, Loc, Runtime, Tag, Text, Type } from 'main.core';
import { Button } from 'ui.buttons';
import { UI } from 'ui.notification';

import Item from '../../item';
import './sync.css';

const CREATE_ACTION = 'crm.activity.sync.create';
const MESSENGER_EXTENSION = 'im.public.iframe';
const NOTIFY_AUTO_HIDE_DELAY = 5000;
// The length of the title of an im chat, which the subject of the activity follows.
const TITLE_MAX_LENGTH = 255;

type ErrorResponse = {
	errors?: Array<{ message: string }>,
};

type OpenSync = {
	activityId: number,
	dialogId: string,
	subject: string,
	createdAt: number,
	finishedCount: ?number,
};

/** @memberof BX.Crm.Timeline.MenuBar */
export default class Sync extends Item
{
	#button: ?Button = null;
	#cancelButton: ?Button = null;
	#titleField: ?HTMLInputElement = null;
	#card: ?HTMLElement = null;
	#footer: ?HTMLElement = null;
	#title: ?HTMLElement = null;
	#existsInfo: ?HTMLElement = null;
	#openSync: ?OpenSync = null;
	#isExistingView: boolean = false;
	#isCreating: boolean = false;

	createLayout(): HTMLElement
	{
		this.#openSync = this.#normalizeOpenSync(this.getSetting('openSync'));

		this.#button = new Button({
			text: Loc.getMessage('CRM_TIMELINE_SYNC_CREATE_BUTTON'),
			size: Button.Size.MEDIUM,
			useAirDesign: true,
			style: Button.AirStyle.FILLED,
			dataset: { testid: 'crm-timeline-menubar-sync-create' },
			onclick: () => this.create(),
		});
		this.#cancelButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_CANCEL_BTN'),
			size: Button.Size.MEDIUM,
			useAirDesign: true,
			style: Button.AirStyle.PLAIN,
			dataset: { testid: 'crm-timeline-menubar-sync-cancel' },
			onclick: () => this.#cancel(),
		});

		const fieldId = `crm-timeline-menubar-sync-title-${Text.getRandom(8)}`;
		this.#titleField = Tag.render`
			<input
				type="text"
				id="${fieldId}"
				class="ui-ctl-element"
				maxlength="${TITLE_MAX_LENGTH}"
				data-testid="crm-timeline-menubar-sync-title-field"
			>
		`;
		this.#resetTitle();
		Event.bind(this.#titleField, 'input', () => this.#syncCreateButton());

		this.#title = Tag.render`
			<div class="crm-timeline-menubar-sync__title" data-testid="crm-timeline-menubar-sync-title"></div>
		`;
		this.#existsInfo = Tag.render`
			<div
				class="crm-timeline-menubar-sync__exists-info"
				data-testid="crm-timeline-menubar-sync-exists-info"
			></div>
		`;

		const description = Tag.render`
			<div
				class="crm-timeline-menubar-sync__description"
				data-testid="crm-timeline-menubar-sync-description"
			></div>
		`;
		description.textContent = Loc.getMessage(
			this.#isLead() ? 'CRM_TIMELINE_SYNC_PANEL_DESCRIPTION_LEAD' : 'CRM_TIMELINE_SYNC_PANEL_DESCRIPTION_DEAL',
			{ '#TITLE#': this.getSetting('entityTitle', '') },
		);

		this.#card = Tag.render`
			<div class="crm-timeline-menubar-sync__card">
				<div class="crm-timeline-menubar-sync__illustration"></div>
				<div class="crm-timeline-menubar-sync__header">
					${this.#title}
					${description}
					${this.#existsInfo}
				</div>
				<div class="crm-timeline-menubar-sync__form">
					<div class="ui-ctl-container ui-ctl-w100">
						<div class="ui-ctl-top">
							<label class="ui-ctl-title" for="${fieldId}">
								${Loc.getMessage('CRM_TIMELINE_SYNC_FIELD_TITLE')}
							</label>
						</div>
						<div class="ui-ctl ui-ctl-textbox ui-ctl-w100">
							${this.#titleField}
						</div>
					</div>
				</div>
			</div>
		`;
		this.#footer = Tag.render`
			<div class="crm-entity-stream-content-new-comment-btn-container crm-timeline-menubar-sync__footer">
				<div class="crm-timeline-menubar-sync__buttons crm-timeline-menubar-sync__form-buttons">
					${this.#button.render()}
					${this.#cancelButton.render()}
				</div>
				<div class="crm-timeline-menubar-sync__exists">
					${this.#createExistsButtons()}
				</div>
			</div>
		`;
		this.#showView(this.#openSync !== null);

		return Tag.render`
			<div class="crm-entity-stream-content-new-detail crm-timeline-menubar-sync --hidden">
				${this.#card}
				${this.#footer}
			</div>
		`;
	}

	onHide(): void
	{
		if (!this.#isCreating)
		{
			this.#showView(this.#openSync !== null);
		}
	}

	#createExistsButtons(): HTMLElement
	{
		const openChatButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_SYNC_OPEN_CHAT_BUTTON'),
			size: Button.Size.MEDIUM,
			useAirDesign: true,
			style: Button.AirStyle.FILLED,
			dataset: { testid: 'crm-timeline-menubar-sync-open-chat' },
			onclick: () => this.#openChat(),
		});
		const createAnotherButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_SYNC_CREATE_ANOTHER_BUTTON'),
			size: Button.Size.MEDIUM,
			useAirDesign: true,
			style: Button.AirStyle.OUTLINE,
			dataset: { testid: 'crm-timeline-menubar-sync-create-another' },
			onclick: () => this.#createAnother(),
		});
		const cancelButton = new Button({
			text: Loc.getMessage('CRM_TIMELINE_CANCEL_BTN'),
			size: Button.Size.MEDIUM,
			useAirDesign: true,
			style: Button.AirStyle.PLAIN,
			dataset: { testid: 'crm-timeline-menubar-sync-exists-cancel' },
			onclick: () => this.#cancel(),
		});

		return Tag.render`
			<div class="crm-timeline-menubar-sync__buttons">
				${openChatButton.render()}
				${createAnotherButton.render()}
				${cancelButton.render()}
			</div>
		`;
	}

	#showView(isExisting: boolean): void
	{
		if (!this.#card)
		{
			return;
		}

		this.#isExistingView = isExisting;
		Dom.toggleClass(this.#card, '--existing', isExisting);
		Dom.toggleClass(this.#footer, '--existing', isExisting);
		if (isExisting)
		{
			this.#title.textContent = Loc.getMessage(
				this.#isLead()
					? 'CRM_TIMELINE_SYNC_PANEL_EXISTS_TITLE_LEAD'
					: 'CRM_TIMELINE_SYNC_PANEL_EXISTS_TITLE_DEAL',
			);
			this.#existsInfo.textContent = this.#getExistsInfo(this.#openSync);
		}
		else
		{
			this.#title.textContent = Loc.getMessage(
				this.#isLead() ? 'CRM_TIMELINE_SYNC_PANEL_TITLE_LEAD' : 'CRM_TIMELINE_SYNC_PANEL_TITLE_DEAL',
			);
		}
	}

	#getExistsInfo(openSync: OpenSync): string
	{
		const date = DatetimeConverter.createFromServerTimestamp(openSync.createdAt)
			.toUserTime()
			.toDatetimeString({ delimiter: ', ' })
		;
		const parts = [
			Loc.getMessage('CRM_TIMELINE_SYNC_PANEL_EXISTS_INFO', {
				'#SUBJECT#': openSync.subject,
				'#DATE#': date,
			}),
		];
		if (openSync.finishedCount !== null)
		{
			parts.push(Loc.getMessage('CRM_TIMELINE_SYNC_PANEL_EXISTS_CALLS', { '#COUNT#': openSync.finishedCount }));
		}

		return parts.join(' ');
	}

	#normalizeOpenSync(openSync: ?Object): ?OpenSync
	{
		if (!Type.isPlainObject(openSync) || !Type.isStringFilled(openSync.dialogId))
		{
			return null;
		}

		return {
			activityId: Text.toInteger(openSync.activityId),
			dialogId: openSync.dialogId,
			subject: Type.isString(openSync.subject) ? openSync.subject : '',
			createdAt: Text.toInteger(openSync.createdAt),
			finishedCount: Type.isNil(openSync.finishedCount) ? null : Text.toInteger(openSync.finishedCount),
		};
	}

	#createAnother(): void
	{
		this.#showView(false);
		this.#titleField?.focus();
	}

	async #openChat(): Promise<void>
	{
		const dialogId = this.#openSync?.dialogId;
		if (!Type.isStringFilled(dialogId))
		{
			return;
		}

		try
		{
			const { Messenger } = await Runtime.loadExtension(MESSENGER_EXTENSION);
			await Messenger.openChat(dialogId);
		}
		catch (error)
		{
			console.error('crm.timeline.menubar: failed to open the sync chat', error);
		}
	}

	async create(): Promise<void>
	{
		const title = this.#getTitle();
		if (this.#isCreating || this.#isExistingView || title === '')
		{
			return;
		}

		this.#setCreating(true);

		let result = null;
		try
		{
			result = await ajax.runAction(CREATE_ACTION, {
				data: {
					ownerTypeId: this.getEntityTypeId(),
					ownerId: this.getEntityId(),
					title,
				},
			});
		}
		catch (response)
		{
			this.#setCreating(false);
			this.#notify(this.#getErrorMessage(response));

			return;
		}

		this.#setCreating(false);
		this.#resetTitle();
		this.#rememberCreated(result?.data);
		this.emitFinishEditEvent();
		this.deactivate();
	}

	#rememberCreated(created: ?Object): void
	{
		const openSync = this.#normalizeOpenSync({
			...created,
			createdAt: Math.floor(Date.now() / 1000),
			finishedCount: 0,
		});
		if (openSync)
		{
			this.#openSync = openSync;
		}
		this.#showView(this.#openSync !== null);
	}

	#cancel(): void
	{
		if (this.#isCreating)
		{
			return;
		}

		this.#resetTitle();
		this.emitFinishEditEvent();
		this.deactivate();
	}

	#isLead(): boolean
	{
		return this.getEntityTypeId() === BX.CrmEntityType.enumeration.lead;
	}

	#getTitle(): string
	{
		return this.#titleField?.value.trim() ?? '';
	}

	#resetTitle(): void
	{
		if (this.#titleField)
		{
			this.#titleField.value = this.getSetting('defaultTitle', '');
		}
		this.#syncCreateButton();
	}

	#syncCreateButton(): void
	{
		if (!this.#isCreating)
		{
			this.#button?.setDisabled(this.#getTitle() === '');
		}
	}

	#getErrorMessage(response: ErrorResponse): string
	{
		const message = response?.errors?.[0]?.message;

		return Type.isStringFilled(message) ? message : Loc.getMessage('CRM_TIMELINE_SYNC_CREATE_ERROR');
	}

	#setCreating(isCreating: boolean): void
	{
		this.#isCreating = isCreating;
		this.setLocked(isCreating);
		this.#button?.setWaiting(isCreating);
		this.#cancelButton?.setDisabled(isCreating);
		if (this.#titleField)
		{
			this.#titleField.disabled = isCreating;
		}
		this.#syncCreateButton();
	}

	#notify(content: string): void
	{
		UI.Notification.Center.notify({
			content: Text.encode(content),
			autoHideDelay: NOTIFY_AUTO_HIDE_DELAY,
		});
	}
}
