import { Type } from 'main.core';
import { PullClient } from 'pull.client';

// Work that does not exist in the combat circuit: there the subscription is raised by the
// `pull` prolog of the portal page, and for a zero user it is not raised at all. So the public page
// raises its own client, with the channel configuration the server put into the mount data
// (`pullConfig`).
//
// The configuration is passed into `start()` as a plain object on purpose: the client then keeps it
// as is and asks the server for nothing (`pull.config.get` is a method for an authorized caller and
// would be refused). The same reason forbids `extendWatch` here - no tags are ever queued.
const MODULE_ID = 'note';

// The only message the public circuit listens to. The link record id travels in the payload as a service
// field and is NOT compared: the client is not given that id (the mount payload does not hand it over), and
// the subscription runs over the channel tag the server built from the same id - a command addressed
// elsewhere does not arrive here. The command of one's own channel is a sufficient condition.
export const PUBLIC_REVOKE_COMMAND = 'externalAccessRevoked';

function isUsableConfig(config: mixed): boolean
{
	return Type.isPlainObject(config)
		&& Type.isPlainObject(config.server)
		&& Type.isPlainObject(config.channels)
		&& Object.keys(config.channels).length > 0
	;
}

export class PublicPullSubscription
{
	#config: Object | null = null;
	#onRevoked: () => void;
	#client: Object | null = null;
	#unsubscribe: (() => void) | null = null;

	constructor({ pullConfig, onRevoked }: {
		pullConfig: mixed,
		onRevoked: () => void,
	})
	{
		this.#config = isUsableConfig(pullConfig) ? pullConfig : null;
		this.#onRevoked = Type.isFunction(onRevoked) ? onRevoked : () => {};
	}

	// Without a configuration there is simply no live channel: the `pull` module can be switched off
	// on the portal, and then the visitor reads the base without live updates instead of seeing an
	// error. The revoke still closes the access on the server side at his next request.
	hasChannel(): boolean
	{
		return this.#config !== null;
	}

	start(): void
	{
		if (this.#client || !this.#config)
		{
			return;
		}

		const config = this.#config;

		this.#client = new PullClient({
			serverEnabled: true,
			// An anonymous reader: there is no account behind the page, so there is no storage of
			// the pull client either (it is keyed by the user) and no session to restore.
			userId: 0,
			skipStorageInit: true,
			skipCheckRevision: true,
			// Must match the configuration handed over, otherwise the client considers it stale and
			// goes to the server for a fresh one.
			configTimestamp: Number(config.server.config_timestamp) || 0,
		});

		this.#unsubscribe = this.#client.subscribe({
			type: PullClient.SubscriptionType.Server,
			moduleId: MODULE_ID,
			callback: (data) => {
				if (data?.command === PUBLIC_REVOKE_COMMAND)
				{
					this.#onRevoked();
				}
			},
		});

		// A shallow copy: `start()` deletes the service key from the object it is given.
		const startResult = this.#client.start({ ...config, skipReconnectToLastSession: true });
		if (Type.isObject(startResult) && Type.isFunction(startResult.catch))
		{
			// A push server that did not answer is not the visitor's business and not an error of
			// the page: he keeps reading, only without live updates.
			startResult.catch(() => {});
		}
	}

	stop(): void
	{
		if (Type.isFunction(this.#unsubscribe))
		{
			this.#unsubscribe();
		}

		this.#unsubscribe = null;

		if (this.#client)
		{
			this.#client.stop(PullClient.CloseReasons.MANUAL, 'public circuit unmounted');
			this.#client = null;
		}
	}
}
