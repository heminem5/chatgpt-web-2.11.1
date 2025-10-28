/**
 * 聊天状态管理辅助工具模块
 * 负责聊天状态的本地存储、默认状态生成和状态存取操作
 */

// 导入本地存储工具 ss（永不过期的 sessionStorage 封装）
import { ss } from "@/utils/storage";

// 本地存储的键名常量，用于标识聊天数据在本地存储中的位置
const LOCAL_NAME = "chatStorage";

/**
 * 获取聊天的默认初始状态
 * @returns {Chat.ChatState} 返回一个符合 Chat.ChatState 接口的默认状态对象
 *
 * Chat.ChatState 是一个自定义接口（在 typings/chat.d.ts 中定义），包含：
 * - active: 当前激活的聊天会话ID
 * - usingContext: 是否使用上下文
 * - history: 聊天历史记录数组
 * - chat: 具体的聊天内容数据
 */
export function defaultState(): Chat.ChatState {
	// 生成一个固定的UUID作为默认会话ID
	const uuid = 1002;
	// 返回默认状态对象，包含一个初始的聊天会话
	return {
		// 当前激活的会话ID
		active: uuid,
		// 默认启用上下文
		usingContext: true,
		// 聊天历史记录，初始包含一个标题为"New Chat"的会话
		history: [
			{
				uuid,
				title: "New Chat",
				isEdit: false, // 是否处于编辑状态
			},
		],
		// 聊天内容，对应每个会话的消息列表
		chat: [
			{
				uuid,
				data: [], // 初始会话没有消息
			},
		],
	};
}

/**
 * 从本地存储获取聊天状态
 * @returns {Chat.ChatState} 返回合并了默认状态和本地存储状态的结果
 *
 * 这个函数会先获取本地存储的状态，如果本地没有则使用默认状态，
 * 确保返回的状态总是完整的
 */
export function getLocalState(): Chat.ChatState {
	// 从本地存储中获取聊天状态
	const localState = ss.get(LOCAL_NAME);

	// 使用展开运算符(...)合并默认状态和本地状态
	// 如果本地状态中某些属性不存在，会使用默认状态中的对应属性
	// 这是一个常见的状态恢复模式
	return { ...defaultState(), ...localState };
}

/**
 * 将聊天状态保存到本地存储
 * @param {Chat.ChatState} state - 要保存的聊天状态对象
 *
 * 这个函数将整个聊天状态对象序列化并保存到本地存储中
 */
export function setLocalState(state: Chat.ChatState) {
	// 使用ss工具将状态保存到本地存储
	ss.set(LOCAL_NAME, state);
}
