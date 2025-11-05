<script setup lang="ts">
/**
 * 聊天主视图组件
 *
 * 功能描述：实现聊天对话界面的核心逻辑，包括消息的发送、接收、历史记录显示、
 * 消息重新生成、导出聊天内容等功能。支持上下文关联、自动补全提示词、长回复处理等特性。
 */

// 导入Vue相关类型和钩子
import type { Ref } from "vue";
import { computed, onMounted, onUnmounted, ref } from "vue";
import { useRoute } from "vue-router";
import { storeToRefs } from "pinia";

// 导入UI组件和工具
import {
	NAutoComplete,
	NButton,
	NInput,
	useDialog,
	useMessage,
} from "naive-ui";
import markdownIt from "markdown-it"; // 用于将Markdown文本转为纯文本
import html2canvas from "html2canvas"; // 用于将聊天内容导出为图片

// 导入本地组件和钩子
import { Message } from "./components"; // 消息展示组件
import { useScroll } from "./hooks/useScroll"; // 滚动管理钩子
import { useChat } from "./hooks/useChat"; // 聊天操作钩子
import { useUsingContext } from "./hooks/useUsingContext"; // 上下文管理钩子
import HeaderComponent from "./components/Header/index.vue"; // 移动端头部组件

// 导入通用组件和工具
import { HoverButton, SvgIcon } from "@/components/common"; // 自定义通用组件
import { useBasicLayout } from "@/hooks/useBasicLayout"; // 布局相关钩子
import { useChatStore, usePromptStore } from "@/store"; // 状态管理store
import { fetchChatAPIProcess } from "@/api"; // 聊天API接口
import { t } from "@/locales"; // 国际化工具

// 数据管理
// AbortController用于中断正在进行的请求
let controller = new AbortController();

// 功能开关配置 - 是否开启长回复功能
const openLongReply = import.meta.env.VITE_GLOB_OPEN_LONG_REPLY === "true";

// 路由和UI工具引用
const route = useRoute(); // 路由实例，用于获取当前聊天会话UUID
const dialog = useDialog(); // 对话框实例，用于确认操作
const ms = useMessage(); // 消息提示实例

// 状态管理和钩子函数
const chatStore = useChatStore(); // 聊天状态管理store

// 布局状态 - 判断是否为移动端视图
const { isMobile } = useBasicLayout();

// 聊天操作方法
const { addChat, updateChat, updateChatSome, getChatByUuidAndIndex } =
	useChat();

// 滚动控制方法
const { scrollRef, scrollToBottom, scrollToBottomIfAtBottom } = useScroll();

// 上下文关联状态和控制方法
const { usingContext, toggleUsingContext } = useUsingContext();

// 路由参数 - 获取当前聊天会话的UUID
const { uuid } = route.params as { uuid: string };

/**
 * 计算属性：当前会话的所有消息数据源
 * 根据UUID从chatStore获取对应的聊天记录
 */
const dataSources = computed(() => chatStore.getChatByUuid(+uuid));

/**
 * 计算属性：过滤出有效的对话历史记录
 * 仅包含非用户输入(inversion为false)且有对话选项的消息
 */
const conversationList = computed(() =>
	dataSources.value.filter(
		(item) => !item.inversion && !!item.conversationOptions
	)
);

// 响应式数据
/**
 * 用户输入的提示文本
 */
const prompt = ref<string>("");

/**
 * 加载状态标识
 * 用于控制按钮禁用状态和显示停止按钮
 */
const loading = ref<boolean>(false);

/**
 * 输入框引用
 * 用于在组件挂载后自动聚焦
 */
const inputRef = ref<Ref | null>(null);

// 提示词管理
/**
 * 提示词仓库
 * 用于获取提示词模板，支持输入自动补全
 */
const promptStore = usePromptStore();

/**
 * 使用storeToRefs解构store属性，确保响应式更新
 * promptTemplate: 提示词模板列表，用于自动补全功能
 */
