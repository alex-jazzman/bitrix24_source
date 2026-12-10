jn.define('call/calls/users', (require, exports, module) => {

	let UserModel = function(config) {
		this.data = {
			id: BX.prop.getInteger(config, 'id', 0),
			firstName: BX.prop.getString(config, 'firstName', ''),
			lastName: BX.prop.getString(config, 'lastName', ''),
			name: BX.prop.getString(config, 'name', ''),
			avatar: BX.prop.getString(config, 'avatar', ''),
			gender: BX.prop.getString(config, 'gender', ''),
			workPosition: BX.prop.getString(config, 'workPosition', ''),
			extranet: BX.prop.getBoolean(config, 'extranet', false),
			invited: BX.prop.getBoolean(config, 'invited', false),
			lastActivityDate: BX.prop.getString(config, 'lastActivityDate', ''),
			state: BX.prop.getString(config, 'state', BX.Call.UserState.Idle),
			talking: BX.prop.getBoolean(config, 'talking', false),
			cameraState: BX.prop.getBoolean(config, 'cameraState', false),
			videoPaused: BX.prop.getBoolean(config, 'videoPaused', false),
			microphoneState: BX.prop.getBoolean(config, 'microphoneState', true),
			screenState: BX.prop.getBoolean(config, 'screenState', false),
			floorRequestState: BX.prop.getBoolean(config, 'floorRequestState', false),
			permissionToSpeak: BX.prop.getBoolean(config, 'permissionToSpeak', false),
			localUser: BX.prop.getBoolean(config, 'localUser', false),
			centralUser: BX.prop.getBoolean(config, 'centralUser', false),
			presenter: BX.prop.getBoolean(config, 'presenter', false),
			order: BX.prop.getInteger(config, 'order', false),
			index: BX.prop.getInteger(config, 'index', false),

			// QoS fields (Phase 1): populated from incoming QoSState (DTO-01).
			// Default to neutral — no QoS signal = neutral antenna (ERR-001 / AC-017).
			// qosSource distinguishes server delivery from local diagnostic (Phase 3).
			qosState: BX.prop.getString(config, 'qosState', 'neutral'),
			qosReason: BX.prop.getString(config, 'qosReason', 'none'),
			qosSource: BX.prop.getString(config, 'qosSource', 'server'),
			// Transient UI flag: when true the 'bad' antenna shows its text label; it
			// auto-collapses to the icon-only badge after a timeout managed by
			// CallLayout.setUserQosState. Not part of the server DTO.
			qosLabelExpanded: BX.prop.getBoolean(config, 'qosLabelExpanded', false),
		};

		for (var fieldName in this.data)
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
			microphoneState: this._onUpdateMicrophoneState.bind(this),
		};

		this.talkingStop = null;

		/**
		 * Monotonic counter tick of the cameraState false->on transition; null until observed.
		 * @type {number|null}
		 */
		this.videoOnAt = null;

		/**
		 * Last camera state reported by the signaling layer (Call::onUserCameraState).
		 * null means no camera signal has ever arrived for this participant (transports that never
		 * emit an incoming camera state), so only the stream can say anything about the camera.
		 * It is one of the two inputs of `cameraState`, which is their UNION: `true` turns the
		 * camera on even without a subscribed stream (participants beyond the visible page), while
		 * `false` only turns it off when there is no video stream either.
		 * @type {boolean|null}
		 */
		this.cameraSignal = null;

		/**
		 * True while a camera off->on edge is owed: it was observed during a reconnect at a moment
		 * when `cameraSignal` was still null, so the flag rested on the video stream alone and the
		 * edge could just as well have been the media being re-created (ADR G16). The stamp is
		 * deferred rather than dropped — the first camera report redeems it. See rule R3 of the
		 * camera invariant on CallLayout#applyEffectiveCameraState; CallLayout#applyCameraState is
		 * the only writer.
		 * @type {boolean}
		 */
		this.videoOnSuppressed = false;

		/**
		 * Monotonic counter tick of the talking false->true transition; null while not talking.
		 * @type {number|null}
		 */
		this.talkingStart = null;

		this.eventEmitter = new JNEventEmitter();
	};

	UserModel.Event = {
		Changed: 'changed',
	};

	UserModel.prototype._getField = function(fieldName) {
		return function() {
			return this.data[fieldName];
		};
	};

	UserModel.prototype._setField = function(fieldName) {
		return function(newValue) {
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

			this.eventEmitter.emit(UserModel.Event.Changed, [{
				user: this,
				fieldName: fieldName,
				oldValue: oldValue,
				newValue: newValue,
			}]);
		};
	};

	UserModel.prototype._onUpdateTalking = function(talking) {
		if (talking)
		{
			this.floorRequestState = false;
		}
		else
		{
			this.talkingStop = (new Date()).getTime();
			this.talkingStart = null;
		}
	};

	UserModel.prototype._onUpdateState = function(newValue) {
		if (newValue != BX.Call.UserState.Connected)
		{
			this.talking = false;
			this.screenState = false;
			this.floorRequestState = false;
		}

		// The camera is reset only when the participant leaves the DISPLAYED set, which is
		// Connected OR Connecting (CallLayout.getDisplayedUsers). A Connected -> Connecting
		// reconnect blip keeps the tile on screen with its subscribed stream untouched and no
		// repeated setVideoStream, so dropping the camera there would paint an avatar over live
		// video for good.
		if (newValue != BX.Call.UserState.Connected && newValue != BX.Call.UserState.Connecting)
		{
			// A participant that is no longer displayed broadcasts nothing: a camera flag surviving
			// the disconnect would keep the tile in the V1 video block (and would be read by the
			// leave handling) after the media is long gone. The signal is dropped as well, so a
			// re-join starts from whatever the transport reports next.
			// This is only HALF of the reset. `cameraState` is derived from `cameraSignal` AND the
			// layout's `videoStreams[id]` (see the camera invariant on
			// CallLayout#applyEffectiveCameraState, rule R2), and the second input is out of reach
			// from here — CallLayout.setUserState drops it in the same step. Do not turn this into
			// the sole reset point: a stale stream left behind resurrects the camera on the re-join.
			this.cameraState = false;
			this.cameraSignal = null;
			this.videoOnAt = null;
			// Reset with the rest of the camera state (R3): an edge owed to a participant that is
			// gone must not be redeemed by the first camera report after the re-join.
			this.videoOnSuppressed = false;
		}
	};

	UserModel.prototype._onUpdateMicrophoneState = function(isMicrophoneOn) {
		if (!isMicrophoneOn)
		{
			this.talking = false;
		}
	};

	UserModel.prototype.wasTalkingAgo = function() {
		if (this.state != BX.Call.UserState.Connected)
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

	UserModel.prototype.getDescription = function() {
		if (this.data.invited && !this.data.lastActivityDate)
		{
			return BX.message('MOBILE_CALL_INVITATION_NOT_ACCEPTED');
		}

		if (this.data.workPosition)
		{
			return this.data.workPosition;
		}

		if (this.data.extranet)
		{
			return BX.message('MOBILE_CALL_EXTRANET_USER');
		}

		return BX.message('MOBILE_CALL_EMPLOYEE');
	};

	UserModel.prototype.subscribe = function(event, handler) {
		this.eventEmitter.on(event, handler);
	};

	UserModel.prototype.unsubscribe = function(event, handler) {
		this.eventEmitter.off(event, handler);
	};

	var UserRegistry = function(config) {
		/** @var {UserModel[]} this.users */
		this.users = BX.prop.getArray(config, 'users', []);

		this.eventEmitter = new JNEventEmitter();
		this._sort();
	};

	UserRegistry.Event = {
		UserAdded: 'userAdded',
		UserChanged: 'userChanged',
	};

	UserRegistry.prototype.subscribe = function(eventName, handler) {
		this.eventEmitter.on(eventName, handler);
	};

	/**
	 *
	 * @param {int} userId
	 * @returns {UserModel|null}
	 */
	UserRegistry.prototype.get = function(userId) {
		for (var i = 0; i < this.users.length; i++)
		{
			if (this.users[i].id == userId)
			{
				return this.users[i];
			}
		}
		return null;
	};

	UserRegistry.prototype.push = function(user) {
		if (!(user instanceof UserModel))
		{
			throw Error('user should be instance of UserModel');
		}

		// The order of `users` is a durable ranking order owned by the ranker (ASM-01): the
		// local user stays at index 0 and every other participant is placed incrementally by
		// insertUser / the V1 resting base. Re-sorting by join `order` on push would revert a
		// participant that speech previously promoted back to its join position, so the new
		// participant is simply appended and positioned later by insertUser / V1.
		this.users.push(user);
		user.subscribe(UserModel.Event.Changed, this._onUserChanged.bind(this));
		this.eventEmitter.emit(UserRegistry.Event.UserAdded, [{
			user: user,
		}]);
	};

	UserRegistry.prototype._onUserChanged = function(event) {
		this.eventEmitter.emit(UserRegistry.Event.UserChanged, [event.data]);
	};

	UserRegistry.prototype._sort = function() {
		this.users = this.users.sort(function(a, b) {
			return a.order - b.order;
		});
	};

	module.exports = {
		UserModel,
		UserRegistry,
	};
});
