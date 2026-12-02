import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import Page from '@/app/page';
import '@/styles/global.scss';

const root = document.getElementById('root');
if (!root) {
  throw new Error('找不到应用挂载节点 #root');
}

createRoot(root).render(
  <StrictMode>
    <Page />
  </StrictMode>,
);
