import { Type, type JsonObject } from 'main.core';
import { BuilderModel, type GetterTree, type ActionTree, type MutationTree } from 'ui.vue3.vuex';

import { BotCode, BotType, RawBotType } from 'im.v2.const';
import { formatFieldsWithConfig } from 'im.v2.model';

import { botFieldsConfig } from '../format/field-config';
import { convertObjectKeysToCamelCase } from '../../utils/format';

import type { ImModelBot } from 'im.v2.model';

type BotsState = {
	loadedCodeIds: Set<string>,
	collection: {[dialogId: string]: ImModelBot},
};

type BotPayload = {
	userId: string | number,
	botData: ImModelBot,
	hasLoadedCode?: boolean,
};

export class BotsModel extends BuilderModel
{
	getState(): BotsState
	{
		return {
			collection: {},
			loadedCodeIds: new Set(),
		};
	}

	getElementState(): ImModelBot
	{
		return {
			code: '',
			type: BotType.bot,
			isHidden: false,
			isSupportOpenline: false,
			isHuman: false,
			backgroundId: '',
			reactionsEnabled: false,
		};
	}

	getGetters(): GetterTree
	{
		return {
			/** @function users/bots/hasLoadedCode */
			hasLoadedCode: (state: BotsState) => (userId: string | number): boolean => {
				return state.loadedCodeIds.has(String(userId));
			},
			/** @function users/bots/getByUserId */
			getByUserId: (state: BotsState) => (userId: string | number): ?ImModelBot => {
				return state.collection[userId];
			},
			/** @function users/bots/isNetwork */
			isNetwork: (state: BotsState) => (userId: string | number): boolean => {
				return state.collection[userId]?.type === BotType.network;
			},
			/** @function users/bots/isSupport */
			isSupport: (state: BotsState) => (userId: string | number): boolean => {
				return state.collection[userId]?.type === BotType.support24;
			},
			/** @function users/bots/isAiAssistant */
			isAiAssistant: (state: BotsState) => (userId: string | number): boolean => {
				return state.collection[userId]?.code === BotCode.aiAssistant;
			},
			/** @function users/bots/getCopilotBotDialogId */
			getCopilotBotDialogId: (state: BotsState): ?string => {
				for (const [userId, bot] of Object.entries(state.collection))
				{
					if (bot.code === BotCode.copilot)
					{
						return userId;
					}
				}

				return null;
			},
			/** @function users/bots/isCopilot */
			isCopilot: (state: BotsState, getters) => (userId: number | string): boolean => {
				const copilotUserId = Number(getters.getCopilotBotDialogId);

				return copilotUserId === Number.parseInt(userId, 10);
			},
			/** @function users/bots/getBackgroundId */
			getBackgroundId: (state: BotsState) => (dialogId: number | string): string => {
				if (!state.collection[dialogId])
				{
					return '';
				}

				return state.collection[dialogId].backgroundId;
			},
		};
	}

	getActions(): ActionTree
	{
		return {
			/** @function users/bots/set */
			set: (store, payload: BotPayload) => {
				const { userId, botData } = payload;
				if (!botData)
				{
					return;
				}
				const fields = this.formatFields(botData);
				store.commit('set', {
					userId,
					botData: { ...this.getElementState(), ...fields },
					hasLoadedCode: Type.isString(fields.code),
				});
			},
		};
	}

	getMutations(): MutationTree
	{
		return {
			set: (state: BotsState, payload: BotPayload) => {
				const { userId, botData, hasLoadedCode } = payload;
				// eslint-disable-next-line no-param-reassign
				state.collection[userId] = botData;
				if (hasLoadedCode)
				{
					state.loadedCodeIds.add(String(userId));
				}
				else
				{
					state.loadedCodeIds.delete(String(userId));
				}
			},
		};
	}

	formatFields(fields: JsonObject): ImModelBot
	{
		const result: ImModelBot = convertObjectKeysToCamelCase(fields);
		if (result.type === RawBotType.human)
		{
			result.type = BotType.bot;
			result.isHuman = true;
		}

		const TYPES_MAPPED_TO_DEFAULT_BOT = [RawBotType.openline, RawBotType.supervisor, RawBotType.personal];
		if (TYPES_MAPPED_TO_DEFAULT_BOT.includes(result.type))
		{
			result.type = BotType.bot;
		}

		return formatFieldsWithConfig(result, botFieldsConfig);
	}
}
