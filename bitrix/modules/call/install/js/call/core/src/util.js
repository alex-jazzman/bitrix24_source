import { Type, Extension } from 'main.core';
import { lpad, getDateForLog, getTimeForLog, getLogMessage, logToString, isConsoleLogsEnabled, setConsoleLogsEnabled } from './log-helpers';
import { CallScheme, CallState, Provider, RoomType } from './engine/types';
import {
	ClientPlatform,
	ClientVersion,
	MediaStreamsKinds,
	JoinRequestFailedCodes,
} from './sdk/const';
import { JoinResponseError } from './sdk/errors';
import { CallTokenManager } from 'call.lib.call-token-manager';
import { CallSettingsManager } from 'call.lib.settings-manager';
import { stuckCallFinishTracker } from 'call.lib.stuck-call-finish-tracker';
import { MediaLog, MediaLogEvent, MediaLogLevel } from 'call.lib.media-log';
import { EventEmitter } from 'main.core.events';
import { isRoomClosedJoinError } from './utils/is-room-closed-join-error';

import { Event } from 'main.core';

const MediaKind = {
	[MediaStreamsKinds.Camera]: 'video',
	[MediaStreamsKinds.Microphone]: 'audio',
	[MediaStreamsKinds.Screen]: 'sharing',
	[MediaStreamsKinds.ScreenAudio]: 'sharingAudio',
};
import { CallCommonRecordState } from './call_common_record';

const blankAvatar = '/bitrix/js/im/images/blank.gif';
const RINGING_DEVICE_ID_STORAGE_KEY = 'call_ringing_device_id';

let ringingDeviceId = '';

export const CALL_ALREADY_FINISHED_EVENT = 'BX.Call.Engine:callAlreadyFinished';

let userData = {}
let usersInProcess = {}

/* User role & room permission */
let roomPermissions =
{
	AudioEnabled: false,
	VideoEnabled: false,
	ScreenShareEnabled: false,
};

let userPermissions =
{
	ask: false,
	audio: true,
	can_approve: false,
	change_role: false,
	change_settings: false,
	end_call: false,
	give_permissions: false,
	invite: false,
	join_call: false,
	kick_user: false,
	mute: false,
	mute_others: false,
	record_call: false,
	screen_share: true,
	update: false,
	video: true,
	view_users: false,
};

const UsersRoles = {
	ADMIN: 'ADMIN', // chat admin
	MANAGER: 'MANAGER', // aka moderator
	USER: 'USER', // regular user
};

const MediaPermissions = {
	MICROPHONE: 'mic',
	CAMERA: 'cam',
	SCREEN_SHARE: 'screenshare',
};

const regularUserRoles = [UsersRoles.USER]; // TODO got this from signaling in future

let currentUserRole = UsersRoles.USER;

function setCurrentUserRole(role)
{
	if (role)
	{
		currentUserRole = role.toUpperCase();
	}
}

function setRoomPermissions(_roomPermissions)
{
	if (!Type.isPlainObject(_roomPermissions))
	{
		return;
	}

	roomPermissions = _roomPermissions;
}

function setUserPermissionsByRoomPermissions(_roomPermissions)
{
	if (this.isRegularUser(this.getCurrentUserRole()))
	{
		let permissions = this.getUserPermissions();

		for (let permission in _roomPermissions)
		{
			if (_roomPermissions.hasOwnProperty(permission))
			{
				switch (permission)
				{
					case 'AudioEnabled':
						permissions.audio = _roomPermissions[permission];
						break;
					case 'VideoEnabled':
						permissions.video = _roomPermissions[permission];
						break;
					case 'ScreenShareEnabled':
						permissions.screen_share = _roomPermissions[permission];
						break;
				}
			}
		}

		this.setUserPermissions(permissions);
	}
}

function updateUserPermissionByNewRoomPermission(_roomPermission, value)
{
	if (this.isRegularUser(this.getCurrentUserRole()))
	{
		let permissions = this.getUserPermissions();

		switch (_roomPermission)
		{
			case 'audio':
				permissions.audio = value;
				break;
			case 'video':
				permissions.video = value;
				break;
			case 'screen_share':
				permissions.screen_share = value;
				break;
		}

		this.setUserPermissions(permissions);
	}
}

function isRegularUser(_role)
{
	return regularUserRoles.includes(_role);
}

function getRoomPermissions()
{
	return roomPermissions;
}

function setUserPermissions(_userPermissions)
{
	if (Type.isPlainObject(_userPermissions))
	{
		for (let permission in _userPermissions)
		{
			if (userPermissions.hasOwnProperty(permission))
			{
				userPermissions[permission] = _userPermissions[permission];
			}
		}
	}
}

function getUserPermissions()
{
	return userPermissions;
}

function getCurrentUserRole()
{
	return currentUserRole;
}

function havePermissionToBroadcast(type)
{
	let havePermission = false;

	switch (type)
	{
		case MediaPermissions.MICROPHONE:
			havePermission = userPermissions.audio;
			break;

		case MediaPermissions.CAMERA:
			havePermission = userPermissions.video;
			break;

		case MediaPermissions.SCREEN_SHARE:
			havePermission = userPermissions.screen_share;
			break;
	}

	return havePermission;
}

function isBroadcastDisabled()
{
	return !havePermissionToBroadcast(MediaPermissions.MICROPHONE)
		&& !havePermissionToBroadcast(MediaPermissions.CAMERA)
		&& !havePermissionToBroadcast(MediaPermissions.SCREEN_SHARE);
}

function canControlChangeSettings()
{
	return !!(userPermissions.change_settings && getCurrentBitrixCall());
}

function canControlGiveSpeakPermission()
{
	return !!userPermissions.give_permissions;
}

function getUserRoleByUserId(userId)
{
	if (userData.hasOwnProperty(userId))
	{
		return userData[userId].role;
	}
}

/* ------ */

function updateUserData(callId, users)
{
	let usersToUpdate = [];
	for (let i = 0; i < users.length; i++)
	{
		if (userData.hasOwnProperty(users[i]))
		{
			continue;
		}

		usersToUpdate.push(users[i]);
	}

	const result = new Promise((resolve, reject) => {
		if (usersToUpdate.length === 0 || !callId)
		{
			resolve();

			return;
		}

		BX.ajax.runAction('call.CallManager.getUsers', {
			data: {
				callId,
				userIds: usersToUpdate,
			},
		}).then((response) => {
			const data = Type.isPlainObject(response.data) ? response.data : {};

			users.forEach((userId) => {
				if (data[userId])
				{
					userData[userId] = data[userId];
				}
				delete usersInProcess[userId];
			});

			resolve();
		}).catch((error) => {
			reject(error.answer);
		});
	});

	for (const userId of usersToUpdate)
	{
		usersInProcess[userId] = result;
	}

	return result;
}

