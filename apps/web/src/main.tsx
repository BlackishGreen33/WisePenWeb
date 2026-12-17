import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';

import { appRoutes } from '@/app/routes/routes';
import '@/styles/global.scss';

const root = document.getElementById('root');
if (!root) {
  throw new Error('找不到应用挂载节点 #root');
}

const router = createBrowserRouter(appRoutes);

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
