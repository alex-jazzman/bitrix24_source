import { Event } from 'main.core';
import { FocusNavigator } from 'ui.a11y';
import { toConditionsKey, isConditionsActive } from './conditions';
import { findOriginRecord } from './record-matcher';

export class OriginActivityNavigator
{
	#manager;
	#notify;
	#root;
	#target = null;
	#unsubscribe = null;
	#listeners = [];
	#page = null;
	#scroll = null;
	#frame = null;

	constructor({ manager, notify, root = document })
	{
		this.#manager = manager;
		this.#notify = notify;
		this.#root = root;
	}

	show(activityId)
	{
		if (!Number.isInteger(activityId) || activityId <= 0)
		{
			return;
		}
		this.#stop();
		const history = this.#manager.getHistory();
		const target = {
			activityId,
			key: toConditionsKey(history.getConditionsSnapshot()),
			autoScroll: true,
			source: FocusNavigator.getActiveElement(this.#root),
		};
		this.#target = target;
		this.#unsubscribe = history.subscribeConditionsApplied(() => {
			if (target.key !== toConditionsKey(history.getConditionsSnapshot()))
			{
				this.#stop();
			}
		});
		this.#bindInput(target);
		void this.#search(target);
	}

	destroy()
	{
		this.#stop();
	}

	async #search(target)
	{
		const history = this.#manager.getHistory();
		while (this.#target === target)
		{
			const record = findOriginRecord({
				schedule: this.#manager.getSchedule(),
				fixedHistory: this.#manager.getFixedHistory(),
				history,
			}, target.activityId);
			if (record)
			{
				if (target.autoScroll)
				{
					const wrapper = record.getWrapper();
					const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
					if (wrapper && !reducedMotion)
					{
						this.#watchScroll(wrapper);
					}
					wrapper?.scrollIntoView({
						block: 'center',
						behavior: reducedMotion ? 'instant' : 'smooth',
					});
					if (wrapper && FocusNavigator.getActiveElement(this.#root) === target.source)
					{
						FocusNavigator.focusContainer(wrapper, { preventScroll: true });
					}
				}
				if (!this.#scroll)
				{
					this.#stop();
				}

				return;
			}

			const pending = history.getPendingPage?.();
			if (pending)
			{
				try
				{
					// eslint-disable-next-line no-await-in-loop
					await pending;
				}
				catch
				{
					this.#finish(target, 'CRM_TIMELINE_ORIGIN_ACTIVITY_LOAD_ERROR');

					return;
				}
				continue;
			}

			if (!history.isLoadingEnabled())
			{
				this.#finish(target, isConditionsActive(history.getConditionsSnapshot())
					? 'CRM_TIMELINE_ORIGIN_ACTIVITY_NOT_FOUND_FILTERED'
					: 'CRM_TIMELINE_ORIGIN_ACTIVITY_NOT_FOUND');

				return;
			}

			try
			{
				if (!this.#page)
				{
					this.#page = history.loadNextPage().finally(() => {
						this.#page = null;
					});
				}
				// eslint-disable-next-line no-await-in-loop
				await this.#page;
			}
			catch
			{
				this.#finish(target, 'CRM_TIMELINE_ORIGIN_ACTIVITY_LOAD_ERROR');

				return;
			}
		}
	}

	#finish(target, key)
	{
		if (this.#target === target)
		{
			this.#stop();
			this.#notify(key);
		}
	}

	#watchScroll(wrapper)
	{
		const containers = new Set([wrapper.ownerDocument.scrollingElement]);
		for (let node = wrapper.parentElement; node; node = node.parentElement)
		{
			if (node.scrollHeight > node.clientHeight || node.scrollWidth > node.clientWidth)
			{
				containers.add(node);
			}
		}
		containers.delete(null);
		this.#scroll = [...containers];
		let positions = this.#scroll.map((node) => [node.scrollLeft, node.scrollTop]);
		const started = performance.now();
		let lastMovement = started;
		let firstFrame = true;
		const check = () => {
			const now = performance.now();
			const current = this.#scroll.map((node) => [node.scrollLeft, node.scrollTop]);
			if (firstFrame || current.some(([x, y], index) => x !== positions[index][0] || y !== positions[index][1]))
			{
				firstFrame = false;
				lastMovement = now;
				positions = current;
			}
			if (now - lastMovement >= 150 || now - started >= 5000)
			{
				this.#stop();

				return;
			}
			this.#frame = requestAnimationFrame(check);
		};
		this.#frame = requestAnimationFrame(check);
	}

	#stop()
	{
		if (this.#frame !== null)
		{
			cancelAnimationFrame(this.#frame);
			this.#frame = null;
		}
		this.#scroll?.forEach((node) => node.scrollTo({
			left: node.scrollLeft, top: node.scrollTop, behavior: 'instant',
		}));
		this.#scroll = null;
		this.#target = null;
		this.#unsubscribe?.();
		this.#unsubscribe = null;
		this.#listeners.forEach(([name, handler]) => Event.unbind(this.#root, name, handler, true));
		this.#listeners = [];
	}

	#bindInput(target)
	{
		const currentTarget = target;
		const disable = () => {
			currentTarget.autoScroll = false;
			if (this.#scroll)
			{
				this.#stop();
			}
		};

		const keydown = (event) => {
			if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']
				.includes(event.key))
			{
				disable();
			}
		};

		const mousedown = (event) => {
			const documentElement = this.#root.ownerDocument?.documentElement ?? this.#root.documentElement;
			if (documentElement && (event.clientX >= documentElement.clientWidth
				|| event.clientY >= documentElement.clientHeight))
			{
				disable();
			}
		};
		this.#listeners = [['wheel', disable], ['touchmove', disable], ['keydown', keydown], ['mousedown', mousedown]];
		this.#listeners.forEach(([name, handler]) => Event.bind(this.#root, name, handler, true));
	}
}