function setUserData(users)
{
	// Merge instead of replace so partial updates don't drop fields that were populated by a previous fetch
	for (let userId in users)
	{
		userData[userId] = { ...(userData[userId] ?? {}), ...users[userId] };
	}

	//setCurrentUserRole(userData[CallEngine.getCurrentUserId()].role);
}


function getUser(callId, userId)
{
	return new Promise((resolve, reject) =>
	{
		if (userData.hasOwnProperty(userId))
		{
			return resolve(userData[userId]);
		}
		else if (usersInProcess.hasOwnProperty(userId))
		{
			usersInProcess[userId].then(() =>
			{
				return resolve(userData[userId]);
			});
		}
		else
		{
			updateUserData(callId, [userId]).then(() =>
			{
				return resolve(userData[userId]);
			});
		}
	});
}

function getUserCached(userId)
{
	return userData.hasOwnProperty(userId) ? userData[userId] : null;
}

function getUsers(callId, users)
{

	return new Promise((resolve, reject) =>
	{
		updateUserData(callId, users).then(() =>
		{
			let result = {};
			users.forEach(userId => result[userId] = userData[userId] || {});
			return resolve(result);
		});
	});
}

function getUserName(callId, userId)
{
	return new Promise((resolve, reject) =>
	{
		if (userData.hasOwnProperty(userId))
		{
			return resolve(userData[userId].name ? userData[userId].name : '');
		}
		else if (usersInProcess.hasOwnProperty(userId))
		{
			usersInProcess[userId].then(() =>
			{
				return resolve(userData[userId].name ? userData[userId].name : '');
			});
		}
		else
		{
			updateUserData(callId, [userId]).then(() =>
			{
				return resolve(userData[userId].name ? userData[userId].name : '');
			});
		}
	});
}

function getUserAvatar(callId, userId)
{
	return new Promise((resolve, reject) =>
	{
		if (userData.hasOwnProperty(userId))
		{
			return resolve(userData[userId].avatar_hr && !isBlank(userData[userId].avatar_hr) ? userData[userId].avatar_hr : '');
		}
		else if (usersInProcess.hasOwnProperty(userId))
		{
			usersInProcess[userId].then(() =>
			{
				return resolve(userData[userId].avatar_hr && !isBlank(userData[userId].avatar_hr) ? userData[userId].avatar_hr : '');
			});
		}
		else
		{
			updateUserData(callId, [userId]).then(() =>
			{
				return resolve(userData[userId].avatar_hr && !isBlank(userData[userId].avatar_hr) ? userData[userId].avatar_hr : '');
			});
		}
	});
}

function getUserAvatars(callId, users)
{
	return new Promise((resolve, reject) =>
	{
		updateUserData(callId, users).then(() =>
		{
			let result = {};
			users.forEach((userId) =>
			{
				result[userId] = userData[userId].avatar_hr && !isBlank(userData[userId].avatar_hr) ? userData[userId].avatar_hr : ''
			});
			return resolve(result);
		});
	});
}

function isAvatarBlank(url)
{
	return isBlank(url);
}

function getCustomMessage(message, userData)
{
	let messageText;
	if (!Type.isPlainObject(userData))
	{
		userData = {};
	}

	if (userData.gender && BX.message.hasOwnProperty(message + '_' + userData.gender))
	{
		messageText = BX.message(message + '_' + userData.gender);
	}
	else
	{
		messageText = BX.message(message);
	}

	if (!messageText)
	{
		return '';
	}

	userData = convertKeysToUpper(userData);

	return messageText.replace(/#.+?#/gm, function (match)
	{
		const placeHolder = match.substr(1, match.length - 2);
		return userData.hasOwnProperty(placeHolder) ? userData[placeHolder] : match;
	});
}

function convertKeysToUpper(obj)
{
	var result = BX.util.objectClone(obj);

	for (let k in result)
	{
		const u = k.toUpperCase();

		if (u != k)
		{
			result[u] = result[k];
			delete result[k];
		}
	}
	return result;
}

function appendChildren(parent, children)
{
	children.forEach(child => parent.appendChild(child))
}

function containsVideoTrack(stream: MediaStream)
{
	if (!(stream instanceof MediaStream))
	{
		return false;
	}

	return stream.getVideoTracks().length > 0;
}

function hasHdVideo(stream: MediaStream)
{
	if (!(stream instanceof MediaStream) || stream.getVideoTracks().length === 0)
	{
		return false;
	}

	var videoTrack = stream.getVideoTracks()[0];
	var trackSettings = videoTrack.getSettings();

	return trackSettings.width >= 1280;
}

function findBestElementSize(width, height, userCount, minWidth, minHeight)
{
	minWidth = minWidth || 0;
	minHeight = minHeight || 0;
	let bestFilledArea = 0;

	for (let i = 1; i <= userCount; i++)
	{
		const area = getFilledArea(width, height, userCount, i);
		if (area.area > bestFilledArea && area.elementWidth > minWidth && area.elementHeight > minHeight)
		{
			bestFilledArea = area.area;
			var bestWidth = area.elementWidth;
			var bestHeight = area.elementHeight;
		}
		if (area.area < bestFilledArea)
		{
			break;
		}
	}
	if (bestFilledArea === 0)
	{
		bestWidth = minWidth;
		bestHeight = minHeight
	}
	return {width: bestWidth, height: bestHeight};
}

function getFilledArea(width, height, userCount, rowCount)
{
	const columnCount = Math.ceil(userCount / rowCount);
	const maxElementWidth = Math.floor(width / columnCount);
	const maxElementHeight = Math.floor(height / rowCount);

	const ratio = maxElementHeight / maxElementWidth;
	const neededRatio = 9 / 16;

	let expectedElementHeight;
	let expectedElementWidth;

	if (ratio < neededRatio)
	{
		expectedElementHeight = maxElementHeight;
		expectedElementWidth = Math.floor(maxElementWidth * (ratio / neededRatio));
	}
	else
	{
		expectedElementWidth = maxElementWidth;
		expectedElementHeight = Math.floor(maxElementHeight * (neededRatio / ratio));
	}

	//console.log(expectedElementWidth + 'x' + expectedElementHeight)
	var area = expectedElementWidth * expectedElementHeight * userCount;

	return {area: area, elementWidth: expectedElementWidth, elementHeight: expectedElementHeight};
}

const isWebRTCSupported = () =>
{
	return (typeof webkitRTCPeerConnection != 'undefined' || typeof mozRTCPeerConnection != 'undefined' || typeof RTCPeerConnection != 'undefined');
}

const isCallServerAllowed = () =>
{
	return BX.message('call_server_enabled') === 'Y'
}

const isFeedbackAllowed = () =>
{
	return BX.message('call_allow_feedback') === 'Y'
}

const shouldCollectStats = () =>
{
	return BX.message('call_collect_stats') === 'Y'
}

