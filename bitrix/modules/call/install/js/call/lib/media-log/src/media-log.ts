import { Text, Type } from 'main.core';

import { MediaLogLevel } from './const';
import { describeConstraints, describeDevice, hashFnv1a } from './device-hash';
import { RecordBuffer } from './record-buffer';
import { limitStrings } from './record-limit';
import { Throttle } from './throttle';
import {
	type DeviceDescription,
	type ErrorDescription,
	type MediaLogContext,
	type MediaLogEntry,
	type MediaLogRecord,
	type MediaLogSink,
} from './types';

const UNKNOWN_ERROR_NAME = 'UnknownError';

export class MediaLogService
{
	#buffer: RecordBuffer = new RecordBuffer();
	#throttle: Throttle = new Throttle();
	#sinks: MediaLogSink[] = [];
	#context: Partial<MediaLogContext> = {};
	#releasedContext: Partial<MediaLogContext> | null = null;
	#isCollecting: boolean = true;
	#isConsoleMirrorEnabled: () => boolean = () => false;
	#deviceSalt: string = Text.getRandom(16);

	write(entry: MediaLogEntry): void
	{
		try
		{
			// the context of the moment of writing: a record kept in the buffer past the end of its call
			// must not take on the context of the next one
			const record: MediaLogRecord = {
				...this.#contextOfWriting(),
				...limitStrings(entry),
				level: entry.level ?? MediaLogLevel.Info,
				ts: Type.isNumber(entry.ts) ? entry.ts : Date.now(),
			};

			this.#mirrorToConsole(record);
			if (!this.#isCollecting)
			{
				return;
			}

			const admitted = this.#throttle.admit(record);
			if (admitted)
			{
				this.#buffer.push(admitted);
				this.#flush();
			}
		}
		catch
		{
			// logging must never break the call
		}
	}

	attachSink(sink: MediaLogSink): () => void
	{
		this.#sinks.push(sink);
		this.#flush();

		return () => {
			const index = this.#sinks.indexOf(sink);
			if (index !== -1)
			{
				this.#sinks.splice(index, 1);
			}
		};
	}

	requeue(records: MediaLogRecord[]): void
	{
		if (!this.#isCollecting || !Array.isArray(records) || records.length === 0)
		{
			return;
		}

		this.#buffer.unshiftAll(records);
		this.#flush();
	}

	setContext(context: Partial<MediaLogContext>): void
	{
		this.#releasedContext = null;
		this.#context = { ...this.#context, ...context };
	}

	/**
	 * Called by the engine whose call ends. Records written later, until the next call sets its context,
	 * are late echoes of the ended call (a device released after hangup): they keep its context, marked
	 * with `callEnded`, and never take on the next call's. The context of another, newer call (a transfer
	 * to a child call) is left in place.
	 */
	releaseContext(callUuid: string): void
	{
		if (this.#context.callUuid === callUuid)
		{
			this.#releasedContext = this.#context;
			this.#context = {};
		}
	}

	/**
	 * Called where a new call starts, before its lobby and join write anything: the late echoes of an ended
	 * call stop here, so the new call's records go without a context until it sets its own. The context of
	 * a call still in progress is left in place.
	 */
	beginCall(): void
	{
		this.#releasedContext = null;
	}

	setRouteAvailable(available: boolean): void
	{
		if (available)
		{
			this.resumeCollecting();

			return;
		}

		this.#isCollecting = false;
		this.#buffer.clear();
	}

	resumeCollecting(): void
	{
		this.#isCollecting = true;
	}

	setConsoleMirror(isEnabled: () => boolean): void
	{
		this.#isConsoleMirrorEnabled = isEnabled;
	}

	describeDevice(infoOrTrack: MediaDeviceInfo | MediaStreamTrack): DeviceDescription
	{
		try
		{
			return describeDevice(infoOrTrack, this.#deviceSalt);
		}
		catch
		{
			return { label: '', deviceId: '', groupId: '' };
		}
	}

	describeDeviceId(deviceId: unknown): string
	{
		try
		{
			return hashFnv1a(Type.isString(deviceId) ? deviceId : '', this.#deviceSalt);
		}
		catch
		{
			return '';
		}
	}

	// media constraints as JSON, with device and group ids hashed
	describeConstraints(constraints: unknown): string
	{
		try
		{
			return describeConstraints(constraints, this.#deviceSalt);
		}
		catch
		{
			return '';
		}
	}

	describeError(error: unknown): ErrorDescription
	{
		if (Type.isString(error))
		{
			return { name: UNKNOWN_ERROR_NAME, message: error, constraint: null };
		}

		const source = (error ?? {}) as { name?: unknown, message?: unknown, constraint?: unknown };

		return {
			name: Type.isStringFilled(source.name) ? source.name : UNKNOWN_ERROR_NAME,
			message: Type.isString(source.message) ? source.message : '',
			constraint: Type.isString(source.constraint) ? source.constraint : null,
		};
	}

	#contextOfWriting(): Record<string, unknown>
	{
		if (this.#releasedContext === null)
		{
			return this.#context;
		}

		return { ...this.#releasedContext, callEnded: true };
	}

	#flush(): void
	{
		const sink = this.#sinks[this.#sinks.length - 1];
		if (!sink)
		{
			return;
		}

		this.#buffer.drain().forEach((record) => {
			try
			{
				sink.deliver({ ...this.#context, ...record });
			}
			catch
			{
				// a failing sink must not affect the caller
			}
		});
	}

	#mirrorToConsole(record: MediaLogRecord): void
	{
		if (!this.#isConsoleMirrorEnabled())
		{
			return;
		}

		switch (record.level)
		{
			case MediaLogLevel.Error:
				console.error('[MediaLog]', record);
				break;
			case MediaLogLevel.Warning:
				// eslint-disable-next-line no-console
				console.warn('[MediaLog]', record);
				break;
			default:
				// eslint-disable-next-line no-console
				console.log('[MediaLog]', record);
		}
	}
}

export const MediaLog = new MediaLogService();
