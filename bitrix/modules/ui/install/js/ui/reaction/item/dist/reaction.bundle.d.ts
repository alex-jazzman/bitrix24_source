/* eslint-disable */
declare global {
	namespace BX.UI.Reaction.Item {
		type EmojiOptions = {
			name?: string;
			size?: number;
			useAlternativeImage?: boolean;
			animation?: EmojiAnimateOptions;
		};

		const ReactionName: Readonly<{
			like: "like";
			faceWithTearsOfJoy: "faceWithTearsOfJoy";
			redHeart: "redHeart";
			neutralFace: "neutralFace";
			fire: "fire";
			cry: "cry";
			slightlySmilingFace: "slightlySmilingFace";
			handshake: "handshake";
			hundredPoints: "hundredPoints";
			sleepingSymbol: "sleepingSymbol";
			crossMark: "crossMark";
			whiteHeavyCheckMark: "whiteHeavyCheckMark";
			eyes: "eyes";
			winkingFace: "winkingFace";
			laugh: "laugh";
			kiss: "kiss";
			wonder: "wonder";
			slightlyFrowningFace: "slightlyFrowningFace";
			loudlyCryingFace: "loudlyCryingFace";
			faceWithStuckOutTongue: "faceWithStuckOutTongue";
			faceWithStuckOutTongueAndWinkingEye: "faceWithStuckOutTongueAndWinkingEye";
			smilingFaceWithSunglasses: "smilingFaceWithSunglasses";
			confusedFace: "confusedFace";
			flushedFace: "flushedFace";
			thinkingFace: "thinkingFace";
			angry: "angry";
			smilingFaceWithHorns: "smilingFaceWithHorns";
			faceWithThermometer: "faceWithThermometer";
			facepalm: "facepalm";
			poo: "poo";
			flexedBiceps: "flexedBiceps";
			clappingHands: "clappingHands";
			raisedHand: "raisedHand";
			dislike: "dislike";
			smilingFaceWithHeartEyes: "smilingFaceWithHeartEyes";
			smilingFaceWithHearts: "smilingFaceWithHearts";
			pleadingFace: "pleadingFace";
			relievedFace: "relievedFace";
			foldedHands: "foldedHands";
			okHand: "okHand";
			signHorns: "signHorns";
			loveYouGesture: "loveYouGesture";
			clownFace: "clownFace";
			partyingFace: "partyingFace";
			questionMark: "questionMark";
			exclamationMark: "exclamationMark";
			lightBulb: "lightBulb";
			bomb: "bomb";
			saluteFace: "saluteFace";
			sunny: "sunny";
			newMoonFace: "newMoonFace";
			brokenHeart: "brokenHeart";
			nailPolish: "nailPolish";
			meltingFace: "meltingFace";
			plusOne: "plusOne";
			smilingFaceWithTear: "smilingFaceWithTear";
			wiltedFlower: "wiltedFlower";
			smilingFaceWithHalo: "smilingFaceWithHalo";
		}>;

		const LottieAnimation: {
			like: string;
			faceWithTearsOfJoy: string;
			redHeart: string;
			neutralFace: string;
			fire: string;
			cry: string;
			slightlySmilingFace: string;
			winkingFace: string;
			laugh: string;
			kiss: string;
			wonder: string;
			slightlyFrowningFace: string;
			loudlyCryingFace: string;
			faceWithStuckOutTongue: string;
			faceWithStuckOutTongueAndWinkingEye: string;
			smilingFaceWithSunglasses: string;
			confusedFace: string;
			flushedFace: string;
			thinkingFace: string;
			angry: string;
			smilingFaceWithHorns: string;
			faceWithThermometer: string;
			facepalm: string;
			poo: string;
			flexedBiceps: string;
			clappingHands: string;
			raisedHand: string;
			dislike: string;
			smilingFaceWithHeartEyes: string;
			smilingFaceWithHearts: string;
			pleadingFace: string;
			relievedFace: string;
			foldedHands: string;
			okHand: string;
			signHorns: string;
			loveYouGesture: string;
			clownFace: string;
			partyingFace: string;
			questionMark: string;
			exclamationMark: string;
			lightBulb: string;
			bomb: string;
			eyes: string;
			crossMark: string;
			whiteHeavyCheckMark: string;
			sleepingSymbol: string;
			hundredPoints: string;
			handshake: string;
			saluteFace: string;
			sunny: string;
			newMoonFace: string;
			brokenHeart: string;
			nailPolish: string;
			meltingFace: string;
			plusOne: string;
			smilingFaceWithTear: string;
			wiltedFlower: string;
			smilingFaceWithHalo: string;
		};

		const ReactionTitle: {
			like: string | null | undefined;
			faceWithTearsOfJoy: string | null | undefined;
			redHeart: string | null | undefined;
			neutralFace: string | null | undefined;
			fire: string | null | undefined;
			cry: string | null | undefined;
			slightlySmilingFace: string | null | undefined;
			winkingFace: string | null | undefined;
			laugh: string | null | undefined;
			kiss: string | null | undefined;
			wonder: string | null | undefined;
			slightlyFrowningFace: string | null | undefined;
			loudlyCryingFace: string | null | undefined;
			faceWithStuckOutTongue: string | null | undefined;
			faceWithStuckOutTongueAndWinkingEye: string | null | undefined;
			smilingFaceWithSunglasses: string | null | undefined;
			confusedFace: string | null | undefined;
			flushedFace: string | null | undefined;
			thinkingFace: string | null | undefined;
			angry: string | null | undefined;
			smilingFaceWithHorns: string | null | undefined;
			faceWithThermometer: string | null | undefined;
			facepalm: string | null | undefined;
			poo: string | null | undefined;
			flexedBiceps: string | null | undefined;
			clappingHands: string | null | undefined;
			raisedHand: string | null | undefined;
			dislike: string | null | undefined;
			smilingFaceWithHeartEyes: string | null | undefined;
			smilingFaceWithHearts: string | null | undefined;
			pleadingFace: string | null | undefined;
			relievedFace: string | null | undefined;
			foldedHands: string | null | undefined;
			okHand: string | null | undefined;
			signHorns: string | null | undefined;
			loveYouGesture: string | null | undefined;
			clownFace: string | null | undefined;
			partyingFace: string | null | undefined;
			questionMark: string | null | undefined;
			exclamationMark: string | null | undefined;
			lightBulb: string | null | undefined;
			bomb: string | null | undefined;
			sleepingSymbol: string | null | undefined;
			crossMark: string | null | undefined;
			whiteHeavyCheckMark: string | null | undefined;
			eyes: string | null | undefined;
			handshake: string | null | undefined;
			hundredPoints: string | null | undefined;
			saluteFace: string | null | undefined;
			sunny: string | null | undefined;
			newMoonFace: string | null | undefined;
			brokenHeart: string | null | undefined;
			nailPolish: string | null | undefined;
			meltingFace: string | null | undefined;
			plusOne: string | null | undefined;
			smilingFaceWithTear: string | null | undefined;
			wiltedFlower: string | null | undefined;
			smilingFaceWithHalo: string | null | undefined;
		};

		class Reaction extends BX.Event.EventEmitter {
			constructor(options?: EmojiOptions);
			render(): HTMLElement;
			/**
			 * @deprecated used only for a vue component
			 */
			renderOnNode(node: HTMLElement): void;
			setSize(size?: number): void;
			setInfiniteAnimate(value: boolean): void;
			playAnimation(): void;
			pauseAnimation(): void;
			destroy(): void;
		}

		const ReactionEvent: Readonly<{
			animationFinish: "animationFinish";
		}>;

		const Vue: {
			readonly Reaction: typeof Reaction$1;
		};
	}
}