const shouldShowDocumentButton = () =>
{
	return BX.message('call_docs_status') !== 'N' || BX.message('call_resumes_status') !== 'N';
}

const getDocumentsArticleCode = () =>
{
	if (!BX.message('call_docs_status').startsWith('L'))
	{
		return false;
	}

	return BX.message('call_docs_status').substr(2);
}

const getResumesArticleCode = () =>
{
	if (!BX.message('call_resumes_status').startsWith('L'))
	{
		return false;
	}

	return BX.message('call_resumes_status').substr(2);
}

const getUserLimit = () =>
{
	if (isCallServerAllowed())
	{
		return parseInt(BX.message('call_server_max_users'));
	}

	return parseInt(BX.message('turn_server_max_users'));
}

const getClientSelfTestUrl = () =>
{
	return BX.message('call_client_selftest_url') ?? '';
}

const getCallFeatures = () => {
	return BX.message('call_features')
}


const getUuidv4 = () =>
{
	return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) =>
	{
		const r = Math.random() * 16 | 0, v = c == 'x' ? r : (r & 0x3 | 0x8);
		return v.toString(16);
	});
}

const getRingingDeviceId = () =>
{
	if (ringingDeviceId)
	{
		return ringingDeviceId;
	}

	try
	{
		const storedId = window.localStorage.getItem(RINGING_DEVICE_ID_STORAGE_KEY);
		if (Type.isStringFilled(storedId))
		{
			ringingDeviceId = storedId;

			return ringingDeviceId;
		}

		ringingDeviceId = getUuidv4();
		window.localStorage.setItem(RINGING_DEVICE_ID_STORAGE_KEY, ringingDeviceId);
	}
	catch
	{
		ringingDeviceId = getUuidv4();
	}

	return ringingDeviceId;
}

function reportConnectionResult(callId, connectionResult)
{
	BX.ajax.runAction("call.CallManager.reportConnection", {
		data: {
			callId: callId,
			connectionResult: connectionResult
		}
	})
}

function sendTelemetryEvent(options)
{

}

const isDesktop = () =>
{
	return typeof (BXDesktopSystem) != "undefined" || typeof (BXDesktopWindow) != "undefined";
}

const getBrowserForStatistics = () =>
{
	if (BX.browser.IsOpera())
	{
		return 'opera';
	}
	if (BX.browser.IsChrome())
	{
		return 'chrome';
	}
	if (BX.browser.IsFirefox())
	{
		return 'firefox';
	}
	if (BX.browser.IsSafari())
	{
		return 'safari';
	}
	return 'other';
}

function isBlank(url)
{
	return typeof (url) !== "string" || url == "" || url.endsWith(blankAvatar);
}

function stopMediaStreamAudioTracks(mediaStream)
{
	if (!mediaStream instanceof MediaStream)
	{
		return;
	}

	mediaStream.getAudioTracks().forEach(function (track)
	{
		if (track.kind === 'audio') {
			track.stop();
			mediaStream.removeTrack(track);
		}
	});
}

function stopMediaStreamVideoTracks(mediaStream)
{
	if (!mediaStream instanceof MediaStream)
	{
		return;
	}

	mediaStream.getTracks().forEach(function (track)
	{
		if (track.kind === 'video') {
			track.stop();
			mediaStream.removeTrack(track);
		}
	});
}

function stopMediaStream(mediaStream)
{
	if (!mediaStream instanceof MediaStream)
	{
		return;
	}

	mediaStream.getTracks().forEach(function (track)
	{
		track.stop()
	});
}

function getConferenceProvider(): string{
	if (isCallServerAllowed())
	{
		return Provider.Bitrix;
	}

	return Provider.Plain;
}

const getRoomType = (chatId?: number): RoomType => {
	if (isLargeCallEnabled())
	{
		return RoomType.Large;
	}

	if (chatId)
	{
		const bigRoomChats = Extension.getSettings('call.core')?.call?.bigRoomChats || [];

		if (bigRoomChats.includes(chatId))
		{
			return RoomType.Large;
		}
	}

	return RoomType.Small;
};

const _engines = [];
let _primaryEngine = null;

function registerEngine(engine, isPrimary = false)
{
	_engines.push(engine);
	if (isPrimary)
	{
		_primaryEngine = engine;
	}
}

/**
 * Returns the first call; use for testing purposes only.
 * @returns The call that matches the provider, or null if no call is found.
 */
function getCurrentCall()
{
	for (const engine of _engines)
	{
		for (const callId in engine.calls)
		{
			if (engine.calls[callId].state === CallState.Connected)
			{
				return engine.calls[callId];
			}
		}
	}

	return null;
}

function getCurrentBitrixCall()
{
	for (const engine of _engines)
	{
		for (const callId in engine.calls)
		{
			if (engine.calls[callId].provider === Provider.Bitrix)
			{
				return engine.calls[callId];
			}
		}
	}

	return false;
}

function setCodecToReport(report, codecs, reportsWithoutCodecs)
{
	if (codecs[report.codecId])
	{
		report.codecName = codecs[report.codecId];
		return true;
	}
	return false;
}

function saveReportWithoutCodecs(report, reportsWithoutCodecs)
{
	if (reportsWithoutCodecs[report.codecId])
	{
		reportsWithoutCodecs[report.codecId].push(report);
	}
	else
	{
		reportsWithoutCodecs[report.codecId] = [report];
	}
}

function processReportsWithoutCodecs(report, codecs, reportsWithoutCodecs)
{
	codecs[report.id] = report.mimeType;
	if (reportsWithoutCodecs[report.id])
	{
		reportsWithoutCodecs[report.id].forEach(r =>
		{
			r.codecName = report.mimeType;
		});
		delete reportsWithoutCodecs[report.id];
	}
}

function setLocalPacketsLostOrSaveReport(report, remoteReports, reportsWithoutRemoteInfo)
{
	if (remoteReports[report.id])
	{
		const packetsLostData = calcLocalPacketsLost(report, remoteReports[report.id]);
		report.packetsLostData = packetsLostData;
		report.packetsLost = packetsLostData.totalPacketsLost;
		report.packetsLostExtended = formatPacketsLostData(packetsLostData);
		delete remoteReports[report.id];
		return true;
	}
	else if (!report.packetsLostExtended)
	{
		reportsWithoutRemoteInfo[report.id] = report;
		return false;
	}
}

function calcBitrate(currentReport, prevReport, isLocal)
{
	prevReport = prevReport || {};
	const bytes = isLocal
		? currentReport.bytesSent - (prevReport.bytesSent || 0)
		: currentReport.bytesReceived - (prevReport.bytesReceived || 0);
	const time = currentReport.timestamp - (prevReport.timestamp || 0);
	const bitrate = 8 * bytes / (time / 1000);
	return bitrate < 0 ? 0 : Math.trunc(bitrate);
}

