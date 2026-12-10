import { Dom, Event, Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter, type BaseEvent } from 'main.core.events';
import { Mapper, MEMBER_REMOVE_REQUESTED_EVENT } from 'humanresources.hcmlink.data-mapper';
import { type Api, type LoadedMember, type SetupMember } from 'sign.v2.api';
import { type HrmLinkOptions, type MemberRemoveRequest } from './type';

import './style.css';
import { Dialog } from 'ui.entity-selector';
import { EntityTypes } from '../../document-send/src/item';

const maxPreviewUserAvatarCount = 6;
const defaultAvatarLink = '/bitrix/js/socialnetwork/entity-selector/src/images/default-user.svg';

export class HcmLinkMapping extends EventEmitter
{
	#api: Api;

	#documentUid: string | null = null;
	#integrationId: number | null = null;
	#representativeId: number | null = null;
	#employeeIds: Array<number> = [];
	#participantsIds: Array<number> = [];
	// null means the flag is unknown, and an empty array means it is known and nobody has the data
	// filled: the window renders the two differently, so the states must not be merged here.
	#filledLegalDataUserIds: Array<number> | null = null;
	#memberRemoveHandler: ((event: BaseEvent) => void) | null = null;
	// The tail of the removals already asked for. It is always a fulfilled promise, never a rejected
	// one, so a removal that failed does not hold back the ones behind it.
	#memberRemoveQueue: Promise<void> = Promise.resolve();

	#container: HTMLElement | null = null;
	#usersPreviewContainer: HTMLElement | null = null;

	#enabled: boolean = false;

	constructor(options: HrmLinkOptions)
	{
		super();
		this.#api = options.api;

		this.setEventNamespace('BX.Sign.V2.B2e.HcmLinkMapping');

		this.#container = this.render();
	}

