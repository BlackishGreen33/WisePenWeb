import type { Meta, StoryObj } from '@storybook/react';
import { SearchIcon } from 'lucide-react';
import { Button } from '../../components/base/button';
import { ButtonGroup, ButtonGroupSeparator, ButtonGroupText } from '../../components/base/button-group';
import { Calendar } from '../../components/base/calendar';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '../../components/base/carousel';
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '../../components/base/command';
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from '../../components/base/context-menu';
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '../../components/base/input-group';
import { Menubar, MenubarContent, MenubarItem, MenubarMenu, MenubarTrigger } from '../../components/base/menubar';
import { NavigationMenu, NavigationMenuItem, NavigationMenuLink, NavigationMenuList } from '../../components/base/navigation-menu';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '../../components/base/resizable';

const meta = { title: '基础组件/复合控件', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const ButtonGroups: Story = {
  render: () => <ButtonGroup><Button variant="outline">上一页</Button><ButtonGroupSeparator /><ButtonGroupText>第 1 页，共 8 页</ButtonGroupText><ButtonGroupSeparator /><Button variant="outline">下一页</Button></ButtonGroup>,
};

export const InputGroups: Story = {
  render: () => <div className="grid max-w-md gap-4"><InputGroup><InputGroupAddon><SearchIcon /></InputGroupAddon><InputGroupInput placeholder="搜索文档" /><InputGroupAddon align="inline-end"><InputGroupText>⌘ K</InputGroupText></InputGroupAddon></InputGroup><Command className="rounded-lg border"><CommandInput placeholder="搜索命令…" /><CommandList><CommandEmpty>没有找到结果</CommandEmpty><CommandGroup heading="建议"><CommandItem>创建文档</CommandItem><CommandItem>打开最近项目</CommandItem><CommandItem>查看快捷键</CommandItem></CommandGroup></CommandList></Command></div>,
};

export const CalendarExample: Story = {
  render: () => <Calendar mode="single" selected={new Date()} />,
};

export const CarouselExample: Story = {
  render: () => <Carousel className="w-full max-w-lg"><CarouselContent>{['收集灵感', '整理资料', '分享成果'].map((title, i) => <CarouselItem key={title}><div className="rounded-xl border bg-card p-10 text-center"><p className="text-sm text-muted-foreground">第 {i + 1} 步</p><p className="mt-2 text-lg font-medium">{title}</p></div></CarouselItem>)}</CarouselContent><CarouselPrevious /><CarouselNext /></Carousel>,
};

export const NavigationMenuExample: Story = {
  render: () => <NavigationMenu><NavigationMenuList><NavigationMenuItem><NavigationMenuLink href="#">工作区</NavigationMenuLink></NavigationMenuItem><NavigationMenuItem><NavigationMenuLink href="#">模板</NavigationMenuLink></NavigationMenuItem><NavigationMenuItem><NavigationMenuLink href="#">帮助中心</NavigationMenuLink></NavigationMenuItem></NavigationMenuList></NavigationMenu>,
};

export const ContextMenuExample: Story = {
  render: () => <ContextMenu><ContextMenuTrigger className="flex h-32 w-72 items-center justify-center rounded-lg border border-dashed text-sm text-muted-foreground">在此区域点击右键</ContextMenuTrigger><ContextMenuContent><ContextMenuItem>复制</ContextMenuItem><ContextMenuItem>重命名</ContextMenuItem><ContextMenuItem variant="destructive">删除</ContextMenuItem></ContextMenuContent></ContextMenu>,
};

export const MenubarExample: Story = {
  render: () => <Menubar><MenubarMenu><MenubarTrigger>文件</MenubarTrigger><MenubarContent><MenubarItem>新建文档</MenubarItem><MenubarItem>打开最近项目</MenubarItem></MenubarContent></MenubarMenu><MenubarMenu><MenubarTrigger>编辑</MenubarTrigger><MenubarContent><MenubarItem>撤销</MenubarItem><MenubarItem>重做</MenubarItem></MenubarContent></MenubarMenu></Menubar>,
};

export const ResizablePanels: Story = {
  render: () => <ResizablePanelGroup orientation="horizontal" className="h-56 max-w-xl rounded-lg border"><ResizablePanel defaultSize={35} className="p-4"><div className="text-sm font-medium">文档目录</div></ResizablePanel><ResizableHandle withHandle /><ResizablePanel defaultSize={65} className="p-4 text-sm text-muted-foreground">选择一篇文档开始阅读。</ResizablePanel></ResizablePanelGroup>,
};