function calcLocalPacketsLost(currentReport, prevReport, remoteReport)
{
	prevReport = prevReport || {};
	const packetsLost = Math.abs(remoteReport.packetsLost);
	const deltaPacketsSent = currentReport.packetsSent - (prevReport.packetsSent || 0);
	const deltaPacketsLost = packetsLost - (prevReport.packetsLost || 0);
	const percentPacketLost = (deltaPacketsLost / deltaPacketsSent) * 100 || 0;
	const percentPacketLostTotal = (packetsLost / currentReport.packetsSent) * 100 || 0;
	return {
		currentPacketsLost: deltaPacketsLost,
		currentPercentPacketLost: percentPacketLost >= 0 ? Math.trunc(percentPacketLost) : 0,
		totalPacketsLost: packetsLost,
		totalPercentPacketLost: Math.trunc(percentPacketLostTotal),
	};
}

function calcRemotePacketsLost(currentReport, prevReport)
{
	prevReport = prevReport || {};
	const packetsLost = Math.abs(currentReport.packetsLost);
	const deltaPacketsReceived = currentReport.packetsReceived - (prevReport.packetsReceived || 0);
	const deltaPacketsLost = packetsLost - (prevReport.packetsLost || 0);
	const percentPacketLost = (deltaPacketsLost / (deltaPacketsReceived + deltaPacketsLost)) * 100 || 0;
	const percentPacketLostTotal = (packetsLost / (currentReport.packetsReceived + packetsLost)) * 100 || 0;
	return {
		currentPacketsLost: deltaPacketsLost,
		currentPercentPacketLost:  percentPacketLost >= 0 ? Math.trunc(percentPacketLost) : 0,
		totalPacketsLost: packetsLost,
		totalPercentPacketLost:  Math.trunc(percentPacketLostTotal),
	};
}

function formatPacketsLostData(data)
{
	return `${data.currentPacketsLost} - ${data.currentPercentPacketLost}% (total: ${data.totalPacketsLost} - ${data.totalPercentPacketLost}%)`;
}

function calcConnectionScore(dataLoss)
{
	if (dataLoss <= 10)
	{
		return 4;
	}

	if (dataLoss > 10 && dataLoss <= 20)
	{
		return 3;
	}

	if (dataLoss > 20 && dataLoss <= 30)
	{
		return 2;
	}

	if (dataLoss > 30)
	{
		return 1;
	}
}

function getAvatarBackground()
{
	const colorList = ['#0154C8', '#1BCE7B', '#B15EF5', '#55D0E0', '#F85E9E', '#0075FF', '#00A94E'];

	return colorList[Math.floor(Math.random() * colorList.length)];
}