const { promptList: promptTemplate } = storeToRefs<any>(promptStore);

// 组件初始化逻辑
// 页面刷新时，手动重置loading状态，防止状态残留
// 当页面意外刷新时，可能会导致loading状态未正确重置
// 此处理确保用户可以正常发送新消息
if (dataSources.value) {
	dataSources.value.forEach((item, index) => {
		if (item.loading) {
			updateChatSome(+uuid, index, { loading: false });
		}
	});
}

/**
 * 处理发送消息
 * 作为提交按钮的事件处理函数，调用核心对话逻辑
 */
function handleSubmit() {
	onConversation();
}

/**
 * 核心对话逻辑函数
 *
 * 功能：处理用户消息的发送、接收和显示
 * 实现思路：
 * 1. 验证输入并准备请求环境
 * 2. 将用户消息添加到聊天记录并显示
 * 3. 生成AI回复占位符
 * 4. 调用API发送请求并处理流式响应
 * 5. 支持长回复拼接和错误处理
 */
async function onConversation() {
	// 提取用户输入
	let message = prompt.value;

	// 防止重复提交和空消息发送
	if (loading.value) return;
	if (!message || message.trim() === "") return;

	// 创建新的AbortController实例，用于后续可能的请求中断
	controller = new AbortController();

	// 添加用户消息到聊天记录
	addChat(+uuid, {
		dateTime: new Date().toLocaleString(), // 消息时间戳
		text: message, // 用户输入文本
		plainText: message, // 原始文本，用于搜索
		inversion: true, // 标识为用户消息(与AI消息区分显示)
		error: false, // 无错误
		conversationOptions: null, // 用户消息无对话选项
		requestOptions: { prompt: message, options: null }, // 保存请求参数，用于重新生成
	});
	// 滚动到底部显示最新消息
	scrollToBottom();

	// 更新状态并清空输入框
	loading.value = true;
	prompt.value = "";

	// 准备请求选项，如果启用上下文关联且有历史对话，则携带上下文信息
	let options: Chat.ConversationRequest = {};
	const lastContext =
		conversationList.value[conversationList.value.length - 1]
			?.conversationOptions;

	if (lastContext && usingContext.value) {
		options = { ...lastContext };
	}

	// 添加AI回复的初始占位符
	addChat(+uuid, {
		dateTime: new Date().toLocaleString(),
		text: "思考中", // 初始显示文本
		plainText: "", // 初始为空，后续会更新
		loading: true, // 标识为加载中状态
		inversion: false, // 标识为AI回复
		error: false,
		conversationOptions: null,
		requestOptions: { prompt: message, options: { ...options } },
	});
	// 再次滚动到底部
	scrollToBottom();

	try {
		// 用于长回复拼接的变量
		let lastText = "";

		/**
		 * 递归函数：处理单次API请求及响应
		 * 支持长回复情况下的多次请求拼接
		 */
		const fetchChatAPIOnce = async () => {
			// 调用流式API，获取AI回复
			await fetchChatAPIProcess<Chat.ConversationResponse>({
				prompt: message,
				options,
				signal: controller.signal, // 用于中断请求
				onDownloadProgress: ({ event }) => {
					// 处理流式响应
					const xhr = event.target;
					const { responseText } = xhr;
					// 处理响应文本，提取最后一行有效数据
					const lastIndex = responseText.lastIndexOf(
						"\n",
						responseText.length - 2
					);
					let chunk = responseText;
					if (lastIndex !== -1) {
						chunk = responseText.substring(lastIndex);
					}

					try {
						// 解析响应数据
						const data = JSON.parse(chunk);
						// 更新AI回复消息内容
						updateChat(
							+uuid,
							dataSources.value.length - 1, // 最后一条消息即为AI回复
							{
								dateTime: new Date().toLocaleString(),
								text: lastText + (data.text ?? ""), // 拼接文本
								plainText: "", // 初始为空，后续会更新
								inversion: false,
								error: false,
								loading: true, // 仍为加载中，因为可能有更多内容
								conversationOptions: {
									conversationId: data.conversationId,
									parentMessageId: data.id,
								}, // 保存上下文信息
								requestOptions: { prompt: message, options: { ...options } },
							}
						);

						// 处理长回复：如果当前回复因长度限制被截断，则继续请求剩余内容
						if (
							openLongReply &&
							data.detail?.choices?.[0]?.finish_reason === "length"
						) {
							options.parentMessageId = data.id; // 使用当前回复ID作为父消息ID
							lastText = data.text; // 保存已获取的文本
							message = ""; // 清空提示词，仅使用上下文继续请求
							return fetchChatAPIOnce(); // 递归调用，继续获取剩余内容
						}

						// 如果用户在底部，则自动滚动显示新内容
						scrollToBottomIfAtBottom();
					} catch (error) {}
				},
			});
			// 将Markdown格式转为纯文本
			function extractPlainText(markdown) {
				const md = new markdownIt();
				const tokens = md.parse(markdown, {});

				let plainText = "";

				function walk(token) {
					if (token.type === "text") {
						plainText += token.content + " "; // Add space to separate words
					} else if (token.type === "inline" && token.children) {
						for (const child of token.children) {
							walk(child);
						}
					}
					// Optional: Add alt text for images
					// if (token.type === 'image') {
					//   plainText += token.content + ' ';
					// }
					// Optional: Skip code blocks
					// if (token.type === 'fence') return;
				}

				for (const token of tokens) {
					walk(token);
				}

				// Normalize: Replace multiple spaces with single space and trim
				plainText = plainText.replace(/\s+/g, " ").trim();
				// console.log("plainText转换完毕", plainText);
				return plainText;
			}
			//获取最后一条消息的文本内容
			const markdown = dataSources.value[dataSources.value.length - 1].text;
			// console.log("markdown", markdown);
			// 提取纯文本
			const plainText = extractPlainText(markdown);
			// console.log("plainText", plainText);
			// 请求完成后，更新消息状态为非加载中，同时设置纯文本内容
			updateChatSome(+uuid, dataSources.value.length - 1, {
				loading: false,
				plainText: plainText,
			});
		};

		// 开始执行API请求
		await fetchChatAPIOnce();
	} catch (error: any) {
		// 错误处理
		const errorMessage = error?.message ?? t("common.wrong");

		// 处理用户手动取消请求的情况
		if (error.message === "canceled") {
			updateChatSome(+uuid, dataSources.value.length - 1, {
				loading: false,
			});
			scrollToBottomIfAtBottom();
			return;
		}

		// 尝试获取当前错误消息的内容
		const currentChat = getChatByUuidAndIndex(
			+uuid,
			dataSources.value.length - 1
		);

		// 如果消息已有部分内容，则在其后追加错误信息
		if (currentChat?.text && currentChat.text !== "") {
			updateChatSome(+uuid, dataSources.value.length - 1, {
				text: `${currentChat.text}\n[${errorMessage}]`,
				error: false,
				loading: false,
			});
			return;
		}

		// 否则，直接将消息内容设为错误信息
		updateChat(+uuid, dataSources.value.length - 1, {
			dateTime: new Date().toLocaleString(),
			text: errorMessage,
			inversion: false,
			error: true, // 标识为错误消息
			loading: false,
			conversationOptions: null,
			requestOptions: { prompt: message, options: { ...options } },
		});
		scrollToBottomIfAtBottom();
	} finally {
		// 请求无论成功失败，最终都重置加载状态
		loading.value = false;
	}
}

