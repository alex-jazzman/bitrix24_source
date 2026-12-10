import { Type } from 'main.core';
import { type SettingsPresentation } from '../../infrastructure/service/settings/types';

export type SaveReservation = Readonly<{
	eventId: string,
}>;

type SavedSnapshot = Readonly<{
	presentation: SettingsPresentation,
	cutoff: number,
}>;

let nextInstanceNumber = 0;

export class RefreshCoordinator
{
	#read: () => Promise<SettingsPresentation>;
	#apply: ((presentation: SettingsPresentation) => void) | null = null;
	#instanceId = `${Math.random().toString(36).slice(2)}_${++nextInstanceNumber}`;
	#nextEventNumber = 0;
	#ownEventIds = new Set<string>();
	#draftIds = new Set<string>();
	#saves = new Map<SaveReservation, number | null>();
	#externalSeq = 0;
	#coveredSeq = 0;
	#interactionEpoch = 0;
	#appliedVersion = 0;
	#deadline = 0;
	#timer: number | null = null;
	#reading = false;
	#reconcilePending = false;
	#retryCount = 0;
	#retryBlocked = false;
	#savedSnapshot: SavedSnapshot | null = null;
	#disposed = false;

	constructor(read: () => Promise<SettingsPresentation>)
	{
		this.#read = read;
	}

	setApplyPresentation(apply: (presentation: SettingsPresentation) => void): void
	{
		this.#apply = apply;
		this.#flush();
	}

	onSignal(eventId: string | null): void
	{
		if (this.#disposed || (eventId !== null && this.#ownEventIds.has(eventId)))
		{
			return;
		}

		this.#externalSeq++;
		this.#deadline = Date.now() + 3000;
		this.#retryCount = 0;
		this.#retryBlocked = false;
		this.#schedule();
	}

	beginDraft(id: string): void
	{
		if (!this.#disposed && !this.#draftIds.has(id))
		{
			this.#draftIds.add(id);
			this.#interactionEpoch++;
			this.#clearTimer();
		}
	}

	endDraft(id: string): void
	{
		if (this.#draftIds.delete(id))
		{
			this.#flush();
		}
	}

	createEventId(): string
	{
		const eventId = `${this.#instanceId}_${++this.#nextEventNumber}`;
		this.#ownEventIds.add(eventId);

		return eventId;
	}

	reserveSave(eventId: string): SaveReservation
	{
		const reservation: SaveReservation = { eventId };
		this.#saves.set(reservation, null);
		this.#interactionEpoch++;
		this.#clearTimer();

		return reservation;
	}

	sentSave(reservation: SaveReservation): number
	{
		const cutoff = this.#externalSeq;
		this.#saves.set(reservation, cutoff);

		return cutoff;
	}

	cancelSave(reservation: SaveReservation): void
	{
		this.#saves.delete(reservation);
		this.#flush();
	}

	finishSave(reservation: SaveReservation, presentation: SettingsPresentation | null): void
	{
		if (!this.#saves.has(reservation) || this.#disposed)
		{
			return;
		}
		const cutoff = this.#saves.get(reservation) ?? 0;
		this.#saves.delete(reservation);

		if (presentation === null)
		{
			const hadExternalDirty = this.#externalSeq > this.#coveredSeq;
			this.#reconcilePending = true;
			if (!hadExternalDirty)
			{
				this.#deadline = Date.now() + 3000;
			}
			this.#retryBlocked = false;
		}
		else
		{
			this.#coveredSeq = Math.max(this.#coveredSeq, cutoff);
			this.#savedSnapshot = { presentation, cutoff };
		}

		this.#flush();
	}

	dispose(): void
	{
		this.#disposed = true;
		this.#clearTimer();
		this.#draftIds.clear();
		this.#saves.clear();
		this.#apply = null;
	}

	#hasBarrier(): boolean
	{
		return this.#draftIds.size > 0 || this.#saves.size > 0;
	}

	#isDirty(): boolean
	{
		return this.#externalSeq > this.#coveredSeq || this.#reconcilePending;
	}

	#clearTimer(): void
	{
		if (this.#timer !== null)
		{
			window.clearTimeout(this.#timer);
			this.#timer = null;
		}
	}

	#flush(): void
	{
		if (this.#disposed || this.#hasBarrier() || this.#apply === null)
		{
			return;
		}

		if (this.#savedSnapshot !== null)
		{
			const snapshot = this.#savedSnapshot;
			this.#savedSnapshot = null;
			if (this.#externalSeq <= snapshot.cutoff)
			{
				this.#apply(snapshot.presentation);
				this.#appliedVersion++;
			}
		}

		this.#schedule();
	}

	#schedule(): void
	{
		this.#clearTimer();
		if (this.#disposed || this.#hasBarrier() || this.#reading || !this.#isDirty() || this.#retryBlocked)
		{
			return;
		}

		const remaining = Math.max(0, this.#deadline - Date.now());
		this.#timer = window.setTimeout(() => {
			this.#timer = null;
			void this.#startRead();
		}, remaining);
	}

	async #startRead(): Promise<void>
	{
		if (this.#disposed || this.#hasBarrier() || this.#reading || this.#apply === null)
		{
			return;
		}

		this.#reading = true;
		const seq = this.#externalSeq;
		const interactionEpoch = this.#interactionEpoch;
		const appliedVersion = this.#appliedVersion;
		try
		{
			const presentation = await this.#read();
			if (
				!this.#disposed
				&& !this.#hasBarrier()
				&& seq === this.#externalSeq
				&& interactionEpoch === this.#interactionEpoch
				&& appliedVersion === this.#appliedVersion
			)
			{
				this.#apply?.(presentation);
				this.#appliedVersion++;
				this.#coveredSeq = seq;
				this.#reconcilePending = false;
				this.#retryCount = 0;
			}
		}
		catch (error)
		{
			if (!this.#disposed && seq === this.#externalSeq)
			{
				const accessDenied = this.#isAccessDenied(error);
				if (!accessDenied && this.#retryCount === 0)
				{
					this.#retryCount = 1;
					this.#deadline = Date.now() + 3000;
				}
				else
				{
					this.#retryBlocked = true;
				}
			}
		}
		finally
		{
			this.#reading = false;
			this.#flush();
		}
	}

	#isAccessDenied(error: unknown): boolean
	{
		if (!Type.isObject(error))
		{
			return false;
		}

		const failure = error as { status?: unknown, code?: unknown, errors?: unknown };

		return failure.status === 403
			|| failure.code === 'ACCESS_DENIED'
			|| (Array.isArray(failure.errors) && failure.errors.some((entry: unknown) => (
				Type.isObject(entry) && (entry as { code?: unknown }).code === 'ACCESS_DENIED'
			)))
		;
	}
}