function getRecordTimeText(recordState, returnInSeconds = false)
{
	if (!recordState)
	{
		return '';
	}

	const nowDate = new Date();
	let startDate = new Date(recordState.date.start);

	if (startDate > nowDate)
	{
		startDate = nowDate;
	}

	const pauseTime = recordState.date.pause
		.map(({ start, finish }) => {
			const startTime = new Date(start);
			const finishTime = finish ? new Date(finish) : nowDate;

			return finishTime - startTime;
		})
		.reduce((sum, diff) => sum + diff, 0);

	let totalTime = nowDate - startDate - pauseTime;
	if (totalTime < 0)
	{
		totalTime = 0;
	}

	let seconds = Math.round(totalTime / 1000);
	if (returnInSeconds)
	{
		return seconds;
	}

	const hours = Math.floor(seconds / 3600);
	seconds %= 3600;

	const minutes = Math.floor(seconds / 60);
	seconds %= 60;

	return hours > 0
		? `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
		: `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function getTimeText(startTime)
{
	if (!startTime)
	{
		return '';
	}

	const nowDate = new Date();
	let startDate = new Date(startTime);
	if (!Number.isFinite(startDate.getTime()))
	{
		return '';
	}

	if (startDate > nowDate)
	{
		startDate = nowDate;
	}

	const totalTime = nowDate - startDate;

	let second = Math.floor(totalTime / 1000);

	let hour = Math.floor(second / 60 / 60);
	if (hour > 0)
	{
		second -= hour * 60 * 60;
	}

	const minute = Math.floor(second / 60);
	if (minute > 0)
	{
		second -= minute * 60;
	}

	return (hour > 0 ? hour + ':' : '')
		+ (hour > 0 ? minute.toString().padStart(2, "0") + ':' : minute + ':')
		+ second.toString().padStart(2, "0")
		;
}

function getTimeInSeconds(startTime)
{
	if (!startTime)
	{
		return 0;
	}

	const nowDate = new Date();
	let startDate = new Date(startTime);
	if (!Number.isFinite(startDate.getTime()))
	{
		return 0;
	}

	if (startDate > nowDate)
	{
		startDate = nowDate;
	}

	return Math.floor((nowDate - startDate) / 1000);
}

const isConferenceChatEnabled = () =>
{
	return BX.message('conference_chat_enabled');
}

/**
 * @param {string|Error} error
 * @returns {string}
 */
function getCallConnectionErrorCode(error)
{
	let errorCode = 'CLIENT_UNCLASSIFIED';
	if (Type.isString(error) && error)
	{
		errorCode = error;
	}
	else if (Type.isObject(error) && error instanceof JoinResponseError)
	{
		// Codes outside JoinRequestFailedCodes collapse into name 'UnknownError',
		// while the raw server code (e.g. all_users_busy) survives in error.code.
		errorCode = error.name === 'UnknownError' && Type.isStringFilled(error.code)
			? error.code
			: error.name;
	}
	else if (Type.isObject(error) && error.code)
	{
		errorCode = error.code === 'access_denied' ? 'ACCESS_DENIED' : error.code;
	}

	// Whitespace in a server code is percent-encoded on the way to analytics and splits
	// one status into several ('internal error' -> error_internal error / error_internalpct20error).
	return Type.isString(errorCode) ? errorCode.replaceAll(/\s+/g, '_') : errorCode;
}

/**
 * @param {{message: string}|Error} error
 * @returns {string}
 */
function getCallConnectionErrorMessage(error)
{
	let errorMessage = error?.message ?? '';
	if (Type.isObject(error) && error instanceof Error && error.name !== 'Error' && !(error instanceof JoinResponseError))
	{
		// additional error type for js error
		errorMessage = `${error.name}: ${error.message}`;
	}

	return errorMessage;
}

/**
 * Name of the rejection: its own name when it has one, its type otherwise. Never an empty
 * string, so an error carrying no message still reaches analytics identifiable.
 *
 * @param {*} error
 * @returns {string}
 */
function getCallConnectionErrorClass(error)
{
	if (Type.isStringFilled(error?.name))
	{
		return error.name;
	}

	if (Type.isObject(error))
	{
		return 'Object';
	}

	// '[object Null]' -> 'null': the own type name of a primitive rejection
	return Object.prototype.toString.call(error).slice(8, -1).toLowerCase();
}

const EMPTY_CALL_TOKEN_CODE = 'EMPTY_CALL_TOKEN';

/**
 * The call token is missing: every caller of this says the same thing the same way, so the outcome is
 * one status on the dashboard and not one per call site. The code is explicit - the text rule of
 * `getUnknownErrorType` stays as the fallback for builds that do not carry the code yet.
 *
 * @returns {Error}
 */
function createEmptyCallTokenError()
{
	const error = new Error('Empty callToken');
	error.code = EMPTY_CALL_TOKEN_CODE;

	return error;
}

/**
 * Offline reclassification gate (STATUS-01): a network failure of the entry reported while the
 * client is confirmed offline. All three shapes such a failure takes belong here - a request that
 * failed outright, one that ran out of its own time, and a token the server was never asked for
 * (`CallTokenManager.getToken` swallows the failed load and answers with nothing) - because an
 * offline client produces any of them for the same reason. navigator is not read here — isOnline is
 * passed in for testability, so the boundary stays strictly navigator.onLine === false at the single
 * call site (controller.js).
 *
 * @param {string} errorCode
 * @param {boolean} isOnline
 * @returns {boolean}
 */
function isOfflineJoinFailure(errorCode, isOnline)
{
	const isNetworkFailure = errorCode === JoinRequestFailedCodes.FailedRequest
		|| errorCode === JoinRequestFailedCodes.JoinTimeout
		|| errorCode === EMPTY_CALL_TOKEN_CODE;

	return isNetworkFailure && isOnline === false;
}

// Bounded resilience for the user-initiated /v2/join: a transient network blip
// (fetch TypeError or a per-attempt timeout) is retried with a growing backoff.
// The reconnect path (getCallConnectionDataById) opts out and stays single-shot.
const JOIN_RETRY_MAX_ATTEMPTS = 3;
const JOIN_RETRY_BASE_DELAY_MS = 300;
const JOIN_RETRY_MAX_DELAY_MS = 2000;
const JOIN_REQUEST_TIMEOUT_MS = 10000;

// Registry of in-flight getCallConnectionData calls. abortGetCallConnectionData()
// (called externally without a handle) walks it to cancel every active join. Each
// call owns its abortController/externalAborted/backoff-cancel, so a per-attempt
// timeout aborts only its own attempt and never a concurrent call's fetch.
const activeJoinInvocations = new Set();

const createJoinInvocationState = () =>
{
	const state = {
		abortController: null,
		externalAborted: false,
		cancelBackoff: null,
	};

	state.handle = {
		abort: () => state.abortController?.abort(),
		markExternalAborted: () => { state.externalAborted = true; },
		cancelBackoff: () => state.cancelBackoff?.(),
	};

	return state;
};

const getJoinRetryDelay = (attempt) => Math.min(
	JOIN_RETRY_BASE_DELAY_MS * (2 ** (attempt - 1)),
	JOIN_RETRY_MAX_DELAY_MS,
);

// The last attempt has no retry to fall back on, so it gets a longer, still bounded window.
const JOIN_LAST_ATTEMPT_TIMEOUT_MS = 30000;

const getJoinAttemptTimeout = (attempt) => (
	attempt < JOIN_RETRY_MAX_ATTEMPTS ? JOIN_REQUEST_TIMEOUT_MS : JOIN_LAST_ATTEMPT_TIMEOUT_MS
);

const isTransientJoinFailure = (error) => (
	error instanceof JoinResponseError && error.code === JoinRequestFailedCodes.FailedRequest
);

const createJoinAbortError = (lastAttemptError = null) =>
{
	const error = new Error('Join request aborted');
	error.name = 'AbortError';
	// Keep the machine-readable cancel code so a retry aborted out of the loop (external cancel
	// during backoff) still classifies as AbortedRequest in getCallConnectionErrorCode, not
	// CLIENT_UNCLASSIFIED — this plain Error skips the fetch-catch JoinResponseError wrapping.
	error.code = JoinRequestFailedCodes.AbortedRequest;

	// The cancel hides why the join was still retrying; the caller reports that reason instead.
	if (lastAttemptError)
	{
		error.lastAttemptError = lastAttemptError;
	}

	return error;
};

const waitJoinRetryBackoff = (state, ms) => new Promise((resolve) => {
	const timeoutId = setTimeout(() => {
		state.cancelBackoff = null;
		resolve();
	}, ms);

	state.cancelBackoff = () => {
		clearTimeout(timeoutId);
		state.cancelBackoff = null;
		resolve();
	};
});

const runJoinAttempt = (state, abortController, callOptions, chatId, mustCreate) =>
{
	return new Promise(async (resolve, reject) =>
	{
		try
		{
			// The caller owns the controller so the per-attempt timeout/external abort can bound the
			// whole attempt (token load included), not just the fetch after the token resolves.
			state.abortController = abortController;
			const callBalancerUrl = CallSettingsManager.callBalancerUrl;
			const url = `${callBalancerUrl}/v2/join?mustCreate=${Boolean(mustCreate)}`;

			const userToken = await CallTokenManager.getUserToken(chatId);

			// Aborted (timed out or externally) while the token was loading: settle as an abort and
			// issue no network request, so a late token cannot leak a stray fetch to the balancer.
			if (abortController.signal.aborted)
			{
				reject(createJoinAbortError());

				return;
			}

			const isPlainCall = callOptions.provider === Provider.Plain;

			const data = JSON.stringify({
				userToken,
				isOneToOne: isPlainCall,
				clientVersion: ClientVersion,
				clientPlatform: ClientPlatform,
				...callOptions,
			});

			let responseInfo = { chatId };

			const getResponseInfoString = (ignoreKeys = []) => Object.entries(responseInfo)
				.filter(([key]) => !ignoreKeys.includes(key))
				.map(([key, value]) => `${key}: ${value}`).join(', ');

			fetch(url, {
				method: 'POST',
				body: data,
				signal: abortController.signal,
			})
				.catch((error) => {
					if (error instanceof TypeError)
					{
						throw new JoinResponseError(error, JoinRequestFailedCodes.FailedRequest);
					}
					else
					{
						throw error;
					}
				})
				.then(async (response) => {
					responseInfo = { ...responseInfo, status: response?.status, ok: response?.ok };

					// Non-OK responses may carry non-JSON bodies
					if (!response.ok)
					{
						let text;
						try
						{
							text = await response.text();
						}
						catch (error)
						{
							if (error?.name === 'AbortError')
							{
								throw error;
							}
							throw new JoinResponseError(error, JoinRequestFailedCodes.BodyReadError);
						}
						try
						{
							return text
								? JSON.parse(text)
								: '';
						}
						catch
						{
							return text.replaceAll(/<[^>]*>/g, ' ').replaceAll(/\s+/g, ' ').trim();
						}
					}

					try
					{
						return await response.json();
					}
					catch (error)
					{
						if (error instanceof SyntaxError || error?.name === 'AbortError')
						{
							throw error;
						}
						throw new JoinResponseError(error, JoinRequestFailedCodes.BodyReadError);
					}
				})
				.catch((error) => {
					if (Type.isObject(error) && error.name === 'AbortError')
					{
						throw new JoinResponseError(error, JoinRequestFailedCodes.AbortedRequest);
					}
					else if (error instanceof SyntaxError)
					{
						throw new JoinResponseError(error, JoinRequestFailedCodes.JsonParsingError);
					}
					else
					{
						throw error;
					}
				})
				.then((response) => {
					if (!responseInfo?.ok)
					{
						if (response?.error)
						{
							const errorCode = response.error?.code;
							const joinError = new JoinResponseError(response.error?.message, errorCode);

							// Stuck call on join (mustCreate=false): the media room is gone,
							// finish the DB record silently so it disappears from recent.
							// On mustCreate=true the same codes mean "can not create" — skip.
							// Debounce via stuckCallFinishTracker: delay the REST by
							// DEBOUNCE_MS so a concurrent Pull `Call::finish` (the usual
							// path when the backend already closed the call) can cancel
							// it before it hits the server. Engine pull handlers call
							// stuckCallFinishTracker.cancelPending(id, uuid) on arrival.
							if (isRoomClosedJoinError({
								mustCreate,
								callUuid: callOptions.callUuid,
								errorCode,
							}))
							{
								stuckCallFinishTracker.markClosed(callOptions.callUuid);
								stuckCallFinishTracker.scheduleFinish(null, callOptions.callUuid, () => BX.ajax.runAction('call.CallManager.finish', {
									data: {
										callUuid: callOptions.callUuid,
										silent: true,
									},
								}));
								EventEmitter.emit(CALL_ALREADY_FINISHED_EVENT, { callUuid: callOptions.callUuid });
								// The event above and this error travel different paths, so the outcome rides
								// on the error itself: the analytics send point reads it, not the event.
								joinError.isRoomClosed = true;
							}

							throw joinError;
						}
						else
						{
							const payload = Type.isString(response) ? response : JSON.stringify(response);
							throw new JoinResponseError(payload, JoinRequestFailedCodes.UnexpectedResponse);
						}
					}
					resolve(response);
				})
				.catch((rawError) => {
					const error = rawError;
					if (error?.message)
					{
						error.message = `${getResponseInfoString([
							'ok',
							...error?.code === JoinRequestFailedCodes.JsonParsingError
								? ['status']
								: [],
						])}, ${error.message}`;
					}

					try
					{
						if (error?.xhr?.responseText)
						{
							const response = JSON.parse(error.xhr.responseText);
							if (response.error)
							{
								reject(response);
							}
						}
					}
					catch (e)
					{
						reject(e);
					}

					reject(error);
				});
		}
		catch (error)
		{
			reject(error);
		}
	});
};

const getCallConnectionData = async (callOptions, chatId, mustCreate = true, withRetry = false) =>
{
	if (!Type.isPlainObject(callOptions))
	{
		return Promise.reject(new Error('Incorrect type of callOptions'));
	}

	if (
		mustCreate === false
		&& callOptions.callUuid
		&& stuckCallFinishTracker.isRecentlyClosed(callOptions.callUuid)
	)
	{
		EventEmitter.emit(CALL_ALREADY_FINISHED_EVENT, { callUuid: callOptions.callUuid });

		const recentlyClosedError = new JoinResponseError('room recently closed', JoinRequestFailedCodes.CanNotCreateRoom);
		recentlyClosedError.isRoomClosed = true;

		return Promise.reject(recentlyClosedError);
	}

	// Per-call state + registry entry so an external abort can reach this call while a
	// per-attempt timeout stays scoped to its own attempt (no shared controller).
	const state = createJoinInvocationState();
	activeJoinInvocations.add(state.handle);

	try
	{
		if (!withRetry)
		{
			const abortController = new AbortController();
			state.abortController = abortController;

			return await runJoinAttempt(state, abortController, callOptions, chatId, mustCreate);
		}

		let lastError = null;

		for (let attempt = 1; attempt <= JOIN_RETRY_MAX_ATTEMPTS; attempt++)
		{
			let timedOut = false;
			// Fresh controller per attempt; abort() (from the timeout or an external cancel) bounds the
			// whole attempt via the race below — including a hung getUserToken, not only the fetch.
			const abortController = new AbortController();
			state.abortController = abortController;

			const attemptSettled = new Promise((_, rejectAttempt) => {
				abortController.signal.addEventListener('abort', () => {
					rejectAttempt(createJoinAbortError());
				}, { once: true });
			});

			const timeoutId = setTimeout(() => {
				timedOut = true;
				abortController.abort();
			}, getJoinAttemptTimeout(attempt));

			try
			{
				return await Promise.race([
					runJoinAttempt(state, abortController, callOptions, chatId, mustCreate),
					attemptSettled,
				]);
			}
			catch (error)
			{
				// External abort (abortGetCallConnectionData) stops the cycle at once, no retry.
				if (state.externalAborted)
				{
					throw createJoinAbortError(lastError);
				}

				// A self-inflicted per-attempt timeout is an online transport failure (externalAborted
				// is already handled above): keep it FailedRequest so the outcome is not reclassified
				// as AbortedRequest outside the navigator.onLine boundary.
				lastError = timedOut
					? new JoinResponseError(error, JoinRequestFailedCodes.FailedRequest)
					: error;
				const canRetry = (timedOut || isTransientJoinFailure(error)) && attempt < JOIN_RETRY_MAX_ATTEMPTS;
				if (!canRetry)
				{
					// A self-inflicted timeout is our own limit running out, not a request the network
					// refused: its own code keeps the two apart on the dashboard (externalAborted is
					// already handled above, so this is never a cancellation). The offline gate counts it
					// alongside FailedRequest, so an offline client is still not reported as an error.
					throw timedOut
						? new JoinResponseError(error, JoinRequestFailedCodes.JoinTimeout)
						: error;
				}

				await waitJoinRetryBackoff(state, getJoinRetryDelay(attempt));
				if (state.externalAborted)
				{
					throw createJoinAbortError(lastError);
				}
			}
			finally
			{
				clearTimeout(timeoutId);
			}
		}

		throw lastError;
	}
	finally
	{
		activeJoinInvocations.delete(state.handle);
	}
};

const getCallConnectionDataById = async (callUuid) => {
	try
	{
		const call = await _primaryEngine.getCallWithId(callUuid);
		const chatId = call.call.associatedEntity.chatId;
		const roomType = getRoomType(chatId);

		return getCallConnectionData({
			roomType,
			callType: call.call.type,
			instanceId: call.call.instanceId,
			provider: call.call.provider,
			callToken: CallTokenManager.getTokenCached(chatId),
			callUuid,
		}, call.call.associatedEntity.chatId, false);
	}
	catch (error)
	{
		throw error;
	}
};

const abortGetCallConnectionData = () => {
	// Abort every in-flight join: preserves the external-cancel contract (called
	// without a handle) now that state is per-call rather than module-global.
	activeJoinInvocations.forEach((handle) => {
		handle.markExternalAborted();
		handle.abort();
		handle.cancelBackoff();
	});
};

function startSelfTest()
{
	const link = BX.Call.Util.getClientSelfTestUrl();

	if (isDesktop()) {
		window.open(link, '_blank', 'popup');
		return;
	}

	window.open(link, '_blank');
}

const useTcpSdp = () =>
{
	return BX.message('call_use_tcp_sdp') === 'Y';
}

function openArticle(articleCode)
{
	const infoHelper = BX.UI.InfoHelper;

	if (infoHelper.isOpen())
	{
		infoHelper.close()
	}

	infoHelper.show(articleCode);
}

const getAiSettings = () =>
{
	return Extension.getSettings('call.core')?.ai || {};
}

const isLargeCallEnabled = () => {
	return BX.message('force_large_calls') === 'Y';
};

const canUseNewCallApi = (roomType) => {
	return roomType === RoomType.Large
		|| (isLargeCallEnabled() && roomType !== RoomType.Small);
};

const getSyncCallInvitePeriod = () =>
{
	return Extension.getSettings('call.core')?.call?.syncCallInvitePeriod;
}

const getCloudRecordSettings = () => {
	return Extension.getSettings('call.core')?.cloudRecord || {}
}

const isUserControlFeatureEnabled = () =>
{
	return Extension.getSettings('call.core')?.isUserControlFeatureEnabled;
}

const isDisableCameraNewJoinedUsersFeatureEnabled = () =>
{
	return Extension.getSettings('call.core')?.isDisableCameraNewJoinedUsersFeatureEnabled;
}

const countDisableCameraNewJoinedUsersFeature = () =>
{
	return Extension.getSettings('call.core')?.countDisableCameraNewJoinedUsersFeature;
}

const isStreamQualityFeatureEnabled = () =>
{
	return Extension.getSettings('call.core')?.isStreamQualityFeatureEnabled;
}

const isAudioLossResilienceEnabled = () =>
{
	return Extension.getSettings('call.core')?.isAudioLossResilienceEnabled;
}

const getMediaSwitchParams = () => {
	const callSettings = Extension.getSettings('call.core')?.call || {};
	return {
		answerTimeoutMs: callSettings.mediaSwitchAnswerTimeoutMs,
		deadlineMs: callSettings.mediaSwitchDeadlineMs,
	};
};

const isPictureInPictureFeatureEnabled = () =>
{
	return Extension.getSettings('call.core')?.isPictureInPictureFeatureEnabled;
}

const isWebPushToTalkEnabled = () =>
{
	return Extension.getSettings('call.core')?.isWebPushToTalkEnabled;
}

const isPushToTalkAvailable = () =>
{
	return isDesktop() || isWebPushToTalkEnabled() === true;
}

const isKibanaLogsEnabled = () =>
{
	return Extension.getSettings('call.core')?.isKibanaLogsEnabled;
}


const isChatMountInPage = () =>
{
	return Extension.getSettings('call.core')?.isAirDesignEnabled && Extension.getSettings('call.core')?.shouldHideQuickAccess;
}

const isCloudRecordEnabled = () => {
	return Extension.getSettings('call.core')?.isCloudRecordEnabled;
};

const isCloudRecordTariffEnabled = () => {
	return Extension.getSettings('call.core')?.isCloudRecordTariffEnabled;
};

const isCloudRecordLogEnabled = () => {
	return Extension.getSettings('call.core')?.isCloudRecordLogEnabled;
};

const getNqeParams = () => {
	const callSettings = Extension.getSettings('call.core')?.call || {};
	return {
		autoBalanceEnabled: callSettings.autoBalanceEnabled,
		nqeDowngradeWindowSec: callSettings.nqeDowngradeWindowSec,
		nqeUpgradeWindowSec: callSettings.nqeUpgradeWindowSec,
		nqeWarmupSec: callSettings.nqeWarmupSec,
		nqeHighDowngradePacketsLostPct: callSettings.nqeHighDowngradePacketsLostPct,
		nqeHighDowngradeRttMs: callSettings.nqeHighDowngradeRttMs,
		nqeHighDowngradeJitterMs: callSettings.nqeHighDowngradeJitterMs,
		nqeMedDowngradePacketsLostPct: callSettings.nqeMedDowngradePacketsLostPct,
		nqeMedDowngradeRttMs: callSettings.nqeMedDowngradeRttMs,
		nqeMedDowngradeJitterMs: callSettings.nqeMedDowngradeJitterMs,
		nqeMedUpgradePacketsLostPct: callSettings.nqeMedUpgradePacketsLostPct,
		nqeMedUpgradeRttMs: callSettings.nqeMedUpgradeRttMs,
		nqeMedUpgradeJitterMs: callSettings.nqeMedUpgradeJitterMs,
		nqeLowUpgradePacketsLostPct: callSettings.nqeLowUpgradePacketsLostPct,
		nqeLowUpgradeRttMs: callSettings.nqeLowUpgradeRttMs,
		nqeLowUpgradeJitterMs: callSettings.nqeLowUpgradeJitterMs,
	};
};

const isCommonRecordStateInactive = (state) => {
	return [CallCommonRecordState.Stopped, CallCommonRecordState.Destroyed].includes(state);
};

/* ws logger */

// built on demand: a page that does not serve call.lib.media-log yet must not break the whole
// extension at import time
let mediaLogEvents = null;

function isMediaLogEvent(event)
{
	mediaLogEvents ??= new Set(Object.values(MediaLogEvent));

	return mediaLogEvents.has(event);
}

function toMediaLogEntry(params)
{
	if (Type.isPlainObject(params))
	{
		if (isMediaLogEvent(params.event))
		{
			return params;
		}

		// an old record can mean something else by `event` - a DOM event name, say. Such a value stays
		// a field of the record and does not enter the event namespace of the journal
		return {
			...params,
			event: MediaLogEvent.LegacyText,
			...(Type.isUndefined(params.event) ? {} : { legacyEvent: params.event }),
		};
	}

	return {
		event: MediaLogEvent.LegacyText,
		message: logToString(params),
		level: MediaLogLevel.Info,
	};
}

function sendLog(params)
{
	MediaLog.setConsoleMirror(isConsoleLogsEnabled);
	MediaLog.write(toMediaLogEntry(params));

	const evnt = new Event.BaseEvent({data: params});
	Event.EventEmitter.emit('BX.Call.Logger:sendLog', evnt);
}

function deepParseJSON(value)
{
	if (typeof value === 'string')
	{
		try
		{
			const parsed = JSON.parse(value);
			if (typeof parsed === 'object' && parsed !== null)
			{
				return deepParseJSON(parsed);
			}
			return parsed;
		}
		catch (e)
		{
			return value;
		}
	}
	else if (Array.isArray(value))
	{
		return value.map(item => deepParseJSON(item));
	}
	else if (typeof value === 'object' && value !== null)
	{
		const result = {};
		Object.keys(value).forEach(key => {
			result[key] = deepParseJSON(value[key]);
		});
		return result;
	}
	else
	{
		return value;
	}
}


function isLegacyCall(provider, scheme = null)
{
	if (scheme)
	{
		return scheme === CallScheme.classic;
	}

	const isLegacyPlainCall = provider === 'Plain' && !CallSettingsManager.isJwtInPlainCallsEnabled();
	const isLegacyBitrixCall = provider === 'Bitrix' && !CallSettingsManager.jwtCallsEnabled;

	return isLegacyPlainCall || isLegacyBitrixCall;
}

function getCallIdentifier(call)
{
	if (!call)
	{
		return null;
	}

	return isLegacyCall(call.provider, call.scheme) ? call.id : call.uuid;
}

function getAnalyticsCallIdentifier(call)
{
	if (!call)
	{
		return null;
	}

	// The numeric fallback is for a call with an empty room identifier: historical records have such,
	// and a numeric key names the call better than no key at all.
	return Type.isStringFilled(call.uuid) ? call.uuid : call.id;
}

function getClickLinkInterceptor()
{
	const handleClick = (event) => {
		const link = event.target.closest('a');

		if (!link)
		{
			return;
		}
		const href = link.getAttribute('href');

		if (!href)
		{
			return;
		}

		if (event.defaultPrevented)
		{
			return;
		}

		window.open(href, '_blank');
		event.preventDefault();
	};

	const startIntercepting = () => {
		document.addEventListener('click', handleClick, { capture: true });
	};

	const stopIntercepting = () => {
		document.removeEventListener('click', handleClick, { capture: true });
	};

	return {
		startIntercepting,
		stopIntercepting,
	};
}

function getDisconnectedUsers(currentCall)
{
	const result = [];
	if (!currentCall)
	{
		return result;
	}

	const userStates = currentCall.getUsers();

	for (let userId in userStates)
	{
		if (userStates[userId] !== BX.Call.UserState.Connected)
		{
			const userData = getUserCached(userId)
			if (userData)
			{
				result.push(userData);
			}
		}
	}

	return result;
}

const getCallInvitePeriod = () => {
	return Extension.getSettings('call.core')?.call?.callInvitePeriod ?? 30000;
};

const getGuestLobbyWaitPeriod = () => {
	return Extension.getSettings('call.core')?.call?.guestLobbyWaitPeriod ?? 60000;
};

export default {
	MediaKind,
	updateUserData,
	setUserData,
	getDateForLog,
	getTimeForLog,
	lpad,
	getUser,
	getUserCached,
	getUsers,
	getUserName,
	getUserAvatar,
	getUserAvatars,
	isAvatarBlank,
	getCustomMessage,
	convertKeysToUpper,
	appendChildren,
	containsVideoTrack,
	hasHdVideo,
	findBestElementSize,
	getFilledArea,
	isWebRTCSupported,
	isCallServerAllowed,
	isFeedbackAllowed,
	shouldCollectStats,
	shouldShowDocumentButton,
	getDocumentsArticleCode,
	getResumesArticleCode,
	getUserLimit,
	getClientSelfTestUrl,
	getLogMessage,
	logToString,
	getUuidv4,
	getRingingDeviceId,
	reportConnectionResult,
	sendTelemetryEvent,
	isDesktop,
	getBrowserForStatistics,
	isBlank,
	stopMediaStream,
	stopMediaStreamVideoTracks,
	stopMediaStreamAudioTracks,
	getConferenceProvider,
	getRoomType,
	getCurrentCall,
	getCurrentBitrixCall,
	registerEngine,
	setCodecToReport,
	saveReportWithoutCodecs,
	processReportsWithoutCodecs,
	setLocalPacketsLostOrSaveReport,
	calcBitrate,
	calcLocalPacketsLost,
	calcRemotePacketsLost,
	formatPacketsLostData,
	calcConnectionScore,
	getCallFeatures,
	getAvatarBackground,
	getRecordTimeText,
	getTimeText,
	getTimeInSeconds,
	isConferenceChatEnabled,
	getCallConnectionData,
	getCallConnectionDataById,
	abortGetCallConnectionData,
	startSelfTest,
	useTcpSdp,
	openArticle,
	getAiSettings,
	isLargeCallEnabled,
	canUseNewCallApi,
	getSyncCallInvitePeriod,
	isStreamQualityFeatureEnabled,
	isAudioLossResilienceEnabled,
	getMediaSwitchParams,
	getCloudRecordSettings,
	getNqeParams,
	isUserControlFeatureEnabled,
	isPictureInPictureFeatureEnabled,
	isWebPushToTalkEnabled,
	isPushToTalkAvailable,
	sendLog,
	isChatMountInPage,
	roomPermissions,
	getCurrentUserRole,
	havePermissionToBroadcast,
	isBroadcastDisabled,
	setRoomPermissions,
	getRoomPermissions,
	setUserPermissions,
	getUserPermissions,
	updateUserPermissionByNewRoomPermission,
	setUserPermissionsByRoomPermissions,
	canControlChangeSettings,
	canControlGiveSpeakPermission,
	setCurrentUserRole,
	UsersRoles,
	isRegularUser,
	getUserRoleByUserId,
	isDisableCameraNewJoinedUsersFeatureEnabled,
	countDisableCameraNewJoinedUsersFeature,
	isKibanaLogsEnabled,
	isConsoleLogsEnabled,
	setConsoleLogsEnabled,
	deepParseJSON,
	isCloudRecordEnabled,
	isCloudRecordTariffEnabled,
	isCommonRecordStateInactive,
	isCloudRecordLogEnabled,
	getCallConnectionErrorCode,
	getCallConnectionErrorMessage,
	getCallConnectionErrorClass,
	isOfflineJoinFailure,
	createEmptyCallTokenError,
	isLegacyCall,
	getCallIdentifier,
	getAnalyticsCallIdentifier,
	getClickLinkInterceptor,
	getDisconnectedUsers,
	getCallInvitePeriod,
	getGuestLobbyWaitPeriod,
};
