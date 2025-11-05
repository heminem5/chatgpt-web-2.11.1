/**
 * 聊天系统的类型定义命名空间
 * 包含了聊天系统中使用的所有核心接口和类型定义
 */
declare namespace Chat {
	/**
	 * 聊天消息接口
	 * 定义了单条聊天消息的数据结构，包含用户和AI的消息
	 */
	interface Chat {
		/**
		 * 消息创建时间
		 * 格式为本地时间字符串，用于显示消息的发送时间
		 */
		dateTime: string;

		/**
		 * 消息文本内容
		 * 用户输入或AI回复的实际文本内容
		 */
		text: string;

		/**
		 * 消息纯文本内容
		 * 移除了Markdown格式的文本，仅包含原始文本内容
		 */
		plainText: string;

		/**
		 * 消息方向标识
		 * true表示用户发送的消息(右对齐)，false表示AI发送的消息(左对齐)
		 * 默认为false(AI消息)
		 */
		inversion?: boolean;

		/**
		 * 错误状态标识
		 * true表示消息包含错误信息，用于错误处理和显示
		 * 默认为false
		 */
		error?: boolean;

		/**
		 * 加载状态标识
		 * true表示消息正在加载中，用于显示加载动画
		 * 主要用于AI回复的初始状态
		 * 默认为false
		 */
		loading?: boolean;

		/**
		 * 对话上下文选项
		 * 保存当前消息相关的对话上下文信息，用于保持对话连续性
		 * 包含conversationId和parentMessageId
		 * 可为null，表示没有上下文信息
		 */
		conversationOptions?: ConversationRequest | null;

		/**
		 * 请求选项信息
		 * 保存生成该消息的原始请求参数，用于重新生成消息等功能
		 */
		requestOptions: {
			/**
			 * 原始提示词
			 * 用户输入的原始提示文本
			 */
			prompt: string;

			/**
			 * 对话选项
			 * 生成消息时使用的对话上下文选项
			 */
			options?: ConversationRequest | null;
		};
	}

	/**
	 * 聊天历史记录接口
	 * 定义了单个聊天会话的历史记录信息
	 */
	interface History {
		/**
		 * 会话标题
		 * 通常使用会话的第一条消息或自定义标题
		 */
		title: string;

		/**
		 * 编辑状态标识
		 * true表示标题正在编辑中
		 * 默认为false
		 */
		isEdit: boolean;

		/**
		 * 会话唯一标识符
		 * 使用时间戳生成，确保会话的唯一性
		 */
		uuid: number;
	}

	/**
	 * 聊天状态接口
	 * 定义了整个聊天系统的状态数据结构
	 * 包含当前活动会话、上下文设置、历史记录和聊天内容
	 */
	interface ChatState {
		/**
		 * 当前活动会话的UUID
		 * 指向当前正在使用的聊天会话
		 * 可为null，表示没有活动会话
		 */
		active: number | null;

		/**
		 * 上下文模式开关
		 * true表示启用上下文关联，发送消息会包含之前的聊天记录
		 * false表示禁用上下文关联
		 */
		usingContext: boolean;

		/**
		 * 历史会话列表
		 * 存储所有创建过的聊天会话的基本信息
		 */
		history: History[];

		/**
		 * 聊天内容数据
		 * 存储所有会话的具体聊天消息内容
		 * 每个元素包含一个会话的UUID和对应的消息数组
		 */
		chat: {
			/**
			 * 会话唯一标识符
			 */
			uuid: number;
			/**
			 * 该会话的聊天消息数组
			 */
			data: Chat[];
		}[];
	}

	/**
	 * 对话请求参数接口
	 * 定义了发送给ChatGPT API的对话上下文参数
	 * 用于保持对话的连续性和上下文关联
	 */
	interface ConversationRequest {
		/**
		 * 对话ID
		 * 标识特定对话的唯一字符串
		 * 由API返回，用于继续之前的对话
		 */
		conversationId?: string;

		/**
		 * 父消息ID
		 * 指向上一条消息的ID，用于建立消息之间的关联
		 */
		parentMessageId?: string;
	}

	/**
	 * 对话响应接口
	 * 定义了从ChatGPT API返回的响应数据结构
	 * 包含AI的回复内容、上下文信息和使用统计
	 */
	interface ConversationResponse {
		/**
		 * 对话ID
		 * 当前对话的唯一标识符，用于后续消息的上下文关联
		 */
		conversationId: string;

		/**
		 * 详细响应数据
		 * 包含AI回复的核心信息，如选项、创建时间、使用的模型等
		 */
		detail: {
			/**
			 * AI生成的回复选项数组
			 * 通常只包含一个选项，但API可能返回多个候选回复
			 */
			choices: {
				/**
				 * 完成原因
				 * 指示AI如何结束生成的原因，如"stop"(正常停止)、"length"(达到长度限制)
				 */
				finish_reason: string;

				/**
				 * 选项索引
				 * 在多个回复选项中的位置
				 */
				index: number;

				/**
				 * 对数概率数据
				 * AI生成时的内部概率计算数据
				 */
				logprobs: any;

				/**
				 * 生成的文本内容
				 * AI回复的实际文本
				 */
				text: string;
			}[];

			/**
			 * 创建时间戳
			 * 回复生成的Unix时间戳
			 */
			created: number;

			/**
			 * 响应ID
			 * 本次API响应的唯一标识符
			 */
			id: string;

			/**
			 * 使用的模型
			 * 生成回复所使用的AI模型名称
			 */
			model: string;

			/**
			 * 对象类型
			 * API响应的对象类型，通常为"text_completion"
			 */
			object: string;

			/**
			 * 令牌使用统计
			 * 本次请求的令牌消耗情况
			 */
			usage: {
				/**
				 * 完成令牌数
				 * 生成回复使用的令牌数量
				 */
				completion_tokens: number;

				/**
				 * 提示令牌数
				 * 输入提示使用的令牌数量
				 */
				prompt_tokens: number;

				/**
				 * 总令牌数
				 * 提示令牌和完成令牌的总和
				 */
				total_tokens: number;
			};
		};

		/**
		 * 消息ID
		 * 当前回复消息的唯一标识符
		 * 用作后续消息的parentMessageId
		 */
		id: string;

		/**
		 * 父消息ID
		 * 指向上一条消息的ID，表示消息之间的关联关系
		 */
		parentMessageId: string;

		/**
		 * 角色标识
		 * 指示消息发送者的角色，通常为"assistant"(AI助手)
		 */
		role: string;

		/**
		 * 回复文本
		 * AI生成的回复内容，与detail.choices[0].text通常相同
		 */
		text: string;
	}
}
