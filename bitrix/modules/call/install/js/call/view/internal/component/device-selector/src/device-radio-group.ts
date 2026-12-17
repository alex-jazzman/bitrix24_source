import { Dom, Event, Loc } from 'main.core';

export type DeviceInfo = {
	deviceId: string;
	label: string;
};

type DeviceFocusZone = {
	activate(): void;
	deactivate(): void;
};

type CreateDeviceFocusZone = (
	container: HTMLElement,
	focusInStrategy: () => HTMLElement | null,
) => DeviceFocusZone;

type DeviceRadioGroupOptions = {
	deviceList?: DeviceInfo[];
	selectedDevice?: string;
	ariaLabel?: string | null;
	createFocusZone?: CreateDeviceFocusZone | null;
	reselectable?: boolean;
	onSelect?: ((deviceId: string) => void) | null;
};

type DeviceRadioGroupCallbacks = {
	onSelect: ((deviceId: string) => void) | null;
};

type DeviceRadioItem = {
	deviceId: string;
	root: HTMLElement;
	icon: HTMLElement;
};

/**
 * Radio group semantics over the device list of a single column.
 * Owns the selected state and the only entry point of its change:
 * a user pick notifies the owner, an external confirmation stays silent.
 * A reselectable group also notifies a pick of the device that is already selected: that is how the
 * user applies again a device that came back under the same id.
 *
 * Focus movement inside the group belongs to the accessibility facade: the owner passes
 * a factory, the group never sets tabindex on its items by itself.
 *
 * Blocking is not its concern: picking a device is not the same as turning it on, so the list
 * stays alive while the column is blocked and the block stops at the switch and the slider.
 *
 * The name is a required input: the visible column label already names the switch, and one label
 * cannot name two different controls. A group left unnamed is reported and still rendered - a
 * nameless list is an accessibility defect, a missing device list is a broken call screen.
 */
export class DeviceRadioGroup
{
	deviceList: DeviceInfo[];
	selectedDevice: string;
	ariaLabel: string;
	createFocusZone: CreateDeviceFocusZone | null;
	reselectable: boolean;
	callbacks: DeviceRadioGroupCallbacks | null;
	itemClickHandler: (event: globalThis.Event) => void;
	container: HTMLElement | null;
	items: DeviceRadioItem[];
	focusZone: DeviceFocusZone | null;

	constructor({
		deviceList = [],
		selectedDevice = '',
		ariaLabel,
		createFocusZone = null,
		reselectable = false,
		onSelect = null,
	}: DeviceRadioGroupOptions)
	{
		if (!ariaLabel)
		{
			console.error('DeviceRadioGroup: ariaLabel is required, the device list stays unnamed without it');
		}

		this.deviceList = deviceList;
		this.selectedDevice = selectedDevice;
		this.ariaLabel = ariaLabel ?? '';
		this.createFocusZone = createFocusZone;
		this.reselectable = reselectable;
		this.callbacks = { onSelect };
		this.itemClickHandler = this.onItemClick.bind(this);

		this.container = null;
		this.items = [];
		this.focusZone = null;
	}

	render(): HTMLElement
	{
		if (this.container)
		{
			return this.container;
		}

		this.container = Dom.create('div', {
			props: { className: 'bx-call-view-device-selector-menu-inner' },
			attrs: {
				role: 'radiogroup',
				'aria-label': this.ariaLabel,
				'data-testid': 'device-selector-device-list',
			},
			children: this.deviceList.map((deviceInfo) => this.renderDevice(deviceInfo)),
		});

		return this.container;
	}

	renderDevice(deviceInfo: DeviceInfo): HTMLElement
	{
		const checked = deviceInfo.deviceId === this.selectedDevice;

		const icon = Dom.create('div', {
			props: { className: `bx-call-view-device-selector-menu-item-icon ${checked ? 'selected' : ''}` },
			attrs: { 'aria-hidden': 'true' },
		});

		const root = Dom.create('button', {
			props: { className: 'bx-call-view-device-selector-menu-item' },
			attrs: {
				type: 'button',
				role: 'radio',
				'aria-checked': String(checked),
				'data-testid': 'device-selector-device-item',
			},
			dataset: {
				deviceId: deviceInfo.deviceId,
			},
			children: [
				icon,
				Dom.create('div', {
					props: { className: 'bx-call-view-device-selector-menu-item-text' },
					text: deviceInfo.label || `(${Loc.getMessage('IM_M_CALL_DEVICE_NO_NAME')})`,
				}),
			],
			events: {
				click: this.itemClickHandler,
			},
		});

		this.items.push({ deviceId: deviceInfo.deviceId, root, icon });

		return root;
	}

	onItemClick(event: globalThis.Event): void
	{
		this.onUserPick((event.currentTarget as HTMLElement).dataset.deviceId!);
	}

	onUserPick(deviceId: string): void
	{
		if (this.reselectable && deviceId === this.selectedDevice)
		{
			this.callbacks?.onSelect?.(deviceId);

			return;
		}

		this.setChecked(deviceId, true);
	}

	confirmSelection(deviceId: string): void
	{
		this.setChecked(deviceId, false);
	}

	setChecked(deviceId: string, notifyOutside: boolean): void
	{
		if (deviceId === this.selectedDevice)
		{
			return;
		}

		this.selectedDevice = deviceId;

		this.items.forEach((item) => {
			const checked = item.deviceId === this.selectedDevice;

			Dom.attr(item.root, 'aria-checked', String(checked));

			if (checked)
			{
				Dom.addClass(item.icon, 'selected');
			}
			else
			{
				Dom.removeClass(item.icon, 'selected');
			}
		});

		if (notifyOutside)
		{
			this.callbacks!.onSelect?.(this.selectedDevice);
		}
	}

	getFocusEntryPoint(): HTMLElement | null
	{
		const selected = this.items.find((item) => item.deviceId === this.selectedDevice);

		return (selected ?? this.items[0])?.root ?? null;
	}

	activateFocusZone(): void
	{
		if (this.items.length === 0 || !this.createFocusZone)
		{
			return;
		}

		if (!this.focusZone)
		{
			this.focusZone = this.createFocusZone(this.container!, () => this.getFocusEntryPoint());
		}

		this.focusZone.activate();
	}

	deactivateFocusZone(): void
	{
		this.focusZone?.deactivate();
	}

	destroy(): void
	{
		this.items.forEach((item) => Event.unbind(item.root, 'click', this.itemClickHandler));

		this.deactivateFocusZone();
		this.focusZone = null;
		this.items = [];
		this.container = null;
		this.callbacks = null;
	}
}
