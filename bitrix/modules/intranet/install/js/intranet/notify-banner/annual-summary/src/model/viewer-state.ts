import {
	type AvatarDto,
	type GiftDto,
	type MetricDto,
	type ReadySummaryDto,
	type WelcomeDto,
} from './web-contract';

export type ViewerScreen = { kind: 'welcome'; data: WelcomeDto }
	| { kind: 'metric'; data: MetricDto }
	| { kind: 'avatar'; data: AvatarDto }
	| { kind: 'gift'; data: GiftDto };

export type MoveReason = 'manual' | 'auto';
export type MoveDirection = 'next' | 'previous';
export type ViewerChange = {
	kind: 'open' | 'move' | 'close';
	reason?: MoveReason;
	index: number;
	screen: ViewerScreen | null;
};

export class ViewerState
{
	#screens: ViewerScreen[] = [];
	#index = -1;
	#listeners = new Set<(change: ViewerChange) => void>();

	get screens(): readonly ViewerScreen[]
	{
		return this.#screens;
	}

	get index(): number
	{
		return this.#index;
	}

	get currentScreen(): ViewerScreen | null
	{
		return this.#screens[this.#index] ?? null;
	}

	get isOpen(): boolean
	{
		return this.#index >= 0;
	}

	open(dto: ReadySummaryDto): void
	{
		this.#screens = [
			{ kind: 'welcome', data: dto.welcome },
			...dto.cards.map((card): ViewerScreen => ({ kind: 'metric', data: card })),
			...(dto.avatars ?? [dto.avatar]).map((avatar): ViewerScreen => ({ kind: 'avatar', data: avatar })),
			{ kind: 'gift', data: dto.gift },
		];
		this.#index = 0;
		this.#emit('open');
	}

	move(direction: MoveDirection, reason: MoveReason): boolean
	{
		if (!this.isOpen)
		{
			return false;
		}

		const target = this.#index + (direction === 'next' ? 1 : -1);
		if (target < 0 || target >= this.#screens.length)
		{
			return false;
		}

		this.#index = target;
		this.#emit('move', reason);

		return true;
	}

	close(): void
	{
		if (!this.isOpen)
		{
			return;
		}

		this.#screens = [];
		this.#index = -1;
		this.#emit('close');
	}

	subscribe(listener: (change: ViewerChange) => void): () => void
	{
		this.#listeners.add(listener);

		return () => this.#listeners.delete(listener);
	}

	#emit(kind: ViewerChange['kind'], reason?: MoveReason): void
	{
		const change = { kind, reason, index: this.#index, screen: this.currentScreen };
		for (const listener of this.#listeners)
		{
			listener(change);
		}
	}
}
