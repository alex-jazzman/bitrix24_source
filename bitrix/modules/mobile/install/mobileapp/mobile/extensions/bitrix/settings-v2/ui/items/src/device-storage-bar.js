/**
 * @module settings-v2/ui/items/src/device-storage-bar
 */
jn.define('settings-v2/ui/items/src/device-storage-bar', (require, exports, module) => {
	const { createTestIdGenerator } = require('utils/test');
	const { Area } = require('ui-system/layout/area');
	const { SettingSelector, SettingMode } = require('ui-system/blocks/setting-selector');
	const { Indent, Color } = require('tokens');
	const { EventType } = require('settings-v2/const');
	const { Loc } = require('loc');
	const { Line } = require('utils/skeleton');
	const { loadStorageInfo } = require('settings-v2/ui/items/src/load-device-storage-info');
	const { formatStorageSize } = require('settings-v2/ui/items/src/device-storage-format');
	const { getFuelFillPercent, StorageZone } = require('settings-v2/ui/items/src/device-storage-format');

	const TRACK_HEIGHT = 3;
	const TRACK_CORNER_RADIUS = TRACK_HEIGHT / 2;

	const ZONE_COLOR = {
		[StorageZone.CRITICAL]: Color.accentMainAlert,
		[StorageZone.LOW]: Color.accentMainWarning,
		[StorageZone.NORMAL]: Color.accentMainSuccess,
	};

	const UNIT_LABEL = {
		MB: () => Loc.getMessage('SETTINGS_V2_STRUCTURE_UI_ITEMS_DEVICE_STORAGE_BAR_UNIT_MB'),
		GB: () => Loc.getMessage('SETTINGS_V2_STRUCTURE_UI_ITEMS_DEVICE_STORAGE_BAR_UNIT_GB'),
	};

	class DeviceStorageBarItem extends LayoutComponent
	{
		constructor(props)
		{
			super(props);

			this.getTestId = createTestIdGenerator({
				prefix: 'settings-device-storage-bar',
				context: this,
			});

			// The page adds the item only when both flags are confirmed, so it starts with the skeleton
			this.state = {
				storage: null,
				isLoading: true,
			};
			this.isComponentMounted = false;
			this.requestId = 0;
		}

		componentDidMount()
		{
			this.isComponentMounted = true;
			BX.addCustomEvent(EventType.changeCacheSize, this.onChangeCacheSize);

			this.load();
		}

		componentWillUnmount()
		{
			this.isComponentMounted = false;
			BX.removeCustomEvent(EventType.changeCacheSize, this.onChangeCacheSize);
		}

		onChangeCacheSize = () => {
			this.load();
		};

		load = async () => {
			const requestId = ++this.requestId;
			const storage = await loadStorageInfo();

			if (this.isComponentMounted && requestId === this.requestId)
			{
				this.setState({ storage, isLoading: false });
			}
		};

		formatLabel(mb)
		{
			const { value, unit } = formatStorageSize(mb);
			const decimalSeparator = Loc.getMessage('SETTINGS_V2_STRUCTURE_UI_ITEMS_DEVICE_STORAGE_BAR_DECIMAL_SEPARATOR') || '.';
			const localizedValue = value.replace('.', decimalSeparator);

			return `${localizedValue} ${UNIT_LABEL[unit]()}`;
		}

		render()
		{
			const { storage, isLoading } = this.state;

			if (!storage && !isLoading)
			{
				// Returning null would keep the component unmounted, so componentDidMount and the load would never run
				return View({ testId: this.getTestId('placeholder') });
			}

			// Own Area instead of a page section: a section left without data would keep its paddings on the page
			return Area(
				{
					testId: this.getTestId('area'),
					divider: this.props.divider,
				},
				SettingSelector({
					...this.props,
					testId: this.getTestId(),
					divider: false,
					title: Loc.getMessage('SETTINGS_V2_STRUCTURE_UI_ITEMS_DEVICE_STORAGE_BAR_TITLE'),
					subtitle: Loc.getMessage('SETTINGS_V2_STRUCTURE_UI_ITEMS_DEVICE_STORAGE_BAR_DESCRIPTION'),
					mode: SettingMode.PARAMETER,
					modeParams: {
						chevron: false,
						text: storage ? this.getValueText(storage) : '',
						color: Color.base4,
					},
					additionalContent: storage ? this.renderTrack(storage) : this.renderTrackSkeleton(),
				}),
			);
		}

		getValueText({ totalMb, freeMb })
		{
			return Loc.getMessage('SETTINGS_V2_STRUCTURE_UI_ITEMS_DEVICE_STORAGE_BAR_CAPTION', {
				'#FREE#': this.formatLabel(freeMb),
				'#TOTAL#': this.formatLabel(totalMb),
			});
		}

		renderTrackSkeleton()
		{
			return Line('100%', TRACK_HEIGHT, Indent.S.toNumber(), 0, TRACK_CORNER_RADIUS);
		}

		renderTrack({ totalMb, freeMb, zone })
		{
			return View(
				{
					testId: this.getTestId('track'),
					style: {
						marginTop: Indent.S.toNumber(),
						height: TRACK_HEIGHT,
						borderRadius: TRACK_CORNER_RADIUS,
						backgroundColor: Color.bgContentTertiary.toHex(),
					},
				},
				View({
					testId: this.getTestId('fill'),
					style: {
						width: `${getFuelFillPercent(freeMb, totalMb)}%`,
						height: '100%',
						borderRadius: TRACK_CORNER_RADIUS,
						backgroundColor: ZONE_COLOR[zone].toHex(),
					},
				}),
			);
		}
	}

	module.exports = {
		DeviceStorageBarItem,
	};
});
