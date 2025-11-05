<template>
	<div class="search-container w-full h-full">
		<!-- 桌面端，显示在窗口中央，宽度为50% -->
		<div class="desktop" v-if="!isMobile">
			<div
				class="fixed inset-0 flex flex-col items-center justify-center bg-black bg-opacity-20 z-50"
				@click.self="appStore.setSearchShow(false)"
			>
				<div
					class="search-wrapper w-[50vw] h-[500px] flex flex-col items-center border-2 border-solid bg-white rounded-xl shadow-lg"
				>
					<div
						class="search-input w-[100%] h-[15%] border-b-2 border-solid border-[#e5e5e5] flex items-center justify-center overflow-hidden"
					>
						<input
							ref="searchInputRef"
							class="w-[90%] h-[80%] text-[20px] ml-[40px] outline-none"
							v-model="searchValue"
							placeholder="请输入搜索内容"
							@input="handleSearchDebounce"
						/>
						<!-- 关闭按钮 -->
						<button
							class="w-[10%] h-[80%] text-[20px] outline-none"
							@click="appStore.setSearchShow(false)"
						>
							X
						</button>
					</div>
					<!-- 单项高度固定为50px，超出加滚动条 -->
					<div class="search-result w-[100%] h-[85%] mt-[20px] overflow-y-auto">
						<!-- 单项搜索结果悬停效果 -->
						<div class="search-result mt-4">
							<div
								class="result-item w-[90%] h-[50px] flex items-center justify-center hover:bg-[#e5e5e5] rounded-lg m-auto"
								v-for="(item, index) in searchResult"
								:key="index"
								@click="handleResultClick(item)"
							>
								<div class="w-[100%] h-[100%] flex items-center justify-center">
									<div class="w-[70%] h-[100%] flex items-center">
										<div
											class="w-full overflow-hidden whitespace-nowrap text-ellipsis"
										>
											<span v-html="item.contextHTML"></span>
										</div>
									</div>
									<!-- 会话标题，显示在右侧，灰色小字，超长显示省略号 -->
									<div class="w-[30%] h-[100%] flex items-center">
										<div
											class="w-full text-[11px] text-[#808080] overflow-hidden whitespace-nowrap text-ellipsis"
										>
											来自会话：{{ item.talkTitle }}
										</div>
									</div>
								</div>
							</div>
						</div>
					</div>
				</div>
			</div>
		</div>
		<!-- 移动端，全屏显示 -->
		<div class="mobile" v-else>
			<!-- <div class="fixed inset-0 flex flex-col items-center bg-white z-50"> -->
			<div
				class="fixed inset-0 search-wrapper w-full h-full flex flex-col items-center border-2 border-solid bg-white shadow-lg z-50"
			>
				<div
					class="search-input w-[100%] h-[10%] border-b-2 border-solid border-[#e5e5e5] flex items-center justify-center overflow-hidden"
				>
					<input
						ref="searchInputRef"
						class="w-[90%] h-[80%] text-[20px] ml-[40px] outline-none"
						v-model="searchValue"
						placeholder="请输入搜索内容"
						@input="handleSearchDebounce"
					/>
					<!-- 关闭按钮 -->
					<button
						class="w-[10%] h-[80%] text-[20px] outline-none"
						@click="appStore.setSearchShow(false)"
					>
						X
					</button>
				</div>
				<!-- 单项高度固定为50px，超出加滚动条 -->
				<div class="search-result w-[100%] h-[85%] mt-[20px] overflow-y-auto">
					<!-- 单项搜索结果悬停效果 -->
					<div class="search-result">
						<div
							class="result-item w-[90%] h-[50px] flex items-center justify-center hover:bg-[#e5e5e5] rounded-lg m-auto"
							v-for="(item, index) in searchResult"
							v-if="searchResult.length > 0"
							:key="index"
							@click="handleResultClick(item)"
						>
							<div class="w-[100%] h-[100%] flex items-center justify-center">
								<div class="w-[70%] h-[100%] flex items-center">
									<div
										class="w-full overflow-hidden whitespace-nowrap text-ellipsis"
									>
										<span v-html="item.contextHTML"></span>
									</div>
								</div>
								<!-- 会话标题，显示在右侧，灰色小字，超长显示省略号 -->
								<div class="w-[30%] h-[100%] flex items-center">
									<div
										class="w-full text-[11px] text-[#808080] overflow-hidden whitespace-nowrap text-ellipsis"
									>
										来自会话：{{ item.talkTitle }}
									</div>
								</div>
							</div>
						</div>
						<div
							v-else
							class="w-[100%] h-[50px] flex items-center justify-center text-[20px] text-[#808080]"
						>
							暂无搜索结果
						</div>
					</div>
				</div>
			</div>
			<!-- </div> -->
		</div>
	</div>
