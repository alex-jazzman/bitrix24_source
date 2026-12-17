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

/**
 * @property {number} id
 * @property {string} name
 * @property {string} avatar
 * @property {string} gender
 * @property {string} state
 * @property {boolean} talking
 * @property {boolean} cameraState
 * @property {boolean} prevCameraState
 * @property {boolean} microphoneState
 * @property {boolean} screenState
 * @property {boolean} videoPaused
 * @property {boolean} floorRequestState
 * @property {?object} reactionState - transient {reactionId, startedAt, expiresAt, renderIcon}
 *   of the reaction just sent, or null
 * @property {boolean} permissionToSpeak
 * @property {boolean} localUser
 * @property {boolean} centralUser
 * @property {boolean} pinned
 * @property {boolean} presenter
 * @property {number} order
 * @property {number} prevOrder
 * @property {boolean} allowRename
 * @property {boolean} wasRenamed
 * @property {boolean} renameRequested
 * @property {string} direction
 * @property {boolean} prevScreenState
 */
export class UserModel
{
	constructor(config)
	{
		this.data = {
			id: BX.prop.getInteger(config, 'id', 0),
			name: BX.prop.getString(config, 'name', ''),
			avatar: checkAndEncodeURI(BX.prop.getString(config, 'avatar', '')),
			gender: BX.prop.getString(config, 'gender', ''),
			state: BX.prop.getString(config, 'state', UserState.Idle),
			talking: BX.prop.getBoolean(config, 'talking', false),
			cameraState: BX.prop.getBoolean(config, 'cameraState', true),
			prevCameraState: BX.prop.getBoolean(config, 'cameraState', true),
			microphoneState: BX.prop.getBoolean(config, 'microphoneState', true),
			screenState: BX.prop.getBoolean(config, 'screenState', false),
			videoPaused: BX.prop.getBoolean(config, 'videoPaused', false),
			floorRequestState: BX.prop.getBoolean(config, 'floorRequestState', false),
			reactionState: null,
			permissionToSpeak: BX.prop.getBoolean(config, 'permissionToSpeak', false),
			localUser: BX.prop.getBoolean(config, 'localUser', false),
			centralUser: BX.prop.getBoolean(config, 'centralUser', false),
			pinned: BX.prop.getBoolean(config, 'pinned', false),
			presenter: BX.prop.getBoolean(config, 'presenter', false),
			order: BX.prop.getInteger(config, 'order', false),
			prevOrder: BX.prop.getInteger(config, 'prevOrder', false),
			allowRename: BX.prop.getBoolean(config, 'allowRename', false),
			wasRenamed: BX.prop.getBoolean(config, 'wasRenamed', false),
			renameRequested: BX.prop.getBoolean(config, 'renameRequested', false),
			direction: BX.prop.getString(config, 'direction', EndpointDirection.SendRecv),
			prevScreenState: BX.prop.getBoolean(config, 'prevScreenState', false),
		};

		for (const fieldName of Object.keys(this.data))
		{
			Object.defineProperty(this, fieldName, {
				get: () => this.data[fieldName],
				set: (newValue) => this.#setField(fieldName, newValue),
			});
		}

		this.onUpdate = {
			talking: this.#onUpdateTalking.bind(this),
			state: this.#onUpdateState.bind(this),
		};

		this.talkingStop = null;

		this.eventEmitter = new EventEmitter(this, 'UserModel');
	}

	#setField(fieldName, newValue)
	{
		const oldValue = this.data[fieldName];
		if (oldValue == newValue)
		{
			return;
		}
		this.data[fieldName] = newValue;

		if (Object.hasOwn(this.onUpdate, fieldName))
		{
			this.onUpdate[fieldName](newValue, oldValue);
		}

		this.eventEmitter.emit('changed', {
			user: this,
			fieldName,
			oldValue,
			newValue,
		});
	}

	#onUpdateTalking(talking)
	{
		if (!talking)
		{
			this.talkingStop = Date.now();
		}
	}

	#onUpdateState(newValue)
	{
		if (newValue !== UserState.Connected)
		{
			this.talking = false;
			this.screenState = false;
		}
	}

	wasTalkingAgo()
	{
		if (this.state !== UserState.Connected)
		{
			return Infinity;
		}

		if (this.talking)
		{
			return 0;
		}

		if (!this.talkingStop)
		{
			return Infinity;
		}

		return (Date.now() - this.talkingStop);
	}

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

	get isConnected()
	{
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
	}

	unsubscribe(event, handler)
	{
		this.eventEmitter.unsubscribe(event, handler);
	}
}

export class UserRegistry extends EventEmitter
{
	users;

	constructor()
	{
		super();
		this.setEventNamespace('BX.Call.UserRegistry');
		this.users = new Map();
	}

	/**
	 * @param {number} userId
	 * @returns {UserModel|null}
	 */
	get(userId)
	{
		return this.users.get(Number(userId)) || null;
	}

	/**
	 * @param {UserModel} user
	 */
	push(user)
	{
		if (!(user instanceof UserModel))
		{
			throw new TypeError('user should be instance of UserModel');
		}

		this.users.set(Number(user.id), user);

		user.subscribe('changed', this.#onUserChanged.bind(this));
		this.emit('userAdded', {
			user,
		});
	}

	#onUserChanged(event)
	{
		if (event.data.fieldName === 'order')
		{
			this.#sort();
		}
		this.emit('userChanged', event.data);
	}

	#sort()
	{
		this.users = new Map([...this.users].sort((a, b) => a[1].order - b[1].order));
	}
}