/**
 * 重新生成指定消息
 *
 * 功能：根据原始请求参数，重新请求AI生成回复内容
 * @param index 要重新生成的消息在dataSources中的索引位置
 */
async function onRegenerate(index: number) {
	// 防止在加载中状态下重复操作
	if (loading.value) return;

	// 创建新的AbortController实例
	controller = new AbortController();

	// 从原消息中获取请求参数
	const { requestOptions } = dataSources.value[index];

	// 提取提示词和选项
	let message = requestOptions?.prompt ?? "";
	let options: Chat.ConversationRequest = {};

	if (requestOptions?.options) {
		options = { ...requestOptions.options };
	}

	// 更新加载状态
	loading.value = true;

	// 重置要重新生成的消息，显示为加载中
	updateChat(+uuid, index, {
		dateTime: new Date().toLocaleString(),
		text: "", // 清空原内容
		inversion: false,
		error: false,
		loading: true,
		conversationOptions: null,
		requestOptions: { prompt: message, options: { ...options } },
	});

	try {
		// 用于长回复拼接的变量
		let lastText = "";

		/**
		 * 递归函数：处理重新生成的API请求
		 */
		const fetchChatAPIOnce = async () => {
			await fetchChatAPIProcess<Chat.ConversationResponse>({
				prompt: message,
				options,
				signal: controller.signal,
				onDownloadProgress: ({ event }) => {
					// 处理流式响应
					const xhr = event.target;
					const { responseText } = xhr;
					// 处理响应文本，提取最后一行有效数据
					const lastIndex = responseText.lastIndexOf(
						"\n",
						responseText.length - 2
					);
					let chunk = responseText;
					if (lastIndex !== -1) {
						chunk = responseText.substring(lastIndex);
					}
					try {
						// 解析响应数据
						const data = JSON.parse(chunk);
						// 更新指定索引位置的消息内容
						updateChat(+uuid, index, {
							dateTime: new Date().toLocaleString(),
							text: lastText + (data.text ?? ""), // 拼接文本
							inversion: false,
							error: false,
							loading: true,
							conversationOptions: {
								conversationId: data.conversationId,
								parentMessageId: data.id,
							},
							requestOptions: { prompt: message, options: { ...options } },
						});

						// 处理长回复
						if (
							openLongReply &&
							data.detail?.choices?.[0]?.finish_reason === "length"
						) {
							options.parentMessageId = data.id;
							lastText = data.text;
							message = "";
							return fetchChatAPIOnce();
						}
					} catch (error) {
						// 忽略解析错误
					}
				},
			});

			// 请求完成后更新状态
			updateChatSome(+uuid, index, { loading: false });
		};

		// 执行请求
		await fetchChatAPIOnce();
	} catch (error: any) {
		// 处理用户取消请求的情况
		if (error.message === "canceled") {
			updateChatSome(+uuid, index, {
				loading: false,
			});
			return;
		}

		// 处理其他错误
		const errorMessage = error?.message ?? t("common.wrong");

		// 更新消息为错误状态
		updateChat(+uuid, index, {
			dateTime: new Date().toLocaleString(),
			text: errorMessage,
			inversion: false,
			error: true,
			loading: false,
			conversationOptions: null,
			requestOptions: { prompt: message, options: { ...options } },
		});
	} finally {
		// 重置加载状态
		loading.value = false;
	}
}

