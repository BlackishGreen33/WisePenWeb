import type { Meta, StoryObj } from '@storybook/react';
import { useState } from 'react';
import { Badge } from '../../components/base/badge';
import { Button } from '../../components/base/button';
import { Checkbox } from '../../components/base/checkbox';
import { Field, FieldDescription, FieldLabel } from '../../components/base/field';
import { Input } from '../../components/base/input';
import { InputOTP, InputOTPGroup, InputOTPSlot } from '../../components/base/input-otp';
import { Label } from '../../components/base/label';
import { NativeSelect, NativeSelectOption } from '../../components/base/native-select';
import { RadioGroup, RadioGroupItem } from '../../components/base/radio-group';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../components/base/select';
import { Slider } from '../../components/base/slider';
import { Spinner } from '../../components/base/spinner';
import { Switch } from '../../components/base/switch';
import { Textarea } from '../../components/base/textarea';
import { Toggle } from '../../components/base/toggle';
import { ToggleGroup, ToggleGroupItem } from '../../components/base/toggle-group';

const meta = { title: '基础组件/表单与操作', parameters: { layout: 'padded' } } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const Buttons: Story = {
  render: () => (
    <div className="flex flex-wrap items-center gap-3">
      <Button>默认按钮</Button>
      <Button variant="secondary">次要操作</Button>
      <Button variant="outline">描边按钮</Button>
      <Button variant="destructive">删除</Button>
      <Button variant="ghost">轻量操作</Button>
      <Button disabled>不可用</Button>
      <Button><Spinner /> 正在保存</Button>
      <Badge>已发布</Badge>
      <Badge variant="secondary">草稿</Badge>
      <Badge variant="destructive">失败</Badge>
    </div>
  ),
};

export const TextFields: Story = {
  render: () => (
    <div className="grid w-full max-w-md gap-5">
      <Field>
        <FieldLabel htmlFor="email">邮箱</FieldLabel>
        <Input id="email" type="email" placeholder="name@example.com" />
        <FieldDescription>用于接收账户通知。</FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="message">备注</FieldLabel>
        <Textarea id="message" placeholder="写下补充信息…" />
      </Field>
      <Field>
        <Label htmlFor="native-select">语言</Label>
        <NativeSelect id="native-select" defaultValue="zh">
          <NativeSelectOption value="zh">中文</NativeSelectOption>
          <NativeSelectOption value="en">English</NativeSelectOption>
        </NativeSelect>
      </Field>
    </div>
  ),
};

export const ChoiceControls: Story = {
  render: () => (
    <div className="grid max-w-md gap-6">
      <div className="flex items-center gap-2">
        <Checkbox id="terms" defaultChecked />
        <Label htmlFor="terms">我已阅读并接受条款</Label>
      </div>
      <RadioGroup defaultValue="comfortable">
        <div className="flex items-center gap-2"><RadioGroupItem value="compact" id="compact" /><Label htmlFor="compact">紧凑</Label></div>
        <div className="flex items-center gap-2"><RadioGroupItem value="comfortable" id="comfortable" /><Label htmlFor="comfortable">舒适</Label></div>
      </RadioGroup>
      <div className="flex items-center gap-3"><Switch id="notifications" defaultChecked /><Label htmlFor="notifications">开启通知</Label></div>
      <Slider defaultValue={[65]} max={100} step={1} aria-label="音量" />
      <Select defaultValue="weekly">
        <SelectTrigger><SelectValue placeholder="选择频率" /></SelectTrigger>
        <SelectContent>
          <SelectItem value="daily">每天</SelectItem>
          <SelectItem value="weekly">每周</SelectItem>
          <SelectItem value="monthly">每月</SelectItem>
        </SelectContent>
      </Select>
    </div>
  ),
};

export const ToggleControls: Story = {
  render: () => {
    function ToggleExample() {
      const [enabled, setEnabled] = useState(true);
      return (
        <div className="flex flex-col gap-5">
          <Toggle pressed={enabled} onPressedChange={setEnabled}>收藏文章</Toggle>
          <ToggleGroup defaultValue={["center"]} aria-label="文本对齐">
            <ToggleGroupItem value="left" aria-label="左对齐">左</ToggleGroupItem>
            <ToggleGroupItem value="center" aria-label="居中">中</ToggleGroupItem>
            <ToggleGroupItem value="right" aria-label="右对齐">右</ToggleGroupItem>
          </ToggleGroup>
        </div>
      );
    }
    return <ToggleExample />;
  },
};

export const OneTimeCode: Story = {
  render: () => (
    <InputOTP maxLength={6} defaultValue="123">
      <InputOTPGroup>
        <InputOTPSlot index={0} /><InputOTPSlot index={1} /><InputOTPSlot index={2} />
        <InputOTPSlot index={3} /><InputOTPSlot index={4} /><InputOTPSlot index={5} />
      </InputOTPGroup>
    </InputOTP>
  ),
};
