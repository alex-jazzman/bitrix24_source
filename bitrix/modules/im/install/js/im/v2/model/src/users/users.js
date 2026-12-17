import { Type, Loc, type JsonObject } from 'main.core';
import { BuilderModel, type ActionTree, type GetterTree, type MutationTree } from 'ui.vue3.vuex';

import { Core } from 'im.v2.application.core';
import { Utils } from 'im.v2.lib.utils';
import { UserStatusManager } from 'im.v2.lib.user-status';
import { Color, UserType } from 'im.v2.const';
import { formatFieldsWithConfig, type ImModelBot } from 'im.v2.model';

import { BotsModel } from './nested-modules/bots';
import { userFieldsConfig } from './format/field-config';

import { type User as ImModelUser } from '../type/user';

type UserWrite = {
	id?: number | string,
	fields: JsonObject,
	typeProvided?: boolean,
	hasLoadedType?: boolean,
	hasBotData?: boolean,
};

type UsersState = {
	loadedTypeIds: Set<string>,
	bots: {
		collection: {[userId: string]: ImModelBot},
		loadedCodeIds: Set<string>,
	},
	collection: {[userId: string]: ImModelUser},
	absentList: string[],
	absentCheckInterval: number,
	isCurrentUserAdmin: boolean,
};

const UserPositionByType = {
	[UserType.bot]: Loc.getMessage('IM_MODEL_USERS_CHAT_BOT'),
	[UserType.collaber]: Loc.getMessage('IM_MODEL_USERS_COLLABER'),
	[UserType.guest]: Loc.getMessage('IM_MODEL_USERS_COLLABER'),
	default: Loc.getMessage('IM_MODEL_USERS_DEFAULT_NAME'),
};

export class UsersModel extends BuilderModel
{
	getName(): string
	{
		return 'users';
	}

	getNestedModules(): { [moduleName: string]: BuilderModel }
	{
		return {
			bots: BotsModel,
		};
	}

	getState(): UsersState
	{
		return {
			collection: {},
			loadedTypeIds: new Set(),
			absentList: [],
			absentCheckInterval: null,
			isCurrentUserAdmin: false,
		};
	}

	getElementState(params = {}): ImModelUser
	{
		const { id = 0 } = params;

		return {
			id,
			active: true,
			name: '',
			firstName: '',
			lastName: '',
			avatar: '',
			color: Color.base,
			workPosition: '',
			gender: 'M',
			type: UserType.user,
			extranet: false,
			network: false,
			connector: false,
			externalAuthId: 'default',
			// only the full server format brings these verdicts of the server,
			// so their default means 'the server did not confirm'
			internalAccount: false,
			intranetUser: false,
			status: '',
			idle: false,
			lastActivityDate: false,
			mobileLastDate: false,
			birthday: false,
			isBirthday: false,
			absent: false,
			isAbsent: false,
			departments: [],
			phones: {
				workPhone: '',
				personalMobile: '',
				personalPhone: '',
				innerPhone: '',
			},
			email: '',
			website: '',
		};
	}