/**
 * 导出聊天内容为图片
 *
 * 功能：将当前聊天内容转换为PNG图片并下载
 * 实现方式：使用html2canvas将DOM元素渲染为canvas，再转换为图片下载
 */
function handleExport() {
	// 防止在加载中状态下操作
	if (loading.value) return;

	// 显示确认对话框
	const d = dialog.warning({
		title: t("chat.exportImage"),
		content: t("chat.exportImageConfirm"),
		positiveText: t("common.yes"),
		negativeText: t("common.no"),
		onPositiveClick: async () => {
			try {
				// 设置对话框为加载状态
				d.loading = true;

				// 获取要导出的DOM元素
				const ele = document.getElementById("image-wrapper");
				if (!ele) {
					ms.error(t("chat.exportFailed"));
					return;
				}

				// 使用html2canvas将DOM转换为canvas
				const canvas = await html2canvas(ele as HTMLDivElement, {
					useCORS: true, // 允许跨域图片加载
				});

				// 将canvas转换为图片URL
				const imgUrl = canvas.toDataURL("image/png");

				// 创建临时链接用于下载
				const tempLink = document.createElement("a");
				tempLink.style.display = "none";
				tempLink.href = imgUrl;
				tempLink.setAttribute("download", "chat-shot.png"); // 设置下载文件名

				// 兼容处理：如果浏览器不支持download属性，则在新窗口打开
				if (typeof tempLink.download === "undefined") {
					tempLink.setAttribute("target", "_blank");
				}

				// 触发下载
				document.body.appendChild(tempLink);
				tempLink.click();

				// 清理临时元素和资源
				document.body.removeChild(tempLink);
				window.URL.revokeObjectURL(imgUrl);

				// 显示成功提示
				ms.success(t("chat.exportSuccess"));
				Promise.resolve();
			} catch (error: any) {
				// 导出失败提示
				ms.error(t("chat.exportFailed"));
			} finally {
				// 确保重置加载状态
				d.loading = false;
			}
		},
	});
}

