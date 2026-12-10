import { Port, PORT_POSITION } from 'bizprocdesigner.block-diagram';

import {
	validationInputOutputRule,
	normalyzeInputOutputConnection,
} from '../../utils';
import { describePortAttrs } from '../../utils/port-accessible-name';

import type {
	DiagramValidationPortRuleFn,
	DiagramNormalyzeConnectionFn,
	DiagramPort,
} from 'bizprocdesigner.block-diagram';

type PortInoutSetup = {
	validationInputOutputRule: DiagramValidationPortRuleFn;
	normalyzeInputOutputConnection: DiagramNormalyzeConnectionFn;
	describePortAttrs: (port: DiagramPort) => Object;
};

export const PortInout = {
	name: 'PortInout',
	components: {
		Port,
	},
	props: {
		/** @type DiagramBlock */
		block: {
			type: Object,
			required: true,
		},
		/** @type DiagramPort */
		port: {
			type: Object,
			required: true,
		},
		/** @type DiagramPortPosition */
		position: {
			type: String,
			required: true,
			validator(position): boolean
			{
				return Object.values(PORT_POSITION).includes(position);
			},
		},
		index: {
			type: Number,
			required: true,
		},
		disabled: {
			type: Boolean,
			default: false,
		},
	},
	setup(): PortInoutSetup
	{
		return {
			validationInputOutputRule,
			normalyzeInputOutputConnection,
			describePortAttrs,
		};
	},
	template: `
		<Port
			v-bind="describePortAttrs(port)"
			:block="block"
			:port="port"
			:disabled="disabled"
			:validationRules="[validationInputOutputRule]"
			:normalyzeConnectionFn="normalyzeInputOutputConnection"
			:index="index"
			:position="position"
		/>
	`,
};