	// eslint-disable-next-line max-lines-per-function
	getGetters(): GetterTree
	{
		return {
			/** @function users/hasLoadedType */
			hasLoadedType: (state: UsersState) => (userId: number | string): boolean => {
				return state.loadedTypeIds.has(String(userId));
			},
			/** @function users/get */
			get: (state: UsersState) => (userId, getTemporary = false) => {
				const user = state.collection[userId];

				if (!getTemporary && !user)
				{
					return null;
				}

				if (getTemporary && !user)
				{
					return this.getElementState({ id: userId });
				}

				return user;
			},
			/** @function users/getBlank */
			getBlank: () => (params) => {
				return this.getElementState(params);
			},
			/** @function users/getList */
			getList: (state: UsersState) => (userList) => {
				const result = [];

				if (!Array.isArray(userList))
				{
					return null;
				}

				userList.forEach((id) => {
					if (state.collection[id])
					{
						result.push(state.collection[id]);
					}
					else
					{
						result.push(this.getElementState({ id }));
					}
				});

				return result;
			},
			/** @function users/getCollection */
			getCollection: (state: UsersState): ImModelUser[] => {
				return Object.values(state.collection);
			},
			/** @function users/hasBirthday */
			hasBirthday: (state: UsersState) => (rawUserId) => {
				const userId = Number.parseInt(rawUserId, 10);

				const user = state.collection[userId];
				if (userId <= 0 || !user)
				{
					return false;
				}

				return user.isBirthday;
			},
			/** @function users/hasVacation */
			hasVacation: (state: UsersState) => (rawUserId) => {
				const userId = Number.parseInt(rawUserId, 10);

				const user = state.collection[userId];
				if (userId <= 0 || !user)
				{
					return false;
				}

				return user.isAbsent;
			},
			/** @function users/getLastOnline */
			getLastOnline: (state: UsersState) => (rawUserId) => {
				const userId = Number.parseInt(rawUserId, 10);

				const user = state.collection[userId];
				if (userId <= 0 || !user)
				{
					return '';
				}

				return Utils.user.getLastDateText(user);
			},
			/** @function users/getPosition */
			getPosition: (state: UsersState) => (rawUserId) => {
				const userId = Number.parseInt(rawUserId, 10);
				const user: ImModelUser = state.collection[userId];
				const isSupportBot = Core.getStore().getters['users/bots/isSupport'](userId);

				if (userId <= 0 || !user || isSupportBot)
				{
					return '';
				}

				if (user.workPosition)
				{
					return user.workPosition;
				}

				return UserPositionByType[user.type] ?? UserPositionByType.default;
			},
			/** @function users/isCurrentUserAdmin */
			isCurrentUserAdmin: (state: UsersState) => {
				return state.isCurrentUserAdmin;
			},
			/** @function users/isGuest */
			isGuest: (state: UsersState) => (userId: number) => {
				return state.collection[userId]?.type === UserType.guest;
			},
			/** @function users/isBot */
			isBot: (state: UsersState) => (userId: number) => {
				return state.collection[userId]?.type === UserType.bot;
			},
			/** @function users/isExtranet */
			isExtranet: (state: UsersState) => (userId: number) => {
				return state.collection[userId]?.type === UserType.extranet;
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			/** @function users/set */
			set: (store, rawPayload) => {
				let payload = rawPayload;
				if (!Array.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				payload.forEach((rawUser) => {
					const prepared = this.#prepareUser(rawUser);
					const user = prepared.fields;
					const existingUser = store.state.collection[user.id];
					if (existingUser)
					{
						store.commit('update', {
							...prepared,
							id: user.id,
							fields: user,
						});
					}
					else
					{
						store.commit('add', {
							...prepared,
							id: user.id,
							fields: { ...this.getElementState(), ...user },
						});
					}
				});
			},
			/** @function users/add */
			add: (store, rawPayload) => {
				let payload = rawPayload;
				if (!Array.isArray(payload) && Type.isPlainObject(payload))
				{
					payload = [payload];
				}

				payload.forEach((rawUser) => {
					const id = formatFieldsWithConfig(rawUser, userFieldsConfig).id;
					if (store.state.collection[id])
					{
						return;
					}

					const prepared = this.#prepareUser(rawUser);
					const user = prepared.fields;
					const existingUser = store.state.collection[user.id];
					if (!existingUser)
					{
						store.commit('add', {
							...prepared,
							id: user.id,
							fields: { ...this.getElementState(), ...user },
						});
					}
				});
			},
			/** @function users/update */
			update: (store, rawPayload) => {
				const payload = rawPayload;
				payload.id = Number.parseInt(payload.id, 10);

				const user = store.state.collection[payload.id];
				if (!user)
				{
					return;
				}

				const fields = { ...payload.fields, id: payload.id };

				store.commit('update', {
					...this.#prepareUser(fields),
					id: payload.id,
				});
			},
			/** @function users/delete */
			delete: (store, payload) => {
				store.commit('delete', { id: payload.id });
			},
			/** @function users/setStatus */
			setStatus: (store, payload: {status: string}) => {
				store.commit('update', {
					id: Core.getUserId(),
					fields: this.formatFields(payload),
				});
			},
			/** @function users/setCurrentUserAdminStatus */
			setCurrentUserAdminStatus: (store, isAdmin: boolean) => {
				store.commit('setCurrentUserAdminStatus', isAdmin);
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			add: (state: UsersState, payload: UserWrite) => {
				this.#applyAuthorEvidence(state, payload);
				// eslint-disable-next-line no-param-reassign
				state.collection[payload.id] = payload.fields;

				UserStatusManager.getInstance().onUserUpdate(payload.fields);
			},
			update: (state: UsersState, payload: UserWrite) => {
				this.#applyAuthorEvidence(state, payload);
				// eslint-disable-next-line no-param-reassign
				state.collection[payload.id] = { ...state.collection[payload.id], ...payload.fields };

				UserStatusManager.getInstance().onUserUpdate(payload.fields);
			},
			delete: (state: UsersState, payload) => {
				state.loadedTypeIds.delete(String(payload.id));
				state.bots.loadedCodeIds.delete(String(payload.id));
				const { collection } = state.bots;
				delete collection[payload.id];
				// eslint-disable-next-line no-param-reassign
				delete state.collection[payload.id];
			},
			setCurrentUserAdminStatus: (state: UsersState, isAdmin: boolean) => {
				// eslint-disable-next-line no-param-reassign
				state.isCurrentUserAdmin = isAdmin;
			},
		};
	}

	#prepareUser(rawFields: JsonObject): UserWrite
	{
		const fields = this.formatFields(rawFields);
		const typeProvided = !Type.isUndefined(rawFields.type) || !Type.isUndefined(rawFields.TYPE);

		return {
			fields,
			typeProvided,
			hasLoadedType: Object.values(UserType).includes(fields.type),
			hasBotData: fields.type === UserType.bot
				&& Boolean(rawFields.botData || rawFields.bot_data),
		};
	}

	#applyAuthorEvidence(state: UsersState, payload: UserWrite): void
	{
		if (!payload.typeProvided)
		{
			return;
		}

		const key = String(payload.id);
		if (payload.hasLoadedType)
		{
			state.loadedTypeIds.add(key);
		}
		else
		{
			state.loadedTypeIds.delete(key);
		}

		const changedType = state.collection[payload.id]?.type !== payload.fields.type;
		if (!payload.hasLoadedType || payload.fields.type !== UserType.bot || (changedType && !payload.hasBotData))
		{
			state.bots.loadedCodeIds.delete(key);
			const { collection } = state.bots;
			delete collection[payload.id];
		}
	}

	formatFields(fields: JsonObject): JsonObject
	{
		const preparedFields: ImModelUser = formatFieldsWithConfig(fields, userFieldsConfig);
		const isBot = preparedFields.type === UserType.bot;
		if (isBot)
		{
			Core.getStore().dispatch('users/bots/set', {
				userId: preparedFields.id,
				botData: fields.botData || fields.bot_data,
			});
		}

		return preparedFields;
	}

	addToAbsentList(id)
	{
		const state = this.store.state.users;
		if (!state.absentList.includes(id))
		{
			state.absentList.push(id);
		}
	}

	startAbsentCheckInterval()
	{
		const state = this.store.state.users;
		if (state.absentCheckInterval)
		{
			return;
		}

		const TIME_TO_NEXT_DAY = 1000 * 60 * 60 * 24;
		state.absentCheckInterval = setTimeout(() => {
			setInterval(() => {
				state.absentList.forEach((userId) => {
					const user = state.collection[userId];
					if (!user)
					{
						return;
					}
					const currentTime = Date.now();
					const absentEnd = new Date(user.absent).getTime();

					if (absentEnd <= currentTime)
					{
						state.absentList = state.absentList.filter((element) => {
							return element !== userId;
						});
						user.isAbsent = false;
					}
				});
			}, TIME_TO_NEXT_DAY);
		}, Utils.date.getTimeToNextMidnight());
	}
}