</template>

<style scoped></style>

<script setup lang="ts">
import {
	ref,
	onUnmounted,
	onMounted,
	computed,
	nextTick,
	watchEffect,
} from "vue";
import { NInput, NButton, NList, NListItem, NThing } from "naive-ui";
import { useAppStore, useChatStore } from "@/store"; // 状态管理store
import { useWindowSize } from "@vueuse/core"; // 使用VueUse的窗口大小钩子
import { log } from "console";

const appStore = useAppStore();

const chatStore = useChatStore();

const { width } = useWindowSize();
const isMobile = computed(() => width.value <= 768);

const searchValue = ref("");
const searchResult = ref([]);
const searchInputRef = ref<HTMLInputElement | null>(null);
let timer: number | null = null;

// 滚动到指定索引的消息位置
const scrollToMessage = (msgIndex) => {
	// 获取所有消息元素
	const messageElements = document.querySelectorAll(".message");
	if (messageElements.length > msgIndex) {
		const targetElement = messageElements[msgIndex];
		// 滚动到目标元素，使用平滑滚动并居中
		targetElement.scrollIntoView({ behavior: "smooth", block: "center" });
		// 可选：高亮显示目标消息
		targetElement.classList.add("bg-blue-50");
		setTimeout(() => {
			targetElement.classList.remove("bg-blue-50");
		}, 2000);
	}
};

// 监听搜索面板显示状态，自动聚焦输入框
watchEffect(() => {
	if (appStore.searchShow) {
		nextTick(() => {
			if (searchInputRef.value) {
				searchInputRef.value.focus();
			}
		});
	}
});

// 处理搜索结果点击事件
const handleResultClick = (item) => {
	// 关闭搜索界面
	appStore.setSearchShow(false);
	// 切换到对应的会话
	chatStore.setActive(item.talkId);

	// 延迟执行滚动，确保会话内容已经加载
	setTimeout(() => {
		scrollToMessage(item.msgIndex);
	}, 100);
};

// 搜索防抖
const handleSearchDebounce = () => {
	if (!searchValue.value) {
		searchResult.value = [];
		return;
	}
	// 清除之前的定时器
	if (timer) clearTimeout(timer);

	// 设置新的定时器，1秒后执行搜索
	timer = window.setTimeout(() => {
		//在本地消息记录搜索
		const keyword = searchValue.value.trim().toLowerCase();
		chatStore.chat.forEach((talk) => {
			talk.data.forEach((msg, msgIndex) => {
				const plainText = msg.plainText.trim();

				if (plainText.toLowerCase().includes(keyword)) {
					// 记录关键词的上下文,并将关键词用<span class="text-red-500">包裹起来
					const contex = plainText.substring(
						plainText.indexOf(keyword) - 10,
						plainText.indexOf(keyword) + keyword.length + 10
					);
					const contextHTML = contex.replace(
						keyword,
						`<span class="text-red-500">${keyword}</span>`
					);
					const talkTitle = chatStore.history.find(
						(item) => item.uuid === talk.uuid
					)?.title;
					const resultItem = {
						contextHTML,
						talkId: talk.uuid,
						talkTitle,
						msgIndex,
					};
					// 加入搜索结果
					searchResult.value.push(resultItem);
				}
			});
		});
	}, 500); // 修改为500ms防抖延迟
};
onMounted(() => {
	appStore.setSearchShow(false);
});
</script>

<style scoped></style>
