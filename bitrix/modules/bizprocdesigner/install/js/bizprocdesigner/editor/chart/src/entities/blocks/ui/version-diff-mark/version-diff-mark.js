import { Loc } from 'main.core';

import { type BlockDiffCategory } from '../../stores/version-history';

import './version-diff-mark.css';

const LABEL_PHRASES: { [BlockDiffCategory]: string } = {
	new: 'BIZPROCDESIGNER_EDITOR_VERSION_DIFF_MARK_NEW',
	changed: 'BIZPROCDESIGNER_EDITOR_VERSION_DIFF_MARK_CHANGED',
};

// @vue/component
export const VersionDiffMark = {
	name: 'VersionDiffMark',
	props: {
		/** @type BlockDiffCategory */
		category: {
			type: String,
			required: true,
			validator: (category: string): boolean => Object.hasOwn(LABEL_PHRASES, category),
		},
	},
	computed: {
		label(): string
		{
			return Loc.getMessage(LABEL_PHRASES[this.category]) ?? '';
		},
	},
	template: `
		<span
			class="editor-chart-version-diff-mark"
			:class="'--' + category"
			data-testid="bizprocdesigner-editor-version-diff-mark"
			:data-category="category"
		>
			{{ label }}
		</span>
	`,
};