/**
 * 删除指定消息
 *
 * 功能：删除聊天记录中指定位置的消息
 * @param index 要删除的消息索引
 */
function handleDelete(index: number) {
	// 防止在加载中状态下操作
	if (loading.value) return;

	// 显示确认对话框
	dialog.warning({
		title: t("chat.deleteMessage"),
		content: t("chat.deleteMessageConfirm"),
		positiveText: t("common.yes"),
		negativeText: t("common.no"),
		onPositiveClick: () => {
			// 调用store方法删除消息
			chatStore.deleteChatByUuid(+uuid, index);
		},
	});
}

/**
 * 清空当前聊天会话
 *
 * 功能：删除当前会话的所有聊天记录
 */
function handleClear() {
	// 防止在加载中状态下操作
	if (loading.value) return;

	// 显示确认对话框
	dialog.warning({
		title: t("chat.clearChat"),
		content: t("chat.clearChatConfirm"),
		positiveText: t("common.yes"),
		negativeText: t("common.no"),
		onPositiveClick: () => {
			// 调用store方法清空聊天记录
			chatStore.clearChatByUuid(+uuid);
		},
	});
}

/**
 * 处理键盘Enter键事件
 *
 * 功能：根据设备类型，定义不同的发送消息快捷键
 * 桌面端：Enter发送，Shift+Enter换行
 * 移动端：Ctrl+Enter发送，Enter换行
 *
 * @param event 键盘事件对象
 */
function handleEnter(event: KeyboardEvent) {
	if (!isMobile.value) {
		// 桌面端：Enter发送消息
		if (event.key === "Enter" && !event.shiftKey) {
			event.preventDefault();
			handleSubmit();
		}
	} else {
		// 移动端：Ctrl+Enter发送消息
		if (event.key === "Enter" && event.ctrlKey) {
			event.preventDefault();
			handleSubmit();
		}
	}
}

/**
 * 停止当前AI回复生成
 *
 * 功能：中断正在进行的API请求，停止AI回复的继续生成
 */
function handleStop() {
	if (loading.value) {
		// 调用AbortController中断请求
		controller.abort();
		// 重置加载状态
		loading.value = false;
	}
}

/**
 * 计算属性：提示词搜索选项
 *
 * 功能：根据用户输入，提供提示词自动补全选项
 * 实现逻辑：当输入以"/"开头时，根据斜杠后的内容过滤提示词模板
 *
 * 注意事项（可优化点）：
 * - 当前使用value作为索引项，当出现重复value时可能导致渲染异常
 * - 理想实现应该使用key作为索引项，但由于naive-ui的renderOption限制，需要使用此变通方案
 */
