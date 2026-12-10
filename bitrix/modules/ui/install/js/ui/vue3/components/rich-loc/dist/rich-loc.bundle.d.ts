/* eslint-disable */
declare global {
	namespace BX.UI.Vue3.Components {
		type RichLocProps = {
			text: string;
			placeholder: string | string[];
			tag?: string | null;
		};

		const RichLoc: BX.Vue3.FunctionalComponent<RichLocProps>;
	}
}

export {};
