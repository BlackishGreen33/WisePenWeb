import type { Meta, StoryObj } from '@storybook/react';
import { Alert, AlertDescription, AlertTitle } from '../../components/base/alert';
import { Button } from '../../components/base/button';
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from '../../components/base/progress';
import { Spinner } from '../../components/base/spinner';

const meta = { title: '基础组件/反馈', parameters: { layout: 'padded' } } satisfies Meta;
export default meta;
type Story = StoryObj<typeof meta>;

export const Alerts: Story = {
  render: () => <div className="grid max-w-lg gap-4">
    <Alert><AlertTitle>更改已保存</AlertTitle><AlertDescription>你的文档已同步到工作区。</AlertDescription></Alert>
    <Alert variant="destructive"><AlertTitle>同步失败</AlertTitle><AlertDescription>请检查网络连接后重试。</AlertDescription></Alert>
    <Button variant="outline"><Spinner /> 正在处理</Button>
    <Progress value={42}><ProgressLabel>正在上传附件</ProgressLabel><ProgressTrack><ProgressIndicator /></ProgressTrack></Progress>
  </div>,
};