const searchOptions = computed(() => {
	// 仅在输入以"/"开头时提供自动补全
	if (prompt.value.startsWith("/")) {
		// 提取搜索关键词（去掉开头的斜杠）
		const keyword = prompt.value.substring(1).toLowerCase();

		// 根据关键词过滤提示词并格式化
		return promptTemplate.value
			.filter((item: { key: string }) =>
				item.key.toLowerCase().includes(keyword)
			)
			.map((obj: { value: any }) => ({
				label: obj.value,
				value: obj.value,
			}));
	} else {
		// 不以"/"开头时不提供补全
		return [];
	}
});

/**
 * 渲染提示词选项标签
 *
 * 功能：根据选项的value查找对应的key，并作为显示标签
 * 这是一个变通实现，用于解决naive-ui自动补全组件的限制
 *
 * @param option 选项对象
 * @returns 显示的标签内容数组
 */
const renderOption = (option: { label: string }) => {
	// 遍历提示词模板，查找对应的key
	for (const i of promptTemplate.value) {
		if (i.value === option.label) {
			return [i.key]; // 返回key作为显示标签
		}
	}
	return []; // 未找到对应项
};

/**
 * 计算属性：输入框占位文本
 *
 * 功能：根据设备类型显示不同的占位文本
 */
const placeholder = computed(() => {
	if (isMobile.value) {
		return t("chat.placeholderMobile"); // 移动端占位文本
	}
	return t("chat.placeholder"); // 桌面端占位文本
});

/**
 * 计算属性：发送按钮禁用状态
 *
 * 功能：控制发送按钮是否可点击
 * 禁用条件：正在加载中 或 输入为空
 */
const buttonDisabled = computed(() => {
	return loading.value || !prompt.value || prompt.value.trim() === "";
});

/**
 * 计算属性：底部栏CSS类名
 *
 * 功能：根据设备类型应用不同的样式类
 * 移动端：使用sticky定位固定在底部
 * 桌面端：普通内边距样式
 */
const footerClass = computed(() => {
	let classes = ["p-4"]; // 默认桌面端样式
	if (isMobile.value) {
		// 移动端样式：固定在底部，有适当内边距
		classes = [
			"sticky",
			"left-0",
			"bottom-0",
			"right-0",
			"p-2",
			"pr-3",
			"overflow-hidden",
		];
	}
	return classes;
});

/**
 * 生命周期钩子：组件挂载后
 *
 * 功能：
 * 1. 将滚动条滚动到底部，显示最新消息
 * 2. 在桌面端自动聚焦输入框，提高用户体验
 */
onMounted(() => {
	scrollToBottom();
	if (inputRef.value && !isMobile.value) {
		inputRef.value?.focus();
	}
});

/**
 * 生命周期钩子：组件卸载前
 *
 * 功能：清理资源，中断正在进行的请求，防止内存泄漏
 */
onUnmounted(() => {
	// 如果组件卸载时仍有请求在进行，则中断请求
	if (loading.value) {
		controller.abort();
	}
});
</script>