type EmojiAnimateOptions = {
	animate?: boolean;
	infinite?: boolean | null;
};

declare const Reaction$1: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
	name: {
		required: true;
		type: StringConstructor;
		validator: (value: string) => boolean;
	};
	size: {
		type: NumberConstructor;
		required: false;
		default: undefined;
	};
	useAlternativeImage: {
		type: BooleanConstructor;
		required: false;
		default: boolean;
	};
	animate: {
		type: BooleanConstructor;
		required: false;
		default: boolean;
	};
	infiniteAnimate: {
		type: BooleanConstructor;
		required: false;
		default: boolean;
	};
}>, {}, {
	reaction: BX.UI.Reaction.Item.Reaction | null;
}, {}, {
	playAnimation(): void;
	pauseAnimation(): void;
}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, "animationFinish"[], "animationFinish", BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
	name: {
		required: true;
		type: StringConstructor;
		validator: (value: string) => boolean;
	};
	size: {
		type: NumberConstructor;
		required: false;
		default: undefined;
	};
	useAlternativeImage: {
		type: BooleanConstructor;
		required: false;
		default: boolean;
	};
	animate: {
		type: BooleanConstructor;
		required: false;
		default: boolean;
	};
	infiniteAnimate: {
		type: BooleanConstructor;
		required: false;
		default: boolean;
	};
}>> & Readonly<{
	onAnimationFinish?: ((...args: any[]) => any) | undefined;
}>, {
	size: number;
	useAlternativeImage: boolean;
	animate: boolean;
	infiniteAnimate: boolean;
}, {}, {}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;

export {};
