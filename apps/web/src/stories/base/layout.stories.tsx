import type { Meta, StoryObj } from '@storybook/react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../../components/base/accordion';
import { AspectRatio } from '../../components/base/aspect-ratio';
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount } from '../../components/base/avatar';
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '../../components/base/breadcrumb';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../../components/base/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../../components/base/collapsible';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '../../components/base/empty';
import { Item, ItemContent, ItemDescription, ItemTitle } from '../../components/base/item';
import { Kbd, KbdGroup } from '../../components/base/kbd';
import { Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationNext, PaginationPrevious } from '../../components/base/pagination';
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack, ProgressValue } from '../../components/base/progress';
import { ScrollArea, ScrollBar } from '../../components/base/scroll-area';
import { Separator } from '../../components/base/separator';
import { Skeleton } from '../../components/base/skeleton';
import { Spinner } from '../../components/base/spinner';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '../../components/base/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../../components/base/tabs';

const meta = { title: '基础组件/布局与信息', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const CardsAndItems: Story = {
  render: () => <div className="grid max-w-2xl gap-5">
    <Card><CardHeader><CardTitle>阅读进度</CardTitle><CardDescription>本周的学习概况</CardDescription></CardHeader><CardContent><div className="flex items-center gap-3"><Avatar><AvatarFallback>知</AvatarFallback></Avatar><div><p className="font-medium">知识管理</p><p className="text-sm text-muted-foreground">已完成 8 篇文章</p></div></div></CardContent></Card>
    <Item variant="outline"><ItemContent><ItemTitle>项目更新</ItemTitle><ItemDescription>刚刚 · 团队空间</ItemDescription></ItemContent></Item>
    <AvatarGroup><Avatar><AvatarFallback>林</AvatarFallback></Avatar><Avatar><AvatarFallback>陈</AvatarFallback></Avatar><AvatarGroupCount>+3</AvatarGroupCount></AvatarGroup>
  </div>,
};

export const Navigation: Story = {
  render: () => <div className="grid gap-6">
    <Breadcrumb><BreadcrumbList><BreadcrumbItem><BreadcrumbLink href="#">工作区</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbLink href="#">文档</BreadcrumbLink></BreadcrumbItem><BreadcrumbSeparator /><BreadcrumbItem><BreadcrumbPage>设计系统</BreadcrumbPage></BreadcrumbItem></BreadcrumbList></Breadcrumb>
    <Tabs defaultValue="overview"><TabsList><TabsTrigger value="overview">概览</TabsTrigger><TabsTrigger value="activity">动态</TabsTrigger></TabsList><TabsContent value="overview">空间概览内容</TabsContent><TabsContent value="activity">最近动态内容</TabsContent></Tabs>
    <Pagination><PaginationContent><PaginationItem><PaginationPrevious href="#" /></PaginationItem><PaginationItem><PaginationLink href="#" isActive>1</PaginationLink></PaginationItem><PaginationItem><PaginationLink href="#">2</PaginationLink></PaginationItem><PaginationItem><PaginationNext href="#" /></PaginationItem></PaginationContent></Pagination>
  </div>,
};

export const DisclosureAndProgress: Story = {
  render: () => <div className="grid max-w-lg gap-5">
    <Accordion defaultValue={["item-1"]}><AccordionItem value="item-1"><AccordionTrigger>如何组织工作区？</AccordionTrigger><AccordionContent>使用集合整理相关文档，并为团队成员设置合适的访问权限。</AccordionContent></AccordionItem><AccordionItem value="item-2"><AccordionTrigger>可以邀请协作者吗？</AccordionTrigger><AccordionContent>可以通过工作区设置邀请成员。</AccordionContent></AccordionItem></Accordion>
    <Collapsible><CollapsibleTrigger className="font-medium">显示更多信息</CollapsibleTrigger><CollapsibleContent className="pt-2 text-sm text-muted-foreground">此区域可以展开或收起。</CollapsibleContent></Collapsible>
    <Progress value={68}><ProgressLabel>上传进度</ProgressLabel><ProgressTrack><ProgressIndicator /></ProgressTrack><ProgressValue /></Progress>
    <div className="flex items-center gap-3"><Spinner /> 正在加载内容…</div>
  </div>,
};

export const ContentUtilities: Story = {
  render: () => <div className="grid max-w-xl gap-5">
    <AspectRatio ratio={16 / 9} className="rounded-md bg-muted flex items-center justify-center text-sm text-muted-foreground">16:9 封面占位</AspectRatio>
    <ScrollArea className="h-28 rounded-md border p-4"><p>可滚动内容。{Array.from({ length: 8 }, (_, i) => <span key={i}> 第 {i + 1} 段。</span>)}</p><ScrollBar orientation="horizontal" /></ScrollArea>
    <div className="grid gap-2"><Skeleton className="h-5 w-2/3" /><Skeleton className="h-4 w-full" /><Skeleton className="h-4 w-4/5" /></div>
    <Separator />
    <Empty><EmptyHeader><EmptyTitle>还没有文档</EmptyTitle><EmptyDescription>创建一篇文档，开始整理想法。</EmptyDescription></EmptyHeader></Empty>
    <KbdGroup><Kbd>⌘</Kbd><Kbd>K</Kbd></KbdGroup>
  </div>,
};

export const DataTable: Story = {
  render: () => <Table><TableCaption>最近编辑的文档</TableCaption><TableHeader><TableRow><TableHead>标题</TableHead><TableHead>状态</TableHead><TableHead className="text-right">更新日期</TableHead></TableRow></TableHeader><TableBody><TableRow><TableCell>产品规划</TableCell><TableCell>已发布</TableCell><TableCell className="text-right">今天</TableCell></TableRow><TableRow><TableCell>研究笔记</TableCell><TableCell>草稿</TableCell><TableCell className="text-right">昨天</TableCell></TableRow></TableBody></Table>,
};