<template>
	<!-- 聊天主视图容器 -->
	<div class="flex flex-col w-full h-full">
		<!-- 移动端头部组件 -->
		<!-- 仅在移动端显示，包含上下文切换、导出和清空功能 -->
		<HeaderComponent
			v-if="isMobile"
			:using-context="usingContext"
			@export="handleExport"
			@handle-clear="handleClear"
		/>

		<!-- 消息显示区域 -->
		<main class="flex-1 overflow-hidden">
			<!-- 滚动容器，使用ref绑定scrollRef实现滚动控制 -->
			<div
				id="scrollRef"
				ref="scrollRef"
				class="h-full overflow-hidden overflow-y-auto"
			>
				<!-- 消息包装器，同时作为导出图片的目标元素 -->
				<div
					id="image-wrapper"
					class="w-full max-w-screen-xl m-auto dark:bg-[#101014]"
					:class="[isMobile ? 'p-2' : 'p-4']"
				>
					<!-- 空状态显示 -->
					<!-- 当没有聊天记录时显示的欢迎界面 -->
					<template v-if="!dataSources.length">
						<div
							class="flex items-center justify-center mt-4 text-center text-neutral-300"
						>
							<SvgIcon icon="ri:bubble-chart-fill" class="mr-2 text-3xl" />
							<span>Aha~</span>
						</div>
					</template>

					<!-- 聊天记录列表 -->
					<template v-else>
						<div>
							<!-- 消息组件列表 -->
							<!-- 使用v-for渲染每个聊天消息，通过props传递消息数据，通过事件处理用户操作 -->
							<Message
								v-for="(item, index) of dataSources"
								:key="index"
								:date-time="item.dateTime"
								:text="item.text"
								:inversion="item.inversion"
								:error="item.error"
								:loading="item.loading"
								@regenerate="onRegenerate(index)"
								@delete="handleDelete(index)"
							/>

							<!-- 停止回复按钮 -->
							<!-- 仅在AI回复生成中显示，允许用户中断生成过程 -->
							<div class="sticky bottom-0 left-0 flex justify-center">
								<NButton v-if="loading" type="warning" @click="handleStop">
									<template #icon>
										<SvgIcon icon="ri:stop-circle-line" />
									</template>
									{{ t("common.stopResponding") }}
								</NButton>
							</div>
						</div>
					</template>
				</div>
			</div>
		</main>

		<!-- 底部输入区域 -->
		<!-- 根据设备类型应用不同的样式类 -->
		<footer :class="footerClass">
			<div class="w-full max-w-screen-xl m-auto">
				<div class="flex items-center justify-between space-x-2">
					<!-- 桌面端功能按钮组 -->
					<!-- 清空聊天按钮 -->
					<HoverButton v-if="!isMobile" @click="handleClear">
						<span class="text-xl text-[#4f555e] dark:text-white">
							<SvgIcon icon="ri:delete-bin-line" />
						</span>
					</HoverButton>

					<!-- 导出图片按钮 -->
					<HoverButton v-if="!isMobile" @click="handleExport">
						<span class="text-xl text-[#4f555e] dark:text-white">
							<SvgIcon icon="ri:download-2-line" />
						</span>
					</HoverButton>

					<!-- 上下文关联切换按钮 -->
					<!-- 根据上下文关联状态显示不同颜色 -->
					<HoverButton @click="toggleUsingContext">
						<span
							class="text-xl"
							:class="{
								'text-[#4b9e5f]': usingContext,
								'text-[#a8071a]': !usingContext,
							}"
						>
							<SvgIcon icon="ri:chat-history-line" />
						</span>
					</HoverButton>

					<!-- 带自动补全功能的输入框 -->
					<!-- 集成了提示词自动完成功能 -->
					<NAutoComplete
						v-model:value="prompt"
						:options="searchOptions"
						:render-label="renderOption"
					>
						<template #default="{ handleInput, handleBlur, handleFocus }">
							<NInput
								ref="inputRef"
								v-model:value="prompt"
								type="textarea"
								:placeholder="placeholder"
								:autosize="{ minRows: 1, maxRows: isMobile ? 4 : 8 }"
								@input="handleInput"
								@focus="handleFocus"
								@blur="handleBlur"
								@keypress="handleEnter"
							/>
						</template>
					</NAutoComplete>

					<!-- 发送按钮 -->
					<!-- 根据按钮禁用状态决定是否可点击 -->
					<NButton
						type="primary"
						:disabled="buttonDisabled"
						@click="handleSubmit"
					>
						<template #icon>
							<span class="dark:text-black">
								<SvgIcon icon="ri:send-plane-fill" />
							</span>
						</template>
					</NButton>
				</div>
			</div>
		</footer>
	</div>
</template>
