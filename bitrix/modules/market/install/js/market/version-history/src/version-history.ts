import { defineComponent, type PropType } from 'ui.vue3';
import 'ui.design-tokens';

import { VersionHistoryAccordion } from './accordion';
import { VersionHistorySlider } from './slider';
import { type VersionHistoryView, type VersionRecord } from './types';

export type { VersionRecord };

export const VersionHistory = defineComponent({
	name: 'MarketVersionHistory',
	components: {
		VersionHistoryAccordion,
		VersionHistorySlider,
	},
	props: {
		versions: {
			type: Array as PropType<VersionRecord[]>,
			default: () => [],
		},
		installedVersion: {
			type: [String, Number] as PropType<string | number | null>,
			default: null,
		},
		active: {
			type: String as PropType<string | null>,
			default: null,
		},
		view: {
			type: String as PropType<VersionHistoryView>,
			required: true,
		},
	},
	computed: {
		normalizedInstalledVersion(): number | null
		{
			if (this.active !== 'Y')
			{
				return null;
			}

			const version = Number(this.installedVersion);

			return Number.isInteger(version) && version > 0 ? version : null;
		},
		sliderVersions(): VersionRecord[]
		{
			if (this.versions.length === 0)
			{
				return [];
			}

			const installed = this.normalizedInstalledVersion;
			const fallback = [this.versions[0]];
			if (installed === null || !this.versions.some((record) => Number(record.VERSION) === installed))
			{
				return fallback;
			}

			const newer = this.versions.filter((record) => Number(record.VERSION) > installed);

			return newer.length > 0 ? newer : fallback;
		},
	},
	template: `
		<VersionHistoryAccordion
			v-if="view === 'accordion'"
			:versions="versions"
			:installedVersion="normalizedInstalledVersion"
		/>
		<VersionHistorySlider
			v-else-if="view === 'slider'"
			:versions="sliderVersions"
		>
			<template #title>
				<slot name="title"/>
			</template>
		</VersionHistorySlider>
	`,
});
