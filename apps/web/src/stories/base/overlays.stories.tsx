import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '../../components/base/alert-dialog';
import { Button } from '../../components/base/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '../../components/base/dialog';
import { Drawer, DrawerContent, DrawerDescription, DrawerFooter, DrawerHeader, DrawerTitle, DrawerTrigger } from '../../components/base/drawer';
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from '../../components/base/dropdown-menu';
import { HoverCard, HoverCardContent, HoverCardTrigger } from '../../components/base/hover-card';
import { Popover, PopoverContent, PopoverDescription, PopoverHeader, PopoverTitle, PopoverTrigger } from '../../components/base/popover';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from '../../components/base/sheet';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../../components/base/tooltip';

const meta = { title: '基础组件/弹层', parameters: { layout: 'centered' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const DialogExample: Story = {
  render: () => <Dialog><DialogTrigger render={<Button variant="outline" />}>编辑个人资料</DialogTrigger><DialogContent><DialogHeader><DialogTitle>个人资料</DialogTitle><DialogDescription>更新你的公开个人信息。</DialogDescription></DialogHeader><div className="py-4 text-sm">资料设置表单</div><DialogFooter><Button>保存更改</Button></DialogFooter></DialogContent></Dialog>,
};

export const DestructiveConfirmation: Story = {
  render: () => <AlertDialog><AlertDialogTrigger render={<Button variant="destructive" />}>删除文档</AlertDialogTrigger><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>确定要删除吗？</AlertDialogTitle><AlertDialogDescription>删除后，文档将移至回收站。</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction>确认删除</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>,
};

export const Menus: Story = {
  render: () => <DropdownMenu><DropdownMenuTrigger render={<Button variant="outline" />}>文档操作</DropdownMenuTrigger><DropdownMenuContent><DropdownMenuGroup><DropdownMenuLabel>操作</DropdownMenuLabel><DropdownMenuItem>重命名</DropdownMenuItem><DropdownMenuItem>复制链接</DropdownMenuItem></DropdownMenuGroup><DropdownMenuSeparator /><DropdownMenuItem variant="destructive">移至回收站</DropdownMenuItem></DropdownMenuContent></DropdownMenu>,
};

export const PopoverAndTooltip: Story = {
  render: () => <div className="flex items-center gap-4"><Popover><PopoverTrigger render={<Button variant="outline" />}>分享设置</PopoverTrigger><PopoverContent><PopoverHeader><PopoverTitle>链接访问</PopoverTitle><PopoverDescription>任何拥有链接的人都可以查看。</PopoverDescription></PopoverHeader></PopoverContent></Popover><TooltipProvider><Tooltip><TooltipTrigger render={<Button variant="ghost" />}>悬停查看说明</TooltipTrigger><TooltipContent>这是一个提示信息</TooltipContent></Tooltip></TooltipProvider><HoverCard><HoverCardTrigger render={<Button variant="link" />}>查看成员</HoverCardTrigger><HoverCardContent>林知远 · 产品设计师</HoverCardContent></HoverCard></div>,
};

export const SidePanels: Story = {
  render: () => <div className="flex gap-3"><Sheet><SheetTrigger render={<Button variant="outline" />}>打开侧边栏</SheetTrigger><SheetContent><SheetHeader><SheetTitle>文档目录</SheetTitle><SheetDescription>快速浏览文档章节。</SheetDescription></SheetHeader><div className="py-6 text-sm">第一章 · 项目背景<br />第二章 · 设计方案</div></SheetContent></Sheet><Drawer><DrawerTrigger render={<Button variant="outline" />}>打开抽屉</DrawerTrigger><DrawerContent><DrawerHeader><DrawerTitle>筛选文档</DrawerTitle><DrawerDescription>选择要查看的文档范围。</DrawerDescription></DrawerHeader><div className="px-4 py-4 text-sm">最近更新 · 我创建的</div><DrawerFooter><Button>应用筛选</Button></DrawerFooter></DrawerContent></Drawer></div>,
};

export const ControlledDialog: Story = {
  render: () => {
    function ControlledExample() {
      const [open, setOpen] = useState(false);
      return <div className="grid gap-3"><Button onClick={() => setOpen(true)}>受控打开弹窗</Button><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>受控状态</DialogTitle><DialogDescription>弹窗由外部状态控制。</DialogDescription></DialogHeader><DialogFooter><Button onClick={() => setOpen(false)}>完成</Button></DialogFooter></DialogContent></Dialog></div>;
    }
    return <ControlledExample />;
  },
};
