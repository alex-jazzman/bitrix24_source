import { EventEmitter } from 'main.core.events';

const rowQueues = new Map();

export function resolveFavoriteTarget(star)
{
	return star.getAttribute('aria-pressed') !== 'true';
}

/**
 * A row keeps a single request on its way, so the server stores the clicks of the row in their
 * order. A click only changes the desired state; the next request carries it once the server
 * has answered the previous one.
 */
class RowFavoriteQueue
{
	#id;
	#confirmed;
	#desired;
	#inFlight = false;
	#context = null;
	#drained;
	#release = null;

	constructor(id, confirmed)
	{
		this.#id = id;
		this.#confirmed = confirmed;
		this.#desired = confirmed;
		this.#drained = new Promise((resolve) => {
			this.#release = resolve;
		});
	}

	toggle(target, context)
	{
		this.#desired = target;
		this.#context = context;

		context.applyToStar(context.star, target);
		this.#say(target ? context.messages.added : context.messages.removed);

		if (!this.#inFlight)
		{
			this.#send();
		}

		return this.#drained;
	}

	#send()
	{
		const sent = this.#desired;
		this.#inFlight = true;

		return this.#context.ajax.runAction('mail.api.message.setFavoriteState', {
			data: { id: this.#id, isFavorite: sent ? 'Y' : 'N' },
		}).then(
			() => this.#onStored(sent),
			() => this.#onRefused(),
		);
	}

	#onStored(sent)
	{
		this.#inFlight = false;
		this.#confirmed = sent;

		try
		{
			// announced only once the state is stored, so a listener counting favorites never
			// counts a state the server has rejected
			EventEmitter.emit('BX.Mail.Favorites:onChange', { id: this.#id, isFavorite: sent });
		}
		finally
		{
			if (this.#desired === this.#confirmed)
			{
				this.#forget();
			}
			else
			{
				this.#send();
			}
		}
	}

	#onRefused()
	{
		this.#inFlight = false;
		this.#forget();

		this.#context.applyToStar(this.#context.star, this.#confirmed);
		this.#say(this.#context.messages.error);
	}

	#forget()
	{
		if (rowQueues.get(this.#id) === this)
		{
			rowQueues.delete(this.#id);
		}

		this.#release();
	}

	#say(text)
	{
		if (text)
		{
			this.#context.announce(text);
		}
	}
}

export function toggleFavoriteOnServer({ star, ajax, applyToStar, announce, messages = {} })
{
	const id = star.getAttribute('data-favorite-id');
	if (!id)
	{
		return Promise.resolve();
	}

	const target = resolveFavoriteTarget(star);
	let queue = rowQueues.get(id);
	if (!queue)
	{
		queue = new RowFavoriteQueue(id, !target);
		rowQueues.set(id, queue);
	}

	return queue.toggle(target, { star, ajax, applyToStar, announce, messages });
}
