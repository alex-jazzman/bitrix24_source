import { Event } from 'main.core';
import { EventEmitter } from 'main.core.events';

export const RICH_TEXT_FORM_BLOCKING_EVENT = 'EVENT-CRM-RTF-DISK-BLOCKING-01';
export const RichTextBlockingReason = Object.freeze({
	LOADING: 'loading',
	PREPARING: 'preparing',
	UPLOADING: 'uploading',
	WAITING_INSERTION: 'waiting-insertion',
	ERROR: 'error',
});
export type RichTextBlockingReasonValue = (
	typeof RichTextBlockingReason
)[keyof typeof RichTextBlockingReason];
export type UploadStateToken = {
	update: (reasons: RichTextBlockingReasonValue[]) => void,
	destroy: () => void,
};
type ControlState = {
	reasons: RichTextBlockingReasonValue[],
	sync: () => void,
};
type FormState = {
	form: HTMLFormElement | null,
	controls: Map<string, ControlState>,
	lastSignature: string,
	onSubmit: ((event: SubmitEvent) => void) | null,
	setLastSignature: (signature: string) => void,
};

const reasonOrder: RichTextBlockingReasonValue[] = Object.values(RichTextBlockingReason);
const formStates: WeakMap<HTMLFormElement, FormState> = new WeakMap();
function normalizeReasons(reasons: RichTextBlockingReasonValue[]): RichTextBlockingReasonValue[]
{
	const requested = new Set(Array.isArray(reasons) ? reasons : []);

	return reasonOrder.filter((reason): boolean => requested.has(reason));
}

function getAggregateReasons(state: FormState): RichTextBlockingReasonValue[]
{
	const aggregate: Set<RichTextBlockingReasonValue> = new Set();
	state.controls.forEach((control: ControlState): void => {
		control.reasons.forEach((reason): void => {
			aggregate.add(reason);
		});
	});

	return reasonOrder.filter((reason): boolean => aggregate.has(reason));
}

function publish(state: FormState, controlId: string): void
{
	const reasons = getAggregateReasons(state);
	const signature = reasons.join('|');
	if (signature === state.lastSignature)
	{
		return;
	}

	if (state.lastSignature !== '' && signature === '')
	{
		state.controls.forEach((control: ControlState): void => control.sync());
	}

	state.setLastSignature(signature);
	EventEmitter.emit(RICH_TEXT_FORM_BLOCKING_EVENT, {
		form: state.form,
		blocked: reasons.length > 0,
		reasons,
		controlId,
	});
}

function createState(form: HTMLFormElement | null): FormState
{
	const state: FormState = {
		form,
		controls: new Map(),
		lastSignature: '',
		onSubmit: null,
		setLastSignature(signature: string): void {
			this.lastSignature = signature;
		},
	};
	if (form !== null)
	{
		state.onSubmit = (event: SubmitEvent): void => {
			if (state.lastSignature !== '')
			{
				event.preventDefault();
				event.stopImmediatePropagation();

				return;
			}

			state.controls.forEach((control: ControlState): void => control.sync());
		};
		Event.bind(form, 'submit', state.onSubmit, true);
	}

	return state;
}
export class UploadStateCoordinator
{
	static register(
		form: HTMLFormElement | null,
		controlId: string,
		sync: () => void,
	): UploadStateToken
	{
		const state = form === null ? createState(null) : (formStates.get(form) ?? createState(form));
		if (form !== null && !formStates.has(form))
		{
			formStates.set(form, state);
		}

		const control: ControlState = { reasons: [], sync };
		state.controls.set(controlId, control);
		let active = true;

		return {
			update: (reasons: RichTextBlockingReasonValue[]): void => {
				if (!active)
				{
					return;
				}

				control.reasons = normalizeReasons(reasons);
				publish(state, controlId);
			},
			destroy: (): void => {
				if (!active)
				{
					return;
				}

				active = false;
				if (control.reasons.length > 0)
				{
					control.sync();
				}
				state.controls.delete(controlId);
				publish(state, controlId);
				if (form !== null && state.controls.size === 0)
				{
					const onSubmit = state.onSubmit;
					if (onSubmit !== null)
					{
						Event.unbind(form, 'submit', onSubmit, true);
					}
					formStates.delete(form);
				}
			},
		};
	}
}
