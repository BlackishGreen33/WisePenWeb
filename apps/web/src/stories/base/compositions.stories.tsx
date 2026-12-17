import type { Meta, StoryObj } from '@storybook/react';
import { FileTextIcon, SparklesIcon } from 'lucide-react';
import { Attachment, AttachmentContent, AttachmentDescription, AttachmentMedia, AttachmentTitle } from '../../components/base/attachment';
import { Bubble, BubbleContent, BubbleGroup } from '../../components/base/bubble';
import { CodeBlock, CodeBlockContent, CodeBlockHeader, CodeBlockTitle } from '../../components/base/code-block';
import { Marker, MarkerContent, MarkerIcon } from '../../components/base/marker';
import { Message, MessageAvatar, MessageContent, MessageFooter, MessageGroup, MessageHeader } from '../../components/base/message';
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceDescription, TraceIcon, TraceLine, TraceTitle } from '../../components/base/trace';

const meta = { title: '基础组件/内容组合', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Attachments: Story = {
  render: () => <div className="grid gap-3"><Attachment><AttachmentMedia><FileTextIcon /></AttachmentMedia><AttachmentContent><AttachmentTitle>产品需求文档.pdf</AttachmentTitle><AttachmentDescription>PDF · 2.4 MB</AttachmentDescription></AttachmentContent></Attachment><Attachment state="uploading"><AttachmentMedia><FileTextIcon /></AttachmentMedia><AttachmentContent><AttachmentTitle>访谈记录.docx</AttachmentTitle><AttachmentDescription>正在上传…</AttachmentDescription></AttachmentContent></Attachment></div>,
};

export const ConversationBubbles: Story = {
  render: () => <BubbleGroup className="w-full max-w-lg"><Bubble><BubbleContent>你好，我想整理一下今天的会议记录。</BubbleContent></Bubble><Bubble align="end"><BubbleContent>当然可以。你可以先把录音或笔记添加到文档里。</BubbleContent></Bubble><Bubble variant="muted"><BubbleContent>我还可以帮你提炼行动项。</BubbleContent></Bubble></BubbleGroup>,
};

export const Messages: Story = {
  render: () => <MessageGroup className="max-w-xl"><Message><MessageAvatar><span>AI</span></MessageAvatar><MessageContent><MessageHeader>WisePen 助手</MessageHeader><div className="rounded-xl bg-muted px-3 py-2">我已将讨论内容整理成三个主题。</div><MessageFooter>刚刚</MessageFooter></MessageContent></Message><Message align="end"><MessageContent><div className="rounded-xl bg-primary px-3 py-2 text-primary-foreground">请继续补充行动项。</div></MessageContent></Message></MessageGroup>,
};

export const CodeSample: Story = {
  render: () => <CodeBlock className="w-full max-w-xl"><CodeBlockHeader><CodeBlockTitle>示例代码</CodeBlockTitle></CodeBlockHeader><CodeBlockContent lineNumbers>{'const greeting = "你好，WisePen";\nconsole.log(greeting);'}</CodeBlockContent></CodeBlock>,
};

export const Markers: Story = {
  render: () => <div className="grid max-w-lg gap-3"><Marker><MarkerIcon><SparklesIcon /></MarkerIcon><MarkerContent>AI 已完成摘要</MarkerContent></Marker><Marker variant="border"><MarkerContent>此段内容已更新</MarkerContent></Marker></div>,
};

export const TraceDetails: Story = {
  render: () => <Trace><TraceLine><TraceIcon /><TraceTitle>分析完成</TraceTitle></TraceLine><TraceDescription>已检索 4 篇相关文档</TraceDescription><TraceCollapsible><TraceCollapsibleTrigger>查看处理步骤</TraceCollapsibleTrigger><TraceCollapsibleContent><ol className="list-decimal pl-5"><li>理解问题</li><li>检索工作区</li><li>整理结果</li></ol></TraceCollapsibleContent></TraceCollapsible></Trace>,
};
