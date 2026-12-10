import { MessengerModel, PayloadData } from '../../base';
import { DialogId } from '../../../types/common';

export type ApplicationModelState = {
	dialog: {
		currentId: number,
		idList: Array<any>,
	},
	common: {
		host: string,
		status: {
			networkWaiting: boolean,
			connection: boolean,
			sync: boolean,
			running: boolean,
		},
		/** grows on every transition to online, never on the first status of the start */
		connectionGeneration: number,
		/** renewal of the threads watch by chatId, in memory only */
		watchRenewal: Record<number, ApplicationWatchRenewal>,
	},
	settings: {
		audioRate: AudioRate,
		recordMediaType: RecordMediaType,
		defaultReaction: string,
	},
}

export type AppStatusType =
	'networkWaiting' |
	'connection' |
	'sync' |
	'backgroundSync' |
	'running';

export type AudioRate = 1.0 | 1.5 | 2.0;

export type RecordMediaType = 'audio' | 'video';

export type ApplicationModelActions =
	'applicationModel/openDialogId'
	| 'applicationModel/closeDialogId'
	| 'applicationModel/setStatus'
	| 'applicationModel/setAudioRateSetting'
	| 'applicationModel/setRecordMediaType'
	| 'applicationModel/setDefaultReaction'
	| 'applicationModel/bumpConnectionGeneration'
	| 'applicationModel/setWatchRenewed'
	| 'applicationModel/setWatchRenewalFailed'

export type ApplicationModelMutation =
	'applicationModel/openDialogId'
	| 'applicationModel/closeDialogId'
	| 'applicationModel/setStatus'
	| 'applicationModel/setSettings'
	| 'applicationModel/bumpConnectionGeneration'
	| 'applicationModel/setWatchRenewal'

export type ApplicationWatchRenewal = {
	/** the moment of sending of the last successful renewal, 0 - none */
	lastWatchRenewedAt: number,
	lastWatchRenewalFailed: boolean,
};

export type ApplicationSetWatchRenewalActions = 'setWatchRenewed' | 'setWatchRenewalFailed';

export interface ApplicationSetWatchRenewalData extends PayloadData
{
	chatId: number;
	fields: Partial<ApplicationWatchRenewal>;
}

export type ApplicationBumpGenerationActions = 'bumpConnectionGeneration';

export interface ApplicationBumpGenerationData extends PayloadData
{}

export type ApplicationSetStatusActions = 'setStatus';

export interface ApplicationSetStatusData extends PayloadData
{
	status: {
		name: string,
		value: boolean,
	};
}

export type ApplicationSetSettingsActions = 'setSettings';

export interface ApplicationSetSettingsData extends PayloadData
{
	audioRate: AudioRate,
	recordMediaType: RecordMediaType,
	defaultReaction: string,
}

export type ApplicationOpenDialogIdActions = 'openDialogId';

export interface ApplicationOpenDialogIdData extends PayloadData
{
	dialogId: DialogId;
}

export type ApplicationCloseDialogIdActions = 'closeDialogId';

export interface ApplicationCloseDialogIdData extends PayloadData
{
	dialogId: DialogId;
}

export type ApplicationModel = MessengerModel<ApplicationModelState>;
