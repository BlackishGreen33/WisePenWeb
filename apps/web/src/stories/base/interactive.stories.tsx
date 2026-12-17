import type { Meta, StoryObj } from '@storybook/react';
import { Bar, BarChart, CartesianGrid, XAxis } from 'recharts';
import { Button } from '../../components/base/button';
import { type ChartConfig, ChartContainer } from '../../components/base/chart';
import { Combobox, ComboboxContent, ComboboxEmpty, ComboboxInput, ComboboxItem, ComboboxList } from '../../components/base/combobox';
import { DirectionProvider } from '../../components/base/direction';
import { MessageScroller, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport } from '../../components/base/message-scroller';
import { Questionnaire, QuestionnaireDescription, QuestionnaireItem, QuestionnaireNext, QuestionnaireProgress, QuestionnaireTitle } from '../../components/base/questionnaire';
import { Sidebar, SidebarContent, SidebarGroup, SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem, SidebarProvider, SidebarTrigger } from '../../components/base/sidebar';
import { Toaster, toast } from '../../components/base/toast';

const meta = { title: '基础组件/交互与应用模式', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

const chartConfig = { documents: { label: '文档数', color: 'var(--chart-1)' } } satisfies ChartConfig;

export const SearchCombobox: Story = {
  render: () => <Combobox items={['产品规划', '研究笔记', '会议纪要']}><ComboboxInput placeholder="搜索文档" /><ComboboxContent><ComboboxList><ComboboxEmpty>没有匹配的文档</ComboboxEmpty><ComboboxItem value="产品规划">产品规划</ComboboxItem><ComboboxItem value="研究笔记">研究笔记</ComboboxItem><ComboboxItem value="会议纪要">会议纪要</ComboboxItem></ComboboxList></ComboboxContent></Combobox>,
};

export const DocumentChart: Story = {
  render: () => <ChartContainer config={chartConfig} className="min-h-48 w-full max-w-lg"><BarChart accessibilityLayer data={[{ month: '一月', documents: 12 }, { month: '二月', documents: 19 }, { month: '三月', documents: 15 }, { month: '四月', documents: 24 }]}><CartesianGrid vertical={false} /><XAxis dataKey="month" tickLine={false} axisLine={false} /><Bar dataKey="documents" fill="var(--color-documents)" radius={4} /></BarChart></ChartContainer>,
};

export const RightToLeftLayout: Story = {
  render: () => <DirectionProvider direction="rtl"><div className="flex items-center gap-3 rounded-md border p-4"><Button variant="outline">العودة</Button><span>اتجاه من اليمين إلى اليسار</span></div></DirectionProvider>,
};

export const MessageHistory: Story = {
  render: () => <MessageScrollerProvider><MessageScroller className="h-64 max-w-lg rounded-lg border"><MessageScrollerViewport><MessageScrollerContent><MessageScrollerItem>欢迎回来，今天想处理什么？</MessageScrollerItem><MessageScrollerItem>帮我总结一下本周的项目更新。</MessageScrollerItem><MessageScrollerItem>本周完成了三项计划，并新增两篇研究笔记。</MessageScrollerItem></MessageScrollerContent></MessageScrollerViewport></MessageScroller></MessageScrollerProvider>,
};

export const QuestionnaireExample: Story = {
  render: () => <Questionnaire name="use-case" className="max-w-lg"><QuestionnaireProgress>第 1 步，共 3 步</QuestionnaireProgress><QuestionnaireItem name="intent"><QuestionnaireTitle>你主要用 WisePen 做什么？</QuestionnaireTitle><QuestionnaireDescription>选择最符合你日常使用方式的选项。</QuestionnaireDescription></QuestionnaireItem><QuestionnaireNext>下一步</QuestionnaireNext></Questionnaire>,
};

export const SidebarExample: Story = {
  render: () => <SidebarProvider><div className="flex h-72 w-full max-w-2xl overflow-hidden rounded-lg border"><Sidebar><SidebarContent><SidebarGroup><SidebarGroupLabel>工作区</SidebarGroupLabel><SidebarMenu><SidebarMenuItem><SidebarMenuButton>所有文档</SidebarMenuButton></SidebarMenuItem><SidebarMenuItem><SidebarMenuButton>收藏夹</SidebarMenuButton></SidebarMenuItem></SidebarMenu></SidebarGroup></SidebarContent></Sidebar><main className="flex-1 p-4"><SidebarTrigger /><p className="mt-4 text-sm text-muted-foreground">选择左侧项目查看内容。</p></main></div></SidebarProvider>,
};

export const ToastNotifications: Story = {
  render: () => <div className="flex gap-3"><Button onClick={() => toast.add({ title: '更改已保存', description: '文档已同步到工作区。' })}>显示通知</Button><Toaster /></div>,
};
