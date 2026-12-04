/** The part of RTCDataChannel that sending and receiving use. */
export interface DataChannelLike {
	readonly readyState: RTCDataChannelState;
	readonly bufferedAmount: number;
	bufferedAmountLowThreshold: number;
	send(data: string | ArrayBuffer): void;
	addEventListener(type: "message", listener: (event: { data: unknown }) => void): void;
	addEventListener(type: "bufferedamountlow" | "close" | "open", listener: () => void): void;
	removeEventListener(type: "bufferedamountlow" | "close" | "open", listener: () => void): void;
}
