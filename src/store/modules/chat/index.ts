/**
 * 聊天状态管理模块
 * 使用 Pinia 实现的聊天状态管理，负责处理聊天会话、消息历史的增删改查和路由同步
 */

// 导入 Pinia 的 defineStore 函数，用于创建 store
import { defineStore } from "pinia";
// 导入聊天状态辅助函数
import { defaultState, getLocalState, setLocalState } from "./helper";
// 导入路由实例，用于页面导航
import { router } from "@/router";

/**
 * 创建并导出聊天状态管理 Store
 * 使用 Pinia 的选项式 API 风格定义 store
 *
 * @storeName 'chat-store' - store 的唯一标识符
 * @options - store 配置对象，包含 state、getters、actions
 */
export const useChatStore = defineStore("chat-store", {
	/**
	 * Store 状态定义
	 * 定义一个函数返回状态对象，初始值从本地存储获取
	 *
	 * @returns {Chat.ChatState} 符合 Chat.ChatState 接口的状态对象
	 *
	 * TypeScript 注解 `: Chat.ChatState` 指定了返回值类型
	 * 使用箭头函数确保正确的 this 上下文
	 */
	state: (): Chat.ChatState => getLocalState(),

	/**
	 * Store 计算属性（Getters）
	 * 提供访问状态的计算属性，类似于组件中的 computed
	 */
	getters: {
		/**
		 * 获取当前激活的聊天历史记录
		 *
		 * @param {Chat.ChatState} state - 接收 store 状态作为参数
		 * @returns {Chat.History | null} 返回找到的历史记录或 null
		 *
		 * 查找 state.history 数组中 uuid 与 state.active 匹配的项
		 */
		getChatHistoryByCurrentActive(state: Chat.ChatState) {
			// 在历史记录数组中查找当前激活的会话索引
			const index = state.history.findIndex(
				(item) => item.uuid === state.active
			);
			// 如果找到，返回对应的历史记录对象，否则返回 null
			if (index !== -1) return state.history[index];
			return null;
		},

		/**
		 * 根据 UUID 获取聊天数据
		 *
		 * @param {Chat.ChatState} state - 接收 store 状态作为参数
		 * @returns {(uuid?: number) => Chat.Chat[]} 返回一个函数，该函数接收可选的 uuid 参数
		 *
		 * 这是一个返回函数的 getter，允许传入参数进行查询
		 * 使用可选链操作符 ?. 和空值合并运算符 ?? 进行安全访问
		 */
		getChatByUuid(state: Chat.ChatState) {
			// 返回一个闭包函数，接收可选的 uuid 参数
			return (uuid?: number) => {
				// 如果提供了 uuid，查找对应 uuid 的聊天数据
				if (uuid)
					// 可选链 ?. 确保即使找不到也不会报错
					// 空值合并 ?? 提供默认值 []（空数组）
					return state.chat.find((item) => item.uuid === uuid)?.data ?? [];
				// 否则查找当前激活会话的聊天数据
				return (
					state.chat.find((item) => item.uuid === state.active)?.data ?? []
				);
			};
		},
	},

	/**
	 * Store 方法（Actions）
	 * 定义可以修改状态的方法，类似于组件中的 methods
	 * 在 actions 中可以访问 this 来引用 store 实例
	 */
	actions: {
		/**
		 * 设置是否使用上下文
		 *
		 * @param {boolean} context - 是否使用上下文的布尔值
		 *
		 * 在 actions 中可以直接通过 this 访问和修改状态
		 */
		setUsingContext(context: boolean) {
			// 直接修改状态
			this.usingContext = context;
			// 记录状态到本地存储
			this.recordState();
		},

		/**
		 * 添加新的聊天历史记录
		 *
		 * @param {Chat.History} history - 要添加的历史记录对象
		 * @param {Chat.Chat[]} [chatData=[]] - 初始聊天数据，默认为空数组
		 *
		 * 在历史记录和聊天数据数组开头添加新记录，并设置为当前激活会话
		 */
		addHistory(history: Chat.History, chatData: Chat.Chat[] = []) {
			// 使用 unshift 在数组开头添加新项（最新的在最前面）
			this.history.unshift(history);
			// 添加对应的聊天数据结构
			this.chat.unshift({ uuid: history.uuid, data: chatData });
			// 设置为当前激活的会话
			this.active = history.uuid;
			// 重新加载路由以更新 URL
			this.reloadRoute(history.uuid);
		},

		/**
		 * 更新聊天历史记录
		 *
		 * @param {number} uuid - 要更新的历史记录的 UUID
		 * @param {Partial<Chat.History>} edit - 要更新的部分属性对象
		 *
		 * TypeScript 的 Partial<T> 工具类型表示 T 类型的所有属性都是可选的
		 */
		updateHistory(uuid: number, edit: Partial<Chat.History>) {
			// 查找要更新的历史记录索引
			const index = this.history.findIndex((item) => item.uuid === uuid);
			if (index !== -1) {
				// 使用展开运算符合并原对象和编辑对象
				// 这是不可变更新模式的一种实现
				this.history[index] = { ...this.history[index], ...edit };
				// 保存状态到本地存储
				this.recordState();
			}
		},

		/**
		 * 删除聊天历史记录
		 *
		 * @param {number} index - 要删除的历史记录在数组中的索引
		 * @returns {Promise<void>} 返回一个 Promise
		 *
		 * async 关键字表示这是一个异步函数，返回 Promise
		 * 处理各种边界情况，确保删除后状态的一致性
		 */
		async deleteHistory(index: number) {
			// 从历史记录和聊天数据数组中删除对应项
			this.history.splice(index, 1);
			this.chat.splice(index, 1);

			// 如果历史记录为空，设置 active 为 null 并重新加载路由
			if (this.history.length === 0) {
				this.active = null;
				this.reloadRoute();
				return;
			}

			// 处理删除后激活哪个会话的各种情况
			// 情况1: 删除的是非第一个且索引有效，激活前一个会话
			if (index > 0 && index <= this.history.length) {
				const uuid = this.history[index - 1].uuid;
				this.active = uuid;
				this.reloadRoute(uuid);
				return;
			}

			// 情况2: 删除的是第一个会话，激活新的第一个会话
			if (index === 0) {
				if (this.history.length > 0) {
					const uuid = this.history[0].uuid;
					this.active = uuid;
					this.reloadRoute(uuid);
				}
			}

			// 情况3: 索引超出范围，激活最后一个会话
			if (index > this.history.length) {
				const uuid = this.history[this.history.length - 1].uuid;
				this.active = uuid;
				this.reloadRoute(uuid);
			}
		},

		/**
		 * 设置当前激活的会话
		 *
		 * @param {number} uuid - 要激活的会话 UUID
		 * @returns {Promise<*>} 返回路由跳转的 Promise
		 *
		 * 异步函数，可以在组件中使用 await 等待路由跳转完成
		 */
		async setActive(uuid: number) {
			// 设置当前激活的会话 UUID
			this.active = uuid;
			// 等待路由重新加载完成并返回结果
			return await this.reloadRoute(uuid);
		},

		/**
		 * 根据 UUID 和索引获取特定的聊天消息
		 *
		 * @param {number} uuid - 会话 UUID
		 * @param {number} index - 消息在数组中的索引
		 * @returns {Chat.Chat | null} 返回找到的聊天消息或 null
		 *
		 * 处理 UUID 为 0 或无效的情况，提供兼容性
		 */
		getChatByUuidAndIndex(uuid: number, index: number) {
			// 处理特殊情况：UUID 为 0 或未提供
			if (!uuid || uuid === 0) {
				// 如果有聊天数据，返回第一个会话的对应索引消息
				if (this.chat.length) return this.chat[0].data[index];
				return null;
			}
			// 正常情况：查找对应 UUID 的聊天数据索引
			const chatIndex = this.chat.findIndex((item) => item.uuid === uuid);
			if (chatIndex !== -1) return this.chat[chatIndex].data[index];
			return null;
		},

		/**
		 * 根据 UUID 添加聊天消息
		 *
		 * @param {number} uuid - 会话 UUID
		 * @param {Chat.Chat} chat - 要添加的聊天消息对象
		 *
		 * 处理多种情况：
		 * 1. UUID 无效且没有历史记录时，创建新会话
		 * 2. UUID 无效但有历史记录时，添加到第一个会话
		 * 3. UUID 有效时，添加到对应会话
		 */
		addChatByUuid(uuid: number, chat: Chat.Chat) {
			// 处理 UUID 为 0 或未提供的情况
			if (!uuid || uuid === 0) {
				// 如果没有历史记录，创建新的会话
				if (this.history.length === 0) {
					// 使用当前时间戳作为新会话的 UUID
					const newUuid = Date.now();
					// 添加历史记录
					this.history.push({ uuid: newUuid, title: chat.text, isEdit: false });
					// 添加聊天数据
					this.chat.push({ uuid: newUuid, data: [chat] });
					// 设置为当前激活会话
					this.active = newUuid;
					// 保存状态
					this.recordState();
				} else {
					// 如果已有历史记录，添加到第一个会话
					this.chat[0].data.push(chat);
					// 如果标题是默认的 "New Chat"，用第一条消息内容替换
					if (this.history[0].title === "New Chat")
						this.history[0].title = chat.text;
					// 保存状态
					this.recordState();
				}
			}

			// 处理 UUID 有效的情况
			const index = this.chat.findIndex((item) => item.uuid === uuid);
			if (index !== -1) {
				// 添加消息到对应会话
				this.chat[index].data.push(chat);
				// 如果标题是默认的 "New Chat"，用第一条消息内容替换
				if (this.history[index].title === "New Chat")
					this.history[index].title = chat.text;
				// 保存状态
				this.recordState();
			}
		},

		/**
		 * 根据 UUID 和索引更新整个聊天消息对象
		 *
		 * @param {number} uuid - 会话 UUID
		 * @param {number} index - 要更新的消息索引
		 * @param {Chat.Chat} chat - 新的聊天消息对象
		 *
		 * 完全替换指定位置的聊天消息对象
		 */
		updateChatByUuid(uuid: number, index: number, chat: Chat.Chat) {
			// 处理 UUID 无效的情况
			if (!uuid || uuid === 0) {
				if (this.chat.length) {
					// 直接替换第一个会话中的指定索引消息
					this.chat[0].data[index] = chat;
					// 保存状态
					this.recordState();
				}
				return;
			}

			// 处理 UUID 有效的情况
			const chatIndex = this.chat.findIndex((item) => item.uuid === uuid);
			if (chatIndex !== -1) {
				// 替换对应会话中的指定索引消息
				this.chat[chatIndex].data[index] = chat;
				// 保存状态
				this.recordState();
			}
		},

		/**
		 * 根据 UUID 和索引部分更新聊天消息对象
		 *
		 * @param {number} uuid - 会话 UUID
		 * @param {number} index - 要更新的消息索引
		 * @param {Partial<Chat.Chat>} chat - 要更新的部分属性对象
		 *
		 * 使用 Partial<Chat.Chat> 表示只更新部分属性，保留其他属性不变
		 * 采用不可变更新模式，创建新对象而不是直接修改原对象
		 */
		updateChatSomeByUuid(
			uuid: number,
			index: number,
			chat: Partial<Chat.Chat>
		) {
			// 处理 UUID 无效的情况
			if (!uuid || uuid === 0) {
				if (this.chat.length) {
					// 使用展开运算符合并原消息和新的部分属性，创建新对象
					this.chat[0].data[index] = { ...this.chat[0].data[index], ...chat };
					// 保存状态
					this.recordState();
				}
				return;
			}

			// 处理 UUID 有效的情况
			const chatIndex = this.chat.findIndex((item) => item.uuid === uuid);
			if (chatIndex !== -1) {
				// 合并原消息和新的部分属性
				this.chat[chatIndex].data[index] = {
					...this.chat[chatIndex].data[index],
					...chat,
				};
				// 保存状态
				this.recordState();
			}
		},

		/**
		 * 根据 UUID 和索引删除聊天消息
		 *
		 * @param {number} uuid - 会话 UUID
		 * @param {number} index - 要删除的消息索引
		 *
		 * 使用数组的 splice 方法删除指定索引的消息
		 */
		deleteChatByUuid(uuid: number, index: number) {
			// 处理 UUID 无效的情况
			if (!uuid || uuid === 0) {
				if (this.chat.length) {
					// 从第一个会话中删除指定索引的消息
					this.chat[0].data.splice(index, 1);
					// 保存状态
					this.recordState();
				}
				return;
			}

			// 处理 UUID 有效的情况
			const chatIndex = this.chat.findIndex((item) => item.uuid === uuid);
			if (chatIndex !== -1) {
				// 从对应会话中删除指定索引的消息
				this.chat[chatIndex].data.splice(index, 1);
				// 保存状态
				this.recordState();
			}
		},

		/**
		 * 根据 UUID 清空指定会话的所有聊天消息
		 *
		 * @param {number} uuid - 会话 UUID
		 *
		 * 将对应会话的聊天数据设置为空数组
		 */
		clearChatByUuid(uuid: number) {
			// 处理 UUID 无效的情况
			if (!uuid || uuid === 0) {
				if (this.chat.length) {
					// 清空第一个会话的聊天数据
					this.chat[0].data = [];
					// 保存状态
					this.recordState();
				}
				return;
			}

			// 处理 UUID 有效的情况
			const index = this.chat.findIndex((item) => item.uuid === uuid);
			if (index !== -1) {
				// 清空对应会话的聊天数据
				this.chat[index].data = [];
				// 保存状态
				this.recordState();
			}
		},

		/**
		 * 清空所有聊天历史记录
		 *
		 * 使用 Pinia 提供的 $state 属性完全替换状态对象
		 * 结合展开运算符创建新的默认状态对象
		 */
		clearHistory() {
			// 使用 Pinia 的 $state API 完全替换整个状态
			// 创建新的默认状态对象，避免引用问题
			this.$state = { ...defaultState() };
			// 保存状态
			this.recordState();
		},

		/**
		 * 重新加载路由以同步 URL 参数
		 *
		 * @param {number} [uuid] - 可选的会话 UUID 参数
		 * @returns {Promise<*>} 返回路由跳转的 Promise
		 *
		 * 这个方法确保路由参数与会话状态同步，实现通过 URL 分享特定会话
		 */
		async reloadRoute(uuid?: number) {
			// 先保存状态
			this.recordState();
			// 异步推送路由，更新 URL 参数
			// 使用可选链将 uuid 作为路由参数传递
			await router.push({ name: "Chat", params: { uuid } });
		},

		/**
		 * 记录当前状态到本地存储
		 *
		 * 内部辅助方法，在状态更改后调用
		 * 使用 Pinia 的 $state 属性获取完整状态
		 */
		recordState() {
			// 将当前完整状态保存到本地存储
			setLocalState(this.$state);
		},
	},
});
