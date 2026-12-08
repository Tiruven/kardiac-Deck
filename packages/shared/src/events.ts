export type PlayerId = string;

export interface GameEvent<
  Type extends string = string,
  Payload = Record<string, unknown>,
> {
  readonly type: Type;
  readonly seq?: number;
  readonly actor?: PlayerId;
  readonly payload: Payload;
}

export type ScoreDelta = Record<PlayerId, number>;

export interface PlayerView<TData = unknown> {
  readonly viewer: PlayerId;
  readonly phase: string;
  readonly round: number;
  readonly data: TData;
}
