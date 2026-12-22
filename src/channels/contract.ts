/**
 * 分发渠道差异契约：仅放单渠道独有的界面、文案或流程。
 * 平台通用能力（排行榜、分享、激励广告等）请使用 @seastar/seastar-runtime。
 */
export interface ChannelAction {
  id: string;
  label: string;
  run: () => void | Promise<void>;
}

export interface ChannelModule {
  actions?: ChannelAction[];
}

export function defineChannel(module: ChannelModule): ChannelModule {
  return module;
}
