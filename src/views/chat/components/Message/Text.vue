<!-- 渲染单条消息的文本内容 -->
<script lang="ts" setup>
import { computed, onMounted, onUnmounted, onUpdated, ref, watch } from "vue";
import MarkdownIt from "markdown-it";
import mdKatex from "@traptitech/markdown-it-katex";
import mila from "markdown-it-link-attributes";
import hljs from "highlight.js";
import { useBasicLayout } from "@/hooks/useBasicLayout";
import { t } from "@/locales";
import { copyToClip } from "@/utils/copy";

interface Props {
	inversion?: boolean;
	error?: boolean;
	text?: string;
	loading?: boolean;
	asRawText?: boolean;
}

const props = defineProps<Props>();

const { isMobile } = useBasicLayout();

const textRef = ref<HTMLElement>();

// 存储每个代码块的长度
const codeBlockLengths = ref<Map<number, number>>(new Map());

const mdi = new MarkdownIt({
	html: false,
	linkify: true,
	highlight(code, language) {
		const validLang = !!(language && hljs.getLanguage(language));
		if (validLang) {
			const lang = language ?? "";
			return highlightBlock(
				hljs.highlight(code, { language: lang }).value,
				lang
			);
		}
		return highlightBlock(hljs.highlightAuto(code).value, "");
	},
});

mdi.use(mila, { attrs: { target: "_blank", rel: "noopener" } });
mdi.use(mdKatex, {
	blockClass: "katexmath-block rounded-md p-[10px]",
	errorColor: " #cc0000",
});

const wrapClass = computed(() => {
	return [
		"text-wrap",
		"min-w-[20px]",
		"rounded-md",
		isMobile.value ? "p-2" : "px-3 py-2",
		props.inversion ? "bg-[#d2f9d1]" : "bg-[#f4f6f8]",
		props.inversion ? "dark:bg-[#a1dc95]" : "dark:bg-[#1e1e20]",
		props.inversion ? "message-request" : "message-reply",
		{ "text-red-500": props.error },
	];
});

const text = computed(() => {
	const value = props.text ?? "";
	if (!props.asRawText) return mdi.render(value);
	return value;
});

function highlightBlock(str: string, lang?: string) {
	return `<pre class="code-block-wrapper "><div class="code-block-header"><span class="code-block-header__lang">${lang}</span><span class="code-block-header__copy ">${t(
		"chat.copyCode"
	)}</span></div><code class="hljs code-block-body ${lang}">${str}</code></pre>`;
}

/**
 * 更新单个代码块的按钮状态
 */
function updateButtonState(copyBtn: HTMLElement, isStable: boolean) {
	if (isStable) {
		copyBtn.classList.remove("disabled");
		copyBtn.setAttribute("data-generating", "false");
		if (copyBtn.textContent === "生成中...") {
			copyBtn.textContent = t("chat.copyCode");
		}
	} else {
		copyBtn.classList.add("disabled");
		copyBtn.setAttribute("data-generating", "true");
		copyBtn.textContent = "生成中...";
	}
}

/**
 * 检查代码块状态
 * 核心思路：长度变化时重置定时器，长度稳定300ms后才认为生成完成
 */
function checkcodeBlockLengths() {
	if (!textRef.value) return;

	const codeBlocks = textRef.value.querySelectorAll(".code-block-body");
	if (codeBlocks.length === 0) return;
	codeBlocks.forEach((codeBlock, index) => {
		const copyBtn = codeBlock
			.closest(".code-block-wrapper")
			?.querySelector(".code-block-header__copy") as HTMLElement;

		if (!copyBtn) return;
		const currentLength = codeBlock.textContent?.length || 0;
		const previousLength = codeBlockLengths.value.get(index);

		// 只在首次或长度变化时更新状态
		if (previousLength === undefined) {
			// 首次初始化
			codeBlockLengths.value.set(index, currentLength);
			updateButtonState(copyBtn, true); // 默认可复制
		} else if (previousLength !== currentLength) {
			// 长度变化，更新状态
			codeBlockLengths.value.set(index, currentLength);
			updateButtonState(copyBtn, false);
		} else {
			// 长度未变
			updateButtonState(copyBtn, true);
		}
	});
}

/**
 * 处理复制事件
 */
function handleCopyClick(event: Event) {
	const btn = event.currentTarget as HTMLElement;

	// 如果还在生成中，禁止复制
	if (btn.getAttribute("data-generating") === "true") {
		return;
	}

	const code = btn
		.closest(".code-block-wrapper")
		?.querySelector(".code-block-body")?.textContent;

	if (code) {
		copyToClip(code).then(() => {
			const originalText = btn.textContent;
			btn.textContent = "复制成功";

			setTimeout(() => {
				btn.textContent = originalText || t("chat.copyCode");
			}, 1500);
		});
	}
}

/**
 * 添加复制事件
 */
function addCopyEvents() {
	if (!textRef.value) return;

	const copyBtns = textRef.value.querySelectorAll(".code-block-header__copy");

	copyBtns.forEach((btn) => {
		// 移除旧事件（避免重复绑定）
		btn.removeEventListener("click", handleCopyClick);
		// 添加新事件
		btn.addEventListener("click", handleCopyClick);
	});
}

/**
 * 移除所有事件
 */
function removeCopyEvents() {
	if (!textRef.value) return;

	const copyBtns = textRef.value.querySelectorAll(".code-block-header__copy");
	copyBtns.forEach((btn) => {
		btn.removeEventListener("click", handleCopyClick);
	});
}

// 监听 loading 变化，当消息生成完成时，所有代码块都应该可以复制
watch(
	() => props.loading,
	(newLoading) => {
		if (!newLoading && textRef.value) {
			// 消息加载完成，强制更新所有按钮为可用状态
			const copyBtns = textRef.value.querySelectorAll(
				".code-block-header__copy"
			);
			copyBtns.forEach((btn, index) => {
				const btnElement = btn as HTMLElement;
				updateButtonState(btnElement, true);
			});
		}
	}
);

// 监听 text 变化，实时检查代码块状态
watch(
	() => props.text,
	() => {
		if (props.loading) {
			checkcodeBlockLengths();
		}
	}
);

onMounted(() => {
	addCopyEvents();
	checkcodeBlockLengths();
});

onUpdated(() => {
	addCopyEvents();
	if (props.loading) {
		checkcodeBlockLengths();
	}
});

onUnmounted(() => {
	removeCopyEvents();

	codeBlockLengths.value.clear();
});
</script>

<template>
	<div class="text-black" :class="wrapClass">
		<div ref="textRef" class="leading-relaxed break-words">
			<div v-if="!inversion">
				<div
					v-if="!asRawText"
					class="markdown-body"
					:class="{ 'markdown-body-generate': loading }"
					v-html="text"
				/>
				<div v-else class="whitespace-pre-wrap" v-text="text" />
			</div>
			<div v-else class="whitespace-pre-wrap" v-text="text" />
		</div>
	</div>
</template>

<style lang="less">
@import url(./style.less);

.code-block-wrapper {
	.code-block-header {
		.code-block-header__copy {
			cursor: pointer;
			transition: opacity 0.2s;
			user-select: none;

			&.disabled {
				opacity: 0.5;
				cursor: not-allowed;
				color: #999;
			}

			&:not(.disabled):hover {
				opacity: 0.8;
			}
		}
	}
}
</style>
