import { EventEmitter } from 'main.core.events';
import { EndpointDirection, UserState } from 'call.core';

import { checkAndEncodeURI } from '../tools';

export const UserModelField = Object.freeze({
	id: 'id',
	name: 'name',
	avatar: 'avatar',
	gender: 'gender',
	state: 'state',
	talking: 'talking',
	cameraState: 'cameraState',
	prevCameraState: 'prevCameraState',
	microphoneState: 'microphoneState',
	screenState: 'screenState',
	videoPaused: 'videoPaused',
	floorRequestState: 'floorRequestState',
	reactionState: 'reactionState',
	permissionToSpeak: 'permissionToSpeak',
	localUser: 'localUser',
	centralUser: 'centralUser',
	pinned: 'pinned',
	presenter: 'presenter',
	order: 'order',
	prevOrder: 'prevOrder',
	allowRename: 'allowRename',
	wasRenamed: 'wasRenamed',
	renameRequested: 'renameRequested',
	direction: 'direction',
	prevScreenState: 'prevScreenState',
});

export class UserModel
{
	id: number
	name: string
	avatar: string
	gender: string
	state: string
	talking: boolean
	cameraState: boolean
	prevCameraState: boolean
	microphoneState: boolean
	screenState: boolean
	videoPaused: boolean
	floorRequestState: boolean
	// transient {reactionId, startedAt, expiresAt, renderIcon} of the reaction just sent, or null
	reactionState: ?Object
	permissionToSpeak: boolean
	localUser: boolean
	centralUser: boolean
	pinned: boolean
	presenter: boolean
	order: number
	prevOrder: number
	allowRename: boolean
	wasRenamed: boolean
	renameRequested: boolean
	direction: string

	constructor(config)
	{
		this.data = {
			id: BX.prop.getInteger(config, "id", 0),
			name: BX.prop.getString(config, "name", ""),
			avatar: checkAndEncodeURI(BX.prop.getString(config, "avatar", "")),
			gender: BX.prop.getString(config, "gender", ""),
			state: BX.prop.getString(config, "state", UserState.Idle),
			talking: BX.prop.getBoolean(config, "talking", false),
			cameraState: BX.prop.getBoolean(config, "cameraState", true),
			prevCameraState: BX.prop.getBoolean(config, "cameraState", true),
			microphoneState: BX.prop.getBoolean(config, "microphoneState", true),
			screenState: BX.prop.getBoolean(config, "screenState", false),
			videoPaused: BX.prop.getBoolean(config, "videoPaused", false),
			floorRequestState: BX.prop.getBoolean(config, "floorRequestState", false),
			reactionState: null,
			permissionToSpeak: BX.prop.getBoolean(config, "permissionToSpeak", false),
			localUser: BX.prop.getBoolean(config, "localUser", false),
			centralUser: BX.prop.getBoolean(config, "centralUser", false),
			pinned: BX.prop.getBoolean(config, "pinned", false),
			presenter: BX.prop.getBoolean(config, "presenter", false),
			order: BX.prop.getInteger(config, "order", false),
			prevOrder: BX.prop.getInteger(config, "prevOrder", false),
			allowRename: BX.prop.getBoolean(config, "allowRename", false),
			wasRenamed: BX.prop.getBoolean(config, "wasRenamed", false),
			renameRequested: BX.prop.getBoolean(config, "renameRequested", false),
			direction: BX.prop.getString(config, "direction", EndpointDirection.SendRecv),
			prevScreenState: BX.prop.getBoolean(config, "prevScreenState", false),
		};

		for (let fieldName in this.data)
		{
			if (this.data.hasOwnProperty(fieldName))
			{
				Object.defineProperty(this, fieldName, {
					get: this._getField(fieldName).bind(this),
					set: this._setField(fieldName).bind(this),
				});
			}
		}

		this.onUpdate = {
			talking: this._onUpdateTalking.bind(this),
			state: this._onUpdateState.bind(this),
		};

		this.talkingStop = null;

		this.eventEmitter = new EventEmitter(this, 'UserModel');
	};

	_getField(fieldName)
	{
		return function ()
		{
			return this.data[fieldName];
		}
	};

	_setField(fieldName)
	{
		return function (newValue)
		{
			var oldValue = this.data[fieldName];
			if (oldValue == newValue)
			{
				return;
			}
			this.data[fieldName] = newValue;

			if (this.onUpdate.hasOwnProperty(fieldName))
			{
				this.onUpdate[fieldName](newValue, oldValue);
			}

			this.eventEmitter.emit("changed", {
				user: this,
				fieldName: fieldName,
				oldValue: oldValue,
				newValue: newValue,
			});
		}
	};

	_onUpdateTalking(talking)
	{
		if (!talking)
		{
			this.talkingStop = (new Date()).getTime();
		}
	};

	_onUpdateState(newValue)
	{
		if (newValue != UserState.Connected)
		{
			this.talking = false;
			this.screenState = false;
		}
	};

	wasTalkingAgo()
	{
		if (this.state != UserState.Connected)
		{
			return +Infinity;
		}
		if (this.talking)
		{
			return 0;
		}
		if (!this.talkingStop)
		{
			return +Infinity;
		}

		return ((new Date()).getTime() - this.talkingStop);
	};

	moveTo(order)
	{
		this.order = order;
	}

	/**
	 * Takes over the position of another user, so the position held before the swap no longer applies.
	 */
	takeOrderOf(order)
	{
		this.order = order;
		this.prevOrder = 0;
	}

	/**
	 * Steps aside keeping the current position, so the user returns to it after reconnecting.
	 */
	moveAsideTo(order)
	{
		this.prevOrder = this.order;
		this.order = order;
	}

	get isConnected() {
		return this.state === UserState.Connected;
	}

	/**
	 * Still holds a place in the call: has not left, declined or turned out unavailable,
	 * and is not a receive-only viewer.
	 */
	get hasActiveState()
	{
		return (this.state !== UserState.Idle
			&& this.state !== UserState.Declined
			&& this.state !== UserState.Unavailable
			&& this.state !== UserState.Busy
			&& this.direction !== EndpointDirection.RecvOnly
		);
	}

	subscribe(event, handler)
	{
		this.eventEmitter.subscribe(event, handler);
	};

	unsubscribe(event, handler)
	{
		this.eventEmitter.unsubscribe(event, handler);
	};
}

export class UserRegistry extends EventEmitter
{
	users;

	constructor()
	{
		super();
		this.setEventNamespace('BX.Call.UserRegistry');
		this.users = new Map();
	};

	/**
	 *
	 * @param {int} userId
	 * @returns {UserModel|null}
	 */
	get(userId): ?UserModel
	{
		return this.users.get(Number(userId)) || null;
	};

	push(user: UserModel)
	{
		if (!(user instanceof UserModel))
		{
			throw Error("user should be instance of UserModel")
		}

		this.users.set(Number(user.id), user);

		user.subscribe("changed", this._onUserChanged.bind(this));
		this.emit("userAdded", {
			user: user
		});
	};

	_onUserChanged(event)
	{
		if (event.data.fieldName === 'order')
		{
			this._sort();
		}
		this.emit("userChanged", event.data)
	};

	_sort()
	{
		this.users = new Map([...this.users].sort((a, b) => a[1].order - b[1].order));
	}
}