	render(): HTMLElement
	{
		if (this.#container)
		{
			return this.#container;
		}

		const { root, syncButton } = Tag.render`
			<div class="sign-b2e-hcm-link-party-checker-container --orange">
				<div class="sign-b2e-hcm-link-party-checker-wrapper">
					<div class="sign-b2e-hcm-link-party-checker-wrapper-part --left">
						<div class="sign-b2e-hcm-link-party-checker-title">
							${Loc.getMessage('SIGN_V2_B2E_HCM_LINK_MAPPING_TITLE')}
						</div>
						<div class="sign-b2e-hcm-link-party-checker-description">
							${Loc.getMessage('SIGN_V2_B2E_HCM_LINK_MAPPING_TEXT')}
						</div>
					</div>
					<div class="sign-b2e-hcm-link-party-checker-wrapper-part --right">
						${this.#getUsersPreviewContainer()}
						<div class="sign-b2e-hcm-link-party-checker__action-button" ref="syncButton">
							${Loc.getMessage('SIGN_V2_B2E_HCM_LINK_MAPPING_SYNC_BUTTON')}
						</div>
					</div>
				</div>
			</div>
		`;

		Event.bind(syncButton, 'click', (): void => this.#openMapper());

		this.#container = root;
		this.hide();

		return this.#container;
	}

	setEnabled(value: boolean): void
	{
		this.#enabled = value;
	}

	setDocumentUid(uid: string): void
	{
		this.#documentUid = uid;
	}

	async check(): Promise<boolean>
	{
		if (!Type.isStringFilled(this.#documentUid))
		{
			return true;
		}

		const {
			integrationId,
			userIds,
			allUserIds,
			representativeId,
			filledLegalDataUserIds,
		} = await this.#api.checkNotMappedMembersHrIntegration(this.#documentUid);

		this.#participantsIds = allUserIds;
		this.#employeeIds = userIds;
		this.#integrationId = integrationId;
		this.#representativeId = representativeId ?? null;
		this.#filledLegalDataUserIds = Type.isArray(filledLegalDataUserIds) ? filledLegalDataUserIds : null;

		if (this.#employeeIds.length > 0)
		{
			await this.#updateUsersPreview();
		}

		return !Type.isArrayFilled(this.#employeeIds);
	}

	#openMapper(): void
	{
		this.#subscribeToMemberRemoveRequest();

		const options = {
			companyId: this.#integrationId,
			userIds: new Set(this.#participantsIds),
			mode: Mapper.MODE_DIRECT,
			documentUid: this.#documentUid,
			removeFromSigningLabel: Loc.getMessage('SIGN_HCM_LINK_MAPPING_REMOVE_FROM_SIGNING'),
		};

		// An empty set marks every excluded member as having no data filled, and the absence of the
		// parameter marks nobody. So the key is left out entirely while the flag is unknown, and an
		// empty set is sent only as the counted answer "nobody has it filled".
		if (this.#filledLegalDataUserIds !== null)
		{
			options.filledLegalDataUserIds = this.#filledLegalDataUserIds;
		}

		Mapper.openSlider(options, {
			onCloseHandler: (): void => {
				this.#unsubscribeFromMemberRemoveRequest();
				this.emit('update');
			},
		});
	}

	/**
	 * The window of the preparation only asks to remove a member of the document: it knows nothing
	 * about the documents of sign, so the removal is done on this side. The subscription lives exactly
	 * as long as the window it was opened for, so a second opening does not double the handler.
	 */
	#subscribeToMemberRemoveRequest(): void
	{
		if (this.#memberRemoveHandler)
		{
			return;
		}

		this.#memberRemoveHandler = (event: BaseEvent): void => {
			const request = event.getData();

			// The removal reads the composition of the document and writes it back without the member,
			// so two of them started at once would both read the composition still holding both members
			// and the later write would return the one the earlier write had removed. The removals are
			// therefore queued: the next one does not begin reading until the previous one has written.
			this.#memberRemoveQueue = this.#memberRemoveQueue
				.then((): Promise<void> => this.#removeMemberFromSigning(request))
				// A failed request is reported to the user by the api layer itself, so the rejection is
				// only kept from escaping as an unhandled one - and from wedging the queue behind it.
				.catch((): void => {})
			;
		};

		EventEmitter.subscribe(MEMBER_REMOVE_REQUESTED_EVENT, this.#memberRemoveHandler);
	}

	#unsubscribeFromMemberRemoveRequest(): void
	{
		if (!this.#memberRemoveHandler)
		{
			return;
		}

		EventEmitter.unsubscribe(MEMBER_REMOVE_REQUESTED_EVENT, this.#memberRemoveHandler);
		this.#memberRemoveHandler = null;
	}

	/**
	 * The composition of the members is rewritten the way the wizard rewrites it. A direct removal of a
	 * member checks no status of the document and is unsafe on a document still being prepared.
	 *
	 * The action belongs to this document alone: the status of the matching of the member stays as it
	 * is and no exclusion is created.
	 */
	async #removeMemberFromSigning(request: MemberRemoveRequest): Promise<void>
	{
		if (!this.#isOwnMemberRemoveRequest(request))
		{
			return;
		}

		const userId = Number(request.userId);
		const loadedMembers = await this.#api.loadMembers(this.#documentUid);
		const keptMembers = loadedMembers
			.filter((member: LoadedMember): boolean => {
				return member.entityType !== EntityTypes.User || Number(member.entityId) !== userId;
			})
			.map((member: LoadedMember): SetupMember => ({
				entityType: member.entityType,
				entityId: member.entityId,
				party: member.party,
				role: member.role,
				signingMethod: member.signingMethod,
			}))
		;

		if (keptMembers.length === loadedMembers.length)
		{
			return;
		}

		// The composition sent is the one just loaded without the member, so it must not be filtered
		// once more: whom to keep among the signers who refused was settled when the wizard wrote it.
		await this.#api.setupB2eParties(this.#documentUid, this.#representativeId, keptMembers, false);

		// The wizard keeps a composition of its own and rewrites the document out of it on every pass
		// of the step of the employees, so it has to learn about the removal as well.
		this.emit('memberRemovedFromSigning', { userId });
		this.emit('update');
	}

	#isOwnMemberRemoveRequest(request: MemberRemoveRequest): boolean
	{
		const userId = Number(request?.userId);

		return Type.isStringFilled(this.#documentUid)
			&& request?.documentUid === this.#documentUid
			&& Number(request?.companyId) === Number(this.#integrationId)
			&& Number.isInteger(userId)
			&& userId > 0
			&& Number.isInteger(this.#representativeId)
			&& this.#representativeId > 0
		;
	}

	hide(): void
	{
		Dom.hide(this.#container);
	}

	show(): void
	{
		Dom.show(this.#container);
	}

	#loadUsersAvatarMap(userIds: Array<number>): Promise<Map<number, string>>
	{
		return new Promise((resolve) => {
			const dialog = new Dialog({
				entities: [
					{ id: EntityTypes.User }
				],
				events: {
					'onLoad': (event) => {
						const users = dialog.getSelectedItems();
						const avatarByUserMap = new Map();

						users.forEach((item) => {
							avatarByUserMap.set(Number(item.id), item.avatar);
						})

						resolve(avatarByUserMap);
					},
				},
				preselectedItems: userIds.map((userId: number): [string, number] => ['user', userId])
			});

			dialog.load();
		});
	}

	async #updateUsersPreview(): void
	{
		const usersCount = this.#employeeIds.length;
		const userIds = this.#employeeIds.slice(0, maxPreviewUserAvatarCount);
		const usersAvatarMap =  await this.#loadUsersAvatarMap(userIds);

		Dom.clean(this.#getUsersPreviewContainer());

		const userAvatarContainer = Tag.render`
			<div class="sign-b2e-hcm-link-party-checker-users-avatar-container"></div>
		`;

		userIds.forEach((userId: number): void => {
			const avatarLink = usersAvatarMap.get(userId) ?? defaultAvatarLink;

			const previewElement = Tag.render`
				<div class="sign-b2e-hcm-link-party-checker-user-preview --orange">
					<img src="${avatarLink}">
				</div>
			`;

			Dom.append(previewElement, userAvatarContainer);
		});

		Dom.append(userAvatarContainer, this.#getUsersPreviewContainer());

		const additionalUserCount = usersCount - maxPreviewUserAvatarCount;
		if (additionalUserCount > 0)
		{
			const counterElement = Tag.render`
				<div class="sign-b2e-hcm-link-party-checker-users-preview-counter">
					${Loc.getMessage('SIGN_V2_B2E_HCM_LINK_EMPLOYEE_USERS_COUNT_PLUS', { '#COUNT#' : additionalUserCount })}
				</div>
			`;
			Dom.append(counterElement, this.#getUsersPreviewContainer());
		}
	}

	#getUsersPreviewContainer(): HTMLElement
	{
		if (!this.#usersPreviewContainer)
		{
			this.#usersPreviewContainer = Tag.render`
				<div class="sign-b2e-hcm-link-party-checker-users-preview-container"></div>
			`;
		}

		return this.#usersPreviewContainer;
	}
}
